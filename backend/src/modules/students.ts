// O'quvchilar (mock: routes.ts "— O'quvchilar —"):
//   GET    /students                    ANY      ?q &groupId &debtors=1 (o'qituvchi faqat o'z guruhlari o'quvchilarini ko'radi); id bo'yicha kamayish
//   GET    /students/:id                ANY      (to'lov tarixi faqat FINANCE rollariga; o'qituvchi uchun begona o'quvchi 404)
//   POST   /students                    MANAGE   (ixtiyoriy groupId: bitta tranzaksiyada yaratish + sig'im tekshiruvi + yozish)
//   PATCH  /students/:id                MANAGE
//   DELETE /students/:id                MANAGE   (to'lov/yechim tarixi bor -> deletedAt; aks holda qattiq o'chirish)
//   POST   /students/bulk-delete        MANAGE   (removeStudents; javob { deleted })
import { Router } from "express";
import type { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { ANY, FINANCE, MANAGE } from "../lib/constants";
import { dayDate, dayStr } from "../lib/dates";
import { assertRoomFree, enroll, lockGroup } from "../lib/enroll";
import { fail } from "../lib/errors";
import { route } from "../lib/route";
import { matchesQuery, normQuery } from "../lib/search";
import { num } from "../lib/serializers";
import {
  findDuplicateStudent, liveStudent, lockStudentIdentity, reloadStudent, removeStudents, serializeStudent, studentInclude,
} from "../lib/students";
import { idOf, isBlank, optDay, optText, paramId, phoneOf, queryId, text } from "../lib/validate";
import { branchRef } from "./refs";

export const studentsRouter = Router();

const NOT_FOUND = "O'quvchi topilmadi";

studentsRouter.get("/", route(ANY, async (c) => {
  const t = normQuery(c.query.q);
  const gid = queryId(c.query.groupId);
  if (gid === null) return [];
  const and: Prisma.StudentWhereInput[] = [{ deletedAt: null }];
  if (c.query.debtors === "1") and.push({ balance: { lt: 0n } });
  if (gid) and.push({ enrollments: { some: { groupId: gid, active: true } } });
  if (c.user.role === "teacher") and.push({ enrollments: { some: { active: true, group: { teacherId: c.user.id } } } });
  const where: Prisma.StudentWhereInput = { AND: and };

  let ids: number[] | null = null;
  if (t) {
    // Qidiruv (ism / formatlangan telefon) mock'dagidek kodda; avval yengil ro'yxat, keyin faqat mosini to'liq yuklaymiz
    const light = await prisma.student.findMany({ where, select: { id: true, fullName: true, phone: true } });
    ids = light.filter((s) => matchesQuery(t, s.fullName, s.phone)).map((s) => s.id);
    if (ids.length === 0) return [];
  }
  const rows = await prisma.student.findMany({
    where: ids ? { id: { in: ids } } : where,
    include: studentInclude,
    orderBy: { id: "desc" },
  });
  return rows.map(serializeStudent);
}));

studentsRouter.get("/:id", route(ANY, async (c) => {
  const id = paramId(c.params.id);
  const s = id === null ? null : await prisma.student.findFirst({
    where: {
      id,
      deletedAt: null,
      ...(c.user.role === "teacher" ? { enrollments: { some: { active: true, group: { teacherId: c.user.id } } } } : {}),
    },
    include: studentInclude,
  });
  if (!s) return fail(404, NOT_FOUND);
  // To'lov tarixini faqat moliya rollari ko'radi
  const payments = !FINANCE.includes(c.user.role)
    ? []
    : (await prisma.payment.findMany({ where: { studentId: s.id }, orderBy: [{ date: "desc" }, { id: "desc" }] }))
        .map((p) => ({ id: p.id, amount: num(p.amount), method: p.method, date: dayStr(p.date), comment: p.comment }));
  return { ...serializeStudent(s), payments };
}));

studentsRouter.post("/", route(MANAGE, async (c) => {
  const b = c.body;
  const fullName = text(b.fullName, "Ism", 2, 80);
  const phone = phoneOf(b.phone);
  let gid: number | null = null;
  if (!isBlank(b.groupId)) {
    gid = paramId(b.groupId);
    if (gid === null || !(await prisma.group.findUnique({ where: { id: gid }, select: { id: true } }))) fail(404, "Guruh topilmadi");
  }
  if (await findDuplicateStudent(prisma, phone, fullName)) fail(409, "Bunday ism va telefonli o'quvchi allaqachon mavjud");
  const phone2 = optText(b.phone2, "Qo'shimcha telefon", 30);
  const dob = optDay(b.dob, "Tug'ilgan sana");
  const gender = optText(b.gender, "Jins", 20);
  const comment = optText(b.comment, "Izoh", 5000);
  const active = typeof b.active === "boolean" ? b.active : true;
  const branchId = isBlank(b.branchId) ? c.user.branchId : await branchRef(b.branchId);

  return prisma.$transaction(async (tx) => {
    // Bir vaqtdagi ikki so'rov bir xil ism+telefonni ikki marta yaratmasligi uchun: qulf + qayta tekshiruv
    await lockStudentIdentity(tx, phone);
    if (await findDuplicateStudent(tx, phone, fullName)) fail(409, "Bunday ism va telefonli o'quvchi allaqachon mavjud");
    const group = gid === null ? null : ((await lockGroup(tx, gid)) ?? fail(404, "Guruh topilmadi"));
    if (group) await assertRoomFree(group, -1, tx);
    const s = await tx.student.create({
      data: { fullName, phone, phone2, dob: dob ? dayDate(dob) : null, gender, comment, balance: 0n, active, branchId },
      select: { id: true },
    });
    if (group) await enroll(tx, group, s.id);
    return serializeStudent(await reloadStudent(s.id, tx));
  });
}));

studentsRouter.patch("/:id", route(MANAGE, async (c) => {
  const id = paramId(c.params.id);
  const s = id === null ? null : await liveStudent(id);
  if (!s) return fail(404, NOT_FOUND);
  const b = c.body;
  const patch: Prisma.StudentUncheckedUpdateInput = {};
  if (b.fullName !== undefined) patch.fullName = text(b.fullName, "Ism", 2, 80);
  if (b.phone !== undefined) patch.phone = phoneOf(b.phone);
  if (b.phone2 !== undefined) patch.phone2 = optText(b.phone2, "Qo'shimcha telefon", 30);
  if (b.dob !== undefined) {
    const d = optDay(b.dob, "Tug'ilgan sana");
    patch.dob = d ? dayDate(d) : null;
  }
  if (b.gender !== undefined) patch.gender = optText(b.gender, "Jins", 20);
  if (b.comment !== undefined) patch.comment = optText(b.comment, "Izoh", 5000);
  if (b.active !== undefined) {
    if (typeof b.active !== "boolean") fail(400, "Holat noto'g'ri");
    patch.active = b.active;
  }
  if (b.branchId !== undefined) patch.branchId = await branchRef(b.branchId);
  // Balans bu yerda o'zgarmaydi (faqat to'lov/yechim yozuvlari orqali)
  const updated = await prisma.student.update({ where: { id: s.id }, data: patch, include: studentInclude });
  return serializeStudent(updated);
}));

studentsRouter.delete("/:id", route(MANAGE, async (c) => {
  const id = paramId(c.params.id);
  if (id === null || !(await liveStudent(id))) fail(404, NOT_FOUND);
  await removeStudents([id]);
}));

studentsRouter.post("/bulk-delete", route(MANAGE, async (c) => {
  const raw: unknown = c.body.ids;
  if (!Array.isArray(raw)) fail(400, "O'quvchilar ro'yxati kerak");
  if (raw.length > 500) fail(400, "Bir vaqtda 500 tadan ortiq o'quvchini o'chirib bo'lmaydi");
  const ids = raw.map((v: unknown) => idOf(v, "O'quvchi"));
  return { deleted: await removeStudents(ids) };
}));
