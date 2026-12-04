# Edu-CRM backend — ko'p bosqichli tasvir (node:22-slim). Kontekst: shu papka (backend/).
#   docker build -t edu-crm-api .
# Odatda docker-compose.yml orqali ishlatiladi (README.md -> "Docker / VPS").
#
# Konteyner ishga tushganda `prisma migrate deploy` bajariladi (bazada yetishmayotgan migratsiyalar qo'llanadi), so'ng server ishlaydi.
# Server o'zi bo'sh bazani SEED_DEMO / ADMIN_* bo'yicha to'ldiradi (src/seed/index.ts).

# ── 1) Build: TypeScript -> dist/ (to'liq `npm ci`) ───────────────────────────
FROM node:22-slim AS build
# Prisma dvigatellari OpenSSL'ni talab qiladi; slim tasvirda u yo'q
RUN apt-get update -y \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY prisma ./prisma
RUN npx prisma generate
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

# ── 2) Production bog'liqliklari (devDependencies'siz) + Prisma client ────────
FROM node:22-slim AS prod-deps
RUN apt-get update -y \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY prisma ./prisma
RUN npx prisma generate

# ── 3) Runtime: root bo'lmagan foydalanuvchi ──────────────────────────────────
FROM node:22-slim AS runtime
RUN apt-get update -y \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production \
    PORT=4000 \
    PRISMA_HIDE_UPDATE_MESSAGE=1 \
    CHECKPOINT_DISABLE=1
WORKDIR /app
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
COPY --chown=node:node prisma ./prisma
USER node
EXPOSE 4000

# node:22-slim'da curl/wget yo'q — Node'ning o'z fetch'i bilan /health (bazaga ulanishni ham tekshiradi) so'raladi.
# start-period: birinchi ishga tushishda migratsiyalar va seed vaqt oladi.
HEALTHCHECK --interval=30s --timeout=6s --start-period=45s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

# `exec` — node PID 1 bo'ladi va SIGTERM'ni (docker stop) to'g'ridan-to'g'ri oladi -> server toza to'xtaydi
CMD ["sh", "-c", "npx prisma migrate deploy && exec node dist/server.js"]
