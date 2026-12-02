import { isIP } from "node:net";
import type { Testimonial, WebhookTestResult } from "@kindwall/shared";
import type { Deps } from "./deps";
import { hmac } from "./lib/crypto";

export type WebhookEvent = "testimonial.created" | "testimonial.approved" | "test";

interface WebhookSpace {
  id: string;
  name: string;
  slug: string;
  webhookUrl: string | null;
  webhookSecret: string;
}

/**
 * True for addresses that aren't on the public internet: loopback, private ranges, link-local
 * (including cloud metadata at 169.254.169.254), carrier-grade NAT, multicast and reserved.
 */
export function isInternalAddress(address: string): boolean {
  const ip = address.replace(/^\[|\]$/g, "").toLowerCase();
  const v4mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(ip);
  if (v4mapped) return isInternalAddress(v4mapped[1]!);
  if (isIP(ip) === 4) {
    const [a = 0, b = 0] = ip.split(".").map(Number);
    if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && (b === 168 || b === 0)) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    return false;
  }
  if (isIP(ip) === 6) {
    return (
      ip === "::" ||
      ip === "::1" ||
      /^f[cd]/.test(ip) || // unique local
      /^fe[89ab]/.test(ip) || // link-local
      ip.startsWith("ff") // multicast
    );
  }
  return true;
}

/**
 * Checks a webhook URL before saving it and before every delivery. Returns what's wrong, or
 * null. Unless the server allows it, URLs must resolve only to public addresses, so a shared
 * server can't be pointed at its own network.
 */
export async function webhookUrlProblem(deps: Deps, url: string): Promise<string | null> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return "Use a full URL starting with https://";
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return "Use a URL starting with https://";
  }
  if (parsed.username || parsed.password) {
    return "Don't put a username or password in the URL. Check the signature instead.";
  }
  if (deps.settings.WEBHOOKS_ALLOW_PRIVATE) return null;
  const host = parsed.hostname.replace(/^\[|\]$/g, "");
  let addresses: string[];
  try {
    addresses = isIP(host) ? [host] : await deps.lookup(host);
  } catch {
    return `Couldn't find ${host}. Check the address.`;
  }
  if (addresses.length === 0 || addresses.some(isInternalAddress)) {
    return "Webhooks on this server can only reach addresses on the public internet.";
  }
  return null;
}

/** The `Kindwall-Signature` header: `t=<unix seconds>,v1=<HMAC-SHA256 of "t.body">`. */
export function signature(secret: string, body: string, unixSeconds: number): string {
  return `t=${unixSeconds},v1=${hmac(secret, `${unixSeconds}.${body}`)}`;
}

/** Sends one event. Kindwall doesn't retry in 0.1; failures are logged by the caller. */
export async function deliver(
  deps: Deps,
  space: WebhookSpace,
  event: WebhookEvent,
  testimonial: Testimonial | null,
): Promise<WebhookTestResult> {
  if (!space.webhookUrl)
    return { ok: false, status: null, error: "This space has no webhook URL." };
  const problem = await webhookUrlProblem(deps, space.webhookUrl);
  if (problem) return { ok: false, status: null, error: problem };

  const body = JSON.stringify({
    event,
    createdAt: new Date().toISOString(),
    space: { id: space.id, name: space.name, slug: space.slug },
    testimonial,
    dashboardUrl: `${deps.settings.appUrl}/inbox`,
  });
  try {
    const response = await deps.fetch(space.webhookUrl, {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(5000),
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Kindwall-Webhooks/0.1",
        "Kindwall-Event": event,
        "Kindwall-Signature": signature(space.webhookSecret, body, Math.floor(Date.now() / 1000)),
      },
      body,
    });
    await response.body?.cancel().catch(() => undefined);
    return response.ok
      ? { ok: true, status: response.status, error: null }
      : { ok: false, status: response.status, error: `Your endpoint answered ${response.status}.` };
  } catch (error) {
    const timedOut = (error as Error).name === "TimeoutError";
    return {
      ok: false,
      status: null,
      error: timedOut ? "Your endpoint didn't answer within 5 seconds." : (error as Error).message,
    };
  }
}
