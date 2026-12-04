import { beforeAll, describe, expect, it } from "vitest";
import type { Role } from "@prisma/client";
import { prisma } from "../src/db";
import { asRole, bearer, CEO, FREE_TEACHER, http, login, makeUser, resetDb, TEACHER } from "./helpers";

const ROLES: Role[] = ["ceo", "admin", "manager", "accountant", "teacher"];
const FORBIDDEN = { error: "Bu amal uchun ruxsat yo'q" };

let ceoToken: string;
beforeAll(async () => {
  await resetDb();
  ceoToken = await login(CEO.phone);
});

let phoneSeq = 0;
const newPhone = () => String(990_000_000 + ++phoneSeq);
const createAs = (token: string, body: object) => http().post("/api/users").set(bearer(token)).send(body);

describe("GET /api/users", () => {
  it("hamma rollar ro'yxatni ko'ra oladi; id bo'yicha o'sish tartibi, to'liq shakl", async () => {
    for (const role of ROLES) {
      const u = await asRole(role);
      const res = await http().get("/api/users").set(bearer(u.token));
      expect(res.status, role).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    }
    const res = await http().get("/api/users").set(bearer(ceoToken));
    const ids = res.body.map((u: { id: number }) => u.id);
    expect(ids).toEqual([...ids].sort((a: number, b: number) => a - b));
    expect(res.body[0]).toEqual({
      id: 1, uid: "1000001", fullName: "Odilbek Safarov", phone: "915179774", email: null, telegram: null, role: "ceo", dob: null,
      gender: "Male", percent: null, active: true, branchId: 1, branch: { id: 1, name: "YA IELTS Campus" },
    });
    expect(res.body[1]).toMatchObject({ id: 2, uid: "1591260", fullName: "Pardayev Jahongir", phone: "939866676", telegram: "@pardayev", dob: "1995-06-14", percent: 20 });
    expect(JSON.stringify(res.body)).not.toMatch(/password|hash/i);
  });

  it("filtrlar: role, q (ism / formatlangan telefon), branchId", async () => {
    const get = async (qs: string) => (await http().get(`/api/users${qs}`).set(bearer(ceoToken))).body as Array<{ fullName: string; role: string; branchId: number }>;
    expect((await get("?role=ceo")).every((u) => u.role === "ceo")).toBe(true);
    expect((await get("?role=ceo")).map((u) => u.fullName)).toContain("Odilbek Safarov");
    expect((await get("?role=teacher")).length).toBeGreaterThanOrEqual(5);
    expect((await get("?q=jahon")).map((u) => u.fullName)).toEqual(["Pardayev Jahongir"]);
    expect((await get("?q=JAHON")).length).toBe(1);
    expect((await get(`?q=${encodeURIComponent("(93) 986-66")}`)).map((u) => u.fullName)).toEqual(["Pardayev Jahongir"]);
    expect((await get("?branchId=3")).every((u) => u.branchId === 3)).toBe(true);
    expect((await get("?branchId=3")).length).toBeGreaterThan(0);
    expect(await get("?role=hacker")).toEqual([]);
    expect(await get("?branchId=-5")).toEqual([]);
    expect((await get("?branchId=abc")).length).toBeGreaterThan(5); // mock kabi: NaN e'tiborsiz
    expect(await get("?q=%25")).toEqual([]); // % maxsus belgi emas
  });
});

describe("ruxsatlar matritsasi", () => {
  const MATRIX: Record<"create" | "update" | "delete", Role[]> = {
    create: ["ceo", "admin", "manager"],
    update: ["ceo", "admin", "manager"],
    delete: ["ceo", "admin"],
  };

  for (const role of ROLES) {
    it(`${role}: yaratish/o'zgartirish/o'chirish`, async () => {
      const actor = await asRole(role);
      // POST /users (teacher yaratish)
      const c = await createAs(actor.token, { fullName: "Matrix Teacher", phone: newPhone() });
      expect(c.status, `create ${role}`).toBe(MATRIX.create.includes(role) ? 200 : 403);
      if (!MATRIX.create.includes(role)) expect(c.body).toEqual(FORBIDDEN);

      const target = await makeUser("teacher");
      const p = await http().patch(`/api/users/${target.id}`).set(bearer(actor.token)).send({ fullName: "Matrix Changed" });
      expect(p.status, `update ${role}`).toBe(MATRIX.update.includes(role) ? 200 : 403);
      if (!MATRIX.update.includes(role)) expect(p.body).toEqual(FORBIDDEN);

      const d = await http().delete(`/api/users/${target.id}`).set(bearer(actor.token));
      expect(d.status, `delete ${role}`).toBe(MATRIX.delete.includes(role) ? 204 : 403);
      if (MATRIX.delete.includes(role)) expect(d.text).toBe("");
      else expect(d.body).toEqual(FORBIDDEN);
    });
  }

  it("autentifikatsiyasiz — 401", async () => {
    expect((await http().post("/api/users").send({})).status).toBe(401);
    expect((await http().patch("/api/users/1").send({})).status).toBe(401);
    expect((await http().delete("/api/users/1")).status).toBe(401);
  });
});

