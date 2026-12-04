import { useSettingsSection } from "../../../../useSettingsSection";

const OPTIONS = [
  { key: "active", label: "Exams: show active students" },
  { key: "trial", label: "Exams: show students in a trial lesson" },
  { key: "archived", label: "Exams: show archived students" },
  { key: "frozen", label: "Exams: show frozen students" },
  { key: "deleted", label: "Exams: show deleted students" },
];

type ExamsSettings = Record<string, boolean>;
const DEFAULTS: ExamsSettings = {};

const Exams = () => {
  // Real rejimda server omborida (general_settings.exams); demo rejimda faqat xotirada
  const { value: checked, patch, save, enabled } = useSettingsSection<ExamsSettings>("general_settings", "exams", DEFAULTS);

  return (
    <div className="p-4 md:p-5">
      <h1 className="text-xl md:text-2xl font-semibold text-ink">Exams</h1>

      <div className="mt-5 flex flex-col gap-4">
        {OPTIONS.map((o) => (
          <label key={o.key} htmlFor={`exams-${o.key}`} className="flex items-center gap-3 text-sm text-body cursor-pointer">
            <input
              id={`exams-${o.key}`}
              type="checkbox"
              checked={!!checked[o.key]}
              onChange={(e) => patch({ [o.key]: e.target.checked })}
              className="w-4 h-4 accent-[color:var(--primary)]"
            />
            <span>{o.label}</span>
          </label>
        ))}
        <div>
          <button
            type="button"
            disabled={!enabled}
            title={enabled ? undefined : "Coming soon"}
            onClick={() => void save()}
            className="bg-[color:var(--primary)] text-white py-2 px-6 rounded-full text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
};

export default Exams;
