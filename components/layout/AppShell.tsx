"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  ArrowLeftRight, Bell, ChevronDown, CircleDollarSign, Headphones, LogOut,
  LayoutDashboard, LineChart, Menu, Search, Settings, ShieldCheck,
  TrendingUp, User, WalletCards, X,
} from "lucide-react";
import { demoMarkets } from "@/data/mock";
import { useAuth } from "@/components/auth/AuthProvider";
import { ApiError, apiRequest } from "@/lib/api-client";

const navItems = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Markets", href: "/markets", icon: LineChart },
  { label: "Trading", href: "/trade", icon: TrendingUp },
  { label: "Investments", href: "/investment", icon: CircleDollarSign },
  { label: "My Investments", href: "/investments", icon: ShieldCheck },
  { label: "Earnings", href: "/earnings", icon: TrendingUp },
  { label: "Wallet", href: "/dashboard/wallet", icon: WalletCards },
  { label: "Deposits", href: "/dashboard/deposit", icon: ArrowLeftRight },
  { label: "Withdrawals", href: "/dashboard/withdraw", icon: ArrowLeftRight },
  { label: "Internal Transfer", href: "/dashboard/wallet/transfer", icon: ArrowLeftRight },
  { label: "Referral & Team", href: "/referral", icon: User },
  { label: "Commission", href: "/commissions", icon: CircleDollarSign },
  { label: "Transaction History", href: "/transactions", icon: WalletCards },
  { label: "Settings", href: "/profile", icon: Settings },
  { label: "Support", href: "/support", icon: Headphones },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { profile, status: authStatus } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [panel, setPanel] = useState<"notifications" | "profile" | null>(null);
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const publicRoute = ["/login", "/register", "/forgot-password", "/reset-password", "/verify-email", "/auth/callback"].includes(pathname);
  const searchResults = demoMarkets.filter((asset) =>
    `${asset.name} ${asset.symbol}`.toLowerCase().includes(search.trim().toLowerCase()),
  ).slice(0, 4);
  const profileName = profile?.fullName ?? "John Demo";
  const profileInitials = profileName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

  async function handleLogout() {
    setLogoutBusy(true);
    setLogoutError("");
    try {
      await apiRequest<null>("/api/v1/auth/logout", { method: "POST", body: "{}" });
      router.replace("/login");
      router.refresh();
    } catch (error) {
      setLogoutError(error instanceof ApiError ? error.message : "Could not sign out.");
    } finally {
      setLogoutBusy(false);
    }
  }

  if (publicRoute) return <>{children}</>;
  if (pathname.startsWith("/admin")) return <>{children}</>;

  const isActive = (href: string) => pathname === href || (href !== "/dashboard" && pathname.startsWith(href));

  function renderSidebar(mobile = false) {
    return (
      <aside className={`flex flex-col border-r border-[var(--border)] bg-[var(--surface)] ${mobile
        ? `fixed inset-y-0 left-0 z-50 w-[278px] transition-transform lg:hidden ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`
        : `fixed inset-y-0 left-0 z-40 hidden transition-[width] lg:flex lg:flex-col ${collapsed ? "lg:w-[76px]" : "lg:w-[238px]"}`
      }`} aria-hidden={mobile ? !mobileOpen : undefined} inert={mobile ? !mobileOpen : undefined}>
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--border)] px-5">
          <Link href="/dashboard" onClick={() => setMobileOpen(false)} className="flex items-center gap-2 overflow-hidden">
            <span className="grid size-9 shrink-0 place-items-center rounded bg-[var(--accent)] text-sm font-black text-[#0b0e11]">TX</span>
            {(mobile || !collapsed) && <span className="whitespace-nowrap text-[17px] font-bold">TradeX <span className="accent">Pro</span></span>}
          </Link>
          {mobile && <button type="button" onClick={() => setMobileOpen(false)} aria-label="Close menu" className="grid size-9 place-items-center rounded muted hover:bg-[var(--elevated)]"><X size={20} /></button>}
        </div>
        <nav className="scrollbar-none flex-1 overflow-y-auto px-3 py-4">
          {(!collapsed || mobile) && <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[.16em] muted">Workspace</p>}
          {navItems.map(({ label, href, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link key={href} href={href} onClick={() => setMobileOpen(false)} title={!mobile && collapsed ? label : undefined}
                className={`relative mb-1 flex h-10 items-center gap-3 rounded px-3 text-sm font-medium transition-colors ${active ? "bg-[#f0b90b18] text-[var(--accent)]" : "text-[var(--muted)] hover:bg-[var(--elevated)] hover:text-[var(--foreground)]"}`}>
                <Icon size={17} strokeWidth={active ? 2.2 : 1.8} className="shrink-0" />
                {(mobile || !collapsed) && <span className="truncate">{label}</span>}
                {active && <span className="absolute left-0 h-5 w-0.5 rounded-r bg-[var(--accent)]" />}
              </Link>
            );
          })}
        </nav>
        {(!collapsed || mobile) && <div className="border-t border-[var(--border)] p-4 text-[10px] leading-5 muted">TradeX Pro · Demo platform<br />Prices and balances are illustrative.</div>}
      </aside>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      {renderSidebar()}
      {renderSidebar(true)}
      {mobileOpen && <button type="button" aria-label="Close navigation" className="fixed inset-0 z-40 bg-black/60 lg:hidden" onClick={() => setMobileOpen(false)} />}
      <div className={`transition-[margin] ${collapsed ? "lg:ml-[76px]" : "lg:ml-[238px]"}`}>
        <header className={`glass fixed inset-x-0 top-0 z-30 flex h-16 items-center border-b border-[var(--border)] px-3 sm:px-4 ${collapsed ? "lg:left-[76px]" : "lg:left-[238px]"}`}>
          <button type="button" aria-label="Collapse sidebar" aria-pressed={collapsed} onClick={() => setCollapsed((value) => !value)} className="mr-2 hidden size-9 place-items-center rounded muted transition-colors hover:bg-[var(--elevated)] lg:grid"><Menu size={19} /></button>
          <button type="button" aria-label="Open menu" onClick={() => setMobileOpen(true)} className="mr-2 grid size-9 place-items-center rounded muted lg:hidden"><Menu size={20} /></button>

          <div className="relative hidden max-w-sm flex-1 md:block">
            <form onSubmit={(event) => { event.preventDefault(); if (search.trim()) router.push(`/markets?search=${encodeURIComponent(search.trim())}`); setSearchOpen(false); }}>
              <label className="flex h-9 items-center gap-2 rounded border border-[var(--border)] bg-[var(--background)] px-3 muted focus-within:border-[var(--accent)]">
                <Search size={15} />
                <span className="sr-only">Search assets</span>
                <input value={search} onChange={(event) => { setSearch(event.target.value); setSearchOpen(true); }} onFocus={() => setSearchOpen(true)} onBlur={() => window.setTimeout(() => setSearchOpen(false), 150)} className="w-full bg-transparent text-sm text-[var(--foreground)] outline-none" placeholder="Search markets, assets..." />
              </label>
            </form>
            {searchOpen && search.trim() && <div className="panel absolute left-0 right-0 top-11 z-40 overflow-hidden rounded shadow-xl">
              {searchResults.length ? searchResults.map((asset) => <Link key={asset.symbol} href={`/trade?symbol=${asset.symbol}`} onClick={() => { setSearch(""); setSearchOpen(false); }} className="flex items-center justify-between px-3 py-2.5 text-sm transition-colors hover:bg-[var(--elevated)]"><span className="font-semibold">{asset.symbol}<span className="ml-1 text-xs font-normal muted">/USDT · {asset.name}</span></span><span className={`text-xs ${asset.change >= 0 ? "positive" : "negative"}`}>{asset.change >= 0 ? "+" : ""}{asset.change}%</span></Link>)
                : <p className="px-3 py-3 text-xs muted">No matching demo assets.</p>}
            </div>}
          </div>
          <button type="button" aria-label="Search markets" aria-expanded={mobileSearchOpen} onClick={() => setMobileSearchOpen((value) => !value)} className="mr-1 grid size-9 place-items-center rounded muted hover:bg-[var(--elevated)] md:hidden"><Search size={18} /></button>

          <nav className="ml-5 hidden items-center gap-5 text-sm muted lg:flex">
            <Link href="/markets" className="transition-colors hover:text-[var(--foreground)]">Markets</Link>
            <Link href="/trade" className="transition-colors hover:text-[var(--foreground)]">Trade</Link>
            <Link href="/investment" className="transition-colors hover:text-[var(--foreground)]">Investment</Link>
            <Link href="/dashboard/wallet" className="transition-colors hover:text-[var(--foreground)]">Wallet</Link>
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <div className="relative">
              <button type="button" aria-label="Notifications" aria-expanded={panel === "notifications"} onClick={() => setPanel(panel === "notifications" ? null : "notifications")} className="relative grid size-10 place-items-center rounded muted transition-colors hover:bg-[var(--elevated)]"><Bell size={18} /><span className="absolute right-2 top-2 size-1.5 rounded-full bg-[var(--accent)]" /></button>
              {panel === "notifications" && <div className="panel animate-rise absolute right-0 top-12 w-[min(18rem,calc(100vw-2rem))] rounded p-4 shadow-2xl">
                <div className="flex justify-between text-sm font-semibold"><span>Notifications</span><span className="text-xs accent">Demo feed</span></div>
                <div className="mt-3 border-l-2 border-[var(--accent)] pl-3 text-xs"><b>Market update</b><p className="mt-1 muted">BTC is trading 2.14% higher today.</p></div>
                <div className="mt-3 border-l-2 border-[var(--positive)] pl-3 text-xs"><b>Demo mode enabled</b><p className="mt-1 muted">All balances are sample data.</p></div>
              </div>}
            </div>
            <div className="relative">
              <button type="button" aria-label="User menu" aria-expanded={panel === "profile"} onClick={() => setPanel(panel === "profile" ? null : "profile")} className="flex h-10 items-center gap-2 rounded px-1.5 transition-colors hover:bg-[var(--elevated)]">
                <span className="grid size-8 place-items-center rounded-full bg-[#f0b90b22] text-xs font-bold accent">{profileInitials || "TX"}</span>
                <span className="hidden text-left sm:block"><b className="block max-w-32 truncate text-xs">{profileName}</b><span className="block text-[10px] muted">{profile ? `UID ${profile.uid}` : authStatus === "demo" ? "Demo account" : "Account"}</span></span>
                <ChevronDown size={14} className="hidden muted sm:block" />
              </button>
              {panel === "profile" && <div className="panel animate-rise absolute right-0 top-12 w-48 rounded p-2 shadow-2xl">
                <Link href="/profile" onClick={() => setPanel(null)} className="flex items-center gap-2 rounded px-3 py-2 text-sm transition-colors hover:bg-[var(--elevated)]"><Settings size={15} /> Profile settings</Link>
                <Link href="/support" onClick={() => setPanel(null)} className="flex items-center gap-2 rounded px-3 py-2 text-sm muted transition-colors hover:bg-[var(--elevated)]"><Headphones size={15} /> Support center</Link>
                {profile
                  ? <>
                    {logoutError && <p role="alert" className="px-3 py-2 text-xs text-[#f6465d]">{logoutError}</p>}
                    <button type="button" disabled={logoutBusy} onClick={handleLogout} className="flex w-full items-center gap-2 rounded px-3 py-2 text-sm muted transition-colors hover:bg-[var(--elevated)] disabled:opacity-60"><LogOut size={15} />{logoutBusy ? "Signing out..." : "Sign out"}</button>
                  </>
                  : authStatus === "demo"
                    ? <button type="button" onClick={() => { document.cookie = "tx_demo=; Path=/; Max-Age=0; SameSite=Lax"; router.replace("/login"); router.refresh(); }} className="flex w-full items-center gap-2 rounded px-3 py-2 text-sm muted transition-colors hover:bg-[var(--elevated)]"><LogOut size={15} />Exit demo mode</button>
                  : <Link href="/login" onClick={() => setPanel(null)} className="flex items-center gap-2 rounded px-3 py-2 text-sm accent"><User size={15} />Sign in</Link>}
              </div>}
            </div>
          </div>
        </header>
        {mobileSearchOpen && <div className="panel animate-rise fixed inset-x-0 top-16 z-30 p-3 md:hidden">
          <form onSubmit={(event) => { event.preventDefault(); if (search.trim()) router.push(`/markets?search=${encodeURIComponent(search.trim())}`); setMobileSearchOpen(false); }}>
            <label className="flex h-10 items-center gap-2 rounded border border-[var(--border)] bg-[var(--background)] px-3 muted focus-within:border-[var(--accent)]">
              <Search size={15} /><span className="sr-only">Search demo assets</span>
              <input value={search} onChange={(event) => setSearch(event.target.value)} className="w-full bg-transparent text-sm text-[var(--foreground)] outline-none" placeholder="Search markets, assets..." />
            </label>
          </form>
          {search.trim() && <div className="mt-2 overflow-hidden rounded border border-[var(--border)]">
            {searchResults.length ? searchResults.map((asset) => <Link key={asset.symbol} href={`/trade?symbol=${asset.symbol}`} onClick={() => { setSearch(""); setMobileSearchOpen(false); }} className="flex items-center justify-between px-3 py-2.5 text-sm hover:bg-[var(--elevated)]"><span className="font-semibold">{asset.symbol}<span className="ml-1 text-xs font-normal muted">/USDT · {asset.name}</span></span><span className={`text-xs ${asset.change >= 0 ? "positive" : "negative"}`}>{asset.change >= 0 ? "+" : ""}{asset.change}%</span></Link>)
              : <p className="px-3 py-3 text-xs muted">No matching demo assets.</p>}
          </div>}
        </div>}
        <main key={pathname} className="animate-rise min-h-screen pt-16 pb-20 lg:pb-0">{children}</main>
      </div>
      <MobileBottomNav />
    </div>
  );
}

function MobileBottomNav() {
  const pathname = usePathname();
  const items = [
    { label: "Home", href: "/dashboard", icon: LayoutDashboard },
    { label: "Markets", href: "/markets", icon: LineChart },
    { label: "Trade", href: "/trade", icon: TrendingUp },
    { label: "Wallet", href: "/dashboard/wallet", icon: WalletCards },
  ];
  return (
    <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-30 grid h-[68px] grid-cols-4 border-t border-[var(--border)] bg-[var(--surface)] px-2 lg:hidden">
      {items.map(({ label, href, icon: Icon }) => {
        const active = pathname === href;
        return <Link key={href} href={href} className={`flex flex-col items-center justify-center gap-1 text-[10px] font-medium ${active ? "accent" : "muted"}`}><Icon size={19} /><span>{label}</span></Link>;
      })}
    </nav>
  );
}
