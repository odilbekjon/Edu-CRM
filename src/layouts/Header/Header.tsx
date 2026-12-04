// src/layouts/Header/Header.tsx

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Avatar, Badge, Box, Divider, Menu, MenuItem } from "@mui/material";
import { Link, useNavigate } from "react-router-dom";
import { useBranch } from "../../Context/BranchContext";
import { useData } from "../../Context/DataContext";
import { useAuth } from "../../Context/AuthContext";
import { useToast } from "../../Context/ToastContext";
import { RightDrawer } from "../../components/RightDrawer";
import { HEADER_HEIGHT, SIDEBAR_WIDTH, useShellViewport } from "../shell";
import { notificationsApi, type ApiNotification } from "../../api";

import {
  MdSearch, MdClose, MdMenu, MdFullscreen, MdFullscreenExit,
  MdHelpOutline, MdNotificationsNone,
  MdKeyboardArrowDown, MdAdd, MdCalendarToday, MdLogout, MdPersonOutline, MdSettings, MdDarkMode, MdLightMode,
} from "react-icons/md";

import logo from "../../assets/logo.svg";
import logoWhite from "../../assets/logo_ya.png";
import { useThemeMode } from "../../Context/ThemeModeContext";
import { LANGS, useI18n } from "../../i18n";
import { LangMenu } from "../../components/PreferenceToggles";

const PAYMENT_METHODS = ["Cash", "Card", "Bank account", "Payme", "Click", "Uzum", "Humo"];

/** Mahalliy sana (YYYY-MM-DD). toISOString() UTC'da bo'lgani uchun O'zbekistonda 00:00–05:00 oralig'ida kechagi sanani berardi */
const localToday = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/* ══════════════════════════════════════════
   Form building blocks (drawerlar uchun)
══════════════════════════════════════════ */
const Field = ({ label, children }: { label: string; children: (id: string) => ReactNode }) => {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="shell-label">{label}</label>
      {children(id)}
    </div>
  );
};

const fieldsetReset: CSSProperties = { border: 0, padding: 0, margin: 0, minWidth: 0 };

