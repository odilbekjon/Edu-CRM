import { describe, expect, it } from "vitest";
import { ApiError } from "../src/lib/errors";
import {
  dayOf, emailOf, idOf, intIn, money, normPhone, numIn, optDay, optText, paramId, periodOf, phoneOf, pick, queryId, tagsOf, text, timeOf,
} from "../src/lib/validate";

const msg = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(ApiError);
    expect((e as ApiError).status).toBe(400);
    return (e as ApiError).message;
  }
  throw new Error("xato kutilgan edi");
};

describe("validate.ts (mock bilan bir xil xabarlar)", () => {
  it("text", () => {
    expect(text("  Ali ", "Ism")).toBe("Ali");
    expect(text(12, "Ism")).toBe("12");
    expect(msg(() => text("", "Ism"))).toBe("Ism kerak");
    expect(msg(() => text(undefined, "Ism"))).toBe("Ism kerak");
    expect(msg(() => text("a", "Ism", 2, 80))).toBe("Ism kamida 2 belgi bo'lishi kerak");
    expect(msg(() => text("x".repeat(81), "Ism", 2, 80))).toBe("Ism 80 belgidan oshmasligi kerak");
  });

  it("optText", () => {
    expect(optText(undefined, "Izoh")).toBeNull();
    expect(optText("", "Izoh")).toBeNull();
    expect(optText("   ", "Izoh")).toBeNull();
    expect(optText(" a ", "Izoh")).toBe("a");
    expect(msg(() => optText("x".repeat(11), "Izoh", 10))).toBe("Izoh 10 belgidan oshmasligi kerak");
  });

  it("money", () => {
    expect(money("1500.4")).toBe(1500);
    expect(money(0, "Narx", true)).toBe(0);
    expect(money(100_000_000_000)).toBe(100_000_000_000);
    expect(msg(() => money(0))).toBe("Summa 0 dan katta bo'lishi kerak");
    expect(msg(() => money(-1, "Narx", true))).toBe("Narx manfiy bo'lmasligi kerak");
    expect(msg(() => money("abc", "Narx", true))).toBe("Narx manfiy bo'lmasligi kerak");
    expect(msg(() => money(100_000_000_001, "Narx"))).toBe("Narx juda katta");
  });

  it("intIn / numIn", () => {
    expect(intIn("5", "Sig'im", 1, 500)).toBe(5);
    expect(msg(() => intIn(1.5, "Sig'im", 1, 500))).toBe("Sig'im 1 dan 500 gacha butun son bo'lishi kerak");
    expect(msg(() => intIn(501, "Sig'im", 1, 500))).toBe("Sig'im 1 dan 500 gacha butun son bo'lishi kerak");
    expect(numIn("12.345", "Foiz", 0, 100)).toBe(12.35);
    expect(msg(() => numIn(101, "Foiz", 0, 100))).toBe("Foiz 0 dan 100 gacha bo'lishi kerak");
  });

  it("dayOf / optDay / periodOf / timeOf", () => {
    expect(dayOf("2026-02-28")).toBe("2026-02-28");
    expect(msg(() => dayOf(""))).toBe("Sana kerak");
    expect(msg(() => dayOf("2026-02-30", "Tug'ilgan sana"))).toBe("Tug'ilgan sana YYYY-MM-DD ko'rinishida bo'lishi kerak");
    expect(msg(() => dayOf("2026-2-3"))).toBe("Sana YYYY-MM-DD ko'rinishida bo'lishi kerak");
    expect(optDay(null, "X")).toBeNull();
    expect(periodOf("2026-12")).toBe("2026-12");
    expect(msg(() => periodOf("2026-13"))).toBe("Davr YYYY-MM ko'rinishida bo'lishi kerak");
    expect(timeOf("9:05")).toBe("09:05");
    expect(msg(() => timeOf("24:00"))).toBe("Dars vaqti SS:DD ko'rinishida bo'lishi kerak (masalan 09:00)");
  });

  it("idOf / pick / paramId / queryId", () => {
    expect(idOf("7", "Filial")).toBe(7);
    expect(msg(() => idOf(0, "Filial"))).toBe("Filial noto'g'ri");
    expect(msg(() => idOf("abc", "Filial"))).toBe("Filial noto'g'ri");
    expect(msg(() => idOf(2 ** 40, "Filial"))).toBe("Filial noto'g'ri");
    expect(pick("ceo", ["ceo", "admin"] as const, "Rol")).toBe("ceo");
    expect(msg(() => pick("x", ["ceo", "admin"] as const, "Rol"))).toBe("Rol noto'g'ri");
    expect(paramId("12")).toBe(12);
    expect(paramId("abc")).toBeNull();
    expect(paramId("1.5")).toBeNull();
    expect(paramId("99999999999")).toBeNull();
    expect(paramId("0")).toBeNull();
    expect(queryId(undefined)).toBeUndefined();
    expect(queryId("abc")).toBeUndefined();
    expect(queryId("0")).toBeUndefined();
    expect(queryId("3")).toBe(3);
    expect(queryId("-3")).toBeNull();
    expect(queryId("1.5")).toBeNull();
  });

  it("emailOf / tagsOf / phone", () => {
    expect(emailOf("")).toBeNull();
    expect(emailOf("a@b.co")).toBe("a@b.co");
    expect(msg(() => emailOf("nope"))).toBe("Email noto'g'ri");
    expect(tagsOf([" a ", "b"])).toEqual(["a", "b"]);
    expect(msg(() => tagsOf("x"))).toBe("Teglar ro'yxat bo'lishi kerak");
    expect(msg(() => tagsOf(Array(11).fill("a")))).toBe("Teglar soni 10 tadan oshmasligi kerak");
    expect(msg(() => tagsOf(["x".repeat(31)]))).toBe("Teg 30 belgidan oshmasligi kerak");
    expect(normPhone("+998 (91) 517-97-74")).toBe("915179774");
    expect(normPhone("(93) 986-66-76")).toBe("939866676");
    expect(phoneOf("91 517 97 74")).toBe("915179774");
    expect(msg(() => phoneOf("12345"))).toBe("Telefon raqam 9 ta raqamdan iborat bo'lishi kerak");
  });
});
