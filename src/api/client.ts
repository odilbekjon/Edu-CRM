// API klienti.
// VITE_API_URL berilmasa — backend yo'q: ma'lumotlar brauzer ichidagi demo bazadan olinadi (src/api/mock).
// VITE_API_URL berilsa (masalan: https://api.sizning-domen.uz/api yoki "/api" — Vercel rewrite orqali) — haqiqiy backendga so'rov yuboriladi.
//
// Qo'shimcha sozlamalar (ixtiyoriy, .env):
//   VITE_API_COOKIES=true   — login/refresh/logout so'rovlari cookie bilan (httpOnly refresh token) yuboriladi (credentials: include)
//   VITE_API_REFRESH=off    — 401 bo'lganda avtomatik POST /auth/refresh urinishi o'chiriladi
import { ApiError } from "./errors";
import { MOCK_DB_CHANGED_EVENT } from "./mock/events";

// Demo baza (routes + seed) faqat demo rejimda yuklanadi: VITE_API_URL berilgan production build'ga demo ma'lumotlar tushmaydi
const loadMock = () => import("./mock/routes");

const RAW_URL = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
export const USE_MOCK = !RAW_URL;
const API_URL = RAW_URL ? RAW_URL.replace(/\/$/, "") : "";
const USE_COOKIES = String(import.meta.env.VITE_API_COOKIES ?? "").toLowerCase() === "true";
const USE_REFRESH = String(import.meta.env.VITE_API_REFRESH ?? "").toLowerCase() !== "off";
const TOKEN_KEY = "crm_token";
const REQUEST_TIMEOUT_MS = 30_000;

export const tokenStore = {
  get: () => {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (token: string) => {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      /* private mode */
    }
  },
  clear: () => {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* private mode */
    }
  },
};

export { ApiError, MOCK_DB_CHANGED_EVENT };

/** 401 bo'lganda AuthContext tinglaydigan hodisa */
export const AUTH_EXPIRED_EVENT = "crm:auth-expired";

/** Demo ma'lumotlarni boshlang'ich holatga qaytaradi va sahifani yangilaydi (faqat demo rejimda). Konsolda: `resetDemo()` */
export async function resetDemoData() {
  if (!USE_MOCK) return;
  const { resetMockDb } = await import("./mock/store");
  resetMockDb();
  window.location.reload();
}
if (USE_MOCK && typeof window !== "undefined") Object.assign(window, { resetDemo: resetDemoData });

type Query = Record<string, string | number | boolean | undefined | null>;

const expire = () => {
  tokenStore.clear();
  window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
};

/** Login so'rovining o'zida 401 — "parol noto'g'ri", sessiya tugagani emas */
const isLogin = (path: string) => path.startsWith("/auth/login");

const STATUS_TEXT: Record<number, string> = {
  400: "So'rov noto'g'ri",
  401: "Avtorizatsiya talab qilinadi",
  403: "Bu amal uchun ruxsat yo'q",
  404: "Topilmadi",
  409: "Ma'lumotlar ziddiyati yuz berdi",
  413: "Yuborilgan ma'lumot juda katta",
  422: "Ma'lumotlar noto'g'ri",
  429: "Juda ko'p so'rov yuborildi. Biroz kutib, qayta urinib ko'ring.",
};
const statusText = (status: number) =>
  STATUS_TEXT[status] ?? (status >= 500 ? "Server xatosi. Keyinroq qayta urinib ko'ring." : `Xatolik (${status})`);

/**
 * Server xatosini ApiError'ga o'giradi. Qo'llab-quvvatlanadigan shakllar:
 *   { error: "Matn", details?: [{ field, message }] }              — shartnoma (docs/BACKEND_PLAN.md)
 *   { statusCode, message: string | string[], error: "Bad Request" } — NestJS standart shakli
 */
function toApiError(status: number, data: unknown): ApiError {
  const d = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  const nest = typeof d.statusCode === "number";
  let message: string | undefined;
  let details: Array<{ field: string; message: string }> | undefined;

  if (Array.isArray(d.details)) {
    details = d.details
      .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
      .map((x) => ({ field: String(x.field ?? ""), message: String(x.message ?? "") }));
  }
  if (nest) {
    if (Array.isArray(d.message)) details = d.message.map((m) => ({ field: "", message: String(m) }));
    else if (typeof d.message === "string") message = d.message;
  } else if (typeof d.error === "string" && d.error) {
    message = d.error;
  }
  return new ApiError(status, message || statusText(status), details && details.length ? details : undefined);
}

function buildUrl(path: string, query?: Query): string {
  // Ikkinchi argument: API_URL nisbiy bo'lsa ("/api") ham ishlashi uchun
  const url = new URL(`${API_URL}${path}`, window.location.origin);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
    }
  }
  return url.toString();
}

async function send(method: string, path: string, body: unknown, query: Query | undefined, token: string | null): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(buildUrl(path, query), {
      method,
      headers: {
        ...(body !== undefined && { "Content-Type": "application/json" }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: USE_COOKIES && path.startsWith("/auth/") ? "include" : "same-origin",
      signal: ctrl.signal,
    });
  } catch {
    if (ctrl.signal.aborted) throw new ApiError(0, "Server javob bermadi (vaqt tugadi). Qayta urinib ko'ring.");
    throw new ApiError(0, "Serverga ulanib bo'lmadi. Internet yoki server holatini tekshiring.");
  } finally {
    clearTimeout(timer);
  }
}

/** Access token muddati tugaganda yangisini olish (bir vaqtda ko'p 401 bo'lsa ham faqat bitta so'rov ketadi) */
let refreshing: Promise<boolean> | null = null;
function refreshToken(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const res = await send("POST", "/auth/refresh", {}, undefined, null);
        if (!res.ok) return false;
        const data = (await res.json().catch(() => null)) as { token?: string } | null;
        if (!data?.token) return false;
        tokenStore.set(data.token);
        return true;
      } catch {
        return false;
      }
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

async function request<T>(method: string, path: string, body?: unknown, query?: Query, retried = false): Promise<T> {
  if (USE_MOCK) {
    try {
      const q: Record<string, string> = {};
      for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== null && v !== "") q[k] = String(v);
      const { mockRequest } = await loadMock();
      return mockRequest(method, path, body, q, tokenStore.get()) as T;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401 && tokenStore.get() && !isLogin(path)) expire();
      throw e;
    }
  }

  const token = tokenStore.get();
  const res = await send(method, path, body, query, token);

  if (res.status === 401 && token && !isLogin(path) && !path.startsWith("/auth/refresh")) {
    // Avval jim yangilashga urinamiz; bo'lmasa sessiya tugagan
    const canRefresh = USE_REFRESH && !retried && !path.startsWith("/auth/logout");
    if (canRefresh && (await refreshToken())) return request<T>(method, path, body, query, true);
    expire();
  }

  if (res.status === 204) return undefined as T;

  const data = await res.json().catch(() => null);
  if (!res.ok) throw toApiError(res.status, data);
  return data as T;
}

export const http = {
  get: <T>(path: string, query?: Query) => request<T>("GET", path, undefined, query),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body ?? {}),
  put: <T>(path: string, body?: unknown) => request<T>("PUT", path, body ?? {}),
  patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, body ?? {}),
  delete: <T = void>(path: string) => request<T>("DELETE", path),
};

/** Xatodan foydalanuvchiga ko'rsatiladigan matn */
export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    const first = e.details?.[0];
    return first?.message ? `${e.message}: ${first.message}` : e.message;
  }
  return e instanceof Error ? e.message : "Noma'lum xatolik";
}
