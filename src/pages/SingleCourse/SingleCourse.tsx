import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Paper,
  Stack, Tab, Tabs, TextField, Tooltip, Typography,
} from "@mui/material";
import { MdEdit, MdDeleteOutline, MdArrowBack, MdClose } from "react-icons/md";
import { catalogApi, toCourse } from "../../api";
import { useData } from "../../Context/DataContext";
import { PAGE_PX, usePermissions } from "../Students/shared";
import { ConfirmDialog, EmptyState } from "../Students/SharedUi";

const fmt = (n: number) =>
  n.toLocaleString("ru-RU") + " UZS";

interface CourseFormState {
  name: string;
  code: string;
  price: string;
  color: string;
  lessonMinutes: string;
  courseDuration: string;
  description: string;
}

type CourseFormErrors = Partial<Record<"name" | "price" | "lessonMinutes" | "courseDuration", string>>;

/* ── Kursni tahrirlash ── */
const EditCourseDialog = ({
  open, onClose, course,
}: {
  open: boolean;
  onClose: () => void;
  course: { id: number; name: string; codeCourse: string; price: number; color: string; lessonDuration: string; courseDuration: number; description: string };
}) => {
  const { courses, mutate } = useData();
  const [form, setForm] = useState<CourseFormState>({
    name: "", code: "", price: "0", color: "#4f7cff", lessonMinutes: "90", courseDuration: "6", description: "",
  });
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm({
      name: course.name,
      code: course.codeCourse,
      price: String(course.price),
      color: /^#[0-9a-fA-F]{6}$/.test(course.color) ? course.color : "#4f7cff",
      lessonMinutes: String(parseInt(course.lessonDuration, 10) || 90),
      courseDuration: String(course.courseDuration),
      description: course.description,
    });
    setSubmitted(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const errors: CourseFormErrors = {};
  const nm = form.name.trim();
  if (!nm) errors.name = "Required field";
  else if (courses.some((c) => c.id !== course.id && c.name.toLowerCase() === nm.toLowerCase())) errors.name = "Bunday nomli kurs allaqachon mavjud";
  if (form.price.trim() === "" || !(Number(form.price) >= 0)) errors.price = "Enter a valid price";
  if (!(Number(form.lessonMinutes) > 0)) errors.lessonMinutes = "Enter a valid number";
  if (!(Number(form.courseDuration) > 0)) errors.courseDuration = "Enter a valid number";
  const err = (k: keyof CourseFormErrors) => (submitted ? errors[k] : undefined);

  const set = <K extends keyof CourseFormState>(k: K, v: CourseFormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    if (saving) return;
    setSubmitted(true);
    if (Object.keys(errors).length > 0) return;
    setSaving(true);
    try {
      const ok = await mutate(
        () => catalogApi.updateCourse(course.id, {
          name: nm,
          code: form.code.trim() || null,
          price: Number(form.price),
          color: form.color,
          lessonDuration: `${Math.round(Number(form.lessonMinutes))} minutes`,
          courseDuration: Number(form.courseDuration),
          description: form.description.trim(),
        }),
        "Kurs yangilandi",
      );
      if (ok) onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="sm" PaperProps={{ sx: { borderRadius: 3, m: { xs: 2, sm: 4 } } }}>
      <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
        <Typography component="span" fontSize={17} fontWeight={700}>Edit course</Typography>
        <IconButton size="small" onClick={onClose} aria-label="Close" sx={{ color: "var(--muted)" }}><MdClose size={20} /></IconButton>
      </DialogTitle>
      <DialogContent>
        <Stack component="form" noValidate gap={2} sx={{ pt: 1 }} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <TextField label="Name" size="small" fullWidth value={form.name} onChange={(e) => set("name", e.target.value)} error={Boolean(err("name"))} helperText={err("name")} />
          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } }}>
            <TextField label="Code" size="small" fullWidth value={form.code} onChange={(e) => set("code", e.target.value)} />
            <TextField
              label="Price (UZS)" type="number" size="small" fullWidth value={form.price} onChange={(e) => set("price", e.target.value)}
              error={Boolean(err("price"))} helperText={err("price")} inputProps={{ min: 0, step: "any" }}
            />
            <TextField
              label="Lesson duration (minutes)" type="number" size="small" fullWidth value={form.lessonMinutes}
              onChange={(e) => set("lessonMinutes", e.target.value)} error={Boolean(err("lessonMinutes"))} helperText={err("lessonMinutes")}
              inputProps={{ min: 1 }}
            />
            <TextField
              label="Course duration (months)" type="number" size="small" fullWidth value={form.courseDuration}
              onChange={(e) => set("courseDuration", e.target.value)} error={Boolean(err("courseDuration"))} helperText={err("courseDuration")}
              inputProps={{ min: 1 }}
            />
          </Box>
          <Stack direction="row" alignItems="center" gap={1.5}>
            <Typography fontSize={13} color="var(--text)">Color</Typography>
            <input
              type="color" value={form.color} onChange={(e) => set("color", e.target.value)} aria-label="Color"
              style={{ width: 44, height: 32, border: "1px solid var(--border)", borderRadius: 6, background: "var(--surface)", padding: 2, cursor: "pointer" }}
            />
          </Stack>
          <TextField label="Description" size="small" fullWidth multiline minRows={3} value={form.description} onChange={(e) => set("description", e.target.value)} />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} disabled={saving} sx={{ color: "var(--muted)" }}>Cancel</Button>
        <Button variant="contained" onClick={() => void submit()} disabled={saving} sx={{ borderRadius: 2, px: 3 }}>
          {saving ? "Saving..." : "Save"}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export const SingleCourse = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const perms = usePermissions();
  const [tab, setTab] = useState(0);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const { courses, loading, loadError, refresh, mutate } = useData();
  const apiCourse = courses.find((c) => c.id === Number(id));
  const course = apiCourse ? toCourse(apiCourse) : undefined;

  if (!course && loading) return <Box sx={{ p: 4, display: "grid", placeItems: "center" }}><CircularProgress size={28} /></Box>;

  if (!course) {
    return (
      <Box sx={{ p: PAGE_PX }}>
        <Typography>{loadError ?? "Course not found."}</Typography>
        {loadError && <Button size="small" variant="outlined" sx={{ mt: 1.5 }} onClick={() => void refresh()}>Retry</Button>}
        <Typography
          sx={{ color: "var(--primary)", cursor: "pointer", mt: 1 }}
          onClick={() => navigate("/settings/office/courses")}
        >
          ← Back to Courses
        </Typography>
      </Box>
    );
  }

  const handleDelete = async () => {
    setDeleting(true);
    try {
      if (await mutate(() => catalogApi.removeCourse(course.id), "Kurs o'chirildi")) navigate("/settings/office/courses");
    } finally {
      setDeleting(false);
    }
  };

  const roundBtnSx = {
    width: 34, height: 34, border: "1.5px solid rgba(255,255,255,0.8)", color: "#fff", bgcolor: "rgba(255,255,255,0.15)",
    "&:hover": { bgcolor: "rgba(255,255,255,0.3)" },
  } as const;

  return (
    <Box sx={{ p: PAGE_PX, bgcolor: "transparent", minHeight: "100%" }}>
      {/* Back + Title */}
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2 }}>
        <IconButton size="small" aria-label="Back" onClick={() => navigate("/settings/office/courses")}>
          <MdArrowBack size={20} />
        </IconButton>
        <Typography variant="h5" fontWeight={400} sx={{ fontSize: { xs: 20, sm: 24 }, wordBreak: "break-word" }}>
          {course.name}
        </Typography>
      </Box>

      <Box sx={{ display: "grid", gap: 3, alignItems: "start", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "280px minmax(0, 1fr)" } }}>
        {/* Left: Course card info */}
        <Paper elevation={1} sx={{ borderRadius: 2, overflow: "hidden" }}>
          {/* Banner */}
          <Box
            sx={{
              bgcolor: course.color,
              height: { xs: 150, md: 220 },
              position: "relative",
              overflow: "hidden",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {/* Edit / Delete icons */}
            {(perms.canManage || perms.canDelete) && (
              <Box sx={{ position: "absolute", top: 12, right: 12, display: "flex", gap: 1, zIndex: 2 }}>
                {perms.canManage && (
                  <Tooltip title="Edit">
                    <IconButton aria-label="Edit" onClick={() => setEditOpen(true)} sx={roundBtnSx}><MdEdit size={16} /></IconButton>
                  </Tooltip>
                )}
                {perms.canDelete && (
                  <Tooltip title="Delete">
                    <IconButton aria-label="Delete" onClick={() => setDeleteOpen(true)} sx={roundBtnSx}><MdDeleteOutline size={16} /></IconButton>
                  </Tooltip>
                )}
              </Box>
            )}

            <Typography
              fontWeight={700}
              fontSize={20}
              color="#fff"
              textAlign="center"
              sx={{ position: "relative", zIndex: 1, px: 2, textShadow: "0 1px 4px rgba(0,0,0,0.2)", wordBreak: "break-word" }}
            >
              {course.name}
            </Typography>
          </Box>

          {/* Info fields */}
          <Box sx={{ p: 2.5 }}>
            <InfoRow label="Description" value={course.description || "—"} />
            <InfoRow label="Price" value={fmt(course.price)} />
            <InfoRow label="Students" value={String(course.students)} />
            <InfoRow label="Lesson duration" value={course.lessonDuration} />
          </Box>
        </Paper>

        {/* Right: Tabs + Groups */}
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ borderBottom: "1px solid var(--border)", mb: 2 }}>
            <Tabs
              value={tab}
              onChange={(_, v) => setTab(v)}
              variant="scrollable"
              scrollButtons="auto"
              allowScrollButtonsMobile
              sx={{
                "& .MuiTab-root": { textTransform: "none", fontSize: 14, fontWeight: 400, color: "var(--text)", minWidth: "auto", mr: 3, px: 0 },
                "& .Mui-selected": { color: "var(--primary)", fontWeight: 600 },
                "& .MuiTabs-indicator": { bgcolor: "var(--primary)" },
              }}
            >
              <Tab label="Groups" />
              <Tab label="Subcourses" />
              <Tab label="Online lessons and materials" />
              <Tab label="Materials" />
            </Tabs>
          </Box>

          {/* Groups tab */}
          {tab === 0 && (
            course.groups.length === 0 ? (
              <EmptyState title="No groups yet." />
            ) : (
              <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "repeat(2, minmax(0, 1fr))" } }}>
                {course.groups.map((group) => (
                  <GroupCard key={group.id} group={group} onOpen={() => navigate(`/groups/${group.id}`)} />
                ))}
              </Box>
            )
          )}

          {tab === 1 && (
            <Typography fontSize={13} color="var(--muted)">No subcourses available.</Typography>
          )}
          {tab === 2 && (
            <Typography fontSize={13} color="var(--muted)">No online lessons and materials available.</Typography>
          )}
          {tab === 3 && (
            <Typography fontSize={13} color="var(--muted)">No materials available.</Typography>
          )}
        </Box>
      </Box>

      {perms.canManage && (
        <EditCourseDialog open={editOpen} onClose={() => setEditOpen(false)} course={course} />
      )}

      <ConfirmDialog
        open={deleteOpen}
        title="Delete course"
        busy={deleting}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => void handleDelete()}
      >
        <Box component="strong" sx={{ display: "block", color: "var(--ink)", mb: 0.5 }}>{course.name}</Box>
        {course.groups.length > 0 ? (
          <Alert severity="warning" sx={{ borderRadius: 2, mt: 1 }}>
            Bu kursga guruhlar bog'langan. Avval guruhlarni o'chiring.
          </Alert>
        ) : (
          "Bu kursni o'chirmoqchimisiz?"
        )}
      </ConfirmDialog>
    </Box>
  );
};

