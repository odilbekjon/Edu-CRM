import { useEffect, useMemo, useState } from "react";
import { attendanceApi } from "../../../../api";
import { useData } from "../../../../Context/DataContext";
import type { Group } from "../../../../types/crm";

type TabType = "attendance" | "schedule" | "salary";

interface DayInfo {
  date: number;
  iso: string;
  weekday: number; // 0 = yakshanba
  month: string;
  dayName: string;
  isWeekend: boolean;
  isToday: boolean;
  isPast: boolean;
}

const DAY_NAMES = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTH_SHORT = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

const pad = (n: number) => String(n).padStart(2, "0");

/** Mahalliy sana (UTC emas): toISOString() Toshkentda kechasi kecha sanasini berib yuborardi */
const localISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const currentMonth = () => localISO(new Date()).slice(0, 7);

function getDaysInMonth(year: number, month: number): DayInfo[] {
  const todayIso = localISO(new Date());
  const count = new Date(year, month, 0).getDate();
  const days: DayInfo[] = [];
  for (let d = 1; d <= count; d++) {
    const date = new Date(year, month - 1, d);
    const weekday = date.getDay();
    const iso = localISO(date);
    days.push({
      date: d,
      iso,
      weekday,
      month: MONTH_SHORT[month - 1],
      dayName: DAY_NAMES[weekday],
      isWeekend: weekday === 0 || weekday === 6,
      isToday: iso === todayIso,
      isPast: iso < todayIso,
    });
  }
  return days;
}

/** Guruh dars kunlari ("Odd days" / "Even days" / "Every day") -> hafta kunlari raqamlari */
function lessonWeekdays(days: string): number[] {
  const s = days.toLowerCase();
  if (/odd|toq|нечёт|нечет/.test(s)) return [1, 3, 5];
  if (/even|juft|чёт|чет/.test(s)) return [2, 4, 6];
  if (/every|har kuni|ежедневно/.test(s)) return [1, 2, 3, 4, 5, 6];
  return [];
}

const TABS: { key: TabType; label: string }[] = [
  { key: "attendance", label: "Teacher attendance reports" },
  { key: "schedule", label: "Teacher work schedule" },
  { key: "salary", label: "Salary calculation" },
];

