// Backend o'rnini bosuvchi demo yo'naltirgich: API so'rovlarini brauzer ichidagi ma'lumotlar bilan bajaradi.
// Javob shakllari kelajakdagi haqiqiy backend bilan bir xil (docs/BACKEND_PLAN.md).
//
// Qoidalar:
//  - har bir handler avval TEKSHIRADI (validatsiya, ruxsat, havolalar), keyin o'zgartiradi va save() chaqiradi;
//  - serializatorlar indekslardan (Map) foydalanadi — katta bazada ham so'rov O(n) bo'lib qoladi;
//  - kutilmagan xatolik (TypeError va h.k.) ApiError(500) ga o'raladi, UI'ga inglizcha JS xabari chiqmaydi.

import { ApiError } from "../errors";
import {
  dbRevision, getDb, monthKeyAgo, nextId, save, todayISO, touch,
  type BranchRow, type ChargeRow, type CourseRow, type EnrollmentRow, type ExpenseRow, type GroupRow, type LeadRow,
  type NotificationRow, type ReminderRow, type RoomRow, type StudentRow, type UserRow,
} from "./store";

type Query = Record<string, string | undefined>;
interface Ctx {
  params: Record<string, string>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
  query: Query;
  user: UserRow | null;
}
type Handler = (c: Ctx) => unknown;

/* eslint-disable @typescript-eslint/no-explicit-any */

function fail(status: number, message: string): never {
  throw new ApiError(status, message);
}

const ROLES = ["ceo", "admin", "manager", "accountant", "teacher"] as const;
const ANY: readonly string[] = ROLES;
const MANAGE = ["ceo", "admin", "manager"];
const FINANCE = ["ceo", "admin", "manager", "accountant"];
const ADMINS = ["ceo", "admin"];
const TEACHING = ["ceo", "admin", "manager", "teacher"];
/** Faqat CEO boshqara oladigan rollar */
const PRIVILEGED = ["ceo", "admin"];
const MAX_AMOUNT = 100_000_000_000; // 100 mlrd so'm — undan katta qiymat xato deb hisoblanadi
const ATTENDANCE_STATUSES = ["present", "absent", "late", "excused"] as const;
const LEAD_STATUSES = ["new", "contacted", "trial", "converted", "lost"] as const;

const normPhone = (raw: unknown) => {
  const d = String(raw ?? "").replace(/\D/g, "");
  return d.length > 9 && d.startsWith("998") ? d.slice(3) : d;
};

const need = (c: Ctx, roles: readonly string[]) => {
  if (!c.user) fail(401, "Avtorizatsiya talab qilinadi");
  if (!roles.includes(c.user.role)) fail(403, "Bu amal uchun ruxsat yo'q");
};

/* ───────── Validatsiya yordamchilari ───────── */

const isBlank = (v: unknown) => v === undefined || v === null || v === "";

const text = (v: unknown, label: string, min = 1, max = 120): string => {
  const t = typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "";
  if (t.length < min) fail(400, min <= 1 ? `${label} kerak` : `${label} kamida ${min} belgi bo'lishi kerak`);
  if (t.length > max) fail(400, `${label} ${max} belgidan oshmasligi kerak`);
  return t;
};
const optText = (v: unknown, label: string, max = 500): string | null => {
  if (isBlank(v)) return null;
  const t = String(v).trim();
  if (t.length > max) fail(400, `${label} ${max} belgidan oshmasligi kerak`);
  return t || null;
};
/** So'm: butun son, chekli, (allowZero bo'lmasa) 0 dan katta */
const money = (v: unknown, label = "Summa", allowZero = false): number => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  if (!Number.isFinite(n) || n < 0 || (!allowZero && n === 0)) {
    fail(400, allowZero ? `${label} manfiy bo'lmasligi kerak` : `${label} 0 dan katta bo'lishi kerak`);
  }
  if (n > MAX_AMOUNT) fail(400, `${label} juda katta`);
  return Math.round(n);
};
const intIn = (v: unknown, label: string, min: number, max: number): number => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  if (!Number.isInteger(n) || n < min || n > max) fail(400, `${label} ${min} dan ${max} gacha butun son bo'lishi kerak`);
  return n;
};
const dayOf = (v: unknown, label = "Sana"): string => {
  if (isBlank(v)) fail(400, `${label} kerak`);
  const s = typeof v === "string" ? v : "";
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00Z`) : null;
  if (!d || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) fail(400, `${label} YYYY-MM-DD ko'rinishida bo'lishi kerak`);
  return s;
};
const optDay = (v: unknown, label: string): string | null => (isBlank(v) ? null : dayOf(v, label));
const periodOf = (v: unknown): string => {
  const s = typeof v === "string" ? v : "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(s)) fail(400, "Davr YYYY-MM ko'rinishida bo'lishi kerak");
  return s;
};
const timeOf = (v: unknown): string => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(v ?? "").trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) fail(400, "Dars vaqti SS:DD ko'rinishida bo'lishi kerak (masalan 09:00)");
  return `${m[1].padStart(2, "0")}:${m[2]}`;
};
const numIn = (v: unknown, label: string, min: number, max: number): number => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  if (!Number.isFinite(n) || n < min || n > max) fail(400, `${label} ${min} dan ${max} gacha bo'lishi kerak`);
  return Math.round(n * 100) / 100;
};
const idOf = (v: unknown, label: string): number => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  if (!Number.isSafeInteger(n) || n <= 0) fail(400, `${label} noto'g'ri`);
  return n;
};
const pick = <T extends string>(v: unknown, list: readonly T[], label: string): T =>
  list.includes(v as T) ? (v as T) : fail(400, `${label} noto'g'ri`);
const emailOf = (v: unknown): string | null => {
  const t = optText(v, "Email", 120);
  if (t && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) fail(400, "Email noto'g'ri");
  return t;
};
const tagsOf = (v: unknown): string[] => {
  if (!Array.isArray(v)) fail(400, "Teglar ro'yxat bo'lishi kerak");
  if (v.length > 10) fail(400, "Teglar soni 10 tadan oshmasligi kerak");
  return v.map((t) => text(t, "Teg", 1, 30));
};
const phoneOf = (v: unknown): string => {
  const p = normPhone(v);
  if (p.length !== 9) fail(400, "Telefon raqam 9 ta raqamdan iborat bo'lishi kerak");
  return p;
};

/* ───────── Indekslar (id bo'yicha tez qidirish) ───────── */

interface Ix {
  users: Map<number, UserRow>;
  courses: Map<number, CourseRow>;
  rooms: Map<number, RoomRow>;
  branches: Map<number, BranchRow>;
  students: Map<number, StudentRow>;
  groups: Map<number, GroupRow>;
  byGroup: Map<number, EnrollmentRow[]>;
  byStudent: Map<number, EnrollmentRow[]>;
}
let ixCache: { rev: number; ix: Ix } | null = null;

const mapById = <T extends { id: number }>(list: T[]) => new Map(list.map((r) => [r.id, r] as const));
const pushTo = <K, V>(m: Map<K, V[]>, k: K, v: V) => {
  const a = m.get(k);
  if (a) a.push(v);
  else m.set(k, [v]);
};

function ix(): Ix {
  const rev = dbRevision();
  if (ixCache && ixCache.rev === rev) return ixCache.ix;
  const db = getDb();
  const byGroup = new Map<number, EnrollmentRow[]>();
  const byStudent = new Map<number, EnrollmentRow[]>();
  for (const e of db.enrollments) {
    pushTo(byGroup, e.groupId, e);
    pushTo(byStudent, e.studentId, e);
  }
  const built: Ix = {
    users: mapById(db.users), courses: mapById(db.courses), rooms: mapById(db.rooms), branches: mapById(db.branches),
    students: mapById(db.students), groups: mapById(db.groups), byGroup, byStudent,
  };
  ixCache = { rev, ix: built };
  return built;
}

const refName = (m: Map<number, { id: number; name: string }>, id: number | null) => {
  const x = id == null ? undefined : m.get(id);
  return x ? { id: x.id, name: x.name } : null;
};
const liveStudent = (id: number): StudentRow | undefined => {
  const s = ix().students.get(id);
  return s && !s.deletedAt ? s : undefined;
};
const countActive = (groupId: number) =>
  (ix().byGroup.get(groupId) ?? []).filter((e) => e.active && liveStudent(e.studentId)).length;

/* ───────── Serializatorlar ───────── */

function serializeUser(u: UserRow) {
  const x = ix();
  return {
    id: u.id, uid: u.uid, fullName: u.fullName, phone: u.phone, email: u.email, telegram: u.telegram,
    role: u.role, dob: u.dob, gender: u.gender, percent: u.percent, active: u.active, branchId: u.branchId,
    branch: refName(x.branches, u.branchId),
  };
}