/* ══════════════════════════════════════════
   Add Student Drawer
══════════════════════════════════════════ */
const AddStudentDrawer = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const { groups, createStudent } = useData();
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState<"Male" | "Female" | "">("");
  const [comment, setComment] = useState("");
  const [showGroupField, setShowGroupField] = useState(false);
  const [showPasswordField, setShowPasswordField] = useState(false);
  const [group, setGroup] = useState("");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);

  const phoneOk = phone.replace(/\D/g, "").length === 9;
  const canSubmit = name.trim().length >= 2 && phoneOk && !saving;

  const handleClose = () => {
    setPhone(""); setName(""); setDob(""); setGender("");
    setComment(""); setGroup(""); setPassword("");
    setShowGroupField(false); setShowPasswordField(false);
    onClose();
  };

  const handleSubmit = async () => {
    setSaving(true);
    const ok = await createStudent({
      name, phone, dob, gender, comment, password,
      groupId: group ? Number(group) : undefined,
    });
    setSaving(false);
    if (ok) handleClose();
  };

  return (
    <RightDrawer open={open} onClose={handleClose} title="Add new student">
      <form
        noValidate
        onSubmit={(e) => { e.preventDefault(); if (canSubmit) void handleSubmit(); }}
        style={{ display: "flex", flexDirection: "column", gap: 18 }}
      >
        <Field label="Phone">
          {(id) => (
            <>
              <div style={{ display: "flex", gap: 8 }}>
                <div
                  className="shell-input"
                  aria-hidden
                  style={{
                    width: 72, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center",
                    color: "var(--muted)", fontWeight: 600, background: "var(--bg)",
                  }}
                >
                  +998
                </div>
                <input
                  id={id}
                  className="shell-input"
                  style={{ flex: 1, minWidth: 0 }}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="90 123 45 67"
                  type="tel"
                  autoComplete="tel-national"
                  maxLength={13}
                />
              </div>
              {phone && !phoneOk && <div style={{ color: "var(--muted)", fontSize: 12, marginTop: 4 }}>9 ta raqam kiriting</div>}
            </>
          )}
        </Field>

        <Field label="Name">
          {(id) => <input id={id} className="shell-input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />}
        </Field>

        <Field label="Date of birth">
          {(id) => (
            <div style={{ position: "relative" }}>
              <MdCalendarToday size={14} style={{
                position: "absolute", left: 12, top: "50%",
                transform: "translateY(-50%)", color: "var(--muted)", pointerEvents: "none",
              }} />
              <input
                id={id}
                type="date"
                className="shell-input"
                style={{ paddingLeft: 34 }}
                value={dob}
                onChange={(e) => setDob(e.target.value)}
              />
            </div>
          )}
        </Field>

        <fieldset style={fieldsetReset}>
          <legend className="shell-label">Gender</legend>
          <div style={{ display: "flex", gap: 24 }}>
            {(["Male", "Female"] as const).map((g) => (
              <label key={g} className="shell-radio">
                <input
                  type="radio"
                  name="add-student-gender"
                  checked={gender === g}
                  onChange={() => setGender(g)}
                />
                {g}
              </label>
            ))}
          </div>
        </fieldset>

        <Field label="Comment">
          {(id) => (
            <textarea
              id={id}
              className="shell-input"
              style={{ minHeight: 90, resize: "vertical" }}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          )}
        </Field>

        <div>
          <button type="button" className="shell-link-btn" aria-expanded={showGroupField} onClick={() => setShowGroupField((p) => !p)}>
            + Add to the group
          </button>
          {showGroupField && (
            <select
              className="shell-input"
              aria-label="Group"
              style={{ marginTop: 8 }}
              value={group}
              onChange={(e) => setGroup(e.target.value)}
            >
              <option value="">Select group...</option>
              {groups.map((g) => (
                <option key={g.id} value={String(g.id)}>{g.name} — {g.schedule}</option>
              ))}
            </select>
          )}
        </div>

        <div>
          <button type="button" className="shell-link-btn" aria-expanded={showPasswordField} onClick={() => setShowPasswordField((p) => !p)}>
            + Set password
          </button>
          {showPasswordField && (
            <input
              type="password"
              className="shell-input"
              aria-label="Password"
              style={{ marginTop: 8 }}
              placeholder="Password (min 6)"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </div>

        <div style={{ marginTop: 4 }}>
          <button type="submit" disabled={!canSubmit} className="shell-submit">
            {saving ? "Saving..." : "Submit"}
          </button>
        </div>
      </form>
    </RightDrawer>
  );
};

/* ══════════════════════════════════════════
   Add Payment Drawer
══════════════════════════════════════════ */
const AddPaymentDrawer = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const { apiStudents, addPayment } = useData();
  const [method, setMethod] = useState("Cash");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(localToday);
  const [comment, setComment] = useState("");
  const [studentId, setStudentId] = useState("");
  const [saving, setSaving] = useState(false);

  const student = apiStudents.find((s) => String(s.id) === studentId);
  const canSubmit = !!student && Number(amount) > 0 && !saving;

  const handleClose = () => {
    setMethod("Cash"); setAmount(""); setComment("");
    setStudentId(""); setDate(localToday());
    onClose();
  };

  const handleSubmit = async () => {
    if (!student) return;
    setSaving(true);
    const ok = await addPayment({ studentId: student.id, amount: Number(amount), method, date, comment: comment || undefined });
    setSaving(false);
    if (ok) handleClose();
  };

  return (
    <RightDrawer open={open} onClose={handleClose} title="Add payment" width={440}>
      <form
        noValidate
        onSubmit={(e) => { e.preventDefault(); if (canSubmit) void handleSubmit(); }}
        style={{ display: "flex", flexDirection: "column", gap: 20 }}
      >
        <Field label="Student">
          {(id) => (
            <select id={id} value={studentId} onChange={(e) => setStudentId(e.target.value)} className="shell-input">
              <option value="">Select student</option>
              {apiStudents.map((s) => (
                <option key={s.id} value={s.id}>{s.fullName}</option>
              ))}
            </select>
          )}
        </Field>

        {student && (
          <div className="shell-badge" data-negative={student.balance < 0 || undefined}>
            Balance: {student.balance.toLocaleString("ru-RU")} UZS
          </div>
        )}

        <fieldset style={fieldsetReset}>
          <legend className="shell-label">Method pay</legend>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 24px" }}>
            {PAYMENT_METHODS.map((m) => (
              <label key={m} className="shell-radio">
                <input
                  type="radio"
                  name="pay-method"
                  checked={method === m}
                  onChange={() => setMethod(m)}
                />
                {m}
              </label>
            ))}
          </div>
        </fieldset>

        <Field label="Amount (UZS)">
          {(id) => (
            <input
              id={id}
              className="shell-input"
              type="number"
              inputMode="numeric"
              min={0}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
            />
          )}
        </Field>

        <Field label="Date">
          {(id) => <input id={id} type="date" className="shell-input" value={date} onChange={(e) => setDate(e.target.value)} />}
        </Field>

        <Field label="Comment">
          {(id) => (
            <textarea
              id={id}
              className="shell-input"
              style={{ minHeight: 80, resize: "vertical" }}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          )}
        </Field>

        <div>
          <button type="submit" disabled={!canSubmit} className="shell-submit">
            {saving ? "Saving..." : "Submit"}
          </button>
        </div>
      </form>
    </RightDrawer>
  );
};

/* ══════════════════════════════════════════
   Small building blocks
══════════════════════════════════════════ */
const IconBtn = ({ children, onClick, active, title, expanded, popup }: {
  children: ReactNode;
  onClick?: () => void;
  active?: boolean;
  title: string;
  expanded?: boolean;
  popup?: "menu" | "dialog" | "listbox";
}) => (
  <button
    type="button"
    className="shell-iconbtn"
    title={title}
    aria-label={title}
    aria-expanded={expanded}
    aria-haspopup={popup}
    data-active={active || undefined}
    onClick={onClick}
  >
    {children}
  </button>
);

/** Tashqariga bosilganda yoki Esc bosilganda yopish */
const useClickAway = (open: boolean, close: () => void) => {
  const ref = useRef<HTMLDivElement>(null);
  // `close` har renderda yangi funksiya bo'lishi mumkin — listener qayta-qayta ulanmasligi uchun ref orqali o'qiymiz
  const closeRef = useRef(close);
  useEffect(() => { closeRef.current = close; });
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) closeRef.current();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return ref;
};

