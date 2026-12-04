// O'quvchi uchun eslatma qo'shish (Reminders sahifasidagi eslatmalar ro'yxatiga yoziladi)
import { useEffect, useMemo, useState } from "react";
import {
  Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Stack, TextField, Typography,
} from "@mui/material";
import { MdClose } from "react-icons/md";
import { useData } from "../../../Context/DataContext";
import { useToast } from "../../../Context/ToastContext";
import { errorMessage, remindersApi } from "../../../api";

interface Props {
  open: boolean;
  onClose: () => void;
  student: { id: number; name: string } | null;
  groupId?: number;
}

/** Ertangi kun, soat 09:00 — "YYYY-MM-DDTHH:mm" */
const defaultDue = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  const off = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
};

export const ReminderDrawer = ({ open, onClose, student, groupId }: Props) => {
  const { staff } = useData();
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const [dueAt, setDueAt] = useState(defaultDue);
  const [assigneeId, setAssigneeId] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(student?.name ?? "");
    setComment("");
    setDueAt(defaultDue());
    setAssigneeId("");
    setSubmitted(false);
  }, [open, student]);

  const employees = useMemo(() => staff.filter((u) => u.active), [staff]);

  const titleError = submitted && !title.trim() ? "Required field" : undefined;
  const dueError = submitted && !dueAt ? "Required field" : undefined;

  const handleSave = async () => {
    if (saving) return;
    setSubmitted(true);
    if (!title.trim() || !dueAt) return;
    setSaving(true);
    try {
      await remindersApi.create({
        title: title.trim(),
        note: comment.trim() || undefined,
        dueAt,
        assigneeId: assigneeId === "" ? null : Number(assigneeId),
        studentId: student?.id ?? null,
        groupId: groupId ?? null,
      });
      toast("Eslatma qo'shildi", "success");
      onClose();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={saving ? undefined : onClose}
      fullWidth
      maxWidth="sm"
      PaperProps={{ sx: { borderRadius: 3, m: { xs: 2, sm: 4 } } }}
    >
      <DialogTitle sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1 }}>
        <Typography component="span" fontSize={17} fontWeight={600} color="var(--ink)">Reminders</Typography>
        <IconButton size="small" onClick={onClose} aria-label="Close" sx={{ color: "var(--muted)" }}>
          <MdClose size={20} />
        </IconButton>
      </DialogTitle>
      <DialogContent>
        <Stack
          component="form"
          noValidate
          gap={2}
          sx={{ pt: 1 }}
          onSubmit={(e) => { e.preventDefault(); void handleSave(); }}
        >
          <TextField
            label="Name" size="small" fullWidth value={title} onChange={(e) => setTitle(e.target.value)}
            error={Boolean(titleError)} helperText={titleError}
          />
          <TextField
            label="Comment" size="small" fullWidth multiline minRows={4} value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
          <TextField
            label="Date" type="datetime-local" size="small" fullWidth value={dueAt}
            onChange={(e) => setDueAt(e.target.value)} InputLabelProps={{ shrink: true }}
            error={Boolean(dueError)} helperText={dueError}
          />
          <TextField
            select label="Select employee" size="small" fullWidth value={assigneeId}
            onChange={(e) => setAssigneeId(e.target.value)}
          >
            <MenuItem value=""><em>—</em></MenuItem>
            {employees.map((u) => <MenuItem key={u.id} value={String(u.id)}>{u.fullName}</MenuItem>)}
          </TextField>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} disabled={saving} sx={{ color: "var(--muted)" }}>Cancel</Button>
        <Button variant="contained" onClick={() => void handleSave()} disabled={saving} sx={{ borderRadius: 999, px: 4 }}>
          {saving ? "Saving..." : "Save"}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
