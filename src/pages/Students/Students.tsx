// src/pages/Students.tsx
import { useMemo, useState } from "react";
import {
  Avatar, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  Divider, IconButton, Menu, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead,
  TableRow, TableSortLabel, TextField, Tooltip, Typography, useMediaQuery, useTheme,
} from "@mui/material";
import { MdDelete, MdEdit, MdMail, MdPayment } from "react-icons/md";
import { BsPersonPlus, BsThreeDotsVertical } from "react-icons/bs";
import { TbColumns3 } from "react-icons/tb";
import { IoClose, IoSearchOutline } from "react-icons/io5";
import { FiDownload, FiUser } from "react-icons/fi";
import { GoPlus } from "react-icons/go";
import { useNavigate, useSearchParams } from "react-router-dom";
import * as XLSX from "xlsx";

import { type FlatStudent, formatDate } from "../../types/crm";
import { useData } from "../../Context/DataContext";
import { useBranch } from "../../Context/BranchContext";
import { useToast } from "../../Context/ToastContext";
import { errorMessage, groupsApi, studentsApi, type ApiGroupStudent } from "../../api";
import { SendSmsModal } from "../../components/SendSmsModal";
import { StudentFormDrawer, type StudentFormValues } from "../../components/AddStudent";
import { toStudentPayload } from "../../components/AddStudent/studentForm";
import {
  BADGE_COLORS, digitsOnly, fmtMoney, PAGE_PX, safeFileName, usePermissions,
} from "./shared";
import {
  ConfirmDialog, DateFilterButton, DropdownFilter, EmptyState, LoadErrorBanner, PaymentDrawer,
} from "./SharedUi";

/* ─── TYPES ─────────────────────────────────────────── */
type SortDir = "asc" | "desc";
type SortKey = "name" | "groupName" | "teacher" | "balance" | "";

interface Filters {
  search: string;
  course: string;
  status: "active" | "inactive" | "";
  teacher: string;
  financial: "paid" | "debt" | "";
  startDate: string;
  endDate: string;
}

const EMPTY_FILTERS: Filters = { search: "", course: "", status: "", teacher: "", financial: "", startDate: "", endDate: "" };

const ALL_COLUMNS = [
  { key: "photo",    label: "Photo" },
  { key: "name",     label: "Name" },
  { key: "phone",    label: "Phone" },
  { key: "groups",   label: "Groups" },
  { key: "teachers", label: "Teachers" },
  { key: "training", label: "Training dates" },
  { key: "balance",  label: "Balance" },
  { key: "comment",  label: "Comment" },
];

const PAGE_SIZES = [10, 20, 50, 100];

/* Dashboard kartalaridan keladigan `?filter=` ko'rinishlari (hisob-kitob /dashboard/stats bilan bir xil) */
type StatView = "" | "trial" | "left_active" | "left_trial";
const VIEW_LABEL: Record<Exclude<StatView, "">, string> = {
  trial: "In a trial lesson",
  left_active: "Left active group",
  left_trial: "Left after trial period",
};
const TRIAL_MS = 14 * 86_400_000;
type GroupStudentWithLeft = ApiGroupStudent & { leftAt?: string | null };

const outlineBtnSx = {
  borderRadius: "8px", borderColor: "var(--border)", color: "var(--muted)",
  fontSize: 12, fontWeight: 500, px: 1.5, textTransform: "none",
} as const;

