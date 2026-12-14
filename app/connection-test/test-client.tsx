"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, RefreshCw, XCircle } from "lucide-react";

export function ConnectionTest({ result }: { result: { ok: boolean; category: string; message: string } }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [checkedAt, setCheckedAt] = useState(() => new Date().toLocaleTimeString());
  function testAgain() {
    startTransition(() => {
      router.refresh();
      setCheckedAt(new Date().toLocaleTimeString());
    });
  }
  return <div aria-live="polite" className={`mt-6 rounded-lg border p-4 ${result.ok ? "border-[#0ECB81]/40 bg-[#0ECB81]/10" : "border-[#F6465D]/40 bg-[#F6465D]/10"}`}>
    <div className="flex items-center gap-2">
      {result.ok ? <CheckCircle2 className="text-[#0ECB81]" size={21}/> : <XCircle className="text-[#F6465D]" size={21}/>}
      <h2 className={`font-bold ${result.ok ? "text-[#0ECB81]" : "text-[#F6465D]"}`}>{result.ok ? "SUCCESS" : "FAILED"} · {result.category}</h2>
    </div>
    <p className="mt-3 text-sm leading-6">{result.message}</p>
    <p className="mt-2 text-xs muted">Checked at {checkedAt}</p>
    <button type="button" onClick={testAgain} disabled={pending} className="mt-5 inline-flex h-10 items-center gap-2 rounded bg-[var(--accent)] px-4 text-sm font-semibold text-[#0B0E11] transition hover:brightness-110 disabled:opacity-60">
      <RefreshCw size={15} className={pending ? "animate-spin" : ""}/>{pending ? "Testing…" : "Test Again"}
    </button>
  </div>;
}
