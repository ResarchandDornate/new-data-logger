"use client";

import { Suspense, useEffect, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Cloud, DatabaseBackup, Eye, EyeOff, KeyRound, LoaderCircle, Lock, Mail, Network, ShieldCheck, Waypoints } from "lucide-react";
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

/** From the Solar Datalogger datasheet ("Core capabilities"). */
const CAPABILITIES = [
  { icon: Network, title: "Multi-interface acquisition", text: "RS485, Ethernet and Wi-Fi, matched to the inverter", accent: "bg-[#f28c28]" },
  { icon: Cloud, title: "Flexible cloud backhaul", text: "Wi-Fi uplink with optional GSM/4G", accent: "bg-[#1f9d55]" },
  { icon: DatabaseBackup, title: "Local data buffering", text: "Designed to retain readings for up to 90 days", accent: "bg-[#f28c28]" },
  { icon: Waypoints, title: "Store-and-forward MQTT", text: "Pending data syncs when the link is restored", accent: "bg-[#1f9d55]" },
];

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
    <div className="grid min-h-viewport bg-canvas lg:grid-cols-[minmax(0,1.15fr)_minmax(440px,1fr)]">
      {/* ------------------------------------------------ product panel */}
      <aside className="relative hidden overflow-hidden bg-[#152230] text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_85%_20%,rgba(242,140,40,.22),transparent_55%),radial-gradient(ellipse_at_10%_95%,rgba(31,157,85,.14),transparent_50%)]" />
        <div className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(rgba(255,255,255,.6)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.6)_1px,transparent_1px)] [background-size:44px_44px]" />

        <header className="relative flex items-center justify-between px-12 pt-10 [@media(max-height:820px)]:pt-6">
          <span className="rounded-lg bg-white px-3 py-2 shadow-sm">
            <Image src="/ornate-logo.png" alt="Ornate Solar" width={150} height={55} className="h-9 w-auto" priority />
          </span>
          <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-white/55">Remote Monitoring System</span>
        </header>

        {/* compacts on short laptop screens (e.g. 1366×768) so nothing is cut off */}
        <div className="relative flex flex-1 flex-col justify-center gap-7 px-12 py-8 [@media(max-height:820px)]:gap-4 [@media(max-height:820px)]:py-4">
          <div>
            <span className="mb-4 block h-1 w-14 rounded-full bg-[#f28c28] [@media(max-height:820px)]:mb-3" />
            <h1 className="max-w-xl text-[34px] font-semibold leading-[1.15] tracking-[-0.02em] [@media(max-height:820px)]:text-[28px]">Solar Datalogger</h1>
            <p className="mt-1.5 text-[12px] font-semibold uppercase tracking-[0.14em] text-[#f6a04d]">Flexible inverter connectivity · Remote monitoring</p>
            <p className="mt-3 max-w-xl text-[14.5px] leading-relaxed text-white/70 [@media(max-height:820px)]:hidden">
              A compact gateway that collects inverter operating data, buffers readings locally and forwards them to this portal in real time.
            </p>
          </div>

          {/* frame colour matches the studio backdrop of the photo, so object-contain shows the whole device without visible edges */}
          <figure className="relative max-w-[640px] overflow-hidden rounded-2xl bg-gradient-to-br from-[#f2f5fa] to-[#eceef5] shadow-[0_30px_60px_-20px_rgba(0,0,0,.55)] ring-1 ring-white/10">
            <div className="relative h-[clamp(170px,36vh,360px)] [@media(max-height:820px)]:h-[clamp(150px,30vh,260px)]">
              <Image
                src="/login/datalogger.webp"
                alt="Ornate Solar datalogger with Ethernet, USB-C and RS485 (A/B/G) terminals"
                fill
                sizes="(min-width: 1024px) 640px, 100vw"
                className="object-contain [mask-image:linear-gradient(90deg,transparent,black_14%,black_86%,transparent)]"
                priority
              />
            </div>
            <figcaption className="absolute left-4 top-4 inline-flex items-center gap-2 rounded-full bg-[#152230]/85 px-3 py-1 text-[11px] font-medium text-white backdrop-blur">
              <span className="size-1.5 rounded-full bg-green-400" />
              RS485 · Ethernet · Wi-Fi → MQTT cloud
            </figcaption>
          </figure>

          <ul className="grid max-w-[640px] grid-cols-2 gap-3">
            {CAPABILITIES.map((c) => (
              <li key={c.title} className="flex gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 [@media(max-height:820px)]:py-2.5">
                <span className={clsx("mt-0.5 w-1 shrink-0 self-stretch rounded-full", c.accent)} />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[13px] font-semibold">
                    <c.icon className="size-3.5 text-white/60" />
                    {c.title}
                  </div>
                  <p className="mt-0.5 text-[12px] leading-snug text-white/60">{c.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <footer className="relative flex items-center justify-between gap-4 border-t border-white/10 px-12 py-5 text-[11.5px] text-white/45">
          <span>RS485 (Modbus RTU) · Ethernet (Modbus TCP) · Wi-Fi · MQTT cloud uplink</span>
          <span className="shrink-0">© {new Date().getFullYear()} Ornate Solar</span>
        </footer>
      </aside>

      {/* ------------------------------------------------ sign-in */}
      <main className="flex flex-col px-6 py-8 sm:px-10">
        <div className="flex flex-1 items-center justify-center">
          <form onSubmit={submit} className="w-full max-w-[400px]">
            {/* compact product banner on small screens */}
            <div className="mb-8 lg:hidden">
              <Image src="/ornate-logo.png" alt="Ornate Solar" width={150} height={55} className="h-10 w-auto" priority />
              <div className="relative mt-5 h-40 overflow-hidden rounded-xl bg-gradient-to-br from-[#f2f5fa] to-[#eceef5] ring-1 ring-line">
                <Image src="/login/datalogger.webp" alt="Ornate Solar datalogger" fill sizes="400px" className="object-contain [mask-image:linear-gradient(90deg,transparent,black_14%,black_86%,transparent)]" priority />
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-brand-700">
              {step === "signin" ? <Lock className="size-3" /> : step === "otp" ? <ShieldCheck className="size-3" /> : <KeyRound className="size-3" />}
              Monitoring portal
            </span>
            <h2 className="mt-4 text-[26px] font-semibold tracking-[-0.02em]">{heading}</h2>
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
        <footer className="pt-6 text-center text-[11.5px] text-faint lg:hidden">© {new Date().getFullYear()} Ornate Solar · Remote Monitoring System</footer>
      </main>
    </div>
  );
}
