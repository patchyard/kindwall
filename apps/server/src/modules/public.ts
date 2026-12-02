import type { FastifyInstance, FastifyReply } from "fastify";
import { and, eq, sql } from "drizzle-orm";
import { spaces, testimonials, walls, workspaces, type SpaceRow } from "@kindwall/database";
import {
  isAutoApproved,
  publicSubmissionSchema,
  type FieldMode,
  type SubmissionReceipt,
} from "@kindwall/shared";
import type { Deps } from "../deps";
import { sendFile } from "../files/send";
import { ApiError, forbidden, invalid, notFound, parse, unsupportedFile } from "../http/errors";
import { readMultipart, type Upload } from "../http/multipart";
import { idOr404 } from "../http/params";
import { checkFormToken, issueFormToken, token } from "../lib/crypto";
import { FILE_EXTENSIONS, imageType, videoType } from "../lib/sniff";
import { testimonialArrived } from "../notify";
import { VERSION } from "../version";
import { publicSpaceView, testimonialView } from "../views";
import { publicWall } from "./walls";

const SLUG = /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/;

async function spaceBySlug(deps: Deps, slug: string) {
  if (!SLUG.test(slug)) return null;
  const [row] = await deps.db
    .select({ space: spaces, workspaceName: workspaces.name })
    .from(spaces)
    .innerJoin(workspaces, eq(workspaces.id, spaces.workspaceId))
    .where(and(eq(spaces.slug, slug), sql`${workspaces.deletedAt} is null`));
  return row ?? null;
}

/** Lets any website load the response (walls and media are embedded on customers' sites). */
function anyOrigin(reply: FastifyReply) {
  return reply
    .header("Access-Control-Allow-Origin", "*")
    .header("Cross-Origin-Resource-Policy", "cross-origin");
}

/** A field the space hides is dropped even if a client sends it anyway. */
function keep<T>(mode: FieldMode, value: T | undefined): T | null {
  return mode === "hidden" ? null : (value ?? null);
}

export function publicRoutes(app: FastifyInstance, deps: Deps) {
  app.get("/api/health", async (_request, reply) => {
    const checks = { database: "ok", storage: "ok" };
    try {
      await deps.db.execute(sql`select 1`);
    } catch {
      checks.database = "failing";
    }
    try {
      await deps.files.check();
    } catch {
      checks.storage = "failing";
    }
    const ok = checks.database === "ok" && checks.storage === "ok";
    return reply
      .status(ok ? 200 : 503)
      .header("Cache-Control", "no-store")
      .send({ status: ok ? "ok" : "failing", version: VERSION, checks });
  });

  /* ── Collection pages ────────────────────────────────────────────────────── */

  app.get<{ Params: { slug: string } }>("/api/public/spaces/:slug", async (request, reply) => {
    const found = await spaceBySlug(deps, request.params.slug);
    if (!found) throw notFound("That collection page");
    reply.header("Cache-Control", "no-store");
    return publicSpaceView(
      deps,
      found.space,
      found.workspaceName,
      issueFormToken(deps.settings.secret, found.space.id, deps.now()),
    );
  });

  app.post<{ Params: { slug: string } }>(
    "/api/public/spaces/:slug/testimonials",
    { config: { rateLimit: { max: deps.settings.SUBMISSIONS_PER_HOUR, timeWindow: "1 hour" } } },
    async (request, reply) => {
      const found = await spaceBySlug(deps, request.params.slug);
      if (!found) throw notFound("That collection page");
      const space = found.space;
      const receipt = (id: string | null): SubmissionReceipt => ({
        id,
        thankYouMessage: space.thankYouMessage,
        redirectUrl: space.redirectUrl,
      });

      const { fields, files } = await readMultipart(request, {
        avatar: {
          maxBytes: deps.settings.MAX_IMAGE_BYTES,
          tooLarge: "That photo is too large. Choose a smaller one.",
        },
        video: {
          maxBytes: Math.max(deps.settings.MAX_VIDEO_BYTES, 1),
          tooLarge: "That video is too large. Record a shorter one.",
        },
      });
      // Bots that fill in the hidden field get a normal-looking answer and nothing is saved.
      if (fields.website) return reply.status(201).send(receipt(null));
      if (!space.isOpen) throw forbidden(`${space.name} isn't collecting testimonials right now.`);

      const input = parse(publicSubmissionSchema, fields);
      const tokenCheck = checkFormToken(
        deps.settings.secret,
        space.id,
        input.formToken,
        deps.settings.MIN_FORM_SECONDS,
        deps.now(),
      );
      if (tokenCheck === "too_fast") {
        throw new ApiError(
          422,
          "too_fast",
          "That was quick! Take a moment to read it over, then send it again.",
        );
      }
      if (tokenCheck !== "ok") {
        throw new ApiError(
          422,
          "form_expired",
          "This form has expired. We've refreshed it; please send it again.",
        );
      }

      const submission = checkFields(deps, space, input, files);
      const stored: string[] = [];
      try {
        const avatar = submission.avatar
          ? await store(deps, space, "avatar", submission.avatar)
          : null;
        if (avatar) stored.push(avatar.key);
        const video = submission.video ? await store(deps, space, "video", submission.video) : null;
        if (video) stored.push(video.key);

        const now = new Date(deps.now());
        const approved = isAutoApproved(space.autoApprove, submission.rating);
        const [row] = await deps.db
          .insert(testimonials)
          .values({
            workspaceId: space.workspaceId,
            spaceId: space.id,
            status: approved ? "approved" : "pending",
            origin: "form",
            body: submission.body,
            rating: submission.rating,
            authorName: input.authorName,
            authorTitle: submission.authorTitle,
            authorCompany: submission.authorCompany,
            authorEmail: submission.authorEmail,
            authorUrl: submission.authorUrl,
            avatarKey: avatar?.key ?? null,
            avatarMimeType: avatar?.type ?? null,
            videoKey: video?.key ?? null,
            videoMimeType: video?.type ?? null,
            videoBytes: video ? submission.video!.data.length : null,
            videoDurationSeconds: video ? (input.videoSeconds ?? null) : null,
            consentText: space.consentText,
            consentedAt: now,
            testimonialDate: now,
            approvedAt: approved ? now : null,
          })
          .returning();
        testimonialArrived(deps, space, testimonialView(deps, row!, space.name));
        return reply.status(201).send(receipt(row!.id));
      } catch (error) {
        await deps.files.remove(stored).catch(() => undefined);
        throw error;
      }
    },
  );

  /* ── Walls and their media ───────────────────────────────────────────────── */

  app.get<{ Params: { slug: string } }>("/api/public/walls/:slug", async (request, reply) => {
    anyOrigin(reply);
    const slug = request.params.slug;
    if (!SLUG.test(slug)) throw notFound("That wall");
    const [row] = await deps.db
      .select({ wall: walls, space: spaces })
      .from(walls)
      .innerJoin(spaces, eq(spaces.id, walls.spaceId))
      .where(eq(walls.slug, slug));
    if (!row) throw notFound("That wall");
    // Short, so approvals show up within a minute without hammering the server.
    reply.header("Cache-Control", "public, max-age=60");
    return publicWall(deps, row.wall, row.space);
  });

  for (const kind of ["avatar", "video"] as const) {
    app.get<{ Params: { id: string } }>(
      `/api/public/testimonials/:id/${kind}`,
      async (request, reply) => {
        const id = idOr404(request.params.id, "That file");
        const [row] = await deps.db
          .select()
          .from(testimonials)
          .where(and(eq(testimonials.id, id), eq(testimonials.status, "approved")));
        if (!row) throw notFound("That file");
        const file =
          kind === "avatar"
            ? { key: row.avatarKey, mimeType: row.avatarMimeType }
            : { key: row.videoKey, mimeType: row.videoMimeType };
        return sendFile(request, reply, deps.files, file, "public");
      },
    );
  }
}

