import type { FastifyInstance } from "fastify";
import { and, desc, eq, ilike, inArray, lt, or, type SQL } from "drizzle-orm";
import { spaces, testimonials, type TestimonialRow } from "@kindwall/database";
import {
  bulkActionSchema,
  importSchema,
  testimonialListQuerySchema,
  testimonialUpdateSchema,
  type Page,
  type Testimonial,
  type TestimonialStatus,
} from "@kindwall/shared";
import { record } from "../activity";
import type { Deps } from "../deps";
import { sendFile } from "../files/send";
import { invalidField, notFound, parse, unsupportedFile } from "../http/errors";
import { readMultipart } from "../http/multipart";
import { idOr404 } from "../http/params";
import { requireManager, requireViewer, type Viewer } from "../http/session";
import { token } from "../lib/crypto";
import { FILE_EXTENSIONS, imageType } from "../lib/sniff";
import { testimonialApproved } from "../notify";
import { testimonialView } from "../views";
import { spaceInWorkspace } from "./workspaces";

export const fileKeysOf = (rows: Pick<TestimonialRow, "avatarKey" | "videoKey">[]) =>
  rows.flatMap((row) => [row.avatarKey, row.videoKey]).filter((key): key is string => Boolean(key));

/** `%` and `_` typed into the search box are matched literally. */
const likePattern = (text: string) => `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

async function findTestimonial(deps: Deps, viewer: Viewer, rawId: string) {
  const id = idOr404(rawId, "That testimonial");
  const [row] = await deps.db
    .select({ testimonial: testimonials, space: spaces })
    .from(testimonials)
    .innerJoin(spaces, eq(spaces.id, testimonials.spaceId))
    .where(and(eq(testimonials.id, id), eq(testimonials.workspaceId, viewer.workspace.id)));
  if (!row) throw notFound("That testimonial");
  return row;
}

/** Status changes with the side effects every path shares: approval time and webhooks. */
function statusChange(status: TestimonialStatus, row: TestimonialRow, now: Date) {
  return {
    status,
    approvedAt: status === "approved" ? (row.approvedAt ?? now) : row.approvedAt,
  };
}

export function testimonialRoutes(app: FastifyInstance, deps: Deps) {
  app.get("/api/testimonials", async (request): Promise<Page<Testimonial>> => {
    const viewer = await requireViewer(deps, request);
    const query = parse(testimonialListQuerySchema, request.query);
    const conditions: (SQL | undefined)[] = [eq(testimonials.workspaceId, viewer.workspace.id)];
    if (query.status) conditions.push(eq(testimonials.status, query.status));
    if (query.spaceId) conditions.push(eq(testimonials.spaceId, query.spaceId));
    if (query.featured !== undefined) conditions.push(eq(testimonials.featured, query.featured));
    if (query.before) conditions.push(lt(testimonials.createdAt, new Date(query.before)));
    if (query.q) {
      const pattern = likePattern(query.q);
      conditions.push(
        or(
          ilike(testimonials.body, pattern),
          ilike(testimonials.authorName, pattern),
          ilike(testimonials.authorTitle, pattern),
          ilike(testimonials.authorCompany, pattern),
        ),
      );
    }
    const rows = await deps.db
      .select({ testimonial: testimonials, spaceName: spaces.name })
      .from(testimonials)
      .innerJoin(spaces, eq(spaces.id, testimonials.spaceId))
      .where(and(...conditions))
      .orderBy(desc(testimonials.createdAt), desc(testimonials.id))
      .limit(query.limit + 1);
    const items = rows
      .slice(0, query.limit)
      .map((row) => testimonialView(deps, row.testimonial, row.spaceName));
    return {
      items,
      nextCursor: rows.length > query.limit ? items[items.length - 1]!.createdAt : null,
    };
  });

  app.get<{ Params: { id: string } }>("/api/testimonials/:id", async (request) => {
    const viewer = await requireViewer(deps, request);
    const { testimonial, space } = await findTestimonial(deps, viewer, request.params.id);
    return testimonialView(deps, testimonial, space.name);
  });

  app.patch<{ Params: { id: string } }>("/api/testimonials/:id", async (request) => {
    const viewer = await requireViewer(deps, request);
    const { testimonial: row, space } = await findTestimonial(deps, viewer, request.params.id);
    const input = parse(testimonialUpdateSchema, request.body);
    const { status, body, ...rest } = input;
    const [updated] = await deps.db
      .update(testimonials)
      .set({
        ...rest,
        ...(status ? statusChange(status, row, new Date(deps.now())) : {}),
        ...(body !== undefined && body !== row.body ? { body, bodyEdited: true } : {}),
      })
      .where(eq(testimonials.id, row.id))
      .returning();
    const view = testimonialView(deps, updated!, space.name);
    if (status === "approved" && row.status !== "approved") testimonialApproved(deps, space, view);
    await record(
      deps,
      request,
      viewer,
      "testimonial.updated",
      { type: "testimonial", id: row.id },
      {
        changed: Object.keys(input),
        ...(status && status !== row.status ? { from: row.status, to: status } : {}),
      },
    );
    return view;
  });

  app.post("/api/testimonials/bulk", async (request) => {
    const viewer = await requireViewer(deps, request);
    const { ids, action } = parse(bulkActionSchema, request.body);
    if (action === "delete") requireManager(viewer);
    const rows = await deps.db
      .select({ testimonial: testimonials, space: spaces })
      .from(testimonials)
      .innerJoin(spaces, eq(spaces.id, testimonials.spaceId))
      .where(and(eq(testimonials.workspaceId, viewer.workspace.id), inArray(testimonials.id, ids)));
    const found = rows.map((row) => row.testimonial.id);

    if (action === "delete") {
      await deps.db.delete(testimonials).where(inArray(testimonials.id, found));
      await deps.files.remove(fileKeysOf(rows.map((row) => row.testimonial)));
    } else {
      const status: TestimonialStatus =
        action === "approve" ? "approved" : action === "reject" ? "rejected" : "pending";
      const now = new Date(deps.now());
      const changing = rows.filter((row) => row.testimonial.status !== status);
      for (const { testimonial, space } of changing) {
        const [updated] = await deps.db
          .update(testimonials)
          .set(statusChange(status, testimonial, now))
          .where(eq(testimonials.id, testimonial.id))
          .returning();
        if (status === "approved") {
          testimonialApproved(deps, space, testimonialView(deps, updated!, space.name));
        }
      }
    }
    await record(deps, request, viewer, "testimonials.bulk_changed", undefined, {
      action,
      count: found.length,
    });
    return { updated: found.length };
  });

  app.delete<{ Params: { id: string } }>("/api/testimonials/:id", async (request, reply) => {
    const viewer = await requireViewer(deps, request);
    requireManager(viewer);
    const { testimonial } = await findTestimonial(deps, viewer, request.params.id);
    await deps.db.delete(testimonials).where(eq(testimonials.id, testimonial.id));
    await deps.files.remove(fileKeysOf([testimonial]));
    await record(
      deps,
      request,
      viewer,
      "testimonial.deleted",
      { type: "testimonial", id: testimonial.id },
      {
        author: testimonial.authorName,
      },
    );
    return reply.status(204).send();
  });

  /** Adds a testimonial from somewhere else (a tweet, an email, a review site). */
  app.post("/api/testimonials/import", async (request, reply) => {
    const viewer = await requireViewer(deps, request);
    const { fields, files } = await readMultipart(request, {
      avatar: {
        maxBytes: deps.settings.MAX_IMAGE_BYTES,
        tooLarge: "That photo is too large. Use a smaller image.",
      },
    });
    const input = parse(importSchema, fields);
    const space = await spaceInWorkspace(deps, viewer.workspace.id, input.spaceId);
    if (!space) throw invalidField("spaceId", "Choose a space.");

    let avatar: { key: string; type: string } | null = null;
    if (files.avatar) {
      const type = imageType(files.avatar.data);
      if (!type) throw unsupportedFile("avatar", "Use a PNG, JPEG or WebP photo.");
      avatar = {
        key: `testimonials/${space.id}/avatar-${token(8)}.${FILE_EXTENSIONS[type]}`,
        type,
      };
      await deps.files.put(avatar.key, files.avatar.data, type);
    }
    const now = new Date(deps.now());
    const [row] = await deps.db
      .insert(testimonials)
      .values({
        workspaceId: viewer.workspace.id,
        spaceId: space.id,
        status: "approved",
        origin: "import",
        source: input.source,
        sourceUrl: input.sourceUrl ?? null,
        body: input.body,
        rating: input.rating ?? null,
        authorName: input.authorName,
        authorTitle: input.authorTitle ?? null,
        authorCompany: input.authorCompany ?? null,
        authorUrl: input.authorUrl ?? null,
        avatarKey: avatar?.key ?? null,
        avatarMimeType: avatar?.type ?? null,
        testimonialDate: input.date ? new Date(input.date) : now,
        approvedAt: now,
      })
      .returning();
    await record(
      deps,
      request,
      viewer,
      "testimonial.imported",
      { type: "testimonial", id: row!.id },
      {
        source: input.source,
      },
    );
    return reply.status(201).send(testimonialView(deps, row!, space.name));
  });

  // Members can see the photo and video of any testimonial in their workspace, approved or not.
  for (const kind of ["avatar", "video"] as const) {
    app.get<{ Params: { id: string } }>(`/api/testimonials/:id/${kind}`, async (request, reply) => {
      const viewer = await requireViewer(deps, request);
      const { testimonial } = await findTestimonial(deps, viewer, request.params.id);
      const file =
        kind === "avatar"
          ? { key: testimonial.avatarKey, mimeType: testimonial.avatarMimeType }
          : { key: testimonial.videoKey, mimeType: testimonial.videoMimeType };
      return sendFile(request, reply, deps.files, file, "private");
    });
  }
}
