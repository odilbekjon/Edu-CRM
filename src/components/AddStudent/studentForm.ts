// O'quvchi formasi uchun umumiy turlar va yordamchilar (qo'shish va tahrirlash drawer'lari ishlatadi)
import { phoneDigits } from "../../api";

export interface StudentFormValues {
  name: string;
  phone: string;
  phone2: string;
  dob: string;
  gender: "" | "Male" | "Female";
  comment: string;
  /** Faqat yangi o'quvchi qo'shishda: darhol guruhga qo'shish */
  groupId: number | null;
}

export const EMPTY_STUDENT_FORM: StudentFormValues = {
  name: "", phone: "", phone2: "", dob: "", gender: "", comment: "", groupId: null,
};

/** Kiritilayotgan telefonni "93 650 87 92" ko'rinishiga keltiradi (faqat 9 raqam) */
export const formatPhoneInput = (raw: string): string => {
  const d = phoneDigits(raw).slice(0, 9);
  return [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean).join(" ");
};

export type StudentFormErrors = Partial<Record<"name" | "phone" | "phone2", string>>;

export const validateStudentForm = (v: StudentFormValues): StudentFormErrors => {
  const errors: StudentFormErrors = {};
  if (v.name.trim().length < 2) errors.name = "Name must be at least 2 characters";
  if (phoneDigits(v.phone).length !== 9) errors.phone = "Phone number must have 9 digits";
  if (v.phone2.trim() && phoneDigits(v.phone2).length !== 9) errors.phone2 = "Phone number must have 9 digits";
  return errors;
};

/** Forma qiymatlaridan API (POST/PATCH /students) uchun tana */
export const toStudentPayload = (v: StudentFormValues, includeGroup: boolean): Record<string, unknown> => ({
  fullName: v.name.trim(),
  phone: phoneDigits(v.phone),
  phone2: v.phone2.trim() ? phoneDigits(v.phone2) : null,
  dob: v.dob || null,
  gender: v.gender || null,
  comment: v.comment.trim() || null,
  ...(includeGroup && v.groupId ? { groupId: v.groupId } : {}),
});
