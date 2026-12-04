// Katalog: GET /branches; /courses CRUD; /rooms CRUD  (mock: routes.ts "— Filial / kurs / xona —")
// Bu router "/" ga ulanadi (yo'llar to'liq: /branches, /courses, /rooms).
import { Router } from "express";
import type { Course, Prisma } from "@prisma/client";
import { prisma } from "../db";
import { ADMINS, ANY, MANAGE } from "../lib/constants";
import { dayStr } from "../lib/dates";
import { activeLiveEnrollment } from "../lib/enrollments";
import { fail } from "../lib/errors";
import { isUniqueViolation } from "../lib/prisma-errors";
import { route } from "../lib/route";
import { num, refName } from "../lib/serializers";
import { intIn, isBlank, money, optText, paramId, queryId, text } from "../lib/validate";
import { branchRef } from "./refs";

export const catalogRouter = Router();

/* ───────── Filiallar ───────── */

catalogRouter.get("/branches", route(ANY, async () => {
  const rows = await prisma.branch.findMany({ orderBy: { id: "asc" } });
  return rows.map((b) => ({ id: b.id, name: b.name, address: b.address, phone: b.phone }));
}));

/* ───────── Kurslar ───────── */

type CourseData = {
  name?: string; code?: string | null; price?: number; color?: string; lessonDuration?: string; courseDuration?: number; description?: string;
};

/** Kurs qatori (POST/PATCH javobi): mock'da `CourseRow` aynan shu maydonlar */
const courseRow = (co: Course) => ({
  id: co.id, name: co.name, code: co.code, price: num(co.price), color: co.color,
  lessonDuration: co.lessonDuration, courseDuration: co.courseDuration, description: co.description,
});

const courseListInclude = {
  groups: {
    orderBy: { id: "asc" },
    include: {
      teacher: { select: { id: true, fullName: true } },
      _count: { select: { enrollments: { where: activeLiveEnrollment } } },
    },
  },
} satisfies Prisma.CourseInclude;

/** Dars davomiyligi ("90 minutes"): jadval hisoblari uchun 10–480 daqiqa */
const lessonDurationOf = (v: unknown): string => {
  const t = text(v, "Dars davomiyligi", 1, 30);
  const n = parseInt(t, 10);
  if (!Number.isInteger(n) || n < 10 || n > 480) fail(400, "Dars davomiyligi 10 dan 480 daqiqagacha bo'lishi kerak");
  return t;
};

async function courseFields(b: Record<string, unknown>, base: { id: number } | null): Promise<CourseData> {
  const out: CourseData = {};
  // Kurslar soni kichik: nom/kod takrorini xotirada, mock'dagidek (katta-kichik harfga e'tiborsiz) tekshiramiz
  const all = await prisma.course.findMany({ select: { id: true, name: true, code: true } });
  if (!base || b.name !== undefined) {
    const name = text(b.name, "Kurs nomi", 1, 80);
    if (all.some((x) => x.id !== base?.id && x.name.toLowerCase() === name.toLowerCase())) fail(409, "Bunday nomli kurs allaqachon mavjud");
    out.name = name;
  }
  if (b.code !== undefined) {
    out.code = optText(b.code, "Kurs kodi", 20);
    if (out.code && all.some((x) => x.id !== base?.id && x.code === out.code)) fail(409, "Bunday kodli kurs allaqachon mavjud");
  }
  if (b.price !== undefined) out.price = money(b.price, "Narx", true);
  if (b.color !== undefined) out.color = text(b.color, "Rang", 1, 20);
  if (b.lessonDuration !== undefined) out.lessonDuration = lessonDurationOf(b.lessonDuration);
  if (b.courseDuration !== undefined) out.courseDuration = intIn(b.courseDuration, "Kurs davomiyligi (oy)", 1, 60);
  if (b.description !== undefined) out.description = optText(b.description, "Tavsif", 1000) ?? "";
  return out;
}

const toCourseData = (f: CourseData): Prisma.CourseUncheckedUpdateInput => ({
  ...(f.name !== undefined ? { name: f.name } : {}),
  ...(f.code !== undefined ? { code: f.code } : {}),
  ...(f.price !== undefined ? { price: BigInt(f.price) } : {}),
  ...(f.color !== undefined ? { color: f.color } : {}),
  ...(f.lessonDuration !== undefined ? { lessonDuration: f.lessonDuration } : {}),
  ...(f.courseDuration !== undefined ? { courseDuration: f.courseDuration } : {}),
  ...(f.description !== undefined ? { description: f.description } : {}),
});

catalogRouter.get("/courses", route(ANY, async () => {
  const rows = await prisma.course.findMany({ orderBy: { id: "asc" }, include: courseListInclude });
  return rows.map((co) => {
    const groups = co.groups.map((g) => ({
      id: g.id, name: g.name, days: g.days, lessonStartTime: g.lessonStartTime, startDate: dayStr(g.startDate), endDate: dayStr(g.endDate),
      teacher: { id: g.teacher.id, fullName: g.teacher.fullName },
      students: g._count.enrollments,
    }));
    return { ...courseRow(co), students: groups.reduce((s, g) => s + g.students, 0), groups };
  });
}));

