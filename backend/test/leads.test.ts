import { beforeAll, describe, expect, it } from "vitest";
import type { Role } from "@prisma/client";
import { prisma } from "../src/db";
import { dayDate } from "../src/lib/dates";
import { asRole, bearer, CEO, http, login, resetDb } from "./helpers";

const ROLES: Role[] = ["ceo", "admin", "manager", "accountant", "teacher"];
const MANAGE: Role[] = ["ceo", "admin", "manager"];
const FORBIDDEN = { error: "Bu amal uchun ruxsat yo'q" };

const LEAD_KEYS = ["branch", "branchId", "comment", "course", "courseId", "createdAt", "id", "name", "phone", "source", "status"];
const STUDENT_KEYS = ["balance", "branch", "branchId", "comment", "active", "createdAt", "dob", "fullName", "gender", "groups", "id", "phone", "phone2"].sort();

let ceo: string;
const tokens = {} as Record<Role, string>;

beforeAll(async () => {
  await resetDb();
  ceo = await login(CEO.phone);
  for (const role of ROLES) tokens[role] = (await asRole(role)).token;
});

let counter = 0;
const nextPhone = () => String(940_000_000 + ++counter);
const get = (url: string, token = ceo) => http().get(url).set(bearer(token));
const post = (url: string, body: object, token = ceo) => http().post(url).set(bearer(token)).send(body);
const ids = (body: Array<{ id: number }>) => body.map((l) => l.id);
const newLead = async (b: Record<string, unknown> = {}) => {
  const res = await post("/api/leads", { name: `Lead Test ${++counter}`, phone: nextPhone(), ...b });
  expect(res.status).toBe(200);
  return res.body as { id: number; name: string; phone: string; status: string };
};
const convert = (id: number | string, body: object = {}, token = ceo) => post(`/api/leads/${id}/convert`, body, token);
const mkRoom = (capacity: number) => prisma.room.create({ data: { name: `L-xona ${++counter}`, capacity, branchId: 1 } });
const mkGroup = (roomId: number | null = null) =>
  prisma.group.create({
    data: { name: `L-guruh ${++counter}`, startDate: dayDate("2026-01-01"), endDate: dayDate("2026-12-31"), courseId: 1, teacherId: 2, branchId: 1, roomId },
  });

describe("GET /api/leads", () => {
  it("id KAMAYISH tartibida; kurs/filial havolalari; kalitlar mock'dagidek", async () => {
    const res = await get("/api/leads");
    expect(res.status).toBe(200);
    expect(ids(res.body)).toEqual([4, 3, 2, 1]);
    for (const l of res.body) {
      expect(Object.keys(l).sort()).toEqual(LEAD_KEYS);
      expect(new Date(l.createdAt).toISOString()).toBe(l.createdAt);
    }
    expect(res.body[0]).toEqual({
      id: 4, name: "Aziza Karimova", phone: "909990011", source: "Website", status: "new", comment: null,
      courseId: 3, course: { id: 3, name: "Korean" }, branchId: null, branch: null, createdAt: expect.any(String),
    });
    expect(res.body[3]).toMatchObject({ id: 1, name: "Sardor Aliyev", phone: "901112233", source: "Instagram", course: { id: 2, name: "IELTS" } });
  });

  it("filtrlar: status, q (ism / formatlangan telefon), birikma; yaroqsiz status bo'sh", async () => {
    expect(ids((await get("/api/leads?status=new")).body)).toEqual([4, 1]);
    expect(ids((await get("/api/leads?status=trial")).body)).toEqual([3]);
    expect(ids((await get("/api/leads?status=converted")).body)).toEqual([]);
    expect(ids((await get("/api/leads?status=nope")).body)).toEqual([]);
    expect(ids((await get("/api/leads?q=madina")).body)).toEqual([2]);
    expect(ids((await get("/api/leads?q=%20ALIYEV%20")).body)).toEqual([1]);
    expect(ids((await get(`/api/leads?q=${encodeURIComponent("(93) 555")}`)).body)).toEqual([2]);
    expect(ids((await get("/api/leads?q=977778899")).body)).toEqual([3]);
    expect(ids((await get("/api/leads?q=zzz")).body)).toEqual([]);
    expect(ids((await get("/api/leads?status=new&q=karimova")).body)).toEqual([4]);
    expect(ids((await get("/api/leads?status=contacted&q=karimova")).body)).toEqual([]);
  });

  it("faqat ceo/admin/manager; boshqalar 403; tokensiz 401", async () => {
    for (const role of ROLES) {
      const res = await get("/api/leads", tokens[role]);
      expect(res.status, role).toBe(MANAGE.includes(role) ? 200 : 403);
      if (!MANAGE.includes(role)) expect(res.body).toEqual(FORBIDDEN);
    }
    expect((await http().get("/api/leads")).status).toBe(401);
  });
});

