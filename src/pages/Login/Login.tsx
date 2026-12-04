import { Alert, Box, Button, CircularProgress, IconButton, InputAdornment, TextField, Typography, useMediaQuery } from "@mui/material";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useState, type FormEvent } from "react";
import { FiEye, FiEyeOff, FiLock, FiPhone } from "react-icons/fi";
import logo from "../../assets/logo_ya.png";
import blackLogo from "../../assets/logo_ya_black.png";
import cover from "../../assets/login.webp";
import { useAuth } from "../../Context/AuthContext";
import { useThemeMode } from "../../Context/ThemeModeContext";
import { LangMenu, ThemeToggle } from "../../components/PreferenceToggles";
import { USE_MOCK, errorMessage, phoneDigits } from "../../api";

const FEATURES = [
  "O'quvchilar, guruhlar va o'qituvchilarni bir joyda boshqaring",
  "To'lovlar, qarzdorlar va xarajatlar hisobi",
  "Davomat, eslatmalar va lead'lar nazorati",
];

const DEFAULT_PHONE = "91 517 97 74";
const DEFAULT_PASSWORD = "1111";

const LoginPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const { mode } = useThemeMode();
  // Brend paneli (va 1 MB lik muqova rasmi) faqat keng ekranda render qilinadi — telefonda umuman yuklanmaydi
  const showBrand = useMediaQuery("(min-width:900px)", { noSsr: true });

  // Demo (backend'siz) rejimda standart kirish ma'lumotlari oldindan to'ldiriladi; haqiqiy backend bilan — bo'sh maydonlar
  const [phone, setPhone] = useState(USE_MOCK ? DEFAULT_PHONE : "");
  const [password, setPassword] = useState(USE_MOCK ? DEFAULT_PASSWORD : "");
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [passError, setPassError] = useState("");
  const [loading, setLoading] = useState(false);

  const from = (location.state as { from?: string } | null)?.from ?? "/dashboard";

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;

    // Maydon darajasidagi tekshiruv — xato matni maydon tagida ko'rinadi
    const digits = phoneDigits(phone);
    const pe = !phone.trim() ? "Telefon raqamni kiriting." : digits.length !== 9 ? "Telefon raqam 9 ta raqamdan iborat bo'lishi kerak" : "";
    const pw = !password ? "Parolni kiriting." : "";
    setPhoneError(pe);
    setPassError(pw);
    setError("");
    if (pe || pw) return;

    setLoading(true);
    try {
      await login(phone, password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box sx={{ minHeight: "100vh", "@supports (height: 100dvh)": { minHeight: "100dvh" }, display: "flex", bgcolor: "var(--bg)" }}>
      {/* Brand panel */}
      {showBrand && (
        <Box
          sx={{
            display: "flex",
            flex: "1 1 52%",
            position: "relative",
            overflow: "hidden",
            color: "#fff",
            p: { md: 5, lg: 7 },
            flexDirection: "column",
            justifyContent: "space-between",
            background: "linear-gradient(135deg, #0f172a 0%, #1b2a6b 55%, var(--primary) 100%)",
          }}
        >
          <Box
            component="img"
            src={cover}
            alt=""
            aria-hidden
            loading="lazy"
            decoding="async"
            sx={{
              position: "absolute", right: -60, bottom: -40, height: "88%", opacity: 0.22,
              maskImage: "linear-gradient(to left, #000 40%, transparent)",
              WebkitMaskImage: "linear-gradient(to left, #000 40%, transparent)",
              pointerEvents: "none",
            }}
          />
          <Box component="img" src={logo} alt="Young Adults" sx={{ width: 190, position: "relative" }} />

          <Box sx={{ position: "relative", maxWidth: 480 }}>
            <Typography sx={{ fontSize: { md: 32, lg: 40 }, fontWeight: 800, lineHeight: 1.15, letterSpacing: "-0.02em", mb: 2.5 }}>
              O'quv markazingizni
              <br />
              oson boshqaring
            </Typography>
            <Box component="ul" sx={{ listStyle: "none", p: 0, m: 0, display: "grid", gap: 1.5 }}>
              {FEATURES.map((f) => (
                <Box component="li" key={f} sx={{ display: "flex", gap: 1.5, alignItems: "flex-start", opacity: 0.92 }}>
                  <Box sx={{ mt: "7px", width: 8, height: 8, borderRadius: "50%", bgcolor: "#f4c020", flexShrink: 0 }} />
                  <Typography sx={{ fontSize: 15 }}>{f}</Typography>
                </Box>
              ))}
            </Box>
          </Box>

          <Typography sx={{ position: "relative", fontSize: 13, opacity: 0.6 }}>
            {`© ${new Date().getFullYear()} Young Adults LLC — Always step ahead!`}
          </Typography>
        </Box>
      )}

      {/* Form panel */}
      <Box sx={{ flex: "1 1 48%", minWidth: 0, display: "grid", placeItems: "center", p: { xs: 2, sm: 5 }, pt: 10, position: "relative" }}>
        <Box sx={{ position: "absolute", top: { xs: 12, sm: 20 }, right: { xs: 12, sm: 24 }, display: "flex", gap: 1 }}>
          <LangMenu />
          <ThemeToggle />
        </Box>
        <Box
          component="form"
          onSubmit={handleLogin}
          noValidate
          sx={{
            width: "100%", maxWidth: 420, bgcolor: "var(--surface)", borderRadius: "20px", p: { xs: 2.5, sm: 4.5 },
            boxShadow: "var(--shadow-md)", border: "1px solid var(--border)",
          }}
        >
          {!showBrand && (
            <Box component="img" src={mode === "dark" ? logo : blackLogo} alt="Young Adults" sx={{ width: 120, mb: 3, display: "block" }} />
          )}
          <Typography sx={{ fontSize: { xs: 22, sm: 26 }, fontWeight: 800, letterSpacing: "-0.02em", color: "var(--ink)" }}>Xush kelibsiz 👋</Typography>
          <Typography sx={{ color: "var(--muted)", mt: 0.5, mb: 3, fontSize: 14.5 }}>
            Davom etish uchun hisobingizga kiring
          </Typography>

          {error && (
            <Alert severity="error" role="alert" sx={{ mb: 2.5, borderRadius: 2.5 }}>
              {error}
            </Alert>
          )}

          <TextField
            fullWidth
            label="Telefon raqam"
            autoComplete="username"
            autoFocus
            value={phone}
            onChange={(e) => { setPhone(e.target.value); setPhoneError(""); setError(""); }}
            placeholder="90 123 45 67"
            error={!!phoneError}
            helperText={phoneError}
            // +998 bilan yoki bo'shliqlar bilan qo'yilgan raqamlar ham sig'sin
            inputProps={{ maxLength: 20, inputMode: "tel" }}
            sx={{ mb: phoneError ? 1.2 : 2.2 }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <FiPhone size={17} color="var(--muted)" />
                  <Box sx={{ ml: 1, pr: 1.2, borderRight: "1px solid var(--border)", fontSize: 14, fontWeight: 600 }}>+998</Box>
                </InputAdornment>
              ),
            }}
          />

          <TextField
            fullWidth
            label="Parol"
            autoComplete="current-password"
            type={showPass ? "text" : "password"}
            value={password}
            onChange={(e) => { setPassword(e.target.value); setPassError(""); setError(""); }}
            error={!!passError}
            helperText={passError}
            sx={{ mb: passError ? 2 : 3 }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <FiLock size={17} color="var(--muted)" />
                </InputAdornment>
              ),
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton size="small" onClick={() => setShowPass((p) => !p)} edge="end" aria-label="Parolni ko'rsatish">
                    {showPass ? <FiEyeOff size={18} /> : <FiEye size={18} />}
                  </IconButton>
                </InputAdornment>
              ),
            }}
          />

          <Button
            type="submit"
            fullWidth
            variant="contained"
            disabled={loading}
            sx={{ py: 1.4, fontSize: 15, borderRadius: "12px" }}
          >
            {loading ? <CircularProgress size={22} color="inherit" /> : "Kirish"}
          </Button>

          {USE_MOCK && (
            <Typography sx={{ mt: 2.5, textAlign: "center", fontSize: 12.5, color: "var(--muted)" }}>
              Demo kirish: <b>{DEFAULT_PHONE}</b> / <b>{DEFAULT_PASSWORD}</b>
            </Typography>
          )}

          <Typography sx={{ mt: 1.5, textAlign: "center", fontSize: 14, color: "var(--muted)" }}>
            Markazingiz uchun CRM kerakmi?{" "}
            <Link to="/signup" style={{ color: "var(--primary)", fontWeight: 600, textDecoration: "none" }}>
              Ariza qoldiring
            </Link>
          </Typography>
        </Box>
      </Box>
    </Box>
  );
};

export default LoginPage;
