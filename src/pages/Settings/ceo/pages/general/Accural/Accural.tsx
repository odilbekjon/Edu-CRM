import { useSettingsSection } from "../../../../useSettingsSection";
import {
  Box,
  Typography,
  Checkbox,
  FormControlLabel,
  Button,
  Select,
  MenuItem,
  FormControl,
  // InputLabel,
  // FormHelperText,
  Paper,
} from "@mui/material";

interface AccuralSettings {
  paymentMode: string;
  allowSendingSms: boolean;
  hideStudentContacts: boolean;
  attendanceOnlyDuringLesson: boolean;
  allowGroupIntersection: boolean;
  showGroupBalance: boolean;
}

const defaultSettings: AccuralSettings = {
  paymentMode: "",
  allowSendingSms: false,
  hideStudentContacts: false,
  attendanceOnlyDuringLesson: false,
  allowGroupIntersection: false,
  showGroupBalance: false,
};

const paymentModes = [
  "Monthly (per calendar month)",
  "Monthly (per lesson month)",
  "Per lesson",
  "Weekly",
];

const Accural = () => {
  // Real rejimda server omborida (general_settings.accural); demo rejimda faqat xotirada
  const { value: settings, patch, save, enabled } = useSettingsSection<AccuralSettings>("general_settings", "accural", defaultSettings);
  const { paymentMode } = settings;

  const handleChange = (key: Exclude<keyof AccuralSettings, "paymentMode">) => {
    patch({ [key]: !settings[key] });
  };

  const checkboxItems: { key: Exclude<keyof AccuralSettings, "paymentMode">; label: string }[] = [
    { key: "allowSendingSms", label: "Teachers: Allow sending SMS to their students" },
    { key: "hideStudentContacts", label: "Teachers: Hide student contacts" },
    { key: "attendanceOnlyDuringLesson", label: "Teachers: setting attendance only during the lesson" },
    { key: "allowGroupIntersection", label: "Schedule: allow the intersection of groups with one classroom/teacher" },
    { key: "showGroupBalance", label: "Show group balance" },
  ];

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Typography variant="h5" fontWeight={500} mb={3}>
        Accrual and payment
      </Typography>

      {/* Student payment mode */}
      <FormControl fullWidth sx={{ mb: 3 }}>
        <Typography fontSize={14} mb={0.5}>
          Student payment mode{" "}
          <Box component="span" sx={{ color: "red" }}>
            *
          </Box>
        </Typography>
        <Select
          displayEmpty
          value={paymentMode}
          onChange={(e) => patch({ paymentMode: e.target.value })}
          renderValue={(val) =>
            val ? val : (
              <Typography color="text.disabled" fontSize={14}>
                Monthly (per calendar month)
              </Typography>
            )
          }
          sx={{
            bgcolor: "var(--surface-2)",
            "& .MuiOutlinedInput-notchedOutline": { borderColor: "var(--border)" },
            fontSize: 14,
          }}
        >
          {paymentModes.map((mode) => (
            <MenuItem key={mode} value={mode} sx={{ fontSize: 14 }}>
              {mode}
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      {/* Others group */}
      <Paper
        variant="outlined"
        sx={{ borderRadius: 1, maxWidth: 700, position: "relative", pt: 2, pb: 1, px: 2 }}
      >
        <Typography
          sx={{
            position: "absolute",
            top: -11,
            left: 12,
            bgcolor: "var(--surface)",
            px: 0.5,
            fontSize: 13,
            color: "var(--text)",
          }}
        >
          Others
        </Typography>

        {checkboxItems.map((item) => (
          <FormControlLabel
            key={item.key}
            control={
              <Checkbox
                checked={settings[item.key]}
                onChange={() => handleChange(item.key)}
                size="small"
                sx={{ py: 0.5 }}
              />
            }
            label={<Typography fontSize={14}>{item.label}</Typography>}
            sx={{ display: "flex", ml: 0, mb: 0.5 }}
          />
        ))}
      </Paper>

      {/* Save button */}
      <Box mt={3}>
        <Button disabled={!enabled} title={enabled ? undefined : "Coming soon"}
          variant="contained"
          onClick={() => void save()}
          sx={{
            textTransform: "none",
            bgcolor: "var(--primary)",
            borderRadius: 5,
            px: 3,
            fontWeight: 500,
            "&:hover": { bgcolor: "var(--primary)" },
          }}
        >
          Save
        </Button>
      </Box>
    </Box>
  );
};

export default Accural;