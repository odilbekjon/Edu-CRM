import {
  Box,
  Button,
  IconButton,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { MdCheck, MdClose, MdOutlineLocalOffer } from "react-icons/md";
import { useEffect, useState } from "react";
import type { Student } from "../../../types/crm";
import { formatStudentPhone } from "../../../api";

interface Props {
  students: Student[];
  groupId: number;
}

type DiscountEntry = {
  amount: number;
  startDate: string;
  endDate: string;
  cause: string;
};

// Chegirmalar uchun backend hali yo'q — brauzer xotirasida (guruh bo'yicha) saqlanadi
const storageKey = (groupId: number) => `crm_group_discounts_${groupId}`;

const loadDiscounts = (groupId: number): Record<number, DiscountEntry> => {
  try {
    const raw = localStorage.getItem(storageKey(groupId));
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? (parsed as Record<number, DiscountEntry>) : {};
  } catch {
    return {};
  }
};

const fmtDate = (d: Date) => {
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}.${mm}.${d.getFullYear()}`;
};

const defaultDateRange = () => {
  const start = new Date();
  const end = new Date();
  end.setMonth(end.getMonth() + 8);
  return { startDate: fmtDate(start), endDate: fmtDate(end) };
};

export const DiscountPrices = ({ students, groupId }: Props) => {
  const [discounts, setDiscounts] = useState<Record<number, DiscountEntry>>(() => loadDiscounts(groupId));
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draftAmount, setDraftAmount] = useState("");
  const [draftCause, setDraftCause] = useState("");

  useEffect(() => { setDiscounts(loadDiscounts(groupId)); setEditingId(null); }, [groupId]);

  const persist = (next: Record<number, DiscountEntry>) => {
    setDiscounts(next);
    try {
      localStorage.setItem(storageKey(groupId), JSON.stringify(next));
    } catch {
      /* xotira yopiq yoki to'lgan */
    }
  };

  const resetDraft = () => {
    setEditingId(null);
    setDraftAmount("");
    setDraftCause("");
  };

  const startEdit = (studentId: number) => {
    const existing = discounts[studentId];
    setEditingId(studentId);
    setDraftAmount(existing ? String(existing.amount) : "");
    setDraftCause(existing?.cause ?? "");
  };

  const amountValid = draftAmount.trim() !== "" && !Number.isNaN(Number(draftAmount)) && Number(draftAmount) >= 0;

  const saveDiscount = (studentId: number) => {
    if (!amountValid) return;
    const range = defaultDateRange();
    persist({
      ...discounts,
      [studentId]: {
        amount: Number(draftAmount),
        startDate: discounts[studentId]?.startDate ?? range.startDate,
        endDate: discounts[studentId]?.endDate ?? range.endDate,
        cause: draftCause.trim(),
      },
    });
    resetDraft();
  };

  const removeDiscount = (studentId: number) => {
    const next = { ...discounts };
    delete next[studentId];
    persist(next);
    if (editingId === studentId) resetDraft();
  };

  return (
    <Box>
      <Typography variant="h6" fontWeight={600} mb={2}>
        Individual discounted prices
      </Typography>

      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 2,
          p: 2,
          mb: 3,
          bgcolor: "var(--surface)",
          border: "1px solid var(--border)",
          borderLeft: "4px solid var(--primary)",
          borderRadius: 1,
        }}
      >
        <Typography fontSize={14} color="text.secondary" lineHeight={1.5}>
          You can specify a personalized tuition fee for any student. Specify the
          discounted price and press Enter
        </Typography>
        <MdOutlineLocalOffer size={32} color="var(--primary)" style={{ flexShrink: 0 }} />
      </Box>

      <TableContainer
        component={Paper}
        elevation={0}
        sx={{ borderRadius: 2, border: "1px solid var(--border)", overflowX: "auto" }}
      >
        <Table size="small" sx={{ minWidth: 560 }}>
          <TableHead>
            <TableRow sx={{ bgcolor: "var(--surface-2)" }}>
              <TableCell sx={{ fontWeight: 600, fontSize: 13 }}>Name</TableCell>
              <TableCell sx={{ fontWeight: 600, fontSize: 13 }}>Phone</TableCell>
              <TableCell sx={{ fontWeight: 600, fontSize: 13 }}>
                Individual discount
              </TableCell>
              <TableCell sx={{ fontWeight: 600, fontSize: 13 }}>Cause</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {students.map((student) => {
              const saved = discounts[student.id];
              const isEditing = editingId === student.id;

              return (
                <TableRow key={student.id} hover>
                  <TableCell sx={{ fontSize: 14 }}>{student.name}</TableCell>
                  <TableCell>
                    <Typography fontSize={14} color="var(--primary)" sx={{ whiteSpace: "nowrap" }}>
                      {formatStudentPhone(student.phone)}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    {saved && !isEditing ? (
                      <Stack spacing={0.5} alignItems="flex-start">
                        <Box
                          sx={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 0.5,
                            px: 1,
                            py: 0.25,
                            bgcolor: "var(--surface-2)",
                            border: "1px solid var(--border)",
                            borderRadius: 1,
                          }}
                        >
                          <Typography fontSize={14} fontWeight={500} sx={{ cursor: "pointer" }} onClick={() => startEdit(student.id)}>
                            {saved.amount.toLocaleString("ru-RU")}
                          </Typography>
                          <IconButton
                            size="small"
                            aria-label="Remove"
                            onClick={() => removeDiscount(student.id)}
                            sx={{ p: 0.25, color: "text.secondary" }}
                          >
                            <MdClose size={14} />
                          </IconButton>
                        </Box>
                        <Typography fontSize={12} color="text.secondary" sx={{ whiteSpace: "nowrap" }}>
                          {`${saved.startDate}—${saved.endDate}`}
                        </Typography>
                      </Stack>
                    ) : isEditing ? (
                      <Stack direction="row" spacing={0.5} alignItems="center">
                        <TextField
                          size="small"
                          autoFocus
                          type="number"
                          value={draftAmount}
                          onChange={(e) => setDraftAmount(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") saveDiscount(student.id);
                            if (e.key === "Escape") resetDraft();
                          }}
                          placeholder="0"
                          inputProps={{ min: 0 }}
                          sx={{
                            width: 110,
                            "& .MuiOutlinedInput-root": {
                              bgcolor: "var(--surface-2)",
                              fontSize: 14,
                            },
                          }}
                        />
                        <IconButton size="small" aria-label="Save" disabled={!amountValid} onClick={() => saveDiscount(student.id)} sx={{ color: "success.main" }}>
                          <MdCheck size={18} />
                        </IconButton>
                        <IconButton size="small" aria-label="Cancel" onClick={resetDraft} sx={{ color: "text.secondary" }}>
                          <MdClose size={18} />
                        </IconButton>
                      </Stack>
                    ) : (
                      <Button
                        variant="contained"
                        size="small"
                        onClick={() => startEdit(student.id)}
                        sx={{
                          textTransform: "none",
                          fontSize: 13,
                          fontWeight: 500,
                          borderRadius: 999,
                          px: 2,
                          bgcolor: "#43a047",
                          boxShadow: "none",
                          whiteSpace: "nowrap",
                          "&:hover": { bgcolor: "#388e3c", boxShadow: "none" },
                        }}
                      >
                        Edit discount
                      </Button>
                    )}
                  </TableCell>
                  <TableCell>
                    {isEditing ? (
                      <TextField
                        size="small"
                        fullWidth
                        placeholder="Cause"
                        value={draftCause}
                        onChange={(e) => setDraftCause(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") saveDiscount(student.id);
                          if (e.key === "Escape") resetDraft();
                        }}
                        sx={{ minWidth: 140, maxWidth: 220, "& .MuiOutlinedInput-root": { fontSize: 14 } }}
                      />
                    ) : saved?.cause ? (
                      <Typography fontSize={14} color="text.secondary">
                        {saved.cause}
                      </Typography>
                    ) : null}
                  </TableCell>
                </TableRow>
              );
            })}
            {students.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} align="center" sx={{ py: 4, color: "var(--muted)" }}>No students found</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
};
