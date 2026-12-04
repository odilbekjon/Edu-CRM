import { beforeAll, describe, expect, it } from "vitest";
import type { Role } from "@prisma/client";
import { prisma } from "../src/db";
import { MAX_AMOUNT } from "../src/lib/constants";
import { dayDate, dayStr, monthKeyAgo, todayISO } from "../src/lib/dates";
import { asRole, bearer, CEO, http, login, makeUser, resetDb } from "./helpers";

const ROLES: Role[] = ["ceo", "admin", "manager", "accountant", "teacher"];
const FINANCE: Role[] = ["ceo", "admin", "manager", "accountant"];
const ADMINS: Role[] = ["ceo", "admin"];
const FORBIDDEN = { error: "Bu amal uchun ruxsat yo'q" };

// docs/api-contract.md (ApiPayment / ApiWithdrawal) kalitlari — frontend tiplari (src/api/types.ts) kalitlarining ustiga userId/branchId kabi mock qo'shimchalari
const PAYMENT_KEYS = {
  id: 1, studentId: 1, amount: 1, method: 1, date: 1, comment: 1, createdById: 1, branchId: 1, student: 1, createdBy: 1,
};
const WITHDRAWAL_KEYS = {
  id: 1, studentId: 1, groupId: 1, amount: 1, date: 1, period: 1, comment: 1, createdById: 1, student: 1, group: 1, createdBy: 1,
};
const sortedKeys = (o: object) => Object.keys(o).sort();

let ceo: string;
beforeAll(async () => {
  await resetDb();
  ceo = await login(CEO.phone);
});

/* ───────── yordamchilar ───────── */

let seq = 0;
/** Boshlang'ich balans bor bo'lsa, unga mos "ochilish" yozuvi (to'lov yoki yechim) ham yaratiladi — invariant buzilmasligi uchun */
async function newStudent(o: { balance?: bigint; branchId?: number | null; active?: boolean; deletedAt?: Date | null } = {}) {
  const balance = o.balance ?? 0n;
  const s = await prisma.student.create({
    data: {
      fullName: `Pul Test ${++seq}`, phone: String(931_000_000 + seq), balance, branchId: o.branchId ?? null,
      active: o.active ?? true, deletedAt: o.deletedAt ?? null,
    },
  });
  if (balance > 0n) await prisma.payment.create({ data: { studentId: s.id, amount: balance, date: dayDate("2019-01-01"), method: "Opening" } });
  if (balance < 0n) await prisma.charge.create({ data: { studentId: s.id, amount: -balance, date: dayDate("2019-01-01") } });
  return s;
}

const newGroup = (o: { name?: string; price?: number; start?: string; end?: string; status?: "Active" | "Archive" | "Completed" } = {}) =>
  prisma.group.create({
    data: {
      name: o.name ?? `Pul guruh ${++seq}`, startDate: dayDate(o.start ?? "2031-01-01"), endDate: dayDate(o.end ?? "2031-12-31"),
      price: BigInt(o.price ?? 100_000), status: o.status ?? "Active", courseId: 1, teacherId: 2,
    },
  });

const enroll = (studentId: number, groupId: number, active = true) =>
  prisma.enrollment.create({ data: { studentId, groupId, active, leftAt: active ? null : new Date() } });

const balanceOf = async (id: number) => Number((await prisma.student.findUniqueOrThrow({ where: { id } })).balance);

/** Invariant: har bir o'quvchi uchun balans = Σ to'lovlar − Σ yechimlar */
async function expectBalancesConsistent() {
  const students = await prisma.student.findMany();
  const pays = await prisma.payment.groupBy({ by: ["studentId"], _sum: { amount: true } });
  const chs = await prisma.charge.groupBy({ by: ["studentId"], _sum: { amount: true } });
  const p = new Map(pays.map((x) => [x.studentId, x._sum.amount ?? 0n]));
  const c = new Map(chs.map((x) => [x.studentId, x._sum.amount ?? 0n]));
  const broken = students.filter((s) => s.balance !== (p.get(s.id) ?? 0n) - (c.get(s.id) ?? 0n)).map((s) => s.id);
  expect(broken).toEqual([]);
}

const pay = (token: string, body: object) => http().post("/api/payments").set(bearer(token)).send(body);
const withdraw = (token: string, body: object) => http().post("/api/payments/withdrawals").set(bearer(token)).send(body);

/* ───────── ruxsatlar ───────── */

