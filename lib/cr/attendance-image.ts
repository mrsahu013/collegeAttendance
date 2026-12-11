/**
 * Developer note: Shared project module.
 * File: lib/cr/attendance-image.ts
 */

import { formatISODate } from "@/lib/utils";

export interface AttendanceStudentEntry {
  name: string;
  rollNumber: string;
}

export interface AttendanceImageData {
  branchName: string;
  batch?: string;
  classWithSection: string;
  date: string;
  presentCount: number;
  absentCount: number;
  total: number;
  tgName: string;
  present: AttendanceStudentEntry[];
  absent: AttendanceStudentEntry[];
}

// Helper function `last3Digits`.
export function last3Digits(rollNumber: string): string {
  const digits = (rollNumber ?? "").replace(/\D/g, "");
  const src = digits.length ? digits : (rollNumber ?? "");
  return src.slice(-3);
}

// Helper function `attendanceSummaryText`.
export function attendanceSummaryText(data: AttendanceImageData): string {
  const lines: string[] = [
    `BRANCH: ${data.branchName?.trim() || "—"}`,
    `BATCH: ${data.batch?.trim() || "—"}`,
    `CLASS · SECTION: ${data.classWithSection}`,
    `DATE: ${formatISODate(data.date)}`,
    `TG NAME: ${data.tgName}`,
    `PRESENT: ${data.presentCount}  |  ABSENT: ${data.absentCount}  |  TOTAL STUDENTS: ${data.total}`,
    ``,
    `✅ PRESENT (${data.presentCount})`,
    // TEXT version: comma-separated last-three-digit roll numbers (no name): 123, 124, 125
    data.present.length ? data.present.map((e) => last3Digits(e.rollNumber)).join(", ") : "none",
    ``,
    `❌ ABSENT (${data.absentCount})`,
    data.absent.length ? data.absent.map((e) => last3Digits(e.rollNumber)).join(", ") : "none",
  ];
  return lines.join("\n");
}

// Helper function `wrap`.
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// Export/builder helper: `buildAttendanceImageJpeg` assembles an output artifact.
export async function buildAttendanceImageJpeg(data: AttendanceImageData): Promise<Blob> {
  const W = 1080;
  const pad = 48;
  const rowH = 40;
  const headerH = 170;
  const sectionGap = 24;

  // measure height
  const tmp = document.createElement("canvas");
  const tctx = tmp.getContext("2d")!;
  tctx.font = "26px sans-serif";
  const nameW = W - pad * 2 - 30;

  const presentEntries: AttendanceStudentEntry[] = data.present.length ? data.present : [{ name: "none", rollNumber: "" }];
  const absentEntries: AttendanceStudentEntry[] = data.absent.length ? data.absent : [{ name: "none", rollNumber: "" }];

  let bodyLines = 0;
  for (const e of presentEntries) bodyLines += Math.max(1, wrap(tctx, `${e.name} · roll ${e.rollNumber}`, nameW).length);
  for (const e of absentEntries) bodyLines += Math.max(1, wrap(tctx, `${e.name} · roll ${e.rollNumber}`, nameW).length);

  const sectionHeaderH = 64;
  const H = Math.max(
    400,
    headerH + sectionHeaderH * 2 + bodyLines * rowH + sectionGap * 3 + pad * 2,
  );

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H + 96;
  const ctx = canvas.getContext("2d")!;

  // background
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H + 96);

  // header band
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, W, headerH);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 38px sans-serif";
  ctx.fillText(`CLASS · SECTION: ${data.classWithSection}`, pad, 62);
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "24px sans-serif";
  ctx.fillText(`BRANCH: ${data.branchName?.trim() || "—"}   ·   BATCH: ${data.batch?.trim() || "—"}`, pad, 106);
  ctx.fillText(`DATE: ${formatISODate(data.date)}   ·   TG NAME: ${data.tgName}`, pad, 142);

  let y = headerH + sectionGap;

  // counts line
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 26px sans-serif";
  ctx.fillText(
    `PRESENT: ${data.presentCount}   |   ABSENT: ${data.absentCount}   |   TOTAL STUDENTS: ${data.total}`,
    pad,
    y + 24,
  );
  y += 48;

  const drawSection = (label: string, entries: AttendanceStudentEntry[], accent: string, mark: string, count: number) => {
    // section header
    ctx.fillStyle = accent;
    ctx.fillRect(pad, y, W - pad * 2, sectionHeaderH - 12);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 28px sans-serif";
    ctx.fillText(`${label} (${count})`, pad + 16, y + sectionHeaderH - 26);
    y += sectionHeaderH + 8;

    ctx.font = "26px sans-serif";
    ctx.fillStyle = "#0f172a";
    for (const e of entries) {
      // IMAGE version: full name + full roll number
      const text = `${e.name} · roll ${e.rollNumber}`;
      const wrapped = wrap(ctx, text, nameW);
      ctx.fillStyle = accent;
      ctx.fillText(mark, pad + 4, y + 26);
      ctx.fillStyle = "#0f172a";
      wrapped.forEach((ln, i) => ctx.fillText(ln, pad + 36, y + 26 + i * 30));
      y += Math.max(1, wrapped.length) * rowH;
    }
    y += sectionGap;
  };

  drawSection("✅ PRESENT", presentEntries, "#059669", "✓", data.presentCount);
  drawSection("❌ ABSENT", absentEntries, "#dc2626", "✗", data.absentCount);

  // footer
  ctx.fillStyle = "#94a3b8";
  ctx.font = "20px sans-serif";
  ctx.fillText("Generated by COLLEGE ATTENDANCE", pad, H + 96 - 24);

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Could not render image."))),
      "image/jpeg",
      0.95,
    );
  });
}

// Export/builder helper: `downloadBlob` assembles an output artifact.
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
