import jwt from "jsonwebtoken";
import request from "supertest";
import type { Role } from "@prisma/client";
import { createApp } from "../src/app";
import { config } from "../src/config";
import { prisma } from "../src/db";
import { hashPassword } from "../src/lib/password";
import { seedDemo } from "../src/seed/demo";

const HIGH = 1_000_000;
/** Cheklovsiz (yuqori limitli) ilova: testlar tezlik chegarasiga urilmasin */
export const app = createApp({ limits: { api: HIGH, login: HIGH, sensitive: HIGH, applications: HIGH } });
export const http = () => request(app);

export const CEO = { phone: "915179774", password: "1111" };
export const TEACHER = { phone: "939866676", password: "1111" }; // Pardayev Jahongir (guruhlari bor)
export const FREE_TEACHER = { phone: "913456789", password: "1111" }; // Karimov Ulugbek (guruhsiz)

/** Bazani tozalab, demo ma'lumotlarni qayta yuklaydi (id hisoblagichlari ham 1 dan) */
export async function resetDb(): Promise<void> {
  const rows = await prisma.$queryRaw<Array<{ tablename: string }>>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${rows.map((r) => `"${r.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
  await prisma.$transaction((tx) => seedDemo(tx), { timeout: 60_000 });
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

export async function login(phone: string, password = "1111"): Promise<string> {
  const res = await http().post("/api/auth/login").send({ phone, password });
  if (res.status !== 200) throw new Error(`login failed (${res.status}): ${JSON.stringify(res.body)}`);
  return res.body.token as string;
}

let counter = 0;
export async function makeUser(role: Role, o: { password?: string; fullName?: string; active?: boolean; branchId?: number | null } = {}) {
  counter++;
  const phone = String(900_000_000 + counter);
  const password = o.password ?? "1111";
  const u = await prisma.user.create({
    data: {
      uid: String(5_000_000 + counter), fullName: o.fullName ?? `Test ${role} ${counter}`, phone, passwordHash: await hashPassword(password),
      role, active: o.active ?? true, branchId: o.branchId ?? null,
    },
  });
  return { id: u.id, phone, password, role };
}

/** Berilgan rol uchun foydalanuvchi yaratib, tizimga kiradi */
export async function asRole(role: Role) {
  const u = await makeUser(role);
  return { ...u, token: await login(u.phone, u.password) };
}

/** Muddati o'tgan access token (to'g'ri imzo bilan) */
export const expiredToken = (userId: number, tokenVersion = 0) =>
  jwt.sign({ tv: tokenVersion }, config.jwtSecret, { algorithm: "HS256", subject: String(userId), issuer: "edu-crm", expiresIn: -10 });

export const cookieOf = (res: { headers: Record<string, unknown> }): string => {
  const raw = res.headers["set-cookie"] as string[] | undefined;
  const c = raw?.find((x) => x.startsWith(`${config.cookie.name}=`));
  if (!c) throw new Error("refresh cookie not set");
  return c.split(";")[0];
};
