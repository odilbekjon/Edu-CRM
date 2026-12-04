import express from "express";
import request from "supertest";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import { createApp } from "../src/app";
import { prisma } from "../src/db";
import { ApiError } from "../src/lib/errors";
import { publicRoute } from "../src/lib/route";
import { errorHandler, INTERNAL_ERROR } from "../src/middleware/error";
import { TOO_MANY_REQUESTS } from "../src/middleware/rateLimit";
import { bearer, CEO, http, login, resetDb } from "./helpers";

beforeAll(resetDb);

describe("sog'liqni tekshirish", () => {
  it("GET /health va /api/health bazani tekshiradi", async () => {
    for (const path of ["/health", "/api/health"]) {
      const res = await http().get(path);
      expect(res.status, path).toBe(200);
      expect(res.body).toEqual({ status: "ok", db: "up" });
    }
  });
});

describe("sog'liqni tekshirish: baza ishlamasa", () => {
  it("503 { status: 'error', db: 'down' }", async () => {
    const spy = vi.spyOn(prisma, "$queryRaw").mockRejectedValueOnce(new Error("connection refused"));
    const res = await http().get("/health");
    spy.mockRestore();
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: "error", db: "down" });
  });
});

describe("xato javoblari: { error, details? }", () => {
  it("noma'lum yo'l -> 404 { error: \"Yo'l topilmadi\" }", async () => {
    for (const path of ["/api/nope", "/nope", "/api/auth/nope"]) {
      const res = await http().get(path);
      expect(res.status, path).toBe(404);
      expect(res.body).toEqual({ error: "Yo'l topilmadi" });
    }
  });

  it("buzuq JSON -> 400 { error }", async () => {
    const res = await http().post("/api/auth/login").set("Content-Type", "application/json").send('{"phone": ');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "So'rov noto'g'ri" });
  });

  it("juda katta so'rov -> 413 { error }", async () => {
    const res = await http().post("/api/auth/login").send({ phone: "1", password: "x".repeat(400_000) });
    expect(res.status).toBe(413);
    expect(res.body).toEqual({ error: "Yuborilgan ma'lumot juda katta" });
  });

  it("JSON bo'lmagan / massiv tana {} deb qabul qilinadi (mock kabi)", async () => {
    const res = await http().post("/api/auth/login").send([1, 2, 3]);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Telefon raqam kiritilmagan" });
  });

  it("validatsiya xatosi faqat { error } qaytaradi (details yo'q)", async () => {
    const token = await login(CEO.phone);
    const res = await http().post("/api/courses").set(bearer(token)).send({});
    expect(res.status).toBe(400);
    expect(Object.keys(res.body)).toEqual(["error"]);
  });

  describe("markaziy xato middleware'i (kichik ilovada)", () => {
    const mini = () => {
      const app = express();
      app.use(express.json());
      app.get("/api-error", publicRoute(async () => { throw new ApiError(422, "Ma'lumotlar noto'g'ri", [{ field: "name", message: "kerak" }]); }));
      app.get("/boom", publicRoute(async () => { throw new TypeError("Cannot read properties of undefined (reading 'secret')"); }));
      app.get("/unique", publicRoute(async () => { throw new Prisma.PrismaClientKnownRequestError("dup", { code: "P2002", clientVersion: "x" }); }));
      app.get("/missing", publicRoute(async () => { throw new Prisma.PrismaClientKnownRequestError("nf", { code: "P2025", clientVersion: "x" }); }));
      app.get("/nocontent", publicRoute(() => undefined));
      app.use(errorHandler);
      return app;
    };

    it("ApiError details bilan", async () => {
      const res = await request(mini()).get("/api-error");
      expect(res.status).toBe(422);
      expect(res.body).toEqual({ error: "Ma'lumotlar noto'g'ri", details: [{ field: "name", message: "kerak" }] });
    });

    it("kutilmagan xato -> 500 va ichki xabar sizib chiqmaydi", async () => {
      const res = await request(mini()).get("/boom");
      expect(res.status).toBe(500);
      expect(res.body).toEqual({ error: INTERNAL_ERROR });
      expect(JSON.stringify(res.body)).not.toMatch(/secret|undefined/);
    });

    it("DB cheklovi poygasi -> 409; topilmadi -> 404", async () => {
      expect((await request(mini()).get("/unique")).status).toBe(409);
      expect((await request(mini()).get("/missing")).status).toBe(404);
    });

    it("undefined -> 204 (tanasiz)", async () => {
      const res = await request(mini()).get("/nocontent");
      expect(res.status).toBe(204);
      expect(res.text).toBe("");
    });
  });
});

