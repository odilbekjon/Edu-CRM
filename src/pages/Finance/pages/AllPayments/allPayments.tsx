import { useEffect, useMemo, useState } from "react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer,
} from "recharts";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Collapse } from "@mui/material";
import { FiFilter, FiChevronDown, FiChevronUp, FiInfo, FiTrash2 } from "react-icons/fi";
import { BsCash, BsGraphUp } from "react-icons/bs";
import { dashboardApi, expensesApi, paymentsApi, errorMessage } from "../../../../api";
import { useData } from "../../../../Context/DataContext";
import { useAuth } from "../../../../Context/AuthContext";
import { useToast } from "../../../../Context/ToastContext";
import { tr } from "../../../../i18n";
import {
  BTN_GHOST, CARD_CLS, PAGE_SIZE, digitsOnly, fmt, fmtDate, localISO, monthStartISO, norm, useLoad,
} from "../../lib";
import { Field, LoadState, PageTitle, Pager, SelectInput, SortIcon, StatCard, TextInput } from "../../ui";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Payment {
  id: number;
  date: string;
  name: string;
  phone: string;
  sum: number;
  methodPay: string;
  teachers: string[];
  groupNames: string[];
  courses: string[];
  comment: string;
  creator: string;
}

type SortKey = "date" | "name" | "sum" | "methodPay" | "teacher" | "creator";

const KNOWN_METHODS = ["Cash", "Card", "Bank account", "Payme", "Click", "Uzum", "Humo"];

const cmp = (a: Payment, b: Payment, key: SortKey): number => {
  switch (key) {
    case "sum": return a.sum - b.sum;
    case "teacher": return a.teachers.join().localeCompare(b.teachers.join());
    case "date": return a.date.localeCompare(b.date) || a.id - b.id;
    default: return a[key].localeCompare(b[key]);
  }
};

const axisMoney = (v: number) => (v >= 1_000_000 ? `${+(v / 1_000_000).toFixed(1)}M` : v >= 1000 ? `${Math.round(v / 1000)}K` : String(v));

