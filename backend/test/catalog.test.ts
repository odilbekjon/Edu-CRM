import { beforeAll, describe, expect, it } from "vitest";
import type { Role } from "@prisma/client";
import { prisma } from "../src/db";
import { asRole, bearer, CEO, http, login, resetDb } from "./helpers";

const ROLES: Role[] = ["ceo", "admin", "manager", "accountant", "teacher"];
const FORBIDDEN = { error: "Bu amal uchun ruxsat yo'q" };

let ceo: string;
beforeAll(async () => {
  await resetDb();
  ceo = await login(CEO.phone);
});

describe("GET /api/branches", () => {
  it("hamma rollar uchun, mock shakli", async () => {
    for (const role of ROLES) {
      const u = await asRole(role);
      const res = await http().get("/api/branches").set(bearer(u.token));
      expect(res.status, role).toBe(200);
    }
    const res = await http().get("/api/branches").set(bearer(ceo));
    expect(res.body).toEqual([
      { id: 1, name: "YA IELTS Campus", address: null, phone: null },
      { id: 2, name: "Main Campus", address: null, phone: null },
      { id: 3, name: "West Branch", address: null, phone: null },
    ]);
  });

  it("tokensiz 401", async () => {
    expect((await http().get("/api/branches")).status).toBe(401);
  });
});

