import { beforeAll, describe, expect, it } from "vitest";
import type { Role } from "@prisma/client";
import { prisma } from "../src/db";
import { dayDate } from "../src/lib/dates";
import { adjustBalance, computeBalance, recomputeBalance } from "../src/lib/students";
import { asRole, bearer, CEO, FREE_TEACHER, http, login, resetDb, TEACHER } from "./helpers";

const ROLES: Role[] = ["ceo", "admin", "manager", "accountant", "teacher"];
const MANAGE: Role[] = ["ceo", "admin", "manager"];
const FINANCE: Role[] = ["ceo", "admin", "manager", "accountant"];
const FORBIDDEN = { error: "Bu amal uchun ruxsat yo'q" };

const STUDENT_KEYS = ["balance", "branch", "branchId", "comment", "active", "createdAt", "dob", "fullName", "gender", "groups", "id", "phone", "phone2"].sort();
const STUDENT_GROUP_KEYS = [
  "badge", "badgeColor", "branch", "course", "days", "endDate", "groupId", "joinedAt", "lessonStartTime", "name", "price", "room", "startDate", "teacher",
];
const PAYMENT_KEYS = ["amount", "comment", "date", "id", "method"];

let ceo: string;
let teacher: string; // Pardayev Jahongir (1, 2, 3-guruhlar)
let freeTeacher: string;
const tokens = {} as Record<Role, string>;

beforeAll(async () => {
  await resetDb();
  ceo = await login(CEO.phone);
  teacher = await login(TEACHER.phone);
  freeTeacher = await login(FREE_TEACHER.phone);
  for (const role of ROLES) tokens[role] = (await asRole(role)).token;
});

let counter = 0;
const nextPhone = () => String(920_000_000 + ++counter);
const mkStudent = (o: { fullName?: string; phone?: string; balance?: bigint } = {}) =>
  prisma.student.create({ data: { fullName: o.fullName ?? `Talaba Test ${++counter}`, phone: o.phone ?? nextPhone(), balance: o.balance ?? 0n } });
const mkRoom = (capacity: number) => prisma.room.create({ data: { name: `S-xona ${++counter}`, capacity, branchId: 1 } });
const mkGroup = (roomId: number | null = null) =>
  prisma.group.create({
    data: { name: `S-guruh ${++counter}`, startDate: dayDate("2026-01-01"), endDate: dayDate("2026-12-31"), courseId: 1, teacherId: 2, branchId: 1, roomId },
  });
const enrollRow = (studentId: number, groupId: number, active = true) =>
  prisma.enrollment.create({ data: { studentId, groupId, active, leftAt: active ? null : new Date() } });
const ids = (body: Array<{ id: number }>) => body.map((s) => s.id);
const get = (url: string, token = ceo) => http().get(url).set(bearer(token));
const post = (url: string, body: object, token = ceo) => http().post(url).set(bearer(token)).send(body);

