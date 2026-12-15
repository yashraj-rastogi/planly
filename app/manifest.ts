import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "planlyyy",
    short_name: "planlyyy",
    description:
      "Commit to a daily plan and let a friend see whether you kept it.",
    start_url: "/today",
    scope: "/",
    display: "standalone",
    background_color: "#f5f2ea",
    theme_color: "#0f1f1a",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
