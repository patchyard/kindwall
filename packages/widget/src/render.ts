import type { PublicTestimonial, PublicWall, WallDisplay } from "@kindwall/shared";
// The constants entry point only: the widget must not pull in zod.
import { IMPORT_SOURCE_LABELS } from "@kindwall/shared/constants";
import { WIDGET_CSS } from "./styles";

export interface RenderOptions {
  /** Dashboard preview: shows an empty-state message instead of rendering nothing. */
  preview?: boolean;
  /** What an `auto` theme resolves to (the preview's page colour). Default: the visitor's setting. */
  autoTheme?: "light" | "dark";
  /** Link for the "Collected with Kindwall" credit. */
  brandUrl?: string;
}

const BRAND_URL = "https://github.com/patchyard/kindwall";
const SVG_NS = "http://www.w3.org/2000/svg";
const STAR = "M10 1.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.6 7.7l5.8-.8z";

/** Timers per host, so re-rendering (e.g. in the editor preview) never leaks intervals. */
const timers = new WeakMap<HTMLElement, number[]>();

/** Only http(s) links and media. Anything else (javascript:, data:) is dropped. */
export function safeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value, "https://placeholder.invalid");
    return url.protocol === "https:" || url.protocol === "http:" ? value : null;
  } catch {
    return null;
  }
}

/** Black or white text, whichever reads better on the accent colour. */
export function onAccent(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return "#ffffff";
  const n = parseInt(m[1]!, 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.45 ? "#111111" : "#ffffff";
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function applyStyles(shadow: ShadowRoot, customCss: string): void {
  const sheets: string[] = [WIDGET_CSS, customCss].filter(Boolean);
  const supportsAdopted =
    typeof CSSStyleSheet !== "undefined" &&
    "replaceSync" in CSSStyleSheet.prototype &&
    "adoptedStyleSheets" in shadow;
  if (supportsAdopted) {
    // Constructed stylesheets aren't blocked by a `style-src 'self'` CSP, unlike <style>.
    shadow.adoptedStyleSheets = sheets.map((css) => {
      const sheet = new CSSStyleSheet();
      try {
        sheet.replaceSync(css);
      } catch {
        /* invalid custom CSS: ignore it rather than break the wall */
      }
      return sheet;
    });
  } else {
    for (const css of sheets) shadow.append(el("style", undefined, css));
  }
}

function stars(rating: number): HTMLElement {
  const wrap = el("span", "kw-stars");
  wrap.setAttribute("role", "img");
  wrap.setAttribute("aria-label", `Rated ${rating} out of 5`);
  for (let i = 1; i <= 5; i++) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 20 20");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", STAR);
    path.setAttribute("class", i <= rating ? "kw-star-on" : "kw-star-off");
    svg.append(path);
    wrap.append(svg);
  }
  return wrap;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (
    ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")).toUpperCase() ||
    "?"
  );
}

function body(text: string, limit: number): HTMLElement[] {
  const p = el("p", "kw-body");
  if (!limit || text.length <= limit + 20) {
    p.textContent = text;
    return [p];
  }
  const short = `${text.slice(0, limit).replace(/\s+\S*$/, "")}…`;
  p.textContent = short;
  const more = el("button", "kw-more", "Read more");
  more.type = "button";
  more.setAttribute("aria-expanded", "false");
  more.addEventListener("click", () => {
    const open = more.getAttribute("aria-expanded") === "true";
    p.textContent = open ? short : text;
    more.textContent = open ? "Read more" : "Show less";
    more.setAttribute("aria-expanded", String(!open));
  });
  return [p, more];
}

