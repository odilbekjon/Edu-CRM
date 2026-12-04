// Demo ma'lumotlar: mock'dagi seed() (frontend/src/api/mock/store.ts) ning aynan nusxasi.
// Xotirada mock'dagidek quriladi (id'lar ham bir xil: har bir jadval 1 dan ketma-ket), so'ng bazaga yoziladi.
// Parollar bcrypt bilan xeshlanadi (demo parol: "1111").

import type { Prisma } from "@prisma/client";
import { dayDate, daysAgo, monthKeyAgo, todayISO } from "../lib/dates";
import { hashPassword } from "../lib/password";
import type { Db } from "../db";

const digits = (s: string) => {
  const d = s.replace(/\D/g, "");
  return d.length > 9 && d.startsWith("998") ? d.slice(3) : d;
};

type Tx = Prisma.TransactionClient;

interface G {
  name: string; badge: string; badgeColor: "blue" | "green" | "amber"; start: string; end: string; days: string; time: string;
  room: string; course: string; price: number; students: Array<[string, string, boolean]>;
}

export const DEMO_PASSWORD = "1111";

const TABLES = [
  "branches", "courses", "rooms", "users", "groups", "students", "enrollments", "payments", "charges", "expenses", "leads",
  "reminders", "notifications",
] as const;

export interface DemoSummary {
  branches: number; courses: number; rooms: number; users: number; groups: number; students: number; enrollments: number;
  payments: number; charges: number; expenses: number; leads: number; reminders: number; notifications: number;
}

