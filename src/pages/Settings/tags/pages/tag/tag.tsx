import { useState } from "react";
import { FiEdit, FiPlus, FiTrash2 } from "react-icons/fi";
import { RightDrawer } from "../../../../../components/RightDrawer";
import { tr } from "../../../../../i18n";
import { BTN_GHOST, BTN_PRIMARY, CARD_CLS } from "../../../../Finance/lib";
import { EmptyCell, Field, SelectInput, TextInput } from "../../../../Finance/ui";
import { PreviewNotice } from "../../../common";
import { useLocalList } from "../../../useLocalList";

interface TagItem {
  id: number;
  name: string;
  from: "Students" | "Teachers";
}

const FROM: TagItem["from"][] = ["Students", "Teachers"];
const th = "px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wide whitespace-nowrap";

export const Tag = () => {
  const { items, update, nextId } = useLocalList<TagItem>("crm_tags");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<TagItem | null>(null);
  const [name, setName] = useState("");
  const [from, setFrom] = useState<TagItem["from"]>("Students");
  const [error, setError] = useState<string>();

  const openAdd = () => {
    setEditing(null); setName(""); setFrom("Students"); setError(undefined); setOpen(true);
  };
  const openEdit = (t: TagItem) => {
    setEditing(t); setName(t.name); setFrom(t.from); setError(undefined); setOpen(true);
  };

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const clean = name.trim();
    if (clean.length < 2) return setError("Name must be at least 2 characters");
    if (items.some((t) => t.id !== editing?.id && t.name.toLowerCase() === clean.toLowerCase() && t.from === from)) {
      return setError("A tag with this name already exists");
    }
    const saved = editing
      ? update((prev) => prev.map((t) => (t.id === editing.id ? { ...t, name: clean, from } : t)))
      : update((prev) => [...prev, { id: nextId(), name: clean, from }]);
    if (saved) setOpen(false);
  };

  const remove = (t: TagItem) => {
    if (!window.confirm(tr("Bu tegni o'chirasizmi?"))) return;
    update((prev) => prev.filter((x) => x.id !== t.id));
  };

  return (
    <div className="p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h1 className="text-xl sm:text-2xl font-semibold text-ink">Tags</h1>
        <button type="button" onClick={openAdd} className={BTN_PRIMARY + " !rounded-full !px-6 !py-2 !text-sm"}>
          <FiPlus size={15} /> <span>Add new</span>
        </button>
      </div>

      <PreviewNotice server={null}>Tags are saved only in this browser for now (no server yet).</PreviewNotice>

      <div className={`${CARD_CLS} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="min-w-[480px] w-full text-sm">
            <thead>
              <tr className="border-b border-line bg-surface2">
                <th className={th + " w-20"}>id</th>
                <th className={th}>Name</th>
                <th className={th}>From Where</th>
                <th className={th + " text-right"}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row.id} className="border-b border-line last:border-0 hover:bg-surface2 transition-colors text-body">
                  <td className="px-4 py-3">{row.id}</td>
                  <td className="px-4 py-3 text-ink font-medium">{row.name}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-[color:var(--primary)] px-3 py-1 text-xs font-semibold text-white">{row.from}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button type="button" onClick={() => openEdit(row)} title="Edit" aria-label="Edit" className="p-2 rounded text-amber-500 hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--primary)]">
                        <FiEdit size={17} />
                      </button>
                      <button type="button" onClick={() => remove(row)} title="Delete" aria-label="Delete" className="p-2 rounded text-red-500 hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400">
                        <FiTrash2 size={17} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {items.length === 0 && <EmptyCell cols={4} text="No Data" />}
            </tbody>
          </table>
        </div>
      </div>

      <RightDrawer open={open} onClose={() => setOpen(false)} title={editing ? "Edit tag" : "Add new tags"} width={400}>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <Field label="Name" required error={error}>
            <TextInput value={name} onChange={(v) => { setName(v); setError(undefined); }} invalid={!!error} />
          </Field>
          <Field label="From Where">
            <SelectInput value={from} onChange={(v) => setFrom(v === "Teachers" ? "Teachers" : "Students")} options={FROM} noEmpty />
          </Field>
          <div className="flex gap-2 pt-1">
            <button type="submit" className={BTN_PRIMARY + " !text-sm !py-2 !px-6"}>Submit</button>
            <button type="button" onClick={() => setOpen(false)} className={BTN_GHOST + " !text-sm !py-2"}>Cancel</button>
          </div>
        </form>
      </RightDrawer>
    </div>
  );
};
