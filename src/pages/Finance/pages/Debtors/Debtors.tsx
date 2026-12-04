import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BsCashStack } from "react-icons/bs";
import { FiCopy } from "react-icons/fi";
import { useData } from "../../../../Context/DataContext";
import { useToast } from "../../../../Context/ToastContext";
import type { BadgeColor } from "../../../../types/crm";
import { BTN_GHOST, CARD_CLS, digitsOnly, fmt, fmtUZS, norm } from "../../lib";
import { EmptyCell, Field, LoadState, PageTitle, Pager, SelectInput, SortIcon, StatCard, TextInput } from "../../ui";

// ---------- Types ----------
interface DebtorGroup {
  id: number;
  name: string;
  badge: string;
  badgeColor: BadgeColor;
  teacher: string;
  schedule: string;
}

interface DebtorRow {
  id: number;
  name: string;
  phone: string;
  active: boolean;
  balance: number;
  comment: string;
  groups: DebtorGroup[];
}

type SearchBy = "Name" | "Phone" | "Group";
type StatusFilter = "Active (Not archived)" | "Archived" | "All";
type SortKey = "name" | "balance";

const STATUSES: StatusFilter[] = ["Active (Not archived)", "Archived", "All"];
const SEARCH_BY: SearchBy[] = ["Name", "Phone", "Group"];
const PAGE_SIZE_OPTIONS = [20, 25, 50];

const badgeCls = (color: BadgeColor) => {
  if (color === "blue") return "bg-blue-500/15 text-blue-600 dark:text-blue-300";
  if (color === "green") return "bg-green-500/15 text-green-600 dark:text-green-300";
  return "bg-amber-500/15 text-amber-600 dark:text-amber-300";
};

