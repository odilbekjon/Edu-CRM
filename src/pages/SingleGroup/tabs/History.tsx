import { Box, Divider, Stack, Typography } from "@mui/material";
import { MdOutlinePerson } from "react-icons/md";
import type { Student } from "../../../types/crm";

interface Props {
  groupId: number;
  groupName: string;
  students?: Student[];
}

type HistoryEntry = {
  id: number;
  title: string;
  studentName: string;
  studentPhone: string;
  groupName: string;
  groupId: number;
  detail: string;
  /** ISO sana (saralash uchun) */
  at: string;
};

const formatStamp = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

// Haqiqiy ma'lumotlardan: har bir o'quvchining guruhga qo'shilgan vaqti va hozirgi holati
const buildHistory = (groupId: number, groupName: string, students: Student[]): HistoryEntry[] =>
  students
    .filter((s) => s.joinedAt)
    .map((s) => ({
      id: s.id,
      title: "Student added to group",
      studentName: s.name,
      studentPhone: s.phone,
      groupName,
      groupId,
      detail: s.enrolled === false ? "Archived" : s.active ? "Active (Learns)" : "Frozen (paused)",
      at: s.joinedAt as string,
    }))
    .sort((a, b) => b.at.localeCompare(a.at));

const HistoryEntryRow = ({ entry }: { entry: HistoryEntry }) => (
  <Box
    sx={{
      display: "flex",
      justifyContent: "space-between",
      alignItems: "flex-start",
      flexWrap: "wrap",
      gap: { xs: 1, sm: 3 },
      py: 2.5,
      px: 0.5,
    }}
  >
    <Stack spacing={0.75} sx={{ minWidth: 0, flex: "1 1 220px" }}>
      <Typography fontWeight={700} fontSize={15}>
        {entry.title}
      </Typography>

      <Stack direction="row" alignItems="center" spacing={0.75} flexWrap="wrap">
        <MdOutlinePerson size={16} color="var(--muted)" />
        <Typography fontSize={13} color="text.secondary">{entry.studentName}</Typography>
        <Typography fontSize={13} color="text.secondary">•</Typography>
        <Typography fontSize={13} color="text.secondary">{entry.studentPhone}</Typography>
      </Stack>

      <Typography fontSize={13} color="text.primary">
        Group Name:{" "}
        <Box component="span" sx={{ color: "var(--primary)" }}>
          {entry.groupName}
        </Box>
      </Typography>

      <Typography fontSize={13} color="text.primary">
        Group:{" "}
        <Box component="span" sx={{ color: "var(--primary)" }}>
          {`#${entry.groupId}`}
        </Box>
      </Typography>

      <Typography fontSize={13} color="text.primary">
        {entry.detail}
      </Typography>
    </Stack>

    <Typography fontSize={12} color="text.secondary" whiteSpace="nowrap">
      {formatStamp(entry.at)}
    </Typography>
  </Box>
);

export const History = ({ groupId, groupName, students = [] }: Props) => {
  const entries = buildHistory(groupId, groupName, students);

  return (
    <Box>
      <Typography variant="h6" fontWeight={600} mb={2}>
        History
      </Typography>

      <Box
        sx={{
          bgcolor: "var(--surface)",
          borderRadius: 2,
          border: "1px solid var(--border)",
          px: 2.5,
        }}
      >
        {entries.length === 0 && (
          <Typography sx={{ py: 4, textAlign: "center", color: "var(--muted)", fontSize: 14 }}>
            No data available
          </Typography>
        )}
        {entries.map((entry, i) => (
          <Box key={entry.id}>
            <HistoryEntryRow entry={entry} />
            {i < entries.length - 1 && <Divider />}
          </Box>
        ))}
      </Box>
    </Box>
  );
};
