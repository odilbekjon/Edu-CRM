# Edu-CRM — Backend rejasi va qurilish spetsifikatsiyasi

Maqsad: `backend/` papkasida Node 22 + TypeScript + Express + Prisma + PostgreSQL (JWT auth) serverini qurish, u Render'da
`render.yaml` orqali ishga tushadi va frontend'ga faqat `VITE_API_URL` berish bilan ulanadi (frontend kodi o'zgarmaydi).

Hujjatlar to'plami (birga o'qing):

| Fayl | Ichida nima |
|---|---|
| `docs/BACKEND_PLAN.md` (shu fayl) | Arxitektura, ma'lumotlar modeli (Prisma), endpoint indeksi + algoritmlar, biznes qoidalar, seed, auth, deploy, roadmap, migratsiya |
| `docs/api-contract.md` | Har bir endpointning aniq so'rov/javob maydonlari, TypeScript tiplari, xato matnlari katalogi, mock'ning o'ziga xosliklari |
| `docs/DATA_STATUS.md` | Frontend'ning qaysi qismi qayerdan ma'lumot oladi (mock / localStorage / xotira) |
| `src/api/mock/routes.ts` | HAQIQAT MANBAI: xatti-harakat va validatsiya (44–128-qatorlardagi `normPhone` va validatorlarni backend'ga ko'chiring) |
| `src/api/mock/store.ts` | HAQIQAT MANBAI: seed ma'lumotlar (`seed()`) va qator tuzilmalari |
| `src/api/index.ts`, `src/api/types.ts`, `src/api/client.ts` | Frontend nimani qanday chaqiradi; javob tiplari; xato/refresh/timeout mantig'i |

Asosiy tamoyil: **mock bilan bir xil javob shakli, bir xil xato matni, bir xil ruxsatlar.** Frontend mock bilan yozilgan va
sinalgan; backend'ning vazifasi uni buzmasdan almashtirish.

---

## 1. Texnologiya va arxitektura

| Qatlam | Tanlov | Izoh |
|---|---|---|
| Runtime | Node 22 LTS, TypeScript (strict) | `"type": "module"` yoki CJS — bittasini tanlang, `tsx` bilan dev, `tsc` bilan build |
| HTTP | Express 5 (async handlerlarda xato avtomatik `next(err)` ga tushadi) | Express 4 bo'lsa `express-async-errors` qo'shing |
| DB | PostgreSQL 15/16 + Prisma ORM (`prisma migrate`) | Pul — `BigInt`; sana — `@db.Date` |
| Validatsiya | `zod` (env, query, body) YOKI mock validatorlarini ko'chirish | Xato matnlari mock bilan bir xil bo'lishi shart — eng oson yo'l: `routes.ts` dagi `text/optText/money/intIn/numIn/dayOf/periodOf/timeOf/idOf/pick/emailOf/tagsOf/phoneOf` ni `lib/validate.ts` ga aynan ko'chirish |
| Auth | `jsonwebtoken` (yoki `jose`), parol — `bcryptjs` (cost 10–12) yoki `argon2` | Native build muammosiz bo'lishi uchun `bcryptjs` oson |
| Xavfsizlik | `helmet`, `cors`, `express-rate-limit`, `compression` | |
| Log | `pino` + `pino-http` (JSON) | Parol/token/Authorization loglanmasin (`redact`) |
| Test | `vitest` + `supertest`; contract testlar | 12-bo'limga qarang |

