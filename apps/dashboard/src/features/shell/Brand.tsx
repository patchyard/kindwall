import type { ReactNode } from "react";

/** Two quote marks resting on a highlighter stroke. */
export function BrandGlyph({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="brand-glyph">
      <rect x="4" y="4" width="56" height="56" rx="15" fill="var(--k-ink)" />
      <path d="M13 41 51 31.5V41L13 50.5z" fill="#ffc83a" />
      <path
        d="M22 15c-4.4 1.6-7 5.5-7 10.6V35h10V25h-4.6c.3-2.6 1.8-4.4 4.3-5.4zm16 0c-4.4 1.6-7 5.5-7 10.6V35h10V25h-4.6c.3-2.6 1.8-4.4 4.3-5.4z"
        fill="var(--k-paper)"
      />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="wordmark">
      <BrandGlyph />
      <span className="wordmark__text">Kindwall</span>
    </span>
  );
}

/** The top of every dashboard page: a title, a line of explanation, and page actions. */
export function PageHead({
  title,
  description,
  actions,
  back,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: ReactNode;
}) {
  return (
    <header className="page-head">
      <div className="page-head__text">
        {back}
        <h1 className="page-head__title">{title}</h1>
        {description ? <p className="page-head__desc">{description}</p> : null}
      </div>
      {actions ? <div className="page-head__actions">{actions}</div> : null}
    </header>
  );
}
