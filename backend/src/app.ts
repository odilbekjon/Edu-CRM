import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { config } from "./config";
import { prisma } from "./db";
import { authenticate } from "./middleware/auth";
import { errorHandler, notFound } from "./middleware/error";
import { attachLimiters, createLimiters, limit, type LimitOverrides } from "./middleware/rateLimit";
import { buildApiRouter } from "./routes";

export interface AppOptions {
  /** Testlar uchun: tezlik cheklovlarini almashtirish */
  limits?: LimitOverrides;
}

const allowedOrigins = new Set(config.corsOrigins);

export function createApp(opts: AppOptions = {}): Express {
  const app = express();
  app.disable("x-powered-by");
  app.set("etag", false);
  app.set("trust proxy", config.trustProxy);
  // Zaxira: serializatorda Number()'ga o'girilmay qolgan BigInt (pul) JSON'ni sindirmasin
  app.set("json replacer", (_key: string, value: unknown) => (typeof value === "bigint" ? Number(value) : value));
  attachLimiters(app, createLimiters(opts.limits));

  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(
    cors({
      origin: (origin, cb) => cb(null, !origin || config.corsAny || allowedOrigins.has(origin)),
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
      maxAge: 600,
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: config.bodyLimit }));

  // Sog'liqni tekshirish (Render healthCheckPath): bazaga ulanishni ham tekshiradi
  const health: express.RequestHandler = async (_req, res) => {
    try {
      await Promise.race([
        prisma.$queryRaw`SELECT 1`,
        new Promise((_, reject) => setTimeout(() => reject(new Error("db timeout")), 5000).unref()),
      ]);
      res.json({ status: "ok", db: "up" });
    } catch {
      res.status(503).json({ status: "error", db: "down" });
    }
  };
  app.get("/health", health);

  const api = express.Router();
  api.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  api.get("/health", health);
  api.use(limit("api"));
  api.use(authenticate);
  api.use(buildApiRouter());
  api.use(notFound);
  app.use("/api", api);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
