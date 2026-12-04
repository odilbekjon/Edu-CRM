import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { hashToken } from "../src/lib/tokens";
import { app, asRole, bearer, CEO, cookieOf, expiredToken, http, login, makeUser, resetDb, TEACHER } from "./helpers";

beforeAll(resetDb);

const EXPIRED = "Sessiya muddati tugadi. Qaytadan kiring.";

describe("POST /api/auth/login", () => {
  it("to'g'ri ma'lumot: token + foydalanuvchi, refresh cookie (httpOnly) o'rnatiladi", async () => {
    const res = await http().post("/api/auth/login").send(CEO);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(["token", "user"]);
    expect(res.body.user).toEqual({
      id: 1, uid: "1000001", fullName: "Odilbek Safarov", phone: "915179774", email: null, telegram: null, role: "ceo", dob: null,
      gender: "Male", percent: null, active: true, branchId: 1, branch: { id: 1, name: "YA IELTS Campus" },
    });
    expect(JSON.stringify(res.body)).not.toMatch(/password|hash|tokenVersion/i);
    const cookie = (res.headers["set-cookie"] as unknown as string[])[0];
    expect(cookie).toMatch(/^crm_refresh=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Path=\/api\/auth/);
    expect(res.headers["cache-control"]).toBe("no-store");
  });

  it("telefon har qanday formatda qabul qilinadi (+998, bo'shliq, qavs)", async () => {
    for (const phone of ["+998 91 517 97 74", "(91) 517-97-74", "998915179774", 915179774]) {
      const res = await http().post("/api/auth/login").send({ phone, password: "1111" });
      expect(res.status, String(phone)).toBe(200);
    }
  });

  it("demo o'qituvchi (93 986 66 76 / 1111) kira oladi", async () => {
    const res = await http().post("/api/auth/login").send({ phone: "93 986 66 76", password: "1111" });
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe("teacher");
    expect(res.body.user.fullName).toBe("Pardayev Jahongir");
  });

  it("validatsiya: telefon / parol kiritilmagan", async () => {
    let res = await http().post("/api/auth/login").send({ password: "1111" });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Telefon raqam kiritilmagan" });
    res = await http().post("/api/auth/login").send({ phone: "915179774" });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Parol kiritilmagan" });
    res = await http().post("/api/auth/login").send({});
    expect(res.body).toEqual({ error: "Telefon raqam kiritilmagan" });
  });

  it("noto'g'ri parol / mavjud bo'lmagan telefon — bir xil 401 xabari", async () => {
    const bad = { error: "Telefon raqam yoki parol noto'g'ri" };
    let res = await http().post("/api/auth/login").send({ phone: CEO.phone, password: "wrong" });
    expect(res.status).toBe(401);
    expect(res.body).toEqual(bad);
    res = await http().post("/api/auth/login").send({ phone: "900000000", password: "1111" });
    expect(res.status).toBe(401);
    expect(res.body).toEqual(bad);
    // mock kabi: raqam ko'rinishidagi parol String()'ga o'giriladi
    res = await http().post("/api/auth/login").send({ phone: CEO.phone, password: 1111 });
    expect(res.status).toBe(200);
  });

  it("faol bo'lmagan foydalanuvchi kira olmaydi", async () => {
    const u = await makeUser("manager", { active: false });
    const res = await http().post("/api/auth/login").send({ phone: u.phone, password: u.password });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Telefon raqam yoki parol noto'g'ri" });
  });

  it("returnRefreshToken: true — refresh token javob tanasida ham qaytadi", async () => {
    const res = await http().post("/api/auth/login").send({ ...CEO, returnRefreshToken: true });
    expect(typeof res.body.refreshToken).toBe("string");
    expect(res.body.refreshToken.length).toBeGreaterThan(40);
  });

  it("refresh token bazada faqat xesh sifatida saqlanadi", async () => {
    const res = await http().post("/api/auth/login").send({ ...CEO, returnRefreshToken: true });
    const row = await prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(res.body.refreshToken) } });
    expect(row).not.toBeNull();
    expect(await prisma.refreshToken.findFirst({ where: { tokenHash: res.body.refreshToken } })).toBeNull();
  });
});

