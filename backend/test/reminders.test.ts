import { beforeAll, describe, expect, it } from "vitest";
import type { Role } from "@prisma/client";
import { prisma } from "../src/db";
import { dayDate } from "../src/lib/dates";
import { asRole, bearer, CEO, http, login, makeUser, resetDb } from "./helpers";

const ROLES: Role[] = ["ceo", "admin", "manager", "accountant", "teacher"];

// Mock'dagi reminderOut (docs/api-contract.md ApiReminder): frontend tipining har bir kaliti + userId/assigneeId/studentId/groupId
const REMINDER_KEYS = {
  id: 1, title: 1, note: 1, dueAt: 1, done: 1, tags: 1, userId: 1, assigneeId: 1, studentId: 1, groupId: 1, assignee: 1, student: 1, group: 1,
};

let ceo: string;
beforeAll(async () => {
  await resetDb();
  ceo = await login(CEO.phone);
});

const as = async (role: Role) => {
  const u = await makeUser(role);
  return { ...u, token: await login(u.phone, u.password) };
};
const list = async (token: string, qs = "") => (await http().get(`/api/reminders${qs}`).set(bearer(token))).body as Array<{ id: number; title: string; dueAt: string; done: boolean }>;
const titles = (rows: Array<{ title: string }>) => rows.map((r) => r.title);
const create = (token: string, body: object) => http().post("/api/reminders").set(bearer(token)).send(body);
const patch = (token: string, id: number | string, body: object) => http().patch(`/api/reminders/${id}`).set(bearer(token)).send(body);
const del = (token: string, id: number | string) => http().delete(`/api/reminders/${id}`).set(bearer(token));

let seq = 0;
const newStudent = (o: { deletedAt?: Date | null } = {}) =>
  prisma.student.create({ data: { fullName: `Eslatma Test ${++seq}`, phone: String(933_000_000 + seq), deletedAt: o.deletedAt ?? null } });

describe("ruxsatlar", () => {
  it("hamma rollar: ro'yxat, yaratish, o'zinikini o'zgartirish va o'chirish; tokensiz 401", async () => {
    for (const role of ROLES) {
      const u = await asRole(role);
      expect((await http().get("/api/reminders").set(bearer(u.token))).status, `GET ${role}`).toBe(200);
      const r = await create(u.token, { title: `Mening ${role}`, dueAt: "2031-05-05" });
      expect(r.status, `POST ${role}`).toBe(200);
      expect((await patch(u.token, r.body.id, { done: true })).status, `PATCH ${role}`).toBe(200);
      expect((await del(u.token, r.body.id)).status, `DELETE ${role}`).toBe(204);
    }
    for (const [method, url] of [["get", "/api/reminders"], ["post", "/api/reminders"], ["patch", "/api/reminders/1"], ["delete", "/api/reminders/1"]] as const) {
      expect((await http()[method](url)).status, `${method} ${url}`).toBe(401);
    }
  });
});

