import type { ReactNode } from "react";
import { CircularProgress, Pagination } from "@mui/material";
import { FIELD_CLS, BTN_GHOST, fmt } from "./lib";

/** Maydon sarlavhasi */
export const Label = ({ text, required }: { text: string; required?: boolean }) => (
  <span className="block text-[11px] text-muted font-medium mb-1">
    {text}
    {required && <span className="text-red-500"> *</span>}
  </span>
);

/** Label + kontrol (label bosilsa kontrol fokuslanadi) */
export const Field = ({ label, required, error, children }: { label: string; required?: boolean; error?: string; children: ReactNode }) => (
  <label className="block min-w-0">
    <Label text={label} required={required} />
    {children}
    {error && <span className="block text-[11px] text-red-500 mt-1">{error}</span>}
  </label>
);

interface InputProps {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: "text" | "number" | "date" | "month";
  min?: string;
  max?: string;
  ariaLabel?: string;
  invalid?: boolean;
}

export const TextInput = ({ value, onChange, placeholder, type = "text", min, max, ariaLabel, invalid }: InputProps) => (
  <input
    type={type}
    value={value}
    min={min}
    max={max}
    aria-label={ariaLabel}
    aria-invalid={invalid || undefined}
    onChange={(e) => onChange(e.target.value)}
    placeholder={placeholder}
    className={FIELD_CLS + (invalid ? " !border-red-400" : "")}
  />
);

export const SelectInput = ({
  value, onChange, options, placeholder = "Select", ariaLabel, invalid, noEmpty,
}: {
  value: string;
  onChange: (v: string) => void;
  options: Array<string | { value: string; label: string }>;
  placeholder?: string;
  ariaLabel?: string;
  invalid?: boolean;
  /** true bo'lsa bo'sh ("Select") variant ko'rsatilmaydi */
  noEmpty?: boolean;
}) => (
  <select
    value={value}
    aria-label={ariaLabel}
    aria-invalid={invalid || undefined}
    onChange={(e) => onChange(e.target.value)}
    className={FIELD_CLS + " cursor-pointer" + (invalid ? " !border-red-400" : "")}
  >
    {!noEmpty && <option value="">{placeholder}</option>}
    {options.map((o) => {
      const v = typeof o === "string" ? o : o.value;
      const l = typeof o === "string" ? o : o.label;
      return <option key={v} value={v}>{l}</option>;
    })}
  </select>
);

export const SortIcon = ({ active, dir }: { active: boolean; dir: "asc" | "desc" }) => (
  <span aria-hidden className={`ml-1 text-[10px] ${active ? "text-[color:var(--primary)]" : "text-muted"}`}>
    {active ? (dir === "asc" ? "▲" : "▼") : "⇅"}
  </span>
);

/** Sahifa sarlavhasi (+ o'ngda amallar) */
export const PageTitle = ({ title, hint, children }: { title: string; hint?: ReactNode; children?: ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
    <div className="flex items-baseline gap-3 flex-wrap min-w-0">
      <h1 className="text-xl sm:text-2xl font-semibold text-ink">{title}</h1>
      {hint && <span className="text-sm text-muted">{hint}</span>}
    </div>
    {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
  </div>
);

/** Katta ko'rsatkich kartasi */
export const StatCard = ({
  label, value, sub, icon, tone = "primary",
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  icon?: ReactNode;
  tone?: "primary" | "danger" | "success";
}) => {
  const bar = tone === "danger" ? "border-l-red-500" : tone === "success" ? "border-l-green-500" : "border-l-[color:var(--primary)]";
  return (
    <div className={`bg-surface rounded-xl border border-line border-l-[5px] ${bar} px-5 py-4 flex items-center justify-between gap-3 shadow-sm min-w-0`}>
      <div className="min-w-0">
        <p className="text-sm text-muted font-medium mb-1.5">{label}</p>
        <p className="text-2xl sm:text-3xl font-bold text-ink tracking-tight break-words">{value}</p>
        {sub && <p className="text-xs text-muted mt-1.5">{sub}</p>}
      </div>
      {icon && <div className="text-[color:var(--primary)] opacity-80 shrink-0">{icon}</div>}
    </div>
  );
};

/** Yuklanmoqda / xato holati. Hech narsa kerak bo'lmasa null qaytaradi. */
export const LoadState = ({
  loading, error, onRetry, hasData,
}: {
  loading: boolean;
  error: string | null;
  onRetry?: () => void;
  /** Ma'lumot allaqachon bor bo'lsa (qayta yuklash) — to'liq ekran spinner ko'rsatilmaydi */
  hasData?: boolean;
}) => {
  if (error) {
    return (
      <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300/60 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400">
        <span className="min-w-0 break-words">{error}</span>
        {onRetry && (
          <button type="button" onClick={onRetry} className={BTN_GHOST}>
            Retry
          </button>
        )}
      </div>
    );
  }
  if (loading && !hasData) {
    return (
      <div className="flex items-center justify-center gap-3 py-10 text-sm text-muted" role="status">
        <CircularProgress size={20} />
        <span>Loading...</span>
      </div>
    );
  }
  return null;
};

/** Jadval ostidagi "Ko'rsatilmoqda x–y / N" va sahifalash */
export const Pager = ({
  page, pageSize, total, onPage, noun, extra,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
  noun: string;
  extra?: ReactNode;
}) => {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (Math.min(page, pages) - 1) * pageSize + 1;
  const to = Math.min(Math.min(page, pages) * pageSize, total);
  return (
    <div className="flex flex-wrap justify-between items-center gap-3 px-4 py-3 border-t border-line">
      <span className="text-xs text-muted">
        <span>Showing</span>{" "}
        <strong className="text-body">{from}–{to}</strong>{" "}
        <span>of</span>{" "}
        <strong className="text-body">{fmt(total)}</strong>{" "}
        <span>{noun}</span>
        {extra && <> · {extra}</>}
      </span>
      {pages > 1 && (
        <Pagination
          count={pages}
          page={Math.min(page, pages)}
          onChange={(_, v) => onPage(v)}
          size="small"
          shape="rounded"
          siblingCount={0}
          sx={{
            "& .MuiPaginationItem-root": { fontSize: 12, color: "var(--text)" },
            "& .Mui-selected": { backgroundColor: "var(--primary) !important", color: "#fff !important" },
          }}
        />
      )}
    </div>
  );
};

/** Ma'lumot yozuvchi (info) izoh — masalan, "bu bo'lim hali serverga ulanmagan" */
export const Notice = ({ children }: { children: ReactNode }) => (
  <div
    role="note"
    className="mb-4 rounded-xl border px-4 py-3 text-sm leading-relaxed"
    style={{ background: "var(--primary-tint)", borderColor: "var(--border)", color: "var(--text)" }}
  >
    {children}
  </div>
);

/** Jadval bo'sh bo'lganda */
export const EmptyCell = ({ cols, text = "No data" }: { cols: number; text?: string }) => (
  <tr>
    <td colSpan={cols} className="text-center py-10 text-sm text-muted">{text}</td>
  </tr>
);
