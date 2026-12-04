// Auth: POST /auth/login, /auth/logout, /auth/refresh, GET|PATCH /auth/me, POST /auth/change-password
// (mock: routes.ts "— Auth —" bo'limi)
import type { Request, Response } from "express";
import { Router } from "express";
import type { Prisma } from "@prisma/client";
import { config } from "../config";
import { prisma } from "../db";
import { ANY } from "../lib/constants";
import { dayDate } from "../lib/dates";
import { fail } from "../lib/errors";
import { burnPasswordCheck, hashPassword, verifyPassword } from "../lib/password";
import { publicRoute, route } from "../lib/route";
import { serializeUser, userInclude } from "../lib/serializers";
import {
  issueRefreshToken, revokeAllRefreshTokens, revokeRefreshToken, rotateRefreshToken, signAccessToken, type ClientMeta, type IssuedRefresh,
} from "../lib/tokens";
import { emailOf, isBlank, normPhone, optDay, optText, text } from "../lib/validate";
import { limit } from "../middleware/rateLimit";

export const authRouter = Router();

const SESSION_EXPIRED = "Sessiya muddati tugadi. Qaytadan kiring.";

const clientMeta = (req: Request): ClientMeta => ({ ip: req.ip, userAgent: req.get("user-agent") });

/* ───────── Refresh cookie ───────── */

const cookieBase = () => ({
  httpOnly: true,
  secure: config.cookie.secure,
  sameSite: config.cookie.sameSite,
  path: config.cookie.path,
});
const setRefreshCookie = (res: Response, r: IssuedRefresh) => {
  res.cookie(config.cookie.name, r.token, { ...cookieBase(), expires: r.expiresAt });
};
const clearRefreshCookie = (res: Response) => {
  res.clearCookie(config.cookie.name, cookieBase());
};

/**
 * Refresh token manbasi: so'rov tanasidagi `refreshToken` (cookie ishlatmaydigan mijozlar) yoki httpOnly cookie.
 * Cookie bilan kelgan so'rov faqat `Content-Type: application/json` bo'lsa qabul qilinadi (oddiy cross-site forma
 * POST'lari CSRF qila olmasligi uchun: JSON content-type CORS preflight talab qiladi).
 */
function refreshSource(req: Request, body: Record<string, unknown>): { raw: string | null; viaBody: boolean } {
  const fromBody = typeof body.refreshToken === "string" && body.refreshToken ? body.refreshToken : null;
  if (fromBody) return { raw: fromBody, viaBody: true };
  const fromCookie = req.cookies?.[config.cookie.name];
  if (typeof fromCookie === "string" && fromCookie) {
    if (!req.is("application/json")) fail(400, "So'rov noto'g'ri");
    return { raw: fromCookie, viaBody: false };
  }
  return { raw: null, viaBody: false };
}

/* ───────── Endpointlar ───────── */

authRouter.post("/login", limit("login"), publicRoute(async (c) => {
  const b = c.body;
  if (isBlank(b.phone)) fail(400, "Telefon raqam kiritilmagan");
  if (isBlank(b.password)) fail(400, "Parol kiritilmagan");
  const phone = normPhone(b.phone);
  const pass = String(b.password);
  const u = await prisma.user.findUnique({ where: { phone }, include: userInclude });
  let ok = false;
  if (u) ok = await verifyPassword(pass, u.passwordHash);
  else await burnPasswordCheck(pass);
  if (!u || !u.active || !ok) fail(401, "Telefon raqam yoki parol noto'g'ri");

  const token = signAccessToken(u);
  const refresh = await issueRefreshToken(u.id, clientMeta(c.req));
  setRefreshCookie(c.res, refresh);
  // `returnRefreshToken: true` — cookie ishlatmaydigan mijozlar (mobil ilova, skriptlar) refresh tokenni javob tanasida oladi
  return { token, user: serializeUser(u), ...(b.returnRefreshToken === true ? { refreshToken: refresh.token } : {}) };
}));

authRouter.post("/refresh", publicRoute(async (c) => {
  const { raw, viaBody } = refreshSource(c.req, c.body);
  if (!raw) fail(401, "Avtorizatsiya talab qilinadi");
  const rotated = await rotateRefreshToken(raw, clientMeta(c.req));
  const user = rotated ? await prisma.user.findUnique({ where: { id: rotated.userId } }) : null;
  if (!rotated || !user || !user.active) {
    clearRefreshCookie(c.res);
    fail(401, SESSION_EXPIRED);
  }
  if (rotated.refresh) {
    if (viaBody) return { token: signAccessToken(user), refreshToken: rotated.refresh.token };
    setRefreshCookie(c.res, rotated.refresh);
  }
  return { token: signAccessToken(user) };
}));

authRouter.post("/logout", publicRoute(async (c) => {
  const { raw } = refreshSource(c.req, c.body);
  if (raw) await revokeRefreshToken(raw, "logout");
  clearRefreshCookie(c.res);
  return { ok: true };
}));

authRouter.get("/me", route(ANY, (c) => ({ user: serializeUser(c.user) })));

authRouter.patch("/me", route(ANY, async (c) => {
  const b = c.body;
  // Avval hammasini tekshiramiz, keyin yozamiz
  const patch: Prisma.UserUncheckedUpdateInput = {};
  if (b.fullName !== undefined) patch.fullName = text(b.fullName, "Ism", 2, 80);
  if (b.email !== undefined) patch.email = emailOf(b.email);
  if (b.telegram !== undefined) patch.telegram = optText(b.telegram, "Telegram", 64);
  if (b.dob !== undefined) {
    const d = optDay(b.dob, "Tug'ilgan sana");
    patch.dob = d ? dayDate(d) : null;
  }
  if (b.gender !== undefined) patch.gender = optText(b.gender, "Jins", 20);
  const user = await prisma.user.update({ where: { id: c.user.id }, data: patch, include: userInclude });
  return { user: serializeUser(user) };
}));

authRouter.post("/change-password", limit("sensitive"), route(ANY, async (c) => {
  const current: unknown = c.body.currentPassword;
  if (typeof current !== "string" || !(await verifyPassword(current, c.user.passwordHash))) fail(400, "Joriy parol noto'g'ri");
  const next = String(c.body.newPassword ?? "");
  if (next.length < 4) fail(400, "Yangi parol kamida 4 belgidan iborat bo'lishi kerak");
  if (next.length > 100) fail(400, "Yangi parol juda uzun");
  if (next === current) fail(400, "Yangi parol joriy paroldan farq qilishi kerak");

  const passwordHash = await hashPassword(next);
  await prisma.user.update({ where: { id: c.user.id }, data: { passwordHash } });
  // Boshqa qurilmalardagi sessiyalar tugatiladi; joriy sessiya (cookie bo'yicha) saqlanadi
  const cookie: unknown = c.req.cookies?.[config.cookie.name];
  const bodyToken: unknown = c.body.refreshToken;
  const keep = typeof bodyToken === "string" && bodyToken ? bodyToken : typeof cookie === "string" ? cookie : undefined;
  await revokeAllRefreshTokens(c.user.id, "password", keep);
  return { ok: true };
}));
