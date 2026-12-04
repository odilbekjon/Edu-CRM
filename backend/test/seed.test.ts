import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { config } from "../src/config";
import { prisma } from "../src/db";
import { dayStr } from "../src/lib/dates";
import { verifyPassword } from "../src/lib/password";
import { ensureSeed } from "../src/seed";
import { CEO, FREE_TEACHER, http, resetDb, TEACHER } from "./helpers";

beforeAll(resetDb);
afterAll(resetDb);

describe("demo seed (mock bilan bir xil)", () => {
  it("jadval hajmlari", async () => {
    expect(await prisma.branch.count()).toBe(3);
    expect(await prisma.course.count()).toBe(5);
    expect(await prisma.room.count()).toBe(6);
    expect(await prisma.user.count()).toBe(6);
    expect(await prisma.group.count()).toBe(6);
    expect(await prisma.student.count()).toBe(23);
    expect(await prisma.enrollment.count()).toBe(26);
    expect(await prisma.expense.count()).toBe(12);
    expect(await prisma.lead.count()).toBe(4);
    expect(await prisma.reminder.count()).toBe(1);
    expect(await prisma.notification.count()).toBe(2);
  });

  it("foydalanuvchilar: CEO va 5 demo o'qituvchi, parol 1111 (bcrypt)", async () => {
    const users = await prisma.user.findMany({ orderBy: { id: "asc" } });
    expect(users.map((u) => [u.id, u.uid, u.fullName, u.phone, u.role])).toEqual([
      [1, "1000001", "Odilbek Safarov", "915179774", "ceo"],
      [2, "1591260", "Pardayev Jahongir", "939866676", "teacher"],
      [3, "1591261", "Rahimova Dilnoza", "901234567", "teacher"],
      [4, "1591262", "Toshmatov Jasur", "942345678", "teacher"],
      [5, "1591263", "Karimov Ulugbek", "913456789", "teacher"],
      [6, "1591264", "Yusupova Malika", "954567890", "teacher"],
    ]);
    for (const u of users) {
      expect(u.passwordHash).toMatch(/^\$2[aby]\$/);
      expect(await verifyPassword("1111", u.passwordHash)).toBe(true);
    }
    expect(CEO.phone).toBe(users[0].phone);
    expect(TEACHER.phone).toBe(users[1].phone);
    expect(FREE_TEACHER.phone).toBe(users[4].phone);
  });

  it("guruhlar, sanalar va xonalar", async () => {
    const groups = await prisma.group.findMany({ orderBy: { id: "asc" }, include: { room: true, course: true } });
    expect(groups.map((g) => [g.name, dayStr(g.startDate), dayStr(g.endDate), g.days, g.lessonStartTime, Number(g.price), g.room?.name, g.course.name])).toEqual([
      ["KIDS English", "2026-04-15", "2026-09-15", "Odd days", "11:00", 500000, "5-xona", "English"],
      ["IELTS", "2026-04-13", "2026-12-13", "Odd days", "16:00", 800000, "3-xona", "IELTS"],
      ["Koreys tili", "2026-04-13", "2026-08-13", "Odd days", "14:00", 600000, "2-xona", "Korean"],
      ["General English", "2026-04-01", "2026-10-01", "Even days", "09:00", 450000, "1-xona", "English"],
      ["SAT Math", "2026-04-10", "2026-11-10", "Odd days", "14:00", 900000, "7-xona", "SAT"],
      ["Speaking Club", "2026-04-05", "2026-09-05", "Every day", "18:00", 400000, "4-xona", "English Speaking"],
    ]);
    // guruhdan chiqqan o'quvchilar
    expect(await prisma.enrollment.count({ where: { active: false } })).toBe(2);
  });

  it("balans = to'lovlar yig'indisi − yechimlar yig'indisi (har bir o'quvchi uchun)", async () => {
    const students = await prisma.student.findMany();
    const pays = await prisma.payment.groupBy({ by: ["studentId"], _sum: { amount: true } });
    const chs = await prisma.charge.groupBy({ by: ["studentId"], _sum: { amount: true } });
    const p = new Map(pays.map((x) => [x.studentId, x._sum.amount ?? 0n]));
    const c = new Map(chs.map((x) => [x.studentId, x._sum.amount ?? 0n]));
    for (const s of students) expect(s.balance, s.fullName).toBe((p.get(s.id) ?? 0n) - (c.get(s.id) ?? 0n));
    // har uchinchi o'quvchi qarzdor (indeks 2, 5, 8, ...)
    const debtors = students.filter((s) => s.balance < 0n);
    expect(debtors.length).toBe(7);
  });

  it("id hisoblagichlari seed'dan keyin davom etadi", async () => {
    const u = await prisma.user.create({ data: { uid: "9999991", fullName: "Seq", phone: "900000099", passwordHash: "x" } });
    expect(u.id).toBe(7);
    await prisma.user.delete({ where: { id: u.id } });
  });
});

describe("ensureSeed", () => {
  it("bazada foydalanuvchi bo'lsa hech narsa qilmaydi (idempotent)", async () => {
    expect(await ensureSeed({ demo: true })).toBe("o'tkazib yuborildi (bazada foydalanuvchilar bor)");
    expect(await ensureSeed({ demo: false })).toBe("o'tkazib yuborildi (bazada foydalanuvchilar bor)");
    expect(await prisma.user.count()).toBe(6);
    expect(await prisma.student.count()).toBe(23);
  });

  it("bir vaqtda bir nechta chaqiruv — faqat bitta seed yoziladi", async () => {
    await resetEmpty();
    const results = await Promise.all([ensureSeed({ demo: true }), ensureSeed({ demo: true }), ensureSeed({ demo: true })]);
    expect(results.filter((r) => r === "demo ma'lumotlar yuklandi")).toHaveLength(1);
    expect(await prisma.user.count()).toBe(6);
    expect(await prisma.branch.count()).toBe(3);
  });

  it("demo yoqilmagan: ADMIN_* dan faqat birinchi CEO yaratiladi", async () => {
    await resetEmpty();
    const saved = { ...config.admin };
    Object.assign(config.admin, { phone: "+998 90 111 22 33", password: "S3cret!pass", name: "Boss Admin" });
    try {
      expect(await ensureSeed({ demo: false })).toBe("birinchi CEO yaratildi");
    } finally {
      Object.assign(config.admin, saved);
    }
    const users = await prisma.user.findMany();
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({ fullName: "Boss Admin", phone: "901112233", role: "ceo", active: true });
    expect(await prisma.branch.count()).toBe(0);
    const res = await http().post("/api/auth/login").send({ phone: "901112233", password: "S3cret!pass" });
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe("ceo");
  });

  it("ADMIN_* berilmagan yoki noto'g'ri bo'lsa — foydalanuvchi yaratilmaydi", async () => {
    await resetEmpty();
    expect(await ensureSeed({ demo: false })).toMatch(/^ogohlantirish/);
    const saved = { ...config.admin };
    Object.assign(config.admin, { phone: "123", password: "abcd1234" });
    try {
      expect(await ensureSeed({ demo: false })).toMatch(/^xato/);
    } finally {
      Object.assign(config.admin, saved);
    }
    expect(await prisma.user.count()).toBe(0);
  });
});

async function resetEmpty() {
  const rows = await prisma.$queryRaw<Array<{ tablename: string }>>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${rows.map((r) => `"${r.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
}
