"use client";

import { create } from "zustand";
import { api, ApiError, type Envelope } from "./api";
import { API_BASE } from "./env";
import { setAuthExpiredHandler, tokens } from "./auth-tokens";
import type { SessionUser } from "./types";

interface AuthState {
  user: SessionUser | null;
  status: "loading" | "authenticated" | "anonymous";
}

export const useAuth = create<AuthState>(() => ({ user: null, status: "loading" }));

export const useIsStaff = () => useAuth((s) => !!s.user?.is_staff);

/** Restore the session on page load: GET auth/me/. */
export async function loadSession() {
  if (!tokens.access) {
    useAuth.setState({ user: null, status: "anonymous" });
    return;
  }
  try {
    const env = await api<Envelope<SessionUser>>("/auth/me/");
    useAuth.setState({ user: env.data, status: "authenticated" });
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      tokens.clear();
      useAuth.setState({ user: null, status: "anonymous" });
    } else {
      // network trouble: keep the tokens and let the shell show an error state
      useAuth.setState({ status: "anonymous" });
      throw e;
    }
  }
}

export type SignInResult = { ok: true } | { ok: false; needsOtp: true; message: string } | { ok: false; needsOtp?: false; message: string };

async function authPost(path: string, body: unknown) {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    return { status: 0, body: { message: "Cannot reach the Hopewind server" } as Record<string, unknown> };
  }
  return { status: res.status, body: ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown> };
}

function storeTokens(body: Record<string, unknown>) {
  const data = body.data as { user: SessionUser; tokens: { access: string; refresh: string } } | undefined;
  if (!data?.tokens) return false;
  tokens.set(data.tokens.access, data.tokens.refresh);
  return true;
}

function msg(body: Record<string, unknown>, fallback: string) {
  if (typeof body.message === "string") return body.message;
  if (typeof body.detail === "string") return body.detail;
  const first = Object.values(body).find((v) => Array.isArray(v)) as string[] | undefined;
  return first?.[0] ?? fallback;
}

export async function signIn(email: string, password: string): Promise<SignInResult> {
  const { status, body } = await authPost("/auth/signin/", { email, password });
  if (status === 200 && storeTokens(body)) {
    await loadSession();
    return { ok: true };
  }
  const data = body.data as { is_verified?: boolean } | undefined;
  if (status === 403 && (data?.is_verified === false || body.is_verified === false)) {
    return { ok: false, needsOtp: true, message: msg(body, "Verify your email to continue") };
  }
  return { ok: false, message: msg(body, status === 401 ? "Invalid email or password" : "Sign-in failed") };
}

export async function verifyOtp(email: string, otp: string): Promise<SignInResult> {
  const { status, body } = await authPost("/auth/verify-otp/", { email, otp });
  if (status === 200 && storeTokens(body)) {
    await loadSession();
    return { ok: true };
  }
  return { ok: false, message: msg(body, "Invalid or expired code") };
}

export async function sendOtp(email: string) {
  const { status, body } = await authPost("/auth/send-otp/", { email });
  return { ok: status < 400, message: msg(body, status < 400 ? "A new code was sent" : "Could not send a code") };
}

export async function requestPasswordReset(email: string) {
  const { status, body } = await authPost("/auth/reset-password/", { email });
  return { ok: status < 400, message: msg(body, status < 400 ? "Check your inbox for a reset link" : "Could not send the reset link") };
}

export function signOut(reason?: "expired") {
  tokens.clear();
  useAuth.setState({ user: null, status: "anonymous" });
  if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.replace(`/login?next=${next}${reason ? `&reason=${reason}` : ""}`);
  }
}

setAuthExpiredHandler(() => signOut("expired"));