export const AllPayments = () => {
  const { groups, students, teachers, refresh } = useData();
  const { user } = useAuth();
  const { toast } = useToast();
  const canDelete = user?.role === "ceo" || user?.role === "admin";

  const { data, loading, error, reload } = useLoad(async () => {
    const [payments, expenses, revenue] = await Promise.all([
      paymentsApi.list(),
      expensesApi.list(),
      dashboardApi.revenue(),
    ]);
    return { payments, expenses, revenue };
  });
  const rawPayments = useMemo(() => data?.payments ?? [], [data]);
  const expenses = useMemo(() => data?.expenses ?? [], [data]);
  const chartData = useMemo(() => (data?.revenue ?? []).map((x) => ({ label: x.month, value: x.value })), [data]);

  // Filter
  const defaultFrom = monthStartISO();
  const defaultTo = localISO();
  const [dateFrom, setDateFrom] = useState(defaultFrom);
  const [dateTo, setDateTo] = useState(defaultTo);
  const [namePhone, setNamePhone] = useState("");
  const [group, setGroup] = useState("");
  const [course, setCourse] = useState("");
  const [teacher, setTeacher] = useState("");
  const [methodPay, setMethodPay] = useState("");
  const [sum, setSum] = useState("");
  const [staffName, setStaffName] = useState("");

  // UI state
  const [showFilters, setShowFilters] = useState(() => typeof window === "undefined" || window.innerWidth >= 768);
  const [showDetails, setShowDetails] = useState(false);
  const [page, setPage] = useState(1);
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  useEffect(() => {
    setPage(1);
  }, [dateFrom, dateTo, namePhone, group, course, teacher, methodPay, sum, staffName, sortKey, sortDir]);

  // To'lovni o'quvchining barcha guruhlari bilan boyitamiz
  const ALL_PAYMENTS: Payment[] = useMemo(() => {
    const byStudent = new Map<number, typeof students>();
    for (const s of students) {
      if (s.groupId === 0) continue;
      const list = byStudent.get(s.id) ?? [];
      list.push(s);
      byStudent.set(s.id, list);
    }
    const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))];
    return rawPayments.map((p) => {
      const rows = byStudent.get(p.studentId) ?? [];
      return {
        id: p.id,
        date: p.date,
        name: p.student.fullName,
        phone: p.student.phone,
        sum: p.amount,
        methodPay: p.method,
        teachers: uniq(rows.map((r) => r.teacher)),
        groupNames: uniq(rows.map((r) => r.groupName)),
        courses: uniq(rows.map((r) => r.course)),
        comment: p.comment ?? "",
        creator: p.createdBy?.fullName ?? "",
      };
    });
  }, [rawPayments, students]);

  const methodOptions = useMemo(
    () => [...new Set([...KNOWN_METHODS, ...ALL_PAYMENTS.map((p) => p.methodPay)])],
    [ALL_PAYMENTS],
  );
  const groupOptions = useMemo(() => [...new Set(groups.map((g) => g.name))].sort(), [groups]);
  const courseOptions = useMemo(() => [...new Set(groups.map((g) => g.course))].sort(), [groups]);
  const teacherOptions = useMemo(() => teachers.map((t) => t.fullName).sort(), [teachers]);
  const creatorOptions = useMemo(() => [...new Set(ALL_PAYMENTS.map((p) => p.creator).filter(Boolean))].sort(), [ALL_PAYMENTS]);

  const inRange = (iso: string) => (!dateFrom || iso >= dateFrom) && (!dateTo || iso <= dateTo);

  const rangePayments = useMemo(
    () => ALL_PAYMENTS.filter((p) => inRange(p.date)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ALL_PAYMENTS, dateFrom, dateTo],
  );
  const totalRevenue = rangePayments.reduce((a, p) => a + p.sum, 0);
  const totalExpenses = expenses.filter((e) => inRange(e.date)).reduce((a, e) => a + e.amount, 0);
  const netProfit = totalRevenue - totalExpenses;

  const details = useMemo(() => {
    const map = new Map<string, number>(KNOWN_METHODS.map((m) => [m, 0]));
    for (const p of rangePayments) map.set(p.methodPay, (map.get(p.methodPay) ?? 0) + p.sum);
    return [...map];
  }, [rangePayments]);

  // Filtered + sorted list
  const filtered = useMemo(() => {
    const q = norm(namePhone);
    const qd = digitsOnly(namePhone);
    const exactSum = sum.trim() === "" ? null : Number(sum.replace(/\s/g, ""));
    return rangePayments
      .filter((p) => {
        if (staffName && p.creator !== staffName) return false;
        if (q && !(p.name.toLowerCase().includes(q) || (qd && p.phone.includes(qd)))) return false;
        if (group && !p.groupNames.includes(group)) return false;
        if (course && !p.courses.includes(course)) return false;
        if (teacher && !p.teachers.includes(teacher)) return false;
        if (methodPay && p.methodPay !== methodPay) return false;
        if (exactSum !== null && p.sum !== exactSum) return false;
        return true;
      })
      .sort((a, b) => (sortDir === "asc" ? cmp(a, b, sortKey) : cmp(b, a, sortKey)));
  }, [rangePayments, staffName, namePhone, group, course, teacher, methodPay, sum, sortKey, sortDir]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const curPage = Math.min(page, pages);
  const paginated = filtered.slice((curPage - 1) * PAGE_SIZE, curPage * PAGE_SIZE);
  const filteredTotal = filtered.reduce((a, p) => a + p.sum, 0);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir("asc"); }
  };

  const resetFilters = () => {
    setDateFrom(defaultFrom); setDateTo(defaultTo);
    setNamePhone(""); setGroup(""); setCourse(""); setTeacher("");
    setMethodPay(""); setSum(""); setStaffName("");
  };

  const handleDelete = async (p: Payment) => {
    if (!window.confirm(tr("Bu to'lovni bekor qilasizmi? Summa o'quvchi balansidan ayiriladi."))) return;
    try {
      await paymentsApi.remove(p.id);
      toast("To'lov bekor qilindi", "success");
      reload();
      void refresh();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  const range = <span>{fmtDate(dateFrom)} — {fmtDate(dateTo)}</span>;
  const COLS: Array<{ key: SortKey | null; label: string }> = [
    { key: "date", label: "Date" },
    { key: "name", label: "Name" },
    { key: "sum", label: "Sum" },
    { key: "methodPay", label: "Method pay" },
    { key: "teacher", label: "Teacher" },
    { key: null, label: "Comment" },
    { key: "creator", label: "Creator" },
    ...(canDelete ? [{ key: null, label: "Actions" }] : []),
  ];

  return (
    <div className="p-4 sm:p-6">
      <PageTitle title="All payments" />

      <LoadState loading={loading} error={error} onRetry={reload} hasData={!!data} />

      {/* ── Stats + Chart ── */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 mb-5">
        <div className="lg:col-span-2 flex flex-col gap-4 min-w-0">
          <StatCard
            label="Total Revenue:"
            value={<>{fmt(totalRevenue)}<span className="text-lg font-semibold text-muted ml-2">UZS</span></>}
            sub={<>📅 {range}</>}
            icon={<BsCash size={40} />}
          />

          <div>
            <StatCard
              label="Total Net Profit:"
              tone={netProfit < 0 ? "danger" : "primary"}
              value={<>{fmt(netProfit)}<span className="text-lg font-semibold text-muted ml-2">UZS</span></>}
              sub={<>📅 {range}</>}
              icon={<BsGraphUp size={38} />}
            />
            <div className={`${CARD_CLS} mt-2 px-5 py-3`}>
              <button
                type="button"
                onClick={() => setShowDetails((v) => !v)}
                aria-expanded={showDetails}
                className="flex items-center gap-1.5 text-xs text-muted hover:text-[color:var(--primary)] transition-colors"
              >
                <FiInfo size={13} />
                <span>Details</span>
                {showDetails ? <FiChevronUp size={13} /> : <FiChevronDown size={13} />}
              </button>
              <Collapse in={showDetails}>
                <div className="mt-3 pt-3 border-t border-line space-y-1.5">
                  {details.map(([method, amount]) => (
                    <div key={method} className="flex items-center gap-2 text-sm text-body">
                      <span className="text-muted text-base leading-none">•</span>
                      <span>
                        <span className="font-medium">{method}:</span>{" "}
                        <span className="font-semibold text-ink">{fmt(amount)}</span>{" "}
                        <span className="text-muted text-xs">UZS</span>
                      </span>
                    </div>
                  ))}
                  <div className="flex items-center gap-2 text-sm text-body">
                    <span className="text-muted text-base leading-none">•</span>
                    <span>
                      <span className="font-medium">Expenses:</span>{" "}
                      <span className="font-semibold text-ink">−{fmt(totalExpenses)}</span>{" "}
                      <span className="text-muted text-xs">UZS</span>
                    </span>
                  </div>
                </div>
              </Collapse>
            </div>
          </div>
        </div>

        <div className={`lg:col-span-3 ${CARD_CLS} p-4 min-w-0`}>
          <p className="text-xs text-muted font-medium mb-2">Revenue by month</p>
          {chartData.length === 0 || chartData.every((d) => d.value === 0) ? (
            <div className="flex items-center justify-center text-sm text-muted" style={{ height: 200 }}>No data</div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: "var(--muted)" }}
                  interval="preserveStartEnd"
                  minTickGap={16}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: "var(--muted)" }}
                  tickFormatter={axisMoney}
                  tickLine={false}
                  axisLine={false}
                  width={44}
                />
                <Tooltip
                  formatter={(v) => [`${fmt(Number(v))} UZS`, "Revenue"]}
                  contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid var(--border)", background: "var(--surface)", color: "var(--ink)" }}
                />
                <Line
                  type="monotone"
                  dataKey="value"
                  stroke="var(--primary)"
                  strokeWidth={2}
                  dot={{ r: 3, fill: "var(--primary)", stroke: "var(--surface)", strokeWidth: 1.5 }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* ── Filter Panel ── */}
      <div className={`${CARD_CLS} mb-4 overflow-hidden`}>
        <button
          type="button"
          onClick={() => setShowFilters((v) => !v)}
          aria-expanded={showFilters}
          className="w-full flex items-center justify-between px-5 py-3 text-sm font-medium text-body hover:bg-surface2 transition-colors"
        >
          <span className="flex items-center gap-2"><FiFilter size={14} /> Filters</span>
          {showFilters ? <FiChevronUp size={16} /> : <FiChevronDown size={16} />}
        </button>

        <Collapse in={showFilters}>
          <div className="px-5 pb-4 border-t border-line">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-5 gap-3 mt-4">
              <Field label="Date from"><TextInput type="date" value={dateFrom} onChange={setDateFrom} max={dateTo || undefined} /></Field>
              <Field label="Date to"><TextInput type="date" value={dateTo} onChange={setDateTo} min={dateFrom || undefined} /></Field>
              <Field label="Name or Phone"><TextInput value={namePhone} onChange={setNamePhone} placeholder="Search..." /></Field>
              <Field label="Select group"><SelectInput value={group} onChange={setGroup} options={groupOptions} /></Field>
              <Field label="Course"><SelectInput value={course} onChange={setCourse} options={courseOptions} /></Field>
              <Field label="Teacher"><SelectInput value={teacher} onChange={setTeacher} options={teacherOptions} /></Field>
              <Field label="Method pay"><SelectInput value={methodPay} onChange={setMethodPay} options={methodOptions} /></Field>
              <Field label="Sum"><TextInput type="number" value={sum} onChange={setSum} placeholder="Amount" min="0" /></Field>
              <Field label="Staff Name"><SelectInput value={staffName} onChange={setStaffName} options={creatorOptions} /></Field>
              <div className="flex items-end">
                <button type="button" onClick={resetFilters} className={BTN_GHOST + " w-full"}>Reset</button>
              </div>
            </div>
          </div>
        </Collapse>
      </div>

      {/* ── Table ── */}
      <div className={`${CARD_CLS} overflow-hidden`}>
        <TableContainer>
          <Table size="small" sx={{ minWidth: 760 }}>
            <TableHead>
              <TableRow sx={{ backgroundColor: "var(--surface-2)" }}>
                {COLS.map(({ key, label }) => (
                  <TableCell
                    key={label}
                    onClick={() => key && handleSort(key)}
                    aria-sort={key && sortKey === key ? (sortDir === "asc" ? "ascending" : "descending") : undefined}
                    align={label === "Actions" ? "center" : "left"}
                    sx={{
                      fontWeight: 700, fontSize: 12, color: "var(--text)", cursor: key ? "pointer" : "default",
                      whiteSpace: "nowrap", borderBottom: "2px solid var(--border)", py: 1.5, userSelect: "none",
                    }}
                  >
                    {label}
                    {key && <SortIcon active={sortKey === key} dir={sortDir} />}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>

            <TableBody>
              {paginated.map((p, i) => (
                <TableRow
                  key={p.id}
                  hover
                  sx={{
                    "&:hover": { backgroundColor: "var(--primary-tint) !important" },
                    backgroundColor: i % 2 === 0 ? "var(--surface)" : "var(--surface-2)",
                  }}
                >
                  <TableCell sx={{ fontSize: 12, py: 1.2, whiteSpace: "nowrap", fontWeight: 500, color: "var(--text)" }}>
                    <span>{(curPage - 1) * PAGE_SIZE + i + 1}.</span> {fmtDate(p.date)}
                  </TableCell>
                  <TableCell sx={{ fontSize: 12, py: 1.2, color: "var(--text)" }}>
                    <div className="font-medium text-ink">{p.name}</div>
                    {p.groupNames.length > 0 && <div className="text-[11px] text-muted">{p.groupNames.join(", ")}</div>}
                  </TableCell>
                  <TableCell sx={{ fontSize: 12, py: 1.2, whiteSpace: "nowrap" }}>
                    <span className="font-semibold text-ink">{fmt(p.sum)}</span>
                    <span className="text-[11px] text-muted ml-1">UZS</span>
                  </TableCell>
                  <TableCell sx={{ fontSize: 12, py: 1.2, color: "var(--text)" }}>{p.methodPay}</TableCell>
                  <TableCell sx={{ fontSize: 12, py: 1.2, color: "var(--text)" }}>{p.teachers.join(", ") || "—"}</TableCell>
                  <TableCell sx={{ fontSize: 12, py: 1.2 }}>
                    {p.comment ? (
                      <span className="bg-surface2 border border-line rounded px-2 py-[2px] text-[11px] text-body">{p.comment}</span>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </TableCell>
                  <TableCell sx={{ fontSize: 12, py: 1.2 }}>
                    <span className="text-body text-xs">{p.creator || "—"}</span>
                  </TableCell>
                  {canDelete && (
                    <TableCell align="center" sx={{ py: 1.2 }}>
                      <button
                        type="button"
                        onClick={() => handleDelete(p)}
                        className="text-red-400 hover:text-red-600 transition-colors p-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                        title="Delete"
                        aria-label="Delete"
                      >
                        <FiTrash2 size={16} />
                      </button>
                    </TableCell>
                  )}
                </TableRow>
              ))}

              {paginated.length === 0 && !loading && (
                <TableRow>
                  <TableCell colSpan={COLS.length} align="center" sx={{ py: 5, color: "var(--muted)", fontSize: 13 }}>
                    No payments found
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>

        <Pager
          page={curPage}
          pageSize={PAGE_SIZE}
          total={filtered.length}
          onPage={setPage}
          noun="payments"
          extra={<span className="font-semibold text-[color:var(--primary)]">{fmt(filteredTotal)} UZS</span>}
        />
      </div>
    </div>
  );
};
