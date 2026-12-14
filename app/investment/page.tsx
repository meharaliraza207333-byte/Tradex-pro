"use client";

import { useState } from "react";
import { ShieldAlert, X } from "lucide-react";
import { demoInvestmentPlans } from "@/data/mock";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";

type Plan = (typeof demoInvestmentPlans)[number];
type PreviewModal = "details" | "investment" | null;

export default function InvestmentPage() {
  const [selected, setSelected] = useState<Plan>(demoInvestmentPlans[1]);
  const [amount, setAmount] = useState("2500");
  const [tab, setTab] = useState("Active investments");
  const [modal, setModal] = useState<PreviewModal>(null);
  const numericAmount = Number(amount);
  const validAmount = Number.isFinite(numericAmount) && numericAmount >= selected.min && numericAmount <= selected.max;
  const estimate = (Number.isFinite(numericAmount) ? numericAmount : 0) * (Number(selected.rate.replace("%", "")) / 100);

  function choosePlan(plan: Plan) {
    setSelected(plan);
    setAmount(String(Math.min(Math.max(numericAmount || plan.min, plan.min), plan.max)));
  }

  return (
    <div className="mx-auto max-w-[1500px] p-4 sm:p-6">
      <PageHeader
        title="Investment hub"
        description="Explore configured sample plans and preview an allocation."
        action={<span className="rounded border border-[#f0b90b44] bg-[#f0b90b12] px-3 py-1.5 text-xs font-bold accent">DEMO CONFIGURATION</span>}
      />

      <div className="grid gap-3 lg:grid-cols-3">
        {demoInvestmentPlans.map((plan) => {
          const isSelected = selected.name === plan.name;
          return (
            <article key={plan.name} className={`panel rounded-lg p-5 transition-colors ${isSelected ? "border-[var(--accent)] shadow-[0_0_0_1px_#f0b90b22]" : ""}`}>
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm muted">{plan.name} plan</p>
                  <p className="mt-2 text-3xl font-bold accent">{plan.rate}</p>
                  <p className="text-xs muted">configured demo rate</p>
                </div>
                {isSelected && <StatusBadge status="Selected" />}
              </div>
              <dl className="mt-5 grid grid-cols-2 gap-y-3 text-xs">
                <div><dt className="muted">Minimum</dt><dd className="mt-1 font-semibold">${plan.min.toLocaleString()}</dd></div>
                <div><dt className="muted">Maximum</dt><dd className="mt-1 font-semibold">${plan.max.toLocaleString()}</dd></div>
                <div><dt className="muted">Duration</dt><dd className="mt-1 font-semibold">{plan.duration}</dd></div>
                <div><dt className="muted">Claim interval</dt><dd className="mt-1 font-semibold">{plan.claim}</dd></div>
              </dl>
              <div className="mt-5 flex gap-2 border-t border-[var(--border)] pt-4">
                <button type="button" onClick={() => choosePlan(plan)} aria-pressed={isSelected} className={`h-10 flex-1 rounded text-xs font-bold ${isSelected ? "bg-[var(--accent)] text-[#0b0e11]" : "border border-[var(--border)] hover:border-[var(--accent)]"}`}>
                  {isSelected ? "Selected plan" : "Select plan"}
                </button>
                <button type="button" onClick={() => { choosePlan(plan); setModal("details"); }} className="h-10 rounded border border-[var(--border)] px-3 text-xs font-semibold muted hover:text-[var(--accent)]">View details</button>
              </div>
            </article>
          );
        })}
      </div>

      <p className="mt-3 flex items-start gap-2 rounded border border-[#f0b90b33] bg-[#f0b90b0d] p-3 text-xs leading-5 muted">
        <ShieldAlert size={15} className="mt-0.5 shrink-0 accent" />
        Rates and projected amounts are demo configurations only. They are not guaranteed returns or financial advice.
      </p>

      <section className="panel mt-4 rounded-lg p-4 sm:p-5">
        <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-3">
              <div><h2 className="font-semibold">Preview allocation</h2><p className="mt-1 text-xs muted">{selected.name} plan · frontend-only preview</p></div>
              <span className="rounded bg-[#f0b90b18] px-2 py-1 text-[10px] font-bold accent">DEMO</span>
            </div>
            <label htmlFor="investment-amount" className="mt-5 block text-xs font-semibold muted">Investment amount
              <span className="mt-2 flex h-11 items-center rounded border border-[var(--border)] bg-[var(--surface)] px-3 focus-within:border-[var(--accent)]">
                <span className="mr-2 muted">$</span>
                <input id="investment-amount" aria-label="Investment amount" type="number" min={selected.min} max={selected.max} value={amount} onChange={(event) => setAmount(event.target.value)} className="w-full bg-transparent text-lg font-bold text-[var(--foreground)] outline-none" />
                <span className="text-xs muted">USDT</span>
              </span>
            </label>
            <div className="mt-3 flex flex-wrap gap-2">
              {[selected.min, Math.round((selected.min + selected.max) / 2), selected.max].map((value) => (
                <button type="button" key={value} onClick={() => setAmount(String(value))} className="rounded border border-[var(--border)] px-3 py-1.5 text-xs muted hover:border-[var(--accent)] hover:text-[var(--accent)]">${value.toLocaleString()}</button>
              ))}
            </div>
            {!validAmount && <p role="alert" className="mt-2 text-xs negative">Enter an amount between ${selected.min.toLocaleString()} and ${selected.max.toLocaleString()}.</p>}
          </div>
          <div className="rounded bg-[var(--surface)] p-4">
            <p className="text-xs muted">Configured preview · demo</p>
            <p className="mt-2 text-2xl font-bold">${(Number.isFinite(numericAmount) ? numericAmount : 0).toLocaleString()}</p>
            <div className="mt-4 space-y-2 text-xs">
              <p className="flex justify-between"><span className="muted">Configured rate</span><b className="accent">{selected.rate}</b></p>
              <p className="flex justify-between"><span className="muted">Sample estimate</span><b className="positive">+${estimate.toFixed(2)}</b></p>
            </div>
            <button type="button" disabled={!validAmount} onClick={() => setModal("investment")} className="mt-5 h-10 w-full rounded bg-[var(--accent)] text-xs font-bold text-[#0b0e11]">Preview investment</button>
          </div>
        </div>
      </section>

      <section className="panel mt-4 overflow-hidden rounded-lg">
        <div className="flex gap-5 border-b border-[var(--border)] px-4 sm:px-5">
          {["Active investments", "Investment history"].map((item) => <button key={item} type="button" onClick={() => setTab(item)} className={`py-4 text-sm font-semibold ${tab === item ? "border-b-2 border-[var(--accent)] accent" : "muted"}`}>{item}<span className="ml-1 text-[10px] muted">DEMO</span></button>)}
        </div>
        {tab === "Active investments" ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] text-left text-sm">
              <thead className="text-xs muted"><tr><th className="px-5 py-3">Plan</th><th>Invested</th><th>Rate</th><th>Remaining</th><th>Status</th></tr></thead>
              <tbody>{[["Growth Portfolio", "$3,500.00", "1.20%", "22 days"], ["Starter Portfolio", "$800.00", "0.80%", "12 days"]].map((row) => (
                <tr key={row[0]} className="border-t border-[var(--border)]"><td className="px-5 py-4 font-semibold">{row[0]}</td><td>{row[1]}</td><td className="accent">{row[2]}</td><td className="muted">{row[3]}</td><td><StatusBadge status="Active" /></td></tr>
              ))}</tbody>
            </table>
          </div>
        ) : <div className="p-8 text-center text-sm muted">No completed demo investment history yet.</div>}
      </section>

      {modal && <div className="fixed inset-0 z-[60] grid place-items-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="investment-modal-title" onClick={() => setModal(null)}>
        <div className="panel animate-modal w-full max-w-md rounded-lg p-5" onClick={(event) => event.stopPropagation()}>
          <div className="flex items-center justify-between"><h2 id="investment-modal-title" className="font-bold">{modal === "details" ? `${selected.name} plan details` : "Investment preview"}</h2><button type="button" aria-label="Close" onClick={() => setModal(null)} className="grid size-8 place-items-center rounded muted hover:bg-[var(--elevated)]"><X size={18} /></button></div>
          <div className="mt-4 space-y-3 rounded bg-[var(--surface)] p-4 text-sm">
            <p className="flex justify-between"><span className="muted">Plan</span><b>{selected.name}</b></p>
            <p className="flex justify-between"><span className="muted">Configured rate</span><b className="accent">{selected.rate}</b></p>
            <p className="flex justify-between"><span className="muted">Amount</span><b>${numericAmount.toLocaleString()} USDT</b></p>
            <p className="flex justify-between"><span className="muted">Duration · claim interval</span><b>{selected.duration} · {selected.claim}</b></p>
            <p className="flex justify-between"><span className="muted">Sample estimate</span><b className="positive">+${estimate.toFixed(2)}</b></p>
          </div>
          <p className="mt-3 text-xs leading-5 muted">Demo only. This preview does not allocate funds, create an investment, or guarantee a return.</p>
          <button type="button" onClick={() => setModal(null)} className="mt-4 h-10 w-full rounded bg-[var(--accent)] text-sm font-bold text-[#0b0e11]">Close preview</button>
        </div>
      </div>}
    </div>
  );
}
