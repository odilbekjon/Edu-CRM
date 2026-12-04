import type { ApiGroup } from "../../../../../api";

export interface LeftStudentRow {
  key: string;
  studentId: number;
  name: string;
  phone: string;
  balance: number;
  groupId: number;
  group: string;
  course: string;
  teacher: string;
  /** Guruhga qo'shilgan sana ("YYYY-MM-DD") */
  joinedAt: string;
}

/** Guruhdan chiqarilgan (enrolled = false) o'quvchilar — har bir (guruh, o'quvchi) juftligi bitta qator */
export function collectLeftStudents(groups: ApiGroup[]): LeftStudentRow[] {
  const rows: LeftStudentRow[] = [];
  for (const g of groups) {
    for (const s of g.students) {
      if (s.enrolled) continue;
      rows.push({
        key: `${g.id}-${s.id}`,
        studentId: s.id,
        name: s.fullName,
        phone: s.phone,
        balance: s.balance,
        groupId: g.id,
        group: g.name,
        course: g.course.name,
        teacher: g.teacher.fullName,
        joinedAt: s.joinedAt.slice(0, 10),
      });
    }
  }
  return rows;
}
