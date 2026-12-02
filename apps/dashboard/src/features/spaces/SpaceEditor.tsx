import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink, ImageUp, RefreshCw, Send, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  AUTO_APPROVE_LABELS,
  AUTO_APPROVE_RULES,
  DEFAULT_FORM_LABELS,
  LIMITS,
  type AutoApproveRule,
  type FieldMode,
  type Space,
  type SpaceMode,
  type WebhookTestResult,
} from "@kindwall/shared";
import {
  Button,
  ButtonAnchor,
  Choice,
  ConfirmDialog,
  CopyField,
  Field,
  Notice,
  Panel,
  Select,
  Skeleton,
  Switch,
  TextArea,
  TextInput,
  useToast,
} from "../../design";
import { ApiError, errorMessage, request } from "../../lib/api";
import { canManage, keys, useServerConfig, useSignedIn } from "../../lib/queries";
import { PageHead } from "../shell/Brand";
import {
  errorFor,
  formToSettings,
  LABEL_KEYS,
  LABEL_NAMES,
  spaceToForm,
  type SpaceForm,
} from "./spaceForm";

const FIELD_ROWS: Array<{ key: keyof SpaceForm; label: string; hint: string }> = [
  { key: "fieldRating", label: "Star rating", hint: "1 to 5 stars. Walls can show only the best." },
  { key: "fieldPhoto", label: "Photo", hint: "A face makes a testimonial more believable." },
  {
    key: "fieldTitle",
    label: "Job title and company",
    hint: "Required makes the job title required.",
  },
  { key: "fieldEmail", label: "Email", hint: "Private: only your workspace sees it." },
  {
    key: "fieldWebsite",
    label: "Website or profile link",
    hint: "Walls can link the author's name to it.",
  },
];

const FIELD_MODE_OPTIONS: Array<{ value: FieldMode; label: string }> = [
  { value: "hidden", label: "Hidden" },
  { value: "optional", label: "Optional" },
  { value: "required", label: "Required" },
];

export function SpaceEditorPage() {
  const { id = "" } = useParams();
  const space = useQuery({
    queryKey: keys.space(id),
    queryFn: () => request<Space>(`/api/spaces/${id}`),
  });

  if (space.isPending) {
    return (
      <div className="page page--narrow">
        <Skeleton height={44} width="50%" />
        <Skeleton height={320} />
      </div>
    );
  }
  if (space.isError) {
    return (
      <div className="page page--narrow">
        <Notice tone="error">
          {space.error instanceof ApiError && space.error.status === 404
            ? "This space doesn't exist, or it belongs to another workspace."
            : errorMessage(space.error)}{" "}
          <Link to="/spaces">Back to spaces</Link>
        </Notice>
      </div>
    );
  }
  return <SpaceEditor key={space.data.id} space={space.data} />;
}

