import type { FastifyInstance } from "fastify";
import { and, count, desc, eq, inArray, isNotNull, ne } from "drizzle-orm";
import {
  spaces,
  testimonials,
  workspaces,
  type SpaceRow,
  type Workspace,
} from "@kindwall/database";
import {
  createSpaceSchema,
  DEFAULT_BRAND_COLOR,
  defaultConsentText,
  spaceSettingsSchema,
  type Space,
} from "@kindwall/shared";
import { record } from "../activity";
import type { Deps } from "../deps";
import { sendFile } from "../files/send";
import { conflict, invalidField, notFound, parse, unsupportedFile } from "../http/errors";
import { readMultipart } from "../http/multipart";
import { idOr404 } from "../http/params";
import { requireManager, requireViewer, type Viewer } from "../http/session";
import { token } from "../lib/crypto";
import { FILE_EXTENSIONS, imageType } from "../lib/sniff";
import { freeSlug, isUniqueViolation } from "../lib/slug";
import { spaceView, type SpaceCounts } from "../views";
import { deliver, webhookUrlProblem } from "../webhooks";

const newWebhookSecret = () => `whsec_${token(24)}`;

async function slugTaken(deps: Deps, slug: string, exceptId?: string) {
  const rows = await deps.db
    .select({ id: spaces.id })
    .from(spaces)
    .where(and(eq(spaces.slug, slug), exceptId ? ne(spaces.id, exceptId) : undefined));
  return rows.length > 0;
}

/** A new space with sensible defaults: text testimonials, optional rating, photo and title. */
export async function createSpace(
  deps: Deps,
  workspace: Workspace,
  name: string,
  slug?: string,
): Promise<SpaceRow> {
  if (slug && (await slugTaken(deps, slug))) {
    throw conflict("slug", "That link is taken. Try another.");
  }
  for (let attempt = 0; ; attempt++) {
    const chosen = slug ?? (await freeSlug(name, (s) => slugTaken(deps, s), "space"));
    try {
      const [row] = await deps.db
        .insert(spaces)
        .values({
          workspaceId: workspace.id,
          name,
          slug: chosen,
          headline: `How has ${name} helped you?`,
          message:
            "We'd love to hear what you think. It takes about a minute, and we read every one.",
          questions: [
            "What were you trying to do before you found us?",
            "What changed after you started using it?",
          ],
          brandColor: DEFAULT_BRAND_COLOR,
          consentText: defaultConsentText(workspace.name),
          thankYouMessage: "Thank you! Your words mean a lot to us.",
          webhookSecret: newWebhookSecret(),
        })
        .returning();
      return row!;
    } catch (error) {
      if (!isUniqueViolation(error) || slug || attempt >= 3) {
        if (isUniqueViolation(error)) throw conflict("slug", "That link is taken. Try another.");
        throw error;
      }
    }
  }
}

export async function countsFor(deps: Deps, spaceIds: string[]): Promise<Map<string, SpaceCounts>> {
  const counts = new Map<string, SpaceCounts>(
    spaceIds.map((id) => [id, { pending: 0, approved: 0, rejected: 0 }]),
  );
  if (spaceIds.length === 0) return counts;
  const rows = await deps.db
    .select({ spaceId: testimonials.spaceId, status: testimonials.status, value: count() })
    .from(testimonials)
    .where(inArray(testimonials.spaceId, spaceIds))
    .groupBy(testimonials.spaceId, testimonials.status);
  for (const row of rows) counts.get(row.spaceId)![row.status] = row.value;
  return counts;
}

async function findSpace(deps: Deps, viewer: Viewer, rawId: string): Promise<SpaceRow> {
  const id = idOr404(rawId, "That space");
  const [row] = await deps.db
    .select()
    .from(spaces)
    .where(and(eq(spaces.id, id), eq(spaces.workspaceId, viewer.workspace.id)));
  if (!row) throw notFound("That space");
  return row;
}

async function view(deps: Deps, viewer: Viewer, row: SpaceRow): Promise<Space> {
  const counts = await countsFor(deps, [row.id]);
  return spaceView(deps, row, counts.get(row.id)!, viewer.role !== "member");
}

/** Every file belonging to a space: its logo and its testimonials' photos and videos. */
async function filesOfSpace(deps: Deps, space: SpaceRow): Promise<string[]> {
  const rows = await deps.db
    .select({ avatar: testimonials.avatarKey, video: testimonials.videoKey })
    .from(testimonials)
    .where(eq(testimonials.spaceId, space.id));
  return [space.logoKey, ...rows.flatMap((row) => [row.avatar, row.video])].filter(
    (key): key is string => Boolean(key),
  );
}

