import { createApp } from "./app";
import { config } from "./config";
import { prisma } from "./db";
import { purgeRefreshTokens } from "./lib/tokens";
import { ensureSeed } from "./seed";

async function main() {
  if (config.isProd && config.corsOrigins.length === 0 && !config.corsAny) {
    console.warn("[config] CORS_ORIGIN bo'sh: brauzerdan boshqa originlardan so'rov qabul qilinmaydi (Vercel rewrite ishlatilmasa, CORS_ORIGIN ni to'ldiring).");
  }
  await prisma.$connect();
  const seeded = await ensureSeed();
  console.log(`[seed] ${seeded}`);

  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`[server] http://localhost:${config.port}  (${config.env}, vaqt zonasi: ${config.timezone})`);
  });
  // Render/boshqa proxy'lar ortida 502 chiqmasligi uchun keep-alive proxy taymautidan uzunroq
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  const purge = () => purgeRefreshTokens().catch((e) => console.error("[tokens] tozalashda xato", e));
  void purge();
  const timer = setInterval(purge, 6 * 3_600_000);
  timer.unref();

  let closing = false;
  const shutdown = (signal: string) => {
    if (closing) return;
    closing = true;
    console.log(`[server] ${signal}: to'xtatilmoqda...`);
    clearInterval(timer);
    server.close(() => {
      prisma.$disconnect().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main().catch((e) => {
  console.error("[server] ishga tushmadi:", e);
  process.exit(1);
});
