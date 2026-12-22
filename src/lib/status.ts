import type { DeviceStatus } from "./types";

export const STATUS: Record<DeviceStatus, { label: string; dot: string; pill: string; hint: string }> = {
  live: { label: "Live", dot: "bg-green-500", pill: "border-green-200 bg-green-50 text-green-700", hint: "Data is arriving and the clock is synced" },
  recovering: { label: "Recovering", dot: "bg-blue-500", pill: "border-blue-200 bg-blue-50 text-blue-700", hint: "Replaying buffered offline data" },
  unsynced: { label: "Unsynced", dot: "bg-amber-400", pill: "border-amber-200 bg-amber-50 text-amber-700", hint: "Talking, but the device clock is wrong" },
  stale: { label: "Stale", dot: "bg-amber-500", pill: "border-amber-200 bg-amber-50 text-amber-800", hint: "Connected to MQTT but not sending data" },
  offline: { label: "Offline", dot: "bg-[#ff4d1f]", pill: "border-red-200 bg-red-50 text-red-600", hint: "Nothing received, or the broker reported a disconnect" },
};

export const STATUS_ORDER: DeviceStatus[] = ["live", "recovering", "unsynced", "stale", "offline"];

export const statusOf = (s: string | null | undefined): DeviceStatus => (s && s in STATUS ? (s as DeviceStatus) : "offline");
export const isOnlineStatus = (s: DeviceStatus) => s === "live" || s === "recovering" || s === "unsynced";
