import { PreviewNotice } from "../../common";

export const Voip = () => {
  return (
    <div className="p-4 sm:p-6">
      <h1 className="text-xl sm:text-2xl font-semibold text-ink">VoIP settings</h1>

      <div className="mt-4 mb-4">
        <span className="inline-block rounded-md border-2 border-solid border-[color:var(--primary)] p-2 text-[color:var(--primary)]">OnlinePBX</span>
        <hr className="mt-2 border-line" />
      </div>

      <PreviewNotice>VoIP is not connected yet, so these settings cannot be saved (coming soon).</PreviewNotice>

      <form className="flex flex-col lg:flex-row gap-6" onSubmit={(e) => e.preventDefault()}>
        <div className="w-full lg:max-w-[700px]">
          <div className="mt-3">
            <label htmlFor="onlinepbx-domain" className="block text-sm text-body">
              OnlinePBX domain
            </label>
            <input
              type="text"
              id="onlinepbx-domain"
              className="mt-1 p-2 block w-full border border-line rounded-md bg-surface text-body shadow-sm focus:outline-none focus:border-[color:var(--primary)] focus:ring-1 focus:ring-[color:var(--primary)]"
              placeholder="pbx000000.onpbx.ru"
            />
          </div>
          <div className="mt-3">
            <label htmlFor="onlinepbx-api-key" className="block text-sm text-body uppercase">
              api key
            </label>
            <input
              type="text"
              id="onlinepbx-api-key"
              className="mt-1 p-2 block w-full border border-line rounded-md bg-surface text-body shadow-sm focus:outline-none focus:border-[color:var(--primary)] focus:ring-1 focus:ring-[color:var(--primary)]"
              placeholder="xBHHR9..."
            />
          </div>
          <button
            type="submit"
            disabled
            title="Coming soon"
            className="mt-5 rounded-full bg-[color:var(--primary)] px-6 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            Save
          </button>
        </div>
        <div className="mt-2 lg:max-w-[500px]">
          <h2 className="font-medium text-ink">Description</h2>
          <p className="text-sm text-body">To get the telephony settings, contact your OnlinePBX support.</p>
        </div>
      </form>
    </div>
  );
};
