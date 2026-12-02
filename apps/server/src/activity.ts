import type { FastifyRequest } from "fastify";
import { activityEvents } from "@kindwall/database";
import type { ActivityAction } from "@kindwall/shared";
import type { Deps } from "./deps";
import type { Viewer } from "./http/session";

export async function record(
  deps: Deps,
  request: FastifyRequest,
  viewer: Viewer,
  action: ActivityAction,
  subject?: { type: string; id: string },
  details: Record<string, unknown> = {},
) {
  await deps.db.insert(activityEvents).values({
    workspaceId: viewer.workspace.id,
    actorId: viewer.user.id,
    action,
    subjectType: subject?.type ?? null,
    subjectId: subject?.id ?? null,
    details,
    ip: request.ip,
  });
}
