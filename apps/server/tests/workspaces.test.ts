import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type {
  Account,
  ActivityItem,
  Member,
  Overview,
  Page,
  Space,
  Testimonial,
} from "@kindwall/shared";
import { newSpace, resetDatabase, signUp, startServer, submit, type TestServer } from "./helpers";

let server: TestServer;
beforeAll(async () => {
  server = await startServer();
});
afterAll(() => server.close());
beforeEach(() => resetDatabase(server));

async function team() {
  const owner = await signUp(server, "Olive Owner");
  const admin = await signUp(server, "Adam Admin");
  const member = await signUp(server, "Mia Member");
  await owner.browser.post("/api/workspace/members", { email: admin.email, role: "admin" });
  await owner.browser.post("/api/workspace/members", { email: member.email, role: "member" });
  for (const person of [admin, member]) {
    await person.browser.post(`/api/workspaces/${owner.account.workspace.id}/switch`);
  }
  return { owner, admin, member };
}

describe("workspaces", () => {
  it("creates another workspace and switches between them", async () => {
    const { browser, account } = await signUp(server);
    const created = await browser.post("/api/workspaces", { name: "Side project" });
    expect(created.status).toBe(201);
    const now = created.json<Account>();
    expect(now.workspace).toMatchObject({ name: "Side project", role: "owner" });
    expect(now.workspaces.map((w) => w.name).sort()).toEqual([
      "Ada Lovelace's workspace",
      "Side project",
    ]);

    const back = await browser.post(`/api/workspaces/${account.workspace.id}/switch`);
    expect(back.json<Account>().workspace.id).toBe(account.workspace.id);
    expect((await browser.get("/api/account")).json<Account>().workspace.id).toBe(
      account.workspace.id,
    );
  });

  it("can't switch into someone else's workspace", async () => {
    const alice = await signUp(server, "Alice");
    const bob = await signUp(server, "Bob");
    const res = await bob.browser.post(`/api/workspaces/${alice.account.workspace.id}/switch`);
    expect(res.status).toBe(404);
    expect((await bob.browser.post("/api/workspaces/not-a-uuid/switch")).status).toBe(404);
  });

  it("keeps each workspace's data to itself", async () => {
    const alice = await signUp(server, "Alice");
    const bob = await signUp(server, "Bob");
    const space = await newSpace(alice.browser, "Alice's product");
    await submit(server, space.slug);
    expect((await bob.browser.get(`/api/spaces/${space.id}`)).status).toBe(404);
    expect((await bob.browser.get("/api/spaces")).json<{ items: Space[] }>().items).toEqual([]);
    expect((await bob.browser.get("/api/testimonials")).json<Page<Testimonial>>().items).toEqual(
      [],
    );
    const theirs = (await alice.browser.get("/api/testimonials")).json<Page<Testimonial>>()
      .items[0]!;
    expect((await bob.browser.get(`/api/testimonials/${theirs.id}`)).status).toBe(404);
    expect(
      (await bob.browser.patch(`/api/testimonials/${theirs.id}`, { status: "approved" })).status,
    ).toBe(404);
    expect(
      (
        await bob.browser.post("/api/testimonials/bulk", { ids: [theirs.id], action: "approve" })
      ).json(),
    ).toEqual({
      updated: 0,
    });
  });

  it("counts what's in the workspace", async () => {
    const { browser } = await signUp(server);
    const space = await newSpace(browser);
    await submit(server, space.slug);
    await submit(server, space.slug);
    await browser.post("/api/walls", { name: "Home", spaceId: space.id });
    expect((await browser.get("/api/workspace/overview")).json<Overview>()).toEqual({
      pending: 2,
      approved: 0,
      rejected: 0,
      spaces: 1,
      walls: 1,
    });
  });
});

