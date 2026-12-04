import { beforeAll, describe, expect, it } from "vitest";
import type { Role } from "@prisma/client";
import { prisma } from "../src/db";
import { asRole, bearer, CEO, http, login, makeUser, resetDb } from "./helpers";

const ROLES: Role[] = ["ceo", "admin", "manager", "accountant", "teacher"];

// docs/api-contract.md: ApiNotification { id; text; read; createdAt }
const NOTIFICATION_KEYS = { id: 1, text: 1, read: 1, createdAt: 1 };

let ceo: string;
beforeAll(async () => {
  await resetDb();
  ceo = await login(CEO.phone);
});

type Row = { id: number; text: string; read: boolean; createdAt: string };
const get = async (token: string) => {
  const res = await http().get("/api/notifications").set(bearer(token));
  expect(res.status).toBe(200);
  return res.body as Row[];
};
const readAll = (token: string) => http().post("/api/notifications/read-all").set(bearer(token)).send({});
const readOf = (rows: Row[], text: string) => rows.find((r) => r.text === text)?.read;
const as = async (role: Role) => {
  const u = await makeUser(role);
  return { ...u, token: await login(u.phone, u.password) };
};
const minute = (i: number) => new Date(Date.UTC(2040, 0, 1, 0, i));

describe("ruxsatlar", () => {
  it("hamma rollar ko'ra oladi va o'qilgan deb belgilay oladi; tokensiz 401", async () => {
    for (const role of ROLES) {
      const u = await asRole(role);
      expect((await http().get("/api/notifications").set(bearer(u.token))).status, `GET ${role}`).toBe(200);
      const r = await readAll(u.token);
      expect([r.status, r.body], `read-all ${role}`).toEqual([200, { ok: true }]);
    }
    expect((await http().get("/api/notifications")).status).toBe(401);
    expect((await http().post("/api/notifications/read-all").send({})).status).toBe(401);
  });
});

