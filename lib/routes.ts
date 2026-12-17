/** Pages reachable without a session. */
export const PUBLIC_PATHS = ["/login"] as const;

export const HOME_PATH = "/dashboard";
export const LOGIN_PATH = "/login";

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * The `next` redirect target after login. Only same-site paths are allowed, so a
 * crafted link can't send the user to another site (open redirect).
 */
export function safeNextPath(value: unknown): string {
  if (typeof value !== "string") return HOME_PATH;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return HOME_PATH;
  if (isPublicPath(value.split("?")[0])) return HOME_PATH;
  return value;
}
