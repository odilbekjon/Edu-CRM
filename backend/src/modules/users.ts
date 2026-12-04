// Foydalanuvchilar (xodimlar): GET/POST /users, PATCH/DELETE /users/:id  (mock: routes.ts "— Foydalanuvchilar —")
import { Router } from "express";
import type { Prisma, Role } from "@prisma/client";
import { prisma } from "../db";
import { ADMINS, ANY, MANAGE, PRIVILEGED, ROLES } from "../lib/constants";
import { dayDate } from "../lib/dates";
import { fail } from "../lib/errors";
import { hashPassword, randomTemporaryPassword } from "../lib/password";
import { isUniqueViolation } from "../lib/prisma-errors";
import { route, type Query } from "../lib/route";
import { matchesQuery, normQuery } from "../lib/search";
import { serializeUser, userInclude, type UserRow } from "../lib/serializers";
import { revokeAllRefreshTokens } from "../lib/tokens";
import { emailOf, isBlank, numIn, optDay, optText, paramId, phoneOf, pick, queryId, text } from "../lib/validate";
import { branchRef } from "./refs";

export const usersRouter = Router();

/** Oxirgi faol CEO tekshiruvi poyga holatiga tushmasligi uchun (bir vaqtda ikki CEO'ni olib tashlash) */
const CEO_LOCK = 7001;

const findUser = async (idParam: string): Promise<UserRow> => {
  const id = paramId(idParam);
  const u = id === null ? null : await prisma.user.findUnique({ where: { id }, include: userInclude });
  return u ?? fail(404, "Foydalanuvchi topilmadi");
};

/** Tasodifiy 7 xonali uid; band bo'lsa qayta tanlaydi, oxirida ketma-ket qidiradi — cheksiz sikl bo'lmaydi */
async function newUid(): Promise<string> {
  for (let i = 0; i < 50; i++) {
    const uid = String(1_000_000 + Math.floor(Math.random() * 8_999_999));
    if (!(await prisma.user.findUnique({ where: { uid }, select: { id: true } }))) return uid;
  }
  let n = 1_000_000 + (await prisma.user.count());
  while (await prisma.user.findUnique({ where: { uid: String(n) }, select: { id: true } })) n++;
  return String(n);
}

usersRouter.get("/", route(ANY, async (c) => {
  const { role, q, branchId } = c.query as Query;
  if (role && !(ROLES as readonly string[]).includes(role)) return [];
  const bid = queryId(branchId);
  if (bid === null) return [];
  const t = normQuery(q);
  const rows = await prisma.user.findMany({
    where: { ...(role ? { role: role as Role } : {}), ...(bid ? { branchId: bid } : {}) },
    include: userInclude,
    orderBy: { id: "asc" },
  });
  return rows.filter((u) => matchesQuery(t, u.fullName, u.phone)).map(serializeUser);
}));

usersRouter.post("/", route(MANAGE, async (c) => {
  const b = c.body;
  const phone = phoneOf(b.phone);
  const fullName = text(b.fullName, "Ism", 2, 80);
  if (await prisma.user.findUnique({ where: { phone }, select: { id: true } })) fail(409, "Bunday telefon raqamli xodim allaqachon mavjud");
  const role = isBlank(b.role) ? "teacher" : pick(b.role, ROLES, "Rol");
  if (PRIVILEGED.includes(role) && c.user.role !== "ceo") fail(403, "CEO/admin rolini faqat CEO yarata oladi");
  const password = isBlank(b.password) ? null : text(b.password, "Parol", 4, 100);
  const percent = isBlank(b.percent) ? null : numIn(b.percent, "Foiz", 0, 100);
  const email = emailOf(b.email);
  const telegram = optText(b.telegram, "Telegram", 64);
  const dob = optDay(b.dob, "Tug'ilgan sana");
  const gender = optText(b.gender, "Jins", 20);
  const branchId = await branchRef(b.branchId);

  const tempPassword = password ?? randomTemporaryPassword();
  const passwordHash = await hashPassword(tempPassword);
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const user = await prisma.user.create({
        data: {
          uid: await newUid(), fullName, phone, passwordHash, email, telegram, role,
          dob: dob ? dayDate(dob) : null, gender, percent, active: true, branchId,
        },
        include: userInclude,
      });
      return { ...serializeUser(user), ...(password ? {} : { temporaryPassword: tempPassword }) };
    } catch (e) {
      if (isUniqueViolation(e, "phone")) fail(409, "Bunday telefon raqamli xodim allaqachon mavjud");
      if (isUniqueViolation(e, "uid")) continue; // boshqa so'rov shu uid'ni band qildi — yangisini tanlaymiz
      throw e;
    }
  }
  return fail(500, "Ichki xatolik yuz berdi. Sahifani yangilab, qayta urinib ko'ring.");
}));

