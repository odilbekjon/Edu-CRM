import { useCallback, useEffect, useRef, useState } from "react";
import { Box } from "@mui/material";
import { Outlet, useLocation } from "react-router-dom";
import { Header } from "../Header/Header";
import { Sidebar } from "../Sidebar/Sidebar";
import { HEADER_HEIGHT, SIDEBAR_WIDTH, SUBMENU_WIDTH, useActiveSubmenu, useShellViewport } from "../shell";
import { RouteErrorBoundary } from "./RouteErrorBoundary";

/**
 * Asosiy qobiq (header + sidebar). Router'da bir marta o'rnatiladi, sahifalar <Outlet /> ichida almashadi —
 * shuning uchun sidebar/header sahifa o'zgarganda qayta yuklanmaydi.
 *
 * Desktop (>= 1024px): sidebar chapda doim ko'rinadi, kontent unga qarab suriladi.
 * Telefon/planshet: sidebar — hamburger bilan ochiladigan drawer, kontent to'liq kenglikda.
 */
export const Layout = () => {
  const { pathname } = useLocation();
  const { isDesktop, isWide } = useShellViewport();
  const submenu = useActiveSubmenu();
  const mainRef = useRef<HTMLElement>(null);
  const [navOpen, setNavOpen] = useState(false);

  const openNav = useCallback(() => setNavOpen(true), []);
  const closeNav = useCallback(() => setNavOpen(false), []);

  // Sahifa almashganda (yoki ekran desktop kengligiga o'tganda) mobil menyu yopiladi — keyin qayta torayganda o'zi ochilib qolmasin
  useEffect(() => {
    setNavOpen(false);
  }, [pathname, isDesktop]);

  // Scroll konteyneri (main) sahifalar almashganda saqlanib qoladi — yangi sahifa tepadan boshlansin
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  // Submenyu kontentni faqat keng desktopda suradi; torroq ekranda uning ustidan chiqadi
  const contentLeft = isDesktop ? SIDEBAR_WIDTH + (isWide && submenu ? SUBMENU_WIDTH : 0) : 0;

  return (
    <Box className="app-shell" sx={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>
      <a
        className="skip-link"
        href="#main-content"
        onClick={(e) => {
          e.preventDefault();
          mainRef.current?.focus();
        }}
      >
        Skip to content
      </a>

      <Header onMenuClick={isDesktop ? undefined : openNav} menuOpen={navOpen && !isDesktop} />
      <Sidebar mobileOpen={navOpen && !isDesktop} onMobileClose={closeNav} />

      <Box
        component="main"
        id="main-content"
        ref={mainRef}
        tabIndex={-1}
        sx={{
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          marginTop: `${HEADER_HEIGHT}px`,
          marginLeft: `${contentLeft}px`,
          overflowY: "auto",
          overflowX: "auto",
          scrollbarGutter: "stable",
          outline: "none",
          transition: "margin-left 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
          backgroundColor: "var(--bg)",
        }}
      >
        <RouteErrorBoundary resetKey={pathname}>
          <div key={pathname} className="page-in">
            <Outlet />
          </div>
        </RouteErrorBoundary>
      </Box>
    </Box>
  );
};
