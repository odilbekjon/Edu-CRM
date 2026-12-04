// Davomat: GET /attendance (oylik), GET /attendance/report (kunlik), PUT /attendance (upsert), DELETE /attendance
// (mock: routes.ts "— Davomat / baholar —"). Hammasi TEACHING; o'qituvchi faqat o'z guruhlari bilan ishlaydi.
// Router "/attendance" ga ulangan (src/routes.ts).
//
// `groupAccess` / `wasMember` baholar moduli (grades.ts) bilan umumiy — u yerdan shu faylga import qilinadi.
import { Router } from "express";
import type { AttendanceStatus } from "@prisma/client";
import { prisma } from "../db";
import { ATTENDANCE_STATUSES, TEACHING } from "../lib/constants";
import { dayDate, dayStr } from "../lib/dates";
import { fail } from "../lib/errors";
import { route } from "../lib/route";
import type { UserRow } from "../lib/serializers";
import { dayOf, idOf, pick, queryId } from "../lib/validate";

export const attendanceRouter = Router();

const MONTH_RE = /^\d{4}-\d{2}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RECORDS = 500;

/** Guruhga kirish: guruh bo'lmasa 404; o'qituvchi faqat o'z guruhini ko'radi/o'zgartiradi (aks holda 403 "Ruxsat yo'q") */
export async function groupAccess(user: UserRow, groupId: number) {
  const g = await prisma.group.findUnique({ where: { id: groupId }, select: { id: true, teacherId: true } });
  if (!g) fail(404, "Guruh topilmadi");
  if (user.role === "teacher" && g.teacherId !== user.id) fail(403, "Ruxsat yo'q");
  return g;
}

/**
 * O'quvchi shu guruhga yozilgan bo'lgan (hozir yoki avval) va o'chirilmagan: chiqib ketgan o'quvchining oldingi
 * davomatini/bahosini ham tuzatish mumkin (mock: wasMember).
 */
export async function wasMember(groupId: number, studentId: number): Promise<boolean> {
  const e = await prisma.enrollment.findFirst({ where: { groupId, studentId, student: { deletedAt: null } }, select: { id: true } });
  return !!e;
}

/** Regex'dan o'tgan "YYYY-MM-DD" haqiqiy (taqvimda bor, yil >= 1) sana bo'lsa Date, aks holda null (mock'da bunday sanaga hech narsa mos kelmaydi) */
function realDay(s: string): Date | null {
  const d = dayDate(s);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s && s >= "0001-01-01" ? d : null;
}

/** "YYYY-MM" oyining birinchi va oxirgi kuni (haqiqiy oy bo'lmasa null) */
function monthRange(month: string): { first: Date; last: Date } | null {
  const first = realDay(`${month}-01`);
  if (!first) return null;
  const last = new Date(first);
  last.setUTCMonth(last.getUTCMonth() + 1);
  last.setUTCDate(0);
  return { first, last };
}

attendanceRouter.get("/", route(TEACHING, async (c) => {
  const gid = queryId(c.query.groupId);
  const month = c.query.month ?? "";
  if (gid === undefined || !MONTH_RE.test(month)) fail(400, "groupId va month (YYYY-MM) kerak");
  if (gid === null) fail(404, "Guruh topilmadi");
  await groupAccess(c.user, gid);
  const range = monthRange(month);
  if (!range) return [];
  const rows = await prisma.attendance.findMany({
    where: { groupId: gid, date: { gte: range.first, lte: range.last } },
    orderBy: { id: "asc" },
  });
  return rows.map((a) => ({ id: a.id, groupId: a.groupId, studentId: a.studentId, date: dayStr(a.date), status: a.status }));
}));

attendanceRouter.get("/report", route(TEACHING, async (c) => {
  const date = c.query.date ?? "";
  if (!DAY_RE.test(date)) fail(400, "date (YYYY-MM-DD) kerak");
  const day = realDay(date);
  if (!day) return [];
  const rows = await prisma.attendance.findMany({
    where: { date: day, ...(c.user.role === "teacher" ? { group: { teacherId: c.user.id } } : {}) },
    orderBy: { id: "asc" },
    select: { groupId: true, studentId: true, status: true },
  });
  return rows.map((a) => ({ groupId: a.groupId, studentId: a.studentId, status: a.status }));
}));

attendanceRouter.put("/", route(TEACHING, async (c) => {
  const groupId = idOf(c.body.groupId, "Guruh");
  await groupAccess(c.user, groupId);
  const date = dayOf(c.body.date, "Sana");
  const day = realDay(date);
  if (!day) fail(400, "Sana YYYY-MM-DD ko'rinishida bo'lishi kerak"); // 0000-yil: PostgreSQL DATE qabul qilmaydi
  const records: unknown = c.body.records;
  if (!Array.isArray(records)) fail(400, "records ro'yxati kerak");
  if (records.length > MAX_RECORDS) fail(400, "Bir vaqtda 500 tadan ortiq yozuv yuborib bo'lmaydi");

  // Hammasini avval tekshiramiz (mock tartibida: har bir yozuv uchun id -> a'zolik -> holat) — xato bo'lsa hech narsa yozilmaydi
  const members = new Set(
    (await prisma.enrollment.findMany({ where: { groupId, student: { deletedAt: null } }, select: { studentId: true } })).map((e) => e.studentId),
  );
  const clean = records.map((r: { studentId?: unknown; status?: unknown } | null) => {
    const studentId = idOf(r?.studentId, "O'quvchi");
    if (!members.has(studentId)) fail(400, "O'quvchi bu guruhga biriktirilmagan");
    return { studentId, status: pick<AttendanceStatus>(r?.status, ATTENDANCE_STATUSES, "Davomat holati") };
  });
  // Bir o'quvchi ro'yxatda bir necha marta bo'lsa — oxirgisi yutadi (mock'da bu takroriy qator hosil qilardi; bazada (guruh, o'quvchi, sana) yagona)
  const latest = new Map<number, AttendanceStatus>();
  for (const r of clean) latest.set(r.studentId, r.status);

  if (latest.size > 0) {
    await prisma.$transaction(async (tx) => {
      // Yo'q qatorlarni qo'shadi (bor bo'lsa tegmaydi), keyin holati farq qilganlarini yangilaydi: qayta yuborish idempotent
      await tx.attendance.createMany({
        data: [...latest].map(([studentId, status]) => ({ groupId, studentId, date: day, status })),
        skipDuplicates: true,
      });
      for (const status of ATTENDANCE_STATUSES) {
        const ids = [...latest].filter(([, s]) => s === status).map(([studentId]) => studentId);
        if (ids.length) await tx.attendance.updateMany({ where: { groupId, date: day, studentId: { in: ids }, status: { not: status } }, data: { status } });
      }
    });
  }
  return { saved: clean.length };
}));

attendanceRouter.delete("/", route(TEACHING, async (c) => {
  const groupId = idOf(c.query.groupId, "Guruh");
  const studentId = idOf(c.query.studentId, "O'quvchi");
  const date = dayOf(c.query.date, "Sana");
  await groupAccess(c.user, groupId);
  const day = realDay(date);
  if (day) await prisma.attendance.deleteMany({ where: { groupId, studentId, date: day } });
  // Idempotent: yozuv bo'lmasa ham 204
}));
