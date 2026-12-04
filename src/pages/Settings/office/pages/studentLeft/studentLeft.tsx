import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { formatStudentPhone } from "../../../../../api";
import { useData } from "../../../../../Context/DataContext";
import { BTN_GHOST, CARD_CLS, digitsOnly, fmt, fmtDate, norm } from "../../../../Finance/lib";
import { EmptyCell, Field, LoadState, Notice, Pager, SelectInput, TextInput } from "../../../../Finance/ui";
import { collectLeftStudents } from "./leftStudents";

const PAGE_SIZE = 10;
const th = "px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wide whitespace-nowrap";

export const StudentLeft = () => {
  const { apiGroups, loading, loadError, refresh } = useData();
  const all = useMemo(() => collectLeftStudents(apiGroups), [apiGroups]);

  const [search, setSearch] = useState("");
  const [course, setCourse] = useState("");
  const [group, setGroup] = useState("");
  const [teacher, setTeacher] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [search, course, group, teacher]);

  const uniq = (xs: string[]) => [...new Set(xs)].sort();
  const courseOptions = useMemo(() => uniq(all.map((r) => r.course)), [all]);
  const groupOptions = useMemo(() => uniq(all.map((r) => r.group)), [all]);
  const teacherOptions = useMemo(() => uniq(all.map((r) => r.teacher)), [all]);

  const filtered = useMemo(() => {
    const q = norm(search);
    const qd = digitsOnly(search);
    return all.filter((r) => {
      if (q && !(r.name.toLowerCase().includes(q) || (qd && r.phone.includes(qd)))) return false;
      if (course && r.course !== course) return false;
      if (group && r.group !== group) return false;
      if (teacher && r.teacher !== teacher) return false;
      return true;
    });
  }, [all, search, course, group, teacher]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const curPage = Math.min(page, pages);
  const rows = filtered.slice((curPage - 1) * PAGE_SIZE, curPage * PAGE_SIZE);

  const reset = () => {
    setSearch(""); setCourse(""); setGroup(""); setTeacher("");
  };

  return (
    <div className="p-4 sm:p-6">
      <h1 className="text-xl sm:text-2xl font-semibold text-ink mb-4">Students left group</h1>

      <Notice>The date and the reason of leaving are not recorded yet, so only the group, teacher and join date are shown.</Notice>

      <LoadState loading={loading} error={loadError} onRetry={() => void refresh()} hasData={apiGroups.length > 0} />

      <div className={`${CARD_CLS} px-5 py-4 mb-4`}>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <Field label="Search"><TextInput value={search} onChange={setSearch} placeholder="Search by name or phone" /></Field>
          <Field label="Course"><SelectInput value={course} onChange={setCourse} options={courseOptions} /></Field>
          <Field label="Select group"><SelectInput value={group} onChange={setGroup} options={groupOptions} /></Field>
          <Field label="Teacher"><SelectInput value={teacher} onChange={setTeacher} options={teacherOptions} /></Field>
          <div><button type="button" onClick={reset} className={BTN_GHOST + " w-full"}>Reset</button></div>
        </div>
      </div>

      <div className={`${CARD_CLS} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="min-w-[760px] w-full text-sm">
            <thead>
              <tr className="border-b border-line bg-surface2">
                <th className={th + " w-10"}>#</th>
                <th className={th}>Name</th>
                <th className={th}>Phone</th>
                <th className={th}>Course</th>
                <th className={th}>Group</th>
                <th className={th}>Teacher</th>
                <th className={th}>Joined</th>
                <th className={th + " text-right"}>Balance</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.key} className="border-b border-line last:border-0 hover:bg-surface2 transition-colors text-body">
                  <td className="px-4 py-3 text-muted text-xs">{(curPage - 1) * PAGE_SIZE + i + 1}</td>
                  <td className="px-4 py-3 font-medium text-ink">
                    <Link to={`/students/${r.studentId}`} className="hover:text-[color:var(--primary)] hover:underline">{r.name}</Link>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">{formatStudentPhone(r.phone)}</td>
                  <td className="px-4 py-3">{r.course}</td>
                  <td className="px-4 py-3">{r.group}</td>
                  <td className="px-4 py-3">{r.teacher}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{fmtDate(r.joinedAt)}</td>
                  <td className={`px-4 py-3 text-right whitespace-nowrap font-semibold ${r.balance < 0 ? "text-red-500" : "text-body"}`}>{fmt(r.balance)} UZS</td>
                </tr>
              ))}
              {rows.length === 0 && !loading && <EmptyCell cols={8} text="No Data" />}
            </tbody>
          </table>
        </div>
        <Pager page={curPage} pageSize={PAGE_SIZE} total={filtered.length} onPage={setPage} noun="students" />
      </div>
    </div>
  );
};
