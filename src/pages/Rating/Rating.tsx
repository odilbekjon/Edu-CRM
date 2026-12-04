import { useEffect, useState, useMemo } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  MenuItem,
  Select,
  FormControl,
  TextField,
  IconButton,
  Tabs,
  Tab,
  Box,
  Alert,
  Skeleton,
  Typography,
} from "@mui/material";
import {
  FiCalendar,
  FiChevronLeft,
  FiChevronRight,
} from "react-icons/fi";
import { MdBarChart, MdTableChart } from "react-icons/md";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { gradesApi, errorMessage } from "../../api";
import { useAuth } from "../../Context/AuthContext";

interface RatingRow { key: string; id: number; name: string; group: string; grade: number }

const PAGE_SIZES = [10, 20, 50];

// Mahalliy sana (toISOString UTC bo'yicha — O'zbekistonda kechasi bir kun orqada qolardi)
const fmt = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// ─── Grade color helper ───────────────────────────────────────────────────────
function gradeColor(g: number) {
  if (g >= 90) return "#16a34a";
  if (g >= 75) return "var(--primary)";
  if (g >= 60) return "#f59e0b";
  return "#e5484d";
}

// ─── Sort icon ────────────────────────────────────────────────────────────────
type SortKey = "name" | "group" | "grade";
type SortDir = "asc" | "desc";

function SortIcon({ active, dir }: { active: boolean; dir: SortDir }) {
  return (
    <span className="inline-flex flex-col ml-1 leading-none text-[10px]" aria-hidden>
      <span style={{ color: active && dir === "asc" ? "var(--primary)" : "var(--muted)" }}>▲</span>
      <span style={{ color: active && dir === "desc" ? "var(--primary)" : "var(--muted)" }}>▼</span>
    </span>
  );
}

