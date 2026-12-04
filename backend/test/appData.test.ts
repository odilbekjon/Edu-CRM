import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Role } from "@prisma/client";
import { prisma } from "../src/db";
import { MAX_VALUE_BYTES } from "../src/modules/appData";
import { asRole, bearer, CEO, expiredToken, http, login, makeUser, resetDb, TEACHER } from "./helpers";

const ROLES: Role[] = ["ceo", "admin", "manager", "accountant", "teacher"];
const MANAGERS: Role[] = ["ceo", "admin", "manager"];
const FORBIDDEN = { error: "Bu amal uchun ruxsat yo'q" };
const NOT_YOURS = { error: "Ruxsat yo'q" };
const BAD_KEY = { error: "Kalit noto'g'ri" };

// Demo ma'lumot: guruh 1 va 2 — o'qituvchi 2 (Pardayev, TEACHER); guruh 4 — o'qituvchi 3 (Rahimova, 901234567)
const OWN_GROUP = 1;
const OTHER_GROUP = 4;

const LIST_KEYS = ["holidays", "archive_reasons", "forms", "blog", "tags"];
const OBJECT_KEYS = ["salaries", "general_settings", "grade_settings"];

let ceo: string;
let pardayev: string;
beforeAll(async () => {
  await resetDb();
  ceo = await login(CEO.phone);
  pardayev = await login(TEACHER.phone);
});
beforeEach(async () => {
  await prisma.appData.deleteMany();
});

const get = (token: string, key: string) => http().get(`/api/app-data/${encodeURIComponent(key)}`).set(bearer(token));
const put = (token: string, key: string, body: unknown) => http().put(`/api/app-data/${encodeURIComponent(key)}`).set(bearer(token)).send(body as object);