usersRouter.patch("/:id", route(MANAGE, async (c) => {
  const u = await findUser(c.params.id);
  const actor = c.user;
  const b = c.body;
  const isSelf = u.id === actor.id;
  // CEO/admin hisoblarini faqat CEO o'zgartira oladi (aks holda manager o'zini CEO qilib qo'yishi yoki CEO parolini almashtirishi mumkin edi)
  if (PRIVILEGED.includes(u.role) && actor.role !== "ceo" && !isSelf) fail(403, "CEO/admin ma'lumotlarini faqat CEO o'zgartira oladi");

  const patch: Prisma.UserUncheckedUpdateInput = {};
  let newPassword: string | undefined;
  let role: Role | undefined;
  let active: boolean | undefined;
  if (b.phone !== undefined) {
    const p = phoneOf(b.phone);
    const dup = await prisma.user.findFirst({ where: { phone: p, id: { not: u.id } }, select: { id: true } });
    if (dup) fail(409, "Bunday telefon raqam allaqachon mavjud");
    patch.phone = p;
  }
  if (b.fullName !== undefined) patch.fullName = text(b.fullName, "Ism", 2, 80);
  if (b.telegram !== undefined) patch.telegram = optText(b.telegram, "Telegram", 64);
  if (b.dob !== undefined) {
    const d = optDay(b.dob, "Tug'ilgan sana");
    patch.dob = d ? dayDate(d) : null;
  }
  if (b.gender !== undefined) patch.gender = optText(b.gender, "Jins", 20);
  if (b.percent !== undefined) patch.percent = isBlank(b.percent) ? null : numIn(b.percent, "Foiz", 0, 100);
  if (b.branchId !== undefined) patch.branchId = await branchRef(b.branchId);
  if (b.email !== undefined) patch.email = emailOf(b.email);
  if (b.password) newPassword = text(b.password, "Parol", 4, 100);
  if (b.role !== undefined && b.role !== u.role) {
    const r = pick(b.role, ROLES, "Rol");
    if (isSelf) fail(400, "O'z rolingizni o'zgartira olmaysiz");
    if ((PRIVILEGED.includes(r) || PRIVILEGED.includes(u.role)) && actor.role !== "ceo") fail(403, "CEO/admin rolini faqat CEO bera oladi");
    role = r;
    patch.role = r;
  }
  if (b.active !== undefined) {
    if (typeof b.active !== "boolean") fail(400, "Holat noto'g'ri");
    if (!b.active && isSelf) fail(400, "O'zingizni faolsizlantira olmaysiz");
    active = b.active;
    patch.active = b.active;
  }
  if (newPassword !== undefined) {
    patch.passwordHash = await hashPassword(newPassword);
    // Boshqa birovning parolini almashtirganda uning amaldagi access tokenlari ham bekor bo'ladi
    if (!isSelf) patch.tokenVersion = { increment: 1 };
  }

  // Oxirgi faol CEO'ni yo'qotib bo'lmaydi (tizimga hech kim kira olmay qolardi)
  const risksLastCeo = u.role === "ceo" && u.active && ((role && role !== "ceo") || active === false);
  let updated: UserRow;
  try {
    updated = await prisma.$transaction(async (tx) => {
      if (risksLastCeo) {
        await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(${CEO_LOCK})`);
        const others = await tx.user.count({ where: { id: { not: u.id }, role: "ceo", active: true } });
        if (others === 0) fail(409, "Oxirgi faol CEO'ni o'zgartirib bo'lmaydi");
      }
      return tx.user.update({ where: { id: u.id }, data: patch, include: userInclude });
    });
  } catch (e) {
    if (isUniqueViolation(e, "phone")) fail(409, "Bunday telefon raqam allaqachon mavjud");
    throw e;
  }
  if (active === false || (newPassword !== undefined && !isSelf)) await revokeAllRefreshTokens(u.id, "admin");
  return serializeUser(updated);
}));

usersRouter.delete("/:id", route(ADMINS, async (c) => {
  const u = await findUser(c.params.id);
  if (u.id === c.user.id) fail(400, "O'zingizni o'chira olmaysiz");
  if (PRIVILEGED.includes(u.role) && c.user.role !== "ceo") fail(403, "CEO/admin foydalanuvchini faqat CEO o'chira oladi");
  await prisma.$transaction(async (tx) => {
    if (u.role === "ceo" && u.active) {
      await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(${CEO_LOCK})`);
      const others = await tx.user.count({ where: { id: { not: u.id }, role: "ceo", active: true } });
      if (others === 0) fail(409, "Oxirgi faol CEO'ni o'chirib bo'lmaydi");
    }
    if ((await tx.group.count({ where: { teacherId: u.id } })) > 0) {
      fail(409, "Bu o'qituvchining guruhlari bor. Avval guruhlarni boshqa o'qituvchiga o'tkazing.");
    }
    // Bog'liq yozuvlar (FK): shaxsiy eslatma/bildirishnomalar o'chadi (CASCADE), tayinlangan eslatmalar egasiz qoladi,
    // to'lov/yechim muallifi tarix uchun saqlanadi (created_by = NULL), refresh tokenlar o'chadi.
    await tx.user.delete({ where: { id: u.id } });
  });
}));
