import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Role } from "@prisma/client";
import { prisma } from "../src/db";
import { dayDate, dayStr, monthKeyAgo, todayISO } from "../src/lib/dates";
import { asRole, bearer, CEO, http, login, resetDb } from "./helpers";

const ROLES: Role[] = ["ceo", "admin", "manager", "accountant", "teacher"];
const FORBIDDEN = { error: "Bu amal uchun ruxsat yo'q" };
const DAY_MS = 86_400_000;

// src/api/types.ts: DashboardStats / ScheduleResponse — kalitlar va tartib
const STATS_KEYS = ["leads", "students", "groups", "debtors", "trial", "paid", "leftActive", "leftTrial"];
const EVENT_KEYS = ["id", "room", "start", "duration", "groupName", "courseName", "teacher", "dateRange", "students", "maxStudents", "color", "days"];

let ceo: string;
beforeEach(async () => {
  await resetDb();
  ceo = await login(CEO.phone);
});
afterAll(resetDb);

const stats = async (token = ceo) => {
  const res = await http().get("/api/dashboard/stats").set(bearer(token));
  expect(res.status).toBe(200);
  return res.body as Record<string, number>;
};
const revenue = async (token = ceo) => {
  const res = await http().get("/api/dashboard/revenue").set(bearer(token));
  expect(res.status).toBe(200);
  return res.body as Array<{ month: string; value: number }>;
};
const schedule = async (token = ceo) => {
  const res = await http().get("/api/dashboard/schedule").set(bearer(token));
  expect(res.status).toBe(200);
  return res.body as { rooms: string[]; events: Array<Record<string, unknown>> };
};

/** Joriy (biznes zonasi, UTC+5 — DST yo'q) oyning boshlanish onasi: mustaqil hisob */
const monthStart = () => new Date(`${todayISO().slice(0, 7)}-01T00:00:00+05:00`);
const enrollmentOf = (groupId: number, studentId: number) => ({ studentId_groupId: { studentId, groupId } });

