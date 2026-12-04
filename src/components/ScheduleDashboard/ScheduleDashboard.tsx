import { useMemo, useState } from "react";
import { Box, Button, Paper, Skeleton, Tooltip, Typography } from "@mui/material";
import { FiUsers } from "react-icons/fi";
import { MdViewColumn, MdViewStream } from "react-icons/md";
import type { ScheduleResponse } from "../../api";
import type { ScheduleOrientation, ScheduleTab } from "../../types/dashboardTypes";
import { tr } from "../../i18n";

type ScheduleEvent = ScheduleResponse["events"][number];

interface ScheduleDashboardProps {
  rooms?: string[];
  events?: ScheduleEvent[];
  loading?: boolean;
  /** Jadvalni yuklashda xatolik bo'lsa */
  error?: boolean;
  onRetry?: () => void;
  /** Boshlang'ich ko'rinish (standart: gorizontal) */
  initialOrientation?: ScheduleOrientation;
}

// ─── Vaqt shkalasi ────────────────────────────────────────────────────────────

const DEFAULT_START = 8 * 60;
const DEFAULT_END = 18 * 60 + 30;
const SLOT = 30; // daqiqa

const ROOM_COL = 110;      // gorizontal ko'rinishda xona nomi ustuni (px)
const TIME_COL = 64;       // vertikal ko'rinishda vaqt ustuni (px)
const H_PX_PER_SLOT = 56;  // gorizontal: 30 daqiqa uchun minimal kenglik (px)
const V_ROW = 44;          // vertikal: 30 daqiqalik qator balandligi (px)
const V_ROOM_MIN = 128;    // vertikal: xona ustunining minimal kengligi (px)
const LANE_H = 60;         // gorizontal: bitta "yo'lak" balandligi (px)

const hhmm = (m: number) =>
  `${Math.floor(m / 60).toString().padStart(2, "0")}:${(m % 60).toString().padStart(2, "0")}`;

const buildTimeScale = (events: ScheduleEvent[]) => {
  let start = DEFAULT_START;
  let end = DEFAULT_END;
  for (const e of events) {
    start = Math.min(start, Math.floor(e.start / 60) * 60);
    end = Math.max(end, Math.ceil((e.start + e.duration) / SLOT) * SLOT);
  }
  const labels: string[] = [];
  for (let m = start; m <= end; m += SLOT) labels.push(hhmm(m));
  return { start, end, total: Math.max(end - start, SLOT), labels };
};

/** Bir xonada vaqti kesishadigan darslarni alohida "yo'lak"larga joylaydi (bir-birini yopib qo'ymasligi uchun) */
const layoutLanes = (list: ScheduleEvent[]) => {
  const sorted = [...list].sort((a, b) => a.start - b.start || b.duration - a.duration);
  const laneEnds: number[] = [];
  const placed = sorted.map((ev) => {
    let lane = laneEnds.findIndex((end) => end <= ev.start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(0);
    }
    laneEnds[lane] = ev.start + ev.duration;
    return { ev, lane };
  });
  return { placed, lanes: Math.max(1, laneEnds.length) };
};

const tabLabel: Record<ScheduleTab, string> = { odd: "Odd days", even: "Even days", other: "Other" };
const TABS: ScheduleTab[] = ["odd", "even", "other"];

// ─── Dars kartochkasi ─────────────────────────────────────────────────────────

const EventCard = ({ ev, compact = false }: { ev: ScheduleEvent; compact?: boolean }) => (
  <Box
    sx={{
      height: "100%",
      backgroundColor: ev.color,
      backgroundImage: "linear-gradient(rgba(0,0,0,0.14), rgba(0,0,0,0.14))", // oq matn o'qilishi uchun
      borderRadius: compact ? "6px" : "8px",
      px: 1, py: 0.5,
      overflow: "hidden",
      cursor: "default",
      color: "#fff",
      transition: "filter 0.15s",
      "&:hover": { filter: "brightness(0.92)" },
    }}
  >
    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, minWidth: 0 }}>
      {ev.tag && (
        <Box sx={{ background: ev.tagColor, borderRadius: "3px", px: 0.6, fontSize: 9, fontWeight: 700, lineHeight: 1.5, flexShrink: 0 }}>
          {ev.tag}
        </Box>
      )}
      <Typography noWrap sx={{ fontSize: 11, fontWeight: 700, lineHeight: 1.3, color: "inherit" }}>
        {ev.groupName}
      </Typography>
    </Box>
    <Typography noWrap sx={{ fontSize: 10, lineHeight: 1.3, color: "rgba(255,255,255,0.92)" }}>
      {ev.courseName}
    </Typography>
    {(ev.dateRange || ev.students > 0) && (
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 0.5, mt: 0.25 }}>
        <Typography noWrap sx={{ fontSize: 10, color: "rgba(255,255,255,0.82)", minWidth: 0 }}>
          {ev.dateRange}
        </Typography>
        {ev.students > 0 && (
          <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.4, background: "rgba(0,0,0,0.22)", borderRadius: "4px", px: 0.6, fontSize: 10, fontWeight: 700, flexShrink: 0 }}>
            <FiUsers size={9} />
            {`${ev.students}/${ev.maxStudents}`}
          </Box>
        )}
      </Box>
    )}
  </Box>
);