describe("GET /api/app-data/:key", () => {
  it("hali yozilmagan kalit: 200, value null, updatedAt null", async () => {
    for (const key of [...LIST_KEYS, ...OBJECT_KEYS, "group_comments:1", "group_discounts:1", "teacher_notes:2"]) {
      const res = await get(ceo, key);
      expect(res.status, key).toBe(200);
      expect(res.body, key).toEqual({ key, value: null, updatedAt: null });
    }
  });

  it("hamma rollar o'qiy oladi (o'qituvchi uchun group_comments faqat o'z guruhida)", async () => {
    await put(ceo, "tags", { value: [{ id: 1, name: "VIP" }] });
    for (const role of ROLES) {
      const u = await asRole(role);
      const res = await get(u.token, "tags");
      expect(res.status, role).toBe(200);
      expect(res.body.value, role).toEqual([{ id: 1, name: "VIP" }]);
    }
  });

  it("yozilgan qiymat qaytadi: { key, value, updatedAt (ISO) } — boshqa maydon yo'q", async () => {
    const value = { teachers: { "2": 40 }, note: "Oylik foiz" };
    const saved = await put(ceo, "salaries", { value });
    const res = await get(ceo, "salaries");
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(["key", "updatedAt", "value"]);
    expect(res.body.key).toBe("salaries");
    expect(res.body.value).toEqual(value);
    expect(res.body.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(res.body.updatedAt).toBe(saved.body.updatedAt);
  });

  it("tokensiz 401, muddati o'tgan token 401", async () => {
    const a = await http().get("/api/app-data/tags");
    expect(a.status).toBe(401);
    expect(a.body).toEqual({ error: "Avtorizatsiya talab qilinadi" });
    const b = await http().get("/api/app-data/tags").set(bearer(expiredToken(1)));
    expect(b.status).toBe(401);
    expect(b.body).toEqual({ error: "Sessiya muddati tugadi. Qaytadan kiring." });
  });

  it("ruxsat etilmagan kalit 400", async () => {
    for (const key of ["nope", "Holidays", "holidays ", "group_comments", "group_comments:", "group_comments:abc", "group_comments:0", "group_comments:-1",
      "group_comments:01", "group_comments:1.5", "group_comments:2147483648", "group_comments:99999999999999", "group_comments:1:2", "users:1",
      "group_notes:1", "__proto__", "constructor", "toString", "hasOwnProperty"]) {
      const res = await get(ceo, key);
      expect(res.status, key).toBe(400);
      expect(res.body, key).toEqual(BAD_KEY);
    }
  });

  it("guruh / o'qituvchi yo'q: 404 (o'qituvchi sifatida foydalanuvchi bo'lmagan id ham 404)", async () => {
    expect(await get(ceo, "group_comments:999")).toMatchObject({ status: 404, body: { error: "Guruh topilmadi" } });
    expect(await get(ceo, "group_discounts:999")).toMatchObject({ status: 404, body: { error: "Guruh topilmadi" } });
    expect(await get(ceo, "group_comments:2147483647")).toMatchObject({ status: 404, body: { error: "Guruh topilmadi" } });
    expect(await get(ceo, "teacher_notes:999")).toMatchObject({ status: 404, body: { error: "O'qituvchi topilmadi" } });
    // 1-foydalanuvchi — CEO, o'qituvchi emas
    expect(await get(ceo, "teacher_notes:1")).toMatchObject({ status: 404, body: { error: "O'qituvchi topilmadi" } });
  });

  it("o'qituvchi group_comments:<id> ni faqat o'z guruhida o'qiydi; boshqa kalitlar ochiq", async () => {
    await put(ceo, `group_comments:${OTHER_GROUP}`, { value: [{ id: 1, text: "yopiq" }] });
    await put(ceo, `group_comments:${OWN_GROUP}`, { value: [{ id: 1, text: "ochiq" }] });
    expect(await get(pardayev, `group_comments:${OWN_GROUP}`)).toMatchObject({ status: 200, body: { value: [{ id: 1, text: "ochiq" }] } });
    expect(await get(pardayev, `group_comments:${OTHER_GROUP}`)).toMatchObject({ status: 403, body: NOT_YOURS });
    // group_discounts / teacher_notes / umumiy kalitlarni o'qituvchi ham o'qiy oladi
    expect((await get(pardayev, `group_discounts:${OTHER_GROUP}`)).status).toBe(200);
    expect((await get(pardayev, "teacher_notes:3")).status).toBe(200);
    expect((await get(pardayev, "general_settings")).status).toBe(200);
  });
});

describe("PUT /api/app-data/:key", () => {
  it("umumiy kalitlar: yozadi va { key, value, updatedAt } qaytaradi (MANAGE rollari)", async () => {
    for (const role of MANAGERS) {
      const u = await asRole(role);
      for (const key of [...LIST_KEYS, ...OBJECT_KEYS]) {
        const value = LIST_KEYS.includes(key) ? [{ id: 1, title: `${role}/${key}` }] : { by: role, key };
        const res = await put(u.token, key, { value });
        expect(res.status, `${role} ${key}`).toBe(200);
        expect(Object.keys(res.body).sort()).toEqual(["key", "updatedAt", "value"]);
        expect(res.body.key).toBe(key);
        expect(res.body.value).toEqual(value);
        expect(new Date(res.body.updatedAt).toISOString()).toBe(res.body.updatedAt);
        expect((await get(ceo, key)).body.value).toEqual(value);
      }
    }
  });

  it("qiymat aynan saqlanadi: ichma-ich obyekt, null/son/mantiqiy/bo'sh qiymatlar, Unicode, tartib", async () => {
    const value = [
      { id: 1, name: "Tatil", date: "2026-01-01", n: 1.5, flag: false, nothing: null, nested: { a: [1, 2, { b: "ğ ü ş — ‘x’ 😀" }] } },
      [],
      {},
      "matn",
      0,
    ];
    const res = await put(ceo, "holidays", { value });
    expect(res.status).toBe(200);
    expect(res.body.value).toEqual(value);
    expect((await get(ceo, "holidays")).body.value).toEqual(value);
    // bo'sh massiv / bo'sh obyekt ham to'g'ri qiymat
    expect((await put(ceo, "tags", { value: [] })).body.value).toEqual([]);
    expect((await put(ceo, "general_settings", { value: {} })).body.value).toEqual({});
    expect((await get(ceo, "general_settings")).body).toMatchObject({ value: {}, updatedAt: expect.any(String) });
  });

  it("qayta yozish: oxirgi yozuv yutadi, bitta qator, updatedAt yangilanadi, updatedById = yozuvchi", async () => {
    const admin = await asRole("admin");
    const first = await put(ceo, "blog", { value: [{ id: 1, title: "A" }] });
    expect(first.status).toBe(200);
    await new Promise((r) => setTimeout(r, 15));
    const second = await put(admin.token, "blog", { value: [{ id: 2, title: "B" }] });
    expect(second.status).toBe(200);
    expect(second.body.value).toEqual([{ id: 2, title: "B" }]);
    expect(new Date(second.body.updatedAt).getTime()).toBeGreaterThan(new Date(first.body.updatedAt).getTime());
    expect((await get(ceo, "blog")).body.value).toEqual([{ id: 2, title: "B" }]);
    const rows = await prisma.appData.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ key: "blog", updatedById: admin.id });
    const ceoUser = await prisma.user.findFirstOrThrow({ where: { role: "ceo" } });
    await put(ceo, "blog", { value: [] });
    expect((await prisma.appData.findUniqueOrThrow({ where: { key: "blog" } })).updatedById).toBe(ceoUser.id);
  });

  it("bir vaqtda bir xil yangi kalitga yozish: hammasi 200 (upsert poyga qilmaydi), bitta qator qoladi", async () => {
    const res = await Promise.all(Array.from({ length: 8 }, (_, i) => put(ceo, "forms", { value: [{ id: i }] })));
    expect(res.map((r) => r.status)).toEqual(Array(8).fill(200));
    expect(await prisma.appData.count({ where: { key: "forms" } })).toBe(1);
    const last = (await get(ceo, "forms")).body.value as Array<{ id: number }>;
    expect(last).toHaveLength(1);
    expect(last[0].id).toBeGreaterThanOrEqual(0);
    expect(last[0].id).toBeLessThan(8);
  });

  it("kalitlar bir-biridan mustaqil", async () => {
    await put(ceo, "tags", { value: [{ id: 1 }] });
    await put(ceo, "forms", { value: [{ id: 9 }] });
    await put(ceo, `group_discounts:${OWN_GROUP}`, { value: { a: 1 } });
    await put(ceo, `group_discounts:${OTHER_GROUP}`, { value: { b: 2 } });
    expect((await get(ceo, "tags")).body.value).toEqual([{ id: 1 }]);
    expect((await get(ceo, "forms")).body.value).toEqual([{ id: 9 }]);
    expect((await get(ceo, `group_discounts:${OWN_GROUP}`)).body.value).toEqual({ a: 1 });
    expect((await get(ceo, `group_discounts:${OTHER_GROUP}`)).body.value).toEqual({ b: 2 });
  });

  it("guruh va o'qituvchiga bog'liq kalitlar (CEO/admin/manager hammasiga yoza oladi)", async () => {
    for (const role of MANAGERS) {
      const u = await asRole(role);
      expect((await put(u.token, `group_comments:${OTHER_GROUP}`, { value: [{ id: 1, text: role }] })).status, role).toBe(200);
      expect((await put(u.token, `group_discounts:${OTHER_GROUP}`, { value: { month: 100000 } })).status, role).toBe(200);
      expect((await put(u.token, "teacher_notes:3", { value: [{ id: 1, text: role }] })).status, role).toBe(200);
    }
    expect((await get(ceo, `group_comments:${OTHER_GROUP}`)).body.value).toEqual([{ id: 1, text: "manager" }]);
    expect((await get(ceo, "teacher_notes:3")).body).toMatchObject({ key: "teacher_notes:3", value: [{ id: 1, text: "manager" }] });
  });

  it("katta id'li guruh: INT_MAX gacha qabul qilinadi (404), undan katta 400", async () => {
    expect(await put(ceo, "group_discounts:2147483647", { value: {} })).toMatchObject({ status: 404, body: { error: "Guruh topilmadi" } });
    expect(await put(ceo, "group_discounts:2147483648", { value: {} })).toMatchObject({ status: 400, body: BAD_KEY });
  });
});

