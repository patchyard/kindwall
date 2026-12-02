import type { FastifyInstance } from "fastify";
import { and, count, desc, eq, isNull, lt } from "drizzle-orm";
import {
  activityEvents,
  sessions,
  spaces,
  testimonials,
  users,
  walls,
  workspaceMembers,
  workspaces,
  type Workspace,
} from "@kindwall/database";
import {
  addMemberSchema,
  createWorkspaceSchema,
  memberRoleSchema,
  type ActivityItem,
  type Member,
  type Overview,
  type Page,
} from "@kindwall/shared";
import { record } from "../activity";
import type { Deps } from "../deps";
import { conflict, forbidden, invalid, invalidField, notFound, parse } from "../http/errors";
import { idOr404 } from "../http/params";
import {
  forgetViewer,
  membershipOf,
  requireManager,
  requireViewer,
  type Viewer,
} from "../http/session";
import { csvRow } from "../lib/csv";
import { freeSlug, isUniqueViolation } from "../lib/slug";
import { testimonialView } from "../views";
import { accountView } from "./account";

/** Creates a workspace with `ownerId` as its owner. */
export async function createWorkspace(
  deps: Deps,
  name: string,
  ownerId: string,
): Promise<Workspace> {
  for (let attempt = 0; ; attempt++) {
    const slug = await freeSlug(
      name,
      async (candidate) =>
        (
          await deps.db
            .select({ id: workspaces.id })
            .from(workspaces)
            .where(eq(workspaces.slug, candidate))
        ).length > 0,
      "workspace",
    );
    try {
      return await deps.db.transaction(async (tx) => {
        const [workspace] = await tx.insert(workspaces).values({ name, slug }).returning();
        await tx
          .insert(workspaceMembers)
          .values({ workspaceId: workspace!.id, userId: ownerId, role: "owner" });
        return workspace!;
      });
    } catch (error) {
      if (!isUniqueViolation(error) || attempt >= 3) throw error;
    }
  }
}

async function memberList(deps: Deps, workspaceId: string, userId?: string): Promise<Member[]> {
  const rows = await deps.db
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      role: workspaceMembers.role,
      joinedAt: workspaceMembers.createdAt,
    })
    .from(workspaceMembers)
    .innerJoin(users, eq(users.id, workspaceMembers.userId))
    .where(
      and(
        eq(workspaceMembers.workspaceId, workspaceId),
        isNull(users.deletedAt),
        userId ? eq(users.id, userId) : undefined,
      ),
    )
    .orderBy(users.name);
  return rows.map((row) => ({ ...row, joinedAt: row.joinedAt.toISOString() }));
}

async function ownerCount(deps: Deps, workspaceId: string) {
  const [row] = await deps.db
    .select({ value: count() })
    .from(workspaceMembers)
    .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.role, "owner")));
  return row?.value ?? 0;
}

async function switchTo(deps: Deps, viewer: Viewer, workspaceId: string) {
  await deps.db.update(sessions).set({ workspaceId }).where(eq(sessions.id, viewer.sessionId));
}