/** Guruhning kurs / o'qituvchi / xona / filial havolalari (bog'liqlik uzilgan bo'lsa ham javob sinmaydi) */
function groupRefs(g: GroupRow) {
  const x = ix();
  const course = x.courses.get(g.courseId);
  const teacher = x.users.get(g.teacherId);
  const room = g.roomId == null ? undefined : x.rooms.get(g.roomId);
  return {
    course: { id: g.courseId, name: course?.name ?? "—", color: course?.color ?? "#94a3b8" },
    teacher: { id: g.teacherId, fullName: teacher?.fullName ?? "—" },
    room: room ? { id: room.id, name: room.name, capacity: room.capacity } : null,
    branch: refName(x.branches, g.branchId),
  };
}

function serializeGroup(g: GroupRow) {
  const x = ix();
  const refs = groupRefs(g);
  const students = (x.byGroup.get(g.id) ?? []).flatMap((e) => {
    const s = liveStudent(e.studentId);
    return s
      ? [{ id: s.id, fullName: s.fullName, phone: s.phone, balance: s.balance, active: e.active && s.active, enrolled: e.active, joinedAt: e.joinedAt, leftAt: e.active ? null : e.leftAt }]
      : [];
  });
  return {
    id: g.id, name: g.name, badge: g.badge, badgeColor: g.badgeColor, startDate: g.startDate, endDate: g.endDate,
    days: g.days, lessonStartTime: g.lessonStartTime, price: g.price, status: g.status, tags: g.tags,
    courseId: g.courseId, course: refs.course,
    teacherId: g.teacherId, teacher: refs.teacher,
    roomId: g.roomId, room: refs.room,
    branchId: g.branchId, branch: refs.branch,
    studentCount: students.filter((s) => s.enrolled).length, students,
  };
}

function serializeStudent(s: StudentRow) {
  const x = ix();
  const groups = (x.byStudent.get(s.id) ?? []).flatMap((e) => {
    const g = e.active ? x.groups.get(e.groupId) : undefined;
    if (!g) return [];
    const refs = groupRefs(g);
    return [{
      groupId: g.id, name: g.name, badge: g.badge, badgeColor: g.badgeColor, days: g.days,
      lessonStartTime: g.lessonStartTime, startDate: g.startDate, endDate: g.endDate, price: g.price,
      course: refs.course, teacher: refs.teacher, room: refs.room, branch: refs.branch, joinedAt: e.joinedAt,
    }];
  });
  return {
    id: s.id, fullName: s.fullName, phone: s.phone, phone2: s.phone2, dob: s.dob, gender: s.gender,
    comment: s.comment, balance: s.balance, active: s.active, branchId: s.branchId,
    branch: refName(x.branches, s.branchId), createdAt: s.createdAt, groups,
  };
}

const personRef = (id: number | null) => {
  const u = id == null ? undefined : ix().users.get(id);
  return u ? { id: u.id, fullName: u.fullName } : null;
};

/* ───────── Yordamchilar ───────── */

const visibleGroups = (c: Ctx) => {
  const db = getDb();
  return c.user!.role === "teacher" ? db.groups.filter((g) => g.teacherId === c.user!.id) : db.groups;
};

const inRange = (date: string, from?: string, to?: string) => (!from || date >= from) && (!to || date <= to);

/** Telefon yoki ism bo'yicha qidiruv: so'rovdagi raqamlar formatlangan ("(93) 986-66") bo'lsa ham topiladi */
const matchesQuery = (q: string, name: string, phone: string) => {
  if (!q) return true;
  if (name.toLowerCase().includes(q)) return true;
  const qd = q.replace(/\D/g, "");
  return phone.includes(qd || q);
};

function newUid() {
  const db = getDb();
  const used = new Set(db.users.map((u) => u.uid));
  // Cheklangan urinishlar: tasodifiy son band bo'lsa qayta tanlaymiz, oxirida ketma-ket qidiramiz — cheksiz sikl bo'lmaydi
  for (let i = 0; i < 50; i++) {
    const uid = String(1_000_000 + Math.floor(Math.random() * 8_999_999));
    if (!used.has(uid)) return uid;
  }
  let n = 1_000_000 + db.users.length;
  while (used.has(String(n))) n++;
  return String(n);
}

const branchRef = (v: unknown): number | null => {
  if (isBlank(v)) return null;
  const id = idOf(v, "Filial");
  if (!ix().branches.has(id)) fail(400, "Filial topilmadi");
  return id;
};

/** Guruhga o'quvchi qo'shishdan oldin xona sig'imini tekshiradi (o'zgartirishdan OLDIN chaqiriladi) */
function assertRoomFree(g: GroupRow, studentId: number) {
  const room = g.roomId == null ? undefined : ix().rooms.get(g.roomId);
  const already = (ix().byGroup.get(g.id) ?? []).some((e) => e.studentId === studentId && e.active);
  if (room && !already && countActive(g.id) >= room.capacity) fail(409, "Xona sig'imi to'lgan");
}

/** O'quvchini guruhga yozadi (sig'im oldindan tekshirilgan bo'lishi kerak). Qayta qo'shilsa — yangi `joinedAt` */
function enroll(g: GroupRow, studentId: number) {
  const db = getDb();
  const now = new Date().toISOString();
  const existing = db.enrollments.find((e) => e.groupId === g.id && e.studentId === studentId);
  if (existing) {
    if (!existing.active) {
      existing.active = true;
      existing.leftAt = null;
      existing.joinedAt = now;
    }
  } else {
    db.enrollments.push({ id: nextId("enrollments"), studentId, groupId: g.id, active: true, joinedAt: now, leftAt: null });
  }
}

/* ───────── Yo'llar ───────── */

const routes: Array<[string, string, Handler]> = [];
const on = (method: string, pattern: string, h: Handler) => routes.push([method, pattern, h]);

const TOKEN_TTL_MS = 24 * 3_600_000; // demo token 24 soat amal qiladi

/* — Auth — */
on("POST", "/auth/login", (c) => {
  if (isBlank(c.body.phone)) fail(400, "Telefon raqam kiritilmagan");
  if (isBlank(c.body.password)) fail(400, "Parol kiritilmagan");
  const phone = normPhone(c.body.phone);
  const pass = String(c.body.password);
  const u = getDb().users.find((x) => x.phone === phone);
  if (!u || !u.active || u.password !== pass) fail(401, "Telefon raqam yoki parol noto'g'ri");
  return { token: `mock.${u.id}.${Date.now() + TOKEN_TTL_MS}`, user: serializeUser(u) };
});
on("POST", "/auth/logout", () => ({ ok: true }));
on("GET", "/auth/me", (c) => {
  need(c, ANY);
  return { user: serializeUser(c.user!) };
});
on("PATCH", "/auth/me", (c) => {
  need(c, ANY);
  const u = c.user!;
  const b = c.body;
  // Avval hammasini tekshiramiz, keyin yozamiz
  const patch: Partial<UserRow> = {};
  if (b.fullName !== undefined) patch.fullName = text(b.fullName, "Ism", 2, 80);
  if (b.email !== undefined) patch.email = emailOf(b.email);
  if (b.telegram !== undefined) patch.telegram = optText(b.telegram, "Telegram", 64);
  if (b.dob !== undefined) patch.dob = optDay(b.dob, "Tug'ilgan sana");
  if (b.gender !== undefined) patch.gender = optText(b.gender, "Jins", 20);
  Object.assign(u, patch);
  save();
  return { user: serializeUser(u) };
});
on("POST", "/auth/change-password", (c) => {
  need(c, ANY);
  if (c.user!.password !== c.body.currentPassword) fail(400, "Joriy parol noto'g'ri");
  const next = String(c.body.newPassword ?? "");
  if (next.length < 4) fail(400, "Yangi parol kamida 4 belgidan iborat bo'lishi kerak");
  if (next.length > 100) fail(400, "Yangi parol juda uzun");
  if (next === c.body.currentPassword) fail(400, "Yangi parol joriy paroldan farq qilishi kerak");
  c.user!.password = next;
  save();
  return { ok: true };
});
on("POST", "/public/applications", (c) => {
  const db = getDb();
  const b = c.body;
  const name = `${text(b.name, "Ism", 2, 60)} ${optText(b.surname, "Familiya", 60) ?? ""}`.trim();
  const phone = phoneOf(b.phone);
  const email = emailOf(b.email);
  const company = optText(b.company, "Kompaniya", 120);
  db.leads.push({
    id: nextId("leads"), name, phone, source: "Website application", status: "new",
    comment: [company && `Kompaniya: ${company}`, email && `Email: ${email}`].filter(Boolean).join("; ") || null,
    courseId: null, branchId: null, createdAt: new Date().toISOString(),
  });
  save();
  return { ok: true };
});

/* — Foydalanuvchilar — */
const lastActiveCeo = (u: UserRow) =>
  u.role === "ceo" && u.active && !getDb().users.some((x) => x.id !== u.id && x.role === "ceo" && x.active);

