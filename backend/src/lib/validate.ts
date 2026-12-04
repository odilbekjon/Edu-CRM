// Validatsiya yordamchilari — frontend/src/api/mock/routes.ts (≈28–130-qatorlar) dan AYNAN ko'chirilgan.
// Xabarlar (o'zbekcha) mock bilan so'zma-so'z bir xil bo'lishi SHART: UI ularni foydalanuvchiga ko'rsatadi.
//
// Yagona ongli farq: `idOf` Postgres INTEGER chegarasidan (2 147 483 647) katta id'ni ham "noto'g'ri" deb hisoblaydi
// (aks holda Prisma 500 xato tashlardi; mock'da bunday id "topilmadi" bo'lardi — ikkalasi ham 400).
//
// Barcha funksiyalar sinxron; xato bo'lsa `fail(400, ...)` tashlaydi.

import { fail } from "./errors";
import { INT_MAX, MAX_AMOUNT } from "./constants";

export const isBlank = (v: unknown) => v === undefined || v === null || v === "";

export const normPhone = (raw: unknown) => {
  const d = String(raw ?? "").replace(/\D/g, "");
  return d.length > 9 && d.startsWith("998") ? d.slice(3) : d;
};

export const text = (v: unknown, label: string, min = 1, max = 120): string => {
  const t = typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "";
  if (t.length < min) fail(400, min <= 1 ? `${label} kerak` : `${label} kamida ${min} belgi bo'lishi kerak`);
  if (t.length > max) fail(400, `${label} ${max} belgidan oshmasligi kerak`);
  return t;
};

export const optText = (v: unknown, label: string, max = 500): string | null => {
  if (isBlank(v)) return null;
  const t = String(v).trim();
  if (t.length > max) fail(400, `${label} ${max} belgidan oshmasligi kerak`);
  return t || null;
};

/** So'm: butun son, chekli, (allowZero bo'lmasa) 0 dan katta. Natija Number (≤ 1e11); bazaga `BigInt(n)` bilan yoziladi. */
export const money = (v: unknown, label = "Summa", allowZero = false): number => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  if (!Number.isFinite(n) || n < 0 || (!allowZero && n === 0)) {
    fail(400, allowZero ? `${label} manfiy bo'lmasligi kerak` : `${label} 0 dan katta bo'lishi kerak`);
  }
  if (n > MAX_AMOUNT) fail(400, `${label} juda katta`);
  return Math.round(n);
};

export const intIn = (v: unknown, label: string, min: number, max: number): number => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  if (!Number.isInteger(n) || n < min || n > max) fail(400, `${label} ${min} dan ${max} gacha butun son bo'lishi kerak`);
  return n;
};

/** "YYYY-MM-DD" satrini tekshiradi va o'zini qaytaradi (bazaga yozishda `dayDate()` bilan Date'ga aylantiring) */
export const dayOf = (v: unknown, label = "Sana"): string => {
  if (isBlank(v)) fail(400, `${label} kerak`);
  const s = typeof v === "string" ? v : "";
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00Z`) : null;
  if (!d || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) fail(400, `${label} YYYY-MM-DD ko'rinishida bo'lishi kerak`);
  return s;
};

export const optDay = (v: unknown, label: string): string | null => (isBlank(v) ? null : dayOf(v, label));

export const periodOf = (v: unknown): string => {
  const s = typeof v === "string" ? v : "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(s)) fail(400, "Davr YYYY-MM ko'rinishida bo'lishi kerak");
  return s;
};

export const timeOf = (v: unknown): string => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(v ?? "").trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) fail(400, "Dars vaqti SS:DD ko'rinishida bo'lishi kerak (masalan 09:00)");
  return `${m[1].padStart(2, "0")}:${m[2]}`;
};

export const numIn = (v: unknown, label: string, min: number, max: number): number => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  if (!Number.isFinite(n) || n < min || n > max) fail(400, `${label} ${min} dan ${max} gacha bo'lishi kerak`);
  return Math.round(n * 100) / 100;
};

export const idOf = (v: unknown, label: string): number => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  if (!Number.isSafeInteger(n) || n <= 0 || n > INT_MAX) fail(400, `${label} noto'g'ri`);
  return n;
};

export const pick = <T extends string>(v: unknown, list: readonly T[], label: string): T =>
  list.includes(v as T) ? (v as T) : fail(400, `${label} noto'g'ri`);

export const emailOf = (v: unknown): string | null => {
  const t = optText(v, "Email", 120);
  if (t && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) fail(400, "Email noto'g'ri");
  return t;
};

export const tagsOf = (v: unknown): string[] => {
  if (!Array.isArray(v)) fail(400, "Teglar ro'yxat bo'lishi kerak");
  if (v.length > 10) fail(400, "Teglar soni 10 tadan oshmasligi kerak");
  return v.map((t) => text(t, "Teg", 1, 30));
};

export const phoneOf = (v: unknown): string => {
  const p = normPhone(v);
  if (p.length !== 9) fail(400, "Telefon raqam 9 ta raqamdan iborat bo'lishi kerak");
  return p;
};

/**
 * URL parametri / query'dagi id (mock'dagi `Number(c.params.id)` o'rnida). Yaroqsiz bo'lsa (NaN, 0, manfiy, kasr,
 * INTEGER chegarasidan katta) `null` qaytaradi — handler o'zining 404 xabarini beradi ("Guruh topilmadi" va h.k.).
 * Prisma'ga hech qachon xom `Number(params.id)` bermang: NaN / juda katta son 500 xatoga olib keladi.
 */
export const paramId = (v: unknown): number | null => {
  const s = typeof v === "number" ? String(v) : typeof v === "string" ? v.trim() : "";
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return n > 0 && n <= INT_MAX ? n : null;
};

/**
 * Ro'yxat filtri uchun query'dagi id (mock: `bid = q ? Number(q) : undefined` va `!bid || x.branchId === bid`).
 *   undefined -> filtr yo'q (bo'sh, NaN yoki 0 bo'lsa mock'dagidek e'tiborsiz qoldiriladi)
 *   null      -> hech narsa mos kelmaydi (manfiy / kasr / INTEGER chegarasidan katta)
 *   number    -> shu id bo'yicha filtr
 */
export const queryId = (v: string | undefined): number | undefined | null => {
  if (!v) return undefined;
  const n = Number(v);
  if (!n) return undefined;
  return Number.isSafeInteger(n) && n > 0 && n <= INT_MAX ? n : null;
};
