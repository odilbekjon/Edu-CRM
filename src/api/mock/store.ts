// Brauzer ichidagi demo "ma'lumotlar bazasi" (localStorage). Backend yo'q — hamma narsa shu yerda saqlanadi.
// Keyinchalik haqiqiy backend ulanganda faqat VITE_API_URL beriladi (src/api/client.ts), bu fayl ishlatilmaydi.
//
// Ishonchlilik qoidalari:
//  - localStorage'dagi ma'lumot HAR DOIM tekshiriladi (sanitize): buzilgan JSON, eski sxema, yetishmayotgan maydon yoki
//    "osilib qolgan" havola (mavjud bo'lmagan guruh/kurs/o'qituvchi) sahifani sindirmaydi — tuzatiladi yoki demo ma'lumotga qaytiladi;
//  - yozish (save) birlashtiriladi (debounce) va sahifa yopilganda majburan yoziladi;
//  - joy yetmasa eski yozuvlar (davomat/baho/bildirishnoma) qisqartiriladi;
//  - bir nechta tab bitta bazani bo'lishadi (storage hodisasi orqali sinxronlanadi).

import { MOCK_DB_CHANGED_EVENT } from "./events";

export interface UserRow {
  id: number; uid: string; fullName: string; phone: string; password: string;
  email: string | null; telegram: string | null; role: string; dob: string | null; gender: string | null;
  percent: number | null; active: boolean; branchId: number | null;
}
export interface BranchRow { id: number; name: string; address: string | null; phone: string | null }
export interface CourseRow {
  id: number; name: string; code: string | null; price: number; color: string;
  lessonDuration: string; courseDuration: number; description: string;
}
export interface RoomRow { id: number; name: string; capacity: number; branchId: number | null }
export interface GroupRow {
  id: number; name: string; badge: string; badgeColor: string; startDate: string; endDate: string;
  days: string; lessonStartTime: string; price: number; status: string; tags: string[];
  courseId: number; teacherId: number; roomId: number | null; branchId: number | null;
}
export interface StudentRow {
  id: number; fullName: string; phone: string; phone2: string | null; dob: string | null; gender: string | null;
  comment: string | null; balance: number; active: boolean; branchId: number | null; createdAt: string;
  /** To'lov tarixi bor o'quvchi o'chirilganda yozuv saqlanadi (moliyaviy tarix yo'qolmasligi uchun), ammo ro'yxatlarda ko'rinmaydi */
  deletedAt?: string | null;
}
export interface EnrollmentRow { id: number; studentId: number; groupId: number; active: boolean; joinedAt: string; leftAt: string | null }
export interface PaymentRow {
  id: number; studentId: number; amount: number; method: string; date: string; comment: string | null;
  createdById: number | null; branchId: number | null;
}
export interface ChargeRow {
  id: number; studentId: number; groupId: number | null; amount: number; date: string;
  period: string | null; comment: string | null; createdById: number | null;
}
export interface ExpenseRow {
  id: number; title: string; category: string; amount: number; date: string; comment: string | null;
  payee: string | null; method: string; kind: "expense" | "refund"; branchId: number | null;
}
export interface LeadRow {
  id: number; name: string; phone: string; source: string | null; status: string; comment: string | null;
  courseId: number | null; branchId: number | null; createdAt: string;
}
export interface ReminderRow {
  id: number; title: string; note: string | null; dueAt: string; done: boolean; tags: string | null;
  userId: number | null; assigneeId: number | null; studentId: number | null; groupId: number | null;
}
export interface NotificationRow {
  id: number; text: string; read: boolean; userId: number | null; createdAt: string;
  /** Hammaga yuborilgan (userId = null) bildirishnomani qaysi foydalanuvchilar o'qiganini bildiradi */
  readBy?: number[];
}
export interface AttendanceRow { id: number; groupId: number; studentId: number; date: string; status: string }
export interface GradeRow { id: number; groupId: number; studentId: number; value: number; date: string }

export interface DB {
  /** Sxema versiyasi: eski ma'lumotni migratsiya qilish uchun */
  version: number;
  seq: Record<string, number>;
  users: UserRow[]; branches: BranchRow[]; courses: CourseRow[]; rooms: RoomRow[]; groups: GroupRow[];
  students: StudentRow[]; enrollments: EnrollmentRow[]; payments: PaymentRow[]; charges: ChargeRow[];
  expenses: ExpenseRow[]; leads: LeadRow[]; reminders: ReminderRow[]; notifications: NotificationRow[];
  attendance: AttendanceRow[]; grades: GradeRow[];
}

