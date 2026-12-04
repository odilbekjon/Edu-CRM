// Serializatorlar uchun umumiy yordamchilar va foydalanuvchi serializatori.
//
// ───────── SERIALIZATOR NAMUNASI (har bir modul shunday yozadi) ─────────
//  1. Modul o'zining `include`/`select` obyektini `satisfies Prisma.XInclude` bilan e'lon qiladi (kerakli bog'lanishlar bitta so'rovda).
//  2. `type XRow = Prisma.XGetPayload<{ include: typeof xInclude }>`.
//  3. `serializeX(row: XRow)` — OCHIQ obyekt literali qaytaradi: mock'dagi serializator bilan aynan bir xil kalitlar, ro'yxat
//     tartibi ham bir xil. Hech qachon `...row` bilan Prisma qatorini to'g'ridan-to'g'ri chiqarmang:
//        - BigInt (pul, balans)        -> num(row.amount)      (Number; JSON.stringify BigInt'ni ko'tarmaydi)
//        - @db.Date (sana)             -> dayStr(row.date)     ("YYYY-MM-DD", null bo'lsa null)
//        - Timestamptz                 -> row.createdAt.toISOString()
//        - passwordHash/tokenVersion/deletedAt kabi ichki ustunlar HECH QACHON chiqmaydi
//        - bog'liq obyekt              -> refName(row.branch) => { id, name } | null
//  4. Handler serializatorni chaqirib qaytaradi: `return serializeX(row)` (route() uni JSON qiladi; `undefined` -> 204).
//  (Zaxira: Express "json replacer" BigInt'ni Number'ga o'giradi, lekin unga tayanmang.)

import type { Prisma } from "@prisma/client";
import { dayStr } from "./dates";

/** BigInt / number -> JSON number (pul summalari 1e11 dan oshmaydi, shuning uchun Number aniq) */
export const num = (v: bigint | number): number => Number(v);

/** { id, name } havolasi yoki null (mock: refName) */
export const refName = (x: { id: number; name: string } | null | undefined) => (x ? { id: x.id, name: x.name } : null);

/** { id, fullName } havolasi yoki null (mock: personRef) */
export const personRef = (u: { id: number; fullName: string } | null | undefined) => (u ? { id: u.id, fullName: u.fullName } : null);

/** Foydalanuvchini serializatsiya uchun yuklashda ishlatiladigan include */
export const userInclude = { branch: { select: { id: true, name: true } } } satisfies Prisma.UserInclude;
export type UserRow = Prisma.UserGetPayload<{ include: typeof userInclude }>;

export function serializeUser(u: UserRow) {
  return {
    id: u.id,
    uid: u.uid,
    fullName: u.fullName,
    phone: u.phone,
    email: u.email,
    telegram: u.telegram,
    role: u.role,
    dob: dayStr(u.dob),
    gender: u.gender,
    percent: u.percent,
    active: u.active,
    branchId: u.branchId,
    branch: refName(u.branch),
  };
}
