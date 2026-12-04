import { useEffect, useState, useMemo } from "react";
import {
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Paper,
  MenuItem, Select, FormControl, TextField, IconButton,
} from "@mui/material";
import { FiCalendar, FiX } from "react-icons/fi";
import { attendanceApi } from "../../../../api";
import { useData } from "../../../../Context/DataContext";

// ─── Types ────────────────────────────────────────────────────────────────────
type AttendanceStatus = "Attended" | "Not attended" | "Excused" | "Not marked";
type StudentStatus = "Active" | "Inactive" | "Frozen (paused)";

interface AttendanceRow {
  uid: string;
  name: string;
  phone: string;
  status: StudentStatus;
  group: string;
  teacher: string;
  lessonTime: string;
  days: string;
  course: string;
  attendance: AttendanceStatus;
}

// ─── Constants ────────────────────────────────────────────────────────────────
const STATUSES: StudentStatus[] = ["Active", "Inactive", "Frozen (paused)"];
const ATTENDANCES: AttendanceStatus[] = ["Attended", "Not attended", "Excused", "Not marked"];

function attendanceColor(a: AttendanceStatus) {
  if (a === "Attended") return "#22c55e";
  if (a === "Not attended") return "#f59e0b";
  if (a === "Not marked") return "#9ca3af";
  return "var(--primary)";
}

function statusColor(s: StudentStatus) {
  if (s === "Active") return "#22c55e";
  if (s === "Inactive") return "#ef4444";
  return "#6b7280";
}

type SortKey = "name" | "group";
type SortDir = "asc" | "desc";

function SortIcon({ active, dir }: { active: boolean; dir: SortDir }) {
  return (
    <span className="inline-flex flex-col ml-1 leading-none text-[9px]">
      <span style={{ color: active && dir === "asc" ? "var(--primary)" : "var(--muted)" }}>▲</span>
      <span style={{ color: active && dir === "desc" ? "var(--primary)" : "var(--muted)" }}>▼</span>
    </span>
  );
}

// ─── Pagination ───────────────────────────────────────────────────────────────
const PER_PAGE = 10;

function getPaginationRange(current: number, total: number): (number | "…")[] {
  const range: (number | "…")[] = [];
  for (let p = 1; p <= total; p++) {
    if (p === 1 || p === total || Math.abs(p - current) <= 1) {
      range.push(p);
    } else if (range[range.length - 1] !== "…") {
      range.push("…");
    }
  }
  return range;
}

