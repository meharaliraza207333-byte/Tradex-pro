export function StatusBadge({ status }: { status: string }) {
  const style = status === "Completed" || status === "Active"
    ? "bg-[#0ecb8118] text-[var(--positive)]"
    : status === "Demo sample" || status === "Selected"
      ? "bg-[#f0b90b18] text-[var(--accent)]"
    : status === "Processing" || status === "Pending"
      ? "bg-[#f0b90b18] text-[var(--accent)]"
      : "bg-[#f6465d18] text-[var(--negative)]";
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}>{status}</span>;
}
