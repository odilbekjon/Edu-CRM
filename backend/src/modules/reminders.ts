// Eslatmalar  (mock: routes.ts "— Eslatmalar / bildirishnomalar —")
//
//   GET    /reminders                   ANY      ?done=1|true|0 (MANAGE hammasini; boshqalar faqat o'zinikini yoki o'ziga tayinlanganini)
//   POST   /reminders                   ANY      (userId = men)
//   PATCH  /reminders/:id               ANY      (ruxsat yo'q ham 404)
//   DELETE /reminders/:id               ANY
//
// `Reminder.dueAt` ataylab satr: "YYYY-MM-DD" yoki "YYYY-MM-DDTHH:MM[:SS]" — qanday kelsa shunday saqlanadi va qaytadi.
import { Router } from "express";
import type { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { ANY, MANAGE } from "../lib/constants";
import { fail } from "../lib/errors";
import { route } from "../lib/route";
import { personRef, refName, type UserRow } from "../lib/serializers";
import { dayOf, isBlank, optText, paramId, text } from "../lib/validate";
import { groupRef, studentRef, userRef } from "./refs";

export const remindersRouter = Router();

const reminderInclude = {
  student: { select: { id: true, fullName: true, deletedAt: true } },
  group: { select: { id: true, name: true } },
  assignee: { select: { id: true, fullName: true } },
} satisfies Prisma.ReminderInclude;
type ReminderRow = Prisma.ReminderGetPayload<{ include: typeof reminderInclude }>;

const serializeReminder = (r: ReminderRow) => ({
  id: r.id,
  title: r.title,
  note: r.note,
  dueAt: r.dueAt,
  done: r.done,
  tags: r.tags,
  userId: r.userId,
  assigneeId: r.assigneeId,
  studentId: r.studentId,
  groupId: r.groupId,
  // mock: o'chirilgan (soft-delete) o'quvchi havolasi null, studentId esa o'zgarishsiz qoladi
  student: r.student && !r.student.deletedAt ? { id: r.student.id, fullName: r.student.fullName } : null,
  group: refName(r.group),
  assignee: personRef(r.assignee),
});

const isMgr = (u: UserRow) => MANAGE.includes(u.role);
const canTouch = (u: UserRow, r: { userId: number | null; assigneeId: number | null }) => isMgr(u) || r.userId === u.id || r.assigneeId === u.id;

const dueAtOf = (v: unknown): string => {
  if (isBlank(v)) fail(400, "Muddat kerak");
  const s = String(v);
  if (!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?)?$/.test(s)) fail(400, "Muddat formati noto'g'ri (YYYY-MM-DDTHH:MM)");
  dayOf(s.slice(0, 10), "Muddat");
  return s;
};

/** Mavjud eslatma va unga tegish huquqi (aks holda 404) */
async function findTouchable(idParam: string, user: UserRow) {
  const id = paramId(idParam);
  const r = id === null ? null : await prisma.reminder.findUnique({ where: { id }, select: { id: true, userId: true, assigneeId: true } });
  if (!r || !canTouch(user, r)) fail(404, "Eslatma topilmadi");
  return r;
}

remindersRouter.get("/", route(ANY, async (c) => {
  // mock: faqat "1" / "true" => true; berilgan boshqa har qanday qiymat (bo'sh satr ham) => false; berilmasa filtr yo'q
  const done = c.query.done === undefined ? undefined : c.query.done === "1" || c.query.done === "true";
  const where: Prisma.ReminderWhereInput = {
    ...(isMgr(c.user) ? {} : { OR: [{ userId: c.user.id }, { assigneeId: c.user.id }] }),
    ...(done === undefined ? {} : { done }),
  };
  const rows = await prisma.reminder.findMany({ where, include: reminderInclude, orderBy: [{ dueAt: "asc" }, { id: "asc" }] });
  return rows.map(serializeReminder);
}));

remindersRouter.post("/", route(ANY, async (c) => {
  const b = c.body;
  // Tekshirish tartibi mock'dagi obyekt literali bilan bir xil
  const title = text(b.title, "Sarlavha", 1, 200);
  const note = optText(b.note, "Izoh", 2000);
  const dueAt = dueAtOf(b.dueAt);
  const tags = optText(b.tags, "Teg", 100);
  const assigneeId = await userRef(b.assigneeId);
  const studentId = await studentRef(b.studentId);
  const groupId = await groupRef(b.groupId);
  const r = await prisma.reminder.create({
    data: { title, note, dueAt, done: false, tags, userId: c.user.id, assigneeId, studentId, groupId },
    include: reminderInclude,
  });
  return serializeReminder(r);
}));

remindersRouter.patch("/:id", route(ANY, async (c) => {
  const r = await findTouchable(c.params.id, c.user);
  const b = c.body;
  const patch: Prisma.ReminderUncheckedUpdateInput = {};
  if (b.title !== undefined) patch.title = text(b.title, "Sarlavha", 1, 200);
  if (b.note !== undefined) patch.note = optText(b.note, "Izoh", 2000);
  if (b.dueAt !== undefined) patch.dueAt = dueAtOf(b.dueAt);
  if (b.done !== undefined) {
    if (typeof b.done !== "boolean") fail(400, "Holat noto'g'ri");
    patch.done = b.done;
  }
  if (b.tags !== undefined) patch.tags = optText(b.tags, "Teg", 100);
  if (b.assigneeId !== undefined) patch.assigneeId = await userRef(b.assigneeId);
  if (b.studentId !== undefined) patch.studentId = await studentRef(b.studentId);
  if (b.groupId !== undefined) patch.groupId = await groupRef(b.groupId);
  return serializeReminder(await prisma.reminder.update({ where: { id: r.id }, data: patch, include: reminderInclude }));
}));

remindersRouter.delete("/:id", route(ANY, async (c) => {
  const r = await findTouchable(c.params.id, c.user);
  await prisma.reminder.delete({ where: { id: r.id } });
}));
