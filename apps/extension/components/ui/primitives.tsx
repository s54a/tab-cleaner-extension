import { X } from "lucide-react";
import { type ButtonHTMLAttributes, type ReactNode, useEffect } from "react";

import { cn } from "@/lib/utils";

type ButtonVariant = "accent" | "ink" | "outline" | "ghost" | "danger";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "sm" | "md";
}

export function Button({
  variant = "outline",
  size = "md",
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[5px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-40",
        size === "sm" ? "px-3 py-1.5 text-[13px]" : "px-4 py-2 text-[14px] font-semibold",
        variant === "accent" &&
          "bg-[var(--accent)] text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]",
        variant === "ink" && "bg-[var(--ink)] text-[var(--bg)] hover:opacity-90",
        variant === "outline" &&
          "border border-[var(--line-strong)] bg-transparent text-[var(--ink)] hover:border-[var(--accent)] hover:bg-[var(--accent-wash)] hover:text-[var(--accent)]",
        variant === "ghost" &&
          "bg-transparent text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--ink)]",
        variant === "danger" &&
          "bg-transparent text-[var(--muted)] hover:bg-[var(--danger-wash)] hover:text-[var(--danger)]",
        className,
      )}
      {...props}
    />
  );
}

interface SwitchRowProps {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function SwitchRow({ id, label, checked, onChange }: SwitchRowProps) {
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-center justify-between gap-3 border-b border-[var(--line)] px-3.5 py-2.5 text-[14px] text-[var(--ink-2)] transition-colors last:border-b-0 hover:bg-[var(--hover)] hover:text-[var(--ink)]"
    >
      <span>{label}</span>
      <input
        id={id}
        type="checkbox"
        className="tc-switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}

interface DialogProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export function Dialog({ open, title, onClose, children }: DialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-[600px] flex-col overflow-hidden rounded-[8px] border border-[var(--line-strong)] bg-[var(--bg)]">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-3.5">
          <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-[var(--ink)]">
            {title}
          </h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="Close dialog"
            className="h-7 w-7 p-0"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}