describe("POST /api/users", () => {
  it("parolsiz: vaqtinchalik parol qaytariladi va u bilan kirish mumkin; uid unikal 7 xonali", async () => {
    const phone = newPhone();
    const res = await createAs(ceoToken, { fullName: "  Temp Teacher ", phone: `+998 ${phone.slice(0, 2)} ${phone.slice(2)}`, email: "t@x.uz", percent: 12.345, dob: "2000-01-02", telegram: "@t", gender: "Male", branchId: 2 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      fullName: "Temp Teacher", phone, email: "t@x.uz", role: "teacher", percent: 12.35, dob: "2000-01-02", telegram: "@t", gender: "Male", active: true,
      branchId: 2, branch: { id: 2, name: "Main Campus" },
    });
    expect(res.body.uid).toMatch(/^\d{7}$/);
    expect(res.body.temporaryPassword).toMatch(/^\d{8}$/);
    expect(res.body.password).toBeUndefined();
    const l = await http().post("/api/auth/login").send({ phone, password: res.body.temporaryPassword });
    expect(l.status).toBe(200);
  });

  it("parol berilsa: temporaryPassword qaytmaydi", async () => {
    const phone = newPhone();
    const res = await createAs(ceoToken, { fullName: "With Pass", phone, password: "secret77", role: "manager" });
    expect(res.status).toBe(200);
    expect(res.body.temporaryPassword).toBeUndefined();
    expect(res.body.role).toBe("manager");
    expect((await http().post("/api/auth/login").send({ phone, password: "secret77" })).status).toBe(200);
  });

  it("id hisoblagichi demo ma'lumotdan keyin davom etadi (to'qnashuv yo'q)", async () => {
    const res = await createAs(ceoToken, { fullName: "Seq Check", phone: newPhone() });
    expect(res.status).toBe(200);
    expect(res.body.id).toBeGreaterThan(6);
  });

  it("validatsiya va xabarlar", async () => {
    const base = { fullName: "Valid Name", phone: newPhone() };
    const bad = async (extra: object, status: number, error: string) => {
      const res = await createAs(ceoToken, { ...base, phone: newPhone(), ...extra });
      expect(res.status, JSON.stringify(extra)).toBe(status);
      expect(res.body).toEqual({ error });
    };
    expect((await createAs(ceoToken, { fullName: "Valid Name", phone: "123" })).body).toEqual({ error: "Telefon raqam 9 ta raqamdan iborat bo'lishi kerak" });
    await bad({ fullName: "A" }, 400, "Ism kamida 2 belgi bo'lishi kerak");
    await bad({ role: "boss" }, 400, "Rol noto'g'ri");
    await bad({ percent: 101 }, 400, "Foiz 0 dan 100 gacha bo'lishi kerak");
    await bad({ branchId: 999 }, 400, "Filial topilmadi");
    await bad({ branchId: "abc" }, 400, "Filial noto'g'ri");
    await bad({ password: "abc" }, 400, "Parol kamida 4 belgi bo'lishi kerak");
    await bad({ email: "nope" }, 400, "Email noto'g'ri");
    await bad({ dob: "2000-13-01" }, 400, "Tug'ilgan sana YYYY-MM-DD ko'rinishida bo'lishi kerak");
    await bad({ gender: "x".repeat(21) }, 400, "Jins 20 belgidan oshmasligi kerak");
  });

  it("telefon takrori -> 409", async () => {
    const res = await createAs(ceoToken, { fullName: "Dup Phone", phone: "93 986 66 76" });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Bunday telefon raqamli xodim allaqachon mavjud" });
  });

  it("imtiyozli rollar: manager/admin CEO/admin yarata olmaydi, CEO yarata oladi", async () => {
    const manager = await asRole("manager");
    const admin = await asRole("admin");
    for (const t of [manager.token, admin.token]) {
      for (const role of ["ceo", "admin"]) {
        const res = await createAs(t, { fullName: "Priv Try", phone: newPhone(), role });
        expect(res.status).toBe(403);
        expect(res.body).toEqual({ error: "CEO/admin rolini faqat CEO yarata oladi" });
      }
    }
    for (const role of ["ceo", "admin", "accountant"]) {
      expect((await createAs(ceoToken, { fullName: "Priv Ok", phone: newPhone(), role })).status, role).toBe(200);
    }
    expect((await createAs(manager.token, { fullName: "Mgr Creates", phone: newPhone(), role: "accountant" })).status).toBe(200);
  });
});