export function workspaceRoutes(app: FastifyInstance, deps: Deps) {
  app.post("/api/workspaces", async (request, reply) => {
    const viewer = await requireViewer(deps, request);
    const { name } = parse(createWorkspaceSchema, request.body);
    const workspace = await createWorkspace(deps, name, viewer.user.id);
    await switchTo(deps, viewer, workspace.id);
    forgetViewer(request);
    const now = await requireViewer(deps, request);
    await record(deps, request, now, "workspace.created", { type: "workspace", id: workspace.id });
    return reply.status(201).send(await accountView(deps, now.user, now.workspace, now.role));
  });

  app.post<{ Params: { id: string } }>("/api/workspaces/:id/switch", async (request) => {
    const viewer = await requireViewer(deps, request);
    const id = idOr404(request.params.id, "That workspace");
    const membership = await membershipOf(deps, viewer.user.id, id);
    if (!membership) throw notFound("That workspace");
    await switchTo(deps, viewer, id);
    return accountView(deps, viewer.user, membership.workspace, membership.role);
  });

  app.get("/api/workspace/overview", async (request): Promise<Overview> => {
    const viewer = await requireViewer(deps, request);
    const workspaceId = viewer.workspace.id;
    const byStatus = await deps.db
      .select({ status: testimonials.status, value: count() })
      .from(testimonials)
      .where(eq(testimonials.workspaceId, workspaceId))
      .groupBy(testimonials.status);
    const [spaceCount] = await deps.db
      .select({ value: count() })
      .from(spaces)
      .where(eq(spaces.workspaceId, workspaceId));
    const [wallCount] = await deps.db
      .select({ value: count() })
      .from(walls)
      .where(eq(walls.workspaceId, workspaceId));
    const of = (status: string) => byStatus.find((row) => row.status === status)?.value ?? 0;
    return {
      pending: of("pending"),
      approved: of("approved"),
      rejected: of("rejected"),
      spaces: spaceCount?.value ?? 0,
      walls: wallCount?.value ?? 0,
    };
  });

  /* ── Members ─────────────────────────────────────────────────────────────── */

  app.get("/api/workspace/members", async (request) => {
    const viewer = await requireViewer(deps, request);
    return { items: await memberList(deps, viewer.workspace.id) };
  });

  app.post("/api/workspace/members", async (request, reply) => {
    const viewer = await requireViewer(deps, request);
    requireManager(viewer);
    const input = parse(addMemberSchema, request.body);
    const [person] = await deps.db
      .select()
      .from(users)
      .where(and(eq(users.email, input.email), isNull(users.deletedAt)));
    if (!person) {
      throw invalidField(
        "email",
        "No one with this email has an account on this server yet. Ask them to sign up, then add them.",
      );
    }
    try {
      await deps.db
        .insert(workspaceMembers)
        .values({ workspaceId: viewer.workspace.id, userId: person.id, role: input.role });
    } catch (error) {
      if (isUniqueViolation(error)) throw conflict("email", "They're already in this workspace.");
      throw error;
    }
    await record(
      deps,
      request,
      viewer,
      "member.added",
      { type: "user", id: person.id },
      { role: input.role },
    );
    const [member] = await memberList(deps, viewer.workspace.id, person.id);
    return reply.status(201).send(member);
  });

  app.patch<{ Params: { userId: string } }>("/api/workspace/members/:userId", async (request) => {
    const viewer = await requireViewer(deps, request);
    requireManager(viewer);
    const userId = idOr404(request.params.userId, "That member");
    const { role } = parse(memberRoleSchema, request.body);
    const target = await membershipOf(deps, userId, viewer.workspace.id);
    if (!target) throw notFound("That member");
    if ((target.role === "owner" || role === "owner") && viewer.role !== "owner") {
      throw forbidden("Only owners can make someone an owner or change an owner's role.");
    }
    if (
      target.role === "owner" &&
      role !== "owner" &&
      (await ownerCount(deps, viewer.workspace.id)) <= 1
    ) {
      throw invalid("A workspace needs at least one owner. Make someone else an owner first.");
    }
    await deps.db
      .update(workspaceMembers)
      .set({ role })
      .where(
        and(
          eq(workspaceMembers.workspaceId, viewer.workspace.id),
          eq(workspaceMembers.userId, userId),
        ),
      );
    await record(
      deps,
      request,
      viewer,
      "member.role_changed",
      { type: "user", id: userId },
      {
        from: target.role,
        to: role,
      },
    );
    const [member] = await memberList(deps, viewer.workspace.id, userId);
    return member;
  });

  app.delete<{ Params: { userId: string } }>(
    "/api/workspace/members/:userId",
    async (request, reply) => {
      const viewer = await requireViewer(deps, request);
      const userId = idOr404(request.params.userId, "That member");
      const leaving = userId === viewer.user.id;
      if (!leaving) requireManager(viewer);
      const target = await membershipOf(deps, userId, viewer.workspace.id);
      if (!target) throw notFound("That member");
      if (target.role === "owner") {
        if (!leaving && viewer.role !== "owner")
          throw forbidden("Only owners can remove an owner.");
        if ((await ownerCount(deps, viewer.workspace.id)) <= 1) {
          throw invalid("A workspace needs at least one owner. Make someone else an owner first.");
        }
      }
      await deps.db
        .delete(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.workspaceId, viewer.workspace.id),
            eq(workspaceMembers.userId, userId),
          ),
        );
      await record(deps, request, viewer, "member.removed", { type: "user", id: userId });
      return reply.status(204).send();
    },
  );

  /* ── Activity and export ─────────────────────────────────────────────────── */

  app.get<{ Querystring: { before?: string } }>("/api/workspace/activity", async (request) => {
    const viewer = await requireViewer(deps, request);
    requireManager(viewer);
    const before = request.query.before ? new Date(request.query.before) : null;
    if (before && Number.isNaN(before.getTime())) throw invalid("`before` must be a date.");
    const limit = 50;
    const rows = await deps.db
      .select({ event: activityEvents, actorName: users.name })
      .from(activityEvents)
      .leftJoin(users, eq(users.id, activityEvents.actorId))
      .where(
        and(
          eq(activityEvents.workspaceId, viewer.workspace.id),
          before ? lt(activityEvents.createdAt, before) : undefined,
        ),
      )
      .orderBy(desc(activityEvents.createdAt), desc(activityEvents.id))
      .limit(limit + 1);
    const items: ActivityItem[] = rows.slice(0, limit).map(({ event, actorName }) => ({
      id: event.id,
      action: event.action,
      actorName,
      subjectType: event.subjectType,
      subjectId: event.subjectId,
      details: event.details,
      createdAt: event.createdAt.toISOString(),
    }));
    const page: Page<ActivityItem> = {
      items,
      nextCursor: rows.length > limit ? items[items.length - 1]!.createdAt : null,
    };
    return page;
  });

  app.get<{ Querystring: { format?: string } }>("/api/workspace/export", async (request, reply) => {
    const viewer = await requireViewer(deps, request);
    requireManager(viewer);
    const format = request.query.format === "csv" ? "csv" : "json";
    const rows = await deps.db
      .select({ testimonial: testimonials, spaceName: spaces.name })
      .from(testimonials)
      .innerJoin(spaces, eq(spaces.id, testimonials.spaceId))
      .where(eq(testimonials.workspaceId, viewer.workspace.id))
      .orderBy(desc(testimonials.createdAt));
    const items = rows.map((row) => testimonialView(deps, row.testimonial, row.spaceName));
    await record(deps, request, viewer, "data.exported", undefined, {
      format,
      count: items.length,
    });

    const stamp = new Date(deps.now()).toISOString().slice(0, 10);
    const filename = `kindwall-${viewer.workspace.slug}-${stamp}.${format}`;
    reply.header("Content-Disposition", `attachment; filename="${filename}"`);
    reply.header("Cache-Control", "no-store");
    if (format === "json") {
      return reply.type("application/json; charset=utf-8").send(
        JSON.stringify(
          {
            exportedAt: new Date(deps.now()).toISOString(),
            workspace: viewer.workspace.name,
            testimonials: items,
          },
          null,
          2,
        ),
      );
    }
    const header = [
      "id",
      "space",
      "status",
      "origin",
      "source",
      "source_url",
      "rating",
      "body",
      "edited",
      "author_name",
      "author_title",
      "author_company",
      "author_email",
      "author_url",
      "featured",
      "tags",
      "date",
      "approved_at",
      "consent_text",
      "consented_at",
      "created_at",
      "photo_url",
      "video_url",
    ];
    const lines = [
      csvRow(header),
      ...items.map((t) =>
        csvRow([
          t.id,
          t.spaceName,
          t.status,
          t.origin,
          t.source,
          t.sourceUrl,
          t.rating,
          t.body,
          t.bodyEdited,
          t.authorName,
          t.authorTitle,
          t.authorCompany,
          t.authorEmail,
          t.authorUrl,
          t.featured,
          t.tags,
          t.date,
          t.approvedAt,
          t.consentText,
          t.consentedAt,
          t.createdAt,
          t.avatarUrl,
          t.video?.url ?? null,
        ]),
      ),
    ];
    // The byte-order mark makes Excel read the file as UTF-8.
    return reply.type("text/csv; charset=utf-8").send(`\uFEFF${lines.join("\r\n")}\r\n`);
  });
}

/** Spaces of a workspace, for the many routes that check a space id belongs to it. */
export async function spaceInWorkspace(deps: Deps, workspaceId: string, spaceId: string) {
  const [space] = await deps.db
    .select()
    .from(spaces)
    .where(and(eq(spaces.id, spaceId), eq(spaces.workspaceId, workspaceId)));
  return space ?? null;
}
