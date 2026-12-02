import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink, Monitor, Moon, Smartphone, Sun, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  LIMITS,
  WALL_FONTS,
  WALL_LAYOUT_LABELS,
  WALL_LAYOUTS,
  WALL_SORT_LABELS,
  WALL_SORTS,
  type PublicWall,
  type Wall,
  type WallFont,
  type WallLayout,
  type WallSort,
  type WallTheme,
} from "@kindwall/shared";
import { renderWall } from "@kindwall/widget";
import {
  Button,
  ButtonAnchor,
  Check,
  Choice,
  ConfirmDialog,
  CopyField,
  Field,
  Notice,
  Select,
  Skeleton,
  Switch,
  TextArea,
  TextInput,
  useToast,
} from "../../design";
import { ApiError, errorMessage, request } from "../../lib/api";
import { keys, useSpaces } from "../../lib/queries";
import { PageHead } from "../shell/Brand";
import { DangerZone } from "../spaces/SpaceEditor";
import { formToWallSettings, wallToForm, type WallForm } from "./wallForm";
import { WallThumb } from "./WallsPage";

const FONT_LABELS: Record<WallFont, string> = {
  inherit: "Your site's font",
  system: "System sans-serif",
  serif: "Serif",
  mono: "Monospace",
};

export function WallEditorPage() {
  const { id = "" } = useParams();
  const wall = useQuery({
    queryKey: keys.wall(id),
    queryFn: () => request<Wall>(`/api/walls/${id}`),
  });
  if (wall.isPending) {
    return (
      <div className="page">
        <Skeleton height={44} width="40%" />
        <Skeleton height={420} />
      </div>
    );
  }
  if (wall.isError) {
    return (
      <div className="page">
        <Notice tone="error">
          {wall.error instanceof ApiError && wall.error.status === 404
            ? "This wall doesn't exist, or it belongs to another workspace."
            : errorMessage(wall.error)}{" "}
          <Link to="/walls">Back to walls</Link>
        </Notice>
      </div>
    );
  }
  return <WallEditor key={wall.data.id} wall={wall.data} />;
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="wgroup" aria-label={title}>
      <h2 className="wgroup__title">{title}</h2>
      <div className="wgroup__body">{children}</div>
    </section>
  );
}

