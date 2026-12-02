import type { FastifyInstance } from "fastify";
import { and, asc, count, eq, isNull } from "drizzle-orm";
import { users, workspaceMembers, workspaces, type User, type Workspace } from "@kindwall/database";
import {
  accountUpdateSchema,
  loginSchema,
  signupSchema,
  type Account,
  type MemberRole,
  type ServerConfig,
  type WorkspaceSummary,
} from "@kindwall/shared";
import type { Deps } from "../deps";
import { ApiError, conflict, forbidden, parse } from "../http/errors";
import { endSession, requireViewer, startSession } from "../http/session";
import { checkPassword, hashPassword, UNKNOWN_USER_HASH } from "../lib/crypto";
import { isUniqueViolation } from "../lib/slug";
import { createWorkspace } from "./workspaces";

export async function workspacesOf(deps: Deps, userId: string): Promise<WorkspaceSummary[]> {
  return deps.db
    .select({
      id: workspaces.id,
      name: workspaces.name,
      slug: workspaces.slug,
      role: workspaceMembers.role,
    })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
    .where(and(eq(workspaceMembers.userId, userId), isNull(workspaces.deletedAt)))
    .orderBy(asc(workspaces.name));
}

export async function accountView(
  deps: Deps,
  user: User,
  workspace: Workspace,
  role: MemberRole,
): Promise<Account> {
  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      notifyNewTestimonials: user.notifyNewTestimonials,
    },
    workspace: { id: workspace.id, name: workspace.name, slug: workspace.slug, role },
    workspaces: await workspacesOf(deps, user.id),
  };
}

const wrongPassword = () =>
  new ApiError(400, "invalid_input", "That email and password don't match an account here.");

export function accountRoutes(app: FastifyInstance, deps: Deps) {
  // Sign-up and sign-in attempts per IP per minute: 10 with the default RATE_LIMIT_MAX of 300.
  const strict = {
    rateLimit: {
      max: Math.max(5, Math.floor(deps.settings.RATE_LIMIT_MAX / 30)),
      timeWindow: "1 minute",
    },
  };

  app.get("/api/server", async (): Promise<ServerConfig> => {
    const [{ value: people } = { value: 0 }] = await deps.db.select({ value: count() }).from(users);
    return {
      // The first account can always be created, so a fresh server can be set up.
      allowSignup: deps.settings.ALLOW_SIGNUP || people === 0,
      videoEnabled: deps.settings.videoEnabled,
      emailEnabled: deps.mail.enabled,
      maxImageBytes: deps.settings.MAX_IMAGE_BYTES,
      maxVideoBytes: deps.settings.MAX_VIDEO_BYTES,
    };
  });

  app.post("/api/account/signup", { config: strict }, async (request, reply) => {
    const input = parse(signupSchema, request.body);
    if (!deps.settings.ALLOW_SIGNUP) {
      const [{ value: people } = { value: 0 }] = await deps.db
        .select({ value: count() })
        .from(users);
      if (people > 0) {
        throw forbidden(
          "Sign-up is turned off on this server. Ask the person who runs it for an account.",
        );
      }
    }
    let user: User;
    try {
      [user] = (await deps.db
        .insert(users)
        .values({
          name: input.name,
          email: input.email,
          passwordHash: await hashPassword(input.password),
        })
        .returning()) as [User];
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw conflict("email", "There's already an account with this email. Sign in instead.");
      }
      throw error;
    }
    const workspace = await createWorkspace(deps, `${input.name}'s workspace`, user.id);
    await startSession(deps, request, reply, user.id, workspace.id);
    return reply.status(201).send(await accountView(deps, user, workspace, "owner"));
  });

  app.post("/api/account/login", { config: strict }, async (request, reply) => {
    const input = parse(loginSchema, request.body);
    const [user] = await deps.db
      .select()
      .from(users)
      .where(and(eq(users.email, input.email), isNull(users.deletedAt)));
    const matches = await checkPassword(input.password, user?.passwordHash ?? UNKNOWN_USER_HASH);
    if (!user || !matches) throw wrongPassword();

    const [first] = await deps.db
      .select({ workspace: workspaces, role: workspaceMembers.role })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
      .where(and(eq(workspaceMembers.userId, user.id), isNull(workspaces.deletedAt)))
      .orderBy(asc(workspaceMembers.createdAt))
      .limit(1);
    const membership = first ?? {
      workspace: await createWorkspace(deps, `${user.name}'s workspace`, user.id),
      role: "owner" as const,
    };
    await startSession(deps, request, reply, user.id, membership.workspace.id);
    return accountView(deps, user, membership.workspace, membership.role);
  });

  app.post("/api/account/logout", async (request, reply) => {
    await endSession(deps, request, reply);
    return reply.status(204).send();
  });

  app.get("/api/account", async (request) => {
    const viewer = await requireViewer(deps, request);
    return accountView(deps, viewer.user, viewer.workspace, viewer.role);
  });

  app.patch("/api/account", async (request) => {
    const viewer = await requireViewer(deps, request);
    const input = parse(accountUpdateSchema, request.body);
    const [user] = await deps.db
      .update(users)
      .set(input)
      .where(eq(users.id, viewer.user.id))
      .returning();
    return accountView(deps, user!, viewer.workspace, viewer.role);
  });
}