export const DB_VERSION = 3;
/** Kalit nomi o'zgarmagan (eski ma'lumot migratsiya qilinadi), sxema versiyasi DB.version ichida */
export const DB_STORAGE_KEY = "crm_mock_db_v2";

/* ───────── Sana yordamchilari (LOKAL vaqt — UTC emas) ─────────
 * toISOString() UTC beradi: O'zbekistonda (UTC+5) soat 00:00–05:00 oralig'ida "bugun" kechagi sana bo'lib qolardi,
 * oy almashganda esa noto'g'ri oyga yozilardi. Shuning uchun YYYY-MM-DD ni lokal komponentlardan yig'amiz. */
const pad2 = (n: number) => String(n).padStart(2, "0");
export const toLocalISO = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const todayISO = () => toLocalISO(new Date());
export const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return toLocalISO(d);
};
/** Lokal sana bo'yicha "YYYY-MM" (monthsAgo oy oldin) */
export const monthKeyAgo = (monthsAgo = 0) => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - monthsAgo);
  return toLocalISO(d).slice(0, 7);
};

/* ───────── Boshlang'ich (demo) ma'lumotlar ───────── */

const digits = (s: string) => {
  const d = s.replace(/\D/g, "");
  return d.length > 9 && d.startsWith("998") ? d.slice(3) : d;
};

