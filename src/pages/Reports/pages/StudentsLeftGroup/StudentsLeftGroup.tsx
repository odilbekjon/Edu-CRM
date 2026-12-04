import { useMemo, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, LabelList, ResponsiveContainer } from "recharts";
import { useData } from "../../../../Context/DataContext";
import { collectLeftStudents } from "../../../Settings/office/pages/studentLeft/leftStudents";
import { BTN_GHOST, CARD_CLS } from "../../../Finance/lib";
import { Field, LoadState, Notice, PageTitle, SelectInput, StatCard } from "../../../Finance/ui";

const TOOLTIP_STYLE = { fontSize: 12, borderRadius: 8, border: "1px solid var(--border)", background: "var(--surface)", color: "var(--ink)" };

const count = (xs: string[]) => {
  const m = new Map<string, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
};

const BarCard = ({ title, data }: { title: string; data: Array<{ name: string; value: number }> }) => (
  <div className={`${CARD_CLS} p-4 min-w-0`}>
    <p className="text-sm font-semibold text-ink mb-3">{title}</p>
    {data.length === 0 ? (
      <div className="flex items-center justify-center text-sm text-muted" style={{ height: 160 }}>No data</div>
    ) : (
      <ResponsiveContainer width="100%" height={Math.max(160, data.length * 36 + 24)}>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 32, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--border)" />
          <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "var(--muted)" }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11, fill: "var(--text)" }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: "var(--surface-2)" }} />
          <Bar dataKey="value" fill="#5c7cfa" radius={[0, 3, 3, 0]} name="Students">
            <LabelList dataKey="value" position="right" style={{ fontSize: 11, fill: "var(--text)" }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    )}
  </div>
);

export const StudentsLeftGroup = () => {
  const { apiGroups, loading, loadError, refresh } = useData();
  const all = useMemo(() => collectLeftStudents(apiGroups), [apiGroups]);

  const [course, setCourse] = useState("");
  const [teacher, setTeacher] = useState("");

  const courseOptions = useMemo(() => [...new Set(all.map((r) => r.course))].sort(), [all]);
  const teacherOptions = useMemo(() => [...new Set(all.map((r) => r.teacher))].sort(), [all]);
  const rows = useMemo(
    () => all.filter((r) => (!course || r.course === course) && (!teacher || r.teacher === teacher)),
    [all, course, teacher],
  );

  const byTeacher = useMemo(() => count(rows.map((r) => r.teacher)), [rows]);
  const byCourse = useMemo(() => count(rows.map((r) => r.course)), [rows]);
  const byGroup = useMemo(() => count(rows.map((r) => r.group)), [rows]);

  return (
    <div className="p-4 sm:p-6">
      <PageTitle title="Students left the group" />

      <Notice>The date and the reason of leaving are not recorded yet, so this report counts all students who were removed from their groups.</Notice>

      <LoadState loading={loading} error={loadError} onRetry={() => void refresh()} hasData={apiGroups.length > 0} />

      <div className={`${CARD_CLS} px-5 py-4 mb-4`}>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <Field label="Course"><SelectInput value={course} onChange={setCourse} options={courseOptions} /></Field>
          <Field label="Teacher"><SelectInput value={teacher} onChange={setTeacher} options={teacherOptions} /></Field>
          <div>
            <button type="button" className={BTN_GHOST + " w-full"} onClick={() => { setCourse(""); setTeacher(""); }}>Reset</button>
          </div>
        </div>
      </div>

      <div className="mb-4 max-w-sm">
        <StatCard label="Students left the group" tone="danger" value={rows.length} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <BarCard title="By teacher" data={byTeacher} />
        <BarCard title="By course" data={byCourse} />
        <BarCard title="By group" data={byGroup} />
      </div>
    </div>
  );
};
