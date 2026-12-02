import { eq } from "drizzle-orm";
import { spaces, testimonials, users, walls } from "@kindwall/database";
import type { Deps } from "./deps";
import { hashPassword } from "./lib/crypto";
import { createSpace } from "./modules/spaces";
import { createWall } from "./modules/walls";
import { createWorkspace } from "./modules/workspaces";

export const DEMO_EMAIL = "demo@kindwall.dev";
export const DEMO_PASSWORD = "kindwall-demo-password";

const DAY = 24 * 60 * 60 * 1000;

/** A demo account with a space, testimonials and a wall. Does nothing if it already exists. */
export async function seedDemo(deps: Deps): Promise<boolean> {
  const [existing] = await deps.db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, DEMO_EMAIL));
  if (existing) return false;

  const [user] = await deps.db
    .insert(users)
    .values({ name: "Demo", email: DEMO_EMAIL, passwordHash: await hashPassword(DEMO_PASSWORD) })
    .returning();
  const workspace = await createWorkspace(deps, "Acme", user!.id);
  const space = await createSpace(deps, workspace, "Acme Analytics");
  await deps.db
    .update(spaces)
    .set({ brandColor: "#e0533d", mode: "both" })
    .where(eq(spaces.id, space.id));

  const now = deps.now();
  const people = [
    {
      body: "We replaced a $59/month tool with Kindwall in an afternoon. Same widget on our pricing page, and the testimonials now live in our own database.",
      rating: 5,
      authorName: "Priya Raman",
      authorTitle: "Head of Growth",
      authorCompany: "Northwind Labs",
      featured: true,
      status: "approved" as const,
      daysAgo: 2,
    },
    {
      body: "Our customers record short videos from their phones. No app, no account, just the link.",
      rating: 5,
      authorName: "Hana Kim",
      authorTitle: "Customer success",
      authorCompany: "Brightdesk",
      featured: true,
      status: "approved" as const,
      daysAgo: 5,
    },
    {
      body: "Sending one link after onboarding calls doubled the number of reviews we collect. Approving them takes seconds.",
      rating: 5,
      authorName: "Marcus Webb",
      authorTitle: "Founder",
      authorCompany: "Fieldnote",
      featured: false,
      status: "approved" as const,
      daysAgo: 9,
    },
    {
      body: "Honestly just happy the widget doesn't drag in a pile of third-party scripts. Our Lighthouse score didn't move.",
      rating: 4,
      authorName: "Ana Sousa",
      authorTitle: "Frontend lead",
      authorCompany: "Lumen",
      featured: false,
      status: "approved" as const,
      daysAgo: 14,
    },
    {
      body: "Took ten minutes to set up and the wall looks like it belongs on our site.",
      rating: 5,
      authorName: "Leo Hartmann",
      authorTitle: "Designer",
      authorCompany: "Studio Nord",
      featured: false,
      status: "pending" as const,
      daysAgo: 0,
    },
  ];
  await deps.db.insert(testimonials).values(
    people.map(({ daysAgo, ...person }) => ({
      ...person,
      workspaceId: workspace.id,
      spaceId: space.id,
      origin: "form" as const,
      consentText: space.consentText,
      consentedAt: new Date(now - daysAgo * DAY),
      testimonialDate: new Date(now - daysAgo * DAY),
      approvedAt: person.status === "approved" ? new Date(now - daysAgo * DAY) : null,
      createdAt: new Date(now - daysAgo * DAY),
    })),
  );
  await deps.db.insert(testimonials).values({
    workspaceId: workspace.id,
    spaceId: space.id,
    status: "approved",
    origin: "import",
    source: "x",
    sourceUrl: "https://x.com/",
    body: "Best purchase this year, and it's free. The wall on our homepage looks like we paid a designer.",
    authorName: "Tom Okafor",
    testimonialDate: new Date(now - 20 * DAY),
    approvedAt: new Date(now - 20 * DAY),
    createdAt: new Date(now - 20 * DAY),
  });

  const wall = await createWall(deps, workspace.id, space, "Homepage");
  await deps.db.update(walls).set({ showCollectLink: true }).where(eq(walls.id, wall.id));
  return true;
}
