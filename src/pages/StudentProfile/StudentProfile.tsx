// src/pages/StudentProfile.tsx
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FiEdit2, FiMail, FiTrash2, FiPrinter, FiChevronDown, FiUsers, FiDollarSign, FiPhone,
  FiCalendar, FiGitBranch, FiPause, FiPlay, FiUser, FiX, FiLogOut, FiFileText,
} from "react-icons/fi";
import { IoArrowBack } from "react-icons/io5";
import {
  Avatar, Box, Button, ButtonGroup, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  IconButton, Menu, MenuItem, Paper, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Tabs, TextField, Tooltip, Typography,
} from "@mui/material";
import { useNavigate, useParams } from "react-router-dom";

import { formatDate } from "../../types/crm";
import { useData } from "../../Context/DataContext";
import { useToast } from "../../Context/ToastContext";
import {
  expensesApi, formatStudentPhone, groupsApi, paymentsApi, studentsApi,
  type ApiStudent, type ApiStudentDetail,
} from "../../api";
import { tr } from "../../i18n";
import { SendSmsModal } from "../../components/SendSmsModal";
import { StudentFormDrawer, type StudentFormValues } from "../../components/AddStudent";
import { toStudentPayload } from "../../components/AddStudent/studentForm";
import { BADGE_COLORS, fmtMoney, localISO, PAGE_PX, usePermissions } from "../Students/shared";
import {
  ConfirmDialog, EmptyState, PaymentDrawer, RemoveStudentDialog, type RemoveChoice,
} from "../Students/SharedUi";

/* ─── TYPES ─────────────────────────────────────────── */
type TabKey = "groups" | "comments" | "calls" | "sms" | "history" | "leads";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "groups", label: "Groups" },
  { key: "comments", label: "Comments" },
  { key: "calls", label: "Call history" },
  { key: "sms", label: "SMS" },
  { key: "history", label: "History" },
  { key: "leads", label: "Lead history" },
];

type ApiGroupItem = ApiStudent["groups"][number];
type PaymentItem = ApiStudentDetail["payments"][number];

interface HistoryItem {
  key: string;
  title: string;
  lines: string[];
  at: string;
}

const money = (n: number) => `${fmtMoney(n)} UZS`;

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** To'lov kvitansiyasini alohida oynada chop etadi */
const printReceipt = (studentName: string, p: PaymentItem): boolean => {
  const w = window.open("", "_blank", "width=440,height=600");
  if (!w) return false;
  const row = (k: string, v: string) =>
    `<tr><td style="padding:6px 0;color:#64748b">${escapeHtml(tr(k))}</td><td style="padding:6px 0;text-align:right;font-weight:600">${escapeHtml(v)}</td></tr>`;
  w.document.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(tr("Receipt"))}</title></head>` +
    `<body style="font-family:Segoe UI,Arial,sans-serif;padding:24px;max-width:380px;margin:0 auto">` +
    `<h2 style="margin:0 0 4px">${escapeHtml(tr("Payment receipt"))} #${p.id}</h2>` +
    `<hr style="border:none;border-top:1px dashed #cbd5e1;margin:12px 0"><table style="width:100%;border-collapse:collapse;font-size:14px">` +
    row("Student", studentName) + row("Date", formatDate(p.date)) + row("Type", p.method) +
    row("Amount", money(p.amount)) + (p.comment ? row("Comment", p.comment) : "") +
    `</table></body></html>`,
  );
  w.document.close();
  w.focus();
  w.print();
  return true;
};

/* ─── BALANCE BADGE ──────────────────────────────────── */
const BalanceBadge = ({ amount }: { amount: number }) => (
  <Box
    component="span"
    sx={{
      display: "inline-flex", alignItems: "center", px: 1.75, py: 0.5, borderRadius: 2, fontSize: 13, fontWeight: 600,
      color: "#fff", bgcolor: amount < 0 ? "#ef4444" : amount === 0 ? "#6b7280" : "#16a34a",
    }}
  >
    {`${amount > 0 ? "+" : ""}${money(amount)}`}
  </Box>
);

/* ─── SMALL MODALS ───────────────────────────────────── */
const ModalTitle = ({ children, onClose }: { children: string; onClose: () => void }) => (
  <DialogTitle sx={{ px: 3, py: 2, borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1 }}>
    <Typography component="span" fontSize={17} fontWeight={700} color="var(--ink)">{children}</Typography>
    <IconButton size="small" onClick={onClose} aria-label="Close" sx={{ color: "var(--muted)" }}><FiX size={20} /></IconButton>
  </DialogTitle>
);

const pillBtnSx = { borderRadius: 999, px: 3.5, py: 1.1, fontWeight: 600, textTransform: "none" } as const;

