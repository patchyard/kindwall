import { expect, test, type Browser, type Page } from "@playwright/test";
import { toneAsMicrophone } from "../support/microphone";
import { thirdPartySite } from "../support/third-party-site";

/*
 * Kindwall's whole job, step by step, the way people do it: an owner signs up and makes a
 * collection page; one customer writes a testimonial and another records a video; the owner
 * approves both, builds a wall, and puts it on a website with the embed snippet.
 */

test.describe.configure({ mode: "serial" });

let owner: Page;
let collectUrl = "";
let wallUrl = "";
let embedCode = "";

async function customer(browser: Browser) {
  const context = await browser.newContext({ permissions: ["camera", "microphone"] });
  await context.addInitScript(toneAsMicrophone);
  return context.newPage();
}

test.beforeAll(async ({ browser }) => {
  owner = await (await browser.newContext()).newPage();
});

test("an owner signs up and opens a collection page for text or video", async () => {
  await owner.goto("/signup");
  await owner.getByLabel("Name", { exact: true }).fill("Rosa Diaz");
  await owner.getByLabel("Email", { exact: true }).fill("rosa@lumen.example");
  await owner.getByLabel("Password", { exact: true }).fill("a long and private password");
  await owner.getByRole("button", { name: "Create account" }).click();
  await expect(owner).toHaveURL(/\/inbox$/);

  await owner.getByRole("link", { name: "Spaces", exact: true }).click();
  await owner.getByLabel("Name", { exact: true }).fill("Lumen Notes");
  await owner.getByRole("button", { name: "Create space" }).click();
  await expect(owner).toHaveURL(/\/spaces\/[\w-]{36}$/);

  await owner
    .getByRole("radiogroup", { name: "Format" })
    .getByRole("radio", { name: "Text or video" })
    .click();
  await owner.getByRole("button", { name: "Save changes" }).click();
  await expect(owner.getByText("All changes saved.")).toBeVisible();
  collectUrl = await owner.getByRole("textbox", { name: "Collection link" }).inputValue();
  expect(collectUrl).toMatch(/\/c\/lumen-notes$/);
});

test("a customer writes a testimonial with five stars", async ({ browser }) => {
  const page = await customer(browser);
  await page.goto(collectUrl);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "How has Lumen Notes helped you?",
  );
  await page.getByRole("radio", { name: "5 stars" }).check({ force: true });
  await page
    .getByLabel("Your testimonial")
    .fill("Our support team answers twice as fast since our notes moved to Lumen.");
  await page.getByLabel("Your name").fill("Ada Park");
  await page.getByLabel(/^Job title/).fill("Head of Support");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Send testimonial" }).click();
  await expect(page.getByRole("status")).toContainText("Thank you!");
  await page.context().close();
});

test("another customer records a short video", async ({ browser }) => {
  const page = await customer(browser);
  await page.goto(collectUrl);
  await page.getByRole("tab", { name: "Record a video" }).click();
  await page.getByRole("button", { name: "Turn on camera" }).click();
  await page.getByRole("button", { name: "Start recording" }).click();
  await expect(page.getByText(/left$/)).toBeVisible();
  await page.waitForTimeout(2500);
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByRole("button", { name: "Record or choose another" })).toBeVisible();
  await page.getByLabel("Your name").fill("Jonas Weber");
  await page.getByLabel(/^Job title/).fill("Founder");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Send testimonial" }).click();
  await expect(page.getByRole("status")).toContainText("Thank you!");
  await page.context().close();
});

test("the owner finds both in the inbox and approves them", async () => {
  await owner.getByRole("link", { name: /^Inbox/ }).click();
  const cards = owner
    .locator("article")
    .filter({ has: owner.getByRole("button", { name: "Approve" }) });
  await expect(cards).toHaveCount(2);
  await expect(cards.filter({ hasText: "Jonas Weber" }).locator("video")).toHaveCount(1);
  for (const name of ["Ada Park", "Jonas Weber"]) {
    await cards.filter({ hasText: name }).getByRole("button", { name: "Approve" }).click();
    await expect(cards.filter({ hasText: name })).toHaveCount(0);
  }
  await owner.getByRole("tab", { name: "Approved" }).click();
  await expect(owner.locator("article").filter({ hasText: "Ada Park" })).toBeVisible();
  await expect(owner.locator("article").filter({ hasText: "Jonas Weber" })).toBeVisible();
});

test("the owner builds a wall and sees it in the live preview", async () => {
  await owner.getByRole("link", { name: "Walls", exact: true }).click();
  await owner.getByLabel("Name", { exact: true }).fill("Homepage");
  await owner.getByRole("button", { name: "Create wall" }).click();
  await expect(owner).toHaveURL(/\/walls\/[\w-]{36}$/);
  await expect(owner.locator(".wall-preview .kw-card")).toHaveCount(2);
  embedCode = await owner.getByRole("textbox", { name: "Embed code" }).inputValue();
  expect(embedCode).toContain('<div data-kindwall="homepage"></div>');
  wallUrl = (await owner.getByRole("link", { name: "Public page" }).getAttribute("href")) ?? "";
  expect(wallUrl).toMatch(/\/w\/homepage$/);
});

test("anyone can see the wall's hosted page, and the video plays", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  await page.goto(wallUrl);
  await expect(
    page.getByRole("heading", { name: "What people say about Lumen Notes" }),
  ).toBeVisible();
  await expect(page.locator(".kw-card")).toHaveCount(2);
  await expect(page.getByText("Our support team answers twice as fast")).toBeVisible();
  await expect(page.getByLabel("Rated 5 out of 5")).toBeVisible();
  const clip = page.locator(".kw-card video");
  await expect(clip).toHaveCount(1);
  await expect
    .poll(() => clip.evaluate((element: HTMLVideoElement) => element.readyState), {
      timeout: 15_000,
    })
    .toBeGreaterThan(0);
  await page.context().close();
});

test("the embed snippet works on another website with a strict CSP", async ({ browser }) => {
  const kindwall = new URL(wallUrl).origin;
  const site = await thirdPartySite(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Lumen Notes</title></head>
     <body><h1>Lumen Notes</h1><p>Notes your whole team can find.</p>${embedCode}</body></html>`,
    [
      "default-src 'self'",
      `script-src ${kindwall}`,
      `connect-src ${kindwall}`,
      `img-src ${kindwall} data:`,
      `media-src ${kindwall}`,
      "style-src 'self'",
    ].join("; "),
  );
  const page = await (await browser.newContext()).newPage();
  const blocked: string[] = [];
  page.on("console", (message) => {
    if (/Content Security Policy/i.test(message.text())) blocked.push(message.text());
  });
  try {
    await page.goto(site.url);
    const cards = page.locator("[data-kindwall] .kw-card");
    await expect(cards).toHaveCount(2);
    await expect(cards.filter({ hasText: "Ada Park" })).toContainText("Head of Support");
    await expect(page.locator("[data-kindwall] .kw-card video")).toHaveCount(1);
    // The widget's own styles applied, so the cards aren't bare blocks.
    expect(
      await cards.first().evaluate((card) => getComputedStyle(card).borderTopLeftRadius),
    ).not.toBe("0px");
    expect(blocked).toEqual([]);
  } finally {
    await page.context().close();
    await site.close();
  }
});
