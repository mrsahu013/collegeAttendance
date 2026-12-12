"use client";

/**
 * Developer note: React context provider (global client state).
 * File: lib/platform-settings-context.tsx
 */

/** Runtime platform settings fetched from the public /api/settings endpoint. */
import * as React from "react";
import { X } from "lucide-react";

import { DEFAULT_SETTINGS, normalizeSettings, type PlatformSettings } from "@/lib/platform-settings";

interface SettingsContextValue {
  settings: PlatformSettings;
  loading: boolean;
  reload: () => Promise<void>;
}

const SettingsContext = React.createContext<SettingsContextValue | null>(null);

export function PlatformSettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = React.useState<PlatformSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = React.useState(true);

  const reload = React.useCallback(async () => {
    try {
      const response = await fetch("/api/settings", { cache: "no-store" });
      if (!response.ok) throw new Error("Settings unavailable.");
      setSettings(normalizeSettings(await response.json()));
    } catch {
      setSettings(DEFAULT_SETTINGS);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  const value = React.useMemo(() => ({ settings, loading, reload }), [settings, loading, reload]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function usePlatformSettings() {
  const context = React.useContext(SettingsContext);
  if (!context) throw new Error("usePlatformSettings must be used inside PlatformSettingsProvider");
  return context;
}

const BANNER_DISMISSED_KEY = "college-attendance-banner-dismissed";

/** Optional global maintenance strip shown when an admin sets a banner. */
export function MaintenanceBanner() {
  const { settings } = usePlatformSettings();
  const [dismissedText, setDismissedText] = React.useState<string | null>(null);

  React.useEffect(() => {
    // Read on mount only: SSR-safe. Storing the message (not a boolean) means
    // a NEW admin message is shown again, while the old one stays closed.
    try {
      setDismissedText(localStorage.getItem(BANNER_DISMISSED_KEY));
    } catch {
      setDismissedText(null);
    }
  }, []);

  const message = settings.maintenanceBanner.trim();
  if (!message || dismissedText === message) return null;

  return (
    <div
      role="status"
      className="flex items-center justify-center gap-3 bg-amber-500 px-4 py-2 text-center text-sm font-medium text-amber-950"
    >
      <span>{message}</span>
      <button
        type="button"
        aria-label="Dismiss notice"
        title="Dismiss notice"
        className="rounded-full p-0.5 hover:bg-amber-600/30 focus-visible:outline-2 focus-visible:outline-offset-2"
        onClick={() => {
          try {
            localStorage.setItem(BANNER_DISMISSED_KEY, message);
          } catch {
            // Ignore storage failures (private mode) — banner still hides now.
          }
          setDismissedText(message);
        }}
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
