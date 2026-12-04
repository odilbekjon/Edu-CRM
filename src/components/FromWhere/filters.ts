// Leadlar filtr paneli (FromWhere) va Leads doskasi uchun umumiy tur

export interface LeadFilters {
  search: string;
  /** Manba ("Instagram", "Telegram" ...) — bo'sh = hammasi */
  source: string;
  /** Kurs id (matn ko'rinishida) — bo'sh = hammasi */
  course: string;
  /** Yaratilgan sana oralig'i, "YYYY-MM-DD" */
  from: string;
  to: string;
  /** false = faol leadlar (new/contacted/trial), true = yopilganlar (converted/lost) */
  closed: boolean;
}

export const EMPTY_LEAD_FILTERS: LeadFilters = { search: "", source: "", course: "", from: "", to: "", closed: false };

/** Qidiruv/filtr (yopiq/faol ko'rinishdan tashqari) ishlatilganmi */
export const hasLeadFilters = (f: LeadFilters): boolean => Boolean(f.search.trim() || f.source || f.course || f.from || f.to);
