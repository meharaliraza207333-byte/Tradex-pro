export function PageHeader({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div><h1 className="text-xl font-bold tracking-tight sm:text-2xl">{title}</h1>{description && <p className="mt-1 text-sm muted">{description}</p>}</div>
      {action}
    </div>
  );
}
