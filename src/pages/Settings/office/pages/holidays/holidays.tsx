import { useState } from "react";
import { Dialog, DialogContent, DialogTitle, IconButton, Tab, Tabs } from "@mui/material";
import { MdAdd, MdClose, MdEdit, MdDelete } from "react-icons/md";
import { tr } from "../../../../../i18n";
import { BTN_GHOST, BTN_PRIMARY, CARD_CLS, fmtDate, localISO } from "../../../../Finance/lib";
import { EmptyCell, Field, TextInput } from "../../../../Finance/ui";
import { PreviewNotice } from "../../../common";
import { useLocalList } from "../../../useLocalList";

interface Holiday {
  id: number;
  name: string;
  date: string;
  createdAt: string;
  affectsPayment: boolean;
}

const th = "text-left px-4 sm:px-6 py-3 text-xs font-semibold uppercase tracking-wide text-muted whitespace-nowrap";

export const Holidays = () => {
  const { items: holidays, update, nextId } = useLocalList<Holiday>("crm_holidays");
  const [tab, setTab] = useState(0);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Holiday | null>(null);
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [affectsPayment, setAffectsPayment] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; date?: string }>({});

  const today = localISO();
  const sorted = [...holidays].sort((a, b) => a.date.localeCompare(b.date));
  const upcoming = sorted.filter((h) => h.date >= today);
  const past = sorted.filter((h) => h.date < today).reverse();
  const displayed = tab === 0 ? upcoming : past;

  const openDialog = (h: Holiday | null) => {
    setEditing(h);
    setName(h?.name ?? "");
    setDate(h?.date ?? "");
    setAffectsPayment(h?.affectsPayment ?? false);
    setErrors({});
    setOpen(true);
  };

  const handleSubmit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const next: typeof errors = {};
    if (!name.trim()) next.name = "Required";
    if (!date) next.date = "Required";
    setErrors(next);
    if (Object.keys(next).length) return;
    const saved = editing
      ? update((prev) => prev.map((h) => (h.id === editing.id ? { ...h, name: name.trim(), date, affectsPayment } : h)))
      : update((prev) => [...prev, { id: nextId(), name: name.trim(), date, createdAt: today, affectsPayment }]);
    if (saved) setOpen(false);
  };

  const handleDelete = (id: number) => {
    if (!window.confirm(tr("Bu dam olish kunini o'chirasizmi?"))) return;
    update((prev) => prev.filter((h) => h.id !== id));
  };

  return (
    <div className="p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h1 className="text-xl sm:text-2xl font-semibold text-ink">Holidays</h1>
        <button type="button" onClick={() => openDialog(null)} className={BTN_PRIMARY + " !text-sm !py-2.5 !px-5 uppercase"}>
          <MdAdd size={18} /> <span>Add New</span>
        </button>
      </div>

      <PreviewNotice server="Holidays are saved on the server and do not change payments or salaries.">Holidays are saved only in this browser for now (no server yet) and do not change payments or salaries.</PreviewNotice>

      <div className={`${CARD_CLS} overflow-hidden`}>
        <Tabs
          value={tab}
          onChange={(_, v) => setTab(v)}
          variant="scrollable"
          scrollButtons={false}
          sx={{
            borderBottom: "1px solid var(--border)",
            px: 1,
            "& .MuiTab-root": { textTransform: "none", fontWeight: 500, color: "var(--muted)", minWidth: 80 },
            "& .Mui-selected": { color: "var(--primary) !important" },
            "& .MuiTabs-indicator": { backgroundColor: "var(--primary)" },
          }}
        >
          <Tab label="Upcoming" />
          <Tab label="Past" />
        </Tabs>

        <div className="overflow-x-auto">
          <table className="min-w-[640px] w-full text-sm">
            <thead>
              <tr className="border-b border-line bg-surface2">
                {["Name", "Date of the holiday", "Create at", "Affects to payment", "Actions"].map((col) => (
                  <th key={col} className={th}>{col}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {displayed.map((h) => (
                <tr key={h.id} className="border-b border-line last:border-0 hover:bg-surface2 transition-colors">
                  <td className="px-4 sm:px-6 py-3.5 text-ink font-medium">{h.name}</td>
                  <td className="px-4 sm:px-6 py-3.5 text-body whitespace-nowrap">{fmtDate(h.date)}</td>
                  <td className="px-4 sm:px-6 py-3.5 text-body whitespace-nowrap">{fmtDate(h.createdAt)}</td>
                  <td className="px-4 sm:px-6 py-3.5">
                    <span
                      className={`inline-block px-3 py-1 rounded-full text-xs font-semibold ${
                        h.affectsPayment ? "bg-green-500/15 text-green-600 dark:text-green-300" : "bg-surface2 text-muted border border-line"
                      }`}
                    >
                      {h.affectsPayment ? "Yes" : "No"}
                    </span>
                  </td>
                  <td className="px-4 sm:px-6 py-3.5">
                    <div className="flex items-center gap-1">
                      <IconButton size="small" aria-label="Edit" title="Edit" onClick={() => openDialog(h)} sx={{ color: "var(--primary)" }}>
                        <MdEdit size={16} />
                      </IconButton>
                      <IconButton size="small" aria-label="Delete" title="Delete" onClick={() => handleDelete(h.id)} sx={{ color: "#ef5350" }}>
                        <MdDelete size={16} />
                      </IconButton>
                    </div>
                  </td>
                </tr>
              ))}
              {displayed.length === 0 && <EmptyCell cols={5} text="No Data" />}
            </tbody>
          </table>
        </div>
      </div>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        fullWidth
        maxWidth="xs"
        PaperProps={{ sx: { borderRadius: "12px", m: 2, width: "min(420px, calc(100% - 32px))" } }}
      >
        <DialogTitle sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", pb: 1, px: 2.5 }}>
          <span className="text-base font-semibold text-ink">{editing ? "Edit holiday" : "Add holiday"}</span>
          <IconButton onClick={() => setOpen(false)} size="small" aria-label="Close" sx={{ color: "var(--muted)" }}>
            <MdClose size={20} />
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ px: 2.5, pt: 1, pb: 2.5 }}>
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4 pt-1">
            <Field label="Name" required error={errors.name}>
              <TextInput value={name} onChange={(v) => { setName(v); setErrors((e) => ({ ...e, name: undefined })); }} invalid={!!errors.name} />
            </Field>
            <Field label="Date" required error={errors.date}>
              <TextInput type="date" value={date} onChange={(v) => { setDate(v); setErrors((e) => ({ ...e, date: undefined })); }} invalid={!!errors.date} />
            </Field>
            <label className="flex items-center gap-2 text-sm text-body cursor-pointer">
              <input
                type="checkbox"
                checked={affectsPayment}
                onChange={(e) => setAffectsPayment(e.target.checked)}
                className="accent-[color:var(--primary)] w-4 h-4"
              />
              <span>Student's payment and teacher's salary</span>
            </label>
            <div className="flex gap-2">
              <button type="submit" className={BTN_PRIMARY + " !text-sm !py-2 !px-6"}>Submit</button>
              <button type="button" onClick={() => setOpen(false)} className={BTN_GHOST + " !text-sm !py-2"}>Cancel</button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