describe("ko'rinish va egalik (canTouch)", () => {
  it("MANAGE hammasini ko'radi; boshqalar faqat o'zinikini yoki o'ziga tayinlanganini; tartib — dueAt", async () => {
    const t1 = await as("teacher");
    const t2 = await as("teacher");
    const acc = await as("accountant");
    const mgr = await as("manager");
    const own = (await create(t1.token, { title: "T1 o'ziniki", dueAt: "2031-06-03" })).body;
    const assigned = (await create(ceo, { title: "T1 ga tayinlangan", dueAt: "2031-06-02", assigneeId: t1.id })).body;
    const foreign = (await create(ceo, { title: "Begona", dueAt: "2031-06-01" })).body;
    const t2Own = (await create(t2.token, { title: "T2 o'ziniki", dueAt: "2031-06-04", assigneeId: acc.id })).body;

    const mine = (rows: Array<{ title: string }>) => titles(rows).filter((x) => ["T1 o'ziniki", "T1 ga tayinlangan", "Begona", "T2 o'ziniki"].includes(x));
    expect(mine(await list(t1.token))).toEqual(["T1 ga tayinlangan", "T1 o'ziniki"]);
    expect(mine(await list(t2.token))).toEqual(["T2 o'ziniki"]);
    expect(mine(await list(acc.token))).toEqual(["T2 o'ziniki"]); // tayinlangan
    for (const token of [mgr.token, ceo]) expect(mine(await list(token))).toEqual(["Begona", "T1 ga tayinlangan", "T1 o'ziniki", "T2 o'ziniki"]);

    // o'zgartirish/o'chirish: ega, tayinlangan yoki MANAGE; qolganlarga 404 (mavjudligi sezdirilmaydi)
    for (const r of [foreign, own, assigned]) {
      const stranger = await patch(t2.token, r.id, { title: "Hack" });
      expect([stranger.status, stranger.body], `PATCH ${r.id}`).toEqual([404, { error: "Eslatma topilmadi" }]);
      const strangerDel = await del(t2.token, r.id);
      expect([strangerDel.status, strangerDel.body]).toEqual([404, { error: "Eslatma topilmadi" }]);
    }
    expect((await patch(t1.token, assigned.id, { done: true })).status).toBe(200); // tayinlangan xodim
    expect((await patch(t1.token, foreign.id, { done: true })).status).toBe(404);
    expect((await patch(mgr.token, foreign.id, { title: "Menejer o'zgartirdi" })).body.title).toBe("Menejer o'zgartirdi"); // MANAGE
    expect((await patch(acc.token, t2Own.id, { note: "tayinlangan buxgalter" })).body.note).toBe("tayinlangan buxgalter");
    expect((await del(acc.token, t2Own.id)).status).toBe(204); // tayinlangan xodim o'chira oladi
    expect((await del(t1.token, assigned.id)).status).toBe(204);
    expect((await del(mgr.token, foreign.id)).status).toBe(204);
    expect((await del(t1.token, own.id)).status).toBe(204);
    expect(await prisma.reminder.count({ where: { id: { in: [foreign.id, own.id, assigned.id, t2Own.id] } } })).toBe(0);
  });

  it("dueAt bo'yicha o'sish tartibi (sana va sana+vaqt aralash), teng bo'lsa id bo'yicha", async () => {
    const u = await as("teacher");
    const due = ["2031-01-02", "2031-01-01T10:00", "2031-01-01T09:00:30", "2031-01-01", "2031-01-01T09:00", "2031-01-01T09:00", "2030-12-31T23:59"];
    for (const [i, dueAt] of due.entries()) expect((await create(u.token, { title: `#${i}`, dueAt })).status).toBe(200);
    const rows = await list(u.token);
    // mock: `a.dueAt.localeCompare(b.dueAt)`; teng elementlar kiritish (id) tartibida qoladi
    const expected = due.map((dueAt, i) => ({ dueAt, i })).sort((a, b) => a.dueAt.localeCompare(b.dueAt) || a.i - b.i).map((x) => `#${x.i}`);
    expect(titles(rows)).toEqual(expected);
    expect(rows.map((r) => r.dueAt)).toEqual([...due].sort());
  });
});

describe("GET /api/reminders?done=", () => {
  it("'1' / 'true' => bajarilgan; berilgan boshqa har qanday qiymat (bo'sh ham) => bajarilmagan; berilmasa — hammasi", async () => {
    const u = await as("teacher");
    const a = (await create(u.token, { title: "Bajarilmagan", dueAt: "2031-02-01" })).body;
    const b = (await create(u.token, { title: "Bajarilgan", dueAt: "2031-02-02" })).body;
    await patch(u.token, b.id, { done: true });
    expect(titles(await list(u.token))).toEqual(["Bajarilmagan", "Bajarilgan"]);
    for (const q of ["1", "true"]) expect(titles(await list(u.token, `?done=${q}`)), q).toEqual(["Bajarilgan"]);
    for (const q of ["0", "false", "", "yes", "TRUE", "2"]) expect(titles(await list(u.token, `?done=${q}`)), JSON.stringify(q)).toEqual(["Bajarilmagan"]);
    expect(a.done).toBe(false);
  });
});

