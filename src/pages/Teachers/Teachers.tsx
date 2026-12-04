// src/pages/Teachers/Teachers.tsx

import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Drawer,
  FormControlLabel,
  FormHelperText,
  IconButton,
  InputAdornment,
  Menu,
  MenuItem,
  Radio,
  RadioGroup,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { IoSearchOutline } from "react-icons/io5";
import { GoPlus } from "react-icons/go";
import { BsThreeDotsVertical } from "react-icons/bs";
import { MdClose, MdDownload } from "react-icons/md";
import { phoneDigits } from "../../api";
import { useAuth } from "../../Context/AuthContext";
import { useBranch } from "../../Context/BranchContext";
import { useData } from "../../Context/DataContext";
import type { Teacher } from "../../types/crm";

interface TeacherFormState {
  fullName: string;
  phone: string;
  telegram: string;
  percent: string;
  dob: string;
  gender: string;
  branch: string;
  password: string;
}

const EMPTY_FORM: TeacherFormState = {
  fullName: "",
  phone: "",
  telegram: "",
  percent: "",
  dob: "",
  gender: "",
  branch: "",
  password: "",
};

type FormErrors = Partial<Record<keyof TeacherFormState, string>>;

/* shared input style (dark/light uchun faqat CSS o'zgaruvchilar) */
const inputSx = {
  "& .MuiOutlinedInput-root": {
    borderRadius: "10px",
    bgcolor: "var(--surface-2)",
    "& fieldset": { borderColor: "var(--border)" },
    "&:hover fieldset": { borderColor: "var(--border-strong)" },
    "&.Mui-focused fieldset": { borderColor: "var(--primary)" },
  },
  "& .MuiInputBase-input": { fontSize: 14 },
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

const Field = ({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) => (
  <Box>
    <Typography fontSize={13} fontWeight={500} color="var(--text)" mb={0.8}>
      {label}
    </Typography>
    {children}
    {error && <FormHelperText error sx={{ mx: 0 }}>{error}</FormHelperText>}
  </Box>
);

export const Teachers = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { teachers, branchLabel } = useBranch();
  const { branches, createTeacher, updateTeacher, deleteTeacher, loading, loadError, refresh } = useData();

  // Mock/real API bilan bir xil ruxsatlar: qo'shish/tahrirlash — ceo, admin, manager; o'chirish — ceo, admin
  const role = user?.role;
  const canManage = role === "ceo" || role === "admin" || role === "manager";
  const canDelete = role === "ceo" || role === "admin";

  const [search, setSearch] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Teacher | null>(null);
  const [form, setForm] = useState<TeacherFormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);
  const [menu, setMenu] = useState<{ anchor: HTMLElement; teacher: Teacher } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Teacher | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return teachers;
    const digits = q.replace(/\D/g, "");
    return teachers.filter(
      (t) => t.fullName.toLowerCase().includes(q) || (digits.length > 0 && phoneDigits(t.phone).includes(digits)),
    );
  }, [teachers, search]);

  /* ── drawer ── */
  const setField = (name: keyof TeacherFormState, value: string) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setDrawerOpen(true);
  };

  const openEdit = (t: Teacher) => {
    setEditing(t);
    setForm({
      fullName: t.fullName,
      phone: t.phone,
      telegram: t.telegram ?? "",
      percent: t.percent ?? "",
      dob: t.dob ?? "",
      gender: t.gender ?? "",
      branch: t.branch ?? "",
      password: "",
    });
    setErrors({});
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    if (!saving) setDrawerOpen(false);
  };

  const validate = () => {
    const e: FormErrors = {};
    if (form.fullName.trim().length < 2) e.fullName = "Name must be at least 2 characters";
    if (phoneDigits(form.phone).length !== 9) e.phone = "Phone number must have 9 digits";
    if (form.percent !== "") {
      const n = Number(form.percent);
      if (!Number.isFinite(n) || n < 0 || n > 100) e.percent = "Percent must be between 0 and 100";
    }
    if (form.password && form.password.length < 4) e.password = "Password must be at least 4 characters";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    if (saving || !validate()) return;
    setSaving(true);
    const payload = {
      fullName: form.fullName,
      phone: form.phone,
      telegram: form.telegram,
      percent: form.percent,
      dob: form.dob,
      gender: form.gender,
      branch: form.branch,
      password: form.password,
    };
    const ok = editing ? await updateTeacher(editing.id, payload) : await createTeacher(payload);
    setSaving(false);
    if (!ok) return; // xato toast bilan ko'rsatilgan — forma ochiq qoladi
    setDrawerOpen(false);
    setEditing(null);
    setForm(EMPTY_FORM);
  };

  /* ── delete ── */
  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    const ok = await deleteTeacher(deleteTarget.id);
    setDeleting(false);
    if (ok) setDeleteTarget(null);
  };

  /* ════════════════════════════════════════════════════════ */
  return (
    <div className="mx-auto w-full max-w-[1400px] p-4 sm:p-5">
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="m-0 text-[22px] font-medium text-ink">Teachers</h1>
          <span className="text-sm text-muted">
            <span>{branchLabel}</span> <span>—</span> <span>{`${filtered.length} teachers`}</span>
          </span>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="contained"
              startIcon={<GoPlus />}
              onClick={openAdd}
              sx={{ borderRadius: "20px", bgcolor: "var(--primary)", boxShadow: "none", textTransform: "none", fontWeight: 500, px: 3, "&:hover": { bgcolor: "var(--primary-dark)", boxShadow: "none" } }}
            >
              Add new
            </Button>
            <Tooltip title="Coming soon" arrow>
              <span>
                <Button
                  variant="outlined"
                  disabled
                  startIcon={<MdDownload />}
                  sx={{ borderRadius: "20px", textTransform: "none", color: "var(--text)", borderColor: "var(--border-strong)" }}
                >
                  Import
                </Button>
              </span>
            </Tooltip>
          </div>
        )}
      </div>

      {/* Info */}
      {role === "ceo" && (
        <div className="mb-5 flex items-start gap-3 rounded-lg border border-line bg-surface px-3.5 py-2.5">
          <div
            className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full text-[13px] text-white"
            style={{ background: "var(--primary)" }}
            aria-hidden
          >
            ✓
          </div>
          <div>
            <div className="text-[13px] font-semibold text-ink">Attention!</div>
            <div className="text-xs text-muted">CEO profiles can link teachers to other branches.</div>
          </div>
        </div>
      )}

      {/* Search */}
      <div className="mb-4 w-full sm:max-w-[360px]">
        <TextField
          fullWidth
          size="small"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search Teacher"
          sx={inputSx}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <IoSearchOutline size={18} color="var(--muted)" />
              </InputAdornment>
            ),
            endAdornment: search ? (
              <InputAdornment position="end">
                <IconButton size="small" aria-label="Clear" onClick={() => setSearch("")}>
                  <MdClose size={16} />
                </IconButton>
              </InputAdornment>
            ) : undefined,
          }}
        />
      </div>

      {/* List */}
      {loadError && teachers.length === 0 ? (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => void refresh()}>
              Retry
            </Button>
          }
        >
          {loadError}
        </Alert>
      ) : loading && teachers.length === 0 ? (
        <div className="grid place-items-center py-16">
          <CircularProgress size={28} />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface py-12 text-center text-sm text-muted">No data available</div>
      ) : (
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-line bg-surface p-3 lg:grid-cols-2">
          {filtered.map((t, index) => (
            <div
              key={t.id}
              role="link"
              tabIndex={0}
              onClick={() => navigate(`/teachers/${t.id}`)}
              onKeyDown={(e) => {
                if (e.key === "Enter") navigate(`/teachers/${t.id}`);
              }}
              className="flex cursor-pointer items-center gap-3 rounded-[10px] border border-line px-3 py-3 outline-none transition-colors hover:bg-surface2 focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
            >
              <span className="w-6 shrink-0 text-sm text-muted">{index + 1}</span>
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
                style={{ background: "var(--primary-tint)", color: "var(--primary)" }}
                aria-hidden
              >
                {initials(t.fullName)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-ink">{t.fullName}</div>
                <a
                  href={`tel:+998${phoneDigits(t.phone)}`}
                  onClick={(e) => e.stopPropagation()}
                  className="text-[13px] no-underline"
                  style={{ color: "var(--primary)" }}
                >
                  {t.phone}
                </a>
              </div>
              <span className="shrink-0 whitespace-nowrap text-[13px] text-muted">{`${t.groups.length} groups`}</span>
              {canManage && (
                <IconButton
                  size="small"
                  aria-label="Actions"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenu({ anchor: e.currentTarget, teacher: t });
                  }}
                  sx={{ color: "var(--muted)" }}
                >
                  <BsThreeDotsVertical size={16} />
                </IconButton>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Actions menu (bitta menu hamma qatorlar uchun) */}
      <Menu
        anchorEl={menu?.anchor ?? null}
        open={!!menu}
        onClose={() => setMenu(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        <MenuItem
          onClick={() => {
            const t = menu?.teacher;
            setMenu(null);
            if (t) openEdit(t);
          }}
        >
          Edit
        </MenuItem>
        {canDelete && (
          <MenuItem
            onClick={() => {
              const t = menu?.teacher ?? null;
              setMenu(null);
              setDeleteTarget(t);
            }}
            sx={{ color: "error.main" }}
          >
            Delete
          </MenuItem>
        )}
      </Menu>

      {/* ══════════ DRAWER ══════════ */}
      <Drawer
        anchor="right"
        open={drawerOpen}
        onClose={closeDrawer}
        PaperProps={{ sx: { width: "min(460px, 100vw)", display: "flex", flexDirection: "column", bgcolor: "var(--surface)" } }}
      >
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 3, py: 2.5, borderBottom: "1px solid var(--border)" }}>
          <Typography fontWeight={700} fontSize={17} color="var(--ink)">
            {editing ? "Edit Teacher" : "Add New Teacher"}
          </Typography>
          <IconButton onClick={closeDrawer} size="small" aria-label="Close" sx={{ color: "var(--muted)" }}>
            <MdClose size={20} />
          </IconButton>
        </Box>

        <Box
          component="form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void handleSubmit();
          }}
          sx={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}
        >
          <Box sx={{ flex: 1, overflowY: "auto", px: 3, py: 3, display: "flex", flexDirection: "column", gap: 2.5 }}>
            <Field label="Phone" error={errors.phone}>
              <TextField
                value={form.phone}
                onChange={(e) => setField("phone", e.target.value)}
                fullWidth
                size="small"
                placeholder="XX XXX XX XX"
                error={!!errors.phone}
                inputProps={{ inputMode: "tel", autoComplete: "off" }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <Box sx={{ borderRight: "1px solid var(--border)", pr: 1.2, mr: 0.5, fontSize: 13, color: "var(--text)", fontWeight: 500, whiteSpace: "nowrap" }}>
                        🇺🇿 +998
                      </Box>
                    </InputAdornment>
                  ),
                }}
                sx={inputSx}
              />
            </Field>

            <Field label="Name" error={errors.fullName}>
              <TextField
                value={form.fullName}
                onChange={(e) => setField("fullName", e.target.value)}
                fullWidth
                size="small"
                placeholder="Full name"
                error={!!errors.fullName}
                sx={inputSx}
              />
            </Field>

            <Field label="Branch">
              <TextField
                select
                value={form.branch}
                onChange={(e) => setField("branch", e.target.value)}
                fullWidth
                size="small"
                sx={inputSx}
                SelectProps={{ displayEmpty: true }}
              >
                <MenuItem value="">
                  <em>Select branch</em>
                </MenuItem>
                {branches.map((b) => (
                  <MenuItem key={b.id} value={b.name}>
                    {b.name}
                  </MenuItem>
                ))}
              </TextField>
            </Field>

            <Field label="Date of birth">
              <TextField
                type="date"
                value={form.dob}
                onChange={(e) => setField("dob", e.target.value)}
                fullWidth
                size="small"
                InputLabelProps={{ shrink: true }}
                sx={inputSx}
              />
            </Field>

            <Field label="Gender">
              <RadioGroup row value={form.gender} onChange={(e) => setField("gender", e.target.value)}>
                {["Male", "Female"].map((g) => (
                  <FormControlLabel
                    key={g}
                    value={g}
                    control={<Radio size="small" sx={{ color: "var(--muted)", "&.Mui-checked": { color: "var(--primary)" } }} />}
                    label={<Typography fontSize={14}>{g}</Typography>}
                  />
                ))}
              </RadioGroup>
            </Field>

            <Field label="Telegram">
              <TextField
                value={form.telegram}
                onChange={(e) => setField("telegram", e.target.value)}
                fullWidth
                size="small"
                placeholder="@username"
                sx={inputSx}
              />
            </Field>

            <Field label="Salary percent (%)" error={errors.percent}>
              <TextField
                value={form.percent}
                onChange={(e) => setField("percent", e.target.value)}
                fullWidth
                size="small"
                placeholder="0 – 100"
                error={!!errors.percent}
                inputProps={{ inputMode: "decimal" }}
                sx={inputSx}
              />
            </Field>

            <Field label={editing ? "New password (optional)" : "Password (optional)"} error={errors.password}>
              <TextField
                type="password"
                value={form.password}
                onChange={(e) => setField("password", e.target.value)}
                fullWidth
                size="small"
                placeholder="Enter password"
                error={!!errors.password}
                inputProps={{ autoComplete: "new-password" }}
                sx={inputSx}
              />
            </Field>
          </Box>

          <Box sx={{ px: 3, py: 2.5, borderTop: "1px solid var(--border)" }}>
            <Button
              fullWidth
              type="submit"
              variant="contained"
              disabled={saving}
              sx={{
                borderRadius: "24px",
                py: 1.3,
                fontSize: 15,
                fontWeight: 600,
                textTransform: "none",
                bgcolor: "var(--primary)",
                boxShadow: "none",
                "&:hover": { bgcolor: "var(--primary-dark)", boxShadow: "none" },
              }}
            >
              {saving ? <CircularProgress size={22} color="inherit" /> : "Submit"}
            </Button>
          </Box>
        </Box>
      </Drawer>

      {/* Delete Dialog */}
      <Dialog
        open={!!deleteTarget}
        onClose={() => !deleting && setDeleteTarget(null)}
        PaperProps={{ sx: { borderRadius: 3, width: "min(400px, calc(100vw - 32px))", bgcolor: "var(--surface)" } }}
      >
        <DialogTitle sx={{ fontWeight: 600 }}>Delete Teacher</DialogTitle>
        <DialogContent>
          <Typography fontSize={14} color="var(--ink)" fontWeight={500} mb={1} data-no-translate>
            {deleteTarget?.fullName}
          </Typography>
          {deleteTarget && deleteTarget.groups.length > 0 ? (
            <Alert severity="warning" sx={{ fontSize: 13 }}>
              This teacher still has groups. Move the groups to another teacher before deleting.
            </Alert>
          ) : (
            <Typography fontSize={14} color="var(--muted)">
              Are you sure you want to delete this teacher? This action cannot be undone.
            </Typography>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 2, pb: 2 }}>
          <Button onClick={() => setDeleteTarget(null)} disabled={deleting} sx={{ textTransform: "none", color: "var(--muted)" }}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={handleConfirmDelete}
            disabled={deleting || (deleteTarget?.groups.length ?? 0) > 0}
            sx={{ borderRadius: 2, textTransform: "none", boxShadow: "none" }}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
};