describe("GET /api/students", () => {
  it("hamma o'quvchilar id KAMAYISH tartibida; ApiStudent kalitlari aynan mock'dagidek", async () => {
    const res = await get("/api/students");
    expect(res.status).toBe(200);
    expect(ids(res.body)).toEqual(Array.from({ length: 23 }, (_, i) => 23 - i));
    for (const s of res.body) {
      expect(Object.keys(s).sort(), `student ${s.id}`).toEqual(STUDENT_KEYS);
      for (const g of s.groups) expect(Object.keys(g).sort()).toEqual(STUDENT_GROUP_KEYS);
      expect(typeof s.balance).toBe("number");
      expect(new Date(s.createdAt).toISOString()).toBe(s.createdAt);
    }
    const db = await prisma.student.findUniqueOrThrow({ where: { id: 1 } });
    const s1 = res.body[22];
    expect(s1).toEqual({
      id: 1, fullName: "Bo'ronov Oybek", phone: "770222504", phone2: null, dob: null, gender: null, comment: null, balance: Number(db.balance),
      active: true, branchId: 1, branch: { id: 1, name: "YA IELTS Campus" }, createdAt: db.createdAt.toISOString(),
      groups: [{
        groupId: 1, name: "KIDS English", badge: "English Planet", badgeColor: "blue", days: "Odd days", lessonStartTime: "11:00",
        startDate: "2026-04-15", endDate: "2026-09-15", price: 500000,
        course: { id: 1, name: "English", color: "#4f7cff" }, teacher: { id: 2, fullName: "Pardayev Jahongir" },
        room: { id: 5, name: "5-xona", capacity: 20 }, branch: { id: 1, name: "YA IELTS Campus" }, joinedAt: "2026-04-15T00:00:00.000Z",
      }],
    });
  });

  it("groups — faqat FAOL a'zoliklar, a'zolik tartibida; chiqib ketgan o'quvchida bo'sh", async () => {
    const res = await get("/api/students");
    const byId = new Map<number, { groups: Array<{ groupId: number }> }>(res.body.map((s: { id: number }) => [s.id, s]));
    expect(byId.get(19)!.groups.map((g) => g.groupId)).toEqual([3, 4]); // Holiqova Munira: ikki guruhda
    expect(byId.get(14)!.groups).toEqual([]); // Toshmatov Jasur IELTS'dan chiqqan
    expect(byId.get(21)!.groups).toEqual([]);
    expect(byId.get(16)!.groups.map((g) => g.groupId)).toEqual([2, 5]);
  });

  it("filtrlar: q (ism / formatlangan telefon), groupId, debtors=1 va ularning birikmasi", async () => {
    expect(ids((await get("/api/students?q=bo'ron")).body)).toEqual([1]);
    expect(ids((await get("/api/students?q=%20ESHBOYEV%20")).body)).toEqual([3]);
    expect(ids((await get("/api/students?q=turdimurod")).body)).toEqual([10, 9]);
    expect(ids((await get("/api/students?q=945433387")).body)).toEqual([10, 9]);
    expect(ids((await get(`/api/students?q=${encodeURIComponent("(77) 022")}`)).body)).toEqual([1]);
    expect(ids((await get("/api/students?q=zzzz")).body)).toEqual([]);
    expect(ids((await get("/api/students?groupId=1")).body)).toEqual([11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(ids((await get("/api/students?groupId=2")).body)).toEqual([16, 15, 13, 12]); // chiqib ketgan 14 yo'q
    expect(ids((await get("/api/students?groupId=99999")).body)).toEqual([]);
    expect(ids((await get("/api/students?groupId=99999999999")).body)).toEqual([]);
    expect(ids((await get("/api/students?groupId=1&q=asror")).body)).toEqual([6, 5]);
    expect(ids((await get("/api/students?debtors=1")).body)).toEqual([21, 18, 15, 12, 9, 6, 3]);
    expect(ids((await get("/api/students?debtors=1&groupId=2")).body)).toEqual([15, 12]);
    expect(ids((await get("/api/students?debtors=0")).body)).toHaveLength(23);
    const debtors = (await get("/api/students?debtors=1")).body as Array<{ balance: number }>;
    expect(debtors.every((s) => s.balance < 0)).toBe(true);
  });

  it("o'qituvchi faqat o'z guruhlaridagi FAOL o'quvchilarni ko'radi", async () => {
    expect(ids((await get("/api/students", teacher)).body)).toEqual([19, 18, 17, 16, 15, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(ids((await get("/api/students", freeTeacher)).body)).toEqual([]);
    // begona guruh (4) filtri: faqat o'z guruhimda ham bo'lgan o'quvchi (19) qoladi
    expect(ids((await get("/api/students?groupId=4", teacher)).body)).toEqual([19]);
    expect(ids((await get("/api/students?q=sobirov", teacher)).body)).toEqual([]);
    for (const role of ["admin", "manager", "accountant"] as Role[]) expect(await get("/api/students", tokens[role]).then((r) => r.body.length), role).toBe(23);
  });

  it("tokensiz 401", async () => {
    expect((await http().get("/api/students")).status).toBe(401);
  });
});

describe("GET /api/students/:id", () => {
  it("tafsilot: ApiStudent + payments (sana kamayish, id kamayish); FINANCE bo'lmaganlarga []", async () => {
    const res = await get("/api/students/1");
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual([...STUDENT_KEYS, "payments"].sort());
    const list = await get("/api/students");
    const { payments: _omit, ...base } = res.body;
    expect(base).toEqual(list.body.find((s: { id: number }) => s.id === 1));
    const db = await prisma.payment.findMany({ where: { studentId: 1 }, orderBy: [{ date: "desc" }, { id: "desc" }] });
    expect(db.length).toBeGreaterThan(1);
    expect(res.body.payments).toEqual(db.map((p) => ({ id: p.id, amount: Number(p.amount), method: p.method, date: p.date.toISOString().slice(0, 10), comment: p.comment })));
    for (const p of res.body.payments) expect(Object.keys(p).sort()).toEqual(PAYMENT_KEYS);
    for (const role of ROLES) {
      const r = await get("/api/students/1", role === "teacher" ? teacher : tokens[role]);
      expect(r.status, role).toBe(200);
      expect(r.body.payments.length > 0, role).toBe(FINANCE.includes(role));
    }
  });

  it("o'qituvchi uchun begona yoki chiqib ketgan o'quvchi 404", async () => {
    expect((await get("/api/students/1", teacher)).status).toBe(200);
    for (const id of [20, 14, 22]) {
      const res = await get(`/api/students/${id}`, teacher);
      expect(res.status, String(id)).toBe(404);
      expect(res.body).toEqual({ error: "O'quvchi topilmadi" });
    }
    expect((await get("/api/students/1", freeTeacher)).status).toBe(404);
    expect((await get("/api/students/20")).status).toBe(200);
  });

  it("mavjud bo'lmagan / o'chirilgan / yaroqsiz id 404", async () => {
    const gone = await prisma.student.create({ data: { fullName: "Gone Student", phone: nextPhone(), deletedAt: new Date() } });
    for (const id of ["99999", "abc", "0", "-1", "99999999999", "1.5", String(gone.id), "bulk-delete"]) {
      const res = await get(`/api/students/${id}`);
      expect(res.status, id).toBe(404);
      expect(res.body, id).toEqual({ error: "O'quvchi topilmadi" });
    }
  });
});

describe("POST /api/students", () => {
  it("standart qiymatlar: balans 0, faol, filial = yaratuvchi filiali; telefon normallashadi", async () => {
    const res = await post("/api/students", { fullName: "  Yangi Talaba  ", phone: "+998 (90) 555-66-77" });
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(STUDENT_KEYS);
    expect(res.body).toEqual({
      id: expect.any(Number), fullName: "Yangi Talaba", phone: "905556677", phone2: null, dob: null, gender: null, comment: null, balance: 0, active: true,
      branchId: 1, branch: { id: 1, name: "YA IELTS Campus" }, createdAt: expect.any(String), groups: [],
    });
    expect(res.body.id).toBeGreaterThan(23);
    expect((await get(`/api/students/${res.body.id}`)).body).toMatchObject({ fullName: "Yangi Talaba", payments: [] });
  });

  it("barcha maydonlar bilan (balans body'dan olinmaydi); filialsiz yaratuvchi -> branchId null", async () => {
    const res = await post("/api/students", {
      fullName: "Full Student", phone: "90 777 88 99", phone2: " +998 91 000 00 00 ", dob: "2010-05-17", gender: "Female", comment: " izoh ", active: false,
      branchId: 3, balance: 99999,
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      fullName: "Full Student", phone: "907778899", phone2: "+998 91 000 00 00", dob: "2010-05-17", gender: "Female", comment: "izoh", active: false,
      branchId: 3, branch: { id: 3, name: "West Branch" }, balance: 0,
    });
    const noBranch = await post("/api/students", { fullName: "No Branch", phone: "908889900" }, tokens.manager);
    expect(noBranch.body).toMatchObject({ branchId: null, branch: null });
    expect((await post("/api/students", { fullName: "Bool Only", phone: "908889911", active: "yes" })).body.active).toBe(true);
  });

  it("validatsiya xabarlari", async () => {
    const err = async (b: object, message: string, status = 400) => {
      const r = await post("/api/students", b);
      expect(r.status, JSON.stringify(b)).toBe(status);
      expect(r.body, JSON.stringify(b)).toEqual({ error: message });
    };
    const ok = { fullName: "Valid Name", phone: "909990000" };
    await err({}, "Ism kamida 2 belgi bo'lishi kerak");
    await err({ fullName: "A", phone: "909990000" }, "Ism kamida 2 belgi bo'lishi kerak");
    await err({ fullName: "x".repeat(81), phone: "909990000" }, "Ism 80 belgidan oshmasligi kerak");
    await err({ fullName: "Valid Name" }, "Telefon raqam 9 ta raqamdan iborat bo'lishi kerak");
    await err({ fullName: "Valid Name", phone: "12345" }, "Telefon raqam 9 ta raqamdan iborat bo'lishi kerak");
    await err({ ...ok, phone2: "x".repeat(31) }, "Qo'shimcha telefon 30 belgidan oshmasligi kerak");
    await err({ ...ok, dob: "2026-02-30" }, "Tug'ilgan sana YYYY-MM-DD ko'rinishida bo'lishi kerak");
    await err({ ...ok, gender: "x".repeat(21) }, "Jins 20 belgidan oshmasligi kerak");
    await err({ ...ok, comment: "x".repeat(5001) }, "Izoh 5000 belgidan oshmasligi kerak");
    await err({ ...ok, branchId: 999 }, "Filial topilmadi");
    await err({ ...ok, branchId: "x" }, "Filial noto'g'ri");
    await err({ ...ok, groupId: 99999 }, "Guruh topilmadi", 404);
    await err({ ...ok, groupId: "abc" }, "Guruh topilmadi", 404);
    expect(await prisma.student.count({ where: { phone: "909990000" } })).toBe(0);
  });

  it("dublikat (ism katta-kichik harfga e'tiborsiz + telefon) 409; tekshiruv tartibi: guruh 404 -> dublikat 409 -> qolgan maydonlar", async () => {
    const dup = { fullName: "ALIYEV bobur", phone: "90 123 45 67" }; // seed: Aliyev Bobur 901234567
    let res = await post("/api/students", dup);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Bunday ism va telefonli o'quvchi allaqachon mavjud" });
    res = await post("/api/students", { ...dup, dob: "noto'g'ri" }); // dublikat dob xatosidan oldin
    expect(res.status).toBe(409);
    res = await post("/api/students", { ...dup, groupId: 99999 }); // guruh 404 dublikatdan oldin
    expect(res.status).toBe(404);
    // boshqa ism yoki boshqa telefon — ruxsat
    expect((await post("/api/students", { fullName: "Aliyev Bobur Jr", phone: "901234567" })).status).toBe(200);
    expect((await post("/api/students", { fullName: "Aliyev Bobur", phone: "901234568" })).status).toBe(200);
  });

  it("o'chirilgan (soft-delete) o'quvchi bilan bir xil ism+telefon ruxsat", async () => {
    const s = await mkStudent({ fullName: "Soft Dup", phone: "921000001" });
    await prisma.payment.create({ data: { studentId: s.id, amount: 1000n, date: dayDate("2026-05-01") } });
    expect((await http().delete(`/api/students/${s.id}`).set(bearer(ceo))).status).toBe(204);
    const res = await post("/api/students", { fullName: "Soft Dup", phone: "921000001" });
    expect(res.status).toBe(200);
    expect(res.body.id).not.toBe(s.id);
  });

  it("bir vaqtdagi bir xil so'rovlardan faqat bittasi yaratiladi", async () => {
    const results = await Promise.all(Array.from({ length: 4 }, () => post("/api/students", { fullName: "Parallel Same", phone: "921000002" })));
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409, 409]);
    expect(await prisma.student.count({ where: { phone: "921000002" } })).toBe(1);
  });

  it("groupId bilan: o'quvchi yaratiladi va guruhga yoziladi (bitta tranzaksiya)", async () => {
    const res = await post("/api/students", { fullName: "Grouped Student", phone: "921000003", groupId: "6" });
    expect(res.status).toBe(200);
    expect(res.body.groups).toHaveLength(1);
    expect(res.body.groups[0]).toMatchObject({ groupId: 6, name: "Speaking Club", course: { id: 5, name: "English Speaking", color: "#f59e0b" } });
    const group = await get("/api/groups/6");
    expect(group.body.studentCount).toBe(3);
    expect(group.body.students.map((s: { id: number }) => s.id)).toContain(res.body.id);
  });

  it("xona to'lgan: 409 va o'quvchi YARATILMAYDI", async () => {
    const room = await mkRoom(1);
    const g = await mkGroup(room.id);
    const first = await post("/api/students", { fullName: "First In", phone: "921000004", groupId: g.id });
    expect(first.status).toBe(200);
    const before = await prisma.student.count();
    const second = await post("/api/students", { fullName: "Second Out", phone: "921000005", groupId: g.id });
    expect(second.status).toBe(409);
    expect(second.body).toEqual({ error: "Xona sig'imi to'lgan" });
    expect(await prisma.student.count()).toBe(before);
    expect(await prisma.student.count({ where: { phone: "921000005" } })).toBe(0);
  });
});

describe("PATCH /api/students/:id", () => {
  it("qisman yangilash; balans va guruhlar o'zgarmaydi; javob — ApiStudent", async () => {
    const g = await mkGroup();
    const s = await mkStudent({ fullName: "Patch Me", balance: 12345n });
    await enrollRow(s.id, g.id);
    const res = await http().patch(`/api/students/${s.id}`).set(bearer(ceo)).send({
      fullName: "Patched Name", phone: "+998 90 000 11 22", phone2: "  ", dob: "2000-01-31", gender: "Male", comment: "yangi izoh", branchId: 2, balance: 1, id: 999,
    });
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(STUDENT_KEYS);
    expect(res.body).toMatchObject({
      id: s.id, fullName: "Patched Name", phone: "900001122", phone2: null, dob: "2000-01-31", gender: "Male", comment: "yangi izoh", balance: 12345,
      branchId: 2, branch: { id: 2, name: "Main Campus" },
    });
    expect(res.body.groups.map((x: { groupId: number }) => x.groupId)).toEqual([g.id]);
    // bo'sh qiymatlar tozalaydi
    const cleared = await http().patch(`/api/students/${s.id}`).set(bearer(ceo)).send({ dob: "", gender: null, comment: "", branchId: null });
    expect(cleared.body).toMatchObject({ dob: null, gender: null, comment: null, branchId: null, branch: null, fullName: "Patched Name" });
  });

  it("active=false: o'quvchi ro'yxatda qoladi, guruhda 'active:false, enrolled:true'", async () => {
    const g = await mkGroup();
    const s = await mkStudent();
    await enrollRow(s.id, g.id);
    const res = await http().patch(`/api/students/${s.id}`).set(bearer(ceo)).send({ active: false });
    expect(res.body.active).toBe(false);
    expect(ids((await get("/api/students")).body)).toContain(s.id);
    const group = await get(`/api/groups/${g.id}`);
    expect(group.body.students[0]).toMatchObject({ id: s.id, active: false, enrolled: true });
    expect(group.body.studentCount).toBe(1);
  });

  it("validatsiya va 404", async () => {
    const s = await mkStudent();
    const patch = (b: object, id: number | string = s.id) => http().patch(`/api/students/${id}`).set(bearer(ceo)).send(b);
    expect((await patch({ fullName: "A" })).body).toEqual({ error: "Ism kamida 2 belgi bo'lishi kerak" });
    expect((await patch({ phone: "123" })).body).toEqual({ error: "Telefon raqam 9 ta raqamdan iborat bo'lishi kerak" });
    expect((await patch({ phone2: "x".repeat(31) })).body).toEqual({ error: "Qo'shimcha telefon 30 belgidan oshmasligi kerak" });
    expect((await patch({ dob: "2000-13-01" })).body).toEqual({ error: "Tug'ilgan sana YYYY-MM-DD ko'rinishida bo'lishi kerak" });
    expect((await patch({ comment: "x".repeat(5001) })).body).toEqual({ error: "Izoh 5000 belgidan oshmasligi kerak" });
    expect((await patch({ active: "no" })).body).toEqual({ error: "Holat noto'g'ri" });
    expect((await patch({ branchId: 999 })).body).toEqual({ error: "Filial topilmadi" });
    const nf = await patch({ fullName: "Zzz" }, 99999);
    expect(nf.status).toBe(404);
    expect(nf.body).toEqual({ error: "O'quvchi topilmadi" });
    expect((await patch({}, "abc")).status).toBe(404);
    const gone = await prisma.student.create({ data: { fullName: "Gone Two", phone: nextPhone(), deletedAt: new Date() } });
    expect((await patch({ fullName: "Revive" }, gone.id)).status).toBe(404);
    expect((await prisma.student.findUniqueOrThrow({ where: { id: s.id } })).fullName).toBe(s.fullName); // xatoda hech narsa yozilmaydi
  });
});

describe("DELETE /api/students/:id", () => {
  it("to'lov/yechim tarixi bor: yumshoq o'chirish (deletedAt, active=false, faol a'zoliklar yopiladi); balans va tarix saqlanadi", async () => {
    const g = await mkGroup();
    const s = await mkStudent({ balance: 500n });
    await enrollRow(s.id, g.id);
    const pay = await prisma.payment.create({ data: { studentId: s.id, amount: 1000n, date: dayDate("2026-05-01") } });
    await prisma.charge.create({ data: { studentId: s.id, groupId: g.id, amount: 500n, date: dayDate("2026-05-01"), period: "2026-05" } });

    const res = await http().delete(`/api/students/${s.id}`).set(bearer(ceo));
    expect(res.status).toBe(204);
    expect(res.text).toBe("");
    const row = await prisma.student.findUniqueOrThrow({ where: { id: s.id } });
    expect(row.deletedAt).not.toBeNull();
    expect(row.active).toBe(false);
    expect(row.balance).toBe(500n);
    expect(await prisma.payment.findUnique({ where: { id: pay.id } })).not.toBeNull();
    const enr = await prisma.enrollment.findUniqueOrThrow({ where: { studentId_groupId: { studentId: s.id, groupId: g.id } } });
    expect(enr.active).toBe(false);
    expect(enr.leftAt).not.toBeNull();
    // ko'rinmaydi: ro'yxat, tafsilot, guruh, sig'im
    expect(ids((await get("/api/students")).body)).not.toContain(s.id);
    expect((await get(`/api/students/${s.id}`)).status).toBe(404);
    expect((await get(`/api/groups/${g.id}`)).body).toMatchObject({ studentCount: 0, students: [] });
    const again = await http().delete(`/api/students/${s.id}`).set(bearer(ceo));
    expect(again.status).toBe(404);
    expect(again.body).toEqual({ error: "O'quvchi topilmadi" });
  });

  it("tarixsiz o'quvchi butunlay o'chadi: a'zolik/davomat/baho CASCADE, eslatmadagi havola NULL", async () => {
    const g = await mkGroup();
    const s = await mkStudent();
    await enrollRow(s.id, g.id);
    const date = dayDate("2026-05-01");
    await prisma.attendance.create({ data: { groupId: g.id, studentId: s.id, date, status: "absent" } });
    await prisma.grade.create({ data: { groupId: g.id, studentId: s.id, value: 70, date } });
    const reminder = await prisma.reminder.create({ data: { title: "Call", dueAt: "2026-05-01", studentId: s.id } });
    const res = await http().delete(`/api/students/${s.id}`).set(bearer(ceo));
    expect(res.status).toBe(204);
    expect(await prisma.student.findUnique({ where: { id: s.id } })).toBeNull();
    expect(await prisma.enrollment.count({ where: { studentId: s.id } })).toBe(0);
    expect(await prisma.attendance.count({ where: { studentId: s.id } })).toBe(0);
    expect(await prisma.grade.count({ where: { studentId: s.id } })).toBe(0);
    expect((await prisma.reminder.findUniqueOrThrow({ where: { id: reminder.id } })).studentId).toBeNull();
  });

  it("demo o'quvchi (tarixi bor): yumshoq o'chadi va kurs/xona hisobidan chiqadi", async () => {
    const before = (await get("/api/courses")).body[4].students as number; // English Speaking (Speaking Club)
    const total = (await get("/api/students")).body.length as number;
    expect(before).toBeGreaterThanOrEqual(2);
    expect((await http().delete("/api/students/23").set(bearer(ceo))).status).toBe(204);
    expect((await prisma.student.findUniqueOrThrow({ where: { id: 23 } })).deletedAt).not.toBeNull();
    expect((await get("/api/courses")).body[4].students).toBe(before - 1);
    expect((await get("/api/students")).body).toHaveLength(total - 1);
  });

  it("yaroqsiz id 404", async () => {
    for (const id of ["99999", "abc", "0"]) expect((await http().delete(`/api/students/${id}`).set(bearer(ceo))).status, id).toBe(404);
  });
});

describe("POST /api/students/bulk-delete", () => {
  it("aralash: tarixli (yumshoq), tarixsiz (qattiq), mavjud emas va takroriy id'lar; javob { deleted }", async () => {
    const plain = await mkStudent();
    const withPay = await mkStudent();
    const withCharge = await mkStudent();
    await prisma.payment.create({ data: { studentId: withPay.id, amount: 1n, date: dayDate("2026-05-01") } });
    await prisma.charge.create({ data: { studentId: withCharge.id, amount: 1n, date: dayDate("2026-05-01") } });
    const gone = await prisma.student.create({ data: { fullName: "Already Gone", phone: nextPhone(), deletedAt: new Date() } });
    const res = await post("/api/students/bulk-delete", { ids: [plain.id, withPay.id, withCharge.id, plain.id, 99999, gone.id, String(plain.id)] });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ deleted: 3 });
    expect(await prisma.student.findUnique({ where: { id: plain.id } })).toBeNull();
    for (const s of [withPay, withCharge]) {
      const row = await prisma.student.findUniqueOrThrow({ where: { id: s.id } });
      expect(row.deletedAt).not.toBeNull();
      expect(row.active).toBe(false);
    }
    expect((await post("/api/students/bulk-delete", { ids: [plain.id, withPay.id, withCharge.id] })).body).toEqual({ deleted: 0 });
    expect((await post("/api/students/bulk-delete", { ids: [] })).body).toEqual({ deleted: 0 });
  });

  it("validatsiya: hech narsa o'chmaydi", async () => {
    const s = await mkStudent();
    const err = async (b: object, message: string) => {
      const r = await post("/api/students/bulk-delete", b);
      expect(r.status, JSON.stringify(b).slice(0, 60)).toBe(400);
      expect(r.body).toEqual({ error: message });
    };
    await err({}, "O'quvchilar ro'yxati kerak");
    await err({ ids: "1,2" }, "O'quvchilar ro'yxati kerak");
    await err({ ids: Array.from({ length: 501 }, (_, i) => i + 1) }, "Bir vaqtda 500 tadan ortiq o'quvchini o'chirib bo'lmaydi");
    await err({ ids: [s.id, "x"] }, "O'quvchi noto'g'ri");
    await err({ ids: [s.id, 0] }, "O'quvchi noto'g'ri");
    await err({ ids: [s.id, 99999999999] }, "O'quvchi noto'g'ri");
    expect(await prisma.student.findUnique({ where: { id: s.id } })).not.toBeNull();
    expect((await post("/api/students/bulk-delete", { ids: Array.from({ length: 500 }, () => 99999) })).body).toEqual({ deleted: 0 });
  });
});

