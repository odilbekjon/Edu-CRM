// Sana yordamchilari.
//
// 1) @db.Date ustunlari <-> "YYYY-MM-DD" satrlari (`dayDate` / `dayStr`). Prisma sana ustunini UTC yarim tun Date sifatida beradi.
// 2) "Bugun" / oy chegaralari — BIZNES vaqt zonasida (APP_TIMEZONE, default Asia/Tashkent). Mock brauzerning lokal vaqtidan
//    foydalangan; server UTC'da ishlaydi, shuning uchun `new Date().toISOString().slice(0,10)` ISHLATMANG (00:00–05:00 oralig'ida
//    kechagi sana chiqib qoladi). Har doim `todayISO()` / `daysAgo()` / `monthKeyAgo()` dan foydalaning.

import { config } from "../config";

/** "YYYY-MM-DD" -> Date (UTC yarim tun). Satr oldindan `dayOf()` bilan tekshirilgan bo'lishi kerak. */
export const dayDate = (s: string): Date => new Date(`${s}T00:00:00Z`);

/** @db.Date ustunini "YYYY-MM-DD" satriga o'giradi (null -> null) */
export function dayStr(d: Date): string;
export function dayStr(d: Date | null | undefined): string | null;
export function dayStr(d: Date | null | undefined): string | null {
  return d ? d.toISOString().slice(0, 10) : null;
}

const formatters = new Map<string, Intl.DateTimeFormat>();
const dayFormatter = (tz: string) => {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
    formatters.set(tz, f);
  }
  return f;
};

/** Biznes vaqt zonasidagi bugungi sana: "YYYY-MM-DD" */
export const todayISO = (now: Date = new Date(), tz: string = config.timezone): string => dayFormatter(tz).format(now);

/** Biznes vaqt zonasidagi sana, `n` kun oldin ("YYYY-MM-DD"). Manfiy `n` — kelajak. */
export const daysAgo = (n: number, now: Date = new Date(), tz: string = config.timezone): string => {
  const d = dayDate(todayISO(now, tz));
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};

/** Biznes vaqt zonasidagi oy kaliti "YYYY-MM", `monthsAgo` oy oldin */
export const monthKeyAgo = (monthsAgo = 0, now: Date = new Date(), tz: string = config.timezone): string => {
  const [y, m] = todayISO(now, tz).split("-").map(Number);
  const idx = y * 12 + (m - 1) - monthsAgo;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
};

const partsFormatters = new Map<string, Intl.DateTimeFormat>();
function tzOffsetMs(tz: string, at: Date): number {
  let f = partsFormatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    });
    partsFormatters.set(tz, f);
  }
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second));
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** Biznes vaqt zonasidagi "YYYY-MM-DD" kunining boshlanish onini (UTC Date) qaytaradi. Masalan, "bu oy boshi": `startOfDay(`${monthKeyAgo(0)}-01`)`. */
export const startOfDay = (day: string, tz: string = config.timezone): Date => {
  const guess = dayDate(day).getTime();
  return new Date(guess - tzOffsetMs(tz, new Date(guess)));
};
