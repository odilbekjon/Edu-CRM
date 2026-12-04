import type { ErrorRequestHandler, RequestHandler } from "express";
import { Prisma } from "@prisma/client";
import { ApiError } from "../lib/errors";

/** src/api/client.ts dagi STATUS_TEXT bilan bir xil matnlar (UI shularni kutadi) */
const STATUS_TEXT: Record<number, string> = {
  400: "So'rov noto'g'ri",
  401: "Avtorizatsiya talab qilinadi",
  403: "Bu amal uchun ruxsat yo'q",
  404: "Topilmadi",
  409: "Ma'lumotlar ziddiyati yuz berdi",
  413: "Yuborilgan ma'lumot juda katta",
  422: "Ma'lumotlar noto'g'ri",
  429: "Juda ko'p so'rov yuborildi. Biroz kutib, qayta urinib ko'ring.",
};

export const INTERNAL_ERROR = "Ichki xatolik yuz berdi. Sahifani yangilab, qayta urinib ko'ring.";

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: "Yo'l topilmadi" });
};

/** Markaziy xato middleware'i. Javob: { error: string, details?: [{field, message}] } */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (res.headersSent) return;

  if (err instanceof ApiError) {
    res.status(err.status).json({ error: err.message, ...(err.details?.length ? { details: err.details } : {}) });
    return;
  }

  // body-parser: juda katta so'rov / buzuq JSON / qo'llab-quvvatlanmagan kodlash
  const type = (err as { type?: string } | null)?.type;
  if (type === "entity.too.large") {
    res.status(413).json({ error: STATUS_TEXT[413] });
    return;
  }
  if (type === "entity.parse.failed" || type === "encoding.unsupported" || type === "charset.unsupported" || type === "request.aborted") {
    res.status(400).json({ error: STATUS_TEXT[400] });
    return;
  }

  // Poyga holatlarida (bir vaqtda yozish) DB cheklovlari ishga tushishi mumkin
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002" || err.code === "P2003" || err.code === "P2034") {
      res.status(409).json({ error: STATUS_TEXT[409] });
      return;
    }
    if (err.code === "P2025") {
      res.status(404).json({ error: STATUS_TEXT[404] });
      return;
    }
  }

  console.error(`[api] ${req.method} ${req.originalUrl}`, err);
  res.status(500).json({ error: INTERNAL_ERROR });
};
