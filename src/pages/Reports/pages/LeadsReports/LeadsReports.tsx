import { useMemo, useState } from "react";
import { BsCashStack } from "react-icons/bs";
import {
  PieChart, Pie, Cell, Legend, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, LabelList, ResponsiveContainer,
} from "recharts";
import { leadsApi } from "../../../../api";
import { BTN_GHOST, CARD_CLS, fmtDate, localISO, useLoad } from "../../../Finance/lib";
import { Field, LoadState, PageTitle, StatCard, TextInput } from "../../../Finance/ui";

const SOURCE_COLORS: Record<string, string> = {
  Other: "#cc0000",
  Website: "#4e79a7",
  "Social Media": "#f28e2b",
  Referral: "#59a14f",
  Instagram: "#e1306c",
  Telegram: "#2aabee",
};
const FALLBACK_COLORS = ["#76b7b2", "#edc948", "#b07aa1", "#ff9da7", "#9c755f", "#bab0ac"];
const TOOLTIP_STYLE = { fontSize: 12, borderRadius: 8, border: "1px solid var(--border)", background: "var(--surface)", color: "var(--ink)" };

const monthLabel = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleString("en-US", { month: "short", year: "numeric" });
};

export const LeadsReports = () => {
  const year = new Date().getFullYear();
  const [dateFrom, setDateFrom] = useState(`${year}-01-01`);
  const [dateTo, setDateTo] = useState(localISO());

  const { data, loading, error, reload } = useLoad(() => leadsApi.list());

  const filtered = useMemo(
    () =>
      (data ?? [])
        .map((l) => ({ id: l.id, source: l.source || "Other", date: l.createdAt.slice(0, 10) }))
        .filter((l) => (!dateFrom || l.date >= dateFrom) && (!dateTo || l.date <= dateTo)),
    [data, dateFrom, dateTo],
  );

  // Pie — manba bo'yicha
  const pieData = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of filtered) m.set(l.source, (m.get(l.source) ?? 0) + 1);
    return [...m].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [filtered]);

  // Bar — oy bo'yicha
  const barData = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of filtered) m.set(l.date.slice(0, 7), (m.get(l.date.slice(0, 7)) ?? 0) + 1);
    return [...m].sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => ({ name: monthLabel(key), value }));
  }, [filtered]);

  const colorOf = (name: string, i: number) => SOURCE_COLORS[name] ?? FALLBACK_COLORS[i % FALLBACK_COLORS.length];

  return (
    <div className="p-4 sm:p-6">
      <PageTitle title="Leads reports" />

      <LoadState loading={loading} error={error} onRetry={reload} hasData={!!data} />

      <div className="mb-4 max-w-3xl">
        <StatCard
          label="Total leads"
          value={filtered.length}
          sub={<span>{fmtDate(dateFrom)} — {fmtDate(dateTo)}</span>}
          icon={<BsCashStack size={26} />}
        />
      </div>

      <div className={`${CARD_CLS} p-5`}>
        <div className="flex flex-wrap items-end gap-3 mb-5">
          <div className="w-full sm:w-44"><Field label="Date from"><TextInput type="date" value={dateFrom} onChange={setDateFrom} max={dateTo || undefined} /></Field></div>
          <div className="w-full sm:w-44"><Field label="Date to"><TextInput type="date" value={dateTo} onChange={setDateTo} min={dateFrom || undefined} /></Field></div>
          <button type="button" className={BTN_GHOST} onClick={() => { setDateFrom(`${year}-01-01`); setDateTo(localISO()); }}>Reset</button>
        </div>

        {filtered.length === 0 && !loading ? (
          <p className="py-16 text-center text-sm text-muted">No data</p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink mb-2">By source</p>
              <ResponsiveContainer width="100%" height={320}>
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" outerRadius={110} dataKey="value" startAngle={90} endAngle={-270} stroke="var(--surface)">
                    {pieData.map((entry, i) => <Cell key={entry.name} fill={colorOf(entry.name, i)} />)}
                  </Pie>
                  <Legend iconType="square" iconSize={10} wrapperStyle={{ fontSize: 12 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink mb-2">By month</p>
              <ResponsiveContainer width="100%" height={320}>
                <BarChart data={barData} margin={{ top: 20, right: 20, bottom: 10, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--muted)" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: "var(--muted)" }} axisLine={false} tickLine={false} allowDecimals={false} width={32} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: "var(--surface-2)" }} />
                  <Bar dataKey="value" fill="#f28b82" radius={[3, 3, 0, 0]} name="Leads count">
                    <LabelList dataKey="value" position="top" style={{ fontSize: 11, fill: "var(--text)", fontWeight: 600 }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
