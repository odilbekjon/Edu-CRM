import { Link, Outlet, useOutlet } from "react-router-dom";
import { SettingsNav, type NavItem } from "./common";

const SECTIONS: Array<NavItem & { hint: string }> = [
  { label: "SMS settings", to: "/settings/sms", hint: "Messages and sender" },
  { label: "VoIP settings", to: "/settings/voip", hint: "Phone integration" },
  { label: "Grade", to: "/settings/grade", hint: "Grading scale" },
  { label: "CEO", to: "/settings/ceo", hint: "Company, staff, billing" },
  { label: "Office", to: "/settings/office", hint: "Courses, rooms, holidays" },
  { label: "Forms", to: "/settings/forms", hint: "Lead forms" },
  { label: "Blog", to: "/settings/blog", hint: "News and updates" },
  { label: "Tags", to: "/settings/tags", hint: "Labels for groups and students" },
];

/** /settings — bo'limlar ro'yxati (sidebar yopiq bo'lgan telefon uchun ham qulay), ichki sahifalar — Outlet */
export const Settings = () => {
  const outlet = useOutlet();

  if (outlet) {
    return (
      <>
        <SettingsNav label="Settings" items={SECTIONS} sticky />
        <Outlet />
      </>
    );
  }

  return (
    <div className="p-4 sm:p-6">
      <h1 className="text-xl sm:text-2xl font-semibold text-ink mb-5">Settings</h1>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {SECTIONS.map((s) => (
          <Link
            key={s.to}
            to={s.to}
            className="block rounded-xl border border-line bg-surface p-4 shadow-sm hover:border-[color:var(--primary)] hover:bg-surface2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--primary)]"
          >
            <div className="text-sm font-semibold text-ink">{s.label}</div>
            <div className="text-xs text-muted mt-1">{s.hint}</div>
          </Link>
        ))}
      </div>
    </div>
  );
};