on("GET", "/users", (c) => {
  need(c, ANY);
  const { role, q, branchId } = c.query;
  const t = (q ?? "").trim().toLowerCase();
  const bid = branchId ? Number(branchId) : undefined;
  return getDb().users
    .filter((u) => (!role || u.role === role) && (!bid || u.branchId === bid) && matchesQuery(t, u.fullName, u.phone))
    .map(serializeUser);
});
on("POST", "/users", (c) => {
  need(c, MANAGE);
  const db = getDb();
  const b = c.body;
  const phone = phoneOf(b.phone);
  const fullName = text(b.fullName, "Ism", 2, 80);
  if (db.users.some((u) => u.phone === phone)) fail(409, "Bunday telefon raqamli xodim allaqachon mavjud");
  const role = isBlank(b.role) ? "teacher" : pick(b.role, ROLES, "Rol");
  if (PRIVILEGED.includes(role) && c.user!.role !== "ceo") fail(403, "CEO/admin rolini faqat CEO yarata oladi");
  const password = isBlank(b.password) ? null : text(b.password, "Parol", 4, 100);
  const percent = isBlank(b.percent) ? null : numIn(b.percent, "Foiz", 0, 100);
  const user: UserRow = {
    id: 0, uid: "", fullName, phone, password: password ?? "", email: emailOf(b.email), telegram: optText(b.telegram, "Telegram", 64),
    role, dob: optDay(b.dob, "Tug'ilgan sana"), gender: optText(b.gender, "Jins", 20), percent, active: true, branchId: branchRef(b.branchId),
  };
  const tempPassword = password ?? String(10_000_000 + Math.floor(Math.random() * 89_999_999));
  user.id = nextId("users");
  user.uid = newUid();
  user.password = tempPassword;
  db.users.push(user);
  save();
  return { ...serializeUser(user), ...(password ? {} : { temporaryPassword: tempPassword }) };
});
on("PATCH", "/users/:id", (c) => {
  need(c, MANAGE);
  const db = getDb();
  const u = db.users.find((x) => x.id === Number(c.params.id)) ?? fail(404, "Foydalanuvchi topilmadi");
  const actor = c.user!;
  const b = c.body;
  const isSelf = u.id === actor.id;
  // CEO/admin hisoblarini faqat CEO o'zgartira oladi (aks holda manager o'zini CEO qilib qo'yishi yoki CEO parolini almashtirishi mumkin edi)
  if (PRIVILEGED.includes(u.role) && actor.role !== "ceo" && !isSelf) fail(403, "CEO/admin ma'lumotlarini faqat CEO o'zgartira oladi");

  const patch: Partial<UserRow> = {};
  if (b.phone !== undefined) {
    const p = phoneOf(b.phone);
    if (db.users.some((x) => x.phone === p && x.id !== u.id)) fail(409, "Bunday telefon raqam allaqachon mavjud");
    patch.phone = p;
  }
  if (b.fullName !== undefined) patch.fullName = text(b.fullName, "Ism", 2, 80);
  if (b.telegram !== undefined) patch.telegram = optText(b.telegram, "Telegram", 64);
  if (b.dob !== undefined) patch.dob = optDay(b.dob, "Tug'ilgan sana");
  if (b.gender !== undefined) patch.gender = optText(b.gender, "Jins", 20);
  if (b.percent !== undefined) patch.percent = isBlank(b.percent) ? null : numIn(b.percent, "Foiz", 0, 100);
  if (b.branchId !== undefined) patch.branchId = branchRef(b.branchId);
  if (b.email !== undefined) patch.email = emailOf(b.email);
  if (b.password) patch.password = text(b.password, "Parol", 4, 100);
  if (b.role !== undefined && b.role !== u.role) {
    const role = pick(b.role, ROLES, "Rol");
    if (isSelf) fail(400, "O'z rolingizni o'zgartira olmaysiz");
    if ((PRIVILEGED.includes(role) || PRIVILEGED.includes(u.role)) && actor.role !== "ceo") fail(403, "CEO/admin rolini faqat CEO bera oladi");
    patch.role = role;
  }
  if (b.active !== undefined) {
    if (typeof b.active !== "boolean") fail(400, "Holat noto'g'ri");
    if (!b.active && isSelf) fail(400, "O'zingizni faolsizlantira olmaysiz");
    patch.active = b.active;
  }
  // Oxirgi faol CEO'ni yo'qotib bo'lmaydi (tizimga hech kim kira olmay qolardi)
  if (lastActiveCeo(u) && ((patch.role && patch.role !== "ceo") || patch.active === false)) fail(409, "Oxirgi faol CEO'ni o'zgartirib bo'lmaydi");
  Object.assign(u, patch);
  save();
  return serializeUser(u);
});
on("DELETE", "/users/:id", (c) => {
  need(c, ADMINS);
  const db = getDb();
  const id = Number(c.params.id);
  const u = db.users.find((x) => x.id === id) ?? fail(404, "Foydalanuvchi topilmadi");
  if (id === c.user!.id) fail(400, "O'zingizni o'chira olmaysiz");
  if (PRIVILEGED.includes(u.role) && c.user!.role !== "ceo") fail(403, "CEO/admin foydalanuvchini faqat CEO o'chira oladi");
  if (lastActiveCeo(u)) fail(409, "Oxirgi faol CEO'ni o'chirib bo'lmaydi");
  if (db.groups.some((g) => g.teacherId === id)) fail(409, "Bu o'qituvchining guruhlari bor. Avval guruhlarni boshqa o'qituvchiga o'tkazing.");
  db.users = db.users.filter((x) => x.id !== id);
  // Bog'liq yozuvlar: shaxsiy eslatma/bildirishnomalar o'chadi, tayinlangan eslatmalar egasiz qoladi, to'lov muallifi tarix uchun saqlanadi
  db.reminders = db.reminders.filter((r) => r.userId !== id);
  db.reminders.forEach((r) => { if (r.assigneeId === id) r.assigneeId = null; });
  db.notifications = db.notifications.filter((n) => n.userId !== id);
  save();
});

/* — Filial / kurs / xona — */
on("GET", "/branches", (c) => {
  need(c, ANY);
  return getDb().branches;
});

const courseGroups = (co: CourseRow) => {
  const x = ix();
  return getDb().groups.filter((g) => g.courseId === co.id).map((g) => ({
    id: g.id, name: g.name, days: g.days, lessonStartTime: g.lessonStartTime, startDate: g.startDate, endDate: g.endDate,
    teacher: groupRefs(g).teacher,
    students: (x.byGroup.get(g.id) ?? []).filter((e) => e.active && liveStudent(e.studentId)).length,
  }));
};

/** Dars davomiyligi ("90 minutes"): jadval hisoblari uchun 10–480 daqiqa */
const lessonDurationOf = (v: unknown): string => {
  const t = text(v, "Dars davomiyligi", 1, 30);
  const n = parseInt(t, 10);
  if (!Number.isInteger(n) || n < 10 || n > 480) fail(400, "Dars davomiyligi 10 dan 480 daqiqagacha bo'lishi kerak");
  return t;
};

function courseFields(b: any, base: CourseRow | null): Partial<CourseRow> {
  const db = getDb();
  const out: Partial<CourseRow> = {};
  if (!base || b.name !== undefined) {
    const name = text(b.name, "Kurs nomi", 1, 80);
    if (db.courses.some((x) => x.id !== base?.id && x.name.toLowerCase() === name.toLowerCase())) fail(409, "Bunday nomli kurs allaqachon mavjud");
    out.name = name;
  }
  if (b.code !== undefined) {
    out.code = optText(b.code, "Kurs kodi", 20);
    if (out.code && db.courses.some((x) => x.id !== base?.id && x.code === out.code)) fail(409, "Bunday kodli kurs allaqachon mavjud");
  }
  if (b.price !== undefined) out.price = money(b.price, "Narx", true);
  if (b.color !== undefined) out.color = text(b.color, "Rang", 1, 20);
  if (b.lessonDuration !== undefined) out.lessonDuration = lessonDurationOf(b.lessonDuration);
  if (b.courseDuration !== undefined) out.courseDuration = intIn(b.courseDuration, "Kurs davomiyligi (oy)", 1, 60);
  if (b.description !== undefined) out.description = optText(b.description, "Tavsif", 1000) ?? "";
  return out;
}

on("GET", "/courses", (c) => {
  need(c, ANY);
  return getDb().courses.map((co) => {
    const groups = courseGroups(co);
    return { ...co, students: groups.reduce((s, g) => s + g.students, 0), groups };
  });
});
on("POST", "/courses", (c) => {
  need(c, MANAGE);
  const db = getDb();
  const f = courseFields(c.body, null);
  const co: CourseRow = {
    id: nextId("courses"), name: f.name!, code: f.code ?? null, price: f.price ?? 0, color: f.color ?? "#4f7cff",
    lessonDuration: f.lessonDuration ?? "90 minutes", courseDuration: f.courseDuration ?? 6, description: f.description ?? "",
  };
  db.courses.push(co);
  save();
  return co;
});
on("PATCH", "/courses/:id", (c) => {
  need(c, MANAGE);
  const co = getDb().courses.find((x) => x.id === Number(c.params.id)) ?? fail(404, "Kurs topilmadi");
  Object.assign(co, courseFields(c.body, co));
  save();
  return co;
});
on("DELETE", "/courses/:id", (c) => {
  need(c, ADMINS);
  const db = getDb();
  const id = Number(c.params.id);
  if (!db.courses.some((x) => x.id === id)) fail(404, "Kurs topilmadi");
  if (db.groups.some((g) => g.courseId === id)) fail(409, "Bu kursga guruhlar bog'langan. Avval guruhlarni o'chiring.");
  db.courses = db.courses.filter((x) => x.id !== id);
  db.leads.forEach((l) => { if (l.courseId === id) l.courseId = null; });
  save();
});

