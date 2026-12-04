import { useCallback, useMemo } from "react";
import { USE_MOCK } from "../../api";
import { useServerDoc } from "../../api/useServerDoc";
import { useToast } from "../../Context/ToastContext";

const NO_DOC: Record<string, unknown> = {};
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/**
 * "Save" tugmali sozlama formalari uchun. Real rejimda (VITE_API_URL) sozlama server omborida (`/app-data/<serverKey>`)
 * saqlanadi: forma serverdan to'ldiriladi, "Save" bosilganda yoziladi. Demo rejimda faqat xotirada (avvalgidek),
 * `enabled` false — sahifa "Coming soon" tugmasini ko'rsatadi.
 *
 * `section` — bitta hujjat (masalan general_settings) ichidagi bo'lim nomi; null bo'lsa hujjatning o'zi.
 * `defaults` — modul darajasidagi doimiy obyekt bo'lishi kerak. Parollar/tokenlar bu hook orqali saqlanmasligi kerak.
 */
export function useSettingsSection<T extends object>(serverKey: string, section: string | null, defaults: T) {
  const { toast } = useToast();
  const doc = useServerDoc<Record<string, unknown>>({ serverKey, kind: "object", initial: NO_DOC, autoSave: false });
  const { update, save: saveDoc } = doc;

  const raw = section ? doc.value[section] : doc.value;
  const value = useMemo(() => ({ ...defaults, ...(isObject(raw) ? raw : {}) }) as T, [defaults, raw]);

  const patch = useCallback(
    (p: Partial<T>) =>
      update((prev) => {
        const cur = section ? prev[section] : prev;
        const merged = { ...defaults, ...(isObject(cur) ? cur : {}), ...p };
        return section ? { ...prev, [section]: merged } : merged;
      }),
    [update, section, defaults],
  );

  const save = useCallback(async () => {
    if (await saveDoc()) toast("Saqlandi", "success");
  }, [saveDoc, toast]);

  return { value, patch, save, enabled: !USE_MOCK, loaded: doc.loaded };
}