function SpaceEditor({ space }: { space: Space }) {
  const account = useSignedIn();
  const admin = canManage(account.workspace.role);
  const server = useServerConfig();
  const client = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();

  const [saved, setSaved] = useState(() => spaceToForm(space));
  const [form, setForm] = useState(saved);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(saved), [form, saved]);
  const videoOff = server.data ? !server.data.videoEnabled : false;
  const emailOff = server.data ? !server.data.emailEnabled : false;

  const set = <K extends keyof SpaceForm>(key: K, value: SpaceForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  // Leaving with unsaved changes asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const applySpace = (next: Space, resetForm: boolean) => {
    client.setQueryData(keys.space(next.id), next);
    void client.invalidateQueries({ queryKey: keys.spaces, exact: true });
    if (resetForm) {
      const nextForm = spaceToForm(next);
      setSaved(nextForm);
      setForm(nextForm);
    }
  };

  const save = useMutation({
    mutationFn: () =>
      request<Space>(`/api/spaces/${space.id}`, { method: "PUT", json: formToSettings(form) }),
    onSuccess: (next) => {
      applySpace(next, true);
      toast.ok("Saved.");
    },
    onError: (error) => {
      if (!(error instanceof ApiError && Object.keys(error.fields).length))
        toast.error(errorMessage(error));
    },
  });
  const fields = save.error instanceof ApiError ? save.error.fields : {};

  const uploadLogo = useMutation({
    mutationFn: (file: File) => {
      const data = new FormData();
      data.set("file", file);
      return request<Space>(`/api/spaces/${space.id}/logo`, { method: "PUT", form: data });
    },
    onSuccess: (next) => {
      applySpace(next, false);
      toast.ok("Logo updated.");
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const removeLogo = useMutation({
    mutationFn: () => request<Space>(`/api/spaces/${space.id}/logo`, { method: "DELETE" }),
    onSuccess: (next) => applySpace(next, false),
    onError: (error) => toast.error(errorMessage(error)),
  });

  const testWebhook = useMutation({
    mutationFn: () =>
      request<WebhookTestResult>(`/api/spaces/${space.id}/webhook/test`, { method: "POST" }),
    onSuccess: (result) => {
      if (result.ok) toast.ok(`Delivered. Your endpoint answered ${result.status}.`);
      else toast.error(result.error ?? "The test event wasn't delivered.");
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const rotateSecret = useMutation({
    mutationFn: () => request<Space>(`/api/spaces/${space.id}/webhook/secret`, { method: "POST" }),
    onSuccess: (next) => {
      applySpace(next, false);
      toast.ok("New secret created. The old one no longer works.");
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const remove = useMutation({
    mutationFn: () => request<void>(`/api/spaces/${space.id}`, { method: "DELETE" }),
    onSuccess: () => {
      client.removeQueries({ queryKey: keys.space(space.id) });
      void client.invalidateQueries({ queryKey: keys.spaces });
      void client.invalidateQueries({ queryKey: keys.walls });
      void client.invalidateQueries({ queryKey: keys.overview });
      void client.invalidateQueries({ queryKey: keys.testimonials });
      toast.ok(`Deleted ${space.name}.`);
      navigate("/spaces");
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  // The query cache holds the latest copy (logo, secret); the parent re-renders us with it.
  const current = space;
  const readOnly = !admin;

  return (
    <div className="page page--narrow">
      <PageHead
        back={
          <Link to="/spaces" className="back">
            <ArrowLeft aria-hidden="true" /> Spaces
          </Link>
        }
        title={space.name}
        description="Everything about the collection page: what it asks, what it says, and what happens next."
        actions={
          <ButtonAnchor href={current.collectUrl}>
            <ExternalLink aria-hidden="true" /> Open collection page
          </ButtonAnchor>
        }
      />
      <CopyField label="Collection link" value={current.collectUrl} className="hero-copy" />
      {readOnly ? <Notice>Only owners and admins can change a space's settings.</Notice> : null}

      <form
        className="editor"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (dirty && !readOnly) save.mutate();
        }}
      >
        <fieldset className="editor__fields" disabled={readOnly}>
          <Panel title="Collection page" description="What customers see when they open your link.">
            <div className="grid-2">
              <Field label="Name" error={fields.name}>
                {(w) => (
                  <TextInput
                    {...w}
                    value={form.name}
                    maxLength={LIMITS.nameMax}
                    onChange={(e) => set("name", e.target.value)}
                  />
                )}
              </Field>
              <Field
                label="Link"
                hint="Changing it breaks links you've already sent."
                error={fields.slug}
              >
                {(w) => (
                  <div className="k-prefixed">
                    <span className="k-prefixed__pre">/c/</span>
                    <TextInput
                      {...w}
                      className="k-input--mono"
                      value={form.slug}
                      maxLength={50}
                      onChange={(e) => set("slug", e.target.value.toLowerCase())}
                    />
                  </div>
                )}
              </Field>
            </div>
            <Field label="Headline" error={fields.headline}>
              {(w) => (
                <TextInput
                  {...w}
                  value={form.headline}
                  maxLength={LIMITS.headlineMax}
                  onChange={(e) => set("headline", e.target.value)}
                />
              )}
            </Field>
            <Field
              label="Message"
              optional
              hint="A short note under the headline."
              error={fields.message}
            >
              {(w) => (
                <TextArea
                  {...w}
                  rows={3}
                  value={form.message}
                  maxLength={LIMITS.messageMax}
                  onChange={(e) => set("message", e.target.value)}
                />
              )}
            </Field>
            <div className="field-group">
              <p className="k-field__label">Questions to prompt them</p>
              <p className="k-field__hint">Up to three. Good questions get specific answers.</p>
              {form.questions.map((q, i) => (
                <TextInput
                  key={i}
                  aria-label={`Question ${i + 1}`}
                  aria-invalid={errorFor(fields, `questions.${i}`) ? true : undefined}
                  value={q}
                  maxLength={LIMITS.questionMax}
                  placeholder={
                    i === 0 ? "What were you trying to do before you found us?" : "Optional"
                  }
                  onChange={(e) => {
                    const next = [...form.questions] as SpaceForm["questions"];
                    next[i] = e.target.value;
                    set("questions", next);
                  }}
                />
              ))}
              {errorFor(fields, "questions") ? (
                <p className="k-field__error">{errorFor(fields, "questions")}</p>
              ) : null}
            </div>
            <div className="grid-2">
              <Field
                label="Brand colour"
                hint="Buttons and stars on the form."
                error={fields.brandColor}
              >
                {(w) => (
                  <div className="color-input">
                    <input
                      type="color"
                      aria-label="Pick the brand colour"
                      value={/^#[0-9a-f]{6}$/i.test(form.brandColor) ? form.brandColor : "#5b3fd6"}
                      onChange={(e) => set("brandColor", e.target.value)}
                    />
                    <TextInput
                      {...w}
                      className="k-input--mono"
                      value={form.brandColor}
                      maxLength={7}
                      onChange={(e) => set("brandColor", e.target.value)}
                    />
                  </div>
                )}
              </Field>
              <div className="k-field">
                <span className="k-field__label">Logo</span>
                <div className="logo-row">
                  {current.logoUrl ? (
                    <img
                      className="logo-row__img"
                      src={current.logoUrl}
                      alt={`${space.name} logo`}
                    />
                  ) : (
                    <span className="logo-row__none">
                      No logo. The space's name is shown instead.
                    </span>
                  )}
                  <label className="k-btn k-btn--sm file-btn">
                    <ImageUp aria-hidden="true" /> {current.logoUrl ? "Replace" : "Upload"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="k-sr"
                      disabled={readOnly || uploadLogo.isPending}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) uploadLogo.mutate(file);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  {current.logoUrl ? (
                    <Button
                      size="sm"
                      tone="quiet"
                      busy={removeLogo.isPending}
                      onClick={() => removeLogo.mutate()}
                    >
                      Remove
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>
            <Switch
              title="Collecting testimonials"
              hint="Turn off to close the page. People who open the link see a polite note instead."
              checked={form.isOpen}
              onChange={(v) => set("isOpen", v)}
            />
          </Panel>

          <Panel
            title="What people can send"
            description={
              videoOff ? "Video is turned off on this server (MAX_VIDEO_BYTES=0)." : undefined
            }
          >
            <Choice<SpaceMode>
              label="Format"
              value={form.mode}
              onChange={(v) => set("mode", v)}
              options={[
                { value: "text", label: "Text" },
                { value: "video", label: "Video", disabled: videoOff },
                { value: "both", label: "Text or video", disabled: videoOff },
              ]}
            />
            {fields.mode ? <p className="k-field__error">{fields.mode}</p> : null}
            {form.mode !== "text" ? (
              <Field
                label="Longest video, in seconds"
                hint={`${LIMITS.videoSecondsMin} to ${LIMITS.videoSecondsMax}. Shorter videos get watched to the end.`}
                error={fields.maxVideoSeconds}
                className="narrow-field"
              >
                {(w) => (
                  <TextInput
                    {...w}
                    type="number"
                    min={LIMITS.videoSecondsMin}
                    max={LIMITS.videoSecondsMax}
                    step={5}
                    value={form.maxVideoSeconds}
                    onChange={(e) => set("maxVideoSeconds", Number(e.target.value))}
                  />
                )}
              </Field>
            ) : null}
          </Panel>

          <Panel
            title="Fields"
            description="The author's name is always asked for. Choose what else to ask."
          >
            <div className="field-modes">
              {FIELD_ROWS.map((row) => (
                <div key={row.key} className="field-modes__row">
                  <div>
                    <p className="field-modes__label">{row.label}</p>
                    <p className="k-field__hint">{row.hint}</p>
                  </div>
                  <Choice<FieldMode>
                    label={row.label}
                    value={form[row.key] as FieldMode}
                    onChange={(v) => set(row.key, v as never)}
                    options={FIELD_MODE_OPTIONS}
                  />
                </div>
              ))}
            </div>
          </Panel>

          <Panel
            title="Wording"
            description="Change any text on the form, or translate it. Leave a box empty to keep the default shown in it."
          >
            <details className="wording">
              <summary>Edit the form's text</summary>
              <div className="grid-2">
                {LABEL_KEYS.map((key) => (
                  <Field
                    key={key}
                    label={LABEL_NAMES[key]}
                    hint={key === "videoHint" ? "{seconds} becomes the time limit." : undefined}
                    error={errorFor(fields, `labels.${key}`)}
                  >
                    {(w) => (
                      <TextInput
                        {...w}
                        value={form.labels[key]}
                        placeholder={DEFAULT_FORM_LABELS[key]}
                        maxLength={LIMITS.labelMax}
                        onChange={(e) => set("labels", { ...form.labels, [key]: e.target.value })}
                      />
                    )}
                  </Field>
                ))}
              </div>
            </details>
          </Panel>

          <Panel title="Consent and thank-you">
            <Field
              label="Consent"
              hint="Shown next to the checkbox people tick before sending. Kept with each testimonial."
              error={fields.consentText}
            >
              {(w) => (
                <TextArea
                  {...w}
                  rows={3}
                  value={form.consentText}
                  maxLength={LIMITS.consentTextMax}
                  onChange={(e) => set("consentText", e.target.value)}
                />
              )}
            </Field>
            <Field label="Thank-you message" error={fields.thankYouMessage}>
              {(w) => (
                <TextArea
                  {...w}
                  rows={2}
                  value={form.thankYouMessage}
                  maxLength={LIMITS.thankYouMax}
                  onChange={(e) => set("thankYouMessage", e.target.value)}
                />
              )}
            </Field>
            <Field
              label="Then send them to"
              optional
              hint="A page on your site, a few seconds after the thank-you."
              error={fields.redirectUrl}
            >
              {(w) => (
                <TextInput
                  {...w}
                  type="url"
                  placeholder="https://"
                  value={form.redirectUrl}
                  onChange={(e) => set("redirectUrl", e.target.value)}
                />
              )}
            </Field>
          </Panel>

          <Panel title="Review">
            <Field
              label="Approve automatically"
              hint="Everything else waits in the inbox for you."
              error={fields.autoApprove}
              className="narrow-field"
            >
              {(w) => (
                <Select
                  {...w}
                  value={form.autoApprove}
                  onChange={(e) => set("autoApprove", e.target.value as AutoApproveRule)}
                >
                  {AUTO_APPROVE_RULES.map((rule) => (
                    <option key={rule} value={rule}>
                      {AUTO_APPROVE_LABELS[rule]}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </Panel>

          <Panel title="Notifications">
            <Switch
              title="Email the team about new testimonials"
              hint={
                emailOff
                  ? "Email isn't set up on this server (SMTP_URL), so nothing is sent yet."
                  : "Each person can turn these emails off in Settings."
              }
              checked={form.notifyByEmail}
              onChange={(v) => set("notifyByEmail", v)}
            />
            <Field
              label="Webhook URL"
              optional
              hint={
                <>
                  We POST JSON here when a testimonial arrives or is approved: for Slack, Zapier,
                  n8n or your own code. Each request is signed with the secret below.
                </>
              }
              error={fields.webhookUrl}
            >
              {(w) => (
                <TextInput
                  {...w}
                  type="url"
                  placeholder="https://hooks.example.com/kindwall"
                  value={form.webhookUrl}
                  onChange={(e) => set("webhookUrl", e.target.value)}
                />
              )}
            </Field>
            {current.webhookSecret ? (
              <div className="k-field">
                <span className="k-field__label">Signing secret</span>
                <CopyField label="Signing secret" value={current.webhookSecret} />
                <div className="row">
                  <Button
                    size="sm"
                    busy={testWebhook.isPending}
                    disabled={!current.webhookUrl || dirty}
                    title={dirty ? "Save your changes first" : undefined}
                    onClick={() => testWebhook.mutate()}
                  >
                    <Send aria-hidden="true" /> Send a test event
                  </Button>
                  <Button
                    size="sm"
                    tone="quiet"
                    busy={rotateSecret.isPending}
                    onClick={() => rotateSecret.mutate()}
                  >
                    <RefreshCw aria-hidden="true" /> New secret
                  </Button>
                </div>
              </div>
            ) : null}
          </Panel>
        </fieldset>

        {readOnly ? null : (
          <div className="savebar" role="region" aria-label="Save">
            <span className="savebar__state" aria-live="polite">
              {dirty ? "You have unsaved changes." : "All changes saved."}
            </span>
            {dirty ? (
              <Button tone="quiet" onClick={() => setForm(saved)}>
                Discard
              </Button>
            ) : null}
            <Button type="submit" tone="primary" busy={save.isPending} disabled={!dirty}>
              Save changes
            </Button>
          </div>
        )}
      </form>

      {admin ? (
        <DangerZone
          title="Delete this space"
          text="Deletes the collection page with all of its testimonials, photos, videos and walls. This can't be undone."
        >
          <Button tone="danger" onClick={() => setConfirmDelete(true)}>
            <Trash2 aria-hidden="true" /> Delete space
          </Button>
        </DangerZone>
      ) : null}

      {confirmDelete ? (
        <ConfirmDialog
          title={`Delete ${space.name}?`}
          confirmLabel="Delete space"
          busy={remove.isPending}
          onConfirm={() => remove.mutate()}
          onClose={() => setConfirmDelete(false)}
        >
          Its {space.counts.pending + space.counts.approved + space.counts.rejected} testimonials,
          their files, and every wall showing them are deleted too. Links to its collection page
          stop working.
        </ConfirmDialog>
      ) : null}
    </div>
  );
}

export function DangerZone({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <section className="danger" aria-label={title}>
      <div>
        <h2 className="danger__title">{title}</h2>
        <p className="danger__text">{text}</p>
      </div>
      {children}
    </section>
  );
}
