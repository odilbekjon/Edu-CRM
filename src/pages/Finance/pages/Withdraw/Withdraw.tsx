import { useEffect, useMemo, useState } from "react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer,
} from "recharts";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from "@mui/material";
import { FiXCircle } from "react-icons/fi";
import { BsCash } from "react-icons/bs";
import { paymentsApi, errorMessage, type ApiWithdrawal } from "../../../../api";
import { useToast } from "../../../../Context/ToastContext";
import { useAuth } from "../../../../Context/AuthContext";
import { useData } from "../../../../Context/DataContext";
import { tr } from "../../../../i18n";
import {
  BTN_GHOST, BTN_PRIMARY, CARD_CLS, PAGE_SIZE, digitsOnly, fmt, fmtDate, localISO, monthStartISO, norm, useLoad,
} from "../../lib";
import { Field, LoadState, PageTitle, Pager, SelectInput, SortIcon, StatCard, TextInput } from "../../ui";

type SortKey = "date" | "name" | "sum" | "creator";

const axisMoney = (v: number) => (v >= 1_000_000 ? `${+(v / 1_000_000).toFixed(1)}M` : v >= 1000 ? `${Math.round(v / 1000)}K` : String(v));

const sortValue = (w: ApiWithdrawal, key: SortKey): string | number => {
  switch (key) {
    case "sum": return w.amount;
    case "name": return w.student.fullName.toLowerCase();
    case "creator": return (w.createdBy?.fullName ?? "").toLowerCase();
    default: return w.date;
  }
};

