// Guruh yordamchilari (mock: routes.ts — groupRefs / serializeGroup / visibleGroups / groupFields).
// groups, students, leads (va keyinchalik courses/dashboard) modullari ishlatadi — nomlarni o'zgartirmang.
import type { BadgeColor, Group, GroupStatus, Prisma } from "@prisma/client";
import { BADGE_COLORS, GROUP_STATUSES } from "./constants";
import { dayDate, dayStr } from "./dates";
import { fail } from "./errors";
import { num, refName, type UserRow } from "./serializers";
import { idOf, isBlank, money, optText, pick, tagsOf, text, timeOf, dayOf } from "./validate";
import { prisma } from "../db";
import { branchRef } from "../modules/refs";

/** Guruhning kurs / o'qituvchi / xona / filial havolalari (bitta so'rovda) */
export const groupRefsInclude = {
  course: { select: { id: true, name: true, color: true } },
  teacher: { select: { id: true, fullName: true } },
  room: { select: { id: true, name: true, capacity: true } },
  branch: { select: { id: true, name: true } },
} satisfies Prisma.GroupInclude;

/**
 * Guruhni serializatsiya qilish uchun include: havolalar + o'chirilmagan o'quvchilarning BARCHA a'zoliklari
 * (chiqib ketganlari ham — `enrolled:false`), a'zolik id'si bo'yicha o'sish tartibida (mock'dagi enrollments tartibi).
 */
export const groupInclude = {
  ...groupRefsInclude,
  enrollments: {
    where: { student: { deletedAt: null } },
    orderBy: { id: "asc" },
    include: { student: { select: { id: true, fullName: true, phone: true, balance: true, active: true } } },
  },
} satisfies Prisma.GroupInclude;
export type GroupRow = Prisma.GroupGetPayload<{ include: typeof groupInclude }>;

interface GroupRefsSource {
  courseId: number;
  teacherId: number;
  course?: { id: number; name: string; color: string } | null;
  teacher?: { id: number; fullName: string } | null;
  room?: { id: number; name: string; capacity: number } | null;
  branch?: { id: number; name: string } | null;
}

/** mock: groupRefs — bog'liqlik uzilgan bo'lsa ham javob sinmaydi ("—" / "#94a3b8") */
export function groupRefs(g: GroupRefsSource) {
  return {
    course: { id: g.courseId, name: g.course?.name ?? "—", color: g.course?.color ?? "#94a3b8" },
    teacher: { id: g.teacherId, fullName: g.teacher?.fullName ?? "—" },
    room: g.room ? { id: g.room.id, name: g.room.name, capacity: g.room.capacity } : null,
    branch: refName(g.branch),
  };
}

/** mock: serializeGroup (ApiGroup) */
export function serializeGroup(g: GroupRow) {
  const refs = groupRefs(g);
  const students = g.enrollments.map((e) => ({
    id: e.student.id,
    fullName: e.student.fullName,
    phone: e.student.phone,
    balance: num(e.student.balance),
    active: e.active && e.student.active,
    enrolled: e.active,
    joinedAt: e.joinedAt.toISOString(),
    leftAt: e.active ? null : (e.leftAt?.toISOString() ?? null),
  }));
  return {
    id: g.id, name: g.name, badge: g.badge, badgeColor: g.badgeColor, startDate: dayStr(g.startDate), endDate: dayStr(g.endDate),
    days: g.days, lessonStartTime: g.lessonStartTime, price: num(g.price), status: g.status, tags: g.tags,
    courseId: g.courseId, course: refs.course,
    teacherId: g.teacherId, teacher: refs.teacher,
    roomId: g.roomId, room: refs.room,
    branchId: g.branchId, branch: refs.branch,
    studentCount: students.filter((s) => s.enrolled).length, students,
  };
}

/** mock: visibleGroups — o'qituvchi faqat o'z guruhlarini ko'radi */
export const visibleGroupsWhere = (user: Pick<UserRow, "id" | "role">): Prisma.GroupWhereInput =>
  user.role === "teacher" ? { teacherId: user.id } : {};

/** Tekshirilgan guruh maydonlari (POST: hammasi mavjud emas, faqat majburiylari; PATCH: faqat yuborilganlari) */
export interface GroupData {
  name?: string;
  badge?: string;
  badgeColor?: BadgeColor;
  startDate?: string;
  endDate?: string;
  days?: string;
  lessonStartTime?: string;
  price?: number;
  status?: GroupStatus;
  tags?: string[];
  courseId?: number;
  teacherId?: number;
  roomId?: number | null;
  branchId?: number | null;
}

