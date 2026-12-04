import { useState } from "react";
import { SIDEBAR_ITEMS } from "./Shared";
import GeneralContent from "./GeneralContent/GeneralContent";
import SignIn from "./SignIn/SignIn";
import LeadForm from "./LeadForm/LeadForm";
import PaymentMethods from "./PaymentMethods/PaymentMethods";
import Communication from "./Communication/Communication";
import Integrations from "./Integrations/Integrations";
import Exams from "./Exams/Exams";
import Invoice from "./Invoice/Invoice";
import Accural from "./Accural/Accural";
import LandingPage from "./LandingPage/LandingPage";
import { PreviewNotice } from "../../../common";

const PAGES: Record<string, () => JSX.Element> = {
  general: GeneralContent,
  signin: SignIn,
  lead: LeadForm,
  payment: PaymentMethods,
  communication: Communication,
  integrations: Integrations,
  exams: Exams,
  invoice: Invoice,
  accural: Accural,
  landing: LandingPage,
};

// Real rejimda (VITE_API_URL) serverga saqlanadigan bo'limlar (general_settings). Qolganlarida (SMS, integratsiyalar,
// to'lov usullari, kirish sahifasi va h.k.) parol/token yoki fayl bor — ular saqlanmaydi, ogohlantirish qoladi
const SERVER_SAVED = new Set(["general", "accural", "exams", "invoice"]);

export const General = () => {
  const [activePage, setActivePage] = useState("general");
  const Page = PAGES[activePage] ?? GeneralContent;

  return (
    <div className="flex flex-col md:flex-row md:items-stretch min-h-full">
      {/* Ichki menyu: telefonda gorizontal tablar, kengroq ekranda chap ustun */}
      <nav
        aria-label="General settings"
        className="shrink-0 bg-surface border-b md:border-b-0 md:border-r border-line md:w-52 md:pt-4"
      >
        <ul className="flex md:flex-col gap-1 md:gap-0 overflow-x-auto md:overflow-visible px-2 py-2 md:p-0 m-0 list-none">
          {SIDEBAR_ITEMS.map((item) => {
            const active = activePage === item.key;
            return (
              <li key={item.key} className="shrink-0">
                <button
                  type="button"
                  onClick={() => setActivePage(item.key)}
                  aria-current={active ? "page" : undefined}
                  className={`w-full text-left whitespace-nowrap md:whitespace-normal text-[13px] px-3.5 md:px-5 py-2 md:py-2.5 rounded-full md:rounded-none transition-colors border md:border-0 md:border-r-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--primary)] ${
                    active
                      ? "font-medium text-[color:var(--primary)] bg-[color:var(--primary-tint)] border-[color:var(--primary)] md:border-r-[color:var(--primary)]"
                      : "text-muted border-line md:border-r-transparent hover:bg-surface2"
                  }`}
                >
                  {item.label}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Faol sahifa */}
      <div className="flex-1 min-w-0 bg-surface2">
        <div className="px-4 pt-4 md:px-5"><PreviewNotice server={SERVER_SAVED.has(activePage) ? null : undefined} /></div>
        <Page />
      </div>
    </div>
  );
};
