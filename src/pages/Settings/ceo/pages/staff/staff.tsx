import { useMemo, useState } from "react";
import { FiCopy, FiEdit2, FiPlus, FiTrash2 } from "react-icons/fi";
import { Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import { usersApi, formatPhone, phoneDigits, type ApiUser, type Role } from "../../../../../api";
import { RightDrawer } from "../../../../../components/RightDrawer";
import { useData } from "../../../../../Context/DataContext";
import { useAuth } from "../../../../../Context/AuthContext";
import { useToast } from "../../../../../Context/ToastContext";
import { tr } from "../../../../../i18n";
import { BTN_GHOST, BTN_PRIMARY, CARD_CLS } from "../../../../Finance/lib";
import { EmptyCell, Field, LoadState, SelectInput, TextInput } from "../../../../Finance/ui";

// Backend rollari <-> ekrandagi nomlar
const ROLE_LABEL: Record<Role, string> = {
  ceo: "CEO", admin: "Administrator", manager: "Manager", accountant: "Cashier", teacher: "Teacher",
};
const ROLE_ORDER: Role[] = ["ceo", "admin", "manager", "accountant", "teacher"];

interface StaffForm {
  name: string;
  phone: string;
  password: string;
  role: Role | "";
  branchId: string;
  dateOfBirth: string;
  gender: "" | "Male" | "Female";
  active: boolean;
}

const emptyForm: StaffForm = { name: "", phone: "", password: "", role: "", branchId: "", dateOfBirth: "", gender: "", active: true };

type Errors = Partial<Record<"name" | "phone" | "password" | "role", string>>;

const th = "px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wide whitespace-nowrap";

export const Staff = () => {
  const { staff, groups, mutate, branches, loading, loadError, refresh } = useData();
  const { user: me } = useAuth();
  const { toast } = useToast();

  const isCeo = me?.role === "ceo";
  const canDelete = me?.role === "ceo" || me?.role === "admin";
  // CEO/admin rolini faqat CEO bera oladi (server ham shuni talab qiladi)
  const allowedRoles = useMemo(() => ROLE_ORDER.filter((r) => isCeo || (r !== "ceo" && r !== "admin")), [isCeo]);

  const [saving, setSaving] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<ApiUser | null>(null);
  const [form, setForm] = useState<StaffForm>(emptyForm);
  const [errors, setErrors] = useState<Errors>({});
  const [created, setCreated] = useState<{ name: string; phone: string; password: string } | null>(null);

  const set = <K extends keyof StaffForm>(k: K, v: StaffForm[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (k in errors) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm);
    setErrors({});
    setDrawerOpen(true);
  };

  const openEdit = (u: ApiUser) => {
    setEditing(u);
    setForm({
      name: u.fullName, phone: u.phone, password: "", role: u.role, branchId: u.branchId ? String(u.branchId) : "",
      dateOfBirth: u.dob ?? "", gender: u.gender === "Male" || u.gender === "Female" ? u.gender : "", active: u.active,
    });
    setErrors({});
    setDrawerOpen(true);
  };

  const canEditRow = (u: ApiUser) => isCeo || (u.role !== "ceo" && u.role !== "admin");
  const canDeleteRow = (u: ApiUser) => canDelete && u.id !== me?.id && u.role !== "ceo";

  const handleDelete = async (u: ApiUser) => {
    if (!window.confirm(tr("Bu xodimni o'chirasizmi?"))) return;
    await mutate(() => usersApi.remove(u.id), "Xodim o'chirildi");
  };

  const validate = (): Errors => {
    const next: Errors = {};
    if (form.name.trim().length < 2) next.name = "Name must be at least 2 characters";
    if (phoneDigits(form.phone).length !== 9) next.phone = "Phone number must be 9 digits";
    if (!form.role) next.role = "Select a role";
    if (form.password && form.password.length < 4) next.password = "Password must be at least 4 characters";
    if (editing && form.role && editing.role === "teacher" && form.role !== "teacher" && groups.some((g) => g.teacherId === editing.id)) {
      next.role = "This teacher has groups. Move the groups to another teacher first.";
    }
    return next;
  };

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    const box: { password?: string } = {};
    const payload: Record<string, unknown> = {
      fullName: form.name.trim(),
      phone: phoneDigits(form.phone),
      role: form.role,
      branchId: form.branchId ? Number(form.branchId) : null,
      dob: form.dateOfBirth || null,
      gender: form.gender || null,
    };
    if (form.password) payload.password = form.password;

    const ok = editing
      ? await mutate(() => usersApi.update(editing.id, { ...payload, active: form.active }), "Xodim yangilandi")
      : await mutate(async () => {
          const u = await usersApi.create(payload);
          box.password = u.temporaryPassword;
        }, "Xodim qo'shildi");
    setSaving(false);
    if (!ok) return;
    setDrawerOpen(false);
    // Parol kiritilmagan bo'lsa server vaqtinchalik parol yaratadi — uni faqat bir marta ko'rsatamiz
    if (box.password) setCreated({ name: form.name.trim(), phone: phoneDigits(form.phone), password: box.password });
  };

  const copyPassword = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.password);
      toast("Nusxalandi", "success");
    } catch {
      toast("Nusxalab bo'lmadi", "error");
    }
  };

  return (
    <div className="p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h1 className="text-xl sm:text-2xl font-semibold text-ink">Staff</h1>
        <button type="button" onClick={openAdd} className={BTN_PRIMARY + " !rounded-full !px-6 !py-2 !text-sm uppercase tracking-wide"}>
          <FiPlus size={15} /> <span>Add new</span>
        </button>
      </div>

      <LoadState loading={loading} error={loadError} onRetry={() => void refresh()} hasData={staff.length > 0} />

      <div className={`${CARD_CLS} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="min-w-[620px] w-full text-sm">
            <thead>
              <tr className="border-b border-line bg-surface2">
                <th className={th + " w-16"}>id</th>
                <th className={th}>Name</th>
                <th className={th}>Role</th>
                <th className={th}>Branch</th>
                <th className={th}>Phone</th>
                <th className={th + " text-right"}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {staff.map((u) => (
                <tr key={u.id} className="border-b border-line last:border-0 hover:bg-surface2 transition-colors text-body">
                  <td className="px-4 py-3 text-muted">{u.id}</td>
                  <td className="px-4 py-3 text-ink font-medium">
                    {u.fullName}
                    {!u.active && <span className="ml-2 text-[11px] font-normal text-muted">(inactive)</span>}
                  </td>
                  <td className="px-4 py-3">{ROLE_LABEL[u.role]}</td>
                  <td className="px-4 py-3">{u.branch?.name ?? "—"}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{formatPhone(u.phone)}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      {canEditRow(u) && (
                        <button type="button" title="Edit" aria-label="Edit" onClick={() => openEdit(u)} className="p-2 rounded text-[color:var(--primary)] hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--primary)]">
                          <FiEdit2 size={17} />
                        </button>
                      )}
                      {canDeleteRow(u) && (
                        <button type="button" title="Delete" aria-label="Delete" onClick={() => handleDelete(u)} className="p-2 rounded text-red-500 hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400">
                          <FiTrash2 size={17} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {staff.length === 0 && !loading && <EmptyCell cols={6} text="No Data" />}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / edit staff drawer */}
      <RightDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title={editing ? "Edit staff" : "Add New Staff"} width={400}>
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <Field label="Name" required error={errors.name}>
            <TextInput value={form.name} onChange={(v) => set("name", v)} invalid={!!errors.name} />
          </Field>

          <Field label="Phone" required error={errors.phone}>
            <div className="flex">
              <span className="inline-flex items-center rounded-l-md border border-r-0 border-line bg-surface2 px-2.5 text-xs text-body">+998</span>
              <input
                type="tel"
                inputMode="numeric"
                value={form.phone}
                aria-label="Phone"
                aria-invalid={!!errors.phone || undefined}
                onChange={(e) => set("phone", phoneDigits(e.target.value).slice(0, 9))}
                placeholder="90 123 45 67"
                className={`min-w-0 flex-1 rounded-r-md border bg-surface px-2.5 py-[7px] text-xs text-body focus:outline-none focus:border-[color:var(--primary)] ${errors.phone ? "border-red-400" : "border-line"}`}
              />
            </div>
          </Field>

          <Field label="Password" error={errors.password}>
            <TextInput value={form.password} onChange={(v) => set("password", v)} placeholder={editing ? "Leave empty to keep" : "Leave empty to generate"} invalid={!!errors.password} />
          </Field>

          <Field label="Branch">
            <SelectInput value={form.branchId} onChange={(v) => set("branchId", v)} options={branches.map((b) => ({ value: String(b.id), label: b.name }))} placeholder="No branch" />
          </Field>

          <fieldset>
            <legend className="block text-[11px] text-muted font-medium mb-1">Role <span className="text-red-500">*</span></legend>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2 mt-1">
              {allowedRoles.map((r) => (
                <label key={r} className="flex items-center gap-2 text-sm text-body cursor-pointer">
                  <input type="radio" name="staff-role" value={r} checked={form.role === r} onChange={() => set("role", r)} className="accent-[color:var(--primary)]" />
                  {ROLE_LABEL[r]}
                </label>
              ))}
            </div>
            {errors.role && <span className="block text-[11px] text-red-500 mt-1">{errors.role}</span>}
          </fieldset>

          <Field label="Date of birth">
            <TextInput type="date" value={form.dateOfBirth} onChange={(v) => set("dateOfBirth", v)} max={new Date().toISOString().slice(0, 10)} />
          </Field>

          <fieldset>
            <legend className="block text-[11px] text-muted font-medium mb-1">Gender</legend>
            <div className="flex gap-5 mt-1">
              {(["Male", "Female"] as const).map((g) => (
                <label key={g} className="flex items-center gap-2 text-sm text-body cursor-pointer">
                  <input type="radio" name="staff-gender" checked={form.gender === g} onChange={() => set("gender", g)} className="accent-[color:var(--primary)]" />
                  {g}
                </label>
              ))}
            </div>
          </fieldset>

          {editing && editing.id !== me?.id && (
            <label className="flex items-center gap-2 text-sm text-body cursor-pointer">
              <input type="checkbox" checked={form.active} onChange={(e) => set("active", e.target.checked)} className="w-4 h-4 accent-[color:var(--primary)]" />
              <span>Active</span>
            </label>
          )}

          <div className="flex gap-2 pt-1">
            <button type="submit" disabled={saving} className={BTN_PRIMARY + " flex-1 !rounded-full !py-2.5 !text-sm"}>Submit</button>
            <button type="button" onClick={() => setDrawerOpen(false)} className={BTN_GHOST + " !rounded-full !py-2.5 !text-sm"}>Cancel</button>
          </div>
        </form>
      </RightDrawer>

      {/* Vaqtinchalik parol — faqat bir marta ko'rsatiladi */}
      <Dialog open={!!created} onClose={() => setCreated(null)} PaperProps={{ sx: { width: "min(420px, calc(100% - 32px))", m: 2 } }}>
        <DialogTitle sx={{ fontSize: 17, fontWeight: 600 }}>Temporary password</DialogTitle>
        <DialogContent>
          <p className="text-sm text-body mb-3">
            <span>Give this password to</span> <strong className="text-ink">{created?.name}</strong>
            <span>. It will not be shown again.</span>
          </p>
          <div className="flex items-center gap-2 rounded-md border border-line bg-surface2 px-3 py-2">
            <code className="flex-1 text-base font-semibold tracking-wider text-ink break-all" data-no-translate>{created?.password}</code>
            <button type="button" onClick={copyPassword} aria-label="Copy" title="Copy" className="p-1.5 rounded text-muted hover:text-ink hover:bg-surface">
              <FiCopy size={16} />
            </button>
          </div>
          <p className="text-xs text-muted mt-3">
            <span>Login phone:</span> <span data-no-translate>{created ? formatPhone(created.phone) : ""}</span>
          </p>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <button type="button" onClick={() => setCreated(null)} className={BTN_PRIMARY + " !text-sm !py-2 !px-6"}>OK</button>
        </DialogActions>
      </Dialog>
    </div>
  );
};
