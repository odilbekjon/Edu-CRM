import { useEffect, useMemo, useState } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from "recharts";
import { BsCashStack } from "react-icons/bs";
import { FiTrash2 } from "react-icons/fi";
import { expensesApi, errorMessage, type ApiExpense } from "../../../../api";
import { useToast } from "../../../../Context/ToastContext";
import { useAuth } from "../../../../Context/AuthContext";
import { tr } from "../../../../i18n";
import {
  BTN_GHOST, BTN_PRIMARY, CARD_CLS, PAGE_SIZE, fmt, fmtDate, fmtUZS, localISO, monthStartISO, norm, useLoad,
} from "../../lib";
import { EmptyCell, Field, LoadState, PageTitle, Pager, SelectInput, StatCard, TextInput } from "../../ui";

const CATEGORIES = ["Rent", "Utilities", "Salary", "Marketing", "Food", "Transport", "Other"];
const METHODS = ["Cash", "Card", "Bank account", "Click", "Payme", "Uzum", "Humo"];

const EXPENSE_COLOR = "#f28b82";
const REFUND_COLOR = "#f59e0b";

const axisMoney = (v: number) => (v >= 1_000_000 ? `${+(v / 1_000_000).toFixed(1)}M` : v >= 1000 ? `${Math.round(v / 1000)}K` : String(v));
const TOOLTIP_STYLE = { fontSize: 12, borderRadius: 8, border: "1px solid var(--border)", background: "var(--surface)", color: "var(--ink)" };

interface FormState {
  description: string;
  date: string;
  category: string;
  payee: string;
  sum: string;
  methodPay: string;
  kind: "expense" | "refund";
}
type FormErrors = Partial<Record<"description" | "date" | "category" | "sum" | "methodPay", string>>;

const emptyForm = (): FormState => ({
  description: "", date: localISO(), category: "", payee: "", sum: "", methodPay: "", kind: "expense",
});

