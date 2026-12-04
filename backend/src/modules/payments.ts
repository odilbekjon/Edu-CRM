// To'lovlar va yechimlar (withdrawals/charges)  (mock: routes.ts "— To'lovlar —")
//
//   GET    /payments                    FINANCE  ?studentId &from &to &method   (date DESC, id DESC)
//   POST   /payments                    FINANCE  (student.balance += amount — bitta TRANZAKSIYA ichida)
//   DELETE /payments/:id                ADMINS   (balance -= amount)
//   GET    /payments/withdrawals        FINANCE  ?from &to
//   POST   /payments/withdrawals        FINANCE  (balance -= amount)
//   DELETE /payments/withdrawals/:id    ADMINS   (balance += amount)
//   POST   /payments/charge-month       ADMINS   (oylik yechim; javob { charged, skipped })
//
// Balans = to'lovlar − yechimlar: har bir yozuv bilan BIR tranzaksiyada `increment/decrement` qilinadi (README "Money").
import { Router } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { ADMINS, FINANCE } from "../lib/constants";
import { dayDate, dayStr, todayISO } from "../lib/dates";
import { fail } from "../lib/errors";
import { route } from "../lib/route";
import { num, personRef } from "../lib/serializers";
import { dayOf, idOf, isBlank, money, optText, paramId, periodOf, queryId, text } from "../lib/validate";

export const paymentsRouter = Router();

/** Oylik yechim bir vaqtda ikki marta ishlamasin (dedupe kaliti bo'yicha unique indeks yo'q) */
const CHARGE_MONTH_LOCK = 7101;

/* ───────── Sana oralig'i (?from &to) ───────── */

const FIRST_DAY_MS = new Date("0001-01-01T00:00:00Z").getTime();
const DAY_MS = 86_400_000;
const DAY_COUNT = (new Date("9999-12-31T00:00:00Z").getTime() - FIRST_DAY_MS) / DAY_MS + 1; // 0001-01-01 .. 9999-12-31 kunlari soni
const isoAt = (i: number) => new Date(FIRST_DAY_MS + i * DAY_MS).toISOString().slice(0, 10);

