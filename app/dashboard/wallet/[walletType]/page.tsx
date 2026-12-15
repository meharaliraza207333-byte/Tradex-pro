import WalletDetails from "@/components/wallet/WalletDetails";

export const instant = false;

const types = ["FUNDING", "TRADING", "INVESTMENT", "EARNINGS", "COMMISSION"];

export default async function WalletDetailPage({ params }: PageProps<"/dashboard/wallet/[walletType]">) {
  const { walletType } = await params;
  if (!types.includes(walletType.toUpperCase())) return <main className="p-6 text-sm muted">Unknown wallet type.</main>;
  return <WalletDetails walletType={walletType.toUpperCase()} />;
}
