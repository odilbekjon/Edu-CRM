import { useMemo, useState } from "react";
import { FiPlus, FiTrash2 } from "react-icons/fi";
import { expensesApi, errorMessage, type ApiExpense } from "../../../../api";
import { RightDrawer } from "../../../../components/RightDrawer";
import { useToast } from "../../../../Context/ToastContext";
import { tr } from "../../../../i18n";
import { BTN_GHOST, BTN_PRIMARY, CARD_CLS, fmt, fmtDate, localISO } from "../../../Finance/lib";
import { EmptyCell, Field, SelectInput, TextInput } from "../../../Finance/ui";

const CATEGORIES = ["Rent", "Utilities", "Salary", "Marketing", "Food", "Transport", "Other"];
const METHODS = ["Cash", "Card", "Bank account", "Click", "Payme", "Uzum", "Humo"];

const th = "px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wide whitespace-nowrap";

interface Props {
  expenses: ApiExpense[];
  /** Tanlangan oy ("YYYY-MM") — yangi xarajat sanasi shu oyga tushishi uchun */
  month?: string;
  canDelete?: boolean;
  /** Qo'shish/o'chirishdan keyin ro'yxatni qayta yuklash */
  onChanged?: () => void;
}

interface FormState { title: string; amount: string; category: string; payee: string; method: string; date: string; kind: "expense" | "refund" }

export const Expense = ({ expenses, month, canDelete = false, onChanged }: Props) => {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const defaultDate = () => {
    const today = localISO();
    return month && !today.startsWith(month) ? `${month}-01` : today;
  };
  const emptyForm = (): FormState => ({ title: "", amount: "", category: "", payee: "", method: "Cash", date: defaultDate(), kind: "expense" });
  const [form, setForm] = useState<FormState>(emptyForm);
  const [errors, setErrors] = useState<Partial<Record<"title" | "amount" | "category" | "date", string>>>({});

  const categories = useMemo(() => [...new Set([...CATEGORIES, ...expenses.map((e) => e.category)])], [expenses]);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  const openDrawer = () => {
    setForm(emptyForm());
    setErrors({});
    setOpen(true);
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const next: typeof errors = {};
    if (form.title.trim().length < 2) next.title = "Required";
    if (!(Number(form.amount) > 0)) next.amount = "Enter an amount greater than 0";
    if (!form.category) next.category = "Required";
    if (!form.date) next.date = "Required";
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      await expensesApi.create({
        title: form.title.trim(), amount: Number(form.amount), category: form.category,
        payee: form.payee.trim() || undefined, method: form.method, date: form.date, kind: form.kind,
      });
      toast("Xarajat qo'shildi", "success");
      setOpen(false);
      onChanged?.();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (e: ApiExpense) => {
    if (!window.confirm(tr("Bu xarajatni o'chirasizmi?"))) return;
    try {
      await expensesApi.remove(e.id);
      toast("O'chirildi", "success");
      onChanged?.();
    } catch (err) {
      toast(errorMessage(err), "error");
    }
  };

  return (
    <div>
      {onChanged && (
        <div className="flex justify-end mb-3">
          <button type="button" onClick={openDrawer} className={BTN_PRIMARY + " !text-sm !py-2"}>
            <FiPlus size={15} /> <span>Add expense</span>
          </button>
        </div>
      )}

      <div className={`${CARD_CLS} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="min-w-[650px] w-full text-sm" aria-label="expenses">
            <thead>
              <tr className="border-b border-line bg-surface2">
                <th className={th}>Date</th>
                <th className={th}>Title</th>
                <th className={th}>Category</th>
                <th className={th}>Payee</th>
                <th className={th + " text-right"}>Amount</th>
                {canDelete && onChanged && <th className={th + " text-center"}>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {expenses.map((e) => (
                <tr key={e.id} className="border-b border-line last:border-0 hover:bg-surface2 transition-colors text-body">
                  <td className="px-4 py-3 whitespace-nowrap">{fmtDate(e.date)}</td>
                  <td className="px-4 py-3 text-ink font-medium">
                    {e.title}
                    {e.kind === "refund" && <span className="ml-2 text-[11px] font-normal text-amber-600 dark:text-amber-400">(refund)</span>}
                  </td>
                  <td className="px-4 py-3">{e.category}</td>
                  <td className="px-4 py-3">{e.payee || "—"}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap font-bold text-ink">{fmt(e.amount)} UZS</td>
                  {canDelete && onChanged && (
                    <td className="px-4 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => remove(e)}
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
              {expenses.length === 0 && <EmptyCell cols={canDelete && onChanged ? 6 : 5} text="No expenses this month" />}
            </tbody>
          </table>
        </div>
      </div>

      <RightDrawer open={open} onClose={() => setOpen(false)} title="Add expense" width={420}>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <Field label="Title" required error={errors.title}>
            <TextInput value={form.title} onChange={(v) => { set("title", v); setErrors((x) => ({ ...x, title: undefined })); }} invalid={!!errors.title} />
          </Field>
          <Field label="Sum" required error={errors.amount}>
            <TextInput type="number" min="0" value={form.amount} onChange={(v) => { set("amount", v); setErrors((x) => ({ ...x, amount: undefined })); }} invalid={!!errors.amount} />
          </Field>
          <Field label="Category" required error={errors.category}>
            <SelectInput value={form.category} onChange={(v) => { set("category", v); setErrors((x) => ({ ...x, category: undefined })); }} options={categories} invalid={!!errors.category} />
          </Field>
          <Field label="Date" required error={errors.date}>
            <TextInput type="date" value={form.date} onChange={(v) => { set("date", v); setErrors((x) => ({ ...x, date: undefined })); }} invalid={!!errors.date} />
          </Field>
          <Field label="Payee">
            <TextInput value={form.payee} onChange={(v) => set("payee", v)} />
          </Field>
          <Field label="Method pay">
            <SelectInput value={form.method} onChange={(v) => set("method", v || "Cash")} options={METHODS} noEmpty />
          </Field>
          <Field label="Type">
            <SelectInput
              value={form.kind}
              onChange={(v) => set("kind", v === "refund" ? "refund" : "expense")}
              options={[{ value: "expense", label: "Expense" }, { value: "refund", label: "Refund" }]}
              noEmpty
            />
          </Field>
          <div className="flex gap-2 pt-2">
            <button type="submit" disabled={saving} className={BTN_PRIMARY + " flex-1 !text-sm !py-2"}>Submit</button>
            <button type="button" onClick={() => setOpen(false)} className={BTN_GHOST + " !text-sm !py-2"}>Cancel</button>
          </div>
        </form>
      </RightDrawer>
    </div>
  );
};
