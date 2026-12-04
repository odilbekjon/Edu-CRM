import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "../../api";

/** Pul: 1 250 000 */
export const fmt = (n: number) => (Number.isFinite(n) ? n : 0).toLocaleString("ru-RU");
/** Pul: 1 250 000 UZS */
export const fmtUZS = (n: number) => `${fmt(n)} UZS`;
/** "2026-05-14" -> "14.05.2026" */
export const fmtDate = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split("-").reverse().join(".") : "—");

const pad = (n: number) => String(n).padStart(2, "0");

/** Qurilmaning mahalliy sanasi (UTC emas): "2026-05-14" */
export const localISO = (d: Date = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Joriy oyning birinchi kuni */
export const monthStartISO = (d: Date = new Date()) => localISO(new Date(d.getFullYear(), d.getMonth(), 1));
/** "2026-05" */
export const monthKey = (d: Date = new Date()) => localISO(d).slice(0, 7);
/** "2026-02" -> { from: "2026-02-01", to: "2026-02-28" } */
export const monthRange = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  return { from: `${month}-01`, to: `${month}-${pad(last)}` };
};

export const PAGE_SIZE = 20;

/** Matn qidiruvi uchun: kichik harf, faqat harf/raqam */
export const norm = (s: string) => s.toLowerCase().trim();
export const digitsOnly = (s: string) => s.replace(/\D/g, "");

/**
 * API chaqirig'ini yuklaydi. Yuklanish/xato holatini va qayta yuklashni (reload) beradi.
 * deps o'zgarsa qayta yuklanadi; eski javoblar (poyga holati) e'tiborga olinmaydi.
 */
export function useLoad<T>(fetcher: () => Promise<T>, deps: ReadonlyArray<unknown> = []) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetcherRef
      .current()
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setError(null);
      })
      .catch((e) => {
        if (!cancelled) setError(errorMessage(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, ...deps]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, loading, error, reload };
}

/* ───────── Umumiy Tailwind sinflari (CSS o'zgaruvchilar — dark rejimga mos) ───────── */
export const FIELD_CLS =
  "w-full border border-line rounded-md px-2.5 py-[7px] text-xs text-body bg-surface placeholder:text-muted focus:outline-none focus:border-[color:var(--primary)] focus:ring-1 focus:ring-[color:var(--primary)] disabled:opacity-60";
export const BTN_PRIMARY =
  "inline-flex items-center justify-center gap-1.5 bg-[color:var(--primary)] text-white rounded-md px-4 py-[7px] text-xs font-semibold hover:bg-[color:var(--primary-dark)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--primary)] focus-visible:ring-offset-1";
export const BTN_GHOST =
  "inline-flex items-center justify-center gap-1.5 border border-line rounded-md px-4 py-[7px] text-xs font-medium text-muted bg-surface hover:bg-surface2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--primary)]";
export const CARD_CLS = "bg-surface rounded-xl border border-line shadow-sm";
