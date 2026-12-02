/**
 * The embed script (dist/embed.js). Sites add:
 *
 *   <div data-kindwall="wall-slug"></div>
 *   <script src="https://kindwall.example.com/embed.js" async></script>
 *
 * It renders every [data-kindwall] element, including ones added later (single-page apps),
 * and exposes window.Kindwall for manual control.
 */
import { mountAll, mountWall } from "./mount";
import { renderWall } from "./render";

const script = document.currentScript as HTMLScriptElement | null;
const server = script?.src ? new URL(script.src).origin : window.location.origin;

declare global {
  interface Window {
    Kindwall?: {
      server: string;
      mount: (host: HTMLElement, slug: string) => Promise<void>;
      render: typeof renderWall;
      scan: () => void;
    };
  }
}

window.Kindwall = {
  server,
  mount: (host, slug) => mountWall(host, slug, server),
  render: renderWall,
  scan: () => mountAll(server),
};

function start() {
  mountAll(server);
  if ("MutationObserver" in window) {
    new MutationObserver(() => mountAll(server)).observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  }
}

if (document.readyState === "loading")
  document.addEventListener("DOMContentLoaded", start, { once: true });
else start();
