"use client";


/**
 * Developer note: Shared project module.
 * File: components/cr/attendance-export.tsx
 */
import * as React from "react";
import { Copy, Download, Loader2, Share2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  attendanceSummaryText,
  buildAttendanceImageJpeg,
  downloadBlob,
  type AttendanceImageData,
} from "@/lib/cr/attendance-image";

// Helper function `AttendanceExport`.
export function AttendanceExport({ data }: { data: AttendanceImageData }) {
  const [busy, setBusy] = React.useState<null | "download" | "copy" | "whatsapp">(null);

  const filename = `attendance_${data.classWithSection.replace(/[^\w-]+/g, "_")}_${data.date}.jpg`;

  const makeBlob = async () => buildAttendanceImageJpeg(data);

  const downloadJpg = async () => {
    setBusy("download");
    try {
      const blob = await makeBlob();
      downloadBlob(blob, filename);
      toast.success("JPG downloaded");
    } catch {
      toast.error("Could not generate image.");
    } finally {
      setBusy(null);
    }
  };

  const copyOut = async () => {
    setBusy("copy");
    try {
      const blob = await makeBlob();
      const text = attendanceSummaryText(data);
      let copiedImage = false;

      // Copy image to clipboard if supported
      if (navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
        try {
          await navigator.clipboard.write([new ClipboardItem({ "image/jpeg": blob })]);
          copiedImage = true;
        } catch {
          copiedImage = false;
        }
      }

      if (!copiedImage) {
        // fallback: copy the text summary
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          // legacy fallback
          const ta = document.createElement("textarea");
          ta.value = text;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
        }
      }

      toast.success(copiedImage ? "Image copied" : "List copied");
    } catch {
      toast.error("Could not copy.");
    } finally {
      setBusy(null);
    }
  };

  const sendWhatsApp = async () => {
    setBusy("whatsapp");
    try {
      const blob = await makeBlob();
      const text = attendanceSummaryText(data);
      const file = new File([blob], filename, { type: "image/jpeg" });

      // Web Share API → can send the JPG image directly to WhatsApp
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: data.classWithSection, text });
          toast.success("Share opened");
          return;
        } catch (err) {
          // user cancelled share sheet; still offer text fallback below
          if ((err as { name?: string })?.name === "AbortError") {
            return;
          }
        }
      }

      // Fallback: download JPG + open WhatsApp with the text list
      downloadBlob(blob, filename);
      const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
      window.open(waUrl, "_blank", "noopener,noreferrer");
      toast.success("JPG downloaded + WhatsApp opened");
    } catch {
      toast.error("Could not share to WhatsApp.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={downloadJpg}>
        {busy === "download" ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
        Download JPG
      </Button>
      <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={copyOut}>
        {busy === "copy" ? <Loader2 className="size-4 animate-spin" /> : <Copy className="size-4" />}
        Copy
      </Button>
      <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={sendWhatsApp}>
        {busy === "whatsapp" ? <Loader2 className="size-4 animate-spin" /> : <Share2 className="size-4" />}
        WhatsApp
      </Button>
    </div>
  );
}
