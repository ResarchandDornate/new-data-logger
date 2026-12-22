"use client";

import { Suspense, useEffect, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Cloud, DatabaseBackup, Eye, EyeOff, LoaderCircle, Lock, Mail, Network, ShieldCheck, Waypoints } from "lucide-react";
import clsx from "clsx";
import { requestPasswordReset, sendOtp, signIn, verifyOtp } from "@/lib/auth";
import { tokens } from "@/lib/auth-tokens";
import { useLightOnly } from "@/lib/preferences";
import { inputClass } from "@/components/ui/primitives";

export default function LoginPage() {
  return (
    <Suspense>
      <Login />
    </Suspense>
  );
}

type Step = "signin" | "otp" | "reset";

/** From the Solar Datalogger datasheet ("Core capabilities"). */
const CAPABILITIES = [
  { icon: Network, title: "Multi-interface acquisition", text: "RS485, Ethernet and Wi-Fi, matched to the inverter", accent: "bg-[#f28c28]" },
  { icon: Cloud, title: "Flexible cloud backhaul", text: "Wi-Fi uplink with optional GSM/4G", accent: "bg-[#1f9d55]" },
  { icon: DatabaseBackup, title: "Local data buffering", text: "Designed to retain readings for up to 90 days", accent: "bg-[#f28c28]" },
  { icon: Waypoints, title: "Store-and-forward MQTT", text: "Pending data syncs when the link is restored", accent: "bg-[#1f9d55]" },
];

