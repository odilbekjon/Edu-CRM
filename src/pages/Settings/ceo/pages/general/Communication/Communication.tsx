import { useState } from "react";
import { Button, Typography, Box, TextField } from "@mui/material";

// ── Outlined card with border-label (PaymentMethods dan o'xshash) ──
const FieldCard = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => (
  <Box
    sx={{
      border: "1px solid var(--border)",
      borderRadius: "6px",
      pt: 2,
      pb: 3,
      px: 2.5,
      position: "relative",
      flex: 1,
    }}
  >
    <Typography
      sx={{
        position: "absolute",
        top: -10,
        left: 12,
        background: "var(--surface)",
        px: 0.5,
        fontSize: 12,
        color: "var(--muted)",
      }}
    >
      {title}
    </Typography>
    {children}
  </Box>
);

const Communication = () => {
  // PlayMobile SMS
  const [pmUsername, setPmUsername] = useState("");
  const [pmPassword, setPmPassword] = useState("");
  const [pmNickname, setPmNickname] = useState("3700");

  // Eskiz SMS
  const [eskizEmail, setEskizEmail] = useState("");
  const [eskizSecret, setEskizSecret] = useState("");
  const [eskizNickname, setEskizNickname] = useState("");

  return (
    <Box sx={{ flex: 1, p: { xs: 2, md: 5 }, maxWidth: 1200 }}>
      <Typography variant="h5" sx={{ fontWeight: 600, mb: 4, color: "var(--ink)" }}>
        Communication
      </Typography>

      {/* ── 2 cards side by side ── */}
      <Box sx={{ display: "flex", flexDirection: { xs: "column", md: "row" }, gap: 3, alignItems: { md: "flex-start" }, mb: 4 }}>

        {/* PlayMobile SMS */}
        <FieldCard title="PlayMobile SMS">
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5, mt: 0.5 }}>
            <Box>
              <Typography sx={{ fontSize: 13, color: "var(--text)", mb: 0.8 }}>
                PlayMobile gateway username
              </Typography>
              <TextField
                fullWidth
                size="small"
                value={pmUsername}
                onChange={(e) => setPmUsername(e.target.value)}
                sx={{ background: "var(--surface)", "& .MuiOutlinedInput-root": { fontSize: 13 } }}
              />
            </Box>

            <Box>
              <Typography sx={{ fontSize: 13, color: "var(--text)", mb: 0.8 }}>
                PlayMobile gateway password
              </Typography>
              <TextField
                fullWidth
                size="small"
                type="password"
                value={pmPassword}
                onChange={(e) => setPmPassword(e.target.value)}
                sx={{ background: "var(--surface)", "& .MuiOutlinedInput-root": { fontSize: 13 } }}
              />
            </Box>

            <Box>
              <Typography sx={{ fontSize: 13, color: "var(--text)", mb: 0.8 }}>
                PlayMobile Nickname
              </Typography>
              <TextField
                fullWidth
                size="small"
                value={pmNickname}
                onChange={(e) => setPmNickname(e.target.value)}
                sx={{ background: "var(--surface)", "& .MuiOutlinedInput-root": { fontSize: 13 } }}
              />
            </Box>
          </Box>
        </FieldCard>

        {/* Eskiz SMS */}
        <FieldCard title="Eskiz SMS">
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5, mt: 0.5 }}>
            <Box>
              <Typography sx={{ fontSize: 13, color: "var(--text)", mb: 0.8 }}>
                Eskiz email (login)
              </Typography>
              <TextField
                fullWidth
                size="small"
                value={eskizEmail}
                onChange={(e) => setEskizEmail(e.target.value)}
                sx={{ background: "var(--surface)", "& .MuiOutlinedInput-root": { fontSize: 13 } }}
              />
            </Box>

            <Box>
              <Typography sx={{ fontSize: 13, color: "var(--text)", mb: 0.8 }}>
                Eskiz secret key (password)
              </Typography>
              <TextField
                fullWidth
                size="small"
                type="password"
                value={eskizSecret}
                onChange={(e) => setEskizSecret(e.target.value)}
                sx={{ background: "var(--surface)", "& .MuiOutlinedInput-root": { fontSize: 13 } }}
              />
            </Box>

            <Box>
              <Typography sx={{ fontSize: 13, color: "var(--text)", mb: 0.8 }}>
                Eskiz nickname
              </Typography>
              <TextField
                fullWidth
                size="small"
                value={eskizNickname}
                onChange={(e) => setEskizNickname(e.target.value)}
                sx={{ background: "var(--surface)", "& .MuiOutlinedInput-root": { fontSize: 13 } }}
              />
            </Box>
          </Box>
        </FieldCard>

      </Box>

      {/* ── Save ── */}
      <Button disabled title="Coming soon"
        variant="contained"
        sx={{
          background: "var(--primary)",
          textTransform: "none",
          fontWeight: 600,
          px: 3,
          py: 1,
          borderRadius: "24px",
          fontSize: "0.9rem",
          "&:hover": { background: "var(--primary-dark)" },
        }}
      >
        Save
      </Button>
    </Box>
  );
};

export default Communication;