describe("POST /api/leads", () => {
  it("standart qiymatlar: status new, telefon yo'q -> '—', filial = yaratuvchi filiali", async () => {
    const res = await post("/api/leads", { name: "  Yangi Lead  " });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: 5, name: "Yangi Lead", phone: "—", source: null, status: "new", comment: null, courseId: null, course: null,
      branchId: 1, branch: { id: 1, name: "YA IELTS Campus" }, createdAt: expect.any(String),
    });
    expect(Object.keys(res.body).sort()).toEqual(LEAD_KEYS);
    expect((await post("/api/leads", { name: "No Branch" }, tokens.manager)).body).toMatchObject({ branchId: null, branch: null });
  });

  it("barcha maydonlar; telefon normallashadi (9 raqamdan farqli uzunlik ham tekshirilmaydi — mock kabi)", async () => {
    const res = await post("/api/leads", {
      name: "Full Lead", phone: "+998 (90) 000-11-22", source: " Telegram ", status: "trial", comment: " izoh ", courseId: 2, branchId: 3,
    });
    expect(res.body).toMatchObject({
      name: "Full Lead", phone: "900001122", source: "Telegram", status: "trial", comment: "izoh", courseId: 2, course: { id: 2, name: "IELTS" },
      branchId: 3, branch: { id: 3, name: "West Branch" },
    });
    expect((await post("/api/leads", { name: "Short Phone", phone: "12345" })).body.phone).toBe("12345");
    expect((await post("/api/leads", { name: "Letters Phone", phone: "abc" })).body.phone).toBe("—");
  });

  it("validatsiya xabarlari", async () => {
    const err = async (b: object, message: string) => {
      const r = await post("/api/leads", b);
      expect(r.status, JSON.stringify(b)).toBe(400);
      expect(r.body, JSON.stringify(b)).toEqual({ error: message });
    };
    await err({}, "Ism kamida 2 belgi bo'lishi kerak");
    await err({ name: "A" }, "Ism kamida 2 belgi bo'lishi kerak");
    await err({ name: "x".repeat(81) }, "Ism 80 belgidan oshmasligi kerak");
    await err({ name: "Valid", source: "x".repeat(61) }, "Manba 60 belgidan oshmasligi kerak");
    await err({ name: "Valid", status: "nope" }, "Holat noto'g'ri");
    await err({ name: "Valid", comment: "x".repeat(5001) }, "Izoh 5000 belgidan oshmasligi kerak");
    await err({ name: "Valid", courseId: 999 }, "Kurs topilmadi");
    await err({ name: "Valid", courseId: "x" }, "Kurs noto'g'ri");
    await err({ name: "Valid", branchId: 999 }, "Filial topilmadi");
    await err({ name: "Valid", branchId: "x" }, "Filial noto'g'ri");
    expect(await prisma.lead.count({ where: { name: "Valid" } })).toBe(0);
  });
});

