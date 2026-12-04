import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { Box, Collapse, Drawer, Tooltip, type SxProps, type Theme } from "@mui/material";
import { Link, useLocation } from "react-router-dom";
import { FiChevronDown, FiChevronRight } from "react-icons/fi";
import { MdClose } from "react-icons/md";

import { useSidebar } from "../../Context/SidebarContext";
import { useThemeMode } from "../../Context/ThemeModeContext";
import logo from "../../assets/logo.svg";
import logoWhite from "../../assets/logo_ya.png";
import {
  HEADER_HEIGHT, SIDEBAR_WIDTH, SUBMENU_WIDTH,
  useActiveSubmenu, useShellViewport, useVisibleNav,
} from "../shell";
import { ICON_MAP, SUBMENUS, type SubMenuItem } from "./navConfig";

const isPathActive = (pathname: string, path: string) => pathname === path || pathname.startsWith(path + "/");

const hiddenScrollbar = { scrollbarWidth: "none", "&::-webkit-scrollbar": { display: "none" } } as const;

// ─── SubMenuLeaf ──────────────────────────────────────────────────────────────

interface SubMenuLeafProps {
  item: SubMenuItem;
  depth?: number;
  onNavigate?: () => void;
}

const SubMenuLeaf = ({ item, depth = 0, onNavigate }: SubMenuLeafProps) => {
  const { pathname } = useLocation();
  const isActive = isPathActive(pathname, item.path);
  const iconNode = item.icon ? ICON_MAP[item.icon] : null;

  return (
    <Box
      component={Link}
      to={item.path}
      onClick={onNavigate}
      aria-current={isActive ? "page" : undefined}
      sx={{
        mx: 1.25,
        my: 0.25,
        pl: depth === 0 ? 1.5 : 2.5,
        pr: 1.5,
        py: 1,
        minHeight: 38,
        "@media (pointer: coarse)": { minHeight: 44 },
        fontSize: 13.5,
        cursor: "pointer",
        display: "flex",
        alignItems: "center",
        gap: 1.2,
        borderRadius: "10px",
        textDecoration: "none",
        color: isActive ? "var(--primary)" : "var(--text)",
        fontWeight: isActive ? 600 : 500,
        backgroundColor: isActive ? "var(--primary-tint)" : "transparent",
        transition: "background 0.12s, color 0.12s",
        "@media (hover: hover)": {
          "&:hover": { backgroundColor: isActive ? "var(--primary-tint)" : "var(--bg)", color: "var(--primary)" },
        },
      }}
    >
      {iconNode && (
        <Box sx={{ display: "flex", alignItems: "center", color: "inherit", flexShrink: 0 }}>
          {iconNode}
        </Box>
      )}
      {item.label}
    </Box>
  );
};

// ─── SubMenuGroup ─────────────────────────────────────────────────────────────

const SubMenuGroup = ({ item, onNavigate }: { item: SubMenuItem; onNavigate?: () => void }) => {
  const { pathname } = useLocation();
  const isChildActive = item.children?.some((c) => pathname.startsWith(c.path));
  const [open, setOpen] = useState(!!isChildActive);

  return (
    <Box>
      <Box
        component="button"
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((p) => !p)}
        sx={{
          boxSizing: "border-box",
          width: "100%",
          minHeight: 40,
          px: 2.5,
          pt: 1.6,
          pb: 0.8,
          border: 0,
          background: "none",
          font: "inherit",
          fontSize: 11.5,
          fontWeight: 700,
          letterSpacing: ".06em",
          textAlign: "left",
          textTransform: "uppercase",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          color: "var(--muted)",
          userSelect: "none",
          "&:hover": { color: "var(--ink)" },
        }}
      >
        <span>{item.label}</span>
        {open ? <FiChevronDown size={14} /> : <FiChevronRight size={14} />}
      </Box>
      <Collapse in={open}>
        <Box>
          {item.children?.map((child) => (
            <SubMenuLeaf key={child.path} item={child} depth={1} onNavigate={onNavigate} />
          ))}
        </Box>
      </Collapse>
    </Box>
  );
};

// ─── SubMenuItems (desktop paneli ham, mobil accordion ham shuni ishlatadi) ───

const SubMenuItems = ({ items, onNavigate }: { items: SubMenuItem[]; onNavigate?: () => void }) => (
  <>
    {items.map((item) => {
      if (item.dividerBefore) {
        return (
          <Box key={item.path}>
            <Box sx={{ height: "1px", bgcolor: "var(--border)", mx: 2.5, my: 1 }} />
            <SubMenuLeaf item={item} onNavigate={onNavigate} />
          </Box>
        );
      }
      if (item.children?.length) {
        return <SubMenuGroup key={item.path} item={item} onNavigate={onNavigate} />;
      }
      return <SubMenuLeaf key={item.path} item={item} onNavigate={onNavigate} />;
    })}
  </>
);

// ─── SubMenuPanel (faqat desktop) ─────────────────────────────────────────────

interface SubMenuPanelProps {
  items: SubMenuItem[];
  /** true: panel kontentni surmaydi, uning ustidan chiqadi (tashqariga bosilsa / Esc bosilsa yopiladi) */
  overlay: boolean;
  onClose: () => void;
}

