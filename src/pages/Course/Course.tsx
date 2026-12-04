import { Navigate } from "react-router-dom";

/** Kurslar ro'yxati Sozlamalar → Ofis → Kurslar bo'limida; bu yo'l ishlatilib qolsa — o'sha sahifaga yo'naltiramiz */
export const Course = () => <Navigate to="/settings/office/courses" replace />;
