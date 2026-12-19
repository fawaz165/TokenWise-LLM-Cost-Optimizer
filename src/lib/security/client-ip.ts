import { createHmac } from "node:crypto";
import { isIP } from "node:net";

export interface TrustedClientIdentity {
  readonly rawIp: string;
  readonly source: "vercel" | "unknown_shared_bucket";
}

// https://vercel.com/docs/headers/request-headers#x-vercel-forwarded-for
// Only a direct Vercel deployment can vouch for this single address.
export function extractTrustedClientIp(
  headers: Headers,
  onVercel = false,
): TrustedClientIdentity {
  const ip = headers.get("x-vercel-forwarded-for")?.trim();
  if (onVercel && ip && ip.length <= 45 && !ip.includes("%")) {
    if (isIP(ip) === 4) return { rawIp: ip, source: "vercel" };
    if (isIP(ip) === 6) {
      const canonical = new URL(`http://[${ip}]/`).hostname.slice(1, -1);
      return { rawIp: canonical, source: "vercel" };
    }
  }

  return {
    rawIp: "unknown-client-ip",
    source: "unknown_shared_bucket",
  };
}

/**
 * Deterministically HMAC-SHA256 hashes a client identifier with a server-only
 * secret so raw IP addresses are never stored in PostgreSQL or logs.
 */
export function hashClientIdentifier(
  identity: TrustedClientIdentity,
  secret: string,
): string {
  return createHmac("sha256", secret)
    .update(`${identity.source}:${identity.rawIp}`)
    .digest("hex");
}
