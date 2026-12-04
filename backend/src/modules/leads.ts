// Lead'lar (mock: routes.ts "— Lead'lar —"). Hammasi MANAGE (ochiq POST /public/applications — src/modules/public.ts da):
//   GET    /leads                       ?status &q   (id kamayish tartibida)
//   POST   /leads
//   PATCH  /leads/:id
//   DELETE /leads/:id
//   POST   /leads/:id/convert           lead -> o'quvchi (+ixtiyoriy groupId), BITTA tranzaksiyada; javob — serializeStudent
import { Router } from "express";
import type { LeadStatus, Prisma } from "@prisma/client";
import { prisma } from "../db";
import { LEAD_STATUSES, MANAGE } from "../lib/constants";
import { assertRoomFree, enroll, lockGroup } from "../lib/enroll";
import { fail } from "../lib/errors";
import { route } from "../lib/route";
import { matchesQuery, normQuery } from "../lib/search";
import { refName } from "../lib/serializers";
import { findDuplicateStudent, lockStudentIdentity, reloadStudent, serializeStudent } from "../lib/students";
import { isBlank, normPhone, optText, paramId, pick, text } from "../lib/validate";
import { branchRef, courseRef } from "./refs";

export const leadsRouter = Router();

const NOT_FOUND = "Lead topilmadi";

const leadInclude = {
  course: { select: { id: true, name: true } },
  branch: { select: { id: true, name: true } },
} satisfies Prisma.LeadInclude;
type LeadRow = Prisma.LeadGetPayload<{ include: typeof leadInclude }>;

/** mock: leadOut — { ...LeadRow, course, branch } */
const leadOut = (l: LeadRow) => ({
  id: l.id, name: l.name, phone: l.phone, source: l.source, status: l.status, comment: l.comment,
  courseId: l.courseId, branchId: l.branchId, createdAt: l.createdAt.toISOString(),
  course: refName(l.course), branch: refName(l.branch),
});

leadsRouter.get("/", route(MANAGE, async (c) => {
  const { status } = c.query;
  if (status && !(LEAD_STATUSES as readonly string[]).includes(status)) return [];
  const t = normQuery(c.query.q);
  const rows = await prisma.lead.findMany({
    where: status ? { status: status as LeadStatus } : {},
    include: leadInclude,
    orderBy: { id: "desc" },
  });
  return rows.filter((l) => matchesQuery(t, l.name, l.phone)).map(leadOut);
}));

leadsRouter.post("/", route(MANAGE, async (c) => {
  const b = c.body;
  const name = text(b.name, "Ism", 2, 80);
  const phone = normPhone(b.phone) || "—";
  const source = optText(b.source, "Manba", 60);
  const status = isBlank(b.status) ? "new" : pick(b.status, LEAD_STATUSES, "Holat");
  const comment = optText(b.comment, "Izoh", 5000);
  const courseId = await courseRef(b.courseId);
  const branchId = isBlank(b.branchId) ? c.user.branchId : await branchRef(b.branchId);
  const l = await prisma.lead.create({ data: { name, phone, source, status, comment, courseId, branchId }, include: leadInclude });
  return leadOut(l);
}));

leadsRouter.patch("/:id", route(MANAGE, async (c) => {
  const id = paramId(c.params.id);
  const l = id === null ? null : await prisma.lead.findUnique({ where: { id }, select: { id: true } });
  if (!l) return fail(404, NOT_FOUND);
  const b = c.body;
  const patch: Prisma.LeadUncheckedUpdateInput = {};
  if (b.name !== undefined) patch.name = text(b.name, "Ism", 2, 80);
  if (b.phone !== undefined) patch.phone = normPhone(b.phone) || "—";
  if (b.source !== undefined) patch.source = optText(b.source, "Manba", 60);
  if (b.status !== undefined) patch.status = pick(b.status, LEAD_STATUSES, "Holat");
  if (b.comment !== undefined) patch.comment = optText(b.comment, "Izoh", 5000);
  if (b.courseId !== undefined) patch.courseId = await courseRef(b.courseId);
  if (b.branchId !== undefined) patch.branchId = await branchRef(b.branchId);
  return leadOut(await prisma.lead.update({ where: { id: l.id }, data: patch, include: leadInclude }));
}));

leadsRouter.delete("/:id", route(MANAGE, async (c) => {
  const id = paramId(c.params.id);
  const { count } = id === null ? { count: 0 } : await prisma.lead.deleteMany({ where: { id } });
  if (count === 0) fail(404, NOT_FOUND);
}));

const ALREADY_CONVERTED = "Bu lead allaqachon o'quvchiga aylantirilgan";

leadsRouter.post("/:id/convert", route(MANAGE, async (c) => {
  const id = paramId(c.params.id);
  const l = id === null ? null : await prisma.lead.findUnique({ where: { id } });
  if (!l) return fail(404, NOT_FOUND);
  if (l.status === "converted") fail(409, ALREADY_CONVERTED);
  let gid: number | null = null;
  if (!isBlank(c.body.groupId)) {
    gid = paramId(c.body.groupId);
    if (gid === null || !(await prisma.group.findUnique({ where: { id: gid }, select: { id: true } }))) fail(404, "Guruh topilmadi");
  }
  const phone = /^\d{9}$/.test(l.phone) ? l.phone : ""; // "—" kabi to'ldirgich telefon o'quvchiga o'tmaydi

  return prisma.$transaction(async (tx) => {
    // Bir vaqtdagi ikki convert bitta lead'dan ikkita o'quvchi yaratmasligi uchun: holatni atomik "egallaymiz" (qator qulflanadi)
    const claimed = await tx.lead.updateMany({ where: { id: l.id, status: { not: "converted" } }, data: { status: "converted" } });
    if (claimed.count === 0) fail(409, ALREADY_CONVERTED);
    // Shu ism va telefonli o'quvchi bor bo'lsa — yangisini yaratmaymiz (dublikat bo'lmasin)
    if (phone) await lockStudentIdentity(tx, phone);
    const same = phone ? await findDuplicateStudent(tx, phone, l.name) : null;
    const group = gid === null ? null : ((await lockGroup(tx, gid)) ?? fail(404, "Guruh topilmadi"));
    if (group) await assertRoomFree(group, same?.id ?? -1, tx);
    const studentId = same
      ? same.id
      : (await tx.student.create({
          data: { fullName: l.name, phone, phone2: null, dob: null, gender: null, comment: l.comment, balance: 0n, active: true, branchId: l.branchId },
          select: { id: true },
        })).id;
    if (group) await enroll(tx, group, studentId);
    return serializeStudent(await reloadStudent(studentId, tx));
  });
}));
