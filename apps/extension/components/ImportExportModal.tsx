import {
  buildClipboardExport,
  buildFileExport,
  type CleanSession,
  parseImportJson,
} from "@tab-cleaner/core";
import { Check, Copy, Download, Upload } from "lucide-react";
import { useMemo, useRef, useState } from "react";

import { Button, Dialog } from "@/components/ui/primitives";
import { cn, formatBytes } from "@/lib/utils";

interface ImportExportModalProps {
  open: boolean;
  initialTab: "export" | "import";
  sessions: CleanSession[];
  onClose: () => void;
  onImport: (sessions: CleanSession[], mode: "merge" | "replace") => Promise<void>;
  onToast: (message: string) => void;
}

export function ImportExportModal({
  open,
  initialTab,
  sessions,
  onClose,
  onImport,
  onToast,
}: ImportExportModalProps) {
  const [tab, setTab] = useState<"export" | "import">(initialTab);
  const [copied, setCopied] = useState(false);
  const [importText, setImportText] = useState("");
  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const fileRef = useRef<HTMLInputElement>(null);

  const fileExport = useMemo(() => buildFileExport(sessions), [sessions]);
  const clipboardExport = useMemo(() => buildClipboardExport(sessions), [sessions]);
  const parsed = useMemo(
    () => (importText.trim() ? parseImportJson(importText) : null),
    [importText],
  );

  const handleDownload = () => {
    const blob = new Blob([fileExport.json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tab-cleaner-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast(`Exported ${fileExport.tabCount} tabs (${formatBytes(fileExport.byteLength)})`);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(clipboardExport.json);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      onToast(
        clipboardExport.truncated
          ? `Copied newest ${clipboardExport.tabCount} of ${clipboardExport.totalTabsAvailable} tabs (safe clipboard limit)`
          : `Copied ${clipboardExport.tabCount} tabs to clipboard`,
      );
    } catch {
      onToast("Clipboard permission denied — use Download JSON instead");
    }
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setImportText(text);
    } catch {
      onToast("Could not read clipboard — paste manually into the box");
    }
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setImportText(text);
  };

  const handleConfirmImport = async () => {
    if (!parsed || !parsed.ok) return;
    await onImport(parsed.sessions, mode);
    setImportText("");
    onClose();
  };

  return (
    <Dialog open={open} title="Import & Export Archive" onClose={onClose}>
      <div className="mb-4 flex gap-1 border-b border-[var(--line)] pb-3">
        {(["export", "import"] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={cn(
              "cursor-pointer rounded-[5px] px-3 py-1.5 text-[13.5px] font-medium capitalize transition-colors",
              tab === key
                ? "bg-[var(--surface)] text-[var(--ink)] ring-1 ring-[var(--line-strong)]"
                : "text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--ink)]",
            )}
          >
            {key}
          </button>
        ))}
      </div>

      {tab === "export" ? (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="flex flex-col justify-between gap-3 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] p-3.5">
              <div>
                <h3 className="text-[13px] font-semibold text-[var(--ink)]">Download JSON file</h3>
                <p className="mt-1 font-mono text-[11px] text-[var(--muted)] tabular-nums">
                  {fileExport.sessionCount} sessions · {fileExport.tabCount} tabs ·{" "}
                  {formatBytes(fileExport.byteLength)}
                </p>
              </div>
              <Button variant="ink" onClick={handleDownload} disabled={sessions.length === 0}>
                <Download className="h-3.5 w-3.5" />
                Download full backup
              </Button>
            </div>

            <div className="flex flex-col justify-between gap-3 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] p-3.5">
              <div>
                <h3 className="text-[13px] font-semibold text-[var(--ink)]">Copy to clipboard</h3>
                <p className="mt-1 font-mono text-[11px] text-[var(--muted)] tabular-nums">
                  {clipboardExport.tabCount} tabs · {formatBytes(clipboardExport.byteLength)}
                  {clipboardExport.truncated ? " (capped)" : ""}
                </p>
              </div>
              <Button variant="outline" onClick={handleCopy} disabled={sessions.length === 0}>
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy JSON"}
              </Button>
            </div>
          </div>

          {clipboardExport.truncated && (
            <p className="rounded-r-[4px] border-l-2 border-[var(--warn)] bg-[var(--warn-wash)] px-3 py-2 text-[12px] text-[var(--warn)]">
              Archive is larger than the safe clipboard limit. Copying includes the newest{" "}
              <strong>{clipboardExport.tabCount}</strong> of{" "}
              <strong>{clipboardExport.totalTabsAvailable}</strong> tabs. Use{" "}
              <strong>Download full backup</strong> to save everything.
            </p>
          )}

          <pre className="max-h-[210px] overflow-auto rounded-[6px] border border-[var(--line)] bg-[var(--rail)] p-3 font-mono text-[12px] leading-[1.55] text-[var(--ink-2)]">
            {fileExport.json.slice(0, 2400)}
            {fileExport.json.length > 2400 ? "\n… (preview truncated)" : ""}
          </pre>
        </div>
      ) : (
        <div className="flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                void handleFileChange(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
              <Upload className="h-3.5 w-3.5" />
              Choose JSON file
            </Button>
            <Button variant="ghost" size="sm" onClick={handlePasteClipboard}>
              <Copy className="h-3.5 w-3.5" />
              Paste from clipboard
            </Button>
          </div>

          <textarea
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            spellCheck={false}
            placeholder="Paste a Tab Cleaner JSON export (supports v2 backups, v1 session lists, or v1 flat arrays)..."
            className="min-h-[150px] w-full resize-y rounded-[6px] border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono text-[13px] leading-[1.55] text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
          />

          {parsed &&
            (parsed.ok ? (
              <p className="rounded-r-[4px] border-l-2 border-[var(--keep)] bg-[var(--keep-wash)] px-3 py-1.5 font-mono text-[11.5px] text-[var(--keep)]">
                Ready: {parsed.sessions.length} sessions · {parsed.tabCount} tabs (format:{" "}
                {parsed.sourceFormat})
              </p>
            ) : (
              <p className="rounded-r-[4px] border-l-2 border-[var(--danger)] bg-[var(--danger-wash)] px-3 py-1.5 text-[12px] text-[var(--danger)]">
                {parsed.error}
              </p>
            ))}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-3">
            <div className="flex items-center gap-3 text-[12.5px] text-[var(--ink-2)]">
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="importMode"
                  checked={mode === "merge"}
                  onChange={() => setMode("merge")}
                />
                Merge (dedupe)
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="importMode"
                  checked={mode === "replace"}
                  onChange={() => setMode("replace")}
                />
                Replace archive
              </label>
            </div>

            <Button variant="accent" disabled={!parsed || !parsed.ok} onClick={handleConfirmImport}>
              {mode === "replace" ? "Replace archive" : "Import & merge"}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
