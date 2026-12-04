import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Role } from "@prisma/client";
import { prisma } from "../src/db";
import { dayDate } from "../src/lib/dates";
import { asRole, bearer, CEO, expiredToken, http, login, resetDb, TEACHER } from "./helpers";

const ROLES: Role[] = ["ceo", "admin", "manager", "accountant", "teacher"];
const FORBIDDEN = { error: "Bu amal uchun ruxsat yo'q" };
const NOT_YOURS = { error: "Ruxsat yo'q" };

// Demo ma'lumot: guruh 1 "KIDS English" (o'qituvchi 2 — Pardayev; o'quvchilar 1..11), guruh 2 "IELTS" (o'qituvchi 2; 12..16, 14-si chiqib ketgan),
// guruh 4 "General English" (o'qituvchi 3 — Rahimova, 901234567; o'quvchilar 20, 19)
const G1 = 1;
const G2 = 2;
const G4 = 4;
const DATE = "2026-04-15";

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
  await prisma.attendance.deleteMany();
  await prisma.student.updateMany({ data: { deletedAt: null } });
});

const getMonth = (token: string, qs: string) => http().get(`/api/attendance${qs}`).set(bearer(token));
const report = (token: string, date: string) => http().get(`/api/attendance/report?date=${date}`).set(bearer(token));
const put = (token: string, body: unknown) => http().put("/api/attendance").set(bearer(token)).send(body as object);
const del = (token: string, qs: string) => http().delete(`/api/attendance${qs}`).set(bearer(token));
const rows = () => prisma.attendance.findMany({ orderBy: { id: "asc" } });