const roomOut = (r: RoomRow) => ({ ...r, branch: refName(ix().branches, r.branchId) });

on("GET", "/rooms", (c) => {
  need(c, ANY);
  const bid = c.query.branchId ? Number(c.query.branchId) : undefined;
  return getDb().rooms.filter((r) => !bid || r.branchId === bid).map(roomOut);
});
on("POST", "/rooms", (c) => {
  need(c, MANAGE);
  const db = getDb();
  const b = c.body;
  const name = text(b.name, "Xona nomi", 1, 40);
  const branchId = branchRef(b.branchId);
  const capacity = isBlank(b.capacity) ? 20 : intIn(b.capacity, "Sig'im", 1, 500);
  if (db.rooms.some((r) => r.branchId === branchId && r.name.toLowerCase() === name.toLowerCase())) fail(409, "Bu filialda bunday nomli xona bor");
  const r: RoomRow = { id: nextId("rooms"), name, capacity, branchId };
  db.rooms.push(r);
  save();
  return r;
});
on("PATCH", "/rooms/:id", (c) => {
  need(c, MANAGE);
  const db = getDb();
  const r = db.rooms.find((x) => x.id === Number(c.params.id)) ?? fail(404, "Xona topilmadi");
  const b = c.body;
  const patch: Partial<RoomRow> = {};
  if (b.name !== undefined) patch.name = text(b.name, "Xona nomi", 1, 40);
  if (b.capacity !== undefined) patch.capacity = intIn(b.capacity, "Sig'im", 1, 500);
  if (b.branchId !== undefined) patch.branchId = branchRef(b.branchId);
  const name = patch.name ?? r.name;
  const branchId = patch.branchId !== undefined ? patch.branchId : r.branchId;
  if (db.rooms.some((x) => x.id !== r.id && x.branchId === branchId && x.name.toLowerCase() === name.toLowerCase())) fail(409, "Bu filialda bunday nomli xona bor");
  if (patch.capacity !== undefined) {
    const over = db.groups.find((g) => g.roomId === r.id && countActive(g.id) > patch.capacity!);
    if (over) fail(409, `"${over.name}" guruhida o'quvchilar soni yangi sig'imdan ko'p`);
  }
  Object.assign(r, patch);
  save();
  return roomOut(r);
});
on("DELETE", "/rooms/:id", (c) => {
  need(c, ADMINS);
  const db = getDb();
  const id = Number(c.params.id);
  if (!db.rooms.some((r) => r.id === id)) fail(404, "Xona topilmadi");
  db.groups.forEach((g) => { if (g.roomId === id) g.roomId = null; });
  db.rooms = db.rooms.filter((r) => r.id !== id);
  save();
});

/* — Guruhlar — */
function groupFields(b: any, base: GroupRow | null): Partial<GroupRow> {
  const db = getDb();
  const out: Partial<GroupRow> = {};
  if (!base || b.name !== undefined) out.name = text(b.name, "Guruh nomi", 1, 80);
  if (b.badge !== undefined) out.badge = optText(b.badge, "Belgi", 40) ?? "";
  if (b.badgeColor !== undefined) out.badgeColor = pick(b.badgeColor, ["blue", "green", "amber"] as const, "Belgi rangi");
  if (!base || b.startDate !== undefined) out.startDate = dayOf(b.startDate, "Boshlanish sanasi");
  if (!base || b.endDate !== undefined) out.endDate = dayOf(b.endDate, "Tugash sanasi");
  if (b.days !== undefined) out.days = text(b.days, "Dars kunlari", 1, 30);
  if (b.lessonStartTime !== undefined) out.lessonStartTime = timeOf(b.lessonStartTime);
  if (b.price !== undefined) out.price = money(b.price, "Narx", true);
  if (b.status !== undefined) out.status = pick(b.status, ["Active", "Archive", "Completed"] as const, "Holat");
  if (b.tags !== undefined) out.tags = tagsOf(b.tags);
  if (!base || b.courseId !== undefined) {
    if (isBlank(b.courseId)) fail(400, "Kurs tanlanmagan");
    const id = idOf(b.courseId, "Kurs");
    if (!db.courses.some((x) => x.id === id)) fail(400, "Kurs tanlanmagan");
    out.courseId = id;
  }
  if (!base || b.teacherId !== undefined) {
    if (isBlank(b.teacherId)) fail(400, "O'qituvchi tanlanmagan");
    const id = idOf(b.teacherId, "O'qituvchi");
    if (!db.users.some((x) => x.id === id)) fail(400, "O'qituvchi tanlanmagan");
    out.teacherId = id;
  }
  if (b.roomId !== undefined) {
    if (isBlank(b.roomId)) out.roomId = null;
    else {
      const id = idOf(b.roomId, "Xona");
      if (!db.rooms.some((x) => x.id === id)) fail(400, "Xona topilmadi");
      out.roomId = id;
    }
  }
  if (b.branchId !== undefined) out.branchId = branchRef(b.branchId);
  const start = out.startDate ?? base?.startDate;
  const end = out.endDate ?? base?.endDate;
  if (start && end && end < start) fail(400, "Tugash sanasi boshlanish sanasidan oldin bo'lmasligi kerak");
  return out;
}

on("GET", "/groups", (c) => {
  need(c, ANY);
  const { status, branchId, teacherId } = c.query;
  return visibleGroups(c)
    .filter((g) => (!status || g.status === status) && (!branchId || g.branchId === Number(branchId)) && (!teacherId || g.teacherId === Number(teacherId)))
    .map(serializeGroup);
});
on("GET", "/groups/:id", (c) => {
  need(c, ANY);
  const g = visibleGroups(c).find((x) => x.id === Number(c.params.id)) ?? fail(404, "Guruh topilmadi");
  return serializeGroup(g);
});
on("POST", "/groups", (c) => {
  need(c, MANAGE);
  const f = groupFields(c.body, null);
  const g: GroupRow = {
    id: nextId("groups"), name: f.name!, badge: f.badge ?? "", badgeColor: f.badgeColor ?? "blue",
    startDate: f.startDate!, endDate: f.endDate!, days: f.days ?? "Odd days", lessonStartTime: f.lessonStartTime ?? "09:00",
    price: f.price ?? 0, status: f.status ?? "Active", tags: f.tags ?? [], courseId: f.courseId!, teacherId: f.teacherId!,
    roomId: f.roomId ?? null, branchId: f.branchId ?? null,
  };
  getDb().groups.push(g);
  save();
  return serializeGroup(g);
});
on("PATCH", "/groups/:id", (c) => {
  need(c, MANAGE);
  const g = getDb().groups.find((x) => x.id === Number(c.params.id)) ?? fail(404, "Guruh topilmadi");
  const f = groupFields(c.body, g);
  // Kichikroq xonaga o'tkazilganda o'quvchilar sig'ishi kerak
  if (f.roomId) {
    const room = ix().rooms.get(f.roomId);
    if (room && countActive(g.id) > room.capacity) fail(409, "Xona sig'imi to'lgan");
  }
  Object.assign(g, f);
  save();
  return serializeGroup(g);
});
on("DELETE", "/groups/:id", (c) => {
  need(c, ADMINS);
  const db = getDb();
  const id = Number(c.params.id);
  if (!db.groups.some((g) => g.id === id)) fail(404, "Guruh topilmadi");
  db.groups = db.groups.filter((g) => g.id !== id);
  db.enrollments = db.enrollments.filter((e) => e.groupId !== id);
  db.attendance = db.attendance.filter((a) => a.groupId !== id);
  db.grades = db.grades.filter((a) => a.groupId !== id);
  // Tarixiy yozuvlar (yechimlar) saqlanadi, faqat guruhga havola uziladi
  db.charges.forEach((ch) => { if (ch.groupId === id) ch.groupId = null; });
  db.reminders.forEach((r) => { if (r.groupId === id) r.groupId = null; });
  save();
});
on("POST", "/groups/:id/students", (c) => {
  need(c, MANAGE);
  const g = getDb().groups.find((x) => x.id === Number(c.params.id)) ?? fail(404, "Guruh topilmadi");
  const sid = Number(c.body.studentId);
  if (!liveStudent(sid)) fail(404, "O'quvchi topilmadi");
  assertRoomFree(g, sid);
  enroll(g, sid);
  save();
  return serializeGroup(g);
});
on("DELETE", "/groups/:id/students/:sid", (c) => {
  need(c, MANAGE);
  const db = getDb();
  const g = db.groups.find((x) => x.id === Number(c.params.id)) ?? fail(404, "Guruh topilmadi");
  const e = db.enrollments.find((x) => x.groupId === g.id && x.studentId === Number(c.params.sid)) ?? fail(404, "Yozuv topilmadi");
  if (e.active) {
    e.active = false;
    e.leftAt = new Date().toISOString();
  }
  save();
  return serializeGroup(g);
});

