// src/pages/groups/SingleGroup.tsx

import {
  Box, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, List,
  ListItem, ListItemText, Menu, MenuItem, Paper, Select, Stack, Tab, Tabs, TextField, Tooltip, Typography, Button,
} from "@mui/material";
import { useNavigate, useParams } from "react-router-dom";
import { useState, useRef, useEffect, useMemo, type ReactNode } from "react";
import {
  MdEdit, MdDelete, MdEmail, MdClose, MdAcUnit, MdPayment, MdFlag, MdGroup, MdRemoveCircleOutline, MdAlarm,
  MdDownload, MdPlayCircleOutline,
} from "react-icons/md";
import { IoArrowBack } from "react-icons/io5";
import * as XLSX from "xlsx";
import { GoPlus } from "react-icons/go";
import { BsThreeDotsVertical } from "react-icons/bs";
import { type Student, formatDate } from "../../types/crm";
import { useData } from "../../Context/DataContext";
import { useToast } from "../../Context/ToastContext";
import { errorMessage, groupsApi, studentsApi } from "../../api";
import { SendSmsModal } from "../../components/SendSmsModal";

import { AddStudentDrawer } from "./AddStudentDrawer/AddStudentDrawer";
import { ReminderDrawer } from "./ReminderDrawer/ReminderDrawer";
import { GroupFormDrawer } from "../Groups/GroupFormDrawer";
import { ConfirmDialog, EmptyState, PaymentDrawer, RemoveStudentDialog, type RemoveChoice } from "../Students/SharedUi";
import { fmtMoney, localISO, PAGE_PX, safeFileName, usePermissions } from "../Students/shared";

import { Attendance } from "./tabs/Attendance";
import { Grade } from "./tabs/Grade";
import { OnlineLessons } from "./tabs/OnlineLessons";
import { DiscountPrices } from "./tabs/DiscountPrices";
import { Exams } from "./tabs/Exams";
import { History } from "./tabs/History";
import { Comments } from "./tabs/Comments";

const TABS = [
  "Attendance", "Grade", "Online lessons and materials",
  "Discount prices", "Exams", "History", "Comments",
];

type GroupStudent = Student & {
  balance?: number;
  archived?: boolean;
  addedAt?: string;
};

const enrichStudents = (list: Student[]): GroupStudent[] =>
  list.map((s) => ({
    ...s,
    balance: s.balance ?? 0,
    archived: s.enrolled === false,
    addedAt: s.joinedAt ? formatDate(s.joinedAt.slice(0, 10)) : undefined,
  }));

const appendNote = (existing: string | null | undefined, line: string) =>
  existing ? `${existing}\n${line}` : line;

/* ══════════════════════════════════════════
   Student Hover Card
══════════════════════════════════════════ */
interface StudentCardData {
  id: number;
  name: string;
  phone: string;
  active: boolean;
  archived: boolean;
  balance?: number;
  addedAt?: string;
}