/**
 * Ochiluvchi ro'yxat. `sheet` rejimida (telefon) u tugmaga emas, headerning o'ziga nisbatan joylashadi
 * va butun kenglikda ochiladi — shunda 360px ekranda chetga chiqib ketmaydi.
 */
const Dropdown = ({ sheet, style, role, children }: {
  sheet: boolean; style?: CSSProperties; role?: string; children: ReactNode;
}) => (
  <div className="shell-dropdown" data-sheet={sheet || undefined} role={role} style={sheet ? undefined : style}>
    {children}
  </div>
);

/** Dropdown'ni o'rab turuvchi element: sheet rejimida position:static (header — containing block) */
const anchorStyle = (sheet: boolean): CSSProperties => ({ position: sheet ? "static" : "relative", display: "flex", minWidth: 0 });

/* ─── Branch Dropdown ─── */
const BranchDropdown = ({ sheet }: { sheet: boolean }) => {
  const { branch, setBranch, options } = useBranch();
  const [open, setOpen] = useState(false);
  const ref = useClickAway(open, () => setOpen(false));
  const current = options.find((o) => o.value === branch);

  return (
    <div ref={ref} style={{ ...anchorStyle(sheet), maxWidth: sheet ? undefined : 240 }}>
      <button
        type="button"
        className="shell-branch"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((p) => !p)}
      >
        <span className="shell-branch__label">{current?.label ?? "Branch"}</span>
        <MdKeyboardArrowDown size={18} />
      </button>
      {open && (
        <Dropdown sheet={sheet} role="listbox" style={{ left: 0, minWidth: 220 }}>
          {options.map((opt) => (
            <button
              type="button"
              role="option"
              aria-selected={opt.value === branch}
              key={opt.value}
              className="shell-row"
              data-selected={opt.value === branch || undefined}
              onClick={() => { setBranch(opt.value); setOpen(false); }}
            >
              {opt.label}
            </button>
          ))}
        </Dropdown>
      )}
    </div>
  );
};

