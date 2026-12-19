import type { NextConfig } from "next";

// Product photos come from the public Supabase Storage bucket. Without the URL (e.g. the
// CI build) no remote image is allowed.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
    // Uploads are at most 4 MB (see lib/files.ts); leave room for the other form fields.
    serverActions: { bodySizeLimit: "5mb" },
  },
  images: {
    remotePatterns: supabaseUrl
      ? [new URL(`${supabaseUrl}/storage/v1/object/public/product-photos/**`)]
      : [],
  },
  cacheComponents: true,
  async headers() {
    return [
      {
        // The service worker must never be served stale, or a fix would never reach
        // installed apps.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  // Keep the dev-only Next.js button off the sidebar.
  devIndicators: { position: "bottom-right" },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
