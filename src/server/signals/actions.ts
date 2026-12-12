"use server";
/** The bell: opening its list marks every signal so far as seen for the signed-in user. */
import { refresh } from "next/cache";
import { authDb, requireUser } from "@/server/auth/dal";
import { markSignalsSeen } from "./digest";

export async function markSignalsSeenAction(): Promise<void> {
  const user = await requireUser();
  const db = await authDb();
  if (!db) return;
  await markSignalsSeen(db, user.id);
  refresh();
}
