import { useState } from "react";
import { Menu, MenuItem, Tooltip } from "@mui/material";
import { MdDarkMode, MdLightMode, MdTranslate } from "react-icons/md";
import { LANGS, useI18n } from "../../i18n";
import { useThemeMode } from "../../Context/ThemeModeContext";

/** Til tanlash menyusi (UZ / RU / EN). `compact` — faqat ikonka (til kodi yashiriladi) */
export const LangMenu = ({ compact = false }: { compact?: boolean }) => {
  const { lang, setLang, t } = useI18n();
  const [anchor, setAnchor] = useState<null | HTMLElement>(null);
  const current = LANGS.find((l) => l.code === lang) ?? LANGS[0];

  return (
    <>
      <Tooltip title={t("Language")}>
        <button
          type="button"
          className={compact ? "shell-iconbtn" : "shell-iconbtn shell-iconbtn--wide"}
          onClick={(e) => setAnchor(e.currentTarget)}
          aria-label={t("Language")}
          aria-haspopup="menu"
          aria-expanded={Boolean(anchor)}
          data-no-translate
        >
          <MdTranslate size={16} />
          {!compact && current.label}
        </button>
      </Tooltip>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ horizontal: "right", vertical: "bottom" }}
        transformOrigin={{ horizontal: "right", vertical: "top" }}
        slotProps={{ paper: { sx: { mt: 1, minWidth: 150 } } }}
      >
        {LANGS.map((l) => (
          <MenuItem
            key={l.code}
            selected={l.code === lang}
            data-no-translate
            onClick={() => { setLang(l.code); setAnchor(null); }}
            sx={{ fontSize: 14, gap: 1.5 }}
          >
            <strong style={{ width: 24 }}>{l.label}</strong> {l.name}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
};

/** Dark / light rejim tugmasi */
export const ThemeToggle = () => {
  const { mode, toggle } = useThemeMode();
  const { t } = useI18n();
  const label = t(mode === "dark" ? "Light mode" : "Dark mode");
  return (
    <Tooltip title={label}>
      <button type="button" className="shell-iconbtn" onClick={toggle} aria-label={label}>
        {mode === "dark" ? <MdLightMode size={19} /> : <MdDarkMode size={19} />}
      </button>
    </Tooltip>
  );
};
