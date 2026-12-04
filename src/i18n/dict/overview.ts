import type { Entry } from "./core";

/** [English, O'zbekcha, Русский] — shu sohaga tegishli yangi matnlar */
export const OVERVIEW: Entry[] = [
  /* ── Dashboard / jadval ── */
  ["Failed to load dashboard data.", "Dashboard ma'lumotlarini yuklab bo'lmadi.", "Не удалось загрузить данные панели."],
  ["No revenue data yet.", "Hozircha tushum ma'lumotlari yo'q.", "Данных о выручке пока нет."],
  ["Failed to load the schedule.", "Jadvalni yuklab bo'lmadi.", "Не удалось загрузить расписание."],
  ["No rooms yet. Add a room in Settings → Office → Rooms.", "Hali xonalar yo'q. Sozlamalar → Office → Rooms bo'limida xona qo'shing.", "Кабинетов пока нет. Добавьте кабинет в Настройки → Office → Rooms."],
  ["No schedule for this day type. Assign rooms to groups (Groups → Edit).", "Bu kun turi uchun jadval yo'q. Guruhlarga xona biriktiring (Guruhlar → Tahrirlash).", "Для этого типа дней расписания нет. Назначьте кабинеты группам (Группы → Редактировать)."],
  // Mavjud yozuvlarning inglizcha varianti o'zbekcha matn bo'lib qolgan edi — to'g'rilanadi
  ["Revenue for the last 12 months", "Oxirgi 12 oy tushumi", "Выручка за последние 12 месяцев"],
  ["Horizontal view", "Gorizontal ko'rinish", "Горизонтальный вид"],
  ["Vertical view", "Vertikal ko'rinish", "Вертикальный вид"],

  /* ── Bildirishnomalar ── */
  ["No notifications yet.", "Hozircha xabarlar yo'q.", "Сообщений пока нет."],
  ["Unread", "O'qilmagan", "Не прочитано"],

  /* ── Reyting ── */
  ["From date", "Boshlanish sanasi", "Дата начала"],
  ["To date", "Tugash sanasi", "Дата окончания"],
  ["Previous page", "Oldingi sahifa", "Предыдущая страница"],
  ["Next page", "Keyingi sahifa", "Следующая страница"],
  ["The start date must not be after the end date.", "Boshlanish sanasi tugash sanasidan keyin bo'lmasligi kerak.", "Дата начала не должна быть позже даты окончания."],

  /* ── Ruxsat / 404 ── */
  ["Access denied", "Ruxsat yo'q", "Нет доступа"],
  ["Your role does not have permission to access this section.", "Bu bo'limga kirish uchun sizning rolingizda huquq yo'q.", "У вашей роли нет прав для доступа к этому разделу."],
  ["Page not found", "Sahifa topilmadi", "Страница не найдена"],
  ["The page you are looking for does not exist or has been moved.", "Siz izlayotgan sahifa mavjud emas yoki ko'chirilgan.", "Страница, которую вы ищете, не существует или была перемещена."],
  ["Back to dashboard", "Bosh sahifaga qaytish", "Вернуться на главную"],

  /* ── Profil ── */
  ["Profile updated", "Profil yangilandi", "Профиль обновлён"],
  ["Password changed", "Parol o'zgartirildi", "Пароль изменён"],
  ["New passwords do not match", "Yangi parollar mos kelmadi", "Новые пароли не совпадают"],
  ["Email address is invalid", "Email manzili noto'g'ri", "Некорректный адрес email"],
  ["Password must be at least 8 characters", "Parol kamida 8 belgidan iborat bo'lishi kerak", "Пароль должен содержать минимум 8 символов"],

  /* ── Kirish sahifasi ── */
  ["Welcome 👋", "Xush kelibsiz 👋", "Добро пожаловать 👋"],
  ["Sign in to your account to continue", "Davom etish uchun hisobingizga kiring", "Войдите в аккаунт, чтобы продолжить"],
  ["Show password", "Parolni ko'rsatish", "Показать пароль"],
  ["Need a CRM for your center?", "Markazingiz uchun CRM kerakmi?", "Нужна CRM для вашего центра?"],
  ["Submit an application", "Ariza qoldiring", "Оставьте заявку"],
  ["Demo login:", "Demo kirish:", "Демо-вход:"],
  ["Manage your learning center", "O'quv markazingizni", "Управляйте учебным"],
  ["with ease", "oson boshqaring", "центром легко"],
  ["Manage students, groups and teachers in one place", "O'quvchilar, guruhlar va o'qituvchilarni bir joyda boshqaring", "Управляйте учениками, группами и преподавателями в одном месте"],
  ["Track payments, debtors and expenses", "To'lovlar, qarzdorlar va xarajatlar hisobi", "Учёт платежей, должников и расходов"],
  ["Control attendance, reminders and leads", "Davomat, eslatmalar va lead'lar nazorati", "Контроль посещаемости, напоминаний и лидов"],
  ["Enter your phone number.", "Telefon raqamni kiriting.", "Введите номер телефона."],
  ["Enter your password.", "Parolni kiriting.", "Введите пароль."],
  ["Incorrect phone number or password", "Telefon raqam yoki parol noto'g'ri", "Неверный номер телефона или пароль"],

  /* ── Ariza (SignUp) ── */
  ["Application received. Our manager will contact you soon.", "Arizangiz qabul qilindi. Menejerimiz tez orada bog'lanadi.", "Ваша заявка принята. Менеджер скоро свяжется с вами."],
  ["Surname must be at least 2 characters", "Familiya kamida 2 belgidan iborat bo'lishi kerak", "Фамилия должна содержать минимум 2 символа"],
  ["Enter the company name", "Kompaniya nomini kiriting", "Введите название компании"],

  /* ── Eslatmalar ── */
  ["Reopen", "Qayta ochish", "Вернуть в работу"],
  ["Delete this reminder?", "Bu eslatma o'chirilsinmi?", "Удалить это напоминание?"],
  ["Due date", "Muddat", "Срок"],
  ["Enter the due date", "Muddatni kiriting", "Укажите срок"],
  ["From: {0}", "Boshlanish: {0}", "С: {0}"],
  ["To: {0}", "Tugash: {0}", "По: {0}"],
];
