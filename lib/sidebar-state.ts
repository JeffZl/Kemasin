/**
 * The desktop sidebar's collapsed state lives in `data-sidebar` on <html>, so CSS
 * (the `collapsed:` variant in globals.css) can style it without React state.
 * It is restored from localStorage by an inline script before first paint.
 */
export const SIDEBAR_STORAGE_KEY = "sjp:sidebar";

export const SIDEBAR_INIT_SCRIPT = `try{if(localStorage.getItem("${SIDEBAR_STORAGE_KEY}")==="collapsed")document.documentElement.dataset.sidebar="collapsed"}catch(e){}`;

export function toggleSidebarCollapsed(): void {
  const root = document.documentElement;
  const collapse = root.dataset.sidebar !== "collapsed";
  if (collapse) root.dataset.sidebar = "collapsed";
  else delete root.dataset.sidebar;
  try {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, collapse ? "collapsed" : "expanded");
  } catch {
    // Storage can be unavailable (private mode); the toggle still works for this visit.
  }
}