describe("autentifikatsiya darvozasi", () => {
  it("token yo'q -> 401", async () => {
    const res = await http().get("/api/auth/me");
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Avtorizatsiya talab qilinadi" });
  });

  it("yaroqsiz token -> 401 (Avtorizatsiya talab qilinadi)", async () => {
    const res = await http().get("/api/auth/me").set(bearer("garbage.token.value"));
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Avtorizatsiya talab qilinadi" });
  });

  it("muddati tugagan token -> 401 (Sessiya muddati tugadi)", async () => {
    const res = await http().get("/api/auth/me").set(bearer(expiredToken(1)));
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: EXPIRED });
  });

  it("faolsizlantirilgan foydalanuvchining tokeni darhol ishlamaydi", async () => {
    const u = await makeUser("manager");
    const token = await login(u.phone);
    expect((await http().get("/api/auth/me").set(bearer(token))).status).toBe(200);
    await prisma.user.update({ where: { id: u.id }, data: { active: false } });
    expect((await http().get("/api/auth/me").set(bearer(token))).status).toBe(401);
  });

  it("tokenVersion o'zgarsa eski tokenlar bekor bo'ladi", async () => {
    const u = await makeUser("manager");
    const token = await login(u.phone);
    await prisma.user.update({ where: { id: u.id }, data: { tokenVersion: { increment: 1 } } });
    expect((await http().get("/api/auth/me").set(bearer(token))).status).toBe(401);
  });

  it("ochiq yo'llar tokensiz ishlaydi, boshqalari 401 beradi (404 dan oldin emas, mock kabi)", async () => {
    expect((await http().post("/api/auth/logout").send({})).status).toBe(200);
    expect((await http().get("/api/users")).status).toBe(401);
    expect((await http().get("/api/branches")).status).toBe(401);
  });
});

