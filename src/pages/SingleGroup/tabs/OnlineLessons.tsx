import { Box, Typography, Button, Stack, Paper, Tooltip } from "@mui/material";
import { GoPlus } from "react-icons/go";

// Onlayn darslar uchun backend hali yo'q — tugma o'chirilgan (hech narsa qilmaydigan tugma ko'rsatilmaydi)
export const OnlineLessons = () => (
  <Box>
    <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} mb={2}>
      <Typography variant="h6" fontWeight={600}>Online lessons and materials</Typography>
      <Tooltip title="Coming soon">
        <span>
          <Button startIcon={<GoPlus />} variant="contained" size="small" disabled>Add lesson</Button>
        </span>
      </Tooltip>
    </Stack>
    <Paper sx={{ p: 4, textAlign: "center", borderRadius: 2, color: "var(--muted)" }}>
      No lessons added yet
    </Paper>
  </Box>
);