const SubMenuPanel = ({ items, overlay, onClose }: SubMenuPanelProps) => {
  const panelRef = useRef<HTMLElement>(null);

  // Kontentni suradigan (docked) rejimda tashqariga bosib yopmaymiz: yopilganda kontent 0.25s siljiydi va
  // bosilgan tugma qo'ldan chiqib ketib, "klik" yo'qolar edi. Yopish — ikonka qatoridagi bandni qayta bosish bilan.
  useEffect(() => {
    if (!overlay) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (panelRef.current?.contains(target) || document.getElementById("main-sidebar")?.contains(target)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [overlay, onClose]);

  return (
    <Box
      component="nav"
      aria-label="Section menu"
      className="shell-submenu"
      ref={panelRef}
      sx={{
        position: "fixed",
        top: HEADER_HEIGHT,
        bottom: 0,
        left: SIDEBAR_WIDTH,
        width: SUBMENU_WIDTH,
        backgroundColor: "var(--surface)",
        borderRight: "1px solid var(--border)",
        boxShadow: overlay ? "var(--shadow-md)" : "var(--shadow-sm)",
        zIndex: 10,
        overflowY: "auto",
        overscrollBehavior: "contain",
        ...hiddenScrollbar,
      }}
    >
      <Box sx={{ pt: 1, pb: 2 }}>
        <SubMenuItems items={items} onNavigate={overlay ? onClose : undefined} />
      </Box>
    </Box>
  );
};

// ─── NavItem ──────────────────────────────────────────────────────────────────

interface NavItemProps {
  label: string;
  path: string;
  icon: React.ReactNode;
  active: boolean;
  hasSubmenu: boolean;
  submenuOpen: boolean;
  /** boshqa biror submenu ochiqmi? */
  anySubmenuOpen: boolean;
  /** rail: ikonka tepada, yozuv pastda (desktop); row: bir qatorda (mobil drawer) */
  layout: "rail" | "row";
  onClick: () => void;
}

const NavItem = ({
  label,
  path,
  icon,
  active,
  hasSubmenu,
  submenuOpen,
  anySubmenuOpen,
  layout,
  onClick,
}: NavItemProps) => {
  // - Submenu ochiq bo'lsa → shu item highlight
  // - Submenu yopiq bo'lsa → active path highlight
  // - Boshqa biror submenu ochiq bo'lsa → bu item highlight EMAS (active bo'lsa ham)
  const isHighlighted = submenuOpen || (active && !anySubmenuOpen);
  const row = layout === "row";

  const sx: SxProps<Theme> = {
    boxSizing: "border-box",
    width: "calc(100% - 20px)",
    display: "flex",
    flexDirection: row ? "row" : "column",
    alignItems: "center",
    justifyContent: row ? "flex-start" : "center",
    gap: row ? 1.75 : 0,
    minHeight: row ? 48 : undefined,
    py: 1.1,
    px: row ? 1.75 : 0.5,
    mx: 1.25,
    my: 0.4,
    border: 0,
    font: "inherit",
    textAlign: row ? "left" : "center",
    textDecoration: "none",
    cursor: "pointer",
    borderRadius: "12px",
    backgroundColor: isHighlighted ? "var(--primary-tint)" : "transparent",
    transition: "background-color 0.15s",
    "@media (hover: hover)": {
      "&:hover": {
        backgroundColor: isHighlighted ? "var(--primary-tint)" : "var(--bg)",
        "& .nav-icon": { color: "var(--primary)" },
        "& .nav-label": { color: "var(--primary)" },
      },
    },
  };

  const content = (
    <>
      <Box
        className="nav-icon"
        sx={{
          color: isHighlighted ? "var(--primary)" : "var(--muted)",
          display: "flex",
          alignItems: "center",
          mb: row ? 0 : 0.4,
          flexShrink: 0,
          transition: "color 0.15s",
        }}
      >
        {icon}
      </Box>
      <span
        className="nav-label"
        style={{
          fontSize: row ? 14.5 : 10.5,
          fontWeight: isHighlighted ? 600 : 500,
          color: isHighlighted ? "var(--primary)" : "var(--muted)",
          lineHeight: 1.2,
          textAlign: row ? "left" : "center",
          whiteSpace: "normal",
          hyphens: "auto",
          wordBreak: "normal",
          overflowWrap: "break-word",
          maxWidth: row ? undefined : 92,
          flex: row ? 1 : undefined,
          minWidth: 0,
          transition: "color 0.15s",
        }}
      >
        {label}
      </span>
      {row && hasSubmenu && (
        <FiChevronDown
          size={16}
          color="var(--muted)"
          style={{ flexShrink: 0, transform: submenuOpen ? "rotate(180deg)" : "none", transition: "transform 0.2s" }}
        />
      )}
    </>
  );

  const node = hasSubmenu ? (
    <Box component="button" type="button" aria-expanded={submenuOpen} onClick={onClick} sx={sx}>
      {content}
    </Box>
  ) : (
    <Box component={Link} to={path} aria-current={active ? "page" : undefined} onClick={onClick} sx={sx}>
      {content}
    </Box>
  );

  // Mobil drawerda yozuv to'liq ko'rinadi — tooltip kerak emas
  if (row) return node;
  return (
    <Tooltip title={label} placement="right" arrow>
      {node}
    </Tooltip>
  );
};

// ─── Sidebar ──────────────────────────────────────────────────────────────────

interface SidebarProps {
  /** Mobil/planshetda drawer ochiqmi (desktopda e'tiborga olinmaydi) */
  mobileOpen: boolean;
  onMobileClose: () => void;
}

export const Sidebar = ({ mobileOpen, onMobileClose }: SidebarProps) => {
  const { pathname } = useLocation();
  const { openSubmenu, toggleSubmenu, setOpenSubmenu } = useSidebar();
  const { mode } = useThemeMode();
  const { isDesktop, isWide } = useShellViewport();
  const navItems = useVisibleNav();
  const activeSubmenu = useActiveSubmenu();

  const closeSubmenu = useCallback(() => setOpenSubmenu(null), [setOpenSubmenu]);
  // 1024–1199px: submenyu kontent ustidan chiqadi, shuning uchun sahifa ochilganda/almashganda yopib turamiz
  const overlay = isDesktop && !isWide;
  useEffect(() => {
    if (overlay) closeSubmenu();
  }, [overlay, pathname, closeSubmenu]);

  const handleNavClick = (path: string) => {
    if (SUBMENUS[path]) {
      toggleSubmenu(path);
    } else {
      setOpenSubmenu(null);
      onMobileClose();
    }
  };

  const renderNav = (layout: "rail" | "row") =>
    navItems.map((item) => {
      const hasSubmenu = !!SUBMENUS[item.path];
      const submenuOpen = openSubmenu === item.path;
      // "/finance".startsWith("/finance/") → false, "/finance/all-payments".startsWith("/finance/") → true
      // Ichki sahifalar ham (masalan, /students/12) o'z bo'limini active qiladi
      const isActive = isPathActive(pathname, item.path);

      return (
        <Fragment key={item.path}>
          <NavItem
            {...item}
            active={isActive}
            hasSubmenu={hasSubmenu}
            submenuOpen={submenuOpen}
            anySubmenuOpen={!!openSubmenu}
            layout={layout}
            onClick={() => handleNavClick(item.path)}
          />
          {layout === "row" && hasSubmenu && (
            <Collapse in={submenuOpen} unmountOnExit>
              <Box sx={{ pb: 0.5 }}>
                <SubMenuItems items={SUBMENUS[item.path]} onNavigate={onMobileClose} />
              </Box>
            </Collapse>
          )}
        </Fragment>
      );
    });

  if (isDesktop) {
    return (
      <>
        <Box
          component="nav"
          id="main-sidebar"
          aria-label="Main navigation"
          sx={{
            width: SIDEBAR_WIDTH,
            position: "fixed",
            top: HEADER_HEIGHT,
            bottom: 0,
            left: 0,
            overflowY: "auto",
            overflowX: "hidden",
            overscrollBehavior: "contain",
            zIndex: 11,
            borderRight: "1px solid var(--border)",
            backgroundColor: "var(--surface)",
            boxSizing: "border-box",
            ...hiddenScrollbar,
          }}
        >
          <Box sx={{ pt: 1, pb: 4 }}>{renderNav("rail")}</Box>
        </Box>

        {activeSubmenu && <SubMenuPanel items={activeSubmenu} overlay={overlay} onClose={closeSubmenu} />}
      </>
    );
  }

  // Telefon / planshet: chap tomondan chiqadigan drawer (Esc, fonga bosish, fokus tuzog'i va scroll-lock — MUI Modal'dan)
  return (
    <Drawer
      open={mobileOpen}
      onClose={onMobileClose}
      PaperProps={{
        sx: {
          width: "min(320px, calc(100vw - 48px))",
          maxWidth: "100%",
          backgroundColor: "var(--surface)",
          backgroundImage: "none",
          borderRight: "1px solid var(--border)",
        },
      }}
    >
      <Box component="nav" id="main-sidebar" aria-label="Main navigation" sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
        <Box
          sx={{
            height: HEADER_HEIGHT,
            flexShrink: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            pl: 2.5,
            pr: 1.5,
            borderBottom: "1px solid var(--border)",
          }}
        >
          <Link to="/dashboard" onClick={onMobileClose} style={{ display: "flex", alignItems: "center" }}>
            <img
              src={mode === "dark" ? logoWhite : logo}
              alt="Young Adults CRM"
              style={{ width: 108, height: "auto", maxHeight: 38, objectFit: "contain", display: "block" }}
            />
          </Link>
          <button type="button" className="shell-iconbtn" style={{ border: 0, background: "none" }} aria-label="Close menu" onClick={onMobileClose}>
            <MdClose size={22} />
          </button>
        </Box>

        <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", py: 1, pb: 3 }}>
          {renderNav("row")}
        </Box>
      </Box>
    </Drawer>
  );
};
