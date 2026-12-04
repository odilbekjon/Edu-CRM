// Boshlang'ich ma'lumotlar: server ishga tushganda (SEED_DEMO / ADMIN_*) yoki `npm run seed` orqali.
//
//  - Bazada foydalanuvchi BOR bo'lsa — hech narsa qilinmaydi (idempotent, mavjud ma'lumotga tegmaydi).
//  - SEED_DEMO=true  -> to'liq demo ma'lumotlar (mock bilan bir xil; CEO 915179774 / 1111).
//  - aks holda ADMIN_PHONE + ADMIN_PASSWORD berilgan bo'lsa -> faqat birinchi CEO yaratiladi.
//  - hech biri yo'q -> ogohlantirish (tizimga hech kim kira olmaydi).
// Bir vaqtda bir nechta nusxa ishga tushsa, advisory lock tufayli faqat bittasi yozadi.

import { config } from "../config";
import { prisma } from "../db";
import { hashPassword } from "../lib/password";
import { normPhone } from "../lib/validate";
import { seedDemo } from "./demo";

const SEED_LOCK = 7002;

export type SeedResult =
  | "demo ma'lumotlar yuklandi"
  | "birinchi CEO yaratildi"
  | "o'tkazib yuborildi (bazada foydalanuvchilar bor)"
  | "ogohlantirish: foydalanuvchi yo'q — SEED_DEMO=true yoki ADMIN_PHONE/ADMIN_PASSWORD ni sozlang"
  | "xato: ADMIN_PHONE/ADMIN_PASSWORD noto'g'ri — birinchi CEO yaratilmadi";

export async function ensureSeed(opts: { demo?: boolean } = {}): Promise<SeedResult> {
  const demo = opts.demo ?? config.seedDemo;
  const admin = config.admin;
  const phone = admin.phone ? normPhone(admin.phone) : undefined;

  if (!demo) {
    if (!(await prisma.user.count())) {
      if (!admin.phone || !admin.password) {
        console.warn("[seed] Bazada foydalanuvchi yo'q va ADMIN_PHONE/ADMIN_PASSWORD berilmagan — hech kim tizimga kira olmaydi.");
        return "ogohlantirish: foydalanuvchi yo'q — SEED_DEMO=true yoki ADMIN_PHONE/ADMIN_PASSWORD ni sozlang";
      }
      if (phone?.length !== 9 || admin.password.length < 4 || admin.password.length > 100) {
        console.error("[seed] ADMIN_PHONE 9 ta raqam (masalan 901234567), ADMIN_PASSWORD 4–100 belgi bo'lishi kerak.");
        return "xato: ADMIN_PHONE/ADMIN_PASSWORD noto'g'ri — birinchi CEO yaratilmadi";
      }
    } else {
      return "o'tkazib yuborildi (bazada foydalanuvchilar bor)";
    }
  }

  const passwordHash = !demo && admin.password ? await hashPassword(admin.password) : null;

  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(${SEED_LOCK})`);
      if ((await tx.user.count()) > 0) return "o'tkazib yuborildi (bazada foydalanuvchilar bor)" as const;
      if (demo) {
        await seedDemo(tx);
        return "demo ma'lumotlar yuklandi" as const;
      }
      await tx.user.create({
        data: { uid: "1000001", fullName: admin.name, phone: phone!, passwordHash: passwordHash!, role: "ceo", active: true },
      });
      return "birinchi CEO yaratildi" as const;
    },
    { timeout: 60_000, maxWait: 30_000 },
  );
}
