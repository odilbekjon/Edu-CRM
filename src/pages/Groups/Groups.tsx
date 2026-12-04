// src/pages/groups/Groups.tsx
// Branch filtering useBranch() orqali avtomatik ishlaydi

import {
  Box, Button, Checkbox, Chip, CircularProgress, Divider, IconButton, Menu, MenuItem, Paper, Stack, Table,
  TableBody, TableCell, TableContainer, TableHead, TableRow, TableSortLabel, Tooltip, Typography,
  useMediaQuery, useTheme,
} from "@mui/material";
import { GoPlus } from "react-icons/go";
import { MdEdit, MdDelete } from "react-icons/md";
import { BsThreeDotsVertical } from "react-icons/bs";
import { PiMicrosoftExcelLogoFill } from "react-icons/pi";
import { IoClose, IoSearchOutline } from "react-icons/io5";
import { TbColumns3 } from "react-icons/tb";
import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { useNavigate } from "react-router-dom";

import type { Group } from "../../types/crm";
import { useBranch } from "../../Context/BranchContext";
import { useData } from "../../Context/DataContext";
import { useToast } from "../../Context/ToastContext";
import { errorMessage } from "../../api";
import { PAGE_PX, usePermissions } from "../Students/shared";
import { ConfirmDialog, DateFilterButton, DropdownFilter, EmptyState, LoadErrorBanner } from "../Students/SharedUi";
import { GROUP_TAGS, STATUS_LABEL, type StatusType } from "./constants";
import { GroupFormDrawer } from "./GroupFormDrawer";

/* ─── types ─────────────────────────────────────────────── */
type SortKey    = "name" | "course" | "teacher" | "days" | "startDate" | "studentCount" | "";
type SortDir    = "asc" | "desc";
type GroupRow   = Group & { status: StatusType; tags: string[] };

interface Filters {
  search: string;
  status: StatusType | "";
  teacher: string;
  course: string;
  days: string;
  tags: string[];
  startDate: string;
  endDate: string;
}

/* ─── static ─────────────────────────────────────────────── */
const EMPTY_FILTERS: Filters = {
  search: "", status: "", teacher: "", course: "", days: "", tags: [], startDate: "", endDate: "",
};

const ALL_COLUMNS = [
  { key: "course",       label: "Course" },
  { key: "teacher",      label: "Teacher" },
  { key: "days",         label: "Days" },
  { key: "training",     label: "Training dates" },
  { key: "week",         label: "Week of study" },
  { key: "room",         label: "Room" },
  { key: "tags",         label: "Tags" },
  { key: "studentCount", label: "Students" },
];

const outlineBtnSx = {
  borderRadius: "8px", borderColor: "var(--border)", color: "var(--muted)",
  fontSize: 12, fontWeight: 500, px: 1.5, textTransform: "none",
} as const;

/* ─── helpers ────────────────────────────────────────────── */
const calcWeekOfStudy = (startDate: string) => {
  if (!startDate) return { months: "—", weeks: "" };
  const diffMs = Date.now() - new Date(startDate).getTime();
  if (Number.isNaN(diffMs)) return { months: "—", weeks: "" };
  if (diffMs < 0) return { months: "0 months", weeks: "0 weeks" };
  const totalDays = Math.floor(diffMs / 86_400_000);
  return {
    months: `${Math.floor(totalDays / 30)} months`,
    weeks:  `${Math.floor((totalDays % 30) / 7)} weeks`,
  };
};

const formatDate = (d: string) => {
  if (!d) return "—";
  const [y, m, day] = d.split("-");
  return `${day}.${m}.${y}`;
};

const toGroupRow = (g: Group): GroupRow => ({
  ...g,
  status: g.status ?? "Active",
  tags:   g.tags ?? [],
});

