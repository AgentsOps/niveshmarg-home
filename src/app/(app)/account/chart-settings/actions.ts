"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { defaultChoices, normalizeStudyChoices } from "@/gochart/features/studyChoices";
import { authDb, requireUser } from "@/server/auth/dal";
import { saveStudyDefaults } from "@/server/chartSettings";

export async function saveChartSettings(form: FormData) {
  const user = await requireUser();
  const db = await authDb();
  if (!db) throw new Error("No database configured.");

  const defaults = defaultChoices();
  const reset = form.get("operation") === "reset";
  const values = reset ? defaults : Object.fromEntries(
    Object.entries(defaults).map(([key, value]) => {
      if (typeof value === "boolean") return [key, form.has(key)];
      if (typeof value === "object") {
        return [key, Object.fromEntries(Object.keys(value).map((part) => [part, form.has(`${key}.${part}`)]))];
      }
      const field = form.get(key);
      if (typeof field !== "string" || !field.trim()) return [key, value];
      return [key, Number(field) / (key === "patternOpacity" ? 100 : 1)];
    }),
  );

  await saveStudyDefaults(db, user.id, normalizeStudyChoices(values));
  revalidatePath("/account/chart-settings");
  revalidatePath("/go/chart/[symbol]", "page");
  redirect(reset ? "/account/chart-settings?saved=reset" : "/account/chart-settings?saved=1");
}
