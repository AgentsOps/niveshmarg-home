import { journalId } from "@/lib/journal/filters";
import { authDb, requireApiUser } from "@/server/auth/dal";
import { cleanupAttachments, openAttachment, removeAttachment } from "@/server/journal/attachments";
import { attachmentFailure, sameOrigin } from "@/server/journal/attachmentHttp";

function missing() {
  return Response.json(
    { error: "Screenshot not found." },
    { status: 404, headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function GET(_request: Request, { params }: RouteContext<"/api/journal/attachments/[id]">) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  const { id } = await params;
  if (!journalId(id)) return missing();
  const db = await authDb();
  if (!db) return Response.json({ error: "Journal unavailable." }, { status: 503 });
  try {
    const screenshot = await openAttachment(db, user.id, id);
    if (!screenshot) return missing();
    return new Response(new Uint8Array(screenshot.bytes), {
      headers: {
        "Content-Type": screenshot.mime,
        "Content-Length": String(screenshot.bytes.length),
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    });
  } catch (error) {
    return attachmentFailure(error);
  }
}

export async function DELETE(request: Request, { params }: RouteContext<"/api/journal/attachments/[id]">) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  if (!sameOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  const { id } = await params;
  if (!journalId(id)) return missing();
  const db = await authDb();
  if (!db) return Response.json({ error: "Journal unavailable." }, { status: 503 });
  try {
    if (!(await removeAttachment(db, user.id, id))) return missing();
    await cleanupAttachments(db);
    return new Response(null, { status: 204 });
  } catch (error) {
    return attachmentFailure(error);
  }
}