describe("PUT /api/attendance", () => {
  it("yozadi, {saved:n} qaytaradi; GET oylik ko'rinish mock shaklida (id, groupId, studentId, date, status)", async () => {
    const res = await put(ceo, {
      groupId: G1, date: DATE, records: [{ studentId: 1, status: "present" }, { studentId: 2, status: "absent" }, { studentId: 3, status: "late" }, { studentId: 4, status: "excused" }],
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ saved: 4 });

    const month = await getMonth(ceo, `?groupId=${G1}&month=2026-04`);
    expect(month.status).toBe(200);
    expect(month.body).toEqual([
      { id: expect.any(Number), groupId: G1, studentId: 1, date: DATE, status: "present" },
      { id: expect.any(Number), groupId: G1, studentId: 2, date: DATE, status: "absent" },
      { id: expect.any(Number), groupId: G1, studentId: 3, date: DATE, status: "late" },
      { id: expect.any(Number), groupId: G1, studentId: 4, date: DATE, status: "excused" },
    ]);
    expect(Object.keys(month.body[0])).toEqual(["id", "groupId", "studentId", "date", "status"]);
    // id bo'yicha o'sish tartibi (mock: qo'shilish tartibi)
    const ids = month.body.map((r: { id: number }) => r.id);
    expect(ids).toEqual([...ids].sort((a: number, b: number) => a - b));
  });

  it("idempotent: qayta yuborish takror qator yaratmaydi, id'lar o'zgarmaydi; holat yangilanadi; yuborilmagan qatorlarga tegilmaydi", async () => {
    const body = { groupId: G1, date: DATE, records: [{ studentId: 1, status: "present" }, { studentId: 2, status: "absent" }] };
    expect((await put(ceo, body)).body).toEqual({ saved: 2 });
    const first = await rows();
    expect((await put(ceo, body)).body).toEqual({ saved: 2 });
    expect(await rows()).toEqual(first);

    // 2-o'quvchi holati o'zgaradi, 1-o'quvchi yuborilmadi -> o'zgarmaydi, 3-o'quvchi yangi
    const res = await put(ceo, { groupId: G1, date: DATE, records: [{ studentId: 2, status: "late" }, { studentId: 3, status: "present" }] });
    expect(res.body).toEqual({ saved: 2 });
    const after = await rows();
    expect(after.map((a) => [a.id, a.studentId, a.status])).toEqual([
      [first[0].id, 1, "present"], [first[1].id, 2, "late"], [after[2].id, 3, "present"],
    ]);
    expect(after).toHaveLength(3);
  });

  it("boshqa sana / boshqa guruh alohida qatorlar bo'ladi; bo'sh records -> saved 0", async () => {
    await put(ceo, { groupId: G1, date: DATE, records: [{ studentId: 1, status: "present" }] });
    await put(ceo, { groupId: G1, date: "2026-04-17", records: [{ studentId: 1, status: "absent" }] });
    await put(ceo, { groupId: G2, date: DATE, records: [{ studentId: 12, status: "late" }] });
    expect(await prisma.attendance.count()).toBe(3);
    const empty = await put(ceo, { groupId: G1, date: DATE, records: [] });
    expect(empty.status).toBe(200);
    expect(empty.body).toEqual({ saved: 0 });
    expect(await prisma.attendance.count()).toBe(3);
  });

  it("bitta o'quvchi ro'yxatda takrorlansa — oxirgisi yutadi, saved yozuvlar sonini aytadi", async () => {
    const res = await put(ceo, { groupId: G1, date: DATE, records: [{ studentId: 1, status: "present" }, { studentId: 1, status: "absent" }] });
    expect(res.body).toEqual({ saved: 2 });
    const all = await rows();
    expect(all).toHaveLength(1);
    expect(all[0].status).toBe("absent");
  });

  it("guruhdan chiqib ketgan o'quvchining davomatini ham yozish mumkin (14-o'quvchi IELTS'dan chiqqan)", async () => {
    const res = await put(ceo, { groupId: G2, date: DATE, records: [{ studentId: 14, status: "absent" }] });
    expect(res.status).toBe(200);
    expect(await prisma.attendance.count({ where: { studentId: 14 } })).toBe(1);
  });

  it("validatsiya xabarlari mock tartibida: guruh -> ruxsat -> sana -> records -> har bir yozuv (id, a'zolik, holat)", async () => {
    const ok = { groupId: G1, date: DATE, records: [{ studentId: 1, status: "present" }] };
    const bad = async (body: object, status: number, error: string, token = ceo) => {
      const res = await put(token, body);
      expect(res.status, JSON.stringify(body)).toBe(status);
      expect(res.body).toEqual({ error });
    };
    await bad({ ...ok, groupId: undefined }, 400, "Guruh noto'g'ri");
    await bad({ ...ok, groupId: "abc" }, 400, "Guruh noto'g'ri");
    await bad({ ...ok, groupId: 0 }, 400, "Guruh noto'g'ri");
    await bad({ ...ok, groupId: -1 }, 400, "Guruh noto'g'ri");
    await bad({ ...ok, groupId: 99999 }, 404, "Guruh topilmadi");
    // guruh tekshiruvi sanadan oldin: begona guruh + yaroqsiz sana -> 403
    await bad({ ...ok, groupId: G4, date: "x" }, 403, "Ruxsat yo'q", pardayev);
    await bad({ ...ok, date: undefined }, 400, "Sana kerak");
    await bad({ ...ok, date: "" }, 400, "Sana kerak");
    await bad({ ...ok, date: "2026-4-15" }, 400, "Sana YYYY-MM-DD ko'rinishida bo'lishi kerak");
    await bad({ ...ok, date: "2026-02-30" }, 400, "Sana YYYY-MM-DD ko'rinishida bo'lishi kerak");
    await bad({ ...ok, date: 20260415 }, 400, "Sana YYYY-MM-DD ko'rinishida bo'lishi kerak");
    await bad({ ...ok, records: undefined }, 400, "records ro'yxati kerak");
    await bad({ ...ok, records: {} }, 400, "records ro'yxati kerak");
    await bad({ ...ok, records: "x" }, 400, "records ro'yxati kerak");
    await bad({ ...ok, records: Array.from({ length: 501 }, () => ({ studentId: 1, status: "present" })) }, 400, "Bir vaqtda 500 tadan ortiq yozuv yuborib bo'lmaydi");
    await bad({ ...ok, records: [null] }, 400, "O'quvchi noto'g'ri");
    await bad({ ...ok, records: [{ status: "present" }] }, 400, "O'quvchi noto'g'ri");
    await bad({ ...ok, records: [{ studentId: "x", status: "present" }] }, 400, "O'quvchi noto'g'ri");
    await bad({ ...ok, records: [{ studentId: 99999, status: "present" }] }, 400, "O'quvchi bu guruhga biriktirilmagan");
    await bad({ ...ok, records: [{ studentId: 20, status: "present" }] }, 400, "O'quvchi bu guruhga biriktirilmagan"); // boshqa guruh o'quvchisi
    await bad({ ...ok, records: [{ studentId: 1, status: "sick" }] }, 400, "Davomat holati noto'g'ri");
    await bad({ ...ok, records: [{ studentId: 1 }] }, 400, "Davomat holati noto'g'ri");
    // a'zolik tekshiruvi holatdan oldin
    await bad({ ...ok, records: [{ studentId: 20, status: "sick" }] }, 400, "O'quvchi bu guruhga biriktirilmagan");
    expect(await prisma.attendance.count()).toBe(0);
  });

  it("bir vaqtda kelgan bir xil so'rovlar: hammasi 200, takroriy qator yo'q (poyga holati)", async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        put(ceo, { groupId: G1, date: DATE, records: [{ studentId: 1, status: i % 2 ? "present" : "absent" }, { studentId: 2, status: "late" }] })),
    );
    expect(results.map((r) => r.status)).toEqual(Array(10).fill(200));
    expect(await prisma.attendance.count()).toBe(2);
  });

  it("chekka sanalar: 9999-12-31 yoziladi va oylik ko'rinishda chiqadi; 0000-yil rad etiladi (PostgreSQL DATE yo'q)", async () => {
    expect((await put(ceo, { groupId: G1, date: "9999-12-31", records: [{ studentId: 1, status: "late" }] })).status).toBe(200);
    expect((await getMonth(ceo, `?groupId=${G1}&month=9999-12`)).body).toMatchObject([{ date: "9999-12-31", status: "late" }]);
    const zero = await put(ceo, { groupId: G1, date: "0000-01-01", records: [{ studentId: 1, status: "late" }] });
    expect(zero.status).toBe(400);
    expect(zero.body).toEqual({ error: "Sana YYYY-MM-DD ko'rinishida bo'lishi kerak" });
    expect((await del(ceo, `?groupId=${G1}&studentId=1&date=0000-01-01`)).status).toBe(204);
  });

  it("500 ta yozuv qabul qilinadi (chegara)", async () => {
    // 500 ta yozuv: o'quvchilar takrorlanadi (oxirgisi yutadi), shuning uchun saved = 500, qatorlar = 11
    const records = Array.from({ length: 500 }, (_, i) => ({ studentId: (i % 11) + 1, status: "present" }));
    const res = await put(ceo, { groupId: G1, date: DATE, records });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ saved: 500 });
    expect(await prisma.attendance.count()).toBe(11);
  });

  it("hammasi atomik: bitta yozuv xato bo'lsa hech narsa yozilmaydi (ilgari yozilganlar ham o'zgarmaydi)", async () => {
    await put(ceo, { groupId: G1, date: DATE, records: [{ studentId: 1, status: "present" }] });
    const before = await rows();
    const res = await put(ceo, {
      groupId: G1, date: DATE, records: [{ studentId: 1, status: "absent" }, { studentId: 2, status: "present" }, { studentId: 3, status: "nope" }],
    });
    expect(res.status).toBe(400);
    expect(await rows()).toEqual(before);
  });

  it("o'chirilgan (soft-delete) o'quvchi guruhga biriktirilmagan hisoblanadi", async () => {
    await prisma.student.update({ where: { id: 1 }, data: { deletedAt: new Date() } });
    const res = await put(ceo, { groupId: G1, date: DATE, records: [{ studentId: 1, status: "present" }] });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "O'quvchi bu guruhga biriktirilmagan" });
  });

  it("o'qituvchi: o'z guruhiga yozadi, begona guruhga 403 'Ruxsat yo'q' (hech narsa yozilmaydi)", async () => {
    const mine = await put(pardayev, { groupId: G1, date: DATE, records: [{ studentId: 1, status: "present" }] });
    expect(mine.status).toBe(200);
    const theirs = await put(pardayev, { groupId: G4, date: DATE, records: [{ studentId: 20, status: "present" }] });
    expect(theirs.status).toBe(403);
    expect(theirs.body).toEqual(NOT_YOURS);
    expect(await prisma.attendance.count({ where: { groupId: G4 } })).toBe(0);
    expect((await put(rahimova, { groupId: G4, date: DATE, records: [{ studentId: 20, status: "late" }] })).status).toBe(200);
  });

  it("raqamli satr id'lar qabul qilinadi (mock: Number('1'))", async () => {
    const res = await put(ceo, { groupId: String(G1), date: DATE, records: [{ studentId: "2", status: "present" }] });
    expect(res.status).toBe(200);
    expect((await rows())[0]).toMatchObject({ groupId: G1, studentId: 2 });
  });
});