function WallEditor({ wall }: { wall: Wall }) {
  const client = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const spaces = useSpaces();
  const [saved, setSaved] = useState(() => wallToForm(wall));
  const [form, setForm] = useState(saved);
  const [page, setPage] = useState<"light" | "dark">("light");
  const [width, setWidth] = useState<"desktop" | "phone">("desktop");
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(saved), [form, saved]);

  const set = <K extends keyof WallForm>(key: K, value: WallForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Live preview: what the embed would show with the current (unsaved) settings.
  useEffect(() => {
    const controller = new AbortController();
    const id = window.setTimeout(async () => {
      try {
        const data = await request<PublicWall>("/api/walls/preview", {
          json: formToWallSettings(form),
          signal: controller.signal,
        });
        setPreviewError(null);
        if (hostRef.current) renderWall(hostRef.current, data, { preview: true, autoTheme: page });
      } catch (error) {
        if ((error as Error).name === "AbortError") return;
        setPreviewError(errorMessage(error));
      }
    }, 250);
    return () => {
      window.clearTimeout(id);
      controller.abort();
    };
  }, [form, page]);

  const save = useMutation({
    mutationFn: () =>
      request<Wall>(`/api/walls/${wall.id}`, { method: "PUT", json: formToWallSettings(form) }),
    onSuccess: (next) => {
      client.setQueryData(keys.wall(next.id), next);
      void client.invalidateQueries({ queryKey: keys.walls, exact: true });
      const nextForm = wallToForm(next);
      setSaved(nextForm);
      setForm(nextForm);
      toast.ok("Saved. Sites showing this wall update within a minute.");
    },
    onError: (error) => {
      if (!(error instanceof ApiError && Object.keys(error.fields).length))
        toast.error(errorMessage(error));
    },
  });
  const fields = save.error instanceof ApiError ? save.error.fields : {};

  const remove = useMutation({
    mutationFn: () => request<void>(`/api/walls/${wall.id}`, { method: "DELETE" }),
    onSuccess: () => {
      client.removeQueries({ queryKey: keys.wall(wall.id) });
      void client.invalidateQueries({ queryKey: keys.walls });
      toast.ok(`Deleted ${wall.name}. Sites embedding it now show nothing.`);
      navigate("/walls");
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const carouselLike = form.layout === "carousel" || form.layout === "spotlight";

  return (
    <div className="page page--wide">
      <PageHead
        back={
          <Link to="/walls" className="back">
            <ArrowLeft aria-hidden="true" /> Walls
          </Link>
        }
        title={wall.name}
        description={`Shows approved testimonials from ${wall.spaceName}.`}
        actions={
          <ButtonAnchor href={wall.publicUrl}>
            <ExternalLink aria-hidden="true" /> Public page
          </ButtonAnchor>
        }
      />

      <div className="wall-editor">
        <form
          className="wall-editor__form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (dirty) save.mutate();
          }}
        >
          <Group title="Basics">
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
              hint="Also the name in the embed code. Changing it breaks embeds already on sites."
              error={fields.slug}
            >
              {(w) => (
                <div className="k-prefixed">
                  <span className="k-prefixed__pre">/w/</span>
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
            <Field label="Space" error={fields.spaceId}>
              {(w) => (
                <Select
                  {...w}
                  value={form.spaceId}
                  onChange={(e) => set("spaceId", e.target.value)}
                >
                  {(spaces.data ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                  {spaces.data?.some((s) => s.id === form.spaceId) ? null : (
                    <option value={form.spaceId}>{wall.spaceName}</option>
                  )}
                </Select>
              )}
            </Field>
            <Field
              label="Heading"
              optional
              hint="Shown above the testimonials."
              error={fields.heading}
            >
              {(w) => (
                <TextInput
                  {...w}
                  value={form.heading}
                  maxLength={LIMITS.headingMax}
                  placeholder="Loved by teams like yours"
                  onChange={(e) => set("heading", e.target.value)}
                />
              )}
            </Field>
          </Group>

          <Group title="Layout">
            <fieldset className="layout-picker" role="radiogroup" aria-label="Layout">
              {WALL_LAYOUTS.map((layout) => (
                <label key={layout} className="layout-picker__opt">
                  <input
                    type="radio"
                    name="layout"
                    value={layout}
                    checked={form.layout === layout}
                    onChange={() => set("layout", layout as WallLayout)}
                  />
                  <WallThumb layout={layout} />
                  <span>{WALL_LAYOUT_LABELS[layout]}</span>
                </label>
              ))}
            </fieldset>
            {form.layout === "grid" || form.layout === "masonry" ? (
              <div className="k-field">
                <span className="k-field__label">Columns on wide screens</span>
                <Choice<string>
                  label="Columns on wide screens"
                  value={String(form.columns)}
                  onChange={(v) => set("columns", Number(v))}
                  options={["1", "2", "3", "4"].map((n) => ({ value: n, label: n }))}
                />
              </div>
            ) : null}
            {carouselLike ? (
              <Field
                label="Move on every"
                hint="Seconds. 0 means only when the visitor clicks. Pauses on hover and for reduced motion."
                error={fields.autoplaySeconds}
                className="narrow-field"
              >
                {(w) => (
                  <TextInput
                    {...w}
                    type="number"
                    min={0}
                    max={60}
                    value={form.autoplaySeconds}
                    onChange={(e) => set("autoplaySeconds", Number(e.target.value))}
                  />
                )}
              </Field>
            ) : null}
          </Group>

          <Group title="Style">
            <div className="k-field">
              <span className="k-field__label">Theme</span>
              <Choice<WallTheme>
                label="Theme"
                value={form.theme}
                onChange={(v) => set("theme", v)}
                options={[
                  { value: "auto", label: "Match the visitor" },
                  { value: "light", label: "Light" },
                  { value: "dark", label: "Dark" },
                ]}
              />
            </div>
            <div className="grid-2">
              <Field label="Font">
                {(w) => (
                  <Select
                    {...w}
                    value={form.font}
                    onChange={(e) => set("font", e.target.value as WallFont)}
                  >
                    {WALL_FONTS.map((f) => (
                      <option key={f} value={f}>
                        {FONT_LABELS[f]}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Corner roundness" hint={`${form.cardRadius}px`}>
                {(w) => (
                  <input
                    {...w}
                    type="range"
                    className="range"
                    min={0}
                    max={32}
                    value={form.cardRadius}
                    onChange={(e) => set("cardRadius", Number(e.target.value))}
                  />
                )}
              </Field>
            </div>
            <Switch
              title="Use the space's brand colour"
              hint="For stars, links and buttons."
              checked={form.accentColor === null}
              onChange={(on) => set("accentColor", on ? null : "#5b3fd6")}
            />
            {form.accentColor !== null ? (
              <Field label="Accent colour" error={fields.accentColor} className="narrow-field">
                {(w) => (
                  <div className="color-input">
                    <input
                      type="color"
                      aria-label="Pick the accent colour"
                      value={
                        /^#[0-9a-f]{6}$/i.test(form.accentColor ?? "")
                          ? (form.accentColor as string)
                          : "#5b3fd6"
                      }
                      onChange={(e) => set("accentColor", e.target.value)}
                    />
                    <TextInput
                      {...w}
                      className="k-input--mono"
                      value={form.accentColor ?? ""}
                      maxLength={7}
                      onChange={(e) => set("accentColor", e.target.value)}
                    />
                  </div>
                )}
              </Field>
            ) : null}
            <Switch
              title="Shadow under cards"
              checked={form.cardShadow}
              onChange={(v) => set("cardShadow", v)}
            />
          </Group>

          <Group title="Which testimonials">
            <div className="grid-2">
              <Field label="Order">
                {(w) => (
                  <Select
                    {...w}
                    value={form.sort}
                    onChange={(e) => set("sort", e.target.value as WallSort)}
                  >
                    {WALL_SORTS.map((s) => (
                      <option key={s} value={s}>
                        {WALL_SORT_LABELS[s]}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Lowest rating shown">
                {(w) => (
                  <Select
                    {...w}
                    value={form.minRating}
                    onChange={(e) => set("minRating", Number(e.target.value))}
                  >
                    <option value={0}>Any, including unrated</option>
                    {[3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} stars{n < 5 ? " and up" : " only"}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="At most" hint="Testimonials on the wall." error={fields.maxItems}>
                {(w) => (
                  <TextInput
                    {...w}
                    type="number"
                    min={1}
                    max={LIMITS.wallItemsMax}
                    value={form.maxItems}
                    onChange={(e) => set("maxItems", Number(e.target.value))}
                  />
                )}
              </Field>
              <Field
                label="Shorten after"
                hint="Characters, with “Read more”. 0 shows everything."
                error={fields.truncateChars}
              >
                {(w) => (
                  <TextInput
                    {...w}
                    type="number"
                    min={0}
                    max={LIMITS.truncateMax}
                    step={20}
                    value={form.truncateChars}
                    onChange={(e) => set("truncateChars", Number(e.target.value))}
                  />
                )}
              </Field>
            </div>
            <Field
              label="Only with these tags"
              optional
              hint="Separate with commas. Empty shows all."
              error={fields.tags}
            >
              {(w) => (
                <TextInput
                  {...w}
                  value={form.tags}
                  placeholder="pricing, onboarding"
                  onChange={(e) => set("tags", e.target.value)}
                />
              )}
            </Field>
            <div className="checks">
              <Check
                title="Featured only"
                checked={form.featuredOnly}
                onChange={(v) => set("featuredOnly", v)}
              />
              <Check
                title="Written testimonials"
                checked={form.includeText}
                onChange={(v) => set("includeText", v)}
              />
              <Check
                title="Videos"
                checked={form.includeVideo}
                onChange={(v) => set("includeVideo", v)}
              />
              <Check
                title="Imported testimonials"
                hint="Ones you added from other sites."
                checked={form.includeImported}
                onChange={(v) => set("includeImported", v)}
              />
            </div>
            {fields.includeText ? <p className="k-field__error">{fields.includeText}</p> : null}
          </Group>

          <Group title="Show on each card">
            <div className="checks checks--2">
              <Check
                title="Photo"
                checked={form.showAvatar}
                onChange={(v) => set("showAvatar", v)}
              />
              <Check
                title="Job title and company"
                checked={form.showAuthorTitle}
                onChange={(v) => set("showAuthorTitle", v)}
              />
              <Check
                title="Link on the name"
                checked={form.showAuthorLink}
                onChange={(v) => set("showAuthorLink", v)}
              />
              <Check
                title="Star rating"
                checked={form.showRating}
                onChange={(v) => set("showRating", v)}
              />
              <Check title="Date" checked={form.showDate} onChange={(v) => set("showDate", v)} />
              <Check
                title="Where it came from"
                hint="“via LinkedIn” on imports."
                checked={form.showSource}
                onChange={(v) => set("showSource", v)}
              />
            </div>
          </Group>

          <Group title="Below the wall">
            <Switch
              title="Ask visitors for their own testimonial"
              hint="A button linking to the space's collection page, while it's collecting."
              checked={form.showCollectLink}
              onChange={(v) => set("showCollectLink", v)}
            />
            {form.showCollectLink ? (
              <Field label="Button text" error={fields.collectLinkLabel} className="narrow-field">
                {(w) => (
                  <TextInput
                    {...w}
                    value={form.collectLinkLabel}
                    maxLength={LIMITS.buttonTextMax}
                    onChange={(e) => set("collectLinkLabel", e.target.value)}
                  />
                )}
              </Field>
            ) : null}
            <Switch
              title="Show “Collected with Kindwall”"
              hint="A small credit under the wall. Thank you for keeping it."
              checked={form.showBranding}
              onChange={(v) => set("showBranding", v)}
            />
          </Group>

          <Group title="Custom CSS">
            <Field
              label="CSS"
              optional
              hint="Applied inside the widget only. Style classes such as .kw-card, .kw-body and .kw-name."
              error={fields.customCss}
            >
              {(w) => (
                <TextArea
                  {...w}
                  className="k-input--mono"
                  rows={6}
                  spellCheck={false}
                  maxLength={LIMITS.customCssMax}
                  placeholder=".kw-card { border-width: 2px; }"
                  value={form.customCss}
                  onChange={(e) => set("customCss", e.target.value)}
                />
              )}
            </Field>
          </Group>

          <div className="savebar savebar--inline" role="region" aria-label="Save">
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
        </form>

        <section className="wall-editor__side" aria-label="Preview and embed code">
          <div className="preview-bar">
            <h2 className="wgroup__title">Live preview</h2>
            <div className="row">
              <Choice<"light" | "dark">
                label="Preview page colour"
                value={page}
                onChange={setPage}
                options={[
                  {
                    value: "light",
                    label: (
                      <>
                        <Sun aria-hidden="true" />
                        <span className="k-sr">Light page</span>
                      </>
                    ),
                  },
                  {
                    value: "dark",
                    label: (
                      <>
                        <Moon aria-hidden="true" />
                        <span className="k-sr">Dark page</span>
                      </>
                    ),
                  },
                ]}
              />
              <Choice<"desktop" | "phone">
                label="Preview width"
                value={width}
                onChange={setWidth}
                options={[
                  {
                    value: "desktop",
                    label: (
                      <>
                        <Monitor aria-hidden="true" />
                        <span className="k-sr">Desktop</span>
                      </>
                    ),
                  },
                  {
                    value: "phone",
                    label: (
                      <>
                        <Smartphone aria-hidden="true" />
                        <span className="k-sr">Phone</span>
                      </>
                    ),
                  },
                ]}
              />
            </div>
          </div>
          <div className="wall-preview" data-page={page} data-width={width}>
            <div ref={hostRef} className="wall-preview__host" />
          </div>
          {previewError ? <Notice tone="warn">Preview paused: {previewError}</Notice> : null}

          <div className="embed">
            <h2 className="wgroup__title">Add it to your site</h2>
            <p className="k-field__hint">
              Paste this where the wall should appear. It works in any HTML page, and in site
              builders that allow custom code.
            </p>
            <CopyField label="Embed code" value={wall.embedCode} multiline />
            <p className="k-field__hint">
              Or link to the hosted page: <a href={wall.publicUrl}>{wall.publicUrl}</a>
            </p>
          </div>

          <DangerZone
            title="Delete this wall"
            text="Sites embedding it will show nothing. Testimonials are kept."
          >
            <Button tone="danger" onClick={() => setConfirmDelete(true)}>
              <Trash2 aria-hidden="true" /> Delete wall
            </Button>
          </DangerZone>
        </section>
      </div>

      {confirmDelete ? (
        <ConfirmDialog
          title={`Delete ${wall.name}?`}
          confirmLabel="Delete wall"
          busy={remove.isPending}
          onConfirm={() => remove.mutate()}
          onClose={() => setConfirmDelete(false)}
        >
          The embed code and the hosted page stop working. The testimonials themselves stay in your
          inbox.
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
