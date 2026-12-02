import type {
  AutoApproveRule,
  FieldMode,
  FormLabels,
  ImportSource,
  MemberRole,
  SpaceMode,
  TestimonialOrigin,
  TestimonialStatus,
  WallFont,
  WallLayout,
  WallSort,
  WallTheme,
} from "./constants";

/**
 * Shapes returned by the public endpoints. These are what the embed widget and the public
 * pages see, so they must never include private fields (author email, consent details,
 * rejected or pending testimonials). Media URLs are absolute, because the widget runs on
 * other people's sites.
 */
export interface PublicTestimonial {
  id: string;
  body: string | null;
  rating: number | null;
  authorName: string;
  authorTitle: string | null;
  authorCompany: string | null;
  authorUrl: string | null;
  avatarUrl: string | null;
  video: { url: string; mimeType: string; durationSeconds: number | null } | null;
  origin: TestimonialOrigin;
  source: ImportSource | null;
  sourceUrl: string | null;
  /** ISO date of the testimonial (submission, or the original date for imports). */
  date: string;
  featured: boolean;
}

/** Display options a wall passes to the widget. */
export interface WallDisplay {
  heading: string;
  layout: WallLayout;
  theme: WallTheme;
  columns: number;
  font: WallFont;
  /** The wall's accent colour, or the space's brand colour. */
  accentColor: string;
  cardRadius: number;
  cardShadow: boolean;
  /** 0 shows the full text; otherwise longer testimonials get a "Read more" toggle. */
  truncateChars: number;
  /** Carousel and spotlight: seconds between slides, 0 for manual only. */
  autoplaySeconds: number;
  showAvatar: boolean;
  showAuthorTitle: boolean;
  showAuthorLink: boolean;
  showRating: boolean;
  showDate: boolean;
  showSource: boolean;
  showBranding: boolean;
  collectLinkLabel: string;
  customCss: string;
}

export interface PublicWall {
  slug: string;
  name: string;
  display: WallDisplay;
  /** Link to the collection page, when the wall shows it and the space accepts submissions. */
  collectUrl: string | null;
  space: { name: string; logoUrl: string | null };
  testimonials: PublicTestimonial[];
}

/** What the collection page needs to render its form. */
export interface PublicSpace {
  slug: string;
  name: string;
  workspaceName: string;
  headline: string;
  message: string;
  questions: string[];
  mode: SpaceMode;
  maxVideoSeconds: number;
  fields: {
    rating: FieldMode;
    photo: FieldMode;
    title: FieldMode;
    email: FieldMode;
    website: FieldMode;
  };
  /** Every label, with the space's overrides applied. */
  labels: FormLabels;
  brandColor: string;
  logoUrl: string | null;
  consentText: string;
  thankYouMessage: string;
  redirectUrl: string | null;
  isOpen: boolean;
  /** Signed token the form sends back; it lets the server reject instant bot submissions. */
  formToken: string;
  limits: { maxImageBytes: number; maxVideoBytes: number; bodyMax: number };
}

/** A testimonial as the dashboard sees it (members of the owning workspace only). */
export interface Testimonial {
  id: string;
  spaceId: string;
  spaceName: string;
  status: TestimonialStatus;
  origin: TestimonialOrigin;
  source: ImportSource | null;
  sourceUrl: string | null;
  body: string | null;
  bodyEdited: boolean;
  rating: number | null;
  authorName: string;
  authorTitle: string | null;
  authorCompany: string | null;
  authorEmail: string | null;
  authorUrl: string | null;
  avatarUrl: string | null;
  video: { url: string; mimeType: string; bytes: number; durationSeconds: number | null } | null;
  featured: boolean;
  tags: string[];
  consentText: string | null;
  consentedAt: string | null;
  date: string;
  approvedAt: string | null;
  createdAt: string;
}

export interface Space {
  id: string;
  name: string;
  slug: string;
  headline: string;
  message: string;
  questions: string[];
  mode: SpaceMode;
  maxVideoSeconds: number;
  fieldRating: FieldMode;
  fieldPhoto: FieldMode;
  fieldTitle: FieldMode;
  fieldEmail: FieldMode;
  fieldWebsite: FieldMode;
  /** Only the overridden labels. */
  labels: Partial<FormLabels>;
  brandColor: string;
  logoUrl: string | null;
  consentText: string;
  thankYouMessage: string;
  redirectUrl: string | null;
  autoApprove: AutoApproveRule;
  notifyByEmail: boolean;
  webhookUrl: string | null;
  /** Shared secret for verifying webhook signatures. Only shown to admins. */
  webhookSecret: string | null;
  isOpen: boolean;
  counts: { pending: number; approved: number; rejected: number };
  collectUrl: string;
  createdAt: string;
}

export interface Wall {
  id: string;
  name: string;
  slug: string;
  spaceId: string;
  spaceName: string;
  heading: string;
  layout: WallLayout;
  theme: WallTheme;
  sort: WallSort;
  columns: number;
  font: WallFont;
  accentColor: string | null;
  cardRadius: number;
  cardShadow: boolean;
  truncateChars: number;
  autoplaySeconds: number;
  tags: string[];
  minRating: number;
  featuredOnly: boolean;
  includeText: boolean;
  includeVideo: boolean;
  includeImported: boolean;
  maxItems: number;
  showAvatar: boolean;
  showAuthorTitle: boolean;
  showAuthorLink: boolean;
  showRating: boolean;
  showDate: boolean;
  showSource: boolean;
  showCollectLink: boolean;
  collectLinkLabel: string;
  showBranding: boolean;
  customCss: string;
  publicUrl: string;
  embedCode: string;
  createdAt: string;
}

/** Server capabilities the dashboard adapts to. */
export interface ServerConfig {
  allowSignup: boolean;
  videoEnabled: boolean;
  emailEnabled: boolean;
  maxImageBytes: number;
  maxVideoBytes: number;
}

/** A workspace the signed-in person belongs to, and their role in it. */
export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  role: MemberRole;
}

/** GET /api/account: who is signed in, and the workspace they're working in. */
export interface Account {
  user: { id: string; name: string; email: string; notifyNewTestimonials: boolean };
  workspace: WorkspaceSummary;
  workspaces: WorkspaceSummary[];
}

export interface Member {
  userId: string;
  name: string;
  email: string;
  role: MemberRole;
  joinedAt: string;
}

export interface ActivityItem {
  id: string;
  action: string;
  actorName: string | null;
  subjectType: string | null;
  subjectId: string | null;
  details: Record<string, unknown>;
  createdAt: string;
}

/** Counts for the dashboard's navigation and empty states. */
export interface Overview {
  pending: number;
  approved: number;
  rejected: number;
  spaces: number;
  walls: number;
}

/** A page of results. Pass `nextCursor` back as `before` for the next page. */
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/** What the collection page gets back after sending. */
export interface SubmissionReceipt {
  id: string | null;
  thankYouMessage: string;
  redirectUrl: string | null;
}

export interface WebhookTestResult {
  ok: boolean;
  status: number | null;
  error: string | null;
}

/** Every error response: `{ "error": { code, message, fields? } }`. */
export interface ApiErrorBody {
  error: { code: string; message: string; fields?: Record<string, string> };
}
