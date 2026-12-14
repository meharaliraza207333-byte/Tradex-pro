import { Suspense } from "react";
import { TradeWorkspace } from "@/components/trading/TradeWorkspace";

function TradeFallback() {
  return (
    <div aria-busy="true" aria-label="Loading demo trading workspace" className="grid min-h-[calc(100vh-64px)] place-items-center bg-[var(--background)] p-4">
      <div className="w-full max-w-3xl space-y-3">
        <div className="h-10 w-56 animate-pulse rounded bg-[var(--surface)]" />
        <div className="h-[420px] animate-pulse rounded border border-[var(--border)] bg-[var(--card)]" />
      </div>
    </div>
  );
}

export default function TradePage() {
  return <Suspense fallback={<TradeFallback />}><TradeWorkspace /></Suspense>;
}
