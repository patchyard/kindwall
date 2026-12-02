/**
 * Roles in a workspace. Owners and admins manage spaces, members and data; members moderate
 * testimonials and build walls.
 */
export const MEMBER_ROLES = ["owner", "admin", "member"] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];
export const MEMBER_ROLE_LABELS: Record<MemberRole, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
};

/** Everything recorded in a workspace's activity log, and how the dashboard words it. */
export const ACTIVITY_LABELS = {
  "workspace.created": "created the workspace",
  "member.added": "added a member",
  "member.role_changed": "changed a member's role",
  "member.removed": "removed a member",
  "space.created": "created a space",
  "space.updated": "changed a space's settings",
  "space.deleted": "deleted a space",
  "space.logo_changed": "changed a space's logo",
  "space.webhook_secret_changed": "replaced a webhook signing secret",
  "testimonial.updated": "changed a testimonial",
  "testimonial.deleted": "deleted a testimonial",
  "testimonial.imported": "imported a testimonial",
  "testimonials.bulk_changed": "changed several testimonials",
  "wall.created": "created a wall",
  "wall.updated": "changed a wall",
  "wall.deleted": "deleted a wall",
  "data.exported": "exported the workspace's testimonials",
} as const;
export type ActivityAction = keyof typeof ACTIVITY_LABELS;

/**
 * The dashboard sends this header with every request that changes something. Browsers can't
 * add it to cross-site requests without a CORS preflight the server never allows, so it stops
 * other sites from acting with a signed-in person's cookie.
 */
export const CLIENT_HEADER = "x-kindwall-client";

export const TESTIMONIAL_STATUSES = ["pending", "approved", "rejected"] as const;
export type TestimonialStatus = (typeof TESTIMONIAL_STATUSES)[number];

export const TESTIMONIAL_STATUS_LABELS: Record<TestimonialStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
};

/** Where a testimonial came from: the public form, or added by hand from elsewhere. */
export const TESTIMONIAL_ORIGINS = ["form", "import"] as const;
export type TestimonialOrigin = (typeof TESTIMONIAL_ORIGINS)[number];

/** Labels for imported testimonials. Shown as "via X" on the wall when the wall allows it. */
export const IMPORT_SOURCES = [
  "x",
  "linkedin",
  "email",
  "google",
  "g2",
  "capterra",
  "producthunt",
  "trustpilot",
  "other",
] as const;
export type ImportSource = (typeof IMPORT_SOURCES)[number];

export const IMPORT_SOURCE_LABELS: Record<ImportSource, string> = {
  x: "X",
  linkedin: "LinkedIn",
  email: "Email",
  google: "Google",
  g2: "G2",
  capterra: "Capterra",
  producthunt: "Product Hunt",
  trustpilot: "Trustpilot",
  other: "Other",
};

export const WALL_LAYOUTS = ["grid", "masonry", "carousel", "list", "spotlight"] as const;
export type WallLayout = (typeof WALL_LAYOUTS)[number];

export const WALL_LAYOUT_LABELS: Record<WallLayout, string> = {
  grid: "Grid",
  masonry: "Masonry",
  carousel: "Carousel",
  list: "List",
  spotlight: "Spotlight (one at a time)",
};

export const WALL_THEMES = ["auto", "light", "dark"] as const;
export type WallTheme = (typeof WALL_THEMES)[number];

export const WALL_SORTS = ["featured", "newest", "oldest", "rating", "random"] as const;
export type WallSort = (typeof WALL_SORTS)[number];

export const WALL_SORT_LABELS: Record<WallSort, string> = {
  featured: "Featured first, then newest",
  newest: "Newest first",
  oldest: "Oldest first",
  rating: "Highest rated first",
  random: "Random on every load",
};

/** `inherit` uses the host page's font, so the widget blends in. */
export const WALL_FONTS = ["inherit", "system", "serif", "mono"] as const;
export type WallFont = (typeof WALL_FONTS)[number];

/** How a field on the collection form behaves. */
export const FIELD_MODES = ["hidden", "optional", "required"] as const;
export type FieldMode = (typeof FIELD_MODES)[number];

/** The optional fields of the collection form. The author's name is always required. */
export const FORM_FIELDS = ["rating", "photo", "title", "email", "website"] as const;
export type FormField = (typeof FORM_FIELDS)[number];

/** What people can send: written testimonials, videos, or either. */
export const SPACE_MODES = ["text", "video", "both"] as const;
export type SpaceMode = (typeof SPACE_MODES)[number];

/** Approve new testimonials automatically, by star rating. */
export const AUTO_APPROVE_RULES = ["off", "5", "4", "all"] as const;
export type AutoApproveRule = (typeof AUTO_APPROVE_RULES)[number];

export const AUTO_APPROVE_LABELS: Record<AutoApproveRule, string> = {
  off: "Never: review everything first",
  "5": "5-star testimonials",
  "4": "4 stars and up",
  all: "Everything (no review)",
};

/**
 * Every piece of text on the collection form. Spaces can override any of them, which is also
 * how the form is translated.
 */
export const DEFAULT_FORM_LABELS = {
  body: "Your testimonial",
  bodyPlaceholder: "What did you like? What changed for you?",
  rating: "Your rating",
  name: "Your name",
  title: "Job title",
  company: "Company",
  email: "Email",
  emailHint: "Only we see this. We may reply to say thanks.",
  website: "Website or profile link",
  photo: "Your photo",
  video: "Record a video",
  videoHint: "Up to {seconds} seconds. You can re-record before sending.",
  orText: "or write instead",
  submit: "Send testimonial",
  optional: "optional",
} as const;
export type FormLabelKey = keyof typeof DEFAULT_FORM_LABELS;
export type FormLabels = Record<FormLabelKey, string>;

/** Upper bounds enforced on both the forms and the server. */
export const LIMITS = {
  nameMax: 80,
  headlineMax: 120,
  messageMax: 600,
  questionMax: 160,
  questionsMax: 3,
  consentTextMax: 500,
  thankYouMax: 400,
  bodyMin: 10,
  bodyMax: 2000,
  authorNameMax: 80,
  authorTitleMax: 120,
  authorCompanyMax: 120,
  emailMax: 254,
  urlMax: 2048,
  tagsMax: 10,
  tagMax: 32,
  videoSecondsMin: 15,
  videoSecondsMax: 180,
  wallItemsMax: 100,
  searchMax: 100,
  labelMax: 200,
  buttonTextMax: 60,
  customCssMax: 10_000,
  headingMax: 160,
  truncateMax: 2000,
  webhookUrlMax: 2048,
} as const;

/** Image types accepted for avatars and logos. Verified by magic bytes on the server. */
export const IMAGE_MIME_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export type ImageMimeType = (typeof IMAGE_MIME_TYPES)[number];

/** Video types accepted for video testimonials (what browsers' MediaRecorder produces). */
export const VIDEO_MIME_TYPES = ["video/webm", "video/mp4"] as const;
export type VideoMimeType = (typeof VIDEO_MIME_TYPES)[number];

export const DEFAULT_BRAND_COLOR = "#e0533d";

/** The consent text shown above the submit button, unless a space overrides it. */
export function defaultConsentText(workspaceName: string): string {
  return `I agree that ${workspaceName} may publish this testimonial, with my name, title and photo or video, on its website and in its marketing.`;
}
