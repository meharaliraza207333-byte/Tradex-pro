"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity, ArrowLeftRight, BarChart3, ChevronLeft, ChevronRight, CircleDollarSign,
  FileClock, FileText, LayoutDashboard, Menu, Shield, Users, Wallet, X,
} from "lucide-react";
import { ApiError, apiRequest } from "@/lib/api-client";

type Authorization = { roles: string[]; permissions: string[] };
type NavItem = { label: string; href: string; permission: string; icon: typeof LayoutDashboard };

const navItems: NavItem[] = [
  { label: "Overview", href: "/admin", permission: "admins.read", icon: LayoutDashboard },
  { label: "User Management", href: "/admin/users", permission: "users.search", icon: Users },
  { label: "Roles", href: "/admin/roles", permission: "admins.read", icon: Shield },
  { label: "Permission Matrix", href: "/admin/permissions", permission: "admins.read", icon: Shield },
  { label: "KYC Management", href: "/admin/kyc", permission: "kyc.read", icon: FileText },
  { label: "Wallet Management", href: "/admin/wallets", permission: "wallets.read", icon: Wallet },
  { label: "Financial Ledger", href: "/admin/ledger", permission: "wallets.view_ledger", icon: CircleDollarSign },
  { label: "Transactions", href: "/admin/transactions", permission: "wallets.view_history", icon: ArrowLeftRight },
  { label: "Deposits", href: "/admin/deposits", permission: "deposits.read", icon: Wallet },
  { label: "Withdrawals", href: "/admin/withdrawals", permission: "withdrawals.read", icon: Wallet },
  { label: "Network Settings", href: "/admin/network-settings", permission: "network_config.read", icon: Shield },
  { label: "Withdrawal Settings", href: "/admin/withdrawal-settings", permission: "withdrawal_settings.manage", icon: Shield },
  { label: "Trading Management", href: "/admin/trading", permission: "trading.read", icon: BarChart3 },
  { label: "Reports", href: "/admin/reports", permission: "finance.read_reports", icon: BarChart3 },
  { label: "Audit Logs", href: "/admin/audit-logs", permission: "admins.read", icon: FileClock },
  { label: "System Health", href: "/admin/system-health", permission: "admins.read", icon: Activity },
  { label: "Settings", href: "/admin/settings", permission: "admins.read", icon: Shield },
];

const routePermissions: Record<string, string> = {
  "/admin": "admins.read",
  "/admin/users": "users.search",
  "/admin/roles": "admins.read",
  "/admin/permissions": "admins.read",
  "/admin/audit-logs": "admins.read",
  "/admin/system-health": "admins.read",
  "/admin/kyc": "kyc.read",
  "/admin/wallets": "wallets.read",
  "/admin/ledger": "wallets.view_ledger",
  "/admin/transactions": "wallets.view_history",
  "/admin/deposits": "deposits.read",
  "/admin/withdrawals": "withdrawals.read",
  "/admin/network-settings": "network_config.read",
  "/admin/withdrawal-settings": "withdrawal_settings.manage",
  "/admin/trading": "trading.read",
  "/admin/investments": "trading.read",
  "/admin/referrals": "users.read",
  "/admin/commissions": "finance.read_reports",
  "/admin/reports": "finance.read_reports",
  "/admin/settings": "admins.read",
};

