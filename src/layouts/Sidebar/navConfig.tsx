import type { ReactNode } from "react";
import {
  FiDownload, FiUsers, FiLayers, FiClock, FiHome,
  FiMail, FiPhone,
  FiStar, FiSettings, FiUser, FiFileText, FiTag,
  FiBriefcase, FiBook, FiMap, FiArchive, FiCalendar,
  FiGrid, FiUserMinus, FiSmartphone, FiTrendingUp, FiList,
} from "react-icons/fi";
import { MdOutlineDiamond } from "react-icons/md";
import { PiStudentDuotone } from "react-icons/pi";
import { IoMdSettings } from "react-icons/io";
import { IoTrophyOutline } from "react-icons/io5";
import { AiOutlineDollar, AiOutlinePieChart } from "react-icons/ai";
import type { Role } from "../../api";

// ─── Icon map ─────────────────────────────────────────────────────────────────

export const ICON_MAP: Record<string, ReactNode> = {
  mail:      <FiMail size={17} />,
  phone:     <FiPhone size={17} />,
  star:      <FiStar size={17} />,
  settings:  <FiSettings size={17} />,
  users:     <FiUsers size={17} />,
  file:      <FiFileText size={17} />,
  tag:       <FiTag size={17} />,
  brief:     <FiBriefcase size={17} />,
  book:      <FiBook size={17} />,
  map:       <FiMap size={17} />,
  user:      <FiUser size={17} />,
  archive:   <FiArchive size={17} />,
  calendar:  <FiCalendar size={17} />,
  diamond:   <MdOutlineDiamond size={17} />,
  grid:      <FiGrid size={17} />,
  userMinus: <FiUserMinus size={17} />,
  layers:    <FiLayers size={17} />,
  rss:       <FiBook size={17} />,
  // Reports uchun yangi iconlar
  userCheck: <FiUsers size={17} />,
  trending:  <FiTrendingUp size={17} />,
  smartphone:<FiSmartphone size={17} />,
  list:      <FiList size={17} />,
};

// ─── Types ────────────────────────────────────────────────────────────────────

export interface SubMenuItem {
  label: string;
  path: string;
  icon?: string;
  dividerBefore?: boolean;
  children?: SubMenuItem[];
}

export interface NavEntry {
  label: string;
  path: string;
  icon: ReactNode;
}

// ─── SUBMENUS config ──────────────────────────────────────────────────────────

export const SUBMENUS: Record<string, SubMenuItem[]> = {
  "/finance": [
    { label: "All payments",   path: "/finance/all-payments",   icon: "file" },
    { label: "Withdraw",       path: "/finance/withdraw",        icon: "file" },
    { label: "Total Expenses", path: "/finance/total-expenses",  icon: "file" },
    { label: "Salaries new",   path: "/finance/salaries",        icon: "brief" },
    { label: "Debtors",        path: "/finance/debtors",         icon: "user", dividerBefore: true },
  ],
  "/reports": [
    { label: "Conversion reports",    path: "/reports/conversation",       icon: "userCheck" },
    { label: "Attendance reports",    path: "/reports/attendance",       icon: "userCheck" },
    { label: "Teacher attendance reports", path: "/reports/teacher-attendance", icon: "calendar" },
    { label: "Leads reports",         path: "/reports/leads",            icon: "userCheck" },
    { label: "Students left the group", path: "/reports/students-left", icon: "trending" },
    {
      label: "Logs",
      path: "/reports/logs",
      children: [
        { label: "Workly Report", path: "/reports/logs/workly",   icon: "user" },
        { label: "Sent SMS log",  path: "/reports/logs/sms",      icon: "smartphone" },
        { label: "Call log",      path: "/reports/logs/call",     icon: "phone" },
        { label: "Logs",          path: "/reports/logs/log",      icon: "list" },
      ],
    },
  ],
  "/settings": [
    { label: "SMS settings",  path: "/settings/sms",  icon: "mail" },
    { label: "VoIP settings", path: "/settings/voip", icon: "phone" },
    { label: "Grade",         path: "/settings/grade", icon: "star" },
    {
      label: "CEO",
      path: "/settings/ceo",
      children: [
        { label: "General settings", path: "/settings/ceo/general", icon: "settings" },
        { label: "Staff",            path: "/settings/ceo/staff",   icon: "users" },
        { label: "Billing",          path: "/settings/ceo/billing", icon: "brief" },
        { label: "Roadmap",          path: "/settings/ceo/roadmap", icon: "map" },
      ],
    },
    {
      label: "Office",
      path: "/settings/office",
      children: [
        { label: "Courses",             path: "/settings/office/courses",             icon: "diamond" },
        { label: "Rooms",               path: "/settings/office/rooms",               icon: "grid" },
        { label: "Holidays",            path: "/settings/office/holidays",            icon: "calendar" },
        { label: "Archive",             path: "/settings/office/archive",             icon: "archive" },
        { label: "Students left group", path: "/settings/office/students-left-group", icon: "userMinus" },
      ],
    },
    {
      label: "Forms",
      path: "/settings/forms",
      children: [
        { label: "Forms", path: "/settings/forms/list", icon: "layers" },
      ],
    },
    {
      label: "Blog",
      path: "/settings/blog",
      children: [
        { label: "What's new", path: "/settings/blog/whats-new", icon: "rss" },
      ],
    },
    {
      label: "Tags",
      path: "/settings/tags",
      children: [
        { label: "Tags", path: "/settings/tags/list", icon: "tag" },
      ],
    },
  ],
};

// ─── NAV ITEMS ────────────────────────────────────────────────────────────────

export const NAV_ITEMS: NavEntry[] = [
  { label: "Dashboard",                  path: "/dashboard",                  icon: <FiHome size={24} strokeWidth={1.5} /> },
  { label: "Leads",                      path: "/leads",                      icon: <FiDownload size={24} strokeWidth={1.5} /> },
  { label: "Teachers",                   path: "/teachers",                   icon: <FiUsers size={24} strokeWidth={1.5} /> },
  { label: "Groups",                     path: "/groups",                     icon: <FiLayers size={24} strokeWidth={1.5} /> },
  { label: "Students",                   path: "/students",                   icon: <PiStudentDuotone size={24} /> },
  { label: "Reminders",                  path: "/reminders",                  icon: <FiClock size={24} strokeWidth={1.5} /> },
  { label: "Rating",                     path: "/rating",                     icon: <IoTrophyOutline size={24} /> },
  { label: "Finance",                    path: "/finance",                    icon: <AiOutlineDollar size={24} /> },
  { label: "Reports",                    path: "/reports",                    icon: <AiOutlinePieChart size={24} /> },
  { label: "Settings",                   path: "/settings",                   icon: <IoMdSettings size={24} /> },
];

// Qaysi bo'limni qaysi rollar ko'radi (ko'rsatilmagan bo'limlar hammaga ochiq)
export const NAV_ROLES: Record<string, Role[]> = {
  "/leads": ["ceo", "admin", "manager"],
  "/rating": ["ceo", "admin", "manager", "teacher"],
  "/finance": ["ceo", "admin", "manager", "accountant"],
  "/reports": ["ceo", "admin", "manager"],
  "/settings": ["ceo", "admin", "manager"],
};
