// Testlar HAQIQIY PostgreSQL'da ishlaydi: `embedded-postgres` (haqiqiy PG binarlari) vaqtinchalik papkada, bo'sh portda ishga tushadi,
// migratsiyalar `prisma migrate deploy` bilan qo'llanadi. Tugagach to'xtatiladi va papka o'chiriladi.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address() as net.AddressInfo;
      srv.close(() => resolve(port));
    });
  });
}

export default async function setup() {
  const { default: EmbeddedPostgres } = await import("embedded-postgres");
  const dir = mkdtempSync(path.join(os.tmpdir(), "edu-crm-pg-"));
  const port = await freePort();
  const pg = new EmbeddedPostgres({
    databaseDir: dir,
    user: "postgres",
    password: "postgres",
    port,
    persistent: false,
    // Windows'da initdb tizim kodlamasini (WIN1252) tanlaydi: "ğ", "ʻ", kirill harflari yozilmay 500 beradi. Production bazasi ham UTF8 bo'lishi kerak.
    initdbFlags: ["--encoding=UTF8"],
    onLog: () => {},
    onError: () => {},
  });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase("edu_crm_test");

  const url = `postgresql://postgres:postgres@127.0.0.1:${port}/edu_crm_test?schema=public`;
  process.env.DATABASE_URL = url; // ishchi jarayonlar (workers) shu qiymatni meros qilib oladi

  const root = path.resolve(__dirname, "..");
  execFileSync(process.execPath, [path.join(root, "node_modules", "prisma", "build", "index.js"), "migrate", "deploy"], {
    cwd: root,
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });

  return async () => {
    await pg.stop();
    rmSync(dir, { recursive: true, force: true });
  };
}
