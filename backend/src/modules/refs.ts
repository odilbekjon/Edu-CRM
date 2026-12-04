// Boshqa jadvallarga havolalarni tekshiruvchi yordamchilar (mock: routes.ts dagi branchRef / courseRef / userRef / ...).
// Bir nechta modul ishlatadi; yangilarini (courseRef, userRef, studentRef, groupRef) shu yerga qo'shing.
import { prisma } from "../db";
import { fail } from "../lib/errors";
import { idOf, isBlank } from "../lib/validate";

/** Bo'sh -> null; yaroqsiz id -> 400 "Filial noto'g'ri"; mavjud emas -> 400 "Filial topilmadi" */
export async function branchRef(v: unknown): Promise<number | null> {
  if (isBlank(v)) return null;
  const id = idOf(v, "Filial");
  if (!(await prisma.branch.findUnique({ where: { id }, select: { id: true } }))) fail(400, "Filial topilmadi");
  return id;
}

/** Bo'sh -> null; yaroqsiz id -> 400 "Kurs noto'g'ri"; mavjud emas -> 400 "Kurs topilmadi" */
export async function courseRef(v: unknown): Promise<number | null> {
  if (isBlank(v)) return null;
  const id = idOf(v, "Kurs");
  if (!(await prisma.course.findUnique({ where: { id }, select: { id: true } }))) fail(400, "Kurs topilmadi");
  return id;
}

/** Xodim havolasi: mavjud emas -> 400 "Xodim topilmadi" */
export async function userRef(v: unknown): Promise<number | null> {
  if (isBlank(v)) return null;
  const id = idOf(v, "Xodim");
  if (!(await prisma.user.findUnique({ where: { id }, select: { id: true } }))) fail(400, "Xodim topilmadi");
  return id;
}

/** O'quvchi havolasi (o'chirilmagan o'quvchi): mavjud emas -> 400 "O'quvchi topilmadi" */
export async function studentRef(v: unknown): Promise<number | null> {
  if (isBlank(v)) return null;
  const id = idOf(v, "O'quvchi");
  if (!(await prisma.student.findFirst({ where: { id, deletedAt: null }, select: { id: true } }))) fail(400, "O'quvchi topilmadi");
  return id;
}

/** Guruh havolasi: mavjud emas -> 400 "Guruh topilmadi" */
export async function groupRef(v: unknown): Promise<number | null> {
  if (isBlank(v)) return null;
  const id = idOf(v, "Guruh");
  if (!(await prisma.group.findUnique({ where: { id }, select: { id: true } }))) fail(400, "Guruh topilmadi");
  return id;
}
