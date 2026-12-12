/** The watchlist and the signal digests against Postgres (TEST_DATABASE_URL, in schema dashboard_test). */
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createUser, type User } from "@/server/auth/store";
import { migrate } from "@/server/db/migrate";
import { markSignalsSeen, signalFeed, signalsToday } from "@/server/signals/digest";
import { listWatchlist, unwatch, watch } from "@/server/watchlist/store";

const url = process.env.TEST_DATABASE_URL;
const HASH = "scrypt$10$8$1$c2FsdHNhbHRzYWx0c2FsdA$" + "A".repeat(86);
const HOUR = 3_600_000;

describe.skipIf(!url)("dashboard data (Postgres)", () => {
  const admin = new Pool({ connectionString: url });
  const pool = new Pool({ connectionString: url, options: "-c search_path=dashboard_test" });
  let ana: User, ben: User;

  let n = 0;
  /** A recorded signal, first seen at `seen` (ms). */
  const signal = (seen: number, extra: { status?: string; closed?: number; setup?: string; source?: string; id?: string } = {}) =>
    pool.query(
      `INSERT INTO gochart_signals (signal_key, canonical_id, timeframe, source, setup_key, setup_label, direction, signal_time, status, first_seen_at, closed_at, payload)
       VALUES ($1, $2, '15m', $3, $4, $5, 'LONG', $6, $7, $6, $8, '{}')`,
      [`k${n++}`, extra.id ?? "BINANCE:BTCUSDT", extra.source ?? "SMC", extra.setup ?? "ob", (extra.setup ?? "ob").toUpperCase(), new Date(seen), extra.status ?? "ACTIVE", extra.closed ? new Date(extra.closed) : null],
    );

  beforeAll(async () => {
    await admin.query("DROP SCHEMA IF EXISTS dashboard_test CASCADE");
    await admin.query("CREATE SCHEMA dashboard_test");
    await migrate(pool);
    const make = (email: string) => createUser(pool, { email, name: email, role: "trader", passwordHash: HASH, mustChangePassword: false, createdBy: null });
    ana = await make("ana@desk.io");
    ben = await make("ben@desk.io");
  });
  afterAll(async () => {
    await pool.end();
    await admin.query("DROP SCHEMA IF EXISTS dashboard_test CASCADE");
    await admin.end();
  });

  describe("watchlist", () => {
    it("keeps the coins in the order added, once each, and only known ones", async () => {
      await watch(pool, ana.id, ["SOLUSDT", "BTCUSDT", "nope", "solusdt"]);
      await watch(pool, ana.id, ["ETHUSDT", "BTCUSDT"]);
      expect(await listWatchlist(pool, ana.id)).toEqual(["SOLUSDT", "BTCUSDT", "ETHUSDT"]);
    });

    it("removes a coin, and is each user's own", async () => {
      await watch(pool, ben.id, ["XRPUSDT"]);
      await unwatch(pool, ana.id, "BTCUSDT");
      await unwatch(pool, ana.id, "XRPUSDT"); // not ana's: nothing happens to ben's
      expect(await listWatchlist(pool, ana.id)).toEqual(["SOLUSDT", "ETHUSDT"]);
      expect(await listWatchlist(pool, ben.id)).toEqual(["XRPUSDT"]);
    });

    it("goes with the user", async () => {
      const temp = await createUser(pool, { email: "tmp@desk.io", name: "tmp", role: "trader", passwordHash: HASH, mustChangePassword: false, createdBy: null });
      await watch(pool, temp.id, ["BTCUSDT"]);
      await pool.query("DELETE FROM users WHERE id = $1", [temp.id]);
      expect((await pool.query("SELECT count(*)::int AS n FROM watchlist WHERE user_id = $1", [temp.id])).rows[0].n).toBe(0);
    });
  });

  describe("signals", () => {
    // 11 Dec 2026 12:00 UTC = 17:30 IST; the IST day began 10 Dec 18:30 UTC
    const NOW = Date.UTC(2026, 11, 11, 12);
    const MIDNIGHT = Date.UTC(2026, 11, 10, 18, 30);

    beforeAll(async () => {
      await pool.query("DELETE FROM gochart_signals");
      await signal(MIDNIGHT - HOUR); // yesterday in India
      await signal(MIDNIGHT + HOUR);
      await signal(MIDNIGHT + 2 * HOUR, { status: "TARGET_HIT", closed: NOW - HOUR, setup: "fvg" });
      // a week of finished signals: fvg 3 of 4, ob 2 of 3
      for (const [setup, status] of [
        ["fvg", "TARGET_HIT"],
        ["fvg", "TARGET_HIT"],
        ["fvg", "STOPPED"],
        ["ob", "TARGET_HIT"],
        ["ob", "TARGET_HIT"],
        ["ob", "STOPPED"],
      ]) {
        await signal(NOW - 3 * 24 * HOUR, { setup, status, closed: NOW - 2 * 24 * HOUR });
      }
      // finished eight days ago: not this week
      await signal(NOW - 9 * 24 * HOUR, { setup: "old", status: "TARGET_HIT", closed: NOW - 8 * 24 * HOUR });
      await signal(NOW - 9 * 24 * HOUR, { setup: "old", status: "TARGET_HIT", closed: NOW - 8 * 24 * HOUR });
      await signal(NOW - 9 * 24 * HOUR, { setup: "old", status: "TARGET_HIT", closed: NOW - 8 * 24 * HOUR });
    });

    it("counts today's signals from midnight IST and finds the week's best setup", async () => {
      const today = await signalsToday(pool, NOW);
      expect(today.today).toBe(2);
      expect(today.open).toBe(1);
      expect(today.best).toMatchObject({ setupKey: "fvg", label: "FVG", hits: 3, stops: 1, winRate: 75 });
    });

    it("counts what the user hasn't seen, and forgets it once seen", async () => {
      // never looked: everything recorded after the account was made
      await pool.query("UPDATE users SET created_at = $2 WHERE id = $1", [ana.id, new Date(MIDNIGHT)]);
      const before = await signalFeed(pool, ana.id, 3);
      expect(before.unseen).toBe(2);
      expect(before.latest.map((s) => s.unseen)).toEqual([true, true, false]);
      expect(before.latest[0]).toMatchObject({ canonicalId: "BINANCE:BTCUSDT", timeframe: "15m", direction: "LONG", setup: "FVG" });

      await markSignalsSeen(pool, ana.id);
      const after = await signalFeed(pool, ana.id, 3);
      expect(after.unseen).toBe(0);
      expect(after.latest.every((s) => !s.unseen)).toBe(true);
    });
  });
});
