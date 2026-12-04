import { Navigate, Outlet, useOutlet } from "react-router-dom";
import { SettingsNav, type NavItem } from "../../Settings/common";

const ITEMS: NavItem[] = [
  { label: "Workly Report", to: "/reports/logs/workly" },
  { label: "Sent SMS log", to: "/reports/logs/sms" },
  { label: "Call log", to: "/reports/logs/call" },
  { label: "Logs", to: "/reports/logs/log" },
];

export const Logs = () => {
  const outlet = useOutlet();
  // /reports/logs ga to'g'ridan-to'g'ri kirilganda birinchi bo'limga o'tkazamiz
  if (!outlet) return <Navigate to="workly" replace />;
  return (
    <>
      <SettingsNav label="Logs" items={ITEMS} />
      <Outlet />
    </>
  );
};