/** Bitta tanlov (guruh yoki filial) bilan oddiy modal */
const PickerModal = ({
  open, onClose, title, placeholder, options, submitLabel, onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  placeholder: string;
  options: Array<{ value: string; label: string }>;
  submitLabel: string;
  onSubmit: (value: string) => Promise<boolean>;
}) => {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (open) setValue(""); }, [open]);

  const submit = async () => {
    if (!value || busy) return;
    setBusy(true);
    try {
      if (await onSubmit(value)) onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm" PaperProps={{ sx: { m: { xs: 2, sm: 4 } } }}>
      <ModalTitle onClose={onClose}>{title}</ModalTitle>
      <DialogContent sx={{ p: { xs: 2.5, sm: 4 }, pb: { xs: 2.5, sm: 4 } }}>
        <Box sx={{ pt: 3 }}>
          <TextField
            select fullWidth size="small" value={value} onChange={(e) => setValue(e.target.value)}
            SelectProps={{ displayEmpty: true }}
            sx={{ mb: 2.5, "& .MuiOutlinedInput-root": { borderRadius: "8px", fontSize: 14 } }}
          >
            <MenuItem value="" disabled sx={{ fontSize: 14 }}>{placeholder}</MenuItem>
            {options.length === 0 && <MenuItem disabled sx={{ fontSize: 14 }}>No options</MenuItem>}
            {options.map((o) => <MenuItem key={o.value} value={o.value} sx={{ fontSize: 14 }}>{o.label}</MenuItem>)}
          </TextField>
          <Button variant="contained" onClick={() => void submit()} disabled={!value || busy} sx={pillBtnSx}>
            {busy ? "Saving..." : submitLabel}
          </Button>
        </Box>
      </DialogContent>
    </Dialog>
  );
};

/** "Hisobdan yechish" va "Pulni qaytarish" uchun umumiy forma */
const MoneyOutModal = ({
  open, onClose, kind, balance, groups, onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  kind: "writeoff" | "refund";
  balance: number;
  groups: Array<{ id: number; name: string }>;
  onSubmit: (data: { amount: number; date: string; comment: string; groupId: number | null }) => Promise<boolean>;
}) => {
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => localISO());
  const [comment, setComment] = useState("");
  const [groupId, setGroupId] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAmount(""); setDate(localISO()); setComment(""); setGroupId(""); setSubmitted(false);
  }, [open]);

  const n = Number(amount);
  let amountError: string | undefined;
  if (submitted) {
    if (!(n > 0)) amountError = "Enter an amount greater than 0";
    else if (kind === "refund" && n > Math.max(balance, 0)) amountError = "Amount exceeds the student's balance";
  }

  const submit = async () => {
    setSubmitted(true);
    if (!(n > 0) || !date || (kind === "refund" && n > Math.max(balance, 0)) || busy) return;
    setBusy(true);
    try {
      if (await onSubmit({ amount: n, date, comment: comment.trim(), groupId: groupId ? Number(groupId) : null })) onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="xs" PaperProps={{ sx: { m: { xs: 2, sm: 4 } } }}>
      <ModalTitle onClose={onClose}>{kind === "refund" ? "Return money" : "Write off"}</ModalTitle>
      <DialogContent>
        <Stack gap={2} sx={{ pt: 2.5 }}>
          <Typography fontSize={13} color="var(--muted)">
            <span>Balance</span>{": "}<Box component="strong" sx={{ color: "var(--ink)" }}>{money(balance)}</Box>
          </Typography>
          <TextField
            label="Amount" type="number" size="small" fullWidth autoFocus value={amount}
            onChange={(e) => setAmount(e.target.value)} error={Boolean(amountError)} helperText={amountError}
            inputProps={{ min: 1, step: "any" }}
          />
          {kind === "writeoff" && groups.length > 0 && (
            <TextField select label="Group" size="small" fullWidth value={groupId} onChange={(e) => setGroupId(e.target.value)}>
              <MenuItem value=""><em>No group</em></MenuItem>
              {groups.map((g) => <MenuItem key={g.id} value={String(g.id)}>{g.name}</MenuItem>)}
            </TextField>
          )}
          <TextField
            label="Date" type="date" size="small" fullWidth value={date}
            onChange={(e) => setDate(e.target.value)} InputLabelProps={{ shrink: true }}
          />
          <TextField
            label="Comment" size="small" fullWidth multiline minRows={2} value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} disabled={busy} sx={{ color: "var(--muted)" }}>Cancel</Button>
        <Button variant="contained" onClick={() => void submit()} disabled={busy} sx={{ borderRadius: 2 }}>
          {busy ? "Saving..." : "Submit"}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

const NoteModal = ({
  open, onClose, initial, onSubmit,
}: { open: boolean; onClose: () => void; initial: string; onSubmit: (text: string) => Promise<boolean> }) => {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setText(initial); }, [open, initial]);
  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm" PaperProps={{ sx: { m: { xs: 2, sm: 4 } } }}>
      <ModalTitle onClose={onClose}>Note</ModalTitle>
      <DialogContent>
        <TextField
          fullWidth multiline minRows={4} autoFocus placeholder="Enter note..." value={text}
          onChange={(e) => setText(e.target.value)} sx={{ mt: 2.5 }}
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} disabled={busy} sx={{ color: "var(--muted)" }}>Cancel</Button>
        <Button
          variant="contained" disabled={busy} sx={{ borderRadius: 2 }}
          onClick={async () => {
            setBusy(true);
            try { if (await onSubmit(text)) onClose(); } finally { setBusy(false); }
          }}
        >
          {busy ? "Saving..." : "Save"}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

