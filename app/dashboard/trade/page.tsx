import { Suspense } from "react";
import { TradeWorkspace } from "@/components/trading/TradeWorkspace";

export default function DashboardTradePage() {
  return <Suspense fallback={<div className="p-6 text-sm muted">Loading demo terminal…</div>}><TradeWorkspace /></Suspense>;
}
