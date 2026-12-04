// `npm run db:reset` — LOKAL ishlab chiqish uchun: bazani butunlay tozalaydi, migratsiyalarni qayta qo'llaydi va demo ma'lumotlarni yuklaydi.
// Production'da ishlamaydi.
import { execFileSync } from "node:child_process";
import path from "node:path";
import { config } from "../src/config";

if (config.isProd) {
  console.error("db:reset production muhitida ishlamaydi (NODE_ENV=production).");
  process.exit(1);
}

const root = path.resolve(__dirname, "..");
const prismaCli = path.join(root, "node_modules", "prisma", "build", "index.js");
const run = (args: string[]) => execFileSync(process.execPath, args, { cwd: root, stdio: "inherit", env: process.env });

run([prismaCli, "migrate", "reset", "--force", "--skip-seed", "--skip-generate"]);
run([path.join(root, "node_modules", "tsx", "dist", "cli.mjs"), "prisma/seed.ts", "--demo"]);