function GateCard({ title, children }: { title: string; children: ReactNode }) {
  return <main className="grid min-h-screen place-items-center bg-[var(--background)] p-5 text-[var(--foreground)]"><section className="panel w-full max-w-lg rounded-lg border border-[var(--border)] p-6"><div className="mb-4 grid size-10 place-items-center rounded bg-[var(--accent)]/10 text-[var(--accent)]"><Shield size={19} /></div><h1 className="text-lg font-semibold">{title}</h1><div className="mt-2 text-sm leading-6 muted">{children}</div><Link href="/dashboard" className="mt-5 inline-flex text-sm accent">Return to TradeX Pro</Link></section></main>;
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [authorization, setAuthorization] = useState<Authorization | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const loadAuthorization = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await apiRequest<Authorization>("/api/v1/admin/me");
      setAuthorization(response.data);
    } catch (cause) {
      setAuthorization(null);
      setError(cause instanceof ApiError && cause.status === 403
        ? "Your account does not have an active administrator role."
        : "Administrator access could not be verified. The API, RBAC migration, or database may be unavailable.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void loadAuthorization(), 0); return () => window.clearTimeout(timer); }, [loadAuthorization]);

  if (loading) return <GateCard title="Verifying administrator access">TradeX Pro is checking your current role assignments with the backend.</GateCard>;
  if (!authorization) return <GateCard title="Admin access unavailable"><span>{error}</span><button type="button" onClick={() => void loadAuthorization()} className="ml-2 underline accent">Try again</button></GateCard>;

  const permissionSet = new Set(authorization.permissions);
  const required = pathname.startsWith("/admin/users/")
    ? "users.view_details"
    : Object.entries(routePermissions)
      .filter(([route]) => pathname === route || (route !== "/admin" && pathname.startsWith(`${route}/`)))
      .sort(([a], [b]) => b.length - a.length)[0]?.[1];
  if (required && !permissionSet.has(required)) {
    return <GateCard title="Access denied">Your active administrator permissions do not include <code className="text-[var(--accent)]">{required}</code>. The page did not request its protected data.</GateCard>;
  }

  const sidebar = (mobile = false) => <aside className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-[var(--border)] bg-[var(--surface)] transition-[width,transform] ${mobile ? `w-[286px] lg:hidden ${mobileOpen ? "translate-x-0" : "-translate-x-full"}` : `hidden lg:flex ${collapsed ? "w-[76px]" : "w-[260px]"}`}`}>
    <div className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--border)] px-4"><Link href="/admin" className="flex items-center gap-3 overflow-hidden"><span className="grid size-9 shrink-0 place-items-center rounded bg-[var(--accent)] text-xs font-black text-[#0b0e11]">TX</span>{(mobile || !collapsed) && <span className="whitespace-nowrap text-sm font-bold">TradeX <span className="accent">Pro</span><small className="ml-2 text-[10px] font-medium uppercase tracking-widest muted">Admin</small></span>}</Link>{mobile ? <button type="button" aria-label="Close admin navigation" onClick={() => setMobileOpen(false)} className="grid size-9 place-items-center rounded muted hover:bg-[var(--elevated)]"><X size={18} /></button> : <button type="button" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={() => setCollapsed((value) => !value)} className="grid size-8 place-items-center rounded muted hover:bg-[var(--elevated)]">{collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}</button>}</div>
    <nav aria-label="Administrator navigation" className="flex-1 overflow-y-auto px-3 py-4">{navItems.filter((item) => permissionSet.has(item.permission)).map((item) => { const { label, href, icon: Icon } = item; const active = pathname === href || (href !== "/admin" && pathname.startsWith(`${href}/`)); return <Link key={href} href={href} title={!mobile && collapsed ? label : undefined} onClick={() => setMobileOpen(false)} className={`relative mb-1 flex min-h-10 items-center gap-3 rounded px-3 py-2 text-sm transition-colors ${active ? "bg-[#f0b90b18] text-[var(--accent)]" : "muted hover:bg-[var(--elevated)] hover:text-[var(--foreground)]"}`}><Icon size={17} className="shrink-0" />{(mobile || !collapsed) && <span>{label}</span>}{active && <span className="absolute left-0 h-5 w-0.5 rounded-r bg-[var(--accent)]" />}</Link>; })}</nav>
    {(mobile || !collapsed) && <div className="border-t border-[var(--border)] p-4 text-[10px] leading-5 muted">Role and permission checks are enforced by Express on every data request.</div>}
  </aside>;

  return <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
    {sidebar()}{sidebar(true)}{mobileOpen && <button type="button" aria-label="Close administrator navigation" className="fixed inset-0 z-40 bg-black/60 lg:hidden" onClick={() => setMobileOpen(false)} />}
    <div className={`min-h-screen transition-[margin] ${collapsed ? "lg:ml-[76px]" : "lg:ml-[260px]"}`}>
      <header className="glass sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-[var(--border)] px-4 sm:px-6"><button type="button" aria-label="Open administrator navigation" onClick={() => setMobileOpen(true)} className="grid size-9 place-items-center rounded muted hover:bg-[var(--elevated)] lg:hidden"><Menu size={19} /></button><div className="min-w-0"><p className="text-[10px] uppercase tracking-[.18em] muted">TradeX Pro · Control Center</p><p className="truncate text-sm font-semibold">{navItems.find((item) => item.href === pathname)?.label ?? "Administration"}</p></div><span className="ml-auto rounded border border-[var(--accent)]/30 bg-[var(--accent)]/5 px-2 py-1 text-[10px] font-bold tracking-wider accent">ADMIN SESSION VERIFIED</span></header>
      {children}
    </div>
  </div>;
}