const InfoRow = ({ label, value }: { label: string; value: string }) => (
  <Box sx={{ mb: 1.5 }}>
    <Typography fontSize={12} color="var(--muted)" mb={0.2}>{label}</Typography>
    <Typography fontSize={14} fontWeight={500} sx={{ wordBreak: "break-word" }}>{value}</Typography>
  </Box>
);

const GroupCard = ({
  group, onOpen,
}: {
  group: { id: number; tag: string; teacher: string; startDate: string; endDate: string; schedule: string; time: string };
  onOpen: () => void;
}) => (
  <Paper
    variant="outlined"
    role="button"
    tabIndex={0}
    onClick={onOpen}
    onKeyDown={(e) => { if (e.key === "Enter") onOpen(); }}
    sx={{
      p: 2,
      borderRadius: 2,
      cursor: "pointer",
      transition: "box-shadow 0.15s, border-color 0.15s",
      "&:hover, &:focus-visible": { boxShadow: 2, borderColor: "var(--primary)", outline: "none" },
    }}
  >
    <Box sx={{ display: "flex", alignItems: "flex-start", gap: 2, justifyContent: "space-between", flexWrap: "wrap" }}>
      <Box sx={{ minWidth: 0 }}>
        <Chip
          label={group.tag}
          size="small"
          sx={{ fontSize: 11, height: 22, mb: 0.8, bgcolor: "var(--surface-2)", color: "var(--text)", fontWeight: 500 }}
        />
        <Typography fontSize={14} fontWeight={500}>{group.teacher}</Typography>
      </Box>
      <Box sx={{ textAlign: "right", flexShrink: 0 }}>
        <Typography fontSize={12} color="var(--muted)">
          {group.startDate} —<br />{group.endDate}
        </Typography>
      </Box>
      <Box sx={{ textAlign: "right", flexShrink: 0 }}>
        <Typography fontSize={12} color="var(--muted)">{group.schedule}</Typography>
        <Typography fontSize={13} fontWeight={500}>{group.time}</Typography>
      </Box>
    </Box>
  </Paper>
);
