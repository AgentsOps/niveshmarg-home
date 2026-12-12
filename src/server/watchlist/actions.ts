"use server";
/** Server Actions for the signed-in user's watchlist. */
import { refresh } from "next/cache";
import { authDb, requireUser } from "@/server/auth/dal";
import { normalizeWatchSymbol, unwatch, watch } from "./store";

export interface WatchResult {
  error?: string;
}

export async function watchAction(pairs: string[]): Promise<WatchResult> {
  const user = await requireUser();
  const db = await authDb();
  if (!db) return { error: "This server has no database configured." };
  if (!Array.isArray(pairs) || !pairs.length || !pairs.every((p) => typeof p === "string" && normalizeWatchSymbol(p))) {
    return { error: "Unknown market." };
  }
  await watch(db, user.id, pairs);
  refresh();
  return {};
}

export async function unwatchAction(pair: string): Promise<WatchResult> {
  const user = await requireUser();
  const db = await authDb();
  if (!db) return { error: "This server has no database configured." };
  if (typeof pair !== "string" || !normalizeWatchSymbol(pair)) return { error: "Unknown market." };
  await unwatch(db, user.id, pair);
  refresh();
  return {};
}
