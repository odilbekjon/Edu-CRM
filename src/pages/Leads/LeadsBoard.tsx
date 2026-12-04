import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Autocomplete, Avatar, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  Divider, IconButton, ListItemIcon, Menu, MenuItem, Paper, Stack, TextField, Typography,
} from "@mui/material";
import { FiMoreHorizontal, FiPhone, FiPlus } from "react-icons/fi";
import { MdClose } from "react-icons/md";
import * as XLSX from "xlsx";

import { errorMessage, formatPhone, leadsApi, phoneDigits, type ApiLead } from "../../api";
import { useData } from "../../Context/DataContext";
import { useToast } from "../../Context/ToastContext";
import { FromWhere } from "../../components/FromWhere";
import { EMPTY_LEAD_FILTERS, hasLeadFilters, type LeadFilters } from "../../components/FromWhere/filters";
import { formatPhoneInput } from "../../components/AddStudent/studentForm";
import { ConfirmDialog, EmptyState, LoadErrorBanner } from "../Students/SharedUi";
import { digitsOnly, localISO, safeFileName } from "../Students/shared";

type Status = ApiLead["status"];

const OPEN_STATUSES: Status[] = ["new", "contacted", "trial"];
const CLOSED_STATUSES: Status[] = ["converted", "lost"];

const STATUS_META: Record<Status, { label: string; color: string }> = {
  new: { label: "New", color: "#3b82f6" },
  contacted: { label: "Contacted", color: "#f59e0b" },
  trial: { label: "Trial lesson", color: "#8b5cf6" },
  converted: { label: "Converted", color: "#16a34a" },
  lost: { label: "Lost", color: "#94a3b8" },
};

const DEFAULT_SOURCES = ["Instagram", "Telegram", "Website application", "Friend", "Walk-in"];
const AVATAR_COLORS = ["#f59e42", "#4f8ef7", "#a78bfa", "#34d399", "#f87171"];

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).map((n) => n[0]).join("").toUpperCase().slice(0, 2) || "?";

const shownPhone = (p: string) => (/^\d{9}$/.test(p.replace(/\D/g, "")) ? formatPhone(p) : "");
const shownDate = (iso: string) => localISO(new Date(iso)).split("-").reverse().join(".");

const fieldSx = {
  "& .MuiOutlinedInput-root": {
    borderRadius: "8px", fontSize: 14, bgcolor: "var(--surface)",
    "& fieldset": { borderColor: "var(--border)" },
    "&:hover fieldset": { borderColor: "var(--border-strong)" },
    "&.Mui-focused fieldset": { borderColor: "var(--primary)" },
  },
} as const;

/* ───────── Lead qo'shish / tahrirlash ───────── */
interface LeadFormState { name: string; phone: string; source: string; courseId: string; comment: string }
const EMPTY_FORM: LeadFormState = { name: "", phone: "", source: "", courseId: "", comment: "" };

