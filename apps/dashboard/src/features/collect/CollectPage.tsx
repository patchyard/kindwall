import { useQuery } from "@tanstack/react-query";
import { CircleCheckBig, ImagePlus, PenLine, Video } from "lucide-react";
import { useEffect, useId, useMemo, useState, type CSSProperties, type FormEvent } from "react";
import { useParams } from "react-router";
import { fillLabel, type PublicSpace, type SubmissionReceipt } from "@kindwall/shared";
import { onAccent } from "@kindwall/widget";
import { Notice, Skeleton, useFollowSystemTheme } from "../../design";
import { ApiError, errorMessage, request } from "../../lib/api";
import { StarRating } from "./StarRating";
import { buildSubmission, fieldLabel, visibleParts, type RecordedVideo } from "./submission";
import { VideoRecorder } from "./VideoRecorder";

const REPO_URL = "https://github.com/patchyard/kindwall";

/** The page customers fill in. No account, no tracking, works on a phone. */
export function CollectPage() {
  useFollowSystemTheme();
  const { slug = "" } = useParams();
  const space = useQuery({
    queryKey: ["public-space", slug],
    queryFn: () => request<PublicSpace>(`/api/public/spaces/${encodeURIComponent(slug)}`),
    retry: false,
    staleTime: Infinity,
  });
  const [receipt, setReceipt] = useState<SubmissionReceipt | null>(null);

  useEffect(() => {
    if (space.data) document.title = `${space.data.headline} · ${space.data.name}`;
  }, [space.data]);

  const brand = space.data?.brandColor ?? "#5b3fd6";
  const style = useMemo(
    () => ({ "--brand": brand, "--on-brand": onAccent(brand) }) as CSSProperties,
    [brand],
  );
  const missing = space.error instanceof ApiError && space.error.status === 404;

  return (
    <div className="collect" style={style}>
      <main className="collect__sheet" id="main">
        {space.isPending ? (
          <div className="stack" aria-busy="true">
            <Skeleton height={20} width="30%" />
            <Skeleton height={34} width="80%" />
            <Skeleton height={140} />
          </div>
        ) : space.isError ? (
          <div className="collect__state">
            <h1 className="collect__title">
              {missing ? "This page doesn't exist" : "This page didn't load"}
            </h1>
            <p className="collect__muted">
              {missing
                ? "Check the link you were sent. It may have been changed."
                : errorMessage(space.error)}
            </p>
          </div>
        ) : receipt ? (
          <ThankYou receipt={receipt} name={space.data.name} />
        ) : !space.data.isOpen ? (
          <div className="collect__state">
            <SpaceMasthead space={space.data} />
            <h1 className="collect__title">
              {space.data.name} isn't collecting testimonials right now
            </h1>
            <p className="collect__muted">
              Thank you for thinking of them. Please try again later.
            </p>
          </div>
        ) : (
          <CollectForm
            space={space.data}
            onSent={setReceipt}
            onExpired={() => void space.refetch()}
          />
        )}
      </main>
      <p className="collect__credit">
        <a href={REPO_URL} target="_blank" rel="noreferrer">
          Powered by Kindwall
        </a>
      </p>
    </div>
  );
}

function SpaceMasthead({ space }: { space: PublicSpace }) {
  return space.logoUrl ? (
    <img className="collect__logo" src={space.logoUrl} alt={space.name} />
  ) : (
    <p className="collect__eyebrow">{space.name}</p>
  );
}

function ThankYou({ receipt, name }: { receipt: SubmissionReceipt; name: string }) {
  useEffect(() => {
    if (!receipt.redirectUrl) return;
    const target = receipt.redirectUrl;
    const id = window.setTimeout(() => window.location.assign(target), 4000);
    return () => window.clearTimeout(id);
  }, [receipt.redirectUrl]);
  return (
    <div className="collect__state collect__thanks" role="status">
      <CircleCheckBig className="collect__thanks-icon" aria-hidden="true" />
      <h1 className="collect__title">{receipt.thankYouMessage}</h1>
      <p className="collect__muted">Your testimonial for {name} has been sent.</p>
      {receipt.redirectUrl ? (
        <a className="brand-btn" href={receipt.redirectUrl}>
          Continue
        </a>
      ) : null}
    </div>
  );
}

