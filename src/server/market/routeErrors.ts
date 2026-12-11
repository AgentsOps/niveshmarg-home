import { NextResponse } from "next/server";
import { SourceUnavailable } from "./candles";

/** A route's failure as { error } with the source's status (502 / 503), else 500. */
export function errorResponse(err: unknown, what: string): NextResponse {
  const status = err instanceof SourceUnavailable ? err.status : 500;
  if (!(err instanceof SourceUnavailable)) console.error(`${what} failed:`, err);
  return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status });
}