function seed(): DB {
  const db: DB = {
    version: DB_VERSION,
    seq: {}, users: [], branches: [], courses: [], rooms: [], groups: [], students: [], enrollments: [],
    payments: [], charges: [], expenses: [], leads: [], reminders: [], notifications: [], attendance: [], grades: [],
  };
  const id = (t: string) => (db.seq[t] = (db.seq[t] ?? 0) + 1);

  // Filiallar
  const branch: Record<string, number> = {};
  for (const name of ["YA IELTS Campus", "Main Campus", "West Branch"]) {
    const b = { id: id("branches"), name, address: null, phone: null };
    db.branches.push(b);
    branch[name] = b.id;
  }

  // Kurslar
  const course: Record<string, number> = {};
  const COURSES: Array<[string, string, number, string, string, number, string]> = [
    ["English", "ENG-001", 500000, "#4f7cff", "90 minutes", 6, "General English"],
    ["IELTS", "IEL-002", 800000, "#a78bfa", "90 minutes", 4, "IELTS tayyorlov"],
    ["Korean", "KOR-003", 600000, "#f46b8a", "90 minutes", 6, "Koreys tili"],
    ["SAT", "SAT-004", 900000, "#34d399", "120 minutes", 7, "SAT Math"],
    ["English Speaking", "SPK-005", 400000, "#f59e0b", "60 minutes", 5, "Speaking club"],
  ];
  for (const [name, code, price, color, lessonDuration, courseDuration, description] of COURSES) {
    const c = { id: id("courses"), name, code, price, color, lessonDuration, courseDuration, description };
    db.courses.push(c);
    course[name] = c.id;
  }

  // Xonalar
  const room: Record<string, number> = {};
  const ROOMS: Array<[string, number, string]> = [
    ["1-xona", 20, "Main Campus"], ["2-xona", 15, "YA IELTS Campus"], ["3-xona", 25, "YA IELTS Campus"],
    ["4-xona", 15, "Main Campus"], ["5-xona", 20, "YA IELTS Campus"], ["7-xona", 20, "YA IELTS Campus"],
  ];
  for (const [name, capacity, br] of ROOMS) {
    const r = { id: id("rooms"), name, capacity, branchId: branch[br] };
    db.rooms.push(r);
    room[name] = r.id;
  }

  // CEO
  const ceo: UserRow = {
    id: id("users"), uid: "1000001", fullName: "Odilbek Safarov", phone: "915179774", password: "1111",
    email: null, telegram: null, role: "ceo", dob: null, gender: "Male", percent: null, active: true,
    branchId: branch["YA IELTS Campus"],
  };
  db.users.push(ceo);

  type G = {
    name: string; badge: string; badgeColor: string; start: string; end: string; days: string; time: string;
    room: string; course: string; price: number; students: Array<[string, string, boolean]>;
  };
  const DEMO: Array<{ t: [string, string, string, number, string, string, string?]; groups: G[] }> = [
    {
      t: ["Pardayev Jahongir", "93 986 66 76", "@pardayev", 20, "Male", "YA IELTS Campus", "1995-06-14"],
      groups: [
        {
          name: "KIDS English", badge: "English Planet", badgeColor: "blue", start: "2026-04-15", end: "2026-09-15",
          days: "Odd days", time: "11:00", room: "5-xona", course: "English", price: 500000,
          students: [
            ["Bo'ronov Oybek", "(77) 022-25-04", true], ["Xo'shboqova Charos", "(97) 242-14-80", true],
            ["Eshboyev Abdulla", "(93) 846-41-46", true], ["Baxtiyorova Shahribonu", "(93) 600-92-25", true],
            ["Jumayev Asror", "(94) 167-67-17", true], ["O'tashev Asror", "(94) 713-82-84", true],
            ["Nortojiyeva Nafosat", "(91) 588-14-05", true], ["Ostanaqulova Marjona", "(99) 015-93-11", true],
            ["Turdimurodova Xumora", "(94) 543-33-87", true], ["Turdimurodov Asadbek", "(94) 543-33-87", true],
            ["Eshmo'minova Yasira", "(94) 386-67-00", true],
          ],
        },
        {
          name: "IELTS", badge: "CRAM", badgeColor: "green", start: "2026-04-13", end: "2026-12-13",
          days: "Odd days", time: "16:00", room: "3-xona", course: "IELTS", price: 800000,
          students: [
            ["Aliyev Bobur", "(90) 123-45-67", true], ["Karimova Dilnoza", "(93) 234-56-78", true],
            ["Toshmatov Jasur", "(94) 345-67-89", false], ["Nazarova Kamola", "(95) 456-78-90", true],
            ["Ergashev Temur", "(94) 333-44-55", true],
          ],
        },
        {
          name: "Koreys tili", badge: "New group", badgeColor: "amber", start: "2026-04-13", end: "2026-08-13",
          days: "Odd days", time: "14:00", room: "2-xona", course: "Korean", price: 600000,
          students: [
            ["Yusupov Sherzod", "(91) 456-78-90", true], ["Nazarova Zulfiya", "(95) 567-89-01", true],
            ["Holiqova Munira", "(93) 678-90-12", true],
          ],
        },
      ],
    },
    {
      t: ["Rahimova Dilnoza", "90 123 45 67", "@rahimova_d", 15, "Female", "Main Campus"],
      groups: [
        {
          name: "General English", badge: "Beginner", badgeColor: "blue", start: "2026-04-01", end: "2026-10-01",
          days: "Even days", time: "09:00", room: "1-xona", course: "English", price: 450000,
          students: [["Sobirov Amir", "(90) 111-22-33", true], ["Holiqova Munira", "(93) 678-90-12", true]],
        },
      ],
    },
    {
      t: ["Toshmatov Jasur", "94 234 56 78", "@jasur_t", 18, "Male", "YA IELTS Campus"],
      groups: [
        {
          name: "SAT Math", badge: "Intensive", badgeColor: "amber", start: "2026-04-10", end: "2026-11-10",
          days: "Odd days", time: "14:00", room: "7-xona", course: "SAT", price: 900000,
          students: [
            ["Ergashev Temur", "(94) 333-44-55", true], ["Nazarova Kamola", "(95) 456-78-90", true],
            ["Abdullayev Sanjar", "(97) 555-66-77", false],
          ],
        },
      ],
    },
    { t: ["Karimov Ulugbek", "91 345 67 89", "@ulugbek_k", 12, "Male", "West Branch"], groups: [] },
    {
      t: ["Yusupova Malika", "95 456 78 90", "@malika_y", 22, "Female", "Main Campus"],
      groups: [
        {
          name: "Speaking Club", badge: "Advanced", badgeColor: "green", start: "2026-04-05", end: "2026-09-05",
          days: "Every day", time: "18:00", room: "4-xona", course: "English Speaking", price: 400000,
          students: [["Rakhimov Sanjar", "(91) 666-77-88", true], ["Ismoilova Nargiza", "(93) 777-88-99", true]],
        },
      ],
    },
  ];

  let uid = 1591260;
  const studentByKey = new Map<string, number>();
  for (const { t, groups } of DEMO) {
    const [fullName, phone, telegram, percent, gender, br, dob] = t;
    const teacher: UserRow = {
      id: id("users"), uid: String(uid++), fullName, phone: digits(phone), password: "1111", email: null,
      telegram, role: "teacher", dob: dob ?? null, gender, percent, active: true, branchId: branch[br],
    };
    db.users.push(teacher);
    for (const g of groups) {
      const group: GroupRow = {
        id: id("groups"), name: g.name, badge: g.badge, badgeColor: g.badgeColor, startDate: g.start, endDate: g.end,
        days: g.days, lessonStartTime: g.time, price: g.price, status: "Active", tags: [],
        courseId: course[g.course], teacherId: teacher.id, roomId: room[g.room], branchId: branch[br],
      };
      db.groups.push(group);
      for (const [name, ph, active] of g.students) {
        const key = `${name}|${digits(ph)}`;
        let sid = studentByKey.get(key);
        if (!sid) {
          sid = id("students");
          db.students.push({
            id: sid, fullName: name, phone: digits(ph), phone2: null, dob: null, gender: null, comment: null,
            balance: 0, active: true, branchId: branch[br], createdAt: new Date().toISOString(),
          });
          studentByKey.set(key, sid);
        }
        // Eslatma: bu yerdagi `active` — o'quvchi guruhda hozir o'qiyaptimi (enrollment.active). false bo'lsa — guruhdan chiqqan.
        db.enrollments.push({
          id: id("enrollments"), studentId: sid, groupId: group.id, active,
          joinedAt: new Date(g.start).toISOString(), leftAt: active ? null : new Date().toISOString(),
        });
      }
    }
  }

  // To'lovlar va yechimlar (charges): balans = to'lovlar yig'indisi − yechimlar yig'indisi (daftar bilan mos).
  // To'lovlar oxirgi 6 oy bo'yicha taqsimlanadi (dashboard grafigi uchun); har uchinchi o'quvchi qarzdor.
  const methods = ["Cash", "Card", "Click", "Payme"];
  const firstGroup = new Map<number, number>();
  for (const e of db.enrollments) if (e.active && !firstGroup.has(e.studentId)) firstGroup.set(e.studentId, e.groupId);
  const groupName = (gid: number | null) => db.groups.find((g) => g.id === gid)?.name ?? "";
  const charge = (s: StudentRow, amount: number, period: string, date: string, comment: string) => {
    const gid = firstGroup.get(s.id) ?? null;
    db.charges.push({
      id: id("charges"), studentId: s.id, groupId: gid, amount, date, period,
      comment: gid ? `${groupName(gid)} — ${period}` : comment, createdById: ceo.id,
    });
    s.balance -= amount;
  };
  const thisPeriod = monthKeyAgo(0);
  const prevPeriod = monthKeyAgo(1);
  db.students.forEach((s, i) => {
    if (i % 3 === 2) {
      charge(s, 300000, prevPeriod, `${prevPeriod}-05`, "Oldingi oylar qarzi");
      return;
    }
    const count = 2 + (i % 4);
    for (let k = 0; k < count; k++) {
      const amount = 400000 + ((i + k) % 4) * 100000;
      db.payments.push({
        id: id("payments"), studentId: s.id, amount, method: methods[(i + k) % methods.length],
        date: daysAgo(k * 30 + (i % 25)), comment: null, createdById: ceo.id, branchId: s.branchId,
      });
      s.balance += amount;
    }
    charge(s, 500000, thisPeriod, todayISO(), "Oylik to'lov");
  });

  // Xarajatlar
  const EXP: Array<[string, string, number]> = [
    ["Ijara", "Rent", 3_000_000], ["Kommunal to'lovlar", "Utilities", 600_000], ["Marketing (Instagram)", "Marketing", 800_000],
  ];
  for (let m = 0; m < 4; m++) {
    for (const [title, category, amount] of EXP) {
      db.expenses.push({
        id: id("expenses"), title, category, amount, date: daysAgo(m * 30 + 5), comment: null, payee: null,
        method: "Cash", kind: "expense", branchId: null,
      });
    }
  }

  // Lead'lar
  const LEADS: Array<[string, string, string, string, string]> = [
    ["Sardor Aliyev", "901112233", "Instagram", "new", "IELTS"],
    ["Madina Qodirova", "935556677", "Telegram", "contacted", "English"],
    ["Bekzod Rustamov", "977778899", "Referral", "trial", "SAT"],
    ["Aziza Karimova", "909990011", "Website", "new", "Korean"],
  ];
  for (const [name, phone, source, status, c] of LEADS) {
    db.leads.push({
      id: id("leads"), name, phone, source, status, comment: null, courseId: course[c], branchId: null,
      createdAt: new Date(Date.now() - db.leads.length * 5 * 86_400_000).toISOString(),
    });
  }

  db.reminders.push({
    id: id("reminders"), title: "Qarzdor o'quvchilarga qo'ng'iroq qilish", note: "Oy oxirigacha", tags: "Finance",
    dueAt: `${daysAgo(-1)}T10:00`, done: false, userId: ceo.id, assigneeId: ceo.id, studentId: null, groupId: null,
  });
  db.notifications.push(
    { id: id("notifications"), text: "CRM tizimiga xush kelibsiz!", read: false, userId: null, createdAt: new Date().toISOString() },
    { id: id("notifications"), text: "Demo ma'lumotlar yuklandi.", read: false, userId: null, createdAt: new Date().toISOString() },
  );
  return db;
}