export function spaceRoutes(app: FastifyInstance, deps: Deps) {
  app.get("/api/spaces", async (request) => {
    const viewer = await requireViewer(deps, request);
    const rows = await deps.db
      .select()
      .from(spaces)
      .where(eq(spaces.workspaceId, viewer.workspace.id))
      .orderBy(desc(spaces.createdAt));
    const counts = await countsFor(
      deps,
      rows.map((row) => row.id),
    );
    return {
      items: rows.map((row) => spaceView(deps, row, counts.get(row.id)!, viewer.role !== "member")),
    };
  });

  app.post("/api/spaces", async (request, reply) => {
    const viewer = await requireViewer(deps, request);
    requireManager(viewer);
    const input = parse(createSpaceSchema, request.body);
    const row = await createSpace(deps, viewer.workspace, input.name, input.slug);
    await record(
      deps,
      request,
      viewer,
      "space.created",
      { type: "space", id: row.id },
      { name: row.name },
    );
    return reply.status(201).send(await view(deps, viewer, row));
  });

  app.get<{ Params: { id: string } }>("/api/spaces/:id", async (request) => {
    const viewer = await requireViewer(deps, request);
    return view(deps, viewer, await findSpace(deps, viewer, request.params.id));
  });

  app.put<{ Params: { id: string } }>("/api/spaces/:id", async (request) => {
    const viewer = await requireViewer(deps, request);
    requireManager(viewer);
    const row = await findSpace(deps, viewer, request.params.id);
    const input = parse(spaceSettingsSchema, request.body);
    if (input.mode !== "text" && !deps.settings.videoEnabled) {
      throw invalidField(
        "mode",
        "Video is turned off on this server, so this space can only take text.",
      );
    }
    if (input.slug !== row.slug && (await slugTaken(deps, input.slug, row.id))) {
      throw conflict("slug", "That link is taken. Try another.");
    }
    if (input.webhookUrl && input.webhookUrl !== row.webhookUrl) {
      const problem = await webhookUrlProblem(deps, input.webhookUrl);
      if (problem) throw invalidField("webhookUrl", problem);
    }
    let updated: SpaceRow;
    try {
      [updated] = (await deps.db
        .update(spaces)
        .set(input)
        .where(eq(spaces.id, row.id))
        .returning()) as [SpaceRow];
    } catch (error) {
      if (isUniqueViolation(error)) throw conflict("slug", "That link is taken. Try another.");
      throw error;
    }
    await record(
      deps,
      request,
      viewer,
      "space.updated",
      { type: "space", id: row.id },
      {
        linkChanged: input.slug !== row.slug,
        isOpen: input.isOpen,
      },
    );
    return view(deps, viewer, updated);
  });

  app.delete<{ Params: { id: string } }>("/api/spaces/:id", async (request, reply) => {
    const viewer = await requireViewer(deps, request);
    requireManager(viewer);
    const row = await findSpace(deps, viewer, request.params.id);
    const keys = await filesOfSpace(deps, row);
    await deps.db.delete(spaces).where(eq(spaces.id, row.id));
    await deps.files.remove(keys);
    await record(
      deps,
      request,
      viewer,
      "space.deleted",
      { type: "space", id: row.id },
      { name: row.name },
    );
    return reply.status(204).send();
  });

  /* ── Logo ────────────────────────────────────────────────────────────────── */

  app.put<{ Params: { id: string } }>("/api/spaces/:id/logo", async (request) => {
    const viewer = await requireViewer(deps, request);
    requireManager(viewer);
    const row = await findSpace(deps, viewer, request.params.id);
    const { files } = await readMultipart(request, {
      file: {
        maxBytes: deps.settings.MAX_IMAGE_BYTES,
        tooLarge: "That image is too large. Use a smaller logo.",
      },
    });
    const file = files.file;
    if (!file) throw invalidField("file", "Choose an image.");
    const type = imageType(file.data);
    if (!type) throw unsupportedFile("file", "Use a PNG, JPEG or WebP image.");
    const key = `spaces/${row.id}/logo-${token(8)}.${FILE_EXTENSIONS[type]}`;
    await deps.files.put(key, file.data, type);
    const [updated] = await deps.db
      .update(spaces)
      .set({ logoKey: key, logoMimeType: type })
      .where(eq(spaces.id, row.id))
      .returning();
    if (row.logoKey) await deps.files.remove([row.logoKey]);
    await record(deps, request, viewer, "space.logo_changed", { type: "space", id: row.id });
    return view(deps, viewer, updated!);
  });

  app.delete<{ Params: { id: string } }>("/api/spaces/:id/logo", async (request) => {
    const viewer = await requireViewer(deps, request);
    requireManager(viewer);
    const row = await findSpace(deps, viewer, request.params.id);
    const [updated] = await deps.db
      .update(spaces)
      .set({ logoKey: null, logoMimeType: null })
      .where(eq(spaces.id, row.id))
      .returning();
    if (row.logoKey) await deps.files.remove([row.logoKey]);
    await record(
      deps,
      request,
      viewer,
      "space.logo_changed",
      { type: "space", id: row.id },
      { removed: true },
    );
    return view(deps, viewer, updated!);
  });

  // Logos are shown on public pages and walls, so anyone may load them.
  app.get<{ Params: { id: string } }>("/api/spaces/:id/logo", async (request, reply) => {
    const id = idOr404(request.params.id, "That logo");
    const [row] = await deps.db
      .select({ key: spaces.logoKey, mimeType: spaces.logoMimeType })
      .from(spaces)
      .innerJoin(workspaces, eq(workspaces.id, spaces.workspaceId))
      .where(and(eq(spaces.id, id), isNotNull(spaces.logoKey)));
    if (!row) throw notFound("That logo");
    return sendFile(request, reply, deps.files, row, "public");
  });

  /* ── Webhooks ────────────────────────────────────────────────────────────── */

  app.post<{ Params: { id: string } }>("/api/spaces/:id/webhook/test", async (request) => {
    const viewer = await requireViewer(deps, request);
    requireManager(viewer);
    const row = await findSpace(deps, viewer, request.params.id);
    return deliver(deps, row, "test", null);
  });

  app.post<{ Params: { id: string } }>("/api/spaces/:id/webhook/secret", async (request) => {
    const viewer = await requireViewer(deps, request);
    requireManager(viewer);
    const row = await findSpace(deps, viewer, request.params.id);
    const [updated] = await deps.db
      .update(spaces)
      .set({ webhookSecret: newWebhookSecret() })
      .where(eq(spaces.id, row.id))
      .returning();
    await record(deps, request, viewer, "space.webhook_secret_changed", {
      type: "space",
      id: row.id,
    });
    return view(deps, viewer, updated!);
  });
}