describe("GET /dashboard/stats", () => {
  it("demo ma'lumotda mock'ning seed raqamlari: leads 4, students 23, groups 6, debtors 7, leftActive 2", async () => {
    const s = await stats();
    expect(Object.keys(s)).toEqual(STATS_KEYS);
    expect(s).toMatchObject({ leads: 4, students: 23, groups: 6, debtors: 7, trial: 0, leftActive: 2, leftTrial: 0 });
    expect(Object.values(s).every((v) => Number.isInteger(v))).toBe(true);
  });

  it("paid = joriy oyda to'lov qilgan UNIKAL o'quvchilar (mock formulasi bo'yicha xotirada qayta hisoblanadi)", async () => {
    const month = todayISO().slice(0, 7);
    const payments = await prisma.payment.findMany();
    const expected = new Set(payments.filter((p) => dayStr(p.date).startsWith(month)).map((p) => p.studentId)).size;
    expect(expected).toBeGreaterThan(0); // seed: har kuni 0..24 kun oldingi to'lovlar, jumladan bugungi
    expect((await stats()).paid).toBe(expected);
  });

  it("leads: faqat new / contacted / trial", async () => {
    expect((await stats()).leads).toBe(4);
    await prisma.lead.updateMany({ where: { id: 1 }, data: { status: "converted" } });
    await prisma.lead.updateMany({ where: { id: 2 }, data: { status: "lost" } });
    expect((await stats()).leads).toBe(2);
    await prisma.lead.create({ data: { name: "Yangi", phone: "900000000", status: "trial" } });
    expect((await stats()).leads).toBe(3);
  });

  it("students / debtors: o'chirilmagan va faol o'quvchilar; qarzdor = balans < 0", async () => {
    // seed: i % 3 === 2 -> balans -300000 (7 ta qarzdor); id'lar 3, 6, 9, ... 21
    const debtorIds = (await prisma.student.findMany({ where: { balance: { lt: 0 } }, select: { id: true }, orderBy: { id: "asc" } })).map((s) => s.id);
    expect(debtorIds).toEqual([3, 6, 9, 12, 15, 18, 21]);
    await prisma.student.update({ where: { id: 3 }, data: { active: false } }); // nofaol qarzdor: ikkalasidan ham tushadi
    expect(await stats()).toMatchObject({ students: 22, debtors: 6 });
    await prisma.student.update({ where: { id: 6 }, data: { deletedAt: new Date() } }); // o'chirilgan qarzdor
    expect(await stats()).toMatchObject({ students: 21, debtors: 5 });
    await prisma.student.update({ where: { id: 9 }, data: { balance: 0 } }); // balans 0 — qarzdor emas
    await prisma.student.update({ where: { id: 1 }, data: { balance: -1 } }); // -1 — qarzdor
    expect(await stats()).toMatchObject({ students: 21, debtors: 5 });
  });

  it("groups: faqat status Active", async () => {
    await prisma.group.update({ where: { id: 1 }, data: { status: "Archive" } });
    await prisma.group.update({ where: { id: 2 }, data: { status: "Completed" } });
    expect((await stats()).groups).toBe(4);
  });

  it("trial: faol enrollmentlar, qo'shilganiga <= 14 sutka (o'chirilgan o'quvchi va nofaol enrollment sanalmaydi, kelajak sanasi sanaladi)", async () => {
    await prisma.enrollment.updateMany({ data: { joinedAt: new Date(Date.now() - 60 * DAY_MS) } });
    expect((await stats()).trial).toBe(0);
    const join = (groupId: number, studentId: number, ms: number) =>
      prisma.enrollment.update({ where: enrollmentOf(groupId, studentId), data: { joinedAt: new Date(Date.now() + ms) } });
    await join(1, 1, -3_600_000); // 1 soat oldin
    await join(1, 2, -13 * DAY_MS); // 13 kun oldin
    await join(1, 3, -15 * DAY_MS); // 15 kun oldin — trial emas
    await join(1, 4, 5 * DAY_MS); // kelajak — mock'da sanaladi
    await join(1, 5, -2 * DAY_MS);
    await prisma.enrollment.update({ where: enrollmentOf(1, 5), data: { active: false, leftAt: new Date() } }); // nofaol — sanalmaydi
    await join(1, 6, -2 * DAY_MS);
    await prisma.student.update({ where: { id: 6 }, data: { deletedAt: new Date() } }); // o'chirilgan o'quvchi — sanalmaydi
    expect((await stats()).trial).toBe(3); // 1, 2, 4
  });

  it("leftActive / leftTrial: shu oy (biznes zonasida oy boshidan) chiqqan nofaol enrollmentlar; leftTrial = (leftAt - joinedAt) <= 14 sutka", async () => {
    // Avval seeddagi 2 ta chiqqanni o'tgan oyga suramiz, keyin aniq holatlar tuzamiz
    await prisma.enrollment.updateMany({ where: { active: false }, data: { leftAt: new Date(monthStart().getTime() - DAY_MS) } });
    expect(await stats()).toMatchObject({ leftActive: 0, leftTrial: 0 });

    const now = Date.now();
    const leave = (groupId: number, studentId: number, joinedAt: Date, leftAt: Date | null) =>
      prisma.enrollment.update({ where: enrollmentOf(groupId, studentId), data: { active: false, joinedAt, leftAt } });
    const ago = (ms: number) => new Date(now - ms);
    const start = monthStart();

    await leave(1, 1, ago(10 * DAY_MS), new Date(now)); // 10 kun o'qigan -> leftTrial
    await leave(1, 2, ago(20 * DAY_MS), new Date(now)); // 20 kun -> leftActive
    await leave(1, 3, new Date(start.getTime() - 14 * DAY_MS), start); // oy boshida chiqdi (>= chegara kiradi), aynan 14 kun -> leftTrial
    await leave(1, 4, new Date(start.getTime() - 14 * DAY_MS - 1), start); // 14 kun + 1 ms -> leftActive
    await leave(1, 5, ago(100 * DAY_MS), new Date(start.getTime() - 1)); // oy boshidan 1 ms oldin -> hisobga kirmaydi
    await leave(1, 6, ago(5 * DAY_MS), null); // leftAt yo'q — hisobga kirmaydi
    await leave(1, 7, ago(5 * DAY_MS), new Date(now));
    await prisma.student.update({ where: { id: 7 }, data: { deletedAt: new Date() } }); // o'chirilgan o'quvchi — hisobga kirmaydi
    await prisma.enrollment.update({ where: enrollmentOf(1, 8), data: { joinedAt: ago(30 * DAY_MS), leftAt: new Date(now) } }); // hali faol — hisobga kirmaydi

    expect(await stats()).toMatchObject({ leftActive: 2, leftTrial: 2 });
  });

  it("paid: oy chegaralari, takroriy to'lovlar bitta o'quvchi, o'chirilgan o'quvchi to'lovi ham sanaladi", async () => {
    await prisma.payment.deleteMany();
    expect((await stats()).paid).toBe(0);
    const [y, m] = todayISO().split("-").map(Number);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const month = todayISO().slice(0, 7);
    const pay = (studentId: number, date: string) => prisma.payment.create({ data: { studentId, amount: BigInt(1000), date: dayDate(date) } });
    await pay(1, `${month}-01`);
    await pay(1, `${month}-${String(lastDay).padStart(2, "0")}`); // o'sha o'quvchi — bitta
    await pay(2, `${month}-01`);
    await pay(3, monthKeyAgo(1) + "-28"); // o'tgan oy
    await pay(4, `${monthKeyAgo(-1)}-01`); // keyingi oy
    await pay(5, `${month}-01`);
    await prisma.student.update({ where: { id: 5 }, data: { deletedAt: new Date() } }); // o'chirilgan o'quvchi to'lovi sanaladi
    expect((await stats()).paid).toBe(3);
  });
});

