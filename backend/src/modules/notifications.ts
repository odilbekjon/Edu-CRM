// Bildirishnomalar  (mock: routes.ts "— Eslatmalar / bildirishnomalar —")
//
//   GET    /notifications               ANY   (o'zinikilar + hammaga yuborilganlar (userId = null); createdAt DESC; eng ko'pi 50)
//   POST   /notifications/read-all      ANY   -> { ok: true }
//
// O'qilgan holat: shaxsiy bildirishnoma — `notifications.read`; hammaga yuborilgani — HAR BIR foydalanuvchi uchun alohida,
// `notification_reads (notification_id, user_id)` qatori bor-yo'qligi bilan.
import { Router } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { ANY } from "../lib/constants";
import { route } from "../lib/route";

export const notificationsRouter = Router();

notificationsRouter.get("/", route(ANY, async (c) => {
  const uid = c.user.id;
  const rows = await prisma.notification.findMany({
    where: { OR: [{ userId: null }, { userId: uid }] },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 50,
    include: { reads: { where: { userId: uid }, select: { userId: true } } },
  });
  return rows.map((n) => ({
    id: n.id,
    text: n.text,
    read: n.userId === null ? n.reads.length > 0 : n.read,
    createdAt: n.createdAt.toISOString(),
  }));
}));

notificationsRouter.post("/read-all", route(ANY, async (c) => {
  const uid = c.user.id;
  await prisma.$transaction([
    // Boshqa foydalanuvchining shaxsiy bildirishnomasiga tegilmaydi
    prisma.notification.updateMany({ where: { userId: uid, read: false }, data: { read: true } }),
    // Hammaga yuborilganlar: faqat shu foydalanuvchi uchun o'qilgan deb belgilanadi (takror qatorlar e'tiborsiz)
    prisma.$executeRaw(Prisma.sql`
      INSERT INTO "notification_reads" ("notification_id", "user_id")
      SELECT n."id", ${uid}::int FROM "notifications" n WHERE n."user_id" IS NULL
      ON CONFLICT ("notification_id", "user_id") DO NOTHING`),
  ]);
  return { ok: true };
}));