describe("PATCH /api/users/:id", () => {
  it("maydonlarni yangilaydi va to'liq foydalanuvchini qaytaradi", async () => {
    const t = await makeUser("teacher");
    const res = await http().patch(`/api/users/${t.id}`).set(bearer(ceoToken)).send({
      fullName: "Updated Name", telegram: "@u", percent: 33.333, gender: "Female", dob: "1990-05-05", email: "u@u.uz", branchId: 3, role: "accountant",
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: t.id, fullName: "Updated Name", telegram: "@u", percent: 33.33, gender: "Female", dob: "1990-05-05", email: "u@u.uz",
      branchId: 3, branch: { id: 3, name: "West Branch" }, role: "accountant", phone: t.phone,
    });
    const clear = await http().patch(`/api/users/${t.id}`).set(bearer(ceoToken)).send({ percent: "", branchId: null, telegram: "", dob: "" });
    expect(clear.body).toMatchObject({ percent: null, branchId: null, branch: null, telegram: null, dob: null });
  });

  it("telefonni o'zgartirish va takror tekshiruvi", async () => {
    const a = await makeUser("teacher");
    const b = await makeUser("teacher");
    let res = await http().patch(`/api/users/${a.id}`).set(bearer(ceoToken)).send({ phone: b.phone });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Bunday telefon raqam allaqachon mavjud" });
    res = await http().patch(`/api/users/${a.id}`).set(bearer(ceoToken)).send({ phone: a.phone }); // o'zining raqami — xato emas
    expect(res.status).toBe(200);
    res = await http().patch(`/api/users/${a.id}`).set(bearer(ceoToken)).send({ phone: "12" });
    expect(res.body).toEqual({ error: "Telefon raqam 9 ta raqamdan iborat bo'lishi kerak" });
  });

  it("topilmadi / noto'g'ri id -> 404", async () => {
    for (const id of ["99999", "abc", "0", "99999999999999"]) {
      const res = await http().patch(`/api/users/${id}`).set(bearer(ceoToken)).send({ fullName: "Abc" });
      expect(res.status, id).toBe(404);
      expect(res.body).toEqual({ error: "Foydalanuvchi topilmadi" });
    }
  });

  it("validatsiya: holat, rol, parol", async () => {
    const t = await makeUser("teacher");
    const patch = (b: object) => http().patch(`/api/users/${t.id}`).set(bearer(ceoToken)).send(b);
    expect((await patch({ active: "yes" })).body).toEqual({ error: "Holat noto'g'ri" });
    expect((await patch({ role: "king" })).body).toEqual({ error: "Rol noto'g'ri" });
    expect((await patch({ password: "abc" })).body).toEqual({ error: "Parol kamida 4 belgi bo'lishi kerak" });
    expect((await patch({ percent: 500 })).body).toEqual({ error: "Foiz 0 dan 100 gacha bo'lishi kerak" });
    expect((await patch({ branchId: 12345 })).body).toEqual({ error: "Filial topilmadi" });
  });

  it("parolni almashtirish: yangi parol ishlaydi, eskisi yo'q, boshqaning eski sessiyalari bekor bo'ladi", async () => {
    const t = await makeUser("manager", { password: "firstpass" });
    const l = await http().post("/api/auth/login").send({ phone: t.phone, password: "firstpass" });
    const res = await http().patch(`/api/users/${t.id}`).set(bearer(ceoToken)).send({ password: "resetpass" });
    expect(res.status).toBe(200);
    expect(res.body.password).toBeUndefined();
    expect((await http().post("/api/auth/login").send({ phone: t.phone, password: "firstpass" })).status).toBe(401);
    expect((await http().post("/api/auth/login").send({ phone: t.phone, password: "resetpass" })).status).toBe(200);
    expect((await http().get("/api/auth/me").set(bearer(l.body.token))).status).toBe(401);
  });

  it("faolsizlantirish: kira olmaydi, tokeni va refreshi ishlamaydi; qayta faollashtirish mumkin", async () => {
    const t = await makeUser("accountant");
    const l = await http().post("/api/auth/login").send({ phone: t.phone, password: t.password });
    const off = await http().patch(`/api/users/${t.id}`).set(bearer(ceoToken)).send({ active: false });
    expect(off.body.active).toBe(false);
    expect((await http().get("/api/auth/me").set(bearer(l.body.token))).status).toBe(401);
    expect((await http().post("/api/auth/login").send({ phone: t.phone, password: t.password })).status).toBe(401);
    const on = await http().patch(`/api/users/${t.id}`).set(bearer(ceoToken)).send({ active: true });
    expect(on.body.active).toBe(true);
    expect((await http().post("/api/auth/login").send({ phone: t.phone, password: t.password })).status).toBe(200);
  });

  it("CEO/admin hisoblarini faqat CEO o'zgartira oladi", async () => {
    const manager = await asRole("manager");
    const admin = await asRole("admin");
    const otherAdmin = await makeUser("admin");
    for (const target of [1, admin.id, otherAdmin.id]) {
      const res = await http().patch(`/api/users/${target}`).set(bearer(manager.token)).send({ fullName: "Hacked Name" });
      expect(res.status, String(target)).toBe(403);
      expect(res.body).toEqual({ error: "CEO/admin ma'lumotlarini faqat CEO o'zgartira oladi" });
    }
    // admin boshqa adminni ham o'zgartira olmaydi, lekin o'zini mumkin
    expect((await http().patch(`/api/users/${otherAdmin.id}`).set(bearer(admin.token)).send({ fullName: "Hacked Name" })).status).toBe(403);
    expect((await http().patch(`/api/users/${admin.id}`).set(bearer(admin.token)).send({ fullName: "Self Edited" })).status).toBe(200);
    expect((await http().patch(`/api/users/${otherAdmin.id}`).set(bearer(ceoToken)).send({ fullName: "Ceo Edited" })).status).toBe(200);
  });

  it("rol o'zgartirish qoidalari", async () => {
    const manager = await asRole("manager");
    const t = await makeUser("teacher");
    let res = await http().patch(`/api/users/${manager.id}`).set(bearer(manager.token)).send({ role: "ceo" });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "O'z rolingizni o'zgartira olmaysiz" });
    res = await http().patch(`/api/users/${t.id}`).set(bearer(manager.token)).send({ role: "admin" });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "CEO/admin rolini faqat CEO bera oladi" });
    res = await http().patch(`/api/users/${t.id}`).set(bearer(manager.token)).send({ role: "accountant" });
    expect(res.status).toBe(200);
    expect(res.body.role).toBe("accountant");
    // o'z rolini o'zgartirmasdan yuborish (bir xil qiymat) xato emas
    expect((await http().patch(`/api/users/${manager.id}`).set(bearer(manager.token)).send({ role: "manager", fullName: "Same Role" })).status).toBe(200);
  });

  it("o'zini faolsizlantira olmaydi", async () => {
    const manager = await asRole("manager");
    const res = await http().patch(`/api/users/${manager.id}`).set(bearer(manager.token)).send({ active: false });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "O'zingizni faolsizlantira olmaysiz" });
  });
});

