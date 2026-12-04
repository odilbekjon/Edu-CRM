// Muhit o'zgaruvchilarini o'qish va tekshirish. Noto'g'ri sozlama bilan server ishga tushmaydi.
import { existsSync } from "node:fs";
import path from "node:path";

export type NodeEnv = "development" | "test" | "production";
export type SameSite = "lax" | "strict" | "none";

export interface Config {
  env: NodeEnv;
  isProd: boolean;
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  /** CORS ruxsat etilgan originlar (oxirida "/" siz). `corsAny` — CORS_ORIGIN="*" (har qanday origin) */
  corsOrigins: string[];
  corsAny: boolean;
  /** true bo'lsa va bazada foydalanuvchi bo'lmasa — demo ma'lumotlar yuklanadi */
  seedDemo: boolean;
  /** SEED_DEMO yoqilmagan bo'lsa, birinchi CEO shu ma'lumotlar bilan yaratiladi */
  admin: { phone: string | undefined; password: string | undefined; name: string };
  accessTokenTtl: string;
  accessTokenTtlSeconds: number;
  refreshTokenDays: number;
  bcryptRounds: number;
  cookie: { name: string; path: string; secure: boolean; sameSite: SameSite };
  trustProxy: number | boolean;
  /** "Bugun" va oy chegaralari shu vaqt zonasida hisoblanadi (mock brauzer lokal vaqtidan foydalangan) */
  timezone: string;
  bodyLimit: string;
  rateLimit: { loginPerMinute: number; sensitivePerMinute: number; publicApplicationsPer15Min: number; apiPerMinute: number };
}

type Env = Record<string, string | undefined>;

const TTL_UNITS: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };

