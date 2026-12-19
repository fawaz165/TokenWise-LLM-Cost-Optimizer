import { handleSecureIntakeRequest } from "@/lib/security/intake-guard";

/**
 * Secured Day 3 Milestone 4 endpoint.
 * Remains intentionally disabled (`HTTP 503 SERVICE_DISABLED`) unless
 * `INTAKE_ENABLED=true` AND valid Supabase + Gemini credentials are configured.
 */
export async function POST(request: Request) {
  return handleSecureIntakeRequest(request);
}
