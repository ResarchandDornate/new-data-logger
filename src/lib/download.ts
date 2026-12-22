"use client";

import { API_BASE } from "./env";
import { authExpired, refreshTokens, tokens } from "./auth-tokens";

/** Download a protected binary (OTA images need the Bearer header, so a plain <a href> won't work). */
export async function downloadAuthed(path: string, filename: string) {
  const get = () => fetch(API_BASE + path, { headers: { Authorization: `Bearer ${tokens.access ?? ""}` } });
  let res = await get();
  if (res.status === 401 && (await refreshTokens())) res = await get();
  if (res.status === 401) authExpired();
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
