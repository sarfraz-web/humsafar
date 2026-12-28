import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "HumSafar Intercity",
    short_name: "HumSafar",
    description: "Find and share intercity rides in India.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    theme_color: "#052e16",
    background_color: "#f0fdf4",
    icons: [192, 512].map((size) => ({
      src: "/icons/route-" + size + ".png",
      sizes: size + "x" + size,
      type: "image/png",
      purpose: "any",
    })),
    shortcuts: [
      { name: "Find a ride", url: "/search" },
      { name: "My trips", url: "/dashboard/passenger" },
      { name: "Publish a ride", url: "/dashboard/driver#publish" },
    ],
  };
}
