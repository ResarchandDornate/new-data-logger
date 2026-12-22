import type { LucideIcon } from "lucide-react";

/** Rounded hexagon icon badge used on stat cards. */
export function IconTile({ icon: Icon, color, size = 34 }: { icon: LucideIcon; color: string; size?: number }) {
  return (
    <span className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }} aria-hidden>
      <svg viewBox="0 0 40 40" className="absolute inset-0 size-full">
        <path d="M20 3.5 L34.5 11.75 V28.25 L20 36.5 L5.5 28.25 V11.75 Z" fill={color} stroke={color} strokeWidth="5" strokeLinejoin="round" />
      </svg>
      <Icon className="relative text-white" style={{ width: size * 0.46, height: size * 0.46 }} strokeWidth={2.4} />
    </span>
  );
}

export const TILE = {
  pink: "#ec4899",
  green: "#16a34a",
  red: "#e11d48",
  sky: "#38bdf8",
  purple: "#7c3aed",
  orange: "#f97316",
  blue: "#1d6fe0",
  yellow: "#eab308",
  brand: "#f2603f",
  teal: "#0d9488",
};