const LeadFormDialog = ({
  open, lead, defaultStatus, sources, onClose, onSaved,
}: {
  open: boolean;
  lead: ApiLead | null;
  defaultStatus: Status;
  sources: string[];
  onClose: () => void;
  onSaved: () => void;
}) => {
  const { courses } = useData();
  const { toast } = useToast();
  const [form, setForm] = useState<LeadFormState>(EMPTY_FORM);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  // Faqat ochilganda to'ldiriladi (fon yangilanishlari kiritilayotgan matnni o'chirmasin)
  const leadRef = useRef(lead);
  leadRef.current = lead;
  useEffect(() => {
    if (!open) return;
    const l = leadRef.current;
    setForm(l
      ? {
        name: l.name,
        phone: formatPhoneInput(l.phone),
        source: l.source ?? "",
        courseId: l.course ? String(l.course.id) : "",
        comment: l.comment ?? "",
      }
      : EMPTY_FORM);
    setSubmitted(false);
  }, [open]);

  const errors: Partial<Record<"name" | "phone", string>> = {};
  if (form.name.trim().length < 2) errors.name = "Name must be at least 2 characters";
  if (phoneDigits(form.phone).length !== 9) errors.phone = "Phone number must have 9 digits";
  const err = (k: keyof typeof errors) => (submitted ? errors[k] : undefined);

  const set = <K extends keyof LeadFormState>(k: K, v: LeadFormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    if (saving) return;
    setSubmitted(true);
    if (Object.keys(errors).length > 0) return;
    setSaving(true);
    try {
      const body = {
        name: form.name.trim(),
        phone: phoneDigits(form.phone),
        source: form.source.trim() || null,
        courseId: form.courseId ? Number(form.courseId) : null,
        comment: form.comment.trim() || null,
      };
      if (lead) await leadsApi.update(lead.id, body);
      else await leadsApi.create({ ...body, status: defaultStatus });
      toast(lead ? "Lead yangilandi" : "Lead qo'shildi", "success");
      onSaved();
      onClose();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setSaving(false);
    }
  };

  const sourceOptions = useMemo(() => [...new Set([...DEFAULT_SOURCES, ...sources])], [sources]);

  return (
    <Dialog
      open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="xs"
      PaperProps={{ sx: { borderRadius: 3, m: { xs: 2, sm: 4 } } }}
    >
      <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
        <Typography component="span" fontSize={17} fontWeight={700}>{lead ? "Edit lead" : "Add lead"}</Typography>
        <IconButton size="small" aria-label="Close" onClick={onClose} disabled={saving} sx={{ color: "var(--muted)" }}>
          <MdClose size={20} />
        </IconButton>
      </DialogTitle>
      <DialogContent>
        <Stack component="form" noValidate gap={2} sx={{ pt: 1 }} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <TextField
            label="Name" size="small" fullWidth autoFocus value={form.name} onChange={(e) => set("name", e.target.value)}
            error={Boolean(err("name"))} helperText={err("name")} sx={fieldSx}
          />
          <TextField
            label="Phone" size="small" fullWidth value={form.phone} placeholder="90 123 45 67" inputMode="tel"
            onChange={(e) => set("phone", formatPhoneInput(e.target.value))}
            error={Boolean(err("phone"))} helperText={err("phone")} sx={fieldSx}
            InputProps={{ startAdornment: <Typography fontSize={14} color="var(--muted)" sx={{ mr: 1 }}>+998</Typography> }}
          />
          <Autocomplete
            freeSolo size="small" options={sourceOptions} value={form.source}
            onInputChange={(_, v) => set("source", v)}
            renderInput={(params) => <TextField {...params} label="Source" sx={fieldSx} />}
          />
          <TextField
            select label="Course" size="small" fullWidth value={form.courseId} onChange={(e) => set("courseId", e.target.value)} sx={fieldSx}
          >
            <MenuItem value="" sx={{ fontSize: 14 }}>Not selected</MenuItem>
            {courses.map((c) => <MenuItem key={c.id} value={String(c.id)} sx={{ fontSize: 14 }}>{c.name}</MenuItem>)}
          </TextField>
          <TextField
            label="Comment" size="small" fullWidth multiline minRows={2} maxRows={6} value={form.comment}
            onChange={(e) => set("comment", e.target.value)} sx={fieldSx}
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} disabled={saving} sx={{ color: "var(--muted)" }}>Cancel</Button>
        <Button variant="contained" onClick={() => void submit()} disabled={saving} sx={{ borderRadius: 2, px: 3 }}>
          {saving ? "Saving..." : "Save"}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

/* ───────── O'quvchiga aylantirish ───────── */
const ConvertDialog = ({
  lead, onClose, onConfirm,
}: {
  lead: ApiLead | null;
  onClose: () => void;
  onConfirm: (groupId: number | undefined) => Promise<void>;
}) => {
  const { groups } = useData();
  const [groupId, setGroupId] = useState("");
  const [busy, setBusy] = useState(false);
  const open = Boolean(lead);

  useEffect(() => { if (open) setGroupId(""); }, [open]);

  const activeGroups = useMemo(() => groups.filter((g) => (g.status ?? "Active") === "Active"), [groups]);

  return (
    <Dialog
      open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="xs"
      PaperProps={{ sx: { borderRadius: 3, m: { xs: 2, sm: 4 } } }}
    >
      <DialogTitle sx={{ fontWeight: 700 }}>Convert to student</DialogTitle>
      <DialogContent>
        <Typography fontSize={14} color="text.secondary" sx={{ mb: 2 }}>
          <Box component="strong" sx={{ color: "var(--ink)" }}>{lead?.name}</Box>
        </Typography>
        <TextField
          select fullWidth size="small" label="Add to group (optional)" value={groupId}
          onChange={(e) => setGroupId(e.target.value)} sx={fieldSx}
        >
          <MenuItem value="" sx={{ fontSize: 14 }}>No group</MenuItem>
          {activeGroups.map((g) => (
            <MenuItem key={g.id} value={String(g.id)} sx={{ fontSize: 14 }}>{`${g.name} — ${g.course}`}</MenuItem>
          ))}
        </TextField>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} disabled={busy} sx={{ color: "var(--muted)" }}>Cancel</Button>
        <Button
          variant="contained" disabled={busy} sx={{ borderRadius: 2 }}
          onClick={async () => {
            setBusy(true);
            try { await onConfirm(groupId ? Number(groupId) : undefined); } finally { setBusy(false); }
          }}
        >
          Convert
        </Button>
      </DialogActions>
    </Dialog>
  );
};

