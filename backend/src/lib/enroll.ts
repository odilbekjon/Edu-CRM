// Guruhga yozish yordamchilari (mock: lockGroup yo'q; assertRoomFree / enroll). Ishlatadi: groups, students (groupId bilan yaratish), leads convert.
//
// To'g'ri ishlatish (tranzaksiya ichida, tartib muhim):
//   await prisma.$transaction(async (tx) => {
//     const g = (await lockGroup(tx, groupId)) ?? fail(404, "Guruh topilmadi");   // guruh qatorini qulflaydi: sig'im poygasi bo'lmaydi
//     await assertRoomFree(g, studentId, tx);                                      // 409 "Xona sig'imi to'lgan" — yozishdan OLDIN
//     await enroll(tx, g, studentId);
//   });
import type { Prisma } from "@prisma/client";
import { prisma, type Db } from "../db";
import { countActiveStudents } from "./enrollments";
import { fail } from "./errors";

/**
 * Guruh qatorini `FOR UPDATE` bilan qulflaydi (shu guruhga bir vaqtda yozish / xonani almashtirish ketma-ket bajariladi)
 * va guruhning `id` / `roomId` sini qaytaradi. Guruh yo'q bo'lsa — null (chaqiruvchi 404 beradi).
 * Faqat `prisma.$transaction` ichida mantiqli.
 */
export async function lockGroup(tx: Prisma.TransactionClient, groupId: number): Promise<{ id: number; roomId: number | null } | null> {
  const rows = await tx.$queryRaw<Array<{ id: number; room_id: number | null }>>`SELECT id, room_id FROM groups WHERE id = ${groupId} FOR UPDATE`;
  return rows[0] ? { id: rows[0].id, roomId: rows[0].room_id } : null;
}

/**
 * mock: assertRoomFree — guruhga o'quvchi qo'shishdan oldin xona sig'imini tekshiradi.
 * Xonasiz guruh yoki o'quvchi allaqachon FAOL bo'lsa — tekshirilmaydi. Yangi o'quvchi uchun `studentId` = -1.
 */
export async function assertRoomFree(group: { id: number; roomId: number | null }, studentId: number, db: Db = prisma): Promise<void> {
  if (group.roomId == null) return;
  const room = await db.room.findUnique({ where: { id: group.roomId }, select: { capacity: true } });
  if (!room) return;
  if ((await db.enrollment.count({ where: { groupId: group.id, studentId, active: true } })) > 0) return;
  if ((await countActiveStudents(group.id, db)) >= room.capacity) fail(409, "Xona sig'imi to'lgan");
}

/**
 * mock: enroll — o'quvchini guruhga yozadi (sig'im oldindan tekshirilgan bo'lishi kerak).
 * Chiqib ketgan a'zolik qayta faollashadi (`active=true, leftAt=null, joinedAt=hozir`); allaqachon faol bo'lsa o'zgarmaydi.
 * (studentId, groupId) bo'yicha unique: poygada ham ikkinchi qator paydo bo'lmaydi.
 */
export async function enroll(tx: Db, group: { id: number }, studentId: number): Promise<void> {
  const rejoined = await tx.enrollment.updateMany({
    where: { studentId, groupId: group.id, active: false },
    data: { active: true, leftAt: null, joinedAt: new Date() },
  });
  if (rejoined.count === 0) {
    await tx.enrollment.createMany({ data: [{ studentId, groupId: group.id, active: true }], skipDuplicates: true });
  }
}
