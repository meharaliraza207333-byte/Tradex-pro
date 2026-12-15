import { Suspense } from "react";
import { ConnectionTest } from "./test-client";
import { getBackendOrigin } from "@/lib/backend-url";

export const instant = false;

export default async function ConnectionTestPage() {
  let result: { ok: boolean; category: string; message: string };
  const backend = getBackendOrigin();
  if (!backend.ok) {
    result = {
      ok: false,
      category: backend.reason === "missing" ? "API not configured" : "Invalid API URL",
      message: backend.message,
    };
  } else {
  try {
    const response = await fetch(new URL("/api/v1/health", backend.origin), { cache: "no-store" });
    result = response.ok
      ? { ok: true, category: "API and database available", message: "The Express API responded and its PostgreSQL health check passed." }
      : { ok: false, category: "Backend health check failed", message: "The API is running but reported that its database is unavailable. Check the backend logs and DATABASE_URL." };
  } catch (error) {
    result = {
      ok: false,
      category: "API unavailable",
      message: error instanceof Error ? "Could not reach the Express API. Confirm the service is running and API_INTERNAL_URL is correct." : "Could not reach the Express API.",
    };
  }
  }

  return <main className="grid min-h-screen place-items-center bg-[var(--background)] p-4 text-[var(--foreground)]">
    <section className="panel w-full max-w-xl rounded-lg p-6 sm:p-8">
      <p className="text-xs font-bold uppercase tracking-[.16em] accent">Temporary development utility</p>
      <h1 className="mt-2 text-2xl font-bold">Backend connection test</h1>
      <p className="mt-2 text-sm muted">Read-only check of the Express API and PostgreSQL health endpoint.</p>
      <Suspense fallback={<p className="mt-6 text-sm muted">Preparing backend status check...</p>}>
        <ConnectionTest result={result}/>
      </Suspense>
    </section>
  </main>;
}