function card(t: PublicTestimonial, d: WallDisplay): HTMLElement {
  const article = el("article", "kw-card");
  article.dataset.featured = String(t.featured);
  const mark = el("span", "kw-mark", "“");
  mark.setAttribute("aria-hidden", "true");
  article.append(mark);

  const videoUrl = safeUrl(t.video?.url);
  if (videoUrl) {
    const video = el("video", "kw-video");
    video.controls = true;
    video.preload = "metadata";
    video.playsInline = true;
    video.setAttribute("playsinline", "");
    const source = el("source");
    source.src = videoUrl;
    if (t.video?.mimeType) source.type = t.video.mimeType;
    video.append(source);
    video.setAttribute("aria-label", `Video testimonial from ${t.authorName}`);
    article.append(video);
  }
  if (d.showRating && t.rating) article.append(stars(t.rating));
  if (t.body) article.append(...body(t.body, d.truncateChars));

  const author = el("footer", "kw-author");
  if (d.showAvatar) {
    const avatar = safeUrl(t.avatarUrl);
    if (avatar) {
      const img = el("img", "kw-avatar");
      img.src = avatar;
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      img.width = 40;
      img.height = 40;
      author.append(img);
    } else {
      const span = el("span", "kw-initials", initials(t.authorName));
      span.setAttribute("aria-hidden", "true");
      author.append(span);
    }
  }
  const who = el("div", "kw-who");
  const link = d.showAuthorLink ? safeUrl(t.authorUrl) : null;
  if (link) {
    const a = el("a", "kw-name", t.authorName);
    a.href = link;
    a.target = "_blank";
    a.rel = "nofollow noopener noreferrer ugc";
    who.append(a);
  } else {
    who.append(el("span", "kw-name", t.authorName));
  }
  const meta: Array<string | HTMLElement> = [];
  if (d.showAuthorTitle) {
    const role = [t.authorTitle, t.authorCompany].filter(Boolean).join(", ");
    if (role) meta.push(role);
  }
  if (d.showSource && t.origin === "import" && t.source && t.source !== "other") {
    const label = `via ${IMPORT_SOURCE_LABELS[t.source]}`;
    const href = safeUrl(t.sourceUrl);
    if (href) {
      const a = el("a", undefined, label);
      a.href = href;
      a.target = "_blank";
      a.rel = "nofollow noopener noreferrer ugc";
      meta.push(a);
    } else meta.push(label);
  }
  if (d.showDate) {
    const time = el(
      "time",
      undefined,
      new Date(t.date).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      }),
    );
    time.dateTime = t.date;
    meta.push(time);
  }
  if (meta.length) {
    const line = el("span", "kw-meta");
    meta.forEach((part, i) => {
      if (i) line.append(" · ");
      line.append(part);
    });
    who.append(line);
  }
  author.append(who);
  article.append(author);
  return article;
}

