import type { Application, RequestHandler } from "express";
import rateLimit from "express-rate-limit";
import { config } from "../config";

/** src/api/client.ts dagi 429 matni */
export const TOO_MANY_REQUESTS = "Juda ko'p so'rov yuborildi. Biroz kutib, qayta urinib ko'ring.";

export interface Limiters {
  /** Global (butun /api) */
  api: RequestHandler;
  /** POST /auth/login */
  login: RequestHandler;
  /** Parol o'zgartirish kabi sezgir amallar */
  sensitive: RequestHandler;
  /** POST /public/applications */
  applications: RequestHandler;
}

export interface LimitOverrides {
  api?: number;
  login?: number;
  sensitive?: number;
  applications?: number;
}

const make = (windowMs: number, limit: number): RequestHandler =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({ error: TOO_MANY_REQUESTS });
    },
  });

export function createLimiters(o: LimitOverrides = {}): Limiters {
  const c = config.rateLimit;
  return {
    api: make(60_000, o.api ?? c.apiPerMinute),
    login: make(60_000, o.login ?? c.loginPerMinute),
    sensitive: make(60_000, o.sensitive ?? c.sensitivePerMinute),
    applications: make(15 * 60_000, o.applications ?? c.publicApplicationsPer15Min),
  };
}

/**
 * Routerlar statik bo'lib qoladi, limitlar esa har bir `createApp()` uchun alohida (testlarda kichik limit berish mumkin):
 * `router.post("/login", limit("login"), route(...))`
 */
export const limit =
  (name: keyof Limiters): RequestHandler =>
  (req, res, next) =>
    (req.app.locals.limiters as Limiters)[name](req, res, next);

export const attachLimiters = (app: Application, limiters: Limiters) => {
  app.locals.limiters = limiters;
};