describe("courses", () => {
  it("GET: kurslar, o'quvchilar soni va guruhlar (sana 'YYYY-MM-DD', narx — son)", async () => {
    const res = await http().get("/api/courses").set(bearer(ceo));
    expect(res.status).toBe(200);
    expect(res.body.map((c: { name: string }) => c.name)).toEqual(["English", "IELTS", "Korean", "SAT", "English Speaking"]);
    const english = res.body[0];
    expect(english).toMatchObject({ id: 1, code: "ENG-001", price: 500000, color: "#4f7cff", lessonDuration: "90 minutes", courseDuration: 6, description: "General English" });
    expect(english.students).toBe(13); // 11 (KIDS English) + 2 (General English)
    expect(english.groups).toHaveLength(2);
    expect(english.groups[0]).toEqual({
      id: 1, name: "KIDS English", days: "Odd days", lessonStartTime: "11:00", startDate: "2026-04-15", endDate: "2026-09-15",
      teacher: { id: 2, fullName: "Pardayev Jahongir" }, students: 11,
    });
    // guruhdan chiqqan o'quvchi hisoblanmaydi: IELTS 5 ta, ulardan 1 tasi chiqqan
    expect(res.body[1].students).toBe(4);
    expect(Object.keys(english).sort()).toEqual(["code", "color", "courseDuration", "description", "groups", "id", "lessonDuration", "name", "price", "students"]);
  });

  it("GET hamma rollar uchun ochiq", async () => {
    for (const role of ROLES) {
      const u = await asRole(role);
      expect((await http().get("/api/courses").set(bearer(u.token))).status, role).toBe(200);
    }
  });

  it("POST: standart qiymatlar, xom qator qaytadi (students/groups yo'q)", async () => {
    const res = await http().post("/api/courses").set(bearer(ceo)).send({ name: "  Math  " });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: 6, name: "Math", code: null, price: 0, color: "#4f7cff", lessonDuration: "90 minutes", courseDuration: 6, description: "",
    });
    const full = await http().post("/api/courses").set(bearer(ceo)).send({
      name: "Physics", code: "PHY-006", price: "750000", color: "#111111", lessonDuration: "45 minutes", courseDuration: 3, description: "Fizika",
    });
    expect(full.body).toMatchObject({ name: "Physics", code: "PHY-006", price: 750000, lessonDuration: "45 minutes", courseDuration: 3, description: "Fizika" });
  });

  it("narx 100 mlrd gacha (BigInt) saqlanadi va aniq qaytadi; undan oshsa xato", async () => {
    const ok = await http().post("/api/courses").set(bearer(ceo)).send({ name: "Huge", price: 100_000_000_000 });
    expect(ok.status).toBe(200);
    expect(ok.body.price).toBe(100_000_000_000);
    const list = await http().get("/api/courses").set(bearer(ceo));
    expect(list.body.find((c: { name: string }) => c.name === "Huge").price).toBe(100_000_000_000);
    const bad = await http().post("/api/courses").set(bearer(ceo)).send({ name: "TooHuge", price: 100_000_000_001 });
    expect(bad.status).toBe(400);
    expect(bad.body).toEqual({ error: "Narx juda katta" });
  });

  it("POST validatsiya xabarlari va takrorlar", async () => {
    const post = (b: object) => http().post("/api/courses").set(bearer(ceo)).send(b);
    expect((await post({})).body).toEqual({ error: "Kurs nomi kerak" });
    expect((await post({ name: "x".repeat(81) })).body).toEqual({ error: "Kurs nomi 80 belgidan oshmasligi kerak" });
    let r = await post({ name: "ENGLISH" });
    expect(r.status).toBe(409);
    expect(r.body).toEqual({ error: "Bunday nomli kurs allaqachon mavjud" });
    r = await post({ name: "Unique One", code: "ENG-001" });
    expect(r.status).toBe(409);
    expect(r.body).toEqual({ error: "Bunday kodli kurs allaqachon mavjud" });
    expect((await post({ name: "N1", price: -5 })).body).toEqual({ error: "Narx manfiy bo'lmasligi kerak" });
    expect((await post({ name: "N2", price: "abc" })).body).toEqual({ error: "Narx manfiy bo'lmasligi kerak" });
    expect((await post({ name: "N3", lessonDuration: "5 minutes" })).body).toEqual({ error: "Dars davomiyligi 10 dan 480 daqiqagacha bo'lishi kerak" });
    expect((await post({ name: "N4", lessonDuration: "abc" })).body).toEqual({ error: "Dars davomiyligi 10 dan 480 daqiqagacha bo'lishi kerak" });
    expect((await post({ name: "N5", courseDuration: 61 })).body).toEqual({ error: "Kurs davomiyligi (oy) 1 dan 60 gacha butun son bo'lishi kerak" });
    expect((await post({ name: "N6", description: "x".repeat(1001) })).body).toEqual({ error: "Tavsif 1000 belgidan oshmasligi kerak" });
    expect((await post({ name: "N7", color: "" })).body).toEqual({ error: "Rang kerak" });
    expect((await post({ name: "N8", code: "x".repeat(21) })).body).toEqual({ error: "Kurs kodi 20 belgidan oshmasligi kerak" });
  });

  it("ruxsatlar: yaratish/o'zgartirish — ceo/admin/manager; o'chirish — ceo/admin", async () => {
    for (const role of ROLES) {
      const u = await asRole(role);
      const create = await http().post("/api/courses").set(bearer(u.token)).send({ name: `Perm ${role}` });
      const canManage = ["ceo", "admin", "manager"].includes(role);
      expect(create.status, `create ${role}`).toBe(canManage ? 200 : 403);
      if (!canManage) expect(create.body).toEqual(FORBIDDEN);
      const target = await prisma.course.create({ data: { name: `Perm target ${role}` } });
      const patch = await http().patch(`/api/courses/${target.id}`).set(bearer(u.token)).send({ color: "#000" });
      expect(patch.status, `patch ${role}`).toBe(canManage ? 200 : 403);
      const del = await http().delete(`/api/courses/${target.id}`).set(bearer(u.token));
      const canDelete = ["ceo", "admin"].includes(role);
      expect(del.status, `delete ${role}`).toBe(canDelete ? 204 : 403);
      if (!canDelete) await prisma.course.delete({ where: { id: target.id } });
    }
  });

  it("PATCH: qisman yangilash, nom/kod takrori, o'z nomini qayta yuborish, 404", async () => {
    const c = await prisma.course.create({ data: { name: "Patch Me", code: "PM-1" } });
    let res = await http().patch(`/api/courses/${c.id}`).set(bearer(ceo)).send({ price: 123456, description: "" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: c.id, name: "Patch Me", code: "PM-1", price: 123456, description: "" });
    res = await http().patch(`/api/courses/${c.id}`).set(bearer(ceo)).send({ name: "patch me", code: "PM-1" });
    expect(res.status).toBe(200); // o'zi bilan to'qnashmaydi
    res = await http().patch(`/api/courses/${c.id}`).set(bearer(ceo)).send({ name: "IELTS" });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Bunday nomli kurs allaqachon mavjud" });
    res = await http().patch(`/api/courses/${c.id}`).set(bearer(ceo)).send({ code: "ENG-001" });
    expect(res.body).toEqual({ error: "Bunday kodli kurs allaqachon mavjud" });
    res = await http().patch(`/api/courses/${c.id}`).set(bearer(ceo)).send({ code: "" });
    expect(res.body.code).toBeNull();
    res = await http().patch("/api/courses/99999").set(bearer(ceo)).send({ name: "Zzz" });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Kurs topilmadi" });
    expect((await http().patch("/api/courses/abc").set(bearer(ceo)).send({})).status).toBe(404);
  });

  it("DELETE: guruhlari bor kurs o'chmaydi (409); bo'sh kurs o'chadi va lead.courseId NULL bo'ladi", async () => {
    let res = await http().delete("/api/courses/1").set(bearer(ceo));
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Bu kursga guruhlar bog'langan. Avval guruhlarni o'chiring." });
    const c = await prisma.course.create({ data: { name: "Deletable" } });
    const lead = await prisma.lead.create({ data: { name: "Lead X", phone: "901231231", courseId: c.id } });
    res = await http().delete(`/api/courses/${c.id}`).set(bearer(ceo));
    expect(res.status).toBe(204);
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } })).courseId).toBeNull();
    res = await http().delete(`/api/courses/${c.id}`).set(bearer(ceo));
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Kurs topilmadi" });
  });
});