describe("refresh + logout", () => {
  it("cookie bilan yangilash: yangi access token + cookie aylanadi (rotatsiya)", async () => {
    const lr = await http().post("/api/auth/login").send(CEO);
    const cookie1 = cookieOf(lr);
    const rr = await http().post("/api/auth/refresh").set("Cookie", cookie1).send({});
    expect(rr.status).toBe(200);
    expect(Object.keys(rr.body)).toEqual(["token"]);
    const cookie2 = cookieOf(rr);
    expect(cookie2).not.toBe(cookie1);
    const me = await http().get("/api/auth/me").set(bearer(rr.body.token));
    expect(me.status).toBe(200);
    expect(me.body.user.id).toBe(1);
    // yangi cookie ham ishlaydi
    expect((await http().post("/api/auth/refresh").set("Cookie", cookie2).send({})).status).toBe(200);
  });

  it("tanadagi refreshToken bilan yangilash: yangi refreshToken ham qaytadi", async () => {
    const lr = await http().post("/api/auth/login").send({ ...CEO, returnRefreshToken: true });
    const rr = await http().post("/api/auth/refresh").send({ refreshToken: lr.body.refreshToken });
    expect(rr.status).toBe(200);
    expect(typeof rr.body.token).toBe("string");
    expect(typeof rr.body.refreshToken).toBe("string");
    expect(rr.body.refreshToken).not.toBe(lr.body.refreshToken);
    expect(rr.headers["set-cookie"]).toBeUndefined();
  });

  it("refresh token yo'q / noto'g'ri -> 401", async () => {
    let res = await http().post("/api/auth/refresh").send({});
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Avtorizatsiya talab qilinadi" });
    res = await http().post("/api/auth/refresh").send({ refreshToken: "nope" });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: EXPIRED });
    res = await http().post("/api/auth/refresh").set("Cookie", "crm_refresh=nope").send({});
    expect(res.status).toBe(401);
  });

  it("cookie bilan JSON bo'lmagan so'rov rad etiladi (CSRF himoyasi)", async () => {
    const lr = await http().post("/api/auth/login").send(CEO);
    const res = await http().post("/api/auth/refresh").set("Cookie", cookieOf(lr)).type("form").send("a=1");
    expect(res.status).toBe(400);
  });

  it("almashtirilgan token grace oynasida (30s) yana ishlaydi, undan keyin — o'g'irlik: butun oila bekor", async () => {
    const lr = await http().post("/api/auth/login").send(CEO);
    const cookie1 = cookieOf(lr);
    const r1 = await http().post("/api/auth/refresh").set("Cookie", cookie1).send({});
    const cookie2 = cookieOf(r1);
    // grace ichida (boshqa tab): token beriladi, lekin yangi cookie berilmaydi
    const dup = await http().post("/api/auth/refresh").set("Cookie", cookie1).send({});
    expect(dup.status).toBe(200);
    expect(dup.headers["set-cookie"]).toBeUndefined();
    // grace tugadi
    await prisma.refreshToken.updateMany({ where: { revokedReason: "rotated" }, data: { revokedAt: new Date(Date.now() - 120_000) } });
    const reuse = await http().post("/api/auth/refresh").set("Cookie", cookie1).send({});
    expect(reuse.status).toBe(401);
    // yangi token ham bekor qilingan (butun oila)
    expect((await http().post("/api/auth/refresh").set("Cookie", cookie2).send({})).status).toBe(401);
  });

  it("logout refresh tokenni bekor qiladi va cookie'ni tozalaydi", async () => {
    const lr = await http().post("/api/auth/login").send(CEO);
    const cookie = cookieOf(lr);
    const out = await http().post("/api/auth/logout").set("Cookie", cookie).send({});
    expect(out.status).toBe(200);
    expect(out.body).toEqual({ ok: true });
    expect((out.headers["set-cookie"] as unknown as string[])[0]).toMatch(/crm_refresh=;/);
    expect((await http().post("/api/auth/refresh").set("Cookie", cookie).send({})).status).toBe(401);
  });

  it("logout cookie'siz ham { ok: true } qaytaradi", async () => {
    const res = await http().post("/api/auth/logout").send({});
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it("faolsizlantirilgan foydalanuvchi yangilay olmaydi", async () => {
    const u = await makeUser("accountant");
    const lr = await http().post("/api/auth/login").send({ phone: u.phone, password: u.password });
    await prisma.user.update({ where: { id: u.id }, data: { active: false } });
    const res = await http().post("/api/auth/refresh").set("Cookie", cookieOf(lr)).send({});
    expect(res.status).toBe(401);
  });

  it("muddati o'tgan refresh token yaroqsiz", async () => {
    const lr = await http().post("/api/auth/login").send({ ...CEO, returnRefreshToken: true });
    await prisma.refreshToken.updateMany({ where: { tokenHash: hashToken(lr.body.refreshToken) }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await http().post("/api/auth/refresh").send({ refreshToken: lr.body.refreshToken })).status).toBe(401);
  });
});

