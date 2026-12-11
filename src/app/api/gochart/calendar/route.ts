/**
 * GET /api/gochart/calendar
 * This week's economic calendar (src/server/market/calendar.ts): every event with its currency,
 * time, impact, forecast and previous value. Kept an hour on the server.
 */
import { NextResponse } from "next/server";
import { calendarPayload } from "@/server/market/calendar";
import { errorResponse } from "@/server/market/routeErrors";
import { requireApiUser } from "@/server/auth/dal";

export async function GET() {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  try {
    return NextResponse.json(await calendarPayload(), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err, "Economic calendar");
  }
}
