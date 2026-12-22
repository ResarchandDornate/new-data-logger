"use client";

import { useParams } from "next/navigation";
import { AlertsView } from "@/components/alerts/AlertsView";

export default function UnitAlertsPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <div>
      <h2 className="mb-3 text-[15px] font-semibold">Alerts</h2>
      <AlertsView unitId={id} defaultDays={30} />
    </div>
  );
}
