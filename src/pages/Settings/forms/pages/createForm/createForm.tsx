import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { FiPlus } from "react-icons/fi";
import { MdClose } from "react-icons/md";
import { useData } from "../../../../../Context/DataContext";
import { useToast } from "../../../../../Context/ToastContext";
import { BTN_GHOST, BTN_PRIMARY, CARD_CLS, FIELD_CLS } from "../../../../Finance/lib";
import { Field, SelectInput, TextInput } from "../../../../Finance/ui";
import { PreviewNotice } from "../../../common";
import { useLocalList } from "../../../useLocalList";
import { FORMS_KEY, type Block, type BlockType, type FormKind, type FormRecord } from "../../formTypes";

const BLOCK_TYPES: BlockType[] = ["One of the list", "Short answer", "Long answer"];
const SECTIONS = ["Leads", "Expectation", "Set"];
const SOURCES = ["Instagram", "Telegram", "Facebook", "Referral", "Website", "Other"];
const FIXED_FIELDS = ["To'liq ism familyangiz ?", "Telefon raqamingiz ?"];

const newBlock = (): Block => ({
  id: Date.now() + Math.floor(Math.random() * 1000),
  type: "One of the list",
  question: "Choose of the Answers",
  answers: [{ id: 1, label: "Answer 1" }, { id: 2, label: "Answer 2" }],
  isRequired: true,
});

interface Draft {
  name: string;
  branch: string;
  section: string;
  source: string;
  blocks: Block[];
}

const emptyDraft = (kind: FormKind): Draft => ({
  name: "", branch: "", section: "", source: "", blocks: kind === "simple" ? [newBlock()] : [],
});

/** O'ng tomondagi jonli ko'rinish */
const Preview = ({ draft, kind }: { draft: Draft; kind: FormKind }) => (
  <div className={`${CARD_CLS} p-5 sm:p-6`}>
    <h2 className={`text-lg font-semibold mb-5 ${draft.name ? "text-ink" : "text-muted"}`}>{draft.name || "Enter form name"}</h2>

    {kind === "lead" &&
      FIXED_FIELDS.map((label) => (
        <div key={label} className="mb-4">
          <p className="mb-1.5 text-sm text-body">{label}<span className="text-red-500 ml-1">*</span></p>
          <input disabled readOnly value={label.startsWith("Telefon") ? "+998" : ""} className={FIELD_CLS} aria-label={label} />
        </div>
      ))}

    {draft.blocks.map((block) => (
      <div key={block.id} className="mb-4">
        <p className="mb-1.5 text-sm text-body">{block.question}{block.isRequired && <span className="text-red-500 ml-1">*</span>}</p>
        {block.type === "One of the list" && (
          <div className="flex flex-wrap gap-x-5 gap-y-1.5">
            {block.answers.map((a) => (
              <label key={a.id} className="flex items-center gap-1.5 text-sm text-body">
                <input type="radio" disabled name={`p-${block.id}`} /> {a.label}
              </label>
            ))}
          </div>
        )}
        {block.type === "Short answer" && <input disabled className={FIELD_CLS} aria-label={block.question} />}
        {block.type === "Long answer" && <textarea disabled rows={3} className={FIELD_CLS} aria-label={block.question} />}
      </div>
    ))}

    <button type="button" disabled className={BTN_PRIMARY + " !rounded-full !px-6 mt-1"}>Submit</button>
  </div>
);

type FormList = ReturnType<typeof useLocalList<FormRecord>>;

/** Real rejimda forma ro'yxati serverdan keladi: yuklanguncha tahrirlagich ochilmaydi (bo'sh qoralama bilan adashmaslik uchun) */
export const CreateForm = () => {
  const { id } = useParams<{ id?: string }>();
  const isEdit = id !== undefined;
  const { items, update, nextId, loaded, loadError } = useLocalList<FormRecord>(FORMS_KEY);
  const existing = isEdit ? items.find((f) => f.id === Number(id)) : undefined;

  if (!loaded) {
    return (
      <div className="p-4 sm:p-6">
        <p className="text-sm text-muted">{loadError ? "Could not load data" : "Loading..."}</p>
      </div>
    );
  }
  if (isEdit && !existing) {
    return (
      <div className="p-4 sm:p-6">
        <p className="text-sm text-muted mb-3">Form not found</p>
        <Link to="/settings/forms/list" className={BTN_GHOST}>Back to forms</Link>
      </div>
    );
  }
  return <FormEditor key={existing?.id ?? "new"} existing={existing} update={update} nextId={nextId} />;
};

