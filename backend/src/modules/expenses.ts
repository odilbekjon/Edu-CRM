// Xarajatlar  (mock: routes.ts "— Xarajatlar —")
//
//   GET    /expenses                    FINANCE  ?category &from &to   (date DESC, id DESC)
//   POST   /expenses                    FINANCE
//   PATCH  /expenses/:id                FINANCE
//   DELETE /expenses/:id                ADMINS
import { Router } from "express";
import type { Expense, ExpenseKind, Prisma } from "@prisma/client";
import { prisma } from "../db";
import { ADMINS, EXPENSE_KINDS, FINANCE } from "../lib/constants";
import { dayDate, dayStr, todayISO } from "../lib/dates";
import { fail } from "../lib/errors";
import { route } from "../lib/route";
import { num } from "../lib/serializers";
import { dayOf, money, optText, paramId, pick, text } from "../lib/validate";
import { dateRange } from "./payments";
import { branchRef } from "./refs";

export const expensesRouter = Router();

/** Mock'dagi ExpenseRow: aynan shu 10 ta kalit */
const serializeExpense = (e: Expense) => ({
  id: e.id,
  title: e.title,
  category: e.category,
  amount: num(e.amount),
  date: dayStr(e.date),
  comment: e.comment,
  payee: e.payee,
  method: e.method,
  kind: e.kind,
  branchId: e.branchId,
});

type ExpenseFields = {
  title?: string; amount?: number; category?: string; date?: string; comment?: string | null; payee?: string | null;
  method?: string; kind?: ExpenseKind; branchId?: number | null;
};

/** Port of `expenseFields(b, base)`: tekshirish tartibi mock bilan bir xil (base=true — PATCH: nom/summa faqat berilsa) */
async function expenseFields(b: Record<string, unknown>, base: boolean): Promise<ExpenseFields> {
  const out: ExpenseFields = {};
  if (!base || b.title !== undefined) out.title = text(b.title, "Nomi", 1, 200);
  if (!base || b.amount !== undefined) out.amount = money(b.amount);
  if (b.category !== undefined) out.category = text(b.category, "Kategoriya", 1, 40);
  if (b.date !== undefined) out.date = dayOf(b.date, "Sana");
  if (b.comment !== undefined) out.comment = optText(b.comment, "Izoh", 500);
  if (b.payee !== undefined) out.payee = optText(b.payee, "Oluvchi", 120);
  if (b.method !== undefined) out.method = text(b.method, "To'lov usuli", 1, 30);
  if (b.kind !== undefined) out.kind = pick(b.kind, EXPENSE_KINDS, "Turi");
  if (b.branchId !== undefined) out.branchId = await branchRef(b.branchId);
  return out;
}

const toExpenseData = (f: ExpenseFields): Prisma.ExpenseUncheckedUpdateInput => ({
  ...(f.title !== undefined ? { title: f.title } : {}),
  ...(f.amount !== undefined ? { amount: BigInt(f.amount) } : {}),
  ...(f.category !== undefined ? { category: f.category } : {}),
  ...(f.date !== undefined ? { date: dayDate(f.date) } : {}),
  ...(f.comment !== undefined ? { comment: f.comment } : {}),
  ...(f.payee !== undefined ? { payee: f.payee } : {}),
  ...(f.method !== undefined ? { method: f.method } : {}),
  ...(f.kind !== undefined ? { kind: f.kind } : {}),
  ...(f.branchId !== undefined ? { branchId: f.branchId } : {}),
});

expensesRouter.get("/", route(FINANCE, async (c) => {
  const { category, from, to } = c.query;
  const range = dateRange(from, to);
  if (range === null) return [];
  const rows = await prisma.expense.findMany({
    where: { ...(category ? { category } : {}), date: range },
    orderBy: [{ date: "desc" }, { id: "desc" }],
  });
  return rows.map(serializeExpense);
}));

expensesRouter.post("/", route(FINANCE, async (c) => {
  const f = await expenseFields(c.body, false);
  const e = await prisma.expense.create({
    data: {
      title: f.title!,
      category: f.category ?? "Other",
      amount: BigInt(f.amount!),
      date: dayDate(f.date ?? todayISO()),
      comment: f.comment ?? null,
      payee: f.payee ?? null,
      method: f.method ?? "Cash",
      kind: f.kind ?? "expense",
      branchId: f.branchId ?? c.user.branchId, // mock: `f.branchId ?? me.branchId` (null yuborilsa ham foydalanuvchi filiali)
    },
  });
  return serializeExpense(e);
}));

expensesRouter.patch("/:id", route(FINANCE, async (c) => {
  const id = paramId(c.params.id);
  if (id === null || !(await prisma.expense.findUnique({ where: { id }, select: { id: true } }))) fail(404, "Yozuv topilmadi");
  const f = await expenseFields(c.body, true);
  return serializeExpense(await prisma.expense.update({ where: { id }, data: toExpenseData(f) }));
}));

expensesRouter.delete("/:id", route(ADMINS, async (c) => {
  const id = paramId(c.params.id);
  if (id === null || !(await prisma.expense.findUnique({ where: { id }, select: { id: true } }))) fail(404, "Yozuv topilmadi");
  await prisma.expense.delete({ where: { id } });
}));