/* — O'quvchilar — */
on("GET", "/students", (c) => {
  need(c, ANY);
  const db = getDb();
  const q = (c.query.q ?? "").trim().toLowerCase();
  const gid = c.query.groupId ? Number(c.query.groupId) : undefined;
  const isTeacher = c.user!.role === "teacher";
  const myGroups = new Set(visibleGroups(c).map((g) => g.id));
  // Bir marta o'tib, qaysi o'quvchi qaysi guruhlarda faol ekanini yig'amiz (har bir o'quvchi uchun qayta qidirmaymiz)
  const inGroup = new Set<number>();
  const inMine = new Set<number>();
  for (const e of db.enrollments) {
    if (!e.active) continue;
    if (gid && e.groupId === gid) inGroup.add(e.studentId);
    if (isTeacher && myGroups.has(e.groupId)) inMine.add(e.studentId);
  }
  return db.students
    .filter((s) => {
      if (s.deletedAt) return false;
      if (!matchesQuery(q, s.fullName, s.phone)) return false;
      if (c.query.debtors === "1" && s.balance >= 0) return false;
      if (gid && !inGroup.has(s.id)) return false;
      if (isTeacher && !inMine.has(s.id)) return false;
      return true;
    })
    .sort((a, b) => b.id - a.id)
    .map(serializeStudent);
});
on("GET", "/students/:id", (c) => {
  need(c, ANY);
  const db = getDb();
  const s = liveStudent(Number(c.params.id)) ?? fail(404, "O'quvchi topilmadi");
  if (c.user!.role === "teacher") {
    const mine = new Set(visibleGroups(c).map((g) => g.id));
    if (!(ix().byStudent.get(s.id) ?? []).some((e) => e.active && mine.has(e.groupId))) fail(404, "O'quvchi topilmadi");
  }
  // To'lov tarixini faqat moliya rollari ko'radi
  const payments = !FINANCE.includes(c.user!.role)
    ? []
    : db.payments.filter((p) => p.studentId === s.id).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
        .map((p) => ({ id: p.id, amount: p.amount, method: p.method, date: p.date, comment: p.comment }));
  return { ...serializeStudent(s), payments };
});
on("POST", "/students", (c) => {
  need(c, MANAGE);
  const db = getDb();
  const b = c.body;
  const fullName = text(b.fullName, "Ism", 2, 80);
  const phone = phoneOf(b.phone);
  const g = isBlank(b.groupId) ? undefined : (db.groups.find((x) => x.id === Number(b.groupId)) ?? fail(404, "Guruh topilmadi"));
  if (db.students.some((s) => !s.deletedAt && s.phone === phone && s.fullName.toLowerCase() === fullName.toLowerCase())) {
    fail(409, "Bunday ism va telefonli o'quvchi allaqachon mavjud");
  }
  const s: StudentRow = {
    id: 0, fullName, phone, phone2: optText(b.phone2, "Qo'shimcha telefon", 30), dob: optDay(b.dob, "Tug'ilgan sana"),
    gender: optText(b.gender, "Jins", 20), comment: optText(b.comment, "Izoh", 5000), balance: 0,
    active: typeof b.active === "boolean" ? b.active : true,
    branchId: isBlank(b.branchId) ? c.user!.branchId : branchRef(b.branchId), createdAt: new Date().toISOString(),
  };
  if (g) assertRoomFree(g, -1);
  s.id = nextId("students");
  db.students.push(s);
  if (g) enroll(g, s.id);
  save();
  return serializeStudent(s);
});
on("PATCH", "/students/:id", (c) => {
  need(c, MANAGE);
  const s = liveStudent(Number(c.params.id)) ?? fail(404, "O'quvchi topilmadi");
  const b = c.body;
  const patch: Partial<StudentRow> = {};
  if (b.fullName !== undefined) patch.fullName = text(b.fullName, "Ism", 2, 80);
  if (b.phone !== undefined) patch.phone = phoneOf(b.phone);
  if (b.phone2 !== undefined) patch.phone2 = optText(b.phone2, "Qo'shimcha telefon", 30);
  if (b.dob !== undefined) patch.dob = optDay(b.dob, "Tug'ilgan sana");
  if (b.gender !== undefined) patch.gender = optText(b.gender, "Jins", 20);
  if (b.comment !== undefined) patch.comment = optText(b.comment, "Izoh", 5000);
  if (b.active !== undefined) {
    if (typeof b.active !== "boolean") fail(400, "Holat noto'g'ri");
    patch.active = b.active;
  }
  if (b.branchId !== undefined) patch.branchId = branchRef(b.branchId);
  Object.assign(s, patch);
  save();
  return serializeStudent(s);
});

/**
 * O'quvchini o'chiradi. To'lov/yechim tarixi bor o'quvchi "yumshoq" o'chiriladi (deletedAt) — moliyaviy tarix va
 * dashboard grafigi o'zgarmaydi; tarixsiz o'quvchi butunlay o'chadi. Guruhlardagi faol yozuvlar yopiladi.
 */
const removeStudents = (ids: number[]): number => {
  const db = getDb();
  const set = new Set(ids);
  const hasMoney = new Set<number>();
  for (const p of db.payments) if (set.has(p.studentId)) hasMoney.add(p.studentId);
  for (const ch of db.charges) if (set.has(ch.studentId)) hasMoney.add(ch.studentId);
  const now = new Date().toISOString();
  const hard = new Set<number>();
  let removed = 0;
  for (const s of db.students) {
    if (!set.has(s.id) || s.deletedAt) continue;
    removed++;
    if (hasMoney.has(s.id)) {
      s.deletedAt = now;
      s.active = false;
    } else {
      hard.add(s.id);
    }
  }
  for (const e of db.enrollments) {
    if (e.active && set.has(e.studentId) && !hard.has(e.studentId)) {
      e.active = false;
      e.leftAt = now;
    }
  }
  if (hard.size) {
    db.students = db.students.filter((s) => !hard.has(s.id));
    db.enrollments = db.enrollments.filter((e) => !hard.has(e.studentId));
    db.attendance = db.attendance.filter((a) => !hard.has(a.studentId));
    db.grades = db.grades.filter((a) => !hard.has(a.studentId));
    db.reminders.forEach((r) => { if (r.studentId !== null && hard.has(r.studentId)) r.studentId = null; });
  }
  save();
  return removed;
};
on("DELETE", "/students/:id", (c) => {
  need(c, MANAGE);
  if (!liveStudent(Number(c.params.id))) fail(404, "O'quvchi topilmadi");
  removeStudents([Number(c.params.id)]);
});
on("POST", "/students/bulk-delete", (c) => {
  need(c, MANAGE);
  const raw = c.body.ids;
  if (!Array.isArray(raw)) fail(400, "O'quvchilar ro'yxati kerak");
  if (raw.length > 500) fail(400, "Bir vaqtda 500 tadan ortiq o'quvchini o'chirib bo'lmaydi");
  const ids = raw.map((v: unknown) => idOf(v, "O'quvchi"));
  return { deleted: removeStudents(ids) };
});

/* — To'lovlar — */
const withdrawalOut = (x: ChargeRow) => {
  const xx = ix();
  const s = xx.students.get(x.studentId);
  const g = x.groupId == null ? undefined : xx.groups.get(x.groupId);
  const co = g ? xx.courses.get(g.courseId) : undefined;
  return {
    ...x,
    student: { id: x.studentId, fullName: s?.fullName ?? "—", phone: s?.phone ?? "" },
    group: g ? { id: g.id, name: g.name, course: { name: co?.name ?? "" } } : null,
    createdBy: personRef(x.createdById),
  };
};

