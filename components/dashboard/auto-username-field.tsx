"use client";


/**
 * Developer note: Dashboard UI component (reusable across role pages).
 * File: components/dashboard/auto-username-field.tsx
 */
import * as React from "react";
import { Loader2, LockKeyhole } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiFetch } from "@/lib/api-client";
import type { GeneratedRole } from "@/lib/generated-username";

/**
 * Shows the next candidate username in a locked input. The counter advances
 * only when the account is actually created, so simply opening the dialog
 * never consumes a number.
 */
export function AutoUsernameField({
  active,
  role,
  collegeId,
  sectionId,
  value,
  onValueChange,
}: {
  active: boolean;
  role: GeneratedRole;
  collegeId?: string;
  sectionId?: string;
  value: string;
  onValueChange: (username: string) => void;
}) {
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!active || (!collegeId && !sectionId)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoading(false);
      return;
    }
    let cancelled = false;
    // Show the spinner immediately so the user knows a username is being
    // generated and can wait instead of seeing an empty locked field.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    apiFetch<{ username: string }>("/api/usernames/preview", {
      method: "POST",
      body: JSON.stringify({ role, collegeId, sectionId }),
    })
      .then((result) => {
        if (!cancelled) {
          onValueChange(result.username);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [active, role, collegeId, sectionId, onValueChange]);

  return (
    <div className="space-y-2">
      <Label>Username (auto-generated, fixed)</Label>
      <div className="relative">
        <Input
          value={value}
          readOnly
          aria-label="Generated username"
          aria-busy={loading}
          placeholder={loading ? "Generating username…" : ""}
          className="pr-9 font-mono"
        />
        <span className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground">
          {loading ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <LockKeyhole className="size-4" />
          )}
        </span>
      </div>
      <p className="text-[10px] text-muted-foreground">
        Final username is assigned when the account is created (001–999). Opening this
        dialog does not consume a number. Password is filled from it and can be edited.
      </p>
    </div>
  );
}
