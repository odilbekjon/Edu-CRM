# Server va baza: Edu-CRM'ni qayerda ishga tushirish

Holat: 2026-12-04. Narx va limitlar tez o'zgaradi — pastdagi raqamlar o'sha kuni rasmiy sahifalardan olingan; **mijozga narx aytishdan oldin qayta tekshiring**
(havolalar oxirida). Texnik qadamlar uchun: [DEPLOY.md](DEPLOY.md) (Render + Vercel), [backend/README.md](../backend/README.md) (Docker / VPS).

## 1. Qisqa tavsiya

| Bosqich | Nima uchun | Tavsiya | Narx |
|---|---|---|---|
| **Demo / sinov** (siz va birinchi mijozlarga ko'rsatish) | Pul sarflamasdan ishlatib ko'rish | Frontend — Vercel (bepul), backend — Render **Free** web service, baza — **Neon Free** | 0 |
| **Birinchi to'lovchi mijoz** | Server uxlamasin, ma'lumot yo'qolmasin | Render **pullik** web service + pullik PostgreSQL (zaxira nusxa bilan) **yoki** bitta VPS'da Docker | pullik (pastga qarang) |
| **Ko'p mijoz** | Arzon va nazorat sizda | Bitta VPS'da har bir mijoz uchun alohida `docker compose` (alohida baza) + kunlik `pg_dump` | VPS narxi / mijozlar soni |

Nega Neon Free, Render'ning bepul bazasi emas: Render bepul PostgreSQL **yaratilgandan 30 kun** keyin tugaydi (yana 14 kunlik imtiyozli davr, so'ng baza va ma'lumot
o'chiriladi), 1 GB va zaxira nusxasiz. Neon Free bazasi muddatsiz, lekin faol bo'lmaganda 5 daqiqadan keyin "uxlaydi" (birinchi so'rov biroz kutadi).

## 2. Variantlar taqqoslash

| | A. Render Free + Neon Free | B. Render pullik | C. VPS + Docker | D. O'zbekistondagi server |
|---|---|---|---|---|
| Narx | 0 | pullik web + baza | VPS (taxminan 5–7 € dan, tekshiring) | provayderga bog'liq |
| Uxlash (cold start) | Ha: web 15 daqiqadan keyin, Neon 5 daqiqadan keyin; birinchi so'rov ~1 daqiqa | Yo'q (pullik web) | Yo'q | Yo'q |
| Baza muddati | Neon: muddatsiz (1 GB/loyiha) | Pullik baza: muddatsiz | Sizning diskingiz | Sizning diskingiz |
| Zaxira nusxa | Yo'q (o'zingiz `pg_dump`) | Pullik bazada bor (rejaga qarang) | O'zingiz (cron + `pg_dump`) | O'zingiz |
| Sozlash | Eng oson (brauzer orqali) | Oson (Blueprint) | O'rtacha (Linux, Docker, HTTPS) | O'rtacha |
| Kimga mos | Demo, sinov | Birinchi 1–3 mijoz | Ko'p mijoz, arzon narx | Ma'lumot O'zbekistonda turishi shart bo'lsa |

### A. Render Free + Neon Free (0 so'm) — qadamlar
1. Neon'da loyiha yarating (region — Yevropa, masalan Frankfurt), **Connection string** (to'g'ridan-to'g'ri, "pooled" emas) ni oling: `postgresql://…?sslmode=require`.
2. Render → **New → Web Service** → repo → sozlamalar: Root Directory `backend`; Build `npm ci && npx prisma generate && npm run build`;
   Start `npx prisma migrate deploy && node dist/server.js`; Health Check Path `/health`; Plan **Free**.
3. Environment: `NODE_ENV=production`, `DATABASE_URL=<Neon string>`, `JWT_SECRET=<uzun tasodifiy qiymat, 32+ belgi>`, `CORS_ORIGIN=<Vercel manzili>`,
   `SEED_DEMO=true` (faqat demo uchun) yoki `ADMIN_PHONE`/`ADMIN_PASSWORD`/`ADMIN_NAME`. Qolganini [DEPLOY.md](DEPLOY.md) ning 3–5 bosqichlari bilan davom ettiring.
4. Uxlashni kamaytirish: UptimeRobot kabi xizmat `https://<xizmat>.onrender.com/health` ni har 5–10 daqiqada chaqirsin (Render bepul reja oyiga 750 soat beradi — bitta xizmatga yetadi).
   Neon bazasi ham 5 daqiqa faol bo'lmasa uxlaydi — `/health` baza bilan gaplashgani uchun uni ham uyg'oq ushlaydi (compute-soat limiti: Neon Free — loyiha uchun oyiga 100 CU-soat).

> `render.yaml` Blueprint'i **Render'ning o'z bazasini** yaratadi (Free reja, 30 kun). Neon variantida Blueprint ishlatmang — yuqoridagidek xizmatni qo'lda yarating.

### B. Render pullik
`render.yaml` dagi `plan: free` ni pullik rejaga (`starter` va h.k.) o'zgartiring va bazaga pullik reja tanlang. Aniq narxlar: render.com/pricing. Pullik web xizmat uxlamaydi;
pullik bazada zaxira nusxa bor. Bepul bazadan pullikka o'tish: Dashboard → baza → **Upgrade** (ma'lumot saqlanadi).

