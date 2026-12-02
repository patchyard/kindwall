import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Space, WebhookTestResult } from "@kindwall/shared";
import {
  Browser,
  configureSpace,
  image,
  MultipartForm,
  newSpace,
  PNG,
  resetDatabase,
  settingsOf,
  signUp,
  startServer,
  submit,
  type TestServer,
} from "./helpers";
import { verifyKindwallSignature } from "./verify-signature";

let server: TestServer;
const internalHosts = new Set(["hooks.internal.example"]);
beforeAll(async () => {
  server = await startServer(
    {},
    {
      lookup: async (host) => (internalHosts.has(host) ? ["10.0.0.5"] : ["93.184.216.34"]),
      respond: (url) => new Response("ok", { status: url.includes("broken") ? 500 : 200 }),
    },
  );
});
afterAll(() => server.close());
beforeEach(() => resetDatabase(server));

describe("creating spaces", () => {
  it("starts with sensible defaults and a collection link", async () => {
    const { browser } = await signUp(server);
    const space = await newSpace(browser, "Acme Analytics");
    expect(space).toMatchObject({
      name: "Acme Analytics",
      slug: "acme-analytics",
      headline: "How has Acme Analytics helped you?",
      mode: "text",
      fieldRating: "optional",
      fieldWebsite: "hidden",
      autoApprove: "off",
      isOpen: true,
      collectUrl: "http://kindwall.test/c/acme-analytics",
      counts: { pending: 0, approved: 0, rejected: 0 },
    });
    expect(space.consentText).toContain("Ada Lovelace's workspace");
    expect(space.webhookSecret).toMatch(/^whsec_/);
  });

  it("adds a suffix when the link is taken, by anyone on the server", async () => {
    const alice = await signUp(server, "Alice");
    const bob = await signUp(server, "Bob");
    await newSpace(alice.browser, "Acme");
    const second = await newSpace(bob.browser, "Acme");
    expect(second.slug).toMatch(/^acme-[a-z0-9]{4}$/);
    const chosen = await bob.browser.post("/api/spaces", { name: "Other", slug: "acme" });
    expect(chosen.status).toBe(409);
  });

  it("is for owners and admins; members can look but not change", async () => {
    const owner = await signUp(server, "Owner");
    const member = await signUp(server, "Member");
    const space = await newSpace(owner.browser);
    await owner.browser.post("/api/workspace/members", { email: member.email });
    await member.browser.post(`/api/workspaces/${owner.account.workspace.id}/switch`);
    expect((await member.browser.post("/api/spaces", { name: "Mine" })).status).toBe(403);
    expect((await member.browser.put(`/api/spaces/${space.id}`, settingsOf(space))).status).toBe(
      403,
    );
    const seen = (await member.browser.get(`/api/spaces/${space.id}`)).json<Space>();
    expect(seen.webhookSecret).toBeNull();
  });
});

describe("space settings", () => {
  it("saves every setting, including label overrides", async () => {
    const { browser } = await signUp(server);
    const space = await newSpace(browser);
    const saved = await configureSpace(browser, space, {
      slug: "say-hello",
      mode: "both",
      maxVideoSeconds: 90,
      fieldRating: "required",
      fieldEmail: "hidden",
      labels: { submit: "Envoyer", body: "", name: "Votre nom" },
      brandColor: "#123abc",
      redirectUrl: "https://acme.example/thanks",
      autoApprove: "5",
      isOpen: false,
    });
    expect(saved).toMatchObject({
      slug: "say-hello",
      mode: "both",
      maxVideoSeconds: 90,
      fieldRating: "required",
      fieldEmail: "hidden",
      labels: { submit: "Envoyer", name: "Votre nom" },
      brandColor: "#123abc",
      redirectUrl: "https://acme.example/thanks",
      autoApprove: "5",
      isOpen: false,
      collectUrl: "http://kindwall.test/c/say-hello",
    });
  });

  it("explains what's wrong, field by field", async () => {
    const { browser } = await signUp(server);
    const space = await newSpace(browser);
    const res = await browser.put(`/api/spaces/${space.id}`, {
      ...settingsOf(space),
      slug: "No Spaces!",
      brandColor: "red",
      consentText: "ok",
      questions: ["a", "b", "c", "d"],
    });
    expect(res.status).toBe(400);
    expect(Object.keys(res.json<{ error: { fields: object } }>().error.fields).sort()).toEqual([
      "brandColor",
      "consentText",
      "questions",
      "slug",
    ]);
  });

  it("refuses video when the server has it turned off", async () => {
    const noVideo = await startServer({ MAX_VIDEO_BYTES: "0" });
    try {
      const { browser } = await signUp(noVideo);
      const space = await newSpace(browser);
      const res = await browser.put(`/api/spaces/${space.id}`, {
        ...settingsOf(space),
        mode: "video",
      });
      expect(res.status).toBe(400);
      expect(res.json()).toMatchObject({
        error: { fields: { mode: expect.stringContaining("turned off") } },
      });
    } finally {
      await noVideo.close();
    }
  });

  it("keeps links unique when renaming", async () => {
    const { browser } = await signUp(server);
    await newSpace(browser, "First");
    const second = await newSpace(browser, "Second");
    const res = await browser.put(`/api/spaces/${second.id}`, {
      ...settingsOf(second),
      slug: "first",
    });
    expect(res.status).toBe(409);
    expect(res.json()).toMatchObject({ error: { fields: { slug: expect.any(String) } } });
  });
});

