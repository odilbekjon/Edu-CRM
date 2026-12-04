// Umumiy kalit/qiymat ombori: brauzerda (localStorage) turgan UI sozlamalarining server nusxasi. Mock'da yo'q (frontend-only).
// Router "/app-data" ga ulangan (src/routes.ts).
//
//   GET /app-data/:key        ANY      -> { key, value: <json | null>, updatedAt: <ISO | null> }  (hali yozilmagan kalit: 200 + value null)
//   PUT /app-data/:key {value} MANAGE   -> { key, value, updatedAt }   (upsert; oxirgi yozuv yutadi; updatedById = chaqiruvchi)
//                              (group_comments:* va teacher_notes:* uchun TEACHING)
//
// Ruxsat etilgan kalitlar (boshqasi 400 "Kalit noto'g'ri"):
//   massiv:  holidays, archive_reasons, forms, blog, tags, group_comments:<id>, teacher_notes:<id>
//   obyekt:  salaries, general_settings, grade_settings, group_discounts:<id>
// <id> — musbat butun son (Postgres INTEGER chegarasigacha, bosh nolsiz). group_*:<id> uchun guruh, teacher_notes:<id> uchun
// o'qituvchi (role = teacher) mavjud bo'lishi kerak (GET va PUT ikkalasida ham, 404). O'qituvchi group_comments:<id> ni faqat
// o'z guruhi uchun o'qiy/yoza oladi (groupAccess, 403 "Ruxsat yo'q"); boshqa kalitlarni o'qishi mumkin, yoza olmaydi (403).
//
// Qiymat: massiv yoki obyekt (null/son/satr/mantiqiy emas), JSON ko'rinishida <= 200 000 bayt, chuqurligi <= 32, matnlarida
// NUL belgisi va juft bo'lmagan surrogatlar yo'q (JSONB ularni rad etadi -> aks holda 500 bo'lardi).
import { Router } from "express";
import type { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { ANY, INT_MAX, TEACHING } from "../lib/constants";
import { fail } from "../lib/errors";
import { route } from "../lib/route";
import type { UserRow } from "../lib/serializers";
import { groupAccess } from "./attendance";

export const appDataRouter = Router();

export const MAX_VALUE_BYTES = 200_000;
const MAX_DEPTH = 32;

type Shape = "array" | "object";
type Scoped = "group_comments" | "group_discounts" | "teacher_notes";
interface KeySpec {
  key: string;
  shape: Shape;
  /** true — o'qituvchi ham yoza oladi (aks holda faqat MANAGE) */
  teaching: boolean;
  scope?: Scoped;
  id?: number;
}

const STATIC_KEYS = new Map<string, Shape>([
  ["holidays", "array"],
  ["archive_reasons", "array"],
  ["forms", "array"],
  ["blog", "array"],
  ["tags", "array"],
  ["salaries", "object"],
  ["general_settings", "object"],
  ["grade_settings", "object"],
]);

const SCOPED_KEYS = new Map<Scoped, { shape: Shape; teaching: boolean }>([
  ["group_comments", { shape: "array", teaching: true }],
  ["group_discounts", { shape: "object", teaching: false }],
  ["teacher_notes", { shape: "array", teaching: true }],
]);

const SCOPED_RE = /^(group_comments|group_discounts|teacher_notes):([1-9]\d{0,9})$/;

/** NUL belgisi yoki juft bo'lmagan UTF-16 surrogat (u-bayroqsiz: kod birliklari bo'yicha) */
const BAD_CHARS_RE = /\u0000|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;

function parseKey(raw: string): KeySpec {
  const shape = STATIC_KEYS.get(raw);
  if (shape) return { key: raw, shape, teaching: false };
  const m = SCOPED_RE.exec(raw);
  if (m) {
    const id = Number(m[2]);
    const scope = m[1] as Scoped;
    if (id <= INT_MAX) return { key: raw, id, scope, ...SCOPED_KEYS.get(scope)! };
  }
  return fail(400, "Kalit noto'g'ri");
}

/** Kalit bog'langan yozuv mavjudligi (va o'qituvchi uchun guruh egaligi) */
async function checkRefs(user: UserRow, k: KeySpec): Promise<void> {
  if (k.scope === "group_comments") {
    await groupAccess(user, k.id!);
  } else if (k.scope === "group_discounts") {
    if (!(await prisma.group.findUnique({ where: { id: k.id! }, select: { id: true } }))) fail(404, "Guruh topilmadi");
  } else if (k.scope === "teacher_notes") {
    if (!(await prisma.user.findFirst({ where: { id: k.id!, role: "teacher" }, select: { id: true } }))) fail(404, "O'qituvchi topilmadi");
  }
}

/** JSONB qabul qilmaydigan / ma'nosiz qiymatlarni (chuqurlik, NUL, juft bo'lmagan surrogat, cheksiz son) oldindan rad etadi */
function scan(v: unknown, depth: number): void {
  if (typeof v === "string") {
    if (BAD_CHARS_RE.test(v)) fail(400, "Qiymatda yaroqsiz belgi bor");
  } else if (typeof v === "number") {
    if (!Number.isFinite(v)) fail(400, "Qiymatda yaroqsiz son bor");
  } else if (v !== null && typeof v === "object") {
    if (depth >= MAX_DEPTH) fail(400, "Qiymat juda murakkab (ichma-ich chuqur)");
    if (Array.isArray(v)) {
      for (const x of v) scan(x, depth + 1);
    } else {
      for (const [key, x] of Object.entries(v)) {
        scan(key, depth + 1);
        scan(x, depth + 1);
      }
    }
  }
}

function valueOf(body: Record<string, unknown>, shape: Shape): Prisma.InputJsonValue {
  if (!Object.prototype.hasOwnProperty.call(body, "value")) fail(400, "Qiymat kerak");
  const v = body.value;
  if (v === null || typeof v !== "object") fail(400, "Qiymat massiv yoki obyekt bo'lishi kerak");
  if (shape === "array" && !Array.isArray(v)) fail(400, "Qiymat massiv bo'lishi kerak");
  if (shape === "object" && Array.isArray(v)) fail(400, "Qiymat obyekt bo'lishi kerak");
  scan(v, 0);
  if (Buffer.byteLength(JSON.stringify(v)) > MAX_VALUE_BYTES) fail(400, "Qiymat juda katta");
  return v as Prisma.InputJsonValue;
}

const out = (key: string, row: { value: Prisma.JsonValue; updatedAt: Date } | null) => ({
  key,
  value: row ? row.value : null,
  updatedAt: row ? row.updatedAt.toISOString() : null,
});

appDataRouter.get("/:key", route(ANY, async (c) => {
  const k = parseKey(c.params.key);
  await checkRefs(c.user, k);
  return out(k.key, await prisma.appData.findUnique({ where: { key: k.key }, select: { value: true, updatedAt: true } }));
}));

appDataRouter.put("/:key", route(TEACHING, async (c) => {
  const k = parseKey(c.params.key);
  if (c.user.role === "teacher" && !k.teaching) fail(403, "Bu amal uchun ruxsat yo'q");
  const value = valueOf(c.body, k.shape);
  await checkRefs(c.user, k);
  const row = await prisma.appData.upsert({
    where: { key: k.key },
    create: { key: k.key, value, updatedById: c.user.id },
    update: { value, updatedById: c.user.id },
    select: { value: true, updatedAt: true },
  });
  return out(k.key, row);
}));