/** Eng kichik `i` (0..DAY_COUNT) — `pred(isoAt(i))` rost bo'ladigan (pred monoton: false… true…). DAY_COUNT = hech biri */
function firstDay(pred: (iso: string) => boolean): number {
  let lo = 0;
  let hi = DAY_COUNT;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (pred(isoAt(mid))) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/**
 * Mock'dagi `inRange`: `(!from || date >= from) && (!to || date <= to)` — SATR taqqoslash. @db.Date ustuni uchun xuddi shu natijani
 * beradigan Prisma filtri (to'g'ri "YYYY-MM-DD" bo'lmagan qiymatlar uchun ham: "2026-04" => 2026-04-01 dan boshlab, "abc" => hech narsa).
 * `null` — hech bir sana mos kelmaydi; `{}` — cheklov yo'q. (expenses.ts ham shuni ishlatadi)
 */
export function dateRange(from?: string, to?: string): Prisma.DateTimeFilter | null {
  const f: Prisma.DateTimeFilter = {};
  if (from) {
    const i = firstDay((d) => d >= from);
    if (i === DAY_COUNT) return null;
    f.gte = dayDate(isoAt(i));
  }
  if (to) {
    const i = firstDay((d) => d > to);
    if (i === 0) return null;
    if (i < DAY_COUNT) f.lte = dayDate(isoAt(i - 1));
  }
  return f;
}

/* ───────── Yordamchilar ───────── */

/** O'chirilmagan o'quvchi (mock: `liveStudent(Number(b.studentId)) ?? fail(404, ...)` — bu yerda 400 emas, 404) */
async function liveStudent(v: unknown) {
  const id = paramId(v);
  const s = id === null ? null : await prisma.student.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
  return s ?? fail(404, "O'quvchi topilmadi");
}

/** O'chirilmagan o'quvchi balansini o'zgartiradi va yangi holatini qaytaradi (oraliqda o'chirilgan bo'lsa 404) */
async function bumpLiveBalance(tx: Prisma.TransactionClient, studentId: number, delta: bigint) {
  try {
    return await tx.student.update({
      where: { id: studentId, deletedAt: null },
      data: { balance: { increment: delta } },
      select: { id: true, fullName: true, phone: true, balance: true, branchId: true },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025") fail(404, "O'quvchi topilmadi");
    throw e;
  }
}

const BY_DATE_DESC = [{ date: "desc" }, { id: "desc" }] satisfies Prisma.PaymentOrderByWithRelationInput[];

/* ───────── To'lovlar ───────── */

const paymentInclude = {
  student: { select: { id: true, fullName: true, phone: true } },
  createdBy: { select: { id: true, fullName: true } },
} satisfies Prisma.PaymentInclude;
type PaymentRow = Prisma.PaymentGetPayload<{ include: typeof paymentInclude }>;

const serializePayment = (p: PaymentRow) => ({
  id: p.id,
  studentId: p.studentId,
  amount: num(p.amount),
  method: p.method,
  date: dayStr(p.date),
  comment: p.comment,
  createdById: p.createdById,
  branchId: p.branchId,
  student: { id: p.student.id, fullName: p.student.fullName, phone: p.student.phone },
  createdBy: personRef(p.createdBy),
});

paymentsRouter.get("/", route(FINANCE, async (c) => {
  const { studentId, from, to, method } = c.query;
  const range = dateRange(from, to);
  // mock: `!studentId || p.studentId === Number(studentId)` — bo'sh bo'lmagan yaroqsiz qiymat hech narsaga mos kelmaydi
  const sid = studentId ? (queryId(studentId) ?? null) : undefined;
  if (range === null || sid === null) return [];
  const rows = await prisma.payment.findMany({
    where: { ...(sid ? { studentId: sid } : {}), ...(method ? { method } : {}), date: range },
    include: paymentInclude,
    orderBy: BY_DATE_DESC,
  });
  return rows.map(serializePayment);
}));

paymentsRouter.post("/", route(FINANCE, async (c) => {
  const b = c.body;
  const s = await liveStudent(b.studentId);
  const amount = money(b.amount);
  const date = isBlank(b.date) ? todayISO() : dayOf(b.date, "Sana");
  const method = isBlank(b.method) ? "Cash" : text(b.method, "To'lov usuli", 1, 30);
  const comment = optText(b.comment, "Izoh", 500);

  return prisma.$transaction(async (tx) => {
    const st = await bumpLiveBalance(tx, s.id, BigInt(amount));
    const p = await tx.payment.create({
      data: { studentId: st.id, amount: BigInt(amount), method, date: dayDate(date), comment, createdById: c.user.id, branchId: st.branchId },
    });
    // Mock: POST javobida student.balance — YANGI qiymat; createdBy kaliti yo'q
    return {
      id: p.id, studentId: p.studentId, amount: num(p.amount), method: p.method, date: dayStr(p.date), comment: p.comment,
      createdById: p.createdById, branchId: p.branchId,
      student: { id: st.id, fullName: st.fullName, phone: st.phone, balance: num(st.balance) },
    };
  });
}));

/* ───────── Yechimlar (withdrawals = charges) ───────── */

const chargeInclude = {
  student: { select: { id: true, fullName: true, phone: true } },
  group: { select: { id: true, name: true, course: { select: { name: true } } } },
  createdBy: { select: { id: true, fullName: true } },
} satisfies Prisma.ChargeInclude;
type ChargeRow = Prisma.ChargeGetPayload<{ include: typeof chargeInclude }>;

const serializeWithdrawal = (x: ChargeRow) => ({
  id: x.id,
  studentId: x.studentId,
  groupId: x.groupId,
  amount: num(x.amount),
  date: dayStr(x.date),
  period: x.period,
  comment: x.comment,
  createdById: x.createdById,
  student: { id: x.student.id, fullName: x.student.fullName, phone: x.student.phone },
  group: x.group ? { id: x.group.id, name: x.group.name, course: { name: x.group.course.name } } : null,
  createdBy: personRef(x.createdBy),
});

paymentsRouter.get("/withdrawals", route(FINANCE, async (c) => {
  const range = dateRange(c.query.from, c.query.to);
  if (range === null) return [];
  const rows = await prisma.charge.findMany({ where: { date: range }, include: chargeInclude, orderBy: BY_DATE_DESC });
  return rows.map(serializeWithdrawal);
}));

paymentsRouter.post("/withdrawals", route(FINANCE, async (c) => {
  const b = c.body;
  const s = await liveStudent(b.studentId);
  const amount = money(b.amount);
  const date = isBlank(b.date) ? todayISO() : dayOf(b.date, "Sana");
  let groupId: number | null = null;
  if (!isBlank(b.groupId)) {
    groupId = idOf(b.groupId, "Guruh");
    if (!(await prisma.group.findUnique({ where: { id: groupId }, select: { id: true } }))) fail(404, "Guruh topilmadi");
  }
  const comment = optText(b.comment, "Izoh", 500);

  return prisma.$transaction(async (tx) => {
    await bumpLiveBalance(tx, s.id, -BigInt(amount));
    const ch = await tx.charge.create({
      data: { studentId: s.id, groupId, amount: BigInt(amount), date: dayDate(date), period: null, comment, createdById: c.user.id },
      include: chargeInclude,
    });
    return serializeWithdrawal(ch);
  });
}));

paymentsRouter.delete("/withdrawals/:id", route(ADMINS, async (c) => {
  const id = paramId(c.params.id);
  if (id === null) fail(404, "Yozuv topilmadi");
  await prisma.$transaction(async (tx) => {
    const ch = await tx.charge.findUnique({ where: { id }, select: { studentId: true, amount: true } });
    if (!ch) fail(404, "Yozuv topilmadi");
    // deleteMany: ikki parallel o'chirish bo'lsa, balans faqat bir marta tuzatiladi
    if ((await tx.charge.deleteMany({ where: { id } })).count === 0) fail(404, "Yozuv topilmadi");
    await tx.student.update({ where: { id: ch.studentId }, data: { balance: { increment: ch.amount } } });
  });
}));

paymentsRouter.delete("/:id", route(ADMINS, async (c) => {
  const id = paramId(c.params.id);
  if (id === null) fail(404, "To'lov topilmadi");
  await prisma.$transaction(async (tx) => {
    const p = await tx.payment.findUnique({ where: { id }, select: { studentId: true, amount: true } });
    if (!p) fail(404, "To'lov topilmadi");
    if ((await tx.payment.deleteMany({ where: { id } })).count === 0) fail(404, "To'lov topilmadi");
    // Mock: o'quvchi (o'chirilgan bo'lsa ham) balansi tuzatiladi
    await tx.student.update({ where: { id: p.studentId }, data: { balance: { decrement: p.amount } } });
  });
}));

/* ───────── Oylik yechim ───────── */

paymentsRouter.post("/charge-month", route(ADMINS, async (c) => {
  const period = isBlank(c.body.period) ? todayISO().slice(0, 7) : periodOf(c.body.period);
  const periodStart = `${period}-01`;
  const periodEnd = `${period}-31`; // satr bilan solishtirish uchun yetarli (mock bilan bir xil)
  const today = dayDate(todayISO());

  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(${CHARGE_MONTH_LOCK})`);

    // Dedupe kaliti: (studentId, groupId, period). Guruhi o'chirilgan (groupId = null) yechimlar hech narsani to'sib qo'ymaydi
    const existing = await tx.charge.findMany({ where: { period, groupId: { not: null } }, select: { studentId: true, groupId: true } });
    const done = new Set(existing.map((ch) => `${ch.studentId}:${ch.groupId}`));

    const enrollments = await tx.enrollment.findMany({
      where: { active: true, group: { status: "Active" }, student: { deletedAt: null, active: true } },
      orderBy: { id: "asc" },
      select: {
        studentId: true,
        joinedAt: true,
        group: { select: { id: true, name: true, price: true, startDate: true, endDate: true } },
      },
    });

    let eligible = 0;
    const rows: Prisma.ChargeCreateManyInput[] = [];
    const deltas = new Map<number, bigint>(); // o'quvchi -> jami yechim
    for (const e of enrollments) {
      const g = e.group;
      // Davrda hali boshlanmagan yoki allaqachon tugagan guruh / davrdan keyin qo'shilgan o'quvchi uchun yechilmaydi
      if (dayStr(g.endDate) < periodStart || dayStr(g.startDate) > periodEnd || e.joinedAt.toISOString().slice(0, 10) > periodEnd) continue;
      eligible++;
      if (g.price <= 0n || done.has(`${e.studentId}:${g.id}`)) continue;
      rows.push({
        studentId: e.studentId, groupId: g.id, amount: g.price, date: today, period, comment: `${g.name} — ${period}`, createdById: c.user.id,
      });
      deltas.set(e.studentId, (deltas.get(e.studentId) ?? 0n) + g.price);
    }

    if (rows.length) {
      await tx.charge.createMany({ data: rows });
      // Balanslar bitta so'rovda (minglab o'quvchi uchun alohida UPDATE'lar tranzaksiyani cho'zmasligi uchun): balance -= jami yechim
      const ids = [...deltas.keys()];
      const amounts = ids.map((id) => String(deltas.get(id)));
      await tx.$executeRaw`
        UPDATE "students" AS s SET "balance" = s."balance" - d.amount::bigint
        FROM unnest(${ids}::int[], ${amounts}::text[]) AS d(id, amount)
        WHERE s."id" = d.id`;
    }
    return { charged: rows.length, skipped: eligible - rows.length };
  }, { timeout: 60_000, maxWait: 10_000 });
}));