const matchesFilters = (g: GroupRow, filters: Filters): boolean => {
  const q = filters.search.trim().toLowerCase();
  if (q && !g.name.toLowerCase().includes(q) && !g.teacher.toLowerCase().includes(q) && !g.course.toLowerCase().includes(q)) return false;
  if (filters.status  && g.status  !== filters.status)  return false;
  if (filters.teacher && g.teacher !== filters.teacher) return false;
  if (filters.course  && g.course  !== filters.course)  return false;
  if (filters.days    && g.days    !== filters.days)     return false;
  if (filters.tags.length > 0 && !filters.tags.some((t) => g.tags.includes(t))) return false;
  if (filters.startDate && !(g.startDate && g.startDate >= filters.startDate)) return false;
  if (filters.endDate   && !(g.endDate   && g.endDate   <= filters.endDate))   return false;
  return true;
};

/* ─── Groups ─────────────────────────────────────────────── */
export const Groups = () => {
  const navigate = useNavigate();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const { toast } = useToast();
  const perms = usePermissions();

  const { groups: branchGroups, branchLabel, branch: currentBranch } = useBranch();
  const { loading, loadError, refresh, deleteGroup } = useData();
  const [deleting, setDeleting] = useState(false);

  const COURSES  = useMemo(() => [...new Set(branchGroups.map((g) => g.course).filter(Boolean))], [branchGroups]);
  const TEACHERS = useMemo(() => [...new Set(branchGroups.map((g) => g.teacher).filter(Boolean))], [branchGroups]);
  const DAY_OPTIONS = useMemo(
    () => [...new Set(branchGroups.map((g) => g.days).filter(Boolean))].map((d) => ({ value: d, label: d })),
    [branchGroups],
  );

  const [formState,        setFormState]         = useState<{ open: boolean; groupId: number | null }>({ open: false, groupId: null });
  const [deleteId,          setDeleteId]          = useState<number | null>(null);
  const [actionMenuAnchor,  setActionMenuAnchor]  = useState<{ el: HTMLElement; id: number } | null>(null);
  const [sortKey,           setSortKey]           = useState<SortKey>("");
  const [sortDir,           setSortDir]           = useState<SortDir>("asc");
  const [visibleCols,       setVisibleCols]       = useState<string[]>(ALL_COLUMNS.map((c) => c.key));
  const [columnsAnchor,     setColumnsAnchor]     = useState<null | HTMLElement>(null);
  const [filters,           setFilters]           = useState<Filters>(EMPTY_FILTERS);

  const allGroups: GroupRow[] = useMemo(() => branchGroups.map(toGroupRow), [branchGroups]);

  const setFilter = <K extends keyof Filters>(key: K, value: Filters[K]) =>
    setFilters((prev) => ({ ...prev, [key]: value }));

  const clearAllFilters = () => setFilters(EMPTY_FILTERS);

  const hasActiveFilters = Object.values(filters).some((v) =>
    Array.isArray(v) ? v.length > 0 : Boolean(v),
  );

  const filteredGroups = useMemo(() => {
    const list = allGroups.filter((g) => matchesFilters(g, filters));
    if (!sortKey) return list;
    return [...list].sort((a, b) => {
      if (sortKey === "studentCount") {
        const an = Number(a.studentCount) || 0;
        const bn = Number(b.studentCount) || 0;
        return sortDir === "asc" ? an - bn : bn - an;
      }
      const av = String(a[sortKey] ?? "");
      const bv = String(b[sortKey] ?? "");
      return sortDir === "asc" ? av.localeCompare(bv) : bv.localeCompare(av);
    });
  }, [allGroups, filters, sortKey, sortDir]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir("asc"); }
  };

  const handleExportExcel = () => {
    try {
      const data = filteredGroups.map((g, i) => ({
        "#": i + 1, Group: g.name, Course: g.course, Teacher: g.teacher,
        Days: g.days, Time: g.lessonStartTime, "Start Date": formatDate(g.startDate), "End Date": formatDate(g.endDate),
        Room: g.room, Price: g.price ?? 0, Students: g.studentCount, Status: g.status, Tags: g.tags.join(", "),
      }));
      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Groups");
      XLSX.writeFile(wb, "groups.xlsx");
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  const handleOpenAdd = () => setFormState({ open: true, groupId: null });
  const handleOpenEdit = (group: GroupRow) => {
    setFormState({ open: true, groupId: group.id });
    setActionMenuAnchor(null);
  };

  const handleDeleteConfirm = async () => {
    if (deleteId === null) return;
    setDeleting(true);
    try {
      if (await deleteGroup(deleteId)) setDeleteId(null);
    } finally {
      setDeleting(false);
    }
  };

  const col = (key: string) => visibleCols.includes(key);
  const deleteTarget = allGroups.find((g) => g.id === deleteId);
  const hasRowActions = perms.canManage || perms.canDelete;

  const rowMenuButton = (g: GroupRow) =>
    hasRowActions ? (
      <IconButton
        size="small"
        aria-label="Actions"
        onClick={(e) => { e.stopPropagation(); setActionMenuAnchor({ el: e.currentTarget, id: g.id }); }}
        sx={{ color: "var(--muted)" }}
      >
        <BsThreeDotsVertical size={15} />
      </IconButton>
    ) : null;

  /* ── UI ─────────────────────────────────────────────────── */
  return (
    <Box sx={{ p: PAGE_PX }}>
      {/* HEADER */}
      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1.5} mb={3}>
        <Stack direction="row" alignItems="baseline" gap={1.5} flexWrap="wrap">
          <Typography variant="h5" fontWeight={700} sx={{ fontSize: { xs: 22, sm: 26 } }}>Groups</Typography>
          <Typography fontSize={14} color="text.secondary">
            <span>{branchLabel}</span>{" — "}<span>{`${filteredGroups.length} groups`}</span>
          </Typography>
        </Stack>
        <Stack direction="row" gap={1}>
          <Tooltip title="Export to Excel">
            <span>
              <IconButton
                onClick={handleExportExcel} disabled={filteredGroups.length === 0} aria-label="Export to Excel"
                sx={{ border: "1px solid var(--border)", borderRadius: "8px", color: "#217346", bgcolor: "var(--surface)" }}
              >
                <PiMicrosoftExcelLogoFill size={20} />
              </IconButton>
            </span>
          </Tooltip>
          {perms.canManage && (
            <Button
              startIcon={<GoPlus />}
              variant="contained"
              onClick={handleOpenAdd}
              sx={{ borderRadius: "10px", px: 3, py: 1.1, fontWeight: 700, fontSize: 13, textTransform: "uppercase", letterSpacing: 0.5, boxShadow: "none" }}
            >
              Add New
            </Button>
          )}
        </Stack>
      </Stack>

      {loadError && <LoadErrorBanner message={loadError} onRetry={() => void refresh()} />}

      {/* FILTERS */}
      <Stack direction="row" flexWrap="wrap" gap={1} mb={1} alignItems="center">
        <Box
          sx={{
            display: "flex", alignItems: "center", gap: 0.5, border: "1px solid var(--border)", borderRadius: "8px",
            px: 1.2, py: 0.6, bgcolor: "var(--surface)", flex: { xs: "1 1 100%", sm: "0 1 240px" }, minWidth: 0,
          }}
        >
          <IoSearchOutline size={15} color="var(--muted)" />
          <input
            placeholder="Search..."
            aria-label="Search"
            value={filters.search}
            onChange={(e) => setFilter("search", e.target.value)}
            style={{ border: "none", outline: "none", fontSize: 13, color: "var(--text)", background: "transparent", width: "100%", minWidth: 0 }}
          />
          {filters.search && (
            <IoClose size={14} color="var(--muted)" style={{ cursor: "pointer", flexShrink: 0 }} onClick={() => setFilter("search", "")} />
          )}
        </Box>
        <DropdownFilter
          label="Status"
          value={filters.status}
          options={(Object.keys(STATUS_LABEL) as StatusType[]).map((s) => ({ value: s, label: STATUS_LABEL[s] }))}
          onChange={(v) => setFilter("status", v as StatusType)}
          onClear={() => setFilter("status", "")}
        />
        <DropdownFilter
          label="Teacher"
          value={filters.teacher}
          options={TEACHERS.map((t) => ({ value: t, label: t }))}
          onChange={(v) => setFilter("teacher", v)}
          onClear={() => setFilter("teacher", "")}
        />
        <DropdownFilter
          label="Courses"
          value={filters.course}
          options={COURSES.map((c) => ({ value: c, label: c }))}
          onChange={(v) => setFilter("course", v)}
          onClear={() => setFilter("course", "")}
        />
        <DropdownFilter
          label="Days"
          value={filters.days}
          options={
            DAY_OPTIONS.length > 0
              ? DAY_OPTIONS
              : [
                  { value: "Odd days",  label: "Odd days" },
                  { value: "Even days", label: "Even days" },
                  { value: "Every day", label: "Every day" },
                ]
          }
          onChange={(v) => setFilter("days", v)}
          onClear={() => setFilter("days", "")}
        />
        <DropdownFilter
          label="Tags"
          value={filters.tags[0] || ""}
          options={GROUP_TAGS.map((t) => ({ value: t, label: t }))}
          onChange={(v) => setFilter("tags", [v])}
          onClear={() => setFilter("tags", [])}
        />
        <DateFilterButton
          label="Start date"
          value={filters.startDate}
          onChange={(v) => setFilter("startDate", v)}
          onClear={() => setFilter("startDate", "")}
        />
        <DateFilterButton
          label="End date"
          value={filters.endDate}
          onChange={(v) => setFilter("endDate", v)}
          onClear={() => setFilter("endDate", "")}
        />
        {hasActiveFilters && (
          <Button size="small" startIcon={<IoClose />} onClick={clearAllFilters} variant="outlined" sx={outlineBtnSx}>
            Clear all
          </Button>
        )}
      </Stack>

      {!isMobile && (
        <Stack direction="row" justifyContent="flex-end" gap={1} mb={1.5}>
          <Button
            size="small"
            startIcon={<TbColumns3 size={15} />}
            variant="outlined"
            onClick={(e) => setColumnsAnchor(e.currentTarget)}
            sx={outlineBtnSx}
          >
            Columns
          </Button>
          <Menu
            anchorEl={columnsAnchor}
            open={Boolean(columnsAnchor)}
            onClose={() => setColumnsAnchor(null)}
            PaperProps={{ sx: { borderRadius: 2, minWidth: 160, mt: 0.5 } }}
          >
            {ALL_COLUMNS.map((c) => (
              <MenuItem
                key={c.key}
                onClick={() =>
                  setVisibleCols((prev) => (prev.includes(c.key) ? prev.filter((k) => k !== c.key) : [...prev, c.key]))
                }
                sx={{ fontSize: 13, gap: 1 }}
              >
                <Checkbox size="small" checked={visibleCols.includes(c.key)} sx={{ p: 0 }} />
                {c.label}
              </MenuItem>
            ))}
          </Menu>
        </Stack>
      )}

      {/* LIST */}
      <Paper sx={{ borderRadius: 3, overflow: "hidden", mt: isMobile ? 1.5 : 0 }}>
        {loading && allGroups.length === 0 ? (
          <Box sx={{ py: 8, display: "grid", placeItems: "center" }}><CircularProgress size={28} /></Box>
        ) : filteredGroups.length === 0 ? (
          <EmptyState
            title="No groups found"
            action={
              hasActiveFilters ? (
                <Button variant="outlined" size="small" onClick={clearAllFilters}>Clear all</Button>
              ) : perms.canManage ? (
                <Button variant="contained" size="small" startIcon={<GoPlus />} onClick={handleOpenAdd}>Add New</Button>
              ) : undefined
            }
          />
        ) : isMobile ? (
          <Box>
            {filteredGroups.map((g) => (
              <Box
                key={g.id}
                onClick={() => navigate(`/groups/${g.id}`)}
                sx={{
                  px: 1.75, py: 1.5, cursor: "pointer", borderBottom: "1px solid var(--border)",
                  "&:last-child": { borderBottom: "none" }, "&:active": { bgcolor: "var(--surface-2)" },
                }}
              >
                <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1}>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography fontWeight={600} fontSize={15} color="var(--ink)" sx={{ wordBreak: "break-word" }}>{g.name}</Typography>
                    <Typography fontSize={13} color="var(--text)">{`${g.course} · ${g.teacher}`}</Typography>
                  </Box>
                  <Stack direction="row" alignItems="center" gap={0.5} sx={{ flexShrink: 0, mr: -0.5 }}>
                    <Chip label={`${g.studentCount}`} size="small" sx={{ fontWeight: 600, height: 22 }} title="Students" />
                    {rowMenuButton(g)}
                  </Stack>
                </Stack>
                <Typography fontSize={12.5} color="var(--muted)" mt={0.5}>
                  {`${g.days} • ${g.lessonStartTime}${g.room ? ` • ${g.room}` : ""}`}
                </Typography>
                <Typography fontSize={12.5} color="var(--muted)">{`${formatDate(g.startDate)} — ${formatDate(g.endDate)}`}</Typography>
                <Stack direction="row" flexWrap="wrap" gap={0.5} mt={0.75}>
                  <Chip label={STATUS_LABEL[g.status]} size="small" sx={{ fontSize: 11, height: 20, bgcolor: "var(--surface-2)", color: "var(--text)" }} />
                  {g.tags.map((tag) => (
                    <Chip key={tag} label={tag} size="small" sx={{ fontSize: 10, height: 20, bgcolor: "var(--surface-2)", color: "var(--text)" }} />
                  ))}
                </Stack>
              </Box>
            ))}
          </Box>
        ) : (
          <TableContainer sx={{ overflowX: "auto" }}>
            <Table sx={{ minWidth: 720 }}>
              <TableHead>
                <TableRow
                  sx={{
                    "& th": {
                      fontWeight: 600, fontSize: 13, color: "var(--text)",
                      py: 1.5, borderBottom: "1px solid var(--border)", bgcolor: "var(--surface)",
                    },
                  }}
                >
                  <TableCell sx={{ width: 40 }} />
                  <TableCell>
                    <TableSortLabel active={sortKey === "name"} direction={sortDir} onClick={() => handleSort("name")}>Group</TableSortLabel>
                  </TableCell>
                  {col("course")       && <TableCell><TableSortLabel active={sortKey === "course"}       direction={sortDir} onClick={() => handleSort("course")}>Course</TableSortLabel></TableCell>}
                  {col("teacher")      && <TableCell><TableSortLabel active={sortKey === "teacher"}      direction={sortDir} onClick={() => handleSort("teacher")}>Teacher</TableSortLabel></TableCell>}
                  {col("days")         && <TableCell><TableSortLabel active={sortKey === "days"}         direction={sortDir} onClick={() => handleSort("days")}>Days</TableSortLabel></TableCell>}
                  {col("training")     && <TableCell><TableSortLabel active={sortKey === "startDate"}    direction={sortDir} onClick={() => handleSort("startDate")}>Training dates</TableSortLabel></TableCell>}
                  {col("week")         && <TableCell>Week of study</TableCell>}
                  {col("room")         && <TableCell>Room</TableCell>}
                  {col("tags")         && <TableCell>Tags</TableCell>}
                  {col("studentCount") && <TableCell><TableSortLabel active={sortKey === "studentCount"} direction={sortDir} onClick={() => handleSort("studentCount")}>Students</TableSortLabel></TableCell>}
                  {hasRowActions && <TableCell align="right" sx={{ width: 56 }} />}
                </TableRow>
              </TableHead>

              <TableBody>
                {filteredGroups.map((g, i) => {
                  const { months, weeks } = calcWeekOfStudy(g.startDate);
                  return (
                    <TableRow
                      key={g.id}
                      hover
                      onClick={() => navigate(`/groups/${g.id}`)}
                      sx={{
                        cursor: "pointer",
                        "& td": { borderBottom: "1px solid var(--border)", py: 1.8, fontSize: 13 },
                        "&:last-child td": { borderBottom: "none" },
                        "&:hover": { bgcolor: "var(--surface-2)" },
                      }}
                    >
                      <TableCell sx={{ color: "var(--muted)", fontSize: 12 }}>{`${i + 1}.`}</TableCell>
                      <TableCell sx={{ fontWeight: 500, color: "var(--ink)" }}>{g.name}</TableCell>
                      {col("course")       && <TableCell>{g.course}</TableCell>}
                      {col("teacher")      && <TableCell>{g.teacher}</TableCell>}
                      {col("days")         && (
                        <TableCell>
                          <Box>{g.days}</Box>
                          <Box sx={{ color: "var(--muted)", fontSize: 12 }}>{g.lessonStartTime}</Box>
                        </TableCell>
                      )}
                      {col("training")     && (
                        <TableCell sx={{ whiteSpace: "nowrap" }}>
                          <Box>{`${formatDate(g.startDate)} —`}</Box>
                          <Box>{formatDate(g.endDate)}</Box>
                        </TableCell>
                      )}
                      {col("week")         && (
                        <TableCell>
                          <Box>{months}</Box>
                          <Box sx={{ color: "var(--muted)", fontSize: 12 }}>{weeks}</Box>
                        </TableCell>
                      )}
                      {col("room")         && <TableCell>{g.room || "—"}</TableCell>}
                      {col("tags")         && (
                        <TableCell>
                          <Stack direction="row" flexWrap="wrap" gap={0.5}>
                            {g.tags.map((tag) => (
                              <Chip
                                key={tag} label={tag} size="small"
                                sx={{ fontSize: 10, height: 20, bgcolor: "var(--surface-2)", color: "var(--text)" }}
                              />
                            ))}
                          </Stack>
                        </TableCell>
                      )}
                      {col("studentCount") && <TableCell sx={{ fontWeight: 500 }}>{g.studentCount}</TableCell>}

                      {hasRowActions && <TableCell align="right" onClick={(e) => e.stopPropagation()}>{rowMenuButton(g)}</TableCell>}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>

      {/* Qator menyusi */}
      <Menu
        anchorEl={actionMenuAnchor?.el ?? null}
        open={Boolean(actionMenuAnchor)}
        onClose={() => setActionMenuAnchor(null)}
        PaperProps={{ sx: { borderRadius: 2, minWidth: 130 } }}
        transformOrigin={{ horizontal: "right", vertical: "top" }}
        anchorOrigin={{ horizontal: "right", vertical: "bottom" }}
      >
        {perms.canManage && (
          <MenuItem
            onClick={() => { const g = allGroups.find((x) => x.id === actionMenuAnchor?.id); if (g) handleOpenEdit(g); else setActionMenuAnchor(null); }}
            sx={{ fontSize: 13, gap: 1 }}
          >
            <MdEdit size={15} /> Edit
          </MenuItem>
        )}
        {perms.canManage && perms.canDelete && <Divider sx={{ my: 0.5 }} />}
        {perms.canDelete && (
          <MenuItem
            onClick={() => { setDeleteId(actionMenuAnchor?.id ?? null); setActionMenuAnchor(null); }}
            sx={{ fontSize: 13, gap: 1, color: "error.main" }}
          >
            <MdDelete size={15} /> Delete
          </MenuItem>
        )}
      </Menu>

      <GroupFormDrawer
        open={formState.open}
        group={allGroups.find((g) => g.id === formState.groupId) ?? null}
        defaultBranch={currentBranch !== "all" ? currentBranch : ""}
        onClose={() => setFormState((f) => ({ ...f, open: false }))}
      />

      {/* DELETE DIALOG */}
      <ConfirmDialog
        open={deleteId !== null}
        title="Delete Group"
        busy={deleting}
        onClose={() => setDeleteId(null)}
        onConfirm={() => void handleDeleteConfirm()}
      >
        {deleteTarget && <Box component="strong" sx={{ display: "block", color: "var(--ink)", mb: 0.5 }}>{deleteTarget.name}</Box>}
        Are you sure you want to delete this group? This action cannot be undone.
      </ConfirmDialog>
    </Box>
  );
};
