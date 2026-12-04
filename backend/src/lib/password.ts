import { createHash, randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import { config } from "../config";

// Parol bcrypt bilan saqlanadi. bcrypt faqat birinchi 72 baytni hisobga oladi, validatsiya esa 100 belgigacha ruxsat beradi
// (mock bilan bir xil), shuning uchun parol avval sha256 -> base64 (44 belgi) qilinadi.
const prehash = (password: string) => createHash("sha256").update(password, "utf8").digest("base64");

export const hashPassword = (password: string, rounds: number = config.bcryptRounds): Promise<string> =>
  bcrypt.hash(prehash(password), rounds);

export const verifyPassword = (password: string, hash: string): Promise<boolean> => bcrypt.compare(prehash(password), hash);

let dummyHash: Promise<string> | null = null;
/** Mavjud bo'lmagan foydalanuvchi uchun ham bcrypt vaqti sarflansin (login'da foydalanuvchi mavjudligi vaqt orqali sezilmasin) */
export const burnPasswordCheck = async (password: string): Promise<void> => {
  dummyHash ??= hashPassword("dummy-password-for-timing");
  await verifyPassword(password, await dummyHash);
};

/** Parol berilmaganda yaratiladigan vaqtinchalik 8 xonali raqamli parol (mock bilan bir xil shakl) */
export const randomTemporaryPassword = (): string => String(randomInt(10_000_000, 99_999_999));
