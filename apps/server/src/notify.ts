import { and, eq, isNull } from "drizzle-orm";
import { users, workspaceMembers, type SpaceRow } from "@kindwall/database";
import type { Testimonial } from "@kindwall/shared";
import type { Deps } from "./deps";
import { deliver, type WebhookEvent } from "./webhooks";

/*
 * What happens after a testimonial arrives or is approved: emails to the team and webhooks to
 * the space's endpoint. All of it runs in the background, after the response is sent.
 */

export function testimonialArrived(deps: Deps, space: SpaceRow, testimonial: Testimonial) {
  if (deps.mail.enabled && space.notifyByEmail) {
    deps.jobs.run("new testimonial email", () => emailTeam(deps, space, testimonial));
  }
  sendWebhook(deps, space, "testimonial.created", testimonial);
  if (testimonial.status === "approved")
    sendWebhook(deps, space, "testimonial.approved", testimonial);
}

export function testimonialApproved(deps: Deps, space: SpaceRow, testimonial: Testimonial) {
  sendWebhook(deps, space, "testimonial.approved", testimonial);
}

function sendWebhook(deps: Deps, space: SpaceRow, event: WebhookEvent, testimonial: Testimonial) {
  if (!space.webhookUrl) return;
  deps.jobs.run(`webhook ${event}`, async () => {
    const result = await deliver(deps, space, event, testimonial);
    if (!result.ok) throw new Error(`Webhook for space ${space.id} failed: ${result.error}`);
  });
}

async function emailTeam(deps: Deps, space: SpaceRow, t: Testimonial) {
  const recipients = await deps.db
    .select({ email: users.email })
    .from(workspaceMembers)
    .innerJoin(users, eq(users.id, workspaceMembers.userId))
    .where(
      and(
        eq(workspaceMembers.workspaceId, space.workspaceId),
        eq(users.notifyNewTestimonials, true),
        isNull(users.deletedAt),
      ),
    );
  const what = t.video ? "a video testimonial" : "a testimonial";
  const who = t.authorCompany ? `${t.authorName} (${t.authorCompany})` : t.authorName;
  const stars = t.rating ? `${"★".repeat(t.rating)}${"☆".repeat(5 - t.rating)}\n` : "";
  const quote = t.body ? `"${t.body.length > 600 ? `${t.body.slice(0, 600)}…` : t.body}"\n` : "";
  const state =
    t.status === "approved"
      ? "It was approved automatically and is already on your walls."
      : "It's waiting for you in the inbox.";
  const text = [
    `${who} sent ${what} for ${space.name}.`,
    "",
    `${stars}${quote}`.trim(),
    "",
    state,
    `${deps.settings.appUrl}/inbox?status=${t.status}`,
    "",
    "You get these emails because notifications are on. Turn them off under Settings in Kindwall.",
  ].join("\n");
  // One message per person, so addresses are never shown to each other.
  for (const { email } of recipients) {
    await deps.mail.send({
      to: email,
      subject: `New testimonial from ${t.authorName} for ${space.name}`,
      text,
    });
  }
}
