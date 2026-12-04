import { useState } from "react";
import { FiEdit2, FiPlus, FiTrash2 } from "react-icons/fi";
import { catalogApi, type ApiRoom } from "../../../../../api";
import { RightDrawer } from "../../../../../components/RightDrawer";
import { useData } from "../../../../../Context/DataContext";
import { useAuth } from "../../../../../Context/AuthContext";
import { tr } from "../../../../../i18n";
import { BTN_GHOST, BTN_PRIMARY, CARD_CLS } from "../../../../Finance/lib";
import { EmptyCell, Field, LoadState, SelectInput, TextInput } from "../../../../Finance/ui";

interface FormState {
  name: string;
  capacity: string;
  branchId: string;
}

const defaultForm: FormState = { name: "", capacity: "", branchId: "" };
const th = "px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wide whitespace-nowrap";

export const Rooms = () => {
  const { rooms, branches, mutate, loading, loadError, refresh } = useData();
  const { user } = useAuth();
  const canDelete = user?.role === "ceo" || user?.role === "admin"; // serverda ham shunday
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<ApiRoom | null>(null);
  const [form, setForm] = useState<FormState>(defaultForm);
  const [errors, setErrors] = useState<{ name?: string; capacity?: string }>({});
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setForm((p) => ({ ...p, [k]: v }));
    if (k === "name" || k === "capacity") setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const openAddDrawer = () => {
    setEditingRoom(null);
    setForm(defaultForm);
    setErrors({});
    setDrawerOpen(true);
  };

  const openEditDrawer = (room: ApiRoom) => {
    setEditingRoom(room);
    setForm({ name: room.name, capacity: String(room.capacity), branchId: room.branchId ? String(room.branchId) : "" });
    setErrors({});
    setDrawerOpen(true);
  };

  const handleDelete = async (room: ApiRoom) => {
    if (!window.confirm(tr("Bu xonani o'chirasizmi?"))) return;
    await mutate(() => catalogApi.removeRoom(room.id), "Xona o'chirildi");
  };

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const next: typeof errors = {};
    const name = form.name.trim();
    if (!name) next.name = "Required";
    else if (rooms.some((r) => r.id !== editingRoom?.id && r.name.toLowerCase() === name.toLowerCase())) next.name = "A room with this name already exists";
    const cap = form.capacity.trim() === "" ? 20 : Number(form.capacity);
    if (!Number.isInteger(cap) || cap < 1) next.capacity = "Enter a whole number, at least 1";
    setErrors(next);
    if (Object.keys(next).length) return;

    const payload = { name, capacity: cap, branchId: form.branchId ? Number(form.branchId) : null };
    setSaving(true);
    const ok = editingRoom
      ? await mutate(() => catalogApi.updateRoom(editingRoom.id, payload), "Xona yangilandi")
      : await mutate(() => catalogApi.createRoom(payload), "Xona qo'shildi");
    setSaving(false);
    if (ok) setDrawerOpen(false);
  };

  return (
    <div className="p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <h1 className="text-xl sm:text-2xl font-normal text-ink">Rooms</h1>
        <button type="button" onClick={openAddDrawer} className={BTN_PRIMARY + " !rounded-full !px-6 !py-2 !text-[13px] uppercase tracking-wider"}>
          <FiPlus size={15} /> <span>Add New</span>
        </button>
      </div>

      <LoadState loading={loading} error={loadError} onRetry={() => void refresh()} hasData={rooms.length > 0} />

      <div className={`${CARD_CLS} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="min-w-[520px] w-full text-sm">
            <thead>
              <tr className="border-b border-line bg-surface2">
                <th className={th + " w-20"}>id</th>
                <th className={th}>Name</th>
                <th className={th}>Branch</th>
                <th className={th}>Room capacity</th>
                <th className={th + " text-right"}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rooms.map((room) => (
                <tr key={room.id} className="border-b border-line last:border-0 hover:bg-surface2 transition-colors text-body">
                  <td className="px-4 py-3 text-muted">{room.id}</td>
                  <td className="px-4 py-3 text-ink font-medium">{room.name}</td>
                  <td className="px-4 py-3">{room.branch?.name ?? "—"}</td>
                  <td className="px-4 py-3">{room.capacity}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button type="button" title="Edit" aria-label="Edit" onClick={() => openEditDrawer(room)} className="p-2 rounded text-body hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--primary)]">
                        <FiEdit2 size={17} />
                      </button>
                      {canDelete && (
                        <button type="button" title="Delete" aria-label="Delete" onClick={() => handleDelete(room)} className="p-2 rounded text-red-500 hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400">
                          <FiTrash2 size={17} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {rooms.length === 0 && !loading && <EmptyCell cols={5} text="No Data" />}
            </tbody>
          </table>
        </div>
      </div>

      <RightDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title={editingRoom ? "Edit room" : "Add new room"} width={380}>
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <Field label="Name" required error={errors.name}>
            <TextInput value={form.name} onChange={(v) => set("name", v)} invalid={!!errors.name} />
          </Field>
          <Field label="Branch">
            <SelectInput value={form.branchId} onChange={(v) => set("branchId", v)} options={branches.map((b) => ({ value: String(b.id), label: b.name }))} placeholder="No branch" />
          </Field>
          <Field label="Room capacity" error={errors.capacity}>
            <TextInput type="number" min="1" value={form.capacity} onChange={(v) => set("capacity", v)} placeholder="20" invalid={!!errors.capacity} />
          </Field>
          <div className="flex gap-2 pt-1">
            <button type="submit" disabled={saving} className={BTN_PRIMARY + " !rounded-full !px-8 !py-2.5 !text-sm"}>Submit</button>
            <button type="button" onClick={() => setDrawerOpen(false)} className={BTN_GHOST + " !rounded-full !py-2.5 !text-sm"}>Cancel</button>
          </div>
        </form>
      </RightDrawer>
    </div>
  );
};