on("GET", "/payments", (c) => {
  need(c, FINANCE);
  const db = getDb();
  const x = ix();
  const { studentId, from, to, method } = c.query;
  return db.payments
    .filter((p) => (!studentId || p.studentId === Number(studentId)) && (!method || p.method === method) && inRange(p.date, from, to))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
    .map((p) => {
      const s = x.students.get(p.studentId);
      return { ...p, student: { id: p.studentId, fullName: s?.fullName ?? "—", phone: s?.phone ?? "" }, createdBy: personRef(p.createdById) };
    });
});
on("POST", "/payments", (c) => {
  need(c, FINANCE);
  const db = getDb();
  const b = c.body;
  const s = liveStudent(Number(b.studentId)) ?? fail(404, "O'quvchi topilmadi");
  const amount = money(b.amount);
  const date = isBlank(b.date) ? todayISO() : dayOf(b.date, "Sana");
  const method = isBlank(b.method) ? "Cash" : text(b.method, "To'lov usuli", 1, 30);
  const comment = optText(b.comment, "Izoh", 500);
  s.balance += amount;
  const p = {
    id: nextId("payments"), studentId: s.id, amount, method, date, comment, createdById: c.user!.id, branchId: s.branchId,
  };
  db.payments.push(p);
  save();
  return { ...p, student: { id: s.id, fullName: s.fullName, phone: s.phone, balance: s.balance } };
});
on("DELETE", "/payments/:id", (c) => {
  need(c, ADMINS);
  const db = getDb();
  const p = db.payments.find((x) => x.id === Number(c.params.id)) ?? fail(404, "To'lov topilmadi");
  const s = ix().students.get(p.studentId);
  if (s) s.balance -= p.amount;
  db.payments = db.payments.filter((x) => x.id !== p.id);
  save();
});
on("GET", "/payments/withdrawals", (c) => {
  need(c, FINANCE);
  return getDb().charges
    .filter((x) => inRange(x.date, c.query.from, c.query.to))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
    .map(withdrawalOut);
});
on("POST", "/payments/withdrawals", (c) => {
  need(c, FINANCE);
  const db = getDb();
  const b = c.body;
  const s = liveStudent(Number(b.studentId)) ?? fail(404, "O'quvchi topilmadi");
  const amount = money(b.amount);
  const date = isBlank(b.date) ? todayISO() : dayOf(b.date, "Sana");
  let groupId: number | null = null;
  if (!isBlank(b.groupId)) {
    groupId = idOf(b.groupId, "Guruh");
    if (!ix().groups.has(groupId)) fail(404, "Guruh topilmadi");
  }
  const comment = optText(b.comment, "Izoh", 500);
  s.balance -= amount;
  const ch = { id: nextId("charges"), studentId: s.id, groupId, amount, date, period: null, comment, createdById: c.user!.id };
  db.charges.push(ch);
  save();
  return withdrawalOut(ch);
});
on("DELETE", "/payments/withdrawals/:id", (c) => {
  need(c, ADMINS);
  const db = getDb();
  const ch = db.charges.find((x) => x.id === Number(c.params.id)) ?? fail(404, "Yozuv topilmadi");
  const s = ix().students.get(ch.studentId);
  if (s) s.balance += ch.amount;
  db.charges = db.charges.filter((x) => x.id !== ch.id);
  save();
});
on("POST", "/payments/charge-month", (c) => {
  need(c, ADMINS);
  const db = getDb();
  const x = ix();
  const period = isBlank(c.body.period) ? todayISO().slice(0, 7) : periodOf(c.body.period);
  const periodStart = `${period}-01`;
  const periodEnd = `${period}-31`; // satr bilan solishtirish uchun yetarli
  const done = new Set(db.charges.filter((ch) => ch.period === period).map((ch) => `${ch.studentId}:${ch.groupId}`));
  let eligible = 0;
  let charged = 0;
  for (const e of db.enrollments) {
    const g = x.groups.get(e.groupId);
    const s = x.students.get(e.studentId);
    if (!e.active || !g || g.status !== "Active" || !s || s.deletedAt || !s.active) continue;
    // Davrda hali boshlanmagan yoki allaqachon tugagan guruh / davrdan keyin qo'shilgan o'quvchi uchun yechilmaydi
    if (g.endDate < periodStart || g.startDate > periodEnd || e.joinedAt.slice(0, 10) > periodEnd) continue;
    eligible++;
    if (g.price <= 0 || done.has(`${e.studentId}:${e.groupId}`)) continue;
    s.balance -= g.price;
    db.charges.push({
      id: nextId("charges"), studentId: e.studentId, groupId: g.id, amount: g.price, date: todayISO(), period,
      comment: `${g.name} — ${period}`, createdById: c.user!.id,
    });
    charged++;
  }
  save();
  return { charged, skipped: eligible - charged };
});

/* — Xarajatlar — */
function expenseFields(b: any, base: boolean): Partial<ExpenseRow> {
  const out: Partial<ExpenseRow> = {};
  if (!base || b.title !== undefined) out.title = text(b.title, "Nomi", 1, 200);
  if (!base || b.amount !== undefined) out.amount = money(b.amount);
  if (b.category !== undefined) out.category = text(b.category, "Kategoriya", 1, 40);
  if (b.date !== undefined) out.date = dayOf(b.date, "Sana");
  if (b.comment !== undefined) out.comment = optText(b.comment, "Izoh", 500);
  if (b.payee !== undefined) out.payee = optText(b.payee, "Oluvchi", 120);
  if (b.method !== undefined) out.method = text(b.method, "To'lov usuli", 1, 30);
  if (b.kind !== undefined) out.kind = pick(b.kind, ["expense", "refund"] as const, "Turi");
  if (b.branchId !== undefined) out.branchId = branchRef(b.branchId);
  return out;
}
on("GET", "/expenses", (c) => {
  need(c, FINANCE);
  return getDb().expenses
    .filter((e) => (!c.query.category || e.category === c.query.category) && inRange(e.date, c.query.from, c.query.to))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
});
on("POST", "/expenses", (c) => {
  need(c, FINANCE);
  const f = expenseFields(c.body, false);
  const e = {
    id: nextId("expenses"), title: f.title!, category: f.category ?? "Other", amount: f.amount!, date: f.date ?? todayISO(),
    comment: f.comment ?? null, payee: f.payee ?? null, method: f.method ?? "Cash", kind: f.kind ?? ("expense" as const),
    branchId: f.branchId ?? c.user!.branchId,
  };
  getDb().expenses.push(e);
  save();
  return e;
});
on("PATCH", "/expenses/:id", (c) => {
  need(c, FINANCE);
  const e = getDb().expenses.find((x) => x.id === Number(c.params.id)) ?? fail(404, "Yozuv topilmadi");
  Object.assign(e, expenseFields(c.body, true));
  save();
  return e;
});
on("DELETE", "/expenses/:id", (c) => {
  need(c, ADMINS);
  const db = getDb();
  if (!db.expenses.some((x) => x.id === Number(c.params.id))) fail(404, "Yozuv topilmadi");
  db.expenses = db.expenses.filter((x) => x.id !== Number(c.params.id));
  save();
});

/* — Lead'lar — */
const leadOut = (l: LeadRow) => {
  const x = ix();
  const co = x.courses.get(l.courseId ?? -1);
  return { ...l, course: co ? { id: co.id, name: co.name } : null, branch: refName(x.branches, l.branchId) };
};
const courseRef = (v: unknown): number | null => {
  if (isBlank(v)) return null;
  const id = idOf(v, "Kurs");
  if (!ix().courses.has(id)) fail(400, "Kurs topilmadi");
  return id;
};
on("GET", "/leads", (c) => {
  need(c, MANAGE);
  const q = (c.query.q ?? "").trim().toLowerCase();
  return getDb().leads
    .filter((l) => (!c.query.status || l.status === c.query.status) && matchesQuery(q, l.name, l.phone))
    .sort((a, b) => b.id - a.id)
    .map(leadOut);
});
on("POST", "/leads", (c) => {
  need(c, MANAGE);
  const b = c.body;
  const name = text(b.name, "Ism", 2, 80);
  const l: LeadRow = {
    id: 0, name, phone: normPhone(b.phone) || "—", source: optText(b.source, "Manba", 60),
    status: isBlank(b.status) ? "new" : pick(b.status, LEAD_STATUSES, "Holat"), comment: optText(b.comment, "Izoh", 5000),
    courseId: courseRef(b.courseId), branchId: isBlank(b.branchId) ? c.user!.branchId : branchRef(b.branchId),
    createdAt: new Date().toISOString(),
  };
  l.id = nextId("leads");
  getDb().leads.push(l);
  save();
  return leadOut(l);
});
on("PATCH", "/leads/:id", (c) => {
  need(c, MANAGE);
  const l = getDb().leads.find((x) => x.id === Number(c.params.id)) ?? fail(404, "Lead topilmadi");
  const b = c.body;
  const patch: Partial<LeadRow> = {};
  if (b.name !== undefined) patch.name = text(b.name, "Ism", 2, 80);
  if (b.phone !== undefined) patch.phone = normPhone(b.phone) || "—";
  if (b.source !== undefined) patch.source = optText(b.source, "Manba", 60);
  if (b.status !== undefined) patch.status = pick(b.status, LEAD_STATUSES, "Holat");
  if (b.comment !== undefined) patch.comment = optText(b.comment, "Izoh", 5000);
  if (b.courseId !== undefined) patch.courseId = courseRef(b.courseId);
  if (b.branchId !== undefined) patch.branchId = branchRef(b.branchId);
  Object.assign(l, patch);
  save();
  return leadOut(l);
});
on("DELETE", "/leads/:id", (c) => {
  need(c, MANAGE);
  const db = getDb();
  if (!db.leads.some((x) => x.id === Number(c.params.id))) fail(404, "Lead topilmadi");
  db.leads = db.leads.filter((x) => x.id !== Number(c.params.id));
  save();
});
on("POST", "/leads/:id/convert", (c) => {
  need(c, MANAGE);
  const db = getDb();
  const l = db.leads.find((x) => x.id === Number(c.params.id)) ?? fail(404, "Lead topilmadi");
  if (l.status === "converted") fail(409, "Bu lead allaqachon o'quvchiga aylantirilgan");
  const g = isBlank(c.body.groupId) ? undefined : (db.groups.find((x) => x.id === Number(c.body.groupId)) ?? fail(404, "Guruh topilmadi"));
  const phone = /^\d{9}$/.test(l.phone) ? l.phone : ""; // "—" kabi to'ldirgich telefon o'quvchiga o'tmaydi
  // Shu ism va telefonli o'quvchi bor bo'lsa — yangisini yaratmaymiz (dublikat bo'lmasin)
  const same = phone
    ? db.students.find((s) => !s.deletedAt && s.phone === phone && s.fullName.toLowerCase() === l.name.toLowerCase())
    : undefined;
  if (g) assertRoomFree(g, same?.id ?? -1);
  const s: StudentRow = same ?? {
    id: nextId("students"), fullName: l.name, phone, phone2: null, dob: null, gender: null, comment: l.comment,
    balance: 0, active: true, branchId: l.branchId, createdAt: new Date().toISOString(),
  };
  if (!same) db.students.push(s);
  if (g) enroll(g, s.id);
  l.status = "converted";
  save();
  return serializeStudent(s);
});