export const Debtors = () => {
  const { students, loading, loadError, refresh } = useData();
  const { toast } = useToast();

  // Qarzdorlar — balansi manfiy bo'lgan o'quvchilar. Bir o'quvchi bir nechta guruhda bo'lsa ham bitta qator
  // (balans o'quvchiga tegishli, shuning uchun jami summa ikki marta hisoblanmaydi).
  const debtors: DebtorRow[] = useMemo(() => {
    const map = new Map<number, DebtorRow>();
    for (const s of students) {
      if (s.balance >= 0) continue;
      let row = map.get(s.id);
      if (!row) {
        row = { id: s.id, name: s.name, phone: s.phone, active: false, balance: s.balance, comment: s.comment ?? "", groups: [] };
        map.set(s.id, row);
      }
      if (s.active) row.active = true;
      if (s.groupId !== 0) {
        row.groups.push({
          id: s.groupId, name: s.groupName, badge: s.groupBadge, badgeColor: s.groupBadgeColor,
          teacher: s.teacher, schedule: s.groupSchedule,
        });
      }
    }
    return [...map.values()];
  }, [students]);

  const groupOptions = useMemo(() => [...new Set(debtors.flatMap((d) => d.groups.map((g) => g.name)))].sort(), [debtors]);

  const [searchBy, setSearchBy] = useState<SearchBy>("Name");
  const [searchText, setSearchText] = useState("");
  const [status, setStatus] = useState<StatusFilter>("Active (Not archived)");
  const [group, setGroup] = useState("");
  const [debtFrom, setDebtFrom] = useState("");
  const [debtTo, setDebtTo] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [sortKey, setSortKey] = useState<SortKey>("balance");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc"); // balans: eng katta qarz (eng kichik son) birinchi

  useEffect(() => {
    setPage(1);
  }, [searchBy, searchText, status, group, debtFrom, debtTo, pageSize, sortKey, sortDir]);

  // ---------- Filter ----------
  const filtered = useMemo(() => {
    const q = norm(searchText);
    const qd = digitsOnly(searchText);
    const min = debtFrom.trim() === "" ? null : Math.abs(Number(debtFrom));
    const max = debtTo.trim() === "" ? null : Math.abs(Number(debtTo));
    const dir = sortDir === "asc" ? 1 : -1;
    return debtors
      .filter((d) => {
        if (q) {
          if (searchBy === "Name" && !d.name.toLowerCase().includes(q)) return false;
          if (searchBy === "Phone" && !(qd && digitsOnly(d.phone).includes(qd))) return false;
          if (searchBy === "Group" && !d.groups.some((g) => g.name.toLowerCase().includes(q))) return false;
        }
        if (group && !d.groups.some((g) => g.name === group)) return false;
        if (status === "Active (Not archived)" && !d.active) return false;
        if (status === "Archived" && d.active) return false;
        if (min !== null && -d.balance < min) return false;
        if (max !== null && -d.balance > max) return false;
        return true;
      })
      .sort((a, b) => (sortKey === "name" ? a.name.localeCompare(b.name) : a.balance - b.balance) * dir);
  }, [debtors, searchBy, searchText, status, group, debtFrom, debtTo, sortKey, sortDir]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const curPage = Math.min(page, pages);
  const paginated = filtered.slice((curPage - 1) * pageSize, curPage * pageSize);
  const totalBalance = filtered.reduce((a, d) => a + d.balance, 0);

  const allChecked = paginated.length > 0 && paginated.every((d) => selected.includes(d.id));
  const toggleAll = () => {
    if (allChecked) setSelected((s) => s.filter((id) => !paginated.some((d) => d.id === id)));
    else setSelected((s) => [...new Set([...s, ...paginated.map((d) => d.id)])]);
  };
  const toggleOne = (id: number) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir("asc"); }
  };

  const resetFilters = () => {
    setSearchBy("Name"); setSearchText(""); setStatus("Active (Not archived)"); setGroup(""); setDebtFrom(""); setDebtTo("");
  };

  const copyPhones = async () => {
    const phones = debtors.filter((d) => selected.includes(d.id)).map((d) => d.phone).join("\n");
    try {
      await navigator.clipboard.writeText(phones);
      toast("Telefon raqamlar nusxalandi", "success");
    } catch {
      toast("Nusxalab bo'lmadi", "error");
    }
  };

  const th = "px-3 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wide whitespace-nowrap";
  const sortable = (key: SortKey, label: string) => (
    <th className={th} aria-sort={sortKey === key ? (sortDir === "asc" ? "ascending" : "descending") : undefined}>
      <button type="button" onClick={() => handleSort(key)} className="uppercase tracking-wide font-semibold hover:text-ink">
        {label}
        <SortIcon active={sortKey === key} dir={sortDir} />
      </button>
    </th>
  );

  return (
    <div className="p-4 sm:p-6">
      <PageTitle title="Debtors" hint={<><span>Quantity</span> — {filtered.length}</>} />

      <LoadState loading={loading} error={loadError} onRetry={() => void refresh()} hasData={students.length > 0} />

      <div className="mb-4">
        <StatCard
          label="Total debt"
          tone="danger"
          value={<span className="text-2xl">{fmtUZS(totalBalance)}</span>}
          icon={<BsCashStack size={26} />}
        />
      </div>

      {/* Filter panel */}
      <div className={`${CARD_CLS} px-5 py-4 mb-4`}>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 items-end">
          <div className="sm:col-span-2 lg:col-span-1 min-w-0">
            <span className="block text-[11px] text-muted font-medium mb-1">Search</span>
            <div className="flex">
              <select
                aria-label="Search by"
                value={searchBy}
                onChange={(e) => setSearchBy(e.target.value as SearchBy)}
                className="shrink-0 border border-line border-r-0 rounded-l-md px-2 py-[7px] text-xs bg-surface2 text-body focus:outline-none cursor-pointer"
              >
                {SEARCH_BY.map((o) => <option key={o} value={o}>{`Search by ${o}`}</option>)}
              </select>
              <input
                type="text"
                aria-label="Search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search..."
                className="min-w-0 flex-1 border border-line rounded-r-md px-2.5 py-[7px] text-xs bg-surface text-body placeholder:text-muted focus:outline-none focus:border-[color:var(--primary)]"
              />
            </div>
          </div>
          <Field label="Status">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as StatusFilter)}
              className="w-full border border-line rounded-md px-2.5 py-[7px] text-xs bg-surface text-body cursor-pointer focus:outline-none focus:border-[color:var(--primary)]"
            >
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Group"><SelectInput value={group} onChange={setGroup} options={groupOptions} /></Field>
          <Field label="Debt amount (from)"><TextInput type="number" min="0" value={debtFrom} onChange={setDebtFrom} placeholder="0" /></Field>
          <Field label="Debt amount (to)"><TextInput type="number" min="0" value={debtTo} onChange={setDebtTo} placeholder="0" /></Field>
        </div>
        <div className="mt-3 flex justify-end">
          <button type="button" onClick={resetFilters} className={BTN_GHOST}>Reset</button>
        </div>
      </div>

      {/* Table toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted">Rows per page:</span>
          <select
            aria-label="Rows per page"
            className="border border-line rounded-md px-2 py-1 text-sm bg-surface text-body focus:outline-none"
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
          >
            {PAGE_SIZE_OPTIONS.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
        {selected.length > 0 && (
          <button type="button" onClick={copyPhones} className={BTN_GHOST}>
            <FiCopy size={13} /> <span>Copy phone numbers</span> <span>({selected.length})</span>
          </button>
        )}
      </div>

      {/* Table */}
      <div className={`${CARD_CLS} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="min-w-[760px] w-full text-sm">
            <thead>
              <tr className="border-b border-line bg-surface2">
                <th className="px-4 py-3 w-8">
                  <input
                    type="checkbox"
                    aria-label="Select all"
                    checked={allChecked}
                    onChange={toggleAll}
                    className="rounded accent-[color:var(--primary)]"
                  />
                </th>
                <th className={th + " w-8"}>#</th>
                {sortable("name", "Name")}
                <th className={th}>Phone</th>
                {sortable("balance", "Balance")}
                <th className={th}>Group</th>
                <th className={th}>Comment</th>
                <th className={th}>Status</th>
              </tr>
            </thead>
            <tbody>
              {paginated.length === 0 ? (
                !loading && <EmptyCell cols={8} text="No Data" />
              ) : (
                paginated.map((d, i) => (
                  <tr key={d.id} className="border-b border-line last:border-0 hover:bg-surface2 transition-colors align-top">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={d.name}
                        checked={selected.includes(d.id)}
                        onChange={() => toggleOne(d.id)}
                        className="rounded accent-[color:var(--primary)]"
                      />
                    </td>
                    <td className="px-3 py-3 text-muted text-xs">{(curPage - 1) * pageSize + i + 1}.</td>
                    <td className="px-3 py-3 font-medium text-ink whitespace-nowrap">
                      <Link to={`/students/${d.id}`} className="hover:text-[color:var(--primary)] hover:underline">{d.name}</Link>
                    </td>
                    <td className="px-3 py-3 text-body whitespace-nowrap">{d.phone}</td>
                    <td className="px-3 py-3 whitespace-nowrap font-semibold text-red-500">{fmtUZS(d.balance)}</td>
                    <td className="px-3 py-3">
                      {d.groups.length === 0 ? (
                        <span className="text-muted">—</span>
                      ) : (
                        <div className="flex flex-col gap-1">
                          {d.groups.map((g) => (
                            <div key={g.id} className="flex items-center gap-2 flex-wrap">
                              {g.badge && (
                                <span className={`text-xs px-2 py-0.5 rounded font-medium whitespace-nowrap ${badgeCls(g.badgeColor)}`}>{g.badge}</span>
                              )}
                              <span className="text-body text-xs">{g.name} ({g.teacher} · {g.schedule})</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-body text-xs max-w-[220px]">{d.comment || <span className="text-muted">—</span>}</td>
                    <td className="px-3 py-3">
                      <span
                        className={`text-xs px-2 py-0.5 rounded font-medium whitespace-nowrap ${
                          d.active ? "bg-green-500/15 text-green-600 dark:text-green-300" : "bg-surface2 text-muted border border-line"
                        }`}
                      >
                        {d.active ? "Active" : "Archived"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager page={curPage} pageSize={pageSize} total={filtered.length} onPage={setPage} noun="debtors" extra={<span className="font-semibold text-red-500">{fmt(totalBalance)} UZS</span>} />
      </div>
    </div>
  );
};