describe("PUT /api/app-data — rollar", () => {
  it("buxgalter hech qaysi kalitga yoza olmaydi (403), qiymat saqlanmaydi", async () => {
    const acc = await asRole("accountant");
    for (const key of ["tags", "salaries", `group_comments:${OWN_GROUP}`, `group_discounts:${OWN_GROUP}`, "teacher_notes:2"]) {
      const res = await put(acc.token, key, { value: key === "salaries" || key.startsWith("group_discounts") ? {} : [] });
      expect(res.status, key).toBe(403);
      expect(res.body, key).toEqual(FORBIDDEN);
    }
    // buxgalter uchun ruxsat tekshiruvi kalit/qiymat validatsiyasidan oldin
    expect((await put(acc.token, "nope", { value: 1 })).status).toBe(403);
    expect(await prisma.appData.count()).toBe(0);
  });

  it("o'qituvchi: o'z guruhi izohlarini yozadi", async () => {
    const res = await put(pardayev, `group_comments:${OWN_GROUP}`, { value: [{ id: 1, text: "Yaxshi guruh", date: "2026-04-15" }] });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ key: `group_comments:${OWN_GROUP}`, value: [{ id: 1, text: "Yaxshi guruh", date: "2026-04-15" }] });
    expect((await get(ceo, `group_comments:${OWN_GROUP}`)).body.value).toHaveLength(1);
    const teacher = await prisma.user.findFirstOrThrow({ where: { phone: TEACHER.phone } });
    expect((await prisma.appData.findUniqueOrThrow({ where: { key: `group_comments:${OWN_GROUP}` } })).updatedById).toBe(teacher.id);
  });

  it("o'qituvchi: boshqa o'qituvchining guruhiga 403 \"Ruxsat yo'q\"; guruhsiz o'qituvchi ham 403; mavjud bo'lmagan guruh 404", async () => {
    const res = await put(pardayev, `group_comments:${OTHER_GROUP}`, { value: [{ id: 1 }] });
    expect(res.status).toBe(403);
    expect(res.body).toEqual(NOT_YOURS);
    const free = await asRole("teacher");
    expect(await put(free.token, `group_comments:${OWN_GROUP}`, { value: [] })).toMatchObject({ status: 403, body: NOT_YOURS });
    expect(await put(pardayev, "group_comments:999", { value: [] })).toMatchObject({ status: 404, body: { error: "Guruh topilmadi" } });
    expect(await prisma.appData.count()).toBe(0);
  });

  it("o'qituvchi: teacher_notes yoza oladi (mavjud o'qituvchi uchun)", async () => {
    const res = await put(pardayev, "teacher_notes:2", { value: [{ id: 1, text: "Eslatma" }] });
    expect(res.status).toBe(200);
    expect(res.body.value).toEqual([{ id: 1, text: "Eslatma" }]);
  });

  it("o'qituvchi: boshqa kalitlarga 403 (tags, holidays, salaries, group_discounts, ...)", async () => {
    for (const key of [...LIST_KEYS, ...OBJECT_KEYS, `group_discounts:${OWN_GROUP}`]) {
      const res = await put(pardayev, key, { value: LIST_KEYS.includes(key) ? [] : {} });
      expect(res.status, key).toBe(403);
      expect(res.body, key).toEqual(FORBIDDEN);
    }
    expect(await prisma.appData.count()).toBe(0);
  });

  it("tokensiz 401; muddati o'tgan token 401", async () => {
    const a = await http().put("/api/app-data/tags").send({ value: [] });
    expect(a.status).toBe(401);
    expect(a.body).toEqual({ error: "Avtorizatsiya talab qilinadi" });
    const b = await http().put("/api/app-data/tags").set(bearer(expiredToken(1))).send({ value: [] });
    expect(b.status).toBe(401);
    expect(await prisma.appData.count()).toBe(0);
  });

  it("faol bo'lmagan foydalanuvchi 401", async () => {
    const u = await makeUser("manager");
    const token = await login(u.phone, u.password);
    await prisma.user.update({ where: { id: u.id }, data: { active: false } });
    expect((await put(token, "tags", { value: [] })).status).toBe(401);
  });
});

