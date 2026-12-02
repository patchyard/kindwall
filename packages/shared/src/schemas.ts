import { z } from "zod";
import {
  AUTO_APPROVE_RULES,
  MEMBER_ROLES,
  DEFAULT_FORM_LABELS,
  FIELD_MODES,
  IMPORT_SOURCES,
  LIMITS,
  SPACE_MODES,
  TESTIMONIAL_STATUSES,
  WALL_FONTS,
  WALL_LAYOUTS,
  WALL_SORTS,
  WALL_THEMES,
  type FormLabelKey,
} from "./constants";

/** Turns "" into undefined, so optional form fields can be left blank. */
const optionalText = (max: number, message?: string) =>
  z
    .string()
    .trim()
    .max(max, message ?? `Use at most ${max} characters.`)
    .optional()
    .transform((v) => (v ? v : undefined));

const optionalUrl = z
  .string()
  .trim()
  .max(LIMITS.urlMax)
  .optional()
  .transform((v) => (v ? v : undefined))
  .refine((v) => v === undefined || /^https?:\/\/[^\s]+$/i.test(v), {
    message: "Use a full link starting with https://",
  });

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])$/,
    "Use 3–50 lowercase letters, numbers and dashes.",
  );

export const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-f]{6}$/i, "Use a hex colour like #e0533d.");

export const ratingSchema = z.coerce.number().int().min(1).max(5);

const tagsSchema = z
  .array(z.string().trim().toLowerCase().min(1).max(LIMITS.tagMax))
  .max(LIMITS.tagsMax, `Use at most ${LIMITS.tagsMax} tags.`)
  .transform((tags) => [...new Set(tags)]);

/* ── Accounts ─────────────────────────────────────────────────────────────── */

export const signupSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(100),
  email: z
    .email("Enter a valid email address.")
    .max(254)
    .transform((e) => e.toLowerCase()),
  password: z
    .string()
    .min(10, "Use at least 10 characters.")
    .max(200, "Use at most 200 characters."),
});

export const loginSchema = z.object({
  email: z
    .email("Enter a valid email address.")
    .max(254)
    .transform((e) => e.toLowerCase()),
  password: z.string().min(1, "Enter your password.").max(200),
});

/* ── Spaces ───────────────────────────────────────────────────────────────── */

const fieldMode = z.enum(FIELD_MODES);

/** Partial overrides of the form's text. Blank values fall back to the defaults. */
export const formLabelsSchema = z
  .object(
    Object.fromEntries(
      (Object.keys(DEFAULT_FORM_LABELS) as FormLabelKey[]).map((key) => [
        key,
        z.string().trim().max(LIMITS.labelMax).optional(),
      ]),
    ) as Record<FormLabelKey, z.ZodOptional<z.ZodString>>,
  )
  .default({})
  .transform(
    (labels) =>
      Object.fromEntries(Object.entries(labels).filter(([, v]) => v)) as Partial<
        Record<FormLabelKey, string>
      >,
  );

export const spaceSettingsSchema = z.object({
  name: z.string().trim().min(1, "Name the space.").max(LIMITS.nameMax),
  slug: slugSchema,
  headline: z.string().trim().min(1, "Write a headline.").max(LIMITS.headlineMax),
  message: z.string().trim().max(LIMITS.messageMax).default(""),
  questions: z
    .array(z.string().trim().min(1).max(LIMITS.questionMax))
    .max(LIMITS.questionsMax, `Use at most ${LIMITS.questionsMax} questions.`)
    .default([]),
  mode: z.enum(SPACE_MODES).default("text"),
  maxVideoSeconds: z
    .number()
    .int()
    .min(LIMITS.videoSecondsMin)
    .max(LIMITS.videoSecondsMax)
    .default(60),
  fieldRating: fieldMode.default("optional"),
  fieldPhoto: fieldMode.default("optional"),
  fieldTitle: fieldMode.default("optional"),
  fieldEmail: fieldMode.default("optional"),
  fieldWebsite: fieldMode.default("hidden"),
  labels: formLabelsSchema,
  brandColor: hexColorSchema,
  consentText: z
    .string()
    .trim()
    .min(20, "Say clearly how testimonials will be used.")
    .max(LIMITS.consentTextMax),
  thankYouMessage: z.string().trim().min(1).max(LIMITS.thankYouMax),
  redirectUrl: optionalUrl.nullable().default(null),
  autoApprove: z.enum(AUTO_APPROVE_RULES).default("off"),
  notifyByEmail: z.boolean().default(true),
  webhookUrl: optionalUrl.nullable().default(null),
  isOpen: z.boolean().default(true),
});
export type SpaceSettings = z.infer<typeof spaceSettingsSchema>;
export type SpaceSettingsInput = z.input<typeof spaceSettingsSchema>;

