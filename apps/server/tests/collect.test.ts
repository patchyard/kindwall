import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Page, PublicSpace, Testimonial } from "@kindwall/shared";
import {
  Browser,
  configureSpace,
  image,
  newSpace,
  PNG,
  resetDatabase,
  signUp,
  startServer,
  submit,
  video,
  WEBM,
  type TestServer,
} from "./helpers";

let server: TestServer;
beforeAll(async () => {
  server = await startServer();
});
afterAll(() => server.close());
beforeEach(() => resetDatabase(server));

async function inbox(browser: Browser) {
  return (await browser.get("/api/testimonials")).json<Page<Testimonial>>().items;
}

describe("the collection page", () => {
  it("shows the form's settings without anything private", async () => {
    const { browser } = await signUp(server);
    const space = await configureSpace(browser, await newSpace(browser), {
      labels: { submit: "Envoyer" },
      webhookUrl: "https://hooks.example.com/x",
    });
    const res = await new Browser(server.app).get(`/api/public/spaces/${space.slug}`);
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    const page = res.json<PublicSpace>();
    expect(page).toMatchObject({
      slug: space.slug,
      name: "Acme Analytics",
      workspaceName: "Ada Lovelace's workspace",
      fields: {
        rating: "optional",
        photo: "optional",
        title: "optional",
        email: "optional",
        website: "hidden",
      },
      limits: { maxImageBytes: 3 * 1024 * 1024, maxVideoBytes: 40 * 1024 * 1024, bodyMax: 2000 },
    });
    expect(page.labels.submit).toBe("Envoyer");
    expect(page.labels.name).toBe("Your name");
    expect(page.formToken).toMatch(/^\w+\.[\w-]+$/);
    expect(JSON.stringify(page)).not.toMatch(/whsec_|webhook|hooks\.example/);
    expect((await new Browser(server.app).get("/api/public/spaces/nope")).status).toBe(404);
  });
});

describe("sending a testimonial", () => {
  it("lands as pending, with the consent the person agreed to", async () => {
    const { browser } = await signUp(server);
    const space = await newSpace(browser);
    const res = await submit(server, space.slug, {
      rating: "5",
      authorTitle: "Agent",
      authorCompany: "FBI",
      authorEmail: "Dana@FBI.example",
    });
    expect(res.status).toBe(201);
    expect(res.json()).toMatchObject({
      id: expect.any(String),
      thankYouMessage: "Thank you! Your words mean a lot to us.",
      redirectUrl: null,
    });
    const [t] = await inbox(browser);
    expect(t).toMatchObject({
      status: "pending",
      origin: "form",
      rating: 5,
      authorName: "Dana Scully",
      authorTitle: "Agent",
      authorCompany: "FBI",
      authorEmail: "dana@fbi.example",
      consentText: space.consentText,
      approvedAt: null,
    });
    expect(t!.consentedAt).toBeTruthy();
  });

  it("emails the team and calls the webhook", async () => {
    const { browser, email } = await signUp(server);
    const space = await configureSpace(browser, await newSpace(browser), {
      webhookUrl: "https://hooks.example.com/k",
    });
    await submit(server, space.slug, { rating: "4" });
    await server.deps.jobs.idle();
    expect(server.outbox).toHaveLength(1);
    expect(server.outbox[0]).toMatchObject({
      to: email,
      subject: "New testimonial from Dana Scully for Acme Analytics",
    });
    expect(server.outbox[0]!.text).toContain("★★★★☆");
    expect(server.outbox[0]!.text).toContain("http://kindwall.test/inbox?status=pending");
    expect(
      server.posted.map((p) => (p.init.headers as Record<string, string>)["Kindwall-Event"]),
    ).toEqual(["testimonial.created"]);
  });

  it("doesn't email people who turned notifications off, or spaces that don't want email", async () => {
    const { browser } = await signUp(server);
    const space = await newSpace(browser);
    await browser.patch("/api/account", { notifyNewTestimonials: false });
    await submit(server, space.slug);
    const quiet = await configureSpace(browser, await newSpace(browser, "Quiet"), {
      notifyByEmail: false,
    });
    await browser.patch("/api/account", { notifyNewTestimonials: true });
    await submit(server, quiet.slug);
    await server.deps.jobs.idle();
    expect(server.outbox).toEqual([]);
  });

  it("approves automatically under the space's rule, and announces both events", async () => {
    const { browser } = await signUp(server);
    const space = await configureSpace(browser, await newSpace(browser), {
      autoApprove: "5",
      webhookUrl: "https://hooks.example.com/k",
    });
    await submit(server, space.slug, { rating: "5", authorName: "Five" });
    await submit(server, space.slug, { rating: "4", authorName: "Four" });
    await submit(server, space.slug, { authorName: "Unrated" });
    const byName = Object.fromEntries((await inbox(browser)).map((t) => [t.authorName, t.status]));
    expect(byName).toEqual({ Five: "approved", Four: "pending", Unrated: "pending" });
    await server.deps.jobs.idle();
    const events = server.posted.map(
      (p) => (p.init.headers as Record<string, string>)["Kindwall-Event"],
    );
    expect(events.filter((e) => e === "testimonial.approved")).toHaveLength(1);
    expect(events.filter((e) => e === "testimonial.created")).toHaveLength(3);
  });

  it("stores a photo and a recorded video", async () => {
    const { browser } = await signUp(server);
    const space = await configureSpace(browser, await newSpace(browser), { mode: "both" });
    const res = await submit(
      server,
      space.slug,
      { body: "", videoSeconds: "999" },
      { avatar: image(), video: video() },
    );
    expect(res.status).toBe(201);
    const [t] = await inbox(browser);
    expect(t!.body).toBeNull();
    expect(t!.avatarUrl).toMatch(/\/api\/testimonials\/.+\/avatar\?v=/);
    expect(t!.video).toMatchObject({
      mimeType: "video/webm",
      bytes: WEBM.length,
      durationSeconds: 180,
    });
    expect(server.files.files.size).toBe(2);
  });
});