type Submission = ReturnType<typeof publicSubmissionSchema.parse>;

/** Applies the space's rules: which fields it asks for, and whether it takes text, video or both. */
function checkFields(
  deps: Deps,
  space: SpaceRow,
  input: Submission,
  files: Record<string, Upload>,
) {
  const mode = deps.settings.videoEnabled ? space.mode : "text";
  const errors: Record<string, string> = {};
  const required = (fieldMode: FieldMode, present: boolean, field: string, message: string) => {
    if (fieldMode === "required" && !present) errors[field] = message;
  };

  const video = mode === "text" ? undefined : files.video;
  const avatar = space.fieldPhoto === "hidden" ? undefined : files.avatar;
  if (avatar && !imageType(avatar.data))
    throw unsupportedFile("avatar", "Use a PNG, JPEG or WebP photo.");
  if (video && !videoType(video.data)) throw unsupportedFile("video", "Use a WebM or MP4 video.");

  const body = mode === "video" ? undefined : input.body;
  if (mode === "text" && !body) errors.body = "Write your testimonial.";
  if (mode === "video" && !video) errors.video = "Record or upload a video.";
  if (mode === "both" && !body && !video) errors.body = "Write a testimonial or record a video.";

  required(space.fieldRating, input.rating !== undefined, "rating", "Choose a star rating.");
  required(space.fieldTitle, Boolean(input.authorTitle), "authorTitle", "Enter your job title.");
  required(
    space.fieldEmail,
    Boolean(input.authorEmail),
    "authorEmail",
    "Enter your email address.",
  );
  required(space.fieldWebsite, Boolean(input.authorUrl), "authorUrl", "Enter a link.");
  required(space.fieldPhoto, Boolean(avatar), "avatar", "Add a photo of yourself.");
  if (Object.keys(errors).length) throw invalid("Check the highlighted fields.", errors);

  return {
    body: body ?? null,
    rating: keep(space.fieldRating, input.rating),
    authorTitle: keep(space.fieldTitle, input.authorTitle),
    // Job title and company are one field on the form.
    authorCompany: keep(space.fieldTitle, input.authorCompany),
    authorEmail: keep(space.fieldEmail, input.authorEmail),
    authorUrl: keep(space.fieldWebsite, input.authorUrl),
    avatar,
    video,
  };
}

async function store(deps: Deps, space: SpaceRow, kind: "avatar" | "video", upload: Upload) {
  const type = kind === "avatar" ? imageType(upload.data)! : videoType(upload.data)!;
  const key = `testimonials/${space.id}/${kind}-${token(8)}.${FILE_EXTENSIONS[type]}`;
  await deps.files.put(key, upload.data, type);
  return { key, type };
}
