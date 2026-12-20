import { ImageResponse } from "next/og";
import { loadSecurityConfig } from "@/lib/security/config";
import { createSupabaseReportStore } from "@/lib/security/report-store";
import { ShareSlugSchema } from "@/lib/validation/report";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "TokenWise LLM Cost Optimization Report";

function fmtUsd(value: number): string {
  return `$${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default async function OpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let title = "TokenWise — LLM Cost Optimization Report";
  let savingsLine = "Deterministic multi-provider API savings analysis";
  let metaLine = "TokenWise by Meterline";

  const parsedSlug = ShareSlugSchema.safeParse(slug);
  if (parsedSlug.success) {
    try {
      const cfg = loadSecurityConfig();
      const store = createSupabaseReportStore(cfg);
      const report = await store.getPublicReport(parsedSlug.data);
      if (report) {
        title = report.title.slice(0, 70);
        savingsLine = `Est. ${fmtUsd(report.snapshot.annualSavingsUsd)}/yr saved (${report.snapshot.savingsPercentage.toFixed(1)}%)`;
        metaLine = `${report.workloadCount} workload(s) • No personal data included`;
      }
    } catch {
      // Safe fallback preview without exposing errors
    }
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#0f172a",
          color: "#ffffff",
          padding: "64px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", fontSize: 28, color: "#5eead4", fontWeight: 700 }}>
          TokenWise by Meterline
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 54, fontWeight: 700, lineHeight: 1.15 }}>
            {title}
          </div>
          <div style={{ fontSize: 38, color: "#2dd4bf", fontWeight: 600 }}>
            {savingsLine}
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 24, color: "#94a3b8" }}>
          {metaLine}
        </div>
      </div>
    ),
    { ...size },
  );
}