const StudentHoverCard = ({
  student,
  anchorEl,
  onClose,
  onGoToProfile,
}: {
  student: StudentCardData | null;
  anchorEl: HTMLElement | null;
  onClose: () => void;
  onGoToProfile: () => void;
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  useEffect(() => {
    if (!anchorEl || !student) return;
    const rect = anchorEl.getBoundingClientRect();
    const cardWidth = 300;
    let left = rect.right + 10;
    if (left + cardWidth > window.innerWidth - 12) left = rect.left - cardWidth - 10;
    left = Math.max(8, left);
    setPos({ top: Math.max(8, Math.min(rect.top, window.innerHeight - 340)), left });
  }, [anchorEl, student]);

  useEffect(() => {
    if (!student) return;
    const handler = (e: MouseEvent) => {
      if (
        cardRef.current && !cardRef.current.contains(e.target as Node) &&
        anchorEl && !anchorEl.contains(e.target as Node)
      ) onClose();
    };
    document.addEventListener("mousemove", handler);
    return () => document.removeEventListener("mousemove", handler);
  }, [student, anchorEl, onClose]);

  if (!student || !anchorEl) return null;

  const balance = student.balance ?? 0;
  const isDebtor = balance < 0;
  const isFrozen = !student.active && !student.archived;
  const statusLabel = student.archived ? "Archived" : student.active ? "Active (Learns)" : "Frozen (paused)";

  return (
    <Box
      ref={cardRef}
      sx={{
        position: "fixed",
        top: pos.top, left: pos.left,
        zIndex: 1500,
        width: "min(300px, calc(100vw - 16px))",
        bgcolor: "var(--surface)",
        border: "1px solid var(--border)",
        borderRadius: 3,
        boxShadow: "var(--shadow-md)",
        p: "16px 20px 12px",
        animation: "fadeInCard 0.15s ease",
        "@keyframes fadeInCard": {
          from: { opacity: 0, transform: "translateX(6px)" },
          to: { opacity: 1, transform: "translateX(0)" },
        },
      }}
    >
      <Box sx={{ mb: 1.5 }}>
        <Stack direction="row" alignItems="baseline" gap={1} flexWrap="wrap">
          <Typography component="span" fontSize={15} fontWeight={700} color="var(--ink)">{student.name}</Typography>
          <Typography component="span" fontSize={12} color="var(--muted)">{`(id:${student.id})`}</Typography>
        </Stack>
        <Typography fontSize={12} color="var(--muted)" mt={0.25}>{statusLabel}</Typography>
        {isDebtor && (
          <Box component="span" sx={{ display: "inline-block", mt: 0.75, bgcolor: "#e53935", color: "#fff", fontSize: 11, fontWeight: 600, borderRadius: 5, px: 1.25, py: 0.4 }}>
            Debtor
          </Box>
        )}
      </Box>

      {isFrozen && (
        <Box
          sx={{
            bgcolor: isDebtor ? "rgba(229,57,53,0.1)" : "rgba(67,160,71,0.1)",
            border: `1px solid ${isDebtor ? "rgba(229,57,53,0.35)" : "rgba(67,160,71,0.35)"}`,
            borderRadius: 2.5, px: 1.75, py: 1.5, mb: 1.5,
          }}
        >
          <Typography fontSize={11} color="var(--muted)" fontWeight={600} sx={{ textTransform: "uppercase", letterSpacing: 0.4, mb: 0.75 }}>
            {isDebtor ? "Qarzdorlik" : "Balans"}
          </Typography>
          <Typography fontSize={18} fontWeight={700} sx={{ color: isDebtor ? "#e53935" : "#43a047" }}>
            {`${balance > 0 ? "+" : ""}${fmtMoney(balance)} UZS`}
          </Typography>
        </Box>
      )}

      <Divider sx={{ mb: 1.25 }} />

      <Box sx={{ mb: 1.25 }}>
        <Typography fontSize={11} color="var(--muted)" mb={0.25}>Phone</Typography>
        <Typography fontSize={13} color="var(--ink)" fontWeight={500}>{student.phone}</Typography>
      </Box>

      {!isFrozen && (
        <>
          <Divider sx={{ mb: 1.25 }} />
          <Box sx={{ mb: 1.25 }}>
            <Typography fontSize={11} color="var(--muted)" mb={0.5}>Balance</Typography>
            {balance !== 0 ? (
              <Box component="span" sx={{ display: "inline-block", bgcolor: isDebtor ? "#e53935" : "#43a047", color: "#fff", fontSize: 12, fontWeight: 600, borderRadius: 5, px: 1.25, py: 0.4 }}>
                {`${balance > 0 ? "+" : ""}${fmtMoney(balance)} UZS`}
              </Box>
            ) : (
              <Typography fontSize={12} color="var(--muted)">—</Typography>
            )}
          </Box>
        </>
      )}

      {student.addedAt && (
        <>
          <Divider sx={{ mb: 1.25 }} />
          <Box sx={{ mb: 1.75 }}>
            <Typography fontSize={11} color="var(--muted)" mb={0.25}>Added at</Typography>
            <Typography fontSize={13} color="var(--ink)">{student.addedAt}</Typography>
          </Box>
        </>
      )}

      <Box sx={{ textAlign: "right" }}>
        <Box
          component="span" role="link" tabIndex={0}
          onClick={onGoToProfile}
          onKeyDown={(e) => { if (e.key === "Enter") onGoToProfile(); }}
          sx={{ fontSize: 13, color: "var(--primary)", cursor: "pointer", fontWeight: 600, "&:hover": { textDecoration: "underline" } }}
        >
          Go to profile →
        </Box>
      </Box>
    </Box>
  );
};

/* ══════════════════════════════════════════
   Kichik dialoglar
══════════════════════════════════════════ */
const DialogHeader = ({ children, onClose, icon }: { children: ReactNode; onClose: () => void; icon?: ReactNode }) => (
  <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, pb: 1 }}>
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
      {icon}
      <Typography component="span" fontWeight={600} fontSize={16} sx={{ wordBreak: "break-word" }}>{children}</Typography>
    </Box>
    <IconButton size="small" onClick={onClose} aria-label="Close" sx={{ color: "var(--muted)" }}>
      <MdClose size={18} />
    </IconButton>
  </DialogTitle>
);

const dialogPaperSx = { borderRadius: 3, m: { xs: 2, sm: 4 } } as const;

