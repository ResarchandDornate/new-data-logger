"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { DEFAULT_THEME, SCALE_KEY, THEME_KEY } from "./prefs-boot";

export type ThemePref = "light" | "dark" | "system";
export type ScalePref = "auto" | "100" | "90" | "80" | "67";

interface Prefs {
  theme: ThemePref;
  scale: string; // "auto" or a percentage (from the picker or ?scale=)
  resolvedTheme: "light" | "dark";
  effectiveScale: number;
  /** set while a light-only page (sign-in) is mounted */
  lightOnly: boolean;
}

const TV_UA = /smart-?tv|tizen|web0s|webos|netcast|hbbtv|bravia|googletv|android tv|aftb|aftt|aftm|crkey/i;

export function autoScale(width = window.innerWidth, ua = navigator.userAgent) {
  if (TV_UA.test(ua)) return 67;
  if (width >= 1920) return 80;
  if (width >= 1680) return 85;
  if (width >= 1440) return 90;
  return 100;
}

const darkQuery = () => window.matchMedia("(prefers-color-scheme: dark)");

export const usePrefs = create<Prefs>(() => ({ theme: DEFAULT_THEME, scale: "auto", resolvedTheme: "light", effectiveScale: 100, lightOnly: false }));

function apply() {
  const { theme, scale, lightOnly } = usePrefs.getState();
  const resolvedTheme = lightOnly ? "light" : theme === "system" ? (darkQuery().matches ? "dark" : "light") : theme;
  const effectiveScale = scale === "auto" ? autoScale() : Number(scale) || 100;
  const root = document.documentElement;
  root.dataset.theme = resolvedTheme;
  root.style.zoom = effectiveScale === 100 ? "" : String(effectiveScale / 100);
  // lets full-height layouts compensate (see h-viewport in globals.css)
  if (effectiveScale === 100) root.style.removeProperty("--zoom");
  else root.style.setProperty("--zoom", String(effectiveScale / 100));
  usePrefs.setState({ resolvedTheme, effectiveScale });
}

let started = false;
/** Read saved preferences and keep "System" theme and "Auto" size live. Call once. */
export function startPrefs() {
  if (started || typeof window === "undefined") return;
  started = true;
  const theme = (localStorage.getItem(THEME_KEY) as ThemePref) || DEFAULT_THEME;
  const scale = localStorage.getItem(SCALE_KEY) || "auto";
  usePrefs.setState({ theme, scale });
  apply();
  darkQuery().addEventListener("change", () => usePrefs.getState().theme === "system" && apply());
  let raf = 0;
  window.addEventListener("resize", () => {
    if (usePrefs.getState().scale !== "auto") return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(apply);
  });
}

export function setThemePref(theme: ThemePref) {
  localStorage.setItem(THEME_KEY, theme);
  usePrefs.setState({ theme });
  apply();
}

/** Keep the page in the light theme while mounted (sign-in); the saved theme returns afterwards. */
export function useLightOnly() {
  useEffect(() => {
    usePrefs.setState({ lightOnly: true });
    apply();
    return () => {
      usePrefs.setState({ lightOnly: false });
      apply();
    };
  }, []);
}

export function setScalePref(scale: string) {
  localStorage.setItem(SCALE_KEY, scale);
  usePrefs.setState({ scale });
  apply();
}
