import { Search } from "lucide-react";

export function SearchInput({ value, onChange, placeholder = "Search" }: { value: string; onChange: (value: string) => void; placeholder?: string }) {
  return (
    <label className="flex h-10 items-center gap-2 rounded border border-[var(--border)] bg-[var(--background)] px-3 focus-within:border-[var(--accent)]">
      <Search size={16} className="muted" />
      <span className="sr-only">{placeholder}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} className="w-full bg-transparent text-sm text-[var(--foreground)] outline-none" placeholder={placeholder} />
    </label>
  );
}