/* — Eslatmalar / bildirishnomalar — */
const isMgr = (u: UserRow) => MANAGE.includes(u.role);
const reminderOut = (r: ReminderRow) => {
  const x = ix();
  const s = r.studentId == null ? undefined : liveStudent(r.studentId);
  const g = r.groupId == null ? undefined : x.groups.get(r.groupId);
  return {
    ...r, student: s ? { id: s.id, fullName: s.fullName } : null, group: g ? { id: g.id, name: g.name } : null, assignee: personRef(r.assigneeId),
  };
};
const canTouch = (u: UserRow, r: { userId: number | null; assigneeId: number | null }) => isMgr(u) || r.userId === u.id || r.assigneeId === u.id;

const dueAtOf = (v: unknown): string => {
  if (isBlank(v)) fail(400, "Muddat kerak");
  const s = String(v);
  if (!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?)?$/.test(s)) fail(400, "Muddat formati noto'g'ri (YYYY-MM-DDTHH:MM)");
  dayOf(s.slice(0, 10), "Muddat");
  return s;
};
const userRef = (v: unknown): number | null => {
  if (isBlank(v)) return null;
  const id = idOf(v, "Xodim");
  if (!ix().users.has(id)) fail(400, "Xodim topilmadi");
  return id;
};
const studentRef = (v: unknown): number | null => {
  if (isBlank(v)) return null;
  const id = idOf(v, "O'quvchi");
  if (!liveStudent(id)) fail(400, "O'quvchi topilmadi");
  return id;
};
const groupRef = (v: unknown): number | null => {
  if (isBlank(v)) return null;
  const id = idOf(v, "Guruh");
  if (!ix().groups.has(id)) fail(400, "Guruh topilmadi");
  return id;
};

on("GET", "/reminders", (c) => {
  need(c, ANY);
  const done = c.query.done === undefined ? undefined : c.query.done === "1" || c.query.done === "true";
  return getDb().reminders
    .filter((r) => canTouch(c.user!, r) && (done === undefined || r.done === done))
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
    .map(reminderOut);
});
on("POST", "/reminders", (c) => {
  need(c, ANY);
  const b = c.body;
  const r: ReminderRow = {
    id: 0, title: text(b.title, "Sarlavha", 1, 200), note: optText(b.note, "Izoh", 2000), dueAt: dueAtOf(b.dueAt), done: false,
    tags: optText(b.tags, "Teg", 100), userId: c.user!.id, assigneeId: userRef(b.assigneeId), studentId: studentRef(b.studentId),
    groupId: groupRef(b.groupId),
  };
  r.id = nextId("reminders");
  getDb().reminders.push(r);
  save();
  return reminderOut(r);
});
on("PATCH", "/reminders/:id", (c) => {
  need(c, ANY);
  const r = getDb().reminders.find((x) => x.id === Number(c.params.id));
  if (!r || !canTouch(c.user!, r)) fail(404, "Eslatma topilmadi");
  const b = c.body;
  const patch: Partial<ReminderRow> = {};
  if (b.title !== undefined) patch.title = text(b.title, "Sarlavha", 1, 200);
  if (b.note !== undefined) patch.note = optText(b.note, "Izoh", 2000);
  if (b.dueAt !== undefined) patch.dueAt = dueAtOf(b.dueAt);
  if (b.done !== undefined) {
    if (typeof b.done !== "boolean") fail(400, "Holat noto'g'ri");
    patch.done = b.done;
  }
  if (b.tags !== undefined) patch.tags = optText(b.tags, "Teg", 100);
  if (b.assigneeId !== undefined) patch.assigneeId = userRef(b.assigneeId);
  if (b.studentId !== undefined) patch.studentId = studentRef(b.studentId);
  if (b.groupId !== undefined) patch.groupId = groupRef(b.groupId);
  Object.assign(r, patch);
  save();
  return reminderOut(r);
});
on("DELETE", "/reminders/:id", (c) => {
  need(c, ANY);
  const db = getDb();
  const r = db.reminders.find((x) => x.id === Number(c.params.id));
  if (!r || !canTouch(c.user!, r)) fail(404, "Eslatma topilmadi");
  db.reminders = db.reminders.filter((x) => x.id !== r.id);
  save();
});

/** Hammaga yuborilgan bildirishnomaning o'qilgan holati har bir foydalanuvchi uchun alohida */
const isRead = (n: NotificationRow, uid: number) =>
  n.userId === null ? (n.readBy ? n.readBy.includes(uid) : n.read) : n.read;
const ownNotification = (n: NotificationRow, uid: number) => n.userId === null || n.userId === uid;

on("GET", "/notifications", (c) => {
  need(c, ANY);
  const uid = c.user!.id;
  return getDb().notifications
    .filter((n) => ownNotification(n, uid))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
    .slice(0, 50)
    .map((n) => ({ id: n.id, text: n.text, read: isRead(n, uid), createdAt: n.createdAt }));
});
on("POST", "/notifications/read-all", (c) => {
  need(c, ANY);
  const uid = c.user!.id;
  for (const n of getDb().notifications) {
    if (!ownNotification(n, uid)) continue; // boshqa foydalanuvchining bildirishnomasiga tegilmaydi
    if (n.userId === null) {
      const set = new Set(n.readBy ?? []);
      set.add(uid);
      n.readBy = [...set];
    } else {
      n.read = true;
    }
  }
  save();
  return { ok: true };
});

/* — Davomat / baholar — */
/** Guruhga kirish: o'qituvchi faqat o'z guruhini ko'radi/o'zgartiradi */
const groupAccess = (c: Ctx, groupId: number) => {
  const g = getDb().groups.find((x) => x.id === groupId) ?? fail(404, "Guruh topilmadi");
  if (c.user!.role === "teacher" && g.teacherId !== c.user!.id) fail(403, "Ruxsat yo'q");
  return g;
};
/** O'quvchi shu guruhga yozilgan bo'lgan (hozir yoki avval) — chiqib ketgan o'quvchining oldingi davomatini ham tuzatish mumkin */
const wasMember = (groupId: number, studentId: number) =>
  (ix().byGroup.get(groupId) ?? []).some((e) => e.studentId === studentId) && !!liveStudent(studentId);

