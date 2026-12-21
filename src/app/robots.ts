import type { MetadataRoute } from "next";

/**
 * Serves `/robots.txt` allowing public landing and calculator routes while
 * keeping API handlers and user-generated shared report URLs out of crawl results.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/calculator"],
      disallow: ["/api/", "/r/"],
    },
  };
}
