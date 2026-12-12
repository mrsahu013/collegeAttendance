/**
 * Developer note: App route / root layout file.
 * File: app/layout.tsx
 */

import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Geist, Geist_Mono } from "next/font/google";

import { AuthProvider } from "@/lib/auth-context";
import { MaintenanceBanner, PlatformSettingsProvider } from "@/lib/platform-settings-context";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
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
    default: "COLLEGE ATTENDANCE",
    template: "%s · COLLEGE ATTENDANCE",
  },
  description:
    "A multi-college attendance management platform for administrators, HODs, teachers, CRs and students.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8fafc" },
    { media: "(prefers-color-scheme: dark)", color: "#111827" },
  ],
};

// Helper function `RootLayout`.
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full`}
    >
      <body className="min-h-dvh">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <PlatformSettingsProvider>
            <MaintenanceBanner />
            <AuthProvider>{children}</AuthProvider>
          </PlatformSettingsProvider>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
