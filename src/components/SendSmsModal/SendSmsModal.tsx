// src/components/SendSmsModal.tsx

import { useEffect, useState } from "react";
import { Box, Button, Divider, Drawer, IconButton, TextField, Typography } from "@mui/material";
import { MdClose } from "react-icons/md";
import { useToast } from "../../Context/ToastContext";
import { USE_MOCK } from "../../api";

interface SendSmsModalProps {
  open: boolean;
  onClose: () => void;
  /** Nechta student/recipient tanlangan */
  selectedCount?: number;
  /** Kimga yuborilayapti (ixtiyoriy, title uchun) */
  recipientLabel?: string; // e.g. "student" | "staff" | "debtor"
  sender?: string;
  /** Yuborilgandan keyin chaqiriladi (masalan, tanlovni tozalash uchun) */
  onSent?: (message: string) => void;
}

const SMS_PER_CHAR = 160;

export const SendSmsModal = ({
  open,
  onClose,
  selectedCount = 1,
  recipientLabel = "student",
  sender = "3700",
  onSent,
}: SendSmsModalProps) => {
  const { toast } = useToast();
  const [message, setMessage] = useState("");

  // Har safar ochilganda matn tozalanadi
  useEffect(() => {
    if (open) setMessage("");
  }, [open]);

  const symbolCount = message.length;
  const smsCount = symbolCount === 0 ? 1 : Math.ceil(symbolCount / SMS_PER_CHAR);
  const noRecipients = selectedCount <= 0;

  const handleSend = () => {
    if (!message.trim() || noRecipients) return;
    if (!USE_MOCK) {
      // Real rejim: SMS-provayder (Eskiz/PlayMobile) hali ulanmagan — "yuborildi" deb aldamaymiz, matn saqlanib qoladi
      toast("SMS yuborilmadi: SMS-provayder hali ulanmagan", "warning");
      return;
    }
    // Demo rejim — haqiqiy yuborish yo'q
    toast("Demo rejim: SMS haqiqatda yuborilmaydi (SMS-provayder ulanmagan)", "info");
    onSent?.(message);
    setMessage("");
    onClose();
  };

  const handleClose = () => {
    setMessage("");
    onClose();
  };

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={handleClose}
      PaperProps={{
        sx: {
          width: "min(400px, 100vw)",
          p: 0,
          display: "flex",
          flexDirection: "column",
        },
      }}
    >
      {/* Header */}
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          px: 3,
          py: 2.5,
        }}
      >
        <Typography fontWeight={600} fontSize={17}>
          {`Send SMS to ${recipientLabel}`}
        </Typography>
        <IconButton size="small" onClick={handleClose} aria-label="Close">
          <MdClose size={20} />
        </IconButton>
      </Box>
      <Divider />

      {/* Body */}
      <Box sx={{ px: 3, py: 3, flex: 1, display: "flex", flexDirection: "column", gap: 2 }}>
        {/* Sender */}
        <Typography fontSize={15} color="text.secondary">
          Sender:{" "}
          <Box component="span" fontWeight={600} color="text.primary">
            {sender}
          </Box>
        </Typography>

        {/* Textarea */}
        <TextField
          multiline
          minRows={5}
          maxRows={12}
          fullWidth
          placeholder="Enter a message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          sx={{
            "& .MuiOutlinedInput-root": {
              fontSize: 14,
              alignItems: "flex-start",
            },
          }}
        />

        {/* Meta info */}
        <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, flexWrap: "wrap" }}>
          <Typography fontSize={12} color="text.secondary">
            {`${symbolCount} symbols ( ~ ${smsCount} SMS )`}
          </Typography>
          <Typography fontSize={12} color={noRecipients ? "error" : "text.secondary"}>
            {`Recipients — ${selectedCount}`}
          </Typography>
        </Box>

        {/* Send button */}
        <Button
          variant="contained"
          onClick={handleSend}
          disabled={!message.trim() || noRecipients}
          sx={{
            alignSelf: "flex-start",
            borderRadius: 5,
            px: 4,
            py: 1,
            textTransform: "none",
            fontWeight: 600,
            fontSize: 14,
          }}
        >
          Send SMS
        </Button>
      </Box>
    </Drawer>
  );
};