Muqobillar (agar kerak bo'lsa): NestJS (modul tuzilmasi tayyor, ammo og'irroq), Fastify + Drizzle (tezroq, kam bo'lsa ham ekotizim kichikroq),
Supabase/PocketBase (tez boshlash, lekin ruxsat mantig'i — o'qituvchi doirasi, soft-delete, charge-month — baribir kod talab qiladi).
Tanlangan yo'l Express + Prisma: jamoaga tanish, Render'da muammosiz.

### 1.1 Papka tuzilmasi

```
backend/
  package.json  tsconfig.json  .env.example  Dockerfile (ixtiyoriy)
  prisma/schema.prisma  prisma/migrations/  prisma/seed.ts   (seed:demo va seed:prod rejimlari)
  src/
    server.ts            listen + graceful shutdown (SIGTERM: server.close, prisma.$disconnect)
    app.ts               express() sozlash (middleware tartibi pastda)
    config/env.ts        zod bilan env tekshiruvi (yetishmasa — start'da yiqiladi)
    lib/prisma.ts  lib/errors.ts (ApiError)  lib/validate.ts  lib/dates.ts  lib/serialize.ts  lib/password.ts  lib/jwt.ts
    middleware/auth.ts (requireAuth, requireRole)  middleware/error.ts  middleware/rateLimit.ts  middleware/notFound.ts
    modules/{auth,users,branches,courses,rooms,groups,students,payments,expenses,leads,reminders,notifications,attendance,grades,dashboard}/
        {name}.routes.ts   {name}.service.ts
  test/contract/*.test.ts
```

### 1.2 Middleware tartibi (`app.ts`)

1. `app.set("trust proxy", 1)` (Render/Vercel proxy orqasida — rate-limit to'g'ri IP ko'rsin)
2. `helmet()`, `compression()`, `pino-http`
3. `cors({ origin: CORS_ORIGINS, credentials: true, methods: GET,POST,PUT,PATCH,DELETE,OPTIONS, allowedHeaders: Authorization,Content-Type })`
4. `express.json({ limit: "1mb" })` — oshsa 413 `"Yuborilgan ma'lumot juda katta"`
5. umumiy rate-limit (IP bo'yicha, masalan 300/daq), `/auth/login` va `/public/applications` uchun qattiqroq
6. `GET /health` (DB'ga `SELECT 1`) — Render `healthCheckPath`; **/api prefiksi ostida** ham (`/api/health`)
7. `app.use("/api", router)` — barcha endpointlar `/api` ostida (frontend `VITE_API_URL=https://<host>/api`)
8. `notFound` -> 404 `"Yo'l topilmadi"`; `errorHandler` -> `{error, details?}` (bo'sh/noma'lum xatoda 500 `"Ichki xatolik yuz berdi. Sahifani yangilab, qayta urinib ko'ring."`, tafsilot faqat logga)

Router tartibi: `/students/bulk-delete` ni `/students/:id` dan, `/payments/withdrawals` va `/payments/charge-month` ni `/payments/:id` dan,
`/attendance/report` ni `/attendance` dan, `/grades/rating` ni `/grades` dan OLDIN ro'yxatdan o'tkazing.

### 1.3 Umumiy implementatsiya qoidalari

- **Tartib**: autentifikatsiya (401) -> rol (403) -> validatsiya (400) -> mavjudlik (404) -> to'qnashuv (409).
- **Whitelist**: PATCH/POST faqat shartnomadagi maydonlarni oladi (`Object.assign(row, body)` MAN ETILADI). Noma'lum maydon e'tiborga olinmaydi.
- **Tranzaksiya**: balans o'zgartiradigan yoki bir nechta jadvalga yozadigan har bir amal `prisma.$transaction` ichida (to'lov, yechim, to'lovni o'chirish, charge-month, o'quvchini o'chirish, lead convert, guruhga qo'shish + sig'im tekshiruvi).
- **Sig'im poygasi**: guruhga qo'shishda `SELECT ... FROM "Room" WHERE id=$1 FOR UPDATE` yoki `isolationLevel: Serializable` — bir vaqtda ikki so'rov sig'imdan oshirib yubormasin.
- **BigInt**: Prisma `BigInt` JSON'ga chiqmaydi. `serialize.ts` da `Number(x)` ga o'tkazing (qiymat < 2^53 chegarada: MAX 100 mlrd).
- **Sana**: "bugun" — `Asia/Tashkent` kalendar kuni (`Intl.DateTimeFormat("en-CA", { timeZone })`); `process.env.TZ` ga tayanmang. Oy chegaralari ham Toshkent vaqti bilan. `@db.Date` ustunlari JSON'ga `YYYY-MM-DD` sifatida chiqadi (`d.toISOString().slice(0,10)`).
- **Telefon**: kirishda `normPhone` (faqat raqamlar; 9 tadan uzun va `998` bilan boshlansa `998` ni kesish); saqlash va qaytarish — 9 raqam.
- **Soft-delete**: faqat `students.deletedAt`. O'chirilgan o'quvchi hech bir ro'yxatda va `liveStudent` tekshiruvlarida ko'rinmaydi.
- **`id` ketma-ketligi**: Postgres `SERIAL`/`autoincrement`. Frontend `id`ni number sifatida kutadi.

---

## 2. Rollar va ruxsatlar matritsasi

Rol to'plamlari: `ANY` = ceo, admin, manager, accountant, teacher; `MANAGE` = ceo, admin, manager; `FINANCE` = MANAGE + accountant;
`ADMINS` = ceo, admin; `TEACHING` = MANAGE + teacher.

| Resurs / amal | ceo | admin | manager | accountant | teacher |
|---|---|---|---|---|---|
| Auth: me, update me, change-password | + | + | + | + | + |
| Users: ro'yxat | + | + | + | + | + |
| Users: yaratish / tahrirlash | + | + (ceo/admin ustida: yo'q) | + (ceo/admin ustida: yo'q) | - | - |
| Users: o'chirish | + | + (ceo/admin ustida: yo'q) | - | - | - |
| Branches / courses / rooms: ro'yxat | + | + | + | + | + |
| Courses / rooms: yaratish, tahrirlash | + | + | + | - | - |
| Courses / rooms: o'chirish | + | + | - | - | - |
| Groups: ro'yxat, bitta (o'qituvchi: faqat o'zinikini) | + | + | + | + | o'zinikini |
| Groups: yaratish, tahrirlash, o'quvchi qo'shish/chiqarish | + | + | + | - | - |
| Groups: o'chirish | + | + | - | - | - |
| Students: ro'yxat, bitta (o'qituvchi: faqat o'z guruhlaridagi faol) | + | + | + | + | doirasi |
| Students: yaratish, tahrirlash, o'chirish, bulk-delete | + | + | + | - | - |
| Student detail: `payments` tarixi | + | + | + | + | `[]` |
| Payments: ro'yxat, yaratish | + | + | + | + | - |
| Payments: o'chirish | + | + | - | - | - |
| Withdrawals: ro'yxat, yaratish | + | + | + | + | - |
| Withdrawals: o'chirish, charge-month | + | + | - | - | - |
| Expenses: ro'yxat, yaratish, tahrirlash | + | + | + | + | - |
| Expenses: o'chirish | + | + | - | - | - |
| Leads: hammasi (+convert) | + | + | + | - | - |
| Reminders | + | + | + | o'zinikilari | o'zinikilari |
| Notifications | + | + | + | + | + |
| Attendance, grades, rating (o'qituvchi: faqat o'z guruhlari) | + | + | + | - | o'zinikini |
| Dashboard: stats, revenue | + | + | + | + | - |
| Dashboard: schedule | + | + | + | + | + |

CEO/admin himoyasi: CEO/admin foydalanuvchini yaratish, rolini o'zgartirish, tahrirlash va o'chirishni **faqat CEO** qila oladi
(admin/manager o'zini CEO qilib qo'yolmasin). Hech kim o'z rolini o'zgartira, o'zini faolsizlantira yoki o'chira olmaydi.
Oxirgi faol CEO'ni o'zgartirib/o'chirib bo'lmaydi.

Frontend marshrut ko'rinishi (faqat UX, xavfsizlik EMAS — server baribir tekshiradi): `/leads`, `/settings`, `/reports` — ceo/admin/manager;
`/finance`, `/budget` — + accountant; `/rating` — ceo/admin/manager/teacher; qolganlari hamma.

---

## 3. Ma'lumotlar modeli

### 3.1 ER (qisqacha)

```
Branch 1─* User          Branch 1─* Room          Branch 1─* Group      Branch 1─* Student   (branchId — hammasida ixtiyoriy)
Course 1─* Group         User(teacher) 1─* Group  Room 0..1─* Group
Student *─* Group  (Enrollment: active, joinedAt, leftAt)
Student 1─* Payment      Student 1─* Charge       Group 0..1─* Charge   User 0..1─* Payment/Charge (createdBy)
Group 1─* Attendance *─1 Student                  Group 1─* Grade *─1 Student
Lead *─0..1 Course       Lead *─0..1 Branch
Reminder *─0..1 User(owner) / User(assignee) / Student / Group
Notification 0..1─ User (null = hammaga)  1─* NotificationRead(user)
User 1─* RefreshToken     (Expense: Branch ixtiyoriy; AuditLog: keyingi faza)
```

### 3.2 Prisma sxemasi (boshlang'ich qoralama)

```prisma
generator client { provider = "prisma-client-js" }
datasource db { provider = "postgresql"; url = env("DATABASE_URL") }

enum Role { ceo admin manager accountant teacher }
enum BadgeColor { blue green amber }
enum GroupStatus { Active Archive Completed }
enum LeadStatus { new contacted trial converted lost }
enum AttendanceStatus { present absent late excused }
enum ExpenseKind { expense refund }

model Branch {
  id Int @id @default(autoincrement())
  name String @unique
  address String?
  phone String?
  createdAt DateTime @default(now())
  users User[]  rooms Room[]  groups Group[]  students Student[]  payments Payment[]  expenses Expense[]  leads Lead[]
  @@map("branches")
}

model User {
  id Int @id @default(autoincrement())
  uid String @unique                       // 7 xonali ko'rinadigan ID (1000001, 1591260, ...)
  fullName String
  phone String @unique                     // 9 raqam
  passwordHash String
  email String?
  telegram String?
  role Role
  dob DateTime? @db.Date
  gender String?
  percent Decimal? @db.Decimal(5, 2)       // o'qituvchi ulushi, % (JSON'da number)
  active Boolean @default(true)
  branchId Int?
  branch Branch? @relation(fields: [branchId], references: [id], onDelete: SetNull)
  tokenVersion Int @default(0)             // parol almashganda eski tokenlarni bekor qilish
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  groups Group[]
  paymentsCreated Payment[] @relation("PaymentCreator")
  chargesCreated Charge[] @relation("ChargeCreator")
  remindersOwned Reminder[] @relation("ReminderOwner")
  remindersAssigned Reminder[] @relation("ReminderAssignee")
  notifications Notification[]
  notificationReads NotificationRead[]
  refreshTokens RefreshToken[]
  @@map("users")
}

model Course {
  id Int @id @default(autoincrement())
  name String @unique                      // katta-kichik harfsiz unikal: servisda tekshiriladi (409)
  code String? @unique
  price BigInt @default(0)
  color String @default("#4f7cff")
  lessonDuration String @default("90 minutes")   // "<N> minutes", N 10..480
  courseDuration Int @default(6)                  // oy, 1..60
  description String @default("")
  groups Group[]  leads Lead[]
  @@map("courses")
}

model Room {
  id Int @id @default(autoincrement())
  name String
  capacity Int @default(20)                // 1..500
  branchId Int?
  branch Branch? @relation(fields: [branchId], references: [id], onDelete: SetNull)
  groups Group[]
  @@unique([branchId, name])               // + servisda katta-kichik harfsiz tekshiruv
  @@map("rooms")
}

model Group {
  id Int @id @default(autoincrement())
  name String
  badge String @default("")
  badgeColor BadgeColor @default(blue)
  startDate DateTime @db.Date
  endDate DateTime @db.Date
  days String @default("Odd days")         // "Odd days" | "Even days" | "Every day" | "Other"
  lessonStartTime String @default("09:00") // "HH:MM"
  price BigInt @default(0)                 // oylik narx, so'm
  status GroupStatus @default(Active)
  tags String[]
  courseId Int
  course Course @relation(fields: [courseId], references: [id], onDelete: Restrict)
  teacherId Int
  teacher User @relation(fields: [teacherId], references: [id], onDelete: Restrict)
  roomId Int?
  room Room? @relation(fields: [roomId], references: [id], onDelete: SetNull)
  branchId Int?
  branch Branch? @relation(fields: [branchId], references: [id], onDelete: SetNull)
  createdAt DateTime @default(now())
  enrollments Enrollment[]  attendance Attendance[]  grades Grade[]  charges Charge[]  reminders Reminder[]
  @@index([teacherId])  @@index([courseId])  @@index([status])
  @@map("groups")
}

model Student {
  id Int @id @default(autoincrement())
  fullName String
  phone String                             // 9 raqam; lead'dan aylantirilganda "" bo'lishi mumkin
  phone2 String?
  dob DateTime? @db.Date
  gender String?
  comment String? @db.Text
  balance BigInt @default(0)               // KESH: Σ payments − Σ charges (3.4-bo'lim)
  active Boolean @default(true)
  branchId Int?
  branch Branch? @relation(fields: [branchId], references: [id], onDelete: SetNull)
  createdAt DateTime @default(now())
  deletedAt DateTime?                      // soft-delete (pul tarixi bor bo'lsa)
  enrollments Enrollment[]  payments Payment[]  charges Charge[]  attendance Attendance[]  grades Grade[]  reminders Reminder[]
  @@index([phone])  @@index([branchId])  @@index([deletedAt])
  @@map("students")
}

model Enrollment {
  id Int @id @default(autoincrement())
  studentId Int
  student Student @relation(fields: [studentId], references: [id], onDelete: Cascade)
  groupId Int
  group Group @relation(fields: [groupId], references: [id], onDelete: Cascade)
  active Boolean @default(true)
  joinedAt DateTime @default(now())
  leftAt DateTime?
  @@unique([studentId, groupId])
  @@index([groupId, active])
  @@map("enrollments")
}

model Payment {
  id Int @id @default(autoincrement())
  studentId Int
  student Student @relation(fields: [studentId], references: [id], onDelete: Restrict)
  amount BigInt
  method String @default("Cash")           // Cash | Card | Click | Payme | ... (erkin matn, <=30)
  date DateTime @db.Date
  comment String?
  createdById Int?
  createdBy User? @relation("PaymentCreator", fields: [createdById], references: [id], onDelete: SetNull)
  branchId Int?
  branch Branch? @relation(fields: [branchId], references: [id], onDelete: SetNull)
  createdAt DateTime @default(now())
  @@index([studentId, date])  @@index([date])
  @@map("payments")
}

model Charge {                             // frontend'da "withdrawal" (yechim): oylik to'lov yoki qo'lda yechim
  id Int @id @default(autoincrement())
  studentId Int
  student Student @relation(fields: [studentId], references: [id], onDelete: Restrict)
  groupId Int?
  group Group? @relation(fields: [groupId], references: [id], onDelete: SetNull)
  amount BigInt
  date DateTime @db.Date
  period String?                           // "YYYY-MM" (charge-month); qo'lda yechimda null
  comment String?
  createdById Int?
  createdBy User? @relation("ChargeCreator", fields: [createdById], references: [id], onDelete: SetNull)
  createdAt DateTime @default(now())
  @@index([studentId])  @@index([period])  @@index([date])
  @@map("charges")
}
// Raw SQL migratsiya: CREATE UNIQUE INDEX charges_period_uniq ON charges("studentId","groupId",period) WHERE period IS NOT NULL AND "groupId" IS NOT NULL;

model Expense {
  id Int @id @default(autoincrement())
  title String
  category String @default("Other")
  amount BigInt
  date DateTime @db.Date
  comment String?
  payee String?
  method String @default("Cash")
  kind ExpenseKind @default(expense)
  branchId Int?
  branch Branch? @relation(fields: [branchId], references: [id], onDelete: SetNull)
  createdAt DateTime @default(now())
  @@index([date])
  @@map("expenses")
}

model Lead {
  id Int @id @default(autoincrement())
  name String
  phone String                             // "—" bo'lishi mumkin (telefon berilmagan)
  source String?
  status LeadStatus @default(new)
  comment String? @db.Text
  courseId Int?
  course Course? @relation(fields: [courseId], references: [id], onDelete: SetNull)
  branchId Int?
  branch Branch? @relation(fields: [branchId], references: [id], onDelete: SetNull)
  createdAt DateTime @default(now())
  @@index([status])
  @@map("leads")
}

model Reminder {
  id Int @id @default(autoincrement())
  title String
  note String?
  dueAt String                             // "YYYY-MM-DD" yoki "YYYY-MM-DDTHH:MM[:SS]" — zonasiz, qanday kelsa shunday
  done Boolean @default(false)
  tags String?
  userId Int?
  user User? @relation("ReminderOwner", fields: [userId], references: [id], onDelete: Cascade)
  assigneeId Int?
  assignee User? @relation("ReminderAssignee", fields: [assigneeId], references: [id], onDelete: SetNull)
  studentId Int?
  student Student? @relation(fields: [studentId], references: [id], onDelete: SetNull)
  groupId Int?
  group Group? @relation(fields: [groupId], references: [id], onDelete: SetNull)
  createdAt DateTime @default(now())
  @@index([userId])  @@index([assigneeId])  @@index([dueAt])
  @@map("reminders")
}

model Notification {
  id Int @id @default(autoincrement())
  text String
  userId Int?                              // null = hammaga
  user User? @relation(fields: [userId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())
  reads NotificationRead[]
  @@index([userId, createdAt])
  @@map("notifications")
}

model NotificationRead {                   // "o'qilgan" holati har bir foydalanuvchi uchun alohida
  notificationId Int
  notification Notification @relation(fields: [notificationId], references: [id], onDelete: Cascade)
  userId Int
  user User @relation(fields: [userId], references: [id], onDelete: Cascade)
  readAt DateTime @default(now())
  @@id([notificationId, userId])
  @@map("notification_reads")
}

model Attendance {
  id Int @id @default(autoincrement())
  groupId Int
  group Group @relation(fields: [groupId], references: [id], onDelete: Cascade)
  studentId Int
  student Student @relation(fields: [studentId], references: [id], onDelete: Cascade)
  date DateTime @db.Date
  status AttendanceStatus
  @@unique([groupId, studentId, date])
  @@index([groupId, date])  @@index([date])
  @@map("attendance")
}

model Grade {
  id Int @id @default(autoincrement())
  groupId Int
  group Group @relation(fields: [groupId], references: [id], onDelete: Cascade)
  studentId Int
  student Student @relation(fields: [studentId], references: [id], onDelete: Cascade)
  value Int                                // 0..100
  date DateTime @db.Date
  @@unique([groupId, studentId, date])
  @@map("grades")
}

model RefreshToken {
  id String @id @default(uuid())
  userId Int
  user User @relation(fields: [userId], references: [id], onDelete: Cascade)
  tokenHash String @unique                 // SHA-256(token); tokenning o'zi DB'da saqlanmaydi
  expiresAt DateTime
  revokedAt DateTime?
  replacedById String?
  userAgent String?
  ip String?
  createdAt DateTime @default(now())
  @@index([userId])
  @@map("refresh_tokens")
}
```

### 3.3 Cheklovlar (servis darajasida; Prisma ifodalay olmaydi)

- `students`: bir xil (`lower(fullName)`, `phone`) juftligi o'chirilmaganlar orasida unikal -> 409. Ixtiyoriy: partial unique index `WHERE "deletedAt" IS NULL`.
- `courses.name`, `rooms (branchId, name)`: katta-kichik harfsiz unikal -> 409 (yoki `citext`).
- `users.phone` unikal -> 409. `users.uid` — 7 xonali (1 000 000..9 999 999), tasodifiy, band bo'lsa qayta tanlash (chekli urinish, so'ng ketma-ket qidirish).
- `payments.amount`, `charges.amount`, `expenses.amount` > 0 va <= 100 000 000 000 (CHECK constraint ham qo'ying).
- `groups.endDate >= startDate`.
- Guruhdagi FAOL o'quvchilar soni <= `room.capacity` (qo'shishda, xonani almashtirishda, sig'imni kamaytirishda).

### 3.4 Balans (eng muhim qoida)

`student.balance = Σ payments.amount − Σ charges.amount` (barcha vaqt bo'yicha, bu o'quvchi uchun). Keshlangan ustun sifatida saqlanadi (ro'yxatlar tez bo'lishi uchun) va **har bir** o'zgarishda
**tranzaksiya ichida atomik** yangilanadi: `UPDATE students SET balance = balance + $x` (o'qib-yozish emas).

| Amal | Balansga ta'siri |
|---|---|
| `POST /payments` | `+amount` |
| `DELETE /payments/:id` | `−amount` |
| `POST /payments/withdrawals` | `−amount` |
| `DELETE /payments/withdrawals/:id` | `+amount` |
| `POST /payments/charge-month` | har bir yechim uchun `−group.price` |

Qarzdor: `balance < 0` (faol va o'chirilmagan o'quvchi). Tekshiruv skripti (cron yoki test): `balance == (SELECT COALESCE(SUM(p),0) FROM payments) − (SELECT COALESCE(SUM(c),0) FROM charges)` — farq bo'lsa log/ogohlantirish.

---

## 4. Endpoint indeksi va algoritmlar

Maydon darajasidagi so'rov/javob shakllari va tiplar: **`docs/api-contract.md` §3–§4**. Quyida — rollar va ichki ish tartibi.
Barcha yo'llar `/api` ostida; "T" — tranzaksiya.

### 4.1 Auth

| Endpoint | Rol | Algoritm |
|---|---|---|
| `POST /auth/login` | public | telefonni `normPhone`; bo'sh telefon/parol -> 400; foydalanuvchi topilmasa, faol bo'lmasa yoki parol mos kelmasa -> 401 `"Telefon raqam yoki parol noto'g'ri"` (sabab ajratilmaydi); javob `{ token, user }`; refresh cookie o'rnatiladi (agar yoqilgan bo'lsa) |
| `POST /auth/logout` | public | refresh cookie'dagi tokenni bekor qiladi (`revokedAt`), cookie'ni tozalaydi; har doim `{ ok:true }` |
| `POST /auth/refresh` | cookie | refresh tokenni tekshiradi, **rotatsiya** (eskisi revoke + yangisi), yangi access `{ token }`; yaroqsiz -> 401 |
| `GET /auth/me` | ANY | `{ user }` |
| `PATCH /auth/me` | ANY | faqat `fullName,email,telegram,dob,gender` |
| `POST /auth/change-password` | ANY | joriy parol tekshiruvi; yangi 4–100 belgi va joriydan farqli; `tokenVersion++` va boshqa refresh tokenlar revoke |
| `POST /public/applications` | public | Lead yaratadi (`source="Website application"`, `status=new`, `comment="Kompaniya: …; Email: …"`); qattiq rate-limit + (ixtiyoriy) Turnstile/hCaptcha |

Har bir himoyalangan so'rovda: tokenni tekshirish -> foydalanuvchini DB'dan o'qish (rol va `active` har safar yangi) -> faol bo'lmasa 401.

### 4.2 Users

| Endpoint | Rol | Algoritm |
|---|---|---|
| `GET /users` | ANY | filtrlar `role, branchId, q` (ism yoki telefon qismi); `id asc`; faol bo'lmaganlar ham |
| `POST /users` | MANAGE | `role` default `teacher`; `ceo/admin` yaratish faqat ceo (403); telefon band -> 409; `password` berilmasa 8 raqamli vaqtinchalik parol generatsiya qilinadi va javobda `temporaryPassword` qaytadi (faqat shu holda); `uid` generatsiya; hash saqlanadi |
| `PATCH /users/:id` | MANAGE | CEO/admin ustida faqat ceo (o'zi o'zini tahrirlashi mumkin, lekin rol/faollikni emas); rol o'zgarishi: o'zida 400, privileged ga/dan faqat ceo; `active:false` o'zida 400; oxirgi faol CEO ni pasaytirish/faolsizlantirish 409; `password` (truthy) -> yangi hash + `tokenVersion++` |
| `DELETE /users/:id` | ADMINS | o'zini 400; privileged faqat ceo; oxirgi faol CEO 409; guruhi bor o'qituvchi 409; kaskad: reminders(userId) o'chadi, assigneeId null, notifications o'chadi; payments/charges `createdById` null bo'lib qoladi |

### 4.3 Catalog

| Endpoint | Rol | Algoritm |
|---|---|---|
| `GET /branches` | ANY | `[{id,name,address,phone}]` |
| `GET /courses` | ANY | har kurs uchun `groups[]` (har biri: faol o'quvchilar soni) va `students` = guruhlardagi faol o'quvchilar yig'indisi. N+1 bo'lmasin: `groupBy` / `_count` |
| `POST/PATCH /courses`, `DELETE` | MANAGE / ADMINS | nom (ci) va kod unikal 409; `lessonDuration` "<N> minutes" N 10..480; o'chirishda guruh bor -> 409; kaskad `leads.courseId = null` |
| `GET /rooms` | ANY | `?branchId`; `branch:{id,name}\|null` bilan |
| `POST/PATCH /rooms`, `DELETE` | MANAGE / ADMINS | nom filial ichida unikal (ci) 409; `capacity` kamaytirilsa, shu xonadagi biror guruhning faol o'quvchilari soni yangi sig'imdan ko'p bo'lsa 409; o'chirishda `groups.roomId = null` |

Branch CRUD mockda yo'q (frontend chaqirmaydi). Ixtiyoriy kengaytma: `POST/PATCH/DELETE /branches` (faqat ceo).

### 4.4 Groups

| Endpoint | Rol | Algoritm |
|---|---|---|
| `GET /groups` | ANY | `?status,branchId,teacherId`; teacher uchun avtomatik `teacherId = me`; har guruh `students[]` (o'chirilmagan barcha, chiqib ketganlar `enrolled:false`; har birida `joinedAt` va `leftAt` — faol bo'lsa `null`) va `studentCount` (faqat `enrolled`) bilan. Bitta so'rovda include qiling |
| `GET /groups/:id` | ANY | teacher uchun begona guruh -> 404 |
| `POST /groups` | MANAGE | `courseId` va `teacherId` mavjud bo'lishi shart (400 `"Kurs tanlanmagan"` / `"O'qituvchi tanlanmagan"`); tavsiya: `teacher.role == teacher`; `endDate >= startDate`; default'lar: `badge=""`, `badgeColor=blue`, `days="Odd days"`, `lessonStartTime="09:00"`, `price=0`, `status=Active`, `tags=[]` |
| `PATCH /groups/:id` | MANAGE | qisman; `roomId` o'zgarsa va faol o'quvchilar soni yangi xona sig'imidan ko'p bo'lsa 409 |
| `DELETE /groups/:id` | ADMINS | T: enrollments, attendance, grades o'chadi; `charges.groupId`, `reminders.groupId` null |
| `POST /groups/:id/students` | MANAGE | T: o'quvchi o'chirilmagan bo'lishi shart (404); allaqachon faol bo'lmasa sig'im tekshiruvi (409); mavjud nofaol enrollment qayta faollashtiriladi (`active=true, leftAt=null, joinedAt=now`), yo'q bo'lsa yaratiladi; javob — yangilangan `ApiGroup` |
| `DELETE /groups/:id/students/:sid` | MANAGE | enrollment `active=false, leftAt=now` (o'chirilmaydi); yo'q bo'lsa 404 `"Yozuv topilmadi"`; javob 200 — `ApiGroup` |

### 4.5 Students

| Endpoint | Rol | Algoritm |
|---|---|---|
| `GET /students` | ANY | `?q, groupId, debtors=1`; `id desc`; o'chirilmaganlar; teacher: faqat o'z guruhlaridagi FAOL o'quvchilar; `groups[]` — faqat faol enrollmentlar |
| `GET /students/:id` | ANY | + `payments[]` (faqat FINANCE; `date desc, id desc`); teacher begona o'quvchiga 404 |
| `POST /students` | MANAGE | validatsiya; dublikat 409; `groupId` berilsa guruh (404) va sig'im (409) tekshiriladi; `branchId` default = so'rov egasining filiali; T: o'quvchi + enrollment |
| `PATCH /students/:id` | MANAGE | whitelist: `fullName, phone, phone2, dob, gender, comment, active, branchId` |
| `DELETE /students/:id`, `POST /students/bulk-delete` | MANAGE | 3.5-bo'lim "O'quvchini o'chirish"; bulk <= 500; javob `{ deleted }` — haqiqatan o'chirilgan (avval o'chirilmagan) soni |

### 4.6 Payments / Withdrawals

| Endpoint | Rol | Algoritm |
|---|---|---|
| `GET /payments` | FINANCE | filtrlar `studentId, method, from, to` (sana oralig'i inklyuziv); `date desc, id desc`; har qator `student{id,fullName,phone}` va `createdBy` bilan (o'chirilgan o'quvchi ham ko'rsatiladi — tarix) |
| `POST /payments` | FINANCE | T: `amount>0`, `date` default bugun, `method` default `Cash`; `balance += amount`; `createdById=me`, `branchId = student.branchId`; javob qatori + `student.balance` (YANGI) |
| `DELETE /payments/:id` | ADMINS | T: `balance -= amount`; qator o'chadi |
| `GET /payments/withdrawals` | FINANCE | barcha charges (oylik yechimlar ham), `date desc, id desc`; `student`, `group{id,name,course{name}}`, `createdBy` bilan |
| `POST /payments/withdrawals` | FINANCE | T: `balance -= amount`; `groupId` ixtiyoriy (404 agar yo'q); `period = null` |
| `DELETE /payments/withdrawals/:id` | ADMINS | T: `balance += amount` |
| `POST /payments/charge-month` | ADMINS | 3.5-bo'lim "Oylik yechim"; `{period?}` default joriy oy (Toshkent); javob `{ charged, skipped }` |

### 4.6b Expenses

| Endpoint | Rol | Algoritm |
|---|---|---|
| `GET /expenses` | FINANCE | `?from,to,category`; `date desc, id desc` |
| `POST /expenses` | FINANCE | `title, amount` majburiy; default'lar: `category="Other"`, `date=bugun`, `method="Cash"`, `kind=expense`, `branchId=me.branchId` |
| `PATCH /expenses/:id` | FINANCE | qisman |
| `DELETE /expenses/:id` | ADMINS | |

### 4.7 Leads

| Endpoint | Rol | Algoritm |
|---|---|---|
| `GET /leads` | MANAGE | `?status,q`; `id desc`; `course{id,name}\|null`, `branch` bilan |
| `POST/PATCH/DELETE /leads` | MANAGE | `phone` — faqat raqamlar, bo'sh bo'lsa `"—"` (9 raqamlik tekshiruv YO'Q); `status` default `new`; `courseId` mavjud bo'lishi shart (400 `"Kurs topilmadi"`) |
| `POST /leads/:id/convert` | MANAGE | T: `converted` bo'lsa 409; `{groupId?}` (404 / sig'im 409); telefon aniq 9 raqam bo'lsagina o'quvchiga o'tadi, aks holda `""`; shu ism (ci) + telefonli o'chirilmagan o'quvchi bor bo'lsa YANGI yaratilmaydi, mavjudi ishlatiladi; yangi o'quvchi: `comment = lead.comment`, `branchId = lead.branchId`; guruh berilsa enroll; `lead.status = converted`; javob — `ApiStudent` |

### 4.8 Reminders / Notifications

| Endpoint | Rol | Algoritm |
|---|---|---|
| `GET /reminders` | ANY | ko'rinish: MANAGE hammasini; boshqalar `userId=me OR assigneeId=me`; `?done` ("1"/"true" => true, boshqa berilgan qiymat => false); `dueAt asc`; `student` faqat o'chirilmagan bo'lsa |
| `POST /reminders` | ANY | `userId=me`; `dueAt` formati tekshiriladi (`"YYYY-MM-DD"` yoki `"YYYY-MM-DDTHH:MM[:SS]"`); `assigneeId/studentId/groupId` mavjud bo'lishi shart (400) |
| `PATCH/DELETE /reminders/:id` | ANY | ko'ra olmaydigan eslatma -> 404 (ruxsat sizib chiqmasin) |
| `GET /notifications` | ANY | `userId = me OR userId IS NULL`; `createdAt desc, id desc`; **50 ta** limit; `read` = `notification_reads` da `(n, me)` bor |
| `POST /notifications/read-all` | ANY | faqat o'zining va umumiy bildirishnomalar uchun `notification_reads` ga upsert (`ON CONFLICT DO NOTHING`) |

Mock hech qayerda bildirishnoma "generatsiya" qilmaydi (faqat seed). Backend MVP'da ham shunday; keyin voqealar (yangi lead, qarz) uchun yaratish mumkin.

### 4.9 Attendance / Grades

| Endpoint | Rol | Algoritm |
|---|---|---|
| `GET /attendance` | TEACHING | `groupId` va `month=YYYY-MM` shart (400); guruh 404; teacher begona guruhga 403; xom qatorlar `{id,groupId,studentId,date,status}` |
| `PUT /attendance` | TEACHING | T: `groupId, date, records[]<=500`; AVVAL hammasi tekshiriladi (bittasi xato bo'lsa hech narsa yozilmaydi); o'quvchi shu guruhda HOZIR yoki AVVAL bo'lgan (enrollment mavjud) va o'chirilmagan bo'lishi shart (400 `"O'quvchi bu guruhga biriktirilmagan"`); upsert `(group, student, date)`; `{ saved }` |
| `DELETE /attendance?groupId&studentId&date` | TEACHING | idempotent o'chirish; 204 |
| `GET /attendance/report?date` | TEACHING | teacher: faqat o'z guruhlari; `{groupId,studentId,status}[]` |
| `GET /grades?groupId` | TEACHING | har o'quvchining eng so'nggi bahosi (`date`, so'ng `id` bo'yicha oxirgisi) |
| `PUT /grades` | TEACHING | `value` raqam bo'lmasa 400, aks holda `round` va 0..100 ga qisqartirish; o'quvchi guruhda bo'lgan bo'lishi shart; `date` default bugun; upsert `(group, student, date)`; javob `{groupId,studentId,value,date}` |
| `GET /grades/rating?from,to` | TEACHING | teacher: faqat o'z guruhlari; har `(student, group)` bo'yicha `round(avg(value))`; `name` va `group` — nomlar (topilmasa `""`) |

### 4.10 Dashboard

| Endpoint | Rol | Algoritm |
|---|---|---|
| `GET /dashboard/stats` | FINANCE | `api-contract.md` §4 dagi `DashboardStats` formulalari; "oy boshi" va "bugun" — Toshkent vaqti |
| `GET /dashboard/revenue` | FINANCE | oxirgi 12 oy (joriy oy oxirgi), har oy uchun `Σ payments.amount` (`date` oyi bo'yicha), nol bo'lsa ham qator bor; `month="YYYY-MM"` |
| `GET /dashboard/schedule` | ANY | 4-bo'lim oxiridagi shart: faqat `Active`, xonasi bor, kurs/xona mavjud, `lessonStartTime` yaroqli guruhlar; `rooms` — barcha xona nomlari; `dateRange` = `"{kun} {oy}—{kun} {oy}"` (oy: `jan feb mar apr may jun jul aug sep oct nov dec`); `days` xaritasi `api-contract.md` da |

### 4.11 Mock'da YO'Q, backend'da qo'shiladigan kengaytmalar

`POST /auth/refresh` (klient 401 da chaqiradi; yo'q bo'lsa 404 -> klient chiqarib yuboradi, zarar yo'q), `GET /health`, `POST/PATCH/DELETE /branches`.
`GET /groups/:id` mockda bor (frontend hozircha chaqirmaydi, ro'yxatdan oladi) — backend'da ham bo'lsin.

---

## 5. Biznes qoidalar (aniq)

### 5.1 O'quvchini o'chirish (`DELETE /students/:id`, `bulk-delete`)

T ichida, har bir o'chirilmagan (`deletedAt IS NULL`) o'quvchi uchun:
1. Unda kamida bitta `payment` yoki `charge` bor -> **soft-delete**: `deletedAt=now`, `active=false`; uning FAOL enrollmentlari yopiladi (`active=false`, `leftAt=now`). Pul tarixi, dashboard grafigi va hisobotlar o'zgarmaydi.
2. Yo'q -> **hard-delete**: enrollments, attendance, grades o'chadi; `reminders.studentId = null`; o'quvchi qatori o'chadi.
3. Natija: haqiqatan o'chirilgan o'quvchilar soni. Soft-delete qilingan o'quvchi: `GET /students` da yo'q, `GET /students/:id` 404, to'lov/yechim qabul qilmaydi (404), guruhga qo'shib bo'lmaydi (404), `GET /payments` qatorida esa ismi ko'rinaveradi.

### 5.2 Oylik yechim (`POST /payments/charge-month`)

`period` = berilgan yoki joriy oy (Toshkent); `periodStart = period-01`, `periodEnd = period-31` (satr solishtirish uchun yetarli). Har bir enrollment uchun:
- o'tkazib yuboriladi (hisoblanmaydi): enrollment faol emas, guruh `status != Active`, o'quvchi o'chirilgan yoki `active=false`;
- **muvofiq (eligible)** emas: `group.endDate < periodStart` yoki `group.startDate > periodEnd` yoki `enrollment.joinedAt` sanasi `> periodEnd` (davrdan keyin qo'shilgan);
- muvofiq: `eligible++`; agar `group.price <= 0` yoki shu `(student, group, period)` uchun yechim allaqachon bor -> yechilmaydi;
- aks holda: `Charge{ amount = group.price, date = bugun, period, groupId, comment = "{group.name} — {period}", createdById = me }`, `balance -= price`, `charged++`.
Javob: `{ charged, skipped: eligible - charged }`. Qayta chaqirish xavfsiz (idempotent): ikkinchi marta `charged = 0`.

### 5.3 Guruhga yozilish (enrollment)

- Bir o'quvchi bir guruhda faqat BITTA enrollment qatoriga ega (unikal). Chiqib ketish — `active=false, leftAt`; qayta qo'shilish — shu qator qayta faollashadi va `joinedAt = now` bo'ladi (sinov davri qayta hisoblanadi).
- Sig'im: faol o'quvchilar soni <= `room.capacity` (xona bor bo'lsa). Tekshiruv o'zgartirishdan OLDIN (409 `"Xona sig'imi to'lgan"`).
- O'quvchi bir nechta guruhda bo'lishi mumkin; `GET /students` da bir qator, `groups[]` ichida bir nechta guruh.

### 5.4 Davomat va baho

- Holatlar: `present, absent, late, excused`. Upsert kaliti `(groupId, studentId, date)`. Chiqib ketgan o'quvchining eski davomatini tuzatish mumkin (`wasMember`).
- Baho: bir kunda bitta qiymat (upsert); "joriy baho" = eng so'nggi sanadagi (teng bo'lsa — eng katta id). Reyting = `round(avg)` `(student, group)` bo'yicha, `from/to` sana oralig'ida.
- O'qituvchi faqat o'z guruhlari uchun (GET va PUT/DELETE) — aks holda 403 `"Ruxsat yo'q"`.

### 5.5 Dashboard hisoblari

Formulalar `docs/api-contract.md` §4 (`DashboardStats` izohlari). Muhim farq: `students` (UNIKAL o'quvchilar) UI'dagi Students sahifasi qatorlari (guruh bo'yicha) bilan mos kelmasligi mumkin — bu xato emas.

### 5.6 Chegirmalar (hozir yo'q)

Frontend'da `crm_group_discounts_<groupId>` localStorage'da saqlanadi va **pul hisobiga ta'sir qilmaydi** (charge-month `group.price` ni to'liq yechadi). Backend MVP'da ham shunday; 3-fazada `Discount` jadvali va charge-month'da qo'llash qo'shiladi.

---

## 6. Seed ma'lumotlar

Ikki rejim: `npm run seed:demo` (quyidagi to'liq demo) va `npm run seed:prod` (faqat birinchi CEO `ADMIN_PHONE/ADMIN_PASSWORD/ADMIN_NAME` env'dan + bitta filial). Production'da demo seed
FAQAT `SEED_DEMO=true` bo'lsagina ishlasin; demo parol (`1111`) production'da bo'lmasin. Mock `seed()` (`src/api/mock/store.ts`) bilan bir xil bo'lishi kerak:

**Filiallar** (id tartibida): `YA IELTS Campus`, `Main Campus`, `West Branch`.

**Kurslar** (`name`, `code`, `price`, `color`, `lessonDuration`, `courseDuration` oy, `description`):
English / ENG-001 / 500000 / #4f7cff / 90 minutes / 6 / General English;
IELTS / IEL-002 / 800000 / #a78bfa / 90 minutes / 4 / IELTS tayyorlov;
Korean / KOR-003 / 600000 / #f46b8a / 90 minutes / 6 / Koreys tili;
SAT / SAT-004 / 900000 / #34d399 / 120 minutes / 7 / SAT Math;
English Speaking / SPK-005 / 400000 / #f59e0b / 60 minutes / 5 / Speaking club.

**Xonalar** (`name`, `capacity`, filial): 1-xona 20 Main Campus; 2-xona 15 YA IELTS Campus; 3-xona 25 YA IELTS Campus; 4-xona 15 Main Campus; 5-xona 20 YA IELTS Campus; 7-xona 20 YA IELTS Campus.

**Foydalanuvchilar** (barchasining paroli `1111`, `active=true`; id tartibida, `uid`):

| id | uid | Ism | Telefon (kirish) | Rol | Foiz | Jins | Filial | Telegram | Tug'ilgan |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 1000001 | Odilbek Safarov | 915179774 (91 517 97 74) | ceo | - | Male | YA IELTS Campus | - | - |
| 2 | 1591260 | Pardayev Jahongir | 939866676 (93 986 66 76) | teacher | 20 | Male | YA IELTS Campus | @pardayev | 1995-06-14 |
| 3 | 1591261 | Rahimova Dilnoza | 901234567 | teacher | 15 | Female | Main Campus | @rahimova_d | - |
| 4 | 1591262 | Toshmatov Jasur | 942345678 | teacher | 18 | Male | YA IELTS Campus | @jasur_t | - |
| 5 | 1591263 | Karimov Ulugbek | 913456789 | teacher | 12 | Male | West Branch | @ulugbek_k | - |
| 6 | 1591264 | Yusupova Malika | 954567890 | teacher | 22 | Female | Main Campus | @malika_y | - |

Demo hisoblar: **CEO `91 517 97 74` / `1111`**, **o'qituvchi `93 986 66 76` / `1111`**. (Ro'yxatdagi 6 foydalanuvchining 5 tasi teacher — Teachers sahifasi `role=teacher` ni ko'rsatadi, CEO'ni emas.)

**Guruhlar** (hammasi `status=Active`, `tags=[]`; filial = o'qituvchining filiali; o'quvchilar ro'yxati keyingi jadvalda):

| # | Nom | Badge (rang) | Boshlanish – tugash | Kunlar, vaqt | Xona | Kurs | Narx | O'qituvchi |
|---|---|---|---|---|---|---|---|---|
| 1 | KIDS English | English Planet (blue) | 2026-04-15 – 2026-09-15 | Odd days 11:00 | 5-xona | English | 500000 | Pardayev |
| 2 | IELTS | CRAM (green) | 2026-04-13 – 2026-12-13 | Odd days 16:00 | 3-xona | IELTS | 800000 | Pardayev |
| 3 | Koreys tili | New group (amber) | 2026-04-13 – 2026-08-13 | Odd days 14:00 | 2-xona | Korean | 600000 | Pardayev |
| 4 | General English | Beginner (blue) | 2026-04-01 – 2026-10-01 | Even days 09:00 | 1-xona | English | 450000 | Rahimova |
| 5 | SAT Math | Intensive (amber) | 2026-04-10 – 2026-11-10 | Odd days 14:00 | 7-xona | SAT | 900000 | Toshmatov |
| 6 | Speaking Club | Advanced (green) | 2026-04-05 – 2026-09-05 | Every day 18:00 | 4-xona | English Speaking | 400000 | Yusupova |

Tavsiya: backend seed'da guruh sanalarini **seed ishga tushgan sanaga nisbatan** qiling (boshlanish = bugun − 2 oy, tugash = bugun + 4 oy), aks holda
`charge-month` muddati o'tgan guruhlarni o'tkazib yuboradi va demo "bo'sh" ko'rinadi (mockda sanalar qat'iy 2026-04..12).

**O'quvchilar** (23 ta unikal; kalit = ism + telefon; id birinchi uchragan tartibda; `active=true`; filial = birinchi guruh o'qituvchisining filiali; `createdAt=now`):

| Guruh | O'quvchilar (telefon 9 raqam; `*` = enrollment `active=false`, ya'ni guruhdan chiqqan) |
|---|---|
| 1 KIDS English (11) | Bo'ronov Oybek 770222504; Xo'shboqova Charos 972421480; Eshboyev Abdulla 938464146; Baxtiyorova Shahribonu 936009225; Jumayev Asror 941676717; O'tashev Asror 947138284; Nortojiyeva Nafosat 915881405; Ostanaqulova Marjona 990159311; Turdimurodova Xumora 945433387; Turdimurodov Asadbek 945433387; Eshmo'minova Yasira 943866700 |
| 2 IELTS (5) | Aliyev Bobur 901234567; Karimova Dilnoza 932345678; Toshmatov Jasur 943456789 `*`; Nazarova Kamola 954567890; Ergashev Temur 943334455 |
| 3 Koreys tili (3) | Yusupov Sherzod 914567890; Nazarova Zulfiya 955678901; Holiqova Munira 936789012 |
| 4 General English (2) | Sobirov Amir 901112233; Holiqova Munira 936789012 (3-guruhdagi bilan BIR XIL o'quvchi) |
| 5 SAT Math (3) | Ergashev Temur 943334455 (IELTS bilan bir xil); Nazarova Kamola 954567890 (bir xil); Abdullayev Sanjar 975556677 `*` |
| 6 Speaking Club (2) | Rakhimov Sanjar 916667788; Ismoilova Nargiza 937778899 |

Jami 26 enrollment; `joinedAt = guruh boshlanish sanasi 00:00 UTC`; chiqqanlarda `leftAt = seed vaqti`.

**To'lovlar va yechimlar** (deterministik; `students` ni id bo'yicha `i = 0..22` tartibida aylaning; `ceo` = createdBy; metodlar `[Cash, Card, Click, Payme]`):
- `i % 3 == 2` bo'lsa (qarzdor): bitta `Charge` — `amount=300000`, `period = oldingi oy`, `date = "{oldingi oy}-05"`, `balance -= 300000`;
- aks holda: `count = 2 + (i % 4)` ta to'lov, `k = 0..count-1`: `amount = 400000 + ((i+k) % 4) * 100000`, `method = methods[(i+k) % 4]`, `date = bugun − (k*30 + i%25) kun`, `balance += amount`; so'ng bitta `Charge` — `amount=500000`, `period = joriy oy`, `date = bugun`, `balance -= 500000`.
- `Charge.groupId` = o'quvchining BIRINCHI FAOL enrollment guruhi (bo'lmasa null); `comment = "{guruh nomi} — {period}"` (guruh bo'lmasa: `"Oldingi oylar qarzi"` / `"Oylik to'lov"`).
- Natija: har bir `student.balance` aynan `Σ payments − Σ charges`.

**Xarajatlar**: `m = 0..3` oy uchun 3 tadan, `date = bugun − (m*30 + 5) kun`, `method=Cash`, `kind=expense`, `branchId=null`: (`Ijara`, `Rent`, 3 000 000), (`Kommunal to'lovlar`, `Utilities`, 600 000), (`Marketing (Instagram)`, `Marketing`, 800 000).

**Lead'lar** (`createdAt = hozir − idx*5 kun`, `branchId=null`, `comment=null`): Sardor Aliyev 901112233 Instagram `new` IELTS; Madina Qodirova 935556677 Telegram `contacted` English; Bekzod Rustamov 977778899 Referral `trial` SAT; Aziza Karimova 909990011 Website `new` Korean.

**Eslatma**: `"Qarzdor o'quvchilarga qo'ng'iroq qilish"`, note `"Oy oxirigacha"`, tags `Finance`, `dueAt = "{ertaga}T10:00"`, owner va assignee = CEO.
**Bildirishnomalar** (userId = null): `"CRM tizimiga xush kelibsiz!"`, `"Demo ma'lumotlar yuklandi."`.
Davomat va baholar seedda YO'Q.

---

## 7. Auth dizayni

- **Parol**: `bcryptjs` (cost 10–12) yoki argon2id. Mock parollari ochiq matn — backend ularni faqat seed vaqtida hash'lab yozadi. Minimal uzunlik shartnomada 4 (mock bilan mos); keyinroq 8 ga ko'tarish UI o'zgarishini talab qiladi.
- **Access token**: JWT (HS256), payload `{ sub: userId, role, tv: tokenVersion }`, muddati `JWT_ACCESS_TTL`. Frontend token ichidagi hech narsani o'qimaydi — faqat `Authorization: Bearer`.
  - MVP (refresh'siz): `12h`; kirish `POST /auth/login -> {token}`; muddat tugasa klient avtomatik chiqaradi (`AUTH_EXPIRED_EVENT`). `VITE_API_REFRESH=off` qo'ying.
  - Keyin: `15m–1h` + refresh.
- **Refresh token**: tasodifiy 256 bit; DB'da faqat SHA-256 hash; `httpOnly; Secure; SameSite=Lax` (frontend va API bir domen — Vercel rewrite) yoki `SameSite=None` (boshqa domen); `Path=/api/auth`; muddat 30 kun; har refresh'da **rotatsiya**, eski token qayta ishlatilsa (reuse) — shu foydalanuvchining barcha refresh tokenlari revoke. Frontend: `VITE_API_COOKIES=true` (login/refresh/logout `credentials: include`).
- **Har so'rovda** foydalanuvchi DB'dan o'qiladi (`active`, `role`, `tokenVersion`) — rol o'zgarishi/faolsizlantirish darhol kuchga kiradi (mock ham shunday).
- **Login himoyasi**: IP+telefon bo'yicha 10 urinish/15 daqiqa, keyin 429; xabar bir xil `"Telefon raqam yoki parol noto'g'ri"`; muvaffaqiyatsiz urinishlar logga.
- **Ko'p filial**: `branchId` hamma yozuvda ixtiyoriy. MVP: mock kabi — server filial bo'yicha CHEKLAMAYDI (hamma xodim hamma filialni ko'radi; UI `BranchContext` orqali filtrlaydi). 2-faza: `BRANCH_SCOPING=on` — ceo/admin hammasini, boshqalar faqat o'z `branchId` ni ko'radi/yozadi; barcha ro'yxat endpointlari `branchId` filtrini qo'llaydi.

---

## 8. Xavfsizlik, validatsiya, kuzatuv

- Hamma kirish (body, query, params) validatsiya qilinadi; satr uzunligi cheklari mockdagi kabi (ism 2–80, izoh 5000, ...). Noma'lum maydonlar tashlanadi.
- SQL — faqat Prisma (parametrlangan); xom SQL kerak bo'lsa `$queryRaw` tagged template.
- Rate limit: umumiy 300/daq/IP; `/auth/login` 10/15daq; `/public/applications` 5/soat/IP. 429 matni: `"Juda ko'p so'rov yuborildi. Biroz kutib, qayta urinib ko'ring."`.
- `helmet`; CORS faqat `CORS_ORIGINS` ro'yxati (wildcard + credentials yo'q); `x-powered-by` o'chiq.
- Loglar: har so'rov `reqId`, user id, method, path, status, ms. `Authorization`, `password`, `token`, `cookie` — `redact`.
- **Audit log** (2-faza): `AuditLog(userId, action, entity, entityId, meta, ip, createdAt)` — to'lov/yechim/o'chirish/rol o'zgarishi/login. `Reports -> Logs` hozir to'lov, yechim va xarajatlarni birlashtirib ko'rsatadi (audit emas); audit endpoint keyin: `GET /audit?from&to&userId&entity`.
- Fayl yuklash (3-faza): S3-mos (Cloudflare R2 / MinIO / S3) presigned URL; DB'da faqat kalit; tur/hajm cheklovi.
- Zaxira: Render Postgres avtomatik backup (rejaga qarab) + haftalik `pg_dump` -> S3/R2; tiklash tartibini bir marta sinab ko'ring.
- Maxfiylik: `GET /users` telefon raqamlarini barcha rollarga beradi (Teachers sahifasi shuni kutadi) — 2-fazada o'qituvchi/buxgalter uchun qisqartirish mumkin (UI bilan kelishib).

---

## 9. Deploy (Render + Vercel)

### 9.1 `render.yaml` (repo ildizida; qoralama)

```yaml
databases:
  - name: edu-crm-db
    databaseName: edu_crm
    user: edu_crm
    plan: free                 # Render shartlarini tekshiring: bepul Postgres muddati cheklangan bo'lishi mumkin -> production uchun pullik reja
services:
  - type: web
    name: edu-crm-api
    runtime: node
    rootDir: backend
    plan: free                 # bepul web servis uxlab qoladi (cold start ~30–60s) -> production uchun pullik reja
    buildCommand: npm ci && npx prisma generate && npm run build
    startCommand: npx prisma migrate deploy && node dist/server.js
    healthCheckPath: /health
    envVars:
      - key: NODE_VERSION
        value: 22
      - key: DATABASE_URL
        fromDatabase: { name: edu-crm-db, property: connectionString }
      - key: JWT_ACCESS_SECRET
        generateValue: true
      - key: JWT_ACCESS_TTL
        value: 12h
      - key: CORS_ORIGINS
        sync: false            # Render panelida qo'lda: https://<frontend>.vercel.app
      - key: ADMIN_PHONE
        sync: false
      - key: ADMIN_PASSWORD
        sync: false
      - key: SEED_DEMO
        value: "false"
```
Birinchi deploy'dan keyin: `npm run seed:prod` (yoki `seed:demo` faqat sinov muhitida) — Render Shell yoki bir martalik job orqali.
`preDeployCommand` (to'lovli rejalarda) `prisma migrate deploy` uchun qulayroq; yuqoridagi `startCommand` zanjiri hamma rejada ishlaydi.

### 9.2 Muhit o'zgaruvchilari (backend)

```
NODE_ENV=production              PORT (Render beradi)             DATABASE_URL
JWT_ACCESS_SECRET (>=32 tasodifiy belgi)     JWT_ACCESS_TTL=12h (MVP) | 15m + JWT_REFRESH_TTL=30d (refresh bilan)
CORS_ORIGINS=https://app.example.com,https://*.vercel.app (aniq ro'yxat tavsiya)
COOKIE_SECURE=true   COOKIE_SAMESITE=lax|none   COOKIE_PATH=/api/auth
BCRYPT_ROUNDS=10     TZ_NAME=Asia/Tashkent       LOG_LEVEL=info
SEED_DEMO=false      ADMIN_PHONE  ADMIN_PASSWORD  ADMIN_NAME
(keyinroq) SMS_PROVIDER=eskiz|playmobile  ESKIZ_EMAIL  ESKIZ_PASSWORD  SMS_SENDER  S3_ENDPOINT  S3_BUCKET  S3_KEY  S3_SECRET  TURNSTILE_SECRET
```

### 9.3 Frontend (Vercel) ulash

Variant A (tavsiya) — **bir domen orqali proksi** (CORS va cookie muammosi yo'q). `vercel.json` da SPA fallback'dan OLDIN:
```json
"rewrites": [
  { "source": "/api/:path*", "destination": "https://edu-crm-api.onrender.com/api/:path*" },
  { "source": "/(.*)", "destination": "/index.html" }
]
```
Vercel'da `VITE_API_URL=/api` (nisbiy yo'l qo'llab-quvvatlanadi). Refresh cookie'si `SameSite=Lax`, `Path=/api/auth`.
Variant B — to'g'ridan-to'g'ri: `VITE_API_URL=https://edu-crm-api.onrender.com/api`, backend'da `CORS_ORIGINS` = Vercel domeni. Boshqa domendagi cookie (third-party) brauzerlarda bloklanishi mumkin -> MVP'da refresh'siz (`VITE_API_REFRESH=off`, access 12h).

`VITE_*` o'zgaruvchilari build vaqtida kodga joylanadi: qiymat o'zgarsa Vercel'da **qayta build** (redeploy) kerak.
Render bepul rejasida server uxlab qolgan bo'lsa birinchi so'rov 30 soniyadan oshishi mumkin — klient 30 soniyada uzadi (`"Server javob bermadi (vaqt tugadi)..."`); production uchun pullik reja yoki tashqi "ping" (UptimeRobot) ishlating.

---

## 10. Pagination, filtr, tezlik

- Mock massivni to'liq qaytaradi, frontend o'zi filtrlaydi/sahifalaydi. **Shartnomani buzmaslik uchun** backend ham massivni to'liq qaytaradi.
- Qaysi so'rovlar "issiq": `DataContext` har yangilanishda (har amaldan keyin ham) BIR VAQTDA 6 ta ro'yxat oladi: `GET /groups`, `/students`, `/users`, `/courses`, `/rooms`, `/branches`. Ularning har biri (~1–5 mingtagacha qator) 200 ms ichida qaytishi kerak: Prisma `include/select` bilan N+1 yo'q, `compression`, kerakli indekslar (3.2).
- Keyin (kerak bo'lsa): `?limit=&offset=` + `X-Total-Count` sarlavhasi, `ETag`/`If-None-Match` (304), `GET /students` uchun server-side qidiruv indeksi (`pg_trgm`). Bu ixtiyoriy parametrlar mavjud so'rovlarni buzmaydi.

---

## 11. Frontend migratsiya ro'yxati

1. Backend deploy qilindi, `GET /health` 200, `POST /auth/login` demo/CEO bilan ishlaydi.
2. Vercel -> Project -> Environment Variables: `VITE_API_URL` (`/api` yoki to'liq URL, oxirida `/api`), kerak bo'lsa `VITE_API_COOKIES=true`, `VITE_API_REFRESH=off|on`. **Qayta build.**
3. CORS: `CORS_ORIGINS` ga Vercel domeni (preview domenlar kerak bo'lsa alohida). `Authorization`, `Content-Type` ruxsat; `OPTIONS` 204.
4. Token saqlash: hozir `localStorage["crm_token"]` (access). Refresh yoqilganda faqat httpOnly cookie'da.
5. Raqamlar JSON'da **number** (BigInt -> Number); sana `YYYY-MM-DD`; timestamp ISO.
6. `DELETE` — 204 (tanasiz). Frontend `res.status === 204` ni kutadi.
7. Login sahifasidagi tayyor (prefilled) demo hisob ma'lumotlarini olib tashlash (UI tomoni; production uchun).
8. `Salaries`, `Forms`, `Blog`, `Tags`, `Holidays`, `Archive reasons`, guruh izohlari/chegirmalari, o'qituvchi eslatmalari hozir localStorage'da (`docs/DATA_STATUS.md`) — backend'ga o'tmaguncha qurilmalar o'rtasida sinxron bo'lmaydi; foydalanuvchiga bildirish yoki 3-fazani rejalash.
9. Eski demo ma'lumot (`crm_mock_db_v2`) brauzerlarda qoladi — ishlatilmaydi; `localStorage.clear()` mumkin.
10. Contract test (12-bo'lim) yashil bo'lgach production URL'ga o'tkazing.

---

## 12. Test strategiyasi

- **Contract testlar** (`backend/test/contract`): har endpoint uchun `supertest` — status, javob kalitlari (`api-contract.md` tiplari), xato matni (aynan mock matni), rol matritsasi (har bir rol x har bir endpoint: 200/403).
- **Mock bilan solishtirish**: `src/api/mock/routes.ts` ni Node'da import qilib bo'ladi (faqat `localStorage` shim kerak: `getItem/setItem/removeItem`; `window` yo'q bo'lsa store tinglovchilarni ulamaydi). Bir xil stsenariy (login -> o'quvchi yaratish -> to'lov -> yechim -> charge-month -> o'chirish) mock'da va backend'da yuritiladi; javoblar `id`/timestamp normallashtirilib solishtiriladi.
- **Invariantlar**: (a) har `student.balance == Σ payments − Σ charges`; (b) guruhdagi faol o'quvchilar <= xona sig'imi; (c) charge-month ikki marta chaqirilsa ikkinchisida `charged=0`; (d) o'quvchini o'chirgandan keyin to'lovlar tarixi va dashboard grafigi o'zgarmaydi; (e) teacher begona guruh/o'quvchini ko'ra olmaydi; (f) oxirgi faol CEO himoyalangan.
- **Poyga**: parallel 20 ta `POST /groups/:id/students` (sig'im 15) -> 15 tasi o'tadi, qolgani 409.
- CI: `prisma migrate deploy` + test bazasi (docker postgres), `npm test`.

---

## 13. Roadmap (taxminiy, 1 ta backend dasturchi uchun)

| Faza | Mazmun | Taxminiy vaqt |
|---|---|---|
| 0. Skelet | `backend/`, env, Prisma sxemasi + migratsiya, seed (demo/prod), `/health`, error/validate/auth middleware, Render'ga birinchi deploy | 1–2 kun |
| 1. MVP (frontend real ma'lumot bilan ishlaydi) | auth (login/me/change-password), users, branches/courses/rooms, groups (+enrollment, sig'im), students (+soft/hard delete, bulk), payments/withdrawals/charge-month/balans, expenses; rol matritsasi; contract testlar | 6–8 kun |
| 2. To'liq paritet | leads (+convert, public applications), reminders, notifications, attendance, grades/rating, dashboard (stats/revenue/schedule), rate-limit, refresh cookie + Vercel proksi, loglar, zaxira | 4–5 kun |
| 3. localStorage bo'limlari backend'ga | forms, blog, tags, holidays, archive reasons, group comments, teacher notes, chegirmalar (+charge-month'da qo'llash), salaries hisob-kitobi, audit log, fayl yuklash | 1.5–2 hafta |
| 4. Integratsiyalar | SMS (Eskiz/Playmobile) + shablonlar + hisobot, Click/Payme/Uzum to'lovlari (webhook), VoIP (Asterisk/OnlinePBX/Zadarma), Telegram bot, eksport (CSV/XLSX), filial bo'yicha server cheklovi, 2FA | 2–4 hafta |

MVP (0+1) ≈ 1,5–2 hafta; to'liq paritet (0–2) ≈ 3 hafta; hamma narsa ≈ 2 oy.

---

## 14. Keyingi fazalar uchun endpointlar (hozir frontend localStorage/xotira ishlatadi)

Nomlar taklif; frontend ularni hozircha chaqirmaydi (qo'shilganda `useLocalList` o'rniga API ulanadi).

| Modul | Endpointlar | Hozirgi manba |
|---|---|---|
| Teglar | `GET/POST/PATCH/DELETE /tags` | `crm_tags` |
| Dam olish kunlari | `/holidays` | `crm_holidays` |
| Arxiv sabablari | `/archive-reasons` | `crm_archive_reasons` |
| Formalar (lead form) | `/forms` + `POST /public/forms/:id/submit` | `crm_forms` |
| Blog / yangiliklar | `/blog/posts` | `crm_blog` |
| Guruh izohlari | `/groups/:id/comments` | `crm_group_comments_<id>` |
| Chegirmalar | `/groups/:id/discounts` (+ charge-month'da qo'llash) | `crm_group_discounts_<id>` |
| O'qituvchi eslatmalari | `/users/:id/notes` | `crm_teacher_notes_<id>` |
| Maoshlar | `/salaries/settings`, `GET /salaries?month=` | faqat xotira (`Salaries.tsx`) |
| SMS | `POST /sms/send`, `GET /sms/logs`, `/sms/templates` | UI-only (`SendSmsModal` demo toast) |
| VoIP/qo'ng'iroqlar | `/calls`, webhook | UI-only |
| Audit | `GET /audit` | yo'q |
| Filiallar | `POST/PATCH/DELETE /branches` | seed |
| Imtihonlar / onlayn darslar | `/groups/:id/exams`, `/groups/:id/lessons` | placeholder tablar |
