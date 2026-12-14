import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";

const titles: Record<string, string> = {
  investments: "My Investments",
  earnings: "Earnings",
  deposit: "Deposit",
  withdraw: "Withdraw",
  transfer: "Transfer",
  referral: "Referral & Team",
  commissions: "Commission History",
  transactions: "Transaction History",
  profile: "Profile & Settings",
  support: "Support Center",
};

export function generateStaticParams() {
  return Object.keys(titles).map((section) => ({ section }));
}

export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const title = titles[section] ?? "TradeX Pro";
  return (
    <div className="mx-auto max-w-[1500px] p-4 sm:p-6">
      <PageHeader title={title} description="Demo account workspace" action={<span className="rounded border border-[#f0b90b44] bg-[#f0b90b12] px-3 py-1.5 text-xs font-bold accent">DEMO DATA</span>} />
      <section className="panel rounded-lg p-5 sm:p-6">
        <div className="max-w-xl">
          <div className="mb-4 grid size-11 place-items-center rounded bg-[#f0b90b18] accent"><ArrowRight size={20}/></div>
          <h2 className="text-lg font-bold">{title} workspace</h2>
          <p className="mt-2 text-sm leading-6 muted">Your {title.toLowerCase()} overview is part of the TradeX Pro demo interface. Interactive financial operations are intentionally disabled; no real funds or transactions are involved.</p>
          <Link href="/dashboard" className="mt-5 inline-flex h-10 items-center gap-2 rounded bg-[var(--accent)] px-4 text-sm font-bold text-[#0b0e11] transition hover:brightness-110">Return to dashboard <ArrowRight size={16}/></Link>
        </div>
      </section>
    </div>
  );
}
