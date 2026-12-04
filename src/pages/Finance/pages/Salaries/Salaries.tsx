import { useMemo, useState } from "react";
import { FiSettings, FiChevronUp, FiChevronDown, FiCalendar } from "react-icons/fi";
import { useData } from "../../../../Context/DataContext";
import { useAuth } from "../../../../Context/AuthContext";
import { useServerDoc } from "../../../../api/useServerDoc";
import { PreviewNotice } from "../../../Settings/common";
import { BTN_GHOST, BTN_PRIMARY, CARD_CLS, fmtDate, localISO, monthKey } from "../../lib";
import { Field, PageTitle, SelectInput, TextInput } from "../../ui";

// ---------- Types ----------
type SalaryType =
  | "Fixed"
  | "Fixed amount per student (per month)"
  | "Percentage from Course (Discount) price per student (per month)"
  | "Percentage from student payment";

type CalcTarget = "teacher" | "course" | "group" | "student";

interface SalaryRow {
  id: number;
  calcSetting: string;
  salaryType: SalaryType;
  amount: string;
  course: string;
  group: string;
  teacher: string;
  student: string;
  createdBy: string;
  updatedAt: string;
}

const SALARY_TYPES: SalaryType[] = [
  "Fixed",
  "Fixed amount per student (per month)",
  "Percentage from Course (Discount) price per student (per month)",
  "Percentage from student payment",
];

const CALC_SETTINGS: Array<{ label: string; target: CalcTarget | null }> = [
  { label: "All teachers", target: null },
  { label: "Specific teacher", target: "teacher" },
  { label: "Specific course", target: "course" },
  { label: "Specific group", target: "group" },
  { label: "Specific student", target: "student" },
];

const TARGET_LABEL: Record<CalcTarget, string> = {
  teacher: "Teacher", course: "Course", group: "Group", student: "Student",
};

const isPercent = (t: SalaryType) => t.startsWith("Percentage");

/** Qiymatni tekshiradi: musbat son, foizlar uchun 100 dan oshmasligi kerak. Xato bo'lsa matn qaytaradi. */
const validateAmount = (raw: string, type: SalaryType): string | undefined => {
  const n = Number(raw);
  if (raw.trim() === "" || !Number.isFinite(n) || n <= 0) return "Enter a value greater than 0";
  if (isPercent(type) && n > 100) return "Percentage cannot exceed 100";
  return undefined;
};

interface SalaryDoc { rows: SalaryRow[] }
const EMPTY_DOC: SalaryDoc = { rows: [] };

