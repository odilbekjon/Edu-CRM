import { Box, Typography, TextField, Button, Stack, Paper, IconButton } from "@mui/material";
import { MdDeleteOutline } from "react-icons/md";
import { useEffect, useState } from "react";
import { useAuth } from "../../../Context/AuthContext";

interface GroupComment {
  id: number;
  text: string;
  author: string;
  at: string;
}

// Backendda guruh izohlari uchun joy yo'q — brauzer xotirasida (guruh bo'yicha) saqlanadi
const storageKey = (groupId: number) => `crm_group_comments_${groupId}`;

const load = (groupId: number): GroupComment[] => {
  try {
    const raw = localStorage.getItem(storageKey(groupId));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as GroupComment[]) : [];
  } catch {
    return [];
  }
};

const save = (groupId: number, list: GroupComment[]) => {
  try {
    localStorage.setItem(storageKey(groupId), JSON.stringify(list));
  } catch {
    /* xotira yopiq yoki to'lgan */
  }
};

const fmt = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

export const Comments = ({ groupId }: { groupId: number }) => {
  const { user } = useAuth();
  const [comment, setComment] = useState("");
  const [comments, setComments] = useState<GroupComment[]>(() => load(groupId));

  useEffect(() => { setComments(load(groupId)); }, [groupId]);

  const add = () => {
    const text = comment.trim();
    if (!text) return;
    const next = [{ id: Date.now(), text, author: user?.fullName ?? "", at: new Date().toISOString() }, ...comments];
    setComments(next);
    save(groupId, next);
    setComment("");
  };

  const remove = (id: number) => {
    const next = comments.filter((c) => c.id !== id);
    setComments(next);
    save(groupId, next);
  };

  return (
    <Box>
      <Typography variant="h6" fontWeight={600} mb={2}>Comments</Typography>
      <Stack spacing={1} mb={2}>
        <TextField
          multiline minRows={3} placeholder="Write a comment..."
          value={comment} onChange={(e) => setComment(e.target.value)}
        />
        <Button variant="contained" sx={{ alignSelf: "flex-end" }} disabled={!comment.trim()} onClick={add}>
          Send
        </Button>
      </Stack>
      {comments.length === 0
        ? <Paper sx={{ p: 3, textAlign: "center", color: "var(--muted)", borderRadius: 2 }}>No comments yet</Paper>
        : comments.map((c) => (
          <Paper key={c.id} sx={{ p: 2, mb: 1, borderRadius: 2 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1}>
              <Box sx={{ minWidth: 0 }}>
                <Typography fontSize={14} sx={{ whiteSpace: "pre-line", wordBreak: "break-word" }}>{c.text}</Typography>
                <Typography fontSize={12} color="text.secondary" mt={0.5}>
                  {[c.author, fmt(c.at)].filter(Boolean).join(" • ")}
                </Typography>
              </Box>
              <IconButton size="small" aria-label="Delete" onClick={() => remove(c.id)} sx={{ color: "var(--muted)", flexShrink: 0 }}>
                <MdDeleteOutline size={18} />
              </IconButton>
            </Stack>
          </Paper>
        ))
      }
    </Box>
  );
};
