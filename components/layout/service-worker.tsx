"use client";

import { useEffect } from "react";

/**
 * Registers public/sw.js in production builds, which makes the app installable and shows
 * an offline page without a connection. Skipped in development so cached build files
 * never get in the way of hot reload.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // Not fatal: the app works the same, only without install/offline support.
    });
  }, []);
  return null;
}
