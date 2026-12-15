"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, RefreshCw } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { PageHeader } from "@/components/shared/PageHeader";

type Check = { label: string; status: string; detail: string };
const unknown = "NOT_VERIFIED";

export default function SystemHealthPage() {
  const { status: authStatus } = useAuth();
  const [checks, setChecks] = useState<Check[]>([]);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const check = useCallback(async () => {
    setLoading(true); setError("");
    const next: Check[] = [
      { label: "Frontend", status: "HEALTHY", detail: "This page rendered successfully in the browser." },
      { label: "Authentication", status: authStatus === "authenticated" ? "HEALTHY" : authStatus === "unauthenticated" ? "FAILED" : unknown, detail: `Current application auth state: ${authStatus}.` },
      { label: "JWT verification", status: unknown, detail: "No dedicated JWT verification health endpoint is configured." },
      { label: "Supabase connectivity", status: unknown, detail: "The health endpoint does not separately test Supabase Auth or project identity." },
      { label: "Migrations", status: unknown, detail: "Remote Prisma migration status is not exposed by the backend." },
      { label: "Wallet initialization", status: unknown, detail: "This check requires an authenticated wallet-specific query." },
      { label: "Ledger posting", status: unknown, detail: "Posting requires an isolated integration test; no live health probe is available." },
      { label: "Reconciliation", status: unknown, detail: "No reconciliation health endpoint is configured." },
    ];
    try {
      const response = await fetch("/api/v1/health", { cache: "no-store", credentials: "same-origin" });
      const body = await response.json() as { data?: { checks?: Record<string, { status: string; message: string }> } };
      const live = body.data?.checks ?? {};
      next.unshift({ label: "Express API", status: live.api?.status ?? "NOT_VERIFIED", detail: live.api?.message ?? "Health response did not include an API status." });
      next.splice(1, 0,
        { label: "PostgreSQL connectivity", status: live.postgres?.status ?? "NOT_VERIFIED", detail: live.postgres?.message ?? "Health response did not include PostgreSQL status." },
        { label: "Prisma connectivity", status: live.prisma?.status ?? "NOT_VERIFIED", detail: live.prisma?.message ?? "Health response did not include Prisma status." },
        { label: "Database migrations", status: live.migrations?.status ?? "NOT_VERIFIED", detail: live.migrations?.message ?? "Health response did not include migration status." },
        { label: "Wallet schema", status: live.walletSystem?.status ?? "NOT_VERIFIED", detail: live.walletSystem?.message ?? "Health response did not include wallet status." },
        { label: "Ledger schema", status: live.ledger?.status ?? "NOT_VERIFIED", detail: live.ledger?.message ?? "Health response did not include ledger status." },
      );
    } catch {
      next.unshift({ label: "Express API", status: "FAILED", detail: "API request failed. Check API_INTERNAL_URL and backend availability." });
      next.splice(1, 0, { label: "PostgreSQL", status: unknown, detail: "Database status cannot be confirmed while the API is unreachable." });
      setError("Could not reach the API health endpoint; detailed backend errors are omitted here.");
    }
    setChecks(next); setCheckedAt(new Date().toISOString()); setLoading(false);
  }, [authStatus]);
  useEffect(() => { const timer = window.setTimeout(() => void check(), 0); return () => window.clearTimeout(timer); }, [check]);
  return <main className="mx-auto max-w-5xl p-4 sm:p-6"><PageHeader title="System health" description="Live checks are separated from components that have no verified probe." action={<button type="button" onClick={() => void check()} disabled={loading} className="flex items-center gap-2 rounded border border-[var(--border)] px-3 py-2 text-sm"><RefreshCw size={15} className={loading ? "animate-spin" : ""} />Check again</button>} />
    {error && <p role="alert" className="mb-4 rounded border border-[var(--negative)]/40 bg-[var(--negative)]/10 p-3 text-sm negative">{error}</p>}
    <p className="mb-4 text-xs muted">Last checked: {checkedAt ? new Date(checkedAt).toLocaleString() : "Checking…"} · Statuses reflect tests run now.</p>
    <section className="grid gap-3 sm:grid-cols-2">{checks.map((item) => <article key={item.label} className="panel rounded-lg p-4"><div className="flex items-center justify-between gap-3"><h2 className="font-semibold">{item.label}</h2><span className={`rounded border px-2 py-1 text-[10px] font-bold ${item.status === "HEALTHY" ? "border-[var(--positive)]/40 positive" : item.status === "FAILED" ? "border-[var(--negative)]/40 negative" : "border-[var(--border)] muted"}`}>{item.status}</span></div><p className="mt-3 text-sm muted">{item.detail}</p></article>)}</section>
    <div className="mt-4 flex items-center gap-2 text-xs muted"><Activity size={14} />No administrator-only statistics are included in this public diagnostics view.</div>
  </main>;
}
