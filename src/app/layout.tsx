import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { PREFS_BOOT_SCRIPT } from "@/lib/prefs-boot";
import { PrefsProvider } from "@/components/layout/PrefsProvider";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Ornate Solar Monitor", template: "%s · Ornate Solar Monitor" },
  description: "Fleet monitoring for Ornate Solar inverters and data loggers",
  icons: { icon: "/ornate-logo.png" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-theme and zoom are set by the boot script before paint, so they differ from the server HTML
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREFS_BOOT_SCRIPT }} />
      </head>
      <body className="font-sans text-[13px]">
        <PrefsProvider />
        {children}
      </body>
    </html>
  );
}