/* ───────── Tekshirish / migratsiya (sanitize) ─────────
 * localStorage'dan o'qilgan HAR QANDAY narsa shu yerdan o'tadi. Maqsad: noto'g'ri shakldagi ma'lumot
 * (eski versiya, qo'lda tahrir, qisman yozilgan JSON, boshqa ilova yozgan kalit) ilovani qotirmasin yoki sindirmasin. */

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => !!v && typeof v === "object" && !Array.isArray(v);
const rowsOf = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isObj) : []);
const intId = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};
const fin = (v: unknown, d = 0): number => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : d;
};
const str = (v: unknown, d = ""): string => (typeof v === "string" ? v : typeof v === "number" && Number.isFinite(v) ? String(v) : d);
const nstr = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : typeof v === "number" ? String(v) : null);
const bool = (v: unknown, d: boolean): boolean => (typeof v === "boolean" ? v : d);
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
const refOrNull = (v: unknown, valid: Set<number>): number | null => {
  const n = intId(v);
  return n !== null && valid.has(n) ? n : null;
};
const isoDay = (v: unknown, d: string): string => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : d);
const isoStamp = (v: unknown): string => {
  const s = typeof v === "string" ? v : "";
  return s && !Number.isNaN(Date.parse(s)) ? s : new Date().toISOString();
};