describe("GET /api/notifications", () => {
  it("seed'dagi hammaga yuborilgan bildirishnomalar: kalitlar, ISO createdAt, o'qilmagan; tartib createdAt DESC + id DESC", async () => {
    const rows = await get(ceo);
    expect(rows.map((r) => r.text).sort()).toEqual(["CRM tizimiga xush kelibsiz!", "Demo ma'lumotlar yuklandi."]);
    for (const r of rows) {
      expect(Object.keys(r).sort()).toEqual(Object.keys(NOTIFICATION_KEYS).sort());
      expect(r.read).toBe(false);
      expect(r.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
      expect(typeof r.id).toBe("number");
    }
    const order = rows.map((r) => [r.createdAt, r.id] as const);
    expect(order).toEqual([...order].sort((a, b) => b[0].localeCompare(a[0]) || b[1] - a[1]));
  });

  it("faqat o'zinikilar + hammaga yuborilganlar; boshqa foydalanuvchining shaxsiylari ko'rinmaydi", async () => {
    const a = await as("manager");
    const b = await as("teacher");
    await prisma.notification.createMany({
      data: [
        { text: "A uchun", userId: a.id, createdAt: minute(1) },
        { text: "B uchun", userId: b.id, createdAt: minute(2) },
        { text: "Hammaga (1)", userId: null, createdAt: minute(3) },
      ],
    });
    const forA = (await get(a.token)).map((r) => r.text);
    const forB = (await get(b.token)).map((r) => r.text);
    expect(forA).toContain("A uchun");
    expect(forA).not.toContain("B uchun");
    expect(forB).toContain("B uchun");
    expect(forB).not.toContain("A uchun");
    expect(forA).toContain("Hammaga (1)");
    expect(forB).toContain("Hammaga (1)");
    // shaxsiy bildirishnomaning `read` ustuni DB'dan keladi
    await prisma.notification.create({ data: { text: "A: o'qilgan", userId: a.id, read: true, createdAt: minute(4) } });
    expect(readOf(await get(a.token), "A: o'qilgan")).toBe(true);
    expect(readOf(await get(a.token), "A uchun")).toBe(false);
  });

  it("tartib: createdAt kamayish, bir xil vaqtda id kamayish; eng ko'pi 50 ta (eng yangilari)", async () => {
    const u = await as("accountant");
    // 60 ta: 0..29 turli vaqt, 30..59 bir xil vaqt (teng bo'lsa id kamayadi)
    const data = Array.from({ length: 60 }, (_, i) => ({ text: `N${i}`, userId: u.id, createdAt: minute(i < 30 ? 100 + i : 200) }));
    await prisma.notification.createMany({ data });
    const rows = await get(u.token);
    expect(rows).toHaveLength(50);
    const order = rows.map((r) => [r.createdAt, r.id] as const);
    expect(order).toEqual([...order].sort((a, b) => b[0].localeCompare(a[0]) || b[1] - a[1]));
    // 30 ta teng vaqtli (id kamayish: N59 ... N30), keyin turli vaqtlilarning eng yangi 20 tasi (N29 ... N10)
    expect(rows.map((r) => r.text)).toEqual([...Array.from({ length: 30 }, (_, i) => `N${59 - i}`), ...Array.from({ length: 20 }, (_, i) => `N${29 - i}`)]);
  });
});

describe("POST /api/notifications/read-all", () => {
  it("o'qilgan holat har bir foydalanuvchi uchun alohida (hammaga yuborilgan), boshqalarning shaxsiylariga tegilmaydi", async () => {
    const a = await as("manager");
    const b = await as("teacher");
    await prisma.notification.createMany({
      data: [
        { text: "RA shaxsiy", userId: a.id, createdAt: minute(300) },
        { text: "RB shaxsiy", userId: b.id, createdAt: minute(301) },
        { text: "R hammaga", userId: null, createdAt: minute(302) },
      ],
    });
    expect(readOf(await get(a.token), "R hammaga")).toBe(false);

    const r = await readAll(a.token);
    expect([r.status, r.body]).toEqual([200, { ok: true }]);

    const forA = await get(a.token);
    expect(readOf(forA, "RA shaxsiy")).toBe(true);
    expect(readOf(forA, "R hammaga")).toBe(true);
    expect(forA.every((n) => n.read)).toBe(true);

    const forB = await get(b.token);
    expect(readOf(forB, "R hammaga")).toBe(false); // B uchun hali o'qilmagan
    expect(readOf(forB, "RB shaxsiy")).toBe(false);
    expect((await prisma.notification.findFirstOrThrow({ where: { text: "RB shaxsiy" } })).read).toBe(false);
    expect((await prisma.notification.findFirstOrThrow({ where: { text: "R hammaga" } })).read).toBe(false); // umumiy qatorning o'zi o'zgarmaydi

    // takroriy chaqiruv xavfsiz (idempotent), qatorlar ikkilanmaydi
    const before = await prisma.notificationRead.count({ where: { userId: a.id } });
    expect((await readAll(a.token)).status).toBe(200);
    expect(await prisma.notificationRead.count({ where: { userId: a.id } })).toBe(before);

    // B o'qiganida A ning holati o'zgarmaydi; keyin kelgan yangi umumiy bildirishnoma o'qilmagan
    await readAll(b.token);
    expect(readOf(await get(b.token), "R hammaga")).toBe(true);
    await prisma.notification.create({ data: { text: "R yangi umumiy", userId: null, createdAt: minute(303) } });
    expect(readOf(await get(a.token), "R yangi umumiy")).toBe(false);
    expect(readOf(await get(b.token), "R yangi umumiy")).toBe(false);
    expect(readOf(await get(a.token), "R hammaga")).toBe(true);
  });

  it("50 tadan ko'p bo'lsa ham HAMMASINI o'qilgan qiladi", async () => {
    const u = await as("admin");
    await prisma.notification.createMany({
      data: [
        ...Array.from({ length: 60 }, (_, i) => ({ text: `BR${i}`, userId: null, createdAt: minute(400 + i) })),
        ...Array.from({ length: 55 }, (_, i) => ({ text: `PR${i}`, userId: u.id, createdAt: minute(500 + i) })),
      ],
    });
    const rows = await get(u.token);
    expect(rows).toHaveLength(50);
    expect(rows.every((r) => !r.read)).toBe(true);
    expect((await readAll(u.token)).status).toBe(200);
    expect(await prisma.notificationRead.count({ where: { userId: u.id } })).toBe(await prisma.notification.count({ where: { userId: null } }));
    expect(await prisma.notification.count({ where: { userId: u.id, read: false } })).toBe(0);
    expect((await get(u.token)).every((r) => r.read)).toBe(true);
  });

  it("foydalanuvchi o'chirilsa o'qilgan belgilari ham o'chadi (CASCADE); umumiy bildirishnoma qoladi", async () => {
    const u = await as("manager");
    await readAll(u.token);
    expect(await prisma.notificationRead.count({ where: { userId: u.id } })).toBeGreaterThan(0);
    await prisma.user.delete({ where: { id: u.id } });
    expect(await prisma.notificationRead.count({ where: { userId: u.id } })).toBe(0);
    expect(await prisma.notification.count({ where: { userId: null } })).toBeGreaterThan(0);
  });
});