describe("GET /api/attendance (oylik)", () => {
  it("faqat shu guruh va shu oy; boshqa oy/guruh chiqmaydi; oy chegaralari (1-kun va oxirgi kun) kiradi", async () => {
    await put(ceo, { groupId: G1, date: "2026-03-31", records: [{ studentId: 1, status: "present" }] });
    await put(ceo, { groupId: G1, date: "2026-04-01", records: [{ studentId: 1, status: "present" }] });
    await put(ceo, { groupId: G1, date: "2026-04-30", records: [{ studentId: 1, status: "late" }] });
    await put(ceo, { groupId: G1, date: "2026-05-01", records: [{ studentId: 1, status: "present" }] });
    await put(ceo, { groupId: G2, date: "2026-04-10", records: [{ studentId: 12, status: "present" }] });
    const res = await getMonth(ceo, `?groupId=${G1}&month=2026-04`);
    expect(res.body.map((r: { date: string }) => r.date)).toEqual(["2026-04-01", "2026-04-30"]);
    expect((await getMonth(ceo, `?groupId=${G1}&month=2026-02`)).body).toEqual([]);
    // fevral (kabisa bo'lmagan yil) oxirgi kuni
    await put(ceo, { groupId: G1, date: "2027-02-28", records: [{ studentId: 1, status: "present" }] });
    await put(ceo, { groupId: G1, date: "2027-03-01", records: [{ studentId: 1, status: "present" }] });
    expect((await getMonth(ceo, `?groupId=${G1}&month=2027-02`)).body.map((r: { date: string }) => r.date)).toEqual(["2027-02-28"]);
    // dekabr (yil almashishi)
    await put(ceo, { groupId: G1, date: "2026-12-31", records: [{ studentId: 1, status: "present" }] });
    expect((await getMonth(ceo, `?groupId=${G1}&month=2026-12`)).body.map((r: { date: string }) => r.date)).toEqual(["2026-12-31"]);
  });

  it("validatsiya: groupId va month (YYYY-MM) kerak; yo'q guruh 404; haqiqiy bo'lmagan oy -> bo'sh ro'yxat (mock kabi)", async () => {
    const msg = { error: "groupId va month (YYYY-MM) kerak" };
    for (const qs of ["", `?groupId=${G1}`, "?month=2026-04", `?groupId=abc&month=2026-04`, `?groupId=0&month=2026-04`, `?groupId=${G1}&month=2026-4`, `?groupId=${G1}&month=2026-04-15`, `?groupId=${G1}&month=abcd-ef`]) {
      const res = await getMonth(ceo, qs);
      expect(res.status, qs).toBe(400);
      expect(res.body, qs).toEqual(msg);
    }
    for (const gid of ["99999", "-3", "1.5", "99999999999999"]) {
      const res = await getMonth(ceo, `?groupId=${gid}&month=2026-04`);
      expect(res.status, gid).toBe(404);
      expect(res.body).toEqual({ error: "Guruh topilmadi" });
    }
    // yaroqsiz oy + yaroqsiz guruh -> avval 400 (mock: `!gid || !regex`)
    expect((await getMonth(ceo, "?groupId=-3&month=bad")).status).toBe(400);
    for (const month of ["2026-13", "2026-00", "0000-01", "2026-99"]) {
      const res = await getMonth(ceo, `?groupId=${G1}&month=${month}`);
      expect(res.status, month).toBe(200);
      expect(res.body).toEqual([]);
    }
  });

  it("o'qituvchi: o'z guruhi — ruxsat, begona guruh — 403", async () => {
    expect((await getMonth(pardayev, `?groupId=${G1}&month=2026-04`)).status).toBe(200);
    const res = await getMonth(pardayev, `?groupId=${G4}&month=2026-04`);
    expect(res.status).toBe(403);
    expect(res.body).toEqual(NOT_YOURS);
    expect((await getMonth(pardayev, `?groupId=99999&month=2026-04`)).status).toBe(404); // yo'q guruh — rolidan qat'i nazar 404
  });

  it("o'chirilgan o'quvchining oldingi yozuvlari ro'yxatda qoladi (mock'da filtr yo'q)", async () => {
    await put(ceo, { groupId: G1, date: DATE, records: [{ studentId: 1, status: "present" }] });
    await prisma.student.update({ where: { id: 1 }, data: { deletedAt: new Date() } });
    expect((await getMonth(ceo, `?groupId=${G1}&month=2026-04`)).body).toHaveLength(1);
  });
});

