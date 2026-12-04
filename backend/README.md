# Edu-CRM backend

REST API for the Edu-CRM frontend — a **drop-in replacement** for the browser-only mock (`src/api/mock/*`).
Build the frontend with `VITE_API_URL=https://<host>/api` and it works with zero frontend changes: same paths, same JSON,
same Uzbek validation messages, same role rules, same demo data.

**The mock is the executable spec**: `src/api/mock/routes.ts` (handlers, validation, role checks, serializers) and
`src/api/mock/store.ts` (schema + `seed()`). When in doubt, copy the mock's behaviour and message verbatim.

Stack: Node 22 · TypeScript (strict, CommonJS) · Express 4 · Prisma 6 (PostgreSQL) · bcryptjs · jsonwebtoken · helmet · cors ·
cookie-parser · express-rate-limit · vitest + supertest (tests run on a real PostgreSQL via `embedded-postgres`).

## Quick start (local)

```bash
cd backend
npm ci
cp .env.example .env            # Windows: copy .env.example .env
npm run db:dev                  # terminal 1: real PostgreSQL, no Docker needed (data in backend/.pgdata, port 54329). Ctrl+C stops it.
npm run migrate:deploy          # terminal 2: apply migrations
npm run seed:demo               # demo data (or just start the server with SEED_DEMO=true — it seeds an empty DB itself)
npm run dev                     # http://localhost:4000  (tsx watch)
```

Frontend: `VITE_API_URL=http://localhost:4000/api npm run dev` (from the repo root). Login: `91 517 97 74` / `1111` (CEO),
`93 986 66 76` / `1111` (teacher).

Using your own PostgreSQL instead of `db:dev`: put its URL into `DATABASE_URL` in `.env`.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | `tsx watch src/server.ts` |
| `npm run build` | `tsc -p tsconfig.build.json` → `dist/` |
| `npm start` | `node dist/server.js` (seeds an empty DB first when `SEED_DEMO`/`ADMIN_*` say so) |
| `npm test` | vitest against a throw-away embedded PostgreSQL (starts, migrates, seeds, stops by itself) |
| `npm run typecheck` | `tsc --noEmit` (src + tests + scripts) |
| `npm run migrate:dev` | `prisma migrate dev` (create/apply a migration after editing `prisma/schema.prisma`) |
| `npm run migrate:deploy` | `prisma migrate deploy` (production-safe, applies committed migrations) |
| `npm run seed` | seed per `SEED_DEMO` / `ADMIN_*` (does nothing if users already exist) |
| `npm run seed:demo` | force demo data (only into an empty DB) |
| `npm run db:reset` | **local only**: drop everything, re-apply migrations, load demo data (refuses in production) |
| `npm run db:dev` | embedded PostgreSQL for local development |

## Environment

Validated at start-up (`src/config.ts`); a bad value stops the server with a readable message. See `.env.example`.

| Variable | Default | Notes |
|---|---|---|
| `DATABASE_URL` | — (required) | PostgreSQL URL |
| `JWT_SECRET` | — (required) | ≥ 32 chars in production |
| `NODE_ENV` | `development` | `production` enables Secure cookies, `trust proxy`, strict CORS default |
| `PORT` | `4000` | |
| `CORS_ORIGIN` | dev: localhost:5173/4173; prod: none | comma list, no trailing slash; `*` = reflect any origin |
| `SEED_DEMO` | `false` | `true` → load demo data when the DB has no users |
| `ADMIN_PHONE` / `ADMIN_PASSWORD` / `ADMIN_NAME` | — | with `SEED_DEMO` off: create the first CEO when the DB has no users |
| `ACCESS_TOKEN_TTL` | `1h` | e.g. `30m`, `12h`, `7d`. The client can only refresh with `VITE_API_COOKIES=true`; otherwise use a longer TTL |
| `REFRESH_TOKEN_DAYS` | `30` | |
| `BCRYPT_ROUNDS` | `10` | tests use 4 |
| `COOKIE_SAMESITE` / `COOKIE_SECURE` | prod: `none`/`true`; dev: `lax`/`false` | `none` requires Secure (HTTPS) |
| `TRUST_PROXY` | prod: `1` | needed behind Render/Vercel for real client IPs (rate limits) |
| `APP_TIMEZONE` | `Asia/Tashkent` | what "today" / "this month" mean (see Dates) |
| `BODY_LIMIT` | `256kb` | |
| `LOGIN_RATE_LIMIT`, `SENSITIVE_RATE_LIMIT`, `PUBLIC_APPLICATIONS_RATE_LIMIT`, `API_RATE_LIMIT` | 10/min, 10/min, 10/15min, 600/min | per IP |

## Layout

