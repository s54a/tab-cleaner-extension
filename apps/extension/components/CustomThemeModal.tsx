import { type CustomTheme, makeId, type ThemeColors } from "@tab-cleaner/core";
import { Trash2 } from "lucide-react";
import { useState } from "react";

import { Button, Dialog } from "@/components/ui/primitives";
import {
  contrastInk,
  DEFAULT_CUSTOM_DARK,
  DEFAULT_CUSTOM_LIGHT,
  hexToRgba,
  normalizeHex,
} from "@/lib/theme";
import { cn } from "@/lib/utils";

const COLOR_FIELDS: Array<{ key: keyof ThemeColors; label: string }> = [
  { key: "bg", label: "Background" },
  { key: "surface", label: "Surface" },
  { key: "line", label: "Border" },
  { key: "ink", label: "Text" },
  { key: "muted", label: "Muted text" },
  { key: "accent", label: "Accent" },
  { key: "keep", label: "Protected / keep" },
];

interface CustomThemeModalProps {
  open: boolean;
  editing: CustomTheme | null;
  onClose: () => void;
  onSave: (theme: CustomTheme) => Promise<void>;
  onDelete?: (themeId: string) => Promise<void>;
}

export function CustomThemeModal({
  open,
  editing,
  onClose,
  onSave,
  onDelete,
}: CustomThemeModalProps) {
  const [name, setName] = useState(editing?.name ?? "");
  const [variant, setVariant] = useState<"dark" | "light">("dark");
  const [dark, setDark] = useState<ThemeColors>(editing?.dark ?? { ...DEFAULT_CUSTOM_DARK });
  const [light, setLight] = useState<ThemeColors>(editing?.light ?? { ...DEFAULT_CUSTOM_LIGHT });
  const [error, setError] = useState("");

  const activeColors = variant === "dark" ? dark : light;
  const setColor = (key: keyof ThemeColors, value: string) => {
    setError("");
    if (variant === "dark") {
      setDark((prev) => ({ ...prev, [key]: value }));
    } else {
      setLight((prev) => ({ ...prev, [key]: value }));
    }
  };

  const previewColors: ThemeColors = {
    bg: normalizeHex(activeColors.bg) ?? "#12100e",
    surface: normalizeHex(activeColors.surface) ?? "#1a1714",
    line: normalizeHex(activeColors.line) ?? "#2e2924",
    ink: normalizeHex(activeColors.ink) ?? "#f5f2ed",
    muted: normalizeHex(activeColors.muted) ?? "#9a9187",
    accent: normalizeHex(activeColors.accent) ?? "#f97316",
    keep: normalizeHex(activeColors.keep) ?? "#4ade80",
  };

  const handleSave = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Enter a name for your custom theme.");
      return;
    }

    const normDark = {} as ThemeColors;
    const normLight = {} as ThemeColors;
    for (const field of COLOR_FIELDS) {
      const nd = normalizeHex(dark[field.key]);
      const nl = normalizeHex(light[field.key]);
      if (!nd) {
        setVariant("dark");
        setError(`Invalid hex code for Dark → ${field.label}: "${dark[field.key]}"`);
        return;
      }
      if (!nl) {
        setVariant("light");
        setError(`Invalid hex code for Light → ${field.label}: "${light[field.key]}"`);
        return;
      }
      normDark[field.key] = nd;
      normLight[field.key] = nl;
    }

    const theme: CustomTheme = {
      id: editing?.id ?? `custom-${makeId("theme")}`,
      name: trimmedName,
      dark: normDark,
      light: normLight,
    };

    await onSave(theme);
    onClose();
  };

  const handleDelete = async () => {
    if (!editing || !onDelete) return;
    if (!confirm(`Delete custom theme "${editing.name}"?`)) return;
    await onDelete(editing.id);
    onClose();
  };

  return (
    <Dialog
      open={open}
      title={editing ? `Edit "${editing.name}"` : "Create custom theme"}
      onClose={onClose}
    >
      <div className="flex flex-col gap-4">
        {/* Name */}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="customThemeName" className="text-[13px] font-medium text-[var(--ink-2)]">
            Theme name
          </label>
          <input
            id="customThemeName"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError("");
            }}
            placeholder="e.g. Gruvbox, Nord, Sunset"
            className="w-full rounded-[5px] border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-2 text-[14px] text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        {/* Live Mini Preview */}
        <div
          style={{
            backgroundColor: previewColors.bg,
            borderColor: previewColors.line,
            color: previewColors.ink,
          }}
          className="overflow-hidden rounded-[7px] border"
        >
          <div
            style={{
              backgroundColor: previewColors.surface,
              borderColor: previewColors.line,
            }}
            className="flex items-center justify-between border-b px-3.5 py-2.5"
          >
            <div className="flex items-center gap-3 text-[12.5px] font-medium">
              <span
                style={{ borderBottom: `2px solid ${previewColors.accent}` }}
                className="pb-0.5 font-semibold"
              >
                Archive
              </span>
              <span style={{ color: previewColors.muted }}>Rules</span>
              <span style={{ color: previewColors.muted }}>Settings</span>
            </div>
            <span
              style={{
                backgroundColor: previewColors.accent,
                color: contrastInk(previewColors.accent),
              }}
              className="rounded-[4px] px-2.5 py-1 text-[11.5px] font-semibold"
            >
              Clean now
            </span>
          </div>
          <div className="flex flex-col gap-2 px-3.5 py-3">
            <div className="flex items-center justify-between text-[13px]">
              <span className="font-medium">Dec 30, 1:30 AM</span>
              <span style={{ color: previewColors.muted }} className="font-mono text-[11.5px]">
                12 tabs
              </span>
            </div>
            <div className="flex items-center gap-2 font-mono text-[11px] font-semibold">
              <span
                style={{
                  backgroundColor: hexToRgba(previewColors.accent, variant === "dark" ? 0.16 : 0.1),
                  color: previewColors.accent,
                }}
                className="rounded-[3px] px-2 py-0.5"
              >
                close · youtube
              </span>
              <span
                style={{
                  backgroundColor: hexToRgba(previewColors.keep, variant === "dark" ? 0.15 : 0.1),
                  color: previewColors.keep,
                }}
                className="rounded-[3px] px-2 py-0.5"
              >
                keep · spotify
              </span>
            </div>
          </div>
        </div>

        {/* Mode switch */}
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-[11.5px] font-semibold tracking-[0.06em] text-[var(--muted)] uppercase">
            {variant} palette hex codes
          </span>
          <div className="inline-flex rounded-[5px] border border-[var(--line)] bg-[var(--rail)] p-0.5">
            {(["dark", "light"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setVariant(m)}
                className={cn(
                  "cursor-pointer rounded-[4px] px-2.5 py-1 text-[12px] font-medium capitalize transition-colors",
                  variant === m
                    ? "bg-[var(--surface)] text-[var(--ink)]"
                    : "text-[var(--muted)] hover:text-[var(--ink)]",
                )}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {/* Hex fields */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {COLOR_FIELDS.map((field) => {
            const raw = activeColors[field.key];
            const validHex = normalizeHex(raw) ?? "#000000";
            return (
              <div
                key={`${variant}-${field.key}`}
                className="flex items-center justify-between gap-2 rounded-[6px] border border-[var(--line)] bg-[var(--rail)] px-3 py-2"
              >
                <span className="text-[13px] text-[var(--ink-2)]">{field.label}</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label={`${field.label} color picker`}
                    value={validHex}
                    onChange={(e) => setColor(field.key, e.target.value)}
                    className="h-6 w-6 cursor-pointer rounded-[3px] border border-[var(--line-strong)] bg-transparent p-0"
                  />
                  <input
                    type="text"
                    aria-label={`${field.label} hex code`}
                    value={raw}
                    spellCheck={false}
                    onChange={(e) => setColor(field.key, e.target.value)}
                    className="w-[88px] rounded-[4px] border border-[var(--line-strong)] bg-[var(--surface)] px-2 py-1 font-mono text-[12.5px] text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
              </div>
            );
          })}
        </div>

        {error && (
          <p className="rounded-r-[4px] border-l-2 border-[var(--danger)] bg-[var(--danger-wash)] px-3 py-2 text-[12.5px] text-[var(--danger)]">
            {error}
          </p>
        )}

        {/* Actions */}
        <div className="flex items-center justify-between gap-3 border-t border-[var(--line)] pt-3">
          <div>
            {editing && onDelete && (
              <Button variant="danger" size="sm" onClick={() => void handleDelete()}>
                <Trash2 className="h-3.5 w-3.5" />
                Delete theme
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="ink" onClick={() => void handleSave()}>
              {editing ? "Save changes" : "Save & apply"}
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
