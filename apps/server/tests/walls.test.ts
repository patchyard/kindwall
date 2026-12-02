import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Page, PublicWall, Testimonial, Wall } from "@kindwall/shared";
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

const widgetDir = mkdtempSync(path.join(tmpdir(), "kindwall-widget-"));
writeFileSync(path.join(widgetDir, "embed.js"), "/*! Kindwall embed test */");

let server: TestServer;
beforeAll(async () => {
  server = await startServer({ WIDGET_DIR: widgetDir });
});
afterAll(() => server.close());
beforeEach(() => resetDatabase(server));

function settingsOf(wall: Wall) {
  const { id: _id, spaceName: _s, publicUrl: _p, embedCode: _e, createdAt: _c, ...settings } = wall;
  return settings;
}

/** A space with five approved testimonials (A–E) and one pending, plus a wall. */
async function setUp() {
  const owner = await signUp(server);
  const space = await configureSpace(owner.browser, await newSpace(owner.browser), {
    mode: "both",
  });
  const people: Array<[string, Record<string, string>, Parameters<typeof submit>[3]]> = [
    ["A", { rating: "5" }, {}],
    ["B", { rating: "3" }, {}],
    ["C", { rating: "4", body: "" }, { video: video() }],
    ["D", {}, { avatar: image() }],
    ["E", { rating: "5", authorEmail: "e@private.example" }, {}],
    ["Pending", { rating: "5" }, {}],
  ];
  for (const [name, fields, files] of people) {
    await submit(server, space.slug, { authorName: name, ...fields }, files);
  }
  const items = (await owner.browser.get("/api/testimonials")).json<Page<Testimonial>>().items;
  const id = (name: string) => items.find((t) => t.authorName === name)!.id;
  await owner.browser.post("/api/testimonials/bulk", {
    ids: ["A", "B", "C", "D", "E"].map(id),
    action: "approve",
  });
  await owner.browser.patch(`/api/testimonials/${id("B")}`, { featured: true, tags: ["pricing"] });
  await owner.browser.patch(`/api/testimonials/${id("D")}`, { tags: ["pricing", "home"] });
  const wall = (
    await owner.browser.post("/api/walls", { name: "Home page", spaceId: space.id })
  ).json<Wall>();
  return { ...owner, space, wall, id };
}

const names = (wall: PublicWall) => wall.testimonials.map((t) => t.authorName);
const publicWall = async (slug: string) => new Browser(server.app).get(`/api/public/walls/${slug}`);

describe("walls", () => {
  it("are created with an embed snippet and a hosted page", async () => {
    const { wall } = await setUp();
    expect(wall).toMatchObject({
      name: "Home page",
      slug: "home-page",
      layout: "grid",
      theme: "auto",
      sort: "featured",
      publicUrl: "http://kindwall.test/w/home-page",
      embedCode:
        '<div data-kindwall="home-page"></div>\n<script src="http://kindwall.test/embed.js" async></script>',
    });
  });

  it("publish approved testimonials only, without private fields, to any site", async () => {
    const { wall } = await setUp();
    const res = await publicWall(wall.slug);
    expect(res.status).toBe(200);
    expect(res.headers["access-control-allow-origin"]).toBe("*");
    expect(res.headers["cache-control"]).toBe("public, max-age=60");
    const data = res.json<PublicWall>();
    expect(names(data)).toEqual(["B", "E", "D", "C", "A"]);
    const raw = JSON.stringify(data);
    expect(raw).not.toContain("private.example");
    expect(raw).not.toContain("consent");
    expect(raw).not.toContain("Pending");
    expect(data.display.accentColor).toBe("#e0533d");
    expect(data.collectUrl).toBeNull();
    expect((await publicWall("missing-wall")).status).toBe(404);
  });

  it("filter and sort as configured", async () => {
    const { browser, wall } = await setUp();
    const save = async (changes: Partial<Wall>) => {
      const res = await browser.put(`/api/walls/${wall.id}`, { ...settingsOf(wall), ...changes });
      expect(res.status, res.body).toBe(200);
      return names((await publicWall(wall.slug)).json<PublicWall>());
    };
    expect(await save({ sort: "newest" })).toEqual(["E", "D", "C", "B", "A"]);
    expect(await save({ sort: "oldest" })).toEqual(["A", "B", "C", "D", "E"]);
    expect(await save({ sort: "rating" })).toEqual(["E", "A", "C", "B", "D"]);
    expect(await save({ sort: "newest", minRating: 4 })).toEqual(["E", "C", "A"]);
    expect(await save({ sort: "newest", tags: ["pricing"] })).toEqual(["D", "B"]);
    expect(await save({ sort: "newest", featuredOnly: true })).toEqual(["B"]);
    expect(await save({ sort: "newest", includeVideo: false })).toEqual(["E", "D", "B", "A"]);
    expect(await save({ sort: "newest", includeText: false })).toEqual(["C"]);
    expect(await save({ sort: "newest", maxItems: 2 })).toEqual(["E", "D"]);
    expect((await save({ sort: "random" })).sort()).toEqual(["A", "B", "C", "D", "E"]);
    const both = await browser.put(`/api/walls/${wall.id}`, {
      ...settingsOf(wall),
      includeText: false,
      includeVideo: false,
    });
    expect(both.status).toBe(400);
  });

  it("leave out imported testimonials when asked", async () => {
    const { browser, space, wall } = await setUp();
    await browser.send(
      "POST",
      "/api/testimonials/import",
      new MultipartForm({ spaceId: space.id, body: "From X", authorName: "Imported", source: "x" }),
    );
    expect(names((await publicWall(wall.slug)).json<PublicWall>())).toContain("Imported");
    await browser.put(`/api/walls/${wall.id}`, { ...settingsOf(wall), includeImported: false });
    expect(names((await publicWall(wall.slug)).json<PublicWall>())).not.toContain("Imported");
  });

  it("pass display settings through and link to the collection page when open", async () => {
    const { browser, space, wall } = await setUp();
    await browser.put(`/api/walls/${wall.id}`, {
      ...settingsOf(wall),
      layout: "carousel",
      accentColor: "#111111",
      showCollectLink: true,
      collectLinkLabel: "Share yours",
      customCss: ".kw-card { border-width: 2px }",
      showBranding: false,
    });
    const data = (await publicWall(wall.slug)).json<PublicWall>();
    expect(data.display).toMatchObject({
      layout: "carousel",
      accentColor: "#111111",
      collectLinkLabel: "Share yours",
      customCss: ".kw-card { border-width: 2px }",
      showBranding: false,
    });
    expect(data.collectUrl).toBe(`http://kindwall.test/c/${space.slug}`);
    await configureSpace(browser, space, { isOpen: false });
    expect((await publicWall(wall.slug)).json<PublicWall>().collectUrl).toBeNull();
  });

  it("preview unsaved settings exactly like the embed", async () => {
    const { browser, wall } = await setUp();
    const res = await browser.post("/api/walls/preview", {
      ...settingsOf(wall),
      sort: "oldest",
      heading: "Draft",
    });
    const preview = res.json<PublicWall>();
    expect(names(preview)).toEqual(["A", "B", "C", "D", "E"]);
    expect(preview.display.heading).toBe("Draft");
    expect((await browser.get(`/api/walls/${wall.id}`)).json<Wall>().sort).toBe("featured");
  });

  it("can't use another workspace's space, and are deleted cleanly", async () => {
    const { browser, wall } = await setUp();
    const stranger = await signUp(server, "Stranger");
    const theirs = await newSpace(stranger.browser, "Theirs");
    const res = await browser.put(`/api/walls/${wall.id}`, {
      ...settingsOf(wall),
      spaceId: theirs.id,
    });
    expect(res.status).toBe(400);
    expect((await stranger.browser.get(`/api/walls/${wall.id}`)).status).toBe(404);
    expect((await browser.delete(`/api/walls/${wall.id}`)).status).toBe(204);
    expect((await publicWall(wall.slug)).status).toBe(404);
  });
});