function CollectForm({
  space,
  onSent,
  onExpired,
}: {
  space: PublicSpace;
  onSent: (receipt: SubmissionReceipt) => void;
  onExpired: () => void;
}) {
  const l = space.labels;
  const f = space.fields;
  const ids = useId();
  const [tab, setTab] = useState<"text" | "video">(space.mode === "video" ? "video" : "text");
  const [rating, setRating] = useState<number | null>(null);
  const [video, setVideo] = useState<RecordedVideo | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [bodyLength, setBodyLength] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const parts = visibleParts(space.mode, tab);

  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo);
    },
    [photo],
  );

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = buildSubmission(new FormData(e.currentTarget), {
      formToken: space.formToken,
      rating,
      parts,
      video,
    });
    setSending(true);
    setErrors({});
    setProblem(null);
    try {
      const receipt = await request<SubmissionReceipt>(
        `/api/public/spaces/${encodeURIComponent(space.slug)}/testimonials`,
        { form: data },
      );
      onSent(receipt);
      window.scrollTo({ top: 0 });
    } catch (error) {
      if (error instanceof ApiError) {
        setErrors(error.fields);
        setProblem(
          Object.keys(error.fields).length ? "Check the highlighted fields." : error.message,
        );
        if (error.code === "form_expired") onExpired();
      } else {
        setProblem("Something went wrong. Try again.");
      }
    } finally {
      setSending(false);
    }
  };

  const id = (name: string) => `${ids}-${name}`;
  const error = (name: string) =>
    errors[name] ? (
      <p className="k-field__error" id={id(`${name}-error`)}>
        {errors[name]}
      </p>
    ) : null;
  const invalid = (name: string) =>
    errors[name] ? { "aria-invalid": true as const, "aria-describedby": id(`${name}-error`) } : {};

  return (
    <form className="collect__form" onSubmit={submit} noValidate>
      <header className="collect__head">
        <SpaceMasthead space={space} />
        <h1 className="collect__title">{space.headline}</h1>
        {space.message ? <p className="collect__message">{space.message}</p> : null}
        {space.questions.length ? (
          <ul className="collect__questions">
            {space.questions.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
        ) : null}
      </header>

      {space.mode === "both" ? (
        <div className="collect__tabs" role="tablist" aria-label="How would you like to share?">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "text"}
            onClick={() => setTab("text")}
          >
            <PenLine aria-hidden="true" /> Write
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "video"}
            onClick={() => setTab("video")}
          >
            <Video aria-hidden="true" /> {l.video}
          </button>
        </div>
      ) : null}

      {f.rating !== "hidden" ? (
        <StarRating
          legend={fieldLabel(l.rating, f.rating, l.optional)}
          value={rating}
          onChange={setRating}
          required={f.rating === "required"}
          error={errors.rating}
        />
      ) : null}

      {parts.text ? (
        <div className="collect-field">
          <label className="collect-label" htmlFor={id("body")}>
            {l.body}
          </label>
          <textarea
            id={id("body")}
            name="body"
            className="collect-input collect-input--area"
            rows={6}
            maxLength={space.limits.bodyMax}
            placeholder={l.bodyPlaceholder}
            onChange={(e) => setBodyLength(e.target.value.length)}
            {...invalid("body")}
          />
          <p className="collect-counter" aria-live="off">
            {bodyLength} / {space.limits.bodyMax}
          </p>
          {error("body")}
        </div>
      ) : null}

      {parts.video ? (
        <div className="collect-field">
          <VideoRecorder
            label={l.video}
            hint={fillLabel(l.videoHint, { seconds: space.maxVideoSeconds })}
            maxSeconds={space.maxVideoSeconds}
            maxBytes={space.limits.maxVideoBytes}
            value={video}
            onChange={setVideo}
          />
          {error("video")}
          {space.mode === "both" ? (
            <button type="button" className="text-btn" onClick={() => setTab("text")}>
              {l.orText}
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="collect-grid">
        <div className="collect-field">
          <label className="collect-label" htmlFor={id("name")}>
            {l.name}
          </label>
          <input
            id={id("name")}
            name="authorName"
            className="collect-input"
            autoComplete="name"
            maxLength={80}
            required
            {...invalid("authorName")}
          />
          {error("authorName")}
        </div>
        {f.email !== "hidden" ? (
          <div className="collect-field">
            <label className="collect-label" htmlFor={id("email")}>
              {fieldLabel(l.email, f.email, l.optional)}
            </label>
            <input
              id={id("email")}
              name="authorEmail"
              type="email"
              className="collect-input"
              autoComplete="email"
              required={f.email === "required"}
              {...invalid("authorEmail")}
            />
            <p className="collect-hint">{l.emailHint}</p>
            {error("authorEmail")}
          </div>
        ) : null}
        {f.title !== "hidden" ? (
          <>
            <div className="collect-field">
              <label className="collect-label" htmlFor={id("title")}>
                {fieldLabel(l.title, f.title, l.optional)}
              </label>
              <input
                id={id("title")}
                name="authorTitle"
                className="collect-input"
                autoComplete="organization-title"
                maxLength={120}
                required={f.title === "required"}
                {...invalid("authorTitle")}
              />
              {error("authorTitle")}
            </div>
            <div className="collect-field">
              <label className="collect-label" htmlFor={id("company")}>
                {fieldLabel(l.company, "optional", l.optional)}
              </label>
              <input
                id={id("company")}
                name="authorCompany"
                className="collect-input"
                autoComplete="organization"
                maxLength={120}
                {...invalid("authorCompany")}
              />
              {error("authorCompany")}
            </div>
          </>
        ) : null}
        {f.website !== "hidden" ? (
          <div className="collect-field">
            <label className="collect-label" htmlFor={id("website")}>
              {fieldLabel(l.website, f.website, l.optional)}
            </label>
            <input
              id={id("website")}
              name="authorUrl"
              type="url"
              className="collect-input"
              placeholder="https://"
              required={f.website === "required"}
              {...invalid("authorUrl")}
            />
            {error("authorUrl")}
          </div>
        ) : null}
      </div>

      {f.photo !== "hidden" ? (
        <div className="collect-field">
          <span className="collect-label" id={id("photo-label")}>
            {fieldLabel(l.photo, f.photo, l.optional)}
          </span>
          <label className="photo-pick">
            {photo ? <img src={photo} alt="" /> : <ImagePlus aria-hidden="true" />}
            <span>{photo ? "Choose a different photo" : "Choose a photo"}</span>
            <input
              name="avatar"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="k-sr"
              aria-describedby={id("photo-label")}
              onChange={(e) => {
                const file = e.target.files?.[0];
                setPhoto(file ? URL.createObjectURL(file) : null);
              }}
            />
          </label>
          {error("avatar")}
        </div>
      ) : null}

      {/* A trap for bots: hidden from people and from screen readers. */}
      <div className="collect__trap" aria-hidden="true">
        <label>
          Leave this empty
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <label className="consent">
        <input type="checkbox" name="consent" value="true" {...invalid("consent")} />
        <span>{space.consentText}</span>
      </label>
      {error("consent")}

      {problem ? <Notice tone="error">{problem}</Notice> : null}

      <button type="submit" className="brand-btn brand-btn--wide" disabled={sending}>
        {sending ? "Sending…" : l.submit}
      </button>
    </form>
  );
}
