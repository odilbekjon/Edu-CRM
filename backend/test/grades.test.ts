import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Role } from "@prisma/client";
import { prisma } from "../src/db";
import { dayDate, dayStr, todayISO } from "../src/lib/dates";
import { asRole, bearer, CEO, expiredToken, http, login, resetDb, TEACHER } from "./helpers";

const ROLES: Role[] = ["ceo", "admin", "manager", "accountant", "teacher"];
const FORBIDDEN = { error: "Bu amal uchun ruxsat yo'q" };
const NOT_YOURS = { error: "Ruxsat yo'q" };

// Demo ma'lumot: guruh 1 "KIDS English" (o'qituvchi 2 Pardayev; o'quvchilar 1..11), guruh 2 "IELTS" (o'qituvchi 2; 12..16, 14-si chiqib ketgan),
// guruh 4 "General English" (o'qituvchi 3 Rahimova 901234567; 20, 19), guruh 5 "SAT Math" (o'qituvchi 4; 16, 15, 21-si chiqib ketgan)
const G1 = 1;
const G2 = 2;
const G4 = 4;
const G5 = 5;

let ceo: string;
let pardayev: string;
let rahimova: string;
beforeAll(async () => {
  await resetDb();
  ceo = await login(CEO.phone);
  pardayev = await login(TEACHER.phone);
  rahimova = await login("901234567");
});
beforeEach(async () => {
  await prisma.grade.deleteMany();
  await prisma.student.updateMany({ data: { deletedAt: null } });
});

const list = (token: string, qs: string) => http().get(`/api/grades${qs}`).set(bearer(token));
const rating = (token: string, qs = "") => http().get(`/api/grades/rating${qs}`).set(bearer(token));
const put = (token: string, body: unknown) => http().put("/api/grades").set(bearer(token)).send(body as object);
const seedGrades = (rows: Array<[number, number, string, number]>) =>
  prisma.grade.createMany({ data: rows.map(([groupId, studentId, date, value]) => ({ groupId, studentId, date: dayDate(date), value })) });

