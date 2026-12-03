"use client";

import * as React from "react";
import { Loader2, LockKeyhole } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiFetch } from "@/lib/api-client";
import type { GeneratedRole } from "@/lib/generated-username";

/**
 * Reserves a unique username when the create dialog opens and shows it in a
 * locked input. Each open reserves the next counter value, so two dialogs can
 * never show the same username.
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
    if (!active || (!collegeId && !sectionId)) return;
    let cancelled = false;
    apiFetch<{ username: string }>("/api/usernames/reserve", {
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
        This username is reserved for this account. Password is filled from it and can
        be edited below.
      </p>
    </div>
  );
}
