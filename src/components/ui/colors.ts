export { initials } from "@/lib/format";

// Avatar palette: about half solid, half neutral, like the reference UI
const NEUTRAL = { bg: "var(--color-chip)", fg: "var(--color-ink)" }; // follows the theme
const AVATAR = [
  { bg: "#ff5a1f", fg: "#fff" },
  NEUTRAL,
  { bg: "#f59e0b", fg: "#fff" },
  NEUTRAL,
  { bg: "#0284c7", fg: "#fff" },
  { bg: "#db2777", fg: "#fff" },
  NEUTRAL,
  { bg: "#16a34a", fg: "#fff" },
];

export function hashColor(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return AVATAR[Math.abs(h) % AVATAR.length];
}

export type Tone = "blue" | "red" | "orange" | "green" | "pink" | "purple" | "gray" | "amber" | "brand" | "sky";

export const TONE_CLASS: Record<Tone, string> = {
  blue: "bg-blue-50 text-blue-700 border-blue-100",
  red: "bg-red-50 text-red-600 border-red-100",
  orange: "bg-orange-50 text-orange-600 border-orange-100",
  green: "bg-emerald-50 text-emerald-700 border-emerald-100",
  pink: "bg-pink-50 text-pink-600 border-pink-100",
  purple: "bg-violet-50 text-violet-700 border-violet-100",
  gray: "bg-chip text-ink border-line",
  amber: "bg-amber-50 text-amber-700 border-amber-100",
  brand: "bg-brand-50 text-brand-700 border-brand-100",
  sky: "bg-sky-50 text-sky-700 border-sky-100",
};

export const ROLE_TONE: Record<string, Tone> = { admin: "blue", manager: "pink", service: "green", viewer: "purple" };
export const ZONE_TONE: Record<string, Tone> = { north: "blue", south: "orange", east: "green", west: "red" };
export const ZONE_NAME: Record<string, string> = { north: "North Zone", south: "South Zone", east: "East Zone", west: "West Zone" };
export const ROLE_NAME: Record<string, string> = { admin: "Admin", manager: "Manager", service: "Service", viewer: "Viewer" };