describe("members", () => {
  it("adds people who have an account, with a role", async () => {
    const { owner, admin, member } = await team();
    const list = (await member.browser.get("/api/workspace/members")).json<{ items: Member[] }>()
      .items;
    expect(list.map((m) => [m.name, m.role])).toEqual([
      ["Adam Admin", "admin"],
      ["Mia Member", "member"],
      ["Olive Owner", "owner"],
    ]);
    const unknown = await owner.browser.post("/api/workspace/members", {
      email: "ghost@example.com",
    });
    expect(unknown.status).toBe(400);
    expect(unknown.json()).toMatchObject({
      error: { fields: { email: expect.stringContaining("sign up") } },
    });
    const twice = await owner.browser.post("/api/workspace/members", { email: admin.email });
    expect(twice.status).toBe(409);
  });

  it("lets owners and admins manage people, but not members", async () => {
    const { admin, member } = await team();
    const newcomer = await signUp(server, "Nina New");
    expect(
      (await member.browser.post("/api/workspace/members", { email: newcomer.email })).status,
    ).toBe(403);
    expect(
      (await admin.browser.post("/api/workspace/members", { email: newcomer.email })).status,
    ).toBe(201);
    expect(
      (
        await admin.browser.patch(`/api/workspace/members/${member.account.user.id}`, {
          role: "admin",
        })
      ).json<Member>().role,
    ).toBe("admin");
  });

  it("only lets owners create owners or change an owner", async () => {
    const { owner, admin, member } = await team();
    expect(
      (
        await admin.browser.patch(`/api/workspace/members/${member.account.user.id}`, {
          role: "owner",
        })
      ).status,
    ).toBe(403);
    expect(
      (await admin.browser.delete(`/api/workspace/members/${owner.account.user.id}`)).status,
    ).toBe(403);
    expect(
      (
        await owner.browser.patch(`/api/workspace/members/${admin.account.user.id}`, {
          role: "owner",
        })
      ).json<Member>().role,
    ).toBe("owner");
  });

  it("always keeps an owner", async () => {
    const { owner } = await team();
    const demote = await owner.browser.patch(`/api/workspace/members/${owner.account.user.id}`, {
      role: "admin",
    });
    expect(demote.status).toBe(400);
    expect(
      (await owner.browser.delete(`/api/workspace/members/${owner.account.user.id}`)).status,
    ).toBe(400);
  });

  it("lets anyone leave, after which they land in a workspace of their own", async () => {
    const { owner, member } = await team();
    expect(
      (await member.browser.delete(`/api/workspace/members/${member.account.user.id}`)).status,
    ).toBe(204);
    const now = (await member.browser.get("/api/account")).json<Account>();
    expect(now.workspace.id).not.toBe(owner.account.workspace.id);
    expect(now.workspace.role).toBe("owner");
  });
});

describe("activity and export", () => {
  it("records who did what, newest first, for owners and admins", async () => {
    const { owner, member } = await team();
    await newSpace(owner.browser, "Logged");
    const page = (await owner.browser.get("/api/workspace/activity")).json<Page<ActivityItem>>();
    expect(page.items[0]).toMatchObject({
      action: "space.created",
      actorName: "Olive Owner",
      details: { name: "Logged" },
    });
    expect(page.items.map((item) => item.action)).toContain("member.added");
    expect((await member.browser.get("/api/workspace/activity")).status).toBe(403);
  });

  it("pages through long activity logs", async () => {
    const { browser } = await signUp(server);
    const space = await newSpace(browser);
    for (let i = 0; i < 55; i++) {
      await browser.post("/api/walls", { name: `Wall ${i}`, spaceId: space.id });
    }
    const first = (await browser.get("/api/workspace/activity")).json<Page<ActivityItem>>();
    expect(first.items).toHaveLength(50);
    expect(first.nextCursor).toBeTruthy();
    const second = (
      await browser.get(`/api/workspace/activity?before=${encodeURIComponent(first.nextCursor!)}`)
    ).json<Page<ActivityItem>>();
    expect(second.items.length).toBeGreaterThan(0);
    expect(second.items.some((item) => first.items.some((f) => f.id === item.id))).toBe(false);
  });

  it("exports every testimonial as JSON or CSV", async () => {
    const { owner, member } = await team();
    const space = await newSpace(owner.browser);
    await submit(server, space.slug, {
      authorName: "=cmd|' /C calc'!A0",
      authorEmail: "dana@example.com",
    });

    const json = await owner.browser.get("/api/workspace/export?format=json");
    expect(json.headers["content-disposition"]).toMatch(/attachment; filename="kindwall-.+\.json"/);
    const data = json.json<{ testimonials: Testimonial[] }>();
    expect(data.testimonials).toHaveLength(1);
    expect(data.testimonials[0]!.authorEmail).toBe("dana@example.com");

    const csv = await owner.browser.get("/api/workspace/export?format=csv");
    expect(csv.headers["content-type"]).toMatch(/text\/csv/);
    const lines = csv.body
      .replace(/^\uFEFF/, "")
      .trim()
      .split("\r\n");
    expect(lines[0]).toMatch(/^id,space,status,origin/);
    expect(lines[1]).toContain("'=cmd");
    expect((await member.browser.get("/api/workspace/export?format=csv")).status).toBe(403);
  });
});
