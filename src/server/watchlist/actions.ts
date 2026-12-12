"use server";
/** Server Actions for the signed-in user's watchlist. */
import { refresh } from "next/cache";
import { coinByPair } from "@/lib/crypto/coins";
import { authDb, requireUser } from "@/server/auth/dal";
import { unwatch, watch } from "./store";

export interface WatchResult {
  error?: string;
}

export async function watchAction(pairs: string[]): Promise<WatchResult> {
  const user = await requireUser();
  const db = await authDb();
  if (!db) return { error: "This server has no database configured." };
  if (!Array.isArray(pairs) || !pairs.every((p) => typeof p === "string" && coinByPair(p))) return { error: "Unknown coin." };
  await watch(db, user.id, pairs);
  refresh();
  return {};
}

export async function unwatchAction(pair: string): Promise<WatchResult> {
  const user = await requireUser();
  const db = await authDb();
  if (!db) return { error: "This server has no database configured." };
  if (typeof pair !== "string" || !coinByPair(pair)) return { error: "Unknown coin." };
  await unwatch(db, user.id, pair);
  refresh();
  return {};
}
