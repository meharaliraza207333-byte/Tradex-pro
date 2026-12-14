import { Suspense } from "react";
import { MarketsWorkspace } from "@/components/markets/MarketsWorkspace";

function MarketsFallback() {
  return (
    <div aria-busy="true" aria-label="Loading demo markets" className="mx-auto max-w-[1500px] p-4 sm:p-6">
      <div className="mb-5 h-12 w-56 animate-pulse rounded bg-[var(--surface)]" />
      <div className="panel h-[420px] animate-pulse rounded-lg" />
    </div>
  );
}

export default function MarketsPage() {
  return <Suspense fallback={<MarketsFallback />}><MarketsWorkspace /></Suspense>;
}