describe("ruxsatlar matritsasi", () => {
  it("o'qish/yozish — FINANCE; o'chirish — ADMINS; tokensiz 401", async () => {
    const s = await newStudent();
    for (const role of ROLES) {
      const u = await asRole(role);
      const finance = FINANCE.includes(role);
      expect((await http().get("/api/payments").set(bearer(u.token))).status, `GET ${role}`).toBe(finance ? 200 : 403);
      expect((await http().get("/api/payments/withdrawals").set(bearer(u.token))).status, `GET w ${role}`).toBe(finance ? 200 : 403);
      const created = await pay(u.token, { studentId: s.id, amount: 1000 });
      expect(created.status, `POST ${role}`).toBe(finance ? 200 : 403);
      if (!finance) expect(created.body).toEqual(FORBIDDEN);
      expect((await withdraw(u.token, { studentId: s.id, amount: 1000 })).status, `POST w ${role}`).toBe(finance ? 200 : 403);
      // ruxsat tekshiruvi 404 dan oldin: ADMINS bo'lmasa 403, bo'lsa mavjud bo'lmagan id uchun 404
      const delP = await http().delete("/api/payments/999999").set(bearer(u.token));
      const delW = await http().delete("/api/payments/withdrawals/999999").set(bearer(u.token));
      expect(delP.status, `DELETE ${role}`).toBe(ADMINS.includes(role) ? 404 : 403);
      expect(delW.status, `DELETE w ${role}`).toBe(ADMINS.includes(role) ? 404 : 403);
      const charge = await http().post("/api/payments/charge-month").set(bearer(u.token)).send({ period: "2031-02" });
      expect(charge.status, `charge-month ${role}`).toBe(ADMINS.includes(role) ? 200 : 403);
    }
    for (const [method, url] of [["get", "/api/payments"], ["post", "/api/payments"], ["get", "/api/payments/withdrawals"], ["post", "/api/payments/charge-month"], ["delete", "/api/payments/1"]] as const) {
      const res = await http()[method](url);
      expect(res.status, `${method} ${url}`).toBe(401);
      expect(res.body).toEqual({ error: "Avtorizatsiya talab qilinadi" });
    }
  });
});

/* ───────── to'lovlar ───────── */

