import Link from "next/link";
import type { ReactNode } from "react";
import { DemoAccessButton } from "./DemoAccessButton";

export function AuthFrame({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center bg-[var(--background)] p-4 text-[var(--foreground)]">
      <section className="panel w-full max-w-md rounded-lg p-6 sm:p-8">
        <Link href="/dashboard" className="mb-7 inline-flex items-center gap-2 font-bold">
          <span className="grid size-8 place-items-center rounded bg-[var(--accent)] text-xs text-[#0b0e11]">TX</span>
          TradeX <span className="accent">Pro</span>
        </Link>
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="mb-6 mt-1 text-sm muted">{subtitle}</p>
        {children}
        <DemoAccessButton />
      </section>
    </main>
  );
}

export function AuthField({
  label,
  name,
  type = "text",
  required = true,
  autoComplete,
  placeholder,
  error,
  defaultValue,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  autoComplete?: string;
  placeholder?: string;
  error?: string;
  defaultValue?: string;
}) {
  return (
    <label className="block text-xs font-medium muted">
      {label}
      <input
        name={name}
        type={type}
        required={required}
        autoComplete={autoComplete}
        placeholder={placeholder}
        defaultValue={defaultValue}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${name}-error` : undefined}
        className="mt-1.5 h-11 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 text-sm text-[var(--foreground)] outline-none focus:border-[var(--accent)]"
      />
      {error && <span id={`${name}-error`} className="mt-1 block text-xs text-[#f6465d]">{error}</span>}
    </label>
  );
}
