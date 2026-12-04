// Baholar: GET /grades (guruh bo'yicha oxirgi baho), PUT /grades (upsert), GET /grades/rating (reyting)
// (mock: routes.ts "— Davomat / baholar —"). Hammasi TEACHING; o'qituvchi faqat o'z guruhlari bilan ishlaydi.
// Router "/grades" ga ulangan (src/routes.ts). `groupAccess` / `wasMember` — attendance.ts bilan umumiy.
import { Router } from "express";
import { prisma, Prisma } from "../db";
import { TEACHING } from "../lib/constants";
import { dayDate, todayISO } from "../lib/dates";
import { fail } from "../lib/errors";
import { route } from "../lib/route";
import { dayOf, idOf, isBlank, queryId } from "../lib/validate";
import { groupAccess, wasMember } from "./attendance";

export const gradesRouter = Router();

gradesRouter.get("/", route(TEACHING, async (c) => {
  const gid = queryId(c.query.groupId);
  if (gid === undefined) fail(400, "groupId kerak");
  if (gid === null) fail(404, "Guruh topilmadi");
  await groupAccess(c.user, gid);
  // Har bir o'quvchining ENG SO'NGGI bahosi (sana, id bo'yicha oxirgisi). Tartib mock'dagi Map kabi: o'quvchining
  // birinchi bahosi (sana, id bo'yicha) qanchalik oldin bo'lsa, shunchalik oldin. (O'chirilgan o'quvchi bahosi ham qoladi — mock'dagidek.)
  const rows = await prisma.$queryRaw<Array<{ studentId: number; value: number }>>`
    SELECT student_id AS "studentId", (ARRAY_AGG(value ORDER BY date DESC, id DESC))[1] AS value
    FROM grades
    WHERE group_id = ${gid}
    GROUP BY student_id
    ORDER BY MIN(date), (ARRAY_AGG(id ORDER BY date, id))[1]`;
  return rows.map((r) => ({ studentId: r.studentId, value: r.value }));
}));

gradesRouter.put("/", route(TEACHING, async (c) => {
  const groupId = idOf(c.body.groupId, "Guruh");
  const studentId = idOf(c.body.studentId, "O'quvchi");
  await groupAccess(c.user, groupId);
  if (!(await wasMember(groupId, studentId))) fail(400, "O'quvchi bu guruhga biriktirilmagan");
  const raw = Number(c.body.value);
  if (!Number.isFinite(raw)) fail(400, "Baho son bo'lishi kerak");
  const value = Math.min(100, Math.max(0, Math.round(raw))); // 0..100 ga qisqartiriladi (rad etilmaydi)
  const date = isBlank(c.body.date) ? todayISO() : dayOf(c.body.date, "Sana");
  if (date < "0001-01-01") fail(400, "Sana YYYY-MM-DD ko'rinishida bo'lishi kerak"); // 0000-yil: PostgreSQL DATE qabul qilmaydi
  await prisma.grade.upsert({
    where: { groupId_studentId_date: { groupId, studentId, date: dayDate(date) } },
    create: { groupId, studentId, date: dayDate(date), value },
    update: { value },
  });
  return { groupId, studentId, value, date };
}));

gradesRouter.get("/rating", route(TEACHING, async (c) => {
  // mock: inRange(date, from, to) — "YYYY-MM-DD" satrini ixtiyoriy `from`/`to` satrlari bilan LEKSIKOGRAFIK solishtiradi
  // (COLLATE "C" = baytma-bayt, JS bilan bir xil); bo'sh qiymat — filtr yo'q.
  const { from, to } = c.query;
  const conds: Prisma.Sql[] = [];
  if (c.user.role === "teacher") conds.push(Prisma.sql`gr.teacher_id = ${c.user.id}`);
  if (from) conds.push(Prisma.sql`to_char(g.date, 'YYYY-MM-DD') COLLATE "C" >= ${from}`);
  if (to) conds.push(Prisma.sql`to_char(g.date, 'YYYY-MM-DD') COLLATE "C" <= ${to}`);
  const where = conds.length ? Prisma.sql`WHERE ${Prisma.join(conds, " AND ")}` : Prisma.empty;
  // Har bir (o'quvchi, guruh) bo'yicha o'rtacha; tartib — shu juftlikning birinchi bahosi (id) bo'yicha, mock'dagi Map kabi
  const rows = await prisma.$queryRaw<Array<{ studentId: number; name: string; group: string; sum: number; n: number }>>`
    SELECT g.student_id AS "studentId", s.full_name AS name, gr.name AS "group", SUM(g.value)::int AS sum, COUNT(*)::int AS n
    FROM grades g
    JOIN students s ON s.id = g.student_id
    JOIN groups gr ON gr.id = g.group_id
    ${where}
    GROUP BY g.student_id, g.group_id, s.full_name, gr.name
    ORDER BY MIN(g.id)`;
  return rows.map((r) => ({ studentId: r.studentId, name: r.name, group: r.group, grade: Math.round(r.sum / r.n) }));
}));
