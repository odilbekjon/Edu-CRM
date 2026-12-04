// Ochiq (autentifikatsiyasiz) yo'llar: POST /public/applications (mock: routes.ts)
import { Router } from "express";
import { prisma } from "../db";
import { publicRoute } from "../lib/route";
import { emailOf, optText, phoneOf, text } from "../lib/validate";
import { limit } from "../middleware/rateLimit";

export const publicRouter = Router();

/** Veb-saytdagi ariza -> lead yaratadi (status "new", manba "Website application") */
publicRouter.post("/applications", limit("applications"), publicRoute(async (c) => {
  const b = c.body;
  const name = `${text(b.name, "Ism", 2, 60)} ${optText(b.surname, "Familiya", 60) ?? ""}`.trim();
  const phone = phoneOf(b.phone);
  const email = emailOf(b.email);
  const company = optText(b.company, "Kompaniya", 120);
  await prisma.lead.create({
    data: {
      name,
      phone,
      source: "Website application",
      status: "new",
      comment: [company && `Kompaniya: ${company}`, email && `Email: ${email}`].filter(Boolean).join("; ") || null,
    },
  });
  return { ok: true };
}));
