// Guruhlar (mock: routes.ts "— Guruhlar —"):
//   GET    /groups                      ANY      ?status &branchId &teacherId (o'qituvchi faqat o'z guruhlarini ko'radi)
//   GET    /groups/:id                  ANY      (o'qituvchi uchun faqat o'zinikini; aks holda 404 "Guruh topilmadi")
//   POST   /groups                      MANAGE
//   PATCH  /groups/:id                  MANAGE   (xona sig'imi tekshiruvi: 409 "Xona sig'imi to'lgan")
//   DELETE /groups/:id                  ADMINS   (enrollment/attendance/grades — FK CASCADE; charges/reminders.group_id — FK SET NULL)
//   POST   /groups/:id/students         MANAGE   (assertRoomFree + enroll, bitta tranzaksiyada, guruh qatori qulflangan)
//   DELETE /groups/:id/students/:sid    MANAGE   (enrollment.active=false, leftAt=hozir; javob — serializeGroup, 204 EMAS)
import { Router } from "express";
import type { GroupStatus, Prisma } from "@prisma/client";
import { prisma, type Db } from "../db";
import { ADMINS, ANY, GROUP_STATUSES, MANAGE } from "../lib/constants";
import { dayDate } from "../lib/dates";
import { assertRoomFree, enroll, lockGroup } from "../lib/enroll";
import { countActiveStudents } from "../lib/enrollments";
import { fail } from "../lib/errors";
import { groupFields, groupInclude, groupWriteData, serializeGroup, visibleGroupsWhere } from "../lib/groups";
import { route } from "../lib/route";
import { liveStudent } from "../lib/students";
import { paramId, queryId } from "../lib/validate";

export const groupsRouter = Router();

const NOT_FOUND = "Guruh topilmadi";

const loadGroup = (id: number, db: Db = prisma, where: Prisma.GroupWhereInput = {}) =>
  db.group.findFirst({ where: { id, ...where }, include: groupInclude });

/** Hozirgina yozilgan guruhni serializatsiya qiladi (shu tranzaksiyada mavjud bo'lishi shart) */
const groupOut = async (id: number, db: Db) => serializeGroup((await loadGroup(id, db)) ?? fail(404, NOT_FOUND));

groupsRouter.get("/", route(ANY, async (c) => {
  const { status } = c.query;
  const bid = queryId(c.query.branchId);
  const tid = queryId(c.query.teacherId);
  if (bid === null || tid === null) return [];
  if (status && !(GROUP_STATUSES as readonly string[]).includes(status)) return [];
  const rows = await prisma.group.findMany({
    where: {
      AND: [
        visibleGroupsWhere(c.user),
        ...(status ? [{ status: status as GroupStatus }] : []),
        ...(bid ? [{ branchId: bid }] : []),
        ...(tid ? [{ teacherId: tid }] : []),
      ],
    },
    include: groupInclude,
    orderBy: { id: "asc" },
  });
  return rows.map(serializeGroup);
}));

groupsRouter.get("/:id", route(ANY, async (c) => {
  const id = paramId(c.params.id);
  const g = id === null ? null : await loadGroup(id, prisma, visibleGroupsWhere(c.user));
  if (!g) return fail(404, NOT_FOUND);
  return serializeGroup(g);
}));

groupsRouter.post("/", route(MANAGE, async (c) => {
  const f = await groupFields(c.body, null);
  const g = await prisma.group.create({
    data: {
      name: f.name!, badge: f.badge ?? "", badgeColor: f.badgeColor ?? "blue",
      startDate: dayDate(f.startDate!), endDate: dayDate(f.endDate!), days: f.days ?? "Odd days",
      lessonStartTime: f.lessonStartTime ?? "09:00", price: BigInt(f.price ?? 0), status: f.status ?? "Active", tags: f.tags ?? [],
      courseId: f.courseId!, teacherId: f.teacherId!, roomId: f.roomId ?? null, branchId: f.branchId ?? null,
    },
    select: { id: true },
  });
  return groupOut(g.id, prisma);
}));

groupsRouter.patch("/:id", route(MANAGE, async (c) => {
  const id = paramId(c.params.id);
  const g = id === null ? null : await prisma.group.findUnique({ where: { id } });
  if (!g) return fail(404, NOT_FOUND);
  const f = await groupFields(c.body, g);
  return prisma.$transaction(async (tx) => {
    (await lockGroup(tx, g.id)) ?? fail(404, NOT_FOUND);
    // Kichikroq xonaga o'tkazilganda o'quvchilar sig'ishi kerak
    if (f.roomId) {
      const room = await tx.room.findUnique({ where: { id: f.roomId }, select: { capacity: true } });
      if (room && (await countActiveStudents(g.id, tx)) > room.capacity) fail(409, "Xona sig'imi to'lgan");
    }
    await tx.group.update({ where: { id: g.id }, data: groupWriteData(f) });
    return groupOut(g.id, tx);
  });
}));

groupsRouter.delete("/:id", route(ADMINS, async (c) => {
  const id = paramId(c.params.id);
  // enrollments/attendance/grades — ON DELETE CASCADE; charges/reminders.group_id — ON DELETE SET NULL (tarixiy yozuvlar saqlanadi)
  const { count } = id === null ? { count: 0 } : await prisma.group.deleteMany({ where: { id } });
  if (count === 0) fail(404, NOT_FOUND);
}));

groupsRouter.post("/:id/students", route(MANAGE, async (c) => {
  const gid = paramId(c.params.id);
  if (gid === null) return fail(404, NOT_FOUND);
  const sid = paramId(c.body.studentId);
  return prisma.$transaction(async (tx) => {
    const g = (await lockGroup(tx, gid)) ?? fail(404, NOT_FOUND);
    if (sid === null || !(await liveStudent(sid, tx))) fail(404, "O'quvchi topilmadi");
    await assertRoomFree(g, sid, tx);
    await enroll(tx, g, sid);
    return groupOut(gid, tx);
  });
}));

groupsRouter.delete("/:id/students/:sid", route(MANAGE, async (c) => {
  const gid = paramId(c.params.id);
  if (gid === null || !(await prisma.group.findUnique({ where: { id: gid }, select: { id: true } }))) fail(404, NOT_FOUND);
  const sid = paramId(c.params.sid);
  const e = sid === null ? null : await prisma.enrollment.findUnique({ where: { studentId_groupId: { studentId: sid, groupId: gid } }, select: { id: true } });
  if (!e) fail(404, "Yozuv topilmadi");
  // Enrollment o'chmaydi: active=false, leftAt=hozir (allaqachon chiqqan bo'lsa o'zgarmaydi)
  await prisma.enrollment.updateMany({ where: { id: e.id, active: true }, data: { active: false, leftAt: new Date() } });
  return groupOut(gid, prisma);
}));
