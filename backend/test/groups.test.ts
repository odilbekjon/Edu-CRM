import { beforeAll, describe, expect, it } from "vitest";
import type { Role } from "@prisma/client";
import { prisma } from "../src/db";
import { dayDate } from "../src/lib/dates";
import { asRole, bearer, CEO, FREE_TEACHER, http, login, resetDb, TEACHER } from "./helpers";

const ROLES: Role[] = ["ceo", "admin", "manager", "accountant", "teacher"];
const MANAGE: Role[] = ["ceo", "admin", "manager"];
const ADMINS: Role[] = ["ceo", "admin"];
const FORBIDDEN = { error: "Bu amal uchun ruxsat yo'q" };

const GROUP_KEYS = [
  "badge", "badgeColor", "branch", "branchId", "course", "courseId", "days", "endDate", "id", "lessonStartTime", "name", "price", "room",
  "roomId", "startDate", "status", "studentCount", "students", "tags", "teacher", "teacherId",
];
const GROUP_STUDENT_KEYS = ["active", "balance", "enrolled", "fullName", "id", "joinedAt", "leftAt", "phone"];

let ceo: string;
let teacher: string; // Pardayev Jahongir: 1, 2, 3-guruhlar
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
const mkStudent = (o: { fullName?: string; phone?: string } = {}) => {
  counter++;
  return prisma.student.create({ data: { fullName: o.fullName ?? `Guruh Test ${counter}`, phone: o.phone ?? String(930_000_000 + counter) } });
};
const mkRoom = (capacity: number) => {
  counter++;
  return prisma.room.create({ data: { name: `Test xona ${counter}`, capacity, branchId: 1 } });
};
const mkGroup = (o: { roomId?: number | null; name?: string } = {}) => {
  counter++;
  return prisma.group.create({
    data: { name: o.name ?? `Test guruh ${counter}`, startDate: dayDate("2026-01-01"), endDate: dayDate("2026-12-31"), courseId: 1, teacherId: 2, branchId: 1, roomId: o.roomId ?? null },
  });
};
const validBody = (name: string) => ({ name, startDate: "2026-05-01", endDate: "2026-10-01", courseId: 1, teacherId: 2 });
const addStudent = (token: string, groupId: number, studentId: unknown) =>
  http().post(`/api/groups/${groupId}/students`).set(bearer(token)).send({ studentId });

