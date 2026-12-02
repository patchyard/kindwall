import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import {
  IMPORT_SOURCE_LABELS,
  IMPORT_SOURCES,
  LIMITS,
  type Space,
  type Testimonial,
} from "@kindwall/shared";
import { Button, Dialog, Field, Notice, Select, TextArea, TextInput, useToast } from "../../design";
import { ApiError, errorMessage, request } from "../../lib/api";
import { parseTags } from "../../lib/format";
import { useRefreshInbox } from "../../lib/queries";

function useErrors(error: unknown) {
  const fields = error instanceof ApiError ? error.fields : {};
  const general = error && !Object.keys(fields).length ? errorMessage(error) : null;
  return { fields, general };
}

/** Fix a typo, add tags, correct the author's details. */
export function EditDialog({ t, onClose }: { t: Testimonial; onClose: () => void }) {
  const refresh = useRefreshInbox();
  const toast = useToast();
  const [body, setBody] = useState(t.body ?? "");
  const [rating, setRating] = useState(t.rating ? String(t.rating) : "");
  const [authorName, setAuthorName] = useState(t.authorName);
  const [authorTitle, setAuthorTitle] = useState(t.authorTitle ?? "");
  const [authorCompany, setAuthorCompany] = useState(t.authorCompany ?? "");
  const [authorUrl, setAuthorUrl] = useState(t.authorUrl ?? "");
  const [tags, setTags] = useState(t.tags.join(", "));

  const save = useMutation({
    mutationFn: () => {
      const changes: Record<string, unknown> = {
        rating: rating ? Number(rating) : null,
        authorName,
        authorTitle: authorTitle.trim() || null,
        authorCompany: authorCompany.trim() || null,
        authorUrl: authorUrl.trim() || null,
        tags: parseTags(tags),
      };
      if (body.trim() && body !== (t.body ?? "")) changes.body = body;
      return request<Testimonial>(`/api/testimonials/${t.id}`, { method: "PATCH", json: changes });
    },
    onSuccess: () => {
      refresh();
      toast.ok("Saved.");
      onClose();
    },
  });
  const { fields, general } = useErrors(save.error);

  return (
    <Dialog
      title="Edit testimonial"
      description={
        t.body ? "Changing the wording marks it as edited, so you always know." : undefined
      }
      onClose={onClose}
      onSubmit={() => save.mutate()}
      wide
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" tone="primary" busy={save.isPending}>
            Save changes
          </Button>
        </>
      }
    >
      {general ? <Notice tone="error">{general}</Notice> : null}
      {t.body !== null || t.video === null ? (
        <Field label="Testimonial" error={fields.body}>
          {(w) => (
            <TextArea
              {...w}
              rows={6}
              maxLength={LIMITS.bodyMax}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          )}
        </Field>
      ) : null}
      <div className="grid-2">
        <Field label="Author" error={fields.authorName}>
          {(w) => (
            <TextInput
              {...w}
              value={authorName}
              maxLength={80}
              onChange={(e) => setAuthorName(e.target.value)}
            />
          )}
        </Field>
        <Field label="Rating" error={fields.rating}>
          {(w) => (
            <Select {...w} value={rating} onChange={(e) => setRating(e.target.value)}>
              <option value="">No rating</option>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "star" : "stars"}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Job title" optional error={fields.authorTitle}>
          {(w) => (
            <TextInput
              {...w}
              value={authorTitle}
              maxLength={120}
              onChange={(e) => setAuthorTitle(e.target.value)}
            />
          )}
        </Field>
        <Field label="Company" optional error={fields.authorCompany}>
          {(w) => (
            <TextInput
              {...w}
              value={authorCompany}
              maxLength={120}
              onChange={(e) => setAuthorCompany(e.target.value)}
            />
          )}
        </Field>
      </div>
      <Field
        label="Link"
        optional
        hint="Their website or profile. Walls can link the name to it."
        error={fields.authorUrl}
      >
        {(w) => (
          <TextInput
            {...w}
            type="url"
            placeholder="https://"
            value={authorUrl}
            onChange={(e) => setAuthorUrl(e.target.value)}
          />
        )}
      </Field>
      <Field
        label="Tags"
        optional
        hint="Separate with commas. Walls can show only some tags."
        error={fields.tags}
      >
        {(w) => (
          <TextInput
            {...w}
            value={tags}
            placeholder="pricing, onboarding"
            onChange={(e) => setTags(e.target.value)}
          />
        )}
      </Field>
    </Dialog>
  );
}

