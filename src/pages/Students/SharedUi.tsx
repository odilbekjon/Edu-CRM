// Students / StudentProfile / SingleGroup sahifalari ishlatadigan umumiy UI bo'laklari
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Drawer, FormControlLabel, IconButton,
  Menu, MenuItem, Radio, RadioGroup, Stack, Switch, TextField, Typography,
} from "@mui/material";
import { IoClose } from "react-icons/io5";
import { HiChevronDown } from "react-icons/hi";
import { TbCalendar } from "react-icons/tb";
import { formatDate } from "../../types/crm";
import { useData } from "../../Context/DataContext";
import { fmtMoney, localISO, PAY_METHODS } from "./shared";

/* ───────── Tasdiqlash oynasi ───────── */
export const ConfirmDialog = ({
  open, title, children, confirmLabel = "Delete", danger = true, busy = false, onConfirm, onClose,
}: {
  open: boolean;
  title: string;
  children?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) => (
  <Dialog
    open={open}
    onClose={busy ? undefined : onClose}
    fullWidth
    maxWidth="xs"
    PaperProps={{ sx: { borderRadius: 3, m: { xs: 2, sm: 4 } } }}
  >
    <DialogTitle sx={{ fontWeight: 700 }}>{title}</DialogTitle>
    <DialogContent>
      <Typography component="div" fontSize={14} color="text.secondary">{children}</Typography>
    </DialogContent>
    <DialogActions sx={{ px: 3, pb: 2 }}>
      <Button onClick={onClose} disabled={busy} sx={{ color: "var(--muted)" }}>Cancel</Button>
      <Button
        variant="contained"
        color={danger ? "error" : "primary"}
        onClick={onConfirm}
        disabled={busy}
        sx={{ borderRadius: 2 }}
      >
        {confirmLabel}
      </Button>
    </DialogActions>
  </Dialog>
);

/* ───────── Yuklanish xatosi ───────── */
export const LoadErrorBanner = ({ message, onRetry }: { message: string; onRetry: () => void }) => (
  <Alert
    severity="error"
    sx={{ mb: 2, borderRadius: 2 }}
    action={<Button color="inherit" size="small" onClick={onRetry}>Retry</Button>}
  >
    {message}
  </Alert>
);

/* ───────── To'lov qabul qilish ───────── */
const fieldLabelSx = { fontSize: 13, fontWeight: 500, color: "var(--text)", mb: 0.8 } as const;
const inputSx = {
  "& .MuiOutlinedInput-root": {
    borderRadius: "8px",
    fontSize: 14,
    bgcolor: "var(--surface)",
    "& fieldset": { borderColor: "var(--border)" },
    "&:hover fieldset": { borderColor: "var(--border-strong)" },
    "&.Mui-focused fieldset": { borderColor: "var(--primary)" },
  },
};

export const PaymentDrawer = ({
  open, onClose, student, groupsLabel, onPaid,
}: {
  open: boolean;
  onClose: () => void;
  student: { id: number; name: string; balance: number } | null;
  /** Ma'lumot uchun: o'quvchi qaysi guruh(lar)da */
  groupsLabel?: string;
  onPaid?: () => void;
}) => {
  const { addPayment } = useData();
  const [method, setMethod] = useState<string>("Cash");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => localISO());
  const [comment, setComment] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMethod("Cash");
    setAmount("");
    setDate(localISO());
    setComment("");
    setSubmitted(false);
  }, [open]);

  const amountNum = Number(amount);
  const amountError = submitted && !(amountNum > 0) ? "Enter an amount greater than 0" : undefined;
  const dateError = submitted && !date ? "Select a date" : undefined;
  const balance = student?.balance ?? 0;

  const handleSubmit = async () => {
    if (!student || saving) return;
    setSubmitted(true);
    if (!(amountNum > 0) || !date) return;
    setSaving(true);
    try {
      const ok = await addPayment({ studentId: student.id, amount: amountNum, method, date, comment: comment.trim() || undefined });
      if (ok) {
        onPaid?.();
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      PaperProps={{ sx: { width: "min(420px, 100vw)", bgcolor: "var(--surface-2)" } }}
    >
      <Stack
        direction="row" justifyContent="space-between" alignItems="center"
        sx={{ px: 3, py: 2.25, borderBottom: "1px solid var(--border)", bgcolor: "var(--surface)", flexShrink: 0 }}
      >
        <Typography fontWeight={700} fontSize={17} color="var(--ink)">Add payment</Typography>
        <IconButton size="small" onClick={onClose} aria-label="Close" sx={{ color: "var(--muted)" }}>
          <IoClose size={20} />
        </IconButton>
      </Stack>

      <Box
        component="form"
        noValidate
        onSubmit={(e) => { e.preventDefault(); void handleSubmit(); }}
        sx={{ px: 3, py: 2.5, overflowY: "auto", flex: 1, display: "flex", flexDirection: "column", gap: 2.5 }}
      >
        <Box>
          <Typography sx={fieldLabelSx}>Student</Typography>
          <Box sx={{ border: "1px solid var(--border)", borderRadius: "8px", px: 1.5, py: 1.1, bgcolor: "var(--surface)", fontSize: 14, color: "var(--ink)" }}>
            {student?.name || "—"}
          </Box>
        </Box>

        <Box>
          <Typography sx={fieldLabelSx}>Balance</Typography>
          <Box
            sx={{
              display: "inline-flex", alignItems: "center", color: "#fff", borderRadius: "20px", px: 2, py: 0.5,
              fontSize: 13, fontWeight: 600, bgcolor: balance < 0 ? "#ef4444" : "var(--primary)",
            }}
          >
            {`${fmtMoney(balance)} UZS`}
          </Box>
        </Box>

        {groupsLabel && (
          <Box>
            <Typography sx={fieldLabelSx}>Group</Typography>
            <Box sx={{ border: "1px solid var(--border)", borderRadius: "8px", px: 1.5, py: 1.1, bgcolor: "var(--surface)", fontSize: 14, color: "var(--text)" }}>
              {groupsLabel}
            </Box>
          </Box>
        )}

        <Box>
          <Typography sx={{ ...fieldLabelSx, mb: 1 }}>Method pay</Typography>
          <RadioGroup
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 0.5 }}
          >
            {PAY_METHODS.map((m) => (
              <FormControlLabel
                key={m} value={m}
                control={<Radio size="small" sx={{ color: "var(--border-strong)", "&.Mui-checked": { color: "var(--primary)" }, p: 0.5 }} />}
                label={<Typography fontSize={13} color="var(--text)">{m}</Typography>}
                sx={{ m: 0, gap: 0.5 }}
              />
            ))}
          </RadioGroup>
        </Box>

        <Box>
          <Typography sx={fieldLabelSx}>Amount</Typography>
          <TextField
            fullWidth size="small" type="number" value={amount} autoFocus
            onChange={(e) => setAmount(e.target.value)}
            error={Boolean(amountError)} helperText={amountError}
            inputProps={{ min: 1, step: "any", inputMode: "numeric" }} sx={inputSx}
          />
        </Box>

        <Box>
          <Typography sx={fieldLabelSx}>Date</Typography>
          <TextField
            fullWidth size="small" type="date" value={date}
            onChange={(e) => setDate(e.target.value)}
            error={Boolean(dateError)} helperText={dateError}
            InputLabelProps={{ shrink: true }} sx={inputSx}
          />
        </Box>

        <Box>
          <Typography sx={fieldLabelSx}>Comment</Typography>
          <TextField
            fullWidth multiline minRows={3} size="small" value={comment}
            onChange={(e) => setComment(e.target.value)} sx={inputSx}
          />
        </Box>
      </Box>

      <Stack
        direction="row" gap={1.5}
        sx={{ px: 3, py: 2, bgcolor: "var(--surface)", borderTop: "1px solid var(--border)", flexShrink: 0 }}
      >
        <Button
          variant="contained" onClick={() => void handleSubmit()} disabled={!student || saving}
          sx={{ borderRadius: "10px", px: 4, py: 1.1, fontWeight: 600, fontSize: 14, textTransform: "none" }}
        >
          {saving ? "Saving..." : "Submit"}
        </Button>
        <Button onClick={onClose} sx={{ color: "var(--muted)", textTransform: "none" }}>Cancel</Button>
      </Stack>
    </Drawer>
  );
};

