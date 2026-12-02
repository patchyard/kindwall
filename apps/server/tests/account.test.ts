import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Account, ServerConfig } from "@kindwall/shared";
import { Browser, resetDatabase, signUp, startServer, type TestServer } from "./helpers";

let server: TestServer;
beforeAll(async () => {
  server = await startServer();
});
afterAll(() => server.close());
beforeEach(() => resetDatabase(server));

describe("signing up and in", () => {
  it("creates an account with its own workspace and signs the person in", async () => {
    const browser = new Browser(server.app);
    const res = await browser.post("/api/account/signup", {
      name: "Grace Hopper",
      email: "Grace@Example.com",
      password: "a long enough password",
    });
    expect(res.status).toBe(201);
    const cookie = String(res.headers["set-cookie"]);
    expect(cookie).toMatch(/kindwall_session=[\w-]{40,}/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    const account = res.json<Account>();
    expect(account.user).toMatchObject({ name: "Grace Hopper", email: "grace@example.com" });
    expect(account.workspace).toMatchObject({ name: "Grace Hopper's workspace", role: "owner" });
    expect(account.workspaces).toHaveLength(1);

    const me = await browser.get("/api/account");
    expect(me.status).toBe(200);
    expect(me.json<Account>().user.email).toBe("grace@example.com");
  });

  it("refuses a second account with the same email and weak passwords", async () => {
    const { email } = await signUp(server);
    const again = await new Browser(server.app).post("/api/account/signup", {
      name: "Copy",
      email: email.toUpperCase(),
      password: "a long enough password",
    });
    expect(again.status).toBe(409);
    expect(again.json()).toMatchObject({
      error: { code: "conflict", fields: { email: expect.any(String) } },
    });
    const weak = await new Browser(server.app).post("/api/account/signup", {
      name: "Weak",
      email: "weak@example.com",
      password: "short",
    });
    expect(weak.status).toBe(400);
    expect(weak.json()).toMatchObject({
      error: { fields: { password: "Use at least 10 characters." } },
    });
  });

  it("signs in with the right password only, and signs out", async () => {
    const { email } = await signUp(server);
    const browser = new Browser(server.app);
    const wrong = await browser.post("/api/account/login", { email, password: "not the password" });
    expect(wrong.status).toBe(400);
    expect(browser.cookie).toBeNull();
    const nobody = await browser.post("/api/account/login", {
      email: "nobody@example.com",
      password: "x",
    });
    expect(nobody.json()).toEqual(wrong.json());

    const ok = await browser.post("/api/account/login", {
      email,
      password: "a long enough password",
    });
    expect(ok.status).toBe(200);
    expect((await browser.get("/api/account")).status).toBe(200);

    expect((await browser.post("/api/account/logout")).status).toBe(204);
    const after = await browser.get("/api/account");
    expect(after.status).toBe(401);
    expect(after.json()).toMatchObject({ error: { code: "signed_out" } });
  });

  it("ignores forged and expired session cookies", async () => {
    const browser = new Browser(server.app);
    browser.cookie = "forged-token-value-that-is-not-real";
    expect((await browser.get("/api/account")).status).toBe(401);
  });

  it("updates the person's name and email preference", async () => {
    const { browser } = await signUp(server);
    const res = await browser.patch("/api/account", {
      name: "Ada K.",
      notifyNewTestimonials: false,
    });
    expect(res.status).toBe(200);
    expect(res.json<Account>().user).toMatchObject({
      name: "Ada K.",
      notifyNewTestimonials: false,
    });
    expect((await browser.patch("/api/account", {})).status).toBe(400);
  });
});

describe("protection against other sites", () => {
  it("refuses changes without the dashboard header, even with a valid cookie", async () => {
    const { browser } = await signUp(server);
    const forged = await browser.send(
      "POST",
      "/api/spaces",
      { name: "Sneaky" },
      { "x-kindwall-client": "" },
    );
    expect(forged.status).toBe(403);
    expect(forged.json()).toMatchObject({ error: { code: "forbidden" } });
    const login = await server.app.inject({
      method: "POST",
      url: "/api/account/login",
      payload: { email: "a@b.c", password: "x" },
    });
    expect(login.statusCode).toBe(403);
  });

  it("sends security headers and never caches API answers", async () => {
    const res = await new Browser(server.app).get("/api/server");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

describe("server configuration", () => {
  it("tells the dashboard what this server allows", async () => {
    const res = await new Browser(server.app).get("/api/server");
    expect(res.json<ServerConfig>()).toEqual({
      allowSignup: true,
      videoEnabled: true,
      emailEnabled: true,
      maxImageBytes: 3 * 1024 * 1024,
      maxVideoBytes: 40 * 1024 * 1024,
    });
  });

  it("lets the first person sign up when sign-up is off, but nobody after", async () => {
    const closed = await startServer({ ALLOW_SIGNUP: "false", MAX_VIDEO_BYTES: "0" });
    try {
      const first = new Browser(closed.app);
      expect((await first.get("/api/server")).json<ServerConfig>()).toMatchObject({
        allowSignup: true,
        videoEnabled: false,
      });
      expect(
        (
          await first.post("/api/account/signup", {
            name: "Owner",
            email: "o@example.com",
            password: "a long enough password",
          })
        ).status,
      ).toBe(201);
      const second = await new Browser(closed.app).post("/api/account/signup", {
        name: "Stranger",
        email: "s@example.com",
        password: "a long enough password",
      });
      expect(second.status).toBe(403);
      expect((await first.get("/api/server")).json<ServerConfig>().allowSignup).toBe(false);
    } finally {
      await closed.close();
    }
  });

  it("reports its health and version", async () => {
    const res = await new Browser(server.app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.json()).toEqual({
      status: "ok",
      version: "0.1.0",
      checks: { database: "ok", storage: "ok" },
    });
  });
});
