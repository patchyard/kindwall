import { AlertTriangle, CircleAlert, Info, Star } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cls } from "./controls";

/** The marigold highlighter, for the one or two words that matter on a screen. */
export function Mark({ children }: { children: ReactNode }) {
  return <mark className="k-mark">{children}</mark>;
}

export function Panel({
  title,
  description,
  actions,
  children,
  id,
  className,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  id?: string;
  className?: string;
}) {
  const headingId = id ? `${id}-title` : undefined;
  return (
    <section className={cls("k-panel", className)} id={id} aria-labelledby={headingId}>
      {title ? (
        <header className="k-panel__head">
          <div>
            <h2 className="k-panel__title" id={headingId}>
              {title}
            </h2>
            {description ? <p className="k-panel__desc">{description}</p> : null}
          </div>
          {actions}
        </header>
      ) : null}
      <div className="k-panel__body">{children}</div>
    </section>
  );
}

export function Notice({
  tone = "info",
  children,
}: {
  tone?: "info" | "warn" | "error";
  children: ReactNode;
}) {
  const Icon = tone === "error" ? CircleAlert : tone === "warn" ? AlertTriangle : Info;
  return (
    <div
      className={cls("k-notice", tone !== "info" && `k-notice--${tone}`)}
      role={tone === "error" ? "alert" : undefined}
    >
      <Icon aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

export function Skeleton({
  height = 16,
  width = "100%",
}: {
  height?: number | string;
  width?: number | string;
}) {
  return <div className="k-skeleton" style={{ height, width }} aria-hidden="true" />;
}

export function Pill({
  tone,
  children,
  title,
}: {
  tone?: "pending" | "approved" | "rejected" | "accent";
  children: ReactNode;
  title?: string;
}) {
  return (
    <span className={cls("k-pill", tone && `k-pill--${tone}`)} title={title}>
      {children}
    </span>
  );
}

export function Empty({
  title,
  children,
  action,
}: {
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="k-empty">
      <h2 className="k-empty__title">{title}</h2>
      {children ? <div>{children}</div> : null}
      {action}
    </div>
  );
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0]?.[0] ?? "?";
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}

/** A photo, or the person's initials when there isn't one (or it fails to load). */
export function Avatar({
  name,
  src,
  size = 40,
}: {
  name: string;
  src?: string | null;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="k-avatar" style={{ width: size, height: size }} aria-hidden="true">
      {src && !failed ? (
        <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        initials(name)
      )}
    </span>
  );
}

export function Stars({ rating }: { rating: number }) {
  return (
    <span className="k-stars" role="img" aria-label={`Rated ${rating} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          aria-hidden="true"
          className={n > rating ? "is-off" : undefined}
          fill="currentColor"
          strokeWidth={0}
        />
      ))}
    </span>
  );
}
