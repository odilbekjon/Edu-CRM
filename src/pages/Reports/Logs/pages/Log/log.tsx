import { useMemo, useState } from "react";
import { expensesApi, paymentsApi } from "../../../../../api";
import { CARD_CLS, PAGE_SIZE, fmt, fmtDate, useLoad } from "../../../../Finance/lib";
import { EmptyCell, LoadState, PageTitle, Pager } from "../../../../Finance/ui";

type Kind = "payment" | "withdrawal" | "expense";

interface LogItem {
  key: string;
  kind: Kind;
  who: string;
  action: string;
  detail: string;
  date: string;
  id: number;
}

const KINDS: Array<{ key: Kind | "all"; label: string }> = [
  { key: "all", label: "All" },
  { key: "payment", label: "Payment" },
  { key: "withdrawal", label: "Withdraw" },
  { key: "expense", label: "Expenses" },
];

const th = "px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wide whitespace-nowrap";

/** Faoliyat jurnali: to'lovlar, yechib olishlar va xarajatlar asosida (alohida jurnal serveri hali yo'q) */
export const Log = () => {
  const [kind, setKind] = useState<Kind | "all">("all");
  const [page, setPage] = useState(1);

  const { data, loading, error, reload } = useLoad(async () => {
    const [payments, withdrawals, expenses] = await Promise.all([
      paymentsApi.list(),
      paymentsApi.withdrawals(),
      expensesApi.list(),
    ]);
    const items: LogItem[] = [
      ...payments.map((p): LogItem => ({
        key: `p${p.id}`, kind: "payment", id: p.id, who: p.createdBy?.fullName ?? "—", date: p.date,
        action: "Payment accepted", detail: `${p.student.fullName} · ${fmt(p.amount)} UZS`,
      })),
      ...withdrawals.map((w): LogItem => ({
        key: `w${w.id}`, kind: "withdrawal", id: w.id, who: w.createdBy?.fullName ?? "—", date: w.date,
        action: "Student charged", detail: `${w.student.fullName} · ${fmt(w.amount)} UZS`,
      })),
      ...expenses.map((e): LogItem => ({
        key: `e${e.id}`, kind: "expense", id: e.id, who: "—", date: e.date,
        action: e.kind === "refund" ? "Refund added" : "Expense added", detail: `${e.title} · ${fmt(e.amount)} UZS`,
      })),
    ];
    return items.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  });

  const filtered = useMemo(() => (data ?? []).filter((l) => kind === "all" || l.kind === kind), [data, kind]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const curPage = Math.min(page, pages);
  const rows = filtered.slice((curPage - 1) * PAGE_SIZE, curPage * PAGE_SIZE);

  return (
    <div className="p-4 sm:p-6">
      <PageTitle title="Logs" />

      <LoadState loading={loading} error={error} onRetry={reload} hasData={!!data} />

      <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label="Filter">
        {KINDS.map((k) => {
          const active = kind === k.key;
          return (
            <button
              key={k.key}
              type="button"
              aria-pressed={active}
              onClick={() => { setKind(k.key); setPage(1); }}
              className={`rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--primary)] ${
                active ? "border-[color:var(--primary)] bg-[color:var(--primary)] text-white" : "border-line bg-surface text-body hover:bg-surface2"
              }`}
            >
              {k.label}
            </button>
          );
        })}
      </div>

      <div className={`${CARD_CLS} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="min-w-[620px] w-full text-sm">
            <thead>
              <tr className="border-b border-line bg-surface2">
                <th className={th}>Date</th>
                <th className={th}>Staff</th>
                <th className={th}>Action</th>
                <th className={th}>Details</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((l) => (
                <tr key={l.key} className="border-b border-line last:border-0 hover:bg-surface2 transition-colors text-body">
                  <td className="px-4 py-3 whitespace-nowrap">{fmtDate(l.date)}</td>
                  <td className="px-4 py-3">{l.who}</td>
                  <td className="px-4 py-3 text-ink font-medium">{l.action}</td>
                  <td className="px-4 py-3">{l.detail}</td>
                </tr>
              ))}
              {rows.length === 0 && !loading && <EmptyCell cols={4} text="No data to display" />}
            </tbody>
          </table>
        </div>
        <Pager page={curPage} pageSize={PAGE_SIZE} total={filtered.length} onPage={setPage} noun="records" />
      </div>
    </div>
  );
};
