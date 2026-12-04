import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "../Context/ToastContext";
import { USE_MOCK, errorMessage } from "./client";
import { appDataApi, type ApiAppData } from "./index";

/**
 * Bitta "hujjat" (massiv yoki obyekt) ni saqlash uchun umumiy hook.
 *
 * - Real rejim (VITE_API_URL): hujjat serverdan (`GET /app-data/:key`) yuklanadi, o'zgarishlar ~400 ms kechikish bilan
 *   (debounce) `PUT /app-data/:key` orqali yoziladi, sahifadan chiqqanda darhol yoziladi. Mahalliy holat darhol
 *   yangilanadi (optimistic); saqlash muvaffaqiyatsiz bo'lsa xato toast ko'rsatiladi.
 *   Birinchi yuklash tugamaguncha o'zgartirishga ruxsat yo'q — aks holda serverdagi qiymat boshlang'ich ro'yxat
 *   bilan ustidan yozilib ketardi.
 * - Demo rejim: `localKey` berilsa localStorage'da (avvalgidek, darhol), berilmasa faqat xotirada.
 */

type Kind = "array" | "object";

export interface ServerDocOptions<T> {
  /** Serverdagi kalit: holidays, group_comments:5, ... */
  serverKey: string;
  /** Qiymat turi: serverda hech narsa yo'q (yoki shakli noto'g'ri) bo'lsa `initial` ishlatiladi */
  kind: Kind;
  initial: T;
  /** Demo rejimda localStorage kaliti. Berilmasa demo rejimda faqat xotirada saqlanadi */
  localKey?: string;
  /** false bo'lsa o'zgarishlar o'zi yozilmaydi — `save()` chaqirilganda yoziladi (Save tugmali sozlama formalari) */
  autoSave?: boolean;
  /** false bo'lsa (masalan, id hali noma'lum/yaroqsiz) real rejimda serverga umuman murojaat qilinmaydi */
  enabled?: boolean;
}

export interface ServerDoc<T> {
  value: T;
  /** Joriy qiymat (render kutmasdan): masalan, keyingi id'ni hisoblash uchun */
  getValue: () => T;
  /** O'zgartirishni qo'llaydi. Qo'llanmasa (hali yuklanmagan) false qaytaradi va xabar ko'rsatadi */
  update: (fn: (prev: T) => T) => boolean;
  /** Serverdan yuklash tugadi (demo rejimda doim true) */
  loaded: boolean;
  loadError: boolean;
  reload: () => void;
  /** Kutilayotgan o'zgarishni darhol yozadi. Muvaffaqiyatli bo'lsa (yoki yozadigan narsa yo'q bo'lsa) true */
  save: () => Promise<boolean>;
}

const SAVE_DELAY_MS = 400;

const matches = (v: unknown, kind: Kind): boolean =>
  kind === "array" ? Array.isArray(v) : !!v && typeof v === "object" && !Array.isArray(v);

const readLocal = <T,>(key: string, kind: Kind, initial: T): T => {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return initial;
    const parsed: unknown = JSON.parse(raw);
    return matches(parsed, kind) ? (parsed as T) : initial;
  } catch {
    return initial;
  }
};

const writeLocal = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode yoki xotira to'lgan — qiymat faqat sahifa ochiq turguncha saqlanadi */
  }
};

/**
 * Kalit bo'yicha ketma-ket saqlash: yangi yozuv oldingisi tugagach yuboriladi, shuningdek sahifaga qaytganda
 * (GET) tugallanmagan PUT'ni kutamiz — aks holda eski qiymat o'qilib qolishi mumkin.
 */
const inflight = new Map<string, Promise<void>>();
const settled = (key: string): Promise<void> => inflight.get(key) ?? Promise.resolve();

function putDoc(key: string, value: unknown): Promise<void> {
  const prev = inflight.get(key);
  const run = (async () => {
    if (prev) await prev;
    await appDataApi.put(key, value);
  })();
  const tail: Promise<void> = run
    .catch(() => undefined)
    .finally(() => {
      if (inflight.get(key) === tail) inflight.delete(key);
    });
  inflight.set(key, tail);
  return run;
}

/** Bir vaqtda bir xil kalit uchun ikkita GET ketmasligi uchun (masalan, ikki marta o'rnatilgan effekt) */
const loading = new Map<string, Promise<ApiAppData<unknown>>>();
function getDoc(key: string): Promise<ApiAppData<unknown>> {
  let req = loading.get(key);
  if (!req) {
    req = appDataApi.get(key).finally(() => loading.delete(key));
    loading.set(key, req);
  }
  return req;
}

