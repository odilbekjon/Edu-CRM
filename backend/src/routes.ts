// Barcha /api yo'llari shu yerda ulanadi. Yangi modul qo'shganda faqat shu faylga bitta qator qo'shing.
import { Router } from "express";
import { appDataRouter } from "./modules/appData";
import { attendanceRouter } from "./modules/attendance";
import { authRouter } from "./modules/auth";
import { catalogRouter } from "./modules/catalog";
import { dashboardRouter } from "./modules/dashboard";
import { expensesRouter } from "./modules/expenses";
import { gradesRouter } from "./modules/grades";
import { groupsRouter } from "./modules/groups";
import { leadsRouter } from "./modules/leads";
import { notificationsRouter } from "./modules/notifications";
import { paymentsRouter } from "./modules/payments";
import { publicRouter } from "./modules/public";
import { remindersRouter } from "./modules/reminders";
import { studentsRouter } from "./modules/students";
import { usersRouter } from "./modules/users";

export function buildApiRouter(): Router {
  const api = Router();
  api.use("/auth", authRouter);
  api.use("/public", publicRouter);
  api.use("/users", usersRouter);
  api.use(catalogRouter); // /branches, /courses, /rooms
  api.use("/groups", groupsRouter);
  api.use("/students", studentsRouter);
  api.use("/payments", paymentsRouter);
  api.use("/expenses", expensesRouter);
  api.use("/leads", leadsRouter);
  api.use("/reminders", remindersRouter);
  api.use("/notifications", notificationsRouter);
  api.use("/attendance", attendanceRouter);
  api.use("/grades", gradesRouter);
  api.use("/dashboard", dashboardRouter);
  api.use("/app-data", appDataRouter);
  return api;
}