/** Muzlatish: izoh ixtiyoriy va o'quvchi eslatmasiga yoziladi */
const FreezeDialog = ({
  open, onClose, studentName, onConfirm,
}: { open: boolean; onClose: () => void; studentName: string; onConfirm: (comment: string) => Promise<boolean> }) => {
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setComment(""); }, [open]);

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="xs" PaperProps={{ sx: dialogPaperSx }}>
      <DialogHeader onClose={onClose} icon={<MdAcUnit size={20} color="var(--primary)" />}>
        {`Make Frozen — ${studentName}`}
      </DialogHeader>
      <DialogContent sx={{ pt: 1.5 }}>
        <Typography fontSize={13} color="var(--muted)" mb={1.5}>
          The student will become inactive in all groups. You can activate them again at any time.
        </Typography>
        <Typography fontSize={13} fontWeight={500} color="var(--text)" mb={0.8}>Comment</Typography>
        <TextField
          fullWidth size="small" multiline minRows={3} placeholder="Freeze sababini kiriting..."
          value={comment} onChange={(e) => setComment(e.target.value)}
          sx={{ "& .MuiOutlinedInput-root": { borderRadius: "8px", fontSize: 13 } }}
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
        <Button onClick={onClose} disabled={busy} sx={{ color: "var(--muted)" }}>Cancel</Button>
        <Button
          variant="contained" disabled={busy} sx={{ borderRadius: "8px", fontWeight: 600 }}
          onClick={async () => {
            setBusy(true);
            try { if (await onConfirm(comment.trim())) onClose(); } finally { setBusy(false); }
          }}
        >
          {busy ? "Saving..." : "Muzlatish"}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

/** Boshqa guruhga ko'chirish */
const MoveDialog = ({
  open, onClose, studentName, targets, onConfirm,
}: {
  open: boolean; onClose: () => void; studentName: string;
  targets: Array<{ id: number; name: string }>;
  onConfirm: (groupId: number) => Promise<boolean>;
}) => {
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setTarget(""); }, [open]);

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="xs" PaperProps={{ sx: dialogPaperSx }}>
      <DialogHeader onClose={onClose}>{`Move — ${studentName}`}</DialogHeader>
      <DialogContent sx={{ pt: 1.5 }}>
        <TextField
          select fullWidth size="small" value={target} onChange={(e) => setTarget(e.target.value)}
          SelectProps={{ displayEmpty: true }}
          sx={{ "& .MuiOutlinedInput-root": { borderRadius: "8px", fontSize: 14 } }}
        >
          <MenuItem value="" disabled>Select group</MenuItem>
          {targets.length === 0 && <MenuItem disabled>No groups found</MenuItem>}
          {targets.map((g) => <MenuItem key={g.id} value={String(g.id)}>{g.name}</MenuItem>)}
        </TextField>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} disabled={busy} sx={{ color: "var(--muted)" }}>Cancel</Button>
        <Button
          variant="contained" disabled={!target || busy} sx={{ borderRadius: "8px", fontWeight: 600 }}
          onClick={async () => {
            setBusy(true);
            try { if (await onConfirm(Number(target))) onClose(); } finally { setBusy(false); }
          }}
        >
          {busy ? "Saving..." : "Move"}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

/** O'quvchiga eslatma (izoh) qo'shish — o'quvchi kartasidagi izohga sana bilan yoziladi */
const NoteDialog = ({
  open, onClose, studentName, onSave,
}: { open: boolean; onClose: () => void; studentName: string; onSave: (note: string) => Promise<boolean> }) => {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setNote(""); }, [open]);

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm" PaperProps={{ sx: dialogPaperSx }}>
      <DialogHeader onClose={onClose}>Add new note</DialogHeader>
      <DialogContent sx={{ pt: 1.5 }}>
        <Stack gap={2}>
          <TextField label="Student" size="small" fullWidth value={studentName} InputProps={{ readOnly: true }} />
          <TextField
            label="Note" size="small" fullWidth multiline minRows={4} placeholder="Enter note..." autoFocus
            value={note} onChange={(e) => setNote(e.target.value)}
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} disabled={busy} sx={{ color: "var(--muted)" }}>Cancel</Button>
        <Button
          variant="contained" disabled={!note.trim() || busy} sx={{ borderRadius: 999, px: 4 }}
          onClick={async () => {
            setBusy(true);
            try { if (await onSave(note.trim())) onClose(); } finally { setBusy(false); }
          }}
        >
          {busy ? "Saving..." : "Save"}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