/* ───────── Filtr tugmalari (Students va Groups) ───────── */
const filterBtnSx = (active: boolean) => ({
  borderRadius: "8px",
  borderColor: active ? "var(--primary)" : "var(--border)",
  color: active ? "var(--primary)" : "var(--muted)",
  bgcolor: active ? "var(--primary-tint)" : "var(--surface)",
  fontWeight: 400,
  fontSize: 13,
  px: 1.5,
  py: 0.6,
  textTransform: "none",
  whiteSpace: "nowrap",
  "&:hover": { borderColor: "var(--primary)", bgcolor: "var(--primary-tint)" },
});

export const DropdownFilter = ({
  label, value, options, onChange, onClear,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (v: string) => void;
  onClear: () => void;
}) => {
  const [anchor, setAnchor] = useState<null | HTMLElement>(null);
  return (
    <>
      <Button
        variant="outlined"
        size="small"
        endIcon={!value ? <HiChevronDown size={13} /> : undefined}
        onClick={(e) => setAnchor(e.currentTarget)}
        sx={filterBtnSx(Boolean(value))}
      >
        {value ? (
          <Stack direction="row" alignItems="center" gap={0.5}>
            <span>{options.find((o) => o.value === value)?.label || value}</span>
            <IoClose
              size={14}
              aria-label="Clear"
              onClick={(e) => { e.stopPropagation(); onClear(); }}
            />
          </Stack>
        ) : label}
      </Button>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
        PaperProps={{ sx: { borderRadius: 2, minWidth: 160, mt: 0.5, maxHeight: 360 } }}
      >
        {options.length === 0 && (
          <MenuItem disabled sx={{ fontSize: 13 }}>No options</MenuItem>
        )}
        {options.map((o) => (
          <MenuItem
            key={o.value}
            selected={value === o.value}
            onClick={() => { onChange(o.value); setAnchor(null); }}
            sx={{ fontSize: 13 }}
          >
            {o.label}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
};

export const DateFilterButton = ({
  label, value, onChange, onClear,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  onClear: () => void;
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const open = () => {
    const el = inputRef.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      // showPicker qo'llab-quvvatlanmaydigan brauzerlar
      el.focus();
      el.click();
    }
  };
  return (
    <Button
      variant="outlined"
      size="small"
      startIcon={<TbCalendar size={14} />}
      onClick={open}
      sx={{ ...filterBtnSx(Boolean(value)), position: "relative" }}
    >
      {value ? (
        <Stack direction="row" alignItems="center" gap={0.5}>
          <span>{formatDate(value)}</span>
          <IoClose
            size={14}
            aria-label="Clear"
            onClick={(e) => { e.stopPropagation(); onClear(); }}
          />
        </Stack>
      ) : label}
      <input
        ref={inputRef}
        type="date"
        value={value}
        tabIndex={-1}
        aria-hidden
        onChange={(e) => onChange(e.target.value)}
        style={{ position: "absolute", opacity: 0, width: 0, height: 0, pointerEvents: "none" }}
      />
    </Button>
  );
};

/* ───────── Bo'sh holat ───────── */
export const EmptyState = ({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) => (
  <Box sx={{ py: 7, px: 2, textAlign: "center", color: "var(--muted)" }}>
    <Typography fontWeight={600} color="var(--text)">{title}</Typography>
    {hint && <Typography fontSize={13} mt={0.5}>{hint}</Typography>}
    {action && <Box mt={2}>{action}</Box>}
  </Box>
);

/* ───────── O'quvchini guruhdan chiqarish / o'chirish ───────── */
export interface RemoveChoice {
  mode: "remove" | "delete";
  scope: "current" | "all";
  groupId: number | null;
  /** Sabab va izohdan yig'ilgan matn (bo'sh bo'lishi mumkin) */
  note: string;
}

const REMOVE_REASONS = ["No attendance", "Discipline problem", "Moved to another center", "Parent request", "Other"];

export const RemoveStudentDialog = ({
  open, onClose, studentName, groups, defaultGroupId, busy = false, onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  studentName: string;
  /** O'quvchi hozir a'zo bo'lgan guruhlar */
  groups: Array<{ id: number; name: string }>;
  defaultGroupId?: number | null;
  busy?: boolean;
  onConfirm: (choice: RemoveChoice) => void;
}) => {
  const [deleteMode, setDeleteMode] = useState(false);
  const [scope, setScope] = useState<"current" | "all">("current");
  const [groupId, setGroupId] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [comment, setComment] = useState("");

  useEffect(() => {
    if (!open) return;
    setDeleteMode(groups.length === 0);
    setScope("current");
    setGroupId(defaultGroupId && groups.some((g) => g.id === defaultGroupId) ? defaultGroupId : groups[0]?.id ?? null);
    setReason("");
    setComment("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const noGroups = groups.length === 0;
  const effDelete = deleteMode || noGroups;

  const handleYes = () => {
    const parts = [reason, comment.trim()].filter(Boolean);
    onConfirm({
      mode: effDelete ? "delete" : "remove",
      scope: groups.length > 1 ? scope : "current",
      groupId,
      note: effDelete ? "" : parts.join(": "),
    });
  };

  return (
    <Dialog
      open={open}
      onClose={busy ? undefined : onClose}
      fullWidth
      maxWidth="sm"
      PaperProps={{ sx: { borderRadius: "12px", m: { xs: 2, sm: 4 }, overflow: "hidden" } }}
    >
      <DialogTitle sx={{ px: 3, py: 2, borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1 }}>
        <Typography component="span" fontSize={17} fontWeight={700} color="var(--ink)">Do you realy want to delete it?</Typography>
        <IconButton size="small" onClick={onClose} disabled={busy} aria-label="Close" sx={{ color: "var(--muted)" }}>
          <IoClose size={20} />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ px: { xs: 2.5, sm: 4 }, py: 3, mt: 1 }}>
        <Stack direction="row" alignItems="center" justifyContent="center" gap={1.5} flexWrap="wrap" mb={2.5}>
          <Typography fontSize={14} sx={{ color: effDelete ? "var(--muted)" : "var(--primary)", fontWeight: effDelete ? 400 : 600 }}>
            Remove from group
          </Typography>
          <Switch checked={effDelete} disabled={noGroups} onChange={(e) => setDeleteMode(e.target.checked)} />
          <Typography fontSize={14} sx={{ color: effDelete ? "var(--ink)" : "var(--muted)", fontWeight: effDelete ? 600 : 400 }}>
            Delete student
          </Typography>
        </Stack>

        <Typography fontSize={13} color="var(--muted)" mb={2} textAlign="center">{studentName}</Typography>

        {effDelete ? (
          <Alert severity="warning" sx={{ borderRadius: 2 }}>
            The student and all payment history will be deleted permanently.
          </Alert>
        ) : (
          <Stack gap={1.5}>
            {groups.length > 1 && scope === "current" && (
              <TextField
                select size="small" fullWidth value={groupId ?? ""} label="Group"
                onChange={(e) => setGroupId(Number(e.target.value))}
              >
                {groups.map((g) => <MenuItem key={g.id} value={g.id}>{g.name}</MenuItem>)}
              </TextField>
            )}
            <TextField
              select size="small" fullWidth value={reason}
              onChange={(e) => setReason(e.target.value)}
              SelectProps={{ displayEmpty: true }}
            >
              <MenuItem value=""><em>Reasons for removal</em></MenuItem>
              {REMOVE_REASONS.map((r) => <MenuItem key={r} value={r}>{r}</MenuItem>)}
            </TextField>
            <TextField
              size="small" fullWidth multiline minRows={3} placeholder="Comment"
              value={comment} onChange={(e) => setComment(e.target.value)}
            />
            {groups.length > 1 && (
              <RadioGroup row value={scope} onChange={(e) => setScope(e.target.value as "current" | "all")} sx={{ gap: 1.5 }}>
                <FormControlLabel value="current" control={<Radio size="small" />} label={<Typography fontSize={14}>Current group</Typography>} />
                <FormControlLabel value="all" control={<Radio size="small" />} label={<Typography fontSize={14}>All groups</Typography>} />
              </RadioGroup>
            )}
          </Stack>
        )}
      </DialogContent>

      <DialogActions sx={{ justifyContent: "center", pb: 3, gap: 2 }}>
        <Button
          variant="contained" color="error" onClick={handleYes} disabled={busy || (!effDelete && groupId === null && scope === "current")}
          sx={{ borderRadius: 999, px: 4 }}
        >
          {busy ? "Saving..." : "Yes"}
        </Button>
        <Button onClick={onClose} disabled={busy} sx={{ color: "var(--muted)" }}>Cancel</Button>
      </DialogActions>
    </Dialog>
  );
};
