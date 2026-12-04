import type { ApiPayment } from "../../../../api";
import { CARD_CLS, fmt, fmtDate } from "../../../Finance/lib";
import { EmptyCell } from "../../../Finance/ui";

const th = "px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wide whitespace-nowrap";

export const Income = ({ payments }: { payments: ApiPayment[] }) => (
  <div className={`${CARD_CLS} overflow-hidden`}>
    <div className="overflow-x-auto">
      <table className="min-w-[650px] w-full text-sm" aria-label="income">
        <thead>
          <tr className="border-b border-line bg-surface2">
            <th className={th}>Date</th>
            <th className={th}>Student</th>
            <th className={th}>Method</th>
            <th className={th}>Comment</th>
            <th className={th + " text-right"}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {payments.map((p) => (
            <tr key={p.id} className="border-b border-line last:border-0 hover:bg-surface2 transition-colors text-body">
              <td className="px-4 py-3 whitespace-nowrap">{fmtDate(p.date)}</td>
              <td className="px-4 py-3 text-ink font-medium">{p.student.fullName}</td>
              <td className="px-4 py-3 whitespace-nowrap">{p.method}</td>
              <td className="px-4 py-3">{p.comment || "—"}</td>
              <td className="px-4 py-3 text-right whitespace-nowrap font-bold text-ink">{fmt(p.amount)} UZS</td>
            </tr>
          ))}
          {payments.length === 0 && <EmptyCell cols={5} text="No payments this month" />}
        </tbody>
      </table>
    </div>
  </div>
);