describe("GET /api/groups", () => {
  it("hamma guruhlar id o'sish tartibida; ApiGroup kalitlari aynan mock'dagidek", async () => {
    const res = await http().get("/api/groups").set(bearer(ceo));
    expect(res.status).toBe(200);
    expect(res.body.map((g: { id: number }) => g.id)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const g of res.body) {
      expect(Object.keys(g).sort()).toEqual(GROUP_KEYS);
      for (const s of g.students) expect(Object.keys(s).sort()).toEqual(GROUP_STUDENT_KEYS);
    }
    const g1 = res.body[0];
    expect(g1).toMatchObject({
      id: 1, name: "KIDS English", badge: "English Planet", badgeColor: "blue", startDate: "2026-04-15", endDate: "2026-09-15",
      days: "Odd days", lessonStartTime: "11:00", price: 500000, status: "Active", tags: [],
      courseId: 1, course: { id: 1, name: "English", color: "#4f7cff" },
      teacherId: 2, teacher: { id: 2, fullName: "Pardayev Jahongir" },
      roomId: 5, room: { id: 5, name: "5-xona", capacity: 20 },
      branchId: 1, branch: { id: 1, name: "YA IELTS Campus" },
      studentCount: 11,
    });
    expect(g1.students).toHaveLength(11);
    const boronov = await prisma.student.findUniqueOrThrow({ where: { id: 1 } });
    expect(g1.students[0]).toEqual({
      id: 1, fullName: "Bo'ronov Oybek", phone: "770222504", balance: Number(boronov.balance), active: true, enrolled: true,
      joinedAt: "2026-04-15T00:00:00.000Z", leftAt: null,
    });
    expect(g1.students.map((s: { id: number }) => s.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it("guruhdan chiqqan o'quvchi ro'yxatda qoladi (enrolled:false, leftAt ISO), studentCount hisoblamaydi", async () => {
    const res = await http().get("/api/groups").set(bearer(ceo));
    const ielts = res.body[1];
    expect(ielts.studentCount).toBe(4);
    expect(ielts.students.map((s: { id: number }) => s.id)).toEqual([12, 13, 14, 15, 16]);
    const left = ielts.students[2];
    expect(left).toMatchObject({ id: 14, fullName: "Toshmatov Jasur", active: false, enrolled: false, joinedAt: "2026-04-13T00:00:00.000Z" });
    expect(typeof left.leftAt).toBe("string");
    expect(new Date(left.leftAt).toISOString()).toBe(left.leftAt);
    expect(ielts.students[0].leftAt).toBeNull();
  });

  it("filtrlar: status, branchId, teacherId; yaroqsiz status / juda katta id bo'sh ro'yxat", async () => {
    const ids = async (qs: string, token = ceo) => (await http().get(`/api/groups${qs}`).set(bearer(token))).body.map((g: { id: number }) => g.id);
    expect(await ids("?status=Active")).toEqual([1, 2, 3, 4, 5, 6]);
    expect(await ids("?status=Archive")).toEqual([]);
    expect(await ids("?status=Nope")).toEqual([]);
    expect(await ids("?branchId=2")).toEqual([4, 6]);
    expect(await ids("?teacherId=2")).toEqual([1, 2, 3]);
    expect(await ids("?teacherId=2&branchId=2")).toEqual([]);
    expect(await ids("?branchId=99999999999")).toEqual([]);
    expect(await ids("?teacherId=99999")).toEqual([]);
  });

  it("o'qituvchi faqat o'z guruhlarini ko'radi; boshqa rollar hammasini", async () => {
    const ids = async (token: string, qs = "") => (await http().get(`/api/groups${qs}`).set(bearer(token))).body.map((g: { id: number }) => g.id);
    expect(await ids(teacher)).toEqual([1, 2, 3]);
    expect(await ids(freeTeacher)).toEqual([]);
    expect(await ids(teacher, "?teacherId=3")).toEqual([]); // begona o'qituvchi filtri ham ko'rinishni kengaytirmaydi
    expect(await ids(teacher, "?branchId=1")).toEqual([1, 2, 3]);
    for (const role of ["admin", "manager", "accountant"] as Role[]) expect(await ids(tokens[role]), role).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("tokensiz 401", async () => {
    const res = await http().get("/api/groups");
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Avtorizatsiya talab qilinadi" });
  });
});

describe("GET /api/groups/:id", () => {
  it("bitta guruh (ro'yxatdagi bilan bir xil shakl)", async () => {
    const one = await http().get("/api/groups/3").set(bearer(ceo));
    expect(one.status).toBe(200);
    expect(Object.keys(one.body).sort()).toEqual(GROUP_KEYS);
    const list = await http().get("/api/groups").set(bearer(ceo));
    expect(one.body).toEqual(list.body[2]);
  });

  it("o'qituvchi: o'zinikini ko'radi, begonasi 404; mavjud bo'lmagan / yaroqsiz id 404", async () => {
    expect((await http().get("/api/groups/1").set(bearer(teacher))).status).toBe(200);
    const foreign = await http().get("/api/groups/4").set(bearer(teacher));
    expect(foreign.status).toBe(404);
    expect(foreign.body).toEqual({ error: "Guruh topilmadi" });
    expect((await http().get("/api/groups/1").set(bearer(freeTeacher))).status).toBe(404);
    for (const id of ["99999", "abc", "0", "-1", "99999999999", "1.5"]) {
      const res = await http().get(`/api/groups/${id}`).set(bearer(ceo));
      expect(res.status, id).toBe(404);
      expect(res.body, id).toEqual({ error: "Guruh topilmadi" });
    }
  });
});

describe("POST /api/groups", () => {
  it("standart qiymatlar; javob to'liq ApiGroup (o'quvchilarsiz)", async () => {
    const res = await http().post("/api/groups").set(bearer(ceo)).send({ name: "  Yangi guruh  ", startDate: "2026-05-01", endDate: "2026-10-01", courseId: 2, teacherId: 4 });
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(GROUP_KEYS);
    expect(res.body).toEqual({
      id: 7, name: "Yangi guruh", badge: "", badgeColor: "blue", startDate: "2026-05-01", endDate: "2026-10-01", days: "Odd days",
      lessonStartTime: "09:00", price: 0, status: "Active", tags: [],
      courseId: 2, course: { id: 2, name: "IELTS", color: "#a78bfa" },
      teacherId: 4, teacher: { id: 4, fullName: "Toshmatov Jasur" },
      roomId: null, room: null, branchId: null, branch: null, studentCount: 0, students: [],
    });
    // GET bilan bir xil
    expect((await http().get("/api/groups/7").set(bearer(ceo))).body).toEqual(res.body);
  });

  it("barcha maydonlar bilan", async () => {
    const res = await http().post("/api/groups").set(bearer(ceo)).send({
      name: "Full", startDate: "2026-06-01", endDate: "2026-06-01", courseId: 1, teacherId: 3, badge: " VIP ", badgeColor: "amber",
      days: "Even days", lessonStartTime: "9:05", price: "1200000", status: "Archive", tags: ["a", " b "], roomId: 1, branchId: 2,
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      name: "Full", badge: "VIP", badgeColor: "amber", days: "Even days", lessonStartTime: "09:05", price: 1200000, status: "Archive",
      tags: ["a", "b"], roomId: 1, room: { id: 1, name: "1-xona", capacity: 20 }, branchId: 2, branch: { id: 2, name: "Main Campus" },
    });
  });

  it("narx 100 mlrd gacha aniq saqlanadi (BigInt)", async () => {
    const res = await http().post("/api/groups").set(bearer(ceo)).send({ ...validBody("Huge"), price: 100_000_000_000 });
    expect(res.status).toBe(200);
    expect(res.body.price).toBe(100_000_000_000);
    expect((await http().post("/api/groups").set(bearer(ceo)).send({ ...validBody("Huge2"), price: 100_000_000_001 })).body).toEqual({ error: "Narx juda katta" });
  });

  it("validatsiya xabarlari mock tartibida", async () => {
    const post = (b: object) => http().post("/api/groups").set(bearer(ceo)).send(b);
    const err = async (b: object, message: string, status = 400) => {
      const r = await post(b);
      expect(r.status, JSON.stringify(b)).toBe(status);
      expect(r.body, JSON.stringify(b)).toEqual({ error: message });
    };
    const ok = validBody("V");
    await err({}, "Guruh nomi kerak");
    await err({ name: "x".repeat(81) }, "Guruh nomi 80 belgidan oshmasligi kerak");
    await err({ name: "V" }, "Boshlanish sanasi kerak");
    await err({ name: "V", startDate: "2026-02-30" }, "Boshlanish sanasi YYYY-MM-DD ko'rinishida bo'lishi kerak");
    await err({ name: "V", startDate: "2026-05-01" }, "Tugash sanasi kerak");
    await err({ name: "V", startDate: "2026-05-01", endDate: "01.10.2026" }, "Tugash sanasi YYYY-MM-DD ko'rinishida bo'lishi kerak");
    await err({ name: "V", startDate: "2026-05-01", endDate: "2026-10-01" }, "Kurs tanlanmagan");
    await err({ ...ok, courseId: 999 }, "Kurs tanlanmagan");
    await err({ ...ok, courseId: "x" }, "Kurs noto'g'ri");
    await err({ ...ok, courseId: 99999999999 }, "Kurs noto'g'ri");
    await err({ ...ok, teacherId: undefined }, "O'qituvchi tanlanmagan");
    await err({ ...ok, teacherId: 999 }, "O'qituvchi tanlanmagan");
    await err({ ...ok, teacherId: "x" }, "O'qituvchi noto'g'ri");
    await err({ ...ok, badge: "x".repeat(41) }, "Belgi 40 belgidan oshmasligi kerak");
    await err({ ...ok, badgeColor: "red" }, "Belgi rangi noto'g'ri");
    await err({ ...ok, days: "" }, "Dars kunlari kerak");
    await err({ ...ok, days: "x".repeat(31) }, "Dars kunlari 30 belgidan oshmasligi kerak");
    await err({ ...ok, lessonStartTime: "25:00" }, "Dars vaqti SS:DD ko'rinishida bo'lishi kerak (masalan 09:00)");
    await err({ ...ok, price: -1 }, "Narx manfiy bo'lmasligi kerak");
    await err({ ...ok, status: "Foo" }, "Holat noto'g'ri");
    await err({ ...ok, tags: "x" }, "Teglar ro'yxat bo'lishi kerak");
    await err({ ...ok, tags: Array.from({ length: 11 }, (_, i) => `t${i}`) }, "Teglar soni 10 tadan oshmasligi kerak");
    await err({ ...ok, tags: ["x".repeat(31)] }, "Teg 30 belgidan oshmasligi kerak");
    await err({ ...ok, roomId: 999 }, "Xona topilmadi");
    await err({ ...ok, roomId: "x" }, "Xona noto'g'ri");
    await err({ ...ok, branchId: 999 }, "Filial topilmadi");
    await err({ ...ok, endDate: "2026-04-30" }, "Tugash sanasi boshlanish sanasidan oldin bo'lmasligi kerak");
    // tartib: nom xatosi kurs xatosidan oldin
    await err({ startDate: "2026-05-01", endDate: "2026-10-01" }, "Guruh nomi kerak");
  });

  it("roomId: '' -> xonasiz", async () => {
    const res = await http().post("/api/groups").set(bearer(ceo)).send({ ...validBody("No room"), roomId: "" });
    expect(res.status).toBe(200);
    expect(res.body.roomId).toBeNull();
  });
});

describe("PATCH /api/groups/:id", () => {
  it("qisman yangilash; qolgan maydonlar va o'quvchilar o'zgarmaydi", async () => {
    const g = await mkGroup();
    const s = await mkStudent();
    expect((await addStudent(ceo, g.id, s.id)).status).toBe(200);
    const res = await http().patch(`/api/groups/${g.id}`).set(bearer(ceo)).send({ name: "Renamed", price: 777000, status: "Completed", tags: ["x"], badgeColor: "green" });
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(GROUP_KEYS);
    expect(res.body).toMatchObject({ id: g.id, name: "Renamed", price: 777000, status: "Completed", tags: ["x"], badgeColor: "green", startDate: "2026-01-01", endDate: "2026-12-31", courseId: 1, teacherId: 2, studentCount: 1 });
    expect(res.body.students.map((x: { id: number }) => x.id)).toEqual([s.id]);
    const empty = await http().patch(`/api/groups/${g.id}`).set(bearer(ceo)).send({});
    expect(empty.status).toBe(200);
    expect(empty.body).toEqual(res.body);
  });

  it("kurs / o'qituvchi / xona / filialni o'zgartirish va tozalash", async () => {
    const g = await mkGroup({ roomId: 1 });
    let res = await http().patch(`/api/groups/${g.id}`).set(bearer(ceo)).send({ courseId: 2, teacherId: 3, roomId: 3, branchId: 2 });
    expect(res.body).toMatchObject({ courseId: 2, course: { id: 2, name: "IELTS", color: "#a78bfa" }, teacherId: 3, teacher: { id: 3, fullName: "Rahimova Dilnoza" }, roomId: 3, room: { id: 3, name: "3-xona", capacity: 25 }, branchId: 2, branch: { id: 2, name: "Main Campus" } });
    res = await http().patch(`/api/groups/${g.id}`).set(bearer(ceo)).send({ roomId: null, branchId: "" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ roomId: null, room: null, branchId: null, branch: null });
  });

  it("validatsiya: sanalar mavjud qiymat bilan solishtiriladi; havolalar tekshiriladi; 404", async () => {
    const g = await mkGroup(); // 2026-01-01 .. 2026-12-31
    const patch = (b: object, id: number | string = g.id) => http().patch(`/api/groups/${id}`).set(bearer(ceo)).send(b);
    expect((await patch({ endDate: "2025-12-31" })).body).toEqual({ error: "Tugash sanasi boshlanish sanasidan oldin bo'lmasligi kerak" });
    expect((await patch({ startDate: "2027-01-01" })).body).toEqual({ error: "Tugash sanasi boshlanish sanasidan oldin bo'lmasligi kerak" });
    expect((await patch({ startDate: "2026-12-31" })).status).toBe(200);
    expect((await patch({ name: "" })).body).toEqual({ error: "Guruh nomi kerak" });
    expect((await patch({ courseId: null })).body).toEqual({ error: "Kurs tanlanmagan" });
    expect((await patch({ teacherId: 999 })).body).toEqual({ error: "O'qituvchi tanlanmagan" });
    expect((await patch({ roomId: 999 })).body).toEqual({ error: "Xona topilmadi" });
    const notFound = await patch({ name: "x" }, 99999);
    expect(notFound.status).toBe(404);
    expect(notFound.body).toEqual({ error: "Guruh topilmadi" });
    expect((await patch({ name: "x" }, "abc")).status).toBe(404);
    // xato bo'lganda hech narsa yozilmaydi
    expect((await prisma.group.findUniqueOrThrow({ where: { id: g.id } })).name).toBe(g.name);
  });

  it("kichikroq xonaga o'tkazish: sig'im yetmasa 409 va guruh o'zgarmaydi; teng bo'lsa mumkin", async () => {
    const g = await mkGroup();
    for (let i = 0; i < 3; i++) expect((await addStudent(ceo, g.id, (await mkStudent()).id)).status).toBe(200);
    const small = await mkRoom(2);
    const exact = await mkRoom(3);
    let res = await http().patch(`/api/groups/${g.id}`).set(bearer(ceo)).send({ roomId: small.id, name: "Should not apply" });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Xona sig'imi to'lgan" });
    expect(await prisma.group.findUniqueOrThrow({ where: { id: g.id } })).toMatchObject({ roomId: null, name: g.name });
    res = await http().patch(`/api/groups/${g.id}`).set(bearer(ceo)).send({ roomId: exact.id });
    expect(res.status).toBe(200);
    expect(res.body.room).toEqual({ id: exact.id, name: exact.name, capacity: 3 });
    // chiqib ketgan o'quvchi sig'imga kirmaydi
    const [first] = res.body.students;
    await http().delete(`/api/groups/${g.id}/students/${first.id}`).set(bearer(ceo));
    expect((await http().patch(`/api/groups/${g.id}`).set(bearer(ceo)).send({ roomId: small.id })).status).toBe(200);
  });
});

describe("DELETE /api/groups/:id", () => {
  it("guruh o'chadi: a'zolik/davomat/baho CASCADE, yechim/eslatma guruhga havolasi NULL, o'quvchilar saqlanadi", async () => {
    const g = await mkGroup();
    const s = await mkStudent();
    expect((await addStudent(ceo, g.id, s.id)).status).toBe(200);
    const date = dayDate("2026-05-01");
    await prisma.attendance.create({ data: { groupId: g.id, studentId: s.id, date, status: "present" } });
    await prisma.grade.create({ data: { groupId: g.id, studentId: s.id, value: 90, date } });
    const charge = await prisma.charge.create({ data: { studentId: s.id, groupId: g.id, amount: 1000n, date, period: "2026-05" } });
    const reminder = await prisma.reminder.create({ data: { title: "R", dueAt: "2026-05-01", groupId: g.id } });

    const res = await http().delete(`/api/groups/${g.id}`).set(bearer(ceo));
    expect(res.status).toBe(204);
    expect(res.text).toBe("");
    expect(await prisma.group.findUnique({ where: { id: g.id } })).toBeNull();
    expect(await prisma.enrollment.count({ where: { groupId: g.id } })).toBe(0);
    expect(await prisma.attendance.count({ where: { groupId: g.id } })).toBe(0);
    expect(await prisma.grade.count({ where: { groupId: g.id } })).toBe(0);
    expect((await prisma.charge.findUniqueOrThrow({ where: { id: charge.id } })).groupId).toBeNull();
    expect((await prisma.reminder.findUniqueOrThrow({ where: { id: reminder.id } })).groupId).toBeNull();
    expect(await prisma.student.findUnique({ where: { id: s.id } })).not.toBeNull();

    const again = await http().delete(`/api/groups/${g.id}`).set(bearer(ceo));
    expect(again.status).toBe(404);
    expect(again.body).toEqual({ error: "Guruh topilmadi" });
    expect((await http().delete("/api/groups/abc").set(bearer(ceo))).status).toBe(404);
  });
});

describe("POST /api/groups/:id/students", () => {
  it("o'quvchini qo'shadi: yangilangan guruh qaytadi; qayta qo'shish idempotent (joinedAt o'zgarmaydi)", async () => {
    const g = await mkGroup();
    const s = await mkStudent();
    const res = await addStudent(ceo, g.id, s.id);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(GROUP_KEYS);
    expect(res.body.studentCount).toBe(1);
    expect(res.body.students).toEqual([
      { id: s.id, fullName: s.fullName, phone: s.phone, balance: 0, active: true, enrolled: true, joinedAt: expect.any(String), leftAt: null },
    ]);
    const joinedAt = res.body.students[0].joinedAt;
    const again = await addStudent(ceo, g.id, String(s.id)); // satr ko'rinishidagi id ham ma'qul
    expect(again.status).toBe(200);
    expect(again.body.studentCount).toBe(1);
    expect(again.body.students[0].joinedAt).toBe(joinedAt);
    expect(await prisma.enrollment.count({ where: { groupId: g.id, studentId: s.id } })).toBe(1);
  });

  it("404: guruh (o'quvchidan oldin tekshiriladi) va o'quvchi (yo'q / o'chirilgan / yaroqsiz)", async () => {
    const g = await mkGroup();
    const gone = await prisma.student.create({ data: { fullName: "Deleted One", phone: "931111111", deletedAt: new Date() } });
    const noGroup = await addStudent(ceo, 99999, 99999);
    expect(noGroup.status).toBe(404);
    expect(noGroup.body).toEqual({ error: "Guruh topilmadi" });
    expect((await addStudent(ceo, "abc" as unknown as number, 1)).body).toEqual({ error: "Guruh topilmadi" });
    for (const sid of [99999, gone.id, "abc", undefined, null, 0, -3, 1.5, 99999999999]) {
      const res = await addStudent(ceo, g.id, sid);
      expect(res.status, String(sid)).toBe(404);
      expect(res.body, String(sid)).toEqual({ error: "O'quvchi topilmadi" });
    }
    expect(await prisma.enrollment.count({ where: { groupId: g.id } })).toBe(0);
  });

  it("xona sig'imi: to'lgan guruhga yangi o'quvchi 409 (yozuv yaratilmaydi); faol o'quvchi tekshirilmaydi; xonasiz guruh cheksiz", async () => {
    const room = await mkRoom(2);
    const g = await mkGroup({ roomId: room.id });
    const [a, b, c] = [await mkStudent(), await mkStudent(), await mkStudent()];
    expect((await addStudent(ceo, g.id, a.id)).status).toBe(200);
    expect((await addStudent(ceo, g.id, b.id)).status).toBe(200);
    const full = await addStudent(ceo, g.id, c.id);
    expect(full.status).toBe(409);
    expect(full.body).toEqual({ error: "Xona sig'imi to'lgan" });
    expect(await prisma.enrollment.count({ where: { groupId: g.id } })).toBe(2);
    // allaqachon faol bo'lsa — tekshirilmaydi
    expect((await addStudent(ceo, g.id, a.id)).status).toBe(200);
    // chiqib ketgan o'quvchini qaytarish ham joy talab qiladi
    expect((await http().delete(`/api/groups/${g.id}/students/${a.id}`).set(bearer(ceo))).status).toBe(200);
    expect((await addStudent(ceo, g.id, c.id)).status).toBe(200); // a ketgani uchun joy bor
    const rejoin = await addStudent(ceo, g.id, a.id);
    expect(rejoin.status).toBe(409);
    expect(rejoin.body).toEqual({ error: "Xona sig'imi to'lgan" });
    // xonasiz guruh
    const free = await mkGroup();
    for (let i = 0; i < 3; i++) expect((await addStudent(ceo, free.id, (await mkStudent()).id)).status).toBe(200);
  });

  it("o'chirilgan (soft-delete) o'quvchi sig'imni band qilmaydi va guruh ro'yxatida ko'rinmaydi", async () => {
    const room = await mkRoom(1);
    const g = await mkGroup({ roomId: room.id });
    const a = await mkStudent();
    const b = await mkStudent();
    expect((await addStudent(ceo, g.id, a.id)).status).toBe(200);
    await prisma.student.update({ where: { id: a.id }, data: { deletedAt: new Date() } });
    const res = await addStudent(ceo, g.id, b.id);
    expect(res.status).toBe(200);
    expect(res.body.studentCount).toBe(1);
    expect(res.body.students.map((s: { id: number }) => s.id)).toEqual([b.id]);
  });

  it("bir vaqtdagi so'rovlar sig'imdan oshib ketmaydi (guruh qatori qulflanadi)", async () => {
    const room = await mkRoom(2);
    const g = await mkGroup({ roomId: room.id });
    const studs = await Promise.all([mkStudent(), mkStudent(), mkStudent(), mkStudent()]);
    const results = await Promise.all(studs.map((s) => addStudent(ceo, g.id, s.id)));
    expect(results.map((r) => r.status).sort()).toEqual([200, 200, 409, 409]);
    expect(await prisma.enrollment.count({ where: { groupId: g.id, active: true } })).toBe(2);
  });
});

describe("DELETE /api/groups/:id/students/:sid", () => {
  it("a'zolik o'chmaydi: active=false, leftAt=hozir; javob 200 + yangilangan guruh (204 emas); takroriy chaqiruv leftAt'ni o'zgartirmaydi", async () => {
    const g = await mkGroup();
    const s = await mkStudent();
    await addStudent(ceo, g.id, s.id);
    const res = await http().delete(`/api/groups/${g.id}/students/${s.id}`).set(bearer(ceo));
    expect(res.status).toBe(200);
    expect(res.body.studentCount).toBe(0);
    expect(res.body.students).toEqual([
      { id: s.id, fullName: s.fullName, phone: s.phone, balance: 0, active: false, enrolled: false, joinedAt: expect.any(String), leftAt: expect.any(String) },
    ]);
    const row = await prisma.enrollment.findUniqueOrThrow({ where: { studentId_groupId: { studentId: s.id, groupId: g.id } } });
    expect(row.active).toBe(false);
    expect(row.leftAt?.toISOString()).toBe(res.body.students[0].leftAt);
    const again = await http().delete(`/api/groups/${g.id}/students/${s.id}`).set(bearer(ceo));
    expect(again.status).toBe(200);
    expect(again.body.students[0].leftAt).toBe(res.body.students[0].leftAt);
  });

  it("qayta qo'shilish: bitta a'zolik qatori faollashadi, leftAt tozalanadi, joinedAt yangilanadi", async () => {
    const g = await mkGroup();
    const s = await mkStudent();
    await addStudent(ceo, g.id, s.id);
    await prisma.enrollment.update({ where: { studentId_groupId: { studentId: s.id, groupId: g.id } }, data: { joinedAt: new Date("2026-01-02T00:00:00Z") } });
    await http().delete(`/api/groups/${g.id}/students/${s.id}`).set(bearer(ceo));
    const res = await addStudent(ceo, g.id, s.id);
    expect(res.status).toBe(200);
    expect(res.body.studentCount).toBe(1);
    expect(res.body.students).toHaveLength(1);
    const [st] = res.body.students;
    expect(st).toMatchObject({ enrolled: true, active: true, leftAt: null });
    expect(new Date(st.joinedAt).getTime()).toBeGreaterThan(new Date("2026-06-01T00:00:00Z").getTime());
    expect(await prisma.enrollment.count({ where: { groupId: g.id, studentId: s.id } })).toBe(1);
  });

  it("404: guruh yo'q -> 'Guruh topilmadi'; a'zolik yo'q -> 'Yozuv topilmadi'", async () => {
    const g = await mkGroup();
    const s = await mkStudent();
    let res = await http().delete(`/api/groups/99999/students/${s.id}`).set(bearer(ceo));
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Guruh topilmadi" });
    for (const sid of [s.id, 99999, "abc", "0"]) {
      res = await http().delete(`/api/groups/${g.id}/students/${sid}`).set(bearer(ceo));
      expect(res.status, String(sid)).toBe(404);
      expect(res.body, String(sid)).toEqual({ error: "Yozuv topilmadi" });
    }
  });
});

describe("rol matritsasi", () => {
  it("POST/PATCH/o'quvchi qo'shish-chiqarish: ceo/admin/manager; DELETE guruh: ceo/admin; accountant/teacher 403; tokensiz 401", async () => {
    for (const role of ROLES) {
      const t = tokens[role];
      const canManage = MANAGE.includes(role);
      const create = await http().post("/api/groups").set(bearer(t)).send(validBody(`RP ${role}`));
      expect(create.status, `create ${role}`).toBe(canManage ? 200 : 403);
      if (!canManage) expect(create.body).toEqual(FORBIDDEN);

      const target = await mkGroup();
      const s = await mkStudent();
      expect((await http().patch(`/api/groups/${target.id}`).set(bearer(t)).send({ name: "P" })).status, `patch ${role}`).toBe(canManage ? 200 : 403);
      expect((await addStudent(t, target.id, s.id)).status, `add ${role}`).toBe(canManage ? 200 : 403);
      if (!canManage) await addStudent(ceo, target.id, s.id);
      const rm = await http().delete(`/api/groups/${target.id}/students/${s.id}`).set(bearer(t));
      expect(rm.status, `remove ${role}`).toBe(canManage ? 200 : 403);

      const del = await http().delete(`/api/groups/${target.id}`).set(bearer(t));
      const canDelete = ADMINS.includes(role);
      expect(del.status, `delete ${role}`).toBe(canDelete ? 204 : 403);
      if (!canDelete) {
        expect(del.body).toEqual(FORBIDDEN);
        await prisma.group.delete({ where: { id: target.id } });
      }
    }
    expect((await http().post("/api/groups").send(validBody("x"))).status).toBe(401);
    expect((await http().patch("/api/groups/1").send({})).status).toBe(401);
    expect((await http().delete("/api/groups/1")).status).toBe(401);
    expect((await http().post("/api/groups/1/students").send({ studentId: 1 })).status).toBe(401);
    expect((await http().delete("/api/groups/1/students/1")).status).toBe(401);
  });
});
