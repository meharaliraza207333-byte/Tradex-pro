export function TradingRecordsUnavailable({ kind }: { kind: "Active contracts" | "Trading history" }) {
  return (
    <section className="panel mx-auto max-w-5xl rounded-lg p-6 sm:p-8">
      <div className="mb-3 text-xs font-bold negative">TRADING DISABLED · RECORDS NOT VERIFIED</div>
      <h1 className="text-xl font-bold">{kind}</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 muted">
        This view does not contain sample contracts or results. Records will appear only after a verified backend and database integration is available.
      </p>
    </section>
  );
}