describe("GET/PATCH /api/auth/me", () => {
  it("GET /me hamma rollar uchun", async () => {
    for (const role of ["ceo", "admin", "manager", "accountant", "teacher"] as const) {
      const u = await asRole(role);
      const res = await http().get("/api/auth/me").set(bearer(u.token));
      expect(res.status, role).toBe(200);
      expect(res.body.user.role).toBe(role);
      expect(res.body.user.phone).toBe(u.phone);
    }
  });

  it("PATCH /me profilni yangilaydi (rol/telefon o'zgarmaydi)", async () => {
    const u = await asRole("manager");
    const res = await http().patch("/api/auth/me").set(bearer(u.token)).send({
      fullName: "  Yangi Ism  ", email: "a@b.co", telegram: "@yangi", dob: "1999-12-31", gender: "Female", role: "ceo", phone: "900000001",
    });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ fullName: "Yangi Ism", email: "a@b.co", telegram: "@yangi", dob: "1999-12-31", gender: "Female", role: "manager", phone: u.phone });
    // tozalash
    const clear = await http().patch("/api/auth/me").set(bearer(u.token)).send({ email: "", dob: null });
    expect(clear.body.user.email).toBeNull();
    expect(clear.body.user.dob).toBeNull();
  });

  it("PATCH /me validatsiya xabarlari", async () => {
    const u = await asRole("teacher");
    const patch = (body: object) => http().patch("/api/auth/me").set(bearer(u.token)).send(body);
    expect((await patch({ fullName: "A" })).body).toEqual({ error: "Ism kamida 2 belgi bo'lishi kerak" });
    expect((await patch({ fullName: "A".repeat(81) })).body).toEqual({ error: "Ism 80 belgidan oshmasligi kerak" });
    expect((await patch({ email: "x" })).body).toEqual({ error: "Email noto'g'ri" });
    expect((await patch({ dob: "1999-02-30" })).body).toEqual({ error: "Tug'ilgan sana YYYY-MM-DD ko'rinishida bo'lishi kerak" });
    expect((await patch({ gender: "x".repeat(21) })).body).toEqual({ error: "Jins 20 belgidan oshmasligi kerak" });
    expect((await patch({ telegram: "x".repeat(65) })).body).toEqual({ error: "Telegram 64 belgidan oshmasligi kerak" });
    // xato bo'lsa hech narsa yozilmaydi
    const bad = await patch({ fullName: "Valid Name", email: "bad" });
    expect(bad.status).toBe(400);
    const me = await http().get("/api/auth/me").set(bearer(u.token));
    expect(me.body.user.fullName).not.toBe("Valid Name");
  });

  it("PATCH /me tokensiz -> 401", async () => {
    expect((await http().patch("/api/auth/me").send({ fullName: "Abc" })).status).toBe(401);
  });
});

