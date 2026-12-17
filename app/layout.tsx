import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SIDEBAR_INIT_SCRIPT } from "@/lib/sidebar-state";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "SJP — Distributor Plastik",
    template: "%s · SJP",
  },
  description: "Sistem manajemen distributor plastik.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the inline script sets data-theme and data-sidebar before React hydrates.
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT + SIDEBAR_INIT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
