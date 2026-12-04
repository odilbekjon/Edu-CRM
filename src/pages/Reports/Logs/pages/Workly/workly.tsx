import { CARD_CLS } from "../../../../Finance/lib";
import { Field, PageTitle, TextInput } from "../../../../Finance/ui";
import { PreviewNotice } from "../../../../Settings/common";

export const Workly = () => (
  <div className="p-4 sm:p-6">
    <PageTitle title="Workly Report" />

    <PreviewNotice>Workly is not connected yet, so the connection cannot be saved and no report is available (coming soon).</PreviewNotice>

    <div className={`${CARD_CLS} overflow-hidden`}>
      <div className="p-5 sm:p-6 border-b border-line">
        <h2 className="text-lg font-medium text-ink mb-1">Workly connection</h2>
        <p className="text-sm text-muted">To connect to Workly, you need to enter the following data in Settings &gt; Integrations:</p>
      </div>

      <form className="p-5 sm:p-6 max-w-md flex flex-col gap-4" onSubmit={(e) => e.preventDefault()}>
        <Field label="Workly client id"><TextInput value="" onChange={() => {}} ariaLabel="Workly client id" /></Field>
        <Field label="Workly secret"><TextInput value="" onChange={() => {}} ariaLabel="Workly secret" /></Field>
        <Field label="Workly username"><TextInput value="" onChange={() => {}} ariaLabel="Workly username" /></Field>
        <Field label="Workly password"><TextInput value="" onChange={() => {}} ariaLabel="Workly password" /></Field>
        <div>
          <button
            type="submit"
            disabled
            title="Coming soon"
            className="rounded-full bg-[color:var(--primary)] px-6 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            Save
          </button>
        </div>
      </form>
    </div>
  </div>
);
