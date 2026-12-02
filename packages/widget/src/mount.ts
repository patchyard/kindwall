import type { PublicWall } from "@kindwall/shared";
import { renderWall } from "./render";

const mounted = new WeakSet<Element>();

/** Fetches a wall from a Kindwall server and renders it into `host`. */
export async function mountWall(host: HTMLElement, slug: string, server: string): Promise<void> {
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) {
    console.warn(`Kindwall: "${slug}" isn't a valid wall name.`);
    return;
  }
  const base = server.replace(/\/+$/, "");
  const response = await fetch(`${base}/api/public/walls/${slug}`, {
    credentials: "omit",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    console.warn(`Kindwall: couldn't load wall "${slug}" (HTTP ${response.status}).`);
    return;
  }
  renderWall(host, (await response.json()) as PublicWall);
}

/** Renders every `[data-kindwall]` element under `root` that hasn't been rendered yet. */
export function mountAll(defaultServer: string, root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>("[data-kindwall]").forEach((host) => {
    if (mounted.has(host)) return;
    mounted.add(host);
    const slug = host.dataset.kindwall ?? "";
    const server = host.dataset.kindwallServer || defaultServer;
    mountWall(host, slug, server).catch((error: unknown) =>
      console.warn("Kindwall: couldn't load the wall.", error),
    );
  });
}
