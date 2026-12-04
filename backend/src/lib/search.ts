// Qidiruv: mock'dagi `matchesQuery` ning aynan nusxasi (xotirada filtrlash uchun).

/**
 * Telefon yoki ism bo'yicha qidiruv: so'rovdagi raqamlar formatlangan ("(93) 986-66") bo'lsa ham topiladi.
 * `q` oldindan `.trim().toLowerCase()` qilingan bo'lishi kerak.
 */
export const matchesQuery = (q: string, name: string, phone: string): boolean => {
  if (!q) return true;
  if (name.toLowerCase().includes(q)) return true;
  const qd = q.replace(/\D/g, "");
  return phone.includes(qd || q);
};

/** `?q=` qiymatini normallashtiradi: trim + lowercase */
export const normQuery = (q: string | undefined): string => (q ?? "").trim().toLowerCase();
