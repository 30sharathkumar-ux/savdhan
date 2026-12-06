import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Savdhan — Scam Call Shield",
    short_name: "Savdhan",
    description:
      "AI can clone a voice. It can't clone a secret. Pause, verify family callers, and stop scam calls before losing money.",
    start_url: "/",
    display: "standalone",
    background_color: "#080808",
    theme_color: "#080808",
  };
}
