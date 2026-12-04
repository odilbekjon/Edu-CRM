import {
  Box,
  IconButton,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  Button,
  Avatar,
  Tooltip,
} from "@mui/material";
import {
  MdKeyboardDoubleArrowLeft,
  MdKeyboardDoubleArrowRight,
  MdKeyboardArrowLeft,
  MdKeyboardArrowRight,
  MdClose,
  MdCheck,
} from "react-icons/md";
import { useCallback, useEffect, useRef, useState } from "react";
import { Student } from "../../../types/group";
import { attendanceApi, errorMessage } from "../../../api";
import { useToast } from "../../../Context/ToastContext";

interface Props {
  students: Student[];
  groupId: number;
  /** Guruh dars kunlari: "Odd days" | "Even days" | "Every day" | "Other" (dars bo'lmagan kunlar xira ko'rsatiladi) */
  days?: string;
}

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const getDaysInMonth = (year: number, month: number) =>
  new Date(year, month + 1, 0).getDate();

type AttVal = "Was" | "Not" | null;

/** Dars kuni ekanini aniqlaydi (Ya=0, Du=1 ... Sh=6). Noma'lum jadval bo'lsa hamma kun dars kuni */
const isLessonDay = (days: string | undefined, year: number, month: number, day: number) => {
  const wd = new Date(year, month, day).getDay();
  if (days === "Odd days") return wd === 1 || wd === 3 || wd === 5;
  if (days === "Even days") return wd === 2 || wd === 4 || wd === 6;
  if (days === "Every day") return wd !== 0;
  return true;
};

const nextVal = (v: AttVal): AttVal => (v === null ? "Was" : v === "Was" ? "Not" : null);

