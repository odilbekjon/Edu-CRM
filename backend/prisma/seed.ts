// `npm run seed`       — SEED_DEMO / ADMIN_* sozlamalariga ko'ra (server ishga tushganda bajariladigan ish bilan bir xil)
// `npm run seed:demo`  — SEED_DEMO sozlamasidan qat'i nazar demo ma'lumotlarni yuklaydi (faqat bo'sh bazaga)
import { prisma } from "../src/db";
import { ensureSeed } from "../src/seed";

async function main() {
  const demo = process.argv.includes("--demo") ? true : undefined;
  console.log(`[seed] ${await ensureSeed({ demo })}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
