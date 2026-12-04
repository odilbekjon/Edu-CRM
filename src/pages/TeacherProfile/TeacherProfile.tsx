// src/pages/teachers/TeacherProfile.tsx

import { useState, useRef, useEffect, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Stack,
  TextField, Typography,
} from "@mui/material";
import { IoArrowBack } from "react-icons/io5";
import { MdEdit, MdClose, MdDeleteOutline } from "react-icons/md";
import { BsFlag } from "react-icons/bs";
import { type Group, type Teacher, type FlatStudent, formatDate } from "../../types/crm";
import { useData } from "../../Context/DataContext";
import { RightDrawer } from "../../components/RightDrawer";
import { phoneDigits } from "../../api";
import { formatPhoneInput } from "../../components/AddStudent/studentForm";
import { PAGE_PX, usePermissions } from "../Students/shared";

// Ochiq va to'q rejimda ham o'qiladigan rang juftliklari
const BADGE_STYLES = {
  blue:  { bg: "var(--primary-tint)", color: "var(--primary)", border: "var(--primary)" },
  green: { bg: "rgba(16,185,129,0.14)", color: "#0e9f6e", border: "rgba(16,185,129,0.45)" },
  amber: { bg: "rgba(245,158,11,0.15)", color: "#d97706", border: "rgba(245,158,11,0.5)" },
};

const AVATAR_COLORS = [
  { bg: "var(--primary-tint)", text: "var(--primary)" },
  { bg: "rgba(16,185,129,0.16)", text: "#0e9f6e" },
  { bg: "rgba(245,158,11,0.18)", text: "#d97706" },
  { bg: "rgba(236,72,153,0.16)", text: "#db2777" },
  { bg: "rgba(132,204,22,0.18)", text: "#65a30d" },
];

function getAvatarColor(id: number) {
  return AVATAR_COLORS[id % AVATAR_COLORS.length];
}
function getInitials(name: string) {
  return name.split(" ").filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
}

type TabType = "profile" | "history" | "salary";

/* ── Izohlar (backendda yo'q — brauzer xotirasida, o'qituvchi bo'yicha) ── */
interface TeacherNote { id: number; text: string; at: string }
const notesKey = (teacherId: number) => `crm_teacher_notes_${teacherId}`;
const loadNotes = (teacherId: number): TeacherNote[] => {
  try {
    const raw = localStorage.getItem(notesKey(teacherId));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as TeacherNote[]) : [];
  } catch {
    return [];
  }
};
const saveNotes = (teacherId: number, list: TeacherNote[]) => {
  try {
    localStorage.setItem(notesKey(teacherId), JSON.stringify(list));
  } catch {
    /* xotira yopiq yoki to'lgan */
  }
};

const inputSx = {
  "& .MuiOutlinedInput-root": { borderRadius: "8px", fontSize: 13, bgcolor: "var(--surface)" },
};

