import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ATECH SEO Tools",
    short_name: "SEO Tools",
    description: "Free website audit and SEO tools. No sign-up, no ads.",
    start_url: "/",
    display: "standalone",
    background_color: "#05060f",
    theme_color: "#05060f",
    icons: [
      { src: "/icon.svg", type: "image/svg+xml", sizes: "any" },
      { src: "/apple-icon.png", type: "image/png", sizes: "180x180" },
      { src: "/brand/seotools-512.png", type: "image/png", sizes: "512x512" },
    ],
  };
}