describe("xavfsizlik sarlavhalari va CORS", () => {
  it("helmet sarlavhalari, x-powered-by yo'q", async () => {
    const res = await http().get("/health");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("ruxsat etilgan origin (cookie bilan) qabul qilinadi", async () => {
    const res = await http().options("/api/auth/login").set("Origin", "https://app.example.com")
      .set("Access-Control-Request-Method", "POST").set("Access-Control-Request-Headers", "content-type,authorization");
    expect(res.status).toBe(204);
    expect(res.headers["access-control-allow-origin"]).toBe("https://app.example.com");
    expect(res.headers["access-control-allow-credentials"]).toBe("true");
    expect(res.headers["access-control-allow-methods"]).toMatch(/PATCH/);
    const actual = await http().post("/api/auth/login").set("Origin", "http://localhost:5173").send(CEO);
    expect(actual.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
  });

  it("begona origin'ga CORS sarlavhalari berilmaydi", async () => {
    const res = await http().get("/health").set("Origin", "https://evil.example.org");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

describe("tezlik cheklovlari (429)", () => {
  it("login: limitdan keyin 429 va o'zbekcha xabar (to'g'ri parol ham bloklanadi)", async () => {
    const app = createApp({ limits: { login: 3, api: 1000, sensitive: 1000, applications: 1000 } });
    for (let i = 0; i < 3; i++) {
      const r = await request(app).post("/api/auth/login").send({ phone: CEO.phone, password: "wrong" });
      expect(r.status).toBe(401);
    }
    const blocked = await request(app).post("/api/auth/login").send(CEO);
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({ error: TOO_MANY_REQUESTS });
    expect(blocked.body.error).toBe("Juda ko'p so'rov yuborildi. Biroz kutib, qayta urinib ko'ring.");
    expect(blocked.headers["retry-after"]).toBeDefined();
    // boshqa yo'llar ta'sirlanmaydi
    expect((await request(app).get("/health")).status).toBe(200);
  });

  it("ochiq ariza yo'li cheklangan", async () => {
    const app = createApp({ limits: { applications: 2, api: 1000, login: 1000, sensitive: 1000 } });
    const body = { name: "Rate Test", phone: "901234500" };
    expect((await request(app).post("/api/public/applications").send(body)).status).toBe(200);
    expect((await request(app).post("/api/public/applications").send(body)).status).toBe(200);
    const blocked = await request(app).post("/api/public/applications").send(body);
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({ error: TOO_MANY_REQUESTS });
  });

  it("parol o'zgartirish sezgir limit bilan, umumiy API limiti /health ga tegmaydi", async () => {
    const app = createApp({ limits: { sensitive: 1, api: 4, login: 1000, applications: 1000 } });
    const token = (await request(app).post("/api/auth/login").send(CEO)).body.token;
    const body = { currentPassword: "wrong", newPassword: "abcd1234" };
    expect((await request(app).post("/api/auth/change-password").set(bearer(token)).send(body)).status).toBe(400);
    expect((await request(app).post("/api/auth/change-password").set(bearer(token)).send(body)).status).toBe(429);
    // api limiti 4: login + 2 ta change-password hisoblandi; 4-so'rov o'tadi, 5-si 429
    expect((await request(app).get("/api/auth/me").set(bearer(token))).status).toBe(200);
    expect((await request(app).get("/api/auth/me").set(bearer(token))).status).toBe(429);
    for (let i = 0; i < 10; i++) expect((await request(app).get("/health")).status).toBe(200);
  });
});

describe("serializatsiya", () => {
  it("pul — son (BigInt emas), sana — YYYY-MM-DD, vaqt — ISO", async () => {
    const token = await login(CEO.phone);
    const courses = await http().get("/api/courses").set(bearer(token));
    expect(typeof courses.body[0].price).toBe("number");
    expect(courses.body[0].groups[0].startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const me = await http().get("/api/auth/me").set(bearer(token));
    expect(me.body.user.dob).toBeNull();
  });
});
