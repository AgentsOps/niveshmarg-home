import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Pool } from "pg";
import { SCREENSHOT_BYTES, SCREENSHOT_LIMIT, type ScreenshotType } from "@/lib/journal/annotations";
import { withTransaction, type Db } from "@/server/auth/store";

export class AttachmentError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function uploadsDir() {
  return resolve(/* turbopackIgnore: true */ process.env.UPLOADS_DIR?.trim() || "./data/uploads");
}

function pathFor(storedName: string) {
  return resolve(uploadsDir(), storedName);
}

export function screenshotType(bytes: Buffer): ScreenshotType | null {
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  if (
    bytes.length >= 16 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP" &&
    ["VP8 ", "VP8L", "VP8X"].includes(bytes.toString("ascii", 12, 16))
  )
    return "image/webp";
  return null;
}

export async function readScreenshot(request: Request): Promise<Buffer> {
  if (Number(request.headers.get("content-length")) > SCREENSHOT_BYTES)
    throw new AttachmentError(413, "Screenshots can be at most 5 MB.");
  if (!request.body) throw new AttachmentError(400, "Choose a screenshot to upload.");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > SCREENSHOT_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new AttachmentError(413, "Screenshots can be at most 5 MB.");
      }
      chunks.push(next.value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, size);
}

export interface Attachment {
  id: string;
  name: string;
  mime: ScreenshotType;
  bytes: number;
}

const COLUMNS = "id, file_name AS name, mime_type AS mime, bytes";

export async function listAttachments(db: Db, userId: number, tradeId: string): Promise<Attachment[]> {
  const { rows } = await db.query<Attachment>(
    `SELECT ${COLUMNS} FROM journal_attachments WHERE trade_id = $1 AND user_id = $2 ORDER BY id`,
    [tradeId, userId],
  );
  return rows;
}

export async function addAttachment(
  pool: Pool,
  userId: number,
  tradeId: string,
  filename: string,
  bytes: Buffer,
): Promise<Attachment> {
  if (bytes.length > SCREENSHOT_BYTES) throw new AttachmentError(413, "Screenshots can be at most 5 MB.");
  const mime = screenshotType(bytes);
  if (!mime) throw new AttachmentError(415, "Choose a PNG, JPEG or WebP screenshot.");
  const name =
    filename
      .split(/[\\/]/)
      .at(-1)
      ?.replace(/[\u0000-\u001f\u007f]/g, "")
      .trim()
      .slice(0, 180) || "Screenshot";
  const storedName = randomUUID();
  let attemptedWrite = false;
  try {
    return await withTransaction(pool, async (db) => {
      const trade = await db.query("SELECT id FROM journal_trades WHERE id = $1 AND user_id = $2 FOR UPDATE", [
        tradeId,
        userId,
      ]);
      if (!trade.rowCount) throw new AttachmentError(404, "Trade not found.");
      if ((await listAttachments(db, userId, tradeId)).length >= SCREENSHOT_LIMIT) {
        throw new AttachmentError(409, "This trade already has six screenshots.");
      }
      const {
        rows: [attachment],
      } = await db.query<Attachment>(
        `INSERT INTO journal_attachments (trade_id, user_id, file_name, mime_type, bytes, stored_name)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${COLUMNS}`,
        [tradeId, userId, name, mime, bytes.length, storedName],
      );
      await mkdir(uploadsDir(), { recursive: true });
      attemptedWrite = true;
      await writeFile(pathFor(storedName), bytes, { flag: "wx", mode: 0o600 });
      return attachment;
    });
  } catch (error) {
    if (attemptedWrite && (error as NodeJS.ErrnoException).code !== "EEXIST") {
      // If the final database response was lost, check whether the transaction committed.
      await pool
        .query("SELECT 1 FROM journal_attachments WHERE stored_name = $1", [storedName])
        .then(async (result) => {
          if (!result.rowCount) await rm(pathFor(storedName), { force: true });
        })
        .catch(() => undefined);
    }
    throw error;
  }
}

export async function openAttachment(db: Db, userId: number, id: string) {
  const {
    rows: [file],
  } = await db.query<{ mime: ScreenshotType; storedName: string }>(
    `SELECT mime_type AS mime, stored_name AS "storedName" FROM journal_attachments WHERE id = $1 AND user_id = $2`,
    [id, userId],
  );
  if (!file) return null;
  try {
    return { mime: file.mime, bytes: await readFile(/* turbopackIgnore: true */ pathFor(file.storedName)) };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function removeAttachment(db: Db, userId: number, id: string) {
  const { rowCount } = await db.query("DELETE FROM journal_attachments WHERE id = $1 AND user_id = $2", [id, userId]);
  return rowCount === 1;
}

/** Retry physical deletions after the database commit, including cascaded trade deletions. */
export async function cleanupAttachments(pool: Pool) {
  try {
    // Unlinking the same UUID in concurrent workers is harmless. A failed unlink leaves the task queued.
    const { rows } = await pool.query<{ stored_name: string }>("SELECT stored_name FROM journal_attachment_cleanup");
    for (const { stored_name: name } of rows) {
      try {
        await rm(pathFor(name), { force: true });
        await pool.query("DELETE FROM journal_attachment_cleanup WHERE stored_name = $1", [name]);
      } catch (error) {
        console.warn("[journal] screenshot removal will retry:", (error as Error).message);
      }
    }
  } catch (error) {
    console.warn("[journal] screenshot cleanup unavailable:", (error as Error).message);
  }
}
