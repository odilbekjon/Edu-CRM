import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Alert, Box, Button, Paper, Skeleton, Typography } from "@mui/material";
import {
  AreaChart, Area, XAxis, YAxis, Tooltip as RTooltip,
  CartesianGrid, ResponsiveContainer,
} from "recharts";
import {
  FiUsers, FiUserCheck, FiLayers, FiAlertTriangle,
  FiPlayCircle, FiDollarSign, FiUserMinus, FiUserX,
} from "react-icons/fi";

import { dashboardApi, type DashboardStats, type ScheduleResponse } from "../../api";
import { useAuth } from "../../Context/AuthContext";
import { ScheduleDashboard } from "../../components/ScheduleDashboard";

const PRIMARY = "var(--primary)";

// ─── Stat card config (qiymatlar backenddan keladi) ───────────────────────────

type StatConfig = {
  key: keyof DashboardStats; label: string; route: string; filter?: string; icon: JSX.Element; accent: string;
  /** Sahifaga kira oladigan rollar (Router'dagi RequireRole bilan bir xil); berilmasa — hamma */
  roles?: string[];
};

const STATS: StatConfig[] = [
  { key: "leads",      label: "Active leads",            route: "/leads",    icon: <FiUsers size={18} />,         accent: "var(--primary)", roles: ["ceo", "admin", "manager"] },
  { key: "students",   label: "Active students",         route: "/students", icon: <FiUserCheck size={18} />,     accent: "#16a34a" },
  { key: "groups",     label: "Groups",                  route: "/groups",   icon: <FiLayers size={18} />,        accent: "#7c3aed" },
  { key: "debtors",    label: "Debtors",                 route: "/finance/debtors", icon: <FiAlertTriangle size={18} />, accent: "#e5484d" },
  { key: "trial",      label: "In a trial lesson",       route: "/students", filter: "trial", icon: <FiPlayCircle size={18} />, accent: "#0891b2" },
  { key: "paid",       label: "Paid during the month",   route: "/finance/all-payments", icon: <FiDollarSign size={18} />, accent: "#f59e0b" },
  { key: "leftActive", label: "Left active group",       route: "/students", filter: "left_active", icon: <FiUserMinus size={18} />, accent: "#ea580c" },
  { key: "leftTrial",  label: "Left after trial period", route: "/students", filter: "left_trial", icon: <FiUserX size={18} />, accent: "#64748b" },
];

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthLabel = (ym: string) => {
  const [y, m] = ym.split("-");
  return `${MONTH_NAMES[Number(m) - 1] ?? m} ${(y ?? "").slice(2)}`;
};

const nf = new Intl.NumberFormat("uz-UZ");

// ─── Custom chart tooltip ─────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ChartTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <Box sx={{
      background: "var(--surface)", border: "1px solid var(--border)",
      borderRadius: 2, px: 2, py: 1.5,
      boxShadow: "var(--shadow-md)",
    }}>
      <Typography sx={{ fontSize: 11, color: "var(--muted)" }}>{label}</Typography>
      <Typography sx={{ fontSize: 13, fontWeight: 700, color: PRIMARY }}>
        {`${nf.format(payload[0].value)} UZS`}
      </Typography>
    </Box>
  );
};

// ─── Main Component ───────────────────────────────────────────────────────────

