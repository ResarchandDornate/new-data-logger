import { AppShell } from "@/components/layout/AppShell";
import { AuthGate } from "@/components/layout/AuthGate";
import { RealtimeProvider } from "@/lib/realtime/RealtimeProvider";
import { Toaster } from "@/components/ui/Toaster";
import { HealthNotifier } from "@/components/layout/HealthNotifier";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate>
      <RealtimeProvider>
        <AppShell>{children}</AppShell>
        <Toaster />
        <HealthNotifier />
      </RealtimeProvider>
    </AuthGate>
  );
}
