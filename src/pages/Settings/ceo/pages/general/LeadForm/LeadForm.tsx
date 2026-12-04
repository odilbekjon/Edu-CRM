import { useState } from "react";
import { Button, Typography, Box, TextField } from "@mui/material";
import { RichTextEditor, DropZone } from "../Shared";
import logo from "../../../../../../assets/logo.jpg";
import Logo from "../../../../../../assets/logo_ya_black.png";

const LeadForm = () => {
  const [bgPreview, setBgPreview] = useState<string | null>(null);
  const [textForm, setTextForm] = useState("");
  const [textAfterFill, setTextAfterFill] = useState("");
  const [customCss, setCustomCss] = useState("");

  return (
    <Box sx={{ flex: 1, p: { xs: 2, md: 5 }, maxWidth: 960 }}>
      <Typography variant="h5" sx={{ fontWeight: 600, mb: 4, color: "var(--ink)" }}>
        Lead form
      </Typography>

      {/* ── Company form background ── */}
      <Typography sx={{ fontWeight: 600, fontSize: 15, mb: 1.5, color: "var(--ink)" }}>
        Company form backgroud
      </Typography>
      <Box sx={{ display: "flex", flexDirection: { xs: "column", md: "row" }, gap: 2, mb: 0.5 }}>
        <DropZone preview={bgPreview} onFile={(f) => setBgPreview(URL.createObjectURL(f))} />

        {/* Preview card */}
        <Box
          sx={{
            width: { xs: "100%", md: 260 },
            height: 160,
            borderRadius: "6px",
            overflow: "hidden",
            flexShrink: 0,
            background: "#1e2a3b",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {bgPreview ? (
            <img
              src={bgPreview}
              alt="preview"
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          ) : (
            <img src={logo} alt="Logo" />
          )}
        </Box>
      </Box>
      <Typography sx={{ fontSize: 12, color: "var(--muted)", mb: 4 }}>
        Recommended image size 610x160px
      </Typography>

      {/* ── Text form ── */}
      <Typography sx={{ fontWeight: 600, fontSize: 15, mb: 1.5, color: "var(--ink)" }}>
        Text form
      </Typography>
      <Box sx={{ display: "flex", flexDirection: { xs: "column", md: "row" }, gap: 2, mb: 4 }}>
        {/* Editor */}
        <Box sx={{ flex: 1 }}>
          <RichTextEditor value={textForm} onChange={setTextForm} />
        </Box>

        {/* Live preview panel */}
        <Box
          sx={{
            width: { xs: "100%", md: 260 },
            flexShrink: 0,
            border: "1px solid var(--border)",
            borderRadius: "6px",
            overflow: "hidden",
          }}
        >
          {/* Red top bar */}
          <Box sx={{ height: 6, background: "#e74c3c" }} />
          <Box sx={{ p: 2, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <Typography
              sx={{ fontSize: 13, color: "var(--text)", flex: 1, pr: 1 }}
              dangerouslySetInnerHTML={{
                __html: textForm || "Leave a request to the learning centre",
              }}
            />
            <img src={Logo} alt="Logo" width={50} height={20} />
          </Box>
        </Box>
      </Box>

      {/* ── Text after filling out the form ── */}
      <Typography sx={{ fontWeight: 600, fontSize: 15, mb: 1.5, color: "var(--ink)" }}>
        Text after filling out the form
      </Typography>
      <Box sx={{ mb: 4 }}>
        <RichTextEditor value={textAfterFill} onChange={setTextAfterFill} />
      </Box>

      {/* ── Custom CSS ── */}
      <Typography sx={{ fontWeight: 600, fontSize: 15, mb: 0.5, color: "var(--ink)" }}>
        Custom CSS
      </Typography>
      <Typography sx={{ fontSize: 12, color: "#e74c3c", mb: 1, fontFamily: "monospace" }}>
        {'example: .lead-form-block { background-color: var(--surface); }'}
      </Typography>
      <TextField
        fullWidth
        multiline
        minRows={5}
        placeholder="Custom CSS for this form"
        value={customCss}
        onChange={(e) => setCustomCss(e.target.value)}
        sx={{
          mb: 4,
          background: "var(--surface)",
          "& .MuiOutlinedInput-root": { fontSize: 13, fontFamily: "monospace" },
        }}
      />

      {/* ── Save ── */}
      <Button disabled title="Coming soon"
        variant="contained"
        sx={{
          background: "var(--primary)",
          textTransform: "none",
          fontWeight: 600,
          px: 4,
          py: 1,
          borderRadius: "24px",
          fontSize: "0.95rem",
          "&:hover": { background: "var(--primary-dark)" },
        }}
      >
        Save
      </Button>
    </Box>
  );
};

export default LeadForm;