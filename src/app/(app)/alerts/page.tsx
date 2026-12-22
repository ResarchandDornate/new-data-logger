"use client";

import { useEffect } from "react";
import { PageHeader } from "@/components/ui/primitives";
import { AlertsView } from "@/components/alerts/AlertsView";
import { useLive } from "@/lib/realtime/store";

export default function AlertsPage() {
  const ack = useLive((s) => s.ackAlerts);
  useEffect(() => ack(), [ack]);
  return (
    <div>
      <PageHeader title="Alerts List" />
      <AlertsView defaultDays={1} />
    </div>
  );
}
