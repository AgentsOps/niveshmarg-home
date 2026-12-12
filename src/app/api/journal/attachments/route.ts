import { type NextRequest } from "next/server";
import { journalId } from "@/lib/journal/filters";
import { authDb, requireApiUser } from "@/server/auth/dal";
import { addAttachment, readScreenshot } from "@/server/journal/attachments";
import { attachmentFailure, sameOrigin } from "@/server/journal/attachmentHttp";

export async function POST(request: NextRequest) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  if (!sameOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  const tradeId = request.nextUrl.searchParams.get("tradeId");
  if (!journalId(tradeId)) return Response.json({ error: "Trade not found." }, { status: 404 });
  const db = await authDb();
  if (!db) return Response.json({ error: "Journal unavailable." }, { status: 503 });
  let filename: string;
  try {
    filename = decodeURIComponent(request.headers.get("x-file-name") ?? "");
  } catch {
    return Response.json({ error: "Invalid screenshot name." }, { status: 400 });
  }
  try {
    const attachment = await addAttachment(db, user.id, tradeId, filename, await readScreenshot(request));
    return Response.json(attachment, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return attachmentFailure(error);
  }
}
