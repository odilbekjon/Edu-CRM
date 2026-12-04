import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import { MdArrowBack, MdClose, MdDelete, MdEdit, MdRefresh } from "react-icons/md";
import { formatStudentPhone } from "../../../../../api";
import { useData } from "../../../../../Context/DataContext";
import { tr } from "../../../../../i18n";
import { BTN_GHOST, BTN_PRIMARY, CARD_CLS, digitsOnly, fmt, norm } from "../../../../Finance/lib";
import { EmptyCell, Field, LoadState, Pager, TextInput } from "../../../../Finance/ui";
import { PreviewNotice } from "../../../common";
import { useLocalList } from "../../../useLocalList";

interface ArchiveReason {
  id: number;
  name: string;
}

const INITIAL_REASONS: ArchiveReason[] = [
  { id: 1, name: "Moving Away" },
  { id: 2, name: "Can't Afford" },
  { id: 3, name: "Not Satisfied" },
  { id: 4, name: "Can't handle" },
  { id: 5, name: "Failed an Exam" },
  { id: 6, name: "Finished" },
  { id: 7, name: "Changed The Group" },
  { id: 8, name: "No contact" },
];

const PAGE_SIZE = 10;
const th = "px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wide whitespace-nowrap";

export const Archive = () => {
  const { apiStudents, deleteStudents, updateStudent, loading, loadError, refresh } = useData();
  const [view, setView] = useState<"archive" | "reasons">("archive");
  const { items: reasons, update: setReasons, nextId } = useLocalList<ArchiveReason>("crm_archive_reasons", INITIAL_REASONS);

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<number | null>(null);

  // Reason dialog (qo'shish/tahrirlash)
  const [dialog, setDialog] = useState<{ id: number | null } | null>(null);
  const [reasonName, setReasonName] = useState("");
  const [reasonError, setReasonError] = useState<string>();

  useEffect(() => {
    setPage(1);
  }, [search]);

  // Arxivlangan o'quvchilar — faol bo'lmagan (active=false) o'quvchilar
  const archived = useMemo(() => apiStudents.filter((s) => !s.active), [apiStudents]);
  const filtered = useMemo(() => {
    const q = norm(search);
    const qd = digitsOnly(search);
    if (!q) return archived;
    return archived.filter((s) => s.fullName.toLowerCase().includes(q) || (qd && s.phone.includes(qd)));
  }, [archived, search]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const curPage = Math.min(page, pages);
  const pageData = filtered.slice((curPage - 1) * PAGE_SIZE, curPage * PAGE_SIZE);

  const restore = async (id: number) => {
    setBusyId(id);
    await updateStudent(id, { active: true });
    setBusyId(null);
  };

  const remove = async (id: number) => {
    if (!window.confirm(tr("Bu o'quvchi butunlay o'chiriladi. Davom etasizmi?"))) return;
    setBusyId(id);
    await deleteStudents([id]);
    setBusyId(null);
  };

  const openDialog = (r: ArchiveReason | null) => {
    setDialog({ id: r?.id ?? null });
    setReasonName(r?.name ?? "");
    setReasonError(undefined);
  };

  const submitReason = (ev: React.FormEvent) => {
    ev.preventDefault();
    const name = reasonName.trim();
    if (!name) return setReasonError("Required");
    if (reasons.some((r) => r.id !== dialog?.id && r.name.toLowerCase() === name.toLowerCase())) return setReasonError("A template with this name already exists");
    const saved = dialog?.id != null
      ? setReasons((prev) => prev.map((r) => (r.id === dialog.id ? { ...r, name } : r)))
      : setReasons((prev) => [...prev, { id: nextId(), name }]);
    if (saved) setDialog(null);
  };

  const deleteReason = (id: number) => {
    if (!window.confirm(tr("Bu shablonni o'chirasizmi?"))) return;
    setReasons((prev) => prev.filter((r) => r.id !== id));
  };

  const balanceColor = (b: number) => (b > 0 ? "text-green-600 dark:text-green-400" : b < 0 ? "text-red-500" : "text-muted");

  const reasonDialog = (
    <Dialog
      open={!!dialog}
      onClose={() => setDialog(null)}
      PaperProps={{ sx: { borderRadius: "12px", m: 2, width: "min(380px, calc(100% - 32px))" } }}
    >
      <DialogTitle sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", pb: 1 }}>
        <span className="text-base font-semibold text-ink">{dialog?.id != null ? "Edit template" : "Add template"}</span>
        <IconButton onClick={() => setDialog(null)} size="small" aria-label="Close" sx={{ color: "var(--muted)" }}>
          <MdClose size={18} />
        </IconButton>
      </DialogTitle>
      <DialogContent sx={{ pt: 1, pb: 2.5 }}>
        <form onSubmit={submitReason} noValidate className="flex flex-col gap-4 pt-1">
          <Field label="Name" required error={reasonError}>
            <TextInput value={reasonName} onChange={(v) => { setReasonName(v); setReasonError(undefined); }} invalid={!!reasonError} />
          </Field>
          <div className="flex gap-2">
            <button type="submit" className={BTN_PRIMARY + " !text-sm !py-2 !px-6"}>Submit</button>
            <button type="button" onClick={() => setDialog(null)} className={BTN_GHOST + " !text-sm !py-2"}>Cancel</button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );

  // ── VIEW: REASONS FOR ARCHIVING ──
  if (view === "reasons") {
    return (
      <div className="p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <IconButton onClick={() => setView("archive")} size="small" aria-label="Back" sx={{ color: "var(--text)" }}>
              <MdArrowBack size={20} />
            </IconButton>
            <h1 className="text-xl sm:text-2xl font-semibold text-ink">Reasons for archiving</h1>
          </div>
          <button type="button" onClick={() => openDialog(null)} className={BTN_PRIMARY + " !rounded-full !px-6 !py-2 !text-sm"}>
            Add template
          </button>
        </div>

        <PreviewNotice server="Templates are saved on the server and are not attached to archived students.">Templates are saved only in this browser for now (no server yet) and are not attached to archived students.</PreviewNotice>

        <div className={`${CARD_CLS} overflow-hidden max-w-2xl`}>
          <div className="overflow-x-auto">
            <table className="min-w-[360px] w-full text-sm">
              <thead>
                <tr className="border-b border-line bg-surface2">
                  <th className={th + " w-20"}>id</th>
                  <th className={th}>Name</th>
                  <th className={th + " text-right"}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {reasons.map((r) => (
                  <tr key={r.id} className="border-b border-line last:border-0 hover:bg-surface2 transition-colors text-body">
                    <td className="px-4 py-3 text-muted">{r.id}</td>
                    <td className="px-4 py-3 text-ink">{r.name}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <IconButton size="small" aria-label="Edit" title="Edit" sx={{ color: "var(--muted)" }} onClick={() => openDialog(r)}>
                          <MdEdit size={16} />
                        </IconButton>
                        <IconButton size="small" aria-label="Delete" title="Delete" sx={{ color: "#ef5350" }} onClick={() => deleteReason(r.id)}>
                          <MdDelete size={16} />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                ))}
                {reasons.length === 0 && <EmptyCell cols={3} text="No Data" />}
              </tbody>
            </table>
          </div>
        </div>
        {reasonDialog}
      </div>
    );
  }

  // ── VIEW: ARCHIVE ──
  return (
    <div className="p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h1 className="text-xl sm:text-2xl font-semibold text-ink">Archive</h1>
        <button type="button" onClick={() => setView("reasons")} className={BTN_GHOST + " !text-sm !py-2"}>
          Reasons for archiving
        </button>
      </div>

      <LoadState loading={loading} error={loadError} onRetry={() => void refresh()} hasData={apiStudents.length > 0} />

      <div className={`${CARD_CLS} px-5 py-4 mb-4`}>
        <div className="max-w-sm">
          <Field label="Search">
            <TextInput value={search} onChange={setSearch} placeholder="Search by name or phone" />
          </Field>
        </div>
      </div>

      <div className={`${CARD_CLS} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="min-w-[640px] w-full text-sm">
            <thead>
              <tr className="border-b border-line bg-surface2">
                <th className={th + " w-10"}>#</th>
                <th className={th}>Name</th>
                <th className={th}>Branch</th>
                <th className={th}>Balance</th>
                <th className={th}>Phone</th>
                <th className={th + " text-right"}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageData.map((s, i) => (
                <tr key={s.id} className="border-b border-line last:border-0 hover:bg-surface2 transition-colors text-body">
                  <td className="px-4 py-3 text-muted text-xs">{(curPage - 1) * PAGE_SIZE + i + 1}</td>
                  <td className="px-4 py-3 font-medium text-ink">
                    <Link to={`/students/${s.id}`} className="hover:text-[color:var(--primary)] hover:underline">{s.fullName}</Link>
                  </td>
                  <td className="px-4 py-3">{s.branch?.name ?? "—"}</td>
                  <td className={`px-4 py-3 whitespace-nowrap font-semibold ${balanceColor(s.balance)}`}>{fmt(s.balance)} UZS</td>
                  <td className="px-4 py-3 whitespace-nowrap">{formatStudentPhone(s.phone)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <IconButton size="small" aria-label="Restore" title="Restore" disabled={busyId === s.id} sx={{ color: "var(--primary)" }} onClick={() => restore(s.id)}>
                        <MdRefresh size={18} />
                      </IconButton>
                      <IconButton size="small" aria-label="Delete" title="Delete" disabled={busyId === s.id} sx={{ color: "#ef5350" }} onClick={() => remove(s.id)}>
                        <MdDelete size={18} />
                      </IconButton>
                    </div>
                  </td>
                </tr>
              ))}
              {pageData.length === 0 && !loading && <EmptyCell cols={6} text="No Data" />}
            </tbody>
          </table>
        </div>
        <Pager page={curPage} pageSize={PAGE_SIZE} total={filtered.length} onPage={setPage} noun="students" />
      </div>
    </div>
  );
};
