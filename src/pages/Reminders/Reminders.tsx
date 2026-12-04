import {
  Alert,
  Box,
  Typography,
  Button,
  Select,
  MenuItem,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  InputLabel,
  FormControl,
  IconButton,
  Skeleton,
} from "@mui/material";
import {
  MdAdd,
  MdClose,
  MdCheck,
  MdAccessTime,
  MdPerson,
  MdGroup,
  MdCalendarToday,
  MdDeleteOutline,
  MdUndo,
} from "react-icons/md";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { remindersApi, errorMessage, type ApiReminder } from "../../api";
import { useData } from "../../Context/DataContext";
import { useToast } from "../../Context/ToastContext";
import { tr } from "../../i18n";

type ReminderStatus = "overdue" | "today" | "future";
type FilterStatus = "active" | "done" | "";

type Reminder = {
  id: number;
  title: string;
  description: string;
  dueAt: string;     // "YYYY-MM-DDTHH:mm"
  date: string;      // ko'rsatish uchun
  dateValue: string; // "YYYY-MM-DD"
  assigneeId: number | "";
  assigneeName: string;
  tags: string;
  isDone: boolean;
};

const DEFAULT_TAGS = ["Payment", "Meeting", "Urgent", "Follow-up"];

// datetime-local qiymati MAHALLIY vaqtda bo'lishi kerak (toISOString UTC beradi va soatni siljitadi)
const toLocalInput = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

const makeEmptyForm = () => {
  const due = new Date();
  due.setHours(23, 59, 0, 0);
  return {
    title: "",
    description: "",
    tags: "",
    datetime: toLocalInput(due),
    assigneeId: "" as number | "",
  };
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
function calcStatus(datetimeStr: string): ReminderStatus {
  const selected = new Date(datetimeStr);
  if (Number.isNaN(selected.getTime())) return "future";
  const now = new Date();
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const tomorrowStart = new Date(todayStart);
  tomorrowStart.setDate(tomorrowStart.getDate() + 1);

  if (selected < now) return "overdue";
  if (selected >= todayStart && selected < tomorrowStart) return "today";
  return "future";
}

function formatDate(datetimeStr: string): string {
  return datetimeStr.slice(0, 16).replace("T", " ");
}

const showDate = (ymd: string) => ymd.split("-").reverse().join(".");

// ─── Filter select style ──────────────────────────────────────────────────────
const filterItemSx = {
  flex: { xs: "1 1 calc(50% - 6px)", sm: "0 0 auto" },
  minWidth: { xs: 0, sm: 150 },
};

const filterSelectSx = {
  ...filterItemSx,
  bgcolor: "var(--surface)",
  "& .MuiOutlinedInput-notchedOutline": { borderColor: "var(--border)" },
  "& .MuiSelect-select": { py: "7px", px: "12px", fontSize: 13.5, color: "var(--text)" },
  borderRadius: "6px",
};

// ─── Date filter button (native date input ustida) ────────────────────────────
function DateFilterButton({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string; // "YYYY-MM-DD" or ""
  onChange: (v: string) => void;
}) {
  const displayValue = value ? showDate(value) : null;

  return (
    <Box
      sx={{
        ...filterItemSx,
        minWidth: { xs: 0, sm: 160 },
        position: "relative",
        display: "flex",
        alignItems: "center",
        gap: 0.8,
        bgcolor: "var(--surface)",
        border: "1px solid var(--border)",
        borderRadius: "6px",
        pl: 1.5,
        pr: displayValue ? 0.75 : 1.5,
        py: "7px",
        fontSize: 13.5,
        color: displayValue ? "var(--ink)" : "var(--text)",
        userSelect: "none",
        "&:hover": { borderColor: "var(--border-strong)" },
        "&:focus-within": { borderColor: "var(--primary)" },
      }}
    >
      <MdCalendarToday size={15} color="var(--muted)" style={{ flexShrink: 0 }} />
      <Box component="span" sx={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {displayValue ?? label}
      </Box>
      {displayValue && (
        <IconButton
          size="small"
          aria-label="Clear"
          onClick={() => onChange("")}
          sx={{ position: "relative", zIndex: 2, p: 0.25, color: "var(--muted)", "&:hover": { color: "var(--text)" } }}
        >
          <MdClose size={14} />
        </IconButton>
      )}
      {/* Butun tugma ustini qoplaydigan ko'rinmas native kalendar */}
      <input
        type="date"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker?.();
          } catch {
            /* ba'zi brauzerlarda showPicker taqiqlangan — native xatti-harakat ishlaydi */
          }
        }}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, cursor: "pointer" }}
      />
    </Box>
  );
}

