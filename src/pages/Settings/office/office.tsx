import { Navigate, Outlet, useOutlet } from "react-router-dom";
import { SettingsNav, type NavItem } from "../common";

const ITEMS: NavItem[] = [
  { label: "Courses", to: "/settings/office/courses" },
  { label: "Rooms", to: "/settings/office/rooms" },
  { label: "Holidays", to: "/settings/office/holidays" },
  { label: "Archive", to: "/settings/office/archive" },
  { label: "Students left group", to: "/settings/office/students-left-group" },
];

export const Office = () => {
  const outlet = useOutlet();
  // /settings/office ga to'g'ridan-to'g'ri kirilganda birinchi bo'limga o'tkazamiz
  if (!outlet) return <Navigate to="courses" replace />;
  return (
    <>
      <SettingsNav label="Office" items={ITEMS} />
      <Outlet />
    </>
  );
};
