"use client";


/**
 * Developer note: Shared project module.
 * File: components/theme-provider.tsx
 */
import * as React from "react";
import { ThemeProvider as NextThemesProvider } from "next-themes";

// Helper function `ThemeProvider`.
export function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  return <NextThemesProvider {...props}>{children}</NextThemesProvider>;
}
