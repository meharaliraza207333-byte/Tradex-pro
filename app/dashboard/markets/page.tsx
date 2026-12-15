import { Suspense } from "react";
import { MarketsWorkspace } from "@/components/markets/MarketsWorkspace";

export default function DashboardMarketsPage() {
  return <Suspense fallback={<div className="p-6 text-sm muted">Loading demo markets…</div>}><MarketsWorkspace /></Suspense>;
}
