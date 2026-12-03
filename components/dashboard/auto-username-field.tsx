"use client";

import * as React from "react";
import { Loader2, LockKeyhole } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiFetch } from "@/lib/api-client";
import type { GeneratedRole } from "@/lib/generated-username";

/**
 * Fetches the server-generated username and shows it directly in a locked input.
 * The parent fills it into the form; only the password stays editable.
 */
export function AutoUsernameField({
  role,
  collegeId,
  sectionId,
  value,
  onValueChange,
}: {
  role: GeneratedRole;
  collegeId?: string;
  sectionId?: string;
  value: string;
  onValueChange: (username: string) => void;
}) {
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let cancelled = false;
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
  }, [role, collegeId, sectionId, onValueChange]);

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
        Username is fixed while creating this account. Password is filled from the
        username — you can still edit it below.
      </p>
    </div>
  );
}