describe("GET /dashboard/revenue", () => {
  it("12 oy, eskisidan yangisiga; joriy oy oxirida; kalitlar {month, value}; seed to'lovlari xotirada hisoblangan yig'indiga teng", async () => {
    const rows = await revenue();
    expect(rows).toHaveLength(12);
    const months = Array.from({ length: 12 }, (_, i) => monthKeyAgo(11 - i));
    expect(rows.map((r) => r.month)).toEqual(months);
    expect(rows[11].month).toBe(todayISO().slice(0, 7));
    expect(Object.keys(rows[0])).toEqual(["month", "value"]);

    const expected = new Map(months.map((mo) => [mo, 0]));
    for (const p of await prisma.payment.findMany()) {
      const k = dayStr(p.date).slice(0, 7);
      if (expected.has(k)) expected.set(k, expected.get(k)! + Number(p.amount));
    }
    expect(rows.map((r) => r.value)).toEqual(months.map((mo) => expected.get(mo)));
    expect(rows[11].value).toBeGreaterThan(0);
    expect(rows.reduce((s, r) => s + r.value, 0)).toBe(Number((await prisma.payment.aggregate({ _sum: { amount: true } }))._sum.amount)); // seed: hammasi oxirgi 12 oyda
  });

  it("oy chegaralari: eng eski oyning 1-kuni kiradi, undan oldingi kun va keyingi oy kirmaydi; BigInt yig'indi aniq", async () => {
    await prisma.payment.deleteMany();
    const oldest = monthKeyAgo(11);
    const cur = monthKeyAgo(0);
    const pay = (amount: number, date: string) => prisma.payment.create({ data: { studentId: 1, amount: BigInt(amount), date: dayDate(date) } });
    const dayBefore = dayStr(new Date(dayDate(`${oldest}-01`).getTime() - DAY_MS));
    await pay(111, dayBefore); // 12-oy oldin: tashqarida
    await pay(1_000, `${oldest}-01`);
    await pay(2_000, `${oldest}-15`);
    await pay(100_000_000_000, `${cur}-01`);
    await pay(100_000_000_000, `${cur}-10`);
    await pay(50, `${monthKeyAgo(-1)}-01`); // keyingi oy: tashqarida
    await pay(77, `${monthKeyAgo(-3)}-15`);
    const rows = await revenue();
    expect(rows[0]).toEqual({ month: oldest, value: 3_000 });
    expect(rows[11]).toEqual({ month: cur, value: 200_000_000_000 });
    expect(rows.slice(1, 11).every((r) => r.value === 0)).toBe(true);
    expect(rows.reduce((s, r) => s + r.value, 0)).toBe(200_000_003_000);
  });

  it("to'lov yo'q bo'lsa 12 ta nol", async () => {
    await prisma.payment.deleteMany();
    const rows = await revenue();
    expect(rows).toHaveLength(12);
    expect(rows.every((r) => r.value === 0)).toBe(true);
  });
});

