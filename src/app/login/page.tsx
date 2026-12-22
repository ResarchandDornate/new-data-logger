"use client";

import { Suspense, useEffect, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import clsx from "clsx";
import { requestPasswordReset, sendOtp, signIn, verifyOtp } from "@/lib/auth";
import { tokens } from "@/lib/auth-tokens";
import { inputClass } from "@/components/ui/primitives";

export default function LoginPage() {
  return (
    <Suspense>
      <Login />
    </Suspense>
  );
}

type Step = "signin" | "otp" | "reset";

function Login() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") || "/dashboard";
  const [step, setStep] = useState<Step>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(params.get("reason") === "expired" ? "Your session expired. Please sign in again." : null);
  const [info, setInfo] = useState<string | null>(null);

  // already signed in on this browser
  useEffect(() => {
    if (tokens.access) router.replace(next);
  }, [router, next]);

  const go = () => router.replace(next.startsWith("/") ? next : "/dashboard");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      if (step === "signin") {
        const r = await signIn(email.trim(), password);
        if (r.ok) return go();
        if (r.needsOtp) {
          setStep("otp");
          setInfo(`We sent a verification code to ${email}.`);
        } else setError(r.message);
      } else if (step === "otp") {
        const r = await verifyOtp(email.trim(), otp.trim());
        if (r.ok) return go();
        setError(r.message);
      } else {
        const r = await requestPasswordReset(email.trim());
        if (r.ok) setInfo(r.message);
        else setError(r.message);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-viewport bg-canvas lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden overflow-hidden bg-[#1d2330] lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_20%_10%,rgba(242,96,63,.45),transparent_55%),radial-gradient(ellipse_at_90%_90%,rgba(242,96,63,.18),transparent_50%)]" />
        <div className="relative flex h-full flex-col justify-between p-12 text-white">
          <Image src="/ornate-logo.png" alt="Ornate Solar" width={170} height={62} className="h-12 w-auto self-start rounded-md bg-surface px-3 py-2" priority />
          <div>
            <h1 className="max-w-md text-[34px] font-semibold leading-tight tracking-[-0.02em]">Every datalogger and inverter, live in one place.</h1>
            <p className="mt-4 max-w-md text-[15px] text-white/70">Fleet power and energy, plant-level rollups, inverter control and firmware updates for the Hopewind monitoring network.</p>
          </div>
          <p className="text-[12px] text-white/50">© {new Date().getFullYear()} Ornate Solar</p>
        </div>
      </div>

      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-[380px]">
          <Image src="/ornate-logo.png" alt="Ornate Solar" width={150} height={55} className="mb-8 h-11 w-auto lg:hidden" priority />
          <h2 className="text-[22px] font-semibold tracking-[-0.01em]">{step === "signin" ? "Sign in" : step === "otp" ? "Verify your email" : "Reset password"}</h2>
          <p className="mt-1 text-muted">
            {step === "signin" ? "Use your Hopewind monitoring account." : step === "otp" ? "Enter the 6-digit code from your inbox." : "We'll email you a link to set a new password."}
          </p>

          {error && <div className="mt-5 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-700" role="alert">{error}</div>}
          {info && <div className="mt-5 rounded-md border border-green-200 bg-green-50 px-3 py-2 text-[12.5px] text-green-800">{info}</div>}

          <div className="mt-6 space-y-4">
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium">Email</span>
              <input
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={step === "otp"}
                className={clsx(inputClass, "h-10")}
                autoFocus
              />
            </label>

            {step === "signin" && (
              <label className="block">
                <span className="mb-1 flex items-center justify-between text-[12px] font-medium">
                  Password
                  <button type="button" onClick={() => { setStep("reset"); setError(null); setInfo(null); }} className="font-medium text-brand-600 hover:underline">
                    Forgot password?
                  </button>
                </span>
                <span className="relative block">
                  <input
                    type={show ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={clsx(inputClass, "h-10 pr-10")}
                  />
                  <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-faint hover:text-ink" aria-label={show ? "Hide password" : "Show password"}>
                    {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </span>
              </label>
            )}

            {step === "otp" && (
              <label className="block">
                <span className="mb-1 flex items-center justify-between text-[12px] font-medium">
                  Verification code
                  <button type="button" onClick={async () => { const r = await sendOtp(email); setInfo(r.ok ? r.message : null); setError(r.ok ? null : r.message); }} className="font-medium text-brand-600 hover:underline">
                    Resend code
                  </button>
                </span>
                <input inputMode="numeric" autoComplete="one-time-code" required value={otp} onChange={(e) => setOtp(e.target.value)} className={clsx(inputClass, "h-10 tracking-[0.4em]")} maxLength={8} autoFocus />
              </label>
            )}
          </div>

          <button type="submit" disabled={busy} className="mt-6 inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-brand-500 font-medium text-white transition hover:bg-brand-600 disabled:bg-brand-300">
            {busy && <LoaderCircle className="size-4 animate-spin" />}
            {step === "signin" ? "Sign in" : step === "otp" ? "Verify and continue" : "Send reset link"}
          </button>

          {step !== "signin" && (
            <button type="button" onClick={() => { setStep("signin"); setError(null); setInfo(null); }} className="mt-4 w-full text-center text-[12.5px] font-medium text-muted hover:text-ink">
              Back to sign in
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
