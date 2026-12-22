import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Ornate Solar Monitor", template: "%s · Ornate Solar Monitor" },
  description: "Fleet monitoring for Ornate Solar inverters and data loggers",
  icons: { icon: "/ornate-logo.png" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="font-sans text-[13px]">{children}</body>
    </html>
  );
}
