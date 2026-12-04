import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { USE_MOCK } from "../../api";
import { Notice } from "../Finance/ui";

export interface NavItem {
  label: string;
  to: string;
}

/**
 * Telefonda yon menyu (drawer) yopiq bo'lganda bo'limlar o'rtasida o'tish uchun gorizontal tab qatori.
 * Keng ekranlarda yon menyuning o'zi yetarli, shuning uchun u yerda ko'rinmaydi (md dan yuqori).
 */
export const SettingsNav = ({ items, label, sticky }: { items: NavItem[]; label: string; sticky?: boolean }) => (
  <nav aria-label={label} className={`md:hidden ${sticky ? "sticky top-0 z-10" : ""} bg-[color:var(--bg)] border-b border-line`}>
    <div className="flex gap-2 overflow-x-auto px-4 py-2.5">
      {items.map((it) => (
        <NavLink
          key={it.to}
          to={it.to}
          className={({ isActive }) =>
            `shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--primary)] ${
              isActive
                ? "border-[color:var(--primary)] bg-[color:var(--primary)] text-white"
                : "border-line bg-surface text-body hover:bg-surface2"
            }`
          }
        >
          {it.label}
        </NavLink>
      ))}
    </div>
  </nav>
);

/**
 * Serverga hali ulanmagan ("faqat interfeys" yoki "faqat shu brauzerda") bo'lim uchun ogohlantirish.
 * `server` — real rejimda (VITE_API_URL) ko'rsatiladigan matn: ma'lumot serverga saqlanadigan bo'limlarda
 * "faqat shu brauzerda saqlanadi" deyish noto'g'ri bo'lardi. null bo'lsa real rejimda ogohlantirish umuman chiqmaydi.
 */
export const PreviewNotice = ({ children, server }: { children?: ReactNode; server?: ReactNode | null }) => {
  if (!USE_MOCK && server !== undefined) {
    if (server === null) return null;
    return (
      <Notice>
        <strong>Note.</strong> <span>{server}</span>
      </Notice>
    );
  }
  return (
    <Notice>
      <strong>Preview.</strong>{" "}
      <span>{children ?? "This section is not connected to the server yet, so changes are not saved (coming soon)."}</span>
    </Notice>
  );
};
