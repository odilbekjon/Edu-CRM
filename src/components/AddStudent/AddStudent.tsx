import { useEffect, useRef, useState } from "react";
import {
  Box, Button, Drawer, FormControlLabel, IconButton, MenuItem, Radio, RadioGroup, Stack, TextField, Typography,
} from "@mui/material";
import { IoClose } from "react-icons/io5";
import {
  EMPTY_STUDENT_FORM, formatPhoneInput, validateStudentForm,
  type StudentFormErrors, type StudentFormValues,
} from "./studentForm";

export type { StudentFormValues } from "./studentForm";

export interface StudentFormDrawerProps {
  open: boolean;
  onClose: () => void;
  mode?: "add" | "edit";
  /** Tahrirlashda boshlang'ich qiymatlar */
  initial?: Partial<StudentFormValues>;
  /** Faqat "add" rejimida: guruhni darhol tanlash uchun ro'yxat */
  groups?: Array<{ id: number; label: string }>;
  /** true / undefined qaytarsa drawer yopiladi, false qaytarsa ochiq qoladi (xato toast bilan ko'rsatilgan) */
  onSubmit: (values: StudentFormValues) => Promise<boolean | void> | boolean | void;
}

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

const Prefix = () => (
  <Box
    sx={{
      border: "1px solid var(--border)", borderRadius: "8px", px: 1.5, display: "flex", alignItems: "center",
      bgcolor: "var(--surface-2)", fontSize: 14, color: "var(--text)", whiteSpace: "nowrap",
    }}
  >
    +998
  </Box>
);