describe("GET /api/attendance/report", () => {
  it("kun bo'yicha {groupId, studentId, status}; ceo hamma guruhlarni ko'radi", async () => {
    await put(ceo, { groupId: G1, date: DATE, records: [{ studentId: 1, status: "present" }, { studentId: 2, status: "absent" }] });
    await put(ceo, { groupId: G4, date: DATE, records: [{ studentId: 20, status: "late" }] });
    await put(ceo, { groupId: G1, date: "2026-04-16", records: [{ studentId: 3, status: "present" }] });
    const res = await report(ceo, DATE);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { groupId: G1, studentId: 1, status: "present" },
      { groupId: G1, studentId: 2, status: "absent" },
      { groupId: G4, studentId: 20, status: "late" },
    ]);
    expect(Object.keys(res.body[0])).toEqual(["groupId", "studentId", "status"]);
    expect((await report(ceo, "2030-01-01")).body).toEqual([]);
  });

  it("o'qituvchi faqat o'z guruhlari yozuvlarini ko'radi", async () => {
    await put(ceo, { groupId: G1, date: DATE, records: [{ studentId: 1, status: "present" }] });
    await put(ceo, { groupId: G4, date: DATE, records: [{ studentId: 20, status: "late" }] });
    expect((await report(pardayev, DATE)).body).toEqual([{ groupId: G1, studentId: 1, status: "present" }]);
    expect((await report(rahimova, DATE)).body).toEqual([{ groupId: G4, studentId: 20, status: "late" }]);
    const free = await asRole("teacher");
    expect((await report(free.token, DATE)).body).toEqual([]);
  });

  it("validatsiya: date (YYYY-MM-DD) kerak; taqvimda yo'q sana -> bo'sh ro'yxat (mock kabi)", async () => {
    for (const qs of ["", "?date=", "?date=2026-4-15", "?date=2026-04", "?date=abc", "?date=2026-04-15T10:00"]) {
      const res = await http().get(`/api/attendance/report${qs}`).set(bearer(ceo));
      expect(res.status, qs).toBe(400);
      expect(res.body, qs).toEqual({ error: "date (YYYY-MM-DD) kerak" });
    }
    for (const date of ["2026-02-30", "2026-13-01", "0000-01-01", "2026-00-10"]) {
      const res = await report(ceo, date);
      expect(res.status, date).toBe(200);
      expect(res.body).toEqual([]);
    }
  });
});

