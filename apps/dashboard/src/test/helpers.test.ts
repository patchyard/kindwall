import { describe, expect, it } from "vitest";
import type { Space } from "@kindwall/shared";
import { buildSubmission, fieldLabel, visibleParts } from "../features/collect/submission";
import { errorFor, formToSettings, spaceToForm } from "../features/spaces/spaceForm";
import { formToWallSettings } from "../features/walls/wallForm";
import { describeAction, parseTags, safeNextPath } from "../lib/format";

const space: Space = {
  id: "s1",
  name: "Acme",
  slug: "acme",
  headline: "How did we do?",
  message: "",
  questions: ["What changed?"],
  mode: "both",
  maxVideoSeconds: 60,
  fieldRating: "optional",
  fieldPhoto: "optional",
  fieldTitle: "optional",
  fieldEmail: "optional",
  fieldWebsite: "hidden",
  labels: { submit: "Senden" },
  brandColor: "#5b3fd6",
  logoUrl: null,
  consentText: "I agree that Acme may publish this testimonial on its website.",
  thankYouMessage: "Thanks!",
  redirectUrl: null,
  autoApprove: "off",
  notifyByEmail: true,
  webhookUrl: null,
  webhookSecret: null,
  isOpen: true,
  counts: { pending: 0, approved: 0, rejected: 0 },
  collectUrl: "http://localhost/c/acme",
  createdAt: "2026-12-01T00:00:00.000Z",
};

describe("collection form", () => {
  it("labels optional fields in the space's words", () => {
    expect(fieldLabel("Job title", "optional", "optional")).toBe("Job title (optional)");
    expect(fieldLabel("Berufsbezeichnung", "optional", "freiwillig")).toBe(
      "Berufsbezeichnung (freiwillig)",
    );
    expect(fieldLabel("Job title", "required", "optional")).toBe("Job title");
  });

  it("shows text or video depending on the format and tab", () => {
    expect(visibleParts("text", "video")).toEqual({ text: true, video: false });
    expect(visibleParts("video", "text")).toEqual({ text: false, video: true });
    expect(visibleParts("both", "video")).toEqual({ text: false, video: true });
  });

  it("builds the multipart body the server expects", () => {
    const form = new FormData();
    form.set("body", "A stale draft");
    form.set("authorName", "Ada");
    form.set("authorTitle", "");
    form.set("consent", "true");
    form.set("website", "");
    form.set("avatar", new File([], ""));
    const data = buildSubmission(form, {
      formToken: "token-123456",
      rating: 5,
      parts: { text: false, video: true },
      video: {
        blob: new Blob(["v"], { type: "video/webm" }),
        seconds: 12.4,
        filename: "testimonial.webm",
      },
    });
    expect(data.get("formToken")).toBe("token-123456");
    expect(data.get("consent")).toBe("true");
    expect(data.get("rating")).toBe("5");
    expect(data.get("body")).toBeNull();
    expect(data.get("authorTitle")).toBeNull();
    expect(data.get("avatar")).toBeNull();
    expect(data.get("website")).toBe("");
    expect(data.get("videoSeconds")).toBe("12");
    expect((data.get("video") as File).name).toBe("testimonial.webm");
  });

  it("leaves consent out when the box isn't ticked, so the server can say why", () => {
    const form = new FormData();
    form.set("authorName", "Ada");
    const data = buildSubmission(form, {
      formToken: "t".repeat(12),
      rating: null,
      parts: { text: true, video: false },
      video: null,
    });
    expect(data.get("consent")).toBeNull();
    expect(data.get("rating")).toBeNull();
  });
});

describe("space editor", () => {
  it("round-trips settings, dropping blank labels and questions", () => {
    const form = spaceToForm(space);
    expect(form.questions).toEqual(["What changed?", "", ""]);
    expect(form.labels.submit).toBe("Senden");
    expect(form.labels.body).toBe("");
    const settings = formToSettings({
      ...form,
      redirectUrl: "  ",
      webhookUrl: "https://hooks.example.com/x",
    });
    expect(settings.questions).toEqual(["What changed?"]);
    expect(settings.labels).toEqual({ submit: "Senden" });
    expect(settings.redirectUrl).toBeNull();
    expect(settings.webhookUrl).toBe("https://hooks.example.com/x");
  });

  it("finds nested field errors", () => {
    expect(errorFor({ "questions.1": "Too long" }, "questions")).toBe("Too long");
    expect(errorFor({ name: "Name it" }, "slug", "name")).toBe("Name it");
    expect(errorFor({}, "name")).toBeUndefined();
  });
});

describe("helpers", () => {
  it("keeps sign-in redirects on this site", () => {
    expect(safeNextPath("/walls/1")).toBe("/walls/1");
    expect(safeNextPath("//evil.example")).toBe("/inbox");
    expect(safeNextPath("https://evil.example")).toBe("/inbox");
    expect(safeNextPath(null)).toBe("/inbox");
  });

  it("parses tags", () => {
    expect(parseTags("Launch, pricing , launch,,")).toEqual(["launch", "pricing"]);
  });

  it("sends wall tags as a list", () => {
    const settings = formToWallSettings({ tags: "a, b" } as never);
    expect(settings.tags).toEqual(["a", "b"]);
  });

  it("describes activity in plain words", () => {
    expect(describeAction("testimonials.bulk_changed")).toBe("changed several testimonials");
    expect(describeAction("something.new_happened")).toBe("something new happened");
  });
});