export const Withdraw = () => {
  const { toast } = useToast();
  const { user } = useAuth();
  const { refresh } = useData();
  const isAdmin = user?.role === "ceo" || user?.role === "admin";

  const { data, loading, error, reload } = useLoad(() => paymentsApi.withdrawals());
  const all = useMemo(() => data ?? [], [data]);

  const defaultFrom = monthStartISO();
  const defaultTo = localISO();
  const [dateFrom, setDateFrom] = useState(defaultFrom);
  const [dateTo, setDateTo] = useState(defaultTo);
  const [namePhone, setNamePhone] = useState("");
  const [sum, setSum] = useState("");
  const [course, setCourse] = useState("");
  const [busy, setBusy] = useState(false);

  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [dateFrom, dateTo, namePhone, sum, course, sortKey, sortDir]);

  const filtered = useMemo(() => {
    const q = norm(namePhone);
    const qd = digitsOnly(namePhone);
    const exactSum = sum.trim() === "" ? null : Number(sum.replace(/\s/g, ""));
    const dir = sortDir === "asc" ? 1 : -1;
    return all
      .filter((w) => {
        if (dateFrom && w.date < dateFrom) return false;
        if (dateTo && w.date > dateTo) return false;
        if (course && w.group?.course.name !== course) return false;
        if (q && !(w.student.fullName.toLowerCase().includes(q) || (qd && w.student.phone.includes(qd)))) return false;
        if (exactSum !== null && w.amount !== exactSum) return false;
        return true;
      })
      .sort((a, b) => {
        const x = sortValue(a, sortKey), y = sortValue(b, sortKey);
        return (x < y ? -1 : x > y ? 1 : a.id - b.id) * dir;
      });
  }, [all, dateFrom, dateTo, course, namePhone, sum, sortKey, sortDir]);

  const courseOptions = useMemo(() => [...new Set(all.map((w) => w.group?.course.name).filter(Boolean))] as string[], [all]);
  const total = filtered.reduce((a, w) => a + w.amount, 0);

  const chartData = useMemo(() => {
    const byMonth = new Map<string, number>();
    for (const w of all) byMonth.set(w.date.slice(0, 7), (byMonth.get(w.date.slice(0, 7)) ?? 0) + w.amount);
    return [...byMonth].sort(([a], [b]) => a.localeCompare(b)).map(([label, value]) => ({ label, value }));
  }, [all]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const curPage = Math.min(page, pages);
  const paginated = filtered.slice((curPage - 1) * PAGE_SIZE, curPage * PAGE_SIZE);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir("asc"); }
  };

  const resetFilters = () => {
    setDateFrom(defaultFrom); setDateTo(defaultTo); setNamePhone(""); setSum(""); setCourse("");
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm(tr("Bu yechishni bekor qilasizmi? Summa o'quvchi balansiga qaytariladi."))) return;
    try {
      await paymentsApi.removeWithdrawal(id);
      toast("Bekor qilindi", "success");
      reload();
      void refresh();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  const handleChargeMonth = async () => {
    if (!window.confirm(tr("Joriy oy uchun faol guruhlardagi o'quvchilar balansidan guruh narxi yechiladi. Davom etasizmi?"))) return;
    setBusy(true);
    try {
      const r = await paymentsApi.chargeMonth();
      toast(`${r.charged} ta o'quvchidan yechildi (${r.skipped} ta oldin yechilgan)`, "success");
      reload();
      void refresh();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const COLS: Array<{ key: SortKey | null; label: string }> = [
    { key: "date", label: "Date" },
    { key: "name", label: "Name" },
    { key: "sum", label: "Sum" },
    { key: null, label: "Comment" },
    { key: "creator", label: "Creator" },
    ...(isAdmin ? [{ key: null, label: "Actions" }] : []),
  ];

  return (
    <div className="p-4 sm:p-6">
      <PageTitle title="Withdraw">
        {isAdmin && (
          <button type="button" onClick={handleChargeMonth} disabled={busy} className={BTN_PRIMARY + " !text-sm !py-2"}>
            Charge this month
          </button>
        )}
      </PageTitle>

      <LoadState loading={loading} error={error} onRetry={reload} hasData={!!data} />

      {/* Top: stat card + chart */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 mb-5">
        <div className="lg:col-span-2 min-w-0">
          <StatCard
            label="Total withdrawals:"
            value={<>{fmt(total)}<span className="text-base font-semibold text-muted ml-2">UZS</span></>}
            sub={<>📅 <span>{fmtDate(dateFrom)} — {fmtDate(dateTo)}</span></>}
            icon={<BsCash size={40} />}
          />
        </div>

        <div className={`lg:col-span-3 ${CARD_CLS} p-4 min-w-0`}>
          <p className="text-xs text-muted font-medium mb-2">Withdrawn by month</p>
          {chartData.length === 0 ? (
            <div className="flex items-center justify-center text-sm text-muted" style={{ height: 180 }}>No data</div>
          ) : (
            <ResponsiveContainer width="100%" height={180}>
              <LineChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--muted)" }} interval="preserveStartEnd" minTickGap={16} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 10, fill: "var(--muted)" }} tickFormatter={axisMoney} tickLine={false} axisLine={false} width={44} />
                <Tooltip
                  formatter={(v) => [`${fmt(Number(v))} UZS`, "Withdrawn"]}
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

      {/* Filters */}
      <div className={`${CARD_CLS} mb-4 px-5 py-4`}>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 items-end">
          <Field label="Date from"><TextInput type="date" value={dateFrom} onChange={setDateFrom} max={dateTo || undefined} /></Field>
          <Field label="Date to"><TextInput type="date" value={dateTo} onChange={setDateTo} min={dateFrom || undefined} /></Field>
          <Field label="Name or Phone"><TextInput value={namePhone} onChange={setNamePhone} placeholder="Search..." /></Field>
          <Field label="Sum"><TextInput type="number" value={sum} onChange={setSum} min="0" /></Field>
          <Field label="Course"><SelectInput value={course} onChange={setCourse} options={courseOptions} /></Field>
          <div>
            <button type="button" className={BTN_GHOST + " w-full"} onClick={resetFilters}>Reset</button>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className={`${CARD_CLS} overflow-hidden`}>
        <TableContainer>
          <Table size="small" sx={{ minWidth: 640 }}>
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
              {paginated.map((w, i) => (
                <TableRow
                  key={w.id}
                  hover
                  sx={{
                    "&:hover": { backgroundColor: "var(--primary-tint) !important" },
                    backgroundColor: i % 2 === 0 ? "var(--surface)" : "var(--surface-2)",
                  }}
                >
                  <TableCell sx={{ fontSize: 12, py: 1.5, whiteSpace: "nowrap", fontWeight: 500, color: "var(--text)", minWidth: 110 }}>
                    <span>{(curPage - 1) * PAGE_SIZE + i + 1}.</span> {fmtDate(w.date)}
                  </TableCell>
                  <TableCell sx={{ fontSize: 12, py: 1.5, color: "var(--text)", minWidth: 160 }}>{w.student.fullName}</TableCell>
                  <TableCell sx={{ fontSize: 12, py: 1.5, whiteSpace: "nowrap", minWidth: 120 }}>
                    <span className="font-bold text-ink text-sm">{fmt(w.amount)}</span>
                    <span className="text-[11px] text-muted ml-1">UZS</span>
                  </TableCell>
                  <TableCell sx={{ fontSize: 12, py: 1.5, minWidth: 190 }}>
                    {w.group ? (
                      <div>
                        <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                          <span className="bg-[color:var(--ink)] text-[color:var(--surface)] text-[10px] font-medium px-2 py-[2px] rounded">{w.group.name}</span>
                          <span className="text-xs text-muted">{w.group.course.name}</span>
                        </div>
                        {w.comment && <p className="text-[11px] text-muted">{w.comment}</p>}
                      </div>
                    ) : (
                      <div>
                        <span className="text-muted italic text-xs">not assigned</span>
                        {w.comment && <p className="text-[11px] text-muted">{w.comment}</p>}
                      </div>
                    )}
                  </TableCell>
                  <TableCell sx={{ fontSize: 12, py: 1.5, minWidth: 140 }}>
                    <span className="text-body text-xs">{w.createdBy?.fullName ?? "—"}</span>
                  </TableCell>
                  {isAdmin && (
                    <TableCell align="center" sx={{ py: 1.5 }}>
                      <button
                        type="button"
                        onClick={() => handleDelete(w.id)}
                        className="text-red-400 hover:text-red-600 transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                        title="Delete"
                        aria-label="Delete"
                      >
                        <FiXCircle size={20} />
                      </button>
                    </TableCell>
                  )}
                </TableRow>
              ))}

              {paginated.length === 0 && !loading && (
                <TableRow>
                  <TableCell colSpan={COLS.length} align="center" sx={{ py: 5, color: "var(--muted)", fontSize: 13 }}>
                    No withdrawals found
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>

        <Pager page={curPage} pageSize={PAGE_SIZE} total={filtered.length} onPage={setPage} noun="withdrawals" />
      </div>
    </div>
  );
};
