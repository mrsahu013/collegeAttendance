// app/components/BulkStudentImport.jsx
// Paste many students at once: one "Name, Roll" per line.
"use client";
import { useState } from "react";
import { db } from "@/lib/firebase";
import { ref, push, update } from "firebase/database";
import { normalizeRoll } from "@/lib/dateUtils";

const field =
  "w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500 font-mono";

// Handles quoted CSV fields ("Sharma, Aarav",101), tabs and semicolons.
const splitCsvLine = (line) => {
  const values = [];
  let value = "";
  let quoted = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (quoted) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          value += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        value += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === "," || char === "\t" || char === ";") {
      values.push(value.trim());
      value = "";
    } else {
      value += char;
    }
  }

  values.push(value.trim());
  return values;
};

export default function BulkStudentImport({
  classUid,
  existingStudents = {},
  onImported,
  showToast,
}) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [warnings, setWarnings] = useState([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const buildEntries = () => {
    const lines = input.split(/\r?\n/).filter((line) => line.trim());
    if (!lines.length) {
      setWarnings(["Enter at least one student."]);
      return [];
    }

    const existingRolls = new Set(
      Object.values(existingStudents).map((s) => normalizeRoll(s.rollNumber)),
    );
    const seen = new Set();
    const issues = [];
    const valid = [];

    lines.forEach((line, index) => {
      const parts = splitCsvLine(line);

      if (parts.length < 2 || !parts[0] || !parts[1]) {
        issues.push(`Line ${index + 1}: use "Name, Roll".`);
        return;
      }

      const name = parts[0];
      const rollNumber = normalizeRoll(parts[1]);

      // Ignore a pasted spreadsheet header.
      if (
        /^(student\s*)?name$/i.test(name) &&
        /^roll(\s*(number|no\.?))?$/i.test(parts[1])
      )
        return;

      if (seen.has(rollNumber)) {
        issues.push(`Line ${index + 1}: roll ${rollNumber} appears twice.`);
        return;
      }
      if (existingRolls.has(rollNumber)) {
        issues.push(`Line ${index + 1}: roll ${rollNumber} is already enrolled.`);
        return;
      }

      seen.add(rollNumber);
      valid.push({ name, rollNumber });
    });

    setWarnings(issues);
    return valid;
  };

  const check = () => {
    const valid = buildEntries();
    if (valid.length) {
      setStatus(`✓ ${valid.length} student${valid.length === 1 ? "" : "s"} ready.`);
    } else {
      setStatus("✗ Fix the problems below first.");
    }
  };

  const upload = async () => {
    const valid = buildEntries();
    if (!valid.length) {
      setStatus("✗ Nothing valid to add.");
      return;
    }

    setBusy(true);
    setStatus("Adding...");
    try {
      const updates = {};
      const added = {};
      valid.forEach((entry) => {
        const key = push(ref(db, `students/${classUid}`)).key;
        const student = { name: entry.name, rollNumber: entry.rollNumber };
        updates[`students/${classUid}/${key}`] = student;
        added[key] = student;
      });

      await update(ref(db), updates);
      await onImported?.(added);
      showToast?.(`Added ${valid.length} student${valid.length === 1 ? "" : "s"}.`);
      setInput("");
      setWarnings([]);
      setStatus("");
      setOpen(false);
    } catch (err) {
      console.error(err);
      setStatus("✗ Upload failed. Please try again.");
      showToast?.(err?.message || "Could not add the students.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleFile = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (loadEvent) => {
      const text = String(loadEvent.target?.result || "")
        .replace(/^\uFEFF/, "")
        .trim();
      if (!text) {
        setStatus("✗ The file is empty.");
        return;
      }
      setInput(text);
      setWarnings([]);
      setStatus(`✓ Loaded ${file.name}. Check the list, then add all.`);
    };
    reader.onerror = () => setStatus("✗ Could not read the file.");
    reader.readAsText(file);
  };

  const downloadSample = () => {
    const sample = "Name,Roll\nAarav Sharma,101\nDiya Patel,102\n";
    const element = document.createElement("a");
    element.href =
      "data:text/csv;charset=utf-8," + encodeURIComponent(sample);
    element.download = "students-sample.csv";
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  return (
    <div className="border border-slate-800 rounded-xl p-3.5 bg-slate-950/40">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-slate-200">Bulk add students</p>
          <p className="text-[11px] text-slate-500">
            Paste a list or choose a CSV file. One student per row,{" "}
            <span className="font-mono">Name, Roll</span>.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setOpen((v) => !v);
            setStatus("");
          }}
          className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-purple-500/10 text-purple-300 border border-purple-500/30 hover:bg-purple-500 hover:text-white transition-colors"
        >
          {open ? "Close" : "+ Paste list"}
        </button>
      </div>

      {open && (
        <div className="mt-3 space-y-3">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            rows={6}
            placeholder={"Aarav Sharma, 101\nDiya Patel, 102"}
            className={field}
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={check}
              disabled={!input.trim() || busy}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500 hover:text-slate-950 disabled:opacity-50 transition-colors"
            >
              Check list
            </button>
            <button
              type="button"
              onClick={upload}
              disabled={!input.trim() || busy}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-purple-500/10 text-purple-300 border border-purple-500/30 hover:bg-purple-500 hover:text-white disabled:opacity-50 transition-colors"
            >
              {busy ? "Adding..." : "Add all"}
            </button>
            <label className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700 cursor-pointer transition-colors">
              Choose CSV file
              <input
                type="file"
                accept=".csv,text/csv,.txt,text/plain"
                onChange={handleFile}
                disabled={busy}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={downloadSample}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200 transition-colors"
            >
              Sample CSV
            </button>
            {status && (
              <span
                className={`self-center text-xs font-semibold ${
                  status.startsWith("✓")
                    ? "text-emerald-400"
                    : status.startsWith("✗")
                      ? "text-rose-400"
                      : "text-slate-400"
                }`}
              >
                {status}
              </span>
            )}
          </div>

          {warnings.length > 0 && (
            <ul className="max-h-40 overflow-y-auto space-y-1 bg-slate-950 border border-slate-800 rounded-lg p-2.5">
              {warnings.map((warning, index) => (
                <li key={index} className="text-[11px] text-amber-400">
                  {warning}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
