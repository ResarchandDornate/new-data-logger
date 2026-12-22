"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { loadSession, useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/primitives";

/** Restores the session (GET auth/me/) before rendering the app; sends anonymous users to /login. */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const status = useAuth((s) => s.status);
  const router = useRouter();
  const [netError, setNetError] = useState<string | null>(null);

  const restore = () => {
    setNetError(null);
    useAuth.setState({ status: "loading" });
    loadSession().catch((e: Error) => setNetError(e.message));
  };

  useEffect(restore, []);

  useEffect(() => {
    if (status === "anonymous" && !netError) {
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      router.replace(`/login?next=${next}`);
    }
  }, [status, netError, router]);

  if (status === "authenticated") return <>{children}</>;

  return (
    <div className="grid min-h-viewport place-items-center bg-canvas p-6">
      <div className="flex flex-col items-center gap-4 text-center">
        <Image src="/ornate-logo.png" alt="Ornate Solar" width={150} height={55} className="h-11 w-auto" priority />
        {netError ? (
          <>
            <p className="max-w-xs text-muted">{netError}. Check your connection and try again.</p>
            <Button onClick={restore}>Retry</Button>
          </>
        ) : (
          <LoaderCircle className="size-5 animate-spin text-brand-500" aria-label="Loading" />
        )}
      </div>
    </div>
  );
}
