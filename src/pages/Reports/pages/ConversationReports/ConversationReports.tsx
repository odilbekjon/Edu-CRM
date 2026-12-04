import { useMemo, useState } from "react";
import { leadsApi, formatPhone, type ApiLead } from "../../../../api";
import { BTN_GHOST, CARD_CLS, PAGE_SIZE, fmtDate, localISO, useLoad } from "../../../Finance/lib";
import { EmptyCell, Field, LoadState, PageTitle, Pager, SelectInput, TextInput } from "../../../Finance/ui";

type Status = ApiLead["status"];

// Voronka bosqichlari (lead holatlari bo'yicha): har bir keyingi bosqichga yetib borganlar
const STAGES: Array<{ key: Exclude<Status, "lost">; label: string; top: string; bot: string }> = [
  { key: "new", label: "Incoming", top: "#F9A86A", bot: "#F07C5A" },
  { key: "contacted", label: "Waiting", top: "#F5C08A", bot: "#F09060" },
  { key: "trial", label: "Set", top: "#C084FC", bot: "#A855F7" },
  { key: "converted", label: "Paid", top: "#A78BFA", bot: "#7C3AED" },
];
const ORDER: Record<Status, number> = { new: 0, contacted: 1, trial: 2, converted: 3, lost: 0 };

// ---------- Main Component ----------
export const ConversionReports = () => {
  const year = new Date().getFullYear();
  const [dateFrom, setDateFrom] = useState(`${year}-01-01`);
  const [dateTo, setDateTo] = useState(localISO());
  const [leadSource, setLeadSource] = useState("");
  const [activeStage, setActiveStage] = useState<Status | null>("new");
  const [page, setPage] = useState(1);

  const { data, loading, error, reload } = useLoad(() => leadsApi.list());
  const all = useMemo(() => data ?? [], [data]);

  const sources = useMemo(() => [...new Set(all.map((l) => l.source).filter(Boolean))] as string[], [all]);
  const leads = useMemo(
    () =>
      all.filter((l) => {
        const d = l.createdAt.slice(0, 10);
        return (!dateFrom || d >= dateFrom) && (!dateTo || d <= dateTo) && (!leadSource || l.source === leadSource);
      }),
    [all, dateFrom, dateTo, leadSource],
  );

  const counts = STAGES.map((_, i) => leads.filter((l) => l.status !== "lost" && ORDER[l.status] >= i).length + (i === 0 ? leads.filter((l) => l.status === "lost").length : 0));
  const lost = leads.filter((l) => l.status === "lost").length;
  const max = Math.max(...counts, 1);

  const tableData = useMemo(() => (activeStage ? leads.filter((l) => l.status === activeStage) : []), [leads, activeStage]);
  const pages = Math.max(1, Math.ceil(tableData.length / PAGE_SIZE));
  const curPage = Math.min(page, pages);
  const rows = tableData.slice((curPage - 1) * PAGE_SIZE, curPage * PAGE_SIZE);

  const pickStage = (s: Status | null) => {
    setActiveStage(s);
    setPage(1);
  };

  return (
    <div className="p-4 sm:p-6">
      <PageTitle title="Conversion reports" />

      <LoadState loading={loading} error={error} onRetry={reload} hasData={!!data} />

      {/* Filters */}
      <div className={`${CARD_CLS} px-5 py-4 mb-4`}>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <Field label="Date from"><TextInput type="date" value={dateFrom} onChange={(v) => { setDateFrom(v); setPage(1); }} max={dateTo || undefined} /></Field>
          <Field label="Date to"><TextInput type="date" value={dateTo} onChange={(v) => { setDateTo(v); setPage(1); }} min={dateFrom || undefined} /></Field>
          <Field label="Lead source"><SelectInput value={leadSource} onChange={(v) => { setLeadSource(v); setPage(1); }} options={sources} /></Field>
          <div>
            <button type="button" className={BTN_GHOST + " w-full"} onClick={() => { setDateFrom(`${year}-01-01`); setDateTo(localISO()); setLeadSource(""); setPage(1); }}>Reset</button>
          </div>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-4 items-start">
        {/* Funnel */}
        <div className={`${CARD_CLS} p-5 w-full lg:w-80 lg:shrink-0`}>
          <div className="flex flex-col items-center gap-1" aria-label="Funnel">
            {STAGES.map((s, i) => (
              <div
                key={s.key}
                className="h-6 rounded-sm transition-all"
                style={{ width: `${Math.max(12, Math.round((counts[i] / max) * 100))}%`, background: `linear-gradient(${s.top}, ${s.bot})`, opacity: counts[i] > 0 ? 1 : 0.3 }}
              />
            ))}
          </div>

          <div className="flex flex-col divide-y divide-line mt-4">
            {STAGES.map((s, i) => {
              const pct = i === 0 ? 100 : counts[0] > 0 ? Math.round((counts[i] / counts[0]) * 100) : 0;
              const active = activeStage === s.key;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => pickStage(s.key)}
                  aria-pressed={active}
                  className={`flex items-center justify-between py-2 px-2 text-left rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--primary)] ${active ? "bg-[color:var(--primary-tint)]" : "hover:bg-surface2"}`}
                >
                  <span>
                    <span className="block text-xl font-bold text-orange-400">{counts[i]}</span>
                    <span className="block text-xs text-muted">{s.label}</span>
                  </span>
                  <span className="text-xs text-muted">{i === 0 ? "" : `${pct}%`}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => pickStage("lost")}
              aria-pressed={activeStage === "lost"}
              className={`flex items-center justify-between py-2 px-2 text-left rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--primary)] ${activeStage === "lost" ? "bg-[color:var(--primary-tint)]" : "hover:bg-surface2"}`}
            >
              <span>
                <span className="block text-xl font-bold text-red-500">{lost}</span>
                <span className="block text-xs text-muted">Lost</span>
              </span>
            </button>
          </div>
        </div>

        {/* Leads of the selected stage */}
        <div className={`${CARD_CLS} overflow-hidden w-full min-w-0 flex-1`}>
          <div className="overflow-x-auto">
            <table className="min-w-[560px] w-full text-sm">
              <thead>
                <tr className="border-b border-line bg-surface2">
                  {["Name", "Phone", "Source", "Course", "Created"].map((c) => (
                    <th key={c} className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wide whitespace-nowrap">{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((l) => (
                  <tr key={l.id} className="border-b border-line last:border-0 hover:bg-surface2 transition-colors text-body">
                    <td className="px-4 py-3 font-medium text-ink">{l.name}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatPhone(l.phone)}</td>
                    <td className="px-4 py-3">{l.source || "—"}</td>
                    <td className="px-4 py-3">{l.course?.name ?? "—"}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{fmtDate(l.createdAt)}</td>
                  </tr>
                ))}
                {rows.length === 0 && !loading && <EmptyCell cols={5} text="No Data" />}
              </tbody>
            </table>
          </div>
          <Pager page={curPage} pageSize={PAGE_SIZE} total={tableData.length} onPage={setPage} noun="leads" />
        </div>
      </div>
    </div>
  );
};