/** O'quvchi qo'shish / tahrirlash uchun o'ngdan chiqadigan forma */
export const StudentFormDrawer = ({ open, onClose, mode = "add", initial, groups, onSubmit }: StudentFormDrawerProps) => {
  const [values, setValues] = useState<StudentFormValues>(EMPTY_STUDENT_FORM);
  const [errors, setErrors] = useState<StudentFormErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  // Har safar ochilganda boshlang'ich qiymatlar qayta o'rnatiladi
  const initialRef = useRef(initial);
  initialRef.current = initial;
  useEffect(() => {
    if (!open) return;
    const init = initialRef.current ?? {};
    setValues({
      ...EMPTY_STUDENT_FORM, ...init,
      phone: formatPhoneInput(init.phone ?? ""),
      phone2: formatPhoneInput(init.phone2 ?? ""),
    });
    setErrors({});
    setSubmitted(false);
  }, [open]);

  const set = <K extends keyof StudentFormValues>(key: K, val: StudentFormValues[K]) => {
    const next = { ...values, [key]: val };
    setValues(next);
    if (submitted) setErrors(validateStudentForm(next));
  };

  const handleSubmit = async () => {
    if (saving) return;
    setSubmitted(true);
    const errs = validateStudentForm(values);
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setSaving(true);
    try {
      const ok = await onSubmit(values);
      if (ok !== false) onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      PaperProps={{ sx: { width: "min(440px, 100vw)", bgcolor: "var(--surface-2)" } }}
    >
      <Stack
        direction="row" justifyContent="space-between" alignItems="center"
        sx={{ px: 3, py: 2.25, bgcolor: "var(--surface)", borderBottom: "1px solid var(--border)", flexShrink: 0 }}
      >
        <Typography fontWeight={700} fontSize={17} color="var(--ink)">
          {mode === "edit" ? "Edit Student" : "Add New Student"}
        </Typography>
        <IconButton size="small" onClick={onClose} aria-label="Close" sx={{ color: "var(--muted)" }}>
          <IoClose size={20} />
        </IconButton>
      </Stack>

      <Box
        component="form"
        noValidate
        onSubmit={(e) => { e.preventDefault(); void handleSubmit(); }}
        sx={{ px: 3, py: 3, overflowY: "auto", flex: 1, display: "flex", flexDirection: "column", gap: 2.5 }}
      >
        <Box>
          <Typography sx={fieldLabelSx}>Phone</Typography>
          <Stack direction="row" gap={1} alignItems="flex-start">
            <Prefix />
            <TextField
              fullWidth size="small" value={values.phone} placeholder="93 650 87 92"
              onChange={(e) => set("phone", formatPhoneInput(e.target.value))}
              error={Boolean(errors.phone)} helperText={errors.phone}
              inputProps={{ inputMode: "tel", autoComplete: "off" }} sx={inputSx}
            />
          </Stack>
        </Box>

        <Box>
          <Typography sx={fieldLabelSx}>Additional phone (optional)</Typography>
          <Stack direction="row" gap={1} alignItems="flex-start">
            <Prefix />
            <TextField
              fullWidth size="small" value={values.phone2} placeholder="90 123 45 67"
              onChange={(e) => set("phone2", formatPhoneInput(e.target.value))}
              error={Boolean(errors.phone2)} helperText={errors.phone2}
              inputProps={{ inputMode: "tel", autoComplete: "off" }} sx={inputSx}
            />
          </Stack>
        </Box>

        <Box>
          <Typography sx={fieldLabelSx}>Name</Typography>
          <TextField
            fullWidth size="small" value={values.name} autoComplete="off"
            onChange={(e) => set("name", e.target.value)}
            error={Boolean(errors.name)} helperText={errors.name} sx={inputSx}
          />
        </Box>

        <Box>
          <Typography sx={fieldLabelSx}>Date of birth</Typography>
          <TextField
            fullWidth size="small" type="date" value={values.dob}
            onChange={(e) => set("dob", e.target.value)}
            InputLabelProps={{ shrink: true }} inputProps={{ max: new Date().toISOString().slice(0, 10) }} sx={inputSx}
          />
        </Box>

        <Box>
          <Typography sx={fieldLabelSx}>Gender</Typography>
          <RadioGroup
            row value={values.gender} sx={{ gap: 3 }}
            onChange={(e) => set("gender", e.target.value as StudentFormValues["gender"])}
          >
            {(["Male", "Female"] as const).map((g) => (
              <FormControlLabel
                key={g} value={g}
                control={<Radio size="small" sx={{ color: "var(--border-strong)", "&.Mui-checked": { color: "var(--primary)" }, p: 0.5 }} />}
                label={<Typography fontSize={14} color="var(--text)">{g}</Typography>}
                sx={{ m: 0, gap: 0.5 }}
              />
            ))}
          </RadioGroup>
        </Box>

        {mode === "add" && groups && groups.length > 0 && (
          <Box>
            <Typography sx={fieldLabelSx}>Add to the group (optional)</Typography>
            <TextField
              select fullWidth size="small" value={values.groupId ?? ""} sx={inputSx}
              onChange={(e) => set("groupId", e.target.value === "" ? null : Number(e.target.value))}
              SelectProps={{ displayEmpty: true }}
            >
              <MenuItem value="" sx={{ fontSize: 14 }}><em>No group</em></MenuItem>
              {groups.map((g) => (
                <MenuItem key={g.id} value={g.id} sx={{ fontSize: 14 }}>{g.label}</MenuItem>
              ))}
            </TextField>
          </Box>
        )}

        <Box>
          <Typography sx={fieldLabelSx}>Comment</Typography>
          <TextField
            fullWidth multiline minRows={3} size="small" value={values.comment}
            onChange={(e) => set("comment", e.target.value)} sx={inputSx}
          />
        </Box>
      </Box>

      <Stack
        direction="row" gap={1.5}
        sx={{ px: 3, py: 2, bgcolor: "var(--surface)", borderTop: "1px solid var(--border)", flexShrink: 0 }}
      >
        <Button
          variant="contained" onClick={() => void handleSubmit()} disabled={saving}
          sx={{ borderRadius: "10px", px: 4, py: 1.1, fontWeight: 600, fontSize: 14, textTransform: "none" }}
        >
          {saving ? "Saving..." : "Submit"}
        </Button>
        <Button onClick={onClose} sx={{ color: "var(--muted)", textTransform: "none" }}>Cancel</Button>
      </Stack>
    </Drawer>
  );
};

/** Eski nom (components/index.ts orqali eksport qilingan) — yangi o'quvchi qo'shish drawer'i */
export const AddStudentDrawer = (props: Omit<StudentFormDrawerProps, "mode">) => (
  <StudentFormDrawer {...props} mode="add" />
);
