import React, { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Box, Button, Skeleton, Typography } from "@mui/material";
import { MdNotifications, MdNotificationsNone } from "react-icons/md";
import { notificationsApi, errorMessage, type ApiNotification } from "../../api";
import { useToast } from "../../Context/ToastContext";
import { useI18n } from "../../i18n";

const LOCALES = { uz: "uz-UZ", ru: "ru-RU", en: "en-GB" } as const;

export const Notifications: React.FC = () => {
  const { toast } = useToast();
  const { lang } = useI18n();
  const [notifications, setNotifications] = useState<ApiNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [marking, setMarking] = useState(false);

  const load = useCallback(() => {
    let alive = true;
    setLoading(true);
    setError("");
    notificationsApi
      .list()
      .then((rows) => alive && setNotifications(rows))
      .catch((e) => alive && setError(errorMessage(e)))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, []);

  useEffect(() => load(), [load]);

  const markAllRead = async () => {
    setMarking(true);
    try {
      await notificationsApi.readAll();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setMarking(false);
    }
  };

  const unread = notifications.filter((n) => !n.read).length;

  return (
    <Box sx={{ p: { xs: 2, md: 4 }, minHeight: "100%" }}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1.5, mb: 3 }}>
        <Typography variant="h5" component="h1" sx={{ color: "var(--ink)" }}>
          Notifications
        </Typography>
        {unread > 0 && (
          <Button variant="outlined" onClick={markAllRead} disabled={marking}>
            Mark all as read
          </Button>
        )}
      </Box>

      {error && (
        <Alert
          severity="error"
          sx={{ mb: 2, borderRadius: 3 }}
          action={<Button color="inherit" size="small" onClick={() => { load(); }}>Retry</Button>}
        >
          {error}
        </Alert>
      )}

      {loading && (
        <Box sx={{ display: "grid", gap: 1 }}>
          {[0, 1, 2].map((i) => <Skeleton key={i} variant="rounded" height={64} />)}
        </Box>
      )}

      {!loading && !error && notifications.length === 0 && (
        <Box sx={{ py: 8, textAlign: "center", color: "var(--muted)" }}>
          <MdNotificationsNone size={44} />
          <Typography sx={{ mt: 1, color: "var(--muted)" }}>Hozircha xabarlar yo'q.</Typography>
        </Box>
      )}

      <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1, maxWidth: 900 }}>
        {notifications.map((n) => (
          <Box
            component="li"
            key={n.id}
            sx={{
              display: "flex", alignItems: "flex-start", gap: 1.5, p: 1.75, borderRadius: "12px",
              border: "1px solid var(--border)",
              backgroundColor: n.read ? "var(--surface)" : "var(--primary-tint)",
            }}
          >
            <Box sx={{ color: "var(--primary)", display: "grid", placeItems: "center", mt: "2px", flexShrink: 0 }}>
              <MdNotifications size={22} />
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography sx={{ fontSize: 15, fontWeight: n.read ? 400 : 600, color: "var(--ink)", overflowWrap: "anywhere" }}>
                {n.text}
              </Typography>
              <Typography sx={{ fontSize: 12.5, color: "var(--muted)", mt: 0.25 }} data-no-translate>
                {new Date(n.createdAt).toLocaleString(LOCALES[lang])}
              </Typography>
            </Box>
            {!n.read && <Badge color="primary" variant="dot" sx={{ mt: 1, mr: 0.5 }} aria-label="Unread" />}
          </Box>
        ))}
      </Box>
    </Box>
  );
};
