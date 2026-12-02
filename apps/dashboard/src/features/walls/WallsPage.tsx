import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, ExternalLink, Plus } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { WALL_LAYOUT_LABELS, type Wall } from "@kindwall/shared";
import {
  Button,
  ButtonAnchor,
  ButtonLink,
  Empty,
  Field,
  Mark,
  Notice,
  Panel,
  Pill,
  Select,
  Skeleton,
  TextInput,
} from "../../design";
import { ApiError, errorMessage, request } from "../../lib/api";
import { keys, useSpaces, useWalls } from "../../lib/queries";
import { PageHead } from "../shell/Brand";

export function WallsPage() {
  const walls = useWalls();
  const spaces = useSpaces();
  const client = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [spaceId, setSpaceId] = useState("");
  const chosenSpace = spaceId || spaces.data?.[0]?.id || "";

  const create = useMutation({
    mutationFn: () => request<Wall>("/api/walls", { json: { name, spaceId: chosenSpace } }),
    onSuccess: (wall) => {
      client.setQueryData(keys.wall(wall.id), wall);
      void client.invalidateQueries({ queryKey: keys.walls, exact: true });
      navigate(`/walls/${wall.id}`);
    },
  });
  const fields = create.error instanceof ApiError ? create.error.fields : {};

  return (
    <div className="page">
      <PageHead
        title={
          <>
            <Mark>Walls</Mark>
          </>
        }
        description="A wall shows approved testimonials on your site: as a widget you embed, or as a page you link to."
      />

      {spaces.data && spaces.data.length === 0 ? (
        <Notice>
          Walls show testimonials from a space. <Link to="/spaces">Create a space</Link> first.
        </Notice>
      ) : (
        <Panel title="New wall">
          <form
            className="inline-form"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              create.mutate();
            }}
          >
            <Field
              label="Name"
              hint="Only you see it, e.g. “Homepage” or “Pricing page”."
              error={fields.name}
            >
              {(w) => (
                <TextInput
                  {...w}
                  value={name}
                  maxLength={80}
                  placeholder="Homepage"
                  onChange={(e) => setName(e.target.value)}
                />
              )}
            </Field>
            <Field label="Space" error={fields.spaceId}>
              {(w) => (
                <Select {...w} value={chosenSpace} onChange={(e) => setSpaceId(e.target.value)}>
                  {spaces.data?.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Button
              type="submit"
              tone="primary"
              busy={create.isPending}
              disabled={!name.trim() || !chosenSpace}
            >
              <Plus aria-hidden="true" /> Create wall
            </Button>
          </form>
          {create.error && !Object.keys(fields).length ? (
            <Notice tone="error">{errorMessage(create.error)}</Notice>
          ) : null}
        </Panel>
      )}

      {walls.isPending ? (
        <div className="cards">
          <Skeleton height={150} />
        </div>
      ) : walls.isError ? (
        <Notice tone="error">{errorMessage(walls.error)}</Notice>
      ) : walls.data.length ? (
        <div className="cards">
          {walls.data.map((wall) => (
            <article key={wall.id} className="wall-card">
              <WallThumb layout={wall.layout} />
              <div className="wall-card__body">
                <h2 className="space-card__name">
                  <Link to={`/walls/${wall.id}`}>{wall.name}</Link>
                </h2>
                <p className="wall-card__meta">
                  {wall.spaceName} · <Pill>{WALL_LAYOUT_LABELS[wall.layout].split(" (")[0]}</Pill>
                </p>
                <p className="wall-card__url k-mono">
                  {wall.publicUrl.replace(/^https?:\/\//, "")}
                </p>
                <div className="row">
                  <ButtonAnchor size="sm" tone="quiet" href={wall.publicUrl}>
                    <ExternalLink aria-hidden="true" /> View
                  </ButtonAnchor>
                  <ButtonLink size="sm" to={`/walls/${wall.id}`}>
                    Edit <ArrowRight aria-hidden="true" />
                  </ButtonLink>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Empty title="No walls yet">
          <p>
            Create one above, style it with a live preview, then paste two lines into your site.
          </p>
        </Empty>
      )}
    </div>
  );
}

/** A tiny drawing of each layout, used on wall cards and in the layout picker. */
export function WallThumb({ layout }: { layout: Wall["layout"] }) {
  const cells: Record<Wall["layout"], Array<[number, number, number, number]>> = {
    grid: [
      [4, 4, 16, 12],
      [22, 4, 16, 12],
      [40, 4, 16, 12],
      [4, 18, 16, 12],
      [22, 18, 16, 12],
      [40, 18, 16, 12],
    ],
    masonry: [
      [4, 4, 16, 16],
      [22, 4, 16, 9],
      [40, 4, 16, 13],
      [4, 22, 16, 8],
      [22, 15, 16, 15],
      [40, 19, 16, 11],
    ],
    carousel: [
      [10, 7, 18, 20],
      [31, 7, 18, 20],
      [52, 7, 8, 20],
    ],
    list: [
      [12, 4, 36, 7],
      [12, 13, 36, 7],
      [12, 22, 36, 7],
    ],
    spotlight: [[14, 5, 32, 20]],
  };
  return (
    <svg className="wall-thumb" viewBox="0 0 60 34" aria-hidden="true">
      {cells[layout].map(([x, y, w, h], i) => (
        <rect key={i} x={x} y={y} width={w} height={h} rx="2.5" />
      ))}
      {layout === "carousel" ? (
        <path d="M3 17l3-3v6zM57 17l-3 3v-6z" className="wall-thumb__arrow" />
      ) : null}
      {layout === "spotlight" ? (
        <g className="wall-thumb__arrow">
          <circle cx="26" cy="30" r="1.3" />
          <circle cx="30" cy="30" r="1.3" />
          <circle cx="34" cy="30" r="1.3" />
        </g>
      ) : null}
    </svg>
  );
}