describe("public media", () => {
  it("serves approved testimonials' files to any site, with ranges", async () => {
    const { wall } = await setUp();
    const data = (await publicWall(wall.slug)).json<PublicWall>();
    const clip = data.testimonials.find((t) => t.video)!.video!;
    const photo = data.testimonials.find((t) => t.avatarUrl)!.avatarUrl!;
    expect(clip.url).toMatch(/^http:\/\/kindwall\.test\/api\/public\/testimonials\/.+\/video\?v=/);

    const visitor = new Browser(server.app);
    const part = await visitor.get(new URL(clip.url).pathname, { range: "bytes=4-" });
    expect(part.status).toBe(206);
    expect(part.headers["access-control-allow-origin"]).toBe("*");
    expect(part.headers["cross-origin-resource-policy"]).toBe("cross-origin");
    expect(part.raw.rawPayload.equals(WEBM.subarray(4))).toBe(true);
    const tooFar = await visitor.get(new URL(clip.url).pathname, {
      range: `bytes=${WEBM.length}-`,
    });
    expect(tooFar.status).toBe(416);
    expect((await visitor.get(new URL(photo).pathname)).headers["content-type"]).toBe("image/png");
  });
});

describe("static files", () => {
  it("serves the embed script to any site", async () => {
    const res = await new Browser(server.app).get("/embed.js");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/text\/javascript/);
    expect(res.headers["access-control-allow-origin"]).toBe("*");
    expect(res.body).toContain("Kindwall embed");
  });

  it("serves the dashboard, revalidating pages and caching hashed assets forever", async () => {
    const dashboard = mkdtempSync(path.join(tmpdir(), "kindwall-dashboard-"));
    mkdirSync(path.join(dashboard, "assets"));
    writeFileSync(path.join(dashboard, "index.html"), '<!doctype html><div id="root"></div>');
    writeFileSync(path.join(dashboard, "assets", "app-1a2b3c.js"), "console.log(1)");
    writeFileSync(path.join(dashboard, "favicon.svg"), "<svg/>");
    const site = await startServer({ DASHBOARD_DIR: dashboard, WIDGET_DIR: widgetDir });
    try {
      const browser = new Browser(site.app);
      for (const url of ["/", "/inbox", "/c/acme", "/w/home"]) {
        const page = await browser.get(url);
        expect(page.status, url).toBe(200);
        expect(page.body, url).toContain('<div id="root">');
        expect(page.headers["cache-control"], url).toBe("no-cache");
        expect(page.headers["content-security-policy"], url).toContain("default-src 'self'");
      }
      expect((await browser.get("/inbox")).headers["content-security-policy"]).toContain(
        "frame-ancestors 'none'",
      );
      expect((await browser.get("/w/home")).headers["content-security-policy"]).toContain(
        "frame-ancestors *",
      );
      expect((await browser.get("/assets/app-1a2b3c.js")).headers["cache-control"]).toBe(
        "public, max-age=31536000, immutable",
      );
      expect((await browser.get("/favicon.svg")).headers["cache-control"]).toBe(
        "public, max-age=3600",
      );
      const api = await browser.get("/api/nothing-here");
      expect(api.status).toBe(404);
      expect(api.json()).toMatchObject({ error: { code: "not_found" } });
    } finally {
      await site.close();
    }
  });
});
