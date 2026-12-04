import { Prisma } from "@prisma/client";

/** P2002 (unique constraint). `field` berilsa — shu ustun/indeks nomi `meta.target` ichida bo'lishi kerak. */
export function isUniqueViolation(e: unknown, field?: string): boolean {
  if (!(e instanceof Prisma.PrismaClientKnownRequestError) || e.code !== "P2002") return false;
  if (!field) return true;
  const target = e.meta?.target;
  const list = Array.isArray(target) ? target.map(String) : typeof target === "string" ? [target] : [];
  return list.some((t) => t.includes(field));
}
