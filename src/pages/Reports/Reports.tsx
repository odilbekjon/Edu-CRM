import { NavLink, Outlet } from "react-router-dom";

/** Hisobotlar bo'limi: barcha hisobotlar bitta sahifa ichida, yuqoridagi tablar orqali almashadi */
const TABS = [
  { label: "Attendance reports", to: "/reports/attendance" },
  { label: "Teacher attendance reports", to: "/reports/teacher-attendance" },
  { label: "Conversion reports", to: "/reports/conversation" },
  { label: "Leads reports", to: "/reports/leads" },
  { label: "Students left the group", to: "/reports/students-left" },
  { label: "Logs", to: "/reports/logs" },
];

export const Reports = () => {
  return (
    <div className="min-w-0">
      <nav
        aria-label="Reports"
        className="flex gap-1 overflow-x-auto border-b border-line bg-surface px-3 sm:px-5"
        style={{ scrollbarWidth: "none" }}
      >
        {TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) =>
              `-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium no-underline transition-colors ${
                isActive ? "border-[var(--primary)] text-[var(--primary)]" : "border-transparent text-muted hover:text-ink"
              }`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  );
};
