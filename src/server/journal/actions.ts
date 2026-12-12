"use server";

import { redirect } from "next/navigation";
import { refresh, revalidatePath } from "next/cache";
import { JOURNAL_PATH, journalId } from "@/lib/journal/filters";
import { authDb, requireUser } from "@/server/auth/dal";
import { deleteManualTrade, MANUAL_FIELDS, parseManual, saveManualTrade, type ManualFields } from "./manual";
import { parseAnnotations, updateAnnotations } from "./annotations";
import { cleanupAttachments } from "./attachments";

type Result = { error?: string; fields?: ManualFields };

export async function saveManualAction(_state: Result, form: FormData): Promise<Result> {
  const user = await requireUser();
  const db = await authDb();
  if (!db) return { error: "The journal database is unavailable." };
  const id = form.get("id");
  if (id !== null && !journalId(id)) return { error: "That trade does not exist." };
  const fields = Object.fromEntries(
    MANUAL_FIELDS.map((name) => [name, String(form.get(name) ?? "").slice(0, 100)]),
  ) as ManualFields;
  const parsed = parseManual(fields);
  if (!parsed.values) return { error: parsed.error, fields };
  const saved = await saveManualTrade(db, user.id, parsed.values, id);
  if (!saved) return { error: "That manual trade was not found.", fields };
  revalidatePath(JOURNAL_PATH);
  redirect(`${JOURNAL_PATH}/${saved}`);
}

export async function deleteManualAction(_state: Result, form: FormData): Promise<Result> {
  const user = await requireUser();
  const db = await authDb();
  const id = form.get("id");
  if (!db || !journalId(id) || !(await deleteManualTrade(db, user.id, id)))
    return { error: "That manual trade was not found." };
  await cleanupAttachments(db);
  revalidatePath(JOURNAL_PATH);
  redirect(JOURNAL_PATH);
}

export async function saveAnnotationsAction(
  _state: { error?: string; saved?: boolean },
  form: FormData,
): Promise<{ error?: string; saved?: boolean }> {
  const user = await requireUser();
  const db = await authDb();
  const id = form.get("id");
  if (!db || !journalId(id)) return { error: "Trade not found." };
  const parsed = parseAnnotations(form);
  if (!parsed.values) return { error: parsed.error };
  if (!(await updateAnnotations(db, user.id, id, parsed.values))) return { error: "Trade not found." };
  refresh();
  return { saved: true };
}
