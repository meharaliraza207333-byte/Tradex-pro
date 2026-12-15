"use client";

import { useRouter } from "next/navigation";
import { Eye } from "lucide-react";

export function DemoAccessButton() {
  const router = useRouter();
  function enterDemo() {
    document.cookie = "tx_demo=1; Path=/; Max-Age=86400; SameSite=Lax";
    router.replace("/dashboard");
    router.refresh();
  }
  return <div className="mt-5 border-t border-[var(--border)] pt-4">
    <p className="mb-3 text-center text-xs muted">Want to preview the interface without an account?</p>
    <button type="button" onClick={enterDemo} className="flex h-11 w-full items-center justify-center gap-2 rounded border border-[var(--accent)]/60 bg-[#f0b90b12] text-sm font-semibold accent transition-colors hover:bg-[#f0b90b22]"><Eye size={16}/> Explore demo frontend</button>
    <p className="mt-2 text-center text-[10px] muted">Sample data only. Demo access does not sign you in.</p>
  </div>;
}
