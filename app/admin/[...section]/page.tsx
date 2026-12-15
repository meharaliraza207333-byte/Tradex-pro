import { AlertTriangle, CircleHelp } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";

export const instant = false;

const modules: Record<string, { title: string; status: "NOT_IMPLEMENTED" | "NOT_VERIFIED" | "NOT_CONFIGURED"; description: string }> = {
  kyc: { title: "KYC Management", status: "NOT_IMPLEMENTED", description: "KYC records exist in the Prisma schema, but there is no verified admin queue, document access policy, or audited review workflow." },
  wallets: { title: "Wallet Management", status: "NOT_VERIFIED", description: "Wallet balances and wallet ownership are not exposed in the admin API. The database connection, schema deployment, and finance authorization are unverified." },
  ledger: { title: "Financial Ledger", status: "NOT_VERIFIED", description: "Ledger viewer and reconciliation data require verified database integration and an authorized read-only ledger permission. No ledger records are requested here." },
  transactions: { title: "Transactions", status: "NOT_IMPLEMENTED", description: "A unified transaction viewer for deposits, withdrawals, transfers, trading, and investments is not implemented." },
  deposits: { title: "Deposits", status: "NOT_IMPLEMENTED", description: "Deposit administration is not implemented. No deposit records or approval controls are shown." },
  withdrawals: { title: "Withdrawals", status: "NOT_IMPLEMENTED", description: "Withdrawal administration and broadcasting are not implemented. No withdrawal records or approval controls are shown." },
  trading: { title: "Trading Management", status: "NOT_IMPLEMENTED", description: "There is no verified administrator market configuration, contract history, or settlement API." },
  investments: { title: "Investment Management", status: "NOT_IMPLEMENTED", description: "Investment plans, active investment records, claims, and earnings are not backed by a verified admin API." },
  referrals: { title: "Referral Management", status: "NOT_IMPLEMENTED", description: "Referral hierarchy reporting is not available through a verified administrator API." },
  commissions: { title: "Commission Management", status: "NOT_IMPLEMENTED", description: "Commission rules and history are not implemented as administrator data sources." },
  reports: { title: "Reports", status: "NOT_CONFIGURED", description: "Authorized reporting queries and safe CSV exports have not been configured." },
  settings: { title: "Admin Settings", status: "NOT_CONFIGURED", description: "No administrator settings API is configured." },
  "network-settings": { title: "Network Settings", status: "NOT_CONFIGURED", description: "No verified TRON or BNB Smart Chain identifiers, token contract, confirmation policy, or approved provider configuration is available. No network can be enabled here." },
  "withdrawal-settings": { title: "Withdrawal Settings", status: "NOT_CONFIGURED", description: "Withdrawal limits, fees, independent approval rules, and custody configuration have not been verified. Settings cannot be changed here." },
};

export default async function AdminModulePage({ params }: { params: Promise<{ section: string[] }> }) {
  const { section } = await params;
  const key = section[0] ?? "unknown";
  const moduleInfo = modules[key] ?? { title: "Admin module", status: "NOT_IMPLEMENTED" as const, description: "This administrator module has no verified data source." };
  return <main className="mx-auto max-w-6xl p-4 sm:p-6"><PageHeader title={moduleInfo.title} description="This view does not query financial or personal records until its server-side data source and authorization have been verified." />
    <section className="panel rounded-lg border border-[var(--border)] p-5 sm:p-7"><div className="flex items-start gap-4"><span className="grid size-10 shrink-0 place-items-center rounded bg-[var(--accent)]/10 text-[var(--accent)]"><AlertTriangle size={19} /></span><div><div className="flex flex-wrap items-center gap-3"><h2 className="font-semibold">Module data unavailable</h2><span className="rounded border border-[var(--border)] px-2 py-1 text-[10px] font-bold tracking-wide muted">{moduleInfo.status}</span></div><p className="mt-3 max-w-3xl text-sm leading-6 muted">{moduleInfo.description}</p><p className="mt-4 flex items-start gap-2 text-xs muted"><CircleHelp size={14} className="mt-0.5 shrink-0" />This status is not a zero count or a successful health check. The module will remain unavailable until its database source and permission checks can be verified.</p></div></div></section>
  </main>;
}
