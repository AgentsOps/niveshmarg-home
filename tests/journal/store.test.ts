import { randomBytes } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseJournalFilters } from "@/lib/journal/filters";
import { createUser } from "@/server/auth/store";
import type { Fill } from "@/server/brokers/adapter";
import { createConnection, removeConnection } from "@/server/brokers/store";
import { saveFills } from "@/server/brokers/syncStore";
import { migrate, MIGRATIONS } from "@/server/db/migrate";
import { deleteManualTrade, parseManual, saveManualTrade } from "@/server/journal/manual";
import { refreshPendingJournals } from "@/server/journal/rebuild";
import { findJournalTrade, journalResults, journalSymbols, listJournal, tradeExecutions } from "@/server/journal/store";

const url = process.env.TEST_DATABASE_URL;
const schema = "journal_test";

function fill(externalId: string, side: Fill["side"], minute: number, price: string): Fill {
  return {
    externalId,
    side,
    price,
    quantity: "2",
    orderId: null,
    symbol: "BTCUSDT",
    base: "BTC",
    quote: "USDT",
    settle: "USDT",
    market: "perpetual",
    fee: "1",
    feeAsset: "USDT",
    realizedPnl: null,
    liquidity: null,
    kind: "trade",
    executedAt: new Date(Date.UTC(2026, 11, 10, 10, minute)),
    raw: {},
  };
}