describe("serializator", () => {
  it("mock kalitlari; assignee/student/group havolalari; o'chirilgan o'quvchi null bo'ladi, studentId qoladi; guruh o'chsa — null", async () => {
    const u = await as("manager");
    const s = await newStudent();
    const g = await prisma.group.create({ data: { name: "Eslatma guruhi", startDate: dayDate("2031-01-01"), endDate: dayDate("2031-12-31"), courseId: 1, teacherId: 2 } });
    const res = await create(u.token, {
      title: "  To'liq  ", note: "  izoh  ", dueAt: "2031-03-03T09:30", tags: " Finance ", assigneeId: 2, studentId: s.id, groupId: g.id,
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: expect.any(Number), title: "To'liq", note: "izoh", dueAt: "2031-03-03T09:30", done: false, tags: "Finance",
      userId: u.id, assigneeId: 2, studentId: s.id, groupId: g.id,
      assignee: { id: 2, fullName: "Pardayev Jahongir" }, student: { id: s.id, fullName: s.fullName }, group: { id: g.id, name: "Eslatma guruhi" },
    });
    expect(Object.keys(res.body).sort()).toEqual(Object.keys(REMINDER_KEYS).sort());
    expect(JSON.stringify((await http().get("/api/reminders").set(bearer(u.token))).body.find((r: { id: number }) => r.id === res.body.id))).toBe(JSON.stringify(res.body));

    await prisma.student.update({ where: { id: s.id }, data: { deletedAt: new Date(), active: false } });
    await prisma.group.delete({ where: { id: g.id } });
    const after = (await http().get("/api/reminders").set(bearer(u.token))).body.find((r: { id: number }) => r.id === res.body.id);
    expect(after).toMatchObject({ student: null, studentId: s.id, group: null, groupId: null, assignee: { id: 2 } });

    // bo'sh qiymatlar -> null
    const bare = await create(u.token, { title: "Oddiy", dueAt: "2031-03-04", note: "", tags: null, assigneeId: "", studentId: null, groupId: "" });
    expect(bare.body).toEqual({
      id: expect.any(Number), title: "Oddiy", note: null, dueAt: "2031-03-04", done: false, tags: null, userId: u.id,
      assigneeId: null, studentId: null, groupId: null, assignee: null, student: null, group: null,
    });
  });

  it("seed'dagi eslatma", async () => {
    const seeded = (await list(ceo)).find((r) => r.id === 1);
    expect(seeded).toMatchObject({ title: "Qarzdor o'quvchilarga qo'ng'iroq qilish", note: "Oy oxirigacha", tags: "Finance", done: false });
    expect(seeded!.dueAt).toMatch(/^\d{4}-\d{2}-\d{2}T10:00$/);
  });
});

