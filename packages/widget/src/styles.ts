/**
 * The widget's stylesheet. It lives inside a shadow root, so it can't leak into the host
 * page and the page's CSS can't break it. Colours and sizes come from CSS custom properties
 * set through the CSSOM (never inline style attributes, so strict CSPs are fine).
 */
export const WIDGET_CSS = `
:host { display: block; }
*, *::before, *::after { box-sizing: border-box; }
.kw-root {
  --kw-gap: 16px;
  container-type: inline-size;
  color: var(--kw-fg);
  font-family: var(--kw-font, inherit);
  font-size: 15px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
.kw-root, .kw-root[data-theme="light"] {
  --kw-card: #ffffff;
  --kw-fg: #1d2024;
  --kw-muted: #5d636d;
  --kw-border: rgba(16, 24, 32, 0.1);
  --kw-shadow: 0 1px 2px rgba(16, 24, 32, 0.04), 0 10px 28px -16px rgba(16, 24, 32, 0.22);
  --kw-star-empty: rgba(16, 24, 32, 0.16);
}
.kw-root[data-theme="dark"] {
  --kw-card: #17191d;
  --kw-fg: #eceef1;
  --kw-muted: #a0a6b0;
  --kw-border: rgba(255, 255, 255, 0.1);
  --kw-shadow: 0 1px 2px rgba(0, 0, 0, 0.3), 0 12px 30px -16px rgba(0, 0, 0, 0.7);
  --kw-star-empty: rgba(255, 255, 255, 0.18);
}
@media (prefers-color-scheme: dark) {
  .kw-root[data-theme="auto"] {
    --kw-card: #17191d;
    --kw-fg: #eceef1;
    --kw-muted: #a0a6b0;
    --kw-border: rgba(255, 255, 255, 0.1);
    --kw-shadow: 0 1px 2px rgba(0, 0, 0, 0.3), 0 12px 30px -16px rgba(0, 0, 0, 0.7);
    --kw-star-empty: rgba(255, 255, 255, 0.18);
  }
}
.kw-root[data-font="system"] { --kw-font: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
.kw-root[data-font="serif"] { --kw-font: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif; }
.kw-root[data-font="mono"] { --kw-font: ui-monospace, "SF Mono", Menlo, Consolas, monospace; font-size: 14px; }

.kw-heading { margin: 0 0 20px; font-size: 1.6em; line-height: 1.2; font-weight: 700; text-align: center; letter-spacing: -0.01em; }

/* Layouts */
.kw-items { display: grid; gap: var(--kw-gap); grid-template-columns: repeat(3, minmax(0, 1fr)); }
.kw-items[data-columns="1"] { grid-template-columns: minmax(0, 1fr); }
.kw-items[data-columns="2"] { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.kw-items[data-columns="4"] { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.kw-items[data-layout="masonry"] { display: block; columns: 3; column-gap: var(--kw-gap); }
.kw-items[data-layout="masonry"][data-columns="1"] { columns: 1; }
.kw-items[data-layout="masonry"][data-columns="2"] { columns: 2; }
.kw-items[data-layout="masonry"][data-columns="4"] { columns: 4; }
.kw-items[data-layout="masonry"] > .kw-card { break-inside: avoid; margin-bottom: var(--kw-gap); }
.kw-items[data-layout="list"] { grid-template-columns: minmax(0, 1fr); max-width: 720px; margin-inline: auto; }
@container (max-width: 760px) {
  .kw-items[data-columns="3"], .kw-items[data-columns="4"] { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .kw-items[data-layout="masonry"][data-columns="3"], .kw-items[data-layout="masonry"][data-columns="4"] { columns: 2; }
}
@container (max-width: 480px) {
  .kw-items { grid-template-columns: minmax(0, 1fr) !important; }
  .kw-items[data-layout="masonry"] { columns: 1 !important; }
}

.kw-carousel { position: relative; }
.kw-track {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: calc((100% - 2 * var(--kw-gap)) / 3);
  gap: var(--kw-gap);
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  scroll-behavior: smooth;
  scrollbar-width: none;
  padding: 4px 2px 12px;
}
.kw-track::-webkit-scrollbar { display: none; }
.kw-track[data-columns="1"] { grid-auto-columns: 100%; }
.kw-track[data-columns="2"] { grid-auto-columns: calc((100% - var(--kw-gap)) / 2); }
.kw-track[data-columns="4"] { grid-auto-columns: calc((100% - 3 * var(--kw-gap)) / 4); }
@container (max-width: 760px) { .kw-track:not([data-columns="1"]) { grid-auto-columns: calc((100% - var(--kw-gap)) / 2); } }
@container (max-width: 480px) { .kw-track { grid-auto-columns: 88% !important; } }
.kw-track > .kw-card { scroll-snap-align: start; }

.kw-spotlight { max-width: 680px; margin-inline: auto; display: grid; }
.kw-spotlight > .kw-card { grid-area: 1 / 1; text-align: center; align-items: center; padding: 32px 28px; font-size: 1.08em; }
.kw-spotlight > .kw-card[hidden] { display: none; }
.kw-spotlight .kw-author { justify-content: center; }

.kw-nav { display: flex; justify-content: center; align-items: center; gap: 8px; margin-top: 14px; }
.kw-arrow {
  width: 36px; height: 36px; border-radius: 999px; border: 1px solid var(--kw-border);
  background: var(--kw-card); color: var(--kw-fg); cursor: pointer; font: inherit; font-size: 18px; line-height: 1;
  display: inline-grid; place-items: center;
}
.kw-arrow:hover { border-color: var(--kw-accent); }
.kw-dots { display: flex; gap: 6px; }
.kw-dot { width: 8px; height: 8px; border-radius: 999px; border: 0; padding: 0; background: var(--kw-star-empty); cursor: pointer; }
.kw-dot[aria-current="true"] { background: var(--kw-accent); width: 20px; }

/* Cards */
.kw-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 20px;
  background: var(--kw-card);
  border: 1px solid var(--kw-border);
  border-radius: var(--kw-radius, 14px);
  overflow-wrap: anywhere;
}
.kw-root[data-shadow="true"] .kw-card { box-shadow: var(--kw-shadow); }
.kw-card[data-featured="true"] { border-color: var(--kw-accent-border, var(--kw-accent)); }
.kw-mark {
  position: absolute; top: 6px; right: 16px;
  font-family: Georgia, "Times New Roman", serif; font-size: 64px; line-height: 1;
  color: var(--kw-accent); opacity: 0.16; pointer-events: none; user-select: none;
}
.kw-stars { display: inline-flex; gap: 2px; }
.kw-stars svg { width: 16px; height: 16px; }
.kw-star-on { fill: var(--kw-accent); }
.kw-star-off { fill: var(--kw-star-empty); }
.kw-body { margin: 0; white-space: pre-line; }
.kw-more { all: unset; cursor: pointer; color: var(--kw-accent); font-weight: 600; font-size: 0.9em; }
.kw-video { display: block; width: 100%; max-height: 440px; border-radius: max(4px, calc(var(--kw-radius, 14px) - 6px)); background: #000; }
.kw-author { display: flex; align-items: center; gap: 10px; margin-top: auto; text-align: left; }
.kw-avatar, .kw-initials { width: 40px; height: 40px; border-radius: 999px; flex: none; }
.kw-avatar { object-fit: cover; background: var(--kw-border); }
.kw-initials {
  display: inline-grid; place-items: center; font-weight: 700; font-size: 14px;
  background: var(--kw-accent); color: var(--kw-on-accent, #fff);
}
.kw-who { display: flex; flex-direction: column; min-width: 0; }
.kw-name { font-weight: 650; color: inherit; text-decoration: none; }
a.kw-name:hover { text-decoration: underline; }
.kw-meta { color: var(--kw-muted); font-size: 0.86em; }
.kw-meta a { color: inherit; }

.kw-footer { display: flex; justify-content: center; align-items: center; flex-wrap: wrap; gap: 16px; margin-top: 20px; }
.kw-collect {
  display: inline-block; padding: 10px 18px; border-radius: 999px; font-weight: 650; text-decoration: none;
  background: var(--kw-accent); color: var(--kw-on-accent, #fff);
}
.kw-collect:hover { filter: brightness(1.05); }
.kw-brand { color: var(--kw-muted); font-size: 0.78em; text-decoration: none; }
.kw-brand:hover { text-decoration: underline; }
.kw-empty { color: var(--kw-muted); text-align: center; padding: 28px 12px; border: 1px dashed var(--kw-border); border-radius: var(--kw-radius, 14px); }

.kw-root :focus-visible { outline: 2px solid var(--kw-accent); outline-offset: 2px; border-radius: 4px; }
@media (prefers-reduced-motion: reduce) { .kw-track { scroll-behavior: auto; } }
`;
