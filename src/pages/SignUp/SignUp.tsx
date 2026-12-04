import React, { useState } from "react";
import {
  Alert,
  Box,
  TextField,
  Button,
  Typography,
  Paper,
  Divider,
} from "@mui/material";
import { FiPhone, FiMail } from "react-icons/fi";
import { Link, useNavigate } from "react-router-dom";
import { authApi, errorMessage, phoneDigits } from "../../api";
import { useToast } from "../../Context/ToastContext";
import { useThemeMode } from "../../Context/ThemeModeContext";
import { LangMenu, ThemeToggle } from "../../components/PreferenceToggles";
import logo from "../../assets/logo.svg";
import logoWhite from "../../assets/logo_ya.png";

interface FormData {
  name: string;
  surname: string;
  phone: string;
  email: string;
  company: string;
}

type Errors = Partial<Record<keyof FormData, string>>;

const EMPTY: FormData = { name: "", surname: "", phone: "", email: "", company: "" };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validate = (f: FormData): Errors => {
  const e: Errors = {};
  if (f.name.trim().length < 2) e.name = "Ism kamida 2 belgidan iborat bo'lishi kerak";
  if (f.surname.trim().length < 2) e.surname = "Familiya kamida 2 belgidan iborat bo'lishi kerak";
  if (phoneDigits(f.phone).length !== 9) e.phone = "Telefon raqam 9 ta raqamdan iborat bo'lishi kerak";
  if (!EMAIL_RE.test(f.email.trim())) e.email = "Email manzili noto'g'ri";
  if (!f.company.trim()) e.company = "Kompaniya nomini kiriting";
  return e;
};

/** Ochiq (kirishdan oldingi) sahifalar uchun yuqori panel — telefonda ham sig'adi */
const PublicBar = () => {
  const navigate = useNavigate();
  const { mode } = useThemeMode();
  return (
    <Box
      component="header"
      sx={{
        position: "fixed", top: 0, left: 0, right: 0, zIndex: 1000,
        bgcolor: "var(--surface)", borderBottom: "1px solid var(--border)",
        px: { xs: 2, md: 4 }, py: { xs: 1, md: 1.5 },
        display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1.5,
      }}
    >
      <Link to="/" aria-label="Young Adults" style={{ display: "flex", flexShrink: 0 }}>
        <Box component="img" src={mode === "dark" ? logoWhite : logo} alt="Young Adults" sx={{ height: { xs: 36, md: 44 }, width: "auto", objectFit: "contain" }} />
      </Link>
      <Box sx={{ display: "flex", alignItems: "center", gap: { xs: 1, md: 2 } }}>
        <Typography sx={{ fontSize: 14, display: { xs: "none", md: "block" } }}>(90) 417-47-56</Typography>
        <LangMenu />
        <ThemeToggle />
        <Button variant="contained" size="small" onClick={() => navigate("/")} sx={{ px: { xs: 2, md: 3 }, whiteSpace: "nowrap" }}>
          Log in
        </Button>
      </Box>
    </Box>
  );
};

const SignUp = () => {
  const { toast } = useToast();
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [formData, setFormData] = useState<FormData>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});

  const handleChange =
    (field: keyof FormData) =>
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const value = event.target.value;
      setFormData((prev) => ({ ...prev, [field]: value }));
      // Foydalanuvchi tuzatayotgan maydonning xatosini darhol olib tashlaymiz
      if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
      if (sent) setSent(false);
    };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending) return;
    const found = validate(formData);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSending(true);
    try {
      await authApi.submitApplication({
        ...formData,
        name: formData.name.trim(),
        surname: formData.surname.trim(),
        email: formData.email.trim(),
        company: formData.company.trim(),
      });
      toast("Arizangiz qabul qilindi. Menejerimiz tez orada bog'lanadi.", "success");
      setFormData(EMPTY);
      setSent(true);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setSending(false);
    }
  };

  const field = (name: keyof FormData, label: string, extra: Partial<React.ComponentProps<typeof TextField>> = {}) => (
    <TextField
      fullWidth
      required
      margin="normal"
      label={label}
      value={formData[name]}
      onChange={handleChange(name)}
      error={!!errors[name]}
      helperText={errors[name]}
      {...extra}
    />
  );

  return (
    <>
      <PublicBar />
      <Box sx={{ minHeight: "100vh", bgcolor: "var(--bg)", px: { xs: 2, md: 6 }, pb: { xs: 4, md: 6 }, pt: { xs: 11, md: 14 } }}>
        <Box
          sx={{
            maxWidth: 1100, mx: "auto",
            display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" },
            gap: { xs: 4, md: 8 }, alignItems: "center",
          }}
        >
          {/* FORM */}
          <Paper sx={{ p: { xs: 2.5, sm: 4 }, borderRadius: 3, border: "1px solid var(--border)", background: "var(--surface)" }}>
            <Typography variant="h5" component="h1" textAlign="center" mb={2}>
              Fill out an application
            </Typography>

            {sent && (
              <Alert severity="success" sx={{ mb: 1, borderRadius: 2.5 }}>
                Arizangiz qabul qilindi. Menejerimiz tez orada bog'lanadi.
              </Alert>
            )}

            <Box component="form" onSubmit={handleSubmit} noValidate>
              {field("name", "Name", { autoComplete: "given-name" })}
              {field("surname", "Surname", { autoComplete: "family-name" })}
              {field("phone", "Phone number", {
                autoComplete: "tel", placeholder: "90 123 45 67",
                inputProps: { inputMode: "tel", maxLength: 20 },
              })}
              {field("email", "Email", { type: "email", autoComplete: "email" })}
              {field("company", "Company name", { autoComplete: "organization" })}

              <Button type="submit" variant="contained" fullWidth disabled={sending} sx={{ mt: 3, py: 1.3 }}>
                {sending ? "Sending..." : "Send"}
              </Button>
            </Box>

            <Divider sx={{ my: 3 }} />

            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
              <Typography variant="body2">Are you already registered?</Typography>
              <Button component={Link} to="/" variant="outlined" size="small">
                Log in
              </Button>
            </Box>
          </Paper>

          {/* RIGHT SIDE */}
          <Box>
            <Typography variant="h5" component="h2" mb={2}>
              Sign up and get 14 days for free!
            </Typography>

            <Typography mb={3} sx={{ color: "var(--text)" }}>
              Fill out the form and our manager will contact you to discuss all the details and answer your questions.
            </Typography>

            <Divider sx={{ mb: 3 }} />

            <Box sx={{ display: "flex", alignItems: "center", mb: 2, gap: 2 }}>
              <Box sx={{ width: 40, height: 40, borderRadius: "10px", display: "grid", placeItems: "center", bgcolor: "var(--primary-tint)", color: "var(--primary)", flexShrink: 0 }}>
                <FiPhone />
              </Box>
              <Typography component="a" href="tel:+998902957007" sx={{ color: "inherit", textDecoration: "none" }}>(90) 295 70 07</Typography>
            </Box>

            <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
              <Box sx={{ width: 40, height: 40, borderRadius: "10px", display: "grid", placeItems: "center", bgcolor: "var(--primary-tint)", color: "var(--primary)", flexShrink: 0 }}>
                <FiMail />
              </Box>
              <Typography component="a" href="mailto:youngadults@gmail.com" sx={{ color: "inherit", textDecoration: "none", overflowWrap: "anywhere" }}>youngadults@gmail.com</Typography>
            </Box>
          </Box>
        </Box>
      </Box>
    </>
  );
};

export default SignUp;