describe("PUT /api/grades", () => {
  it("baho qo'yadi, {groupId, studentId, value, date} qaytaradi; sana berilmasa — bugun (biznes zonasi)", async () => {
    const res = await put(ceo, { groupId: G1, studentId: 1, value: 85, date: "2026-04-15" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ groupId: G1, studentId: 1, value: 85, date: "2026-04-15" });
    expect(Object.keys(res.body)).toEqual(["groupId", "studentId", "value", "date"]);

    const today = await put(ceo, { groupId: G1, studentId: 2, value: 70 });
    expect(today.body).toEqual({ groupId: G1, studentId: 2, value: 70, date: todayISO() });
    for (const blank of [null, ""]) {
      const r = await put(ceo, { groupId: G1, studentId: 3, value: 70, date: blank });
      expect(r.body.date).toBe(todayISO());
    }
    const saved = await prisma.grade.findMany({ orderBy: { id: "asc" } });
    expect(saved.map((g) => [g.groupId, g.studentId, g.value, dayStr(g.date)])).toEqual([
      [G1, 1, 85, "2026-04-15"], [G1, 2, 70, todayISO()], [G1, 3, 70, todayISO()],
    ]);
  });

  it("upsert (guruh, o'quvchi, sana): bir kunda qayta qo'yilsa o'sha qator yangilanadi; boshqa sana — yangi qator", async () => {
    const body = { groupId: G1, studentId: 1, date: "2026-04-15" };
    await put(ceo, { ...body, value: 50 });
    const first = await prisma.grade.findMany();
    await put(ceo, { ...body, value: 60 });
    await put(ceo, { ...body, value: 60 }); // idempotent
    const after = await prisma.grade.findMany();
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ id: first[0].id, value: 60 });
    await put(ceo, { ...body, date: "2026-04-16", value: 95 });
    expect(await prisma.grade.count()).toBe(2);
  });

  it("bir vaqtda kelgan so'rovlar bitta qatorni yangilaydi (poyga holatida ham 200, takroriy qator yo'q)", async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) => put(ceo, { groupId: G1, studentId: 1, value: i * 5, date: "2026-04-15" })),
    );
    expect(results.map((r) => r.status)).toEqual(Array(10).fill(200));
    expect(await prisma.grade.count()).toBe(1);
  });

  it("chekka sanalar: 0001-01-01 qabul qilinadi, 0000-yil rad etiladi", async () => {
    expect((await put(ceo, { groupId: G1, studentId: 1, value: 5, date: "0001-01-01" })).body.date).toBe("0001-01-01");
    const zero = await put(ceo, { groupId: G1, studentId: 1, value: 5, date: "0000-01-01" });
    expect(zero.status).toBe(400);
    expect(zero.body).toEqual({ error: "Sana YYYY-MM-DD ko'rinishida bo'lishi kerak" });
  });

  it("qiymat 0..100 ga qisqartiriladi va yaxlitlanadi (rad etilmaydi); son bo'lmasa 400", async () => {
    const value = async (v: unknown) => (await put(ceo, { groupId: G1, studentId: 1, value: v, date: "2026-04-15" })).body.value;
    expect(await value(150)).toBe(100);
    expect(await value(-5)).toBe(0);
    expect(await value(72.6)).toBe(73);
    expect(await value(72.4)).toBe(72);
    expect(await value(0.5)).toBe(1);
    expect(await value(-0.4)).toBe(0);
    expect(await value("88")).toBe(88);
    expect(await value(" 91 ")).toBe(91);
    expect(await value(null)).toBe(0); // mock: Number(null) === 0
    expect(await value("")).toBe(0);
    expect(await value(1e9)).toBe(100);
    for (const v of [undefined, "abc", {}, "Infinity", "NaN", [1, 2]]) {
      const res = await put(ceo, { groupId: G1, studentId: 1, value: v });
      expect(res.status, String(v)).toBe(400);
      expect(res.body).toEqual({ error: "Baho son bo'lishi kerak" });
    }
  });

  it("validatsiya tartibi: guruh id -> o'quvchi id -> guruh/ruxsat -> a'zolik -> baho -> sana", async () => {
    const ok = { groupId: G1, studentId: 1, value: 80, date: "2026-04-15" };
    const bad = async (body: object, status: number, error: string, token = ceo) => {
      const res = await put(token, body);
      expect(res.status, JSON.stringify(body)).toBe(status);
      expect(res.body).toEqual({ error });
    };
    await bad({ ...ok, groupId: undefined }, 400, "Guruh noto'g'ri");
    await bad({ ...ok, groupId: -2 }, 400, "Guruh noto'g'ri");
    await bad({ ...ok, groupId: "x", studentId: "y" }, 400, "Guruh noto'g'ri");
    await bad({ ...ok, studentId: undefined }, 400, "O'quvchi noto'g'ri");
    await bad({ ...ok, studentId: 0 }, 400, "O'quvchi noto'g'ri");
    await bad({ ...ok, groupId: 99999 }, 404, "Guruh topilmadi");
    await bad({ ...ok, groupId: G4, studentId: 20 }, 403, "Ruxsat yo'q", pardayev);
    await bad({ ...ok, studentId: 99999 }, 400, "O'quvchi bu guruhga biriktirilmagan");
    await bad({ ...ok, studentId: 20 }, 400, "O'quvchi bu guruhga biriktirilmagan"); // boshqa guruh o'quvchisi
    await bad({ ...ok, studentId: 20, value: "x" }, 400, "O'quvchi bu guruhga biriktirilmagan"); // a'zolik bahodan oldin
    await bad({ ...ok, value: "x", date: "bad" }, 400, "Baho son bo'lishi kerak"); // baho sanadan oldin
    await bad({ ...ok, date: "2026-4-15" }, 400, "Sana YYYY-MM-DD ko'rinishida bo'lishi kerak");
    await bad({ ...ok, date: "2026-02-30" }, 400, "Sana YYYY-MM-DD ko'rinishida bo'lishi kerak");
    await bad({ ...ok, date: 20260415 }, 400, "Sana YYYY-MM-DD ko'rinishida bo'lishi kerak");
    expect(await prisma.grade.count()).toBe(0);
  });

  it("chiqib ketgan o'quvchiga baho qo'yish mumkin (14-o'quvchi), o'chirilgan o'quvchiga — yo'q", async () => {
    expect((await put(ceo, { groupId: G2, studentId: 14, value: 40, date: "2026-04-15" })).status).toBe(200);
    await prisma.student.update({ where: { id: 14 }, data: { deletedAt: new Date() } });
    const res = await put(ceo, { groupId: G2, studentId: 14, value: 41, date: "2026-04-15" });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "O'quvchi bu guruhga biriktirilmagan" });
  });

  it("o'qituvchi faqat o'z guruhiga baho qo'yadi", async () => {
    expect((await put(pardayev, { groupId: G1, studentId: 1, value: 80, date: "2026-04-15" })).status).toBe(200);
    const res = await put(pardayev, { groupId: G4, studentId: 20, value: 80, date: "2026-04-15" });
    expect(res.status).toBe(403);
    expect(res.body).toEqual(NOT_YOURS);
    expect((await put(rahimova, { groupId: G4, studentId: 20, value: 90, date: "2026-04-15" })).status).toBe(200);
    expect(await prisma.grade.count()).toBe(2);
  });
});