describe("what the form requires", () => {
  it("needs text for text spaces, video for video spaces, and one of them for both", async () => {
    const { browser } = await signUp(server);
    const text = await newSpace(browser, "Text only");
    const noBody = await submit(server, text.slug, { body: "" });
    expect(noBody.json()).toMatchObject({ error: { fields: { body: "Write your testimonial." } } });

    const videoOnly = await configureSpace(browser, await newSpace(browser, "Video only"), {
      mode: "video",
    });
    const noVideo = await submit(server, videoOnly.slug);
    expect(noVideo.json()).toMatchObject({
      error: { fields: { video: "Record or upload a video." } },
    });

    const both = await configureSpace(browser, await newSpace(browser, "Both"), { mode: "both" });
    const neither = await submit(server, both.slug, { body: "" });
    expect(neither.json()).toMatchObject({
      error: { fields: { body: expect.stringContaining("or record") } },
    });

    // A text-only space ignores a video sent anyway.
    await submit(server, text.slug, {}, { video: video() });
    expect(server.files.files.size).toBe(0);
  });

  it("enforces required fields and drops hidden ones", async () => {
    const { browser } = await signUp(server);
    const space = await configureSpace(browser, await newSpace(browser), {
      fieldRating: "required",
      fieldTitle: "required",
      fieldEmail: "hidden",
      fieldWebsite: "required",
      fieldPhoto: "required",
    });
    const missing = await submit(server, space.slug, { authorEmail: "x@example.com" });
    expect(missing.status).toBe(400);
    expect(Object.keys(missing.json<{ error: { fields: object } }>().error.fields).sort()).toEqual([
      "authorTitle",
      "authorUrl",
      "avatar",
      "rating",
    ]);
    const complete = await submit(
      server,
      space.slug,
      {
        rating: "3",
        authorTitle: "CTO",
        authorUrl: "https://dana.example",
        authorEmail: "x@example.com",
      },
      { avatar: image() },
    );
    expect(complete.status).toBe(201);
    const [t] = await inbox(browser);
    expect(t!.authorEmail).toBeNull();
    expect(t!.authorUrl).toBe("https://dana.example");
  });

  it("checks what files really are", async () => {
    const { browser } = await signUp(server);
    const space = await configureSpace(browser, await newSpace(browser), { mode: "both" });
    const fakePhoto = await submit(
      server,
      space.slug,
      {},
      {
        avatar: { data: Buffer.from("<html>"), filename: "x.png", type: "image/png" },
      },
    );
    expect(fakePhoto.status).toBe(415);
    const fakeVideo = await submit(
      server,
      space.slug,
      {},
      { video: { data: PNG, filename: "v.webm", type: "video/webm" } },
    );
    expect(fakeVideo.status).toBe(415);
    expect(fakeVideo.json()).toMatchObject({
      error: { code: "unsupported_file", fields: { video: expect.any(String) } },
    });
  });

  it("refuses files over the limits", async () => {
    const small = await startServer({
      MAX_IMAGE_BYTES: String(16 * 1024),
      MAX_VIDEO_BYTES: "4096",
    });
    try {
      const { browser } = await signUp(small);
      const space = await configureSpace(browser, await newSpace(browser), { mode: "both" });
      const bigVideo = await submit(
        small,
        space.slug,
        {},
        { video: video(Buffer.concat([WEBM, Buffer.alloc(8192)])) },
      );
      expect(bigVideo.status).toBe(413);
      expect(bigVideo.json()).toMatchObject({
        error: { code: "too_large", fields: { video: expect.any(String) } },
      });
    } finally {
      await small.close();
    }
  });
});