/* ─── Global Search (o'quvchi / o'qituvchi / guruh) ─── */
interface SearchResult { key: string; label: string; sub: string; to: string }

/**
 * `compact`: telefon/planshetda qidiruv bitta ikonka; bosilganda headerning butun kengligiga ochiladi.
 */
const SearchBar = ({ compact }: { compact: boolean }) => {
  const navigate = useNavigate();
  const { apiStudents, teachers, groups } = useData();
  const [q, setQ] = useState("");
  const [focused, setFocused] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const active = compact ? expanded : focused;
  const ref = useClickAway(active, () => { setFocused(false); setExpanded(false); });

  const results = useMemo<SearchResult[]>(() => {
    const t = q.trim().toLowerCase();
    if (t.length < 2) return [];
    const students = apiStudents
      .filter((s) => s.fullName.toLowerCase().includes(t) || s.phone.includes(t.replace(/\D/g, "") || "—"))
      .slice(0, 5)
      .map((s) => ({ key: `s${s.id}`, label: s.fullName, sub: "Student", to: `/students/${s.id}` }));
    const ts = teachers
      .filter((x) => x.fullName.toLowerCase().includes(t))
      .slice(0, 3)
      .map((x) => ({ key: `t${x.id}`, label: x.fullName, sub: "Teacher", to: `/teachers/${x.id}` }));
    const gs = groups
      .filter((g) => g.name.toLowerCase().includes(t))
      .slice(0, 3)
      .map((g) => ({ key: `g${g.id}`, label: g.name, sub: `Group · ${g.teacher}`, to: `/groups/${g.id}` }));
    return [...students, ...ts, ...gs];
  }, [q, apiStudents, teachers, groups]);

  const clear = () => { setQ(""); setFocused(false); setExpanded(false); };

  const input = (
    <input
      className="shell-search__input"
      type="text"
      inputMode="search"
      enterKeyHint="search"
      autoComplete="off"
      aria-label="Search"
      placeholder="Search students, teachers, groups..."
      value={q}
      onChange={(e) => { setQ(e.target.value); setFocused(true); }}
      onFocus={() => setFocused(true)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && results[0]) { navigate(results[0].to); clear(); }
      }}
      autoFocus={compact}
    />
  );

  const list = active && q.trim().length >= 2 && (
    <Dropdown sheet={compact} style={{ left: 0, right: 0 }}>
      {results.length === 0 ? (
        <div className="shell-empty">Hech narsa topilmadi</div>
      ) : (
        results.map((r) => (
          <Link key={r.key} to={r.to} className="shell-row shell-row--stack" onClick={clear}>
            <span className="shell-row__title">{r.label}</span>
            <span className="shell-row__sub">{r.sub}</span>
          </Link>
        ))
      )}
    </Dropdown>
  );

  if (compact && !expanded) {
    return (
      <IconBtn title="Search" onClick={() => setExpanded(true)}>
        <MdSearch size={20} />
      </IconBtn>
    );
  }

  if (compact) {
    return (
      <div ref={ref} role="search" className="shell-search-overlay">
        <MdSearch size={20} color="var(--muted)" style={{ flexShrink: 0 }} />
        {input}
        <button
          type="button"
          className="shell-iconbtn"
          style={{ border: 0, background: "none" }}
          aria-label="Close search"
          onClick={clear}
        >
          <MdClose size={20} />
        </button>
        {list}
      </div>
    );
  }

  return (
    <div ref={ref} role="search" style={{ position: "relative", flex: 1, maxWidth: 520, minWidth: 0 }}>
      <div className="shell-search">
        <MdSearch size={18} color="var(--muted)" style={{ flexShrink: 0 }} />
        {input}
      </div>
      {list}
    </div>
  );
};

