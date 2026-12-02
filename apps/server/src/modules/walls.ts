import type { FastifyInstance } from "fastify";
import {
  and,
  arrayOverlaps,
  asc,
  desc,
  eq,
  gte,
  isNotNull,
  isNull,
  ne,
  sql,
  type SQL,
} from "drizzle-orm";
import { spaces, testimonials, walls, type SpaceRow, type WallRow } from "@kindwall/database";
import {
  createWallSchema,
  wallSettingsSchema,
  type PublicWall,
  type WallSettings,
} from "@kindwall/shared";
import { record } from "../activity";
import type { Deps } from "../deps";
import { conflict, invalidField, notFound, parse } from "../http/errors";
import { idOr404 } from "../http/params";
import { requireViewer, type Viewer } from "../http/session";
import { freeSlug, isUniqueViolation } from "../lib/slug";
import { collectUrl, logoUrl, publicTestimonialView, wallDisplay, wallView } from "../views";
import { spaceInWorkspace } from "./workspaces";

type WallFilter = Pick<
  WallSettings,
  | "tags"
  | "minRating"
  | "featuredOnly"
  | "includeText"
  | "includeVideo"
  | "includeImported"
  | "sort"
  | "maxItems"
>;

/** The approved testimonials a wall shows, in its order. */
async function wallTestimonials(deps: Deps, spaceId: string, wall: WallFilter) {
  const conditions: (SQL | undefined)[] = [
    eq(testimonials.spaceId, spaceId),
    eq(testimonials.status, "approved"),
  ];
  if (wall.tags.length) conditions.push(arrayOverlaps(testimonials.tags, wall.tags));
  if (wall.minRating > 0) conditions.push(gte(testimonials.rating, wall.minRating));
  if (wall.featuredOnly) conditions.push(eq(testimonials.featured, true));
  if (!wall.includeVideo) conditions.push(isNull(testimonials.videoKey));
  if (!wall.includeText) conditions.push(isNotNull(testimonials.videoKey));
  if (!wall.includeImported) conditions.push(ne(testimonials.origin, "import"));

  const newest = [desc(testimonials.testimonialDate), desc(testimonials.id)];
  const order = {
    featured: [desc(testimonials.featured), ...newest],
    newest,
    oldest: [asc(testimonials.testimonialDate), asc(testimonials.id)],
    rating: [sql`${testimonials.rating} desc nulls last`, ...newest],
    random: [sql`random()`],
  }[wall.sort];

  return deps.db
    .select()
    .from(testimonials)
    .where(and(...conditions))
    .orderBy(...order)
    .limit(wall.maxItems);
}

/** Exactly what the widget receives for a wall, saved or being previewed. */
export async function publicWall(
  deps: Deps,
  wall: Omit<WallSettings, "spaceId" | "name"> & { name: string },
  space: SpaceRow,
): Promise<PublicWall> {
  const rows = await wallTestimonials(deps, space.id, wall);
  return {
    slug: wall.slug,
    name: wall.name,
    display: wallDisplay(wall, space.brandColor),
    collectUrl: wall.showCollectLink && space.isOpen ? collectUrl(deps, space.slug) : null,
    space: { name: space.name, logoUrl: logoUrl(deps, space) },
    testimonials: rows.map((row) => publicTestimonialView(deps, row)),
  };
}

async function slugTaken(deps: Deps, slug: string, exceptId?: string) {
  const rows = await deps.db
    .select({ id: walls.id })
    .from(walls)
    .where(and(eq(walls.slug, slug), exceptId ? ne(walls.id, exceptId) : undefined));
  return rows.length > 0;
}

async function findWall(deps: Deps, viewer: Viewer, rawId: string) {
  const id = idOr404(rawId, "That wall");
  const [row] = await deps.db
    .select({ wall: walls, spaceName: spaces.name })
    .from(walls)
    .innerJoin(spaces, eq(spaces.id, walls.spaceId))
    .where(and(eq(walls.id, id), eq(walls.workspaceId, viewer.workspace.id)));
  if (!row) throw notFound("That wall");
  return row;
}

