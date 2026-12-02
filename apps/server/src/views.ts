import type { SpaceRow, TestimonialRow, WallRow } from "@kindwall/database";
import {
  resolveLabels,
  type FormLabelKey,
  type ImportSource,
  type PublicSpace,
  type PublicTestimonial,
  type Space,
  type Testimonial,
  type Wall,
  type WallDisplay,
} from "@kindwall/shared";
import type { Deps } from "./deps";
import { sha256 } from "./lib/crypto";

/*
 * Turns database rows into what the API returns. Public views are separate functions with
 * their own field lists, so a private field can't leak by being added to a shared object.
 */

/** Changes whenever a file is replaced, so URLs can be cached for a long time. */
const version = (key: string) => sha256(key).slice(0, 10);

export function logoUrl(deps: Deps, space: Pick<SpaceRow, "id" | "logoKey">): string | null {
  return space.logoKey
    ? `${deps.settings.appUrl}/api/spaces/${space.id}/logo?v=${version(space.logoKey)}`
    : null;
}

export const collectUrl = (deps: Deps, slug: string) => `${deps.settings.appUrl}/c/${slug}`;

export interface SpaceCounts {
  pending: number;
  approved: number;
  rejected: number;
}

export function spaceView(
  deps: Deps,
  row: SpaceRow,
  counts: SpaceCounts,
  canManage: boolean,
): Space {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    headline: row.headline,
    message: row.message,
    questions: row.questions,
    mode: deps.settings.videoEnabled ? row.mode : "text",
    maxVideoSeconds: row.maxVideoSeconds,
    fieldRating: row.fieldRating,
    fieldPhoto: row.fieldPhoto,
    fieldTitle: row.fieldTitle,
    fieldEmail: row.fieldEmail,
    fieldWebsite: row.fieldWebsite,
    labels: row.labels as Partial<Record<FormLabelKey, string>>,
    brandColor: row.brandColor,
    logoUrl: logoUrl(deps, row),
    consentText: row.consentText,
    thankYouMessage: row.thankYouMessage,
    redirectUrl: row.redirectUrl,
    autoApprove: row.autoApprove,
    notifyByEmail: row.notifyByEmail,
    webhookUrl: row.webhookUrl,
    webhookSecret: canManage ? row.webhookSecret : null,
    isOpen: row.isOpen,
    counts,
    collectUrl: collectUrl(deps, row.slug),
    createdAt: row.createdAt.toISOString(),
  };
}

export function publicSpaceView(
  deps: Deps,
  row: SpaceRow,
  workspaceName: string,
  formToken: string,
): PublicSpace {
  return {
    slug: row.slug,
    name: row.name,
    workspaceName,
    headline: row.headline,
    message: row.message,
    questions: row.questions,
    mode: deps.settings.videoEnabled ? row.mode : "text",
    maxVideoSeconds: row.maxVideoSeconds,
    fields: {
      rating: row.fieldRating,
      photo: row.fieldPhoto,
      title: row.fieldTitle,
      email: row.fieldEmail,
      website: row.fieldWebsite,
    },
    labels: resolveLabels(row.labels as Partial<Record<FormLabelKey, string>>),
    brandColor: row.brandColor,
    logoUrl: logoUrl(deps, row),
    consentText: row.consentText,
    thankYouMessage: row.thankYouMessage,
    redirectUrl: row.redirectUrl,
    isOpen: row.isOpen,
    formToken,
    limits: {
      maxImageBytes: deps.settings.MAX_IMAGE_BYTES,
      maxVideoBytes: deps.settings.MAX_VIDEO_BYTES,
      bodyMax: 2000,
    },
  };
}

function mediaUrl(
  deps: Deps,
  row: TestimonialRow,
  kind: "avatar" | "video",
  access: "public" | "private",
) {
  const key = kind === "avatar" ? row.avatarKey : row.videoKey;
  if (!key) return null;
  const base = access === "public" ? "/api/public/testimonials" : "/api/testimonials";
  return `${deps.settings.appUrl}${base}/${row.id}/${kind}?v=${version(key)}`;
}