/* ─── Notifications (backenddan) ─── */
const NotificationBtn = ({ sheet }: { sheet: boolean }) => {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<ApiNotification[]>([]);
  const ref = useClickAway(open, () => setOpen(false));

  useEffect(() => {
    let alive = true;
    notificationsApi.list().then((n) => alive && setItems(n)).catch(() => {});
    return () => { alive = false; };
  }, []);

  const unread = items.filter((n) => !n.read).length;
  const toggle = () => {
    setOpen((p) => !p);
    if (!open && unread > 0) {
      notificationsApi.readAll().then(() => setItems((l) => l.map((n) => ({ ...n, read: true })))).catch(() => {});
    }
  };

  return (
    <div ref={ref} style={anchorStyle(sheet)}>
      <IconBtn onClick={toggle} title="Notifications" active={open} expanded={open} popup="dialog">
        <Badge color="error" variant="dot" invisible={unread === 0} overlap="circular">
          <MdNotificationsNone size={20} />
        </Badge>
      </IconBtn>
      {open && (
        <Dropdown sheet={sheet} style={{ right: 0, width: "min(320px, calc(100vw - 16px))" }}>
          <div style={{ padding: "14px 16px", fontSize: 14, fontWeight: 700, color: "var(--ink)", borderBottom: "1px solid var(--border)" }}>
            Notifications
          </div>
          {items.length === 0 ? (
            <div className="shell-empty" style={{ padding: "18px 16px" }}>Yangi xabarlar yo'q</div>
          ) : (
            items.slice(0, 6).map((n) => (
              <div key={n.id} style={{ padding: "10px 16px", borderBottom: "1px solid var(--bg)" }}>
                <div style={{ fontSize: 13, color: "var(--ink)", marginBottom: 2, overflowWrap: "anywhere" }}>{n.text}</div>
                <div style={{ fontSize: 11, color: "var(--muted)" }}>{new Date(n.createdAt).toLocaleString("uz-UZ")}</div>
              </div>
            ))
          )}
          <Link
            to="/notifications"
            onClick={() => setOpen(false)}
            style={{ display: "block", padding: "12px 16px", textAlign: "center", fontSize: 13, color: "var(--primary)", fontWeight: 600, textDecoration: "none" }}
          >
            View all
          </Link>
        </Dropdown>
      )}
    </div>
  );
};