on("GET", "/attendance", (c) => {
  need(c, TEACHING);
  const gid = Number(c.query.groupId);
  const month = c.query.month ?? "";
  if (!gid || !/^\d{4}-\d{2}$/.test(month)) fail(400, "groupId va month (YYYY-MM) kerak");
  groupAccess(c, gid);
  return getDb().attendance.filter((a) => a.groupId === gid && a.date.startsWith(month));
});
on("GET", "/attendance/report", (c) => {
  need(c, TEACHING);
  const date = c.query.date ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail(400, "date (YYYY-MM-DD) kerak");
  const ok = new Set(visibleGroups(c).map((g) => g.id));
  return getDb().attendance.filter((a) => a.date === date && ok.has(a.groupId)).map((a) => ({ groupId: a.groupId, studentId: a.studentId, status: a.status }));
});
on("PUT", "/attendance", (c) => {
  need(c, TEACHING);
  const db = getDb();
  const groupId = idOf(c.body.groupId, "Guruh");
  groupAccess(c, groupId);
  const date = dayOf(c.body.date, "Sana");
  const records = c.body.records;
  if (!Array.isArray(records)) fail(400, "records ro'yxati kerak");
  if (records.length > 500) fail(400, "Bir vaqtda 500 tadan ortiq yozuv yuborib bo'lmaydi");
  // Hammasini avval tekshiramiz — xato bo'lsa hech narsa yozilmaydi
  const clean = records.map((r: any) => {
    const studentId = idOf(r?.studentId, "O'quvchi");
    if (!wasMember(groupId, studentId)) fail(400, "O'quvchi bu guruhga biriktirilmagan");
    return { studentId, status: pick(r?.status, ATTENDANCE_STATUSES, "Davomat holati") };
  });
  const existing = new Map<number, (typeof db.attendance)[number]>();
  for (const a of db.attendance) if (a.groupId === groupId && a.date === date) existing.set(a.studentId, a);
  for (const r of clean) {
    const ex = existing.get(r.studentId);
    if (ex) ex.status = r.status;
    else db.attendance.push({ id: nextId("attendance"), groupId, studentId: r.studentId, date, status: r.status });
  }
  save();
  return { saved: clean.length };
});
on("DELETE", "/attendance", (c) => {
  need(c, TEACHING);
  const db = getDb();
  const gid = idOf(c.query.groupId, "Guruh");
  const sid = idOf(c.query.studentId, "O'quvchi");
  const date = dayOf(c.query.date, "Sana");
  groupAccess(c, gid);
  db.attendance = db.attendance.filter((a) => !(a.groupId === gid && a.studentId === sid && a.date === date));
  save();
});
on("GET", "/grades", (c) => {
  need(c, TEACHING);
  const gid = Number(c.query.groupId);
  if (!gid) fail(400, "groupId kerak");
  groupAccess(c, gid);
  const latest = new Map<number, number>();
  getDb().grades.filter((g) => g.groupId === gid).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id).forEach((g) => latest.set(g.studentId, g.value));
  return [...latest].map(([studentId, value]) => ({ studentId, value }));
});
on("PUT", "/grades", (c) => {
  need(c, TEACHING);
  const db = getDb();
  const groupId = idOf(c.body.groupId, "Guruh");
  const studentId = idOf(c.body.studentId, "O'quvchi");
  groupAccess(c, groupId);
  if (!wasMember(groupId, studentId)) fail(400, "O'quvchi bu guruhga biriktirilmagan");
  const raw = Number(c.body.value);
  if (!Number.isFinite(raw)) fail(400, "Baho son bo'lishi kerak");
  const value = Math.min(100, Math.max(0, Math.round(raw)));
  const date = isBlank(c.body.date) ? todayISO() : dayOf(c.body.date, "Sana");
  const ex = db.grades.find((g) => g.groupId === groupId && g.studentId === studentId && g.date === date);
  if (ex) ex.value = value;
  else db.grades.push({ id: nextId("grades"), groupId, studentId, value, date });
  save();
  return { groupId, studentId, value, date };
});
on("GET", "/grades/rating", (c) => {
  need(c, TEACHING);
  const db = getDb();
  const x = ix();
  const ok = new Set(visibleGroups(c).map((g) => g.id));
  const acc = new Map<string, { studentId: number; name: string; group: string; sum: number; n: number }>();
  for (const r of db.grades) {
    if (!ok.has(r.groupId) || !inRange(r.date, c.query.from, c.query.to)) continue;
    const k = `${r.studentId}:${r.groupId}`;
    const cur = acc.get(k) ?? {
      studentId: r.studentId, name: x.students.get(r.studentId)?.fullName ?? "", group: x.groups.get(r.groupId)?.name ?? "", sum: 0, n: 0,
    };
    cur.sum += r.value;
    cur.n += 1;
    acc.set(k, cur);
  }
  return [...acc.values()].map((a) => ({ studentId: a.studentId, name: a.name, group: a.group, grade: Math.round(a.sum / a.n) }));
});

/* — Dashboard — */
const TRIAL_MS = 14 * 86_400_000;
on("GET", "/dashboard/stats", (c) => {
  need(c, FINANCE);
  const db = getDb();
  const now = Date.now();
  const d0 = new Date();
  const monthStart = new Date(d0.getFullYear(), d0.getMonth(), 1).getTime(); // lokal oy boshi
  const month = todayISO().slice(0, 7);
  const left = db.enrollments.filter((e) => !e.active && e.leftAt && new Date(e.leftAt).getTime() >= monthStart && liveStudent(e.studentId));
  const leftTrial = left.filter((e) => new Date(e.leftAt!).getTime() - new Date(e.joinedAt).getTime() <= TRIAL_MS).length;
  const live = db.students.filter((s) => !s.deletedAt);
  return {
    leads: db.leads.filter((l) => ["new", "contacted", "trial"].includes(l.status)).length,
    students: live.filter((s) => s.active).length,
    groups: db.groups.filter((g) => g.status === "Active").length,
    debtors: live.filter((s) => s.active && s.balance < 0).length,
    trial: db.enrollments.filter((e) => e.active && liveStudent(e.studentId) && now - new Date(e.joinedAt).getTime() <= TRIAL_MS).length,
    paid: new Set(db.payments.filter((p) => p.date.startsWith(month)).map((p) => p.studentId)).size,
    leftActive: left.length - leftTrial,
    leftTrial,
  };
});
on("GET", "/dashboard/revenue", (c) => {
  need(c, FINANCE);
  const months: string[] = [];
  for (let i = 11; i >= 0; i--) months.push(monthKeyAgo(i));
  const totals = new Map(months.map((m) => [m, 0]));
  for (const p of getDb().payments) {
    const k = p.date.slice(0, 7);
    const cur = totals.get(k);
    if (cur !== undefined) totals.set(k, cur + p.amount);
  }
  return months.map((m) => ({ month: m, value: totals.get(m) ?? 0 }));
});
const DAY_KEY: Record<string, "odd" | "even" | "other"> = { "Odd days": "odd", "Even days": "even", Other: "other" };
const MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const shortDate = (iso: string) => {
  const [, m, d] = iso.split("-");
  return `${Number(d)} ${MON[Number(m) - 1] ?? ""}`;
};
on("GET", "/dashboard/schedule", (c) => {
  need(c, ANY);
  const db = getDb();
  const x = ix();
  const events = db.groups
    .filter((g) => g.status === "Active" && g.roomId)
    .flatMap((g) => {
      const course = x.courses.get(g.courseId);
      const room = g.roomId == null ? undefined : x.rooms.get(g.roomId);
      if (!course || !room) return [];
      const [h, m] = g.lessonStartTime.split(":").map(Number);
      const start = h * 60 + m;
      // Jadval chizish uchun chekli va oqilona qiymatlar kerak (aks holda UI soat shkalasini millionlab qadam bilan chizishga urinardi)
      if (!Number.isFinite(start) || start < 0 || start >= 24 * 60) return [];
      const duration = Math.min(480, Math.max(10, parseInt(course.lessonDuration, 10) || 90));
      return [{
        id: String(g.id), room: room.name, start, duration, groupName: g.name,
        courseName: course.name, teacher: groupRefs(g).teacher.fullName, dateRange: `${shortDate(g.startDate)}—${shortDate(g.endDate)}`,
        students: countActive(g.id), maxStudents: room.capacity, color: course.color,
        days: g.days === "Every day" ? ["odd", "even"] : [DAY_KEY[g.days] ?? "other"],
      }];
    });
  return { rooms: db.rooms.map((r) => r.name), events };
});

/* ───────── Kirish nuqtasi ───────── */

/** Token: `mock.<userId>.<tugash vaqti ms>` (eski `mock.<userId>` ham qabul qilinadi) */
function userFromToken(token: string | null): { user: UserRow | null; expired: boolean } {
  if (!token?.startsWith("mock.")) return { user: null, expired: false };
  const [, idPart, expPart] = token.split(".");
  if (expPart !== undefined && !(Number(expPart) > Date.now())) return { user: null, expired: true };
  const u = getDb().users.find((x) => x.id === Number(idPart));
  return { user: u && u.active ? u : null, expired: false };
}

function match(pattern: string, path: string): Record<string, string> | null {
  const a = pattern.split("/").filter(Boolean);
  const b = path.split("/").filter(Boolean);
  if (a.length !== b.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(":")) params[a[i].slice(1)] = decodeURIComponent(b[i]);
    else if (a[i] !== b[i]) return null;
  }
  return params;
}

const PUBLIC = new Set(["POST /auth/login", "POST /auth/logout", "POST /public/applications"]);

export function mockRequest(method: string, rawPath: string, body: unknown, query: Query, token: string | null): unknown {
  touch(); // indekslar har so'rovda yangidan quriladi
  try {
    const url = new URL(rawPath, "http://mock.local");
    const q: Query = { ...query };
    url.searchParams.forEach((v, k) => { q[k] = v; });
    const path = url.pathname;

    for (const [m, pattern, handler] of routes) {
      if (m !== method) continue;
      const params = match(pattern, path);
      if (!params) continue;
      const { user, expired } = userFromToken(token);
      if (!user && !PUBLIC.has(`${method} ${pattern}`)) {
        throw new ApiError(401, expired ? "Sessiya muddati tugadi. Qaytadan kiring." : "Avtorizatsiya talab qilinadi");
      }
      const safeBody = body && typeof body === "object" && !Array.isArray(body) ? body : {};
      const out = handler({ params, body: safeBody, query: q, user });
      return out === undefined ? undefined : JSON.parse(JSON.stringify(out));
    }
    throw new ApiError(404, "Yo'l topilmadi");
  } catch (e) {
    if (e instanceof ApiError) throw e;
    // Kutilmagan xato: UI'ga inglizcha JS xabari emas, tushunarli matn chiqadi; tafsilot konsolda
    console.error(`[mock api] ${method} ${rawPath}`, e);
    throw new ApiError(500, "Ichki xatolik yuz berdi. Sahifani yangilab, qayta urinib ko'ring.");
  }
}
