# Ma'lumotlar holati: qaysi sahifa ma'lumotni qayerdan oladi

Holat: 2026-12-04. Backend hali yo'q — `VITE_API_URL` berilmasa ilova brauzer ichidagi demo API (`src/api/mock`) bilan ishlaydi.
`VITE_API_URL` berilsa, quyidagi "Demo API" ustunidagi hamma narsa haqiqiy serverga boradi (shartnoma: `docs/api-contract.md`, reja: `docs/BACKEND_PLAN.md`).

Manba turlari:
- **API** — `src/api/*` orqali (demo rejimda localStorage'dagi `crm_mock_db_v2`; real rejimda server). Backend'ga o'tganda o'zgarmaydi.
- **APP-DATA** — real rejimda (`VITE_API_URL` berilgan) serverning kalit-qiymat ombori: `GET/PUT /app-data/:key` (`appDataApi` + `useServerDoc`, `src/api`). Yuklash sahifa ochilganda, yozish ~400 ms kechikish bilan (sahifadan chiqqanda darhol); yozib bo'lmasa xato toast. Demo rejimda esa avvalgidek alohida localStorage kaliti (yoki faqat xotira) — ya'ni "real rejimda API (server), demo rejimda localStorage".
- **LS** — alohida localStorage kaliti, faqat shu brauzerda (qurilmalar o'rtasida sinxron emas); serverga o'tkazilmagan.
- **XOTIRA** — faqat React state; sahifa yangilansa yo'qoladi.
- **STATIK** — komponent ichidagi qat'iy (hardcoded) ro'yxat/matn; ma'lumot emas, UI.

## Sahifalar

| Marshrut / bo'lim | Manba | Izoh |
|---|---|---|
| `/` Login | API | `POST /auth/login`; token `crm_token` (LS). Demo hisoblar pastda |
| `/signup` SignUp | API | `POST /public/applications` — Lead yaratadi |
| `/dashboard` | API | `dashboardApi.stats/revenue/schedule`; stats/revenue faqat ceo/admin/manager/accountant. Jadval (`ScheduleDashboard`) API'dan |
| `/leads` | API | `leadsApi` (kanban `Sections`). "SMS yuborish" oynasi — STATIK: demo rejimda demo toast, real rejimda "SMS-provayder ulanmagan" ogohlantirishi (SMS hech qachon yuborilmaydi) |
| `/teachers`, `/teachers/:id` | API + APP-DATA | Ro'yxat `usersApi` (role=teacher) + guruhlar. Profildagi eslatmalar — APP-DATA `teacher_notes:<id>` (demo: LS `crm_teacher_notes_<id>`) |
| `/groups`, `/groups/:id` | API (+APP-DATA) | `groupsApi`. Tablar: o'quvchilar (API), davomat `attendanceApi` (API), baho `gradesApi` (API), izohlar — APP-DATA `group_comments:<id>` (demo: LS `crm_group_comments_<id>`), chegirmalar — APP-DATA `group_discounts:<id>` (demo: LS `crm_group_discounts_<id>`; pul hisobiga TA'SIR QILMAYDI), tarix — yuklangan o'quvchi ma'lumotidan hisoblanadi, Exams / Online lessons — STATIK (bo'sh) |
| `/students`, `/students/:id` | API | `studentsApi`, `groupsApi`, to'lov/yechim `paymentsApi`, qaytarish `expensesApi` (DataContext orqali) |
| `/courses/:id` | API | `catalogApi` (kurs tahriri/o'chirish) |
| `/reminders` | API | `remindersApi` |
| `/rating` | API | `gradesApi.rating` |
| `/notifications`, Header qo'ng'irog'i | API | `notificationsApi` (o'qilgan holati foydalanuvchi bo'yicha) |
| `/profile` | API | `authApi.updateMe`, `changePassword` |
| `/budget` | API | `paymentsApi.list`, `expensesApi` (kirim/chiqim) |
| `/finance/all-payments` | API | `paymentsApi`, `expensesApi`, `dashboardApi.revenue`; to'lov qabul qilish — DataContext |
| `/finance/withdraw` | API | `paymentsApi.withdrawals`, `removeWithdrawal`, `chargeMonth` |
| `/finance/total-expenses` | API | `expensesApi` |
| `/finance/debtors` | API | DataContext (o'quvchilar, `balance < 0`) |
| `/finance/salaries` | APP-DATA / **XOTIRA** | Maosh qoidalari qatorlari: real rejimda APP-DATA `salaries` (`{ rows }`), demo rejimda faqat state (sahifadan chiqsangiz yo'qoladi). Hisoblash ("Calculate") hali yo'q. Ro'yxatlar — o'qituvchi/kurs/guruh/o'quvchi — API'dan |
| `/reports/attendance`, `/reports/teacher-attendance` | API | `attendanceApi` + DataContext |
| `/reports/conversation`, `/reports/leads` | API | `leadsApi.list` |
| `/reports/students-left` | API | DataContext (guruhdan chiqqanlar: enrollment `leftAt`) |
| `/reports/logs/log` | API | `paymentsApi` + `withdrawals` + `expensesApi` birlashtirilgan (haqiqiy audit log emas) |
| `/reports/logs/sms`, `/call`, `/workly` | STATIK | Bo'sh jadval/sarlavhalar |
| `/settings/ceo/staff` | API | `usersApi` (xodim yaratish/tahrirlash/o'chirish) |
| `/settings/ceo/general` | APP-DATA / **XOTIRA** | Faqat 4 bo'lim: General (kompaniya nomi/telefon/ish vaqti/tugmalar/rang), Accrual, Exams, Invoice — real rejimda APP-DATA `general_settings` (bo'limlar: `general`, `accural`, `exams`, `invoice`; "Save" tugmasi bilan), demo rejimda faqat state ("Coming soon"). Logo/oferta/invoice fayllari yuklanmaydi. Communication (SMS), Integrations, Payment methods (parol/token bor), Sign in, Lead form, Landing page saqlanmaydi (XOTIRA/STATIK) |
| `/settings/ceo/roadmap`, `/billing` | **XOTIRA** / STATIK | Hisoblagich / namunaviy ma'lumot; saqlanmaydi |
| `/settings/office/courses`, `/rooms` | API | `catalogApi` |
| `/settings/office/holidays` | APP-DATA | `holidays` (demo: LS `crm_holidays`) |
| `/settings/office/archive` | APP-DATA + API | Sabablar ro'yxati — APP-DATA `archive_reasons` (demo: LS `crm_archive_reasons`); o'quvchilar — DataContext |
| `/settings/office/students-left-group` | API | DataContext |
| `/settings/grade` | APP-DATA / **XOTIRA** | Real rejimda APP-DATA `grade_settings` ("Save" tugmasi bilan), demo rejimda faqat state. Baholash tartibiga hali ta'sir qilmaydi |
| `/settings/sms`, `/voip` | **XOTIRA** / STATIK | Sozlama formalari state'da; hech qayerga saqlanmaydi (parol/tokenlar saqlanmaydi), SMS/VoIP ulanmagan |
| `/settings/forms` | APP-DATA | `forms` (demo: LS `crm_forms`) |
| `/settings/blog` | APP-DATA | `blog` (demo: LS `crm_blog`) |
| `/settings/tags` | APP-DATA | `tags` (demo: LS `crm_tags`) |
| Til / mavzu | LS | `crm_lang`, `crm_theme` |
| Filial tanlagich (Header) | API | `BranchContext`: filiallar API'dan; tanlov faqat xotirada, ro'yxatlar mijozda filtrlanadi (server cheklamaydi) |

Marshrutga ulanmagan (o'lik) `src/pages/Home`, `Ceo`, `Course`, `Archive` papkalari o'chirildi (haqiqiy arxiv sahifasi — `Settings/office/pages/archive`).

### APP-DATA kalitlari (real rejim)

`GET /app-data/:key` -> `{ key, value, updatedAt }` (`value` hech yozilmagan bo'lsa `null`), `PUT /app-data/:key` `{ value }` (massiv yoki obyekt, <= 200 KB; ceo/admin/manager yozadi, o'qituvchi faqat `group_comments:<id>` va `teacher_notes:<id>`). Yozish huquqi bo'lmasa sahifa yiqilmaydi — "Saqlab bo'lmadi" toast ko'rinadi.

| Kalit | Turi | Sahifa |
|---|---|---|
| `holidays`, `archive_reasons`, `forms`, `blog`, `tags` | massiv | Settings -> Office/Forms/Blog/Tags (`useLocalList`) |
| `group_comments:<id>`, `teacher_notes:<id>` | massiv | Guruh "Comments" tabi, o'qituvchi profili |
| `group_discounts:<id>` | obyekt | Guruh "Discount prices" tabi |
| `salaries` | obyekt (`{ rows }`) | Finance -> Salaries |
| `general_settings` | obyekt (bo'limlar) | Settings -> CEO -> General (4 bo'lim) |
| `grade_settings` | obyekt | Settings -> Grade |

Eslatma: ro'yxatlar server qiymatini ustidan yozadi ("oxirgi yozuv yutadi"); birinchi yuklash tugamaguncha o'zgartirish bloklanadi (serverdagi ma'lumot boshlang'ich ro'yxat bilan ustidan yozilib ketmasligi uchun).

## Demo API qanday ishlaydi (qisqa)

- Baza — bitta JSON, localStorage kaliti `crm_mock_db_v2` (ichida `version: 3`). Har ochilganda tekshiriladi: buzilgan/eski ma'lumot tuzatiladi yoki demo ma'lumotga qaytariladi.
- Yozish 100 ms ichida birlashtiriladi, sahifa yopilganda majburan yoziladi; joy yetmasa eski davomat/baho/bildirishnomalar qisqartiriladi (localStorage ~5 MB).
- Bir nechta tab bitta bazani bo'lishadi (o'zgarish boshqa tabga `storage` hodisasi orqali yetadi).
- Token `mock.<userId>.<tugash vaqti>`, 24 soat; muddati tugasa 401 `"Sessiya muddati tugadi. Qaytadan kiring."` va login sahifasiga qaytariladi.
- Balans = to'lovlar yig'indisi − yechimlar yig'indisi (seed ham shunga mos). O'quvchida to'lov/yechim tarixi bo'lsa o'chirish "yumshoq" (`deletedAt`) — pul tarixi va grafik saqlanadi.
- Demo bazani ko'rsatuvchi 6 foydalanuvchi = 1 CEO + 5 o'qituvchi; Teachers sahifasi faqat o'qituvchilarni (5 ta) ko'rsatadi.

## Demo ma'lumotlarni qayta tiklash (reset)

Quyidagilardan istalgani:
1. Brauzer konsolida: `resetDemo()` — bazani boshlang'ich holatga qaytaradi va sahifani yangilaydi (faqat demo rejimda).
2. DevTools -> Application -> Local Storage -> `crm_mock_db_v2` kalitini o'chirib, sahifani yangilang.
3. Hammasini (til, mavzu, forma, blog, teg va h.k. ham) tozalash: konsolda `localStorage.clear()` va yangilash.

Eslatma: `VITE_API_URL` berilgan production build'ga demo baza umuman tushmaydi (mock kodi alohida yuklanadi); eski `crm_mock_db_v2` brauzerlarda foydalanilmay qoladi.

## Demo hisoblar (parol hammasida `1111`)

| Rol | Telefon | Ism |
|---|---|---|
| CEO | `91 517 97 74` | Odilbek Safarov |
| O'qituvchi | `93 986 66 76` | Pardayev Jahongir (3 guruh) |
| O'qituvchi | `90 123 45 67` | Rahimova Dilnoza |
| O'qituvchi | `94 234 56 78` | Toshmatov Jasur |
| O'qituvchi | `91 345 67 89` | Karimov Ulugbek (guruhsiz) |
| O'qituvchi | `95 456 78 90` | Yusupova Malika |

admin / manager / accountant rollarini sinash uchun: CEO bilan kiring -> Settings -> CEO -> Staff -> xodim yarating (parol bermasangiz vaqtinchalik parol ko'rsatiladi).

## Demo seed (ko'rsatkichlar)

23 o'quvchi, 26 yozilish (enrollment), 6 faol guruh, 5 kurs, 6 xona, 3 filial, 4 lead, 12 xarajat, har o'quvchiga to'lov/yechim tarixi (har uchinchisi qarzdor). Guruh sanalari qat'iy (2026-04..12): muddati o'tgan guruhlar "Oylik yechim"da (`charge-month`) o'tkazib yuboriladi.

## Ma'lum cheklovlar

- Chegirmalar (`crm_group_discounts_<id>`) UI'da ko'rinadi, lekin oylik yechimga qo'llanmaydi.
- Demo rejimda LS va XOTIRA bo'limlari (forma, blog, teg, dam olish kunlari, arxiv sabablari, guruh izohlari, o'qituvchi eslatmalari, maosh, sozlamalar) qurilmalar o'rtasida sinxron emas. Real rejimda ular APP-DATA orqali serverga yoziladi (yuqoridagi jadval); serverga o'tkazilmaganlar: SMS/VoIP/Communication/Integrations/Payment methods sozlamalari (parol/token), Sign in/Lead form/Landing page/Invoice fayl yuklash, Roadmap/Billing (namunaviy).
- APP-DATA hujjatlari butunicha yoziladi (ikki qurilmada bir vaqtda tahrirlansa oxirgi yozuv yutadi); ro'yxatlar elementlari alohida endpoint emas.
- Dashboard "o'quvchilar" soni — unikal faol o'quvchilar; Students sahifasi qatorlari guruh bo'yicha bo'lishi mumkin (mos kelmasligi xato emas).
- Dashboard va ro'yxatlar filial bo'yicha server tomonda cheklanmaydi (filtr UI'da).

## Ushbu jadvalni yangilash

Sahifalar o'zgargan bo'lsa manbalarni qayta aniqlash:
`grep -rEn "\b\w+Api\.\w+|useData\(|useLocalList|useServerDoc|useSettingsSection|localStorage" src/pages src/components src/layouts`