export function loadConfig(env: Env = process.env): Config {
  const problems: string[] = [];
  const str = (key: string): string | undefined => {
    const v = env[key]?.trim();
    return v ? v : undefined;
  };
  const int = (key: string, def: number, min: number, max: number): number => {
    const raw = str(key);
    if (raw === undefined) return def;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < min || n > max) {
      problems.push(`${key} ${min}..${max} oralig'idagi butun son bo'lishi kerak (hozir: "${raw}")`);
      return def;
    }
    return n;
  };
  const bool = (key: string, def: boolean): boolean => {
    const raw = str(key)?.toLowerCase();
    if (raw === undefined) return def;
    if (["1", "true", "yes", "on"].includes(raw)) return true;
    if (["0", "false", "no", "off"].includes(raw)) return false;
    problems.push(`${key} true yoki false bo'lishi kerak (hozir: "${raw}")`);
    return def;
  };

  const nodeEnv = (str("NODE_ENV") ?? "development") as NodeEnv;
  if (!["development", "test", "production"].includes(nodeEnv)) problems.push(`NODE_ENV noto'g'ri: "${nodeEnv}"`);
  const isProd = nodeEnv === "production";

  const databaseUrl = str("DATABASE_URL");
  if (!databaseUrl) problems.push("DATABASE_URL kerak (postgresql://user:pass@host:5432/db)");

  const jwtSecret = str("JWT_SECRET");
  if (!jwtSecret) problems.push("JWT_SECRET kerak");
  else if (jwtSecret.length < (isProd ? 32 : 16)) problems.push(`JWT_SECRET juda qisqa (kamida ${isProd ? 32 : 16} belgi)`);
  else if (isProd && /change-me|dev-only/i.test(jwtSecret)) problems.push("JWT_SECRET namunadagi (.env.example) qiymat bo'lmasligi kerak — tasodifiy uzun qiymat bering");

  const corsRaw = str("CORS_ORIGIN");
  const corsList = (corsRaw ?? (isProd ? "" : "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173"))
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  const corsAny = corsList.includes("*");

  const ttl = str("ACCESS_TOKEN_TTL") ?? "1h";
  const ttlMatch = /^(\d+)([smhd])$/.exec(ttl);
  let accessTokenTtlSeconds = 3600;
  if (!ttlMatch || Number(ttlMatch[1]) < 1) problems.push(`ACCESS_TOKEN_TTL "30m", "1h", "7d" kabi bo'lishi kerak (hozir: "${ttl}")`);
  else accessTokenTtlSeconds = Number(ttlMatch[1]) * TTL_UNITS[ttlMatch[2]];

  const sameSiteRaw = (str("COOKIE_SAMESITE") ?? (isProd ? "none" : "lax")).toLowerCase();
  if (!["lax", "strict", "none"].includes(sameSiteRaw)) problems.push(`COOKIE_SAMESITE lax | strict | none bo'lishi kerak (hozir: "${sameSiteRaw}")`);
  const sameSite = (["lax", "strict", "none"].includes(sameSiteRaw) ? sameSiteRaw : "lax") as SameSite;
  const secure = bool("COOKIE_SECURE", isProd);
  if (sameSite === "none" && !secure) problems.push('COOKIE_SAMESITE="none" faqat COOKIE_SECURE=true bilan ishlaydi (HTTPS kerak)');

  const timezone = str("APP_TIMEZONE") ?? "Asia/Tashkent";
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: timezone });
  } catch {
    problems.push(`APP_TIMEZONE noma'lum vaqt zonasi: "${timezone}"`);
  }

  const trustRaw = str("TRUST_PROXY");
  let trustProxy: number | boolean = isProd ? 1 : false;
  if (trustRaw !== undefined) {
    if (/^\d+$/.test(trustRaw)) trustProxy = Number(trustRaw);
    else if (["true", "false"].includes(trustRaw.toLowerCase())) trustProxy = trustRaw.toLowerCase() === "true";
    else problems.push(`TRUST_PROXY son yoki true/false bo'lishi kerak (hozir: "${trustRaw}")`);
  }

  const config: Config = {
    env: nodeEnv,
    isProd,
    port: int("PORT", 4000, 1, 65535),
    databaseUrl: databaseUrl ?? "",
    jwtSecret: jwtSecret ?? "",
    corsOrigins: corsList.filter((o) => o !== "*"),
    corsAny,
    seedDemo: bool("SEED_DEMO", false),
    admin: { phone: str("ADMIN_PHONE"), password: str("ADMIN_PASSWORD"), name: str("ADMIN_NAME") ?? "Administrator" },
    accessTokenTtl: ttl,
    accessTokenTtlSeconds,
    refreshTokenDays: int("REFRESH_TOKEN_DAYS", 30, 1, 365),
    bcryptRounds: int("BCRYPT_ROUNDS", 10, 4, 15),
    cookie: { name: "crm_refresh", path: "/api/auth", secure, sameSite },
    trustProxy,
    timezone,
    bodyLimit: str("BODY_LIMIT") ?? "256kb",
    rateLimit: {
      loginPerMinute: int("LOGIN_RATE_LIMIT", 10, 1, 100_000),
      sensitivePerMinute: int("SENSITIVE_RATE_LIMIT", 10, 1, 100_000),
      publicApplicationsPer15Min: int("PUBLIC_APPLICATIONS_RATE_LIMIT", 10, 1, 100_000),
      apiPerMinute: int("API_RATE_LIMIT", 600, 1, 1_000_000),
    },
  };

  if (problems.length) {
    throw new Error(`Muhit sozlamalari noto'g'ri:\n${problems.map((p) => ` - ${p}`).join("\n")}`);
  }
  return config;
}

/** Lokal ishlab chiqishda backend/.env faylini o'qiydi (mavjud muhit o'zgaruvchilarini O'ZGARTIRMAYDI). Testda o'qilmaydi. */
function loadDotEnv() {
  if (process.env.NODE_ENV === "test") return;
  const file = path.resolve(__dirname, "..", ".env");
  if (existsSync(file)) process.loadEnvFile(file);
}

function boot(): Config {
  loadDotEnv();
  try {
    return loadConfig();
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    if (process.env.NODE_ENV === "test") throw e;
    process.exit(1);
  }
}

export const config: Config = boot();
