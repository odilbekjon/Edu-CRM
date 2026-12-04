import type { AttendanceStatus, BadgeColor, ExpenseKind, GroupStatus, LeadStatus, Role } from "@prisma/client";

// Mock (routes.ts) bilan bir xil rol guruhlari — har bir endpoint shulardan birini `route(...)` ga beradi.
export const ROLES = ["ceo", "admin", "manager", "accountant", "teacher"] as const satisfies readonly Role[];
export const ANY: readonly Role[] = ROLES;
export const MANAGE: readonly Role[] = ["ceo", "admin", "manager"];
export const FINANCE: readonly Role[] = ["ceo", "admin", "manager", "accountant"];
export const ADMINS: readonly Role[] = ["ceo", "admin"];
export const TEACHING: readonly Role[] = ["ceo", "admin", "manager", "teacher"];
/** Faqat CEO boshqara oladigan rollar */
export const PRIVILEGED: readonly Role[] = ["ceo", "admin"];

/** 100 mlrd so'm — undan katta qiymat xato deb hisoblanadi */
export const MAX_AMOUNT = 100_000_000_000;
/** Postgres INTEGER (id ustunlari) chegarasi */
export const INT_MAX = 2_147_483_647;

export const ATTENDANCE_STATUSES = ["present", "absent", "late", "excused"] as const satisfies readonly AttendanceStatus[];
export const LEAD_STATUSES = ["new", "contacted", "trial", "converted", "lost"] as const satisfies readonly LeadStatus[];
export const BADGE_COLORS = ["blue", "green", "amber"] as const satisfies readonly BadgeColor[];
export const GROUP_STATUSES = ["Active", "Archive", "Completed"] as const satisfies readonly GroupStatus[];
export const EXPENSE_KINDS = ["expense", "refund"] as const satisfies readonly ExpenseKind[];