describe("DELETE /api/attendance", () => {
  it("belgini olib tashlaydi (204), boshqa qatorlarga tegmaydi; idempotent", async () => {
    await put(ceo, { groupId: G1, date: DATE, records: [{ studentId: 1, status: "present" }, { studentId: 2, status: "absent" }] });
    await put(ceo, { groupId: G1, date: "2026-04-16", records: [{ studentId: 1, status: "present" }] });
    const q = `?groupId=${G1}&studentId=1&date=${DATE}`;
    const res = await del(ceo, q);
    expect(res.status).toBe(204);
    expect(res.text).toBe("");
    expect((await rows()).map((a) => [a.studentId, a.status])).toEqual([[2, "absent"], [1, "present"]]);
    expect((await del(ceo, q)).status).toBe(204); // qayta o'chirish
    expect((await del(ceo, `?groupId=${G1}&studentId=11&date=2030-01-01`)).status).toBe(204); // hech qachon yozilmagan
    expect(await prisma.attendance.count()).toBe(2);
  });

  it("validatsiya tartibi: guruh id -> o'quvchi id -> sana -> guruh topilishi/ruxsat", async () => {
    const bad = async (qs: string, status: number, error: string, token = ceo) => {
      const res = await del(token, qs);
      expect(res.status, qs).toBe(status);
      expect(res.body, qs).toEqual({ error });
    };
    await bad("", 400, "Guruh noto'g'ri");
    await bad(`?groupId=abc&studentId=1&date=${DATE}`, 400, "Guruh noto'g'ri");
    await bad(`?groupId=${G1}&date=${DATE}`, 400, "O'quvchi noto'g'ri");
    await bad(`?groupId=${G1}&studentId=0&date=${DATE}`, 400, "O'quvchi noto'g'ri");
    await bad(`?groupId=${G1}&studentId=1`, 400, "Sana kerak");
    await bad(`?groupId=${G1}&studentId=1&date=15.04.2026`, 400, "Sana YYYY-MM-DD ko'rinishida bo'lishi kerak");
    await bad(`?groupId=99999&studentId=1&date=${DATE}`, 404, "Guruh topilmadi");
    await bad(`?groupId=${G4}&studentId=20&date=${DATE}`, 403, "Ruxsat yo'q", pardayev);
    // yaroqsiz sana begona guruhdan oldin tekshiriladi (mock tartibi)
    await bad(`?groupId=${G4}&studentId=20&date=x`, 400, "Sana YYYY-MM-DD ko'rinishida bo'lishi kerak", pardayev);
  });

  it("o'qituvchi begona guruh yozuvini o'chira olmaydi, o'zinikini oladi", async () => {
    await put(ceo, { groupId: G4, date: DATE, records: [{ studentId: 20, status: "present" }] });
    await put(ceo, { groupId: G1, date: DATE, records: [{ studentId: 1, status: "present" }] });
    expect((await del(pardayev, `?groupId=${G4}&studentId=20&date=${DATE}`)).status).toBe(403);
    expect(await prisma.attendance.count({ where: { groupId: G4 } })).toBe(1);
    expect((await del(pardayev, `?groupId=${G1}&studentId=1&date=${DATE}`)).status).toBe(204);
    expect(await prisma.attendance.count({ where: { groupId: G1 } })).toBe(0);
  });
});