describe("rooms", () => {
  it("GET: filial havolasi bilan, branchId filtri", async () => {
    const res = await http().get("/api/rooms").set(bearer(ceo));
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(6);
    expect(res.body[0]).toEqual({ id: 1, name: "1-xona", capacity: 20, branchId: 2, branch: { id: 2, name: "Main Campus" } });
    const main = await http().get("/api/rooms?branchId=2").set(bearer(ceo));
    expect(main.body.map((r: { name: string }) => r.name)).toEqual(["1-xona", "4-xona"]);
    expect((await http().get("/api/rooms?branchId=abc").set(bearer(ceo))).body).toHaveLength(6);
    expect((await http().get("/api/rooms?branchId=99999999999").set(bearer(ceo))).body).toEqual([]);
  });

  it("POST: standart sig'im 20; xom qator (branch maydonisiz); takror nom 409 (katta-kichik harfga e'tiborsiz)", async () => {
    let res = await http().post("/api/rooms").set(bearer(ceo)).send({ name: "9-xona", branchId: 3 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: 7, name: "9-xona", capacity: 20, branchId: 3 });
    res = await http().post("/api/rooms").set(bearer(ceo)).send({ name: "9-XONA", branchId: 3, capacity: 5 });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Bu filialda bunday nomli xona bor" });
    // boshqa filialda bir xil nom mumkin
    expect((await http().post("/api/rooms").set(bearer(ceo)).send({ name: "9-xona", branchId: 2 })).status).toBe(200);
    // filialsiz xonalar o'zaro taqqoslanadi
    expect((await http().post("/api/rooms").set(bearer(ceo)).send({ name: "Free room" })).body).toMatchObject({ branchId: null });
    expect((await http().post("/api/rooms").set(bearer(ceo)).send({ name: "free ROOM" })).status).toBe(409);
  });

  it("POST validatsiya xabarlari", async () => {
    const post = (b: object) => http().post("/api/rooms").set(bearer(ceo)).send(b);
    expect((await post({})).body).toEqual({ error: "Xona nomi kerak" });
    expect((await post({ name: "x".repeat(41) })).body).toEqual({ error: "Xona nomi 40 belgidan oshmasligi kerak" });
    expect((await post({ name: "V1", capacity: 0 })).body).toEqual({ error: "Sig'im 1 dan 500 gacha butun son bo'lishi kerak" });
    expect((await post({ name: "V2", capacity: 501 })).body).toEqual({ error: "Sig'im 1 dan 500 gacha butun son bo'lishi kerak" });
    expect((await post({ name: "V3", capacity: 2.5 })).body).toEqual({ error: "Sig'im 1 dan 500 gacha butun son bo'lishi kerak" });
    expect((await post({ name: "V4", branchId: 999 })).body).toEqual({ error: "Filial topilmadi" });
    expect((await post({ name: "V5", branchId: "x" })).body).toEqual({ error: "Filial noto'g'ri" });
  });

  it("PATCH: filial bilan javob; nom takrori; 404", async () => {
    const r = await prisma.room.create({ data: { name: "Patch room", capacity: 10, branchId: 1 } });
    let res = await http().patch(`/api/rooms/${r.id}`).set(bearer(ceo)).send({ name: "Renamed", capacity: 12, branchId: 3 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: r.id, name: "Renamed", capacity: 12, branchId: 3, branch: { id: 3, name: "West Branch" } });
    res = await http().patch(`/api/rooms/${r.id}`).set(bearer(ceo)).send({ name: "9-xona" }); // West Branch'da "9-xona" bor
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Bu filialda bunday nomli xona bor" });
    res = await http().patch(`/api/rooms/${r.id}`).set(bearer(ceo)).send({ branchId: null });
    expect(res.body.branch).toBeNull();
    res = await http().patch("/api/rooms/99999").set(bearer(ceo)).send({ name: "x" });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Xona topilmadi" });
  });

  it("PATCH: sig'imni guruhdagi faol o'quvchilardan kamaytirib bo'lmaydi", async () => {
    // 5-xona (id 5): "KIDS English" — 11 faol o'quvchi
    let res = await http().patch("/api/rooms/5").set(bearer(ceo)).send({ capacity: 10 });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: `"KIDS English" guruhida o'quvchilar soni yangi sig'imdan ko'p` });
    res = await http().patch("/api/rooms/5").set(bearer(ceo)).send({ capacity: 11 });
    expect(res.status).toBe(200);
    expect(res.body.capacity).toBe(11);
    // o'chirilgan (soft-delete) o'quvchi hisobga olinmaydi
    const enr = await prisma.enrollment.findFirstOrThrow({ where: { groupId: 1, active: true }, orderBy: { id: "asc" } });
    await prisma.student.update({ where: { id: enr.studentId }, data: { deletedAt: new Date() } });
    res = await http().patch("/api/rooms/5").set(bearer(ceo)).send({ capacity: 10 });
    expect(res.status).toBe(200);
    await prisma.student.update({ where: { id: enr.studentId }, data: { deletedAt: null } });
    await prisma.room.update({ where: { id: 5 }, data: { capacity: 20 } });
  });

  it("ruxsatlar: manager o'zgartira oladi, o'chira olmaydi; accountant/teacher hech narsa", async () => {
    for (const role of ROLES) {
      const u = await asRole(role);
      const create = await http().post("/api/rooms").set(bearer(u.token)).send({ name: `RP ${role}`, branchId: 1 });
      const canManage = ["ceo", "admin", "manager"].includes(role);
      expect(create.status, `create ${role}`).toBe(canManage ? 200 : 403);
      const target = await prisma.room.create({ data: { name: `Target ${role}`, branchId: 1 } });
      expect((await http().patch(`/api/rooms/${target.id}`).set(bearer(u.token)).send({ capacity: 9 })).status, `patch ${role}`).toBe(canManage ? 200 : 403);
      const del = await http().delete(`/api/rooms/${target.id}`).set(bearer(u.token));
      const canDelete = ["ceo", "admin"].includes(role);
      expect(del.status, `delete ${role}`).toBe(canDelete ? 204 : 403);
      if (!canDelete) {
        expect(del.body).toEqual(FORBIDDEN);
        await prisma.room.delete({ where: { id: target.id } });
      }
    }
  });

  it("DELETE: guruhlar xonasiz qoladi (room_id NULL); 404", async () => {
    let res = await http().delete("/api/rooms/5").set(bearer(ceo));
    expect(res.status).toBe(204);
    expect((await prisma.group.findUniqueOrThrow({ where: { id: 1 } })).roomId).toBeNull();
    res = await http().delete("/api/rooms/5").set(bearer(ceo));
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Xona topilmadi" });
  });
});