```
prisma/schema.prisma        15 mock tables + refresh_tokens + notification_reads, migrations/ (committed), seed.ts (CLI wrapper)
src/server.ts               bootstrap: connect → ensureSeed() → listen → graceful shutdown
src/app.ts                  createApp(): helmet, CORS, cookies, JSON limit, /health, /api (auth → routers → 404), error handler
src/routes.ts               mounts every module under /api  (add one line per new module)
src/config.ts               env parsing/validation
src/db.ts                   Prisma singleton (+ `Db` = PrismaClient | TransactionClient)
src/lib/validate.ts         verbatim port of the mock's validators (text, money, idOf, dayOf, phoneOf ...) + paramId/queryId
src/lib/route.ts            route(roles, handler) / publicRoute(handler)   ← every endpoint goes through this
src/lib/constants.ts        ROLES, ANY/MANAGE/FINANCE/ADMINS/TEACHING/PRIVILEGED, MAX_AMOUNT, enum lists
src/lib/serializers.ts      num / refName / personRef / serializeUser + THE SERIALIZER PATTERN (read the header)
src/lib/dates.ts            dayDate/dayStr (@db.Date), todayISO/daysAgo/monthKeyAgo/startOfDay (business timezone)
src/lib/search.ts           matchesQuery / normQuery (exact port)
src/lib/enrollments.ts      activeLiveEnrollment filter, countActiveStudents()
src/lib/{password,tokens,errors,prisma-errors}.ts
src/middleware/            auth (Bearer → req.auth), error (central handler + 404), rateLimit
src/modules/               auth ✔ public ✔ users ✔ catalog ✔(branches/courses/rooms) refs ✔  |  all 14 routers ported (see Status)
src/seed/                  demo.ts (port of the mock seed()), index.ts (ensureSeed)
test/                      global-setup (embedded PG), helpers, *.test.ts
```

## Conventions

**Endpoints.** `router.get("/", route(ANY, async (c) => { ... return data; }))`. `c` = `{ user, body, query, params, req, res }`.
Roles come from `lib/constants.ts` and must match the mock's `need(c, …)` for that route. The wrapper does auth first
(401 `Avtorizatsiya talab qilinadi` / expired `Sessiya muddati tugadi. Qaytadan kiring.`), then the role check (403
`Bu amal uchun ruxsat yo'q`). A handler that returns `undefined` produces **204** (the UI expects it for DELETE); anything
else is `200` + JSON (the mock never distinguishes 201). Async errors are caught for you.

**Order inside a handler = mock's order**: validate everything → check references/conflicts → write. Throw `fail(status, "Uzbek message")`
(`lib/errors.ts`) or let a validator throw. The central handler turns it into `{ "error": "<message>", "details"?: [...] }`.
Unexpected errors become 500 `Ichki xatolik yuz berdi...` (details only in the server log). Prisma `P2002/P2003` races become 409.

