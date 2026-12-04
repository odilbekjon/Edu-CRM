import { beforeAll, describe, expect, it } from "vitest";
import type { Role } from "@prisma/client";
import { prisma } from "../src/db";
import { MAX_AMOUNT } from "../src/lib/constants";
import { dayDate, todayISO } from "../src/lib/dates";
import { asRole, bearer, CEO, http, login, makeUser, resetDb } from "./helpers";

const ROLES: Role[] = ["ceo", "admin", "manager", "accountant", "teacher"];
const FINANCE: Role[] = ["ceo", "admin", "manager", "accountant"];
const ADMINS: Role[] = ["ceo", "admin"];
const FORBIDDEN = { error: "Bu amal uchun ruxsat yo'q" };

// Mock'dagi ExpenseRow (docs/api-contract.md ApiExpense): frontend tipining har bir kaliti + branchId
const EXPENSE_KEYS = {
  id: 1, title: 1, category: 1, amount: 1, date: 1, comment: 1, payee: 1, method: 1, kind: 1, branchId: 1,
};

let ceo: string;
beforeAll(async () => {
  await resetDb();
  ceo = await login(CEO.phone);
});

const post = (token: string, body: object) => http().post("/api/expenses").set(bearer(token)).send(body);
const patch = (token: string, id: number | string, body: object) => http().patch(`/api/expenses/${id}`).set(bearer(token)).send(body);

describe("ruxsatlar matritsasi", () => {
  it("o'qish/yaratish/o'zgartirish — FINANCE; o'chirish — ADMINS; tokensiz 401", async () => {
    for (const role of ROLES) {
      const u = await asRole(role);
      const finance = FINANCE.includes(role);
      expect((await http().get("/api/expenses").set(bearer(u.token))).status, `GET ${role}`).toBe(finance ? 200 : 403);
      const created = await post(u.token, { title: `Perm ${role}`, amount: 1000 });
      expect(created.status, `POST ${role}`).toBe(finance ? 200 : 403);
      if (!finance) expect(created.body).toEqual(FORBIDDEN);
      const target = await prisma.expense.create({ data: { title: `Target ${role}`, amount: 5n, date: dayDate(todayISO()) } });
      expect((await patch(u.token, target.id, { title: "Yangi" })).status, `PATCH ${role}`).toBe(finance ? 200 : 403);
      const del = await http().delete(`/api/expenses/${target.id}`).set(bearer(u.token));
      expect(del.status, `DELETE ${role}`).toBe(ADMINS.includes(role) ? 204 : 403);
      if (!ADMINS.includes(role)) await prisma.expense.delete({ where: { id: target.id } });
    }
    for (const [method, url] of [["get", "/api/expenses"], ["post", "/api/expenses"], ["patch", "/api/expenses/1"], ["delete", "/api/expenses/1"]] as const) {
      expect((await http()[method](url)).status, `${method} ${url}`).toBe(401);
    }
  });
});

