import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { normalizeStudyChoices, type StudyChoices, type StudyDefaults } from "@/gochart/features/studyChoices";

type Db = Pick<Pool, "query">;

export async function loadStudyDefaults(db: Db, userId: number): Promise<StudyDefaults | undefined> {
  const { rows: [row] } = await db.query<{ choices: unknown; revision: string }>(
    "SELECT choices, revision FROM chart_study_settings WHERE user_id = $1",
    [userId],
  );
  return row && { choices: normalizeStudyChoices(row.choices), revision: row.revision };
}

export async function saveStudyDefaults(db: Db, userId: number, choices: StudyChoices): Promise<void> {
  await db.query(
    `INSERT INTO chart_study_settings (user_id, choices, revision) VALUES ($1, $2, $3)
     ON CONFLICT (user_id) DO UPDATE SET choices = EXCLUDED.choices, revision = EXCLUDED.revision`,
    [userId, JSON.stringify(choices), randomUUID()],
  );
}
