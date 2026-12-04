// O'quvchi yordamchilari (mock: serializeStudent / liveStudent / removeStudents). Ishlatadi: students, leads (va payments, dashboard).
// Nomlarni o'zgartirmang — boshqa modullar import qiladi.
import type { Prisma } from "@prisma/client";
import { prisma, type Db } from "../db";
import { dayStr } from "./dates";
import { groupRefs, groupRefsInclude } from "./groups";
import { num, refName } from "./serializers";

/** Shu o'quvchi (id) uchun: faol a'zoliklar (guruh havolalari bilan), filial */
export const studentInclude = {
  branch: { select: { id: true, name: true } },
  enrollments: {
    where: { active: true },
    orderBy: { id: "asc" },
    include: { group: { include: groupRefsInclude } },
  },
} satisfies Prisma.StudentInclude;
export type StudentRow = Prisma.StudentGetPayload<{ include: typeof studentInclude }>;

/** mock: serializeStudent (ApiStudent). `groups` — faqat FAOL a'zoliklar (a'zolik id tartibida) */
export function serializeStudent(s: StudentRow) {
  return {
    id: s.id, fullName: s.fullName, phone: s.phone, phone2: s.phone2, dob: dayStr(s.dob), gender: s.gender,
    comment: s.comment, balance: num(s.balance), active: s.active, branchId: s.branchId,
    branch: refName(s.branch), createdAt: s.createdAt.toISOString(),
    groups: s.enrollments.map((e) => {
      const g = e.group;
      const refs = groupRefs(g);
      return {
        groupId: g.id, name: g.name, badge: g.badge, badgeColor: g.badgeColor, days: g.days,
        lessonStartTime: g.lessonStartTime, startDate: dayStr(g.startDate), endDate: dayStr(g.endDate), price: num(g.price),
        course: refs.course, teacher: refs.teacher, room: refs.room, branch: refs.branch, joinedAt: e.joinedAt.toISOString(),
      };
    }),
  };
}

/** mock: liveStudent — o'chirilmagan o'quvchi (oddiy qator) yoki null */
export const liveStudent = (id: number, db: Db = prisma) => db.student.findFirst({ where: { id, deletedAt: null } });

/** O'chirilmagan o'quvchini serializatsiya uchun to'liq yuklaydi (yoki null) */
export const loadStudent = (id: number, db: Db = prisma): Promise<StudentRow | null> =>
  db.student.findFirst({ where: { id, deletedAt: null }, include: studentInclude });

/** Hozirgina yozilgan o'quvchini yuklaydi (yo'q bo'lsa Prisma xatosi — chaqiruvchi shu tranzaksiyada yozgan bo'ladi) */
export const reloadStudent = (id: number, db: Db = prisma): Promise<StudentRow> =>
  db.student.findUniqueOrThrow({ where: { id }, include: studentInclude });

/** Bir xil ism (katta-kichik harfga e'tiborsiz) + telefonli o'chirilmagan o'quvchi (mock'dagi dublikat tekshiruvi) */
export async function findDuplicateStudent(db: Db, phone: string, fullName: string): Promise<{ id: number } | null> {
  const same = await db.student.findMany({ where: { phone, deletedAt: null }, select: { id: true, fullName: true }, orderBy: { id: "asc" } });
  const key = fullName.toLowerCase();
  return same.find((s) => s.fullName.toLowerCase() === key) ?? null;
}

/** Dublikat tekshiruvi (kodda, katta-kichik harfga e'tiborsiz) bir vaqtdagi ikki so'rovda ikkalasini ham o'tkazib yubormasligi uchun */
const IDENTITY_LOCK = 7002;
export async function lockStudentIdentity(tx: Prisma.TransactionClient, phone: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${IDENTITY_LOCK}::int, hashtext(${phone}))`;
}

/**
 * Balansni o'zgartiradi: balans = to'lovlar − yechimlar. To'lov: `+amount`, yechim: `-amount`.
 * To'lov/yechim yozuvi bilan BIR tranzaksiyada chaqiring. Yangi balansni (Number) qaytaradi.
 */
export async function adjustBalance(tx: Db, studentId: number, delta: number | bigint): Promise<number> {
  const d = typeof delta === "bigint" ? delta : BigInt(Math.round(delta));
  const s = await tx.student.update({ where: { id: studentId }, data: { balance: { increment: d } }, select: { balance: true } });
  return num(s.balance);
}

/** Σ to'lovlar − Σ yechimlar (audit / testlar uchun; keshlangan `balance` ustuni shunga teng bo'lishi shart) */
export async function computeBalance(db: Db, studentId: number): Promise<bigint> {
  const pay = await db.payment.aggregate({ where: { studentId }, _sum: { amount: true } });
  const chg = await db.charge.aggregate({ where: { studentId }, _sum: { amount: true } });
  return (pay._sum.amount ?? 0n) - (chg._sum.amount ?? 0n);
}

/** Keshlangan balansni yozuvlardan qayta hisoblab yozadi (ta'mirlash uchun); yangi balansni qaytaradi */
export async function recomputeBalance(tx: Db, studentId: number): Promise<number> {
  const balance = await computeBalance(tx, studentId);
  await tx.student.update({ where: { id: studentId }, data: { balance } });
  return num(balance);
}

/**
 * mock: removeStudents — o'quvchilarni o'chiradi, nechta (o'chirilmagan) o'quvchi o'chirilganini qaytaradi.
 *  - to'lov/yechim tarixi bor -> "yumshoq": deletedAt = hozir, active = false, faol a'zoliklar yopiladi (leftAt = hozir)
 *  - tarixsiz -> butunlay o'chadi (FK: a'zolik/davomat/baho CASCADE, eslatmadagi havola SET NULL)
 * Mavjud bo'lmagan / allaqachon o'chirilgan id'lar e'tiborsiz qoldiriladi. O'z tranzaksiyasida ishlaydi.
 */
export async function removeStudents(ids: number[]): Promise<number> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return 0;
  return prisma.$transaction(async (tx) => {
    const live = (await tx.student.findMany({ where: { id: { in: unique }, deletedAt: null }, select: { id: true } })).map((s) => s.id);
    if (live.length === 0) return 0;
    const withPayments = await tx.payment.findMany({ where: { studentId: { in: live } }, select: { studentId: true }, distinct: ["studentId"] });
    const withCharges = await tx.charge.findMany({ where: { studentId: { in: live } }, select: { studentId: true }, distinct: ["studentId"] });
    const hasMoney = new Set([...withPayments, ...withCharges].map((r) => r.studentId));
    const soft = live.filter((id) => hasMoney.has(id));
    const hard = live.filter((id) => !hasMoney.has(id));
    const now = new Date();
    if (soft.length) {
      await tx.student.updateMany({ where: { id: { in: soft } }, data: { deletedAt: now, active: false } });
      await tx.enrollment.updateMany({ where: { studentId: { in: soft }, active: true }, data: { active: false, leftAt: now } });
    }
    if (hard.length) await tx.student.deleteMany({ where: { id: { in: hard } } });
    return live.length;
  });
}
