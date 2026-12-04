import { Navigate, Outlet, useOutlet } from "react-router-dom";
import { SettingsNav, type NavItem } from "../common";

const ITEMS: NavItem[] = [
  { label: "General settings", to: "/settings/ceo/general" },
  { label: "Staff", to: "/settings/ceo/staff" },
  { label: "Billing", to: "/settings/ceo/billing" },
  { label: "Roadmap", to: "/settings/ceo/roadmap" },
];

export const CEO = () => {
  const outlet = useOutlet();
  // /settings/ceo ga to'g'ridan-to'g'ri kirilganda birinchi bo'limga o'tkazamiz
  if (!outlet) return <Navigate to="general" replace />;
  return (
    <>
      <SettingsNav label="CEO" items={ITEMS} />
      <Outlet />
    </>
  );
};