export const TeacherAttendanceReports = () => {
  const { teachers, groups, loading } = useData();
  const [activeTab, setActiveTab] = useState<TabType>("attendance");
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  // groupId -> darslar (davomat belgilangan) sanalari
  const [heldByGroup, setHeldByGroup] = useState<Map<number, Set<string>>>(new Map());
  const [marksLoading, setMarksLoading] = useState(false);

  const [year, month] = useMemo(() => {
    const [y, m] = selectedMonth.split("-").map(Number);
    return Number.isFinite(y) && Number.isFinite(m) ? [y, m] : [new Date().getFullYear(), new Date().getMonth() + 1];
  }, [selectedMonth]);

  const days = useMemo(() => getDaysInMonth(year, month), [year, month]);

  // Tanlangan oy uchun har bir guruhning davomat belgilari: o'qituvchi shu kuni dars o'tgan, deb hisoblanadi
  useEffect(() => {
    if (activeTab !== "attendance") return;
    let cancelled = false;
    setMarksLoading(true);
    const key = `${year}-${pad(month)}`;
    Promise.all(
      groups.map((g) =>
        attendanceApi
          .month(g.id, key)
          .then((rows) => [g.id, new Set(rows.map((r) => r.date))] as const)
          .catch(() => [g.id, new Set<string>()] as const),
      ),
    ).then((entries) => {
      if (cancelled) return;
      setHeldByGroup(new Map(entries));
      setMarksLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [groups, year, month, activeTab]);

  const rows = useMemo(() => {
    const groupsByTeacher = new Map<number, Group[]>();
    for (const g of groups) {
      const list = groupsByTeacher.get(g.teacherId) ?? [];
      list.push(g);
      groupsByTeacher.set(g.teacherId, list);
    }
    return teachers.map((t) => {
      const tg = groupsByTeacher.get(t.id) ?? [];
      const scheduled = new Set<number>(tg.flatMap((g) => lessonWeekdays(g.days)));
      const attendance: Record<string, "present" | "absent" | null> = {};
      let plan = 0;
      let came = 0;
      let extra = 0;
      for (const d of days) {
        const held = tg.some((g) => heldByGroup.get(g.id)?.has(d.iso));
        const planned = scheduled.has(d.weekday);
        if (planned) plan++;
        if (held) {
          attendance[d.iso] = "present";
          came++;
          if (!planned) extra++;
        } else if (planned && d.isPast) {
          attendance[d.iso] = "absent";
        } else {
          attendance[d.iso] = null;
        }
      }
      return { teacher: t, groups: tg, attendance, plan, came, extra };
    });
  }, [teachers, groups, days, heldByGroup]);

  const isLoading = (loading && teachers.length === 0) || marksLoading;

  return (
    <div className="mx-auto w-full max-w-[1400px] p-4 sm:p-5">
      <h1 className="mb-5 text-2xl font-medium text-ink">Teacher attendance reports</h1>

      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        {/* Tabs */}
        <div className="flex overflow-x-auto border-b border-line" role="tablist">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              role="tab"
              aria-selected={activeTab === tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`-mb-px shrink-0 whitespace-nowrap border-b-2 px-4 py-3.5 text-sm font-medium transition-colors sm:px-5 ${
                activeTab === tab.key ? "border-[var(--primary)] text-[var(--primary)]" : "border-transparent text-muted hover:text-body"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-3 sm:p-4">
          {activeTab === "attendance" && (
            <>
              {/* Month picker */}
              <label className="mb-4 flex w-full items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-body sm:max-w-sm">
                <svg className="h-4 w-4 shrink-0 text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                  <rect x="3" y="4" width="18" height="18" rx="2" strokeWidth="1.5" />
                  <path d="M16 2v4M8 2v4M3 10h18" strokeWidth="1.5" />
                </svg>
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
                  className="flex-1 cursor-pointer bg-transparent text-sm text-body outline-none"
                />
              </label>

              {/* Table */}
              <div className="overflow-x-auto rounded-lg border border-line">
                <table className="border-collapse text-xs" style={{ minWidth: 900 }}>
                  <thead>
                    <tr>
                      <th className="sticky left-0 z-10 min-w-[140px] border-b border-r border-line bg-surface2 px-3 py-2 text-left font-medium text-body">
                        Teachers
                      </th>
                      {days.map((day) => (
                        <th
                          key={day.date}
                          className={`whitespace-nowrap border-b border-r border-line px-2 py-2 text-center font-medium ${
                            day.isToday ? "bg-[rgba(245,158,11,0.15)] text-amber-600" : day.isWeekend ? "bg-surface2 text-muted" : "bg-surface2 text-body"
                          }`}
                        >
                          <span className="block text-xs font-medium">
                            {day.date}-{day.month}
                          </span>
                          <span className={`block text-[11px] font-normal ${day.isToday ? "text-amber-500" : "text-muted"}`}>{day.dayName}</span>
                        </th>
                      ))}
                      <th className="min-w-[80px] whitespace-nowrap border-b border-r border-line bg-surface2 px-2 py-2 text-center font-medium text-body">Full work day</th>
                      <th className="min-w-[60px] border-b border-r border-line bg-surface2 px-2 py-2 text-center font-medium text-body">Came</th>
                      <th className="min-w-[60px] border-b border-line bg-surface2 px-2 py-2 text-center font-medium text-body">Extra</th>
                    </tr>
                  </thead>
                  <tbody>
                    {isLoading ? (
                      <tr>
                        <td colSpan={days.length + 4} className="py-12 text-center text-sm text-muted">
                          Loading...
                        </td>
                      </tr>
                    ) : rows.length === 0 ? (
                      <tr>
                        <td colSpan={days.length + 4} className="py-12 text-center text-sm text-muted">
                          No Data
                        </td>
                      </tr>
                    ) : (
                      rows.map(({ teacher, attendance, plan, came, extra }) => (
                        <tr key={teacher.id} className="hover:bg-surface2">
                          <td className="sticky left-0 z-10 whitespace-nowrap border-r border-t border-line bg-surface px-3 py-2 font-medium text-ink">
                            {teacher.fullName}
                          </td>
                          {days.map((day) => {
                            const status = attendance[day.iso];
                            return (
                              <td
                                key={day.date}
                                className={`border-r border-t border-line px-2 py-2 text-center ${day.isWeekend ? "bg-surface2" : ""}`}
                              >
                                {status === "present" && (
                                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[rgba(34,197,94,0.18)] text-[10px] font-medium text-green-600">
                                    ✓
                                  </span>
                                )}
                                {status === "absent" && (
                                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[rgba(239,68,68,0.18)] text-[10px] font-medium text-red-500">
                                    ✗
                                  </span>
                                )}
                              </td>
                            );
                          })}
                          <td className="border-r border-t border-line px-2 py-2 text-center text-body">{plan}</td>
                          <td className="border-r border-t border-line px-2 py-2 text-center text-body">{came}</td>
                          <td className="border-t border-line px-2 py-2 text-center text-body">{extra}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs text-muted">
                ✓ — attendance was marked in one of the teacher's groups that day (lesson held). ✗ — a scheduled lesson in the past without marked attendance.
              </p>
            </>
          )}

          {activeTab === "schedule" && (
            <div className="overflow-x-auto rounded-lg border border-line">
              <table className="w-full border-collapse text-xs" style={{ minWidth: 820 }}>
                <thead>
                  <tr>
                    <th className="sticky left-0 z-10 min-w-[140px] border-b border-r border-line bg-surface2 px-3 py-2 text-left font-medium text-body">Teachers</th>
                    {WEEK_ORDER.map((wd) => (
                      <th key={wd} className="border-b border-r border-line bg-surface2 px-2 py-2 text-center font-medium text-body last:border-r-0">
                        {DAY_NAMES[wd]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-sm text-muted">
                        No Data
                      </td>
                    </tr>
                  ) : (
                    rows.map(({ teacher, groups: tg }) => (
                      <tr key={teacher.id} className="align-top hover:bg-surface2">
                        <td className="sticky left-0 z-10 whitespace-nowrap border-r border-t border-line bg-surface px-3 py-2 font-medium text-ink">{teacher.fullName}</td>
                        {WEEK_ORDER.map((wd) => {
                          const lessons = tg
                            .filter((g) => lessonWeekdays(g.days).includes(wd))
                            .sort((a, b) => a.lessonStartTime.localeCompare(b.lessonStartTime));
                          return (
                            <td key={wd} className="border-r border-t border-line px-1.5 py-1.5 last:border-r-0">
                              <div className="flex flex-col gap-1">
                                {lessons.map((g) => (
                                  <div key={g.id} className="rounded-md px-2 py-1 leading-tight" style={{ background: "var(--primary-tint)", color: "var(--primary)" }}>
                                    <div className="font-semibold">{g.lessonStartTime}</div>
                                    <div className="truncate" data-no-translate>
                                      {g.name}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "salary" && <div className="py-12 text-center text-sm text-muted">Salary calculation coming soon</div>}
        </div>
      </div>
    </div>
  );
};