describe("spam and abuse", () => {
  it("pretends to accept bot submissions that fill the hidden field", async () => {
    const { browser } = await signUp(server);
    const space = await newSpace(browser);
    const res = await submit(server, space.slug, { website: "http://spam.example" });
    expect(res.status).toBe(201);
    expect(res.json()).toMatchObject({ id: null });
    expect(await inbox(browser)).toEqual([]);
  });

  it("refuses forms sent too fast, or with a stale or forged token", async () => {
    const slow = await startServer({ MIN_FORM_SECONDS: "60" });
    try {
      const { browser } = await signUp(slow);
      const space = await newSpace(browser);
      const quick = await submit(slow, space.slug);
      expect(quick.status).toBe(422);
      expect(quick.json()).toMatchObject({ error: { code: "too_fast" } });
      const forged = await submit(slow, space.slug, { formToken: "1abc.forgedsignature" });
      expect(forged.json()).toMatchObject({ error: { code: "form_expired" } });
    } finally {
      await slow.close();
    }
  });

  it("needs consent", async () => {
    const { browser } = await signUp(server);
    const space = await newSpace(browser);
    const res = await submit(server, space.slug, { consent: "false" });
    expect(res.status).toBe(400);
    expect(res.json()).toMatchObject({
      error: { fields: { consent: expect.stringContaining("Tick the box") } },
    });
  });

  it("stops taking testimonials when the space is closed", async () => {
    const { browser } = await signUp(server);
    const space = await configureSpace(browser, await newSpace(browser), { isOpen: false });
    const res = await submit(server, space.slug);
    expect(res.status).toBe(403);
    expect(res.json()).toMatchObject({
      error: { message: "Acme Analytics isn't collecting testimonials right now." },
    });
  });

  it("limits submissions per address", async () => {
    const limited = await startServer({ SUBMISSIONS_PER_HOUR: "2" });
    try {
      const { browser } = await signUp(limited);
      const space = await newSpace(browser);
      expect((await submit(limited, space.slug)).status).toBe(201);
      expect((await submit(limited, space.slug)).status).toBe(201);
      const third = await submit(limited, space.slug);
      expect(third.status).toBe(429);
      expect(third.json()).toMatchObject({ error: { code: "rate_limited" } });
    } finally {
      await limited.close();
    }
  });

  it("needs a multipart form", async () => {
    const { browser } = await signUp(server);
    const space = await newSpace(browser);
    const res = await new Browser(server.app).post(
      `/api/public/spaces/${space.slug}/testimonials`,
      {
        body: "json",
      },
    );
    expect(res.status).toBe(400);
  });
});