/* ───────── Doska ───────── */
export const LeadsBoard = () => {
  const { toast } = useToast();
  const { courses, refresh: refreshData } = useData();

  const [leads, setLeads] = useState<ApiLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filters, setFilters] = useState<LeadFilters>(EMPTY_LEAD_FILTERS);

  const [formState, setFormState] = useState<{ lead: ApiLead | null; status: Status } | null>(null);
  const [menu, setMenu] = useState<{ el: HTMLElement; lead: ApiLead } | null>(null);
  const [convertLead, setConvertLead] = useState<ApiLead | null>(null);
  const [deleteLead, setDeleteLead] = useState<ApiLead | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [dragId, setDragId] = useState<number | null>(null);
  const [overCol, setOverCol] = useState<Status | null>(null);

  const alive = useRef(true);
  const reqId = useRef(0);
  const load = useCallback(async () => {
    const id = ++reqId.current;
    try {
      const rows = await leadsApi.list();
      if (alive.current && id === reqId.current) { setLeads(rows); setLoadError(null); }
    } catch (e) {
      if (alive.current && id === reqId.current) setLoadError(errorMessage(e));
    } finally {
      if (alive.current && id === reqId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    void load();
    return () => { alive.current = false; };
  }, [load]);

  const sources = useMemo(
    () => [...new Set(leads.map((l) => (l.source ?? "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [leads],
  );

  const filtered = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    const qd = digitsOnly(q);
    return leads.filter((l) => {
      if (q) {
        const hit = l.name.toLowerCase().includes(q)
          || (l.comment ?? "").toLowerCase().includes(q)
          || (l.source ?? "").toLowerCase().includes(q)
          || Boolean(qd && digitsOnly(l.phone).includes(qd));
        if (!hit) return false;
      }
      if (filters.source && (l.source ?? "").trim() !== filters.source) return false;
      if (filters.course && String(l.course?.id ?? "") !== filters.course) return false;
      const day = localISO(new Date(l.createdAt));
      if (filters.from && day < filters.from) return false;
      if (filters.to && day > filters.to) return false;
      return true;
    });
  }, [leads, filters]);

  const statuses = filters.closed ? CLOSED_STATUSES : OPEN_STATUSES;
  const filtering = hasLeadFilters(filters);

  /* ── amallar ── */
  const act = async (id: number, fn: () => Promise<unknown>, ok?: string) => {
    setBusyId(id);
    try {
      await fn();
      if (ok) toast(ok, "success");
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      await load();
      if (alive.current) setBusyId(null);
    }
  };

  const moveTo = async (lead: ApiLead, status: Status, ok?: string) => {
    if (lead.status === status) return;
    setLeads((p) => p.map((l) => (l.id === lead.id ? { ...l, status } : l))); // optimistik
    await act(lead.id, () => leadsApi.update(lead.id, { status }), ok);
  };

  const handleConvert = async (groupId: number | undefined) => {
    const lead = convertLead;
    if (!lead) return;
    setBusyId(lead.id);
    try {
      await leadsApi.convert(lead.id, groupId);
      toast("O'quvchiga aylantirildi", "success");
      setConvertLead(null);
      await refreshData();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      await load();
      if (alive.current) setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteLead) return;
    setDeleting(true);
    try {
      await leadsApi.remove(deleteLead.id);
      toast("O'chirildi", "success");
      setDeleteLead(null);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      await load();
      if (alive.current) setDeleting(false);
    }
  };

  const handleExport = () => {
    try {
      const data = filtered.map((l, i) => ({
        "#": i + 1,
        Name: l.name,
        Phone: shownPhone(l.phone),
        Source: l.source ?? "",
        Course: l.course?.name ?? "",
        Status: STATUS_META[l.status].label,
        Comment: l.comment ?? "",
        Created: shownDate(l.createdAt),
      }));
      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Leads");
      XLSX.writeFile(wb, `${safeFileName("leads", "leads")}.xlsx`);
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  const onDrop = (status: Status) => {
    const lead = leads.find((l) => l.id === dragId);
    setDragId(null);
    setOverCol(null);
    if (lead) void moveTo(lead, status);
  };

  /* ── UI ── */
  const renderCard = (lead: ApiLead, idx: number) => {
    const phone = shownPhone(lead.phone);
    const open = OPEN_STATUSES.includes(lead.status);
    return (
      <Paper
        key={lead.id}
        variant="outlined"
        draggable={open && busyId !== lead.id}
        onDragStart={(e) => { setDragId(lead.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(lead.id)); }}
        onDragEnd={() => { setDragId(null); setOverCol(null); }}
        sx={{
          borderRadius: "10px", overflow: "hidden", bgcolor: "var(--surface)", borderColor: "var(--border)",
          cursor: open ? "grab" : "default", opacity: busyId === lead.id || dragId === lead.id ? 0.55 : 1,
          transition: "border-color 0.15s, box-shadow 0.15s, opacity 0.15s",
          "&:hover": { borderColor: "var(--primary)", boxShadow: "var(--shadow-sm)" },
        }}
      >
        <Box sx={{ p: 1.25, display: "flex", gap: 1, alignItems: "flex-start" }}>
          <Avatar sx={{ width: 32, height: 32, fontSize: 12, fontWeight: 700, bgcolor: AVATAR_COLORS[idx % AVATAR_COLORS.length], flexShrink: 0 }}>
            {initials(lead.name)}
          </Avatar>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography sx={{ fontSize: 13.5, fontWeight: 600, lineHeight: 1.3, color: "var(--ink)", wordBreak: "break-word" }}>
              {lead.name}
            </Typography>
            {phone ? (
              <Typography
                component="a" href={`tel:+998${digitsOnly(lead.phone)}`} onClick={(e: React.MouseEvent) => e.stopPropagation()}
                sx={{ fontSize: 12.5, color: "var(--primary)", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 0.5, "&:hover": { textDecoration: "underline" } }}
              >
                <FiPhone size={11} />{phone}
              </Typography>
            ) : (
              <Typography sx={{ fontSize: 12.5, color: "var(--muted)" }}>—</Typography>
            )}
          </Box>
          <IconButton
            size="small" aria-label="More actions" aria-haspopup="menu" disabled={busyId === lead.id}
            onClick={(e) => setMenu({ el: e.currentTarget, lead })}
            sx={{ color: "var(--muted)", mt: -0.25, mr: -0.5 }}
          >
            <FiMoreHorizontal size={16} />
          </IconButton>
        </Box>

        {(lead.course || lead.source) && (
          <Stack direction="row" gap={0.5} flexWrap="wrap" sx={{ px: 1.25, pb: 1 }}>
            {lead.course && <Chip size="small" label={lead.course.name} sx={{ height: 20, fontSize: 11, fontWeight: 600, bgcolor: "var(--primary-tint)", color: "var(--primary)" }} />}
            {lead.source && <Chip size="small" variant="outlined" label={lead.source} sx={{ height: 20, fontSize: 11, color: "var(--muted)", borderColor: "var(--border)" }} />}
          </Stack>
        )}

        {lead.comment && (
          <Typography
            sx={{
              px: 1.25, pb: 1, fontSize: 12, color: "var(--text)", wordBreak: "break-word",
              display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden",
            }}
          >
            {lead.comment}
          </Typography>
        )}

        <Box sx={{ bgcolor: "var(--surface-2)", borderTop: "1px solid var(--border)", px: 1.25, py: 0.5 }}>
          <Typography sx={{ fontSize: 11, color: "var(--muted)" }}>{shownDate(lead.createdAt)}</Typography>
        </Box>
      </Paper>
    );
  };

  const menuLead = menu?.lead ?? null;
  const menuOpen = menuLead ? OPEN_STATUSES.includes(menuLead.status) : false;

  return (
    <Box>
      <FromWhere
        value={filters}
        onChange={setFilters}
        sources={sources}
        courses={courses.map((c) => ({ id: c.id, name: c.name }))}
        loading={loading}
        onRefresh={() => void load()}
        onExport={handleExport}
        exportDisabled={filtered.length === 0}
      />

      <Box sx={{ mt: 2 }}>
        {loadError && <LoadErrorBanner message={loadError} onRetry={() => { setLoading(true); void load(); }} />}

        {loading && leads.length === 0 ? (
          <Box sx={{ py: 8, display: "grid", placeItems: "center" }}><CircularProgress size={28} /></Box>
        ) : (
          <Box
            sx={{
              display: "grid",
              gridAutoFlow: { xs: "column", md: "row" },
              gridAutoColumns: { xs: "min(86vw, 320px)", md: "minmax(0, 1fr)" },
              gridTemplateColumns: { md: `repeat(${statuses.length}, minmax(0, 1fr))` },
              gap: 1.5,
              alignItems: "start",
              overflowX: { xs: "auto", md: "visible" },
              pb: { xs: 1, md: 0 },
              scrollSnapType: { xs: "x proximity", md: "none" },
            }}
          >
            {statuses.map((status) => {
              const meta = STATUS_META[status];
              const total = leads.filter((l) => l.status === status).length;
              const list = filtered.filter((l) => l.status === status);
              const isOver = overCol === status && dragId !== null;
              return (
                <Box
                  key={status}
                  onDragOver={(e) => { if (dragId !== null && OPEN_STATUSES.includes(status)) { e.preventDefault(); if (overCol !== status) setOverCol(status); } }}
                  onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOverCol((c) => (c === status ? null : c)); }}
                  onDrop={(e) => { e.preventDefault(); if (OPEN_STATUSES.includes(status)) onDrop(status); }}
                  sx={{
                    scrollSnapAlign: "start", minWidth: 0, minHeight: 220,
                    bgcolor: isOver ? "var(--primary-tint)" : "var(--surface-2)",
                    border: "1px solid", borderColor: isOver ? "var(--primary)" : "var(--border)",
                    borderRadius: "12px", display: "flex", flexDirection: "column", transition: "background-color 0.15s, border-color 0.15s",
                  }}
                >
                  <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1} sx={{ px: 1.5, py: 1.1, borderBottom: "1px solid var(--border)" }}>
                    <Stack direction="row" alignItems="center" gap={1} sx={{ minWidth: 0 }}>
                      <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: meta.color, flexShrink: 0 }} />
                      <Typography sx={{ fontSize: 13, fontWeight: 700, color: "var(--ink)" }} noWrap>{meta.label}</Typography>
                      <Typography sx={{ fontSize: 12, color: "var(--muted)" }}>
                        {filtering ? `${list.length} / ${total}` : String(total)}
                      </Typography>
                    </Stack>
                    {OPEN_STATUSES.includes(status) && (
                      <IconButton
                        size="small" aria-label={`Add lead — ${meta.label}`}
                        onClick={() => setFormState({ lead: null, status })}
                        sx={{ color: "var(--primary)", bgcolor: "var(--primary-tint)", "&:hover": { bgcolor: "var(--primary-tint)", opacity: 0.85 } }}
                      >
                        <FiPlus size={15} />
                      </IconButton>
                    )}
                  </Stack>

                  <Stack gap={1} sx={{ p: 1.25, flex: 1 }}>
                    {list.length === 0 ? (
                      total === 0 && !filtering
                        ? <EmptyState title="No leads" />
                        : <EmptyState title="No leads found" />
                    ) : list.map(renderCard)}
                  </Stack>
                </Box>
              );
            })}
          </Box>
        )}
      </Box>

      <Menu
        anchorEl={menu?.el ?? null} open={Boolean(menu)} onClose={() => setMenu(null)}
        PaperProps={{ sx: { borderRadius: 2, minWidth: 190 } }}
      >
        {menuLead && menuOpen && (
          <MenuItem sx={{ fontSize: 13 }} onClick={() => { const l = menuLead; setMenu(null); setFormState({ lead: l, status: l.status }); }}>
            Edit
          </MenuItem>
        )}
        {menuLead && menuOpen && OPEN_STATUSES.filter((s) => s !== menuLead.status).map((s) => (
          <MenuItem
            key={s} sx={{ fontSize: 13 }}
            onClick={() => { const l = menuLead; setMenu(null); void moveTo(l, s); }}
          >
            <ListItemIcon sx={{ minWidth: 22 }}>
              <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: STATUS_META[s].color }} />
            </ListItemIcon>
            {`Move to ${STATUS_META[s].label}`}
          </MenuItem>
        ))}
        {menuLead && menuOpen && <Divider />}
        {menuLead && menuOpen && (
          <MenuItem sx={{ fontSize: 13 }} onClick={() => { const l = menuLead; setMenu(null); setConvertLead(l); }}>
            Convert to student
          </MenuItem>
        )}
        {menuLead && menuOpen && (
          <MenuItem sx={{ fontSize: 13 }} onClick={() => { const l = menuLead; setMenu(null); void moveTo(l, "lost", "Lead yopildi"); }}>
            Mark as lost
          </MenuItem>
        )}
        {menuLead && menuLead.status === "lost" && (
          <MenuItem sx={{ fontSize: 13 }} onClick={() => { const l = menuLead; setMenu(null); void moveTo(l, "new", "Lead qayta ochildi"); }}>
            Reopen
          </MenuItem>
        )}
        {menuLead && menuLead.status === "lost" && <Divider />}
        {menuLead && (
          <MenuItem sx={{ fontSize: 13, color: "error.main" }} onClick={() => { const l = menuLead; setMenu(null); setDeleteLead(l); }}>
            Delete
          </MenuItem>
        )}
      </Menu>

      <LeadFormDialog
        open={formState !== null}
        lead={formState?.lead ?? null}
        defaultStatus={formState?.status ?? "new"}
        sources={sources}
        onClose={() => setFormState(null)}
        onSaved={() => void load()}
      />

      <ConvertDialog lead={convertLead} onClose={() => setConvertLead(null)} onConfirm={handleConvert} />

      <ConfirmDialog
        open={deleteLead !== null}
        title="Delete lead"
        busy={deleting}
        onClose={() => setDeleteLead(null)}
        onConfirm={() => void handleDelete()}
      >
        <Box component="strong" sx={{ display: "block", color: "var(--ink)", mb: 0.5 }}>{deleteLead?.name}</Box>
        Lead o'chirilsinmi?
      </ConfirmDialog>
    </Box>
  );
};
