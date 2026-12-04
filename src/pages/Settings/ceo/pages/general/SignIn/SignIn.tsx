import { useState } from "react";
import { TextField, Button, Typography, Box } from "@mui/material";
import { RichTextEditor, DropZone } from "../Shared";
import logo from "../../../../../../assets/logo.jpg";

const SignIn = () => {
  const [bgPreview, setBgPreview] = useState<string | null>(null);
  const [textContent, setTextContent] = useState("<p>Young Adults LLC</p><p>Always step ahead !</p>");
  const [customCss, setCustomCss] = useState("");

  const plainPreview = textContent
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\n+/g, "\n")
    .trim();

  return (
    <Box sx={{ flex: 1, p: { xs: 2, md: 5 }, maxWidth: 900 }}>
      <Typography variant="h5" sx={{ fontWeight: 600, mb: 4, color: "var(--ink)" }}>Sign in</Typography>

      {/* Company form background */}
      <Typography sx={{ fontWeight: 600, fontSize: 15, mb: 1.5, color: "var(--ink)" }}>
        Company form backgroud
      </Typography>
      <Box sx={{ display: "flex", flexDirection: { xs: "column", md: "row" }, gap: 2, mb: 0.5 }}>
        <DropZone preview={bgPreview} onFile={(f) => setBgPreview(URL.createObjectURL(f))} />
        <Box sx={{
          width: { xs: "100%", md: 260 }, height: 160, borderRadius: "6px", overflow: "hidden",
          flexShrink: 0, background: "#1e2a3b",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
          {bgPreview
            ? <img src={bgPreview} alt="preview" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            : (
              <img src={logo} alt="Logo" />
            )
          }
        </Box>
      </Box>
      <Typography sx={{ fontSize: 12, color: "var(--muted)", mb: 4 }}>Recommended image size 610x160px</Typography>

      {/* Text form */}
      <Typography sx={{ fontWeight: 600, fontSize: 15, mb: 1.5, color: "var(--ink)" }}>Text form</Typography>
      <Box sx={{ display: "flex", flexDirection: { xs: "column", md: "row" }, gap: 2, mb: 4 }}>
        <Box sx={{ flex: 1 }}>
          <RichTextEditor value={textContent} onChange={setTextContent} />
        </Box>
        <Box sx={{ width: { xs: "100%", md: 260 }, flexShrink: 0, borderLeft: { md: "1px solid var(--border)" }, pl: { md: 3 }, pt: 1 }}>
          {plainPreview.split("\n").map((line, i) => (
            <Typography key={i} sx={{ fontSize: 14, color: "var(--text)", lineHeight: 1.8 }}>{line}</Typography>
          ))}
        </Box>
      </Box>

      {/* Custom CSS */}
      <Typography sx={{ fontWeight: 600, fontSize: 15, mb: 1.5, color: "var(--ink)" }}>Custom CSS</Typography>
      <TextField
        fullWidth multiline minRows={5} placeholder="Custom CSS for this form"
        value={customCss} onChange={(e) => setCustomCss(e.target.value)}
        sx={{ mb: 4, background: "var(--surface)", "& .MuiOutlinedInput-root": { fontSize: 13, fontFamily: "monospace" } }}
      />

      <Button disabled title="Coming soon" variant="contained" sx={{
        background: "var(--primary)", textTransform: "none", fontWeight: 600,
        px: 4, py: 1, borderRadius: "24px", fontSize: "0.95rem",
        "&:hover": { background: "var(--primary-dark)" },
      }}>
        Save
      </Button>
    </Box>
  );
};

export default SignIn;