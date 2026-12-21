import { describe, expect, it } from "vitest";
import robots from "@/app/robots";

describe("TokenWise test runner foundation", () => {
  it("runs Vitest with TypeScript support", () => {
    const appName: string = "TokenWise";
    expect(appName).toBe("TokenWise");
  });

  it("configures valid robots.txt policies allowing public routes, blocking /api/, and leaving /r/ crawlable for noindex", () => {
    const config = robots();
    expect(config.rules).toEqual({
      userAgent: "*",
      allow: ["/", "/calculator"],
      disallow: ["/api/"],
    });
  });
});