const FormEditor = ({ existing, update, nextId }: { existing: FormRecord | undefined } & Pick<FormList, "update" | "nextId">) => {
  const isEdit = existing !== undefined;
  const navigate = useNavigate();
  const { toast } = useToast();
  const { branches } = useData();

  const [kind, setKind] = useState<FormKind>(existing?.kind ?? "simple");
  const [draft, setDraft] = useState<Draft>(() =>
    existing
      ? { name: existing.name, branch: existing.branch, section: existing.section, source: existing.source, blocks: existing.blocks }
      : emptyDraft("simple"),
  );
  const [errors, setErrors] = useState<{ name?: string; blocks?: string }>({});

  const patch = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));
  const patchBlock = (blockId: number, p: Partial<Block>) =>
    patch({ blocks: draft.blocks.map((b) => (b.id === blockId ? { ...b, ...p } : b)) });
  const patchAnswer = (blockId: number, answerId: number, label: string) =>
    patch({
      blocks: draft.blocks.map((b) =>
        b.id === blockId ? { ...b, answers: b.answers.map((a) => (a.id === answerId ? { ...a, label } : a)) } : b,
      ),
    });
  const addAnswer = (blockId: number) =>
    patch({
      blocks: draft.blocks.map((b) =>
        b.id === blockId
          ? { ...b, answers: [...b.answers, { id: Date.now() + b.answers.length, label: `Answer ${b.answers.length + 1}` }] }
          : b,
      ),
    });
  const removeAnswer = (blockId: number, answerId: number) =>
    patch({ blocks: draft.blocks.map((b) => (b.id === blockId ? { ...b, answers: b.answers.filter((a) => a.id !== answerId) } : b)) });

  const switchKind = (k: FormKind) => {
    if (k === kind) return;
    setKind(k);
    // oddiy formada kamida bitta savol bo'lishi kerak
    if (k === "simple" && draft.blocks.length === 0) patch({ blocks: [newBlock()] });
  };

  const save = () => {
    const next: typeof errors = {};
    if (!draft.name.trim()) next.name = "Required";
    if (draft.blocks.length === 0 && kind === "simple") next.blocks = "Add at least one question";
    else if (draft.blocks.some((b) => !b.question.trim() || (b.type === "One of the list" && b.answers.filter((a) => a.label.trim()).length < 1))) {
      next.blocks = "Every question needs a text and at least one answer";
    }
    setErrors(next);
    if (Object.keys(next).length) return;

    const record: FormRecord = { id: existing?.id ?? nextId(), kind, ...draft, name: draft.name.trim() };
    const saved = existing
      ? update((prev) => prev.map((f) => (f.id === record.id ? record : f)))
      : update((prev) => [record, ...prev]);
    if (!saved) return;
    toast(existing ? "Forma yangilandi" : "Forma saqlandi", "success");
    navigate("/settings/forms/list");
  };

  const tabCls = (active: boolean) =>
    `flex-1 text-center py-2.5 text-sm cursor-pointer select-none transition-colors border-2 ${
      active ? "bg-surface text-[color:var(--primary)] font-bold border-[color:var(--primary)]" : "bg-surface2 text-muted font-medium border-transparent"
    } ${isEdit ? "cursor-default" : ""}`;

  return (
    <div className="p-4 sm:p-6">
      <PreviewNotice server={null}>Forms are saved only in this browser for now (no server yet).</PreviewNotice>

      {/* Header row */}
      <div className="flex flex-wrap items-center gap-3 mb-5">
        <div className="flex flex-1 min-w-[240px] rounded-md overflow-hidden border border-line" role="tablist" aria-label="Form type">
          <button type="button" role="tab" aria-selected={kind === "simple"} disabled={isEdit && kind !== "simple"} onClick={() => switchKind("simple")} className={tabCls(kind === "simple")}>
            Simple form
          </button>
          <button type="button" role="tab" aria-selected={kind === "lead"} disabled={isEdit && kind !== "lead"} onClick={() => switchKind("lead")} className={tabCls(kind === "lead")}>
            Lead form
          </button>
        </div>
        <button type="button" onClick={save} className={BTN_PRIMARY + " !rounded-full !px-8 !py-2.5 !text-sm"}>
          {isEdit ? "Update" : "Save"}
        </button>
      </div>

      <div className="flex flex-col xl:flex-row gap-5 items-start">
        {/* ── Left editor ── */}
        <div className="w-full xl:flex-1 min-w-0 flex flex-col gap-3">
          <Field label="Form name" required error={errors.name}>
            <TextInput value={draft.name} onChange={(v) => { patch({ name: v }); setErrors((e) => ({ ...e, name: undefined })); }} placeholder="Enter form name" invalid={!!errors.name} />
          </Field>
          <Field label="Select branch:">
            <SelectInput value={draft.branch} onChange={(v) => patch({ branch: v })} options={branches.map((b) => b.name)} />
          </Field>
          {kind === "lead" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Section"><SelectInput value={draft.section} onChange={(v) => patch({ section: v })} options={SECTIONS} /></Field>
              <Field label="Leads Sources"><SelectInput value={draft.source} onChange={(v) => patch({ source: v })} options={SOURCES} /></Field>
            </div>
          )}

          {kind === "lead" &&
            FIXED_FIELDS.map((label, i) => (
              <div key={label} className={`${CARD_CLS} overflow-hidden`}>
                <div className="px-4 py-2 border-b border-line text-sm font-semibold text-body">{i + 1}</div>
                <div className="px-5 py-3 text-sm font-semibold text-ink"><span className="text-red-500 mr-1.5">*</span>{label}</div>
              </div>
            ))}

          {draft.blocks.map((block, idx) => (
            <div key={block.id} className={`${CARD_CLS} overflow-hidden`}>
              <div className="flex items-center gap-3 px-4 py-2 border-b border-line">
                <span className="text-sm font-semibold text-body min-w-5">{(kind === "lead" ? FIXED_FIELDS.length : 0) + idx + 1}</span>
                <div className="w-44 max-w-full">
                  <SelectInput value={block.type} onChange={(v) => patchBlock(block.id, { type: v as BlockType })} options={BLOCK_TYPES} noEmpty ariaLabel="Question type" />
                </div>
                <div className="flex-1" />
                {(kind === "lead" || draft.blocks.length > 1) && (
                  <button
                    type="button"
                    aria-label="Remove question"
                    title="Delete"
                    onClick={() => patch({ blocks: draft.blocks.filter((b) => b.id !== block.id) })}
                    className="p-1 rounded text-muted hover:text-ink hover:bg-surface2"
                  >
                    <MdClose size={16} />
                  </button>
                )}
              </div>

              <div className="p-4 sm:p-5">
                <div className="flex items-center gap-2">
                  <span className="text-red-500 font-bold">*</span>
                  <input
                    aria-label="Question"
                    value={block.question}
                    onChange={(e) => patchBlock(block.id, { question: e.target.value })}
                    className="flex-1 min-w-0 bg-transparent text-ink font-semibold text-[15px] focus:outline-none border-b border-transparent focus:border-[color:var(--primary)]"
                  />
                </div>

                {block.type === "One of the list" && (
                  <div className="mt-3">
                    {block.answers.map((answer) => (
                      <div key={answer.id} className="flex items-center gap-2 mb-1.5">
                        <input type="radio" disabled aria-hidden />
                        <input
                          aria-label="Answer"
                          value={answer.label}
                          onChange={(e) => patchAnswer(block.id, answer.id, e.target.value)}
                          className="flex-1 min-w-0 bg-transparent text-sm text-body focus:outline-none border-b border-transparent focus:border-[color:var(--primary)]"
                        />
                        {block.answers.length > 1 && (
                          <button type="button" aria-label="Remove answer" onClick={() => removeAnswer(block.id, answer.id)} className="p-1 rounded text-muted hover:text-ink">
                            <MdClose size={14} />
                          </button>
                        )}
                      </div>
                    ))}
                    <button type="button" onClick={() => addAnswer(block.id)} className={BTN_PRIMARY + " !rounded-full !px-4 !py-1.5 mt-2"}>
                      <FiPlus size={13} /> <span>Add answer</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}

          {errors.blocks && <p className="text-xs text-red-500">{errors.blocks}</p>}

          <div>
            <button
              type="button"
              onClick={() => { patch({ blocks: [...draft.blocks, newBlock()] }); setErrors((e) => ({ ...e, blocks: undefined })); }}
              className={BTN_PRIMARY + " !rounded-full !px-6 !py-2 !text-sm"}
            >
              <FiPlus size={15} /> <span>Add block</span>
            </button>
          </div>
        </div>

        {/* ── Right preview ── */}
        <div className="w-full xl:w-[520px] xl:shrink-0 min-w-0">
          <Preview draft={draft} kind={kind} />
        </div>
      </div>
    </div>
  );
};
