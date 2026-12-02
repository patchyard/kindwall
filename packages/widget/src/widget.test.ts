import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PublicTestimonial, PublicWall, WallDisplay } from "@kindwall/shared";
import { mountAll } from "./mount";
import { onAccent, renderWall, safeUrl } from "./render";

const display: WallDisplay = {
  heading: "",
  layout: "grid",
  theme: "auto",
  columns: 3,
  font: "inherit",
  accentColor: "#e0533d",
  cardRadius: 14,
  cardShadow: true,
  truncateChars: 0,
  autoplaySeconds: 0,
  showAvatar: true,
  showAuthorTitle: true,
  showAuthorLink: true,
  showRating: true,
  showDate: false,
  showSource: true,
  showBranding: true,
  collectLinkLabel: "Add yours",
  customCss: "",
};

function testimonial(overrides: Partial<PublicTestimonial> = {}): PublicTestimonial {
  return {
    id: "t1",
    body: "Saved us an afternoon every week.",
    rating: 4,
    authorName: "Dana Scully",
    authorTitle: "Agent",
    authorCompany: "FBI",
    authorUrl: "https://dana.example",
    avatarUrl: null,
    video: null,
    origin: "form",
    source: null,
    sourceUrl: null,
    date: "2026-11-30T10:00:00.000Z",
    featured: false,
    ...overrides,
  };
}

function wall(
  overrides: Partial<WallDisplay> = {},
  items: PublicTestimonial[] = [testimonial()],
): PublicWall {
  return {
    slug: "home",
    name: "Home",
    display: { ...display, ...overrides },
    collectUrl: null,
    space: { name: "Acme", logoUrl: null },
    testimonials: items,
  };
}

