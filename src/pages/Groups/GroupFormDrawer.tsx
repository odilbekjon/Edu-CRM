// Guruh qo'shish / tahrirlash formasi (Groups va SingleGroup sahifalari ishlatadi)
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Box, Button, Chip, Drawer, IconButton, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { IoClose } from "react-icons/io5";

import type { Group } from "../../types/crm";
import { useData } from "../../Context/DataContext";
import { GROUP_TAGS, STATUS_LABEL, type StatusType } from "./constants";

interface GroupFormState {
  name: string;
  course: string;
  teacherId: number;
  days: string;
  lessonStartTime: string;
  room: string;
  branch: string;
  price: string;
  startDate: string;
  endDate: string;
  tags: string[];
  status: StatusType;
  badge: string;
  badgeColor: Group["badgeColor"];
}

type FormErrors = Partial<Record<"name" | "course" | "teacherId" | "startDate" | "endDate" | "lessonStartTime" | "price", string>>;

const EMPTY_FORM: GroupFormState = {
  name: "", course: "", teacherId: 0, days: "Odd days", lessonStartTime: "09:00", room: "", branch: "",
  price: "0", startDate: "", endDate: "", tags: [], status: "Active", badge: "", badgeColor: "blue",
};

const inputSx = {
  "& .MuiOutlinedInput-root": {
    borderRadius: "8px",
    fontSize: 13,
    bgcolor: "var(--surface)",
    "& fieldset": { borderColor: "var(--border)" },
    "&:hover fieldset": { borderColor: "var(--border-strong)" },
    "&.Mui-focused fieldset": { borderColor: "var(--primary)" },
  },
};

const validate = (f: GroupFormState): FormErrors => {
  const e: FormErrors = {};
  if (!f.name.trim()) e.name = "Required field";
  if (!f.course) e.course = "Required field";
  if (!f.teacherId) e.teacherId = "Required field";
  if (!f.lessonStartTime) e.lessonStartTime = "Required field";
  if (!f.startDate) e.startDate = "Required field";
  if (!f.endDate) e.endDate = "Required field";
  else if (f.startDate && f.endDate < f.startDate) e.endDate = "End date must be after the start date";
  if (f.price.trim() === "" || Number.isNaN(Number(f.price)) || Number(f.price) < 0) e.price = "Enter a valid price";
  return e;
};

const Field = ({ label, error, children }: { label: string; error?: string; children: ReactNode }) => (
  <Box mb={2.5}>
    <Typography fontSize={13} fontWeight={500} color="var(--text)" mb={0.8}>{label}</Typography>
    {children}
    {error && <Typography fontSize={12} color="error.main" mt={0.5}>{error}</Typography>}
  </Box>
);

const fromGroup = (g: Group): GroupFormState => ({
  name: g.name, course: g.course, teacherId: g.teacherId, days: g.days,
  lessonStartTime: g.lessonStartTime, room: g.room ?? "", branch: g.branch ?? "",
  price: String(g.price ?? 0), startDate: g.startDate, endDate: g.endDate,
  tags: g.tags ?? [], status: g.status ?? "Active", badge: g.badge, badgeColor: g.badgeColor,
});

