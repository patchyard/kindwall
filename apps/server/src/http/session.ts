import type { FastifyReply, FastifyRequest } from "fastify";
import { and, asc, eq, gt, isNull } from "drizzle-orm";
import {
  sessions,
  users,
  workspaceMembers,
  workspaces,
  type User,
  type Workspace,
} from "@kindwall/database";
import type { MemberRole } from "@kindwall/shared";
import type { Deps } from "../deps";
import { sha256, token } from "../lib/crypto";
import { createWorkspace } from "../modules/workspaces";
import { forbidden, signedOut } from "./errors";

export const SESSION_COOKIE = "kindwall_session";
const SESSION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The signed-in person and the workspace they're working in. */
export interface Viewer {
  sessionId: string;
  user: User;
  workspace: Workspace;
  role: MemberRole;
}

export async function startSession(
  deps: Deps,
  request: FastifyRequest,
  reply: FastifyReply,
  userId: string,
  workspaceId: string,
) {
  const raw = token();
  await deps.db.insert(sessions).values({
    id: sha256(raw),
    userId,
    workspaceId,
    expiresAt: new Date(deps.now() + SESSION_DAYS * DAY_MS),
    ip: request.ip,
    userAgent: request.headers["user-agent"]?.slice(0, 300) ?? null,
  });
  reply.setCookie(SESSION_COOKIE, raw, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: deps.settings.secureCookies,
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function endSession(deps: Deps, request: FastifyRequest, reply: FastifyReply) {
  const raw = request.cookies[SESSION_COOKIE];
  if (raw) await deps.db.delete(sessions).where(eq(sessions.id, sha256(raw)));
  reply.clearCookie(SESSION_COOKIE, { path: "/" });
}

const viewers = new WeakMap<FastifyRequest, Viewer | null>();

/** Who's signed in, or null. Looked up once per request. */
export async function findViewer(deps: Deps, request: FastifyRequest): Promise<Viewer | null> {
  if (viewers.has(request)) return viewers.get(request)!;
  const viewer = await lookUpViewer(deps, request);
  viewers.set(request, viewer);
  return viewer;
}

/** Forgets the cached viewer after the session's workspace changes. */
export function forgetViewer(request: FastifyRequest) {
  viewers.delete(request);
}

export async function requireViewer(deps: Deps, request: FastifyRequest): Promise<Viewer> {
  const viewer = await findViewer(deps, request);
  if (!viewer) throw signedOut();
  return viewer;
}

/** Owners and admins manage spaces, people and data; members moderate and build walls. */
export function requireManager(viewer: Viewer) {
  if (viewer.role === "member") throw forbidden("Only owners and admins can do that.");
}

async function lookUpViewer(deps: Deps, request: FastifyRequest): Promise<Viewer | null> {
  const raw = request.cookies[SESSION_COOKIE];
  if (!raw || raw.length > 200) return null;
  const id = sha256(raw);
  const [found] = await deps.db
    .select({ session: sessions, user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(
      and(
        eq(sessions.id, id),
        gt(sessions.expiresAt, new Date(deps.now())),
        isNull(users.deletedAt),
      ),
    );
  if (!found) return null;
  const { session, user } = found;

  let membership = session.workspaceId
    ? await membershipOf(deps, user.id, session.workspaceId)
    : null;
  if (!membership) {
    // The workspace was deleted or they were removed from it: fall back to another one, or
    // give them a fresh workspace so they're never stuck without one.
    const [first] = await deps.db
      .select({ workspace: workspaces, role: workspaceMembers.role })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
      .where(and(eq(workspaceMembers.userId, user.id), isNull(workspaces.deletedAt)))
      .orderBy(asc(workspaceMembers.createdAt))
      .limit(1);
    membership = first ?? {
      workspace: await createWorkspace(deps, `${user.name}'s workspace`, user.id),
      role: "owner",
    };
    await deps.db
      .update(sessions)
      .set({ workspaceId: membership.workspace.id })
      .where(eq(sessions.id, id));
  }

  return { sessionId: id, user, workspace: membership.workspace, role: membership.role };
}

export async function membershipOf(deps: Deps, userId: string, workspaceId: string) {
  const [row] = await deps.db
    .select({ workspace: workspaces, role: workspaceMembers.role })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
    .where(
      and(
        eq(workspaceMembers.userId, userId),
        eq(workspaceMembers.workspaceId, workspaceId),
        isNull(workspaces.deletedAt),
      ),
    );
  return row ?? null;
}