/* ── Account and workspaces ───────────────────────────────────────────────── */

export const accountUpdateSchema = z
  .object({
    name: z.string().trim().min(1, "Enter your name.").max(100).optional(),
    notifyNewTestimonials: z.boolean().optional(),
  })
  .refine(
    (v) => v.name !== undefined || v.notifyNewTestimonials !== undefined,
    "Nothing to update.",
  );

export const createWorkspaceSchema = z.object({
  name: z.string().trim().min(1, "Name the workspace.").max(LIMITS.nameMax),
});

/** Adds someone who already has an account on this server. */
export const addMemberSchema = z.object({
  email: z
    .email("Enter a valid email address.")
    .max(254)
    .transform((e) => e.toLowerCase()),
  role: z.enum(["admin", "member"]).default("member"),
});

export const memberRoleSchema = z.object({
  role: z.enum(MEMBER_ROLES),
});

export const createSpaceSchema = z.object({
  name: z.string().trim().min(1, "Name the space.").max(LIMITS.nameMax),
  slug: slugSchema.optional(),
});

/* ── Testimonials ─────────────────────────────────────────────────────────── */

/**
 * Text fields of a public submission. Sent as multipart form fields next to optional
 * `avatar` and `video` files, so everything arrives as strings.
 */
export const publicSubmissionSchema = z.object({
  body: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z
      .string()
      .trim()
      .min(LIMITS.bodyMin, `Write at least ${LIMITS.bodyMin} characters.`)
      .max(LIMITS.bodyMax, `Use at most ${LIMITS.bodyMax} characters.`)
      .optional(),
  ),
  rating: z
    .string()
    .optional()
    .transform((v) => (v ? Number(v) : undefined))
    .pipe(z.number().int().min(1).max(5).optional()),
  authorName: z.string().trim().min(1, "Enter your name.").max(LIMITS.authorNameMax),
  authorTitle: optionalText(LIMITS.authorTitleMax),
  authorCompany: optionalText(LIMITS.authorCompanyMax),
  authorEmail: z
    .string()
    .trim()
    .max(LIMITS.emailMax)
    .optional()
    .transform((v) => (v ? v.toLowerCase() : undefined))
    .refine((v) => v === undefined || z.email().safeParse(v).success, {
      message: "Enter a valid email address.",
    }),
  authorUrl: optionalUrl,
  /** Reported by the browser; clamped rather than trusted. */
  videoSeconds: z
    .string()
    .max(20)
    .optional()
    .transform((v) => {
      const n = v ? Number(v) : NaN;
      return Number.isFinite(n) && n >= 0 ? Math.min(n, LIMITS.videoSecondsMax) : undefined;
    }),
  consent: z.literal("true", { error: "Tick the box to agree before sending." }),
  formToken: z.string().min(10).max(300),
  /** Honeypot: hidden from people, filled in by some bots. Must stay empty. */
  website: z.string().max(0).optional(),
});
export type PublicSubmission = z.infer<typeof publicSubmissionSchema>;

