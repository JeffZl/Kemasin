/**
 * Light/dark theme. The resolved theme lives in `data-theme` on <html> (read by the
 * `dark:` variant and the variables in globals.css); the user's choice lives in
 * `data-theme-pref` and localStorage. An inline script applies both before paint.
 */
export const THEME_PREFERENCES = ["light", "dark", "system"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];
export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "sjp:theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

export function parseThemePreference(value: unknown): ThemePreference {
  return value === "light" || value === "dark" ? value : "system";
}

export function resolveTheme(preference: ThemePreference, systemPrefersDark: boolean): Theme {
  if (preference === "system") return systemPrefersDark ? "dark" : "light";
  return preference;
}

export const THEME_INIT_SCRIPT = `try{var p=localStorage.getItem("${THEME_STORAGE_KEY}");if(p!=="light"&&p!=="dark")p="system";var d=p==="dark"||(p==="system"&&matchMedia("${DARK_QUERY}").matches);var r=document.documentElement;r.dataset.theme=d?"dark":"light";r.dataset.themePref=p}catch(e){}`;

function applyTheme(preference: ThemePreference): void {
  const root = document.documentElement;
  root.dataset.themePref = preference;
  root.dataset.theme = resolveTheme(preference, window.matchMedia(DARK_QUERY).matches);
}

// --- Store for useSyncExternalStore -------------------------------------

const listeners = new Set<() => void>();

export function getThemePreference(): ThemePreference {
  return parseThemePreference(document.documentElement.dataset.themePref);
}

export function setThemePreference(preference: ThemePreference): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Storage can be unavailable (private mode); the choice still applies for this visit.
  }
  applyTheme(preference);
  listeners.forEach((l) => l());
}

/** Subscribes to preference changes, and follows the OS theme while on "system". */
export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  const media = window.matchMedia(DARK_QUERY);
  const onSystemChange = () => {
    if (getThemePreference() === "system") applyTheme("system");
  };
  media.addEventListener("change", onSystemChange);
  return () => {
    listeners.delete(listener);
    media.removeEventListener("change", onSystemChange);
  };
}
