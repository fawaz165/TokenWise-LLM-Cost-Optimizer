import { handleSendReportEmailRequest } from "@/lib/email/resend-client";

export async function POST(request: Request) {
  return handleSendReportEmailRequest(request);
}
