/** Transactions against Postgres (TEST_DATABASE_URL, in schema holdings_test). */
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TradeInput } from "@/lib/portfolio/validate";
import { createUser, type User } from "@/server/auth/store";
import { migrate } from "@/server/db/migrate";
import { deleteTrade, HoldingsRuleError, listTrades, saveTrade } from "@/server/portfolio/store";

const url = process.env.TEST_DATABASE_URL;
const HASH = "scrypt$10$8$1$c2FsdHNhbHRzYWx0c2FsdA$" + "A".repeat(86);
const DAY = 86_400_000;
const T0 = Date.UTC(2026, 10, 1);

const input = (side: "buy" | "sell", quantity: string, price: string, day: number, symbol = "BTCUSDT"): TradeInput => ({
  symbol,
  side,
  quantity,
  price,
  fee: "0",
  executedAt: T0 + day * DAY,
  note: null,
});

describe.skipIf(!url)("transactions (Postgres)", () => {
  const admin = new Pool({ connectionString: url });
  const pool = new Pool({ connectionString: url, options: "-c search_path=holdings_test" });
  let ana: User, ben: User;

  beforeAll(async () => {
    await admin.query("DROP SCHEMA IF EXISTS holdings_test CASCADE");
    await admin.query("CREATE SCHEMA holdings_test");
    await migrate(pool);
    const make = (email: string) => createUser(pool, { email, name: email, role: "trader", passwordHash: HASH, mustChangePassword: false, createdBy: null });
    ana = await make("ana@desk.io");
    ben = await make("ben@desk.io");
  });
  afterAll(async () => {
    await pool.end();
    await admin.query("DROP SCHEMA IF EXISTS holdings_test CASCADE");
    await admin.end();
  });

  it("stores amounts exactly and lists newest first", async () => {
    await saveTrade(pool, ana.id, { ...input("buy", "0.123456789012345678", "97432.12", 0), fee: "1.5", note: "first" });
    await saveTrade(pool, ana.id, input("buy", "0.2", "90000", 1));
    const trades = await listTrades(pool, ana.id);
    expect(trades.map((t) => t.quantity)).toEqual(["0.2", "0.123456789012345678"]);
    expect(trades[1]).toMatchObject({ price: 97432.12, fee: 1.5, note: "first", executedAt: T0 });
  });

  it("filters by coin, side and dates", async () => {
    await saveTrade(pool, ana.id, input("buy", "3", "3000", 2, "ETHUSDT"));
    await saveTrade(pool, ana.id, input("sell", "1", "3100", 3, "ETHUSDT"));
    expect((await listTrades(pool, ana.id, { symbol: "ETHUSDT" })).length).toBe(2);
    expect((await listTrades(pool, ana.id, { side: "sell" })).map((t) => t.symbol)).toEqual(["ETHUSDT"]);
    expect((await listTrades(pool, ana.id, { from: T0 + DAY, to: T0 + 3 * DAY })).length).toBe(2);
  });

  it("refuses a sell of more than was held, naming the date", async () => {
    await expect(saveTrade(pool, ana.id, input("sell", "5", "3200", 4, "ETHUSDT"))).rejects.toThrow(/sell of 5 ETH on .* would be more than the 2 ETH held then/);
    await expect(saveTrade(pool, ana.id, input("sell", "1", "3000", 1, "ETHUSDT"))).rejects.toBeInstanceOf(HoldingsRuleError);
    expect((await listTrades(pool, ana.id, { symbol: "ETHUSDT" })).length).toBe(2);
  });

  it("refuses editing or deleting an earlier buy that a later sell needs", async () => {
    const buy = (await listTrades(pool, ana.id, { symbol: "ETHUSDT", side: "buy" }))[0];
    await expect(saveTrade(pool, ana.id, input("buy", "0.5", "3000", 2, "ETHUSDT"), buy.id)).rejects.toThrow(/held then/);
    await expect(deleteTrade(pool, ana.id, buy.id)).rejects.toThrow(/held then/);
    // a change that keeps enough held goes through
    const saved = await saveTrade(pool, ana.id, input("buy", "1", "2900", 2, "ETHUSDT"), buy.id);
    expect(saved).toMatchObject({ id: buy.id, quantity: "1", price: 2900 });
  });

  it("keeps each user to their own trades, whatever id is sent", async () => {
    const anas = await listTrades(pool, ana.id);
    expect(await listTrades(pool, ben.id)).toEqual([]);
    await expect(saveTrade(pool, ben.id, input("buy", "9", "1", 0), anas[0].id)).rejects.toThrow(/no longer exists/);
    await expect(deleteTrade(pool, ben.id, anas[0].id)).rejects.toThrow(/no longer exists/);
    expect(await listTrades(pool, ana.id)).toEqual(anas);
  });

  it("serialises one user's concurrent sells", async () => {
    await saveTrade(pool, ben.id, input("buy", "1", "100", 0, "SOLUSDT"));
    const results = await Promise.allSettled([saveTrade(pool, ben.id, input("sell", "0.6", "110", 1, "SOLUSDT")), saveTrade(pool, ben.id, input("sell", "0.6", "110", 1, "SOLUSDT"))]);
    expect(results.filter((r) => r.status === "fulfilled").length).toBe(1);
    expect(results.filter((r) => r.status === "rejected").length).toBe(1);
  });

  it("deletes a user's trades with the user", async () => {
    await pool.query("DELETE FROM users WHERE id = $1", [ben.id]);
    expect((await pool.query("SELECT count(*)::int AS n FROM transactions WHERE user_id = $1", [ben.id])).rows[0].n).toBe(0);
  });
});
