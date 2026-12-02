import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link, type LinkProps } from "react-router";

export type Tone = "default" | "primary" | "quiet" | "danger" | "good";

export function cls(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

function buttonClass(tone: Tone, size: "md" | "sm", icon: boolean, extra?: string) {
  return cls(
    "k-btn",
    tone !== "default" && `k-btn--${tone}`,
    size === "sm" && "k-btn--sm",
    icon && "k-btn--icon",
    extra,
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: Tone;
  size?: "md" | "sm";
  /** A square button holding only an icon. Give it an aria-label. */
  icon?: boolean;
  busy?: boolean;
}

export function Button({
  tone = "default",
  size = "md",
  icon = false,
  busy = false,
  type = "button",
  className,
  disabled,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClass(tone, size, icon, className)}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...rest}
    >
      {busy ? <span className="k-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

export function ButtonLink({
  tone = "default",
  size = "md",
  className,
  ...rest
}: LinkProps & { tone?: Tone; size?: "md" | "sm" }) {
  return <Link className={buttonClass(tone, size, false, className)} {...rest} />;
}

/** An external link that looks like a button and opens in a new tab. */
export function ButtonAnchor({
  tone = "default",
  size = "md",
  href,
  children,
  newTab = true,
  download,
}: {
  tone?: Tone;
  size?: "md" | "sm";
  href: string;
  children: ReactNode;
  newTab?: boolean;
  download?: boolean;
}) {
  return (
    <a
      className={buttonClass(tone, size, false)}
      href={href}
      download={download || undefined}
      {...(newTab ? { target: "_blank", rel: "noreferrer" } : {})}
    >
      {children}
    </a>
  );
}
