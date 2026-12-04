# Edu-CRM'ni internetga chiqarish (Render + Vercel)

Arxitektura:

```
Brauzer ──► Vercel (frontend, React)  ──►  Render Web Service (backend, Node/Express)  ──►  Render PostgreSQL
            VITE_API_URL=https://…/api       /api/*  va  /health                              (bepul reja)
```

Backend `backend/` papkasida, Render sozlamasi — repo ildizidagi `render.yaml`. Frontend kodiga tegish **shart emas**:
faqat bitta muhit o'zgaruvchisi (`VITE_API_URL`) beriladi.

---

## 0. Kerak bo'ladi

* GitHub hisobi (kod shu yerda turadi), [Render](https://render.com) hisobi, [Vercel](https://vercel.com) hisobi (GitHub orqali kirish mumkin).
* Lokal tekshiruv (ixtiyoriy, lekin tavsiya): `cd backend && npm ci && npm test` — hamma testlar yashil bo'lsin.

## 1. Kodni GitHub'ga yuklash

Repo ildizida (`Edu-CRM/`):

```bash
git add .
git commit -m "Backend qo'shildi"
git push origin main
```

`backend/node_modules`, `backend/dist`, `.env` fayllari `.gitignore` orqali yuklanmaydi — to'g'ri. `backend/prisma/migrations/` esa **yuklanishi shart**.

## 2. Render'da backend + baza yaratish (Blueprint)

1. Render Dashboard → **New +** → **Blueprint**.
2. GitHub repo'ni ulang va `Edu-CRM` repo'sini tanlang. Render ildizdagi `render.yaml` ni topadi va ko'rsatadi:
   * `edu-crm-db` — PostgreSQL (free),
   * `edu-crm-api` — Node web service (`rootDir: backend`).
3. **`CORS_ORIGIN`** qiymatini so'raydi. Frontend manzili hali yo'q bo'lsa, vaqtincha `http://localhost:5173` yozing — 4-bosqichda to'g'rilaymiz.
4. **Apply** (Deploy Blueprint) tugmasini bosing. Render avtomatik ravishda:
   * `npm ci && npx prisma generate && npm run build` bilan quradi,
   * ishga tushirishda `npx prisma migrate deploy` (jadvallarni yaratadi/yangilaydi) va `node dist/server.js` ni bajaradi,
   * `JWT_SECRET` ni o'zi tasodifiy yaratadi, `DATABASE_URL` ni bazadan oladi.
5. Birinchi deploy 3–6 daqiqa oladi. Tayyor bo'lgach xizmat manzili chiqadi: `https://edu-crm-api-xxxx.onrender.com`.

**Tekshiring:**

* Brauzerda `https://<xizmat>.onrender.com/health` → `{"status":"ok","db":"up"}`.
* Service → **Logs** da: `[seed] demo ma'lumotlar yuklandi` va `[server] http://localhost:… (production …)`.

> Xizmat nomi `render.yaml` da `edu-crm-api`. Agar nom band bo'lsa, Render oxiriga qo'shimcha qo'shadi — manzilni Dashboard'dan oling.

## 3. Vercel'da frontend'ni backend'ga ulash

1. Vercel → loyiha → **Settings → Environment Variables**.
2. Qo'shing (Production va Preview uchun):

   | Nomi | Qiymati |
   |---|---|
   | `VITE_API_URL` | `https://<xizmat>.onrender.com/api` (oxirida `/api`, `/` siz) |

3. **Deployments → oxirgi deploy → Redeploy** (o'zgaruvchi build vaqtida kodga joylanadi, shuning uchun qayta deploy SHART).
4. Sayt manzilini yozib oling: masalan `https://edu-crm.vercel.app`.

## 4. CORS'ni to'g'rilash

Render → `edu-crm-api` → **Environment** → `CORS_ORIGIN` = Vercel manzili:

```
https://edu-crm.vercel.app
```

* Bir nechta manzil bo'lsa vergul bilan: `https://edu-crm.vercel.app,https://crm.sizning-domen.uz`.
* Oxirida `/` bo'lmasin, `http`/`https` aniq bo'lsin. Vercel preview manzillari (`…-git-….vercel.app`) alohida ro'yxatga olinmasa ishlamaydi.
* Saqlaganda Render xizmatni o'zi qayta ishga tushiradi (1–2 daqiqa).

## 5. Birinchi kirish

Frontend saytini oching va kiring:

| Rol | Telefon | Parol |
|---|---|---|
| CEO (to'liq huquq) | `91 517 97 74` | `1111` |
| O'qituvchi | `93 986 66 76` | `1111` |

### Demo parollarni almashtirish (SHART — ochiq internetda `1111` xavfli!)

1. CEO sifatida kiring → **Profil** → **Parolni o'zgartirish** → yangi kuchli parol (kamida 4 belgi, tavsiya: 12+).
2. Boshqa demo xodimlar (4 ta o'qituvchi) uchun: **Xodimlar** bo'limida har birini tahrirlab, yangi parol bering yoki ularni o'chiring
   (guruhi bor o'qituvchini o'chirishdan oldin guruhini boshqa o'qituvchiga o'tkazing).
3. Haqiqiy xodimlarni qo'shganda parolni bo'sh qoldirsangiz, tizim vaqtinchalik parol yaratib ko'rsatadi — uni xodimga bering, u Profil'dan o'zgartirsin.

### Demo ma'lumotsiz boshlash

Birinchi deploydan OLDIN Render → Environment da:

* `SEED_DEMO` = `false`
* `ADMIN_PHONE` = `901234567` (9 raqam), `ADMIN_PASSWORD` = kuchli parol, `ADMIN_NAME` = `Bosh direktor` (qo'shing)

Shunda bazada faqat shu bitta CEO yaratiladi. (Demo allaqachon yuklangan bo'lsa: bazani o'chirib qayta yarating —
Render → `edu-crm-db` → Settings → Delete, so'ng Blueprint'ni yangilang — yoki demo xodim/o'quvchilarni sayt orqali o'chiring.)
Seed faqat **bazada foydalanuvchi yo'q** bo'lganda ishlaydi, shuning uchun keyingi deploylarda ma'lumotlaringiz o'zgarmaydi.

## 6. Bepul reja cheklovlari (bilib qo'ying)

1. **Cold start.** Bepul web service 15 daqiqa so'rov bo'lmasa "uxlaydi"; keyingi birinchi so'rov 30–60 soniya (ba'zan ko'proq) kutadi.
   Frontend so'rov vaqti 30 soniya, shuning uchun uyg'onish paytida "Server javob bermadi" chiqishi mumkin — 1 daqiqadan keyin sahifani yangilang.
   Yechimlar: (a) tashqi "ping" xizmati (masalan UptimeRobot) har 5–10 daqiqada `https://<xizmat>.onrender.com/health` ni chaqirsin
   (Render bepul reja oyiga ~750 soat beradi — bitta xizmat uchun yetadi); (b) pullik reja (Starter) — uxlamaydi.
2. **Bepul PostgreSQL muddatli.** Render bepul bazani yaratilgandan ~**30 kun** keyin o'chiradi (qisqa imtiyozli davr bor, keyin ma'lumot yo'qoladi).
   Aniq shartlar o'zgarib turadi — [render.com/docs/free](https://render.com/docs/free) ni tekshiring. Jiddiy ishlatishda **muddatidan oldin** pullik bazaga o'ting
   (Dashboard → `edu-crm-db` → Upgrade); bu ma'lumotni saqlab qoladi.
3. **Zaxira nusxa yo'q** (bepul rejada). Muhim ma'lumot bo'lsa pullik rejaga o'ting yoki vaqti-vaqti bilan `pg_dump` oling
   (`render.yaml` da `ipAllowList: []` — tashqaridan ulanish uchun avval Dashboard'da o'z IP'ingizni ruxsat ro'yxatiga qo'shing).
4. Bepul baza hajmi ~1 GB; bitta workspace'da bitta bepul baza.
5. Xizmat uxlaganda xotiradagi tezlik hisoblagichlari (rate limit) nolga tushadi — bu normal.

## 7. Ixtiyoriy: Vercel rewrite (CORS va cookie muammosiz) — tavsiya etiladi

Bu variantda brauzer faqat Vercel domeniga so'rov yuboradi (`/api/...`), Vercel uni Render'ga uzatadi. Natijada:
CORS kerak emas, refresh-cookie brauzer uchun "birinchi tomon" (first-party) bo'ladi (Safari/Firefox cross-site cookie'larni bloklashi muammo bo'lmaydi),
va token avtomatik yangilanadi.

1. Repo ildizidagi `vercel.json` da `rewrites` ro'yxatining **boshiga** (SPA'ning `/(.*)` qoidasidan OLDIN) qo'shing:

   ```json
   "rewrites": [
     { "source": "/api/:path*", "destination": "https://<xizmat>.onrender.com/api/:path*" },
     { "source": "/(.*)", "destination": "/index.html" }
   ]
   ```

2. Vercel muhit o'zgaruvchilari:

   | Nomi | Qiymati |
   |---|---|
   | `VITE_API_URL` | `/api` |
   | `VITE_API_COOKIES` | `true` |

3. Render → Environment: `ACCESS_TOKEN_TTL` = `1h` (token har soatda cookie orqali jimgina yangilanadi). `CORS_ORIGIN` ga baribir Vercel manzilini yozib qo'ying.
4. Commit/push → Vercel qayta quriladi (o'zgaruvchilar o'zgargani uchun Redeploy ham kerak).

Rewrite'siz (2–4-bosqichlardagi oddiy) variantda frontend refresh-cookie ishlatmaydi: kirish tokeni `ACCESS_TOKEN_TTL` (`render.yaml` da `12h`) tugagach foydalanuvchi qayta kiradi.

## 8. Yangilash va tuzatish

* **Yangi versiya:** `git push` → Render va Vercel avtomatik qayta quradi. Baza migratsiyalari (`prisma/migrations`) har ishga tushishda `prisma migrate deploy` bilan qo'llanadi.
* **Loglar:** Render → `edu-crm-api` → Logs. Xato 500 bo'lsa foydalanuvchiga umumiy xabar chiqadi, tafsiloti faqat logda.
* **Parol/ma'lumot tiklash:** Render bepul rejada Shell yo'q; kerak bo'lsa pullik reja yoki tashqi IP'dan `psql` bilan ulaning.

### Tez-tez uchraydigan muammolar

| Belgi | Sabab / yechim |
|---|---|
| Brauzer konsolida `CORS` xatosi | `CORS_ORIGIN` Vercel manzili bilan aynan mos emas (https, oxirgi `/`, preview manzil). To'g'rilab, xizmat qayta ishga tushishini kuting. |
| "Serverga ulanib bo'lmadi" / uzoq yuklanish | Cold start (6-bo'lim). 1 daqiqa kutib yangilang. `VITE_API_URL` oxirida `/api` borligini tekshiring. |
| Har soatda login oynasi chiqadi | Cookie varianti yoqilmagan va `ACCESS_TOKEN_TTL=1h`. `12h` qiling yoki 7-bo'limdagi rewrite'ni yoqing. |
| 401 "Avtorizatsiya talab qilinadi" kirgandan keyin | `VITE_API_URL` boshqa (eski) backend'ga qaragan yoki `JWT_SECRET` o'zgartirilgan (barcha tokenlar bekor bo'ladi — qayta kiring). |
| Deploy `P1001: Can't reach database` bilan yiqiladi | Baza va xizmat bir xil regionda emasligi yoki baza hali tayyor emasligi. Biroz kutib **Manual Deploy → Deploy latest commit**. |
| Build `tsc: not found` | `typescript` `backend/package.json` → `dependencies` da turishi kerak (shunday sozlangan). |
| `/health` → `db: down` (503) | `DATABASE_URL` noto'g'ri yoki baza o'chgan/muddati tugagan (6-bo'lim). |