export const GroupFormDrawer = ({
  open, onClose, group, defaultBranch,
}: {
  open: boolean;
  onClose: () => void;
  /** Tahrirlash uchun mavjud guruh; bo'lmasa — yangi guruh */
  group?: Group | null;
  /** Yangi guruh uchun standart filial nomi */
  defaultBranch?: string;
}) => {
  const { teachers, courses, rooms, branches, createGroup, updateGroup } = useData();
  const [form, setForm] = useState<GroupFormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  // Har safar ochilganda forma boshidan to'ldiriladi
  const latest = useRef({ group, defaultBranch });
  latest.current = { group, defaultBranch };
  useEffect(() => {
    if (!open) return;
    const { group: g, defaultBranch: b } = latest.current;
    setForm(g ? fromGroup(g) : { ...EMPTY_FORM, branch: b ?? "" });
    setErrors({});
    setSubmitted(false);
  }, [open]);

  const editing = Boolean(group);

  const setField = <K extends keyof GroupFormState>(key: K, value: GroupFormState[K]) => {
    const next = { ...form, [key]: value };
    setForm(next);
    if (submitted) setErrors(validate(next));
  };

  const toggleTag = (tag: string) =>
    setField("tags", form.tags.includes(tag) ? form.tags.filter((t) => t !== tag) : [...form.tags, tag]);

  const handleSave = async () => {
    if (saving) return;
    setSubmitted(true);
    const errs = validate(form);
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        badge: form.badge,
        badgeColor: form.badgeColor,
        startDate: form.startDate,
        endDate: form.endDate,
        days: form.days,
        lessonStartTime: form.lessonStartTime,
        price: Number(form.price) || 0,
        status: form.status,
        tags: form.tags,
        course: form.course,
        teacherId: form.teacherId,
        room: form.room,
        branch: form.branch,
      };
      const ok = group ? await updateGroup(group.id, payload) : await createGroup(payload);
      if (ok) onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={() => !saving && onClose()}
      PaperProps={{ sx: { width: "min(440px, 100vw)", bgcolor: "var(--surface-2)" } }}
    >
      <Stack
        direction="row" justifyContent="space-between" alignItems="center"
        sx={{ px: 3, py: 2.25, bgcolor: "var(--surface)", borderBottom: "1px solid var(--border)", flexShrink: 0 }}
      >
        <Typography fontWeight={700} fontSize={17} color="var(--ink)">
          {editing ? "Edit Group" : "Add New Group"}
        </Typography>
        <IconButton size="small" onClick={onClose} aria-label="Close" sx={{ color: "var(--muted)" }}>
          <IoClose size={20} />
        </IconButton>
      </Stack>

      <Box
        component="form"
        noValidate
        onSubmit={(e) => { e.preventDefault(); void handleSave(); }}
        sx={{ px: 3, py: 3, overflowY: "auto", flex: 1 }}
      >
        <Field label="Name" error={errors.name}>
          <TextField value={form.name} onChange={(e) => setField("name", e.target.value)} size="small" fullWidth error={Boolean(errors.name)} sx={inputSx} />
        </Field>

        <Field label="Select course" error={errors.course}>
          <TextField
            select value={form.course} onChange={(e) => setField("course", e.target.value)}
            size="small" fullWidth error={Boolean(errors.course)} sx={inputSx}
            helperText={courses.length === 0 ? "Create a course first in Settings → Office → Courses" : undefined}
          >
            {courses.map((c) => <MenuItem key={c.id} value={c.name} sx={{ fontSize: 13 }}>{c.name}</MenuItem>)}
          </TextField>
        </Field>

        <Field label="Select teacher" error={errors.teacherId}>
          <TextField
            select value={form.teacherId || ""} onChange={(e) => setField("teacherId", Number(e.target.value))}
            size="small" fullWidth error={Boolean(errors.teacherId)} sx={inputSx}
          >
            {teachers.map((t) => <MenuItem key={t.id} value={t.id} sx={{ fontSize: 13 }}>{t.fullName}</MenuItem>)}
          </TextField>
        </Field>

        <Field label="Days">
          <TextField select value={form.days} onChange={(e) => setField("days", e.target.value)} size="small" fullWidth sx={inputSx}>
            <MenuItem value="Odd days" sx={{ fontSize: 13 }}>Odd days</MenuItem>
            <MenuItem value="Even days" sx={{ fontSize: 13 }}>Even days</MenuItem>
            <MenuItem value="Every day" sx={{ fontSize: 13 }}>Every day</MenuItem>
            <MenuItem value="Other" sx={{ fontSize: 13 }}>Other</MenuItem>
          </TextField>
        </Field>

        <Field label="Select room">
          <TextField select value={form.room} onChange={(e) => setField("room", e.target.value)} size="small" fullWidth sx={inputSx}>
            <MenuItem value="" sx={{ fontSize: 13 }}><em>No room</em></MenuItem>
            {rooms.map((r) => <MenuItem key={r.id} value={r.name} sx={{ fontSize: 13 }}>{`${r.name} (${r.capacity})`}</MenuItem>)}
          </TextField>
        </Field>

        <Field label="Branch">
          <TextField select value={form.branch} onChange={(e) => setField("branch", e.target.value)} size="small" fullWidth sx={inputSx}>
            <MenuItem value="" sx={{ fontSize: 13 }}><em>No branch</em></MenuItem>
            {branches.map((b) => <MenuItem key={b.id} value={b.name} sx={{ fontSize: 13 }}>{b.name}</MenuItem>)}
          </TextField>
        </Field>

        <Field label="Monthly price (UZS)" error={errors.price}>
          <TextField
            type="number" value={form.price} onChange={(e) => setField("price", e.target.value)}
            size="small" fullWidth error={Boolean(errors.price)} inputProps={{ min: 0, step: "any" }} sx={inputSx}
          />
        </Field>

        <Field label="Lesson start time" error={errors.lessonStartTime}>
          <TextField
            type="time" value={form.lessonStartTime} onChange={(e) => setField("lessonStartTime", e.target.value)}
            size="small" fullWidth InputLabelProps={{ shrink: true }} error={Boolean(errors.lessonStartTime)} sx={inputSx}
          />
        </Field>

        <Field label="Group start date" error={errors.startDate}>
          <TextField
            type="date" value={form.startDate} onChange={(e) => setField("startDate", e.target.value)}
            size="small" fullWidth InputLabelProps={{ shrink: true }} error={Boolean(errors.startDate)} sx={inputSx}
          />
        </Field>

        <Field label="Group end date" error={errors.endDate}>
          <TextField
            type="date" value={form.endDate} onChange={(e) => setField("endDate", e.target.value)}
            size="small" fullWidth InputLabelProps={{ shrink: true }} error={Boolean(errors.endDate)}
            inputProps={{ min: form.startDate || undefined }} sx={inputSx}
          />
        </Field>

        <Field label="Tags">
          <Stack direction="row" flexWrap="wrap" gap={1}>
            {GROUP_TAGS.map((tag) => {
              const on = form.tags.includes(tag);
              return (
                <Chip
                  key={tag} label={tag} clickable size="small" onClick={() => toggleTag(tag)}
                  sx={{
                    fontSize: 12, height: 28, borderRadius: "6px",
                    bgcolor: on ? "var(--primary-tint)" : "var(--surface)",
                    color: on ? "var(--primary)" : "var(--text)",
                    border: "1px solid",
                    borderColor: on ? "var(--primary)" : "var(--border)",
                    "&:hover": { bgcolor: on ? "var(--primary-tint)" : "var(--surface-2)", borderColor: on ? "var(--primary)" : "var(--border-strong)" },
                  }}
                />
              );
            })}
          </Stack>
        </Field>

        <Field label="Status">
          <TextField select value={form.status} onChange={(e) => setField("status", e.target.value as StatusType)} size="small" fullWidth sx={inputSx}>
            {(Object.keys(STATUS_LABEL) as StatusType[]).map((s) => (
              <MenuItem key={s} value={s} sx={{ fontSize: 13 }}>{STATUS_LABEL[s]}</MenuItem>
            ))}
          </TextField>
        </Field>
      </Box>

      <Stack
        direction="row" gap={1.5}
        sx={{ px: 3, py: 2, bgcolor: "var(--surface)", borderTop: "1px solid var(--border)", flexShrink: 0 }}
      >
        <Button
          variant="contained" onClick={() => void handleSave()} disabled={saving}
          sx={{ borderRadius: "10px", px: 4, py: 1.1, fontWeight: 600, fontSize: 14, textTransform: "none" }}
        >
          {saving ? "Saving..." : "Submit"}
        </Button>
        <Button onClick={onClose} disabled={saving} sx={{ color: "var(--muted)", textTransform: "none" }}>Cancel</Button>
      </Stack>
    </Drawer>
  );
};
