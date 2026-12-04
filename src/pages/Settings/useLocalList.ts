import { useCallback } from "react";
import { useServerDoc } from "../../api/useServerDoc";

/**
 * Formalar, blog, teglar, dam olish kunlari va arxiv sabablari ro'yxati.
 * Real rejimda (VITE_API_URL) server omborida (`/app-data/<kalit>`), demo rejimda brauzer localStorage'ida saqlanadi.
 * Sahifalar o'rtasida o'tganda yo'qolmaydi.
 */
const SERVER_KEYS: Record<string, string> = {
  crm_holidays: "holidays",
  crm_archive_reasons: "archive_reasons",
  crm_forms: "forms",
  crm_blog: "blog",
  crm_tags: "tags",
};

/**
 * key — localStorage kaliti (demo rejim). initial — kalit hali umuman yozilmagan bo'lsagina ishlatiladi (boshlang'ich ro'yxat).
 * `update` o'zgartirishni qo'llamasa (real rejimda ro'yxat hali yuklanmagan) false qaytaradi.
 */
export function useLocalList<T extends { id: number }>(key: string, initial: T[] = []) {
  const { value, getValue, update, loaded, loadError, reload } = useServerDoc<T[]>({
    serverKey: SERVER_KEYS[key] ?? key.replace(/^crm_/, ""),
    localKey: key,
    kind: "array",
    initial,
  });

  /** Keyingi bo'sh id */
  const nextId = useCallback(() => getValue().reduce((m, x) => Math.max(m, x.id), 0) + 1, [getValue]);

  return { items: value, update, nextId, loaded, loadError, reload };
}