describe("PATCH /api/leads/:id", () => {
  it("qisman yangilash; bo'sh telefon '—'; courseId/branchId tozalanadi; javob to'liq lead", async () => {
    const l = await newLead({ source: "Instagram", courseId: 1, comment: "eski" });
    let res = await http().patch(`/api/leads/${l.id}`).set(bearer(ceo)).send({ status: "contacted", name: "Renamed Lead", comment: "" });
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(LEAD_KEYS);
    expect(res.body).toMatchObject({ id: l.id, name: "Renamed Lead", status: "contacted", comment: null, source: "Instagram", phone: l.phone, courseId: 1 });
    res = await http().patch(`/api/leads/${l.id}`).set(bearer(ceo)).send({ phone: "", source: "", courseId: null, branchId: 2 });
    expect(res.body).toMatchObject({ phone: "—", source: null, courseId: null, course: null, branchId: 2, branch: { id: 2, name: "Main Campus" } });
    res = await http().patch(`/api/leads/${l.id}`).set(bearer(ceo)).send({ phone: "+998 91 123 45 67", courseId: 4 });
    expect(res.body).toMatchObject({ phone: "911234567", course: { id: 4, name: "SAT" } });
  });

  it("validatsiya va 404", async () => {
    const l = await newLead();
    const patch = (b: object, id: number | string = l.id) => http().patch(`/api/leads/${id}`).set(bearer(ceo)).send(b);
    expect((await patch({ name: "A" })).body).toEqual({ error: "Ism kamida 2 belgi bo'lishi kerak" });
    expect((await patch({ status: "bad" })).body).toEqual({ error: "Holat noto'g'ri" });
    expect((await patch({ courseId: 999 })).body).toEqual({ error: "Kurs topilmadi" });
    expect((await patch({ branchId: 999 })).body).toEqual({ error: "Filial topilmadi" });
    expect((await patch({ source: "x".repeat(61) })).body).toEqual({ error: "Manba 60 belgidan oshmasligi kerak" });
    const nf = await patch({ name: "Zzz" }, 99999);
    expect(nf.status).toBe(404);
    expect(nf.body).toEqual({ error: "Lead topilmadi" });
    expect((await patch({}, "abc")).status).toBe(404);
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: l.id } })).name).toBe(l.name);
  });
});

describe("DELETE /api/leads/:id", () => {
  it("204; takroran 404", async () => {
    const l = await newLead();
    const res = await http().delete(`/api/leads/${l.id}`).set(bearer(ceo));
    expect(res.status).toBe(204);
    expect(res.text).toBe("");
    expect(await prisma.lead.findUnique({ where: { id: l.id } })).toBeNull();
    const again = await http().delete(`/api/leads/${l.id}`).set(bearer(ceo));
    expect(again.status).toBe(404);
    expect(again.body).toEqual({ error: "Lead topilmadi" });
    for (const id of ["abc", "0", "99999999999"]) expect((await http().delete(`/api/leads/${id}`).set(bearer(ceo))).status, id).toBe(404);
  });
});

