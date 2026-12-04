import { useMemo, useState } from "react";
import { Category, Expense, Income } from "./components";
import { expensesApi, paymentsApi } from "../../api";
import { useAuth } from "../../Context/AuthContext";
import { fmtUZS, monthKey, monthRange, useLoad } from "../Finance/lib";
import { LoadState, StatCard, TextInput } from "../Finance/ui";

type TabKey = "income" | "category" | "expense";
const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "income", label: "Income" },
  { key: "category", label: "Category" },
  { key: "expense", label: "Expense" },
];

/** Oy bo'yicha daromad/xarajat ko'rinishi. Ma'lumotlar backenddan keladi. */
export const Budget = () => {
  const { user } = useAuth();
  const canDelete = user?.role === "ceo" || user?.role === "admin";
  const [month, setMonth] = useState(monthKey());
  const [tab, setTab] = useState<TabKey>("income");

  const { data, loading, error, reload } = useLoad(async () => {
    const { from, to } = monthRange(month);
    const [payments, expenses] = await Promise.all([paymentsApi.list({ from, to }), expensesApi.list({ from, to })]);
    return { payments, expenses };
  }, [month]);

  const payments = useMemo(() => data?.payments ?? [], [data]);
  const expenses = useMemo(() => data?.expenses ?? [], [data]);

  const income = useMemo(() => payments.reduce((s, p) => s + p.amount, 0), [payments]);
  // Xarajat ham, qaytarilgan pul ham (refund) kassadan chiqqan pul hisoblanadi — Finance → All payments bilan bir xil
  const spent = useMemo(() => expenses.reduce((s, e) => s + e.amount, 0), [expenses]);
  const balance = income - spent;

  return (
    <div className="p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <h1 className="text-xl sm:text-2xl font-bold text-ink">Budget</h1>
        <div className="w-44">
          <TextInput type="month" ariaLabel="Month" value={month} onChange={(v) => v && setMonth(v)} />
        </div>
      </div>

      <LoadState loading={loading} error={error} onRetry={reload} hasData={!!data} />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <StatCard label="Income" tone="success" value={<span className="text-2xl">{fmtUZS(income)}</span>} />
        <StatCard label="Expenses" tone="danger" value={<span className="text-2xl">{fmtUZS(spent)}</span>} />
        <StatCard
          label="Balance"
          tone={balance >= 0 ? "primary" : "danger"}
          value={<span className="text-2xl">{fmtUZS(balance)}</span>}
        />
      </div>

      <div role="tablist" aria-label="Budget" className="flex gap-1 overflow-x-auto mb-5 border-b border-line">
        {TABS.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => setTab(t.key)}
              className={`px-4 py-2.5 text-sm font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--primary)] rounded-t ${
                active ? "border-[color:var(--primary)] text-[color:var(--primary)]" : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div role="tabpanel">
        {tab === "income" && <Income payments={payments} />}
        {tab === "category" && <Category expenses={expenses} />}
        {tab === "expense" && <Expense expenses={expenses} month={month} canDelete={canDelete} onChanged={reload} />}
      </div>
    </div>
  );
};