function every(host: HTMLElement, seconds: number, tick: () => void, pauseOn: HTMLElement): void {
  if (!seconds || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  let paused = false;
  for (const [event, value] of [
    ["mouseenter", true],
    ["mouseleave", false],
    ["focusin", true],
    ["focusout", false],
  ] as const) {
    pauseOn.addEventListener(event, () => (paused = value));
  }
  const id = window.setInterval(() => !paused && !document.hidden && tick(), seconds * 1000);
  timers.set(host, [...(timers.get(host) ?? []), id]);
}

function arrow(label: string, glyph: string, onClick: () => void): HTMLButtonElement {
  const button = el("button", "kw-arrow", glyph);
  button.type = "button";
  button.setAttribute("aria-label", label);
  button.addEventListener("click", onClick);
  return button;
}

function carousel(host: HTMLElement, cards: HTMLElement[], d: WallDisplay): HTMLElement {
  const wrap = el("div", "kw-carousel");
  const track = el("div", "kw-track");
  track.dataset.columns = String(d.columns);
  track.tabIndex = 0;
  track.setAttribute("role", "group");
  track.setAttribute("aria-label", "Testimonials, scroll sideways for more");
  track.append(...cards);
  const step = (dir: 1 | -1) => {
    const max = track.scrollWidth - track.clientWidth;
    const next = track.scrollLeft + dir * track.clientWidth;
    track.scrollTo({ left: dir === 1 && track.scrollLeft >= max - 4 ? 0 : Math.max(0, next) });
  };
  const nav = el("div", "kw-nav");
  nav.append(
    arrow("Previous testimonials", "‹", () => step(-1)),
    arrow("Next testimonials", "›", () => step(1)),
  );
  wrap.append(track, nav);
  every(host, d.autoplaySeconds, () => step(1), wrap);
  return wrap;
}

function spotlight(host: HTMLElement, cards: HTMLElement[], d: WallDisplay): HTMLElement {
  const wrap = el("div");
  const stage = el("div", "kw-spotlight");
  stage.setAttribute("aria-live", "polite");
  stage.append(...cards);
  const dots = el("div", "kw-dots");
  let current = 0;
  const show = (index: number) => {
    current = (index + cards.length) % cards.length;
    cards.forEach((c, i) => (c.hidden = i !== current));
    [...dots.children].forEach((dot, i) => dot.setAttribute("aria-current", String(i === current)));
  };
  cards.forEach((_c, i) => {
    const dot = el("button", "kw-dot");
    dot.type = "button";
    dot.setAttribute("aria-label", `Show testimonial ${i + 1} of ${cards.length}`);
    dot.addEventListener("click", () => show(i));
    dots.append(dot);
  });
  show(0);
  wrap.append(stage);
  if (cards.length > 1) {
    const nav = el("div", "kw-nav");
    nav.append(
      arrow("Previous testimonial", "‹", () => show(current - 1)),
      dots,
      arrow("Next testimonial", "›", () => show(current + 1)),
    );
    wrap.append(nav);
    every(host, d.autoplaySeconds, () => show(current + 1), wrap);
  }
  return wrap;
}

/**
 * Renders a wall into `host` (inside its shadow root). Safe to call again with new data:
 * the previous render, and its timers, are replaced.
 */
export function renderWall(host: HTMLElement, data: PublicWall, options: RenderOptions = {}): void {
  for (const id of timers.get(host) ?? []) window.clearInterval(id);
  timers.delete(host);

  const shadow = host.shadowRoot ?? host.attachShadow({ mode: "open" });
  shadow.replaceChildren();
  applyStyles(shadow, data.display.customCss);
  const d = data.display;

  const root = el("section", "kw-root");
  root.setAttribute("aria-label", d.heading || `Testimonials: ${data.name}`);
  root.dataset.theme = d.theme === "auto" && options.autoTheme ? options.autoTheme : d.theme;
  root.dataset.font = d.font;
  root.dataset.shadow = String(d.cardShadow);
  root.style.setProperty("--kw-accent", d.accentColor);
  root.style.setProperty("--kw-on-accent", onAccent(d.accentColor));
  root.style.setProperty("--kw-radius", `${d.cardRadius}px`);

  if (d.heading) root.append(el("h2", "kw-heading", d.heading));

  const cards = data.testimonials.map((t) => card(t, d));
  if (!cards.length) {
    if (!options.preview) {
      shadow.append(root);
      host.dispatchEvent(new CustomEvent("kindwall:rendered", { detail: { count: 0 } }));
      return;
    }
    root.append(el("p", "kw-empty", "No approved testimonials match this wall's settings yet."));
  } else if (d.layout === "carousel") {
    root.append(carousel(host, cards, d));
  } else if (d.layout === "spotlight") {
    root.append(spotlight(host, cards, d));
  } else {
    const items = el("div", "kw-items");
    items.dataset.layout = d.layout;
    items.dataset.columns = String(d.layout === "list" ? 1 : d.columns);
    items.append(...cards);
    root.append(items);
  }

  const footer = el("div", "kw-footer");
  const collect = safeUrl(data.collectUrl);
  if (collect) {
    const a = el("a", "kw-collect", d.collectLinkLabel);
    a.href = collect;
    a.target = "_blank";
    a.rel = "noopener";
    footer.append(a);
  }
  if (d.showBranding) {
    const a = el("a", "kw-brand", "Collected with Kindwall");
    a.href = options.brandUrl ?? BRAND_URL;
    a.target = "_blank";
    a.rel = "noopener";
    footer.append(a);
  }
  if (footer.childElementCount) root.append(footer);

  shadow.append(root);
  host.dispatchEvent(new CustomEvent("kindwall:rendered", { detail: { count: cards.length } }));
}