describe("balans invarianti", () => {
  it("demo ma'lumotda keshlangan balans = Σ to'lovlar − Σ yechimlar", async () => {
    const all = await prisma.student.findMany({ where: { id: { lte: 23 } } }); // faqat seed (boshqa testlar to'lovni to'g'ridan-to'g'ri yozgan)
    for (const s of all) expect(s.balance, `student ${s.id}`).toBe(await computeBalance(prisma, s.id));
  });

  it("adjustBalance to'lov/yechim bilan bir tranzaksiyada; rollback balansni ham qaytaradi; recomputeBalance tuzatadi", async () => {
    const s = await mkStudent();
    const date = dayDate("2026-05-01");
    const after = await prisma.$transaction(async (tx) => {
      await tx.payment.create({ data: { studentId: s.id, amount: 700_000n, date } });
      expect(await adjustBalance(tx, s.id, 700_000)).toBe(700_000);
      await tx.charge.create({ data: { studentId: s.id, amount: 1_000_000n, date, period: "2026-05" } });
      return adjustBalance(tx, s.id, -1_000_000);
    });
    expect(after).toBe(-300_000);
    expect((await prisma.student.findUniqueOrThrow({ where: { id: s.id } })).balance).toBe(-300_000n);
    expect(await computeBalance(prisma, s.id)).toBe(-300_000n);
    await expect(prisma.$transaction(async (tx) => {
      await tx.payment.create({ data: { studentId: s.id, amount: 5n, date } });
      await adjustBalance(tx, s.id, 5n);
      throw new Error("rollback");
    })).rejects.toThrow("rollback");
    expect((await prisma.student.findUniqueOrThrow({ where: { id: s.id } })).balance).toBe(-300_000n);
    await prisma.student.update({ where: { id: s.id }, data: { balance: 42n } }); // buzilgan kesh
    expect(await recomputeBalance(prisma, s.id)).toBe(-300_000);
    expect((await prisma.student.findUniqueOrThrow({ where: { id: s.id } })).balance).toBe(-300_000n);
  });

  it("katta summalar (100 mlrd) aniq saqlanadi va qaytadi", async () => {
    const s = await mkStudent();
    await adjustBalance(prisma, s.id, 100_000_000_000);
    expect((await get(`/api/students/${s.id}`)).body.balance).toBe(100_000_000_000);
  });
});