/** Demo ma'lumotlarni yozadi. Bo'sh bazada chaqirilishi kerak (id'lar 1 dan boshlanadi). Tranzaksiya (`tx`) ichida chaqiring. */
export async function seedDemo(db: Db): Promise<DemoSummary> {
  const tx = db as Tx;
  const seq: Record<string, number> = {};
  const id = (t: string) => (seq[t] = (seq[t] ?? 0) + 1);

  const branches: Prisma.BranchUncheckedCreateInput[] = [];
  const courses: Prisma.CourseUncheckedCreateInput[] = [];
  const rooms: Prisma.RoomUncheckedCreateInput[] = [];
  const users: Prisma.UserUncheckedCreateInput[] = [];
  const groups: Prisma.GroupUncheckedCreateInput[] = [];
  const students: Array<Prisma.StudentUncheckedCreateInput & { id: number; balance: bigint }> = [];
  const enrollments: Prisma.EnrollmentUncheckedCreateInput[] = [];
  const payments: Prisma.PaymentUncheckedCreateInput[] = [];
  const charges: Prisma.ChargeUncheckedCreateInput[] = [];
  const expenses: Prisma.ExpenseUncheckedCreateInput[] = [];
  const leads: Prisma.LeadUncheckedCreateInput[] = [];
  const reminders: Prisma.ReminderUncheckedCreateInput[] = [];
  const notifications: Prisma.NotificationUncheckedCreateInput[] = [];

  // Filiallar
  const branch: Record<string, number> = {};
  for (const name of ["YA IELTS Campus", "Main Campus", "West Branch"]) {
    const b = { id: id("branches"), name, address: null, phone: null };
    branches.push(b);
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
    const c = { id: id("courses"), name, code, price: BigInt(price), color, lessonDuration, courseDuration, description };
    courses.push(c);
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
    rooms.push(r);
    room[name] = r.id;
  }

  // CEO
  const ceoId = id("users");
  users.push({
    id: ceoId, uid: "1000001", fullName: "Odilbek Safarov", phone: "915179774", passwordHash: await hashPassword(DEMO_PASSWORD),
    email: null, telegram: null, role: "ceo", dob: null, gender: "Male", percent: null, active: true, branchId: branch["YA IELTS Campus"],
  });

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
  const groupNames = new Map<number, string>(); // groupId -> nom (yechim izohi uchun)
  for (const { t, groups: gs } of DEMO) {
    const [fullName, phone, telegram, percent, gender, br, dob] = t;
    const teacherId = id("users");
    users.push({
      id: teacherId, uid: String(uid++), fullName, phone: digits(phone), passwordHash: await hashPassword(DEMO_PASSWORD), email: null,
      telegram, role: "teacher", dob: dob ? dayDate(dob) : null, gender, percent, active: true, branchId: branch[br],
    });
    for (const g of gs) {
      const groupId = id("groups");
      groups.push({
        id: groupId, name: g.name, badge: g.badge, badgeColor: g.badgeColor, startDate: dayDate(g.start), endDate: dayDate(g.end),
        days: g.days, lessonStartTime: g.time, price: BigInt(g.price), status: "Active", tags: [],
        courseId: course[g.course], teacherId, roomId: room[g.room], branchId: branch[br],
      });
      groupNames.set(groupId, g.name);
      for (const [name, ph, active] of g.students) {
        const key = `${name}|${digits(ph)}`;
        let sid = studentByKey.get(key);
        if (!sid) {
          sid = id("students");
          students.push({
            id: sid, fullName: name, phone: digits(ph), phone2: null, dob: null, gender: null, comment: null,
            balance: 0n, active: true, branchId: branch[br], createdAt: new Date(),
          });
          studentByKey.set(key, sid);
        }
        // Eslatma: `active` — o'quvchi guruhda hozir o'qiyaptimi (enrollment.active). false bo'lsa — guruhdan chiqqan.
        enrollments.push({
          id: id("enrollments"), studentId: sid, groupId, active,
          joinedAt: dayDate(g.start), leftAt: active ? null : new Date(),
        });
      }
    }
  }

  // To'lovlar va yechimlar (charges): balans = to'lovlar yig'indisi − yechimlar yig'indisi (daftar bilan mos).
  // To'lovlar oxirgi 6 oy bo'yicha taqsimlanadi (dashboard grafigi uchun); har uchinchi o'quvchi qarzdor.
  const methods = ["Cash", "Card", "Click", "Payme"];
  const firstGroup = new Map<number, number>();
  for (const e of enrollments) if (e.active && !firstGroup.has(e.studentId)) firstGroup.set(e.studentId, e.groupId);
  const charge = (s: { id: number; balance: bigint }, amount: number, period: string, date: string, comment: string) => {
    const gid = firstGroup.get(s.id) ?? null;
    charges.push({
      id: id("charges"), studentId: s.id, groupId: gid, amount: BigInt(amount), date: dayDate(date), period,
      comment: gid ? `${groupNames.get(gid) ?? ""} — ${period}` : comment, createdById: ceoId,
    });
    s.balance -= BigInt(amount);
  };
  const thisPeriod = monthKeyAgo(0);
  const prevPeriod = monthKeyAgo(1);
  students.forEach((s, i) => {
    if (i % 3 === 2) {
      charge(s, 300000, prevPeriod, `${prevPeriod}-05`, "Oldingi oylar qarzi");
      return;
    }
    const count = 2 + (i % 4);
    for (let k = 0; k < count; k++) {
      const amount = 400000 + ((i + k) % 4) * 100000;
      payments.push({
        id: id("payments"), studentId: s.id, amount: BigInt(amount), method: methods[(i + k) % methods.length],
        date: dayDate(daysAgo(k * 30 + (i % 25))), comment: null, createdById: ceoId, branchId: s.branchId ?? null,
      });
      s.balance += BigInt(amount);
    }
    charge(s, 500000, thisPeriod, todayISO(), "Oylik to'lov");
  });

  // Xarajatlar
  const EXP: Array<[string, string, number]> = [
    ["Ijara", "Rent", 3_000_000], ["Kommunal to'lovlar", "Utilities", 600_000], ["Marketing (Instagram)", "Marketing", 800_000],
  ];
  for (let m = 0; m < 4; m++) {
    for (const [title, category, amount] of EXP) {
      expenses.push({
        id: id("expenses"), title, category, amount: BigInt(amount), date: dayDate(daysAgo(m * 30 + 5)), comment: null, payee: null,
        method: "Cash", kind: "expense", branchId: null,
      });
    }
  }

  // Lead'lar
  const LEADS: Array<[string, string, string, "new" | "contacted" | "trial", string]> = [
    ["Sardor Aliyev", "901112233", "Instagram", "new", "IELTS"],
    ["Madina Qodirova", "935556677", "Telegram", "contacted", "English"],
    ["Bekzod Rustamov", "977778899", "Referral", "trial", "SAT"],
    ["Aziza Karimova", "909990011", "Website", "new", "Korean"],
  ];
  for (const [name, phone, source, status, c] of LEADS) {
    leads.push({
      id: id("leads"), name, phone, source, status, comment: null, courseId: course[c], branchId: null,
      createdAt: new Date(Date.now() - leads.length * 5 * 86_400_000),
    });
  }

  reminders.push({
    id: id("reminders"), title: "Qarzdor o'quvchilarga qo'ng'iroq qilish", note: "Oy oxirigacha", tags: "Finance",
    dueAt: `${daysAgo(-1)}T10:00`, done: false, userId: ceoId, assigneeId: ceoId, studentId: null, groupId: null,
  });
  notifications.push(
    { id: id("notifications"), text: "CRM tizimiga xush kelibsiz!", read: false, userId: null, createdAt: new Date() },
    { id: id("notifications"), text: "Demo ma'lumotlar yuklandi.", read: false, userId: null, createdAt: new Date() },
  );

  // FK tartibida yozamiz
  await tx.branch.createMany({ data: branches });
  await tx.course.createMany({ data: courses });
  await tx.room.createMany({ data: rooms });
  await tx.user.createMany({ data: users });
  await tx.group.createMany({ data: groups });
  await tx.student.createMany({ data: students });
  await tx.enrollment.createMany({ data: enrollments });
  await tx.payment.createMany({ data: payments });
  await tx.charge.createMany({ data: charges });
  await tx.expense.createMany({ data: expenses });
  await tx.lead.createMany({ data: leads });
  await tx.reminder.createMany({ data: reminders });
  await tx.notification.createMany({ data: notifications });

  // Aniq id bilan yozganimiz uchun autoincrement hisoblagichlarini yangilaymiz (keyingi yozuvlar to'qnashmasin)
  for (const t of TABLES) {
    await tx.$executeRawUnsafe(
      `SELECT setval(pg_get_serial_sequence('"${t}"', 'id'), COALESCE((SELECT MAX(id) FROM "${t}"), 1), (SELECT MAX(id) FROM "${t}") IS NOT NULL)`,
    );
  }

  return {
    branches: branches.length, courses: courses.length, rooms: rooms.length, users: users.length, groups: groups.length,
    students: students.length, enrollments: enrollments.length, payments: payments.length, charges: charges.length,
    expenses: expenses.length, leads: leads.length, reminders: reminders.length, notifications: notifications.length,
  };
}