describe("POST /api/leads/:id/convert", () => {
  it("o'quvchi yaratadi (guruhsiz): ism, telefon, izoh, filial lead'dan; balans 0; lead -> converted; javob ApiStudent", async () => {
    const l = await newLead({ comment: "Ota-onasi qo'ng'iroq qildi", branchId: 2 });
    const before = await prisma.student.count();
    const res = await convert(l.id);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(STUDENT_KEYS);
    expect(res.body).toEqual({
      id: expect.any(Number), fullName: l.name, phone: l.phone, phone2: null, dob: null, gender: null, comment: "Ota-onasi qo'ng'iroq qildi",
      balance: 0, active: true, branchId: 2, branch: { id: 2, name: "Main Campus" }, createdAt: expect.any(String), groups: [],
    });
    expect(await prisma.student.count()).toBe(before + 1);
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: l.id } })).status).toBe("converted");
    // o'quvchi ro'yxatda ko'rinadi
    expect(ids((await get("/api/students")).body)).toContain(res.body.id);
    // lead ro'yxatida converted holatida
    expect((await get("/api/leads?status=converted")).body.map((x: { id: number }) => x.id)).toContain(l.id);
  });

  it("allaqachon aylantirilgan lead 409 (guruh tekshiruvidan oldin); lead 404", async () => {
    const l = await newLead();
    expect((await convert(l.id)).status).toBe(200);
    let res = await convert(l.id);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Bu lead allaqachon o'quvchiga aylantirilgan" });
    res = await convert(l.id, { groupId: 99999 });
    expect(res.status).toBe(409);
    // PATCH orqali converted qo'yilgan lead ham
    const l2 = await newLead();
    await http().patch(`/api/leads/${l2.id}`).set(bearer(ceo)).send({ status: "converted" });
    expect((await convert(l2.id)).status).toBe(409);
    for (const id of ["99999", "abc", "0"]) {
      res = await convert(id);
      expect(res.status, id).toBe(404);
      expect(res.body, id).toEqual({ error: "Lead topilmadi" });
    }
  });

  it("groupId bilan: bitta tranzaksiyada o'quvchi yaratiladi va guruhga yoziladi", async () => {
    const l = await newLead();
    const res = await convert(l.id, { groupId: "6" });
    expect(res.status).toBe(200);
    expect(res.body.groups).toHaveLength(1);
    expect(res.body.groups[0]).toMatchObject({ groupId: 6, name: "Speaking Club" });
    const group = await get("/api/groups/6");
    expect(group.body.students.map((s: { id: number }) => s.id)).toContain(res.body.id);
    expect(group.body.studentCount).toBe(3);
  });

  it("guruh topilmadi (yo'q / yaroqsiz) -> 404 va hech narsa o'zgarmaydi", async () => {
    const l = await newLead();
    const before = await prisma.student.count();
    for (const groupId of [99999, "abc", 0, 99999999999]) {
      const res = await convert(l.id, { groupId });
      expect(res.status, String(groupId)).toBe(404);
      expect(res.body, String(groupId)).toEqual({ error: "Guruh topilmadi" });
    }
    expect(await prisma.student.count()).toBe(before);
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: l.id } })).status).toBe("new");
    // bo'sh groupId — guruhsiz
    expect((await convert(l.id, { groupId: "" })).status).toBe(200);
  });

  it("xona to'lgan: 409; o'quvchi yaratilmaydi, lead holati o'zgarmaydi (hammasi bitta tranzaksiya)", async () => {
    const room = await mkRoom(1);
    const g = await mkGroup(room.id);
    const first = await newLead();
    expect((await convert(first.id, { groupId: g.id })).status).toBe(200);
    const second = await newLead();
    const before = await prisma.student.count();
    const res = await convert(second.id, { groupId: g.id });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Xona sig'imi to'lgan" });
    expect(await prisma.student.count()).toBe(before);
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: second.id } })).status).toBe("new");
    expect(await prisma.student.count({ where: { phone: second.phone } })).toBe(0);
    // joy bo'shagach — o'tadi
    const [enr] = await prisma.enrollment.findMany({ where: { groupId: g.id } });
    await prisma.enrollment.update({ where: { id: enr.id }, data: { active: false, leftAt: new Date() } });
    expect((await convert(second.id, { groupId: g.id })).status).toBe(200);
  });

  it("telefonsiz / noto'g'ri uzunlikdagi telefon o'quvchiga o'tmaydi (phone = '')", async () => {
    const noPhone = await newLead({ phone: undefined });
    expect(noPhone.phone).toBe("—");
    expect((await convert(noPhone.id)).body.phone).toBe("");
    const long = await newLead({ phone: "9012345678" }); // 10 raqam
    expect(long.phone).toBe("9012345678");
    expect((await convert(long.id)).body.phone).toBe("");
    // bo'sh telefonli ikkita lead bir xil ismda bo'lsa ham ikki alohida o'quvchi (dublikat tekshiruvi telefon bo'yicha)
    const a = await newLead({ name: "Same Blank", phone: undefined });
    const b = await newLead({ name: "Same Blank", phone: undefined });
    const sa = (await convert(a.id)).body.id;
    const sb = (await convert(b.id)).body.id;
    expect(sa).not.toBe(sb);
  });

  it("shu ism+telefonli o'quvchi bor bo'lsa — yangisi yaratilmaydi (katta-kichik harfga e'tiborsiz); guruhga yoziladi", async () => {
    // seed: Sobirov Amir, 901112233 (id 20, General English — 4-guruh); 6-guruhda yo'q
    const l = await newLead({ name: "SOBIROV amir", phone: "90 111 22 33" });
    const before = await prisma.student.count();
    const res = await convert(l.id, { groupId: 6 });
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(20);
    expect(res.body.fullName).toBe("Sobirov Amir"); // mavjud o'quvchi o'zgarmaydi
    expect(res.body.groups.map((g: { groupId: number }) => g.groupId)).toEqual([4, 6]);
    expect(await prisma.student.count()).toBe(before);
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: l.id } })).status).toBe("converted");
    // bir xil telefon, boshqa ism — yangi o'quvchi (seed lead #1 "Sardor Aliyev", 901112233)
    const other = await convert(1);
    expect(other.status).toBe(200);
    expect(other.body.id).not.toBe(20);
    expect(other.body.fullName).toBe("Sardor Aliyev");
  });

  it("mavjud o'quvchi guruhdan chiqib ketgan bo'lsa — qayta faollashadi (joinedAt yangilanadi, a'zolik soni o'zgarmaydi)", async () => {
    const g = await mkGroup();
    const st = await prisma.student.create({ data: { fullName: "Returning Student", phone: "941000001" } });
    await prisma.enrollment.create({ data: { studentId: st.id, groupId: g.id, active: false, leftAt: new Date(), joinedAt: new Date("2026-01-05T00:00:00Z") } });
    const l = await newLead({ name: "Returning Student", phone: "941000001" });
    const res = await convert(l.id, { groupId: g.id });
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(st.id);
    expect(new Date(res.body.groups[0].joinedAt).getTime()).toBeGreaterThan(new Date("2026-06-01T00:00:00Z").getTime());
    const rows = await prisma.enrollment.findMany({ where: { studentId: st.id, groupId: g.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ active: true, leftAt: null });
  });

  it("o'chirilgan (soft-delete) o'quvchi qayta ishlatilmaydi — yangi o'quvchi yaratiladi", async () => {
    const st = await prisma.student.create({ data: { fullName: "Deleted Twin", phone: "941000002", deletedAt: new Date(), active: false } });
    const l = await newLead({ name: "Deleted Twin", phone: "941000002" });
    const res = await convert(l.id);
    expect(res.status).toBe(200);
    expect(res.body.id).not.toBe(st.id);
    expect(res.body.fullName).toBe("Deleted Twin");
  });

  it("bir vaqtdagi ikki convert: bittasi o'tadi, ikkinchisi 409; faqat bitta o'quvchi", async () => {
    const l = await newLead();
    const results = await Promise.all([convert(l.id), convert(l.id), convert(l.id)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    expect(await prisma.student.count({ where: { phone: l.phone, deletedAt: null } })).toBe(1);
  });
});

describe("rol matritsasi", () => {
  it("POST/PATCH/DELETE/convert — faqat ceo/admin/manager; accountant/teacher 403; tokensiz 401", async () => {
    for (const role of ROLES) {
      const t = tokens[role];
      const can = MANAGE.includes(role);
      const create = await post("/api/leads", { name: `RP ${role}` }, t);
      expect(create.status, `create ${role}`).toBe(can ? 200 : 403);
      if (!can) expect(create.body).toEqual(FORBIDDEN);
      const target = await newLead();
      expect((await http().patch(`/api/leads/${target.id}`).set(bearer(t)).send({ source: "X" })).status, `patch ${role}`).toBe(can ? 200 : 403);
      expect((await convert(target.id, {}, t)).status, `convert ${role}`).toBe(can ? 200 : 403);
      const del = await http().delete(`/api/leads/${target.id}`).set(bearer(t));
      expect(del.status, `delete ${role}`).toBe(can ? 204 : 403);
    }
    expect((await http().post("/api/leads").send({ name: "x" })).status).toBe(401);
    expect((await http().patch("/api/leads/1").send({})).status).toBe(401);
    expect((await http().delete("/api/leads/1")).status).toBe(401);
    expect((await http().post("/api/leads/1/convert").send({})).status).toBe(401);
  });
});