describe("logos", () => {
  it("accepts real images only and serves them publicly", async () => {
    const { browser } = await signUp(server);
    const space = await newSpace(browser);
    const fake = await browser.send(
      "PUT",
      `/api/spaces/${space.id}/logo`,
      new MultipartForm(
        {},
        { file: { data: Buffer.from("<svg/>"), filename: "x.png", type: "image/png" } },
      ),
    );
    expect(fake.status).toBe(415);

    const res = await browser.send(
      "PUT",
      `/api/spaces/${space.id}/logo`,
      new MultipartForm({}, { file: image() }),
    );
    expect(res.status).toBe(200);
    const logoUrl = res.json<Space>().logoUrl!;
    expect(logoUrl).toMatch(/^http:\/\/kindwall\.test\/api\/spaces\/.+\/logo\?v=\w+$/);

    const served = await new Browser(server.app).get(logoUrl.replace("http://kindwall.test", ""));
    expect(served.status).toBe(200);
    expect(served.headers["content-type"]).toBe("image/png");
    expect(served.headers["cross-origin-resource-policy"]).toBe("cross-origin");
    expect(served.raw.rawPayload.equals(PNG)).toBe(true);

    const removed = await browser.delete(`/api/spaces/${space.id}/logo`);
    expect(removed.json<Space>().logoUrl).toBeNull();
    expect(server.files.files.size).toBe(0);
  });

  it("refuses logos over the size limit", async () => {
    const small = await startServer({ MAX_IMAGE_BYTES: String(16 * 1024) });
    try {
      const { browser } = await signUp(small);
      const space = await newSpace(browser);
      const big = Buffer.concat([PNG, Buffer.alloc(20 * 1024)]);
      const res = await browser.send(
        "PUT",
        `/api/spaces/${space.id}/logo`,
        new MultipartForm({}, { file: image(big) }),
      );
      expect(res.status).toBe(413);
    } finally {
      await small.close();
    }
  });
});

describe("webhooks", () => {
  it("only accepts URLs on the public internet", async () => {
    const { browser } = await signUp(server);
    const space = await newSpace(browser);
    for (const url of [
      "http://127.0.0.1/hook",
      "https://hooks.internal.example/x",
      "https://user:pw@example.com/x",
    ]) {
      const res = await browser.put(`/api/spaces/${space.id}`, {
        ...settingsOf(space),
        webhookUrl: url,
      });
      expect(res.status, url).toBe(400);
      expect(res.json(), url).toMatchObject({
        error: { fields: { webhookUrl: expect.any(String) } },
      });
    }
    const ok = await configureSpace(browser, space, {
      webhookUrl: "https://hooks.example.com/kindwall",
    });
    expect(ok.webhookUrl).toBe("https://hooks.example.com/kindwall");
  });

  it("sends a signed test event and reports what the endpoint said", async () => {
    const { browser } = await signUp(server);
    const space = await configureSpace(browser, await newSpace(browser), {
      webhookUrl: "https://hooks.example.com/kindwall",
    });
    const res = await browser.post(`/api/spaces/${space.id}/webhook/test`);
    expect(res.json<WebhookTestResult>()).toEqual({ ok: true, status: 200, error: null });
    const [sent] = server.posted;
    const headers = sent!.init.headers as Record<string, string>;
    expect(headers["Kindwall-Event"]).toBe("test");
    expect(sent!.init.redirect).toBe("manual");
    expect(
      verifyKindwallSignature(
        space.webhookSecret!,
        String(sent!.init.body),
        headers["Kindwall-Signature"]!,
      ),
    ).toBe(true);
    expect(JSON.parse(String(sent!.init.body))).toMatchObject({
      event: "test",
      space: { id: space.id, slug: space.slug },
      testimonial: null,
    });

    const broken = await configureSpace(browser, space, {
      webhookUrl: "https://broken.example.com/x",
    });
    const failed = await browser.post(`/api/spaces/${broken.id}/webhook/test`);
    expect(failed.json<WebhookTestResult>()).toMatchObject({ ok: false, status: 500 });
  });

  it("rotates the signing secret", async () => {
    const { browser } = await signUp(server);
    const space = await newSpace(browser);
    const rotated = (await browser.post(`/api/spaces/${space.id}/webhook/secret`)).json<Space>();
    expect(rotated.webhookSecret).toMatch(/^whsec_/);
    expect(rotated.webhookSecret).not.toBe(space.webhookSecret);
  });
});

describe("deleting a space", () => {
  it("deletes its testimonials, walls and files", async () => {
    const { browser } = await signUp(server);
    const space = await configureSpace(browser, await newSpace(browser), {
      fieldPhoto: "optional",
    });
    await submit(server, space.slug, {}, { avatar: image() });
    await browser.post("/api/walls", { name: "Home", spaceId: space.id });
    expect(server.files.files.size).toBe(1);

    expect((await browser.delete(`/api/spaces/${space.id}`)).status).toBe(204);
    expect(server.files.files.size).toBe(0);
    expect((await browser.get("/api/walls")).json()).toEqual({ items: [] });
    expect((await new Browser(server.app).get(`/api/public/spaces/${space.slug}`)).status).toBe(
      404,
    );
  });
});
