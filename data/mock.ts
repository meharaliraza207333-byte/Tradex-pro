export type MarketAsset = {
  symbol: string;
  name: string;
  price: string;
  change: number;
  high: string;
  low: string;
  volume: string;
};

export const demoMarkets: MarketAsset[] = [
  { symbol: "BTC", name: "Bitcoin", price: "$67,842.18", change: 2.14, high: "$68,920.40", low: "$65,880.12", volume: "$42.8B" },
  { symbol: "ETH", name: "Ethereum", price: "$3,486.72", change: 1.68, high: "$3,512.30", low: "$3,398.44", volume: "$18.2B" },
  { symbol: "SOL", name: "Solana", price: "$152.34", change: -0.82, high: "$155.80", low: "$149.21", volume: "$3.9B" },
  { symbol: "XRP", name: "Ripple", price: "$0.5284", change: 3.26, high: "$0.5341", low: "$0.5088", volume: "$1.2B" },
  { symbol: "BNB", name: "BNB", price: "$592.16", change: -1.12, high: "$601.44", low: "$586.20", volume: "$1.8B" },
  { symbol: "ADA", name: "Cardano", price: "$0.4512", change: 0.74, high: "$0.4588", low: "$0.4420", volume: "$486M" },
];

export const transactions = [
  { id: "TX-48291", type: "Deposit", asset: "USDT", amount: "+$2,500.00", status: "Completed", date: "Dec 14, 10:32" },
  { id: "TX-48274", type: "Trade", asset: "BTC", amount: "-$850.00", status: "Completed", date: "Dec 14, 09:18" },
  { id: "TX-48120", type: "Commission", asset: "USDT", amount: "+$124.50", status: "Completed", date: "Dec 13, 16:45" },
  { id: "TX-48082", type: "Withdrawal", asset: "USDT", amount: "-$600.00", status: "Processing", date: "Dec 13, 14:06" },
];

export const demoWallets = [
  { name: "Funding", available: "$18,420.00", locked: "$0.00", total: "$18,420.00" },
  { name: "Trading", available: "$6,250.40", locked: "$600.00", total: "$6,850.40" },
  { name: "Investment", available: "$8,300.00", locked: "$4,000.00", total: "$12,300.00" },
  { name: "Earnings", available: "$2,184.20", locked: "$0.00", total: "$2,184.20" },
  { name: "Commission", available: "$684.16", locked: "$0.00", total: "$684.16" },
];

export const demoInvestmentPlans = [
  { name: "Starter", rate: "0.80%", duration: "30 days", claim: "Daily", min: 100, max: 1_000 },
  { name: "Growth", rate: "1.20%", duration: "45 days", claim: "Daily", min: 1_000, max: 5_000 },
  { name: "Premium", rate: "1.65%", duration: "60 days", claim: "Every 12h", min: 5_000, max: 25_000 },
];

export const demoMarketStats = [
  { label: "24h market volume", value: "$68.42B", change: "+8.24%", positive: true },
  { label: "BTC dominance", value: "52.8%", change: "+0.32%", positive: true },
  { label: "Fear & Greed", value: "68 · Greed", change: "Updated today", positive: false },
];
