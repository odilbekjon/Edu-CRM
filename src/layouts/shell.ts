import { useMemo } from "react";
import { useMediaQuery } from "@mui/material";
import { useAuth } from "../Context/AuthContext";
import { useSidebar } from "../Context/SidebarContext";
import { NAV_ITEMS, NAV_ROLES, SUBMENUS, type NavEntry, type SubMenuItem } from "./Sidebar/navConfig";

/** Chap ustundagi asosiy ikonkalar paneli kengligi (px) */
export const SIDEBAR_WIDTH = 104;
/** Submenyu paneli kengligi (px) */
export const SUBMENU_WIDTH = 232;
export const HEADER_HEIGHT = 68;

/**
 * Qobiq breakpointlari (px):
 *  < 600      telefon: header ixcham, sidebar — chap tomondan chiqadigan drawer
 *  < 1024     planshet: sidebar — drawer (hamburger tugmasi bilan)
 *  >= 1024    desktop: sidebar doim ko'rinadi
 *  >= 1200    keng desktop: submenyu paneli kontentni suradi (torroq ekranda kontent ustidan chiqadi)
 */
export const MD_MIN = 900;
export const DESKTOP_MIN = 1024;
export const WIDE_MIN = 1200;

const QUERY_OPTIONS = { noSsr: true } as const;

export const useShellViewport = () => {
  const isPhone = useMediaQuery("(max-width:599.95px)", QUERY_OPTIONS);
  const isMd = useMediaQuery(`(min-width:${MD_MIN}px)`, QUERY_OPTIONS);
  const isDesktop = useMediaQuery(`(min-width:${DESKTOP_MIN}px)`, QUERY_OPTIONS);
  const isWide = useMediaQuery(`(min-width:${WIDE_MIN}px)`, QUERY_OPTIONS);
  return { isPhone, isMd, isDesktop, isWide };
};

/** Joriy foydalanuvchi roliga ko'ra ko'rinadigan asosiy menyu bandlari */
export const useVisibleNav = (): NavEntry[] => {
  const { user } = useAuth();
  const role = user?.role;
  return useMemo(
    () => NAV_ITEMS.filter((i) => !NAV_ROLES[i.path] || (!!role && NAV_ROLES[i.path].includes(role))),
    [role],
  );
};

/** Hozir ochiq turgan (va foydalanuvchiga ruxsat etilgan) submenyu bandlari, bo'lmasa null */
export const useActiveSubmenu = (): SubMenuItem[] | null => {
  const { openSubmenu } = useSidebar();
  const nav = useVisibleNav();
  if (!openSubmenu || !SUBMENUS[openSubmenu] || !nav.some((i) => i.path === openSubmenu)) return null;
  return SUBMENUS[openSubmenu];
};
