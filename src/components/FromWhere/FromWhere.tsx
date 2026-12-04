import {
  Box, Button, IconButton, InputAdornment, MenuItem, Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip,
} from "@mui/material";
import { FiDownload, FiRefreshCw, FiSearch, FiX } from "react-icons/fi";
import { EMPTY_LEAD_FILTERS, hasLeadFilters, type LeadFilters } from "./filters";

interface FromWhereProps {
  value: LeadFilters;
  onChange: (next: LeadFilters) => void;
  /** Mavjud manbalar (leadlardan yig'ilgan) */
  sources: string[];
  courses: Array<{ id: number; name: string }>;
  loading?: boolean;
  onRefresh?: () => void;
  onExport?: () => void;
  exportDisabled?: boolean;
}

const fieldSx = {
  "& .MuiOutlinedInput-root": {
    borderRadius: "8px",
    fontSize: 13,
    bgcolor: "var(--surface)",
    "& fieldset": { borderColor: "var(--border)" },
    "&:hover fieldset": { borderColor: "var(--border-strong)" },
    "&.Mui-focused fieldset": { borderColor: "var(--primary)" },
  },
  "& .MuiInputLabel-root": { fontSize: 13 },
} as const;

/** Leadlar uchun filtr paneli: qidiruv, manba, kurs, sana oralig'i, faol/yopiq ko'rinish */
export const FromWhere = ({
  value, onChange, sources, courses, loading = false, onRefresh, onExport, exportDisabled = false,
}: FromWhereProps) => {
  const set = <K extends keyof LeadFilters>(key: K, v: LeadFilters[K]) => onChange({ ...value, [key]: v });
  const active = hasLeadFilters(value);
  const dateError = Boolean(value.from && value.to && value.from > value.to);

  return (
    <Stack
      direction="row"
      flexWrap="wrap"
      alignItems="center"
      gap={1}
      sx={{ bgcolor: "var(--surface)", border: "1px solid var(--border)", borderRadius: "10px", p: 1.5 }}
    >
      <TextField
        size="small"
        placeholder="Search by name, phone or comment"
        value={value.search}
        onChange={(e) => set("search", e.target.value)}
        inputProps={{ "aria-label": "Search leads" }}
        sx={{ ...fieldSx, flex: { xs: "1 1 100%", sm: "1 1 240px" }, maxWidth: { sm: 340 }, minWidth: 0 }}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start"><FiSearch size={15} color="var(--muted)" /></InputAdornment>
          ),
          endAdornment: value.search ? (
            <InputAdornment position="end">
              <IconButton size="small" aria-label="Clear search" onClick={() => set("search", "")} edge="end">
                <FiX size={14} />
              </IconButton>
            </InputAdornment>
          ) : undefined,
        }}
      />

      <TextField
        select size="small" value={value.source} onChange={(e) => set("source", e.target.value)}
        SelectProps={{ displayEmpty: true }} inputProps={{ "aria-label": "Source" }}
        sx={{ ...fieldSx, flex: { xs: "1 1 calc(50% - 4px)", sm: "0 1 170px" }, minWidth: 0 }}
      >
        <MenuItem value="" sx={{ fontSize: 13 }}>All sources</MenuItem>
        {sources.map((s) => <MenuItem key={s} value={s} sx={{ fontSize: 13 }}>{s}</MenuItem>)}
      </TextField>

      <TextField
        select size="small" value={value.course} onChange={(e) => set("course", e.target.value)}
        SelectProps={{ displayEmpty: true }} inputProps={{ "aria-label": "Course" }}
        sx={{ ...fieldSx, flex: { xs: "1 1 calc(50% - 4px)", sm: "0 1 170px" }, minWidth: 0 }}
      >
        <MenuItem value="" sx={{ fontSize: 13 }}>All courses</MenuItem>
        {courses.map((c) => <MenuItem key={c.id} value={String(c.id)} sx={{ fontSize: 13 }}>{c.name}</MenuItem>)}
      </TextField>

      <TextField
        type="date" size="small" label="From" value={value.from} onChange={(e) => set("from", e.target.value)}
        InputLabelProps={{ shrink: true }} inputProps={{ max: value.to || undefined }} error={dateError}
        sx={{ ...fieldSx, flex: { xs: "1 1 calc(50% - 4px)", sm: "0 1 150px" }, minWidth: 0 }}
      />
      <TextField
        type="date" size="small" label="To" value={value.to} onChange={(e) => set("to", e.target.value)}
        InputLabelProps={{ shrink: true }} inputProps={{ min: value.from || undefined }} error={dateError}
        sx={{ ...fieldSx, flex: { xs: "1 1 calc(50% - 4px)", sm: "0 1 150px" }, minWidth: 0 }}
      />

      {active && (
        <Button
          size="small" variant="outlined" startIcon={<FiX size={13} />}
          onClick={() => onChange({ ...EMPTY_LEAD_FILTERS, closed: value.closed })}
          sx={{ borderRadius: "8px", borderColor: "var(--border)", color: "var(--muted)", textTransform: "none", fontSize: 12 }}
        >
          Clear all
        </Button>
      )}

      <Box sx={{ flex: "1 1 0", minWidth: 0 }} />

      <ToggleButtonGroup
        exclusive size="small" value={value.closed ? "closed" : "open"}
        onChange={(_, v: "open" | "closed" | null) => { if (v) set("closed", v === "closed"); }}
        aria-label="Lead view"
        sx={{
          "& .MuiToggleButton-root": { textTransform: "none", fontSize: 12.5, px: 1.5, borderColor: "var(--border)", color: "var(--muted)" },
          "& .Mui-selected": { bgcolor: "var(--primary-tint) !important", color: "var(--primary) !important", fontWeight: 600 },
        }}
      >
        <ToggleButton value="open">Active</ToggleButton>
        <ToggleButton value="closed">Closed</ToggleButton>
      </ToggleButtonGroup>

      {onRefresh && (
        <Tooltip title="Refresh">
          <span>
            <IconButton
              size="small" aria-label="Refresh" onClick={onRefresh} disabled={loading}
              sx={{ border: "1px solid var(--border)", borderRadius: "8px", color: "var(--muted)" }}
            >
              <FiRefreshCw size={15} />
            </IconButton>
          </span>
        </Tooltip>
      )}
      {onExport && (
        <Tooltip title="Export to Excel">
          <span>
            <IconButton
              size="small" aria-label="Export to Excel" onClick={onExport} disabled={exportDisabled}
              sx={{ border: "1px solid var(--border)", borderRadius: "8px", color: "#217346" }}
            >
              <FiDownload size={15} />
            </IconButton>
          </span>
        </Tooltip>
      )}
    </Stack>
  );
};