describe("GET /api/grades", () => {
  it("har o'quvchining ENG SO'NGGI bahosi (sana, id bo'yicha); tartib — birinchi bahosi (sana, id) bo'yicha (mock'dagi Map)", async () => {
    await seedGrades([
      [G1, 2, "2026-04-10", 50], // id1
      [G1, 1, "2026-04-09", 60], // id2
      [G1, 2, "2026-04-12", 70], // id3
      [G1, 3, "2026-04-11", 80], // id4
      [G1, 4, "2026-04-09", 10], // id5 (id2 bilan bir sana)
      [G2, 12, "2026-04-01", 99], // boshqa guruh — chiqmaydi
    ]);
    const res = await list(ceo, `?groupId=${G1}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { studentId: 1, value: 60 },
      { studentId: 4, value: 10 },
      { studentId: 2, value: 70 },
      { studentId: 3, value: 80 },
    ]);
    expect(Object.keys(res.body[0])).toEqual(["studentId", "value"]);
    expect((await list(ceo, `?groupId=${G5}`)).body).toEqual([]);
  });

  it("eng so'nggi baho sana bo'yicha: keyinroq kiritilgan, lekin oldingi sanali baho yutmaydi", async () => {
    await put(ceo, { groupId: G1, studentId: 1, value: 90, date: "2026-04-20" });
    await put(ceo, { groupId: G1, studentId: 1, value: 30, date: "2026-04-10" });
    expect((await list(ceo, `?groupId=${G1}`)).body).toEqual([{ studentId: 1, value: 90 }]);
    await put(ceo, { groupId: G1, studentId: 1, value: 77, date: "2026-04-20" }); // shu kunda qayta
    expect((await list(ceo, `?groupId=${G1}`)).body).toEqual([{ studentId: 1, value: 77 }]);
  });

  it("o'chirilgan o'quvchining bahosi ro'yxatda qoladi (mock'da filtr yo'q)", async () => {
    await seedGrades([[G1, 1, "2026-04-09", 60]]);
    await prisma.student.update({ where: { id: 1 }, data: { deletedAt: new Date() } });
    expect((await list(ceo, `?groupId=${G1}`)).body).toEqual([{ studentId: 1, value: 60 }]);
  });

  it("validatsiya: groupId kerak (bo'sh/NaN/0); yo'q yoki yaroqsiz guruh — 404; begona guruh — 403", async () => {
    for (const qs of ["", "?groupId=", "?groupId=abc", "?groupId=0"]) {
      const res = await list(ceo, qs);
      expect(res.status, qs).toBe(400);
      expect(res.body, qs).toEqual({ error: "groupId kerak" });
    }
    for (const gid of ["99999", "-3", "1.5", "99999999999999"]) {
      const res = await list(ceo, `?groupId=${gid}`);
      expect(res.status, gid).toBe(404);
      expect(res.body).toEqual({ error: "Guruh topilmadi" });
    }
    const res = await list(pardayev, `?groupId=${G4}`);
    expect(res.status).toBe(403);
    expect(res.body).toEqual(NOT_YOURS);
    expect((await list(pardayev, `?groupId=${G1}`)).status).toBe(200);
  });
});

describe("GET /api/grades/rating", () => {
  it("har (o'quvchi, guruh) bo'yicha o'rtacha (yaxlitlangan), tartib — birinchi baho id'si bo'yicha; shakl {studentId, name, group, grade}", async () => {
    await seedGrades([
      [G1, 2, "2026-04-10", 70], // id1
      [G1, 1, "2026-04-09", 80], // id2
      [G1, 2, "2026-04-12", 71], // id3  -> o'quvchi 2: (70+71)/2 = 70.5 -> 71
      [G5, 16, "2026-04-11", 60], // id4
      [G2, 16, "2026-04-11", 100], // id5  (16-o'quvchi ikki guruhda — alohida qator)
      [G1, 1, "2026-04-20", 91], // id6 -> o'quvchi 1: (80+91)/2 = 85.5 -> 86
    ]);
    const res = await rating(ceo);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { studentId: 2, name: "Xo'shboqova Charos", group: "KIDS English", grade: 71 },
      { studentId: 1, name: "Bo'ronov Oybek", group: "KIDS English", grade: 86 },
      { studentId: 16, name: "Ergashev Temur", group: "SAT Math", grade: 60 },
      { studentId: 16, name: "Ergashev Temur", group: "IELTS", grade: 100 },
    ]);
    expect(Object.keys(res.body[0])).toEqual(["studentId", "name", "group", "grade"]);
  });

  it("from/to — 'YYYY-MM-DD' bilan solishtiriladi (chegaralar kiradi), bo'sh qiymat — filtr yo'q", async () => {
    await seedGrades([
      [G1, 1, "2026-04-01", 10], [G1, 1, "2026-04-10", 20], [G1, 1, "2026-04-20", 90], [G1, 1, "2026-05-01", 100],
    ]);
    const grade = async (qs: string) => (await rating(ceo, qs)).body.map((r: { grade: number }) => r.grade);
    expect(await grade("")).toEqual([55]); // (10+20+90+100)/4 = 55
    expect(await grade("?from=2026-04-10")).toEqual([70]); // (20+90+100)/3
    expect(await grade("?to=2026-04-10")).toEqual([15]); // (10+20)/2
    expect(await grade("?from=2026-04-10&to=2026-04-20")).toEqual([55]); // (20+90)/2
    expect(await grade("?from=2026-04-10&to=2026-04-10")).toEqual([20]);
    expect(await grade("?from=2026-04-21&to=2026-04-30")).toEqual([]);
    expect(await grade("?from=&to=")).toEqual([55]);
    expect(await grade("?from=2026-06-01")).toEqual([]);
    expect(await grade("?from=2026-05-02")).toEqual([]);
  });

  it("from/to ixtiyoriy satr bo'lsa ham mock'dagi leksikografik solishtirish bilan bir xil natija (oracle)", async () => {
    await seedGrades([
      [G1, 1, "2026-03-31", 10], [G1, 1, "2026-04-01", 20], [G1, 1, "2026-04-15", 30], [G1, 1, "2026-04-30", 40],
      [G1, 2, "2026-05-01", 50], [G1, 2, "2027-01-01", 60], [G2, 12, "2026-04-15", 70],
    ]);
    const all = await prisma.grade.findMany({ orderBy: { id: "asc" } });
    // mock'dagi inRange + Map yig'ish (routes.ts "/grades/rating") — xotirada
    const oracle = (from?: string, to?: string) => {
      const acc = new Map<string, { studentId: number; sum: number; n: number }>();
      for (const r of all) {
        const d = dayStr(r.date);
        if (!((!from || d >= from) && (!to || d <= to))) continue;
        const k = `${r.studentId}:${r.groupId}`;
        const cur = acc.get(k) ?? { studentId: r.studentId, sum: 0, n: 0 };
        cur.sum += r.value;
        cur.n += 1;
        acc.set(k, cur);
      }
      return [...acc.values()].map((a) => ({ studentId: a.studentId, grade: Math.round(a.sum / a.n) }));
    };
    const cases: Array<[string | undefined, string | undefined]> = [
      ["2026-04", undefined], [undefined, "2026-04"], ["2026-04-1", "2026-04-2"], ["2026", "2026-12-31"], ["2026-04-15", "2026-04-15"],
      ["abc", undefined], [undefined, "abc"], ["2026-04-15 ", undefined], ["2026-4-1", undefined], ["-", undefined], ["2026-04-01", "2026-04-0"],
      ["2027", undefined], ["a", "b"], ["2026-05", "2026-05-01"], [undefined, "2026-04-30"], ["2026-03-31T00:00", undefined], ["é", undefined],
    ];
    for (const [from, to] of cases) {
      const qs = [from !== undefined ? `from=${encodeURIComponent(from)}` : "", to !== undefined ? `to=${encodeURIComponent(to)}` : ""].filter(Boolean).join("&");
      const res = await rating(ceo, qs ? `?${qs}` : "");
      expect(res.status, qs).toBe(200);
      expect(res.body.map((r: { studentId: number; grade: number }) => ({ studentId: r.studentId, grade: r.grade })), qs).toEqual(oracle(from, to));
    }
  });

  it("o'qituvchi faqat o'z guruhlari reytingini ko'radi", async () => {
    await seedGrades([[G1, 1, "2026-04-09", 80], [G4, 20, "2026-04-09", 60], [G5, 15, "2026-04-09", 50]]);
    expect((await rating(pardayev)).body).toEqual([{ studentId: 1, name: "Bo'ronov Oybek", group: "KIDS English", grade: 80 }]);
    expect((await rating(rahimova)).body).toEqual([{ studentId: 20, name: "Sobirov Amir", group: "General English", grade: 60 }]);
    expect((await rating(ceo)).body).toHaveLength(3);
    const free = await asRole("teacher");
    expect((await rating(free.token)).body).toEqual([]);
  });

  it("o'chirilgan o'quvchi reytingda qoladi (mock'da filtr yo'q); baho yo'q bo'lsa bo'sh ro'yxat", async () => {
    expect((await rating(ceo)).body).toEqual([]);
    await seedGrades([[G1, 1, "2026-04-09", 80]]);
    await prisma.student.update({ where: { id: 1 }, data: { deletedAt: new Date() } });
    expect((await rating(ceo)).body).toEqual([{ studentId: 1, name: "Bo'ronov Oybek", group: "KIDS English", grade: 80 }]);
  });

  it("API orqali qo'yilgan baholar reytingga tushadi", async () => {
    await put(ceo, { groupId: G1, studentId: 3, value: 100, date: "2026-04-01" });
    await put(ceo, { groupId: G1, studentId: 3, value: 51, date: "2026-04-02" });
    expect((await rating(ceo)).body).toEqual([{ studentId: 3, name: "Eshboyev Abdulla", group: "KIDS English", grade: 76 }]);
  });
});

describe("ruxsatlar matritsasi (TEACHING: ceo, admin, manager, teacher)", () => {
  it("hamma yo'llar: accountant 403 'Bu amal uchun ruxsat yo'q'; qolganlari o'tadi", async () => {
    for (const role of ROLES) {
      const u = await asRole(role);
      const results = await Promise.all([
        list(u.token, `?groupId=${G1}`),
        put(u.token, { groupId: G1, studentId: 1, value: 80, date: "2026-04-15" }),
        rating(u.token),
      ]);
      results.forEach((res, i) => {
        if (role === "accountant") {
          expect(res.status, `${role} #${i}`).toBe(403);
          expect(res.body).toEqual(FORBIDDEN);
        } else if (role === "teacher" && i < 2) {
          // yangi o'qituvchida guruh yo'q: rol ruxsati bor, lekin guruh begona
          expect(res.status, `${role} #${i}`).toBe(403);
          expect(res.body).toEqual(NOT_YOURS);
        } else {
          expect(res.status, `${role} #${i}`).toBe(200);
        }
      });
    }
  });

  it("tokensiz 401, muddati o'tgan token — 'Sessiya muddati tugadi'; rol tekshiruvi validatsiyadan oldin", async () => {
    for (const res of [
      await http().get(`/api/grades?groupId=${G1}`),
      await http().put("/api/grades").send({}),
      await http().get("/api/grades/rating"),
    ]) {
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: "Avtorizatsiya talab qilinadi" });
    }
    const expired = await http().get("/api/grades/rating").set(bearer(expiredToken(1)));
    expect(expired.body).toEqual({ error: "Sessiya muddati tugadi. Qaytadan kiring." });
    const acc = await asRole("accountant");
    expect((await put(acc.token, {})).status).toBe(403);
    expect((await list(acc.token, "")).status).toBe(403);
  });
});
