import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getWalletTotals } from "@/actions/wallets";
import { AppShell } from "@/components/layout/app-shell";
import { connectDB } from "@/lib/mongodb";
import { ensureUserDefaults } from "@/lib/seed-defaults";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }

  await connectDB();
  await ensureUserDefaults(session.user.id);
  const { totalAvailable } = await getWalletTotals();

  return (
    <AppShell totalAvailable={totalAvailable} userName={session.user.name}>
      {children}
    </AppShell>
  );
}
