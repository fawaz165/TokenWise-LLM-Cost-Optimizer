import { handleSaveReportRequest } from "@/lib/security/report-store";

export async function POST(request: Request) {
  return handleSaveReportRequest(request);
}