catalogRouter.post("/courses", route(MANAGE, async (c) => {
  const f = await courseFields(c.body, null);
  const co = await prisma.course.create({
    data: {
      name: f.name!,
      code: f.code ?? null,
      price: BigInt(f.price ?? 0),
      color: f.color ?? "#4f7cff",
      lessonDuration: f.lessonDuration ?? "90 minutes",
      courseDuration: f.courseDuration ?? 6,
      description: f.description ?? "",
    },
  });
  return courseRow(co);
}));

catalogRouter.patch("/courses/:id", route(MANAGE, async (c) => {
  const id = paramId(c.params.id);
  const co = id === null ? null : await prisma.course.findUnique({ where: { id } });
  if (!co) return fail(404, "Kurs topilmadi");
  const f = await courseFields(c.body, co);
  return courseRow(await prisma.course.update({ where: { id: co.id }, data: toCourseData(f) }));
}));

catalogRouter.delete("/courses/:id", route(ADMINS, async (c) => {
  const id = paramId(c.params.id);
  if (id === null || !(await prisma.course.findUnique({ where: { id }, select: { id: true } }))) fail(404, "Kurs topilmadi");
  if ((await prisma.group.count({ where: { courseId: id } })) > 0) fail(409, "Bu kursga guruhlar bog'langan. Avval guruhlarni o'chiring.");
  // leads.course_id — ON DELETE SET NULL
  await prisma.course.delete({ where: { id } });
}));

/* ───────── Xonalar ───────── */

type RoomWithBranch = Prisma.RoomGetPayload<{ include: { branch: { select: { id: true; name: true } } } }>;
const roomInclude = { branch: { select: { id: true, name: true } } } satisfies Prisma.RoomInclude;

/** GET va PATCH javobi (filial havolasi bilan) */
const roomOut = (r: RoomWithBranch) => ({ id: r.id, name: r.name, capacity: r.capacity, branchId: r.branchId, branch: refName(r.branch) });

catalogRouter.get("/rooms", route(ANY, async (c) => {
  const bid = queryId(c.query.branchId);
  if (bid === null) return [];
  const rows = await prisma.room.findMany({ where: bid ? { branchId: bid } : {}, include: roomInclude, orderBy: { id: "asc" } });
  return rows.map(roomOut);
}));

/** Xona nomi shu filialda band emasmi (katta-kichik harfga e'tiborsiz; filialsiz xonalar ham bir-biri bilan taqqoslanadi) */
const roomNameTaken = async (name: string, branchId: number | null, exceptId?: number) => {
  const same = await prisma.room.findMany({ where: { branchId }, select: { id: true, name: true } });
  return same.some((x) => x.id !== exceptId && x.name.toLowerCase() === name.toLowerCase());
};

catalogRouter.post("/rooms", route(MANAGE, async (c) => {
  const b = c.body;
  const name = text(b.name, "Xona nomi", 1, 40);
  const branchId = await branchRef(b.branchId);
  const capacity = isBlank(b.capacity) ? 20 : intIn(b.capacity, "Sig'im", 1, 500);
  if (await roomNameTaken(name, branchId)) fail(409, "Bu filialda bunday nomli xona bor");
  // Mock'da POST filial havolasisiz qator qaytaradi
  const r = await prisma.room.create({ data: { name, capacity, branchId } });
  return { id: r.id, name: r.name, capacity: r.capacity, branchId: r.branchId };
}));

catalogRouter.patch("/rooms/:id", route(MANAGE, async (c) => {
  const id = paramId(c.params.id);
  const r = id === null ? null : await prisma.room.findUnique({ where: { id } });
  if (!r) return fail(404, "Xona topilmadi");
  const b = c.body;
  const patch: Prisma.RoomUncheckedUpdateInput = {};
  let capacity: number | undefined;
  if (b.name !== undefined) patch.name = text(b.name, "Xona nomi", 1, 40);
  if (b.capacity !== undefined) {
    capacity = intIn(b.capacity, "Sig'im", 1, 500);
    patch.capacity = capacity;
  }
  if (b.branchId !== undefined) patch.branchId = await branchRef(b.branchId);
  const name = (patch.name as string | undefined) ?? r.name;
  const branchId = patch.branchId !== undefined ? (patch.branchId as number | null) : r.branchId;
  if (await roomNameTaken(name, branchId, r.id)) fail(409, "Bu filialda bunday nomli xona bor");
  if (capacity !== undefined) {
    const groups = await prisma.group.findMany({
      where: { roomId: r.id },
      orderBy: { id: "asc" },
      select: { name: true, _count: { select: { enrollments: { where: activeLiveEnrollment } } } },
    });
    const over = groups.find((g) => g._count.enrollments > capacity!);
    if (over) fail(409, `"${over.name}" guruhida o'quvchilar soni yangi sig'imdan ko'p`);
  }
  try {
    return roomOut(await prisma.room.update({ where: { id: r.id }, data: patch, include: roomInclude }));
  } catch (e) {
    if (isUniqueViolation(e)) fail(409, "Bu filialda bunday nomli xona bor");
    throw e;
  }
}));

catalogRouter.delete("/rooms/:id", route(ADMINS, async (c) => {
  const id = paramId(c.params.id);
  if (id === null || !(await prisma.room.findUnique({ where: { id }, select: { id: true } }))) fail(404, "Xona topilmadi");
  // groups.room_id — ON DELETE SET NULL: guruhlar xonasiz qoladi
  await prisma.room.delete({ where: { id } });
}));