export const Dashboard = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const role = user?.role;
  const canSeeFinance = !!role && ["ceo", "admin", "manager", "accountant"].includes(role);

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [revenue, setRevenue] = useState<Array<{ month: string; value: number }>>([]);
  const [schedule, setSchedule] = useState<ScheduleResponse>({ rooms: [], events: [] });
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState({ stats: false, revenue: false, schedule: false });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.allSettled([
      canSeeFinance ? dashboardApi.stats() : Promise.resolve(null),
      canSeeFinance ? dashboardApi.revenue() : Promise.resolve(null),
      dashboardApi.schedule(),
    ]).then(([st, rev, sch]) => {
      if (!alive) return;
      if (st.status === "fulfilled" && st.value) setStats(st.value);
      if (rev.status === "fulfilled" && rev.value) setRevenue(rev.value);
      if (sch.status === "fulfilled") setSchedule(sch.value);
      setFailed({
        stats: st.status === "rejected",
        revenue: rev.status === "rejected",
        schedule: sch.status === "rejected",
      });
      setLoading(false);
    });
    return () => { alive = false; };
  }, [canSeeFinance, reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  const chartData = useMemo(() => revenue.map((r) => ({ month: monthLabel(r.month), value: r.value })), [revenue]);
  const revenueTotal = revenue.reduce((s, r) => s + r.value, 0);

  // Navigate stat card → page (with optional ?filter=xxx)
  const goTo = (route: string, filter?: string) => {
    navigate(filter ? `${route}?filter=${filter}` : route);
  };

  const financeFailed = canSeeFinance && (failed.stats || failed.revenue);

  return (
    <Box sx={{ minHeight: "100%", backgroundColor: "var(--bg)", pt: { xs: 2, md: 3 }, px: { xs: 2, md: 4 }, pb: 6 }}>

      {financeFailed && !loading && (
        <Alert
          severity="error"
          sx={{ mb: 2.5, borderRadius: 3 }}
          action={<Button color="inherit" size="small" onClick={retry}>Retry</Button>}
        >
          Dashboard ma'lumotlarini yuklab bo'lmadi.
        </Alert>
      )}

      {/* ═══ STAT CARDS ═══ */}
      {canSeeFinance && (
        <Box sx={{
          display: "grid",
          gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" },
          gap: { xs: 1.25, sm: 1.75 },
          mb: { xs: 2, md: 3 },
        }}>
          {STATS.map(({ key, label, route, filter, icon, accent, roles }) => {
            const clickable = !roles || (!!role && roles.includes(role));
            return (
              <Paper
                key={key}
                elevation={0}
                role={clickable ? "button" : undefined}
                tabIndex={clickable ? 0 : undefined}
                onClick={clickable ? () => goTo(route, filter) : undefined}
                onKeyDown={clickable ? (e) => {
                  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); goTo(route, filter); }
                } : undefined}
                sx={{
                  p: { xs: 1.5, sm: 2 }, borderRadius: "16px", border: "1px solid var(--border)", background: "var(--surface)",
                  display: "flex", flexDirection: { xs: "column", sm: "row" }, alignItems: { xs: "flex-start", sm: "center" },
                  gap: { xs: 1, sm: 1.75 }, minWidth: 0,
                  cursor: clickable ? "pointer" : "default", userSelect: "none", transition: "all 0.18s ease",
                  ...(clickable && {
                    "&:hover": { borderColor: accent, boxShadow: "var(--shadow-sm)", transform: "translateY(-2px)" },
                    "&:focus-visible": { outline: `2px solid ${accent}`, outlineOffset: 2 },
                  }),
                }}
              >
                <Box sx={{
                  width: { xs: 38, sm: 44 }, height: { xs: 38, sm: 44 }, borderRadius: "12px", flexShrink: 0,
                  bgcolor: `color-mix(in srgb, ${accent} 14%, transparent)`, color: accent, display: "grid", placeItems: "center",
                }}>
                  {icon}
                </Box>
                <Box sx={{ minWidth: 0 }}>
                  {loading ? (
                    <Skeleton width={48} height={32} />
                  ) : (
                    <Typography sx={{ fontSize: { xs: 22, sm: 26 }, fontWeight: 800, color: "var(--ink)", lineHeight: 1.1, letterSpacing: "-0.02em" }}>
                      {stats ? (stats[key] ?? 0).toLocaleString("ru-RU") : "—"}
                    </Typography>
                  )}
                  <Typography sx={{ fontSize: 12.5, color: "var(--muted)", fontWeight: 500, mt: 0.25, lineHeight: 1.3 }}>
                    {label}
                  </Typography>
                </Box>
              </Paper>
            );
          })}
        </Box>
      )}

      {/* ═══ REVENUE CHART ═══ */}
      {canSeeFinance && (
        <Paper elevation={0} sx={{ borderRadius: "16px", border: "1px solid var(--border)", p: { xs: 2, sm: 3 }, mb: { xs: 2, md: 3 }, background: "var(--surface)" }}>
          <Box sx={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", mb: 1.5, flexWrap: "wrap", gap: 1 }}>
            <Box>
              <Typography sx={{ fontWeight: 700, fontSize: 16 }}>Revenue</Typography>
              <Typography sx={{ fontSize: 12.5, color: "var(--muted)" }}>Oxirgi 12 oy tushumi</Typography>
            </Box>
            <Typography sx={{ fontWeight: 800, fontSize: { xs: 18, sm: 20 }, color: PRIMARY }}>
              {`${nf.format(revenueTotal)} UZS`}
            </Typography>
          </Box>
          <Box sx={{ height: { xs: 200, sm: 240 }, minWidth: 0 }}>
            {loading ? (
              <Skeleton variant="rounded" sx={{ height: "100%" }} />
            ) : chartData.length === 0 || revenueTotal === 0 ? (
              <Box sx={{ height: "100%", display: "grid", placeItems: "center", textAlign: "center" }}>
                <Typography sx={{ color: "var(--muted)", fontSize: 14 }}>Hozircha tushum ma'lumotlari yo'q.</Typography>
              </Box>
            ) : (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={PRIMARY} stopOpacity={0.28} />
                      <stop offset="100%" stopColor={PRIMARY} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: "var(--muted)" }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={12} />
                  <YAxis
                    tick={{ fontSize: 11, fill: "var(--muted)" }}
                    axisLine={false} tickLine={false}
                    tickFormatter={(v) => (v >= 1_000_000 ? `${(v / 1_000_000).toFixed(v % 1_000_000 ? 1 : 0)}M` : v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                    width={44}
                  />
                  <RTooltip content={<ChartTooltip />} />
                  <Area
                    type="monotone" dataKey="value"
                    stroke={PRIMARY} strokeWidth={2.5} fill="url(#revFill)"
                    dot={{ r: 3, fill: "var(--surface)", stroke: PRIMARY, strokeWidth: 2 }}
                    activeDot={{ r: 5, fill: PRIMARY }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </Box>
        </Paper>
      )}

      {/* ═══ SCHEDULE ═══ */}
      <ScheduleDashboard
        rooms={schedule.rooms}
        events={schedule.events}
        loading={loading}
        error={failed.schedule}
        onRetry={retry}
      />
    </Box>
  );
};

export default Dashboard;