const ROLE_LIST = ["ceo", "admin", "manager", "accountant", "teacher"] as const;
const BADGE_LIST = ["blue", "green", "amber"] as const;
const GROUP_STATUS_LIST = ["Active", "Archive", "Completed"] as const;
const LEAD_STATUS_LIST = ["new", "contacted", "trial", "converted", "lost"] as const;

const dedupeById = <T extends { id: number }>(list: Array<T | null>): T[] => {
  const seen = new Set<number>();
  const out: T[] = [];
  for (const r of list) {
    if (!r || seen.has(r.id)) continue;
    seen.add(r.id);
    out.push(r);
  }
  return out;
};

/** Bildirishnomalar soni chegarasi (cheksiz o'sishga yo'l qo'ymaslik uchun) */
const MAX_NOTIFICATIONS = 200;

function sanitize(raw: unknown): DB | null {
  if (!isObj(raw)) return null;
  // Asosiy jadvallar bo'lmasa — bu bizning bazamiz emas
  if (!Array.isArray(raw.users) || !Array.isArray(raw.groups) || !Array.isArray(raw.students)) return null;

  const branches = dedupeById(
    rowsOf(raw.branches).map((r): BranchRow | null => {
      const id = intId(r.id);
      return id === null ? null : { id, name: str(r.name, `Filial ${id}`), address: nstr(r.address), phone: nstr(r.phone) };
    }),
  );
  const branchIds = new Set(branches.map((b) => b.id));

  const users = dedupeById(
    rowsOf(raw.users).map((r): UserRow | null => {
      const id = intId(r.id);
      if (id === null) return null;
      return {
        id, uid: str(r.uid), fullName: str(r.fullName, "Noma'lum"), phone: digits(str(r.phone)),
        password: str(r.password), email: nstr(r.email), telegram: nstr(r.telegram), role: oneOf(r.role, ROLE_LIST, "teacher"),
        dob: nstr(r.dob), gender: nstr(r.gender), percent: r.percent == null || r.percent === "" ? null : fin(r.percent, 0),
        active: bool(r.active, true), branchId: refOrNull(r.branchId, branchIds),
      };
    }),
  );
  // Kirish imkoni yo'q baza foydasiz — demo ma'lumotga qaytamiz
  if (!users.some((u) => u.active && u.password && u.phone)) return null;
  const uidSeen = new Set<string>();
  for (const u of users) {
    let cand = u.uid;
    for (let n = 2_000_000 + u.id; !cand || uidSeen.has(cand); n++) cand = String(n); // uidSeen cheklangan — sikl tugaydi
    u.uid = cand;
    uidSeen.add(cand);
  }
  const userIds = new Set(users.map((u) => u.id));

  const courses = dedupeById(
    rowsOf(raw.courses).map((r): CourseRow | null => {
      const id = intId(r.id);
      if (id === null) return null;
      return {
        id, name: str(r.name, `Kurs ${id}`), code: nstr(r.code), price: Math.max(0, fin(r.price)), color: str(r.color, "#4f7cff"),
        lessonDuration: str(r.lessonDuration, "90 minutes"), courseDuration: Math.max(1, Math.round(fin(r.courseDuration, 6))),
        description: str(r.description),
      };
    }),
  );
  const courseIds = new Set(courses.map((c) => c.id));

  const rooms = dedupeById(
    rowsOf(raw.rooms).map((r): RoomRow | null => {
      const id = intId(r.id);
      if (id === null) return null;
      return { id, name: str(r.name, `Xona ${id}`), capacity: Math.max(1, Math.round(fin(r.capacity, 20))), branchId: refOrNull(r.branchId, branchIds) };
    }),
  );
  const roomIds = new Set(rooms.map((r) => r.id));

  // Kursi yoki o'qituvchisi yo'q guruh API'ni sindirardi — bunday guruhlar tashlab yuboriladi
  const groups = dedupeById(
    rowsOf(raw.groups).map((r): GroupRow | null => {
      const id = intId(r.id);
      const courseId = intId(r.courseId);
      const teacherId = intId(r.teacherId);
      if (id === null || courseId === null || teacherId === null || !courseIds.has(courseId) || !userIds.has(teacherId)) return null;
      const start = isoDay(r.startDate, todayISO());
      const end = isoDay(r.endDate, start);
      return {
        id, name: str(r.name, `Guruh ${id}`), badge: str(r.badge), badgeColor: oneOf(r.badgeColor, BADGE_LIST, "blue"),
        startDate: start, endDate: end < start ? start : end, days: str(r.days, "Odd days"),
        lessonStartTime: /^\d{1,2}:\d{2}$/.test(str(r.lessonStartTime)) ? str(r.lessonStartTime) : "09:00",
        price: Math.max(0, fin(r.price)), status: oneOf(r.status, GROUP_STATUS_LIST, "Active"),
        tags: Array.isArray(r.tags) ? r.tags.filter((t): t is string => typeof t === "string") : [],
        courseId, teacherId, roomId: refOrNull(r.roomId, roomIds), branchId: refOrNull(r.branchId, branchIds),
      };
    }),
  );
  const groupIds = new Set(groups.map((g) => g.id));

  const students = dedupeById(
    rowsOf(raw.students).map((r): StudentRow | null => {
      const id = intId(r.id);
      if (id === null) return null;
      return {
        id, fullName: str(r.fullName, "Noma'lum"), phone: str(r.phone), phone2: nstr(r.phone2), dob: nstr(r.dob), gender: nstr(r.gender),
        comment: nstr(r.comment), balance: Math.round(fin(r.balance)), active: bool(r.active, true),
        branchId: refOrNull(r.branchId, branchIds), createdAt: isoStamp(r.createdAt), deletedAt: nstr(r.deletedAt),
      };
    }),
  );
  const studentIds = new Set(students.map((s) => s.id));

  // Bir juftlik (o'quvchi, guruh) uchun bitta enrollment: faol bo'lgani ustun
  const enrollMap = new Map<string, EnrollmentRow>();
  for (const r of rowsOf(raw.enrollments)) {
    const id = intId(r.id);
    const studentId = intId(r.studentId);
    const groupId = intId(r.groupId);
    if (id === null || studentId === null || groupId === null || !studentIds.has(studentId) || !groupIds.has(groupId)) continue;
    const active = bool(r.active, true);
    const row: EnrollmentRow = {
      id, studentId, groupId, active, joinedAt: isoStamp(r.joinedAt), leftAt: active ? null : nstr(r.leftAt) ?? new Date().toISOString(),
    };
    const key = `${studentId}:${groupId}`;
    const prev = enrollMap.get(key);
    if (!prev || (!prev.active && row.active)) enrollMap.set(key, row);
  }
  const enrollments = dedupeById([...enrollMap.values()]);

  const payments = dedupeById(
    rowsOf(raw.payments).map((r): PaymentRow | null => {
      const id = intId(r.id);
      const studentId = intId(r.studentId);
      if (id === null || studentId === null || !studentIds.has(studentId)) return null;
      return {
        id, studentId, amount: Math.round(fin(r.amount)), method: str(r.method, "Cash"), date: isoDay(r.date, todayISO()),
        comment: nstr(r.comment), createdById: refOrNull(r.createdById, userIds) ?? intId(r.createdById), branchId: refOrNull(r.branchId, branchIds),
      };
    }),
  );
  const charges = dedupeById(
    rowsOf(raw.charges).map((r): ChargeRow | null => {
      const id = intId(r.id);
      const studentId = intId(r.studentId);
      if (id === null || studentId === null || !studentIds.has(studentId)) return null;
      return {
        id, studentId, groupId: refOrNull(r.groupId, groupIds), amount: Math.round(fin(r.amount)), date: isoDay(r.date, todayISO()),
        period: nstr(r.period), comment: nstr(r.comment), createdById: intId(r.createdById),
      };
    }),
  );
  const expenses = dedupeById(
    rowsOf(raw.expenses).map((r): ExpenseRow | null => {
      const id = intId(r.id);
      if (id === null) return null;
      return {
        id, title: str(r.title, "—"), category: str(r.category, "Other"), amount: Math.round(fin(r.amount)), date: isoDay(r.date, todayISO()),
        comment: nstr(r.comment), payee: nstr(r.payee), method: str(r.method, "Cash"), kind: r.kind === "refund" ? "refund" : "expense",
        branchId: refOrNull(r.branchId, branchIds),
      };
    }),
  );
  const leads = dedupeById(
    rowsOf(raw.leads).map((r): LeadRow | null => {
      const id = intId(r.id);
      if (id === null) return null;
      return {
        id, name: str(r.name, "—"), phone: str(r.phone, "—"), source: nstr(r.source), status: oneOf(r.status, LEAD_STATUS_LIST, "new"),
        comment: nstr(r.comment), courseId: refOrNull(r.courseId, courseIds), branchId: refOrNull(r.branchId, branchIds), createdAt: isoStamp(r.createdAt),
      };
    }),
  );
  const reminders = dedupeById(
    rowsOf(raw.reminders).map((r): ReminderRow | null => {
      const id = intId(r.id);
      if (id === null) return null;
      return {
        id, title: str(r.title, "—"), note: nstr(r.note), dueAt: str(r.dueAt, `${todayISO()}T09:00`), done: bool(r.done, false),
        tags: nstr(r.tags), userId: refOrNull(r.userId, userIds), assigneeId: refOrNull(r.assigneeId, userIds),
        studentId: refOrNull(r.studentId, studentIds), groupId: refOrNull(r.groupId, groupIds),
      };
    }),
  );
  const notifications = dedupeById(
    rowsOf(raw.notifications).map((r): NotificationRow | null => {
      const id = intId(r.id);
      if (id === null) return null;
      const readBy = Array.isArray(r.readBy) ? r.readBy.map(intId).filter((x): x is number => x !== null) : undefined;
      return { id, text: str(r.text), read: bool(r.read, false), userId: refOrNull(r.userId, userIds), createdAt: isoStamp(r.createdAt), ...(readBy && { readBy }) };
    }),
  ).slice(-MAX_NOTIFICATIONS);

  const attMap = new Map<string, AttendanceRow>();
  for (const r of rowsOf(raw.attendance)) {
    const id = intId(r.id);
    const groupId = intId(r.groupId);
    const studentId = intId(r.studentId);
    if (id === null || groupId === null || studentId === null || !groupIds.has(groupId) || !studentIds.has(studentId)) continue;
    const date = isoDay(r.date, "");
    if (!date) continue;
    attMap.set(`${groupId}:${studentId}:${date}`, { id, groupId, studentId, date, status: str(r.status, "present") });
  }
  const attendance = dedupeById([...attMap.values()]);

  const grades = dedupeById(
    rowsOf(raw.grades).map((r): GradeRow | null => {
      const id = intId(r.id);
      const groupId = intId(r.groupId);
      const studentId = intId(r.studentId);
      if (id === null || groupId === null || studentId === null || !groupIds.has(groupId) || !studentIds.has(studentId)) return null;
      return { id, groupId, studentId, value: Math.min(100, Math.max(0, Math.round(fin(r.value)))), date: isoDay(r.date, todayISO()) };
    }),
  );

  const db: DB = {
    version: DB_VERSION, seq: {}, users, branches, courses, rooms, groups, students, enrollments, payments, charges, expenses,
    leads, reminders, notifications, attendance, grades,
  };

  // Hisoblagichlar: saqlangan seq jadvaldagi eng katta id'dan kichik bo'lsa, yangi yozuv eskisining id'sini olib qo'yardi
  const rawSeq = isObj(raw.seq) ? raw.seq : {};
  const tables = [
    "users", "branches", "courses", "rooms", "groups", "students", "enrollments", "payments", "charges", "expenses",
    "leads", "reminders", "notifications", "attendance", "grades",
  ] as const;
  for (const t of tables) {
    const maxId = (db[t] as Array<{ id: number }>).reduce((m, r) => Math.max(m, r.id), 0);
    db.seq[t] = Math.max(Math.round(fin(rawSeq[t])), maxId);
  }
  return db;
}

