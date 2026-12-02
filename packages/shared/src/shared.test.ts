import { describe, expect, it } from "vitest";
import {
  fillLabel,
  isAutoApproved,
  resolveLabels,
  importSchema,
  publicSubmissionSchema,
  slugSchema,
  spaceSettingsSchema,
  suggestSlug,
  testimonialUpdateSchema,
  wallSettingsSchema,
  formatSeconds,
} from "./index";

const base = {
  authorName: "Dana",
  consent: "true",
  formToken: "x".repeat(20),
};

describe("publicSubmissionSchema", () => {
  it("accepts a text testimonial and normalises blanks", () => {
    const r = publicSubmissionSchema.parse({
      ...base,
      body: "  Saved us a week of back and forth.  ",
      rating: "5",
      authorTitle: "",
      authorEmail: "Dana@Example.com",
      website: "",
    });
    expect(r.body).toBe("Saved us a week of back and forth.");
    expect(r.rating).toBe(5);
    expect(r.authorTitle).toBeUndefined();
    expect(r.authorEmail).toBe("dana@example.com");
  });

  it("treats a blank body as missing, but a short one as too short", () => {
    expect(publicSubmissionSchema.parse({ ...base, body: "   " }).body).toBeUndefined();
    expect(publicSubmissionSchema.safeParse({ ...base, body: "ok" }).success).toBe(false);
  });

  it("requires consent", () => {
    const r = publicSubmissionSchema.safeParse({
      ...base,
      consent: "false",
      body: "Great tool, really.",
    });
    expect(r.success).toBe(false);
  });

  it("rejects a filled honeypot", () => {
    const r = publicSubmissionSchema.safeParse({
      ...base,
      body: "Great tool, really.",
      website: "spam.biz",
    });
    expect(r.success).toBe(false);
  });

  it("rejects ratings outside 1–5 and links without a scheme", () => {
    expect(publicSubmissionSchema.safeParse({ ...base, rating: "9" }).success).toBe(false);
    expect(publicSubmissionSchema.safeParse({ ...base, authorUrl: "example.com" }).success).toBe(
      false,
    );
  });
});

describe("slugs", () => {
  it("validates and suggests slugs", () => {
    expect(slugSchema.safeParse("acme-analytics").success).toBe(true);
    expect(slugSchema.safeParse("-bad").success).toBe(false);
    expect(slugSchema.safeParse("ab").success).toBe(false);
    expect(suggestSlug("Café Crème — Beta!")).toBe("cafe-creme-beta");
  });
});

describe("settings schemas", () => {
  it("fills defaults for a space", () => {
    const s = spaceSettingsSchema.parse({
      name: "Acme",
      slug: "acme",
      headline: "How was Acme?",
      brandColor: "#112233",
      consentText: "I agree that Acme may publish this testimonial on its website.",
      thankYouMessage: "Thank you!",
    });
    expect(s.fieldRating).toBe("optional");
    expect(s.fieldWebsite).toBe("hidden");
    expect(s.mode).toBe("text");
    expect(s.autoApprove).toBe("off");
    expect(s.labels).toEqual({});
    expect(s.questions).toEqual([]);
  });

  it("keeps only non-blank label overrides", () => {
    const s = spaceSettingsSchema.parse({
      name: "Acme",
      slug: "acme",
      headline: "Wie war es?",
      brandColor: "#112233",
      consentText: "Ich bin einverstanden, dass Acme dieses Testimonial veröffentlicht.",
      thankYouMessage: "Danke!",
      labels: { submit: "Absenden", name: "  ", body: "Ihre Meinung" },
    });
    expect(s.labels).toEqual({ submit: "Absenden", body: "Ihre Meinung" });
  });

  it("requires a wall to show text or video", () => {
    const r = wallSettingsSchema.safeParse({
      name: "Home",
      slug: "home",
      spaceId: "6f1c2a7e-7d0a-4f1b-9a3e-2b8c9d0e1f20",
      includeText: false,
      includeVideo: false,
    });
    expect(r.success).toBe(false);
  });

  it("dedupes tags and refuses empty updates", () => {
    expect(testimonialUpdateSchema.parse({ tags: ["Pricing", "pricing"] }).tags).toEqual([
      "pricing",
    ]);
    expect(testimonialUpdateSchema.safeParse({}).success).toBe(false);
  });

  it("parses imports with a date", () => {
    const r = importSchema.parse({
      spaceId: "6f1c2a7e-7d0a-4f1b-9a3e-2b8c9d0e1f20",
      body: "Best purchase this year.",
      authorName: "Sam",
      source: "x",
      date: "2026-11-30",
    });
    expect(r.source).toBe("x");
    expect(r.date).toBe("2026-11-30");
  });
});

describe("rules", () => {
  it("applies label overrides and placeholders", () => {
    const labels = resolveLabels({ submit: "Absenden" });
    expect(labels.submit).toBe("Absenden");
    expect(labels.name).toBe("Your name");
    expect(fillLabel(labels.videoHint, { seconds: 60 })).toContain("60 seconds");
  });

  it("auto-approves by rating", () => {
    expect(isAutoApproved("off", 5)).toBe(false);
    expect(isAutoApproved("5", 5)).toBe(true);
    expect(isAutoApproved("5", 4)).toBe(false);
    expect(isAutoApproved("4", 4)).toBe(true);
    expect(isAutoApproved("4", null)).toBe(false);
    expect(isAutoApproved("all", null)).toBe(true);
  });
});

it("formats video lengths", () => {
  expect(formatSeconds(65)).toBe("1:05");
});