export async function createWall(
  deps: Deps,
  workspaceId: string,
  space: SpaceRow,
  name: string,
  slug?: string,
): Promise<WallRow> {
  if (slug && (await slugTaken(deps, slug)))
    throw conflict("slug", "That link is taken. Try another.");
  for (let attempt = 0; ; attempt++) {
    const chosen = slug ?? (await freeSlug(name, (s) => slugTaken(deps, s), "wall"));
    try {
      const [row] = await deps.db
        .insert(walls)
        .values({ workspaceId, spaceId: space.id, name, slug: chosen })
        .returning();
      return row!;
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      if (slug || attempt >= 3) throw conflict("slug", "That link is taken. Try another.");
    }
  }
}

export function wallRoutes(app: FastifyInstance, deps: Deps) {
  app.get("/api/walls", async (request) => {
    const viewer = await requireViewer(deps, request);
    const rows = await deps.db
      .select({ wall: walls, spaceName: spaces.name })
      .from(walls)
      .innerJoin(spaces, eq(spaces.id, walls.spaceId))
      .where(eq(walls.workspaceId, viewer.workspace.id))
      .orderBy(desc(walls.createdAt));
    return { items: rows.map((row) => wallView(deps, row.wall, row.spaceName)) };
  });

  app.post("/api/walls", async (request, reply) => {
    const viewer = await requireViewer(deps, request);
    const input = parse(createWallSchema, request.body);
    const space = await spaceInWorkspace(deps, viewer.workspace.id, input.spaceId);
    if (!space) throw invalidField("spaceId", "Choose a space.");
    const row = await createWall(deps, viewer.workspace.id, space, input.name, input.slug);
    await record(
      deps,
      request,
      viewer,
      "wall.created",
      { type: "wall", id: row.id },
      { name: row.name },
    );
    return reply.status(201).send(wallView(deps, row, space.name));
  });

  app.get<{ Params: { id: string } }>("/api/walls/:id", async (request) => {
    const viewer = await requireViewer(deps, request);
    const { wall, spaceName } = await findWall(deps, viewer, request.params.id);
    return wallView(deps, wall, spaceName);
  });

  app.put<{ Params: { id: string } }>("/api/walls/:id", async (request) => {
    const viewer = await requireViewer(deps, request);
    const { wall } = await findWall(deps, viewer, request.params.id);
    const input = parse(wallSettingsSchema, request.body);
    const space = await spaceInWorkspace(deps, viewer.workspace.id, input.spaceId);
    if (!space) throw invalidField("spaceId", "Choose a space.");
    if (input.slug !== wall.slug && (await slugTaken(deps, input.slug, wall.id))) {
      throw conflict("slug", "That link is taken. Try another.");
    }
    let updated: WallRow;
    try {
      [updated] = (await deps.db
        .update(walls)
        .set(input)
        .where(eq(walls.id, wall.id))
        .returning()) as [WallRow];
    } catch (error) {
      if (isUniqueViolation(error)) throw conflict("slug", "That link is taken. Try another.");
      throw error;
    }
    await record(
      deps,
      request,
      viewer,
      "wall.updated",
      { type: "wall", id: wall.id },
      {
        linkChanged: input.slug !== wall.slug,
      },
    );
    return wallView(deps, updated, space.name);
  });

  app.delete<{ Params: { id: string } }>("/api/walls/:id", async (request, reply) => {
    const viewer = await requireViewer(deps, request);
    const { wall } = await findWall(deps, viewer, request.params.id);
    await deps.db.delete(walls).where(eq(walls.id, wall.id));
    await record(
      deps,
      request,
      viewer,
      "wall.deleted",
      { type: "wall", id: wall.id },
      { name: wall.name },
    );
    return reply.status(204).send();
  });

  app.post("/api/walls/preview", async (request) => {
    const viewer = await requireViewer(deps, request);
    const input = parse(wallSettingsSchema, request.body);
    const space = await spaceInWorkspace(deps, viewer.workspace.id, input.spaceId);
    if (!space) throw invalidField("spaceId", "Choose a space.");
    return publicWall(deps, input, space);
  });
}