describe("POST /api/auth/change-password", () => {
  it("muvaffaqiyatli: yangi parol bilan kiriladi, eskisi bilan emas; boshqa sessiyalar tugaydi, joriysi saqlanadi", async () => {
    const u = await makeUser("manager", { password: "oldpass1" });
    const l1 = await http().post("/api/auth/login").send({ phone: u.phone, password: "oldpass1" });
    const l2 = await http().post("/api/auth/login").send({ phone: u.phone, password: "oldpass1" });
    const res = await http().post("/api/auth/change-password").set(bearer(l1.body.token)).set("Cookie", cookieOf(l1))
      .send({ currentPassword: "oldpass1", newPassword: "newpass22" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect((await http().post("/api/auth/login").send({ phone: u.phone, password: "oldpass1" })).status).toBe(401);
    expect((await http().post("/api/auth/login").send({ phone: u.phone, password: "newpass22" })).status).toBe(200);
    expect((await http().post("/api/auth/refresh").set("Cookie", cookieOf(l2)).send({})).status).toBe(401);
    expect((await http().post("/api/auth/refresh").set("Cookie", cookieOf(l1)).send({})).status).toBe(200);
  });

  it("xato holatlar va xabarlar", async () => {
    const u = await asRole("accountant");
    const post = (body: object) => http().post("/api/auth/change-password").set(bearer(u.token)).send(body);
    let r = await post({ currentPassword: "wrong", newPassword: "abcd1234" });
    expect(r.status).toBe(400);
    expect(r.body).toEqual({ error: "Joriy parol noto'g'ri" });
    expect((await post({ newPassword: "abcd1234" })).body).toEqual({ error: "Joriy parol noto'g'ri" });
    expect((await post({ currentPassword: 1111, newPassword: "abcd1234" })).body).toEqual({ error: "Joriy parol noto'g'ri" });
    r = await post({ currentPassword: "1111", newPassword: "abc" });
    expect(r.body).toEqual({ error: "Yangi parol kamida 4 belgidan iborat bo'lishi kerak" });
    r = await post({ currentPassword: "1111" });
    expect(r.body).toEqual({ error: "Yangi parol kamida 4 belgidan iborat bo'lishi kerak" });
    r = await post({ currentPassword: "1111", newPassword: "x".repeat(101) });
    expect(r.body).toEqual({ error: "Yangi parol juda uzun" });
    r = await post({ currentPassword: "1111", newPassword: "1111" });
    expect(r.body).toEqual({ error: "Yangi parol joriy paroldan farq qilishi kerak" });
    expect(r.status).toBe(400);
  });

  it("100 belgigacha uzun parol to'liq tekshiriladi (72 baytdan keyingi belgilar ham hisobga olinadi)", async () => {
    const u = await makeUser("manager");
    const long = "a".repeat(80);
    const token = await login(u.phone);
    await http().post("/api/auth/change-password").set(bearer(token)).send({ currentPassword: "1111", newPassword: `${long}X` });
    expect((await http().post("/api/auth/login").send({ phone: u.phone, password: `${long}Y` })).status).toBe(401);
    expect((await http().post("/api/auth/login").send({ phone: u.phone, password: `${long}X` })).status).toBe(200);
  });

  it("tokensiz -> 401", async () => {
    expect((await http().post("/api/auth/change-password").send({ currentPassword: "1111", newPassword: "2222" })).status).toBe(401);
  });
});

describe("POST /api/public/applications", () => {
  it("tokensiz lead yaratadi", async () => {
    const before = await prisma.lead.count();
    const res = await http().post("/api/public/applications").send({
      name: "Ali", surname: "Valiyev", phone: "+998 90 123 45 67", email: "ali@example.com", company: "Acme",
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(await prisma.lead.count()).toBe(before + 1);
    const lead = await prisma.lead.findFirst({ orderBy: { id: "desc" } });
    expect(lead).toMatchObject({
      name: "Ali Valiyev", phone: "901234567", source: "Website application", status: "new",
      comment: "Kompaniya: Acme; Email: ali@example.com", courseId: null, branchId: null,
    });
  });

  it("familiya/email/kompaniya ixtiyoriy", async () => {
    const res = await http().post("/api/public/applications").send({ name: "Vali", phone: "901112299" });
    expect(res.status).toBe(200);
    const lead = await prisma.lead.findFirst({ orderBy: { id: "desc" } });
    expect(lead).toMatchObject({ name: "Vali", comment: null });
  });

  it("validatsiya xabarlari", async () => {
    const post = (b: object) => http().post("/api/public/applications").send(b);
    expect((await post({ phone: "901234567" })).body).toEqual({ error: "Ism kamida 2 belgi bo'lishi kerak" });
    expect((await post({ name: "A", phone: "901234567" })).body).toEqual({ error: "Ism kamida 2 belgi bo'lishi kerak" });
    expect((await post({ name: "Ali", phone: "123" })).body).toEqual({ error: "Telefon raqam 9 ta raqamdan iborat bo'lishi kerak" });
    expect((await post({ name: "Ali", phone: "901234567", email: "bad" })).body).toEqual({ error: "Email noto'g'ri" });
    expect((await post({ name: "Ali", phone: "901234567", company: "x".repeat(121) })).body).toEqual({ error: "Kompaniya 120 belgidan oshmasligi kerak" });
  });
});

it("teacher login -> /me", async () => {
  const token = await login(TEACHER.phone);
  expect((await http().get("/api/auth/me").set(bearer(token))).body.user.fullName).toBe("Pardayev Jahongir");
  expect(app).toBeDefined();
});