describe("PUT /api/app-data — kalit va qiymat tekshiruvi", () => {
  it("ruxsat etilmagan kalit 400 (whitelist)", async () => {
    for (const key of ["nope", "users", "Tags", "group_comments", "group_comments:0", "group_comments:abc", "group_comments:01", "teacher_notes:-5",
      "group_discounts:1e3", "group_notes:1", "__proto__", "constructor", "a".repeat(80)]) {
      const res = await put(ceo, key, { value: [] });
      expect(res.status, key).toBe(400);
      expect(res.body, key).toEqual(BAD_KEY);
    }
    expect(await prisma.appData.count()).toBe(0);
  });

  it("o'qituvchi uchun ham noto'g'ri kalit 400", async () => {
    expect(await put(pardayev, "group_comments:0", { value: [] })).toMatchObject({ status: 400, body: BAD_KEY });
  });

  it("\"value\" yo'q -> 400 \"Qiymat kerak\"", async () => {
    for (const body of [{}, { other: [] }, undefined, [], "text", { Value: [] }]) {
      const res = await http().put("/api/app-data/tags").set(bearer(ceo)).send(body as object);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.body, JSON.stringify(body)).toEqual({ error: "Qiymat kerak" });
    }
    // JSON bo'lmagan tana
    const res = await http().put("/api/app-data/tags").set(bearer(ceo)).set("Content-Type", "application/json").send("{bad");
    expect(res.status).toBe(400);
  });

  it("massiv/obyektdan boshqa qiymat 400", async () => {
    for (const value of [null, 5, 0, "matn", "", true, false]) {
      for (const key of ["tags", "salaries"]) {
        const res = await put(ceo, key, { value });
        expect(res.status, `${key} ${JSON.stringify(value)}`).toBe(400);
        expect(res.body, `${key} ${JSON.stringify(value)}`).toEqual({ error: "Qiymat massiv yoki obyekt bo'lishi kerak" });
      }
    }
  });

  it("ro'yxat kalitlari massiv, sozlama kalitlari obyekt bo'lishi shart", async () => {
    for (const key of [...LIST_KEYS, `group_comments:${OWN_GROUP}`, "teacher_notes:2"]) {
      const res = await put(ceo, key, { value: { a: 1 } });
      expect(res.status, key).toBe(400);
      expect(res.body, key).toEqual({ error: "Qiymat massiv bo'lishi kerak" });
    }
    for (const key of [...OBJECT_KEYS, `group_discounts:${OWN_GROUP}`]) {
      const res = await put(ceo, key, { value: [1, 2] });
      expect(res.status, key).toBe(400);
      expect(res.body, key).toEqual({ error: "Qiymat obyekt bo'lishi kerak" });
    }
    expect(await prisma.appData.count()).toBe(0);
  });

  it("o'qituvchi uchun ham tur qoidasi: group_comments obyekt bo'lsa 400", async () => {
    expect(await put(pardayev, `group_comments:${OWN_GROUP}`, { value: {} })).toMatchObject({ status: 400, body: { error: "Qiymat massiv bo'lishi kerak" } });
  });

  it("hajm chegarasi: 200 000 bayt gacha qabul, undan oshsa 400 \"Qiymat juda katta\"", async () => {
    const JSON_OVERHEAD = JSON.stringify([""]).length; // [""]
    const exact = ["x".repeat(MAX_VALUE_BYTES - JSON_OVERHEAD)];
    expect(Buffer.byteLength(JSON.stringify(exact))).toBe(MAX_VALUE_BYTES);
    const ok = await put(ceo, "blog", { value: exact });
    expect(ok.status).toBe(200);
    expect((await get(ceo, "blog")).body.value).toEqual(exact);

    const tooBig = ["x".repeat(MAX_VALUE_BYTES - JSON_OVERHEAD + 1)];
    const res = await put(ceo, "blog", { value: tooBig });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Qiymat juda katta" });
    // bajarilmagan yozuv oldingisini buzmaydi
    expect((await get(ceo, "blog")).body.value).toEqual(exact);
  });

  it("hajm baytlarda o'lchanadi (ko'p baytli belgilar), belgilarda emas", async () => {
    const chars = Math.floor(MAX_VALUE_BYTES / 3) + 10; // "€" = 3 bayt
    const res = await put(ceo, "forms", { value: ["€".repeat(chars)] });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Qiymat juda katta" });
  });

  it("so'rov tanasi umumiy chegaradan (BODY_LIMIT) oshsa 413", async () => {
    const res = await put(ceo, "blog", { value: ["x".repeat(400_000)] });
    expect(res.status).toBe(413);
    expect(res.body).toEqual({ error: "Yuborilgan ma'lumot juda katta" });
  });

  it("JSONB rad etadigan belgilar (NUL, juft bo'lmagan surrogat) 500 emas, 400 beradi", async () => {
    const bodies = [
      '{"value":["a\\u0000b"]}',
      '{"value":[{"k\\u0000":1}]}',
      '{"value":["\\ud800"]}',
      '{"value":["x\\udc00y"]}',
      '{"value":[{"\\ud83d":1}]}',
    ];
    for (const raw of bodies) {
      const res = await http().put("/api/app-data/blog").set(bearer(ceo)).set("Content-Type", "application/json").send(raw);
      expect(res.status, raw).toBe(400);
      expect(res.body, raw).toEqual({ error: "Qiymatda yaroqsiz belgi bor" });
    }
    // juftlashgan surrogat (emoji) va oddiy teskari chiziq + "u0000" matni to'g'ri
    const ok = await http().put("/api/app-data/blog").set(bearer(ceo)).set("Content-Type", "application/json").send('{"value":["\\ud83d\\ude00","\\\\u0000"]}');
    expect(ok.status).toBe(200);
    expect(ok.body.value).toEqual(["😀", "\\u0000"]);
  });

  it("juda chuqur ichma-ich qiymat 400, 500 emas", async () => {
    let deep: unknown = [];
    for (let i = 0; i < 40; i++) deep = [deep];
    const res = await put(ceo, "blog", { value: deep });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Qiymat juda murakkab (ichma-ich chuqur)" });
    let shallow: unknown = [];
    for (let i = 0; i < 30; i++) shallow = [shallow];
    expect((await put(ceo, "blog", { value: shallow })).status).toBe(200);
  });

  it("cheksiz son (1e999) 400", async () => {
    const res = await http().put("/api/app-data/blog").set(bearer(ceo)).set("Content-Type", "application/json").send('{"value":[1e999]}');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Qiymatda yaroqsiz son bor" });
  });

  it("mavjud bo'lmagan guruh / o'qituvchi: 404 (qiymat to'g'ri bo'lsa ham), hech narsa yozilmaydi", async () => {
    expect(await put(ceo, "group_comments:999", { value: [] })).toMatchObject({ status: 404, body: { error: "Guruh topilmadi" } });
    expect(await put(ceo, "group_discounts:999", { value: {} })).toMatchObject({ status: 404, body: { error: "Guruh topilmadi" } });
    expect(await put(ceo, "teacher_notes:999", { value: [] })).toMatchObject({ status: 404, body: { error: "O'qituvchi topilmadi" } });
    expect(await put(ceo, "teacher_notes:1", { value: [] })).toMatchObject({ status: 404, body: { error: "O'qituvchi topilmadi" } }); // 1 — CEO
    expect(await prisma.appData.count()).toBe(0);
  });

  it("tekshiruv tartibi: avval kalit, keyin qiymat, keyin bog'langan yozuv (noto'g'ri qiymat + yo'q guruh -> 400)", async () => {
    expect(await put(ceo, "group_comments:999", { value: 5 })).toMatchObject({ status: 400, body: { error: "Qiymat massiv yoki obyekt bo'lishi kerak" } });
    expect(await put(ceo, "bad:999", { value: 5 })).toMatchObject({ status: 400, body: BAD_KEY });
  });
});

describe("app_data va foydalanuvchi / guruh o'chirilganda", () => {
  it("yozgan foydalanuvchi o'chirilsa qiymat saqlanadi, updatedById NULL (ON DELETE SET NULL)", async () => {
    const m = await asRole("manager");
    await put(m.token, "holidays", { value: [{ id: 1 }] });
    await prisma.user.delete({ where: { id: m.id } });
    const row = await prisma.appData.findUniqueOrThrow({ where: { key: "holidays" } });
    expect(row.updatedById).toBeNull();
    expect((await get(ceo, "holidays")).body.value).toEqual([{ id: 1 }]);
  });

  it("key ustuni 64 belgigacha (VARCHAR(64))", async () => {
    await expect(prisma.appData.create({ data: { key: "k".repeat(65), value: [] } })).rejects.toThrow();
    await expect(prisma.appData.create({ data: { key: "k".repeat(64), value: [] } })).resolves.toBeTruthy();
  });
});