/* ─── ADD TO GROUP MODAL ─────────────────────────────── */
const AddToGroupModal = ({
  open, onClose, onSubmit, groups, selectedCount,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (groupId: number) => Promise<void>;
  groups: Array<{ id: number; name: string }>;
  selectedCount: number;
}) => {
  const [groupId, setGroupId] = useState("");
  const [busy, setBusy] = useState(false);

  const close = () => { if (!busy) { setGroupId(""); onClose(); } };
  const submit = async () => {
    if (!groupId) return;
    setBusy(true);
    try {
      await onSubmit(Number(groupId));
      setGroupId("");
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      fullWidth
      maxWidth="sm"
      PaperProps={{ sx: { borderRadius: "12px", m: { xs: 2, sm: 4 } } }}
    >
      <DialogTitle sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 1 }}>
        <Box>
          <Typography fontWeight={600} fontSize={16} color="var(--ink)">Add student to group</Typography>
          {selectedCount > 0 && (
            <Typography fontSize={12} color="var(--muted)" mt={0.3}>
              {`Selected students — ${selectedCount}`}
            </Typography>
          )}
        </Box>
        <IconButton size="small" onClick={close} aria-label="Close" sx={{ color: "var(--muted)" }}>
          <IoClose size={20} />
        </IconButton>
      </DialogTitle>
      <Divider />
      <DialogContent sx={{ pt: 3 }}>
        <TextField
          select fullWidth size="small" value={groupId}
          onChange={(e) => setGroupId(e.target.value)}
          SelectProps={{ displayEmpty: true }}
          sx={{ "& .MuiOutlinedInput-root": { borderRadius: "8px", fontSize: 14, bgcolor: "var(--surface)" } }}
        >
          <MenuItem value="" disabled sx={{ fontSize: 14 }}>Select group</MenuItem>
          {groups.map((g) => (
            <MenuItem key={g.id} value={String(g.id)} sx={{ fontSize: 14 }}>{g.name}</MenuItem>
          ))}
        </TextField>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={close} disabled={busy} sx={{ color: "var(--muted)" }}>Cancel</Button>
        <Button
          variant="contained" onClick={() => void submit()} disabled={!groupId || busy}
          sx={{ borderRadius: "20px", px: 3, fontWeight: 600 }}
        >
          {busy ? "Saving..." : "Add student to group"}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

/* ─── MAIN COMPONENT ─────────────────────────────────── */
export const Students = () => {
  const navigate = useNavigate();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const { toast } = useToast();
  const perms = usePermissions();
  const { branch } = useBranch();
  const {
    students, groups, teachers, apiStudents, apiGroups, loading, loadError, refresh, mutate, deleteStudents,
  } = useData();

  const [searchParams, setSearchParams] = useSearchParams();
  const rawView = searchParams.get("filter") ?? "";
  const view: StatView = rawView in VIEW_LABEL ? (rawView as StatView) : "";
  const clearView = () =>
    setSearchParams((prev) => { const n = new URLSearchParams(prev); n.delete("filter"); return n; }, { replace: true });

  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [sortKey, setSortKey] = useState<SortKey>("");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [selected, setSelected] = useState<string[]>([]);
  const [visibleCols, setVisibleCols] = useState<string[]>(ALL_COLUMNS.map((c) => c.key));
  const [columnsAnchor, setColumnsAnchor] = useState<null | HTMLElement>(null);
  const [actionMenu, setActionMenu] = useState<{ el: HTMLElement; uid: string } | null>(null);

  const [form, setForm] = useState<{ mode: "add" } | { mode: "edit"; uid: string } | null>(null);
  const [payUid, setPayUid] = useState<string | null>(null);
  const [deleteIds, setDeleteIds] = useState<number[] | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [addToGroupOpen, setAddToGroupOpen] = useState(false);
  const [smsOpen, setSmsOpen] = useState(false);

  const hasFilters = Object.values(filters).some(Boolean) || Boolean(view);

  const setFilter = <K extends keyof Filters>(key: K, val: Filters[K]) => {
    setFilters((p) => ({ ...p, [key]: val }));
    setPage(0);
  };
  const clearAll = () => { setFilters(EMPTY_FILTERS); setPage(0); if (view) clearView(); };

  const COURSES = useMemo(() => [...new Set(groups.map((g) => g.course).filter(Boolean))], [groups]);
  const TEACHERS_LIST = useMemo(() => teachers.map((t) => t.fullName), [teachers]);
  const ACTIVE_GROUPS = useMemo(
    () => groups.filter((g) => (g.status ?? "Active") === "Active").map((g) => ({ id: g.id, name: g.name })),
    [groups],
  );

  /* ── dashboard ko'rinishi: sinov darsida / guruhdan ketganlar ── */
  const viewNote = useMemo(() => {
    if (view !== "left_active" && view !== "left_trial") return false;
    return !apiGroups.some((g) => g.students.some((gs) => !gs.enrolled && (gs as GroupStudentWithLeft).leftAt));
  }, [view, apiGroups]);

  const rows = useMemo(() => {
    if (!view) return students;
    const now = Date.now();
    if (view === "trial") {
      const uids = new Set<string>();
      for (const g of apiGroups) {
        for (const gs of g.students) {
          if (gs.enrolled && now - new Date(gs.joinedAt).getTime() <= TRIAL_MS) uids.add(`${g.id}-${gs.id}`);
        }
      }
      return students.filter((s) => uids.has(s.uid));
    }
    // left_*: guruhdan chiqqan (enrolled = false) yozuvlar; oy boshidan beri va sinov muddati bo'yicha ajratiladi
    const d0 = new Date();
    const monthStart = new Date(d0.getFullYear(), d0.getMonth(), 1).getTime();
    const firstById = new Map<number, FlatStudent>();
    for (const s of students) if (!firstById.has(s.id)) firstById.set(s.id, s);
    const out: FlatStudent[] = [];
    for (const g of apiGroups) {
      for (const gs of g.students) {
        if (gs.enrolled) continue;
        const base = firstById.get(gs.id);
        if (!base) continue;
        const leftRaw = (gs as GroupStudentWithLeft).leftAt;
        if (leftRaw) {
          const leftAt = new Date(leftRaw).getTime();
          if (leftAt < monthStart) continue;
          const wasTrial = leftAt - new Date(gs.joinedAt).getTime() <= TRIAL_MS;
          if (wasTrial !== (view === "left_trial")) continue;
        }
        out.push({
          ...base,
          uid: `${g.id}-${gs.id}`,
          active: false,
          groupId: g.id,
          groupName: g.name,
          groupSchedule: `${g.days} • ${g.lessonStartTime}`,
          groupBadge: g.badge,
          groupBadgeColor: g.badgeColor,
          course: g.course.name,
          teacher: g.teacher.fullName,
          teacherId: g.teacherId,
          startDate: g.startDate,
          endDate: g.endDate,
          room: g.room?.name ?? "",
          price: g.price,
        });
      }
    }
    return out;
  }, [view, students, apiGroups]);

  /* ── filtrlash / saralash ── */
  const filtered = useMemo(() => {
    const search = filters.search.trim().toLowerCase();
    const searchDigits = digitsOnly(search);
    const list = rows.filter((s) => {
      if (branch !== "all" && s.branch !== branch) return false;
      if (search && !s.name.toLowerCase().includes(search) && !(searchDigits && digitsOnly(s.phone).includes(searchDigits))) return false;
      if (filters.course && s.course !== filters.course) return false;
      if (filters.status && (filters.status === "active") !== s.active) return false;
      if (filters.teacher && s.teacher !== filters.teacher) return false;
      if (filters.financial === "debt" && !(s.balance < 0)) return false;
      if (filters.financial === "paid" && s.balance < 0) return false;
      if (filters.startDate && !(s.startDate && s.startDate >= filters.startDate)) return false;
      if (filters.endDate && !(s.endDate && s.endDate <= filters.endDate)) return false;
      return true;
    });
    if (!sortKey) return list;
    const dir = sortDir === "asc" ? 1 : -1;
    return [...list].sort((a, b) =>
      sortKey === "balance" ? (a.balance - b.balance) * dir : String(a[sortKey] ?? "").localeCompare(String(b[sortKey] ?? "")) * dir,
    );
  }, [rows, branch, filters, sortKey, sortDir]);

  /* Bitta o'quvchi bir nechta guruhda bo'lsa — qatorlar ko'p, o'quvchi bitta: ikkala sonni alohida ko'rsatamiz */
  const uniqueCount = useMemo(() => new Set(filtered.map((s) => s.id)).size, [filtered]);
  const activeCount = useMemo(() => {
    const activeById = new Map(apiStudents.map((a) => [a.id, a.active]));
    const ids = new Set<number>();
    for (const s of filtered) if (activeById.get(s.id) ?? s.active) ids.add(s.id);
    return ids.size;
  }, [filtered, apiStudents]);

  /* ── sahifalash ── */
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = filtered.slice(safePage * pageSize, safePage * pageSize + pageSize);
  const from = filtered.length === 0 ? 0 : safePage * pageSize + 1;
  const to = Math.min(filtered.length, (safePage + 1) * pageSize);

  /* ── tanlov (o'chirilgan/yo'qolgan qatorlar avtomatik tushib qoladi) ── */
  const validUids = useMemo(() => new Set(rows.map((s) => s.uid)), [rows]);
  const selectedUids = useMemo(() => selected.filter((u) => validUids.has(u)), [selected, validUids]);
  const selectedSet = useMemo(() => new Set(selectedUids), [selectedUids]);
  const selectedIds = useMemo(
    () => [...new Set(rows.filter((s) => selectedSet.has(s.uid)).map((s) => s.id))],
    [rows, selectedSet],
  );
  const pageAllSelected = pageRows.length > 0 && pageRows.every((s) => selectedSet.has(s.uid));
  const pageSomeSelected = pageRows.some((s) => selectedSet.has(s.uid));

  const toggleAll = () =>
    setSelected(pageAllSelected
      ? selectedUids.filter((u) => !pageRows.some((r) => r.uid === u))
      : [...new Set([...selectedUids, ...pageRows.map((s) => s.uid)])]);
  const toggleOne = (uid: string) =>
    setSelected((p) => (p.includes(uid) ? p.filter((x) => x !== uid) : [...p, uid]));

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir("asc"); }
  };

  const col = (key: string) => visibleCols.includes(key);

  /* ── amallar ── */
  const activeStudent = useMemo(
    () => (actionMenu ? rows.find((s) => s.uid === actionMenu.uid) ?? null : null),
    [actionMenu, rows],
  );
  const editTarget = useMemo(
    () => (form?.mode === "edit" ? rows.find((s) => s.uid === form.uid) ?? null : null),
    [form, rows],
  );
  const payTarget = useMemo(() => rows.find((s) => s.uid === payUid) ?? null, [payUid, rows]);

  const editInitial = useMemo((): Partial<StudentFormValues> | undefined => {
    if (!editTarget) return undefined;
    const api = apiStudents.find((a) => a.id === editTarget.id);
    return {
      name: api?.fullName ?? editTarget.name,
      phone: api?.phone ?? editTarget.phone,
      phone2: api?.phone2 ?? "",
      dob: api?.dob ?? "",
      gender: api?.gender === "Male" || api?.gender === "Female" ? api.gender : "",
      comment: api?.comment ?? "",
    };
  }, [editTarget, apiStudents]);

  const handleFormSubmit = (v: StudentFormValues) =>
    form?.mode === "edit" && editTarget
      ? mutate(() => studentsApi.update(editTarget.id, toStudentPayload(v, false)), "O'quvchi yangilandi")
      : mutate(() => studentsApi.create(toStudentPayload(v, true)), "O'quvchi qo'shildi");

  const handleDeleteConfirm = async () => {
    if (!deleteIds) return;
    setDeleting(true);
    try {
      if (await deleteStudents(deleteIds)) {
        setSelected((p) => p.filter((uid) => !rows.some((s) => s.uid === uid && deleteIds.includes(s.id))));
        setDeleteIds(null);
      }
    } finally {
      setDeleting(false);
    }
  };

  const handleAddSelectedToGroup = async (groupId: number) => {
    const already = new Set(students.filter((s) => s.groupId === groupId).map((s) => s.id));
    const toAdd = selectedIds.filter((id) => !already.has(id));
    const skipped = selectedIds.length - toAdd.length;
    let added = 0;
    let firstError = "";
    for (const id of toAdd) {
      try {
        await groupsApi.addStudent(groupId, id);
        added++;
      } catch (e) {
        if (!firstError) firstError = errorMessage(e);
      }
    }
    await refresh();
    if (firstError) toast(`${added} / ${toAdd.length} — ${firstError}`, added > 0 ? "warning" : "error");
    else if (added === 0) toast("Tanlangan o'quvchilar bu guruhda allaqachon bor", "info");
    else toast(skipped > 0 ? `${added} ta o'quvchi guruhga qo'shildi (${skipped} tasi allaqachon bor edi)` : `${added} ta o'quvchi guruhga qo'shildi`, "success");
    if (!firstError) setSelected([]);
  };

  const handleExportExcel = () => {
    try {
      const data = filtered.map((s, i) => ({
        "#": i + 1,
        Name: s.name,
        Phone: s.phone,
        Group: s.groupName === "—" ? "" : s.groupName,
        Course: s.course,
        Teacher: s.teacher,
        "Start date": formatDate(s.startDate),
        "End date": formatDate(s.endDate),
        Status: s.active ? "Active" : "Inactive",
        Balance: s.balance,
        Comment: s.comment ?? "",
      }));
      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Students");
      XLSX.writeFile(wb, `${safeFileName("students", "students")}.xlsx`);
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  const openActionMenu = (e: React.MouseEvent<HTMLElement>, uid: string) => {
    e.stopPropagation();
    setActionMenu({ el: e.currentTarget, uid });
  };

  const balanceColor = (b: number) => (b < 0 ? theme.palette.error.main : theme.palette.success.main);

  /* ── UI ─────────────────────────────────────────────── */
  const rowMenuButton = (s: FlatStudent) => (
    <IconButton size="small" aria-label="Actions" onClick={(e) => openActionMenu(e, s.uid)} sx={{ color: "var(--muted)" }}>
      <BsThreeDotsVertical size={15} />
    </IconButton>
  );

  return (
    <Box sx={{ p: PAGE_PX, bgcolor: "transparent", minHeight: "100%" }}>

      {/* HEADER */}
      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1.5} mb={2.5}>
        <Stack direction="row" alignItems="baseline" gap={1.5} flexWrap="wrap">
          <Typography variant="h5" fontWeight={700} color="var(--ink)" sx={{ fontSize: { xs: 22, sm: 26 } }}>Students</Typography>
          <Tooltip title="Unique students (a student in several groups is counted once)">
            <Stack direction="row" alignItems="baseline" gap={1.25} flexWrap="wrap">
              <Typography component="span" fontSize={14} color="var(--muted)">{`Total — ${uniqueCount}`}</Typography>
              <Typography component="span" fontSize={14} color="var(--muted)">{`Active — ${activeCount}`}</Typography>
            </Stack>
          </Tooltip>
        </Stack>
        <Stack direction="row" gap={1}>
          <Tooltip title="Export to Excel">
            <span>
              <IconButton
                onClick={handleExportExcel} disabled={filtered.length === 0} aria-label="Export to Excel"
                sx={{ border: "1px solid var(--border)", borderRadius: "8px", color: "#217346", bgcolor: "var(--surface)" }}
              >
                <FiDownload size={18} />
              </IconButton>
            </span>
          </Tooltip>
          {perms.canManage && (
            <Button
              variant="contained"
              startIcon={<GoPlus />}
              onClick={() => setForm({ mode: "add" })}
              sx={{
                borderRadius: "8px", px: 3, py: 1.1, fontWeight: 700, fontSize: 13, letterSpacing: 0.5,
                textTransform: "uppercase", boxShadow: "none",
              }}
            >
              Add New
            </Button>
          )}
        </Stack>
      </Stack>

      {loadError && <LoadErrorBanner message={loadError} onRetry={() => void refresh()} />}

      {view && (
        <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap" mb={1.5}>
          <Chip
            color="primary" variant="outlined" label={VIEW_LABEL[view as Exclude<StatView, "">]}
            onDelete={clearView} sx={{ fontWeight: 600 }}
          />
          {viewNote && (
            <Typography fontSize={12.5} color="var(--muted)">Exit dates are not available, so all students who left a group are shown.</Typography>
          )}
        </Stack>
      )}

      {/* FILTER ROW */}
      <Stack
        direction="row" flexWrap="wrap" gap={1} mb={1.5} alignItems="center"
        sx={{ bgcolor: "var(--surface)", border: "1px solid var(--border)", borderRadius: "10px", p: 1.5 }}
      >
        <Box
          sx={{
            display: "flex", alignItems: "center", gap: 0.5, border: "1px solid var(--border)", borderRadius: "8px",
            px: 1.2, py: 0.6, bgcolor: "var(--surface)", flex: { xs: "1 1 100%", sm: "0 1 260px" }, minWidth: 0,
          }}
        >
          <IoSearchOutline size={15} color="var(--muted)" />
          <input
            placeholder="Search by name or phone"
            aria-label="Search by name or phone"
            value={filters.search}
            onChange={(e) => setFilter("search", e.target.value)}
            style={{ border: "none", outline: "none", fontSize: 13, color: "var(--text)", background: "transparent", width: "100%", minWidth: 0 }}
          />
          {filters.search && (
            <IoClose size={14} color="var(--muted)" style={{ cursor: "pointer", flexShrink: 0 }} onClick={() => setFilter("search", "")} />
          )}
        </Box>

        <DropdownFilter
          label="By Courses" value={filters.course}
          options={COURSES.map((c) => ({ value: c, label: c }))}
          onChange={(v) => setFilter("course", v)} onClear={() => setFilter("course", "")}
        />
        <DropdownFilter
          label="Status" value={filters.status}
          options={[{ value: "active", label: "🟢 Active" }, { value: "inactive", label: "🔴 Inactive" }]}
          onChange={(v) => setFilter("status", v as Filters["status"])}
          onClear={() => setFilter("status", "")}
        />
        <DropdownFilter
          label="By Teacher" value={filters.teacher}
          options={TEACHERS_LIST.map((t) => ({ value: t, label: t }))}
          onChange={(v) => setFilter("teacher", v)} onClear={() => setFilter("teacher", "")}
        />
        <DropdownFilter
          label="Financial" value={filters.financial}
          options={[{ value: "paid", label: "Paid" }, { value: "debt", label: "In debt" }]}
          onChange={(v) => setFilter("financial", v as Filters["financial"])}
          onClear={() => setFilter("financial", "")}
        />
        <DateFilterButton
          label="Start date" value={filters.startDate}
          onChange={(v) => setFilter("startDate", v)} onClear={() => setFilter("startDate", "")}
        />
        <DateFilterButton
          label="End date" value={filters.endDate}
          onChange={(v) => setFilter("endDate", v)} onClear={() => setFilter("endDate", "")}
        />

        {hasFilters && (
          <Button size="small" startIcon={<IoClose />} onClick={clearAll} variant="outlined" sx={outlineBtnSx}>
            Clear all
          </Button>
        )}
      </Stack>

      {/* TANLANGANLAR PANELI + USTUNLAR */}
      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} mb={1.5} sx={{ minHeight: 34 }}>
        {selectedUids.length > 0 ? (
          <Stack direction="row" alignItems="center" gap={0.5} flexWrap="wrap">
            <Typography fontSize={13} color="text.secondary" sx={{ mr: 0.5 }}>
              {`${selectedUids.length} selected`}
            </Typography>
            {perms.canManage && (
              <Tooltip title="Add to group">
                <IconButton size="small" aria-label="Add to group" onClick={() => setAddToGroupOpen(true)} sx={{ color: "var(--primary)" }}>
                  <BsPersonPlus size={16} />
                </IconButton>
              </Tooltip>
            )}
            <Tooltip title="Mail selected">
              <IconButton size="small" aria-label="Mail selected" onClick={() => setSmsOpen(true)} sx={{ color: "var(--muted)" }}>
                <MdMail size={17} />
              </IconButton>
            </Tooltip>
            {perms.canManage && (
              <Tooltip title="Delete selected">
                <IconButton size="small" aria-label="Delete selected" onClick={() => setDeleteIds(selectedIds)} sx={{ color: "error.main" }}>
                  <MdDelete size={17} />
                </IconButton>
              </Tooltip>
            )}
            <Button size="small" onClick={() => setSelected([])} sx={{ fontSize: 12, textTransform: "none", color: "var(--muted)" }}>
              Clear selection
            </Button>
          </Stack>
        ) : <span />}

        {!isMobile && (
          <>
            <Button
              size="small" startIcon={<TbColumns3 size={15} />} variant="outlined"
              onClick={(e) => setColumnsAnchor(e.currentTarget)} sx={outlineBtnSx}
            >
              Columns
            </Button>
            <Menu
              anchorEl={columnsAnchor} open={Boolean(columnsAnchor)}
              onClose={() => setColumnsAnchor(null)}
              PaperProps={{ sx: { borderRadius: 2, minWidth: 160, mt: 0.5 } }}
            >
              {ALL_COLUMNS.map((c) => (
                <MenuItem
                  key={c.key}
                  onClick={() => setVisibleCols((p) => (p.includes(c.key) ? p.filter((k) => k !== c.key) : [...p, c.key]))}
                  sx={{ fontSize: 13, gap: 1 }}
                >
                  <Checkbox size="small" checked={visibleCols.includes(c.key)} sx={{ p: 0 }} />
                  {c.label}
                </MenuItem>
              ))}
            </Menu>
          </>
        )}
      </Stack>

      {/* LIST */}
      <Paper sx={{ borderRadius: "12px", overflow: "hidden", border: "1px solid var(--border)" }}>
        {loading && students.length === 0 ? (
          <Box sx={{ py: 8, display: "grid", placeItems: "center" }}><CircularProgress size={28} /></Box>
        ) : students.length === 0 ? (
          <EmptyState
            title="No students yet"
            hint={perms.canManage ? "Add your first student to get started." : undefined}
            action={perms.canManage ? (
              <Button variant="contained" startIcon={<GoPlus />} onClick={() => setForm({ mode: "add" })}>Add New</Button>
            ) : undefined}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No students found"
            action={hasFilters ? <Button variant="outlined" size="small" onClick={clearAll}>Clear all</Button> : undefined}
          />
        ) : isMobile ? (
          /* ── Telefon / planshet: kartochkalar ── */
          <Box>
            <Stack direction="row" alignItems="center" sx={{ px: 1.5, py: 0.75, borderBottom: "1px solid var(--border)", bgcolor: "var(--surface-2)" }}>
              <Checkbox
                size="small" checked={pageAllSelected} indeterminate={!pageAllSelected && pageSomeSelected}
                onChange={toggleAll} inputProps={{ "aria-label": "Select all" }}
              />
              <Typography fontSize={12} color="var(--muted)">Select all</Typography>
            </Stack>
            {pageRows.map((s) => {
              const badge = BADGE_COLORS[s.groupBadgeColor] ?? BADGE_COLORS.blue;
              const isSel = selectedSet.has(s.uid);
              return (
                <Box
                  key={s.uid}
                  onClick={() => navigate(`/students/${s.uid}`)}
                  sx={{
                    display: "flex", alignItems: "flex-start", gap: 0.5, px: 1.5, py: 1.25, cursor: "pointer",
                    borderBottom: "1px solid var(--border)", "&:last-child": { borderBottom: "none" },
                    bgcolor: isSel ? "var(--primary-tint)" : "var(--surface)",
                  }}
                >
                  <Checkbox
                    size="small" checked={isSel} sx={{ p: 0.75, ml: -0.5 }}
                    onClick={(e) => e.stopPropagation()} onChange={() => toggleOne(s.uid)}
                    inputProps={{ "aria-label": `Select ${s.name}` }}
                  />
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1}>
                      <Typography fontWeight={600} fontSize={14} color="var(--ink)" sx={{ wordBreak: "break-word" }}>{s.name}</Typography>
                      <Typography fontSize={13} fontWeight={600} sx={{ color: balanceColor(s.balance), whiteSpace: "nowrap" }}>
                        {fmtMoney(s.balance)}
                      </Typography>
                    </Stack>
                    <Typography fontSize={13} color="var(--primary)">{s.phone}</Typography>
                    {s.groupId !== 0 && (
                      <Stack direction="row" alignItems="center" gap={0.75} flexWrap="wrap" mt={0.5}>
                        {s.groupBadge && (
                          <Chip label={s.groupBadge} size="small" sx={{ fontSize: 10, height: 20, fontWeight: 600, bgcolor: badge.bg, color: badge.color, borderRadius: "4px" }} />
                        )}
                        <Typography fontSize={12.5} color="var(--text)">{s.groupName}</Typography>
                        {s.groupSchedule && (
                          <Typography fontSize={12} color="var(--muted)">{`(${s.groupSchedule.split("• ")[1] || ""})`}</Typography>
                        )}
                      </Stack>
                    )}
                    {s.teacher && <Typography fontSize={12} color="var(--muted)" mt={0.25}>{s.teacher}</Typography>}
                  </Box>
                  <Box onClick={(e) => e.stopPropagation()} sx={{ mr: -0.5 }}>{rowMenuButton(s)}</Box>
                </Box>
              );
            })}
          </Box>
        ) : (
          /* ── Kompyuter: jadval (gorizontal scroll bilan) ── */
          <TableContainer sx={{ overflowX: "auto" }}>
            <Table sx={{ minWidth: 760 }}>
              <TableHead>
                <TableRow sx={{ "& th": { fontWeight: 600, fontSize: 13, color: "var(--text)", py: 1.5, borderBottom: "1px solid var(--border)", bgcolor: "var(--surface)" } }}>
                  <TableCell sx={{ width: 32, pr: 0 }} />
                  <TableCell sx={{ width: 32, pl: 0 }}>
                    <Checkbox
                      size="small" checked={pageAllSelected} indeterminate={!pageAllSelected && pageSomeSelected}
                      onChange={toggleAll} sx={{ p: 0 }} inputProps={{ "aria-label": "Select all" }}
                    />
                  </TableCell>
                  {col("photo") && <TableCell>Photo</TableCell>}
                  {col("name") && (
                    <TableCell>
                      <TableSortLabel active={sortKey === "name"} direction={sortDir} onClick={() => handleSort("name")}>Name</TableSortLabel>
                    </TableCell>
                  )}
                  {col("phone") && <TableCell>Phone</TableCell>}
                  {col("groups") && (
                    <TableCell>
                      <TableSortLabel active={sortKey === "groupName"} direction={sortDir} onClick={() => handleSort("groupName")}>Groups</TableSortLabel>
                    </TableCell>
                  )}
                  {col("teachers") && (
                    <TableCell>
                      <TableSortLabel active={sortKey === "teacher"} direction={sortDir} onClick={() => handleSort("teacher")}>Teachers</TableSortLabel>
                    </TableCell>
                  )}
                  {col("training") && <TableCell>Training dates</TableCell>}
                  {col("balance") && (
                    <TableCell>
                      <TableSortLabel active={sortKey === "balance"} direction={sortDir} onClick={() => handleSort("balance")}>Balance</TableSortLabel>
                    </TableCell>
                  )}
                  {col("comment") && <TableCell>Comment</TableCell>}
                  <TableCell align="right" sx={{ width: 56 }} />
                </TableRow>
              </TableHead>

              <TableBody>
                {pageRows.map((s, i) => {
                  const badge = BADGE_COLORS[s.groupBadgeColor] ?? BADGE_COLORS.blue;
                  const isSelected = selectedSet.has(s.uid);
                  return (
                    <TableRow
                      key={s.uid}
                      hover
                      onClick={() => navigate(`/students/${s.uid}`)}
                      sx={{
                        cursor: "pointer",
                        "& td": { borderBottom: "1px solid var(--border)", py: 1.4, fontSize: 13 },
                        "&:last-child td": { borderBottom: "none" },
                        bgcolor: isSelected ? "var(--primary-tint)" : "var(--surface)",
                        "&:hover": { bgcolor: isSelected ? "var(--primary-tint)" : "var(--surface-2)" },
                      }}
                    >
                      <TableCell sx={{ color: "var(--muted)", fontSize: 12, pr: 0, width: 32 }}>{`${safePage * pageSize + i + 1}.`}</TableCell>
                      <TableCell sx={{ pl: 0, width: 32 }} onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          size="small" checked={isSelected} onChange={() => toggleOne(s.uid)} sx={{ p: 0 }}
                          inputProps={{ "aria-label": `Select ${s.name}` }}
                        />
                      </TableCell>

                      {col("photo") && (
                        <TableCell>
                          <Avatar sx={{ width: 34, height: 34, bgcolor: "var(--border)", color: "var(--muted)" }}>
                            <FiUser size={16} />
                          </Avatar>
                        </TableCell>
                      )}
                      {col("name") && (
                        <TableCell sx={{ fontWeight: 500, color: "var(--ink)", minWidth: 160 }}>{s.name}</TableCell>
                      )}
                      {col("phone") && (
                        <TableCell><Typography fontSize={13} color="var(--primary)" sx={{ whiteSpace: "nowrap" }}>{s.phone}</Typography></TableCell>
                      )}
                      {col("groups") && (
                        <TableCell sx={{ minWidth: 220 }}>
                          {s.groupId === 0 ? (
                            <Typography fontSize={13} color="var(--muted)">—</Typography>
                          ) : (
                            <Stack direction="row" alignItems="center" gap={0.5} flexWrap="wrap">
                              {s.groupBadge && (
                                <Chip label={s.groupBadge} size="small" sx={{ fontSize: 10, height: 20, fontWeight: 600, bgcolor: badge.bg, color: badge.color, borderRadius: "4px" }} />
                              )}
                              <Typography fontSize={13} color="var(--text)">{s.groupName}</Typography>
                              <Typography fontSize={12} color="var(--muted)">{`(${s.groupSchedule.split("• ")[1] || ""})`}</Typography>
                            </Stack>
                          )}
                        </TableCell>
                      )}
                      {col("teachers") && (
                        <TableCell sx={{ minWidth: 140, color: "var(--text)" }}>{s.teacher || "—"}</TableCell>
                      )}
                      {col("training") && (
                        <TableCell sx={{ minWidth: 120 }}>
                          {s.startDate ? (
                            <>
                              <Typography fontSize={13} color="var(--muted)">{`${formatDate(s.startDate)} —`}</Typography>
                              <Typography fontSize={13} color="var(--muted)">{formatDate(s.endDate)}</Typography>
                            </>
                          ) : <Typography fontSize={13} color="var(--muted)">—</Typography>}
                        </TableCell>
                      )}
                      {col("balance") && (
                        <TableCell>
                          <Typography fontSize={13} fontWeight={500} sx={{ color: balanceColor(s.balance), whiteSpace: "nowrap" }}>
                            {fmtMoney(s.balance)}
                          </Typography>
                        </TableCell>
                      )}
                      {col("comment") && (
                        <TableCell sx={{ maxWidth: 220, color: "var(--muted)" }}>
                          <Typography fontSize={13} color="var(--muted)" noWrap title={s.comment}>{s.comment || "—"}</Typography>
                        </TableCell>
                      )}

                      <TableCell align="right" onClick={(e) => e.stopPropagation()}>{rowMenuButton(s)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}

        {/* PAGINATION */}
        {filtered.length > 0 && (
          <Stack
            direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}
            sx={{ px: { xs: 1.5, sm: 3 }, py: 1.25, borderTop: "1px solid var(--border)" }}
          >
            <Typography fontSize={13} color="text.secondary">{`${from}–${to}`} <span>of</span> {filtered.length}</Typography>
            <Stack direction="row" alignItems="center" gap={1}>
              <TextField
                select size="small" value={pageSize} aria-label="Rows per page"
                onChange={(e) => { setPageSize(Number(e.target.value)); setPage(0); }}
                sx={{ "& .MuiOutlinedInput-root": { fontSize: 13, borderRadius: "6px" }, "& .MuiSelect-select": { py: 0.6 } }}
              >
                {PAGE_SIZES.map((n) => <MenuItem key={n} value={n} sx={{ fontSize: 13 }}>{`${n}/page`}</MenuItem>)}
              </TextField>
              <Button
                size="small" variant="outlined" aria-label="Go to previous page"
                disabled={safePage === 0} onClick={() => setPage(safePage - 1)}
                sx={{ minWidth: 32, px: 1, borderColor: "var(--border)", color: "var(--text)", borderRadius: "6px", fontSize: 13 }}
              >
                {"<"}
              </Button>
              <Button
                size="small" variant="outlined" aria-label="Go to next page"
                disabled={safePage >= pageCount - 1} onClick={() => setPage(safePage + 1)}
                sx={{ minWidth: 32, px: 1, borderColor: "var(--border)", color: "var(--text)", borderRadius: "6px", fontSize: 13 }}
              >
                {">"}
              </Button>
            </Stack>
          </Stack>
        )}
      </Paper>

      {/* Qator menyusi (bitta menyu hamma qatorlar uchun) */}
      <Menu
        anchorEl={actionMenu?.el ?? null}
        open={Boolean(actionMenu)}
        onClose={() => setActionMenu(null)}
        PaperProps={{ sx: { borderRadius: 2, minWidth: 170 } }}
        transformOrigin={{ horizontal: "right", vertical: "top" }}
        anchorOrigin={{ horizontal: "right", vertical: "bottom" }}
      >
        <MenuItem
          onClick={() => { const uid = actionMenu?.uid; setActionMenu(null); if (uid) navigate(`/students/${uid}`); }}
          sx={{ fontSize: 13, gap: 1.2, py: 1.2, color: "var(--text)" }}
        >
          <FiUser size={16} color="var(--muted)" /> Profile
        </MenuItem>
        {perms.canManage && (
          <MenuItem
            onClick={() => { const uid = actionMenu?.uid; setActionMenu(null); if (uid) setForm({ mode: "edit", uid }); }}
            sx={{ fontSize: 13, gap: 1.2, py: 1.2, color: "var(--text)" }}
          >
            <MdEdit size={16} color="var(--muted)" /> Edit Student
          </MenuItem>
        )}
        {perms.canPay && (
          <MenuItem
            onClick={() => { const uid = actionMenu?.uid; setActionMenu(null); if (uid) setPayUid(uid); }}
            sx={{ fontSize: 13, gap: 1.2, py: 1.2, color: "success.main" }}
          >
            <MdPayment size={16} /> Add payment
          </MenuItem>
        )}
        {perms.canManage && <Divider sx={{ my: 0.5 }} />}
        {perms.canManage && (
          <MenuItem
            onClick={() => { const id = activeStudent?.id; setActionMenu(null); if (id) setDeleteIds([id]); }}
            sx={{ fontSize: 13, gap: 1.2, py: 1.2, color: "error.main" }}
          >
            <MdDelete size={16} /> Remove
          </MenuItem>
        )}
      </Menu>

      {/* ── MODALS & DRAWERS ─────────────────────────────── */}
      <StudentFormDrawer
        open={form !== null}
        mode={form?.mode ?? "add"}
        initial={form?.mode === "edit" ? editInitial : undefined}
        groups={ACTIVE_GROUPS.map((g) => ({ id: g.id, label: g.name }))}
        onClose={() => setForm(null)}
        onSubmit={handleFormSubmit}
      />
      <PaymentDrawer
        open={payUid !== null && payTarget !== null}
        student={payTarget ? { id: payTarget.id, name: payTarget.name, balance: payTarget.balance } : null}
        groupsLabel={payTarget && payTarget.groupId !== 0 ? `${payTarget.groupName} — ${payTarget.groupSchedule}` : undefined}
        onClose={() => setPayUid(null)}
      />
      <AddToGroupModal
        open={addToGroupOpen}
        onClose={() => setAddToGroupOpen(false)}
        groups={ACTIVE_GROUPS}
        selectedCount={selectedIds.length}
        onSubmit={handleAddSelectedToGroup}
      />
      <SendSmsModal
        open={smsOpen}
        onClose={() => setSmsOpen(false)}
        selectedCount={selectedIds.length}
        onSent={() => setSelected([])}
      />

      {/* Delete dialog */}
      <ConfirmDialog
        open={deleteIds !== null}
        title="Delete Student"
        busy={deleting}
        onClose={() => setDeleteIds(null)}
        onConfirm={() => void handleDeleteConfirm()}
      >
        {deleteIds && deleteIds.length > 1
          ? `${deleteIds.length} ta o'quvchi o'chiriladi (to'lov tarixi bilan). Davom etasizmi?`
          : "Bu o'quvchi va uning to'lov tarixi butunlay o'chiriladi. Davom etasizmi?"}
      </ConfirmDialog>
    </Box>
  );
};