// ─── DatePicker wrapper ───────────────────────────────────────────────────────
function DateField({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div className="relative flex-1 min-w-[170px] max-w-[320px]">
      <FiCalendar className="absolute left-3 top-1/2 -translate-y-1/2 text-muted z-10 pointer-events-none" size={16} />
      <TextField
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        size="small"
        fullWidth
        inputProps={{ "aria-label": label }}
        sx={{
          "& .MuiInputBase-root": { paddingLeft: "2rem", backgroundColor: "var(--surface)" },
          "& .MuiOutlinedInput-notchedOutline": { borderColor: "var(--border)" },
          "& .MuiInputBase-input": { fontSize: 14, color: "var(--text)" },
        }}
      />
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
export const Rating = () => {
  const { user } = useAuth();
  // Mock/backend: /grades/rating faqat ceo/admin/manager/teacher uchun
  const allowed = !!user && user.role !== "accountant";

  const [dateFrom, setDateFrom] = useState(() => { const d = new Date(); d.setDate(d.getDate() - 30); return fmt(d); });
  const [dateTo,   setDateTo]   = useState(() => fmt(new Date()));
  const [tab,      setTab]      = useState(1);   // 0=Graph, 1=Table
  const [page,     setPage]     = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [sortKey,  setSortKey]  = useState<SortKey>("grade");
  const [sortDir,  setSortDir]  = useState<SortDir>("desc");

  const [rows, setRows] = useState<RatingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const rangeInvalid = !!dateFrom && !!dateTo && dateFrom > dateTo;

  useEffect(() => {
    if (!allowed || rangeInvalid) {
      setRows([]);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    setError("");
    gradesApi
      .rating({ from: dateFrom, to: dateTo })
      .then((data) => {
        if (!alive) return;
        // Bir o'quvchi bir nechta guruhda bo'lishi mumkin — kalit (id emas) takrorlanmasligi kerak
        setRows(data.map((r, i) => ({ key: `${r.studentId}:${i}`, id: r.studentId, name: r.name, group: r.group, grade: r.grade })));
      })
      .catch((e) => { if (alive) { setRows([]); setError(errorMessage(e)); } })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [dateFrom, dateTo, allowed, rangeInvalid]);

  const sorted = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const av = a[sortKey]; const bv = b[sortKey];
      const cmp = typeof av === "number" && typeof bv === "number" ? av - bv : String(av).localeCompare(String(bv));
      return cmp * dir;
    });
  }, [rows, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paged = sorted.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortKey(key); setSortDir(key === "grade" ? "desc" : "asc"); }
    setPage(1);
  }

  // chart data: group averages
  const chartData = useMemo(() => {
    const map: Record<string, number[]> = {};
    rows.forEach(s => {
      if (!map[s.group]) map[s.group] = [];
      map[s.group].push(s.grade);
    });
    return Object.entries(map).map(([group, grades]) => ({
      group,
      avg: Math.round(grades.reduce((a, b) => a + b, 0) / grades.length),
    }));
  }, [rows]);

  const headerCell = (label: string, key: SortKey) => (
    <TableCell
      onClick={() => toggleSort(key)}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleSort(key); } }}
      tabIndex={0}
      aria-sort={sortKey === key ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
      sx={{
        cursor: "pointer", fontWeight: 600, fontSize: 13, color: "var(--muted)", userSelect: "none", whiteSpace: "nowrap",
        "&:focus-visible": { outline: "2px solid var(--primary)", outlineOffset: -2 },
      }}
    >
      {label}
      <SortIcon active={sortKey === key} dir={sortDir} />
    </TableCell>
  );

  const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1)
    .filter(p => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 1)
    .reduce<(number | "...")[]>((acc, p, idx, arr) => {
      if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push("...");
      acc.push(p);
      return acc;
    }, []);

  if (!allowed) {
    return (
      <Box sx={{ p: 6, textAlign: "center" }}>
        <Typography variant="h5" sx={{ mb: 1 }}>Ruxsat yo'q</Typography>
        <Typography color="text.secondary">Bu bo'limga kirish uchun sizning rolingizda huquq yo'q.</Typography>
      </Box>
    );
  }

  return (
    <div className="p-4 md:p-5 max-w-screen-2xl mx-auto">
      {/* Title */}
      <Typography variant="h5" component="h1" sx={{ color: "var(--ink)", mb: 2.5 }}>Rating</Typography>

      {/* Date pickers */}
      <div className="flex flex-wrap gap-3 mb-4">
        <DateField label="From date" value={dateFrom} onChange={v => { setDateFrom(v); setPage(1); }} />
        <DateField label="To date"   value={dateTo}   onChange={v => { setDateTo(v);   setPage(1); }} />
      </div>

      {rangeInvalid && (
        <Alert severity="warning" sx={{ mb: 2, borderRadius: 3 }}>
          Boshlanish sanasi tugash sanasidan keyin bo'lmasligi kerak.
        </Alert>
      )}
      {error && <Alert severity="error" sx={{ mb: 2, borderRadius: 3 }}>{error}</Alert>}

      {/* Tabs */}
      <Box sx={{ borderBottom: 1, borderColor: "divider", mb: 2 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ minHeight: 36 }}>
          <Tab
            icon={<MdBarChart size={16} />}
            iconPosition="start"
            label="Graph"
            sx={{ minHeight: 36, fontSize: 13, textTransform: "none", gap: 0.5 }}
          />
          <Tab
            icon={<MdTableChart size={16} />}
            iconPosition="start"
            label="Table"
            sx={{ minHeight: 36, fontSize: 13, textTransform: "none" }}
          />
        </Tabs>
      </Box>

      {/* Graph tab */}
      {tab === 0 && (
        <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 3 }, borderRadius: 2, background: "var(--surface)", borderColor: "var(--border)" }}>
          {loading ? (
            <Skeleton variant="rounded" height={320} />
          ) : chartData.length === 0 ? (
            <Box sx={{ height: 320, display: "grid", placeItems: "center", color: "var(--muted)", fontSize: 14 }}>No Data</Box>
          ) : (
            <Box sx={{ height: 320, minWidth: 0 }}>
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart data={chartData} margin={{ top: 10, right: 12, left: -16, bottom: chartData.length > 3 ? 24 : 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="group"
                    tick={{ fontSize: 12, fill: "var(--muted)" }}
                    axisLine={{ stroke: "var(--border)" }}
                    tickLine={false}
                    interval={0}
                    angle={chartData.length > 3 ? -30 : 0}
                    textAnchor={chartData.length > 3 ? "end" : "middle"}
                    height={chartData.length > 3 ? 60 : 30}
                  />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: "var(--muted)" }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: "var(--primary-tint)", opacity: 0.6 }}
                    contentStyle={{ borderRadius: 8, fontSize: 13, background: "var(--surface)", border: "1px solid var(--border)", color: "var(--ink)" }}
                    labelStyle={{ color: "var(--muted)" }}
                    itemStyle={{ color: "var(--ink)" }}
                  />
                  <Bar dataKey="avg" name="Avg grade" radius={[4, 4, 0, 0]}>
                    {chartData.map((entry, i) => (
                      <Cell key={i} fill={gradeColor(entry.avg)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Box>
          )}
        </Paper>
      )}

      {/* Table tab */}
      {tab === 1 && (
        <>
          <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2, background: "var(--surface)", borderColor: "var(--border)" }}>
            <Table size="small" sx={{ minWidth: 420 }}>
              <TableHead>
                <TableRow sx={{ backgroundColor: "var(--surface-2)" }}>
                  <TableCell sx={{ fontWeight: 600, fontSize: 13, color: "var(--muted)", width: 56 }}>№</TableCell>
                  {headerCell("Name", "name")}
                  {headerCell("Group", "group")}
                  {headerCell("Grade", "grade")}
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  Array.from({ length: 4 }, (_, i) => (
                    <TableRow key={i}>
                      <TableCell colSpan={4}><Skeleton height={24} /></TableCell>
                    </TableRow>
                  ))
                ) : paged.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} align="center" sx={{ py: 6, color: "var(--muted)", fontSize: 14 }}>
                      No Data
                    </TableCell>
                  </TableRow>
                ) : (
                  paged.map((row, i) => (
                    <TableRow
                      key={row.key}
                      hover
                      sx={{ "&:last-child td": { borderBottom: 0 } }}
                    >
                      <TableCell sx={{ color: "var(--muted)", fontSize: 13 }}>
                        {(currentPage - 1) * pageSize + i + 1}
                      </TableCell>
                      <TableCell sx={{ fontSize: 14, fontWeight: 500, color: "var(--ink)" }}>{row.name}</TableCell>
                      <TableCell>
                        <span
                          className="px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap"
                          style={{ backgroundColor: "var(--primary-tint)", color: "var(--primary)" }}
                        >
                          {row.group}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span
                          className="px-2.5 py-0.5 rounded-full text-xs font-semibold"
                          style={{
                            backgroundColor: `color-mix(in srgb, ${gradeColor(row.grade)} 14%, transparent)`,
                            color: gradeColor(row.grade),
                          }}
                        >
                          {row.grade}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>

          {/* Pagination */}
          <div className="flex flex-wrap items-center gap-3 mt-3">
            <FormControl size="small" sx={{ minWidth: 100 }}>
              <Select
                value={pageSize}
                onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}
                sx={{ fontSize: 13 }}
                inputProps={{ "aria-label": "Rows per page" }}
              >
                {PAGE_SIZES.map(s => (
                  <MenuItem key={s} value={s} sx={{ fontSize: 13 }}>{`${s}/page`}</MenuItem>
                ))}
              </Select>
            </FormControl>

            <div className="flex items-center gap-1 ml-auto">
              <IconButton
                size="small"
                aria-label="Previous page"
                disabled={currentPage <= 1}
                onClick={() => setPage(currentPage - 1)}
              >
                <FiChevronLeft size={16} />
              </IconButton>

              {pageNumbers.map((p, i) =>
                p === "..." ? (
                  <span key={`el-${i}`} className="px-1 text-muted text-sm">…</span>
                ) : (
                  <button
                    key={p}
                    onClick={() => setPage(p)}
                    aria-current={currentPage === p ? "page" : undefined}
                    className={`w-8 h-8 rounded text-sm font-medium transition-colors ${
                      currentPage === p
                        ? "bg-[var(--primary)] text-white"
                        : "text-body hover:bg-surface2"
                    }`}
                  >
                    {p}
                  </button>
                )
              )}

              <IconButton
                size="small"
                aria-label="Next page"
                disabled={currentPage >= totalPages}
                onClick={() => setPage(currentPage + 1)}
              >
                <FiChevronRight size={16} />
              </IconButton>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
