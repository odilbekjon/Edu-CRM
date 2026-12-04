import { CARD_CLS } from "../../../../Finance/lib";
import { EmptyCell, PageTitle } from "../../../../Finance/ui";
import { PreviewNotice } from "../../../../Settings/common";

const COLUMNS = ["Message", "Quantity", "Date", "Time"];

export const Sms = () => (
  <div className="p-4 sm:p-6">
    <PageTitle title="Sent SMS log" />

    <PreviewNotice>No SMS gateway is connected, so no messages are sent or logged yet (coming soon).</PreviewNotice>

    <div className={`${CARD_CLS} overflow-hidden`}>
      <div className="overflow-x-auto">
        <table className="min-w-[520px] w-full text-sm">
          <thead>
            <tr className="border-b border-line bg-surface2">
              {COLUMNS.map((c) => (
                <th key={c} className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wide whitespace-nowrap">{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <EmptyCell cols={COLUMNS.length} text="No data to display" />
          </tbody>
        </table>
      </div>
    </div>
  </div>
);
