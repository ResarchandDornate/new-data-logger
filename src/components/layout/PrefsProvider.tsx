"use client";

import { useEffect } from "react";
import { startPrefs } from "@/lib/preferences";

/** Keeps the theme ("System") and display size ("Auto") in sync after the boot script. */
export function PrefsProvider() {
  useEffect(() => startPrefs(), []);
  return null;
}
