import { handleLeadCaptureRequest } from "@/lib/security/lead-store";

export async function POST(request: Request) {
  return handleLeadCaptureRequest(request);
}