// ─── Main ─────────────────────────────────────────────────────────────────────
export const AttendanceReports = () => {
  // Mahalliy sana (toISOString() UTC beradi — Toshkentda tongda kechagi sana chiqib qolardi)
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  const [date, setDate] = useState(today);
  const [filterName, setFilterName] = useState("");
  const [filterPhone, setFilterPhone] = useState("");
  const [filterStatus, setFilterStatus] = useState<StudentStatus | "">("");
  const [filterGroup, setFilterGroup] = useState("");
  const [filterTeacher, setFilterTeacher] = useState("");
  const [filterAttend, setFilterAttend] = useState<AttendanceStatus | "">("");
  const [applied, setApplied] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [page, setPage] = useState(1);

  const { students, groups: groupList } = useData();
  const [marks, setMarks] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    if (!date) return;
    let cancelled = false;
    attendanceApi
      .report(date)
      .then((rows) => {
        if (!cancelled) setMarks(new Map(rows.map((r) => [`${r.groupId}:${r.studentId}`, r.status])));
      })
      .catch(() => {
        if (!cancelled) setMarks(new Map());
      });
    return () => {
      cancelled = true;
    };
  }, [date]);

  const ALL_DATA: AttendanceRow[] = useMemo(() => {
    const groupById = new Map(groupList.map((g) => [g.id, g]));
    return students
      .filter((s) => s.groupId)
      .map((s) => {
        const g = groupById.get(s.groupId);
        const mark = marks.get(`${s.groupId}:${s.id}`);
        const attendance: AttendanceStatus =
          mark === "present" || mark === "late" ? "Attended" : mark === "absent" ? "Not attended" : mark === "excused" ? "Excused" : "Not marked";
        return {
          uid: s.uid,
          name: s.name,
          phone: s.phone,
          status: (s.active ? "Active" : "Inactive") as StudentStatus,
          group: s.groupName,
          teacher: s.teacher,
          lessonTime: g?.lessonStartTime ?? "",
          days: g?.days ?? "",
          course: s.course,
          attendance,
        };
      });
  }, [students, groupList, marks]);

  const groups = [...new Set(ALL_DATA.map((d) => d.group))].sort((a, b) => a.localeCompare(b));
  const teachers = [...new Set(ALL_DATA.map((d) => d.teacher))].sort((a, b) => a.localeCompare(b));

  const filtered = useMemo(() => {
    let data = [...ALL_DATA];
    if (applied) {
      if (filterName) data = data.filter((d) => d.name.toLowerCase().includes(filterName.toLowerCase()));
      if (filterPhone) data = data.filter((d) => d.phone.includes(filterPhone));
      if (filterStatus) data = data.filter((d) => d.status === filterStatus);
      if (filterGroup) data = data.filter((d) => d.group === filterGroup);
      if (filterTeacher) data = data.filter((d) => d.teacher === filterTeacher);
      if (filterAttend) data = data.filter((d) => d.attendance === filterAttend);
    }
    data.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      return sortDir === "asc" ? av.localeCompare(bv) : bv.localeCompare(av);
    });
    return data;
  }, [ALL_DATA, applied, filterName, filterPhone, filterStatus, filterGroup, filterTeacher, filterAttend, sortKey, sortDir]);

  const summary = useMemo(() => {
    const count = (pred: (r: AttendanceRow) => boolean) => filtered.filter(pred).length;
    return {
      attended: count((r) => r.attendance === "Attended"),
      notAttended: count((r) => r.attendance === "Not attended"),
      excused: count((r) => r.attendance === "Excused"),
      notMarked: count((r) => r.attendance === "Not marked"),
      active: count((r) => r.status === "Active"),
      inactive: count((r) => r.status === "Inactive"),
    };
  }, [filtered]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageSlice = filtered.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE);
  const paginationRange = getPaginationRange(safePage, totalPages);

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir("asc"); }
  }

  function applyFilters() {
    setApplied(true);
    setPage(1);
  }

  function clearFilters() {
    setFilterName(""); setFilterPhone(""); setFilterStatus("");
    setFilterGroup(""); setFilterTeacher(""); setFilterAttend("");
    setApplied(false);
    setPage(1);
  }

  const inputSx = {
    "& .MuiInputBase-input": { fontSize: 13, py: "7px" },
    "& .MuiOutlinedInput-notchedOutline": { borderColor: "var(--border)" },
    "& .MuiInputBase-root": { backgroundColor: "var(--surface)" },
  };

  const selectSx = {
    fontSize: 13,
    "& .MuiOutlinedInput-notchedOutline": { borderColor: "var(--border)" },
    backgroundColor: "var(--surface)",
  };

  return (
    <div className="p-4 sm:p-5 max-w-[1400px] mx-auto w-full">
      {/* Header */}
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mb-5">
        <h1 className="text-2xl font-semibold text-ink">Attendance reports</h1>
        <span className="text-muted text-sm">Quantity — {filtered.length}</span>
      </div>

      {/* Filter bar */}
      <form
        className="flex flex-wrap gap-2 items-center mb-5"
        onSubmit={(e) => {
          e.preventDefault();
          applyFilters();
        }}
      >
        {/* Date */}
        <div className="relative">
          <FiCalendar className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted z-10" size={14} />
          <TextField
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            size="small"
            sx={{ ...inputSx, "& .MuiInputBase-root": { pl: "2rem", backgroundColor: "var(--surface)", minWidth: 150 } }}
          />
        </div>

        <TextField placeholder="Name" value={filterName} onChange={(e) => setFilterName(e.target.value)} size="small" sx={{ ...inputSx, minWidth: 130 }} />
        <TextField placeholder="Phone" value={filterPhone} onChange={(e) => setFilterPhone(e.target.value)} size="small" sx={{ ...inputSx, minWidth: 120 }} />

        <FormControl size="small" sx={{ minWidth: 140 }}>
          <Select displayEmpty value={filterStatus} onChange={(e) => setFilterStatus(e.target.value as StudentStatus | "")} sx={selectSx}>
            <MenuItem value="" sx={{ fontSize: 13, color: "var(--muted)" }}>Status</MenuItem>
            {STATUSES.map((s) => <MenuItem key={s} value={s} sx={{ fontSize: 13 }}>{s}</MenuItem>)}
          </Select>
        </FormControl>

        <FormControl size="small" sx={{ minWidth: 140 }}>
          <Select displayEmpty value={filterGroup} onChange={(e) => setFilterGroup(e.target.value)} sx={selectSx}>
            <MenuItem value="" sx={{ fontSize: 13, color: "var(--muted)" }}>Group</MenuItem>
            {groups.map((g) => <MenuItem key={g} value={g} sx={{ fontSize: 13 }}>{g}</MenuItem>)}
          </Select>
        </FormControl>

        <FormControl size="small" sx={{ minWidth: 160 }}>
          <Select displayEmpty value={filterTeacher} onChange={(e) => setFilterTeacher(e.target.value)} sx={selectSx}>
            <MenuItem value="" sx={{ fontSize: 13, color: "var(--muted)" }}>Teacher</MenuItem>
            {teachers.map((t) => <MenuItem key={t} value={t} sx={{ fontSize: 13 }}>{t}</MenuItem>)}
          </Select>
        </FormControl>

        <FormControl size="small" sx={{ minWidth: 150 }}>
          <Select displayEmpty value={filterAttend} onChange={(e) => setFilterAttend(e.target.value as AttendanceStatus | "")} sx={selectSx}>
            <MenuItem value="" sx={{ fontSize: 13, color: "var(--muted)" }}>Attendance</MenuItem>
            {ATTENDANCES.map((a) => <MenuItem key={a} value={a} sx={{ fontSize: 13 }}>{a}</MenuItem>)}
          </Select>
        </FormControl>

        <button
          type="submit"
          className="px-5 py-[7px] text-white text-sm font-medium rounded transition-opacity hover:opacity-90"
          style={{ background: "var(--primary)" }}
        >
          Filter
        </button>
        <IconButton size="small" onClick={clearFilters} aria-label="Clear" sx={{ color: "var(--muted)" }}>
          <FiX size={18} />
        </IconButton>
      </form>

      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 mb-5 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Attended", value: summary.attended, color: "#22c55e" },
          { label: "Not attended", value: summary.notAttended, color: "#f59e0b" },
          { label: "Excused", value: summary.excused, color: "var(--primary)" },
          { label: "Not marked", value: summary.notMarked, color: "#9ca3af" },
          { label: "Active", value: summary.active, color: "#22c55e" },
          { label: "Inactive", value: summary.inactive, color: "#ef4444" },
        ].map((c) => (
          <div key={c.label} className="rounded-lg border border-line bg-surface px-3 py-2.5">
            <div className="text-xs text-muted">{c.label}</div>
            <div className="text-xl font-semibold" style={{ color: c.color }}>{c.value}</div>
          </div>
        ))}
      </div>

      {/* Table */}
      <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2 }}>
        <Table size="small">
          <TableHead>
            <TableRow sx={{ backgroundColor: "var(--surface-2)" }}>
              <TableCell sx={thSx}>№</TableCell>
              <TableCell sx={{ ...thSx, cursor: "pointer" }} onClick={() => toggleSort("name")}>
                Name <SortIcon active={sortKey === "name"} dir={sortDir} />
              </TableCell>
              <TableCell sx={thSx}>Phone</TableCell>
              <TableCell sx={thSx}>Status</TableCell>
              <TableCell sx={{ ...thSx, cursor: "pointer" }} onClick={() => toggleSort("group")}>
                Group <SortIcon active={sortKey === "group"} dir={sortDir} />
              </TableCell>
              <TableCell sx={thSx}>Teacher</TableCell>
              <TableCell sx={thSx}>Time</TableCell>
              <TableCell sx={thSx}>Days</TableCell>
              <TableCell sx={thSx}>Attendance</TableCell>
              <TableCell sx={thSx}>Course</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {pageSlice.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} align="center" sx={{ py: 6, color: "var(--muted)", fontSize: 14 }}>
                  No Data
                </TableCell>
              </TableRow>
            ) : (
              pageSlice.map((row, i) => (
                <TableRow key={row.uid} hover sx={{ "&:last-child td": { borderBottom: 0 } }}>
                  <TableCell sx={{ color: "var(--muted)", fontSize: 13, width: 48 }}>{(safePage - 1) * PER_PAGE + i + 1}</TableCell>
                  <TableCell sx={{ fontSize: 14, minWidth: 180 }}>{row.name}</TableCell>
                  <TableCell sx={{ fontSize: 13, color: "var(--primary)", whiteSpace: "nowrap" }}>{row.phone}</TableCell>
                  <TableCell sx={{ fontSize: 13, whiteSpace: "nowrap" }}>
                    <span style={{ color: statusColor(row.status) }} className="font-medium">{row.status}</span>
                  </TableCell>
                  <TableCell sx={{ fontSize: 13 }}>{row.group}</TableCell>
                  <TableCell sx={{ fontSize: 13 }}>{row.teacher}</TableCell>
                  <TableCell sx={{ fontSize: 13, whiteSpace: "nowrap" }}>{row.lessonTime}</TableCell>
                  <TableCell sx={{ fontSize: 13, color: "var(--muted)" }}>{row.days}</TableCell>
                  <TableCell sx={{ fontSize: 13, whiteSpace: "nowrap" }}>
                    <span style={{ color: attendanceColor(row.attendance) }} className="font-medium">{row.attendance}</span>
                  </TableCell>
                  <TableCell sx={{ fontSize: 13, color: "var(--muted)" }}>{row.course}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Pagination */}
      <div className="flex items-center justify-between mt-4 flex-wrap gap-3">
        <span className="text-sm text-muted">
          {filtered.length > 0
            ? `${(safePage - 1) * PER_PAGE + 1}–${Math.min(safePage * PER_PAGE, filtered.length)} / ${filtered.length}`
            : ""}
        </span>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={safePage === 1}
            className="px-3 py-1 text-sm border border-line rounded hover:bg-surface2 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            ‹
          </button>
          {paginationRange.map((p, idx) =>
            p === "…" ? (
              <span key={`ellipsis-${idx}`} className="px-2 text-sm text-muted">…</span>
            ) : (
              <button
                key={p}
                onClick={() => setPage(p)}
                style={p === safePage ? { background: "var(--primary)" } : undefined}
                className={`px-3 py-1 text-sm border rounded transition-colors ${
                  p === safePage
                    ? "text-white border-transparent"
                    : "border-line hover:bg-surface2"
                }`}
              >
                {p}
              </button>
            )
          )}
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={safePage === totalPages}
            className="px-3 py-1 text-sm border border-line rounded hover:bg-surface2 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            ›
          </button>
        </div>
      </div>
    </div>
  );
};

const thSx = {
  fontWeight: 600,
  fontSize: 13,
  color: "var(--muted)",
  whiteSpace: "nowrap" as const,
  userSelect: "none" as const,
};