interface Sync {
  schedule: (value: unknown) => void;
  flush: () => Promise<boolean>;
}

function createSync(key: string, autoSave: boolean, onError: (e: unknown) => void): Sync {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let dirty = false;
  let latest: unknown;

  const flush = async (): Promise<boolean> => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
    if (!dirty) return true;
    dirty = false;
    try {
      await putDoc(key, latest);
      return true;
    } catch (e) {
      dirty = true; // keyingi o'zgarish yoki save() qayta urinadi
      onError(e);
      return false;
    }
  };

  return {
    schedule: (value) => {
      latest = value;
      dirty = true;
      if (!autoSave) return;
      if (timer !== undefined) clearTimeout(timer);
      timer = setTimeout(() => void flush(), SAVE_DELAY_MS);
    },
    flush,
  };
}

export function useServerDoc<T extends object>(opts: ServerDocOptions<T>): ServerDoc<T> {
  const { serverKey, kind, localKey, autoSave = true, enabled = true } = opts;
  const { toast } = useToast();

  const initialRef = useRef(opts.initial);
  initialRef.current = opts.initial;

  const [value, setValue] = useState<T>(() => (USE_MOCK && localKey ? readLocal(localKey, kind, opts.initial) : opts.initial));
  const [loaded, setLoaded] = useState(USE_MOCK);
  const [loadError, setLoadError] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const valueRef = useRef(value);
  const loadedRef = useRef(USE_MOCK);
  const syncRef = useRef<Sync | null>(null);
  const firstRun = useRef(true);

  useEffect(() => {
    const first = firstRun.current;
    firstRun.current = false;

    // ── Demo rejim: localStorage (yoki faqat xotira) ──
    if (USE_MOCK) {
      if (!first) {
        const v = localKey ? readLocal(localKey, kind, initialRef.current) : initialRef.current;
        valueRef.current = v;
        setValue(v);
      }
      return;
    }

    // ── Real rejim: server ──
    let cancelled = false;
    loadedRef.current = false;
    setLoaded(false);
    setLoadError(false);
    if (!first) {
      valueRef.current = initialRef.current;
      setValue(initialRef.current);
    }

    if (!enabled) return;

    const sync = createSync(serverKey, autoSave, (e) => toast(`Saqlab bo'lmadi: ${errorMessage(e)}`, "error"));
    syncRef.current = sync;

    void (async () => {
      await settled(serverKey);
      try {
        const res = await getDoc(serverKey);
        if (cancelled) return;
        const next = matches(res.value, kind) ? (res.value as T) : initialRef.current;
        valueRef.current = next;
        setValue(next);
        loadedRef.current = true;
        setLoaded(true);
      } catch (e) {
        if (cancelled) return;
        setLoadError(true);
        toast(`Ma'lumotlarni yuklab bo'lmadi: ${errorMessage(e)}`, "error");
      }
    })();

    // Brauzer oynasi/tabi yopilayotganda ham kutilayotgan o'zgarishni jo'natishga urinamiz
    const onHide = () => {
      if (document.visibilityState === "hidden" && autoSave) void sync.flush();
    };
    document.addEventListener("visibilitychange", onHide);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onHide);
      if (autoSave) void sync.flush(); // sahifadan chiqilganda kutilayotgan o'zgarish yo'qolmasin
      if (syncRef.current === sync) syncRef.current = null;
    };
  }, [serverKey, localKey, kind, autoSave, enabled, reloadTick, toast]);

  const update = useCallback(
    (fn: (prev: T) => T): boolean => {
      if (!loadedRef.current) {
        toast("Ma'lumotlar hali yuklanmadi. Biroz kutib, qayta urinib ko'ring.", "warning");
        return false;
      }
      const next = fn(valueRef.current);
      valueRef.current = next;
      setValue(next);
      if (USE_MOCK) {
        if (localKey) writeLocal(localKey, next);
      } else {
        syncRef.current?.schedule(next);
      }
      return true;
    },
    [localKey, toast],
  );

  const getValue = useCallback(() => valueRef.current, []);
  const reload = useCallback(() => setReloadTick((n) => n + 1), []);
  const save = useCallback(async () => (syncRef.current ? syncRef.current.flush() : true), []);

  return { value, getValue, update, loaded, loadError, reload, save };
}