let host: HTMLElement;
beforeEach(() => {
  document.body.replaceChildren();
  host = document.createElement("div");
  document.body.append(host);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const $ = (selector: string) => host.shadowRoot!.querySelector(selector);
const $$ = (selector: string) => [...host.shadowRoot!.querySelectorAll(selector)];

describe("renderWall", () => {
  it("renders cards in a shadow root with stars, author and role", () => {
    renderWall(host, wall());
    expect(host.shadowRoot).toBeTruthy();
    expect($$(".kw-card")).toHaveLength(1);
    expect($(".kw-body")!.textContent).toBe("Saved us an afternoon every week.");
    expect($(".kw-stars")!.getAttribute("aria-label")).toBe("Rated 4 out of 5");
    expect($$(".kw-star-on")).toHaveLength(4);
    expect($(".kw-name")!.getAttribute("href")).toBe("https://dana.example");
    expect($(".kw-name")!.getAttribute("rel")).toContain("nofollow");
    expect($(".kw-meta")!.textContent).toBe("Agent, FBI");
    expect($(".kw-initials")!.textContent).toBe("DS");
    expect($(".kw-root")!.getAttribute("data-theme")).toBe("auto");
    expect(($(".kw-root") as HTMLElement).style.getPropertyValue("--kw-accent")).toBe("#e0533d");
  });

  it("never turns testimonial text into markup", () => {
    renderWall(
      host,
      wall({}, [testimonial({ body: '<img src=x onerror="alert(1)">', authorName: "<b>Eve</b>" })]),
    );
    expect($("img")).toBeNull();
    expect($("b")).toBeNull();
    expect($(".kw-body")!.textContent).toContain("<img");
  });

  it("drops javascript: and data: URLs", () => {
    renderWall(
      host,
      wall({}, [
        testimonial({
          authorUrl: "javascript:alert(1)",
          avatarUrl: "data:image/png;base64,AAAA",
          video: { url: "javascript:alert(2)", mimeType: "video/webm", durationSeconds: null },
        }),
      ]),
    );
    expect($("a.kw-name")).toBeNull();
    expect($(".kw-avatar")).toBeNull();
    expect($("video")).toBeNull();
    expect(safeUrl("https://ok.example/a.png")).toBe("https://ok.example/a.png");
    expect(safeUrl("JAVASCRIPT:alert(1)")).toBeNull();
  });

  it("respects the show/hide options", () => {
    renderWall(
      host,
      wall({
        showRating: false,
        showAvatar: false,
        showAuthorTitle: false,
        showAuthorLink: false,
        showBranding: false,
        showDate: true,
      }),
    );
    expect($(".kw-stars")).toBeNull();
    expect($(".kw-initials")).toBeNull();
    expect($("a.kw-name")).toBeNull();
    expect($(".kw-brand")).toBeNull();
    expect($("time")!.getAttribute("datetime")).toBe("2026-11-30T10:00:00.000Z");
  });

  it("shows imported sources, videos and the collect link", () => {
    const data = wall({ collectLinkLabel: "Share yours" }, [
      testimonial({
        origin: "import",
        source: "x",
        sourceUrl: "https://x.com/s/1",
        video: {
          url: "https://kw.example/api/public/media/t1/video",
          mimeType: "video/webm",
          durationSeconds: 20,
        },
      }),
    ]);
    data.collectUrl = "https://kw.example/c/acme";
    renderWall(host, data);
    expect($(".kw-meta a")!.textContent).toBe("via X");
    const video = $("video") as HTMLVideoElement;
    expect(video.getAttribute("preload")).toBe("metadata");
    expect(video.hasAttribute("playsinline")).toBe(true);
    expect(video.querySelector("source")!.getAttribute("src")).toBe(
      "https://kw.example/api/public/media/t1/video",
    );
    expect($(".kw-collect")!.textContent).toBe("Share yours");
    expect($(".kw-brand")!.getAttribute("href")).toContain("github.com/patchyard/kindwall");
  });

  it("truncates long testimonials behind Read more", () => {
    const long = "word ".repeat(80).trim();
    renderWall(host, wall({ truncateChars: 40 }, [testimonial({ body: long })]));
    const p = $(".kw-body")!;
    expect(p.textContent!.length).toBeLessThan(45);
    const more = $(".kw-more") as HTMLButtonElement;
    more.click();
    expect(p.textContent).toBe(long);
    expect(more.getAttribute("aria-expanded")).toBe("true");
  });

  it("supports every layout", () => {
    const items = [
      testimonial({ id: "a" }),
      testimonial({ id: "b", authorName: "Fox" }),
      testimonial({ id: "c" }),
    ];
    for (const layout of ["grid", "masonry", "list"] as const) {
      renderWall(host, wall({ layout, columns: 2 }, items));
      expect($(".kw-items")!.getAttribute("data-layout")).toBe(layout);
      expect($(".kw-items")!.getAttribute("data-columns")).toBe(layout === "list" ? "1" : "2");
    }
    renderWall(host, wall({ layout: "carousel" }, items));
    expect($$(".kw-track .kw-card")).toHaveLength(3);
    expect($$(".kw-arrow")).toHaveLength(2);
    renderWall(host, wall({ layout: "spotlight" }, items));
    const cards = $$(".kw-spotlight .kw-card") as HTMLElement[];
    expect(cards.filter((c) => !c.hidden)).toHaveLength(1);
    ($$(".kw-dot")[1] as HTMLButtonElement).click();
    expect(cards[1]!.hidden).toBe(false);
    expect(cards[0]!.hidden).toBe(true);
  });

  it("renders nothing for an empty wall, but explains it in preview", () => {
    renderWall(host, wall({}, []));
    expect($(".kw-card")).toBeNull();
    expect($(".kw-empty")).toBeNull();
    renderWall(host, wall({}, []), { preview: true });
    expect($(".kw-empty")!.textContent).toMatch(/No approved testimonials/);
  });

  it("re-renders cleanly and announces each render", () => {
    const events: number[] = [];
    host.addEventListener("kindwall:rendered", (e) =>
      events.push((e as CustomEvent<{ count: number }>).detail.count),
    );
    renderWall(host, wall());
    renderWall(host, wall({ heading: "Loved by teams" }));
    expect($$(".kw-root")).toHaveLength(1);
    expect($(".kw-heading")!.textContent).toBe("Loved by teams");
    expect(events).toEqual([1, 1]);
  });

  it("lets the preview decide what an auto theme looks like", () => {
    renderWall(host, wall({ theme: "auto" }), { autoTheme: "light" });
    expect($(".kw-root")!.getAttribute("data-theme")).toBe("light");
    renderWall(host, wall({ theme: "dark" }), { autoTheme: "light" });
    expect($(".kw-root")!.getAttribute("data-theme")).toBe("dark");
  });

  it("picks readable text on the accent colour", () => {
    expect(onAccent("#e0533d")).toBe("#ffffff");
    expect(onAccent("#ffe066")).toBe("#111111");
    expect(onAccent("nonsense")).toBe("#ffffff");
  });
});

describe("mountAll", () => {
  it("fetches each wall from its server once and renders it", async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init?: RequestInit) =>
        new Response(JSON.stringify(wall()), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    host.dataset.kindwall = "home";
    const other = document.createElement("div");
    other.dataset.kindwall = "bad slug!";
    document.body.append(other);
    const rendered = new Promise((resolve) =>
      host.addEventListener("kindwall:rendered", resolve, { once: true }),
    );
    mountAll("https://kw.example/");
    mountAll("https://kw.example/");
    await rendered;
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://kw.example/api/public/walls/home",
      expect.objectContaining({ credentials: "omit" }),
    );
    expect(host.shadowRoot!.querySelectorAll(".kw-card")).toHaveLength(1);
  });
});