/** Tekshirilgan maydonlarni Prisma `update` ma'lumotiga o'giradi (faqat berilganlari) */
export function groupWriteData(f: GroupData): Prisma.GroupUncheckedUpdateInput {
  const d: Prisma.GroupUncheckedUpdateInput = {};
  if (f.name !== undefined) d.name = f.name;
  if (f.badge !== undefined) d.badge = f.badge;
  if (f.badgeColor !== undefined) d.badgeColor = f.badgeColor;
  if (f.startDate !== undefined) d.startDate = dayDate(f.startDate);
  if (f.endDate !== undefined) d.endDate = dayDate(f.endDate);
  if (f.days !== undefined) d.days = f.days;
  if (f.lessonStartTime !== undefined) d.lessonStartTime = f.lessonStartTime;
  if (f.price !== undefined) d.price = BigInt(f.price);
  if (f.status !== undefined) d.status = f.status;
  if (f.tags !== undefined) d.tags = f.tags;
  if (f.courseId !== undefined) d.courseId = f.courseId;
  if (f.teacherId !== undefined) d.teacherId = f.teacherId;
  if (f.roomId !== undefined) d.roomId = f.roomId;
  if (f.branchId !== undefined) d.branchId = f.branchId;
  return d;
}

/**
 * mock: groupFields — validatsiya tartibi va xabarlar aynan mock'dagidek.
 * `base` = mavjud guruh (PATCH) yoki null (POST: nom, sanalar, kurs, o'qituvchi majburiy).
 */
export async function groupFields(b: Record<string, unknown>, base: Pick<Group, "startDate" | "endDate"> | null): Promise<GroupData> {
  const out: GroupData = {};
  if (!base || b.name !== undefined) out.name = text(b.name, "Guruh nomi", 1, 80);
  if (b.badge !== undefined) out.badge = optText(b.badge, "Belgi", 40) ?? "";
  if (b.badgeColor !== undefined) out.badgeColor = pick(b.badgeColor, BADGE_COLORS, "Belgi rangi");
  if (!base || b.startDate !== undefined) out.startDate = dayOf(b.startDate, "Boshlanish sanasi");
  if (!base || b.endDate !== undefined) out.endDate = dayOf(b.endDate, "Tugash sanasi");
  if (b.days !== undefined) out.days = text(b.days, "Dars kunlari", 1, 30);
  if (b.lessonStartTime !== undefined) out.lessonStartTime = timeOf(b.lessonStartTime);
  if (b.price !== undefined) out.price = money(b.price, "Narx", true);
  if (b.status !== undefined) out.status = pick(b.status, GROUP_STATUSES, "Holat");
  if (b.tags !== undefined) out.tags = tagsOf(b.tags);
  if (!base || b.courseId !== undefined) {
    if (isBlank(b.courseId)) fail(400, "Kurs tanlanmagan");
    const id = idOf(b.courseId, "Kurs");
    if (!(await prisma.course.findUnique({ where: { id }, select: { id: true } }))) fail(400, "Kurs tanlanmagan");
    out.courseId = id;
  }
  if (!base || b.teacherId !== undefined) {
    if (isBlank(b.teacherId)) fail(400, "O'qituvchi tanlanmagan");
    const id = idOf(b.teacherId, "O'qituvchi");
    if (!(await prisma.user.findUnique({ where: { id }, select: { id: true } }))) fail(400, "O'qituvchi tanlanmagan");
    out.teacherId = id;
  }
  if (b.roomId !== undefined) {
    if (isBlank(b.roomId)) out.roomId = null;
    else {
      const id = idOf(b.roomId, "Xona");
      if (!(await prisma.room.findUnique({ where: { id }, select: { id: true } }))) fail(400, "Xona topilmadi");
      out.roomId = id;
    }
  }
  if (b.branchId !== undefined) out.branchId = await branchRef(b.branchId);
  const start = out.startDate ?? (base ? dayStr(base.startDate) : undefined);
  const end = out.endDate ?? (base ? dayStr(base.endDate) : undefined);
  if (start && end && end < start) fail(400, "Tugash sanasi boshlanish sanasidan oldin bo'lmasligi kerak");
  return out;
}