/** Joy yetmaganda hajmi o'sib boradigan eski yozuvlarni qisqartiradi */
function compact(d: DB) {
  d.notifications = d.notifications.slice(-100);
  const cutoff = daysAgo(400);
  d.attendance = d.attendance.filter((a) => a.date >= cutoff);
  d.grades = d.grades.filter((g) => g.date >= cutoff);
}

/* ───────── Saqlash ───────── */

/** Har bir o'zgarishda oshadi: indekslar (routes.ts) eskirib qolmasligi uchun */
let revision = 0;
export const dbRevision = () => revision;
/** Indekslarni bekor qilish (so'rov boshida chaqiriladi) */
export const touch = () => {
  revision++;
};

function persist(d: DB): boolean {
  try {
    localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(d));
    return true;
  } catch {
    return false; // private rejim yoki joy yetmadi
  }
}

function load(): DB {
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (raw) {
      const parsed = sanitize(JSON.parse(raw));
      if (parsed) return parsed;
      console.warn("[mock db] Saqlangan ma'lumot yaroqsiz — demo ma'lumotga qaytildi.");
    }
  } catch (e) {
    console.warn("[mock db] Saqlangan ma'lumotni o'qib bo'lmadi — demo ma'lumotga qaytildi.", e);
  }
  const fresh = seed();
  persist(fresh);
  return fresh;
}