describe("GET /api/expenses", () => {
  it("mock kalitlari, date DESC + id DESC tartibi, summa — son, sana — 'YYYY-MM-DD'", async () => {
    const res = await http().get("/api/expenses").set(bearer(ceo));
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(await prisma.expense.count());
    expect(res.body.length).toBeGreaterThanOrEqual(12);
    for (const e of res.body) expect(Object.keys(e).sort()).toEqual(Object.keys(EXPENSE_KEYS).sort());
    expect(res.body[0]).toMatchObject({ category: expect.any(String), kind: "expense", method: "Cash", comment: null, payee: null, branchId: null });
    expect(typeof res.body[0].amount).toBe("number");
    expect(res.body[0].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const order = res.body.map((e: { date: string; id: number }) => [e.date, e.id] as const);
    expect(order).toEqual([...order].sort((a, b) => b[0].localeCompare(a[0]) || b[1] - a[1]));
  });

  it("filtrlar: category (aniq moslik), from/to (kunlar kiradi; mock'dagi satr taqqoslash)", async () => {
    for (const [title, category, date] of [["A", "Zeta", "2020-03-10"], ["B", "Zeta", "2020-03-10"], ["C", "Zeta", "2020-04-01"], ["D", "Other", "2020-03-10"]]) {
      expect((await post(ceo, { title, amount: 100, category, date })).status).toBe(200);
    }
    const get = async (qs: string) => (await http().get(`/api/expenses?category=Zeta${qs}`).set(bearer(ceo))).body as Array<{ title: string }>;
    expect((await get("")).map((e) => e.title)).toEqual(["C", "B", "A"]); // sana kamayish, bir xil sanada id kamayish
    expect((await http().get("/api/expenses?category=zeta").set(bearer(ceo))).body).toEqual([]);
    expect((await get("&from=2020-03-10&to=2020-03-10")).map((e) => e.title)).toEqual(["B", "A"]);
    expect((await get("&from=2020-03-11")).map((e) => e.title)).toEqual(["C"]);
    expect((await get("&to=2020-03-31")).map((e) => e.title)).toEqual(["B", "A"]);
    expect(await get("&from=2020-04-02")).toEqual([]);
    expect(await get("&from=2020-03-31&to=2020-03-01")).toEqual([]);
    expect(await get("&from=abc")).toEqual([]);
    expect((await get("&to=abc")).length).toBe(3);
    expect((await get("&from=&to=")).length).toBe(3);
    expect((await http().get("/api/expenses?from=2020-03-01&to=2020-03-31").set(bearer(ceo))).body).toHaveLength(3); // Zeta A, B + Other D
  });
});

describe("POST /api/expenses", () => {
  it("standart qiymatlar; filial — foydalanuvchining filiali; javob — xom qator (mock kalitlari)", async () => {
    const res = await post(ceo, { title: "  Ijara  ", amount: "1500000.4" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: expect.any(Number), title: "Ijara", category: "Other", amount: 1_500_000, date: todayISO(), comment: null, payee: null,
      method: "Cash", kind: "expense", branchId: 1, // CEO filiali (YA IELTS Campus)
    });
    expect(Object.keys(res.body).sort()).toEqual(Object.keys(EXPENSE_KEYS).sort());
    const row = await prisma.expense.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(row.amount).toBe(1_500_000n);
    // filialsiz foydalanuvchi -> branchId null; aniq berilgani ustun; null yuborilsa ham foydalanuvchi filialiga tushadi (mock: `f.branchId ?? me.branchId`)
    const accountant = await asRole("accountant");
    expect((await post(accountant.token, { title: "X", amount: 1 })).body.branchId).toBeNull();
    expect((await post(accountant.token, { title: "X", amount: 1, branchId: 3 })).body.branchId).toBe(3);
    expect((await post(ceo, { title: "X", amount: 1, branchId: 3 })).body.branchId).toBe(3);
    expect((await post(ceo, { title: "X", amount: 1, branchId: null })).body.branchId).toBe(1);
    expect((await post(ceo, { title: "X", amount: 1, branchId: "" })).body.branchId).toBe(1);
    const bm = await makeUser("manager", { branchId: 2 });
    expect((await post(await login(bm.phone, bm.password), { title: "X", amount: 1 })).body.branchId).toBe(2);
  });

  it("barcha maydonlar", async () => {
    const res = await post(ceo, {
      title: "Reklama", amount: 250_000, category: " Marketing ", date: "2026-02-03", comment: " Instagram ", payee: " Meta ", method: "Card", kind: "refund", branchId: 2,
    });
    expect(res.body).toMatchObject({
      title: "Reklama", amount: 250_000, category: "Marketing", date: "2026-02-03", comment: "Instagram", payee: "Meta", method: "Card", kind: "refund", branchId: 2,
    });
  });

  it("tekshirish tartibi va xabarlar (mock bilan so'zma-so'z)", async () => {
    const err = async (body: object) => {
      const r = await post(ceo, body);
      expect(r.status, JSON.stringify(body)).toBe(400);
      return r.body.error as string;
    };
    expect(await err({})).toBe("Nomi kerak");
    expect(await err({ title: "   ", amount: 5 })).toBe("Nomi kerak");
    expect(await err({ title: "x".repeat(201), amount: 5 })).toBe("Nomi 200 belgidan oshmasligi kerak");
    expect(await err({ title: "T" })).toBe("Summa 0 dan katta bo'lishi kerak");
    expect(await err({ title: "T", amount: 0 })).toBe("Summa 0 dan katta bo'lishi kerak");
    expect(await err({ title: "T", amount: -1 })).toBe("Summa 0 dan katta bo'lishi kerak");
    expect(await err({ title: "T", amount: MAX_AMOUNT + 1 })).toBe("Summa juda katta");
    expect(await err({ title: "T", amount: 1, category: "" })).toBe("Kategoriya kerak");
    expect(await err({ title: "T", amount: 1, category: null })).toBe("Kategoriya kerak"); // mock: faqat undefined — standart qiymat
    expect(await err({ title: "T", amount: 1, category: "c".repeat(41) })).toBe("Kategoriya 40 belgidan oshmasligi kerak");
    expect(await err({ title: "T", amount: 1, date: "2026-1-1" })).toBe("Sana YYYY-MM-DD ko'rinishida bo'lishi kerak");
    expect(await err({ title: "T", amount: 1, date: null })).toBe("Sana kerak");
    expect(await err({ title: "T", amount: 1, date: "" })).toBe("Sana kerak");
    expect(await err({ title: "T", amount: 1, comment: "c".repeat(501) })).toBe("Izoh 500 belgidan oshmasligi kerak");
    expect(await err({ title: "T", amount: 1, payee: "p".repeat(121) })).toBe("Oluvchi 120 belgidan oshmasligi kerak");
    expect(await err({ title: "T", amount: 1, method: "" })).toBe("To'lov usuli kerak");
    expect(await err({ title: "T", amount: 1, method: "m".repeat(31) })).toBe("To'lov usuli 30 belgidan oshmasligi kerak");
    expect(await err({ title: "T", amount: 1, kind: "income" })).toBe("Turi noto'g'ri");
    expect(await err({ title: "T", amount: 1, kind: null })).toBe("Turi noto'g'ri");
    expect(await err({ title: "T", amount: 1, branchId: 99_999 })).toBe("Filial topilmadi");
    expect(await err({ title: "T", amount: 1, branchId: "abc" })).toBe("Filial noto'g'ri");
    expect(await err({ title: "T", amount: 1, branchId: 3_000_000_000 })).toBe("Filial noto'g'ri");
    // tartib: nom -> summa -> kategoriya -> sana -> izoh -> oluvchi -> usul -> tur -> filial
    expect(await err({ amount: 0, category: "", date: "x" })).toBe("Nomi kerak");
    expect(await err({ title: "T", amount: 0, category: "" })).toBe("Summa 0 dan katta bo'lishi kerak");
    expect(await err({ title: "T", amount: 1, category: "", date: "x" })).toBe("Kategoriya kerak");
    expect(await err({ title: "T", amount: 1, date: "x", comment: "c".repeat(501) })).toBe("Sana YYYY-MM-DD ko'rinishida bo'lishi kerak");
    expect(await err({ title: "T", amount: 1, kind: "bad", branchId: 99_999 })).toBe("Turi noto'g'ri");
    expect(await prisma.expense.count({ where: { title: "T" } })).toBe(0);
  });

  it("MAX_AMOUNT (100 mlrd) o'tadi va aniq qaytadi", async () => {
    const r = await post(ceo, { title: "Katta", amount: MAX_AMOUNT });
    expect(r.status).toBe(200);
    expect(r.body.amount).toBe(MAX_AMOUNT);
    const list = await http().get("/api/expenses?category=Other").set(bearer(ceo));
    expect(list.body.find((e: { id: number }) => e.id === r.body.id).amount).toBe(MAX_AMOUNT);
  });
});

describe("PATCH /api/expenses/:id", () => {
  it("qisman yangilaydi (faqat yuborilgan maydonlar), to'liq qatorni qaytaradi", async () => {
    const e = (await post(ceo, { title: "Asl", amount: 1000, category: "Rent", payee: "Ega", comment: "izoh", branchId: 2 })).body;
    let r = await patch(ceo, e.id, { amount: 2500 });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ...e, amount: 2500 });
    r = await patch(ceo, e.id, { title: " Yangi ", kind: "refund", date: "2025-12-31", method: "Click" });
    expect(r.body).toEqual({ ...e, amount: 2500, title: "Yangi", kind: "refund", date: "2025-12-31", method: "Click" });
    // null / bo'sh satr — izoh, oluvchi va filialni tozalaydi
    r = await patch(ceo, e.id, { comment: "", payee: null, branchId: null });
    expect(r.body).toMatchObject({ comment: null, payee: null, branchId: null, category: "Rent" });
    r = await patch(ceo, e.id, {});
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ id: e.id, title: "Yangi", amount: 2500 });
    expect(await prisma.expense.findUniqueOrThrow({ where: { id: e.id } })).toMatchObject({ amount: 2500n, kind: "refund" });
  });

  it("404 tekshiruvi validatsiyadan oldin; xabarlar; xato bo'lsa hech narsa o'zgarmaydi", async () => {
    for (const id of ["99999", "abc", "0", "-1", "1.5", "99999999999"]) {
      const r = await patch(ceo, id, { amount: -1 });
      expect([r.status, r.body], id).toEqual([404, { error: "Yozuv topilmadi" }]);
    }
    const e = (await post(ceo, { title: "Saqla", amount: 700 })).body;
    const err = async (body: object) => {
      const r = await patch(ceo, e.id, body);
      expect(r.status).toBe(400);
      return r.body.error as string;
    };
    expect(await err({ title: "" })).toBe("Nomi kerak");
    expect(await err({ amount: 0 })).toBe("Summa 0 dan katta bo'lishi kerak");
    expect(await err({ amount: MAX_AMOUNT + 1 })).toBe("Summa juda katta");
    expect(await err({ title: "Yangi", amount: 5, kind: "bad" })).toBe("Turi noto'g'ri");
    expect(await err({ title: "Yangi", branchId: 99_999 })).toBe("Filial topilmadi");
    expect(await err({ date: "2026-02-30" })).toBe("Sana YYYY-MM-DD ko'rinishida bo'lishi kerak");
    expect(await prisma.expense.findUniqueOrThrow({ where: { id: e.id } })).toMatchObject({ title: "Saqla", amount: 700n });
  });
});

describe("DELETE /api/expenses/:id", () => {
  it("o'chiradi (204, bo'sh tana); qayta o'chirish va yaroqsiz id — 404 'Yozuv topilmadi'", async () => {
    const e = (await post(ceo, { title: "O'chiriladi", amount: 10 })).body;
    const del = await http().delete(`/api/expenses/${e.id}`).set(bearer(ceo));
    expect(del.status).toBe(204);
    expect(del.text).toBe("");
    expect(await prisma.expense.findUnique({ where: { id: e.id } })).toBeNull();
    for (const id of [String(e.id), "abc", "0", "-3", "99999999999"]) {
      const r = await http().delete(`/api/expenses/${id}`).set(bearer(ceo));
      expect([r.status, r.body], id).toEqual([404, { error: "Yozuv topilmadi" }]);
    }
  });
});
