import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BETWEEN US",
    short_name: "Between Us",
    description: "Our little corner of the internet.",
    start_url: "/",
    display: "standalone",
    background_color: "#fbe4e8",
    theme_color: "#fbe4e8",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
