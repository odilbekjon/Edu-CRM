// Access JWT (qisqa muddatli) va aylanuvchi (rotating) refresh token.
//
//  - Access token: HS256 JWT, `sub` = user id, `tv` = users.token_version (oshirilsa barcha access tokenlar bekor bo'ladi).
//  - Refresh token: tasodifiy 48 bayt (base64url). Bazada faqat sha256 xeshi saqlanadi. Har safar ishlatilganda yangisiga
//    almashtiriladi (rotatsiya). Almashtirilgan token qayta ishlatilsa (o'g'irlik belgisi) — butun oila (login sessiyasi) bekor qilinadi.
//    Bir nechta tab bir vaqtda yangilasa tushunmovchilik bo'lmasligi uchun 30 soniyalik "grace" oynasi bor.

import { createHash, randomBytes, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { config } from "../config";
import { prisma, type Db } from "../db";

const ISSUER = "edu-crm";
export const REFRESH_GRACE_MS = 30_000;

/* ───────── Access token ───────── */

export function signAccessToken(user: { id: number; tokenVersion: number }): string {
  return jwt.sign({ tv: user.tokenVersion }, config.jwtSecret, {
    algorithm: "HS256",
    subject: String(user.id),
    issuer: ISSUER,
    expiresIn: config.accessTokenTtlSeconds,
  });
}

export type AccessVerdict = { ok: true; userId: number; tokenVersion: number } | { ok: false; expired: boolean };

export function verifyAccessToken(token: string): AccessVerdict {
  try {
    const p = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"], issuer: ISSUER });
    if (typeof p === "string") return { ok: false, expired: false };
    const userId = Number(p.sub);
    const tokenVersion = Number(p.tv);
    if (!Number.isSafeInteger(userId) || userId <= 0 || !Number.isSafeInteger(tokenVersion)) return { ok: false, expired: false };
    return { ok: true, userId, tokenVersion };
  } catch (e) {
    return { ok: false, expired: e instanceof jwt.TokenExpiredError };
  }
}

/* ───────── Refresh token ───────── */

export const hashToken = (raw: string): string => createHash("sha256").update(raw).digest("hex");

export interface ClientMeta {
  ip?: string | undefined;
  userAgent?: string | undefined;
}

export interface IssuedRefresh {
  token: string;
  expiresAt: Date;
}

export async function issueRefreshToken(userId: number, meta: ClientMeta = {}, familyId: string = randomUUID(), db: Db = prisma): Promise<IssuedRefresh> {
  const token = randomBytes(48).toString("base64url");
  const expiresAt = new Date(Date.now() + config.refreshTokenDays * 86_400_000);
  await db.refreshToken.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      familyId,
      expiresAt,
      userAgent: meta.userAgent?.slice(0, 300) ?? null,
      ip: meta.ip?.slice(0, 64) ?? null,
    },
  });
  return { token, expiresAt };
}

export type RotateResult =
  /** `refresh` = yangi refresh token; null — boshqa so'rov (tab) hozirgina almashtirgan (grace), yangi token berilmaydi */
  | { userId: number; refresh: IssuedRefresh | null }
  | null;

/** Refresh tokenni tekshiradi va almashtiradi. Yaroqsiz / muddati o'tgan / bekor qilingan bo'lsa — null. */
export async function rotateRefreshToken(raw: string, meta: ClientMeta = {}): Promise<RotateResult> {
  const now = new Date();
  const row = await prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(raw) } });
  if (!row) return null;

  const graceOrReuse = async (): Promise<RotateResult> => {
    if (row.revokedReason === "rotated" && row.revokedAt && now.getTime() - row.revokedAt.getTime() <= REFRESH_GRACE_MS && row.expiresAt > now) {
      return { userId: row.userId, refresh: null };
    }
    if (row.revokedReason === "rotated") await revokeFamily(row.familyId, "reuse");
    return null;
  };

  if (row.revokedAt) return graceOrReuse();
  if (row.expiresAt <= now) return null;

  const user = await prisma.user.findUnique({ where: { id: row.userId }, select: { active: true } });
  if (!user?.active) {
    await revokeFamily(row.familyId, "admin");
    return null;
  }

  return prisma.$transaction(async (tx) => {
    // Compare-and-set: bir vaqtda ikkita so'rov kelsa, faqat bittasi tokenni "oladi"
    const won = await tx.refreshToken.updateMany({
      where: { id: row.id, revokedAt: null },
      data: { revokedAt: now, revokedReason: "rotated" },
    });
    if (won.count !== 1) return { userId: row.userId, refresh: null };
    return { userId: row.userId, refresh: await issueRefreshToken(row.userId, meta, row.familyId, tx) };
  });
}

export async function revokeFamily(familyId: string, reason: string): Promise<void> {
  await prisma.refreshToken.updateMany({ where: { familyId, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: reason } });
}

/** Berilgan refresh tokenning butun oilasini bekor qiladi (logout) */
export async function revokeRefreshToken(raw: string, reason = "logout"): Promise<void> {
  const row = await prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(raw) }, select: { familyId: true } });
  if (row) await revokeFamily(row.familyId, reason);
}

/** Foydalanuvchining barcha refresh tokenlarini bekor qiladi (`exceptRaw` — joriy sessiya saqlanadi) */
export async function revokeAllRefreshTokens(userId: number, reason: string, exceptRaw?: string, db: Db = prisma): Promise<void> {
  const keep = exceptRaw ? await db.refreshToken.findUnique({ where: { tokenHash: hashToken(exceptRaw) }, select: { familyId: true, userId: true } }) : null;
  await db.refreshToken.updateMany({
    where: { userId, revokedAt: null, ...(keep && keep.userId === userId ? { familyId: { not: keep.familyId } } : {}) },
    data: { revokedAt: new Date(), revokedReason: reason },
  });
}

/** Muddati o'tgan va uzoq vaqt oldin bekor qilingan tokenlarni tozalaydi */
export async function purgeRefreshTokens(): Promise<number> {
  const cutoff = new Date(Date.now() - 7 * 86_400_000);
  const r = await prisma.refreshToken.deleteMany({ where: { OR: [{ expiresAt: { lt: new Date() } }, { revokedAt: { lt: cutoff } }] } });
  return r.count;
}
