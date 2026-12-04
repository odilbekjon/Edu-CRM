import { useRef, useState } from "react";
import {
  TextField, Switch, Button, Typography, Box, Divider,
} from "@mui/material";
import { FiUpload } from "react-icons/fi";
import { MdAccessTime } from "react-icons/md";
import { themeColors } from "../Shared";
import { useSettingsSection } from "../../../../useSettingsSection";

interface GeneralSettings {
  companyName: string;
  companyPhone: string;
  startTime: string;
  endTime: string;
  lessonStartTime: boolean;
  allStaffCoin: boolean;
  branchPBX: boolean;
  animation: boolean;
  selectedColor: number;
}

const DEFAULTS: GeneralSettings = {
  companyName: "Young Adults",
  companyPhone: "915785930",
  startTime: "08:00",
  endTime: "20:00",
  lessonStartTime: false,
  allStaffCoin: false,
  branchPBX: false,
  animation: true,
  selectedColor: 1,
};

const GeneralContent = () => {
  // Real rejimda server omborida (general_settings.general); demo rejimda faqat xotirada.
  // Logo va oferta fayli yuklanmaydi (fayl saqlash yo'q) — ular faqat shu sahifada ko'rinadi.
  const { value: s, patch, save, enabled } = useSettingsSection<GeneralSettings>("general_settings", "general", DEFAULTS);
  const { companyName, companyPhone, startTime, endTime, lessonStartTime, allStaffCoin, branchPBX, animation, selectedColor } = s;
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [ofertaFile, setOfertaFile] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const ofertaInputRef = useRef<HTMLInputElement>(null);

  return (
    <Box sx={{ flex: 1, p: { xs: 2, md: 5 }, maxWidth: 900 }}>
      <Typography variant="h5" sx={{ fontWeight: 600, mb: 4, color: "var(--ink)" }}>
        General settings
      </Typography>

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, gap: { xs: "20px", md: "24px 40px" } }}>
        {/* Company Name */}
        <Box>
          <Typography sx={{ fontSize: 13, color: "var(--text)", mb: 1 }}>
            Company Name <span style={{ color: "red" }}>*</span>
          </Typography>
          <TextField fullWidth size="small" value={companyName}
            onChange={(e) => patch({ companyName: e.target.value })} sx={{ background: "var(--surface)" }} />
        </Box>

        {/* Company Phone */}
        <Box>
          <Typography sx={{ fontSize: 13, color: "var(--text)", mb: 1 }}>
            Company Phone <span style={{ color: "red" }}>*</span>
          </Typography>
          <TextField fullWidth size="small" value={companyPhone}
            onChange={(e) => patch({ companyPhone: e.target.value })} sx={{ background: "var(--surface)" }} />
        </Box>

        {/* Start Time */}
        <Box>
          <Typography sx={{ fontSize: 13, color: "var(--text)", mb: 1 }}>
            Start time <span style={{ color: "red" }}>*</span>
          </Typography>
          <TextField fullWidth size="small" type="time" value={startTime}
            onChange={(e) => patch({ startTime: e.target.value })}
            InputProps={{ startAdornment: <MdAccessTime style={{ color: "var(--muted)", marginRight: 8 }} size={18} /> }}
            sx={{ background: "var(--surface)" }} />
        </Box>

        {/* End Time */}
        <Box>
          <Typography sx={{ fontSize: 13, color: "var(--text)", mb: 1 }}>
            End time <span style={{ color: "red" }}>*</span>
          </Typography>
          <TextField fullWidth size="small" type="time" value={endTime}
            onChange={(e) => patch({ endTime: e.target.value })}
            InputProps={{ startAdornment: <MdAccessTime style={{ color: "var(--muted)", marginRight: 8 }} size={18} /> }}
            sx={{ background: "var(--surface)" }} />
        </Box>

        {/* Toggles */}
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Typography sx={{ fontSize: 13, color: "var(--text)" }}>Lesson start time: (step 5 minutes)</Typography>
          <Switch checked={lessonStartTime} onChange={(e) => patch({ lessonStartTime: e.target.checked })} size="small" />
        </Box>

        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Typography sx={{ fontSize: 13, color: "var(--text)" }}>All staff can give coin</Typography>
          <Switch checked={allStaffCoin} onChange={(e) => patch({ allStaffCoin: e.target.checked })} size="small" />
        </Box>

        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Typography sx={{ fontSize: 13, color: "var(--text)" }}>Branch specific onlinePBX</Typography>
          <Switch checked={branchPBX} onChange={(e) => patch({ branchPBX: e.target.checked })} size="small" />
        </Box>

        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Typography sx={{ fontSize: 13, color: "var(--text)" }}>Animation</Typography>
          <Switch checked={animation} onChange={(e) => patch({ animation: e.target.checked })} size="small"
            sx={{
              "& .MuiSwitch-switchBase.Mui-checked": { color: "var(--primary)" },
              "& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track": { backgroundColor: "var(--primary)" },
            }} />
        </Box>

        {/* Logo */}
        <Box>
          <Typography sx={{ fontSize: 13, color: "var(--text)", mb: 1.5 }}>Logo</Typography>
          <Box onClick={() => logoInputRef.current?.click()} sx={{
            cursor: "pointer", border: "2px dashed var(--border)", borderRadius: "8px",
            width: 180, height: 130, display: "flex", alignItems: "center", justifyContent: "center",
            background: "var(--surface-2)", overflow: "hidden",
            "&:hover": { borderColor: "var(--primary)" }, transition: "border-color 0.2s",
          }}>
            {logoPreview
              ? <img src={logoPreview} alt="logo" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
              : <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", color: "var(--muted)" }}>
                  <FiUpload size={28} />
                  <Typography variant="caption" sx={{ mt: 1 }}>Upload logo</Typography>
                </Box>
            }
          </Box>
          <input ref={logoInputRef} type="file" accept="image/*" style={{ display: "none" }}
            onChange={(e) => { if (e.target.files?.[0]) setLogoPreview(URL.createObjectURL(e.target.files[0])); }} />
        </Box>

        {/* Theme color + Oferta */}
        <Box>
          <Typography sx={{ fontSize: 13, color: "var(--text)", mb: 2 }}>Select theme color</Typography>
          <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
            {themeColors.map((tc, idx) => (
              <Box key={idx} onClick={() => patch({ selectedColor: idx })} sx={{
                width: 36, height: 36, borderRadius: "50%", background: tc.color, cursor: "pointer",
                border: tc.border ? "2px solid #b0b0b0" : selectedColor === idx ? "3px solid var(--primary)" : "2px solid transparent",
                boxShadow: selectedColor === idx ? "0 0 0 2px #90caf9" : "0 1px 4px rgba(0,0,0,0.15)",
                transform: selectedColor === idx ? "scale(1.15)" : "scale(1)",
                transition: "all 0.15s ease",
              }} />
            ))}
          </Box>

          <Box sx={{ mt: 4 }}>
            <Typography sx={{ fontSize: 13, color: "var(--text)", mb: 1.5 }}>Company Oferta</Typography>
            <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
              <Button variant="contained" size="small" onClick={() => ofertaInputRef.current?.click()}
                sx={{ background: "var(--primary)", textTransform: "none", fontSize: "0.85rem", px: 2.5 }}>
                Select file
              </Button>
              {ofertaFile && <Typography variant="caption" sx={{ color: "var(--muted)" }}>{ofertaFile}</Typography>}
            </Box>
            <input ref={ofertaInputRef} type="file" style={{ display: "none" }}
              onChange={(e) => { if (e.target.files?.[0]) setOfertaFile(e.target.files[0].name); }} />
          </Box>
        </Box>
      </Box>

      <Divider sx={{ my: 4 }} />

      <Button disabled={!enabled} title={enabled ? undefined : "Coming soon"} onClick={() => void save()} variant="contained" sx={{
        background: "var(--primary)", textTransform: "none", fontWeight: 600,
        px: 4, py: 1, fontSize: "0.95rem", "&:hover": { background: "var(--primary-dark)" },
      }}>
        Save
      </Button>
    </Box>
  );
};

export default GeneralContent;