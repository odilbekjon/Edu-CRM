import { describe, expect, it } from "vitest";
import { dayDate, dayStr, daysAgo, monthKeyAgo, startOfDay, todayISO } from "../src/lib/dates";

describe("sana yordamchilari (biznes vaqt zonasi: Asia/Tashkent, UTC+5)", () => {
  it("todayISO: UTC bo'yicha hali kecha bo'lsa ham Toshkentda bugun", () => {
    expect(todayISO(new Date("2026-12-04T20:30:00Z"))).toBe("2026-12-05"); // 01:30 Toshkent
    expect(todayISO(new Date("2026-12-04T18:59:00Z"))).toBe("2026-12-04"); // 23:59 Toshkent
    expect(todayISO(new Date("2026-12-04T19:00:00Z"))).toBe("2026-12-05");
  });

  it("daysAgo (manfiy — kelajak) va oy/yil chegaralari", () => {
    const now = new Date("2026-01-02T10:00:00Z");
    expect(daysAgo(0, now)).toBe("2026-01-02");
    expect(daysAgo(3, now)).toBe("2025-12-30");
    expect(daysAgo(-1, now)).toBe("2026-01-03");
    expect(daysAgo(60, now)).toBe("2025-11-03");
  });

  it("monthKeyAgo yil chegarasidan o'tadi", () => {
    const now = new Date("2026-01-31T10:00:00Z");
    expect(monthKeyAgo(0, now)).toBe("2026-01");
    expect(monthKeyAgo(1, now)).toBe("2025-12");
    expect(monthKeyAgo(11, now)).toBe("2025-02");
    expect(monthKeyAgo(13, now)).toBe("2024-12");
  });

  it("startOfDay: Toshkent kuni boshlanishi UTC'da 19:00 (oldingi kun)", () => {
    expect(startOfDay("2026-12-01").toISOString()).toBe("2026-11-30T19:00:00.000Z");
    expect(startOfDay("2026-12-01", "UTC").toISOString()).toBe("2026-12-01T00:00:00.000Z");
  });

  it("dayDate <-> dayStr (@db.Date)", () => {
    expect(dayDate("2026-04-15").toISOString()).toBe("2026-04-15T00:00:00.000Z");
    expect(dayStr(dayDate("2026-04-15"))).toBe("2026-04-15");
    expect(dayStr(null)).toBeNull();
  });
});
