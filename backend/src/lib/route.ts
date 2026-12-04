// route(roles, handler) — mock'dagi `need()` + handler chaqiruvining Express varianti.
//
//   router.get("/", route(ANY, async (c) => { ... return data; }));
//   router.delete("/:id", route(ADMINS, async (c) => { ...; /* hech narsa qaytarmaydi -> 204 */ }));
//   router.post("/x", publicRoute(async (c) => ...));      // autentifikatsiyasiz (c.user — null bo'lishi mumkin)
//
// Qoidalar:
//  - Avtorizatsiya YO'Q  -> 401 "Avtorizatsiya talab qilinadi" (token muddati tugagan bo'lsa "Sessiya muddati tugadi. Qaytadan kiring.")
//  - Rol ruxsat etilmagan -> 403 "Bu amal uchun ruxsat yo'q"
//  - Handler qaytargan qiymat 200 + JSON bo'ladi; `undefined` qaytarsa — 204 (UI DELETE'larda shuni kutadi).
//  - Handler ichida `fail(status, "xabar")` yoki validate.ts yordamchilari xato tashlaydi -> xato middleware'i { error } qaytaradi.
//  - async xatolar avtomatik ushlanadi (Express 4 buni o'zi qilmaydi).
//  - Tartib: avval ruxsat tekshiriladi, keyin validatsiya, keyin o'zgartirish (mock bilan bir xil).

import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { Role } from "@prisma/client";
import { fail } from "./errors";
import type { UserRow } from "./serializers";

export type Query = Record<string, string | undefined>;

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Ctx<U = UserRow> {
  req: Request;
  res: Response;
  user: U;
  params: Record<string, string>;
  /** Har doim obyekt (JSON bo'lmasa / massiv bo'lsa — {}). Mock'dagidek `any`: har bir maydon handler ichida validate.ts bilan tekshiriladi. */
  body: Record<string, any>;
  /** Faqat satr qiymatlari (massiv/obyekt query'lar tashlab yuboriladi) */
  query: Query;
}

export type Handler<U = UserRow> = (c: Ctx<U>) => unknown | Promise<unknown>;

const SESSION_EXPIRED = "Sessiya muddati tugadi. Qaytadan kiring.";

function queryOf(req: Request): Query {
  const out: Query = {};
  for (const [k, v] of Object.entries(req.query)) {
    const s = Array.isArray(v) ? v[0] : v;
    if (typeof s === "string") out[k] = s;
  }
  return out;
}

function bodyOf(req: Request): Record<string, any> {
  const b: unknown = req.body;
  return b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, any>) : {};
}

function run<U>(user: (req: Request) => U, handler: Handler<U>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve()
      .then(() => handler({ req, res, user: user(req), params: req.params, body: bodyOf(req), query: queryOf(req) }))
      .then((out) => {
        if (res.headersSent) return;
        if (out === undefined) res.status(204).end();
        else res.json(out);
      })
      .catch(next);
  };
}

/** Autentifikatsiya + rol tekshiruvi bilan himoyalangan yo'l */
export function route(roles: readonly Role[], handler: Handler<UserRow>): RequestHandler {
  return run((req) => {
    const user = req.auth?.user;
    if (!user) fail(401, req.auth?.expired ? SESSION_EXPIRED : "Avtorizatsiya talab qilinadi");
    if (!roles.includes(user.role)) fail(403, "Bu amal uchun ruxsat yo'q");
    return user;
  }, handler);
}

/** Autentifikatsiyasiz yo'l (login, logout, refresh, public/applications) */
export function publicRoute(handler: Handler<UserRow | null>): RequestHandler {
  return run((req) => req.auth?.user ?? null, handler);
}
