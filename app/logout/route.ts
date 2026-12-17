import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Signs out and returns to /login. Used when a session belongs to a deactivated or
 * deleted account (Server Components can't clear cookies; Route Handlers can).
 */
export async function GET(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();

  const url = new URL("/login", request.url);
  if (request.nextUrl.searchParams.get("reason") === "nonaktif") {
    url.searchParams.set("error", "nonaktif");
  }
  return NextResponse.redirect(url);
}