/* ─── Quick Add (➕) ─── */
const QuickAddBtn = ({ sheet, onAddStudent, onAddPayment }: {
  sheet: boolean; onAddStudent: () => void; onAddPayment: () => void;
}) => {
  const [open, setOpen] = useState(false);
  const ref = useClickAway(open, () => setOpen(false));

  const items = [
    { label: "Add student", emoji: "🎓", action: onAddStudent },
    { label: "Add payment", emoji: "💳", action: onAddPayment },
  ];

  return (
    <div ref={ref} style={anchorStyle(sheet)}>
      <button
        type="button"
        className="shell-addbtn"
        title="Quick add"
        aria-label="Quick add"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((p) => !p)}
      >
        <MdAdd size={22} />
      </button>
      {open && (
        <Dropdown sheet={sheet} style={{ left: 0, minWidth: 190 }}>
          {items.map((item) => (
            <button
              type="button"
              key={item.label}
              className="shell-row"
              style={{ fontWeight: 500 }}
              onClick={() => { setOpen(false); item.action(); }}
            >
              <span aria-hidden style={{ fontSize: 16 }}>{item.emoji}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </Dropdown>
      )}
    </div>
  );
};

/* ══════════════════════════════════════════
   Main Header
══════════════════════════════════════════ */
interface HeaderProps {
  /** Berilsa (desktopdan kichik ekranlarda) hamburger tugmasi chiqadi */
  onMenuClick?: () => void;
  menuOpen?: boolean;
}

export const Header = ({ onMenuClick, menuOpen = false }: HeaderProps) => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const { mode, toggle: toggleMode } = useThemeMode();
  const { lang, setLang } = useI18n();
  const { isPhone, isMd, isDesktop, isWide } = useShellViewport();
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [userMenuAnchor, setUserMenuAnchor] = useState<null | HTMLElement>(null);
  const [addStudentOpen, setAddStudentOpen] = useState(false);
  const [addPaymentOpen, setAddPaymentOpen] = useState(false);

  // Escape bosilganda fullscreen holatini sinxronlash
  useEffect(() => {
    const h = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    else document.exitFullscreen().catch(() => {});
  };

  const canManage = !!user && ["ceo", "admin", "manager"].includes(user.role);
  const canPay = !!user && ["ceo", "admin", "manager", "accountant"].includes(user.role);
  const initial = (user?.fullName ?? "?").charAt(0).toUpperCase();
  const logoSrc = mode === "dark" ? logoWhite : logo;
  const closeUserMenu = () => setUserMenuAnchor(null);

  const quickAdd = (canManage || canPay) && (
    <QuickAddBtn
      sheet={isPhone}
      onAddStudent={() => (canManage ? setAddStudentOpen(true) : toast("Sizda bu amal uchun ruxsat yo'q", "warning"))}
      onAddPayment={() => (canPay ? setAddPaymentOpen(true) : toast("Sizda bu amal uchun ruxsat yo'q", "warning"))}
    />
  );

  const themeBtn = (
    <IconBtn onClick={toggleMode} title={mode === "dark" ? "Light mode" : "Dark mode"}>
      {mode === "dark" ? <MdLightMode size={20} /> : <MdDarkMode size={20} />}
    </IconBtn>
  );

  return (
    <>
      <Box
        component="header"
        sx={{
          position: "fixed", top: 0, left: 0, right: 0,
          height: HEADER_HEIGHT, zIndex: 100,
          backgroundColor: "var(--header-bg)", backdropFilter: "saturate(180%) blur(12px)",
          borderBottom: "1px solid var(--border)",
          display: "flex", alignItems: "center",
        }}
      >
        {isDesktop ? (
          <Box sx={{
            width: SIDEBAR_WIDTH, flexShrink: 0,
            display: "flex", alignItems: "center", justifyContent: "center",
            height: "100%", px: 1.5,
          }}>
            <Link to="/dashboard" style={{ display: "flex", alignItems: "center" }}>
              <img
                src={logoSrc} alt="logo"
                style={{ width: SIDEBAR_WIDTH - 28, height: "auto", maxHeight: 38, objectFit: "contain", display: "block" }}
              />
            </Link>
          </Box>
        ) : (
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexShrink: 0, pl: 1, pr: isMd ? 1 : 0.5 }}>
            {onMenuClick && (
              <button
                type="button"
                className="shell-iconbtn"
                aria-label="Open menu"
                aria-expanded={menuOpen}
                aria-controls="main-sidebar"
                onClick={onMenuClick}
              >
                <MdMenu size={22} />
              </button>
            )}
            {isMd && (
              <Link to="/dashboard" style={{ display: "flex", alignItems: "center" }}>
                <img
                  src={logoSrc} alt="logo"
                  style={{ width: 84, height: "auto", maxHeight: 34, objectFit: "contain", display: "block" }}
                />
              </Link>
            )}
          </Box>
        )}

        <Box sx={{
          flex: 1, minWidth: 0, height: "100%",
          display: "flex", alignItems: "center",
          gap: isPhone ? 0.5 : isDesktop ? 1.5 : 1,
          pl: isDesktop ? 1 : 0,
          pr: isPhone ? 1 : isDesktop ? 3 : 1.5,
        }}>
          <BranchDropdown sheet={isPhone} />
          {!isPhone && quickAdd}
          {!isPhone && <SearchBar compact={!isDesktop} />}
          <Box sx={{ flex: 1, minWidth: 0 }} />

          {isPhone && <SearchBar compact />}
          {isPhone && quickAdd}

          {isWide && (
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              {typeof document !== "undefined" && document.fullscreenEnabled && (
                <IconBtn onClick={toggleFullscreen} title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}>
                  {isFullscreen ? <MdFullscreenExit size={20} /> : <MdFullscreen size={20} />}
                </IconBtn>
              )}
              <IconBtn title="Help"><MdHelpOutline size={20} /></IconBtn>
            </Box>
          )}
          {!isPhone && <LangMenu />}
          {!isPhone && themeBtn}
          <NotificationBtn sheet={isPhone} />

          {!isPhone && <Divider orientation="vertical" flexItem sx={{ my: 2.2 }} />}

          <button
            type="button"
            className="shell-user"
            data-compact={!isMd || undefined}
            aria-label={isMd ? undefined : "Account menu"}
            aria-haspopup="menu"
            aria-expanded={Boolean(userMenuAnchor)}
            onClick={(e) => setUserMenuAnchor(e.currentTarget)}
          >
            {isMd && (
              <span className="shell-user__text">
                <span className="shell-user__name">{user?.fullName}</span>
                <span className="shell-user__role">{user?.role}</span>
              </span>
            )}
            <Avatar sx={{ width: 36, height: 36, bgcolor: "var(--primary)", color: "#fff", fontSize: 14, fontWeight: 700 }}>
              {initial}
            </Avatar>
          </button>

          <Menu
            anchorEl={userMenuAnchor}
            open={Boolean(userMenuAnchor)}
            onClose={closeUserMenu}
            transformOrigin={{ horizontal: "right", vertical: "top" }}
            anchorOrigin={{ horizontal: "right", vertical: "bottom" }}
            slotProps={{ paper: { sx: { mt: 1, minWidth: 200, maxWidth: "calc(100vw - 16px)" } } }}
          >
            {!isMd && (
              <MenuItem disabled sx={{ display: "block", "&.Mui-disabled": { opacity: 1 } }}>
                <Box sx={{ fontSize: 14, fontWeight: 600, color: "var(--ink)", overflowWrap: "anywhere", whiteSpace: "normal" }}>{user?.fullName}</Box>
                <Box sx={{ fontSize: 12, color: "var(--muted)", textTransform: "capitalize" }}>{user?.role}</Box>
              </MenuItem>
            )}
            {isPhone && LANGS.map((l) => (
              <MenuItem
                key={l.code}
                selected={l.code === lang}
                data-no-translate
                onClick={() => { setLang(l.code); closeUserMenu(); }}
                sx={{ fontSize: 14, gap: 1.5 }}
              >
                <strong style={{ width: 24 }}>{l.label}</strong> {l.name}
              </MenuItem>
            ))}
            {isPhone && (
              <MenuItem sx={{ fontSize: 14, gap: 1.2 }} onClick={() => { toggleMode(); closeUserMenu(); }}>
                {mode === "dark" ? <MdLightMode size={18} /> : <MdDarkMode size={18} />}
                {mode === "dark" ? "Light mode" : "Dark mode"}
              </MenuItem>
            )}
            {!isMd && <Divider />}
            <MenuItem sx={{ fontSize: 14, gap: 1.2 }} onClick={() => { closeUserMenu(); navigate("/profile"); }}>
              <MdPersonOutline size={18} /> My Profile
            </MenuItem>
            {canManage && (
              <MenuItem sx={{ fontSize: 14, gap: 1.2 }} onClick={() => { closeUserMenu(); navigate("/settings"); }}>
                <MdSettings size={18} /> Settings
              </MenuItem>
            )}
            <Divider />
            <MenuItem
              sx={{ fontSize: 14, gap: 1.2, color: "var(--danger)" }}
              onClick={() => { closeUserMenu(); logout(); navigate("/", { replace: true }); }}
            >
              <MdLogout size={18} /> Logout
            </MenuItem>
          </Menu>
        </Box>
      </Box>

      <AddStudentDrawer open={addStudentOpen} onClose={() => setAddStudentOpen(false)} />
      <AddPaymentDrawer open={addPaymentOpen} onClose={() => setAddPaymentOpen(false)} />
    </>
  );
};