export const testimonialUpdateSchema = z
  .object({
    status: z.enum(TESTIMONIAL_STATUSES).optional(),
    featured: z.boolean().optional(),
    tags: tagsSchema.optional(),
    body: z.string().trim().min(1).max(LIMITS.bodyMax).optional(),
    rating: ratingSchema.nullable().optional(),
    authorName: z.string().trim().min(1).max(LIMITS.authorNameMax).optional(),
    authorTitle: z.string().trim().max(LIMITS.authorTitleMax).nullable().optional(),
    authorCompany: z.string().trim().max(LIMITS.authorCompanyMax).nullable().optional(),
    authorUrl: optionalUrl.nullable(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), "Nothing to update.");
export type TestimonialUpdate = z.infer<typeof testimonialUpdateSchema>;

export const bulkActionSchema = z.object({
  ids: z.array(z.uuid()).min(1).max(200),
  action: z.enum(["approve", "reject", "pending", "delete"]),
});

/** A testimonial added by hand (multipart fields, with an optional `avatar` file). */
export const importSchema = z.object({
  spaceId: z.uuid("Choose a space."),
  body: z.string().trim().min(1, "Paste the testimonial.").max(LIMITS.bodyMax),
  authorName: z.string().trim().min(1, "Enter the author's name.").max(LIMITS.authorNameMax),
  authorTitle: optionalText(LIMITS.authorTitleMax),
  authorCompany: optionalText(LIMITS.authorCompanyMax),
  authorUrl: optionalUrl,
  rating: z
    .string()
    .optional()
    .transform((v) => (v ? Number(v) : undefined))
    .pipe(z.number().int().min(1).max(5).optional()),
  source: z.enum(IMPORT_SOURCES).default("other"),
  sourceUrl: optionalUrl,
  date: z
    .string()
    .optional()
    .transform((v) => (v ? v : undefined))
    .refine((v) => v === undefined || !Number.isNaN(Date.parse(v)), "Use a valid date."),
});
export type ImportInput = z.infer<typeof importSchema>;

export const testimonialListQuerySchema = z.object({
  status: z.enum(TESTIMONIAL_STATUSES).optional(),
  spaceId: z.uuid().optional(),
  q: z.string().trim().max(LIMITS.searchMax).optional(),
  featured: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "true")),
  before: z.iso.datetime().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
export type TestimonialListQuery = z.infer<typeof testimonialListQuerySchema>;

/* ── Walls ────────────────────────────────────────────────────────────────── */

export const wallSettingsSchema = z
  .object({
    name: z.string().trim().min(1, "Name the wall.").max(LIMITS.nameMax),
    slug: slugSchema,
    spaceId: z.uuid("Choose a space."),
    heading: z.string().trim().max(LIMITS.headingMax).default(""),
    layout: z.enum(WALL_LAYOUTS).default("grid"),
    theme: z.enum(WALL_THEMES).default("auto"),
    sort: z.enum(WALL_SORTS).default("featured"),
    columns: z.number().int().min(1).max(4).default(3),
    font: z.enum(WALL_FONTS).default("inherit"),
    accentColor: hexColorSchema.nullable().default(null),
    cardRadius: z.number().int().min(0).max(32).default(14),
    cardShadow: z.boolean().default(true),
    truncateChars: z.number().int().min(0).max(LIMITS.truncateMax).default(0),
    autoplaySeconds: z.number().int().min(0).max(60).default(0),
    tags: tagsSchema.default([]),
    minRating: z.number().int().min(0).max(5).default(0),
    featuredOnly: z.boolean().default(false),
    includeText: z.boolean().default(true),
    includeVideo: z.boolean().default(true),
    includeImported: z.boolean().default(true),
    maxItems: z.number().int().min(1).max(LIMITS.wallItemsMax).default(30),
    showAvatar: z.boolean().default(true),
    showAuthorTitle: z.boolean().default(true),
    showAuthorLink: z.boolean().default(true),
    showRating: z.boolean().default(true),
    showDate: z.boolean().default(false),
    showSource: z.boolean().default(true),
    showCollectLink: z.boolean().default(false),
    collectLinkLabel: z.string().trim().min(1).max(LIMITS.buttonTextMax).default("Add yours"),
    showBranding: z.boolean().default(true),
    customCss: z
      .string()
      .max(LIMITS.customCssMax, "Keep custom CSS under 10,000 characters.")
      .default(""),
  })
  .refine((w) => w.includeText || w.includeVideo, {
    message: "Show text, video or both.",
    path: ["includeText"],
  });
export type WallSettings = z.infer<typeof wallSettingsSchema>;
export type WallSettingsInput = z.input<typeof wallSettingsSchema>;

export const createWallSchema = z.object({
  name: z.string().trim().min(1, "Name the wall.").max(LIMITS.nameMax),
  spaceId: z.uuid("Choose a space."),
  slug: slugSchema.optional(),
});