### C. VPS + Docker (bitta serverda ko'p mijoz)
1. Linux VPS (Ubuntu 24.04), Docker o'rnating, domen (`api.mijoz.uz`) A-yozuvini VPS IP'siga yo'naltiring.
2. `backend/` ichida: `.env.docker.example` ni `.env` ga nusxalang, `POSTGRES_PASSWORD`, `JWT_SECRET`, `CORS_ORIGIN` ni to'ldiring, `docker compose up -d --build`.
3. HTTPS uchun oldiga Caddy qo'ying (avtomatik sertifikat):
   ```
   api.mijoz.uz {
     reverse_proxy 127.0.0.1:4000
   }
   ```
4. Har bir yangi mijoz = alohida papka + alohida `.env` + boshqa port (masalan 4001, 4002) + alohida baza hajmi (volume). Mijozlar bir-biridan to'liq ajralgan.
5. `backend/Dockerfile` va `docker-compose.yml` bu kompyuterda (Docker yo'q) **sinab ko'rilmagan** — birinchi ishga tushirishda `docker compose logs -f api` bilan tekshiring.

### D. O'zbekistondagi server
Ba'zi mijozlar (davlat, bank bilan ishlovchi markazlar) ma'lumot O'zbekistonda turishini talab qilishi mumkin. 2026-mart tahriridagi "Shaxsga doir ma'lumotlar" qonuni bo'yicha majburiy mahalliy saqlash
endi asosan biometrik/genetik va telekom abonent ma'lumotlariga tegishli, boshqa shaxsiy ma'lumotlarni sharoitlar bilan xorijiy serverlarda saqlash mumkin (yangiliklar manbalari asosida).
Bu **yuridik maslahat emas** — mijoz shartnomasidan oldin amaldagi qonun matni (lex.uz) va yurist bilan tekshiring. Texnik jihatdan variant C ning o'zi (Docker) istalgan serverda ishlaydi.

## 3. Har bir mijoz uchun joriy etish ro'yxati (single-tenant)

1. Mijoz uchun alohida baza va xizmat (Render xizmati yoki Docker papkasi) yarating; `JWT_SECRET` har mijozda **boshqa** bo'lsin.
2. `SEED_DEMO=false`, `ADMIN_PHONE`, `ADMIN_PASSWORD` (kuchli), `ADMIN_NAME` — birinchi rahbar akkaunti yaratiladi. Demo ma'lumot mijozga tushmasin.
3. Frontend: Vercel'da mijoz uchun alohida loyiha (yoki domen) va `VITE_API_URL=https://<server>/api`; `CORS_ORIGIN` shu manzilga.
4. Mijoz o'quvchi/guruh ma'lumotlarini kiritadi yoki siz Excel'dan ko'chirasiz (alohida xizmat sifatida kelishiladi).
5. Zaxira nusxa rejasini yoqing (pastga qarang), `/health` monitoringini ulang.
6. Birinchi kirgandan so'ng rahbar parolini almashtirganini tekshiring.

## 4. Zaxira nusxa (backup)

* Pullik Render bazasi / boshqa boshqariladigan bazalar: ularning o'z zaxirasi (rejaga qarang), baribir oyiga bir marta `pg_dump` oling.
* Neon Free / VPS: kunlik cron:
  ```bash
  # VPS (docker compose papkasida):
  docker compose exec -T db pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" | gzip > "backup-$(date +%F).sql.gz"
  # Neon / tashqi baza:
  pg_dump "$DATABASE_URL" | gzip > "backup-$(date +%F).sql.gz"
  ```
  Faylni boshqa joyga (boshqa server, bulut disk) ko'chiring; kamida bir marta tiklashni sinab ko'ring: `gunzip -c backup.sql.gz | psql "$DATABASE_URL"`.

## 5. Kuzatuv

* `GET /health` → `{"status":"ok","db":"up"}`; UptimeRobot kabi xizmat bilan 5 daqiqada bir tekshiring.
* Render/Docker loglari (`docker compose logs -f api`). Xatolar foydalanuvchiga umumiy matn bilan chiqadi, tafsilot faqat logda.

## 6. Xarajatni taxminlash (mijozga narx qo'yish uchun)

Mijoz uchun oylik xarajat = (server) + (baza) + (domen) + (sizning ish vaqtingiz: qo'llab-quvvatlash). Server/baza narxini yuqoridagi variantdan oling;
masalan variant C da bitta VPS bir nechta mijozga yetadi, shuning uchun mijoz soniga bo'linadi. Aniq so'mdagi narxni siz belgilaysiz — tizim kodida narx yo'q.

## Manbalar (2026-12-04 da ko'rilgan; qayta tekshiring)

* Render — [bepul reja (uxlash, 750 soat, bepul PostgreSQL 30 kun/1 GB/zaxirasiz)](https://render.com/docs/free), [PostgreSQL rejalari](https://render.com/docs/postgresql-refresh), [narxlar](https://render.com/pricing)
* Neon — [Free reja limitlari](https://neon.com/faqs/free-plan-limits-and-quotas), [narxlar](https://neon.com/pricing)
* Hetzner — [narx o'zgarishi (2026-iyun)](https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/) (aniq narx va mavjud tariflarni Hetzner Cloud konsolida tekshiring)
* O'zbekiston, shaxsga doir ma'lumotlar qonuni 2026-mart o'zgarishlari — [Daryo](https://daryo.uz/en/2026/03/29/uzbekistan-amends-personal-data-law-for-domestic-storage-and-regulated-foreign-processing/), [Kun.uz](https://kun.uz/en/news/2026/03/28/uzbekistan-amends-personal-data-law-to-facilitate-global-payment-systems); rasmiy matn — lex.uz