let db: DB = load();

export const getDb = () => db;

let timer: ReturnType<typeof setTimeout> | null = null;
let warnedFull = false;

function writeNow() {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
  if (persist(db)) return;
  compact(db);
  if (!persist(db) && !warnedFull) {
    warnedFull = true;
    console.warn("[mock db] localStorage'ga yozib bo'lmadi (joy yetmadi yoki yopiq). O'zgarishlar faqat shu sessiyada saqlanadi.");
  }
}

/** O'zgarishni saqlaydi. Yozuv 100 ms ichida birlashtiriladi; sahifa yopilganda majburan yoziladi. */
export const save = () => {
  revision++;
  if (timer === null) timer = setTimeout(writeNow, 100);
};
export const flushSave = () => {
  if (timer !== null) writeNow();
};
export const nextId = (table: string) => (db.seq[table] = (db.seq[table] ?? 0) + 1);

/** Demo ma'lumotlarni boshlang'ich holatga qaytaradi */
export const resetMockDb = () => {
  db = seed();
  revision++;
  writeNow();
};

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", flushSave);
  window.addEventListener("beforeunload", flushSave);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushSave();
  });
  // Boshqa tab bazani o'zgartirdi: xotiradagi nusxani yangilaymiz (aks holda keyingi saqlash boshqa tabning o'zgarishini o'chirib yuborardi)
  window.addEventListener("storage", (e) => {
    if (e.key !== DB_STORAGE_KEY || !e.newValue || timer !== null) return;
    try {
      const next = sanitize(JSON.parse(e.newValue));
      if (!next) return;
      db = next;
      revision++;
      window.dispatchEvent(new Event(MOCK_DB_CHANGED_EVENT));
    } catch {
      /* buzilgan yozuvni e'tiborsiz qoldiramiz */
    }
  });
}