describe("oxirgi faol CEO himoyasi", () => {
  it("CEO o'zini o'zgartira/o'chira/faolsizlantira olmaydi", async () => {
    let res = await http().patch("/api/users/1").set(bearer(ceoToken)).send({ role: "admin" });
    expect(res.body).toEqual({ error: "O'z rolingizni o'zgartira olmaysiz" });
    res = await http().patch("/api/users/1").set(bearer(ceoToken)).send({ active: false });
    expect(res.body).toEqual({ error: "O'zingizni faolsizlantira olmaysiz" });
    res = await http().delete("/api/users/1").set(bearer(ceoToken));
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "O'zingizni o'chira olmaysiz" });
  });

  it("ikki CEO bir vaqtda bir-birini tushirsa, kamida bittasi faol CEO bo'lib qoladi", async () => {
    const a = await makeUser("ceo");
    const b = await makeUser("ceo");
    const ta = await login(a.phone);
    const tb = await login(b.phone);
    // Boshqa barcha CEO'larni faolsizlantiramiz: faqat a va b qoladi
    await prisma.user.updateMany({ where: { role: "ceo", id: { notIn: [a.id, b.id] } }, data: { active: false } });
    const [r1, r2] = await Promise.all([
      http().patch(`/api/users/${b.id}`).set(bearer(ta)).send({ active: false }),
      http().patch(`/api/users/${a.id}`).set(bearer(tb)).send({ active: false }),
    ]);
    const activeCeos = await prisma.user.count({ where: { role: "ceo", active: true } });
    expect(activeCeos).toBeGreaterThanOrEqual(1);
    expect([r1.status, r2.status].filter((s) => s === 200).length).toBeLessThanOrEqual(1);
    await prisma.user.updateMany({ where: { role: "ceo" }, data: { active: true } });
  });
});

