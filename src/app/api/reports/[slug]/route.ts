import { handleGetPublicReportRequest } from "@/lib/security/report-store";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  return handleGetPublicReportRequest(slug);
}