export const Salaries = () => {
  const { teachers, courses, groups, apiStudents } = useData();
  const { user } = useAuth();
  const [settingsOpen, setSettingsOpen] = useState(true);

  // Section 1
  const [defaultCalcValue, setDefaultCalcValue] = useState("");
  const [defaultSalaryType, setDefaultSalaryType] = useState<SalaryType>("Fixed");
  const [defaultError, setDefaultError] = useState<string>();

  // Section 2
  const [calcSetting, setCalcSetting] = useState("");
  const [target, setTarget] = useState("");
  const [calcValue2, setCalcValue2] = useState("");
  const [salaryType2, setSalaryType2] = useState<SalaryType>("Fixed");
  const [errors2, setErrors2] = useState<{ setting?: string; target?: string; value?: string }>({});

  // Real rejimda qoidalar server omborida (salaries), demo rejimda faqat shu sahifa ochiq turguncha xotirada
  const { value: salaryDoc, update: updateDoc } = useServerDoc<SalaryDoc>({ serverKey: "salaries", kind: "object", initial: EMPTY_DOC });
  const rows = Array.isArray(salaryDoc.rows) ? salaryDoc.rows : EMPTY_DOC.rows;
  const setRows = (fn: (prev: SalaryRow[]) => SalaryRow[]) =>
    updateDoc((d) => ({ ...d, rows: fn(Array.isArray(d.rows) ? d.rows : []) }));
  const [monthDate, setMonthDate] = useState(monthKey());

  const setting = CALC_SETTINGS.find((s) => s.label === calcSetting);
  const targetKind = setting?.target ?? null;
  const targetOptions = useMemo(() => {
    switch (targetKind) {
      case "teacher": return teachers.map((t) => t.fullName);
      case "course": return courses.map((c) => c.name);
      case "group": return groups.map((g) => g.name);
      case "student": return apiStudents.map((s) => s.fullName);
      default: return [];
    }
  }, [targetKind, teachers, courses, groups, apiStudents]);

  const base = () => ({
    id: Date.now() + Math.random(),
    course: "", group: "", teacher: "", student: "",
    createdBy: user?.fullName ?? "—",
    updatedAt: fmtDate(localISO()),
  });

  const handleAddDefault = () => {
    const err = validateAmount(defaultCalcValue, defaultSalaryType);
    setDefaultError(err);
    if (err) return;
    const row: SalaryRow = { ...base(), calcSetting: "Default", salaryType: defaultSalaryType, amount: defaultCalcValue };
    if (setRows((prev) => [...prev, row])) setDefaultCalcValue("");
  };

  const handleAddIndividual = () => {
    const next: typeof errors2 = {};
    if (!calcSetting) next.setting = "Select an option";
    if (targetKind && !target) next.target = "Select an option";
    const err = validateAmount(calcValue2, salaryType2);
    if (err) next.value = err;
    setErrors2(next);
    if (Object.keys(next).length) return;
    const row: SalaryRow = { ...base(), calcSetting, salaryType: salaryType2, amount: calcValue2 };
    if (targetKind === "teacher") row.teacher = target;
    if (targetKind === "course") row.course = target;
    if (targetKind === "group") row.group = target;
    if (targetKind === "student") row.student = target;
    if (!setRows((prev) => [...prev, row])) return;
    setCalcSetting("");
    setTarget("");
    setCalcValue2("");
  };

  const handleDelete = (id: number) => setRows((prev) => prev.filter((r) => r.id !== id));

  const stepBadge = "w-10 h-10 rounded-lg bg-[color:var(--primary)] flex items-center justify-center text-white font-bold text-lg flex-shrink-0";
  const th = "text-left px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted whitespace-nowrap";
  const typeOptions = SALARY_TYPES.map((t) => ({ value: t, label: t }));

  return (
    <div className="p-4 sm:p-6">
      <PageTitle title="Salaries" />

      <PreviewNotice server="Salary rules are saved on the server, but salary calculation is not available yet (coming soon).">
        Salary rules are kept only until you leave this page, and salary calculation is not available yet (coming soon).
      </PreviewNotice>

      {/* Settings card */}
      <div className={CARD_CLS}>
        <div className="flex items-center justify-between px-5 py-3 border-b border-line">
          <button
            type="button"
            className="flex items-center gap-2 text-body font-medium text-sm hover:text-ink transition-colors"
            onClick={() => setSettingsOpen((o) => !o)}
            aria-expanded={settingsOpen}
          >
            <FiSettings size={15} />
            <span>Setting salaries</span>
            {settingsOpen ? <FiChevronUp size={15} /> : <FiChevronDown size={15} />}
          </button>
        </div>

        {settingsOpen && (
          <div className="px-4 sm:px-6 py-5 flex flex-col gap-6">
            {/* ---- Step 1 ---- */}
            <div>
              <div className="flex items-center gap-4 mb-4">
                <div className={stepBadge}>1</div>
                <p className="text-body text-base">Please set default value for salary calculation</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-[1fr_minmax(0,2fr)_auto] gap-3 items-end">
                <Field label="Calc value" error={defaultError}>
                  <TextInput
                    type="number" min="0" value={defaultCalcValue} invalid={!!defaultError}
                    onChange={(v) => { setDefaultCalcValue(v); setDefaultError(undefined); }}
                  />
                </Field>
                <Field label="Salary type">
                  <SelectInput value={defaultSalaryType} onChange={(v) => { setDefaultSalaryType(v as SalaryType); setDefaultError(undefined); }} options={typeOptions} noEmpty />
                </Field>
                <button type="button" onClick={handleAddDefault} className={BTN_GHOST + " !rounded-full !px-6 !py-2 !text-sm"}>Add</button>
              </div>
            </div>

            <div className="border-t border-line" />

            {/* ---- Step 2 ---- */}
            <div>
              <div className="flex items-center gap-4 mb-4">
                <div className={stepBadge}>2</div>
                <p className="text-body text-base">
                  You can set up individual calculations for any teachers / courses / groups / students.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 items-start">
                <Field label="Calc setting" error={errors2.setting}>
                  <SelectInput
                    value={calcSetting} invalid={!!errors2.setting}
                    onChange={(v) => { setCalcSetting(v); setTarget(""); setErrors2({}); }}
                    options={CALC_SETTINGS.map((s) => s.label)} placeholder="Select option"
                  />
                </Field>
                {targetKind && (
                  <Field label={TARGET_LABEL[targetKind]} error={errors2.target}>
                    <SelectInput value={target} invalid={!!errors2.target} onChange={(v) => { setTarget(v); setErrors2((e) => ({ ...e, target: undefined })); }} options={targetOptions} placeholder="Select option" />
                  </Field>
                )}
                <Field label="Calc value" error={errors2.value}>
                  <TextInput type="number" min="0" value={calcValue2} invalid={!!errors2.value} onChange={(v) => { setCalcValue2(v); setErrors2((e) => ({ ...e, value: undefined })); }} />
                </Field>
                <Field label="Salary type">
                  <SelectInput value={salaryType2} onChange={(v) => { setSalaryType2(v as SalaryType); setErrors2((e) => ({ ...e, value: undefined })); }} options={typeOptions} noEmpty />
                </Field>
              </div>
              <div className="mt-3">
                <button type="button" onClick={handleAddIndividual} className={BTN_GHOST + " !rounded-full !px-6 !py-2 !text-sm"}>Add</button>
              </div>
            </div>

            {/* ---- Table ---- */}
            <div className="overflow-x-auto border border-line rounded-lg">
              <table className="min-w-[900px] w-full text-sm">
                <thead>
                  <tr className="border-b border-line bg-surface2">
                    {["Calc setting", "Salary type", "Amount", "Course", "Group", "Teacher", "Student", "Created by", "Updated at", "Actions"].map((col) => (
                      <th key={col} className={th}>{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="text-center py-8 text-muted">No Data</td>
                    </tr>
                  ) : (
                    rows.map((row) => (
                      <tr key={row.id} className="border-b border-line last:border-0 hover:bg-surface2 text-body">
                        <td className="px-4 py-3 whitespace-nowrap">{row.calcSetting}</td>
                        <td className="px-4 py-3 min-w-[200px]">{row.salaryType}</td>
                        <td className="px-4 py-3 whitespace-nowrap">{row.amount}{isPercent(row.salaryType) ? "%" : " UZS"}</td>
                        <td className="px-4 py-3">{row.course || "—"}</td>
                        <td className="px-4 py-3">{row.group || "—"}</td>
                        <td className="px-4 py-3">{row.teacher || "—"}</td>
                        <td className="px-4 py-3">{row.student || "—"}</td>
                        <td className="px-4 py-3">{row.createdBy}</td>
                        <td className="px-4 py-3 whitespace-nowrap">{row.updatedAt}</td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => handleDelete(row.id)}
                            className="text-red-500 hover:text-red-600 text-xs border border-red-300/60 rounded px-2 py-1 hover:bg-red-500/10 transition-colors"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* ---- Bottom bar ---- */}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <div className="relative">
          <FiCalendar className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none" size={14} />
          <input
            type="month"
            aria-label="Month"
            className="border border-line rounded-md px-3 py-2 pl-8 text-sm bg-surface focus:outline-none focus:border-[color:var(--primary)] text-body"
            value={monthDate}
            onChange={(e) => e.target.value && setMonthDate(e.target.value)}
          />
        </div>
        <button type="button" disabled title="Coming soon" className={BTN_PRIMARY + " !rounded-full !px-6 !py-2 !text-sm"}>
          Calculate
        </button>
        <button type="button" disabled title="Coming soon" className={BTN_PRIMARY + " !rounded-full !px-6 !py-2 !text-sm"}>
          Show in teacher's profile
        </button>
        <span className="text-xs text-muted">Coming soon</span>
      </div>
    </div>
  );
};
