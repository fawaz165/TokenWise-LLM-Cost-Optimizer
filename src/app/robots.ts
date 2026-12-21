import type { MetadataRoute } from "next";

/**
 * Serves `/robots.txt` allowing public landing and calculator routes while
 * disallowing `/api/`. Shared `/r/[slug]` routes are intentionally not disallowed
 * here so crawlers can fetch them and honor their `noindex, nofollow` metadata.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/calculator"],
      disallow: ["/api/"],
    },
  };
}