describe.skipIf(!url)("journal persistence (Postgres)", () => {
  const admin = new Pool({ connectionString: url });
  const db = new Pool({ connectionString: url, options: `-c search_path=${schema}` });
  let owner = 0;
  let other = 0;

  beforeAll(async () => {
    await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await admin.query(`CREATE SCHEMA ${schema}`);
    await migrate(
      db,
      MIGRATIONS.filter((migration) => migration.id < "007_journal"),
    );
    const make = (email: string) =>
      createUser(db, {
        email,
        name: email,
        role: "trader",
        passwordHash: "unused",
        mustChangePassword: false,
        createdBy: null,
      });
    owner = (await make("owner@example.test")).id;
    other = (await make("other@example.test")).id;
    const persisted = await createConnection(
      db,
      {
        userId: other,
        broker: "shark",
        label: "Previously synced",
        creds: { apiKey: "previous-key", apiSecret: "test-secret" },
      },
      randomBytes(32),
    );
    await db.query("UPDATE broker_connections SET status = 'paused' WHERE id = $1", [persisted.id]);
    await db.query(
      `INSERT INTO broker_fills (connection_id, user_id, external_id, order_id, symbol, quote, market, side, quantity, price, executed_at)
       VALUES ($1,$2,'legacy-entry',NULL,'ETHINR','INR','perpetual','buy',1,100,'2026-12-09'),
              ($1,$2,'legacy-exit','order-2','ETHINR','INR','perpetual','sell',1,120,'2026-12-10')`,
      [persisted.id, other],
    );
    await db.query(
      `INSERT INTO broker_orders (connection_id,user_id,external_id,symbol,stop_price,take_profit_price)
       VALUES ($1,$2,'order-2','ETHINR',90,120)`,
      [persisted.id, other],
    );
    await migrate(db);
  });
  afterAll(async () => {
    await db.end();
    await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await admin.end();
  });

  it("builds a journal from Phase 2 fills for a paused connection and reads its linked order", async () => {
    const filters = parseJournalFilters({});
    expect(await listJournal(db, other, filters)).toHaveLength(0);
    await refreshPendingJournals(db, other);
    const [trade] = await listJournal(db, other, filters);
    expect(trade).toMatchObject({ status: "closed", currency: "INR", netPnl: "20" });
    expect((await tradeExecutions(db, other, trade.id)).orders).toEqual([
      expect.objectContaining({ stop: "90.000000000000000000", target: "120.000000000000000000" }),
    ]);
  });

  it("rebuilds persisted fills, keeps the original trade and annotations, and archives on removal", async () => {
    const c = await createConnection(
      db,
      { userId: owner, broker: "delta", label: "Demo", creds: { apiKey: "test-public-key", apiSecret: "test-secret" } },
      randomBytes(32),
    );
    const conn = { id: c.id, userId: owner };
    const filter = parseJournalFilters({ exchange: "delta" });
    expect(await saveFills(db, conn, [fill("b1", "buy", 1, "100")])).toBe(1);
    await refreshPendingJournals(db, other);
    expect(await listJournal(db, owner, filter)).toHaveLength(0);
    await refreshPendingJournals(db, owner);
    const [open] = await listJournal(db, owner, filter);
    expect(open.status).toBe("open");
    await db.query("UPDATE journal_trades SET notes = 'Keep my note', setup = 'Breakout' WHERE id = $1", [open.id]);

    expect(await saveFills(db, conn, [fill("b1", "buy", 1, "100"), fill("s2", "sell", 2, "120")])).toBe(1);
    await Promise.all([refreshPendingJournals(db, owner), refreshPendingJournals(db, owner)]);
    const closed = await findJournalTrade(db, owner, open.id);
    expect(closed).toMatchObject({ status: "closed", netPnl: "38", notes: "Keep my note", setup: "Breakout" });
    expect(await findJournalTrade(db, other, open.id)).toBeNull();
    expect((await tradeExecutions(db, owner, open.id)).fills).toHaveLength(2);
    expect((await tradeExecutions(db, other, open.id)).fills).toHaveLength(0);
    expect(await journalResults(db, owner, filter)).toMatchObject([{ netPnl: "38", currency: "USDT" }]);

    // A delayed earlier entry changes the first-fill key. The older record and notes stay accessible.
    await saveFills(db, conn, [fill("b0", "buy", 0, "90")]);
    await refreshPendingJournals(db, owner);
    expect(await findJournalTrade(db, owner, open.id)).toMatchObject({ status: "orphaned", notes: "Keep my note" });
    expect(await listJournal(db, owner, filter)).toHaveLength(2);
    await removeConnection(db, owner, c.id);
    expect(await findJournalTrade(db, owner, open.id)).toMatchObject({
      status: "orphaned",
      connectionId: null,
      notes: "Keep my note",
    });
    expect(await journalResults(db, owner, filter)).toHaveLength(0);
  });

  it("creates, edits and deletes only an owner's manual trade and validates dates and currency", async () => {
    const fields = {
      symbol: "ethinr",
      direction: "short",
      openedAt: "2026-12-10T09:00",
      closedAt: "2026-12-10T10:00",
      quantity: "1.5",
      entryAvg: "100",
      exitAvg: "80",
      fees: "2.5",
      currency: "INR",
    };
    expect(parseManual({ ...fields, closedAt: "2026-02-30T09:00" }).error).toBeTruthy();
    expect(parseManual({ ...fields, currency: "XYZ" }).error).toBeTruthy();
    const input = parseManual(fields).values!;
    const id = (await saveManualTrade(db, owner, input, null))!;
    expect(await findJournalTrade(db, owner, id)).toMatchObject({
      netPnl: "27.5",
      currency: "INR",
      symbol: "ETHINR",
      openedAt: new Date("2026-12-10T03:30:00Z"),
    });
    expect(await saveManualTrade(db, other, input, id)).toBeNull();
    expect(await deleteManualTrade(db, other, id)).toBe(false);
    const changed = parseManual({ ...fields, exitAvg: "120" }).values!;
    expect(await saveManualTrade(db, owner, changed, id)).toBe(id);
    expect(
      await listJournal(
        db,
        owner,
        parseJournalFilters({ exchange: "manual", symbol: "eth", day: "2026-12-10", currency: "INR" }),
      ),
    ).toMatchObject([{ id, netPnl: "-32.5" }]);
    expect(await deleteManualTrade(db, owner, id)).toBe(true);
    expect(await findJournalTrade(db, owner, id)).toBeNull();
  });

  it("lists distinct private journal symbols and filters a selected symbol exactly", async () => {
    const values = {
      direction: "long",
      openedAt: "2026-12-10T09:00",
      closedAt: "2026-12-10T10:00",
      quantity: "1",
      entryAvg: "100",
      exitAvg: "110",
      fees: "",
      currency: "USD",
    };
    for (const symbol of ["ETHUSD", "ETHUSD", "ETHUSDT"]) {
      await saveManualTrade(db, owner, parseManual({ ...values, symbol }).values!, null);
    }
    await saveManualTrade(db, other, parseManual({ ...values, symbol: "SOLUSD" }).values!, null);

    expect((await journalSymbols(db, owner)).filter((symbol) => symbol.startsWith("ETH"))).toEqual([
      "ETHUSD",
      "ETHUSDT",
    ]);
    expect(await journalSymbols(db, owner)).not.toContain("SOLUSD");
    expect(await listJournal(db, owner, parseJournalFilters({ exactSymbol: "ethusd" }))).toMatchObject([
      { symbol: "ETHUSD" },
      { symbol: "ETHUSD" },
    ]);
    expect(await listJournal(db, owner, parseJournalFilters({ symbol: "ethusd" }))).toHaveLength(3);
  });
});
