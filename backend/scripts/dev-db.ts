/**
 * Lokal ishlab chiqish uchun haqiqiy PostgreSQL (Docker/psql kerak emas): `embedded-postgres` orqali.
 * Ishga tushirish: `npm run db:dev` — ma'lumotlar `backend/.pgdata` ichida saqlanadi (gitignore'da).
 * Ctrl+C bilan to'xtatiladi. Keyin boshqa terminalda: `npm run migrate:deploy && npm run seed:demo && npm run dev`.
 */
import { existsSync } from "node:fs";
import path from "node:path";

const PORT = Number(process.env.PGPORT ?? 54329);
const USER = "postgres";
const PASSWORD = "postgres";
const DB_NAME = "edu_crm";
const DATA_DIR = path.resolve(__dirname, "..", ".pgdata");

async function main() {
  const { default: EmbeddedPostgres } = await import("embedded-postgres");
  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: USER,
    password: PASSWORD,
    port: PORT,
    persistent: true,
    // Windows'da initdb tizim kodlamasini (WIN1252) tanlaydi: "ʻ", kirill harflari yozilmay 500 beradi. Production bazasi ham UTF8 bo'lishi kerak.
    initdbFlags: ["--encoding=UTF8"],
    onLog: () => {},
    onError: (e: unknown) => console.error("[postgres]", e),
  });
  const fresh = !existsSync(path.join(DATA_DIR, "PG_VERSION"));
  if (fresh) await pg.initialise();
  await pg.start();
  if (fresh) await pg.createDatabase(DB_NAME);

  console.log(`PostgreSQL ishga tushdi (port ${PORT}). Ctrl+C — to'xtatish.`);
  console.log(`DATABASE_URL=postgresql://${USER}:${PASSWORD}@localhost:${PORT}/${DB_NAME}?schema=public`);

  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    console.log("\nPostgreSQL to'xtatilmoqda...");
    await pg.stop();
    process.exit(0);
  };
  process.on("SIGINT", () => void stop());
  process.on("SIGTERM", () => void stop());
  // Jarayon tirik turishi uchun
  setInterval(() => {}, 1 << 30);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
