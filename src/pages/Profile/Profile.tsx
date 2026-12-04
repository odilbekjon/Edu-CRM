import { useState, type FormEvent } from "react";
import {
  Box, Typography, Avatar, Chip, Dialog, DialogTitle, DialogContent, DialogActions, TextField, Button, IconButton, Paper,
} from "@mui/material";
import { FiEdit2, FiLock } from "react-icons/fi";
import { authApi, errorMessage, formatPhone } from "../../api";
import { useAuth } from "../../Context/AuthContext";
import { useToast } from "../../Context/ToastContext";

const ROLE_LABEL: Record<string, string> = {
  ceo: "CEO", admin: "Administrator", manager: "Manager", accountant: "Cashier", teacher: "Teacher",
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;

const Field = ({ label, value }: { label: string; value: string }) => (
  <Box sx={{ mb: 2, "&:last-of-type": { mb: 0 } }}>
    <Typography sx={{ color: "var(--muted)", fontSize: 12.5, fontWeight: 500, mb: 0.25 }}>{label}</Typography>
    <Typography sx={{ fontWeight: 600, fontSize: 15, overflowWrap: "anywhere" }}>{value || "—"}</Typography>
  </Box>
);

const ProfilePage = () => {
  const { user, setUser } = useAuth();
  const { toast } = useToast();

  const [editOpen, setEditOpen] = useState(false);
  const [passOpen, setPassOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({ fullName: "", email: "", telegram: "" });
  const [pass, setPass] = useState({ current: "", next: "", repeat: "" });

  if (!user) return null;

  // ── Tekshiruvlar (xato matni maydon tagida ko'rinadi) ──
  const nameError = form.fullName.trim().length < 2 ? "Ism kamida 2 belgidan iborat bo'lishi kerak" : "";
  const emailError = form.email.trim() && !EMAIL_RE.test(form.email.trim()) ? "Email manzili noto'g'ri" : "";
  const editValid = !nameError && !emailError;

  const nextError = pass.next && pass.next.length < MIN_PASSWORD ? "Parol kamida 8 belgidan iborat bo'lishi kerak" : "";
  const repeatError = pass.repeat && pass.repeat !== pass.next ? "Yangi parollar mos kelmadi" : "";
  const passValid = !!pass.current && pass.next.length >= MIN_PASSWORD && pass.next === pass.repeat;

  const openEdit = () => {
    setForm({ fullName: user.fullName, email: user.email ?? "", telegram: user.telegram ?? "" });
    setEditOpen(true);
  };

  const closePass = () => {
    setPassOpen(false);
    setPass({ current: "", next: "", repeat: "" });
  };

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!editValid || saving) return;
    setSaving(true);
    try {
      const { user: updated } = await authApi.updateMe({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        telegram: form.telegram.trim(),
      });
      setUser(updated);
      toast("Profil yangilandi", "success");
      setEditOpen(false);
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  };

  const savePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!passValid || saving) return;
    setSaving(true);
    try {
      await authApi.changePassword(pass.current, pass.next);
      toast("Parol o'zgartirildi", "success");
      closePass();
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box sx={{ p: { xs: 2, md: 3 }, minHeight: "100%" }}>
      <Typography variant="h5" component="h1" sx={{ mb: 2.5 }}>My profile</Typography>

      <Paper elevation={0} sx={{ maxWidth: 560, width: "100%", p: { xs: 2.5, sm: 3.5 }, border: "1px solid var(--border)", borderRadius: "18px", background: "var(--surface)" }}>
        <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 2, mb: 3 }}>
          <Avatar sx={{ width: 72, height: 72, bgcolor: "var(--primary)", fontSize: 28, fontWeight: 700 }}>
            {user.fullName.charAt(0).toUpperCase()}
          </Avatar>
          <Box sx={{ flex: 1, minWidth: 140 }}>
            <Typography variant="h6" sx={{ overflowWrap: "anywhere" }}>{user.fullName}</Typography>
            <Chip
              label={ROLE_LABEL[user.role] ?? user.role}
              size="small"
              sx={{ mt: 0.5, bgcolor: "var(--primary-tint)", color: "var(--primary)", fontWeight: 600 }}
            />
          </Box>
          <Box sx={{ display: "flex", gap: 1, ml: "auto" }}>
            <IconButton onClick={() => setPassOpen(true)} title="Change password" aria-label="Change password" sx={{ border: "1px solid var(--border)", color: "var(--muted)" }}>
              <FiLock size={16} />
            </IconButton>
            <IconButton onClick={openEdit} title="Edit" aria-label="Edit" sx={{ border: "1px solid var(--border)", color: "var(--primary)" }}>
              <FiEdit2 size={16} />
            </IconButton>
          </Box>
        </Box>

        <Field label="Phone" value={`+998 ${formatPhone(user.phone)}`} />
        <Field label="Email" value={user.email ?? ""} />
        <Field label="Telegram" value={user.telegram ?? ""} />
        <Field label="Branch" value={user.branch?.name ?? ""} />
        <Field label="ID" value={user.uid} />
      </Paper>

      {/* Edit */}
      <Dialog open={editOpen} onClose={() => !saving && setEditOpen(false)} fullWidth maxWidth="xs">
        <Box component="form" onSubmit={saveProfile} noValidate>
          <DialogTitle>Edit profile</DialogTitle>
          <DialogContent>
            <TextField
              fullWidth autoFocus label="Full name" margin="normal" size="small" value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              error={!!nameError} helperText={nameError}
            />
            <TextField
              fullWidth label="Email" type="email" autoComplete="email" margin="normal" size="small" value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              error={!!emailError} helperText={emailError}
            />
            <TextField
              fullWidth label="Telegram" margin="normal" size="small" value={form.telegram}
              onChange={(e) => setForm({ ...form, telegram: e.target.value })}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5, gap: 1.5 }}>
            <Button variant="outlined" onClick={() => setEditOpen(false)} disabled={saving} sx={{ flex: 1 }}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={saving || !editValid} sx={{ flex: 1, ml: "0 !important" }}>Save</Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Password */}
      <Dialog open={passOpen} onClose={() => !saving && closePass()} fullWidth maxWidth="xs">
        <Box component="form" onSubmit={savePassword} noValidate>
          <DialogTitle>Change password</DialogTitle>
          <DialogContent>
            <TextField
              fullWidth autoFocus type="password" label="Current password" autoComplete="current-password" margin="normal" size="small"
              value={pass.current} onChange={(e) => setPass({ ...pass, current: e.target.value })}
            />
            <TextField
              fullWidth type="password" label="New password (min 8)" autoComplete="new-password" margin="normal" size="small"
              value={pass.next} onChange={(e) => setPass({ ...pass, next: e.target.value })}
              error={!!nextError} helperText={nextError}
            />
            <TextField
              fullWidth type="password" label="Repeat new password" autoComplete="new-password" margin="normal" size="small"
              value={pass.repeat} onChange={(e) => setPass({ ...pass, repeat: e.target.value })}
              error={!!repeatError} helperText={repeatError}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5, gap: 1.5 }}>
            <Button variant="outlined" onClick={closePass} disabled={saving} sx={{ flex: 1 }}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={saving || !passValid} sx={{ flex: 1, ml: "0 !important" }}>Update</Button>
          </DialogActions>
        </Box>
      </Dialog>
    </Box>
  );
};

export default ProfilePage;
