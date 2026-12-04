// Dashboard: GET /dashboard/stats (FINANCE), /dashboard/revenue (FINANCE), /dashboard/schedule (ANY)
// (mock: routes.ts "— Dashboard —"). Router "/dashboard" ga ulangan (src/routes.ts).
//
// Hisob-kitoblar SQL'da (count / groupBy / aggregate), jadvallar xotiraga yuklanmaydi. "Bu oy" — biznes vaqt zonasida
// (APP_TIMEZONE): oy boshi = startOfDay(`${monthKeyAgo(0)}-01`); sinov muddati = 14 sutka.
import { Router } from "express";
import { prisma, Prisma } from "../db";
import { ANY, FINANCE } from "../lib/constants";
import { dayDate, dayStr, monthKeyAgo, startOfDay } from "../lib/dates";
import { activeLiveEnrollment } from "../lib/enrollments";
import { route } from "../lib/route";
import { num } from "../lib/serializers";

export const dashboardRouter = Router();

const TRIAL_DAYS = 14;
const TRIAL_MS = TRIAL_DAYS * 86_400_000;

dashboardRouter.get("/stats", route(FINANCE, async () => {
  const now = Date.now();
  const monthKey = monthKeyAgo(0);
  const monthStart = startOfDay(`${monthKey}-01`);
  const nextMonthFirst = dayDate(`${monthKeyAgo(-1)}-01`);

  const [leads, students, groups, debtors, trial, paidStudents, left] = await Promise.all([
    prisma.lead.count({ where: { status: { in: ["new", "contacted", "trial"] } } }),
    prisma.student.count({ where: { deletedAt: null, active: true } }),
    prisma.group.count({ where: { status: "Active" } }),
    prisma.student.count({ where: { deletedAt: null, active: true, balance: { lt: BigInt(0) } } }),
    // faol enrollmentlar, qo'shilganiga <= 14 sutka (kelajakdagi joinedAt ham sanaladi — mock'dagidek)
    prisma.enrollment.count({ where: { ...activeLiveEnrollment, joinedAt: { gte: new Date(now - TRIAL_MS) } } }),
    // joriy oyda kamida 1 ta to'lov qilgan UNIKAL o'quvchilar (o'chirilgan o'quvchilar ham — mock'dagidek)
    prisma.payment.groupBy({ by: ["studentId"], where: { date: { gte: dayDate(`${monthKey}-01`), lt: nextMonthFirst } } }),
    // shu oy guruhdan chiqqanlar; leftTrial = (leftAt - joinedAt) <= 14 sutka
    prisma.$queryRaw<Array<{ total: number; trial: number }>>`
      SELECT COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE e.left_at - e.joined_at <= make_interval(days => ${TRIAL_DAYS}::int))::int AS trial
      FROM enrollments e
      JOIN students s ON s.id = e.student_id
      WHERE e.active = false AND e.left_at IS NOT NULL AND e.left_at >= ${monthStart.toISOString()}::timestamptz AND s.deleted_at IS NULL`,
  ]);
  const { total: leftTotal, trial: leftTrial } = left[0] ?? { total: 0, trial: 0 };

  return {
    leads,
    students,
    groups,
    debtors,
    trial,
    paid: paidStudents.length,
    leftActive: leftTotal - leftTrial,
    leftTrial,
  };
}));

dashboardRouter.get("/revenue", route(FINANCE, async () => {
  // Oxirgi 12 oy (eskisidan yangisiga, joriy oy oxirida); har oy uchun to'lovlar yig'indisi
  const months = Array.from({ length: 12 }, (_, i) => monthKeyAgo(11 - i));
  const from = `${months[0]}-01`;
  const to = `${monthKeyAgo(-1)}-01`; // keyingi oyning 1-kuni (kelajakdagi to'lovlar kirmaydi)
  const rows = await prisma.$queryRaw<Array<{ month: string; total: bigint }>>`
    SELECT to_char(date, 'YYYY-MM') AS month, SUM(amount)::bigint AS total
    FROM payments
    WHERE date >= ${from}::date AND date < ${to}::date
    GROUP BY 1`;
  const totals = new Map(rows.map((r) => [r.month, num(r.total)]));
  return months.map((month) => ({ month, value: totals.get(month) ?? 0 }));
}));

const DAY_KEY = new Map<string, "odd" | "even" | "other">([["Odd days", "odd"], ["Even days", "even"], ["Other", "other"]]);
const MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** "2026-04-15" -> "15 apr" */
const shortDate = (iso: string) => {
  const [, m, d] = iso.split("-");
  return `${Number(d)} ${MON[Number(m) - 1] ?? ""}`;
};

dashboardRouter.get("/schedule", route(ANY, async () => {
  const [rooms, groups] = await Promise.all([
    prisma.room.findMany({ orderBy: { id: "asc" }, select: { name: true } }),
    prisma.group.findMany({
      where: { status: "Active", roomId: { not: null } },
      orderBy: { id: "asc" },
      select: {
        id: true, name: true, days: true, lessonStartTime: true, startDate: true, endDate: true,
        course: { select: { name: true, color: true, lessonDuration: true } },
        room: { select: { name: true, capacity: true } },
        teacher: { select: { fullName: true } },
        _count: { select: { enrollments: { where: activeLiveEnrollment } } },
      },
    }),
  ]);
  const events = groups.flatMap((g) => {
    if (!g.room) return [];
    const [h, m] = g.lessonStartTime.split(":").map(Number);
    const start = h * 60 + m;
    // Jadval chizish uchun chekli va oqilona qiymatlar kerak (aks holda UI soat shkalasini millionlab qadam bilan chizishga urinardi)
    if (!Number.isFinite(start) || start < 0 || start >= 24 * 60) return [];
    const duration = Math.min(480, Math.max(10, parseInt(g.course.lessonDuration, 10) || 90));
    return [{
      id: String(g.id),
      room: g.room.name,
      start,
      duration,
      groupName: g.name,
      courseName: g.course.name,
      teacher: g.teacher.fullName,
      dateRange: `${shortDate(dayStr(g.startDate))}—${shortDate(dayStr(g.endDate))}`,
      students: g._count.enrollments,
      maxStudents: g.room.capacity,
      color: g.course.color,
      days: g.days === "Every day" ? ["odd", "even"] : [DAY_KEY.get(g.days) ?? "other"],
    }];
  });
  return { rooms: rooms.map((r) => r.name), events };
}));