/* ── Edit Drawer ── */
const EditDrawer = ({
  teacher, open, onClose,
}: {
  teacher: Teacher;
  open: boolean;
  onClose: () => void;
}) => {
  const { branches, updateTeacher } = useData();
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [gender, setGender] = useState("Male");
  const [dob, setDob] = useState("");
  const [branch, setBranch] = useState("");
  const [percent, setPercent] = useState("");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  // Har safar ochilganda joriy ma'lumotlar bilan to'ldiriladi
  const latest = useRef(teacher);
  latest.current = teacher;
  useEffect(() => {
    if (!open) return;
    const t = latest.current;
    setPhone(formatPhoneInput(t.phone ?? ""));
    setName(t.fullName ?? "");
    setGender(t.gender === "Female" ? "Female" : "Male");
    setDob(t.dob ?? "");
    setBranch(t.branch ?? "");
    setPercent(t.percent ?? "");
    setPassword("");
    setSubmitted(false);
  }, [open]);

  const errors = {
    name: name.trim().length < 2 ? "Name must be at least 2 characters" : "",
    phone: phoneDigits(phone).length !== 9 ? "Phone number must have 9 digits" : "",
    percent: percent !== "" && !(Number(percent) >= 0 && Number(percent) <= 100) ? "Percent must be between 0 and 100" : "",
    password: password !== "" && password.length < 4 ? "Password must be at least 4 characters" : "",
  };
  const hasErrors = Object.values(errors).some(Boolean);
  const err = (k: keyof typeof errors) => (submitted && errors[k] ? errors[k] : undefined);

  const submit = async () => {
    if (saving) return;
    setSubmitted(true);
    if (hasErrors) return;
    setSaving(true);
    try {
      const ok = await updateTeacher(teacher.id, {
        fullName: name, phone, dob, gender, branch, percent, ...(password ? { password } : {}),
      });
      if (ok) onClose();
    } finally {
      setSaving(false);
    }
  };

  const label = (text: string) => (
    <Typography fontSize={13} fontWeight={500} color="var(--ink)" mb={0.75}>{text}</Typography>
  );

  return (
    <RightDrawer open={open} onClose={onClose} title="Edit Teacher" width={440}>
      <Stack component="form" noValidate gap={2.5} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <Box>
          {label("Phone")}
          <Stack direction="row" gap={1} alignItems="flex-start">
            <Box sx={{ border: "1px solid var(--border)", borderRadius: "8px", px: 1.5, display: "flex", alignItems: "center", fontSize: 13, color: "var(--text)", bgcolor: "var(--surface-2)", alignSelf: "stretch", maxHeight: 40 }}>
              +998
            </Box>
            <TextField
              size="small" fullWidth value={phone} placeholder="93 986 66 76" sx={inputSx}
              onChange={(e) => setPhone(formatPhoneInput(e.target.value))}
              error={Boolean(err("phone"))} helperText={err("phone")} inputProps={{ inputMode: "tel" }}
            />
          </Stack>
        </Box>
        <Box>
          {label("Name")}
          <TextField
            size="small" fullWidth value={name} onChange={(e) => setName(e.target.value)} sx={inputSx}
            error={Boolean(err("name"))} helperText={err("name")}
          />
        </Box>
        <Box>
          {label("Branch")}
          <TextField select size="small" fullWidth value={branch} onChange={(e) => setBranch(e.target.value)} sx={inputSx}>
            <MenuItem value=""><em>No branch</em></MenuItem>
            {branches.map((b) => <MenuItem key={b.id} value={b.name}>{b.name}</MenuItem>)}
          </TextField>
        </Box>
        <Box>
          {label("Date of birth")}
          <TextField
            type="date" size="small" fullWidth value={dob} onChange={(e) => setDob(e.target.value)}
            InputLabelProps={{ shrink: true }} sx={inputSx}
          />
        </Box>
        <Box>
          {label("Gender")}
          <TextField select size="small" fullWidth value={gender} onChange={(e) => setGender(e.target.value)} sx={inputSx}>
            <MenuItem value="Male">Male</MenuItem>
            <MenuItem value="Female">Female</MenuItem>
          </TextField>
        </Box>
        <Box>
          {label("Salary percent (%)")}
          <TextField
            type="number" size="small" fullWidth value={percent} onChange={(e) => setPercent(e.target.value)} sx={inputSx}
            inputProps={{ min: 0, max: 100 }} error={Boolean(err("percent"))} helperText={err("percent")}
          />
        </Box>
        <Box>
          {label("New password (optional)")}
          <TextField
            type="password" size="small" fullWidth value={password} onChange={(e) => setPassword(e.target.value)} sx={inputSx}
            autoComplete="new-password" error={Boolean(err("password"))} helperText={err("password")}
          />
        </Box>
        <Stack direction="row" gap={1.5}>
          <Button type="submit" variant="contained" disabled={saving} sx={{ borderRadius: "10px", px: 4, py: 1.1, fontWeight: 600 }}>
            {saving ? "Saving..." : "Submit"}
          </Button>
          <Button onClick={onClose} sx={{ color: "var(--muted)" }}>Cancel</Button>
        </Stack>
      </Stack>
    </RightDrawer>
  );
};

