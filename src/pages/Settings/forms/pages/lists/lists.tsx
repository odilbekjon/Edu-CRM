import { useNavigate } from "react-router-dom";
import { FiEdit2, FiTrash2, FiPlus } from "react-icons/fi";
import { tr } from "../../../../../i18n";
import { BTN_PRIMARY, CARD_CLS } from "../../../../Finance/lib";
import { EmptyCell } from "../../../../Finance/ui";
import { PreviewNotice } from "../../../common";
import { useLocalList } from "../../../useLocalList";
import { FORMS_KEY, type FormRecord } from "../../formTypes";

const th = "px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wide whitespace-nowrap";

export const Lists = () => {
  const { items: forms, update } = useLocalList<FormRecord>(FORMS_KEY);
  const navigate = useNavigate();

  const handleDelete = (f: FormRecord) => {
    if (!window.confirm(tr("Bu formani o'chirasizmi?"))) return;
    update((prev) => prev.filter((x) => x.id !== f.id));
  };

  return (
    <div className="p-4 sm:p-6">
      <div className="max-w-3xl">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h1 className="text-xl sm:text-2xl font-semibold text-ink">Forms</h1>
          <button type="button" onClick={() => navigate("/settings/forms/create")} className={BTN_PRIMARY + " !rounded-full !px-6 !py-2.5 !text-sm"}>
            <FiPlus size={16} /> <span>Add new</span>
          </button>
        </div>

        <PreviewNotice server="Forms are saved on the server, but there is no public link to share.">Forms are saved only in this browser for now (no server yet), and there is no public link to share.</PreviewNotice>

        <div className={`${CARD_CLS} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="min-w-[460px] w-full text-sm">
              <thead>
                <tr className="border-b border-line bg-surface2">
                  <th className={th + " w-20"}>id</th>
                  <th className={th}>Name</th>
                  <th className={th + " w-24"}>type</th>
                  <th className={th + " text-right w-28"}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {forms.map((form) => (
                  <tr key={form.id} className="border-b border-line last:border-0 hover:bg-surface2 transition-colors text-body">
                    <td className="px-4 py-3">{form.id}</td>
                    <td className="px-4 py-3 text-ink">{form.name}</td>
                    <td className="px-4 py-3">{form.kind === "lead" ? "lead" : "simple"}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          title="Edit"
                          aria-label="Edit"
                          onClick={() => navigate(`/settings/forms/edit/${form.id}`)}
                          className="p-2 rounded text-[color:var(--primary)] hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--primary)]"
                        >
                          <FiEdit2 size={17} />
                        </button>
                        <button
                          type="button"
                          title="Delete"
                          aria-label="Delete"
                          onClick={() => handleDelete(form)}
                          className="p-2 rounded text-red-500 hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                        >
                          <FiTrash2 size={17} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {forms.length === 0 && <EmptyCell cols={4} text="No Data" />}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
