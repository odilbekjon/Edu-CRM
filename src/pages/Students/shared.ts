// "Odamlar" sahifalari (Students, StudentProfile, Groups, SingleGroup ...) uchun umumiy yordamchilar
import { useMemo } from "react";
import { useAuth } from "../../Context/AuthContext";

/**
 * Rollar (src/api/mock/routes.ts dagi `need(...)` qoidalariga mos):
 *  - canManage: ceo / admin / manager  — o'quvchi, guruh, kurs yaratish/tahrirlash, guruhga qo'shish/chiqarish
 *  - canDelete: ceo / admin            — guruh, kurs, xodim o'chirish
 *  - canPay:    ceo / admin / manager / accountant — to'lov qabul qilish
 */
export const usePermissions = () => {
  const { user } = useAuth();
  const role = user?.role;
  return useMemo(() => {
    const canManage = role === "ceo" || role === "admin" || role === "manager";
    return {
      role,
      canManage,
      canDelete: role === "ceo" || role === "admin",
      canPay: canManage || role === "accountant",
      isTeacher: role === "teacher",
      isAccountant: role === "accountant",
    };
  }, [role]);
};

/** Sahifa ichki chetlari: telefonda ixchamroq */
export const PAGE_PX = { xs: 1.5, sm: 2.5, md: 3 } as const;

/** Chip/belgi ranglari (ochiq va to'q rejimda ham o'qiladigan juftliklar) */
export const BADGE_COLORS: Record<string, { bg: string; color: string }> = {
  blue: { bg: "#dbeafe", color: "#1d4ed8" },
  green: { bg: "#dcfce7", color: "#15803d" },
  amber: { bg: "#fef3c7", color: "#92400e" },
};

export const PAY_METHODS = ["Cash", "Card", "Bank account", "Payme", "Click", "Uzum", "Humo"] as const;

export const fmtMoney = (n: number) => n.toLocaleString("ru-RU");

/** Mahalliy sana (UTC emas): "2026-05-14" */
export const localISO = (d: Date = new Date()) => {
  const off = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - off).toISOString().slice(0, 10);
};

/** Raqamlardan iborat qidiruv so'rovi bo'yicha telefonni solishtirish uchun */
export const digitsOnly = (s: string) => s.replace(/\D/g, "");

/** MUI Paper/Drawer uchun: telefonda ekrandan chiqib ketmaydigan kenglik */
export const drawerWidth = (px: number) => `min(${px}px, 100vw)`;

/** Fayl nomi uchun xavfsiz matn */
export const safeFileName = (name: string, fallback: string) => name.replace(/[^\w\s-]/g, "").trim() || fallback;
