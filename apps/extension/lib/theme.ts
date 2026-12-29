import type { CustomTheme, ThemeColors } from "@tab-cleaner/core";

export const DEFAULT_CUSTOM_LIGHT: ThemeColors = {
  bg: "#f7f5f2",
  surface: "#ffffff",
  line: "#e2ddd5",
  ink: "#1c1917",
  muted: "#78716c",
  accent: "#c2410c",
  keep: "#15803d",
};

export const DEFAULT_CUSTOM_DARK: ThemeColors = {
  bg: "#12100e",
  surface: "#1a1714",
  line: "#2e2924",
  ink: "#f5f2ed",
  muted: "#9a9187",
  accent: "#f97316",
  keep: "#4ade80",
};

const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function isValidHex(value: string): boolean {
  return HEX_RE.test(value.trim());
}

export function normalizeHex(value: string): string | null {
  const trimmed = value.trim();
  const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  if (!HEX_RE.test(withHash)) return null;
  if (withHash.length === 4) {
    const [, r = "0", g = "0", b = "0"] = withHash;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return withHash.toLowerCase();
}

function hexToRgb(hex: string): [number, number, number] {
  const norm = normalizeHex(hex) ?? "#000000";
  return [
    Number.parseInt(norm.slice(1, 3), 16),
    Number.parseInt(norm.slice(3, 5), 16),
    Number.parseInt(norm.slice(5, 7), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${clamp(r).toString(16).padStart(2, "0")}${clamp(g).toString(16).padStart(2, "0")}${clamp(b).toString(16).padStart(2, "0")}`;
}

export function mixHex(a: string, b: string, weight: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return rgbToHex(r1 + (r2 - r1) * weight, g1 + (g2 - g1) * weight, b1 + (b2 - b1) * weight);
}

export function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function contrastInk(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? "#0a0a0a" : "#ffffff";
}

const CUSTOM_CSS_VARS = [
  "--bg",
  "--rail",
  "--surface",
  "--hover",
  "--line",
  "--line-strong",
  "--ink",
  "--ink-2",
  "--muted",
  "--accent",
  "--accent-hover",
  "--accent-ink",
  "--accent-wash",
  "--keep",
  "--keep-wash",
  "--selected-bg",
  "--toast-bg",
  "--toast-ink",
] as const;

export function clearCustomThemeVars(root: HTMLElement): void {
  for (const name of CUSTOM_CSS_VARS) {
    root.style.removeProperty(name);
  }
}

export function applyCustomThemeVars(
  root: HTMLElement,
  theme: CustomTheme,
  resolvedMode: "light" | "dark",
): void {
  const c = resolvedMode === "dark" ? theme.dark : theme.light;
  const rail = mixHex(c.bg, c.surface, resolvedMode === "dark" ? 0.45 : 0.6);
  const hover = mixHex(c.surface, c.ink, 0.05);
  const lineStrong = mixHex(c.line, c.ink, 0.16);
  const ink2 = mixHex(c.ink, c.muted, 0.35);
  const accentHover = mixHex(c.accent, resolvedMode === "dark" ? "#ffffff" : "#000000", 0.14);

  root.style.setProperty("--bg", c.bg);
  root.style.setProperty("--rail", rail);
  root.style.setProperty("--surface", c.surface);
  root.style.setProperty("--hover", hover);
  root.style.setProperty("--line", c.line);
  root.style.setProperty("--line-strong", lineStrong);
  root.style.setProperty("--ink", c.ink);
  root.style.setProperty("--ink-2", ink2);
  root.style.setProperty("--muted", c.muted);
  root.style.setProperty("--accent", c.accent);
  root.style.setProperty("--accent-hover", accentHover);
  root.style.setProperty("--accent-ink", contrastInk(c.accent));
  root.style.setProperty(
    "--accent-wash",
    hexToRgba(c.accent, resolvedMode === "dark" ? 0.16 : 0.1),
  );
  root.style.setProperty("--keep", c.keep);
  root.style.setProperty("--keep-wash", hexToRgba(c.keep, resolvedMode === "dark" ? 0.15 : 0.1));
  root.style.setProperty(
    "--selected-bg",
    hexToRgba(c.accent, resolvedMode === "dark" ? 0.13 : 0.08),
  );
  root.style.setProperty("--toast-bg", c.ink);
  root.style.setProperty("--toast-ink", c.bg);
}

export function resolveColorMode(mode: "system" | "light" | "dark"): "light" | "dark" {
  if (mode === "light" || mode === "dark") return mode;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