describe("DELETE /api/users/:id", () => {
  it("204, keyin yo'q; topilmadi -> 404", async () => {
    const t = await makeUser("teacher");
    const res = await http().delete(`/api/users/${t.id}`).set(bearer(ceoToken));
    expect(res.status).toBe(204);
    expect(res.text).toBe("");
    expect(await prisma.user.findUnique({ where: { id: t.id } })).toBeNull();
    const again = await http().delete(`/api/users/${t.id}`).set(bearer(ceoToken));
    expect(again.status).toBe(404);
    expect(again.body).toEqual({ error: "Foydalanuvchi topilmadi" });
  });

  it("guruhi bor o'qituvchini o'chirib bo'lmaydi (409)", async () => {
    const teacher = await prisma.user.findUniqueOrThrow({ where: { phone: TEACHER.phone } });
    const res = await http().delete(`/api/users/${teacher.id}`).set(bearer(ceoToken));
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Bu o'qituvchining guruhlari bor. Avval guruhlarni boshqa o'qituvchiga o'tkazing." });
    expect(await prisma.user.findUnique({ where: { id: teacher.id } })).not.toBeNull();
    // guruhsiz o'qituvchi o'chadi
    const free = await prisma.user.findUniqueOrThrow({ where: { phone: FREE_TEACHER.phone } });
    expect((await http().delete(`/api/users/${free.id}`).set(bearer(ceoToken))).status).toBe(204);
  });

  it("CEO/admin'ni faqat CEO o'chira oladi; o'zini o'chira olmaydi", async () => {
    const admin = await asRole("admin");
    const otherAdmin = await makeUser("admin");
    let res = await http().delete(`/api/users/${otherAdmin.id}`).set(bearer(admin.token));
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "CEO/admin foydalanuvchini faqat CEO o'chira oladi" });
    res = await http().delete(`/api/users/${admin.id}`).set(bearer(admin.token));
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "O'zingizni o'chira olmaysiz" });
    expect((await http().delete(`/api/users/${otherAdmin.id}`).set(bearer(ceoToken))).status).toBe(204);
  });

  it("bog'liq yozuvlar: eslatma/bildirishnoma o'chadi, tayinlangan eslatma egasiz qoladi, to'lov muallifi NULL, refresh tokenlar o'chadi", async () => {
    const u = await makeUser("manager");
    const owner = await prisma.reminder.create({ data: { title: "Own", dueAt: "2026-12-31T10:00", userId: u.id } });
    const assigned = await prisma.reminder.create({ data: { title: "Assigned", dueAt: "2026-12-31T10:00", userId: 1, assigneeId: u.id } });
    const personal = await prisma.notification.create({ data: { text: "personal", userId: u.id } });
    const broadcast = await prisma.notification.findFirstOrThrow({ where: { userId: null } });
    await prisma.notificationRead.create({ data: { notificationId: broadcast.id, userId: u.id } });
    const student = await prisma.student.findFirstOrThrow();
    const pay = await prisma.payment.create({ data: { studentId: student.id, amount: 1000n, date: new Date("2026-01-01T00:00:00Z"), createdById: u.id } });
    await login(u.phone);

    expect((await http().delete(`/api/users/${u.id}`).set(bearer(ceoToken))).status).toBe(204);

    expect(await prisma.reminder.findUnique({ where: { id: owner.id } })).toBeNull();
    expect((await prisma.reminder.findUniqueOrThrow({ where: { id: assigned.id } })).assigneeId).toBeNull();
    expect(await prisma.notification.findUnique({ where: { id: personal.id } })).toBeNull();
    expect(await prisma.notification.findUnique({ where: { id: broadcast.id } })).not.toBeNull();
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: pay.id } })).createdById).toBeNull();
    expect(await prisma.refreshToken.count({ where: { userId: u.id } })).toBe(0);
    await prisma.payment.delete({ where: { id: pay.id } });
  });
});