describe("GET /dashboard/schedule", () => {
  it("demo: 6 xona va 6 ta hodisa; mock'dagi maydonlar va qiymatlar", async () => {
    const s = await schedule();
    expect(Object.keys(s)).toEqual(["rooms", "events"]);
    expect(s.rooms).toEqual(["1-xona", "2-xona", "3-xona", "4-xona", "5-xona", "7-xona"]);
    expect(s.events).toHaveLength(6);
    expect(Object.keys(s.events[0])).toEqual(EVENT_KEYS);
    expect(s.events[0]).toEqual({
      id: "1", room: "5-xona", start: 660, duration: 90, groupName: "KIDS English", courseName: "English", teacher: "Pardayev Jahongir",
      dateRange: "15 apr—15 sep", students: 11, maxStudents: 20, color: "#4f7cff", days: ["odd"],
    });
    expect(s.events.map((e) => e.id)).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(s.events.map((e) => [e.groupName, e.room, e.start, e.duration, e.students, e.maxStudents, e.days])).toEqual([
      ["KIDS English", "5-xona", 660, 90, 11, 20, ["odd"]],
      ["IELTS", "3-xona", 960, 90, 4, 25, ["odd"]], // 5 ta yozilgan, 1 tasi chiqib ketgan
      ["Koreys tili", "2-xona", 840, 90, 3, 15, ["odd"]],
      ["General English", "1-xona", 540, 90, 2, 20, ["even"]],
      ["SAT Math", "7-xona", 840, 120, 2, 20, ["odd"]],
      ["Speaking Club", "4-xona", 1080, 60, 2, 15, ["odd", "even"]], // "Every day"
    ]);
    expect(s.events[1]).toMatchObject({ courseName: "IELTS", color: "#a78bfa", dateRange: "13 apr—13 dec", teacher: "Pardayev Jahongir" });
    expect(s.events[4]).toMatchObject({ courseName: "SAT", teacher: "Toshmatov Jasur", dateRange: "10 apr—10 nov" });
    for (const e of s.events) expect(Object.keys(e)).toEqual(EVENT_KEYS); // tag / tagColor yo'q (mock chiqarmaydi)
  });

  it("hodisalarga kirmaydi: Active bo'lmagan guruh, xonasiz guruh; xonalar ro'yxatida hamma xonalar bor", async () => {
    await prisma.group.update({ where: { id: 1 }, data: { status: "Archive" } });
    await prisma.group.update({ where: { id: 2 }, data: { roomId: null } });
    await prisma.room.create({ data: { name: "9-xona", capacity: 10 } });
    const s = await schedule();
    expect(s.events.map((e) => e.id)).toEqual(["3", "4", "5", "6"]);
    expect(s.rooms).toEqual(["1-xona", "2-xona", "3-xona", "4-xona", "5-xona", "7-xona", "9-xona"]);
  });

  it("start vaqti: yaroqsiz / oraliqdan tashqari vaqtli guruhlar tashlanadi; 23:59 va 00:00 kiradi", async () => {
    const set = (id: number, lessonStartTime: string) => prisma.group.update({ where: { id }, data: { lessonStartTime } });
    await set(1, "abc");
    await set(2, "24:00");
    await set(3, "23:59");
    await set(4, "00:00");
    await set(5, "-1:30");
    const s = await schedule();
    expect(s.events.map((e) => [e.id, e.start])).toEqual([["3", 1439], ["4", 0], ["6", 1080]]);
  });

  it("davomiylik kursning lessonDuration'idan: 10..480 oralig'iga qisqartiriladi, o'qib bo'lmasa / 0 bo'lsa 90", async () => {
    const set = (id: number, lessonDuration: string) => prisma.course.update({ where: { id }, data: { lessonDuration } });
    await set(1, "5 minutes"); // English -> 10
    await set(2, "9999 minutes"); // IELTS -> 480
    await set(3, "abc"); // Korean -> 90
    await set(4, "0 minutes"); // SAT: parseInt = 0 -> 90
    await set(5, "45"); // Speaking
    const byGroup = Object.fromEntries((await schedule()).events.map((e) => [e.groupName, e.duration]));
    expect(byGroup).toEqual({ "KIDS English": 10, IELTS: 480, "Koreys tili": 90, "General English": 10, "SAT Math": 90, "Speaking Club": 45 });
  });

  it("students: faqat faol va o'chirilmagan o'quvchilar; days: Odd/Even/Other/Every day", async () => {
    await prisma.student.update({ where: { id: 1 }, data: { deletedAt: new Date() } });
    await prisma.enrollment.update({ where: enrollmentOf(1, 2), data: { active: false, leftAt: new Date() } });
    await prisma.group.update({ where: { id: 3 }, data: { days: "Other" } });
    await prisma.group.update({ where: { id: 4 }, data: { days: "Weekends" } }); // noma'lum qiymat -> other
    const events = (await schedule()).events;
    expect(events[0].students).toBe(9);
    expect(events.map((e) => e.days)).toEqual([["odd"], ["odd"], ["other"], ["other"], ["odd"], ["odd", "even"]]);
  });

  it("dateRange: bir xonali kun yozuvi 0 siz ('5 may')", async () => {
    await prisma.group.update({ where: { id: 1 }, data: { startDate: dayDate("2026-05-05"), endDate: dayDate("2027-01-09") } });
    expect((await schedule()).events[0].dateRange).toBe("5 may—9 jan");
  });
});

