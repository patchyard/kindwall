import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, ExternalLink, Plus } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { Link, useNavigate } from "react-router";
import type { Space } from "@kindwall/shared";
import {
  Button,
  ButtonAnchor,
  ButtonLink,
  CopyField,
  Empty,
  Field,
  Mark,
  Notice,
  Panel,
  Pill,
  Skeleton,
  TextInput,
} from "../../design";
import { ApiError, errorMessage, request } from "../../lib/api";
import { plural } from "../../lib/format";
import { canManage, keys, useSignedIn, useSpaces } from "../../lib/queries";
import { PageHead } from "../shell/Brand";

const MODE_LABELS: Record<Space["mode"], string> = {
  text: "Written",
  video: "Video",
  both: "Written or video",
};

export function SpacesPage() {
  const account = useSignedIn();
  const admin = canManage(account.workspace.role);
  const spaces = useSpaces();
  const client = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState("");

  const create = useMutation({
    mutationFn: () => request<Space>("/api/spaces", { json: { name } }),
    onSuccess: (space) => {
      client.setQueryData(keys.space(space.id), space);
      void client.invalidateQueries({ queryKey: keys.spaces });
      void client.invalidateQueries({ queryKey: keys.overview });
      navigate(`/spaces/${space.id}`);
    },
  });
  const nameError = create.error instanceof ApiError ? create.error.field("name") : undefined;

  return (
    <div className="page">
      <PageHead
        title={
          <>
            <Mark>Spaces</Mark>
          </>
        }
        description="A space is one product, service or event. It has its own collection page, form and settings."
      />

      {admin ? (
        <Panel title="New space">
          <form
            className="inline-form"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              create.mutate();
            }}
          >
            <Field label="Name" hint="Customers see it on the collection page." error={nameError}>
              {(w) => (
                <TextInput
                  {...w}
                  value={name}
                  maxLength={80}
                  placeholder="Acme Analytics"
                  onChange={(e) => setName(e.target.value)}
                />
              )}
            </Field>
            <Button type="submit" tone="primary" busy={create.isPending} disabled={!name.trim()}>
              <Plus aria-hidden="true" /> Create space
            </Button>
          </form>
          {create.error && !nameError ? (
            <Notice tone="error">{errorMessage(create.error)}</Notice>
          ) : null}
        </Panel>
      ) : null}

      {spaces.isPending ? (
        <div className="cards">
          <Skeleton height={180} />
          <Skeleton height={180} />
        </div>
      ) : spaces.isError ? (
        <Notice tone="error">{errorMessage(spaces.error)}</Notice>
      ) : spaces.data.length ? (
        <div className="cards">
          {spaces.data.map((space) => (
            <article
              key={space.id}
              className="space-card"
              style={{ "--brand": space.brandColor } as CSSProperties}
            >
              <header className="space-card__head">
                <h2 className="space-card__name">
                  <Link to={`/spaces/${space.id}`}>{space.name}</Link>
                </h2>
                {space.isOpen ? <Pill tone="approved">Collecting</Pill> : <Pill>Closed</Pill>}
              </header>
              <dl className="space-card__stats">
                <div>
                  <dt>Waiting</dt>
                  <dd>
                    <Link to={`/inbox?space=${space.id}`}>{space.counts.pending}</Link>
                  </dd>
                </div>
                <div>
                  <dt>Approved</dt>
                  <dd>{space.counts.approved}</dd>
                </div>
                <div>
                  <dt>Takes</dt>
                  <dd className="space-card__mode">{MODE_LABELS[space.mode]}</dd>
                </div>
              </dl>
              {space.autoApprove !== "off" ? (
                <p className="space-card__note">Approves some testimonials automatically.</p>
              ) : null}
              <CopyField label={`Collection link for ${space.name}`} value={space.collectUrl} />
              <div className="row">
                <ButtonAnchor size="sm" tone="quiet" href={space.collectUrl}>
                  <ExternalLink aria-hidden="true" /> Open page
                </ButtonAnchor>
                <ButtonLink size="sm" to={`/spaces/${space.id}`}>
                  Settings <ArrowRight aria-hidden="true" />
                </ButtonLink>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Empty title="No spaces yet">
          <p>
            {admin
              ? "Create one above. You'll get a link to send to customers straight away."
              : "Ask an admin of this workspace to create one."}
          </p>
        </Empty>
      )}
      <p className="page-foot">{spaces.data ? plural(spaces.data.length, "space") : null}</p>
    </div>
  );
}