// ─── CountBox ─────────────────────────────────────────────────────────────────
const CountBox = ({ count, color }: { count: number; color: string }) => (
  <Box
    sx={{
      minWidth: 34,
      height: 34,
      px: 0.5,
      border: `2px solid ${color}`,
      borderRadius: "6px",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      color,
      fontWeight: 700,
      fontSize: 17,
    }}
  >
    {count}
  </Box>
);

const NoMore = () => (
  <Box
    display="flex"
    alignItems="center"
    justifyContent="center"
    gap={0.8}
    py={2}
    sx={{ color: "var(--muted)", fontSize: 13 }}
  >
    <MdCheck color="#16a34a" size={14} />
    No more
  </Box>
);

const toReminder = (r: ApiReminder): Reminder => ({
  id: r.id,
  title: r.title,
  description: r.note ?? "",
  dueAt: r.dueAt,
  date: formatDate(r.dueAt),
  dateValue: r.dueAt.slice(0, 10),
  assigneeId: r.assignee?.id ?? "",
  assigneeName: r.assignee?.fullName ?? "",
  tags: r.tags ?? "",
  isDone: r.done,
});

// ─── Column ───────────────────────────────────────────────────────────────────
function Column({
  label,
  color,
  items,
  loading,
  onDone,
  onReopen,
  onDelete,
}: {
  label: string;
  color: string;
  items: Reminder[];
  loading: boolean;
  onDone: (id: number) => void;
  onReopen: (id: number) => void;
  onDelete: (id: number) => void;
}) {
  // Bajarilganlar ro'yxat oxirida va sanashga kirmaydi
  const ordered = [...items].sort((a, b) => Number(a.isDone) - Number(b.isDone));
  const activeCount = items.filter((r) => !r.isDone).length;
  return (
    <Box sx={{ minWidth: 0 }}>
      <Box
        display="flex"
        alignItems="center"
        gap={1.2}
        pb={1.5}
        mb={1.5}
        sx={{ borderBottom: "1.5px solid var(--border)" }}
      >
        <CountBox count={activeCount} color={color} />
        <Typography fontWeight={600} fontSize={16} color="var(--text)">
          {label}
        </Typography>
      </Box>
      {loading && [0, 1].map((i) => <Skeleton key={i} variant="rounded" height={84} sx={{ mb: 1.5 }} />)}
      {!loading && ordered.map((r) => (
        <Box
          key={r.id}
          sx={{
            bgcolor: r.isDone ? "var(--surface-2)" : "var(--surface)",
            border: "1px solid var(--border)",
            borderRadius: "10px",
            p: 2,
            mb: 1.5,
            opacity: r.isDone ? 0.75 : 1,
          }}
        >
          <Box display="flex" alignItems="flex-start" justifyContent="space-between" gap={0.5}>
            <Typography
              fontWeight={600}
              fontSize={14}
              mb={0.5}
              sx={{
                minWidth: 0,
                overflowWrap: "anywhere",
                textDecoration: r.isDone ? "line-through" : "none",
                color: r.isDone ? "var(--muted)" : "var(--ink)",
              }}
            >
              {r.title}
            </Typography>
            <Box display="flex" flexShrink={0}>
              {r.isDone ? (
                <IconButton size="small" title="Reopen" aria-label="Reopen" onClick={() => onReopen(r.id)} sx={{ color: "var(--muted)", p: 0.4 }}>
                  <MdUndo size={16} />
                </IconButton>
              ) : (
                <IconButton size="small" title="Mark as done" aria-label="Mark as done" onClick={() => onDone(r.id)} sx={{ color: "#16a34a", p: 0.4 }}>
                  <MdCheck size={16} />
                </IconButton>
              )}
              <IconButton size="small" title="Delete" aria-label="Delete" onClick={() => onDelete(r.id)} sx={{ color: "var(--muted)", p: 0.4, "&:hover": { color: "#e5484d" } }}>
                <MdDeleteOutline size={16} />
              </IconButton>
            </Box>
          </Box>
          <Box
            display="flex"
            alignItems="center"
            gap={0.6}
            sx={{ color: "var(--muted)", fontSize: 12 }}
          >
            <MdAccessTime size={13} />
            {r.date}
          </Box>
          {r.description && (
            <Typography fontSize={12} color="text.secondary" mt={0.5} sx={{ overflowWrap: "anywhere" }}>
              {r.description}
            </Typography>
          )}
          {r.assigneeName && (
            <Box display="flex" alignItems="center" gap={0.5} mt={0.8}>
              <MdPerson size={13} color="var(--muted)" />
              <Typography fontSize={12} color="var(--muted)">
                {r.assigneeName}
              </Typography>
            </Box>
          )}
          {r.tags && (
            <Chip
              label={r.tags}
              size="small"
              sx={{
                mt: 0.8,
                fontSize: 11,
                height: 20,
                bgcolor: "var(--primary-tint)",
                color: "var(--primary)",
              }}
            />
          )}
        </Box>
      ))}
      {!loading && activeCount === 0 && <NoMore />}
    </Box>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────
export const Reminders = () => {
  const { staff } = useData();
  const { toast } = useToast();
  // /users hamma xodimlarni (CEO ham) qaytaradi — shuning uchun bu "o'qituvchilar" emas, "mas'ullar"
  const assignees = staff.map((u) => ({ id: u.id, name: u.fullName }));

  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const loadSeq = useRef(0);
  const mounted = useRef(true);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    try {
      const rows = await remindersApi.list();
      if (!mounted.current || seq !== loadSeq.current) return; // eskirgan javob
      setReminders(rows.map(toReminder));
      setLoadError("");
    } catch (e) {
      if (!mounted.current || seq !== loadSeq.current) return;
      setLoadError(errorMessage(e));
    } finally {
      if (mounted.current && seq === loadSeq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    load();
    return () => { mounted.current = false; };
  }, [load]);

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState(makeEmptyForm);

  // Filters
  const [filterStatus, setFilterStatus] = useState<FilterStatus>("");
  const [filterAssignee, setFilterAssignee] = useState<number | "">("");
  const [filterTags, setFilterTags] = useState("");
  const [filterDateFrom, setFilterDateFrom] = useState("");
  const [filterDateTo, setFilterDateTo] = useState("");

  // Active chips
  const activeChips: { key: string; label: string; clear: () => void }[] = [];
  if (filterStatus)
    activeChips.push({
      key: "status",
      label: filterStatus === "active" ? "Active" : "Done",
      clear: () => setFilterStatus(""),
    });
  if (filterAssignee)
    activeChips.push({
      key: "assignee",
      label: assignees.find((t) => t.id === filterAssignee)?.name ?? String(filterAssignee),
      clear: () => setFilterAssignee(""),
    });
  if (filterTags)
    activeChips.push({ key: "tags", label: filterTags, clear: () => setFilterTags("") });
  if (filterDateFrom)
    activeChips.push({
      key: "from",
      label: `From: ${showDate(filterDateFrom)}`,
      clear: () => setFilterDateFrom(""),
    });
  if (filterDateTo)
    activeChips.push({
      key: "to",
      label: `To: ${showDate(filterDateTo)}`,
      clear: () => setFilterDateTo(""),
    });

  // Filter logic
  const filtered = reminders.filter((r) => {
    if (filterStatus === "active" && r.isDone) return false;
    if (filterStatus === "done" && !r.isDone) return false;
    if (filterAssignee && r.assigneeId !== filterAssignee) return false;
    if (filterTags && r.tags !== filterTags) return false;
    if (filterDateFrom && r.dateValue < filterDateFrom) return false;
    if (filterDateTo && r.dateValue > filterDateTo) return false;
    return true;
  });

  // Holat (kechikkan / bugun / kelgusi) har renderda hisoblanadi — sahifa ochiq tursa ham eskirmaydi
  const withStatus = filtered.map((r) => ({ r, status: calcStatus(r.dueAt) }));
  const overdue = withStatus.filter((x) => x.status === "overdue").map((x) => x.r);
  const today = withStatus.filter((x) => x.status === "today").map((x) => x.r);
  const future = withStatus.filter((x) => x.status === "future").map((x) => x.r);

  const allTags = Array.from(new Set(reminders.map((r) => r.tags).filter(Boolean)));
  const tagOptions = Array.from(new Set([...DEFAULT_TAGS, ...allTags]));

  const titleError = submitted && !form.title.trim() ? "Sarlavhani kiriting" : "";
  const dateError = submitted && !form.datetime ? "Muddatni kiriting" : "";

  const closeDialog = () => {
    if (!saving) setOpen(false);
  };

  const handleCreate = async (e?: FormEvent) => {
    e?.preventDefault();
    if (saving) return;
    setSubmitted(true);
    if (!form.title.trim() || !form.datetime) return;
    setSaving(true);
    try {
      await remindersApi.create({
        title: form.title.trim(),
        note: form.description.trim() || undefined,
        dueAt: form.datetime,
        tags: form.tags || undefined,
        assigneeId: form.assigneeId === "" ? null : form.assigneeId,
      });
      setForm(makeEmptyForm());
      setSubmitted(false);
      setOpen(false);
      await load();
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  };

  const setDone = async (id: number, done: boolean) => {
    try {
      await remindersApi.update(id, { done });
      await load();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm(tr("Delete this reminder?"))) return;
    try {
      await remindersApi.remove(id);
      await load();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  return (
    <Box sx={{ p: { xs: 2, md: 4 }, minHeight: "100%" }}>
      {/* HEADER */}
      <Typography variant="h5" component="h1" fontWeight={700} color="var(--ink)" mb={2.5}>
        Reminders
      </Typography>

      {/* FILTERS */}
      <Box display="flex" flexWrap="wrap" alignItems="center" gap={1.2} mb={activeChips.length ? 1.5 : 4}>
        {/* Status */}
        <Select
          displayEmpty
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as FilterStatus)}
          sx={filterSelectSx}
          inputProps={{ "aria-label": "Select status" }}
        >
          <MenuItem value="" sx={{ fontSize: 13.5, color: "var(--muted)" }}>
            Select status
          </MenuItem>
          <MenuItem value="active" sx={{ fontSize: 13.5 }}>
            Active
          </MenuItem>
          <MenuItem value="done" sx={{ fontSize: 13.5 }}>
            Done
          </MenuItem>
        </Select>

        {/* Assignee */}
        <Select
          displayEmpty
          value={filterAssignee}
          onChange={(e) => setFilterAssignee(e.target.value as number | "")}
          sx={filterSelectSx}
          inputProps={{ "aria-label": "Select assignee" }}
        >
          <MenuItem value="" sx={{ fontSize: 13.5, color: "var(--muted)" }}>
            Select assignee
          </MenuItem>
          {assignees.map((t) => (
            <MenuItem key={t.id} value={t.id} sx={{ fontSize: 13.5 }}>
              {t.name}
            </MenuItem>
          ))}
        </Select>

        {/* Tags */}
        <Select
          displayEmpty
          value={filterTags}
          onChange={(e) => setFilterTags(e.target.value)}
          sx={filterSelectSx}
          inputProps={{ "aria-label": "Select tags" }}
        >
          <MenuItem value="" sx={{ fontSize: 13.5, color: "var(--muted)" }}>
            Select tags
          </MenuItem>
          {allTags.map((tag) => (
            <MenuItem key={tag} value={tag} sx={{ fontSize: 13.5 }}>
              {tag}
            </MenuItem>
          ))}
        </Select>

        {/* Date from */}
        <DateFilterButton
          label="Select date (from)"
          value={filterDateFrom}
          onChange={setFilterDateFrom}
        />

        {/* Date to */}
        <DateFilterButton
          label="Select date (to)"
          value={filterDateTo}
          onChange={setFilterDateTo}
        />

        <Button
          variant="contained"
          startIcon={<MdAdd />}
          onClick={() => setOpen(true)}
          sx={{
            ml: { xs: 0, sm: "auto" },
            width: { xs: "100%", sm: "auto" },
            borderRadius: "6px",
            textTransform: "none",
            fontWeight: 500,
            px: 2.5,
          }}
        >
          Add
        </Button>
      </Box>

      {/* FILTER CHIPS */}
      {activeChips.length > 0 && (
        <Box display="flex" flexWrap="wrap" gap={0.8} mb={3}>
          {activeChips.map((chip) => (
            <Chip
              key={chip.key}
              label={chip.label}
              onDelete={chip.clear}
              deleteIcon={<MdClose />}
              size="small"
              sx={{
                bgcolor: "var(--surface)",
                border: "1px solid var(--border)",
                borderRadius: "6px",
                fontSize: 12.5,
                "& .MuiChip-deleteIcon": { fontSize: 15 },
              }}
            />
          ))}
          <Chip
            label="Clear all"
            onClick={() => {
              setFilterStatus("");
              setFilterAssignee("");
              setFilterTags("");
              setFilterDateFrom("");
              setFilterDateTo("");
            }}
            size="small"
            sx={{
              bgcolor: "rgba(229, 72, 77, 0.12)",
              color: "#e5484d",
              border: "1px solid rgba(229, 72, 77, 0.3)",
              borderRadius: "6px",
              fontSize: 12.5,
              cursor: "pointer",
              "&:hover": { bgcolor: "rgba(229, 72, 77, 0.2)" },
            }}
          />
        </Box>
      )}

      {loadError && (
        <Alert
          severity="error"
          sx={{ mb: 2.5, borderRadius: 3 }}
          action={<Button color="inherit" size="small" onClick={() => { setLoading(true); load(); }}>Retry</Button>}
        >
          {loadError}
        </Alert>
      )}

      {/* COLUMNS */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(3, minmax(0, 1fr))" },
          gap: { xs: 3, md: 3 },
        }}
      >
        <Column label="Overdue" color="#e5484d" items={overdue} loading={loading} onDone={(id) => setDone(id, true)} onReopen={(id) => setDone(id, false)} onDelete={handleDelete} />
        <Column label="Today" color="var(--primary)" items={today} loading={loading} onDone={(id) => setDone(id, true)} onReopen={(id) => setDone(id, false)} onDelete={handleDelete} />
        <Column label="Future" color="var(--muted)" items={future} loading={loading} onDone={(id) => setDone(id, true)} onReopen={(id) => setDone(id, false)} onDelete={handleDelete} />
      </Box>

      {/* CREATE MODAL */}
      <Dialog
        open={open}
        onClose={closeDialog}
        fullWidth
        maxWidth="xs"
        PaperProps={{ sx: { borderRadius: "10px", m: { xs: 1.5, sm: 4 }, width: { xs: "calc(100% - 24px)", sm: "100%" } } }}
      >
        <Box component="form" onSubmit={handleCreate} noValidate>
          <DialogTitle sx={{ fontSize: 19, fontWeight: 600, color: "var(--ink)", pb: 1, pr: 7 }}>
            Create reminder
            <IconButton
              onClick={closeDialog}
              aria-label="Close"
              sx={{ position: "absolute", right: 12, top: 12, color: "var(--muted)" }}
            >
              <MdClose />
            </IconButton>
          </DialogTitle>

          <DialogContent sx={{ pt: "8px !important" }}>
            <InputLabel htmlFor="reminder-title" sx={{ fontSize: 13.5, fontWeight: 600, color: "var(--text)", mb: 0.6 }}>
              <span style={{ color: "#e5484d" }}>*</span>Title
            </InputLabel>
            <TextField
              id="reminder-title"
              fullWidth
              autoFocus
              placeholder="Enter title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              size="small"
              error={!!titleError}
              helperText={titleError}
              sx={{ mb: 2 }}
            />

            <InputLabel htmlFor="reminder-description" sx={{ fontSize: 13.5, fontWeight: 600, color: "var(--text)", mb: 0.6 }}>
              Description
            </InputLabel>
            <TextField
              id="reminder-description"
              fullWidth
              multiline
              minRows={3}
              placeholder="Enter description"
              inputProps={{ maxLength: 255 }}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              size="small"
              sx={{ mb: 0.5 }}
            />
            <Typography fontSize={12} color="text.secondary" textAlign="right" mb={2}>
              {form.description.length}/255
            </Typography>

            <InputLabel sx={{ fontSize: 13.5, fontWeight: 600, color: "var(--text)", mb: 0.6 }}>
              Tags
            </InputLabel>
            <FormControl fullWidth size="small" sx={{ mb: 2 }}>
              <Select
                displayEmpty
                value={form.tags}
                onChange={(e) => setForm({ ...form, tags: e.target.value })}
                inputProps={{ "aria-label": "Tags" }}
              >
                <MenuItem value="">Select tags</MenuItem>
                {tagOptions.map((tag) => (
                  <MenuItem key={tag} value={tag}>{tag}</MenuItem>
                ))}
              </Select>
            </FormControl>

            <Typography fontSize={13.5} fontWeight={600} color="var(--text)" mb={1}>
              Details
            </Typography>

            <Box display="flex" alignItems="flex-start" gap={1.2} mb={1.5}>
              <Box sx={{ mt: "10px", display: "flex" }}><MdAccessTime size={18} color="var(--muted)" /></Box>
              <TextField
                fullWidth
                required
                type="datetime-local"
                value={form.datetime}
                onChange={(e) => setForm({ ...form, datetime: e.target.value })}
                size="small"
                error={!!dateError}
                helperText={dateError}
                inputProps={{ "aria-label": "Due date" }}
                sx={{ bgcolor: "var(--surface-2)", borderRadius: 1 }}
              />
            </Box>

            <Box display="flex" alignItems="center" gap={1.2}>
              <MdGroup size={18} color="var(--muted)" />
              <FormControl fullWidth size="small">
                <Select
                  displayEmpty
                  value={form.assigneeId}
                  onChange={(e) =>
                    setForm({ ...form, assigneeId: e.target.value as number | "" })
                  }
                  sx={{ bgcolor: "var(--surface-2)" }}
                  inputProps={{ "aria-label": "Select assignee" }}
                >
                  <MenuItem value="">Select assignee</MenuItem>
                  {assignees.map((t) => (
                    <MenuItem key={t.id} value={t.id}>
                      {t.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Box>
          </DialogContent>

          <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
            <Button
              onClick={() => { setForm(makeEmptyForm()); setSubmitted(false); }}
              disabled={saving}
              sx={{
                border: "1.5px solid var(--border)",
                color: "var(--text)",
                borderRadius: "6px",
                textTransform: "none",
                px: 2.5,
                "&:hover": { bgcolor: "var(--surface-2)" },
              }}
            >
              Reset
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={saving}
              sx={{ borderRadius: "6px", textTransform: "none", px: 3 }}
            >
              Create
            </Button>
          </DialogActions>
        </Box>
      </Dialog>
    </Box>
  );
};