/* ─── SIDE CARD ──────────────────────────────────────── */
const InfoRow = ({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) => (
  <Stack direction="row" alignItems="center" gap={1} sx={{ fontSize: 13, color: "var(--muted)" }}>
    <Box sx={{ display: "flex", flexShrink: 0 }}>{icon}</Box>
    <Box sx={{ minWidth: 0, wordBreak: "break-word" }}>{children}</Box>
  </Stack>
);

const SideCard = ({
  student, canManage, canPay, onEdit, onDelete, onSms, onAddToGroup, onMoveBranch,
  onAddPayment, onReturnMoney, onWriteOff, onEditNote,
}: {
  student: ApiStudent;
  canManage: boolean;
  canPay: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onSms: () => void;
  onAddToGroup: () => void;
  onMoveBranch: () => void;
  onAddPayment: () => void;
  onReturnMoney: () => void;
  onWriteOff: () => void;
  onEditNote: () => void;
}) => {
  const [payMenu, setPayMenu] = useState<HTMLElement | null>(null);
  const [groupMenu, setGroupMenu] = useState<HTMLElement | null>(null);

  const iconBtnSx = (color: string) => ({ border: `1.5px solid ${color}`, color });

  return (
    <Paper sx={{ borderRadius: 4, border: "1px solid var(--border)", p: 2.5, width: "100%" }}>
      <Stack direction="row" justifyContent="flex-end" gap={1} mb={2}>
        {canManage && (
          <Tooltip title="Edit">
            <IconButton size="small" aria-label="Edit" onClick={onEdit} sx={iconBtnSx("var(--primary)")}><FiEdit2 size={14} /></IconButton>
          </Tooltip>
        )}
        <Tooltip title="Send SMS">
          <IconButton size="small" aria-label="Send SMS" onClick={onSms} sx={iconBtnSx("#f59e0b")}><FiMail size={14} /></IconButton>
        </Tooltip>
        {canManage && (
          <Tooltip title="Delete">
            <IconButton size="small" aria-label="Delete" onClick={onDelete} sx={iconBtnSx("#ef4444")}><FiTrash2 size={14} /></IconButton>
          </Tooltip>
        )}
      </Stack>

      <Stack alignItems="center" gap={1} mb={2}>
        <Avatar sx={{ width: 72, height: 72, bgcolor: "var(--border)", color: "var(--muted)" }}><FiUser size={32} /></Avatar>
        <Box textAlign="center">
          <Typography fontSize={17} fontWeight={600} color="var(--ink)" sx={{ wordBreak: "break-word" }}>{student.fullName}</Typography>
          <Typography fontSize={12} color="var(--muted)">{`(id: ${student.id})`}</Typography>
        </Box>
      </Stack>

      <Stack direction="row" alignItems="center" gap={1} mb={2}>
        <BalanceBadge amount={student.balance} />
        <Typography fontSize={13} color="var(--muted)">balance</Typography>
      </Stack>

      <Box component="hr" sx={{ border: "none", borderTop: "1px solid var(--border)", my: 1.75 }} />

      <Stack gap={1.25}>
        <InfoRow icon={<FiPhone size={14} />}>
          <Box component="span" sx={{ color: "var(--primary)", fontWeight: 500 }}>{formatStudentPhone(student.phone)}</Box>
          {student.phone2 && (
            <Box component="span" sx={{ color: "var(--text)", ml: 1 }}>{formatStudentPhone(student.phone2)}</Box>
          )}
        </InfoRow>
        {student.dob && (
          <InfoRow icon={<FiCalendar size={14} />}>
            <span>Date of birth</span>{": "}
            <Box component="strong" sx={{ color: "var(--ink)" }}>{formatDate(student.dob)}</Box>
          </InfoRow>
        )}
        {student.gender && (
          <InfoRow icon={<FiUser size={14} />}>
            <span>Gender</span>{": "}
            <Box component="strong" sx={{ color: "var(--ink)" }}>{student.gender}</Box>
          </InfoRow>
        )}
        <InfoRow icon={<FiGitBranch size={14} />}>
          <span>Branch</span>{": "}
          <Chip label={student.branch?.name || "—"} size="small" sx={{ fontSize: 11, height: 20, bgcolor: "var(--surface-2)" }} />
        </InfoRow>
        <InfoRow icon={<FiUser size={14} />}>
          <span>Status</span>{": "}
          <Box component="strong" sx={{ color: student.active ? "#16a34a" : "#ef4444" }}>
            {student.active ? "Active" : "Inactive"}
          </Box>
        </InfoRow>
      </Stack>

      <Box component="hr" sx={{ border: "none", borderTop: "1px solid var(--border)", my: 1.75 }} />

      {(canPay || canManage) && (
        <Stack gap={1.25} mb={2}>
          {canPay && (
            <ButtonGroup fullWidth variant="contained" disableElevation>
              <Button startIcon={<FiDollarSign size={16} />} onClick={onAddPayment} sx={{ fontWeight: 600, py: 1 }}>Add payment</Button>
              {canManage && (
                <Button aria-label="Payment options" onClick={(e) => setPayMenu(e.currentTarget)} sx={{ flex: "0 0 44px", minWidth: 44, px: 0 }}>
                  <FiChevronDown size={16} />
                </Button>
              )}
            </ButtonGroup>
          )}
          {canManage && (
            <ButtonGroup fullWidth variant="outlined">
              <Button startIcon={<FiUsers size={16} />} onClick={onAddToGroup} sx={{ fontWeight: 600, py: 1 }}>Add to group</Button>
              <Button aria-label="Group options" onClick={(e) => setGroupMenu(e.currentTarget)} sx={{ flex: "0 0 44px", minWidth: 44, px: 0 }}>
                <FiChevronDown size={16} />
              </Button>
            </ButtonGroup>
          )}
        </Stack>
      )}

      <Box sx={{ borderTop: "1px solid var(--border)", pt: 1.75 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Typography fontSize={13} color="var(--muted)">Note</Typography>
          {canManage && (
            <IconButton size="small" aria-label="Edit note" onClick={onEditNote} sx={{ color: "var(--muted)" }}><FiFileText size={14} /></IconButton>
          )}
        </Stack>
        <Box sx={{ mt: 1, minHeight: 40, borderLeft: "4px solid #60a5fa", pl: 1.25, fontSize: 13, color: "var(--text)", whiteSpace: "pre-line", wordBreak: "break-word" }}>
          {student.comment}
        </Box>
      </Box>

      <Menu anchorEl={payMenu} open={Boolean(payMenu)} onClose={() => setPayMenu(null)}>
        <MenuItem onClick={() => { setPayMenu(null); onReturnMoney(); }}>Return money</MenuItem>
        <MenuItem onClick={() => { setPayMenu(null); onWriteOff(); }}>Write off</MenuItem>
      </Menu>
      <Menu anchorEl={groupMenu} open={Boolean(groupMenu)} onClose={() => setGroupMenu(null)}>
        <MenuItem onClick={() => { setGroupMenu(null); onMoveBranch(); }}>Move to another branch</MenuItem>
      </Menu>
    </Paper>
  );
};

/* ─── GROUP CARD ─────────────────────────────────────── */
const GroupCard = ({
  group, studentActive, teacherUid, canManage, onOpen, onToggleFreeze, onRemove,
}: {
  group: ApiGroupItem;
  studentActive: boolean;
  teacherUid?: string;
  canManage: boolean;
  onOpen: () => void;
  onToggleFreeze: () => void;
  onRemove: () => void;
}) => {
  const bc = BADGE_COLORS[group.badgeColor] ?? BADGE_COLORS.blue;
  const rows: Array<[string, string]> = [
    ["Status", studentActive ? "Active (Learns)" : "Inactive"],
    ["Course", group.course.name],
    ["Room", group.room?.name ?? "—"],
    ["Price", money(group.price ?? 0)],
    ["Teacher UID", teacherUid ?? "—"],
  ];

  return (
    <Box sx={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 3, p: 2, mb: 1.5 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={2} flexWrap="wrap" mb={1.5}>
        <Box sx={{ flex: "1 1 160px", minWidth: 0 }}>
          {group.badge && (
            <Chip label={group.badge} size="small" sx={{ fontSize: 11, height: 20, bgcolor: bc.bg, color: bc.color, fontWeight: 600, mb: 0.5 }} />
          )}
          <Typography
            onClick={onOpen} fontSize={14} fontWeight={600} color="var(--ink)"
            sx={{ cursor: "pointer", "&:hover": { color: "var(--primary)", textDecoration: "underline" } }}
          >
            {group.name}
          </Typography>
          <Typography fontSize={12} color="var(--muted)" mt={0.25}>{group.teacher.fullName}</Typography>
        </Box>
        <Box sx={{ fontSize: 12, color: "var(--muted)", textAlign: { xs: "left", sm: "right" } }}>
          <div>{`${formatDate(group.startDate)} —`}</div>
          <div>{formatDate(group.endDate)}</div>
          <Box sx={{ mt: 0.5 }}>{`${group.days} • ${group.lessonStartTime}`}</Box>
        </Box>
      </Stack>

      <Box component="hr" sx={{ border: "none", borderTop: "1px solid var(--border)", my: 1.5 }} />

      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={2}>
        <Stack gap={0.5} sx={{ minWidth: 0 }}>
          {rows.map(([label, val]) => (
            <Box key={label} sx={{ fontSize: 12, color: "var(--muted)" }}>
              {label}: <Box component="strong" sx={{ color: "var(--ink)" }}>{val}</Box>
            </Box>
          ))}
        </Stack>
        {canManage && (
          <Stack gap={1}>
            <Tooltip title={studentActive ? "Make Frozen" : "Activate"}>
              <IconButton
                size="small" aria-label={studentActive ? "Make Frozen" : "Activate"} onClick={onToggleFreeze}
                sx={{ border: "1.5px solid #06b6d4", color: "#06b6d4", width: 36, height: 36 }}
              >
                {studentActive ? <FiPause size={15} /> : <FiPlay size={15} />}
              </IconButton>
            </Tooltip>
            <Tooltip title="Remove from group">
              <IconButton
                size="small" aria-label="Remove from group" onClick={onRemove}
                sx={{ border: "1.5px solid #ef4444", color: "#ef4444", width: 36, height: 36 }}
              >
                <FiLogOut size={15} />
              </IconButton>
            </Tooltip>
          </Stack>
        )}
      </Stack>
    </Box>
  );
};

/* ─── MONTHLY BALANCE ────────────────────────────────── */
const MonthlyBalance = ({ balance }: { balance: number }) => {
  const now = new Date();
  const label = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const neg = balance < 0;
  return (
    <Box>
      <Typography fontSize={15} fontWeight={600} color="var(--ink)" sx={{ mt: 2.5, mb: 1.5 }}>Monthly balance status</Typography>
      <Box
        sx={{
          display: "inline-block", border: `2px solid ${neg ? "#f87171" : "#34d399"}`, borderRadius: 3,
          px: 2.5, py: 1.5, minWidth: 120,
        }}
      >
        <Box sx={{ fontSize: 11, color: neg ? "#f87171" : "#34d399", fontWeight: 500, mb: 0.5 }}>{label}</Box>
        <Box sx={{ fontSize: 20, fontWeight: 700, color: neg ? "#ef4444" : "#16a34a" }}>{fmtMoney(balance)}</Box>
      </Box>
    </Box>
  );
};

/* ─── PAYMENTS TABLE ─────────────────────────────────── */
const PaymentsTable = ({
  payments, loading, error, onPrint,
}: { payments: PaymentItem[]; loading: boolean; error: boolean; onPrint: (p: PaymentItem) => void }) => (
  <Box>
    <Typography fontSize={15} fontWeight={600} color="var(--ink)" sx={{ mt: 2.5, mb: 1.5 }}>Payments</Typography>
    <Paper variant="outlined" sx={{ borderRadius: 3, overflow: "hidden", borderColor: "var(--border)" }}>
      <TableContainer sx={{ overflowX: "auto" }}>
        <Table size="small" sx={{ minWidth: 560 }}>
          <TableHead>
            <TableRow>
              {["Date", "Type", "Amount", "Comment", ""].map((h, i) => (
                <TableCell key={i} sx={{ py: 1.5, textTransform: "uppercase", fontSize: 11, letterSpacing: "0.5px" }}>{h}</TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {payments.map((p) => (
              <TableRow key={p.id}>
                <TableCell sx={{ whiteSpace: "nowrap", fontSize: 13 }}>{formatDate(p.date)}</TableCell>
                <TableCell>
                  <Box component="span" sx={{ bgcolor: "#374151", color: "#fff", borderRadius: "4px", px: 1, py: 0.25, fontSize: 11, fontWeight: 600 }}>
                    {p.method}
                  </Box>
                </TableCell>
                <TableCell sx={{ fontWeight: 600, color: "var(--ink)", whiteSpace: "nowrap" }}>{money(p.amount)}</TableCell>
                <TableCell sx={{ fontSize: 13, color: "var(--text)" }}>{p.comment || "—"}</TableCell>
                <TableCell align="right">
                  <Button
                    size="small" variant="outlined" startIcon={<FiPrinter size={12} />} onClick={() => onPrint(p)}
                    sx={{ textTransform: "none", fontSize: 12, borderColor: "var(--border)", color: "var(--text)", whiteSpace: "nowrap" }}
                  >
                    Print out
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {payments.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} align="center" sx={{ py: 4, color: "var(--muted)", fontSize: 14 }}>
                  {loading ? <CircularProgress size={20} /> : error ? "Could not load payments" : "No payments yet"}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  </Box>
);

/* ─── HISTORY ────────────────────────────────────────── */
const HistoryTab = ({ items }: { items: HistoryItem[] }) =>
  items.length === 0 ? (
    <EmptyState title="No data available" />
  ) : (
    <Stack gap={1.5}>
      {items.map((item) => (
        <Box key={item.key} sx={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 2, p: 2 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1.5} flexWrap="wrap">
            <Box sx={{ minWidth: 0 }}>
              <Typography fontSize={15} fontWeight={600} color="var(--ink)">{item.title}</Typography>
              {item.lines.map((line, i) => (
                <Typography key={i} fontSize={13} color="var(--text)" mt={0.25}>{line}</Typography>
              ))}
            </Box>
            <Typography fontSize={12} color="var(--muted)">{formatDate(item.at.slice(0, 10))}</Typography>
          </Stack>
        </Box>
      ))}
    </Stack>
  );

/* ─── MAIN COMPONENT ─────────────────────────────────── */
export const StudentProfile = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const perms = usePermissions();

  const {
    apiStudents, apiGroups, teachers, branches, loading, loadError, refresh, mutate, deleteStudents, addStudentToGroup, updateStudent,
  } = useData();

  // /students/:id — `${groupId}-${studentId}` (uid) yoki oddiy student id bo'lishi mumkin
  const { studentId, contextGroupId } = useMemo(() => {
    const raw = id ?? "";
    if (raw.includes("-")) {
      const [g, s] = raw.split("-");
      return { studentId: Number(s), contextGroupId: Number(g) || null };
    }
    return { studentId: Number(raw), contextGroupId: null };
  }, [id]);

  const student = useMemo(() => apiStudents.find((s) => s.id === studentId), [apiStudents, studentId]);

  const [detail, setDetail] = useState<ApiStudentDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(false);
  const [paymentsVersion, setPaymentsVersion] = useState(0);
  const hasStudent = Boolean(student);

  useEffect(() => {
    if (!hasStudent) return;
    let alive = true;
    setDetailLoading(true);
    setDetailError(false);
    studentsApi
      .get(studentId)
      .then((d) => { if (alive) setDetail(d); })
      .catch(() => { if (alive) { setDetail(null); setDetailError(true); } })
      .finally(() => { if (alive) setDetailLoading(false); });
    return () => { alive = false; };
  }, [hasStudent, studentId, paymentsVersion]);

  const [activeTab, setActiveTab] = useState<TabKey>("groups");
  const [editOpen, setEditOpen] = useState(false);
  const [smsOpen, setSmsOpen] = useState(false);
  const [removeCtx, setRemoveCtx] = useState<{ groupId: number | null } | null>(null);
  const [removing, setRemoving] = useState(false);
  const [addToGroupOpen, setAddToGroupOpen] = useState(false);
  const [moveBranchOpen, setMoveBranchOpen] = useState(false);
  const [addPaymentOpen, setAddPaymentOpen] = useState(false);
  const [moneyOut, setMoneyOut] = useState<"writeoff" | "refund" | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [freezeOpen, setFreezeOpen] = useState(false);

  const payments = useMemo(() => detail?.payments ?? [], [detail]);

  const joinableGroups = useMemo(() => {
    const joined = new Set((student?.groups ?? []).map((g) => g.groupId));
    return apiGroups
      .filter((g) => g.status === "Active" && !joined.has(g.id))
      .map((g) => ({ value: String(g.id), label: `${g.name}: ${g.course.name} ${g.teacher.fullName} (${g.days} • ${g.lessonStartTime})` }));
  }, [apiGroups, student]);

  const history = useMemo((): HistoryItem[] => {
    if (!student) return [];
    const items: HistoryItem[] = [{ key: "created", title: "Student created", lines: [student.fullName], at: student.createdAt }];
    for (const g of student.groups) {
      items.push({ key: `g${g.groupId}`, title: "Added to group", lines: [g.name, g.course.name], at: g.joinedAt });
    }
    for (const p of payments) {
      items.push({
        key: `p${p.id}`, title: "Payment received", lines: [`${money(p.amount)} • ${p.method}`, ...(p.comment ? [p.comment] : [])], at: p.date,
      });
    }
    return items.sort((a, b) => b.at.localeCompare(a.at));
  }, [student, payments]);

  const reloadPayments = useCallback(() => setPaymentsVersion((v) => v + 1), []);

  if (!student && loading) {
    return <Box sx={{ p: 4, display: "grid", placeItems: "center" }}><CircularProgress size={28} /></Box>;
  }

  const BackButton = (
    <Button
      startIcon={<IoArrowBack />}
      onClick={() => navigate("/students")}
      sx={{ mb: 2, textTransform: "none", color: "var(--primary)", fontWeight: 600, fontSize: 14, "&:hover": { background: "var(--primary-tint)" } }}
    >
      Back to Students
    </Button>
  );

  if (!student) {
    return (
      <Box sx={{ p: PAGE_PX }}>
        {BackButton}
        <Paper sx={{ p: 3, borderRadius: 4, border: "1px solid var(--border)", color: "var(--muted)" }}>
          {loadError ? (
            <Stack direction="row" alignItems="center" gap={2} flexWrap="wrap">
              <span>{loadError}</span>
              <Button size="small" variant="outlined" onClick={() => void refresh()}>Retry</Button>
            </Stack>
          ) : (
            "Student not found."
          )}
        </Paper>
      </Box>
    );
  }

  const groupRefs = student.groups.map((g) => ({ id: g.groupId, name: g.name }));
  const groupsLabel = student.groups.map((g) => g.name).join(", ");

  /* ── amallar ── */
  const handleEditSubmit = (v: StudentFormValues) =>
    mutate(() => studentsApi.update(student.id, toStudentPayload(v, false)), "O'quvchi yangilandi");

  const handleRemoveConfirm = async (c: RemoveChoice) => {
    setRemoving(true);
    try {
      if (c.mode === "delete") {
        if (await deleteStudents([student.id])) {
          setRemoveCtx(null);
          navigate("/students", { replace: true });
        }
        return;
      }
      const targets = c.scope === "all" ? student.groups.map((g) => g.groupId) : c.groupId ? [c.groupId] : [];
      const ok = await mutate(async () => {
        for (const gid of targets) await groupsApi.removeStudent(gid, student.id);
        if (c.note) {
          const line = `${localISO()}: ${c.note}`;
          await studentsApi.update(student.id, { comment: student.comment ? `${student.comment}\n${line}` : line });
        }
      }, "O'quvchi guruhdan chiqarildi");
      if (ok) setRemoveCtx(null);
    } finally {
      setRemoving(false);
    }
  };

  const handleFreezeConfirm = async () => {
    if (await updateStudent(student.id, { active: !student.active })) setFreezeOpen(false);
  };

  const handleMoneyOut = (kind: "writeoff" | "refund") => async (d: { amount: number; date: string; comment: string; groupId: number | null }) => {
    const ok = await mutate(async () => {
      await paymentsApi.createWithdrawal({
        studentId: student.id, amount: d.amount, date: d.date,
        ...(d.groupId ? { groupId: d.groupId } : {}), ...(d.comment ? { comment: d.comment } : {}),
        ...(kind === "refund" && !d.comment ? { comment: "Refund" } : {}),
      });
      if (kind === "refund") {
        try {
          await expensesApi.create({
            title: `Refund — ${student.fullName}`, category: "Other", amount: d.amount, date: d.date,
            comment: d.comment || null, payee: student.fullName, method: "Cash", kind: "refund",
          });
        } catch (e) {
          await refresh();
          throw e;
        }
      }
    }, kind === "refund" ? "Pul qaytarildi" : "Hisobdan yechildi");
    if (ok) reloadPayments();
    return ok;
  };

  const handlePrint = (p: PaymentItem) => {
    if (!printReceipt(student.fullName, p)) toast("Brauzer oynani blokladi — popup'larga ruxsat bering", "warning");
  };

  const editInitial: Partial<StudentFormValues> = {
    name: student.fullName,
    phone: student.phone,
    phone2: student.phone2 ?? "",
    dob: student.dob ?? "",
    gender: student.gender === "Male" || student.gender === "Female" ? student.gender : "",
    comment: student.comment ?? "",
  };

  return (
    <Box sx={{ p: PAGE_PX, minHeight: "100%" }}>
      {BackButton}

      <Box
        sx={{
          display: "grid", gap: 3, alignItems: "start", maxWidth: 1400,
          gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "320px minmax(0, 1fr)" },
        }}
      >
        <SideCard
          student={student}
          canManage={perms.canManage}
          canPay={perms.canPay}
          onEdit={() => setEditOpen(true)}
          onDelete={() => setRemoveCtx({ groupId: contextGroupId })}
          onSms={() => setSmsOpen(true)}
          onAddToGroup={() => setAddToGroupOpen(true)}
          onMoveBranch={() => setMoveBranchOpen(true)}
          onAddPayment={() => setAddPaymentOpen(true)}
          onReturnMoney={() => setMoneyOut("refund")}
          onWriteOff={() => setMoneyOut("writeoff")}
          onEditNote={() => setNoteOpen(true)}
        />

        <Paper sx={{ borderRadius: 4, border: "1px solid var(--border)", overflow: "hidden", minWidth: 0 }}>
          <Tabs
            value={activeTab}
            onChange={(_, v: TabKey) => setActiveTab(v)}
            variant="scrollable"
            scrollButtons="auto"
            allowScrollButtonsMobile
            sx={{
              px: { xs: 0.5, sm: 2 },
              borderBottom: "1px solid var(--border)",
              "& .MuiTab-root": { textTransform: "none", fontSize: 14, fontWeight: 500, color: "var(--muted)", minHeight: 48 },
              "& .Mui-selected": { color: "var(--ink)", fontWeight: 600 },
              "& .MuiTabs-indicator": { bgcolor: "var(--ink)", height: 2 },
            }}
          >
            {TABS.map((t) => <Tab key={t.key} value={t.key} label={t.label} disableRipple />)}
          </Tabs>

          <Box sx={{ p: { xs: 1.5, sm: 2.5 } }}>
            {activeTab === "groups" && (
              <>
                {student.groups.length === 0 ? (
                  <EmptyState
                    title="No groups yet"
                    action={perms.canManage ? (
                      <Button variant="outlined" size="small" startIcon={<FiUsers size={14} />} onClick={() => setAddToGroupOpen(true)}>Add to group</Button>
                    ) : undefined}
                  />
                ) : student.groups.map((g) => (
                  <GroupCard
                    key={g.groupId}
                    group={g}
                    studentActive={student.active}
                    teacherUid={teachers.find((t) => t.id === g.teacher.id)?.uid}
                    canManage={perms.canManage}
                    onOpen={() => navigate(`/groups/${g.groupId}`)}
                    onToggleFreeze={() => setFreezeOpen(true)}
                    onRemove={() => setRemoveCtx({ groupId: g.groupId })}
                  />
                ))}
                <MonthlyBalance balance={student.balance} />
                <PaymentsTable payments={payments} loading={detailLoading} error={detailError} onPrint={handlePrint} />
              </>
            )}
            {activeTab === "comments" && (
              student.comment ? (
                <Box sx={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 2, p: 2, whiteSpace: "pre-line", fontSize: 14, color: "var(--text)", wordBreak: "break-word" }}>
                  {student.comment}
                </Box>
              ) : (
                <EmptyState
                  title="No comments yet"
                  action={perms.canManage ? <Button variant="outlined" size="small" onClick={() => setNoteOpen(true)}>Add new note</Button> : undefined}
                />
              )
            )}
            {activeTab === "history" && <HistoryTab items={history} />}
            {(activeTab === "calls" || activeTab === "sms" || activeTab === "leads") && (
              <EmptyState title="No data available" />
            )}
          </Box>
        </Paper>
      </Box>

      {/* ── Modals ── */}
      {perms.canManage && (
        <StudentFormDrawer
          open={editOpen}
          mode="edit"
          initial={editInitial}
          onClose={() => setEditOpen(false)}
          onSubmit={handleEditSubmit}
        />
      )}

      <SendSmsModal open={smsOpen} onClose={() => setSmsOpen(false)} selectedCount={1} recipientLabel="student" />

      <RemoveStudentDialog
        open={removeCtx !== null}
        onClose={() => setRemoveCtx(null)}
        studentName={student.fullName}
        groups={groupRefs}
        defaultGroupId={removeCtx?.groupId}
        busy={removing}
        onConfirm={(c) => void handleRemoveConfirm(c)}
      />

      <ConfirmDialog
        open={freezeOpen}
        title={student.active ? "Make Frozen" : "Activate"}
        danger={false}
        confirmLabel={student.active ? "Make Frozen" : "Activate"}
        onClose={() => setFreezeOpen(false)}
        onConfirm={() => void handleFreezeConfirm()}
      >
        {student.active
          ? "The student will become inactive in all groups. You can activate them again at any time."
          : "The student will become active again in all groups."}
      </ConfirmDialog>

      <PickerModal
        open={addToGroupOpen}
        onClose={() => setAddToGroupOpen(false)}
        title="Add student to group"
        placeholder="Select group"
        options={joinableGroups}
        submitLabel="Add student to group"
        onSubmit={(gid) => addStudentToGroup(Number(gid), student.id)}
      />

      <PickerModal
        open={moveBranchOpen}
        onClose={() => setMoveBranchOpen(false)}
        title="Move to other branch"
        placeholder="Select branch"
        options={branches.filter((b) => b.name !== student.branch?.name).map((b) => ({ value: b.name, label: b.name }))}
        submitLabel="Move to other branch"
        onSubmit={(b) => updateStudent(student.id, { branch: b })}
      />

      {perms.canPay && (
        <PaymentDrawer
          open={addPaymentOpen}
          onClose={() => setAddPaymentOpen(false)}
          student={{ id: student.id, name: student.fullName, balance: student.balance }}
          groupsLabel={groupsLabel || undefined}
          onPaid={reloadPayments}
        />
      )}

      <MoneyOutModal
        open={moneyOut !== null}
        onClose={() => setMoneyOut(null)}
        kind={moneyOut ?? "writeoff"}
        balance={student.balance}
        groups={groupRefs}
        onSubmit={handleMoneyOut(moneyOut ?? "writeoff")}
      />

      <NoteModal
        open={noteOpen}
        onClose={() => setNoteOpen(false)}
        initial={student.comment ?? ""}
        onSubmit={(text) => mutate(() => studentsApi.update(student.id, { comment: text.trim() || null }), "Eslatma saqlandi")}
      />
    </Box>
  );
};
