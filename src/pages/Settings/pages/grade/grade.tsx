import { PreviewNotice } from "../../common";
import { useSettingsSection } from "../../useSettingsSection";
import { BsCheckCircleFill } from "react-icons/bs";
import { FiMinus, FiPlus } from "react-icons/fi";

const Toggle = ({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: () => void;
}) => (
  <button
    onClick={onChange}
    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 focus:outline-none ${
      checked ? "bg-[color:var(--primary)]" : "bg-[color:var(--border-strong)]"
    }`}
  >
    <span
      className={`inline-block h-4 w-4 transform rounded-full bg-surface shadow transition-transform duration-200 ${
        checked ? "translate-x-6" : "translate-x-1"
      }`}
    />
  </button>
);

interface GradeSettings {
  maxScore: 5 | 10;
  customScore: number;
  allowPastDates: boolean;
  allowNonTeaching: boolean;
  showCenterRating: boolean;
  showBranchRating: boolean;
}

const DEFAULTS: GradeSettings = {
  maxScore: 5,
  customScore: 5,
  allowPastDates: false,
  allowNonTeaching: false,
  showCenterRating: false,
  showBranchRating: false,
};

export const Grade = () => {
  // Real rejimda server omborida (grade_settings); demo rejimda faqat xotirada
  const { value: s, patch, save, enabled } = useSettingsSection<GradeSettings>("grade_settings", null, DEFAULTS);
  const { maxScore, allowPastDates, allowNonTeaching, showCenterRating, showBranchRating } = s;
  const customScore = Number.isFinite(s.customScore) && s.customScore >= 1 ? s.customScore : DEFAULTS.customScore;

  const handleDecrement = () => patch({ customScore: Math.max(1, customScore - 1) });
  const handleIncrement = () => patch({ customScore: customScore + 1 });

  const handleCustomInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value);
    if (!isNaN(val) && val >= 1) patch({ customScore: val });
  };

  return (
    <div className="p-4 sm:p-6">
      <h1 className="text-xl sm:text-2xl font-semibold text-ink mb-4">Grade</h1>

      <PreviewNotice server="Grade settings are saved on the server, but they do not change how grades are given yet." />

      <div className="bg-surface rounded-xl shadow-sm p-4 sm:p-6 max-w-4xl">
        {/* Attention Banner */}
        <div className="flex items-start gap-3 bg-green-500/10 border border-green-500/30 rounded-lg p-4 mb-6">
          <BsCheckCircleFill className="text-green-500 mt-0.5 shrink-0" size={20} />
          <div>
            <p className="text-green-700 dark:text-green-300 font-semibold text-sm">Attention!</p>
            <p className="text-green-700 dark:text-green-300 text-sm mt-0.5">
              After the grading system is introduced, if the maximum score is
              changed, all previous grades will be deleted.
            </p>
          </div>
        </div>

        {/* Maximum Score */}
        <div className="mb-6">
          <p className="text-sm text-body mb-2">Maximum score</p>
          <div className="flex items-center gap-2">
            {/* Preset Buttons */}
            <button
              onClick={() => patch({ maxScore: 5 })}
              className={`w-12 h-10 rounded-md text-sm font-medium transition-colors ${
                maxScore === 5
                  ? "bg-[color:var(--primary)] text-white"
                  : "bg-surface border border-line text-body hover:bg-surface2"
              }`}
            >
              5
            </button>
            <button
              onClick={() => patch({ maxScore: 10 })}
              className={`w-12 h-10 rounded-md text-sm font-medium transition-colors ${
                maxScore === 10
                  ? "bg-[color:var(--primary)] text-white"
                  : "bg-surface border border-line text-body hover:bg-surface2"
              }`}
            >
              10
            </button>

            {/* Custom Score Stepper */}
            <div className="flex items-center border border-line rounded-md overflow-hidden ml-1">
              <button
                onClick={handleDecrement}
                className="w-10 h-10 flex items-center justify-center text-muted hover:bg-surface2 transition-colors border-r border-line"
              >
                <FiMinus size={16} />
              </button>
              <input
                type="number"
                value={customScore}
                onChange={handleCustomInput}
                className="w-14 h-10 text-center text-sm text-body focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <button
                onClick={handleIncrement}
                className="w-10 h-10 flex items-center justify-center text-muted hover:bg-surface2 transition-colors border-l border-line"
              >
                <FiPlus size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* Toggle Settings */}
        <div className="space-y-5 mb-8">
          <div className="flex flex-col gap-1.5">
            <span className="text-sm text-body">
              Allow editing grades for past dates
            </span>
            <Toggle
              checked={allowPastDates}
              onChange={() => patch({ allowPastDates: !allowPastDates })}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-sm text-body">
              Allow non-teaching staff to give grades
            </span>
            <Toggle
              checked={allowNonTeaching}
              onChange={() => patch({ allowNonTeaching: !allowNonTeaching })}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-sm text-body">
              Show center-wide rating in student profile
            </span>
            <Toggle
              checked={showCenterRating}
              onChange={() => patch({ showCenterRating: !showCenterRating })}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-sm text-body">
              Show branch-wide rating in student profile
            </span>
            <Toggle
              checked={showBranchRating}
              onChange={() => patch({ showBranchRating: !showBranchRating })}
            />
          </div>
        </div>

        {/* Save Button */}
        <div className="flex justify-center">
          <button
            type="button"
            disabled={!enabled}
            title={enabled ? undefined : "Coming soon"}
            onClick={() => void save()}
            className="disabled:opacity-50 disabled:cursor-not-allowed bg-[color:var(--primary)] hover:bg-[color:var(--primary-dark)] text-white px-8 py-2.5 rounded-md text-sm font-medium transition-colors">
            Save
          </button>
        </div>
      </div>
    </div>
  );
};