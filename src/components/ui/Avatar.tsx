import clsx from "clsx";
import { hashColor, initials } from "./colors";

const SIZES = { sm: "size-7 text-[10.5px]", md: "size-8 text-[11px]", lg: "size-10 text-[13px]" };

export function Avatar({ name, size = "sm", tone = "auto" }: { name: string; size?: keyof typeof SIZES; tone?: "auto" | "soft" | "brand" }) {
  const solid = tone === "auto" ? hashColor(name) : null;
  return (
    <span
      className={clsx(
        "inline-grid shrink-0 place-items-center rounded-full font-semibold",
        SIZES[size],
        tone === "soft" && "bg-[#eef0f6] text-ink",
        tone === "brand" && "bg-brand-500 text-white",
      )}
      style={solid ? { background: solid.bg, color: solid.fg } : undefined}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}