/* ── Izoh qo'shish ── */
const NoteDialog = ({ open, onClose, onSave }: { open: boolean; onClose: () => void; onSave: (text: string) => void }) => {
  const [comment, setComment] = useState("");
  useEffect(() => { if (open) setComment(""); }, [open]);
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: 3, m: { xs: 2, sm: 4 } } }}>
      <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
        <Typography component="span" fontSize={15} fontWeight={600} sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
          <BsFlag size={14} color="#e05c5c" /> Add Comment
        </Typography>
        <IconButton size="small" onClick={onClose} aria-label="Close" sx={{ color: "var(--muted)" }}><MdClose size={18} /></IconButton>
      </DialogTitle>
      <DialogContent>
        <TextField
          fullWidth multiline minRows={4} autoFocus placeholder="Write a comment..." value={comment}
          onChange={(e) => setComment(e.target.value)} sx={{ mt: 1, ...inputSx }}
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} sx={{ color: "var(--muted)" }}>Cancel</Button>
        <Button variant="contained" disabled={!comment.trim()} onClick={() => { onSave(comment.trim()); onClose(); }} sx={{ borderRadius: 2 }}>
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
};

/* ── GroupCard ── */
const GroupCard = ({ group, isSelected, onSelect }: { group: Group; isSelected: boolean; onSelect: () => void }) => {
  const badgeStyle = BADGE_STYLES[group.badgeColor] ?? BADGE_STYLES.blue;
  return (
    <Box
      role="button" tabIndex={0} onClick={onSelect}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(); } }}
      sx={{
        border: isSelected ? "1.5px solid var(--primary)" : "1px solid var(--border)", borderRadius: "10px", p: "11px 14px",
        cursor: "pointer", bgcolor: isSelected ? "var(--primary-tint)" : "var(--surface)", transition: "all 0.15s",
        display: "flex", alignItems: "center", gap: 1.25, flexWrap: "wrap",
        "&:hover": { borderColor: "var(--primary)" },
      }}
    >
      <Box sx={{ flex: "0 0 110px", minWidth: 0 }}>
        {group.badge && (
          <Box component="span" sx={{ display: "inline-block", fontSize: 10, fontWeight: 500, px: 0.9, py: 0.25, borderRadius: "5px", bgcolor: badgeStyle.bg, color: badgeStyle.color, border: `1px solid ${badgeStyle.border}`, mb: 0.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>
            {group.badge}
          </Box>
        )}
        <Box sx={{ fontSize: 13, fontWeight: 500, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{group.name}</Box>
      </Box>
      <Box sx={{ flex: "1 1 120px", textAlign: "center", fontSize: 11, color: "var(--muted)", lineHeight: 1.6 }}>
        <div>{`${formatDate(group.startDate)} — ${formatDate(group.endDate)}`}</div>
        <div>{group.schedule}</div>
      </Box>
      <Box sx={{ width: 32, height: 32, borderRadius: "8px", bgcolor: "var(--primary)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 600, flexShrink: 0, ml: "auto" }}>
        {group.studentCount}
      </Box>
    </Box>
  );
};

/* ── StudentTooltip ── */
const StudentTooltip = ({
  flatStudent, visible, position,
}: {
  flatStudent: FlatStudent | undefined;
  visible: boolean;
  position: { top: number; left: number };
}) => {
  if (!visible || !flatStudent) return null;
  const balance = flatStudent.balance ?? 0;

  return (
    <Box sx={{ position: "fixed", top: position.top, left: position.left, zIndex: 2000, bgcolor: "var(--surface)", border: "1px solid var(--border)", borderRadius: 3, boxShadow: "var(--shadow-md)", p: 2, width: 240, pointerEvents: "none" }}>
      <Box sx={{ mb: 1.25 }}>
        <Box sx={{ fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>{flatStudent.name}</Box>
        <Box sx={{ fontSize: 11, color: "var(--muted)", mt: 0.25 }}>{`(id: ${flatStudent.uid})`}</Box>
      </Box>

      <Stack direction="row" alignItems="center" gap={1} mb={1.25}>
        <Box component="span" sx={{ fontSize: 11, color: flatStudent.active ? "#0e9f6e" : "var(--muted)", fontWeight: 500 }}>
          {flatStudent.active ? "Active (Learns)" : "Inactive"}
        </Box>
        {balance < 0 && (
          <Box component="span" sx={{ bgcolor: "#ef4444", color: "#fff", borderRadius: "6px", px: 1, py: 0.25, fontSize: 11, fontWeight: 600 }}>Debtor</Box>
        )}
      </Stack>

      <Box component="hr" sx={{ border: "none", borderTop: "1px solid var(--border)", my: 1.25 }} />

      <Box sx={{ fontSize: 12, color: "var(--muted)", mb: 0.5 }}>Phone</Box>
      <Box sx={{ fontSize: 13, color: "var(--ink)", fontWeight: 500, mb: 1.25 }}>{flatStudent.phone}</Box>

      <Box sx={{ fontSize: 12, color: "var(--muted)", mb: 0.75 }}>Balance</Box>
      <Box sx={{ mb: 1.25 }}>
        <Box component="span" sx={{ display: "inline-block", bgcolor: balance < 0 ? "#ef4444" : "#16a34a", color: "#fff", borderRadius: 2, px: 1.5, py: 0.5, fontSize: 13, fontWeight: 700 }}>
          {`${balance > 0 ? "+" : ""}${balance.toLocaleString("ru-RU")} UZS`}
        </Box>
      </Box>

      <Box component="hr" sx={{ border: "none", borderTop: "1px solid var(--border)", my: 1.25 }} />

      <Box sx={{ fontSize: 12, color: "var(--muted)", mb: 0.5 }}>Group</Box>
      <Box sx={{ fontSize: 13, color: "var(--ink)", mb: 1.25 }}>{flatStudent.groupName}</Box>

      <Box sx={{ borderTop: "1px solid var(--border)", pt: 1.25, textAlign: "right" }}>
        <Box component="span" sx={{ fontSize: 12, color: "var(--primary)", fontWeight: 500 }}>Go to profile →</Box>
      </Box>
    </Box>
  );
};

/* ── StudentRow ── */
const StudentRow = ({
  student, groupId, isLast, onNavigate, allFlatStudents,
}: {
  student: Group["students"][number];
  groupId: number;
  isLast: boolean;
  onNavigate: (uid: string) => void;
  allFlatStudents: FlatStudent[];
}) => {
  const [hovered, setHovered] = useState(false);
  const [tooltipPos, setTooltipPos] = useState({ top: 0, left: 0 });
  const rowRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);

  // uid = `${groupId}-${student.id}` — toFlatStudents() bilan to'liq mos
  const uid = `${groupId}-${student.id}`;
  const flatStudent = allFlatStudents.find((s) => s.uid === uid);

  const handleMouseEnter = () => {
    if (typeof window.matchMedia === "function" && !window.matchMedia("(hover: hover)").matches) return;
    if (rowRef.current) {
      const rect = rowRef.current.getBoundingClientRect();
      const leftCandidate = rect.left - 256;
      setTooltipPos({
        top: Math.max(8, Math.min(rect.top, window.innerHeight - 380)),
        left: leftCandidate > 8 ? leftCandidate : Math.min(rect.right + 8, window.innerWidth - 250),
      });
    }
    timerRef.current = setTimeout(() => setHovered(true), 200);
  };

  const handleMouseLeave = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setHovered(false);
  };

  return (
    <>
      <Box
        ref={rowRef}
        onClick={() => onNavigate(uid)}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        sx={{
          display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1, flexWrap: "wrap", px: 2, py: 1,
          borderBottom: !isLast ? "1px solid var(--border)" : "none", cursor: "pointer",
          bgcolor: hovered ? "var(--primary-tint)" : "transparent", transition: "background 0.12s",
        }}
      >
        <Box component="span" sx={{ fontSize: 12, color: hovered ? "var(--primary)" : "var(--ink)", fontWeight: hovered ? 500 : 400, transition: "color 0.12s" }}>{student.name}</Box>
        <Box component="span" sx={{ fontSize: 11, color: "var(--muted)" }}>{student.phone}</Box>
      </Box>
      <StudentTooltip flatStudent={flatStudent} visible={hovered} position={tooltipPos} />
    </>
  );
};

/* ── StudentsList ── */
const StudentsList = ({
  group, onGoToGroup, onNavigateToStudent, allFlatStudents,
}: {
  group: Group;
  onGoToGroup: () => void;
  onNavigateToStudent: (uid: string) => void;
  allFlatStudents: FlatStudent[];
}) => {
  const badgeStyle = BADGE_STYLES[group.badgeColor] ?? BADGE_STYLES.blue;
  const enrolled = group.students.filter((s) => s.enrolled !== false);
  return (
    <Box sx={{ border: "1px solid var(--border)", borderRadius: 3, overflow: "hidden", bgcolor: "var(--surface)", display: "flex", flexDirection: "column" }}>
      <Box sx={{ p: "14px 16px 12px", borderBottom: "1px solid var(--border)", bgcolor: "var(--surface-2)" }}>
        {group.badge && (
          <Box component="span" sx={{ display: "inline-block", fontSize: 10, fontWeight: 500, px: 1, py: 0.25, borderRadius: "6px", bgcolor: badgeStyle.bg, color: badgeStyle.color, border: `1px solid ${badgeStyle.border}`, mb: 0.75 }}>
            {group.badge}
          </Box>
        )}
        <Box sx={{ fontSize: 15, fontWeight: 500, color: "var(--ink)" }}>{group.name}</Box>
        <Box sx={{ fontSize: 12, color: "var(--muted)", mt: 0.4 }}>
          Room: <Box component="strong" sx={{ color: "var(--ink)" }}>{group.room || "—"}</Box>
          {"  "}Start: <Box component="strong" sx={{ color: "var(--ink)" }}>{group.lessonStartTime}</Box>
        </Box>
      </Box>
      <Box sx={{ overflowY: "auto", maxHeight: 360 }}>
        {enrolled.length === 0 && (
          <Box sx={{ p: 2.5, textAlign: "center", fontSize: 13, color: "var(--muted)" }}>No students found</Box>
        )}
        {enrolled.map((s, idx) => (
          <StudentRow
            key={s.id}
            student={s}
            groupId={group.id}
            isLast={idx === enrolled.length - 1}
            onNavigate={onNavigateToStudent}
            allFlatStudents={allFlatStudents}
          />
        ))}
      </Box>
      <Box sx={{ p: "10px 16px", borderTop: "1px solid var(--border)", textAlign: "right" }}>
        <Box component="span" role="link" tabIndex={0} onClick={onGoToGroup} onKeyDown={(e) => { if (e.key === "Enter") onGoToGroup(); }} sx={{ fontSize: 12, color: "var(--primary)", cursor: "pointer", fontWeight: 500, "&:hover": { textDecoration: "underline" } }}>
          Go to group →
        </Box>
      </Box>
    </Box>
  );
};


/* ══════════════════════════════════════════
   HistoryTab
══════════════════════════════════════════ */
// Harakatlar tarixi (audit log) hali backendda yo'q
const HistoryTab = () => (
  <Box sx={{ p: 6, textAlign: "center", color: "var(--muted)", fontSize: 14 }}>
    No data available
  </Box>
);

/* ══════════════════════════════════════════
   SalaryTab
══════════════════════════════════════════ */
interface SalaryRow {
  no: number;
  groupName: string;
  course: string;
  student: string;
  lessons: number;
  present: number;
  absent: number;
  notMarked: number;
  settingAmount: string;
  estimatedAmount: string;
  calcSetting: string;
  salaryType: string;
}

/** Oxirgi 12 oy: "2026-05" ... */
const lastMonths = (n: number) => {
  const now = new Date();
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
};

const SalaryTab = () => {
  const months = useMemo(() => ["—", ...lastMonths(12)], []);
  const [selectedMonth, setSelectedMonth] = useState<string>("—");

  // Oylik hisoblash hali backendda yo'q (Finance → Salaries ham faqat interfeys)
  const rows: SalaryRow[] = [];
  const total = rows.reduce((s, r) => s + Number(r.estimatedAmount.replace(/\D/g, "") || 0), 0);

  const thSx = { px: 1.75, py: 1.5, fontSize: 13, fontWeight: 500, color: "var(--muted)", textAlign: "left", borderBottom: "1px solid var(--border)", whiteSpace: "nowrap" } as const;
  const tdSx = { px: 1.75, py: 1.25, fontSize: 13, color: "var(--ink)" } as const;

  return (
    <Box>
      <Stack direction="row" alignItems="center" gap={1.25} mb={0.75}>
        <TextField
          select size="small" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)}
          sx={{ minWidth: 140, "& .MuiOutlinedInput-root": { fontSize: 13, borderRadius: "6px" } }}
        >
          {months.map((m) => <MenuItem key={m} value={m} sx={{ fontSize: 13 }}>{m}</MenuItem>)}
        </TextField>
      </Stack>

      <Box sx={{ fontSize: 13, color: "var(--muted)", mb: 2 }}>
        Total: <Box component="span" sx={{ color: "var(--ink)", fontWeight: 500 }}>{total.toLocaleString("ru-RU")}</Box>
      </Box>

      <Box sx={{ border: "1px solid var(--border)", borderRadius: 3, overflowX: "auto", bgcolor: "var(--surface)" }}>
        <Box component="table" sx={{ width: "100%", minWidth: 760, borderCollapse: "collapse" }}>
          <thead>
            <tr>
              {[
                "No", "Group / Course", "Student", "Lessons / Present / Absent / Not Marked",
                "Setting amount", "Estimated amount", "Calc setting", "Salary type",
              ].map((h) => (
                <Box component="th" key={h} sx={thSx}>{h}</Box>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <Box component="td" colSpan={8} sx={{ textAlign: "center", py: 4, fontSize: 14, color: "var(--muted)" }}>
                  No Data
                </Box>
              </tr>
            ) : (
              rows.map((row) => (
                <Box component="tr" key={row.no} sx={{ borderBottom: "1px solid var(--border)" }}>
                  <Box component="td" sx={{ ...tdSx, color: "var(--muted)" }}>{row.no}</Box>
                  <Box component="td" sx={tdSx}>
                    <div style={{ fontWeight: 500 }}>{row.groupName}</div>
                    <div style={{ fontSize: 11, color: "var(--muted)" }}>{row.course}</div>
                  </Box>
                  <Box component="td" sx={tdSx}>{row.student}</Box>
                  <Box component="td" sx={tdSx}>{`${row.lessons} / ${row.present} / ${row.absent} / ${row.notMarked}`}</Box>
                  <Box component="td" sx={tdSx}>{row.settingAmount}</Box>
                  <Box component="td" sx={{ ...tdSx, fontWeight: 600 }}>{row.estimatedAmount}</Box>
                  <Box component="td" sx={tdSx}>{row.calcSetting}</Box>
                  <Box component="td" sx={tdSx}>{row.salaryType}</Box>
                </Box>
              ))
            )}
          </tbody>
        </Box>
      </Box>
    </Box>
  );
};

/* ══════════════════════════════════════════
   Main — TeacherProfile
══════════════════════════════════════════ */
export const TeacherProfile = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const perms = usePermissions();
  const [activeTab, setActiveTab] = useState<TabType>("profile");
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);

  const { students: allFlatStudents, teachers, loading } = useData();

  const teacherId = Number(id);
  const teacher = teachers.find((t) => t.id === teacherId);

  const [notes, setNotes] = useState<TeacherNote[]>(() => loadNotes(teacherId));
  useEffect(() => { setNotes(loadNotes(teacherId)); setSelectedGroupId(null); }, [teacherId]);

  if (!teacher && loading) {
    return <Box sx={{ p: 5, display: "grid", placeItems: "center" }}><CircularProgress size={28} /></Box>;
  }

  if (!teacher) {
    return (
      <Box sx={{ p: 5, textAlign: "center", color: "var(--muted)" }}>
        <p>Teacher not found.</p>
        <Button onClick={() => navigate("/teachers")} sx={{ mt: 2 }}>← Back to Teachers</Button>
      </Box>
    );
  }

  const avatarColor = getAvatarColor(teacher.id);
  const activeGroupId = selectedGroupId ?? (teacher.groups[0]?.id ?? null);
  const activeGroup = teacher.groups.find((g) => g.id === activeGroupId);

  const tabs: { key: TabType; label: string }[] = [
    { key: "profile", label: "PROFILE" },
    { key: "history", label: "History" },
    { key: "salary", label: "Salary" },
  ];

  const addNote = (text: string) => {
    const next = [{ id: Date.now(), text, at: new Date().toISOString() }, ...notes];
    setNotes(next);
    saveNotes(teacher.id, next);
  };
  const removeNote = (noteId: number) => {
    const next = notes.filter((n) => n.id !== noteId);
    setNotes(next);
    saveNotes(teacher.id, next);
  };

  const iconBtnSx = { width: 30, height: 30, border: "1px solid var(--border)", color: "var(--muted)", bgcolor: "var(--surface)", "&:hover": { bgcolor: "var(--surface-2)" } };

  return (
    <Box sx={{ p: PAGE_PX }}>
      <Stack direction="row" alignItems="center" gap={1.25} sx={{ mb: 0.5, pt: 1 }}>
        <IconButton size="small" aria-label="Back" onClick={() => navigate(-1)}><IoArrowBack size={18} /></IconButton>
        <Typography sx={{ fontSize: { xs: 18, sm: 22 }, fontWeight: 500, wordBreak: "break-word" }}>{teacher.fullName}</Typography>
      </Stack>

      <Box sx={{ display: "flex", borderBottom: "1px solid var(--border)", mb: 3, overflowX: "auto" }}>
        {tabs.map((tab) => (
          <Box
            key={tab.key} role="tab" tabIndex={0} aria-selected={activeTab === tab.key}
            onClick={() => setActiveTab(tab.key)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setActiveTab(tab.key); } }}
            sx={{
              px: 2.25, pt: 1.25, pb: 1.5, cursor: "pointer", fontSize: 13, whiteSpace: "nowrap",
              fontWeight: activeTab === tab.key ? 600 : 400,
              color: activeTab === tab.key ? "var(--primary)" : "var(--muted)",
              borderBottom: activeTab === tab.key ? "2px solid var(--primary)" : "2px solid transparent",
              transition: "all 0.15s",
            }}
          >
            {tab.label}
          </Box>
        ))}
      </Box>

      {activeTab === "profile" && (
        <Box
          sx={{
            display: "grid", gap: 2.5, alignItems: "start",
            gridTemplateColumns: {
              xs: "minmax(0, 1fr)",
              md: "minmax(280px, 340px) minmax(0, 1fr)",
              xl: "minmax(300px, 400px) minmax(0, 1fr) minmax(260px, 300px)",
            },
          }}
        >
          {/* Left */}
          <Box sx={{ border: "1px solid var(--border)", borderRadius: 3, p: "20px 16px", bgcolor: "var(--surface)", position: "relative", minWidth: 0 }}>
            {perms.canManage && (
              <Stack direction="row" gap={0.75} sx={{ position: "absolute", top: 12, right: 12 }}>
                <IconButton aria-label="Add Comment" onClick={() => setNoteOpen(true)} sx={iconBtnSx}><BsFlag size={13} /></IconButton>
                <IconButton aria-label="Edit" onClick={() => setEditOpen(true)} sx={iconBtnSx}><MdEdit size={13} /></IconButton>
              </Stack>
            )}
            <Stack direction="row" alignItems="flex-start" sx={{ pr: perms.canManage ? 9 : 0 }}>
              <Box sx={{ width: 64, height: 64, borderRadius: "50%", bgcolor: avatarColor.bg, color: avatarColor.text, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, fontWeight: 500, mb: 1.25, flexShrink: 0 }}>
                {getInitials(teacher.fullName)}
              </Box>
              <Box sx={{ ml: 1.5, mt: 1.25, fontSize: 15, fontWeight: 500, color: "var(--ink)", wordBreak: "break-word" }}>{teacher.fullName}</Box>
            </Stack>
            <Box sx={{ fontSize: 12, color: "var(--muted)", mb: 0.75 }}>{`(id: ${teacher.uid})`}</Box>
            <Box sx={{ fontSize: 13, mb: 0.5 }}>Phone: <Box component="span" sx={{ color: "var(--primary)", fontWeight: 500 }}>{teacher.phone}</Box></Box>
            {teacher.telegram && <Box sx={{ fontSize: 12, color: "var(--muted)", mb: 1.25 }}>{teacher.telegram}</Box>}
            <Box component="hr" sx={{ border: "none", borderTop: "1px solid var(--border)", my: 1.5 }} />
            <Box sx={{ fontSize: 11, color: "var(--muted)", mb: 0.6, textTransform: "uppercase", letterSpacing: "0.4px" }}>Roles</Box>
            <Box component="span" sx={{ display: "inline-block", fontSize: 12, px: 1.5, py: 0.5, borderRadius: "14px", bgcolor: BADGE_STYLES.blue.bg, color: BADGE_STYLES.blue.color, border: `1px solid ${BADGE_STYLES.blue.border}` }}>{teacher.role}</Box>
            {teacher.branch && (
              <>
                <Box sx={{ fontSize: 11, color: "var(--muted)", mt: 1.5, mb: 0.6, textTransform: "uppercase", letterSpacing: "0.4px" }}>Branches</Box>
                <Box component="span" sx={{ display: "inline-block", fontSize: 12, px: 1.5, py: 0.5, borderRadius: "14px", bgcolor: BADGE_STYLES.green.bg, color: BADGE_STYLES.green.color, border: `1px solid ${BADGE_STYLES.green.border}` }}>{teacher.branch}</Box>
              </>
            )}

            {notes.length > 0 && (
              <>
                <Box component="hr" sx={{ border: "none", borderTop: "1px solid var(--border)", my: 1.75 }} />
                <Box sx={{ fontSize: 11, color: "var(--muted)", mb: 0.75, textTransform: "uppercase", letterSpacing: "0.4px" }}>Comments</Box>
                <Stack gap={1}>
                  {notes.map((n) => (
                    <Box key={n.id} sx={{ borderLeft: "3px solid #60a5fa", pl: 1.25, display: "flex", justifyContent: "space-between", gap: 1 }}>
                      <Box sx={{ minWidth: 0 }}>
                        <Box sx={{ fontSize: 13, color: "var(--text)", whiteSpace: "pre-line", wordBreak: "break-word" }}>{n.text}</Box>
                        <Box sx={{ fontSize: 11, color: "var(--muted)" }}>{formatDate(n.at.slice(0, 10))}</Box>
                      </Box>
                      {perms.canManage && (
                        <IconButton size="small" aria-label="Delete" onClick={() => removeNote(n.id)} sx={{ color: "var(--muted)", alignSelf: "flex-start" }}>
                          <MdDeleteOutline size={16} />
                        </IconButton>
                      )}
                    </Box>
                  ))}
                </Stack>
              </>
            )}
          </Box>

          {/* Middle */}
          <Box sx={{ minWidth: 0 }}>
            <Box sx={{ fontSize: 15, fontWeight: 500, color: "var(--ink)", mb: 1.5 }}>Groups</Box>
            {teacher.groups.length === 0 ? (
              <Box sx={{ color: "var(--muted)", fontSize: 13, py: 3, textAlign: "center" }}>No groups assigned</Box>
            ) : (
              <Box sx={{ display: "flex", flexDirection: "column", gap: 1, maxHeight: { md: 440 }, overflowY: "auto", pr: 0.25 }}>
                {teacher.groups.map((group) => (
                  <GroupCard key={group.id} group={group} isSelected={group.id === activeGroupId} onSelect={() => setSelectedGroupId(group.id === activeGroupId ? null : group.id)} />
                ))}
              </Box>
            )}
          </Box>

          {/* Right */}
          {activeGroup && (
            <Box sx={{ minWidth: 0, gridColumn: { md: "1 / -1", xl: "auto" } }}>
              <StudentsList
                group={activeGroup}
                onGoToGroup={() => navigate(`/groups/${activeGroup.id}`)}
                onNavigateToStudent={(uid) => navigate(`/students/${uid}`)}
                allFlatStudents={allFlatStudents}
              />
            </Box>
          )}
        </Box>
      )}

      {activeTab === "history" && <HistoryTab />}
      {activeTab === "salary" && <SalaryTab />}

      {perms.canManage && <EditDrawer teacher={teacher} open={editOpen} onClose={() => setEditOpen(false)} />}
      {perms.canManage && <NoteDialog open={noteOpen} onClose={() => setNoteOpen(false)} onSave={addNote} />}
    </Box>
  );
};