// Sarlavha bitta matn bo'lib qoladi (DOM tarjimoni uni qismlarga bo'lolmaydi), shuning uchun sanalar oldindan o'giriladi
const eventTitle = (ev: ScheduleEvent) =>
  [ev.groupName, ev.courseName, ev.teacher, ev.dateRange && tr(ev.dateRange)].filter(Boolean).join(" · ");

// ─── Asosiy komponent ─────────────────────────────────────────────────────────

const toggleBtnSx = (active: boolean) => ({
  display: "inline-flex", alignItems: "center", gap: 0.5,
  px: 1.25, py: 0.5, borderRadius: "8px", cursor: "pointer",
  fontSize: 12, fontWeight: 600, fontFamily: "inherit", transition: "all 0.15s",
  background: active ? "var(--primary-tint)" : "transparent",
  border: `1px solid ${active ? "var(--primary)" : "var(--border)"}`,
  color: active ? "var(--primary)" : "var(--muted)",
  "&:hover": { borderColor: "var(--primary)" },
  "&:focus-visible": { outline: "2px solid var(--primary)", outlineOffset: 2 },
});

export const ScheduleDashboard = ({ rooms = [], events = [], loading = false, error = false, onRetry, initialOrientation = "horizontal" }: ScheduleDashboardProps) => {
  const [tab, setTab] = useState<ScheduleTab>("odd");
  const [orientation, setOrientation] = useState<ScheduleOrientation>(initialOrientation);

  const scale = useMemo(() => buildTimeScale(events), [events]);
  const visibleEvents = useMemo(() => events.filter((e) => e.days.includes(tab)), [events, tab]);
  const pct = (mins: number) => `${((mins / scale.total) * 100).toFixed(3)}%`;

  // Hozirgi vaqt qaysi yarim soatlik oraliqqa to'g'ri kelsa, shu belgi ajratib ko'rsatiladi
  const nowLabel = useMemo(() => {
    const d = new Date();
    return hhmm(Math.floor((d.getHours() * 60 + d.getMinutes()) / SLOT) * SLOT);
  }, []);
  const labelColor = (t: string) => (t === nowLabel ? "var(--primary)" : "var(--muted)");
  const labelWeight = (t: string) => (t === nowLabel ? 700 : 500);

  const lanesByRoom = useMemo(() => {
    const map = new Map<string, ReturnType<typeof layoutLanes>>();
    for (const room of rooms) map.set(room, layoutLanes(visibleEvents.filter((e) => e.room === room)));
    return map;
  }, [rooms, visibleEvents]);

  const slots = scale.labels.length - 1; // 30 daqiqalik oraliqlar soni
  const hasRooms = rooms.length > 0;

  return (
    <Paper elevation={0} sx={{ borderRadius: "16px", border: "1px solid var(--border)", background: "var(--surface)", overflow: "hidden" }}>
      {/* Sarlavha: tablar · nom · ko'rinish tugmalari */}
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1, px: { xs: 2, sm: 3 }, py: 1.5, borderBottom: "1px solid var(--border)" }}>
        <Typography sx={{ fontWeight: 700, fontSize: 15, color: "var(--ink)", order: { xs: 0, sm: 2 }, width: { xs: "100%", sm: "auto" } }}>
          Schedule
        </Typography>

        <Box role="tablist" sx={{ display: "flex", alignItems: "center", order: { xs: 1, sm: 1 }, overflowX: "auto", maxWidth: "100%" }}>
          {TABS.map((t) => (
            <Box
              component="button"
              type="button"
              role="tab"
              aria-selected={tab === t}
              key={t}
              onClick={() => setTab(t)}
              sx={{
                background: "none", border: "none", cursor: "pointer", fontFamily: "inherit",
                px: 1.75, py: 0.75, fontSize: 13, fontWeight: 600, whiteSpace: "nowrap",
                color: tab === t ? "var(--primary)" : "var(--muted)",
                borderBottom: `2px solid ${tab === t ? "var(--primary)" : "transparent"}`,
                transition: "all 0.15s",
                "&:hover": { color: "var(--primary)" },
                "&:focus-visible": { outline: "2px solid var(--primary)", outlineOffset: -2, borderRadius: "6px" },
              }}
            >
              {tabLabel[t]}
            </Box>
          ))}
        </Box>

        <Box sx={{ display: "flex", alignItems: "center", gap: 1, order: 3, ml: { xs: "auto", sm: 0 } }}>
          <Box component="button" type="button" aria-pressed={orientation === "horizontal"} title="Gorizontal ko'rinish" onClick={() => setOrientation("horizontal")} sx={toggleBtnSx(orientation === "horizontal")}>
            <MdViewStream size={16} />
            <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>Horizontal</Box>
          </Box>
          <Box component="button" type="button" aria-pressed={orientation === "vertical"} title="Vertikal ko'rinish" onClick={() => setOrientation("vertical")} sx={toggleBtnSx(orientation === "vertical")}>
            <MdViewColumn size={16} />
            <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>Vertical</Box>
          </Box>
        </Box>
      </Box>

      {loading && (
        <Box sx={{ p: 2 }}>
          <Skeleton variant="rounded" height={220} />
        </Box>
      )}

      {!loading && error && (
        <Box sx={{ py: 6, px: 2, textAlign: "center" }}>
          <Typography sx={{ color: "var(--muted)", fontSize: 14, mb: 1.5 }}>Jadvalni yuklab bo'lmadi.</Typography>
          {onRetry && <Button size="small" variant="outlined" onClick={onRetry}>Retry</Button>}
        </Box>
      )}

      {!loading && !error && !hasRooms && (
        <Box sx={{ py: 6, px: 2, textAlign: "center" }}>
          <Typography sx={{ color: "var(--muted)", fontSize: 14 }}>
            Hali xonalar yo'q. Sozlamalar → Office → Rooms bo'limida xona qo'shing.
          </Typography>
        </Box>
      )}

      {/* ── GORIZONTAL: xonalar qator, vaqt — gorizontal o'q ── */}
      {!loading && !error && hasRooms && orientation === "horizontal" && (
        // Jadval kengligi ekrandan katta bo'lsa, sahifa emas, faqat shu konteyner gorizontal aylanadi
        <Box sx={{ overflowX: "auto" }}>
          <Box sx={{ minWidth: ROOM_COL + slots * H_PX_PER_SLOT }}>
            {/* Vaqt qatori */}
            <Box sx={{ display: "grid", gridTemplateColumns: `${ROOM_COL}px 1fr`, borderBottom: "1px solid var(--border)", background: "var(--surface-2)" }}>
              <Box sx={{ position: "sticky", left: 0, zIndex: 2, background: "var(--surface-2)", borderRight: "1px solid var(--border)" }} />
              <Box sx={{ position: "relative", height: 32 }}>
                {scale.labels.map((t, i) => (
                  <Typography
                    key={t}
                    sx={{
                      position: "absolute", left: `${(i / slots) * 100}%`, top: "50%", transform: "translate(-50%, -50%)",
                      fontSize: 10, whiteSpace: "nowrap", fontWeight: labelWeight(t), color: labelColor(t),
                    }}
                  >
                    {t}
                  </Typography>
                ))}
              </Box>
            </Box>

            {/* Xona qatorlari */}
            {rooms.map((room) => {
              const { placed, lanes } = lanesByRoom.get(room) ?? { placed: [], lanes: 1 };
              const rowH = lanes * LANE_H + 12;
              return (
                <Box
                  key={room}
                  sx={{
                    display: "grid", gridTemplateColumns: `${ROOM_COL}px 1fr`, borderBottom: "1px solid var(--border)", minHeight: rowH,
                    "&:hover": { background: "var(--primary-tint)" },
                    "&:hover > .room-name": { background: "var(--primary-tint)" },
                  }}
                >
                  <Box
                    className="room-name"
                    sx={{ position: "sticky", left: 0, zIndex: 1, px: 2, display: "flex", alignItems: "center", borderRight: "1px solid var(--border)", background: "var(--surface)" }}
                  >
                    <Typography sx={{ fontSize: 12, fontWeight: 600, color: "var(--text)" }}>{room}</Typography>
                  </Box>
                  <Box sx={{ position: "relative", minHeight: rowH }}>
                    {scale.labels.map((t, i) => (
                      <Box key={t} sx={{ position: "absolute", left: `${(i / slots) * 100}%`, top: 0, bottom: 0, borderLeft: "1px solid var(--border)" }} />
                    ))}
                    {placed.map(({ ev, lane }) => (
                      <Tooltip key={ev.id} title={eventTitle(ev)} placement="top" arrow>
                        <Box
                          sx={{
                            position: "absolute",
                            left: pct(ev.start - scale.start),
                            width: pct(ev.duration),
                            top: 6 + lane * LANE_H,
                            height: LANE_H - 4,
                          }}
                        >
                          <EventCard ev={ev} />
                        </Box>
                      </Tooltip>
                    ))}
                  </Box>
                </Box>
              );
            })}
          </Box>
        </Box>
      )}

      {/* ── VERTIKAL: xonalar ustun, vaqt — vertikal o'q ── */}
      {!loading && !error && hasRooms && orientation === "vertical" && (
        <Box sx={{ overflowX: "auto" }}>
          <Box sx={{ minWidth: TIME_COL + rooms.length * V_ROOM_MIN }}>
            <Box sx={{ display: "grid", gridTemplateColumns: `${TIME_COL}px repeat(${rooms.length}, minmax(${V_ROOM_MIN}px, 1fr))`, borderBottom: "1px solid var(--border)", background: "var(--surface-2)" }}>
              <Box sx={{ position: "sticky", left: 0, zIndex: 2, background: "var(--surface-2)", borderRight: "1px solid var(--border)" }} />
              {rooms.map((r) => (
                <Box key={r} sx={{ py: 1, px: 1, borderRight: "1px solid var(--border)", textAlign: "center", minWidth: 0 }}>
                  <Typography noWrap sx={{ fontSize: 12, fontWeight: 700, color: "var(--text)" }}>{r}</Typography>
                </Box>
              ))}
            </Box>

            <Box sx={{ display: "grid", gridTemplateColumns: `${TIME_COL}px repeat(${rooms.length}, minmax(${V_ROOM_MIN}px, 1fr))`, pb: 1 }}>
              {/* Vaqt belgilari */}
              <Box sx={{ position: "sticky", left: 0, zIndex: 1, background: "var(--surface)", borderRight: "1px solid var(--border)", height: slots * V_ROW }}>
                {scale.labels.map((t, i) => (
                  <Typography
                    key={t}
                    sx={{
                      position: "absolute", right: 8, top: i * V_ROW, transform: i === 0 ? "none" : "translateY(-50%)",
                      fontSize: 10, whiteSpace: "nowrap", fontWeight: labelWeight(t), color: labelColor(t),
                    }}
                  >
                    {t}
                  </Typography>
                ))}
              </Box>

              {/* Xona ustunlari */}
              {rooms.map((room, idx) => {
                const { placed, lanes } = lanesByRoom.get(room) ?? { placed: [], lanes: 1 };
                return (
                  <Box
                    key={room}
                    sx={{
                      position: "relative", height: slots * V_ROW, minWidth: 0,
                      borderRight: "1px solid var(--border)",
                      background: idx % 2 === 0 ? "var(--surface)" : "var(--surface-2)",
                      backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${V_ROW - 1}px, var(--border) ${V_ROW - 1}px, var(--border) ${V_ROW}px)`,
                    }}
                  >
                    {placed.map(({ ev, lane }) => (
                      <Tooltip key={ev.id} title={eventTitle(ev)} placement="top" arrow>
                        <Box
                          sx={{
                            position: "absolute",
                            top: ((ev.start - scale.start) / SLOT) * V_ROW + 1,
                            height: Math.max(28, (ev.duration / SLOT) * V_ROW - 3),
                            left: `calc(${(lane / lanes) * 100}% + 2px)`,
                            width: `calc(${100 / lanes}% - 4px)`,
                          }}
                        >
                          <EventCard ev={ev} compact />
                        </Box>
                      </Tooltip>
                    ))}
                  </Box>
                );
              })}
            </Box>
          </Box>
        </Box>
      )}

      {/* Tanlangan kun turi uchun darslar yo'q */}
      {!loading && !error && hasRooms && visibleEvents.length === 0 && (
        <Box sx={{ py: 5, px: 2, textAlign: "center" }}>
          <Typography sx={{ color: "var(--muted)", fontSize: 14 }}>
            No schedule for this day type. Assign rooms to groups (Groups → Edit).
          </Typography>
        </Box>
      )}
    </Paper>
  );
};

/** Eski nom (orqaga moslik) */
export const Schedule = ScheduleDashboard;
