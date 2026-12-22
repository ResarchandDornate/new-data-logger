import Link from "next/link";
import Image from "next/image";

export default function NotFound() {
  return (
    <div className="grid min-h-viewport place-items-center bg-canvas p-6 text-center">
      <div>
        <Image src="/ornate-logo.png" alt="Ornate Solar" width={160} height={58} className="mx-auto h-12 w-auto" />
        <h1 className="mt-6 text-[20px] font-semibold">Page not found</h1>
        <p className="mt-1 text-muted">The page you are looking for doesn&apos;t exist or was moved.</p>
        <Link href="/dashboard" className="mt-5 inline-flex h-9 items-center rounded-md bg-brand-500 px-4 font-medium text-white hover:bg-brand-600">
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}
