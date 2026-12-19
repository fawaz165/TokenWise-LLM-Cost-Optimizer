import { createHmac } from "node:crypto";
import { isIP } from "node:net";

export interface TrustedClientIdentity {
  readonly rawIp: string;
  readonly source: "vercel" | "cloudflare" | "unknown_shared_bucket";
}

export interface ExtractClientIpOptions {
  /**
   * Must remain `false` on Vercel unless a verified Cloudflare proxy sits in
   * front of the origin and strips untrusted client `cf-connecting-ip` headers.
   */
  readonly trustCloudflareHeaders?: boolean;
}

function isValidIpAddress(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 45) return false;
  return isIP(trimmed) !== 0;
}

/**
 * Extracts a client IP strictly from deployment-platform-verified headers.
 * - On Vercel: trusts `x-vercel-forwarded-for` (validated with `node:net isIP`).
 * - Ignores arbitrary client-supplied `x-forwarded-for` chains.
 * - Ignores `cf-connecting-ip` unless `trustCloudflareHeaders: true` is explicitly configured.
 * - Missing or malformed metadata falls back to a shared conservative bucket so
 *   attackers cannot bypass per-IP limits by omitting or spoofing headers.
 */
export function extractTrustedClientIp(
  headers: Headers,
  options: ExtractClientIpOptions = {},
): TrustedClientIdentity {
  const vercelIp = headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercelIp && isValidIpAddress(vercelIp)) {
    return { rawIp: vercelIp, source: "vercel" };
  }

  if (options.trustCloudflareHeaders) {
    const cfIp = headers.get("cf-connecting-ip")?.trim();
    if (cfIp && isValidIpAddress(cfIp)) {
      return { rawIp: cfIp, source: "cloudflare" };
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
