import { Check, Lock, Pencil, RotateCcw, Star, Trash2, X } from "lucide-react";
import { useId } from "react";
import { formatSeconds, IMPORT_SOURCE_LABELS, type Testimonial } from "@kindwall/shared";
import { Avatar, Button, Pill, Stars } from "../../design";
import { formatDate } from "../../lib/format";

export interface CardActions {
  setStatus: (status: Testimonial["status"]) => void;
  toggleFeatured: () => void;
  edit: () => void;
  remove?: (() => void) | undefined;
}

/** One testimonial in the inbox, like an index card with its actions along the bottom. */
export function TestimonialCard({
  t,
  selected,
  onSelect,
  actions,
  busy,
}: {
  t: Testimonial;
  selected: boolean;
  onSelect: (selected: boolean) => void;
  actions: CardActions;
  busy: boolean;
}) {
  const nameId = useId();
  const role = [t.authorTitle, t.authorCompany].filter(Boolean).join(", ");

  return (
    <article
      className="tcard"
      data-status={t.status}
      data-selected={selected || undefined}
      aria-labelledby={nameId}
      aria-busy={busy || undefined}
    >
      <label className="tcard__pick">
        <input
          type="checkbox"
          checked={selected}
          onChange={(e) => onSelect(e.target.checked)}
          aria-label={`Select testimonial from ${t.authorName}`}
        />
      </label>

      <div className="tcard__main">
        <header className="tcard__head">
          <Avatar name={t.authorName} src={t.avatarUrl} />
          <div className="tcard__who">
            <h3 className="tcard__name" id={nameId}>
              {t.authorUrl ? (
                <a href={t.authorUrl} target="_blank" rel="noreferrer noopener nofollow">
                  {t.authorName}
                </a>
              ) : (
                t.authorName
              )}
            </h3>
            {role ? <p className="tcard__role">{role}</p> : null}
          </div>
          <div className="tcard__flags">
            {t.featured ? (
              <Pill tone="pending" title="Shown first on walls sorted by featured">
                <Star aria-hidden="true" fill="currentColor" strokeWidth={0} /> Featured
              </Pill>
            ) : null}
            {t.bodyEdited ? (
              <Pill title="Someone in your workspace changed the wording">Edited</Pill>
            ) : null}
            {t.origin === "import" ? (
              <Pill tone="accent">
                Imported{t.source ? ` from ${IMPORT_SOURCE_LABELS[t.source]}` : ""}
              </Pill>
            ) : null}
          </div>
        </header>

        {t.rating ? <Stars rating={t.rating} /> : null}
        {t.body ? (
          <blockquote className="tcard__body">
            <p>{t.body}</p>
          </blockquote>
        ) : null}
        {t.video ? (
          <figure className="tcard__video">
            <video src={t.video.url} controls preload="metadata" playsInline />
            {t.video.durationSeconds ? (
              <figcaption>Video, {formatSeconds(t.video.durationSeconds)}</figcaption>
            ) : null}
          </figure>
        ) : null}

        <footer className="tcard__meta">
          <span>{t.spaceName}</span>
          <span aria-hidden="true">·</span>
          <time dateTime={t.date}>{formatDate(t.date)}</time>
          {t.authorEmail ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="tcard__email" title="Private: never shown on walls">
                <Lock aria-hidden="true" />
                <span className="k-sr">Private email: </span>
                {t.authorEmail}
              </span>
            </>
          ) : null}
          {t.sourceUrl ? (
            <>
              <span aria-hidden="true">·</span>
              <a href={t.sourceUrl} target="_blank" rel="noreferrer noopener">
                Original
              </a>
            </>
          ) : null}
          {t.tags.length ? (
            <span className="tcard__tags">
              {t.tags.map((tag) => (
                <span key={tag} className="tag">
                  #{tag}
                </span>
              ))}
            </span>
          ) : null}
        </footer>

        <div className="tcard__actions">
          {t.status !== "approved" ? (
            <Button
              size="sm"
              tone="good"
              disabled={busy}
              onClick={() => actions.setStatus("approved")}
            >
              <Check aria-hidden="true" /> Approve
            </Button>
          ) : null}
          {t.status !== "rejected" ? (
            <Button size="sm" disabled={busy} onClick={() => actions.setStatus("rejected")}>
              <X aria-hidden="true" /> Reject
            </Button>
          ) : null}
          {t.status !== "pending" ? (
            <Button
              size="sm"
              tone="quiet"
              disabled={busy}
              onClick={() => actions.setStatus("pending")}
            >
              <RotateCcw aria-hidden="true" /> Back to pending
            </Button>
          ) : null}
          <span className="tcard__spacer" />
          <Button
            size="sm"
            tone="quiet"
            icon
            aria-pressed={t.featured}
            aria-label="Featured"
            title={t.featured ? "Stop featuring" : "Feature"}
            disabled={busy}
            onClick={actions.toggleFeatured}
          >
            <Star aria-hidden="true" fill={t.featured ? "currentColor" : "none"} />
          </Button>
          <Button size="sm" tone="quiet" icon aria-label="Edit" title="Edit" onClick={actions.edit}>
            <Pencil aria-hidden="true" />
          </Button>
          {actions.remove ? (
            <Button
              size="sm"
              tone="quiet"
              icon
              aria-label="Delete"
              title="Delete"
              disabled={busy}
              onClick={actions.remove}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      </div>
    </article>
  );
}