/* ══════════════════════════════════════════
   Asosiy sahifa
══════════════════════════════════════════ */
export const SingleGroup = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const perms = usePermissions();
  const [tabIndex, setTabIndex] = useState(0);
  const [sortBy, setSortBy] = useState("By A-Z");

  const {
    groups, apiGroups, apiStudents, teachers, loading, loadError, refresh, mutate,
    deleteGroup, updateStudent, deleteStudents, addStudentToGroup,
  } = useData();
  const group = groups.find((g) => g.id === Number(id));
  const teacher = group ? teachers.find((t) => t.id === group.teacherId) : undefined;
  const students = useMemo(() => enrichStudents(group?.students ?? []), [group]);
  const [showArchived, setShowArchived] = useState(false);

  // Student dot menu
  const [menuAnchor, setMenuAnchor] = useState<null | HTMLElement>(null);
  const [selectedStudent, setSelectedStudent] = useState<GroupStudent | null>(null);

  // Student hover card
  const [hoverStudent, setHoverStudent] = useState<StudentCardData | null>(null);
  const [hoverAnchorEl, setHoverAnchorEl] = useState<HTMLElement | null>(null);
  const hoverTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const leaveTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (hoverTimeout.current) clearTimeout(hoverTimeout.current);
    if (leaveTimeout.current) clearTimeout(leaveTimeout.current);
  }, []);

  // Drawers / dialogs
  const [editOpen, setEditOpen] = useState(false);
  const [smsOpen, setSmsOpen] = useState(false);
  const [addStudentOpen, setAddStudentOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletingGroup, setDeletingGroup] = useState(false);
  const [freezeOpen, setFreezeOpen] = useState(false);
  const [activateOpen, setActivateOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);

  // Tanlangan o'quvchi hozir a'zo bo'lgan guruhlar (olib tashlash/ko'chirish dialoglari uchun)
  const studentGroups = useMemo(
    () => (selectedStudent
      ? apiGroups.filter((g) => g.students.some((s) => s.id === selectedStudent.id && s.enrolled)).map((g) => ({ id: g.id, name: g.name }))
      : []),
    [apiGroups, selectedStudent],
  );
  const moveTargets = useMemo(
    () => apiGroups
      .filter((g) => g.id !== Number(id) && g.status === "Active" && !studentGroups.some((sg) => sg.id === g.id))
      .map((g) => ({ id: g.id, name: g.name })),
    [apiGroups, id, studentGroups],
  );
  const excludeIds = useMemo(() => students.filter((s) => !s.archived).map((s) => s.id), [students]);

  if (!group && loading) return <Box p={4} sx={{ display: "grid", placeItems: "center" }}><CircularProgress size={28} /></Box>;

  if (!group) {
    return (
      <Box sx={{ p: PAGE_PX }}>
        <Button startIcon={<IoArrowBack />} onClick={() => navigate("/groups")} sx={{ mb: 2, textTransform: "none", fontWeight: 600 }}>
          Groups
        </Button>
        <Typography>{loadError ?? "Group not found."}</Typography>
        {loadError && <Button size="small" variant="outlined" sx={{ mt: 1.5 }} onClick={() => void refresh()}>Retry</Button>}
      </Box>
    );
  }

  const visibleStudents = students.filter((s) => showArchived || !s.archived);

  const sortedStudents = [...visibleStudents].sort((a, b) =>
    sortBy === "By A-Z" ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name)
  );

  const archivedCount = students.filter((s) => s.archived).length;
  const activeStudents = students.filter((s) => !s.archived);

  const handleOpenMenu = (e: React.MouseEvent<HTMLElement>, student: GroupStudent) => {
    e.stopPropagation();
    setMenuAnchor(e.currentTarget);
    setSelectedStudent(student);
  };
  const handleCloseMenu = () => setMenuAnchor(null);

  // Go to profile — uid format: groupId-studentId
  const handleGoToProfile = (studentId: number) => {
    setHoverStudent(null);
    setHoverAnchorEl(null);
    navigate(`/students/${group.id}-${studentId}`);
  };

  // Hover handlers (faqat sichqoncha bor qurilmalarda)
  const canHover = () => typeof window.matchMedia === "function" && window.matchMedia("(hover: hover)").matches;

  const handleStudentMouseEnter = (e: React.MouseEvent<HTMLElement>, student: GroupStudent) => {
    if (!canHover()) return;
    if (leaveTimeout.current) clearTimeout(leaveTimeout.current);
    if (hoverTimeout.current) clearTimeout(hoverTimeout.current);
    const target = e.currentTarget;
    hoverTimeout.current = setTimeout(() => {
      setHoverStudent({
        id: student.id,
        name: student.name,
        phone: student.phone,
        active: student.active,
        archived: Boolean(student.archived),
        balance: student.balance,
        addedAt: student.addedAt,
      });
      setHoverAnchorEl(target);
    }, student.active ? 200 : 80);
  };

  const handleStudentMouseLeave = () => {
    if (hoverTimeout.current) clearTimeout(hoverTimeout.current);
    leaveTimeout.current = setTimeout(() => {
      setHoverStudent(null);
      setHoverAnchorEl(null);
    }, 300);
  };

  const handleHoverCardMouseEnter = () => {
    if (leaveTimeout.current) clearTimeout(leaveTimeout.current);
  };

  const handleHoverCardMouseLeave = () => {
    leaveTimeout.current = setTimeout(() => {
      setHoverStudent(null);
      setHoverAnchorEl(null);
    }, 250);
  };

  const commentOf = (studentId: number) => apiStudents.find((s) => s.id === studentId)?.comment ?? null;

  // Muzlatish/faollashtirish o'quvchi holatini (active) o'zgartiradi — o'quvchining hamma guruhlarida
  const handleFreezeConfirm = (comment: string) => {
    if (!selectedStudent) return Promise.resolve(false);
    const sid = selectedStudent.id;
    return mutate(
      () => studentsApi.update(sid, {
        active: false,
        ...(comment ? { comment: appendNote(commentOf(sid), `${localISO()}: ${comment}`) } : {}),
      }),
      "O'quvchi muzlatildi",
    );
  };

  const handleActivateConfirm = async () => {
    if (selectedStudent && (await updateStudent(selectedStudent.id, { active: true }))) setActivateOpen(false);
  };

  const handleActivateArchived = () => {
    if (selectedStudent) void addStudentToGroup(group.id, selectedStudent.id);
    handleCloseMenu();
  };

  const handleMove = (targetId: number) => {
    if (!selectedStudent) return Promise.resolve(false);
    const sid = selectedStudent.id;
    return mutate(async () => {
      await groupsApi.addStudent(targetId, sid);
      try {
        await groupsApi.removeStudent(group.id, sid);
      } catch (e) {
        await refresh(); // qo'shildi, lekin eski guruhdan chiqarilmadi — holatni yangilaymiz
        throw e;
      }
    }, "O'quvchi ko'chirildi");
  };

  const handleSaveNote = (note: string) => {
    if (!selectedStudent) return Promise.resolve(false);
    const sid = selectedStudent.id;
    return mutate(
      () => studentsApi.update(sid, { comment: appendNote(commentOf(sid), `${localISO()}: ${note}`) }),
      "Eslatma saqlandi",
    );
  };

  const handleRemoveConfirm = async (c: RemoveChoice) => {
    if (!selectedStudent) return;
    const sid = selectedStudent.id;
    setRemoving(true);
    try {
      if (c.mode === "delete") {
        if (await deleteStudents([sid])) setRemoveOpen(false);
        return;
      }
      const targets = c.scope === "all" ? studentGroups.map((g) => g.id) : [c.groupId ?? group.id];
      const ok = await mutate(async () => {
        try {
          for (const gid of targets) await groupsApi.removeStudent(gid, sid);
        } catch (e) {
          await refresh(); // qisman bajarilgan bo'lishi mumkin — ro'yxatni yangilaymiz
          throw e;
        }
        if (c.note) await studentsApi.update(sid, { comment: appendNote(commentOf(sid), `${localISO()}: ${c.note}`) });
      }, "O'quvchi guruhdan chiqarildi");
      if (ok) setRemoveOpen(false);
    } finally {
      setRemoving(false);
    }
  };

  const handleDeleteGroup = async () => {
    setDeletingGroup(true);
    try {
      if (await deleteGroup(group.id)) navigate("/groups");
    } finally {
      setDeletingGroup(false);
    }
  };

  const handleExportExcel = () => {
    try {
      const data = sortedStudents.map((s, i) => ({
        "#": i + 1,
        Name: s.name,
        Phone: s.phone,
        Status: s.archived ? "Archived" : s.active ? "Active" : "Frozen",
        Balance: s.balance ?? 0,
      }));
      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Students");
      XLSX.writeFile(wb, `${safeFileName(group.name, "group")}-students.xlsx`);
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  const isSelectedArchived = Boolean(selectedStudent?.archived);
  const isSelectedFrozen = selectedStudent ? !selectedStudent.active && !selectedStudent.archived : false;

  // Menyu bandlari (rolga qarab)
  const menuItems: Array<{ key: string; label: string; icon: ReactNode; color?: string; onClick: () => void }> = [];
  if (selectedStudent && perms.canManage) {
    if (isSelectedArchived) {
      menuItems.push({ key: "activate", label: "Activate", icon: <MdPlayCircleOutline size={17} />, color: "var(--primary)", onClick: handleActivateArchived });
    } else if (isSelectedFrozen) {
      menuItems.push({ key: "activate", label: "Activate", icon: <MdPlayCircleOutline size={17} />, color: "var(--primary)", onClick: () => { handleCloseMenu(); setActivateOpen(true); } });
    } else {
      menuItems.push({ key: "freeze", label: "Make Frozen", icon: <MdAcUnit size={17} />, color: "var(--primary)", onClick: () => { handleCloseMenu(); setFreezeOpen(true); } });
    }
  }
  if (selectedStudent && !isSelectedArchived) {
    if (perms.canPay) menuItems.push({ key: "pay", label: "Add payment", icon: <MdPayment size={17} />, onClick: () => { handleCloseMenu(); setPaymentOpen(true); } });
    if (perms.canManage) {
      menuItems.push({ key: "note", label: "Add new note", icon: <MdFlag size={17} />, onClick: () => { handleCloseMenu(); setNoteOpen(true); } });
      menuItems.push({ key: "move", label: "Move student to group", icon: <MdGroup size={17} />, onClick: () => { handleCloseMenu(); setMoveOpen(true); } });
      menuItems.push({ key: "remove", label: "Remove from group", icon: <MdRemoveCircleOutline size={17} />, color: "#ef4444", onClick: () => { handleCloseMenu(); setRemoveOpen(true); } });
    }
    menuItems.push({ key: "reminder", label: "Reminders", icon: <MdAlarm size={17} />, onClick: () => { handleCloseMenu(); setReminderOpen(true); } });
  }

  const noMarkAccess = perms.isAccountant;

  const leftIconBtn = (label: string, icon: ReactNode, onClick: () => void) => (
    <Tooltip title={label} placement="left">
      <IconButton size="small" aria-label={label} onClick={onClick} sx={{ border: "1px solid var(--border)", borderRadius: 2 }}>
        {icon}
      </IconButton>
    </Tooltip>
  );

  return (
    <Box sx={{ minHeight: "100%", bgcolor: "transparent" }}>
      {/* PAGE TITLE */}
      <Stack direction="row" alignItems="center" flexWrap="wrap" columnGap={1.5} rowGap={0.5} sx={{ px: PAGE_PX, pt: { xs: 2, sm: 3 }, pb: 2 }}>
        <IconButton size="small" aria-label="Back" onClick={() => navigate("/groups")} sx={{ color: "var(--muted)" }}>
          <IoArrowBack size={20} />
        </IconButton>
        <Typography variant="h5" fontWeight={700} sx={{ fontSize: { xs: 18, sm: 24 }, wordBreak: "break-word" }}>
          {group.name}
        </Typography>
        <Typography variant="h5" color="text.secondary" sx={{ fontSize: { xs: 18, sm: 24 } }}>·</Typography>
        <Typography variant="h5" fontWeight={700} sx={{ fontSize: { xs: 18, sm: 24 } }}>{group.course}</Typography>
        <Typography variant="h5" color="text.secondary" sx={{ fontSize: { xs: 18, sm: 24 } }}>·</Typography>
        <Typography
          variant="h5" fontWeight={700}
          sx={{ fontSize: { xs: 18, sm: 24 }, cursor: teacher ? "pointer" : "default", color: "var(--primary)", "&:hover": { textDecoration: teacher ? "underline" : "none" } }}
          onClick={() => teacher && navigate(`/teachers/${teacher.id}`)}
        >
          {group.teacher}
        </Typography>
      </Stack>

      <Box
        sx={{
          display: "grid", gap: 2, px: PAGE_PX, pb: 3, alignItems: "start",
          gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "300px minmax(0, 1fr)" },
        }}
      >
        {/* ── LEFT PANEL ── */}
        <Paper sx={{ borderRadius: 3, p: 2.5, minWidth: 0 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1}>
            <Box sx={{ minWidth: 0 }}>
              <Typography fontSize={14}><b>Course:</b> {group.course}</Typography>
              <Typography fontSize={14}><b>Teacher:</b> {group.teacher}</Typography>
              <Typography fontSize={14}>
                <b>Price:</b> {group.price ? `${group.price.toLocaleString("ru-RU")} UZS` : "—"}
              </Typography>
              <Typography fontSize={14}><b>Time:</b> <span>{group.days}</span>{` · ${group.lessonStartTime}`}</Typography>
            </Box>

            <Stack spacing={1}>
              {perms.canManage && leftIconBtn("Edit group", <MdEdit size={16} color="var(--primary)" />, () => setEditOpen(true))}
              {perms.canDelete && leftIconBtn("Delete group", <MdDelete size={16} color="#e53935" />, () => setDeleteOpen(true))}
              {perms.canManage && leftIconBtn("Send SMS", <MdEmail size={16} color="#f57c00" />, () => setSmsOpen(true))}
              {perms.canManage && leftIconBtn("Add student", <GoPlus size={16} />, () => setAddStudentOpen(true))}
            </Stack>
          </Stack>

          <Divider sx={{ my: 1.5 }} />

          <Typography fontSize={14}><b>Rooms:</b> {group.room || "—"}</Typography>
          <Typography fontSize={14}><b>Room capacity:</b> {group.roomCapacity ?? "—"}</Typography>
          <Typography fontSize={14} mt={0.5}><b>Training dates:</b></Typography>
          <Typography fontSize={14}>{`${formatDate(group.startDate)} — ${formatDate(group.endDate)}`}</Typography>
          <Typography fontSize={12} color="text.secondary">{`(id: ${group.id})`}</Typography>

          {group.branch && (
            <Box mt={1}>
              <Typography fontSize={13} color="text.secondary">Branches:</Typography>
              <Chip label={group.branch} size="small" sx={{ mt: 0.5 }} />
            </Box>
          )}

          <Divider sx={{ my: 1.5 }} />

          <Select
            size="small" fullWidth value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            sx={{ mb: 1.5, fontSize: 14 }}
          >
            <MenuItem value="By A-Z">By A-Z</MenuItem>
            <MenuItem value="By Z-A">By Z-A</MenuItem>
          </Select>

          {/* Student list */}
          {sortedStudents.length === 0 ? (
            <Typography fontSize={13} color="text.secondary" sx={{ py: 2, textAlign: "center" }}>No students found</Typography>
          ) : (
            <List dense disablePadding>
              {sortedStudents.map((s, i) => {
                const isFrozen = !s.active && !s.archived;
                const isArchived = Boolean(s.archived);
                const isDebtor = (s.balance ?? 0) < 0;
                const hasMenu = perms.canManage || perms.canPay || !isArchived;
                return (
                  <ListItem
                    key={`${s.id}-${isArchived ? "arch" : "active"}`}
                    disablePadding
                    sx={{
                      py: 0.6,
                      borderRadius: 1.5,
                      cursor: "pointer",
                      transition: "background 0.15s",
                      opacity: isArchived ? 0.75 : 1,
                      "&:hover": { backgroundColor: isFrozen ? "rgba(6,182,212,0.12)" : "var(--surface-2)" },
                    }}
                    onMouseEnter={(e) => handleStudentMouseEnter(e, s)}
                    onMouseLeave={handleStudentMouseLeave}
                    onClick={() => handleGoToProfile(s.id)}
                    secondaryAction={hasMenu ? (
                      <IconButton
                        size="small"
                        aria-label="Actions"
                        onClick={(e) => { e.stopPropagation(); handleOpenMenu(e, s); }}
                      >
                        <BsThreeDotsVertical />
                      </IconButton>
                    ) : undefined}
                  >
                    <Typography fontSize={12} color="text.secondary" sx={{ minWidth: 22, flexShrink: 0 }}>
                      {i + 1}
                    </Typography>
                    {/* Qizil nuqta — qarzdor o'quvchi */}
                    <Box
                      title={isDebtor && !isArchived ? "Debtor" : undefined}
                      sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: isDebtor && !isArchived ? "#e53935" : "transparent", mx: 1, flexShrink: 0 }}
                    />
                    <ListItemText
                      primary={
                        <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                          <Typography
                            component="span"
                            fontSize={13}
                            fontWeight={500}
                            sx={{
                              display: "inline-block",
                              px: isFrozen ? 1 : 0,
                              py: isFrozen ? 0.35 : 0,
                              borderRadius: isFrozen ? "6px" : 0,
                              backgroundColor: isFrozen ? "rgba(6,182,212,0.22)" : "transparent",
                              color: isArchived ? "var(--muted)" : "var(--ink)",
                              textDecoration: isArchived ? "line-through" : "none",
                            }}
                          >
                            {s.name}
                          </Typography>
                          {isArchived && (
                            <Chip label="Archived" size="small" sx={{ height: 20, fontSize: 10 }} />
                          )}
                        </Box>
                      }
                      secondary={
                        <Typography fontSize={12} color="text.secondary" component="span" display="block">
                          {s.phone}
                        </Typography>
                      }
                      sx={{ my: 0, pr: 3 }}
                    />
                  </ListItem>
                );
              })}
            </List>
          )}

          <Box sx={{ mt: 2, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 1.5 }}>
            {archivedCount > 0 && (
              <Button
                variant="contained"
                size="small"
                onClick={() => setShowArchived((p) => !p)}
                sx={{ borderRadius: 999, textTransform: "none", fontSize: 12, fontWeight: 600, px: 2, py: 0.6, boxShadow: "none" }}
              >
                {showArchived ? "Hide archived students" : "Show archived students"}
              </Button>
            )}
            <Tooltip title="Export to Excel">
              <span>
                <IconButton
                  onClick={handleExportExcel}
                  aria-label="Export to Excel"
                  disabled={sortedStudents.length === 0}
                  sx={{
                    border: "2px solid #43a047",
                    color: "#43a047",
                    width: 44,
                    height: 44,
                    "&:hover": { bgcolor: "rgba(67,160,71,0.12)", borderColor: "#2e7d32", color: "#2e7d32" },
                  }}
                >
                  <MdDownload size={22} />
                </IconButton>
              </span>
            </Tooltip>
          </Box>
        </Paper>

        {/* ── RIGHT PANEL ── */}
        <Box sx={{ minWidth: 0 }}>
          <Paper sx={{ borderRadius: 3, overflow: "hidden" }}>
            <Tabs
              value={tabIndex}
              onChange={(_, v) => setTabIndex(v)}
              variant="scrollable"
              scrollButtons="auto"
              allowScrollButtonsMobile
              sx={{
                borderBottom: "1px solid var(--border)",
                "& .MuiTab-root": { fontSize: 13, textTransform: "none", minWidth: "auto", px: 2 },
              }}
            >
              {TABS.map((tab) => <Tab key={tab} label={tab} />)}
            </Tabs>
            <Box sx={{ p: { xs: 1.5, sm: 3 }, maxHeight: { md: "calc(100vh - 220px)" }, overflowY: { md: "auto" } }}>
              {tabIndex === 0 && (noMarkAccess
                ? <EmptyState title="Bu amal uchun ruxsat yo'q" />
                : <Attendance key={group.id} students={activeStudents} groupId={group.id} days={group.days} />)}
              {tabIndex === 1 && (noMarkAccess
                ? <EmptyState title="Bu amal uchun ruxsat yo'q" />
                : <Grade key={group.id} students={activeStudents} groupId={group.id} />)}
              {tabIndex === 2 && <OnlineLessons />}
              {tabIndex === 3 && <DiscountPrices key={group.id} students={students} groupId={group.id} />}
              {tabIndex === 4 && <Exams />}
              {tabIndex === 5 && (
                <History groupId={group.id} groupName={group.name} students={students} />
              )}
              {tabIndex === 6 && <Comments key={group.id} groupId={group.id} />}
            </Box>
          </Paper>
        </Box>
      </Box>

      {/* ══ STUDENT HOVER CARD ══ */}
      <div onMouseEnter={handleHoverCardMouseEnter} onMouseLeave={handleHoverCardMouseLeave}>
        <StudentHoverCard
          student={hoverStudent}
          anchorEl={hoverAnchorEl}
          onClose={() => { setHoverStudent(null); setHoverAnchorEl(null); }}
          onGoToProfile={() => {
            if (hoverStudent) handleGoToProfile(hoverStudent.id);
          }}
        />
      </div>

      {/* ══ STUDENT DOT MENU ══ */}
      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor) && menuItems.length > 0}
        onClose={handleCloseMenu}
        PaperProps={{ sx: { borderRadius: 2, minWidth: 220 } }}
      >
        {menuItems.map((item, i) => [
          i > 0 ? <Divider key={`d-${item.key}`} sx={{ my: 0.5 }} /> : null,
          <MenuItem
            key={item.key}
            onClick={item.onClick}
            sx={{ fontSize: 13, gap: 1.5, py: 1.2, color: item.color ?? "var(--text)", "& svg": { color: item.color ?? "var(--muted)" } }}
          >
            {item.icon}
            {item.label}
          </MenuItem>,
        ])}
      </Menu>

      {/* ══ FREEZE / ACTIVATE ══ */}
      <FreezeDialog
        open={freezeOpen}
        onClose={() => setFreezeOpen(false)}
        studentName={selectedStudent?.name ?? ""}
        onConfirm={handleFreezeConfirm}
      />

      <ConfirmDialog
        open={activateOpen}
        title="Activate"
        danger={false}
        confirmLabel="Activate"
        onClose={() => setActivateOpen(false)}
        onConfirm={() => void handleActivateConfirm()}
      >
        {selectedStudent?.name}
        <Box component="div" sx={{ mt: 0.5 }}>The student will become active again in all groups.</Box>
      </ConfirmDialog>

      {/* ══ EDIT GROUP DRAWER ══ */}
      {perms.canManage && (
        <GroupFormDrawer open={editOpen} group={group} onClose={() => setEditOpen(false)} />
      )}

      {/* ══ DELETE GROUP ══ */}
      <ConfirmDialog
        open={deleteOpen}
        title="Delete Group"
        busy={deletingGroup}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => void handleDeleteGroup()}
      >
        <Box component="strong" sx={{ display: "block", color: "var(--ink)", mb: 0.5 }}>{group.name}</Box>
        Are you sure you want to delete this group? This action cannot be undone.
      </ConfirmDialog>

      {/* ══ SMS ══ */}
      <SendSmsModal
        open={smsOpen}
        onClose={() => setSmsOpen(false)}
        selectedCount={activeStudents.length}
        recipientLabel="student"
      />

      {/* ══ ADD STUDENT DRAWER ══ */}
      <AddStudentDrawer
        open={addStudentOpen}
        onClose={() => setAddStudentOpen(false)}
        onAdd={(s) => addStudentToGroup(group.id, s.id)}
        excludeIds={excludeIds}
        capacity={group.roomCapacity}
        enrolledCount={activeStudents.length}
      />

      {/* ══ NOTE / REMINDER / PAYMENT ══ */}
      <NoteDialog
        open={noteOpen}
        onClose={() => setNoteOpen(false)}
        studentName={selectedStudent?.name ?? ""}
        onSave={handleSaveNote}
      />

      <ReminderDrawer
        open={reminderOpen}
        onClose={() => setReminderOpen(false)}
        student={selectedStudent ? { id: selectedStudent.id, name: selectedStudent.name } : null}
        groupId={group.id}
      />

      {perms.canPay && (
        <PaymentDrawer
          open={paymentOpen}
          onClose={() => setPaymentOpen(false)}
          student={selectedStudent ? { id: selectedStudent.id, name: selectedStudent.name, balance: selectedStudent.balance ?? 0 } : null}
          groupsLabel={group.name}
        />
      )}

      {/* ══ MOVE / REMOVE ══ */}
      <MoveDialog
        open={moveOpen}
        onClose={() => setMoveOpen(false)}
        studentName={selectedStudent?.name ?? ""}
        targets={moveTargets}
        onConfirm={handleMove}
      />

      <RemoveStudentDialog
        open={removeOpen}
        onClose={() => setRemoveOpen(false)}
        studentName={selectedStudent?.name ?? ""}
        groups={studentGroups}
        defaultGroupId={group.id}
        busy={removing}
        onConfirm={(c) => void handleRemoveConfirm(c)}
      />
    </Box>
  );
};
