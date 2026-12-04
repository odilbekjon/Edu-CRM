import { useEffect, useMemo, useState } from "react";
import { Alert, Box, Button, IconButton, InputAdornment, Stack, TextField, Typography } from "@mui/material";
import { MdClose, MdSearch } from "react-icons/md";
import type { Student } from "../../../types/crm";
import { useData } from "../../../Context/DataContext";
import { RightDrawer } from "../../../components/RightDrawer";
import { formatStudentPhone } from "../../../api";

const NO_IDS: number[] = [];

interface Candidate {
  id: number;
  name: string;
  phone: string;
}

export const AddStudentDrawer = ({
  open, onClose, onAdd, excludeIds = NO_IDS, capacity, enrolledCount = 0,
}: {
  open: boolean;
  onClose: () => void;
  /** true / undefined qaytarsa drawer yopiladi; false qaytarsa ochiq qoladi (xato toast bilan ko'rsatilgan) */
  onAdd: (s: Student) => Promise<boolean | void> | boolean | void;
  /** Allaqachon shu guruhda bo'lgan o'quvchilar — ro'yxatda ko'rsatilmaydi */
  excludeIds?: number[];
  /** Xona sig'imi (bo'lsa, to'lib qolganda qo'shish bloklanadi) */
  capacity?: number;
  enrolledCount?: number;
}) => {
  const { apiStudents } = useData();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Candidate | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) { setQuery(""); setSelected(null); }
  }, [open]);

  const candidates = useMemo(() => {
    const skip = new Set(excludeIds);
    return apiStudents
      .filter((s) => !skip.has(s.id))
      .map((s) => ({ id: s.id, name: s.fullName, phone: formatStudentPhone(s.phone) }));
  }, [apiStudents, excludeIds]);

  const q = query.trim().toLowerCase();
  const qDigits = q.replace(/\D/g, "");
  const filtered = !selected && q.length > 0
    ? candidates
        .filter((s) => s.name.toLowerCase().includes(q) || (qDigits.length > 0 && s.phone.replace(/\D/g, "").includes(qDigits)))
        .slice(0, 8)
    : [];

  const isFull = capacity !== undefined && capacity > 0 && enrolledCount >= capacity;

  const handleAdd = async () => {
    if (!selected || saving || isFull) return;
    setSaving(true);
    try {
      const ok = await onAdd({ id: selected.id, name: selected.name, phone: selected.phone, active: true });
      if (ok !== false) onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <RightDrawer open={open} onClose={onClose} title="Add Student" width={440}>
      <Stack
        component="form"
        gap={2.25}
        onSubmit={(e) => { e.preventDefault(); void handleAdd(); }}
      >
        {isFull && (
          <Alert severity="warning" sx={{ borderRadius: 2 }}>
            {`Room is full (${enrolledCount} / ${capacity})`}
          </Alert>
        )}

        <Box>
          <Typography fontSize={13} fontWeight={500} color="var(--ink)" mb={0.75}>Search student</Typography>
          <TextField
            fullWidth size="small" placeholder="Name or phone..." value={query} autoFocus
            onChange={(e) => { setQuery(e.target.value); setSelected(null); }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start"><MdSearch size={16} color="var(--muted)" /></InputAdornment>
              ),
            }}
            sx={{ "& .MuiOutlinedInput-root": { borderRadius: "8px", fontSize: 13 } }}
          />
          {filtered.length > 0 && (
            <Box sx={{ border: "1px solid var(--border)", borderRadius: 2, mt: 0.5, bgcolor: "var(--surface)", overflow: "hidden" }}>
              {filtered.map((s) => (
                <Box
                  key={s.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => { setSelected(s); setQuery(s.name); }}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); setSelected(s); setQuery(s.name); } }}
                  sx={{
                    px: 1.75, py: 1.25, cursor: "pointer", display: "flex", justifyContent: "space-between", gap: 1.5,
                    flexWrap: "wrap", fontSize: 13, borderBottom: "1px solid var(--border)",
                    "&:last-child": { borderBottom: "none" }, "&:hover, &:focus-visible": { bgcolor: "var(--primary-tint)", outline: "none" },
                  }}
                >
                  <span style={{ fontWeight: 500 }}>{s.name}</span>
                  <span style={{ color: "var(--muted)" }}>{s.phone}</span>
                </Box>
              ))}
            </Box>
          )}
          {q.length > 0 && !selected && filtered.length === 0 && (
            <Typography fontSize={12} color="var(--muted)" mt={0.75}>No students found</Typography>
          )}
        </Box>

        {selected && (
          <Box
            sx={{
              bgcolor: "var(--primary-tint)", border: "1px solid var(--primary)", borderRadius: 2, px: 1.75, py: 1.5,
              display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1,
            }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography fontWeight={600} fontSize={13} color="var(--ink)">{selected.name}</Typography>
              <Typography fontSize={12} color="var(--muted)">{selected.phone}</Typography>
            </Box>
            <IconButton size="small" aria-label="Clear" onClick={() => { setSelected(null); setQuery(""); }} sx={{ color: "var(--muted)" }}>
              <MdClose size={16} />
            </IconButton>
          </Box>
        )}

        <Stack direction="row" gap={1.25} mt={0.5}>
          <Button
            type="submit" variant="contained" disabled={!selected || saving || isFull}
            sx={{ borderRadius: "10px", px: 3, py: 1.1, fontWeight: 600 }}
          >
            {saving ? "Saving..." : "Add Student"}
          </Button>
          <Button onClick={onClose} sx={{ color: "var(--muted)" }}>Cancel</Button>
        </Stack>
      </Stack>
    </RightDrawer>
  );
};
