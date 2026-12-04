import { Box, Typography } from "@mui/material";
import { LeadsBoard } from "./LeadsBoard";
import { PAGE_PX } from "../Students/shared";

export const Leads = () => (
  <Box sx={{ p: PAGE_PX, bgcolor: "transparent", minHeight: "100%" }}>
    <Typography variant="h5" fontWeight={700} color="var(--ink)" sx={{ fontSize: { xs: 22, sm: 26 }, mb: 2 }}>
      Leads
    </Typography>
    <LeadsBoard />
  </Box>
);
