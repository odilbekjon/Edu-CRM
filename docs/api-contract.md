# API shartnomasi (qisqa, mashina o'qishi uchun qulay)

Manba (haqiqat manbai): `src/api/mock/routes.ts` (xatti-harakat), `src/api/index.ts` (frontend nimalarni chaqiradi),
`src/api/types.ts` (javob tiplari), `src/api/client.ts` (HTTP klient). Batafsil izohlar: `docs/BACKEND_PLAN.md`.
Holat: 2026-12-04. Backend shu shartnomani bajarsa, frontendda faqat `VITE_API_URL` beriladi (kod o'zgarmaydi).

Belgilar: `?` — ixtiyoriy maydon; `|null` — null bo'lishi mumkin; "bare row" — faqat jadval qatori (ichki obyektlarsiz).

## 1. Umumiy qoidalar

```
BASE        = VITE_API_URL            (masalan https://api.xxx.uz/api yoki nisbiy "/api"); quyidagi yo'llar BASE'ga nisbatan
FORMAT      = JSON (Content-Type: application/json); POST/PUT/PATCH har doim body yuboradi (bo'sh bo'lsa {})
AUTH        = Authorization: Bearer <access token>   (login javobidagi `token`)
ID          = musbat butun son (JSON number)
PUL         = butun son, so'm (JSON number). 0 < amount <= 100_000_000_000. Kasr kelsa yaxlitlanadi (Math.round)
SANA        = "YYYY-MM-DD" (Asia/Tashkent kalendar kuni); OY = "YYYY-MM"; VAQT = "HH:MM"
TIMESTAMP   = ISO 8601 UTC (createdAt, joinedAt, leftAt)   — faqat Reminder.dueAt: "YYYY-MM-DDTHH:MM" (zonasiz, qanday kelsa shunday saqlanadi)
TELEFON     = kirishda har qanday format; saqlash/javob: 9 ta raqam ("915179774"). Qoida: raqamlardan boshqasi olib tashlanadi; 9 tadan uzun va "998" bilan boshlansa "998" olib tashlanadi
QIDIRUV q   = ism bo'yicha katta-kichik harfsiz qism; telefon bo'yicha q ning faqat raqamlari qism sifatida (q'da raqam bo'lmasa q'ning o'zi)
PATCH       = qisman yangilash; faqat yuborilgan maydonlar o'zgaradi; noma'lum maydonlar e'tiborga olinmaydi (whitelist)
DELETE      = 204 No Content (javob tanasi yo'q). Klient: res.status===204 -> undefined
RO'YXAT     = massiv (pagination yo'q); saralash endpoint ostida ko'rsatilgan
XATO        = {"error":"<o'zbekcha matn>","details":[{"field":"x","message":"y"}]?}  statuslar: 400,401,403,404,409,413,422,429,500
              (NestJS shakli {statusCode,message,error} ham o'qiladi, lekin biz yuqoridagisini beramiz)
TARTIB      = 401 (token yo'q/yaroqsiz/muddati o'tgan/foydalanuvchi faol emas) -> 403 (rol) -> 400 (validatsiya) -> 404 -> 409
```

## 2. Rollar

```
ANY      = ceo, admin, manager, accountant, teacher
MANAGE   = ceo, admin, manager
FINANCE  = ceo, admin, manager, accountant
ADMINS   = ceo, admin
TEACHING = ceo, admin, manager, teacher
PRIVILEGED (maqsad-rol himoyasi) = ceo, admin  — ularni yaratish/o'zgartirish/o'chirishni faqat ceo qila oladi
```
O'qituvchi (teacher) doirasi: faqat o'z guruhlari (`group.teacherId == me`) va ularda FAOL yozilgan o'quvchilar.

## 3. Endpointlar

Format: `METHOD PATH | rollar | query | body | muvaffaqiyatli javob | xatolar/qoidalar`

### Auth
```
POST  /auth/login           | public | - | {phone,password} | 200 {token,user:ApiUser} | 400 phone/password yo'q; 401 noto'g'ri yoki user faol emas
POST  /auth/logout          | public | - | {} | 200 {ok:true} | best-effort (refresh tokenni bekor qiladi)
POST  /auth/refresh         | public (httpOnly refresh cookie) | - | {} | 200 {token} | 401   [KENGAYTMA: mockda yo'q; klient 401 da bir marta chaqiradi]
GET   /auth/me              | ANY | - | - | 200 {user:ApiUser}
PATCH /auth/me              | ANY | - | {fullName?(2-80),email?,telegram?(<=64),dob?(YYYY-MM-DD|null),gender?(<=20)} | 200 {user:ApiUser} | 400
POST  /auth/change-password | ANY | - | {currentPassword,newPassword(4-100, joriydan farqli)} | 200 {ok:true} | 400 "Joriy parol noto'g'ri"
POST  /public/applications  | public | - | {name(2-60),surname?(<=60),phone(9 raqam),email?,company?(<=120)} | 200 {ok:true} | 400 ; Lead yaratadi: name="<name> <surname>", source="Website application", status=new, comment="Kompaniya: X; Email: Y"
```

### Users (xodimlar)
```
GET    /users          | ANY | role?,branchId?,q? | - | 200 ApiUser[] (id asc; faol bo'lmaganlar va CEO ham ichida)
POST   /users          | MANAGE | - | {phone(9),fullName(2-80),role?=teacher,password?(4-100),percent?(0-100|null),email?,telegram?,dob?,gender?,branchId?} | 200 ApiUser (+ temporaryPassword faqat password berilmagan bo'lsa) | 400; 403 ceo/admin rolini faqat ceo bera oladi; 409 telefon band
PATCH  /users/:id      | MANAGE | - | {phone?,fullName?,telegram?,dob?,gender?,percent?,branchId?,email?,password?(truthy bo'lsa),role?,active?(boolean)} | 200 ApiUser | 400 o'z rolini o'zgartira/o'zini faolsizlantira olmaydi; 403 ceo/admin ustida faqat ceo (o'ziniki bundan mustasno); 404; 409 telefon band yoki oxirgi faol CEO
DELETE /users/:id      | ADMINS | - | - | 204 | 400 o'zini; 403 ceo/admin faqat ceo o'chiradi; 404; 409 oxirgi faol CEO yoki guruhi bor o'qituvchi. Kaskad: o'zining reminders+notifications o'chadi, unga tayinlangan reminders.assigneeId=null
```

### Branches / Courses / Rooms
```
GET    /branches       | ANY | - | - | 200 Branch[] ({id,name,address,phone})
GET    /courses        | ANY | - | - | 200 ApiCourse[] (id asc)
POST   /courses        | MANAGE | - | {name(1-80,unique ci),code?(<=20,unique),price?(>=0),color?(<=20),lessonDuration?("<N> minutes", N 10..480),courseDuration?(1-60 oy),description?(<=1000)} | 200 course (mockda bare row; ApiCourse ham bo'ladi) | 400; 409
PATCH  /courses/:id    | MANAGE | - | (yuqoridagilar, qisman) | 200 course | 404; 409
DELETE /courses/:id    | ADMINS | - | - | 204 | 404; 409 guruhlar bog'langan. Kaskad: leads.courseId=null
GET    /rooms          | ANY | branchId? | - | 200 ApiRoom[] (id asc, branch:{id,name}|null bilan)
POST   /rooms          | MANAGE | - | {name(1-40),capacity?=20(1-500),branchId?} | 200 room | 400; 409 shu filialda bunday nom bor
PATCH  /rooms/:id      | MANAGE | - | {name?,capacity?,branchId?} | 200 room(+branch) | 404; 409 nom band yoki guruhda faol o'quvchi soni yangi sig'imdan ko'p
DELETE /rooms/:id      | ADMINS | - | - | 204 | 404. Kaskad: groups.roomId=null
```

### Groups
```
GET    /groups                  | ANY | status?,branchId?,teacherId? | - | 200 ApiGroup[] (id asc; teacher faqat o'zinikini ko'radi)
GET    /groups/:id              | ANY | - | - | 200 ApiGroup | 404 (teacher uchun begona guruh ham 404)
POST   /groups                  | MANAGE | - | {name(1-80),startDate,endDate(>=start),courseId,teacherId,badge?(<=40),badgeColor?(blue|green|amber),days?(1-30; "Odd days"|"Even days"|"Every day"|"Other"),lessonStartTime?(HH:MM),price?(>=0),status?(Active|Archive|Completed),tags?(string[]<=10, har biri 1-30),roomId?,branchId?} | 200 ApiGroup | 400
PATCH  /groups/:id              | MANAGE | - | (yuqoridagilar, qisman) | 200 ApiGroup | 400; 404; 409 yangi xona sig'imi yetmaydi
DELETE /groups/:id              | ADMINS | - | - | 204 | 404. Kaskad: enrollments, attendance, grades o'chadi; charges.groupId=null, reminders.groupId=null
POST   /groups/:id/students     | MANAGE | - | {studentId} | 200 ApiGroup | 404 guruh/o'quvchi; 409 "Xona sig'imi to'lgan" (allaqachon faol bo'lsa tekshirilmaydi)
DELETE /groups/:id/students/:sid| MANAGE | - | - | 200 ApiGroup (!) | 404 "Yozuv topilmadi". Enrollment o'chmaydi: active=false, leftAt=now
```
Eslatma: `DELETE /groups/:id/students/:sid` 204 emas, yangilangan guruhni qaytaradi (klient `groupsApi.removeStudent` tipi `ApiGroup`).

### Students
```
GET    /students            | ANY | q?,groupId?,debtors? ("1" = balance<0) | - | 200 ApiStudent[] (id DESC; o'chirilganlar chiqmaydi; teacher: faqat o'z guruhlaridagi faol o'quvchilar)
GET    /students/:id        | ANY | - | - | 200 ApiStudentDetail | 404 (teacher uchun begona ham 404). payments faqat FINANCE rollariga, boshqalarga []
POST   /students            | MANAGE | - | {fullName(2-80),phone(9),phone2?(<=30),dob?,gender?,comment?(<=5000),active?(bool),branchId?(default: me.branchId),groupId?} | 200 ApiStudent | 400; 404 guruh; 409 dublikat (bir xil ism ci + telefon, o'chirilmagan) yoki xona to'lgan
PATCH  /students/:id        | MANAGE | - | {fullName?,phone?,phone2?,dob?,gender?,comment?,active?(bool),branchId?} | 200 ApiStudent | 400; 404
DELETE /students/:id        | MANAGE | - | - | 204 | 404. Pul tarixi (payment/charge) bor -> soft delete (deletedAt, active=false, faol enrollmentlar yopiladi); yo'q -> butunlay (kaskad: enrollments, attendance, grades; reminders.studentId=null)
POST   /students/bulk-delete| MANAGE | - | {ids:number[]<=500} | 200 {deleted:number} | 400 ro'yxat emas / >500
```

### Payments / Withdrawals (moliya)
```
GET    /payments                    | FINANCE | studentId?,from?,to?,method? | - | 200 ApiPayment[] (date DESC, id DESC)
POST   /payments                    | FINANCE | - | {studentId,amount(>0),method?="Cash"(<=30),date?=bugun,comment?(<=500)} | 200 ApiPayment (+student.balance YANGI qiymat; createdBy yo'q) | 400; 404 o'quvchi. balance += amount
DELETE /payments/:id                | ADMINS | - | - | 204 | 404. balance -= amount
GET    /payments/withdrawals        | FINANCE | from?,to? | - | 200 ApiWithdrawal[] (date DESC, id DESC; barcha yechimlar, oylik yechimlar ham)
POST   /payments/withdrawals        | FINANCE | - | {studentId,amount(>0),groupId?,date?,comment?(<=500)} | 200 ApiWithdrawal (period=null) | 400; 404 o'quvchi/guruh. balance -= amount
DELETE /payments/withdrawals/:id    | ADMINS | - | - | 204 | 404. balance += amount
POST   /payments/charge-month       | ADMINS | - | {period?="YYYY-MM" (default: joriy oy)} | 200 {charged,skipped} | 400 davr formati. Idempotent (student,group,period)
```

### Expenses
```
GET    /expenses      | FINANCE | from?,to?,category? | - | 200 Expense[] (date DESC, id DESC)
POST   /expenses      | FINANCE | - | {title(1-200),amount(>0),category?="Other"(1-40),date?=bugun,comment?(<=500),payee?(<=120),method?="Cash"(<=30),kind?=expense(expense|refund),branchId?(default me.branchId)} | 200 Expense | 400
PATCH  /expenses/:id  | FINANCE | - | (qisman) | 200 Expense | 404
DELETE /expenses/:id  | ADMINS  | - | - | 204 | 404
```

### Leads
```
GET    /leads            | MANAGE | status?,q? | - | 200 ApiLead[] (id DESC)
POST   /leads            | MANAGE | - | {name(2-80),phone?(raqamlar; bo'sh bo'lsa "—"),source?(<=60),status?=new,comment?(<=5000),courseId?,branchId?(default me.branchId)} | 200 ApiLead | 400
PATCH  /leads/:id        | MANAGE | - | (qisman) | 200 ApiLead | 404
DELETE /leads/:id        | MANAGE | - | - | 204 | 404
POST   /leads/:id/convert| MANAGE | - | {groupId?} | 200 ApiStudent | 404; 409 "allaqachon o'quvchiga aylantirilgan" yoki xona to'lgan. Bir xil ism+telefonli o'quvchi bor bo'lsa — yangisi yaratilmaydi; lead.status=converted
```

### Reminders / Notifications
```
GET    /reminders        | ANY | done? ("1"|"true" => done=true; boshqa har qanday qiymat => false) | - | 200 ApiReminder[] (dueAt ASC). Ko'rish: MANAGE hammasini; boshqalar faqat userId==me yoki assigneeId==me
POST   /reminders        | ANY | - | {title(1-200),dueAt("YYYY-MM-DD" yoki "YYYY-MM-DDTHH:MM[:SS]"),note?(<=2000),tags?(<=100),assigneeId?,studentId?,groupId?} | 200 ApiReminder (userId=me) | 400 (mavjud bo'lmagan xodim/o'quvchi/guruh ham 400)
PATCH  /reminders/:id    | ANY | - | {title?,note?,dueAt?,done?(bool),tags?,assigneeId?,studentId?,groupId?} | 200 ApiReminder | 404 (ruxsat yo'q ham 404)
DELETE /reminders/:id    | ANY | - | - | 204 | 404
GET    /notifications    | ANY | - | - | 200 ApiNotification[] (o'zinikilar + hammaga (userId=null); createdAt DESC; eng ko'pi 50; read — shu foydalanuvchi uchun)
POST   /notifications/read-all | ANY | - | {} | 200 {ok:true} | faqat o'zinikilar va umumiylarni shu foydalanuvchi uchun o'qilgan qiladi
```

### Attendance / Grades
```
GET    /attendance         | TEACHING | groupId,month(YYYY-MM) | - | 200 [{id,groupId,studentId,date,status}] | 400; 403 begona guruh (teacher); 404 guruh
PUT    /attendance         | TEACHING | - | {groupId,date,records:[{studentId,status(present|absent|late|excused)}]<=500} | 200 {saved:n} | 400 (bittasi xato bo'lsa hech narsa yozilmaydi); o'quvchi guruhga hozir yoki avval yozilgan bo'lishi shart; upsert (group,student,date)
DELETE /attendance         | TEACHING | groupId,studentId,date (QUERY'da) | - | 204 | idempotent
GET    /attendance/report  | TEACHING | date(YYYY-MM-DD) | - | 200 [{groupId,studentId,status}] (teacher: faqat o'z guruhlari)
GET    /grades             | TEACHING | groupId | - | 200 [{studentId,value}] (har o'quvchining ENG SO'NGGI bahosi: date, id bo'yicha oxirgisi)
PUT    /grades             | TEACHING | - | {groupId,studentId,value(son; 0..100 ga qisqartiriladi va yaxlitlanadi),date?=bugun} | 200 {groupId,studentId,value,date} | 400; upsert (group,student,date)
GET    /grades/rating      | TEACHING | from?,to? | - | 200 [{studentId,name,group,grade}] (har (student,group) bo'yicha o'rtacha, yaxlitlangan; teacher: faqat o'z guruhlari)
```

### Dashboard
```
GET /dashboard/stats    | FINANCE | - | - | 200 DashboardStats
GET /dashboard/revenue  | FINANCE | - | - | 200 [{month:"YYYY-MM",value}] (oxirgi 12 oy, joriy oy oxirida; to'lovlar yig'indisi)
GET /dashboard/schedule | ANY     | - | - | 200 ScheduleResponse
```

## 4. Tiplar (TypeScript)

```ts
type Role = "ceo" | "admin" | "manager" | "accountant" | "teacher";
type Ref = { id: number; name: string } | null;

interface ApiUser { id; uid: string /*7 xonali, unique*/; fullName; phone; email: string|null; telegram: string|null; role: Role;
  dob: string|null; gender: string|null; percent: number|null; active: boolean; branchId: number|null; branch: Ref; temporaryPassword?: string }

interface Branch { id; name; address: string|null; phone: string|null }

interface ApiCourse { id; name; code: string|null; price; color; lessonDuration: string /*"90 minutes"*/; courseDuration: number; description: string;
  students: number /*guruhlardagi faol o'quvchilar yig'indisi*/;
  groups: Array<{ id; name; days; lessonStartTime; startDate; endDate; teacher: {id; fullName}; students: number }> }

interface ApiRoom { id; name; capacity; branchId: number|null; branch?: Ref }

interface ApiGroup { id; name; badge: string; badgeColor: "blue"|"green"|"amber"; startDate; endDate; days: string; lessonStartTime: string; price: number;
  status: "Active"|"Archive"|"Completed"; tags: string[];
  courseId; course: {id; name; color}; teacherId; teacher: {id; fullName}; roomId: number|null; room: {id; name; capacity}|null;
  branchId: number|null; branch: Ref;
  studentCount: number /*enrolled==true lar soni*/;
  students: Array<{ id; fullName; phone; balance: number; active: boolean /*enrollment.active && student.active*/; enrolled: boolean /*enrollment.active*/;
                    joinedAt: string; leftAt: string|null /*ISO; enrolled=false bo'lsa chiqqan vaqt, aks holda null — Students sahifasi left_active/left_trial ni shundan ajratadi*/ }> /*o'chirilmagan barcha o'quvchilar, chiqib ketganlari ham (enrolled=false)*/ }

interface ApiStudent { id; fullName; phone; phone2: string|null; dob: string|null; gender: string|null; comment: string|null; balance: number; active: boolean;
  branchId: number|null; branch: Ref; createdAt: string;
  groups: Array<{ groupId; name; badge; badgeColor; days; lessonStartTime; startDate; endDate; price; course: {id;name;color}; teacher: {id;fullName};
                   room: {id;name;capacity}|null; branch: Ref; joinedAt: string }> /*faqat FAOL enrollmentlar*/ }
interface ApiStudentDetail extends ApiStudent { payments: Array<{ id; amount; method; date; comment: string|null }> }

interface ApiPayment { id; studentId; amount; method: string; date; comment: string|null; createdById: number|null; branchId: number|null;
  student: { id; fullName; phone; balance?: number }; createdBy?: { id; fullName } | null }

interface ApiWithdrawal { id; studentId; groupId: number|null; amount; date; period: string|null /*"YYYY-MM"*/; comment: string|null; createdById: number|null;
  student: { id; fullName; phone }; group: { id; name; course: { name } } | null; createdBy: { id; fullName } | null }

interface ApiExpense { id; title; category: string; amount; date; comment: string|null; payee: string|null; method: string; kind: "expense"|"refund"; branchId: number|null }

interface ApiLead { id; name; phone: string /*"—" bo'lishi mumkin*/; source: string|null; status: "new"|"contacted"|"trial"|"converted"|"lost";
  comment: string|null; courseId: number|null; branchId: number|null; course: {id; name}|null; branch: Ref; createdAt: string }

interface ApiReminder { id; title; note: string|null; dueAt: string; done: boolean; tags: string|null; userId: number|null; assigneeId: number|null; studentId: number|null; groupId: number|null;
  assignee: {id; fullName}|null; student: {id; fullName}|null; group: {id; name}|null }

interface ApiNotification { id; text; read: boolean; createdAt: string }

interface DashboardStats { leads; students; groups; debtors; trial; paid; leftActive; leftTrial }
//  leads      = leadlar soni status in (new, contacted, trial)
//  students   = o'chirilmagan va active=true o'quvchilar (UNIKAL, guruhlar soni emas)
//  groups     = status=Active guruhlar
//  debtors    = o'chirilmagan, active, balance < 0
//  trial      = faol enrollmentlar, joinedAt oxirgi 14 kun ichida (o'chirilmagan o'quvchi)
//  paid       = joriy oyda kamida 1 ta to'lov qilgan UNIKAL o'quvchilar
//  leftActive+leftTrial = shu oy (lokal oy boshidan) leftAt bo'lgan nofaol enrollmentlar; leftTrial = (leftAt - joinedAt) <= 14 kun

interface ScheduleResponse { rooms: string[] /*barcha xona nomlari*/;
  events: Array<{ id: string /*String(group.id)*/; room: string; start: number /*daqiqa 0..1439*/; duration: number /*10..480; course.lessonDuration'dan parseInt, bo'lmasa 90*/;
    groupName; courseName; teacher: string; dateRange: string /*"15 apr—15 sep"*/; students: number; maxStudents: number /*room.capacity*/; color: string;
    days: Array<"odd"|"even"|"other"> /* "Every day"->["odd","even"], "Odd days"->["odd"], "Even days"->["even"], boshqa->["other"] */ }> }
//  events: faqat status=Active, roomId bor, kurs va xona mavjud, lessonStartTime yaroqli guruhlar
```

## 5. Xato katalogi (UI ko'rsatadigan matnlar — aynan shu matnlarni saqlang)

```
401  "Avtorizatsiya talab qilinadi" | "Sessiya muddati tugadi. Qaytadan kiring." | login: "Telefon raqam yoki parol noto'g'ri"
403  "Bu amal uchun ruxsat yo'q" | "Ruxsat yo'q" (teacher begona guruh davomati/bahosi) | "CEO/admin rolini faqat CEO yarata oladi" | "CEO/admin ma'lumotlarini faqat CEO o'zgartira oladi"
     | "CEO/admin rolini faqat CEO bera oladi" | "CEO/admin foydalanuvchini faqat CEO o'chira oladi"
404  "Yo'l topilmadi" | "Foydalanuvchi topilmadi" | "Kurs topilmadi" | "Xona topilmadi" | "Guruh topilmadi" | "O'quvchi topilmadi" | "To'lov topilmadi"
     | "Yozuv topilmadi" | "Lead topilmadi" | "Eslatma topilmadi"
409  "Bunday telefon raqamli xodim allaqachon mavjud" | "Bunday telefon raqam allaqachon mavjud" | "Bunday nomli kurs allaqachon mavjud" | "Bunday kodli kurs allaqachon mavjud"
     | "Bu filialda bunday nomli xona bor" | "Xona sig'imi to'lgan" | "Bunday ism va telefonli o'quvchi allaqachon mavjud"
     | "Bu lead allaqachon o'quvchiga aylantirilgan" | "Oxirgi faol CEO'ni o'zgartirib bo'lmaydi" | "Oxirgi faol CEO'ni o'chirib bo'lmaydi"
     | "Bu o'qituvchining guruhlari bor. Avval guruhlarni boshqa o'qituvchiga o'tkazing." | "Bu kursga guruhlar bog'langan. Avval guruhlarni o'chiring."
     | "\"<guruh>\" guruhida o'quvchilar soni yangi sig'imdan ko'p"
400  "Telefon raqam kiritilmagan" | "Parol kiritilmagan" | "Joriy parol noto'g'ri" | "Yangi parol kamida 4 belgidan iborat bo'lishi kerak" | "Yangi parol joriy paroldan farq qilishi kerak"
     | "<Maydon> kerak" | "<Maydon> kamida N belgi bo'lishi kerak" | "<Maydon> N belgidan oshmasligi kerak" | "Summa 0 dan katta bo'lishi kerak" | "Summa juda katta"
     | "Sana YYYY-MM-DD ko'rinishida bo'lishi kerak" | "Davr YYYY-MM ko'rinishida bo'lishi kerak" | "Telefon raqam 9 ta raqamdan iborat bo'lishi kerak"
     | "Dars vaqti SS:DD ko'rinishida bo'lishi kerak (masalan 09:00)" | "Tugash sanasi boshlanish sanasidan oldin bo'lmasligi kerak"
     | "Kurs tanlanmagan" | "O'qituvchi tanlanmagan" | "Filial topilmadi" | "Xona topilmadi" | "O'quvchi bu guruhga biriktirilmagan"
     | "O'zingizni o'chira olmaysiz" | "O'z rolingizni o'zgartira olmaysiz" | "O'zingizni faolsizlantira olmaysiz" | "Email noto'g'ri"
     | "Dars davomiyligi 10 dan 480 daqiqagacha bo'lishi kerak" | "Bir vaqtda 500 tadan ortiq o'quvchini o'chirib bo'lmaydi"
     | "groupId va month (YYYY-MM) kerak" | "date (YYYY-MM-DD) kerak" | "Davomat holati noto'g'ri"
413  "Yuborilgan ma'lumot juda katta" | 429 "Juda ko'p so'rov yuborildi. Biroz kutib, qayta urinib ko'ring." | 500 "Ichki xatolik yuz berdi. Sahifani yangilab, qayta urinib ko'ring."
```
Klient status bo'yicha zaxira matnlar ham beradi (`src/api/client.ts` STATUS_TEXT), shuning uchun `error` bo'sh bo'lsa ham UI sinmaydi.

## 6. Mock'ning o'ziga xos xususiyatlari (backend aynan shuni takrorlashi kerak)

1. `DELETE` — 204; faqat `DELETE /groups/:id/students/:sid` yangilangan `ApiGroup` qaytaradi (200).
2. `GET /groups` `students[]` ichida chiqib ketgan o'quvchilar ham bor (`enrolled:false`, `leftAt` — chiqqan vaqt ISO); `studentCount` faqat `enrolled:true` lar.
3. `GET /students/:id` `payments`: FINANCE bo'lmagan rollarga `[]`.
4. `GET /attendance` xom qatorlarni (id, groupId, studentId, date, status) qaytaradi.
5. Lead telefoni bo'sh bo'lsa `"—"`; o'quvchiga aylantirilganda faqat aniq 9 raqamli telefon o'tadi, aks holda `""`.
6. `PUT /grades` qiymatni xato deb rad etmaydi, 0..100 ga qisqartiradi (NaN bo'lsa 400).
7. `GET /reminders?done=` — faqat "1"/"true" `true`; boshqa har qanday berilgan qiymat `false`; berilmasa filtr yo'q.
8. Balans — `students.balance` keshlangan ustun: `Σ payments − Σ charges` ga teng bo'lishi shart; har yozuv o'zgarishida tranzaksiyada yangilanadi.
9. `POST /payments` javobida `student.balance` yangi qiymat; `POST /courses|rooms` mockda "bare row" qaytaradi (ichki obyektlar to'liq bo'lsa ham zarar yo'q).
10. Rollar bo'yicha UI hamma tugmani yashirmaydi: server 403 qaytaradi va UI toast ko'rsatadi — shu sababli ruxsatlar serverda qat'iy tekshirilishi shart.
11. MAYDON NOMLARI: API'dagi kurs kodi — `code` (`ApiCourse.code`, `POST/PATCH /courses` body'sida ham `code`). UI ichki tipi `Course.codeCourse` faqat
    frontend mapperi (`toCourse`: `codeCourse = c.code ?? ""`) va forma holati uchun; serverga `codeCourse` YUBORILMAYDI va serverdan KELMAYDI. Backend faqat `code` ishlatadi.
