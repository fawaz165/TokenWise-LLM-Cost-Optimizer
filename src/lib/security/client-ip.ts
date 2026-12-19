import { createHmac } from "node:crypto";

export interface TrustedClientIdentity {
  readonly rawIp: string;
  readonly source: "vercel" | "cloudflare" | "unknown_shared_bucket";
}

function isPlausibleIp(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 45) return false;
  // IPv4 or IPv6 characters only
  return /^[0-9a-fA-F.:]+$/.test(trimmed);
}

/**
 * Extracts a client IP strictly from deployment-platform-verified headers.
 * Intentionally ignores arbitrary client-supplied `x-forwarded-for` chains
 * unless written by a trusted platform header (`x-vercel-forwarded-for` or
 * `cf-connecting-ip`). Missing or untrusted metadata falls back to a shared
 * conservative bucket so attackers cannot bypass limits by omitting headers.
 */
export function extractTrustedClientIp(
  headers: Headers,
): TrustedClientIdentity {
  const vercelIp = headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercelIp && isPlausibleIp(vercelIp)) {
    return { rawIp: vercelIp, source: "vercel" };
  }

  const cfIp = headers.get("cf-connecting-ip")?.trim();
  if (cfIp && isPlausibleIp(cfIp)) {
    return { rawIp: cfIp, source: "cloudflare" };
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
