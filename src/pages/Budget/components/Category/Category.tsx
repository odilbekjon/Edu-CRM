import { useMemo } from "react";
import type { ApiExpense } from "../../../../api";
import { CARD_CLS, fmt } from "../../../Finance/lib";
import { EmptyCell } from "../../../Finance/ui";

const th = "px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wide whitespace-nowrap";

/** Xarajatlar kategoriyalar bo'yicha */
export const Category = ({ expenses }: { expenses: ApiExpense[] }) => {
  const { rows, total } = useMemo(() => {
    const map = new Map<string, { count: number; sum: number }>();
    let sum = 0;
    for (const e of expenses) {
      const cur = map.get(e.category) ?? { count: 0, sum: 0 };
      cur.count += 1;
      cur.sum += e.amount;
      sum += e.amount;
      map.set(e.category, cur);
    }
    return { rows: [...map].sort((a, b) => b[1].sum - a[1].sum), total: sum };
  }, [expenses]);

  return (
    <div className={`${CARD_CLS} overflow-hidden`}>
      <div className="overflow-x-auto">
        <table className="min-w-[560px] w-full text-sm" aria-label="categories">
          <thead>
            <tr className="border-b border-line bg-surface2">
              <th className={th + " w-10"}>#</th>
              <th className={th}>Category</th>
              <th className={th + " text-right"}>Records</th>
              <th className={th + " min-w-[140px]"}>Share</th>
              <th className={th + " text-right"}>Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, v], i) => {
              const pct = total > 0 ? Math.round((v.sum / total) * 100) : 0;
              return (
                <tr key={name} className="border-b border-line last:border-0 hover:bg-surface2 transition-colors text-body">
                  <td className="px-4 py-3">{i + 1}</td>
                  <td className="px-4 py-3 text-ink font-medium">{name}</td>
                  <td className="px-4 py-3 text-right">{v.count}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 rounded-full bg-surface2 border border-line overflow-hidden" aria-hidden>
                        <div className="h-full rounded-full bg-[color:var(--primary)]" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-xs text-muted w-9 text-right">{pct}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap font-bold text-ink">{fmt(v.sum)} UZS</td>
                </tr>
              );
            })}
            {rows.length === 0 && <EmptyCell cols={5} text="No data" />}
          </tbody>
        </table>
      </div>
    </div>
  );
};
