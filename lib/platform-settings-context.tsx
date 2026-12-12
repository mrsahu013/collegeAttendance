"use client";

/**
 * Developer note: React context provider (global client state).
 * File: lib/platform-settings-context.tsx
 */

/** Runtime platform settings fetched from the public /api/settings endpoint. */
import * as React from "react";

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

/** Optional global maintenance strip shown when an admin sets a banner. */
export function MaintenanceBanner() {
  const { settings } = usePlatformSettings();
  if (!settings.maintenanceBanner) return null;
  return (
    <div
      role="status"
      className="bg-amber-500 px-4 py-2 text-center text-sm font-medium text-amber-950"
    >
      {settings.maintenanceBanner}
    </div>
  );
}
