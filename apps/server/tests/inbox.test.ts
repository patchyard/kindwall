import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Page, Space, Testimonial } from "@kindwall/shared";
import {
  Browser,
  configureSpace,
  image,
  MultipartForm,
  newSpace,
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

const list = async (browser: Browser, query = "") =>
  (await browser.get(`/api/testimonials${query}`)).json<Page<Testimonial>>();

async function withTestimonials(names: string[], settings: Partial<Space> = {}) {
  const owner = await signUp(server);
  const space = await configureSpace(owner.browser, await newSpace(owner.browser), settings);
  for (const name of names)
    await submit(server, space.slug, { authorName: name, body: `Words from ${name} here.` });
  const items = (await list(owner.browser)).items;
  const byName = Object.fromEntries(items.map((t) => [t.authorName, t]));
  return { ...owner, space, byName };
}

describe("the inbox", () => {
  it("lists newest first and filters by status, space and search", async () => {
    const { browser, space } = await withTestimonials(["Ann", "Ben", "Cat"]);
    expect((await list(browser)).items.map((t) => t.authorName)).toEqual(["Cat", "Ben", "Ann"]);
    const other = await newSpace(browser, "Other");
    await submit(server, other.slug, { authorName: "Dot", body: "Something about 100% coverage." });

    expect((await list(browser, `?spaceId=${space.id}`)).items).toHaveLength(3);
    expect((await list(browser, "?q=ben")).items.map((t) => t.authorName)).toEqual(["Ben"]);
    expect((await list(browser, "?q=100%25")).items.map((t) => t.authorName)).toEqual(["Dot"]);
    expect((await list(browser, "?q=_")).items).toEqual([]);
    expect((await list(browser, "?status=approved")).items).toEqual([]);
    expect((await browser.get("/api/testimonials?status=maybe")).status).toBe(400);
  });

  it("pages with a cursor", async () => {
    const { browser } = await withTestimonials(["A", "B", "C", "D", "E"]);
    const first = await list(browser, "?limit=2");
    expect(first.items.map((t) => t.authorName)).toEqual(["E", "D"]);
    const second = await list(browser, `?limit=2&before=${encodeURIComponent(first.nextCursor!)}`);
    expect(second.items.map((t) => t.authorName)).toEqual(["C", "B"]);
    const last = await list(browser, `?limit=2&before=${encodeURIComponent(second.nextCursor!)}`);
    expect(last.items.map((t) => t.authorName)).toEqual(["A"]);
    expect(last.nextCursor).toBeNull();
  });
});

describe("moderating", () => {
  it("approves, features, tags and marks edits", async () => {
    const { browser, byName } = await withTestimonials(["Ann"]);
    const id = byName.Ann!.id;
    const approved = (
      await browser.patch(`/api/testimonials/${id}`, { status: "approved" })
    ).json<Testimonial>();
    expect(approved.status).toBe("approved");
    expect(approved.approvedAt).toBeTruthy();

    const edited = (
      await browser.patch(`/api/testimonials/${id}`, {
        body: "Fixed a typo.",
        featured: true,
        tags: ["Homepage", "homepage", "pricing"],
        rating: 4,
      })
    ).json<Testimonial>();
    expect(edited).toMatchObject({
      body: "Fixed a typo.",
      bodyEdited: true,
      featured: true,
      tags: ["homepage", "pricing"],
      rating: 4,
      approvedAt: approved.approvedAt,
    });
    const unchanged = (
      await browser.patch(`/api/testimonials/${byName.Ann!.id}`, { featured: false })
    ).json<Testimonial>();
    expect(unchanged.bodyEdited).toBe(true);
    expect((await browser.patch(`/api/testimonials/${id}`, {})).status).toBe(400);
  });

  it("announces approval once, however it happens", async () => {
    const { browser, byName } = await withTestimonials(["Ann", "Ben"], {
      webhookUrl: "https://hooks.example.com/k",
    });
    await server.deps.jobs.idle();
    server.posted.length = 0;
    await browser.patch(`/api/testimonials/${byName.Ann!.id}`, { status: "approved" });
    await browser.patch(`/api/testimonials/${byName.Ann!.id}`, { status: "approved" });
    await browser.post("/api/testimonials/bulk", {
      ids: [byName.Ann!.id, byName.Ben!.id],
      action: "approve",
    });
    await server.deps.jobs.idle();
    const approvals = server.posted.map(
      (p) => JSON.parse(String(p.init.body)) as { event: string; testimonial: Testimonial },
    );
    expect(approvals.map((a) => a.testimonial.authorName).sort()).toEqual(["Ann", "Ben"]);
    expect(approvals.every((a) => a.event === "testimonial.approved")).toBe(true);
  });

  it("changes many at once", async () => {
    const { browser, byName } = await withTestimonials(["Ann", "Ben", "Cat"]);
    const ids = [byName.Ann!.id, byName.Ben!.id];
    expect(
      (await browser.post("/api/testimonials/bulk", { ids, action: "reject" })).json(),
    ).toEqual({ updated: 2 });
    expect((await list(browser, "?status=rejected")).items).toHaveLength(2);
    await browser.post("/api/testimonials/bulk", { ids, action: "pending" });
    expect((await list(browser, "?status=pending")).items).toHaveLength(3);
    expect(
      (await browser.post("/api/testimonials/bulk", { ids: [], action: "approve" })).status,
    ).toBe(400);
  });

  it("deletes testimonials with their files, for owners and admins only", async () => {
    const owner = await signUp(server);
    const space = await configureSpace(owner.browser, await newSpace(owner.browser), {
      mode: "both",
    });
    await submit(server, space.slug, {}, { avatar: image(), video: video() });
    await submit(server, space.slug, { authorName: "Second" });
    const [second, first] = (await list(owner.browser)).items;
    expect(server.files.files.size).toBe(2);

    const member = await signUp(server, "Member");
    await owner.browser.post("/api/workspace/members", { email: member.email });
    await member.browser.post(`/api/workspaces/${owner.account.workspace.id}/switch`);
    expect((await member.browser.delete(`/api/testimonials/${first!.id}`)).status).toBe(403);
    expect(
      (await member.browser.post("/api/testimonials/bulk", { ids: [first!.id], action: "delete" }))
        .status,
    ).toBe(403);

    expect((await owner.browser.delete(`/api/testimonials/${first!.id}`)).status).toBe(204);
    expect(server.files.files.size).toBe(0);
    await owner.browser.post("/api/testimonials/bulk", { ids: [second!.id], action: "delete" });
    expect((await list(owner.browser)).items).toEqual([]);
  });
});

describe("importing", () => {
  it("adds approved testimonials from elsewhere, with a photo", async () => {
    const { browser } = await signUp(server);
    const space = await newSpace(browser);
    const res = await browser.send(
      "POST",
      "/api/testimonials/import",
      new MultipartForm(
        {
          spaceId: space.id,
          body: "Kindwall is the only tool I didn't have to configure for a day.",
          authorName: "Tom Okafor",
          source: "x",
          sourceUrl: "https://x.com/tom/status/1",
          rating: "5",
          date: "2026-06-01",
        },
        { avatar: image() },
      ),
    );
    expect(res.status).toBe(201);
    expect(res.json<Testimonial>()).toMatchObject({
      status: "approved",
      origin: "import",
      source: "x",
      sourceUrl: "https://x.com/tom/status/1",
      consentText: null,
      date: "2026-06-01T00:00:00.000Z",
      avatarUrl: expect.stringContaining("/avatar?v="),
    });
    await server.deps.jobs.idle();
    expect(server.outbox).toEqual([]);
  });

  it("checks the space belongs to the workspace", async () => {
    const alice = await signUp(server, "Alice");
    const bob = await signUp(server, "Bob");
    const space = await newSpace(alice.browser);
    const res = await bob.browser.send(
      "POST",
      "/api/testimonials/import",
      new MultipartForm({ spaceId: space.id, body: "Hi", authorName: "Me" }),
    );
    expect(res.status).toBe(400);
    expect(res.json()).toMatchObject({ error: { fields: { spaceId: "Choose a space." } } });
  });
});

describe("private media", () => {
  it("serves photos and videos of any status to members only, with ranges", async () => {
    const owner = await signUp(server);
    const space = await configureSpace(owner.browser, await newSpace(owner.browser), {
      mode: "both",
    });
    await submit(server, space.slug, {}, { video: video() });
    const [t] = (await list(owner.browser)).items;
    const path = new URL(t!.video!.url).pathname;

    const full = await owner.browser.get(path);
    expect(full.status).toBe(200);
    expect(full.headers["content-type"]).toBe("video/webm");
    expect(full.headers["cache-control"]).toBe("private, max-age=300");
    expect(full.headers["content-security-policy"]).toBe("default-src 'none'; sandbox");
    expect(full.raw.rawPayload.equals(WEBM)).toBe(true);

    const part = await owner.browser.get(path, { range: "bytes=0-3" });
    expect(part.status).toBe(206);
    expect(part.headers["content-range"]).toBe(`bytes 0-3/${WEBM.length}`);
    expect(part.raw.rawPayload.equals(WEBM.subarray(0, 4))).toBe(true);

    expect((await new Browser(server.app).get(path)).status).toBe(401);
    const stranger = await signUp(server, "Stranger");
    expect((await stranger.browser.get(path)).status).toBe(404);
    // Not approved, so not public either.
    expect((await new Browser(server.app).get(path.replace("/api/", "/api/public/"))).status).toBe(
      404,
    );
  });
});
