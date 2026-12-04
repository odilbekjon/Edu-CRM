import type { RequestHandler } from "express";
import { prisma } from "../db";
import { userInclude } from "../lib/serializers";
import { verifyAccessToken } from "../lib/tokens";

/**
 * `Authorization: Bearer <access token>` ni o'qib, `req.auth` ni to'ldiradi. HECH QACHON xato qaytarmaydi —
 * 401/403 ni `route()` beradi (ochiq yo'llar autentifikatsiyasiz ishlashi uchun).
 * Foydalanuvchi har so'rovda bazadan o'qiladi: rol o'zgarishi / faolsizlantirish darhol kuchga kiradi.
 */
export const authenticate: RequestHandler = async (req, _res, next) => {
  req.auth = { user: null, expired: false };
  try {
    const header = req.headers.authorization;
    const token = header && /^Bearer\s+/i.test(header) ? header.replace(/^Bearer\s+/i, "").trim() : "";
    if (!token) return next();
    const v = verifyAccessToken(token);
    if (!v.ok) {
      req.auth.expired = v.expired;
      return next();
    }
    const user = await prisma.user.findUnique({ where: { id: v.userId }, include: userInclude });
    if (user && user.active && user.tokenVersion === v.tokenVersion) req.auth.user = user;
    next();
  } catch (e) {
    next(e);
  }
};
