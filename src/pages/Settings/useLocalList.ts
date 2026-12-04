import { useCallback, useRef, useState } from "react";

/**
 * Backendda hali tayyor endpoint yo'q bo'limlar (formalar, blog, teglar, dam olish kunlari) uchun
 * brauzer ichidagi (localStorage) ro'yxat. Sahifalar o'rtasida o'tganda yo'qolmaydi.
 */
const read = <T,>(key: string, initial: T[] = []): T[] => {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return initial;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : initial;
  } catch {
    return initial;
  }
};

const write = <T,>(key: string, items: T[]) => {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    /* private mode — ro'yxat faqat sahifa ochiq turguncha saqlanadi */
  }
};

/** initial — kalit hali umuman yozilmagan bo'lsagina ishlatiladi (boshlang'ich ro'yxat) */
export function useLocalList<T extends { id: number }>(key: string, initial: T[] = []) {
  const [items, setItems] = useState<T[]>(() => read<T>(key, initial));
  const ref = useRef(items);

  const update = useCallback(
    (fn: (prev: T[]) => T[]) => {
      const next = fn(ref.current);
      ref.current = next;
      setItems(next);
      write(key, next);
    },
    [key],
  );

  /** Keyingi bo'sh id */
  const nextId = useCallback(() => ref.current.reduce((m, x) => Math.max(m, x.id), 0) + 1, []);

  return { items, update, nextId };
}

/** Bitta yozuvni id bo'yicha o'qiydi (tahrirlash sahifalari uchun) */
export const readLocalItem = <T extends { id: number }>(key: string, id: number): T | undefined =>
  read<T>(key).find((x) => x.id === id);
