# Ma'lumotlar holati: qaysi sahifa ma'lumotni qayerdan oladi

Holat: 2026-12-04. Backend hali yo'q — `VITE_API_URL` berilmasa ilova brauzer ichidagi demo API (`src/api/mock`) bilan ishlaydi.
`VITE_API_URL` berilsa, quyidagi "Demo API" ustunidagi hamma narsa haqiqiy serverga boradi (shartnoma: `docs/api-contract.md`, reja: `docs/BACKEND_PLAN.md`).

Manba turlari:
- **API** — `src/api/*` orqali (demo rejimda localStorage'dagi `crm_mock_db_v2`; real rejimda server). Backend'ga o'tganda o'zgarmaydi.
- **LS** — alohida localStorage kaliti, faqat shu brauzerda (qurilmalar o'rtasida sinxron emas); backend'da endpoint hali yo'q.
- **XOTIRA** — faqat React state; sahifa yangilansa yo'qoladi.
- **STATIK** — komponent ichidagi qat'iy (hardcoded) ro'yxat/matn; ma'lumot emas, UI.

## Sahifalar

| Marshrut / bo'lim | Manba | Izoh |
|---|---|---|
| `/` Login | API | `POST /auth/login`; token `crm_token` (LS). Demo hisoblar pastda |
| `/signup` SignUp | API | `POST /public/applications` — Lead yaratadi |
| `/dashboard` | API | `dashboardApi.stats/revenue/schedule`; stats/revenue faqat ceo/admin/manager/accountant. Jadval (`ScheduleDashboard`) API'dan |
| `/leads` | API | `leadsApi` (kanban `Sections`). "SMS yuborish" oynasi — STATIK (demo toast, SMS yuborilmaydi) |
| `/teachers`, `/teachers/:id` | API + LS | Ro'yxat `usersApi` (role=teacher) + guruhlar. Profildagi eslatmalar — LS `crm_teacher_notes_<id>` |
| `/groups`, `/groups/:id` | API (+LS) | `groupsApi`. Tablar: o'quvchilar (API), davomat `attendanceApi` (API), baho `gradesApi` (API), izohlar — LS `crm_group_comments_<id>`, chegirmalar — LS `crm_group_discounts_<id>` (pul hisobiga TA'SIR QILMAYDI), tarix — yuklangan o'quvchi ma'lumotidan hisoblanadi, Exams / Online lessons — STATIK (bo'sh) |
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
| `/finance/salaries` | **XOTIRA** | Maosh sozlamalari/qatorlari state'da; endpoint yo'q, yangilansa yo'qoladi (ro'yxatlar — o'qituvchi/kurs/guruh/o'quvchi — API'dan) |
| `/reports/attendance`, `/reports/teacher-attendance` | API | `attendanceApi` + DataContext |
| `/reports/conversation`, `/reports/leads` | API | `leadsApi.list` |
| `/reports/students-left` | API | DataContext (guruhdan chiqqanlar: enrollment `leftAt`) |
| `/reports/logs/log` | API | `paymentsApi` + `withdrawals` + `expensesApi` birlashtirilgan (haqiqiy audit log emas) |
| `/reports/logs/sms`, `/call`, `/workly` | STATIK | Bo'sh jadval/sarlavhalar |
| `/settings/ceo/staff` | API | `usersApi` (xodim yaratish/tahrirlash/o'chirish) |
| `/settings/ceo/general`, `/roadmap`, `/billing` | **XOTIRA** / STATIK | Sozlamalar local state; saqlanmaydi |
| `/settings/office/courses`, `/rooms` | API | `catalogApi` |
| `/settings/office/holidays` | LS | `crm_holidays` |
| `/settings/office/archive` | LS + API | Sabablar ro'yxati — LS `crm_archive_reasons`; o'quvchilar — DataContext |
| `/settings/office/students-left-group` | API | DataContext |
| `/settings/sms`, `/grade`, `/voip` | **XOTIRA** / STATIK | Sozlama formalari state'da; hech qayerga saqlanmaydi, SMS/VoIP ulanmagan |
| `/settings/forms` | LS | `crm_forms` |
| `/settings/blog` | LS | `crm_blog` |
| `/settings/tags` | LS | `crm_tags` |
| Til / mavzu | LS | `crm_lang`, `crm_theme` |
| Filial tanlagich (Header) | API | `BranchContext`: filiallar API'dan; tanlov faqat xotirada, ro'yxatlar mijozda filtrlanadi (server cheklamaydi) |

Marshrutga ulanmagan (o'lik) fayllar: `src/pages/Home`, `src/pages/Ceo`, `src/pages/Course`, `src/pages/Archive` (haqiqiy arxiv sahifasi — `Settings/office/pages/archive`).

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
- LS va XOTIRA bo'limlari (forma, blog, teg, dam olish kunlari, arxiv sabablari, guruh izohlari, o'qituvchi eslatmalari, maosh) qurilmalar o'rtasida sinxron emas va backend'ga o'tganda alohida endpointlar kerak (`docs/BACKEND_PLAN.md` §14).
- Dashboard "o'quvchilar" soni — unikal faol o'quvchilar; Students sahifasi qatorlari guruh bo'yicha bo'lishi mumkin (mos kelmasligi xato emas).
- Dashboard va ro'yxatlar filial bo'yicha server tomonda cheklanmaydi (filtr UI'da).

## Ushbu jadvalni yangilash

Sahifalar o'zgargan bo'lsa manbalarni qayta aniqlash:
`grep -rEn "\b\w+Api\.\w+|useData\(|useLocalList|localStorage" src/pages src/components src/layouts`
