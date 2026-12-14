import { StatusBadge } from "./StatusBadge";

export type Transaction = { id: string; type: string; asset: string; amount: string; status: string; date: string };

export function TransactionTable({ rows }: { rows: Transaction[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[620px] text-left text-sm">
        <thead><tr className="border-b border-[var(--border)] text-xs muted"><th className="py-3 pr-4 font-medium">Transaction</th><th className="py-3 pr-4 font-medium">Type</th><th className="py-3 pr-4 font-medium">Asset</th><th className="py-3 pr-4 font-medium">Amount</th><th className="py-3 pr-4 font-medium">Status</th><th className="py-3 font-medium">Date</th></tr></thead>
        <tbody>{rows.map((row) => (
          <tr key={row.id} className="border-b border-[var(--border)] last:border-0 transition-colors hover:bg-[var(--surface)]">
            <td className="py-3.5 pr-4 font-semibold">{row.id}</td><td className="py-3.5 pr-4">{row.type}</td><td className="py-3.5 pr-4">{row.asset}</td>
            <td className={`py-3.5 pr-4 font-semibold ${row.amount.startsWith("+") ? "positive" : ""}`}>{row.amount}</td>
            <td className="py-3.5 pr-4"><StatusBadge status={row.status} /></td><td className="py-3.5 muted">{row.date}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}