**Never put a raw `Number(params.id)` into Prisma** (NaN / > INT_MAX → 500). Use `paramId(c.params.id)` (null → your own 404 message)
and `queryId(c.query.branchId)` for list filters (`undefined` = no filter, `null` = matches nothing).
`idOf()` (body ids) already rejects ids above Postgres INTEGER (the only intentional deviation from the mock's validators).

**Serializers.** Write explicit object literals with the mock's exact keys (never spread a Prisma row):
`BigInt → num()`, `@db.Date → dayStr()`, timestamps `.toISOString()`, relations `refName()/personRef()`, internal columns
(`passwordHash`, `tokenVersion`, `deletedAt`, …) never leave the server. Declare the `include` once with `satisfies Prisma.XInclude`
and derive the row type with `Prisma.XGetPayload`. (`modules/catalog.ts` shows the pattern; Express' `json replacer` turns any
forgotten BigInt into a Number as a safety net, don't rely on it.)

**Money** is `BigInt` in the DB (up to 100 000 000 000). Validators return `number`; write with `BigInt(n)`; read with `num()`.
Student `balance` = payments − charges and is kept **incrementally in the same transaction** as the payment/charge write
(`balance: { increment: BigInt(amount) }` / `decrement`). Use `prisma.$transaction(async (tx) => …)` for every multi-row write.

**Dates.** `@db.Date` ↔ `"YYYY-MM-DD"`: `dayDate("2026-04-15")` to write, `dayStr(row.date)` to read (UTC midnight, no timezone drift).
Never `new Date().toISOString().slice(0, 10)` for "today" — use `todayISO()` / `daysAgo(n)` / `monthKeyAgo(n)` / `startOfDay(day)`
(business timezone `APP_TIMEZONE`, Asia/Tashkent; the server runs in UTC). `Reminder.dueAt` is deliberately a string (`YYYY-MM-DDTHH:MM`).

**Soft delete.** `students.deletedAt`: a student with payments/charges is never hard-deleted (FK `RESTRICT` enforces it); every
student query for lists/lookups needs `deletedAt: null` (`liveStudent` in the mock). Enrollment counts use `activeLiveEnrollment`.

**FK actions** mirror the mock's cascades: group delete → enrollments/attendance/grades CASCADE, charges/reminders `group_id` SET NULL;
user delete → own reminders/notifications CASCADE, assignee/payment author SET NULL; course delete → leads SET NULL;
room delete → groups.room_id SET NULL; student hard delete → enrollments/attendance/grades CASCADE, reminders SET NULL.

**Case-insensitive uniqueness** (course name, room name per branch, student name+phone) is checked in code like the mock
(load the small set and compare with `toLowerCase()`), with DB unique indexes only for exact duplicates; races fall back to 409.

**Adding a module.** Fill the stub file in `src/modules/` (it is already mounted in `src/routes.ts`), keep the routes/roles listed in
its header comment, add `test/<module>.test.ts` (use `resetDb()`, `asRole()`, `makeUser()` from `test/helpers.ts`).

## Auth

* `POST /auth/login {phone, password}` → `{ token, user }` (+ httpOnly `crm_refresh` cookie, path `/api/auth`; `returnRefreshToken: true`
  also returns `refreshToken` in the body for non-cookie clients). Phone is normalised like the mock (`+998 (91) 517-97-74` ok). Inactive users and
  wrong credentials get the same 401. Rate limit 10/min/IP → 429 `Juda ko'p so'rov yuborildi...`.
* Access token: HS256 JWT (`sub` = user id, `tv` = `users.token_version`). The user is loaded on **every** request, so deactivation / role changes
  apply immediately. Admin password resets bump `token_version`.
* `POST /auth/refresh` (cookie or body `{refreshToken}`) → `{ token }`. Refresh tokens are opaque, stored as SHA-256, **rotated** on every use;
  reuse of a rotated token (after a 30 s multi-tab grace) revokes the whole login family. Cookie-based refresh/logout require `Content-Type: application/json` (CSRF guard).
* `POST /auth/logout` revokes the presented refresh token; `POST /auth/change-password` revokes the user's other sessions.
* Passwords: `bcrypt(sha256(password))`, so all 100 allowed characters count (bcrypt alone truncates at 72 bytes).

## Seed

`src/seed/demo.ts` is a faithful port of the mock's `seed()` (same ids, names, formulas relative to "today"). `ensureSeed()` runs at server start
under a Postgres advisory lock, only when the DB has **no users**: `SEED_DEMO=true` → demo data; otherwise `ADMIN_PHONE`+`ADMIN_PASSWORD` → first CEO only.

## Status

All 14 routers are ported from the mock (auth, public, users, branches/courses/rooms, groups, students, payments + withdrawals + charge-month,
expenses, leads, reminders, notifications, attendance, grades, dashboard). `npm test`: 17 files, 312 tests on a real PostgreSQL.
The frontend (all 22 main routes) was also run against this API locally with `VITE_API_URL=http://localhost:4000/api`: no console errors, no 4xx/5xx.

Shared helpers: `lib/groups.ts` (groupInclude, serializeGroup, visibleGroupsWhere, groupFields), `lib/students.ts` (studentInclude, serializeStudent,
liveStudent, adjustBalance, removeStudents, recomputeBalance), `lib/enroll.ts` (lockGroup, assertRoomFree, enroll), `modules/refs.ts`
(branchRef/courseRef/userRef/studentRef/groupRef), `modules/attendance.ts` (groupAccess, wasMember), `modules/payments.ts` (dateRange).

Rules worth remembering when adding code:

* Inside `prisma.$transaction` callbacks always use `tx`, never `prisma` (the pool can be as small as 3 connections on a 1-CPU Render instance).
* Every payment/charge insert is paired with `adjustBalance(tx, studentId, ±amount)`. Test fixtures that give a student a starting balance must also
  create an opening payment/charge, otherwise the balance-vs-records invariant fails.
* Advisory locks in use: 7001 (first-CEO check), 7002 (student phone uniqueness), 7101 (charge-month). In `$executeRaw` templates cast JS numbers (`${n}::int`).
* Raw SQL (`$queryRaw`) is used in `GET /grades`, `GET /grades/rating`, `dashboard/stats` and `dashboard/revenue`; it depends on the schema's `@map` names.
  Pass dates as strings with `::date`.
* Tests must not import from the frontend tree (`../../src/...` is ESM and breaks the CommonJS typecheck, TS1541).

Known gaps / ideas: there is no DB-level unique index on charges (student, group, period), so charge-month dedupes under an advisory lock; the
frontend-only settings (Forms, Blog, Tags, Holidays, archive reasons) are still stored in the browser, not in this API.

## Notes / limitations

* `npm audit` reports advisories in Prisma 6's CLI tooling (`@prisma/config` → `effect`, `deepmerge-ts`). They are build-time only (the CLI never
  parses untrusted input) and are fixed only by Prisma 7, which was deliberately avoided. `typescript` and `@types/*` live in `dependencies` so Render builds
  work even when `NODE_ENV=production` skips devDependencies.
* `npm run db:reset` shells out to `prisma migrate reset`; Prisma refuses to run it when invoked by an AI agent without the user's explicit consent.
* Free-tier deployment caveats (cold starts, free Postgres expiry) → `../docs/DEPLOY.md`.
