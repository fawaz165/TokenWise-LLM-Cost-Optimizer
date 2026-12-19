import { NextResponse } from "next/server";

/**
 * Intentionally disabled in Day 3 Milestone 1 until Milestone 4 durable
 * per-IP rate limiting and hard $5/day atomic budget reservation are active.
 * Never invokes Gemini or leaks environment configuration.
 */
export async function POST() {
  return NextResponse.json(
    {
      ok: false,
      error: {
        code: "SERVICE_DISABLED",
        message:
          "AI extraction is not enabled yet. Use the manual workload calculator while security controls are completed.",
        status: 503,
      },
    },
    { status: 503 },
  );
}
