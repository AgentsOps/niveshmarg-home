import { mkdtemp, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { SCREENSHOT_BYTES } from "@/lib/journal/annotations";
import { parseJournalFilters } from "@/lib/journal/filters";
import type { TradeValues } from "@/lib/journal/trades";
import { createUser } from "@/server/auth/store";
import { migrate } from "@/server/db/migrate";
import { parseAnnotations, tradeRisk, updateAnnotations } from "@/server/journal/annotations";
import {
  addAttachment,
  cleanupAttachments,
  listAttachments,
  openAttachment,
  readScreenshot,
  removeAttachment,
  screenshotType,
} from "@/server/journal/attachments";
import { deleteManualTrade } from "@/server/journal/manual";
import { findJournalTrade, listJournal } from "@/server/journal/store";

function annotations(fields: Record<string, string>) {
  const input = new FormData();
  for (const [key, value] of Object.entries(fields)) input.set(key, value);
  return parseAnnotations(input);
}

it("validates review fields and trims duplicate tags", () => {
  expect(annotations({ tags: "  Breakout, breakOut, Trend   ", rating: "5", plannedStop: "0.95" })).toMatchObject({
    values: { tags: ["breakout", "trend"], rating: 5, plannedStop: "0.95" },
  });
  const invalid: Record<string, string>[] = [
    { rating: "6" },
    { plannedStop: "0" },
    { plannedTarget: "-2" },
    { notes: "x".repeat(5001) },
  ];
  for (const fields of invalid) {
    expect(annotations(fields).error).toBeTruthy();
  }
});

it("calculates planned and realised R using a direction-aware stop and closed quantity", () => {
  const values = {
    direction: "long",
    entryAvg: "100",
    plannedStop: "95",
    plannedTarget: "115",
    currency: "USDT",
    quote: "USDT",
    closedQuantity: "2",
    netPnl: "28.5",
  } as TradeValues & { plannedStop: string; plannedTarget: string; quote: string };
  expect(tradeRisk(values)).toEqual({ planned: "3", realized: "2.85" });
  expect(tradeRisk({ ...values, direction: "short", plannedStop: "105", plannedTarget: "90", netPnl: "-10" })).toEqual({
    planned: "2",
    realized: "-1",
  });
  expect(tradeRisk({ ...values, plannedStop: "105" })).toEqual({ planned: null, realized: null });
  expect(tradeRisk({ ...values, currency: "BTC" })).toEqual({ planned: null, realized: null });
});

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jS8sAAAAASUVORK5CYII=",
  "base64",
);

it("identifies image types by signature and refuses oversized streamed bodies", async () => {
  expect(screenshotType(PNG)).toBe("image/png");
  expect(screenshotType(Buffer.from([255, 216, 255]))).toBe("image/jpeg");
  expect(screenshotType(Buffer.from("RIFF\0\0\0\0WEBPVP8L"))).toBe("image/webp");
  expect(screenshotType(Buffer.from("<svg></svg>"))).toBeNull();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(SCREENSHOT_BYTES + 1));
      controller.close();
    },
  });
  const request = new Request("http://localhost/upload", { method: "POST", body, duplex: "half" } as RequestInit);
  await expect(readScreenshot(request)).rejects.toMatchObject({ status: 413 });
});

const url = process.env.TEST_DATABASE_URL;
const schema = "journal_annotations_test";
describe.skipIf(!url)("journal reviews and attachments (Postgres)", () => {
  const admin = new Pool({ connectionString: url });
  const db = new Pool({ connectionString: url, options: `-c search_path=${schema}` });
  let uploads = "";
  let owner = 0;
  let other = 0;

  beforeAll(async () => {
    uploads = await mkdtemp(join(tmpdir(), "journal-uploads-test-"));
    vi.stubEnv("UPLOADS_DIR", uploads);
    await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await admin.query(`CREATE SCHEMA ${schema}`);
    await migrate(db);
    const create = (email: string) =>
      createUser(db, {
        email,
        name: email,
        role: "trader",
        passwordHash: "unused",
        mustChangePassword: false,
        createdBy: null,
      });
    owner = (await create("owner@example.test")).id;
    other = (await create("other@example.test")).id;
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    if (uploads) await rm(uploads, { recursive: true, force: true });
    await db.end();
    await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await admin.end();
  });

  async function createTrade() {
    const {
      rows: [trade],
    } = await db.query<{ id: string }>(
      `INSERT INTO journal_trades (user_id, source, symbol, direction, quantity, closed_quantity, open_quantity)
       VALUES ($1, 'manual', 'BTCUSDT', 'long', 1, 0, 1) RETURNING id`,
      [owner],
    );
    return trade.id;
  }

  it("saves and clears annotations and makes tags visible to the owner's journal filters", async () => {
    const id = await createTrade();
    const form = new FormData();
    form.set("notes", "A planned entry.");
    form.set("setup", "Range breakout");
    form.set("tags", "afternoon, breakout");
    form.append("mistakes", "Oversized position");
    form.set("rating", "4");
    form.set("plannedStop", "95");
    form.set("plannedTarget", "120");
    const values = parseAnnotations(form).values!;
    expect(await updateAnnotations(db, other, id, values)).toBe(false);
    expect(await updateAnnotations(db, owner, id, values)).toBe(true);
    expect(await findJournalTrade(db, owner, id)).toMatchObject({ ...values, tags: ["afternoon", "breakout"] });
    expect(await listJournal(db, owner, parseJournalFilters({ setup: "range", tag: "breakout" }))).toMatchObject([
      { id },
    ]);
    expect(await listJournal(db, other, parseJournalFilters({ tag: "breakout" }))).toHaveLength(0);
    expect(await updateAnnotations(db, owner, id, annotations({}).values!)).toBe(true);
    expect(await findJournalTrade(db, owner, id)).toMatchObject({
      notes: null,
      tags: [],
      rating: null,
      mistakes: [],
      plannedStop: null,
    });
  });

  it("enforces ownership and six concurrent uploads, and deletes files with the attachment or trade", async () => {
    const id = await createTrade();
    await expect(addAttachment(db, other, id, "other.png", PNG)).rejects.toMatchObject({ status: 404 });
    await expect(addAttachment(db, owner, id, "fake.png", Buffer.from("<svg/>"))).rejects.toMatchObject({
      status: 415,
    });
    const requests = await Promise.allSettled(
      Array.from({ length: 7 }, () => addAttachment(db, owner, id, "../chart.txt", PNG)),
    );
    expect(requests.filter((result) => result.status === "fulfilled")).toHaveLength(6);
    expect(requests.find((result) => result.status === "rejected")).toMatchObject({ reason: { status: 409 } });
    const files = await listAttachments(db, owner, id);
    expect(files[0]).toMatchObject({ name: "chart.txt", mime: "image/png", bytes: PNG.length });
    expect(await readdir(uploads)).toHaveLength(6);
    expect(await listAttachments(db, other, id)).toEqual([]);
    expect(await openAttachment(db, other, files[0].id)).toBeNull();
    expect(await openAttachment(db, owner, files[0].id)).toEqual({ mime: "image/png", bytes: PNG });
    expect(await removeAttachment(db, other, files[0].id)).toBe(false);
    expect(await removeAttachment(db, owner, files[0].id)).toBe(true);
    await cleanupAttachments(db);
    expect(await readdir(uploads)).toHaveLength(5);
    expect(await deleteManualTrade(db, owner, id)).toBe(true);
    await cleanupAttachments(db);
    expect(await readdir(uploads)).toEqual([]);
  });
});
