import { sql } from "drizzle-orm";
import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/*
 * Kindwall's data model. A workspace owns spaces (collection pages), the testimonials sent to
 * them, and walls (what gets shown). Every row a workspace owns carries `workspace_id`, and
 * every dashboard query filters on it. Public endpoints find spaces and walls by slug and only
 * ever read approved testimonials.
 */

/** Every timestamp is stored with its time zone. */
const at = (column: string) => timestamp(column, { withTimezone: true });
const key = () =>
  uuid("id")
    .default(sql`gen_random_uuid()`)
    .primaryKey();
const born = () => at("created_at").defaultNow().notNull();
const touched = () =>
  at("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull();
const removed = () => at("deleted_at");
const words = (column: string) =>
  text(column)
    .array()
    .default(sql`'{}'::text[]`)
    .notNull();

export const workspaceRoleEnum = pgEnum("workspace_role", ["owner", "admin", "member"]);
export const testimonialStatusEnum = pgEnum("testimonial_status", [
  "pending",
  "approved",
  "rejected",
]);
export const testimonialOriginEnum = pgEnum("testimonial_origin", ["form", "import"]);
export const wallLayoutEnum = pgEnum("wall_layout", [
  "grid",
  "masonry",
  "carousel",
  "list",
  "spotlight",
]);
export const wallThemeEnum = pgEnum("wall_theme", ["auto", "light", "dark"]);
export const wallSortEnum = pgEnum("wall_sort", [
  "featured",
  "newest",
  "oldest",
  "rating",
  "random",
]);
export const wallFontEnum = pgEnum("wall_font", ["inherit", "system", "serif", "mono"]);
export const fieldModeEnum = pgEnum("field_mode", ["hidden", "optional", "required"]);
export const spaceModeEnum = pgEnum("space_mode", ["text", "video", "both"]);
export const autoApproveEnum = pgEnum("auto_approve", ["off", "5", "4", "all"]);

export const users = pgTable(
  "users",
  {
    id: key(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    passwordHash: text("password_hash").notNull(),
    /** Email me when a testimonial arrives (needs SMTP on the server). */
    notifyNewTestimonials: boolean("notify_new_testimonials").notNull().default(true),
    createdAt: born(),
    updatedAt: touched(),
    deletedAt: removed(),
  },
  (t) => [uniqueIndex("users_by_email").on(t.email)],
);

export const workspaces = pgTable(
  "workspaces",
  {
    id: key(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    createdAt: born(),
    updatedAt: touched(),
    deletedAt: removed(),
  },
  (t) => [uniqueIndex("workspaces_by_slug").on(t.slug)],
);

export const workspaceMembers = pgTable(
  "workspace_members",
  {
    id: key(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: workspaceRoleEnum("role").default("member").notNull(),
    createdAt: born(),
    updatedAt: touched(),
  },
  (t) => [
    uniqueIndex("workspace_members_once").on(t.workspaceId, t.userId),
    index("workspace_members_by_user").on(t.userId),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    /** SHA-256 of the sign-in token. The token itself is only in the person's cookie. */
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    workspaceId: uuid("workspace_id").references(() => workspaces.id, {
      onDelete: "set null",
    }),
    expiresAt: at("expires_at").notNull(),
    ip: text("ip"),
    userAgent: text("user_agent"),
    createdAt: born(),
  },
  (t) => [index("sessions_by_user").on(t.userId), index("sessions_by_expiry").on(t.expiresAt)],
);

/** A product or service you collect testimonials for, with its public collection page. */
export const spaces = pgTable(
  "spaces",
  {
    id: key(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Public: the collection page lives at /c/<slug>. Unique across the server. */
    slug: text("slug").notNull(),
    headline: text("headline").notNull(),
    message: text("message").notNull().default(""),
    questions: words("questions"),
    mode: spaceModeEnum("mode").notNull().default("text"),
    maxVideoSeconds: integer("max_video_seconds").notNull().default(60),
    fieldRating: fieldModeEnum("field_rating").notNull().default("optional"),
    fieldPhoto: fieldModeEnum("field_photo").notNull().default("optional"),
    fieldTitle: fieldModeEnum("field_title").notNull().default("optional"),
    fieldEmail: fieldModeEnum("field_email").notNull().default("optional"),
    fieldWebsite: fieldModeEnum("field_website").notNull().default("hidden"),
    /** Overrides of the form's text (also how the form is translated). */
    labels: jsonb("labels")
      .$type<Record<string, string>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    brandColor: text("brand_color").notNull(),
    logoKey: text("logo_key"),
    logoMimeType: text("logo_mime_type"),
    consentText: text("consent_text").notNull(),
    thankYouMessage: text("thank_you_message").notNull(),
    redirectUrl: text("redirect_url"),
    autoApprove: autoApproveEnum("auto_approve").notNull().default("off"),
    notifyByEmail: boolean("notify_by_email").notNull().default(true),
    webhookUrl: text("webhook_url"),
    /** Signs webhook deliveries (HMAC-SHA256), so receivers can check they came from us. */
    webhookSecret: text("webhook_secret").notNull(),
    isOpen: boolean("is_open").notNull().default(true),
    createdAt: born(),
    updatedAt: touched(),
  },
  (t) => [uniqueIndex("spaces_by_slug").on(t.slug), index("spaces_by_workspace").on(t.workspaceId)],
);

export const testimonials = pgTable(
  "testimonials",
  {
    id: key(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    spaceId: uuid("space_id")
      .notNull()
      .references(() => spaces.id, { onDelete: "cascade" }),
    status: testimonialStatusEnum("status").notNull().default("pending"),
    origin: testimonialOriginEnum("origin").notNull().default("form"),
    /** For imports: where it was originally posted (x, linkedin, ...). */
    source: text("source"),
    sourceUrl: text("source_url"),
    body: text("body"),
    /** True once someone in the workspace changed the author's wording. */
    bodyEdited: boolean("body_edited").notNull().default(false),
    rating: integer("rating"),
    authorName: text("author_name").notNull(),
    authorTitle: text("author_title"),
    authorCompany: text("author_company"),
    /** Private. Never returned by public endpoints. */
    authorEmail: text("author_email"),
    authorUrl: text("author_url"),
    avatarKey: text("avatar_key"),
    avatarMimeType: text("avatar_mime_type"),
    videoKey: text("video_key"),
    videoMimeType: text("video_mime_type"),
    videoBytes: integer("video_bytes"),
    videoDurationSeconds: real("video_duration_seconds"),
    featured: boolean("featured").notNull().default(false),
    tags: words("tags"),
    /** The exact consent text the author agreed to, and when. Null for imports. */
    consentText: text("consent_text"),
    consentedAt: at("consented_at"),
    /** The date shown on walls: submission time, or the original date for imports. */
    testimonialDate: at("testimonial_date").notNull().defaultNow(),
    approvedAt: at("approved_at"),
    createdAt: born(),
    updatedAt: touched(),
  },
  (t) => [
    index("testimonials_for_inbox").on(t.workspaceId, t.status, t.createdAt),
    index("testimonials_for_walls").on(t.spaceId, t.status),
  ],
);

/** A filtered, styled view of a space's approved testimonials, with an embed snippet. */
export const walls = pgTable(
  "walls",
  {
    id: key(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    spaceId: uuid("space_id")
      .notNull()
      .references(() => spaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Public: /w/<slug> and the embed's data-kindwall attribute. Unique across the server. */
    slug: text("slug").notNull(),
    heading: text("heading").notNull().default(""),
    layout: wallLayoutEnum("layout").notNull().default("grid"),
    theme: wallThemeEnum("theme").notNull().default("auto"),
    sort: wallSortEnum("sort").notNull().default("featured"),
    columns: integer("columns").notNull().default(3),
    font: wallFontEnum("font").notNull().default("inherit"),
    accentColor: text("accent_color"),
    cardRadius: integer("card_radius").notNull().default(14),
    cardShadow: boolean("card_shadow").notNull().default(true),
    truncateChars: integer("truncate_chars").notNull().default(0),
    autoplaySeconds: integer("autoplay_seconds").notNull().default(0),
    tags: words("tags"),
    minRating: integer("min_rating").notNull().default(0),
    featuredOnly: boolean("featured_only").notNull().default(false),
    includeText: boolean("include_text").notNull().default(true),
    includeVideo: boolean("include_video").notNull().default(true),
    includeImported: boolean("include_imported").notNull().default(true),
    maxItems: integer("max_items").notNull().default(30),
    showAvatar: boolean("show_avatar").notNull().default(true),
    showAuthorTitle: boolean("show_author_title").notNull().default(true),
    showAuthorLink: boolean("show_author_link").notNull().default(true),
    showRating: boolean("show_rating").notNull().default(true),
    showDate: boolean("show_date").notNull().default(false),
    showSource: boolean("show_source").notNull().default(true),
    showCollectLink: boolean("show_collect_link").notNull().default(false),
    collectLinkLabel: text("collect_link_label").notNull().default("Add yours"),
    showBranding: boolean("show_branding").notNull().default(true),
    customCss: text("custom_css").notNull().default(""),
    createdAt: born(),
    updatedAt: touched(),
  },
  (t) => [uniqueIndex("walls_by_slug").on(t.slug), index("walls_by_workspace").on(t.workspaceId)],
);

/** What happened in a workspace and who did it, shown under Settings → Activity. */
export const activityEvents = pgTable(
  "activity_events",
  {
    id: key(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    subjectType: text("subject_type"),
    subjectId: text("subject_id"),
    details: jsonb("details")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    ip: text("ip"),
    createdAt: born(),
  },
  (t) => [index("activity_by_workspace").on(t.workspaceId, t.createdAt)],
);

/** Raw bytes (Postgres `bytea`), read and written as Node buffers. */
const bytes = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

/**
 * File contents when STORAGE_DRIVER=postgres, for hosts whose disk doesn't survive a restart.
 * Only read by key, after the server has checked the request may see the file.
 */
export const fileBlobs = pgTable("file_blobs", {
  key: text("key").primaryKey(),
  contentType: text("content_type").notNull(),
  data: bytes("data").notNull(),
  createdAt: born(),
});

export type User = typeof users.$inferSelect;
export type Workspace = typeof workspaces.$inferSelect;
export type WorkspaceMember = typeof workspaceMembers.$inferSelect;
export type Session = typeof sessions.$inferSelect;
export type SpaceRow = typeof spaces.$inferSelect;
export type TestimonialRow = typeof testimonials.$inferSelect;
export type NewTestimonialRow = typeof testimonials.$inferInsert;
export type WallRow = typeof walls.$inferSelect;
export type ActivityEvent = typeof activityEvents.$inferSelect;
export type FileBlob = typeof fileBlobs.$inferSelect;
