"use client";

import * as React from "react";
import { Loader2, Sparkles } from "lucide-react";

import { apiFetch } from "@/lib/api-client";
import type { GeneratedRole } from "@/lib/generated-username";

export function GeneratedUsernamePreview({
  role,
  collegeId,
  branchId,
  sectionId,
  customUsername,
}: {
  role: GeneratedRole;
  collegeId?: string;
  branchId?: string;
  sectionId?: string;
  customUsername?: string;
}) {
  const [preview, setPreview] = React.useState<string | null>(null);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    apiFetch<{ username: string }>("/api/usernames/preview", {
      method: "POST",
      body: JSON.stringify({ role, collegeId, branchId, sectionId }),
    })
      .then((result) => {
        if (!cancelled) setPreview(result.username);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [role, collegeId, branchId, sectionId]);

  if (!preview && !failed) {
    return (
      <p className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <Loader2 className="size-3 animate-spin" />
        Generating username preview…
      </p>
    );
  }

  if (failed) {
    return <p className="text-[11px] text-amber-600">Select college, branch and section to preview.</p>;
  }

  return (
    <p className="inline-flex flex-wrap items-center gap-1.5 text-[11px]">
      <Sparkles className="size-3 text-primary" />
      {customUsername ? (
        <span className="text-muted-foreground">Using custom username: {customUsername}</span>
      ) : (
        <>
          <span className="text-muted-foreground">Generated username:</span>
          <span className="rounded-md bg-primary/10 px-1.5 py-0.5 font-mono font-semibold text-primary">
            {preview}
          </span>
        </>
      )}
    </p>
  );
}