/** For members of the workspace, and for webhooks to the workspace's own endpoints. */
export function testimonialView(deps: Deps, row: TestimonialRow, spaceName: string): Testimonial {
  return {
    id: row.id,
    spaceId: row.spaceId,
    spaceName,
    status: row.status,
    origin: row.origin,
    source: row.source as ImportSource | null,
    sourceUrl: row.sourceUrl,
    body: row.body,
    bodyEdited: row.bodyEdited,
    rating: row.rating,
    authorName: row.authorName,
    authorTitle: row.authorTitle,
    authorCompany: row.authorCompany,
    authorEmail: row.authorEmail,
    authorUrl: row.authorUrl,
    avatarUrl: mediaUrl(deps, row, "avatar", "private"),
    video: row.videoKey
      ? {
          url: mediaUrl(deps, row, "video", "private")!,
          mimeType: row.videoMimeType ?? "video/webm",
          bytes: row.videoBytes ?? 0,
          durationSeconds: row.videoDurationSeconds,
        }
      : null,
    featured: row.featured,
    tags: row.tags,
    consentText: row.consentText,
    consentedAt: row.consentedAt?.toISOString() ?? null,
    date: row.testimonialDate.toISOString(),
    approvedAt: row.approvedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

/** What walls and the widget get: approved testimonials only, without private fields. */
export function publicTestimonialView(deps: Deps, row: TestimonialRow): PublicTestimonial {
  return {
    id: row.id,
    body: row.body,
    rating: row.rating,
    authorName: row.authorName,
    authorTitle: row.authorTitle,
    authorCompany: row.authorCompany,
    authorUrl: row.authorUrl,
    avatarUrl: mediaUrl(deps, row, "avatar", "public"),
    video: row.videoKey
      ? {
          url: mediaUrl(deps, row, "video", "public")!,
          mimeType: row.videoMimeType ?? "video/webm",
          durationSeconds: row.videoDurationSeconds,
        }
      : null,
    origin: row.origin,
    source: row.source as ImportSource | null,
    sourceUrl: row.sourceUrl,
    date: row.testimonialDate.toISOString(),
    featured: row.featured,
  };
}

export function wallDisplay(
  wall: Pick<
    WallRow,
    | "heading"
    | "layout"
    | "theme"
    | "columns"
    | "font"
    | "accentColor"
    | "cardRadius"
    | "cardShadow"
    | "truncateChars"
    | "autoplaySeconds"
    | "showAvatar"
    | "showAuthorTitle"
    | "showAuthorLink"
    | "showRating"
    | "showDate"
    | "showSource"
    | "showBranding"
    | "collectLinkLabel"
    | "customCss"
  >,
  brandColor: string,
): WallDisplay {
  return {
    heading: wall.heading,
    layout: wall.layout,
    theme: wall.theme,
    columns: wall.columns,
    font: wall.font,
    accentColor: wall.accentColor ?? brandColor,
    cardRadius: wall.cardRadius,
    cardShadow: wall.cardShadow,
    truncateChars: wall.truncateChars,
    autoplaySeconds: wall.autoplaySeconds,
    showAvatar: wall.showAvatar,
    showAuthorTitle: wall.showAuthorTitle,
    showAuthorLink: wall.showAuthorLink,
    showRating: wall.showRating,
    showDate: wall.showDate,
    showSource: wall.showSource,
    showBranding: wall.showBranding,
    collectLinkLabel: wall.collectLinkLabel,
    customCss: wall.customCss,
  };
}

export const wallUrl = (deps: Deps, slug: string) => `${deps.settings.appUrl}/w/${slug}`;

export function embedCode(deps: Deps, slug: string): string {
  return `<div data-kindwall="${slug}"></div>\n<script src="${deps.settings.appUrl}/embed.js" async></script>`;
}

export function wallView(deps: Deps, row: WallRow, spaceName: string): Wall {
  const { workspaceId: _workspace, updatedAt: _updated, createdAt, ...settings } = row;
  return {
    ...settings,
    spaceName,
    publicUrl: wallUrl(deps, row.slug),
    embedCode: embedCode(deps, row.slug),
    createdAt: createdAt.toISOString(),
  };
}