describe("GET /api/payments", () => {
  it("barcha to'lovlar: mock kalitlari, date DESC + id DESC tartibi, sana — 'YYYY-MM-DD', summa — son", async () => {
    const res = await http().get("/api/payments").set(bearer(ceo));
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(await prisma.payment.count());
    const first = res.body[0];
    expect(sortedKeys(first)).toEqual(sortedKeys(PAYMENT_KEYS));
    expect(sortedKeys(first.student)).toEqual(["fullName", "id", "phone"]);
    expect(sortedKeys(first.createdBy)).toEqual(["fullName", "id"]);
    expect(res.body.find((p: { createdById: number }) => p.createdById === 1).createdBy).toEqual({ id: 1, fullName: "Odilbek Safarov" });
    expect(typeof first.amount).toBe("number");
    expect(first.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const order = res.body.map((p: { date: string; id: number }) => [p.date, p.id] as const);
    expect(order).toEqual([...order].sort((a, b) => b[0].localeCompare(a[0]) || b[1] - a[1]));
  });

  it("filtrlar: studentId, method, from/to (kun chegaralari kiradi)", async () => {
    const s = await newStudent();
    const other = await newStudent();
    for (const [date, method] of [["2020-01-10", "Cash"], ["2020-01-20", "Card"], ["2020-02-05", "Cash"]] as const) {
      expect((await pay(ceo, { studentId: s.id, amount: 1000, date, method })).status).toBe(200);
    }
    await pay(ceo, { studentId: other.id, amount: 5000, date: "2020-01-20" });
    const get = async (qs: string) => (await http().get(`/api/payments?studentId=${s.id}${qs}`).set(bearer(ceo))).body as Array<{ date: string; method: string }>;

    expect((await get("")).map((p) => p.date)).toEqual(["2020-02-05", "2020-01-20", "2020-01-10"]);
    expect((await get("&method=Cash")).map((p) => p.date)).toEqual(["2020-02-05", "2020-01-10"]);
    expect((await get("&method=cash")).length).toBe(0); // aniq moslik
    expect((await get("&from=2020-01-20")).map((p) => p.date)).toEqual(["2020-02-05", "2020-01-20"]);
    expect((await get("&to=2020-01-20")).map((p) => p.date)).toEqual(["2020-01-20", "2020-01-10"]);
    expect((await get("&from=2020-01-20&to=2020-01-20")).map((p) => p.date)).toEqual(["2020-01-20"]);
    expect(await get("&from=2020-02-01&to=2020-01-01")).toEqual([]);
    expect((await get("&from=&to=")).length).toBe(3); // bo'sh qiymat — filtr yo'q
    // mock: satr taqqoslash (`date >= from`) — to'liq bo'lmagan / yaroqsiz qiymatlar ham shunday ishlaydi
    expect((await get("&from=2020-02")).map((p) => p.date)).toEqual(["2020-02-05"]); // "2020-02-05" >= "2020-02"
    expect((await get("&to=2020-02")).map((p) => p.date)).toEqual(["2020-01-20", "2020-01-10"]); // "2020-02-05" > "2020-02"
    expect((await get("&from=2020-02-31")).length).toBe(0); // birinchi mos sana 2020-03-01
    expect((await get("&to=2020-02-31")).length).toBe(3);
    expect((await get("&from=abc")).length).toBe(0);
    expect((await get("&to=abc")).length).toBe(3);
    expect((await get("&from=9999-99-99")).length).toBe(0);
    expect((await get("&to=0000-01-01")).length).toBe(0);
    // studentId: mock `p.studentId === Number(studentId)` — yaroqsiz bo'lsa hech narsa
    for (const bad of ["abc", "0", "-1", "1.5", "99999999999"]) {
      expect((await http().get(`/api/payments?studentId=${bad}`).set(bearer(ceo))).body, bad).toEqual([]);
    }
    expect((await http().get("/api/payments?studentId=").set(bearer(ceo))).body.length).toBeGreaterThan(10); // bo'sh — filtr yo'q
  });
});

describe("POST /api/payments", () => {
  it("balans oshadi; javob: mock kalitlari (createdBy yo'q), student.balance — yangi qiymat, standart usul/sana, createdById/branchId", async () => {
    const s = await newStudent({ balance: -500_000n, branchId: 2 });
    const accountant = await asRole("accountant");
    const res = await pay(accountant.token, { studentId: s.id, amount: 750_000 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: expect.any(Number), studentId: s.id, amount: 750_000, method: "Cash", date: todayISO(), comment: null,
      createdById: accountant.id, branchId: 2,
      student: { id: s.id, fullName: s.fullName, phone: s.phone, balance: 250_000 },
    });
    expect(Object.keys(res.body)).not.toContain("createdBy");
    expect(await balanceOf(s.id)).toBe(250_000);
    // ro'yxatda esa createdBy bor
    const list = await http().get(`/api/payments?studentId=${s.id}`).set(bearer(ceo));
    expect(list.body[0]).toMatchObject({ id: res.body.id, createdBy: { id: accountant.id }, student: { fullName: s.fullName } });
    await expectBalancesConsistent();
  });

  it("maydonlar: usul/izoh/sana, matn sifatida kelgan son va studentId, kasr summa yaxlitlanadi", async () => {
    const s = await newStudent();
    const res = await pay(ceo, { studentId: String(s.id), amount: "1000.6", method: " Click ", comment: "  Mart oyi  ", date: "2026-03-15" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ studentId: s.id, amount: 1001, method: "Click", comment: "Mart oyi", date: "2026-03-15" });
    expect(await balanceOf(s.id)).toBe(1001);
    const blank = await pay(ceo, { studentId: s.id, amount: 5, method: "", comment: "", date: null });
    expect(blank.body).toMatchObject({ method: "Cash", comment: null, date: todayISO() });
  });

  it("tekshirish tartibi (mock): o'quvchi 404 -> summa -> sana -> usul -> izoh; xabarlar so'zma-so'z", async () => {
    const s = await newStudent();
    const gone = await newStudent({ deletedAt: new Date() });
    // o'quvchi xatosi (404) summa xatosidan (400) OLDIN keladi
    for (const bad of [undefined, null, "", "abc", 0, -3, 1.5, 99_999_999_999, gone.id]) {
      const r = await pay(ceo, { studentId: bad, amount: -1 });
      expect(r.status, String(bad)).toBe(404);
      expect(r.body).toEqual({ error: "O'quvchi topilmadi" });
    }
    const bad = async (body: object) => {
      const r = await pay(ceo, { studentId: s.id, ...body });
      expect(r.status).toBe(400);
      return r.body.error as string;
    };
    expect(await bad({})).toBe("Summa 0 dan katta bo'lishi kerak");
    expect(await bad({ amount: 0 })).toBe("Summa 0 dan katta bo'lishi kerak");
    expect(await bad({ amount: -5 })).toBe("Summa 0 dan katta bo'lishi kerak");
    expect(await bad({ amount: "abc" })).toBe("Summa 0 dan katta bo'lishi kerak");
    expect(await bad({ amount: null })).toBe("Summa 0 dan katta bo'lishi kerak");
    expect(await bad({ amount: Number.MAX_SAFE_INTEGER })).toBe("Summa juda katta");
    expect(await bad({ amount: MAX_AMOUNT + 1 })).toBe("Summa juda katta");
    expect(await bad({ amount: 100, date: "2026-13-01" })).toBe("Sana YYYY-MM-DD ko'rinishida bo'lishi kerak");
    expect(await bad({ amount: 100, date: "2026-02-30" })).toBe("Sana YYYY-MM-DD ko'rinishida bo'lishi kerak");
    expect(await bad({ amount: 100, date: "15.03.2026" })).toBe("Sana YYYY-MM-DD ko'rinishida bo'lishi kerak");
    expect(await bad({ amount: 100, date: 20260315 })).toBe("Sana YYYY-MM-DD ko'rinishida bo'lishi kerak");
    expect(await bad({ amount: 100, method: "x".repeat(31) })).toBe("To'lov usuli 30 belgidan oshmasligi kerak");
    expect(await bad({ amount: 100, comment: "x".repeat(501) })).toBe("Izoh 500 belgidan oshmasligi kerak");
    // birinchi xato qaytadi: summa sanadan oldin
    expect(await bad({ amount: 0, date: "xx", method: "x".repeat(99) })).toBe("Summa 0 dan katta bo'lishi kerak");
    expect(await bad({ amount: 5, date: "xx", method: "x".repeat(99) })).toBe("Sana YYYY-MM-DD ko'rinishida bo'lishi kerak");
    // hech narsa yozilmagan
    expect(await prisma.payment.count({ where: { studentId: s.id } })).toBe(0);
    expect(await balanceOf(s.id)).toBe(0);
  });

  it("MAX_AMOUNT (100 mlrd) o'tadi; balans 2^31 dan oshsa ham aniq (BigInt)", async () => {
    const s = await newStudent();
    for (const n of [1, 2]) {
      const r = await pay(ceo, { studentId: s.id, amount: MAX_AMOUNT });
      expect(r.status).toBe(200);
      expect(r.body.amount).toBe(MAX_AMOUNT);
      expect(r.body.student.balance).toBe(n * MAX_AMOUNT);
    }
    expect(await balanceOf(s.id)).toBe(2 * MAX_AMOUNT);
    const list = await http().get(`/api/payments?studentId=${s.id}`).set(bearer(ceo));
    expect(list.body.map((p: { amount: number }) => p.amount)).toEqual([MAX_AMOUNT, MAX_AMOUNT]);
    await expectBalancesConsistent();
  });

  it("parallel to'lovlar balansni yo'qotmaydi (bitta tranzaksiya, increment)", async () => {
    const s = await newStudent();
    const results = await Promise.all(Array.from({ length: 12 }, (_, i) => pay(ceo, { studentId: s.id, amount: (i + 1) * 1000 })));
    expect(results.map((r) => r.status)).toEqual(Array(12).fill(200));
    expect(await balanceOf(s.id)).toBe(78_000);
    // har bir javobdagi balans har xil (ketma-ketlashtirilgan)
    expect(new Set(results.map((r) => r.body.student.balance)).size).toBe(12);
    await expectBalancesConsistent();
  });
});

describe("DELETE /api/payments/:id", () => {
  it("to'lovni o'chiradi (204), balans kamayadi; qayta o'chirish va yaroqsiz id — 404 'To'lov topilmadi'", async () => {
    const s = await newStudent();
    const p = await pay(ceo, { studentId: s.id, amount: 300_000 });
    await pay(ceo, { studentId: s.id, amount: 200_000 });
    expect(await balanceOf(s.id)).toBe(500_000);
    const del = await http().delete(`/api/payments/${p.body.id}`).set(bearer(ceo));
    expect(del.status).toBe(204);
    expect(del.text).toBe("");
    expect(await balanceOf(s.id)).toBe(200_000);
    expect(await prisma.payment.findUnique({ where: { id: p.body.id } })).toBeNull();
    for (const id of [String(p.body.id), "abc", "0", "-1", "1.5", "99999999999", "withdrawals"]) {
      const r = await http().delete(`/api/payments/${id}`).set(bearer(ceo));
      expect(r.status, id).toBe(404);
      expect(r.body).toEqual({ error: "To'lov topilmadi" });
    }
    expect(await balanceOf(s.id)).toBe(200_000);
    await expectBalancesConsistent();
  });

  it("o'chirilgan (soft-delete) o'quvchining to'lovi ham balansni tuzatadi", async () => {
    const s = await newStudent();
    const p = await pay(ceo, { studentId: s.id, amount: 90_000 });
    await prisma.student.update({ where: { id: s.id }, data: { deletedAt: new Date(), active: false } });
    expect((await http().delete(`/api/payments/${p.body.id}`).set(bearer(ceo))).status).toBe(204);
    expect(await balanceOf(s.id)).toBe(0);
    // endi unga yangi to'lov qo'shib bo'lmaydi
    expect((await pay(ceo, { studentId: s.id, amount: 1 })).status).toBe(404);
  });

  it("parallel ikki marta o'chirish: biri 204, biri 404, balans bir marta kamayadi", async () => {
    const s = await newStudent();
    const p = await pay(ceo, { studentId: s.id, amount: 70_000 });
    await pay(ceo, { studentId: s.id, amount: 30_000 });
    const rs = await Promise.all([1, 2, 3].map(() => http().delete(`/api/payments/${p.body.id}`).set(bearer(ceo))));
    expect(rs.map((r) => r.status).sort()).toEqual([204, 404, 404]);
    expect(await balanceOf(s.id)).toBe(30_000);
    await expectBalancesConsistent();
  });
});

/* ───────── yechimlar ───────── */

describe("withdrawals", () => {
  it("GET: barcha yechimlar (oylik ham), mock kalitlari, date DESC + id DESC, from/to filtri", async () => {
    const res = await http().get("/api/payments/withdrawals").set(bearer(ceo));
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(await prisma.charge.count());
    const monthly = res.body.find((w: { period: string | null }) => w.period === monthKeyAgo(0));
    expect(monthly).toBeTruthy();
    expect(sortedKeys(monthly)).toEqual(sortedKeys(WITHDRAWAL_KEYS));
    expect(sortedKeys(monthly.student)).toEqual(["fullName", "id", "phone"]);
    expect(monthly.createdBy).toEqual({ id: 1, fullName: "Odilbek Safarov" });
    expect(typeof monthly.amount).toBe("number");
    const withGroup = res.body.find((w: { group: unknown }) => w.group);
    expect(sortedKeys(withGroup.group)).toEqual(["course", "id", "name"]);
    expect(Object.keys(withGroup.group.course)).toEqual(["name"]);
    const order = res.body.map((w: { date: string; id: number }) => [w.date, w.id] as const);
    expect(order).toEqual([...order].sort((a, b) => b[0].localeCompare(a[0]) || b[1] - a[1]));

    const s = await newStudent();
    await withdraw(ceo, { studentId: s.id, amount: 10, date: "2020-05-05" });
    await withdraw(ceo, { studentId: s.id, amount: 20, date: "2020-05-06" });
    const ranged = await http().get("/api/payments/withdrawals?from=2020-05-06&to=2020-05-31").set(bearer(ceo));
    expect(ranged.body.map((w: { amount: number }) => w.amount)).toEqual([20]);
    expect((await http().get("/api/payments/withdrawals?from=abc").set(bearer(ceo))).body).toEqual([]);
  });

  it("POST: balans kamayadi (qarz bo'lishi mumkin), guruh bilan/guruhsiz, period=null, 200 + to'liq shakl", async () => {
    const s = await newStudent({ balance: 100_000n });
    const g = await prisma.group.findUniqueOrThrow({ where: { id: 1 }, include: { course: true } });
    const res = await withdraw(ceo, { studentId: s.id, amount: 350_000, groupId: g.id, comment: " Kitob ", date: "2026-03-01" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: expect.any(Number), studentId: s.id, groupId: g.id, amount: 350_000, date: "2026-03-01", period: null, comment: "Kitob", createdById: 1,
      student: { id: s.id, fullName: s.fullName, phone: s.phone },
      group: { id: g.id, name: g.name, course: { name: g.course.name } },
      createdBy: { id: 1, fullName: "Odilbek Safarov" },
    });
    expect(await balanceOf(s.id)).toBe(-250_000);
    const bare = await withdraw(ceo, { studentId: s.id, amount: 1_000, groupId: "", comment: null });
    expect(bare.body).toMatchObject({ groupId: null, group: null, comment: null, date: todayISO(), period: null });
    expect(await balanceOf(s.id)).toBe(-251_000);
    await expectBalancesConsistent();
  });

  it("POST tekshirish tartibi: o'quvchi 404 -> summa -> sana -> guruh (400 yaroqsiz, 404 yo'q) -> izoh", async () => {
    const s = await newStudent();
    const gone = await newStudent({ deletedAt: new Date() });
    for (const sid of [undefined, "abc", gone.id, 99_999_999]) {
      const r = await withdraw(ceo, { studentId: sid, amount: 0 });
      expect([r.status, r.body]).toEqual([404, { error: "O'quvchi topilmadi" }]);
    }
    const err = async (body: object) => {
      const r = await withdraw(ceo, { studentId: s.id, ...body });
      return [r.status, r.body.error] as const;
    };
    expect(await err({})).toEqual([400, "Summa 0 dan katta bo'lishi kerak"]);
    expect(await err({ amount: MAX_AMOUNT + 1 })).toEqual([400, "Summa juda katta"]);
    expect(await err({ amount: 5, date: "bad", groupId: "x" })).toEqual([400, "Sana YYYY-MM-DD ko'rinishida bo'lishi kerak"]);
    expect(await err({ amount: 5, groupId: "x", comment: "y".repeat(501) })).toEqual([400, "Guruh noto'g'ri"]);
    expect(await err({ amount: 5, groupId: -2 })).toEqual([400, "Guruh noto'g'ri"]);
    expect(await err({ amount: 5, groupId: 99_999_999 })).toEqual([404, "Guruh topilmadi"]);
    expect(await err({ amount: 5, groupId: 3_000_000_000 })).toEqual([400, "Guruh noto'g'ri"]); // INTEGER chegarasidan katta
    expect(await err({ amount: 5, groupId: 1, comment: "y".repeat(501) })).toEqual([400, "Izoh 500 belgidan oshmasligi kerak"]);
    expect(await prisma.charge.count({ where: { studentId: s.id } })).toBe(0);
    expect(await balanceOf(s.id)).toBe(0);
  });

  it("DELETE: balans qaytadi (+amount), 204; yo'q yozuv — 404 'Yozuv topilmadi'; parallel — bir marta", async () => {
    const s = await newStudent({ balance: 50_000n });
    const w = await withdraw(ceo, { studentId: s.id, amount: 20_000 });
    expect(await balanceOf(s.id)).toBe(30_000);
    expect((await http().delete(`/api/payments/withdrawals/${w.body.id}`).set(bearer(ceo))).status).toBe(204);
    expect(await balanceOf(s.id)).toBe(50_000);
    for (const id of [String(w.body.id), "abc", "0", "99999999999"]) {
      const r = await http().delete(`/api/payments/withdrawals/${id}`).set(bearer(ceo));
      expect([r.status, r.body], id).toEqual([404, { error: "Yozuv topilmadi" }]);
    }
    const w2 = await withdraw(ceo, { studentId: s.id, amount: 10_000 });
    const rs = await Promise.all([1, 2].map(() => http().delete(`/api/payments/withdrawals/${w2.body.id}`).set(bearer(ceo))));
    expect(rs.map((r) => r.status).sort()).toEqual([204, 404]);
    expect(await balanceOf(s.id)).toBe(50_000);
    // oylik (period bor) yechimni ham o'chirish mumkin
    const monthly = await prisma.charge.findFirstOrThrow({ where: { period: { not: null } } });
    const before = await balanceOf(monthly.studentId);
    expect((await http().delete(`/api/payments/withdrawals/${monthly.id}`).set(bearer(ceo))).status).toBe(204);
    expect(await balanceOf(monthly.studentId)).toBe(before + Number(monthly.amount));
    await expectBalancesConsistent();
  });
});

/* ───────── oylik yechim ───────── */

describe("POST /api/payments/charge-month", () => {
  const PERIOD = "2031-03"; // seed guruhlari (2026) bu davrda tugagan — faqat quyidagi fixture'lar yechiladi
  const charge = (token: string, body: object = { period: PERIOD }) => http().post("/api/payments/charge-month").set(bearer(token)).send(body);

  it("davr formati: noto'g'ri bo'lsa 400 va hech narsa yozilmaydi", async () => {
    const before = await prisma.charge.count();
    for (const period of ["2031-13", "2031-00", "2031-3", "031-03", "2031/03", 203103, "2031-03-01", "abc", " 2031-03", true, {}, []]) {
      const r = await charge(ceo, { period });
      expect([r.status, r.body], JSON.stringify(period)).toEqual([400, { error: "Davr YYYY-MM ko'rinishida bo'lishi kerak" }]);
    }
    expect(await prisma.charge.count()).toBe(before);
  });

  it("mos kelgan yozilishlar uchun yechadi; chetlab o'tiladiganlar; {charged, skipped}; idempotent; balans invarianti", async () => {
    const g1 = await newGroup({ price: 100_000 });
    const g2 = await newGroup({ price: 250_000 });
    const gFree = await newGroup({ price: 0 });
    const gArchive = await newGroup({ status: "Archive" });
    const gEnded = await newGroup({ start: "2030-01-01", end: "2031-02-28" });
    const gFuture = await newGroup({ start: "2031-04-01", end: "2031-12-31" });
    const gLastDay = await newGroup({ price: 10_000, start: "2031-03-31", end: "2031-03-31" }); // davrning oxirgi kuni boshlanadi — yechiladi
    const gFirstDay = await newGroup({ price: 20_000, start: "2031-01-01", end: "2031-03-01" }); // davrning birinchi kuni tugaydi — yechiladi

    const a = await newStudent({ balance: 1_000_000n });
    const b = await newStudent();
    const c = await newStudent();
    const d = await newStudent({ active: false });
    const e = await newStudent({ deletedAt: new Date() });
    const f = await newStudent();
    await enroll(a.id, g1.id);
    await enroll(a.id, g2.id);
    await enroll(b.id, g1.id);
    await enroll(c.id, g1.id, false); // guruhdan chiqqan
    await enroll(d.id, g1.id); // faol emas
    await enroll(e.id, g1.id); // o'chirilgan
    await enroll(f.id, gFree.id); // narx 0: mos, lekin yechilmaydi
    await enroll(f.id, gArchive.id);
    await enroll(f.id, gEnded.id);
    await enroll(f.id, gFuture.id);
    await enroll(b.id, gLastDay.id);
    await enroll(b.id, gFirstDay.id);

    const before = await prisma.charge.count();
    const r1 = await charge(ceo);
    expect(r1.status).toBe(200);
    expect(r1.body).toEqual({ charged: 5, skipped: 1 }); // a:g1, a:g2, b:g1, b:gLastDay, b:gFirstDay yechiladi; f:gFree o'tkazib yuboriladi
    expect(await prisma.charge.count()).toBe(before + 5);

    const rows = await prisma.charge.findMany({ where: { period: PERIOD }, orderBy: { id: "asc" } });
    expect(rows.map((x) => [x.studentId, x.groupId, Number(x.amount), x.comment, dayStr(x.date), x.createdById])).toEqual([
      [a.id, g1.id, 100_000, `${g1.name} — ${PERIOD}`, todayISO(), 1],
      [a.id, g2.id, 250_000, `${g2.name} — ${PERIOD}`, todayISO(), 1],
      [b.id, g1.id, 100_000, `${g1.name} — ${PERIOD}`, todayISO(), 1],
      [b.id, gLastDay.id, 10_000, `${gLastDay.name} — ${PERIOD}`, todayISO(), 1],
      [b.id, gFirstDay.id, 20_000, `${gFirstDay.name} — ${PERIOD}`, todayISO(), 1],
    ]);
    expect(await balanceOf(a.id)).toBe(1_000_000 - 350_000);
    expect(await balanceOf(b.id)).toBe(-130_000);
    for (const untouched of [c, d, e, f]) expect(await balanceOf(untouched.id)).toBe(0);

    // takroriy chaqiruv: hech narsa qo'shilmaydi (idempotent), hammasi "skipped"
    const r2 = await charge(ceo);
    expect(r2.body).toEqual({ charged: 0, skipped: 6 });
    expect(await prisma.charge.count()).toBe(before + 5);
    expect(await balanceOf(a.id)).toBe(650_000);

    // yechimlar ro'yxatida period bilan ko'rinadi
    const list = await http().get("/api/payments/withdrawals?from=" + todayISO()).set(bearer(ceo));
    expect(list.body.filter((w: { period: string | null }) => w.period === PERIOD)).toHaveLength(5);

    // qo'lda yechim (period=null) dedupe'ga ta'sir qilmaydi; yangi yozilgan o'quvchi keyingi chaqiruvda yechiladi
    await withdraw(ceo, { studentId: c.id, amount: 1, groupId: g1.id });
    await prisma.enrollment.update({ where: { studentId_groupId: { studentId: c.id, groupId: g1.id } }, data: { active: true, leftAt: null } });
    const r3 = await charge(ceo);
    expect(r3.body).toEqual({ charged: 1, skipped: 6 });
    expect(await balanceOf(c.id)).toBe(-1 - 100_000);

    // guruhi o'chirilgan yechim (groupId = null) boshqa guruhni to'smaydi
    await prisma.group.delete({ where: { id: g2.id } });
    expect((await prisma.charge.findFirstOrThrow({ where: { studentId: a.id, period: PERIOD, amount: 250_000n } })).groupId).toBeNull();
    expect((await charge(ceo)).body).toEqual({ charged: 0, skipped: 6 }); // g2 yozilishi kaskad bilan ketdi, qolgan 6 tasi mos
    await expectBalancesConsistent();
  });

  it("parallel chaqiruvlar ikki marta yechmaydi (advisory lock)", async () => {
    const g = await newGroup({ price: 40_000, start: "2032-01-01", end: "2032-12-31" });
    const students = await Promise.all([1, 2, 3, 4].map(() => newStudent()));
    for (const s of students) await enroll(s.id, g.id);
    const rs = await Promise.all([1, 2, 3].map(() => charge(ceo, { period: "2032-06" })));
    expect(rs.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(rs.map((r) => r.body.charged).sort()).toEqual([0, 0, 4]);
    expect(await prisma.charge.count({ where: { groupId: g.id, period: "2032-06" } })).toBe(4);
    for (const s of students) expect(await balanceOf(s.id)).toBe(-40_000);
    await expectBalancesConsistent();
  });

  it("davr berilmasa — joriy oy (biznes vaqt zonasida); qayta chaqiruv hech narsa yozmaydi; invariant saqlanadi", async () => {
    const before = await prisma.charge.count({ where: { period: monthKeyAgo(0) } });
    const r = await charge(ceo, {});
    expect(r.status).toBe(200);
    expect(Object.keys(r.body)).toEqual(["charged", "skipped"]);
    expect((await prisma.charge.count({ where: { period: monthKeyAgo(0) } })) - before).toBe(r.body.charged);
    expect((await charge(ceo, { period: null })).body.charged).toBe(0);
    expect((await charge(ceo, { period: "" })).body.charged).toBe(0);
    await expectBalancesConsistent();
  });

  it("keng ko'lamli: 300 o'quvchi bitta tranzaksiyada, balanslar aniq", async () => {
    const g = await newGroup({ price: 123_456, start: "2033-01-01", end: "2033-12-31" });
    const g2 = await newGroup({ price: 1_000, start: "2033-01-01", end: "2033-12-31" });
    const created = await prisma.student.createManyAndReturn({
      data: Array.from({ length: 300 }, (_, i) => ({ fullName: `Ommaviy ${i}`, phone: String(932_000_000 + i), balance: BigInt(i) })),
      select: { id: true },
    });
    await prisma.payment.createMany({
      data: created.map((s, i) => ({ studentId: s.id, amount: BigInt(i), date: dayDate("2019-01-01"), method: "Opening" })).filter((p) => p.amount > 0n),
    });
    await prisma.enrollment.createMany({ data: created.flatMap((s, i) => [{ studentId: s.id, groupId: g.id }, ...(i % 2 ? [{ studentId: s.id, groupId: g2.id }] : [])]) });
    const r = await charge(ceo, { period: "2033-05" });
    expect(r.body).toEqual({ charged: 450, skipped: 0 });
    const sample = await prisma.student.findMany({ where: { id: { in: created.map((s) => s.id) } }, orderBy: { id: "asc" } });
    sample.forEach((s, i) => expect(Number(s.balance), `#${i}`).toBe(i - 123_456 - (i % 2 ? 1_000 : 0)));
    await expectBalancesConsistent();
  });
});

/* ───────── umumiy invariant ───────── */

describe("balans invarianti", () => {
  it("barcha yozuvlardan keyin har bir o'quvchi: balans = Σ to'lovlar − Σ yechimlar", async () => {
    await expectBalancesConsistent();
  });

  it("makeUser() bilan yaratilgan boshqa filial foydalanuvchisi: to'lovning branchId'si o'quvchi filialidan olinadi", async () => {
    const u = await makeUser("manager", { branchId: 3 });
    const token = await login(u.phone, u.password);
    const s = await newStudent({ branchId: 2 });
    const r = await pay(token, { studentId: s.id, amount: 10 });
    expect(r.body.branchId).toBe(2);
    expect(r.body.createdById).toBe(u.id);
    const noBranch = await newStudent();
    expect((await pay(token, { studentId: noBranch.id, amount: 10 })).body.branchId).toBeNull();
  });
});
