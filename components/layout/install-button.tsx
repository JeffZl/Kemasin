"use client";

import { MonitorDown } from "lucide-react";
import { useEffect, useState } from "react";

/** Chrome/Edge's install event (not in the TypeScript DOM types yet). */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

/**
 * "Pasang aplikasi": shown only when the browser offers to install the app (Chrome, Edge,
 * Android). Safari users install through Share → Add to Home Screen instead.
 */
export function InstallButton() {
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPromptEvent);
    };
    const onInstalled = () => setPrompt(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!prompt) return null;
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm px-2"
      title="Pasang aplikasi"
      aria-label="Pasang aplikasi"
      onClick={async () => {
        await prompt.prompt();
        await prompt.userChoice;
        // The event can only be used once.
        setPrompt(null);
      }}
    >
      <MonitorDown className="size-5!" aria-hidden />
    </button>
  );
}
