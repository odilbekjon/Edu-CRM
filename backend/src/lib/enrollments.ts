// Guruh a'zoligi bilan bog'liq UMUMIY so'rov yordamchilari (xona sig'imi tekshiruvi va h.k. uchun).
// Eslatma: enroll(), assertRoomFree() kabi YOZUVCHI yordamchilar groups/students modullari ishidir (README.md "TODO" bo'limiga qarang).

import type { Prisma } from "@prisma/client";
import { prisma, type Db } from "../db";

/**
 * "Hozir guruhda o'qiyotgan va o'chirilmagan o'quvchi" — mock'dagi `countActive`:
 *   enrollments.filter(e => e.active && liveStudent(e.studentId))
 * `_count.select.enrollments.where` yoki `enrollment.count({ where })` ichida ishlating.
 */
export const activeLiveEnrollment = { active: true, student: { deletedAt: null } } satisfies Prisma.EnrollmentWhereInput;

/** Guruhning faol (o'chirilmagan) o'quvchilari soni */
export const countActiveStudents = (groupId: number, db: Db = prisma): Promise<number> =>
  db.enrollment.count({ where: { groupId, ...activeLiveEnrollment } });