export const TotalExpenses = () => {
  const { toast } = useToast();
  const { user } = useAuth();
  const canDelete = user?.role === "ceo" || user?.role === "admin";

  const { data, loading, error, reload } = useLoad(() => expensesApi.list());
  const expenses = useMemo(() => data ?? [], [data]);

  // ---- New expense form ----
  const [form, setForm] = useState<FormState>(emptyForm);
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);
  const setField = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (k in errors) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  // ---- Filters ----
  const defaultFrom = monthStartISO();
  const defaultTo = localISO();
  const [dateFrom, setDateFrom] = useState(defaultFrom);
  const [dateTo, setDateTo] = useState(defaultTo);
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [payee, setPayee] = useState("");
  const [methodPay, setMethodPay] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [dateFrom, dateTo, description, category, payee, methodPay]);

  const categoryOptions = useMemo(() => [...new Set([...CATEGORIES, ...expenses.map((e) => e.category)])], [expenses]);
  const methodOptions = useMemo(() => [...new Set([...METHODS, ...expenses.map((e) => e.method)])], [expenses]);

  const filtered = useMemo(() => {
    const d = norm(description), p = norm(payee);
    return expenses.filter((e) => {
      if (dateFrom && e.date < dateFrom) return false;
      if (dateTo && e.date > dateTo) return false;
      if (d && !e.title.toLowerCase().includes(d)) return false;
      if (category && e.category !== category) return false;
      if (p && !(e.payee ?? "").toLowerCase().includes(p)) return false;
      if (methodPay && e.method !== methodPay) return false;
      return true;
    });
  }, [expenses, dateFrom, dateTo, description, category, payee, methodPay]);

  const totalExpenses = filtered.filter((e) => e.kind === "expense").reduce((a, e) => a + e.amount, 0);
  const totalRefunds = filtered.filter((e) => e.kind === "refund").reduce((a, e) => a + e.amount, 0);

  // Bar chart — oylar bo'yicha (xronologik tartibda)
  const barData = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of filtered) {
      if (e.kind !== "expense") continue;
      const k = e.date.slice(0, 7);
      map.set(k, (map.get(k) ?? 0) + e.amount);
    }
    return [...map].sort(([a], [b]) => a.localeCompare(b)).map(([name, value]) => ({ name, value }));
  }, [filtered]);

  const pieData = [
    { name: "expense", value: totalExpenses },
    { name: "refund", value: totalRefunds },
  ].filter((d) => d.value > 0);

  // Jadval: sana bo'yicha kamayish tartibida
  const sorted = useMemo(() => [...filtered].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id), [filtered]);
  const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const curPage = Math.min(page, pages);
  const pageRows = sorted.slice((curPage - 1) * PAGE_SIZE, curPage * PAGE_SIZE);

  const resetFilters = () => {
    setDateFrom(defaultFrom); setDateTo(defaultTo);
    setDescription(""); setCategory(""); setPayee(""); setMethodPay("");
  };

  // ---- Submit expense ----
  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const next: FormErrors = {};
    if (form.description.trim().length < 2) next.description = "Required";
    if (!form.date) next.date = "Required";
    if (!form.category) next.category = "Required";
    if (!(Number(form.sum) > 0)) next.sum = "Enter an amount greater than 0";
    if (!form.methodPay) next.methodPay = "Required";
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      await expensesApi.create({
        title: form.description.trim(),
        category: form.category,
        payee: form.payee.trim() || undefined,
        amount: Number(form.sum),
        method: form.methodPay,
        date: form.date,
        kind: form.kind,
      });
      toast("Xarajat qo'shildi", "success");
      setForm(emptyForm());
      setErrors({});
      reload();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (e: ApiExpense) => {
    if (!window.confirm(tr("Bu xarajatni o'chirasizmi?"))) return;
    try {
      await expensesApi.remove(e.id);
      toast("O'chirildi", "success");
      reload();
    } catch (err) {
      toast(errorMessage(err), "error");
    }
  };

  const cols = canDelete ? 8 : 7;
  const th = "px-3 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wide whitespace-nowrap";

  return (
    <div className="p-4 sm:p-6">
      <PageTitle title="Total Expenses" />

      <LoadState loading={loading} error={error} onRetry={reload} hasData={!!data} />

      <div className="flex flex-col xl:flex-row gap-4 items-start">
        {/* ===== Left: summary, charts, filters, table ===== */}
        <div className="w-full xl:flex-1 min-w-0 flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <StatCard
              label="Total expenses"
              value={<span className="text-2xl">{fmtUZS(totalExpenses)}</span>}
              icon={<BsCashStack size={26} />}
            />
            <StatCard
              label="Refunds"
              tone="danger"
              value={<span className="text-2xl">{fmtUZS(totalRefunds)}</span>}
              icon={<BsCashStack size={26} />}
            />
          </div>

          {/* Charts row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className={`${CARD_CLS} p-4 min-w-0`}>
              <p className="text-xs text-muted font-medium mb-2">Expenses by month</p>
              {barData.length === 0 ? (
                <div className="flex items-center justify-center text-sm text-muted" style={{ height: 240 }}>No data</div>
              ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={barData} margin={{ top: 10, right: 10, bottom: 0, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--muted)" }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={axisMoney} tick={{ fontSize: 11, fill: "var(--muted)" }} axisLine={false} tickLine={false} width={44} />
                    <Tooltip formatter={(v) => fmtUZS(Number(v))} contentStyle={TOOLTIP_STYLE} cursor={{ fill: "var(--surface-2)" }} />
                    <Bar dataKey="value" fill={EXPENSE_COLOR} radius={[3, 3, 0, 0]} name="Total Expenses" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            <div className={`${CARD_CLS} p-4 min-w-0`}>
              <p className="text-xs text-muted font-medium mb-2">Expenses vs refunds</p>
              {pieData.length === 0 ? (
                <div className="flex items-center justify-center text-sm text-muted" style={{ height: 240 }}>No data</div>
              ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="50%" outerRadius={90} dataKey="value" startAngle={90} endAngle={-270} stroke="var(--surface)">
                      {pieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.name === "expense" ? EXPENSE_COLOR : REFUND_COLOR} />
                      ))}
                    </Pie>
                    <Legend iconType="square" iconSize={10} wrapperStyle={{ fontSize: 12 }} />
                    <Tooltip formatter={(v) => fmtUZS(Number(v))} contentStyle={TOOLTIP_STYLE} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* ===== Filter panel ===== */}
          <div className={`${CARD_CLS} px-5 py-4`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-end">
              <Field label="Date from"><TextInput type="date" value={dateFrom} onChange={setDateFrom} max={dateTo || undefined} /></Field>
              <Field label="Date to"><TextInput type="date" value={dateTo} onChange={setDateTo} min={dateFrom || undefined} /></Field>
              <Field label="Description"><TextInput value={description} onChange={setDescription} placeholder="Search..." /></Field>
              <Field label="Select category"><SelectInput value={category} onChange={setCategory} options={categoryOptions} /></Field>
              <Field label="Payee"><TextInput value={payee} onChange={setPayee} /></Field>
              <Field label="Method pay"><SelectInput value={methodPay} onChange={setMethodPay} options={methodOptions} /></Field>
            </div>
            <div className="mt-3 flex justify-end">
              <button type="button" onClick={resetFilters} className={BTN_GHOST}>Reset</button>
            </div>
          </div>

          {/* ===== Table ===== */}
          <div className={`${CARD_CLS} overflow-hidden`}>
            <div className="overflow-x-auto">
              <table className="min-w-[720px] w-full text-sm">
                <thead>
                  <tr className="border-b border-line bg-surface2">
                    <th className={th}>Date</th>
                    <th className={th}>Description</th>
                    <th className={th}>Category</th>
                    <th className={th}>Payee</th>
                    <th className={th}>Method pay</th>
                    <th className={th + " text-right"}>Sum</th>
                    <th className={th}>Type</th>
                    {canDelete && <th className={th + " text-center"}>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((e) => (
                    <tr key={e.id} className="border-b border-line last:border-0 hover:bg-surface2 transition-colors">
                      <td className="px-3 py-2.5 whitespace-nowrap text-body">{fmtDate(e.date)}</td>
                      <td className="px-3 py-2.5 text-ink font-medium">
                        {e.title}
                        {e.comment && <div className="text-[11px] text-muted font-normal">{e.comment}</div>}
                      </td>
                      <td className="px-3 py-2.5 text-body">{e.category}</td>
                      <td className="px-3 py-2.5 text-body">{e.payee || "—"}</td>
                      <td className="px-3 py-2.5 text-body whitespace-nowrap">{e.method}</td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap font-semibold text-ink">{fmt(e.amount)} <span className="text-[11px] text-muted font-normal">UZS</span></td>
                      <td className="px-3 py-2.5">
                        <span
                          className="text-[11px] px-2 py-0.5 rounded font-medium"
                          style={{
                            background: e.kind === "refund" ? "rgba(245,158,11,.15)" : "rgba(242,139,130,.18)",
                            color: e.kind === "refund" ? "#b45309" : "#c0392b",
                          }}
                        >
                          {e.kind === "refund" ? "Refund" : "Expense"}
                        </span>
                      </td>
                      {canDelete && (
                        <td className="px-3 py-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => handleDelete(e)}
                            title="Delete"
                            aria-label="Delete"
                            className="text-red-400 hover:text-red-600 p-1 rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                          >
                            <FiTrash2 size={16} />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {pageRows.length === 0 && !loading && <EmptyCell cols={cols} text="No expenses found" />}
                </tbody>
              </table>
            </div>
            <Pager page={curPage} pageSize={PAGE_SIZE} total={sorted.length} onPage={setPage} noun="expenses" />
          </div>
        </div>

        {/* ===== Right: New expense form ===== */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className={`w-full xl:w-80 xl:shrink-0 ${CARD_CLS} px-5 py-5 flex flex-col gap-4 xl:sticky xl:top-4`}
        >
          <h2 className="text-base font-semibold text-ink">New expense</h2>

          <Field label="Description" required error={errors.description}>
            <TextInput value={form.description} onChange={(v) => setField("description", v)} invalid={!!errors.description} />
          </Field>

          <Field label="Date" required error={errors.date}>
            <TextInput type="date" value={form.date} onChange={(v) => setField("date", v)} invalid={!!errors.date} />
          </Field>

          <Field label="Category" required error={errors.category}>
            <SelectInput value={form.category} onChange={(v) => setField("category", v)} options={categoryOptions} invalid={!!errors.category} />
          </Field>

          <Field label="Type">
            <SelectInput
              value={form.kind}
              onChange={(v) => setField("kind", v === "refund" ? "refund" : "expense")}
              options={[{ value: "expense", label: "Expense" }, { value: "refund", label: "Refund" }]}
              noEmpty
            />
          </Field>

          <Field label="Payee">
            <TextInput value={form.payee} onChange={(v) => setField("payee", v)} />
          </Field>

          <Field label="Sum" required error={errors.sum}>
            <TextInput type="number" min="0" value={form.sum} onChange={(v) => setField("sum", v)} invalid={!!errors.sum} />
          </Field>

          <fieldset>
            <legend className="block text-[11px] text-muted font-medium mb-1">
              Method pay <span className="text-red-500">*</span>
            </legend>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 mt-1">
              {METHODS.map((m) => (
                <label key={m} className="flex items-center gap-2 text-sm text-body cursor-pointer">
                  <input
                    type="radio"
                    name="methodPay"
                    value={m}
                    checked={form.methodPay === m}
                    onChange={() => setField("methodPay", m)}
                    className="accent-[color:var(--primary)]"
                  />
                  {m}
                </label>
              ))}
            </div>
            {errors.methodPay && <span className="block text-[11px] text-red-500 mt-1">{errors.methodPay}</span>}
          </fieldset>

          <button type="submit" disabled={saving} className={BTN_PRIMARY + " self-start !px-6 !py-2 !text-sm"}>
            Submit
          </button>
        </form>
      </div>
    </div>
  );
};