export const Attendance = ({ students, groupId, days }: Props) => {
  const { toast } = useToast();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());

  const [attendance, setAttendance] = useState<
    Record<number, Record<number, AttVal>>
  >({});

  const totalDays = getDaysInMonth(year, month);
  const lessonDays = Array.from({ length: totalDays }, (_, i) => i + 1);
  const today = now.getDate();
  const isCurrentMonth =
    year === now.getFullYear() && month === now.getMonth();

  // Navigation
  const prevMonth = () => {
    if (month === 0) { setMonth(11); setYear((y) => y - 1); }
    else setMonth((m) => m - 1);
  };
  const nextMonth = () => {
    if (month === 11) { setMonth(0); setYear((y) => y + 1); }
    else setMonth((m) => m + 1);
  };
  const prevYear = () => setYear((y) => y - 1);
  const nextYear = () => setYear((y) => y + 1);
  const goToCurrent = () => {
    setMonth(now.getMonth());
    setYear(now.getFullYear());
  };

  const monthKey = `${year}-${String(month + 1).padStart(2, "0")}`;
  const dateOf = (day: number) => `${monthKey}-${String(day).padStart(2, "0")}`;

  const reqId = useRef(0);
  const load = useCallback(() => {
    const my = ++reqId.current;
    attendanceApi
      .month(groupId, monthKey)
      .then((rows) => {
        if (my !== reqId.current) return; // eskirgan javob
        const map: Record<number, Record<number, AttVal>> = {};
        for (const r of rows) {
          const day = Number(r.date.slice(8, 10));
          (map[r.studentId] ??= {})[day] = r.status === "present" || r.status === "late" ? "Was" : "Not";
        }
        setAttendance(map);
      })
      .catch((e) => { if (my === reqId.current) toast(errorMessage(e), "error"); });
  }, [groupId, monthKey, toast]);

  useEffect(() => { load(); }, [load]);

  const handleSet = async (studentId: number, day: number, val: AttVal) => {
    if (!val) return;
    setAttendance((prev) => ({ ...prev, [studentId]: { ...(prev[studentId] || {}), [day]: val } }));
    try {
      await attendanceApi.mark({
        groupId,
        date: dateOf(day),
        records: [{ studentId, status: val === "Was" ? "present" : "absent" }],
      });
    } catch (e) {
      toast(errorMessage(e), "error");
      load();
    }
  };

  // Remove (X) button on hover
  const handleRemove = async (e: React.MouseEvent | undefined, studentId: number, day: number) => {
    e?.stopPropagation();
    setAttendance((prev) => ({ ...prev, [studentId]: { ...(prev[studentId] || {}), [day]: null } }));
    try {
      await attendanceApi.unmark(groupId, studentId, dateOf(day));
    } catch (err) {
      toast(errorMessage(err), "error");
      load();
    }
  };

  // Sensorli ekranlarda (hover yo'q) katakni bosish: bo'sh -> Keldi -> Kelmadi -> bo'sh
  const handleCycle = (studentId: number, day: number, cur: AttVal) => {
    const nv = nextVal(cur);
    if (nv) void handleSet(studentId, day, nv);
    else void handleRemove(undefined, studentId, day);
  };

  const getVal = (studentId: number, day: number): AttVal =>
    attendance[studentId]?.[day] ?? null;

  return (
    <Box>
      {/* HEADER */}
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        mb={2}
        flexWrap="wrap"
        gap={1}
      >
        <Typography variant="h6" fontWeight={600}>
          Attendance
        </Typography>
        <Stack direction="row" alignItems="center" spacing={0.5}>
          <Button variant="outlined" size="small" onClick={goToCurrent}>
            Current
          </Button>
          <IconButton size="small" onClick={prevYear}>
            <MdKeyboardDoubleArrowLeft />
          </IconButton>
          <IconButton size="small" onClick={prevMonth}>
            <MdKeyboardArrowLeft />
          </IconButton>
          <Typography sx={{ minWidth: 90, textAlign: "center", fontSize: 14 }}>
            {MONTH_NAMES[month]} {year}
          </Typography>
          <IconButton size="small" onClick={nextMonth}>
            <MdKeyboardArrowRight />
          </IconButton>
          <IconButton size="small" onClick={nextYear}>
            <MdKeyboardDoubleArrowRight />
          </IconButton>
        </Stack>
      </Stack>

      {/* TABLE — o'zi X scroll qiladi */}
      <TableContainer
        component={Paper}
        elevation={0}
        sx={{
          borderRadius: 2,
          border: "1px solid var(--border)",
          overflowX: "auto",
          overflowY: "visible",
        }}
      >
        <Table
          size="small"
          stickyHeader
          sx={{ tableLayout: "auto", minWidth: "max-content" }}
        >
          <TableHead>
            <TableRow>
              {/* Sticky name column */}
              <TableCell
                sx={{
                  minWidth: 180,
                  fontWeight: 600,
                  position: "sticky",
                  left: 0,
                  zIndex: 3,
                  bgcolor: "var(--surface-2)",
                  borderRight: "1px solid var(--border)",
                }}
              >
                Name
              </TableCell>

              {lessonDays.map((d) => {
                const isToday = isCurrentMonth && d === today;
                const lesson = isLessonDay(days, year, month, d);
                return (
                  <TableCell
                    key={d}
                    align="center"
                    sx={{
                      minWidth: 56,
                      px: 0.5,
                      opacity: lesson ? 1 : 0.45,
                      fontWeight: isToday ? 700 : 400,
                      color: isToday ? "primary.main" : "text.secondary",
                      fontSize: 12,
                      bgcolor: isToday ? "var(--primary-tint)" : "var(--surface-2)",
                      borderBottom: isToday
                        ? "2px solid var(--primary)"
                        : undefined,
                    }}
                  >
                    {d}
                    <br />
                    <span style={{ fontSize: 10, opacity: 0.7 }}>
                      {MONTH_NAMES[month]}
                    </span>
                  </TableCell>
                );
              })}
            </TableRow>
          </TableHead>

          <TableBody>
            {students.map((student) => (
              <TableRow key={student.id} hover>
                {/* Sticky name cell */}
                <TableCell
                  sx={{
                    position: "sticky",
                    left: 0,
                    zIndex: 1,
                    bgcolor: "background.paper",
                    borderRight: "1px solid var(--border)",
                  }}
                >
                  <Stack direction="row" alignItems="center" spacing={1}>
                    <Avatar sx={{ width: 28, height: 28, fontSize: 12 }}>
                      {student.name[0]}
                    </Avatar>
                    <Typography fontSize={13} noWrap>
                      {student.name}
                    </Typography>
                  </Stack>
                </TableCell>

                {lessonDays.map((d) => {
                  const val = getVal(student.id, d);
                  const isToday = isCurrentMonth && d === today;
                  const lesson = isLessonDay(days, year, month, d);
                  const isPast =
                    year < now.getFullYear() ||
                    (year === now.getFullYear() &&
                      month < now.getMonth()) ||
                    (isCurrentMonth && d < today);

                  return (
                    <TableCell
                      key={d}
                      align="center"
                      sx={{
                        px: 0.5,
                        overflow: "visible",
                        bgcolor: isToday ? "var(--primary-tint)" : undefined,
                        opacity: lesson || val ? 1 : 0.55,
                      }}
                    >
                      <Box
                        sx={{
                          position: "relative",
                          width: 48,
                          height: 28,
                          mx: "auto",
                          "& .cell-value": { transition: "opacity 0.12s", cursor: "pointer" },
                          "& .att-picker": { display: "none" },
                          "& .remove-btn": { display: "none" },
                          "@media (hover: hover)": {
                            "&:hover .cell-value": { opacity: 0 },
                            "& .att-picker": {
                              display: "flex",
                              opacity: 0,
                              pointerEvents: "none",
                              transition: "opacity 0.12s",
                            },
                            "&:hover .att-picker": {
                              opacity: 1,
                              pointerEvents: "auto",
                            },
                            "&:hover .remove-btn": {
                              display: val ? "flex" : "none",
                            },
                          },
                        }}
                      >
                        <Box
                          className="cell-value"
                          onClick={() => handleCycle(student.id, d, val)}
                          sx={{
                            width: "100%",
                            height: "100%",
                            borderRadius: "6px",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 11,
                            fontWeight: 600,
                            userSelect: "none",
                            border: isToday
                              ? "2px solid var(--primary)"
                              : "1px solid var(--border)",
                            bgcolor:
                              val === "Was"
                                ? "#00897b"
                                : val === "Not"
                                ? "#ef5350"
                                : isPast
                                ? "var(--surface-2)"
                                : "var(--surface)",
                            color:
                              val === "Was" || val === "Not"
                                ? "#fff"
                                : "var(--muted)",
                          }}
                        >
                          {val ?? "·"}
                        </Box>

                        <Box
                          className="att-picker"
                          sx={{
                            position: "absolute",
                            inset: 0,
                            zIndex: 2,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: 0.25,
                            px: 0.25,
                            bgcolor: "var(--surface)",
                            border: isToday
                              ? "2px solid var(--primary)"
                              : "1px solid var(--border)",
                            borderRadius: "6px",
                            boxShadow: "0 1px 4px rgba(0,0,0,0.12)",
                          }}
                        >
                          <Tooltip title="Was" placement="top" arrow disableInteractive>
                            <IconButton
                              size="small"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSet(student.id, d, "Was");
                              }}
                              sx={{
                                width: 20,
                                height: 20,
                                p: 0,
                                bgcolor: "#00897b",
                                color: "#fff",
                                border: "2px solid #fff",
                                boxShadow: "0 0 0 1px #00897b",
                                "&:hover": { bgcolor: "#00796b" },
                              }}
                            >
                              <MdCheck size={13} />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Not" placement="top" arrow disableInteractive>
                            <IconButton
                              size="small"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSet(student.id, d, "Not");
                              }}
                              sx={{
                                width: 20,
                                height: 20,
                                p: 0,
                                bgcolor: "var(--surface)",
                                color: "var(--primary)",
                                border: "2px solid var(--primary)",
                                "&:hover": { bgcolor: "var(--primary-tint)" },
                              }}
                            >
                              <MdClose size={13} />
                            </IconButton>
                          </Tooltip>
                        </Box>

                        {val && (
                          <Box
                            className="remove-btn"
                            onClick={(e) => handleRemove(e, student.id, d)}
                            sx={{
                              position: "absolute",
                              top: -6,
                              right: -6,
                              width: 16,
                              height: 16,
                              borderRadius: "50%",
                              bgcolor: "#616161",
                              color: "#fff",
                              alignItems: "center",
                              justifyContent: "center",
                              cursor: "pointer",
                              zIndex: 4,
                              "&:hover": { bgcolor: "#e53935" },
                            }}
                          >
                            <MdClose size={10} />
                          </Box>
                        )}
                      </Box>
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
};