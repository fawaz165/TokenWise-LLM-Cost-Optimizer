import { IntakeError } from "@/lib/ai/errors";

/**
 * Streams and parses a JSON request body while enforcing a hard byte ceiling
 * during read time. Never trusts `Content-Length` alone and never buffers
 * unbounded payloads into memory.
 */
export async function readBoundedJsonBody(
  request: Request,
  maxBytes: number,
): Promise<unknown> {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      throw new IntakeError(
        "INPUT_TOO_LARGE",
        "Request body exceeds the allowed size limit.",
        413,
      );
    }
  }

  if (!request.body) {
    throw new IntakeError("INVALID_INPUT", "Request body is required.", 400);
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => {});
          throw new IntakeError(
            "INPUT_TOO_LARGE",
            "Request body exceeds the allowed size limit.",
            413,
          );
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const text = new TextDecoder("utf-8", { fatal: false }).decode(combined);
  if (!text.trim()) {
    throw new IntakeError("INVALID_INPUT", "Request body cannot be empty.", 400);
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new IntakeError("INVALID_INPUT", "Request body must be valid JSON.", 400);
  }
}
