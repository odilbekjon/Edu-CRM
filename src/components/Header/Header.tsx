import { Box, Button } from "@mui/material";
import { Link, useNavigate } from "react-router-dom";
import logo from "../../assets/logo.svg";
import logoWhite from "../../assets/logo_ya.png";
import { useThemeMode } from "../../Context/ThemeModeContext";
import { LangMenu, ThemeToggle } from "../PreferenceToggles";

/** Ochiq (kirishdan oldingi) sahifalar uchun yuqori panel — masalan, ariza berish sahifasida */
const Header = () => {
  const navigate = useNavigate();
  const { mode } = useThemeMode();
  return (
    <Box
      component="header"
      sx={{
        width: "100%",
        bgcolor: "var(--surface)",
        borderBottom: "1px solid var(--border)",
        position: "fixed",
        top: 0,
        left: 0,
        zIndex: 1000,
        px: { xs: 1.5, sm: 4 },
        py: { xs: 1, sm: 2 },
        boxSizing: "border-box",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 1,
      }}
    >
      <Link to="/" style={{ display: "flex", flexShrink: 0 }} aria-label="Young Adults CRM">
        <Box
          component="img"
          src={mode === "dark" ? logoWhite : logo}
          alt="Young Adults CRM"
          sx={{
            height: { xs: 34, sm: 50 },
            width: "auto",
            objectFit: "contain",
          }}
        />
      </Link>

      {/* RIGHT SIDE */}
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: { xs: 1, sm: 2 },
          minWidth: 0,
        }}
      >
        {/* Phone */}
        <Box
          component="a"
          href="tel:+998904174756"
          sx={{
            display: { xs: "none", sm: "block" },
            fontSize: "14px",
            color: "var(--ink)",
            textDecoration: "none",
            whiteSpace: "nowrap",
          }}
        >
          (90) 417-47-56
        </Box>

        <LangMenu />
        <ThemeToggle />

        {/* Login Button */}
        <Button
          variant="contained"
          onClick={() => navigate("/login")}
          size="small"
          sx={{
            textTransform: "none",
            borderRadius: "8px",
            px: { xs: 2, sm: 3 },
            minHeight: 40,
            whiteSpace: "nowrap",
          }}
        >
          Log in
        </Button>
      </Box>
    </Box>
  );
};

export default Header;
