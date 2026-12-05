import { AppShell } from "@/components/shell";
import { AccountSync } from "@/components/account/account-sync";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell>
      {/* accounts and server plan: does nothing unless Supabase is configured */}
      <AccountSync />
      {children}
    </AppShell>
  );
}
