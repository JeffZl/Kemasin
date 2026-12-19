import type { NextRequest } from "next/server";
import { HOME_PATH, LOGIN_PATH, isPublicPath } from "@/lib/routes";
import { redirectWithSession, updateSession } from "@/lib/supabase/proxy";

/**
 * Optimistic routing only: keeps the session cookie fresh and sends signed-out
 * visitors to /login. Every page and Server Action still checks the session and
 * permissions on the server (lib/auth.ts).
 */
export async function proxy(request: NextRequest) {
  const { response, userId } = await updateSession(request);
  const { pathname, search } = request.nextUrl;

  if (!userId && !isPublicPath(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = LOGIN_PATH;
    url.search = "";
    if (pathname !== "/" && pathname !== "/logout") url.searchParams.set("next", pathname + search);
    return redirectWithSession(url, response);
  }

  if (userId && pathname === LOGIN_PATH) {
    const url = request.nextUrl.clone();
    url.pathname = HOME_PATH;
    url.search = "";
    return redirectWithSession(url, response);
  }

  return response;
}

export const config = {
  // Everything except Next.js internals and static files. The PWA files must load
  // without a session: browsers fetch the manifest without cookies.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest$|sw.js$|offline.html$|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