/** Add a testimonial you already have, from a review site, a tweet or an email. */
export function ImportDialog({ spaces, onClose }: { spaces: Space[]; onClose: () => void }) {
  const refresh = useRefreshInbox();
  const toast = useToast();
  const [form, setForm] = useState<HTMLFormElement | null>(null);

  const save = useMutation({
    mutationFn: () => {
      const data = new FormData(form ?? undefined);
      const avatar = data.get("avatar");
      if (avatar instanceof File && avatar.size === 0) data.delete("avatar");
      for (const [key, value] of [...data.entries()]) {
        if (typeof value === "string" && value.trim() === "") data.delete(key);
      }
      return request<Testimonial>("/api/testimonials/import", { form: data });
    },
    onSuccess: () => {
      refresh();
      toast.ok("Imported. It's approved and ready for your walls.");
      onClose();
    },
  });
  const { fields, general } = useErrors(save.error);

  return (
    <Dialog
      title="Import a testimonial"
      description="Paste praise you already have. Imported testimonials are approved straight away."
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button tone="primary" busy={save.isPending} onClick={() => save.mutate()}>
            Import
          </Button>
        </>
      }
    >
      <form
        ref={setForm}
        className="stack"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        {general ? <Notice tone="error">{general}</Notice> : null}
        <Field label="Space" error={fields.spaceId}>
          {(w) => (
            <Select {...w} name="spaceId" defaultValue={spaces[0]?.id}>
              {spaces.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Testimonial" error={fields.body}>
          {(w) => <TextArea {...w} name="body" rows={5} maxLength={LIMITS.bodyMax} />}
        </Field>
        <div className="grid-2">
          <Field label="Author" error={fields.authorName}>
            {(w) => <TextInput {...w} name="authorName" maxLength={80} />}
          </Field>
          <Field label="Rating" optional error={fields.rating}>
            {(w) => (
              <Select {...w} name="rating" defaultValue="">
                <option value="">No rating</option>
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? "star" : "stars"}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Job title" optional error={fields.authorTitle}>
            {(w) => <TextInput {...w} name="authorTitle" maxLength={120} />}
          </Field>
          <Field label="Company" optional error={fields.authorCompany}>
            {(w) => <TextInput {...w} name="authorCompany" maxLength={120} />}
          </Field>
          <Field label="Where it was posted" error={fields.source}>
            {(w) => (
              <Select {...w} name="source" defaultValue="other">
                {IMPORT_SOURCES.map((source) => (
                  <option key={source} value={source}>
                    {IMPORT_SOURCE_LABELS[source]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Date" optional error={fields.date}>
            {(w) => <TextInput {...w} name="date" type="date" />}
          </Field>
        </div>
        <Field label="Link to the original" optional error={fields.sourceUrl}>
          {(w) => <TextInput {...w} name="sourceUrl" type="url" placeholder="https://" />}
        </Field>
        <Field label="Author's link" optional error={fields.authorUrl}>
          {(w) => <TextInput {...w} name="authorUrl" type="url" placeholder="https://" />}
        </Field>
        <Field label="Photo" optional hint="PNG, JPEG or WebP." error={fields.avatar}>
          {(w) => (
            <input {...w} name="avatar" type="file" accept="image/png,image/jpeg,image/webp" />
          )}
        </Field>
      </form>
    </Dialog>
  );
}