describe("rol matritsasi", () => {
  it("o'qish — hamma; yaratish/o'zgartirish/o'chirish/bulk-delete — ceo/admin/manager (accountant/teacher 403); tokensiz 401", async () => {
    for (const role of ROLES) {
      const t = tokens[role];
      const canManage = MANAGE.includes(role);
      const create = await post("/api/students", { fullName: `RP ${role}`, phone: nextPhone() }, t);
      expect(create.status, `create ${role}`).toBe(canManage ? 200 : 403);
      if (!canManage) expect(create.body).toEqual(FORBIDDEN);
      const target = await mkStudent();
      expect((await http().patch(`/api/students/${target.id}`).set(bearer(t)).send({ gender: "Male" })).status, `patch ${role}`).toBe(canManage ? 200 : 403);
      const bulk = await post("/api/students/bulk-delete", { ids: [target.id] }, t);
      expect(bulk.status, `bulk ${role}`).toBe(canManage ? 200 : 403);
      const target2 = await mkStudent();
      const del = await http().delete(`/api/students/${target2.id}`).set(bearer(t));
      expect(del.status, `delete ${role}`).toBe(canManage ? 204 : 403);
      if (!canManage) expect(del.body).toEqual(FORBIDDEN);
    }
    expect((await http().post("/api/students").send({})).status).toBe(401);
    expect((await http().patch("/api/students/1").send({})).status).toBe(401);
    expect((await http().delete("/api/students/1")).status).toBe(401);
    expect((await http().post("/api/students/bulk-delete").send({ ids: [] })).status).toBe(401);
    expect((await http().get("/api/students/1")).status).toBe(401);
  });
});