describe("ruxsatlar", () => {
  it("stats / revenue — FINANCE (ceo, admin, manager, accountant); teacher 403", async () => {
    for (const role of ROLES) {
      const u = await asRole(role);
      for (const path of ["/api/dashboard/stats", "/api/dashboard/revenue"]) {
        const res = await http().get(path).set(bearer(u.token));
        if (role === "teacher") {
          expect(res.status, `${role} ${path}`).toBe(403);
          expect(res.body).toEqual(FORBIDDEN);
        } else {
          expect(res.status, `${role} ${path}`).toBe(200);
        }
      }
    }
  });

  it("schedule — hamma rollar (o'qituvchi ham hamma guruhlarni ko'radi)", async () => {
    for (const role of ROLES) {
      const u = await asRole(role);
      const res = await http().get("/api/dashboard/schedule").set(bearer(u.token));
      expect(res.status, role).toBe(200);
      expect(res.body.events).toHaveLength(6);
    }
  });

  it("tokensiz 401", async () => {
    for (const path of ["stats", "revenue", "schedule"]) {
      const res = await http().get(`/api/dashboard/${path}`);
      expect(res.status, path).toBe(401);
      expect(res.body).toEqual({ error: "Avtorizatsiya talab qilinadi" });
    }
  });

  it("noma'lum yo'l 404", async () => {
    const res = await http().get("/api/dashboard/nope").set(bearer(ceo));
    expect(res.status).toBe(404);
  });
});
