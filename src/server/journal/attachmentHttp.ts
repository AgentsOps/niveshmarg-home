import { AttachmentError } from "./attachments";

/** A browser upload or delete must originate on the same application host. */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin || request.headers.get("sec-fetch-site") === "cross-site") return false;
  try {
    const value = new URL(origin);
    return (
      /^(https?:)$/.test(value.protocol) && value.host === (request.headers.get("host") ?? new URL(request.url).host)
    );
  } catch {
    return false;
  }
}

export function attachmentFailure(error: unknown) {
  if (error instanceof AttachmentError) return Response.json({ error: error.message }, { status: error.status });
  console.error("[journal] attachment request failed:", error);
  return Response.json({ error: "Screenshot storage is temporarily unavailable." }, { status: 500 });
}