function Login() {
  useLightOnly(); // the sign-in page is always light, whatever the saved theme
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
  const toStep = (s: Step) => {
    setStep(s);
    setError(null);
    setInfo(null);
  };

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

  const heading = { signin: "Welcome back", otp: "Verify your email", reset: "Reset your password" }[step];
  const sub = {
    signin: "Sign in to the Ornate Solar monitoring portal.",
    otp: "Enter the 6-digit code we emailed you.",
    reset: "Enter your account email and we'll send you a reset link.",
  }[step];

  return (
    <div className="relative flex min-h-viewport flex-col overflow-hidden bg-[#f6f7fa] text-ink">
      {/* one light background for the whole page: soft brand tints + faint grid */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_15%_10%,rgba(242,140,40,.10),transparent_50%),radial-gradient(ellipse_at_90%_90%,rgba(31,157,85,.08),transparent_50%)]" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.35] [background-image:linear-gradient(rgba(20,34,48,.05)_1px,transparent_1px),linear-gradient(90deg,rgba(20,34,48,.05)_1px,transparent_1px)] [background-size:44px_44px]" />

      <header className="relative mx-auto flex w-full max-w-[1120px] items-center justify-between px-6 pt-7 sm:px-10">
        <Image src="/ornate-logo.png" alt="Ornate Solar" width={150} height={55} className="h-9 w-auto lg:invisible" priority />
        <span className="hidden text-[11px] font-medium uppercase tracking-[0.18em] text-faint sm:block">Remote Monitoring System</span>
      </header>

      <main className="relative flex flex-1 items-center px-6 py-8 sm:px-10">
        <div className="mx-auto grid w-full max-w-[1120px] items-center gap-10 lg:grid-cols-[minmax(0,1fr)_420px] xl:gap-14">
          {/* ------------------------------------------------ product */}
          <section className="hidden lg:block">
            <Image src="/ornate-logo.png" alt="Ornate Solar" width={150} height={55} className="mb-4 h-11 w-auto [@media(max-height:820px)]:mb-3 [@media(max-height:820px)]:h-9" priority />
            <span className="mb-3 block h-1 w-12 rounded-full bg-[#f28c28]" />
            <h1 className="text-[32px] font-semibold leading-[1.15] tracking-[-0.02em] [@media(max-height:820px)]:text-[27px]">Solar Datalogger</h1>
            <p className="mt-1.5 text-[12px] font-semibold uppercase tracking-[0.14em] text-[#e07a17]">Flexible inverter connectivity · Remote monitoring</p>

            {/* frame colour matches the studio backdrop of the photo, so the whole device shows without visible edges */}
            <figure className="relative mt-5 overflow-hidden rounded-2xl bg-gradient-to-br from-[#f2f5fa] to-[#eceef5] shadow-[0_20px_45px_-25px_rgba(20,34,48,.45)] ring-1 ring-black/5">
              <div className="relative h-[clamp(170px,34vh,340px)] [@media(max-height:820px)]:h-[clamp(150px,28vh,240px)]">
                <Image
                  src="/login/datalogger.webp"
                  alt="Ornate Solar datalogger with Ethernet, USB-C and RS485 (A/B/G) terminals"
                  fill
                  sizes="(min-width: 1024px) 640px, 100vw"
                  className="object-contain [mask-image:linear-gradient(90deg,transparent,black_14%,black_86%,transparent)]"
                  priority
                />
              </div>
              <figcaption className="absolute left-4 top-4 inline-flex items-center gap-2 rounded-full bg-white/90 px-3 py-1 text-[11px] font-medium text-ink shadow-sm ring-1 ring-black/5 backdrop-blur">
                <span className="size-1.5 rounded-full bg-green-500" />
                RS485 · Ethernet · Wi-Fi → MQTT cloud
              </figcaption>
            </figure>

            <ul className="mt-4 grid grid-cols-2 gap-3">
              {CAPABILITIES.map((c) => (
                <li key={c.title} className="flex gap-3 rounded-xl border border-black/[0.06] bg-white/80 px-4 py-3 shadow-sm [@media(max-height:820px)]:py-2.5">
                  <span className={clsx("mt-0.5 w-1 shrink-0 self-stretch rounded-full", c.accent)} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[13px] font-semibold">
                      <c.icon className="size-3.5 text-faint" />
                      {c.title}
                    </div>
                    <p className="mt-0.5 text-[12px] leading-snug text-muted">{c.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* ------------------------------------------------ sign-in */}
          <form onSubmit={submit} className="mx-auto w-full max-w-[420px] rounded-2xl border border-black/[0.06] bg-white p-7 shadow-[0_24px_50px_-28px_rgba(20,34,48,.35)] sm:p-8">
            {/* compact product banner on small screens */}
            <div className="mb-7 lg:hidden">
              <div className="relative h-40 overflow-hidden rounded-xl bg-gradient-to-br from-[#f2f5fa] to-[#eceef5] ring-1 ring-line">
                <Image src="/login/datalogger.webp" alt="Ornate Solar datalogger" fill sizes="400px" className="object-contain [mask-image:linear-gradient(90deg,transparent,black_14%,black_86%,transparent)]" priority />
              </div>
            </div>

            <h2 className="text-[26px] font-semibold tracking-[-0.02em]">{heading}</h2>
            <p className="mt-1 text-[13.5px] text-muted">{sub}</p>

            {error && (
              <div className="mt-6 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12.5px] text-red-700" role="alert">
                {error}
              </div>
            )}
            {info && <div className="mt-6 rounded-lg border border-green-200 bg-green-50 px-3.5 py-2.5 text-[12.5px] text-green-800">{info}</div>}

            <div className="mt-7 space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-[12.5px] font-medium">Email address</span>
                <span className="relative block">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
                  <input
                    type="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={step === "otp"}
                    placeholder="name@company.com"
                    className={clsx(inputClass, "h-11 pl-10 text-[13.5px]")}
                    autoFocus
                  />
                </span>
              </label>

              {step === "signin" && (
                <label className="block">
                  <span className="mb-1.5 flex items-center justify-between text-[12.5px] font-medium">
                    Password
                    <button type="button" onClick={() => toStep("reset")} className="font-medium text-brand-600 hover:underline">
                      Forgot password?
                    </button>
                  </span>
                  <span className="relative block">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
                    <input
                      type={show ? "text" : "password"}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Your password"
                      className={clsx(inputClass, "h-11 pl-10 pr-10 text-[13.5px]")}
                    />
                    <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-faint hover:text-ink" aria-label={show ? "Hide password" : "Show password"}>
                      {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </span>
                </label>
              )}

              {step === "otp" && (
                <label className="block">
                  <span className="mb-1.5 flex items-center justify-between text-[12.5px] font-medium">
                    Verification code
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await sendOtp(email);
                        setInfo(r.ok ? r.message : null);
                        setError(r.ok ? null : r.message);
                      }}
                      className="font-medium text-brand-600 hover:underline"
                    >
                      Resend code
                    </button>
                  </span>
                  <input
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    className={clsx(inputClass, "h-11 text-center text-[18px] tracking-[0.5em]")}
                    maxLength={8}
                    autoFocus
                  />
                </label>
              )}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="group mt-7 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-500 text-[14px] font-semibold text-white shadow-[0_8px_20px_-8px_rgba(242,96,63,.7)] transition hover:bg-brand-600 disabled:bg-brand-300 disabled:shadow-none"
            >
              {busy ? <LoaderCircle className="size-4 animate-spin" /> : null}
              {step === "signin" ? "Sign in" : step === "otp" ? "Verify and continue" : "Send reset link"}
              {!busy && <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />}
            </button>

            {step !== "signin" && (
              <button type="button" onClick={() => toStep("signin")} className="mt-4 w-full text-center text-[12.5px] font-medium text-muted hover:text-ink">
                Back to sign in
              </button>
            )}

            <div className="mt-8 flex items-start gap-2.5 rounded-lg border border-line bg-surface px-3.5 py-3 text-[12px] text-muted">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-green-600" />
              <span>Authorised accounts only. Need access? Contact your Ornate Solar administrator.</span>
            </div>
          </form>
        </div>
      </main>

      <footer className="relative mx-auto flex w-full max-w-[1120px] flex-wrap items-center justify-between gap-2 px-6 pb-6 text-[11.5px] text-faint sm:px-10">
        <span className="hidden lg:inline">RS485 (Modbus RTU) · Ethernet (Modbus TCP) · Wi-Fi · MQTT cloud uplink</span>
        <span>© {new Date().getFullYear()} Ornate Solar · Remote Monitoring System</span>
      </footer>
    </div>
  );
}