describe("POST /api/reminders", () => {
  it("tekshirish tartibi (mock): sarlavha -> izoh -> muddat -> teg -> xodim -> o'quvchi -> guruh; xabarlar so'zma-so'z", async () => {
    const s = await newStudent();
    const gone = await newStudent({ deletedAt: new Date() });
    const ok = { title: "T", dueAt: "2031-04-04" };
    const err = async (body: object) => {
      const r = await create(ceo, body);
      expect(r.status, JSON.stringify(body)).toBe(400);
      return r.body.error as string;
    };
    expect(await err({})).toBe("Sarlavha kerak");
    expect(await err({ dueAt: ok.dueAt, title: "  " })).toBe("Sarlavha kerak");
    expect(await err({ ...ok, title: "x".repeat(201) })).toBe("Sarlavha 200 belgidan oshmasligi kerak");
    expect(await err({ ...ok, note: "n".repeat(2001) })).toBe("Izoh 2000 belgidan oshmasligi kerak");
    expect(await err({ title: "T" })).toBe("Muddat kerak");
    expect(await err({ title: "T", dueAt: "" })).toBe("Muddat kerak");
    expect(await err({ title: "T", dueAt: null })).toBe("Muddat kerak");
    for (const dueAt of ["2031-4-4", "2031-04-04 09:30", "2031-04-04T9:30", "2031-04-04T09:30:15Z", "2031-04-04T09", "04.04.2031", 20310404, {}, "x"]) {
      expect(await err({ title: "T", dueAt }), JSON.stringify(dueAt)).toBe("Muddat formati noto'g'ri (YYYY-MM-DDTHH:MM)");
    }
    expect(await err({ title: "T", dueAt: "2031-02-30" })).toBe("Muddat YYYY-MM-DD ko'rinishida bo'lishi kerak");
    expect(await err({ title: "T", dueAt: "2031-13-01T10:00" })).toBe("Muddat YYYY-MM-DD ko'rinishida bo'lishi kerak");
    expect(await err({ ...ok, tags: "t".repeat(101) })).toBe("Teg 100 belgidan oshmasligi kerak");
    expect(await err({ ...ok, assigneeId: 99_999 })).toBe("Xodim topilmadi");
    expect(await err({ ...ok, assigneeId: "abc" })).toBe("Xodim noto'g'ri");
    expect(await err({ ...ok, assigneeId: 3_000_000_000 })).toBe("Xodim noto'g'ri");
    expect(await err({ ...ok, studentId: 99_999 })).toBe("O'quvchi topilmadi");
    expect(await err({ ...ok, studentId: gone.id })).toBe("O'quvchi topilmadi"); // o'chirilgan o'quvchi
    expect(await err({ ...ok, studentId: -1 })).toBe("O'quvchi noto'g'ri");
    expect(await err({ ...ok, groupId: 99_999 })).toBe("Guruh topilmadi");
    expect(await err({ ...ok, groupId: "x" })).toBe("Guruh noto'g'ri");
    // tartib
    expect(await err({ dueAt: "bad", note: "n".repeat(2001) })).toBe("Sarlavha kerak");
    expect(await err({ title: "T", dueAt: "bad", note: "n".repeat(2001) })).toBe("Izoh 2000 belgidan oshmasligi kerak");
    expect(await err({ title: "T", dueAt: "bad", tags: "t".repeat(101) })).toBe("Muddat formati noto'g'ri (YYYY-MM-DDTHH:MM)");
    expect(await err({ ...ok, tags: "t".repeat(101), assigneeId: 99_999 })).toBe("Teg 100 belgidan oshmasligi kerak");
    expect(await err({ ...ok, assigneeId: 99_999, studentId: 99_999 })).toBe("Xodim topilmadi");
    expect(await err({ ...ok, studentId: 99_999, groupId: 99_999 })).toBe("O'quvchi topilmadi");
    expect(await prisma.reminder.count({ where: { title: "T" } })).toBe(0);
    // to'g'ri variantlar: faqat sana, SS:DD, SS:DD:SS; mock vaqt qismini tekshirmaydi (T25:61 ham o'tadi)
    for (const dueAt of ["2031-04-04", "2031-04-04T09:30", "2031-04-04T09:30:15", "2031-04-04T25:61"]) {
      const r = await create(ceo, { title: "Vaqt", dueAt, studentId: s.id });
      expect([r.status, r.body.dueAt], dueAt).toEqual([200, dueAt]);
    }
  });

  it("userId — joriy foydalanuvchi, done=false (body'dagi userId/done e'tiborsiz)", async () => {
    const u = await as("accountant");
    const r = await create(u.token, { title: "Mening", dueAt: "2031-04-05", userId: 1, done: true, id: 999_999 });
    expect(r.body).toMatchObject({ userId: u.id, done: false });
    expect(r.body.id).not.toBe(999_999);
  });
});

