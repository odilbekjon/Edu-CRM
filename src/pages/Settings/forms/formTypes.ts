export type BlockType = "One of the list" | "Short answer" | "Long answer";
export interface Answer { id: number; label: string }
export interface Block { id: number; type: BlockType; question: string; answers: Answer[]; isRequired: boolean }

export type FormKind = "simple" | "lead";

export interface FormRecord {
  id: number;
  name: string;
  kind: FormKind;
  branch: string;
  section: string;
  source: string;
  blocks: Block[];
}

/** Formalar brauzer xotirasida saqlanadi (backendda hali endpoint yo'q) */
export const FORMS_KEY = "crm_forms";
