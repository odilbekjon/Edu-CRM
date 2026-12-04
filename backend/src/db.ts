import { Prisma, PrismaClient } from "@prisma/client";
import "./config"; // .env va DATABASE_URL tekshiruvi PrismaClient'dan oldin bajarilishi uchun

export const prisma = new PrismaClient({ log: ["warn", "error"] });

/** `prisma` yoki `prisma.$transaction(async (tx) => ...)` ichidagi `tx` — ikkalasi bilan ishlaydigan funksiyalar uchun */
export type Db = PrismaClient | Prisma.TransactionClient;

export { Prisma };