describe("PATCH /api/reminders/:id", () => {
  it("qisman yangilash; done — faqat boolean; havolalarni o'zgartirish/tozalash", async () => {
    const u = await as("manager");
    const s = await newStudent();
    const e = (await create(u.token, { title: "Asl", dueAt: "2031-07-01", note: "n", tags: "A" })).body;
    let r = await patch(u.token, e.id, { done: true });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ...e, done: true });
    r = await patch(u.token, e.id, { title: " Yangi ", note: "", dueAt: "2031-07-02T08:00", tags: "B", assigneeId: 2, studentId: s.id, groupId: 1 });
    expect(r.body).toMatchObject({
      title: "Yangi", note: null, dueAt: "2031-07-02T08:00", tags: "B", done: true,
      assignee: { id: 2 }, student: { id: s.id }, group: { id: 1, name: "KIDS English" }, userId: u.id,
    });
    r = await patch(u.token, e.id, { assigneeId: null, studentId: "", groupId: null, done: false });
    expect(r.body).toMatchObject({ assigneeId: null, assignee: null, studentId: null, student: null, groupId: null, group: null, done: false });
    r = await patch(u.token, e.id, {});
    expect(r.status).toBe(200);
    expect(r.body.title).toBe("Yangi");
  });

  it("404 tekshiruvi validatsiyadan oldin; xabarlar; xato bo'lsa hech narsa o'zgarmaydi", async () => {
    const u = await as("manager");
    for (const id of ["99999", "abc", "0", "-1", "1.5", "99999999999"]) {
      const r = await patch(u.token, id, { title: "" });
      expect([r.status, r.body], id).toEqual([404, { error: "Eslatma topilmadi" }]);
    }
    const e = (await create(u.token, { title: "Saqla", dueAt: "2031-08-01" })).body;
    const err = async (body: object) => {
      const r = await patch(u.token, e.id, body);
      expect(r.status).toBe(400);
      return r.body.error as string;
    };
    expect(await err({ title: "" })).toBe("Sarlavha kerak");
    expect(await err({ note: "n".repeat(2001) })).toBe("Izoh 2000 belgidan oshmasligi kerak");
    expect(await err({ dueAt: "" })).toBe("Muddat kerak");
    expect(await err({ dueAt: "2031-8-1" })).toBe("Muddat formati noto'g'ri (YYYY-MM-DDTHH:MM)");
    expect(await err({ dueAt: "2031-02-31" })).toBe("Muddat YYYY-MM-DD ko'rinishida bo'lishi kerak");
    for (const done of ["true", 1, 0, null, "yes", {}]) expect(await err({ done }), JSON.stringify(done)).toBe("Holat noto'g'ri");
    expect(await err({ tags: "t".repeat(101) })).toBe("Teg 100 belgidan oshmasligi kerak");
    expect(await err({ assigneeId: 99_999 })).toBe("Xodim topilmadi");
    expect(await err({ studentId: 99_999 })).toBe("O'quvchi topilmadi");
    expect(await err({ groupId: 99_999 })).toBe("Guruh topilmadi");
    expect(await err({ title: "Yangi", groupId: 99_999 })).toBe("Guruh topilmadi");
    expect(await prisma.reminder.findUniqueOrThrow({ where: { id: e.id } })).toMatchObject({ title: "Saqla", dueAt: "2031-08-01", done: false });
  });
});

describe("DELETE /api/reminders/:id", () => {
  it("204 (bo'sh tana); qayta o'chirish va yaroqsiz id — 404 'Eslatma topilmadi'", async () => {
    const e = (await create(ceo, { title: "O'chiriladi", dueAt: "2031-09-01" })).body;
    const r = await del(ceo, e.id);
    expect([r.status, r.text]).toEqual([204, ""]);
    for (const id of [String(e.id), "abc", "0", "-3", "99999999999"]) {
      const x = await del(ceo, id);
      expect([x.status, x.body], id).toEqual([404, { error: "Eslatma topilmadi" }]);
    }
  });
});