describe("ruxsatlar matritsasi (TEACHING: ceo, admin, manager, teacher)", () => {
  it("hamma yo'llar: accountant 403 'Bu amal uchun ruxsat yo'q'; ceo/admin/manager/teacher o'tadi", async () => {
    await prisma.attendance.create({ data: { groupId: G1, studentId: 1, date: dayDate(DATE), status: "present" } });
    for (const role of ROLES) {
      const u = await asRole(role);
      const allowed = role !== "accountant";
      const own = role === "teacher" ? { id: u.id } : null; // yangi o'qituvchida guruh yo'q -> guruh yo'llarida 403 "Ruxsat yo'q" (rol ruxsati emas)
      const calls = [
        getMonth(u.token, `?groupId=${G1}&month=2026-04`),
        report(u.token, DATE),
        put(u.token, { groupId: G1, date: DATE, records: [{ studentId: 1, status: "present" }] }),
        del(u.token, `?groupId=${G1}&studentId=1&date=2030-01-01`),
      ];
      const results = await Promise.all(calls);
      for (const res of results) {
        if (!allowed) {
          expect(res.status, role).toBe(403);
          expect(res.body, role).toEqual(FORBIDDEN);
        } else if (own) {
          // o'qituvchi: rol ruxsati bor — faqat begona guruh sababli rad etilishi mumkin
          expect([200, 204, 403], role).toContain(res.status);
          if (res.status === 403) expect(res.body).toEqual(NOT_YOURS);
        } else {
          expect([200, 204], `${role} ${res.status}`).toContain(res.status);
        }
      }
    }
  });

  it("tokensiz 401, muddati o'tgan token — 'Sessiya muddati tugadi'", async () => {
    for (const res of [
      await http().get(`/api/attendance?groupId=${G1}&month=2026-04`),
      await http().get(`/api/attendance/report?date=${DATE}`),
      await http().put("/api/attendance").send({}),
      await http().delete(`/api/attendance?groupId=${G1}&studentId=1&date=${DATE}`),
    ]) {
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: "Avtorizatsiya talab qilinadi" });
    }
    const expired = await http().get("/api/attendance/report?date=2026-04-15").set(bearer(expiredToken(1)));
    expect(expired.status).toBe(401);
    expect(expired.body).toEqual({ error: "Sessiya muddati tugadi. Qaytadan kiring." });
  });

  it("rol tekshiruvi validatsiyadan oldin: accountant yaroqsiz so'rovda ham 403", async () => {
    const acc = await asRole("accountant");
    expect((await put(acc.token, {})).status).toBe(403);
    expect((await getMonth(acc.token, "")).status).toBe(403);
    expect((await del(acc.token, "")).status).toBe(403);
  });
});
