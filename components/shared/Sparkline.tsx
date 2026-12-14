export function Sparkline({ seed, positive, className = "" }: { seed: number; positive: boolean; className?: string }) {
  const values = Array.from({ length: 18 }, (_, index) => {
    const wave = Math.sin((index + seed) * 1.7) * 8 + Math.cos((index + seed) * 0.63) * 5;
    return 23 + wave + (positive ? index * 0.35 : -index * 0.35);
  });
  const points = values.map((value, index) => `${(index / (values.length - 1)) * 100},${Math.max(3, Math.min(37, value))}`).join(" ");
  const color = positive ? "var(--positive)" : "var(--negative)";

  return (
    <svg aria-hidden="true" viewBox="0 0 100 40" preserveAspectRatio="none" className={`h-8 w-24 overflow-visible ${className}`}>
      <polyline points={points} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
