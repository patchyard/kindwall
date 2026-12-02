import { useEffect, useSyncExternalStore } from "react";

export type ThemeChoice = "system" | "light" | "dark";

const KEY = "kindwall.theme";
const listeners = new Set<() => void>();

function read(): ThemeChoice {
  try {
    const value = window.localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

/** Applies the stored choice to <html>. "system" leaves it to prefers-color-scheme. */
export function applyTheme(choice: ThemeChoice = read()): void {
  const root = document.documentElement;
  if (choice === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", choice);
}

export function setTheme(choice: ThemeChoice): void {
  try {
    if (choice === "system") window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, choice);
  } catch {
    /* private mode: the choice lasts for this page only */
  }
  applyTheme(choice);
  listeners.forEach((fn) => fn());
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useThemeChoice(): ThemeChoice {
  return useSyncExternalStore(subscribe, read, () => "system");
}

const DARK_QUERY = "(prefers-color-scheme: dark)";

function subscribeSystem(fn: () => void) {
  const media = window.matchMedia?.(DARK_QUERY);
  media?.addEventListener("change", fn);
  return () => media?.removeEventListener("change", fn);
}

/** The visitor's operating-system setting, live. */
export function useSystemScheme(): "light" | "dark" {
  return useSyncExternalStore(
    subscribeSystem,
    () => (window.matchMedia?.(DARK_QUERY).matches ? "dark" : "light"),
    () => "light",
  );
}

/** Public pages (collection and wall pages) ignore the dashboard's stored choice. */
export function useFollowSystemTheme(): void {
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.getAttribute("data-theme");
    root.removeAttribute("data-theme");
    return () => {
      if (previous) root.setAttribute("data-theme", previous);
    };
  }, []);
}
