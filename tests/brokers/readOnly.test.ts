/**
 * The exchange clients can only read: no code under src/server/brokers may mention an exchange's
 * order-placing, cancelling, withdrawal or transfer endpoints, and the clients only GET, except
 * CoinDCX, whose reads are POSTs to its documented history endpoints.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DIR = join(process.cwd(), "src/server/brokers");
const files = readdirSync(DIR).filter((f) => f.endsWith(".ts"));
const source = (f: string) => readFileSync(join(DIR, f), "utf8");

/** Write endpoints of the three exchanges (from their API docs), and generic words for moving money. */
const FORBIDDEN = [
  /\/v2\/orders(?!\/history)/, // Delta: place, edit, cancel orders (history is allowed)
  /\/v2\/positions\/(change_margin|close_all|auto_topup)/,
  /\/v2\/wallets?\/(withdraw|transfer|sub_account)/,
  /place-order|delete-order|modify-order|cancel-order/i, // Shark
  /\/orders\/(create|cancel|edit)/, // CoinDCX spot
  /\/futures\/orders\/(create|cancel|edit)|exit_position|add_margin|remove_margin|cancel_all/, // CoinDCX futures
  /withdraw/i,
  /\btransfer\b/i,
];

describe("broker clients are read-only", () => {
  it("found the client files", () => {
    expect(files).toEqual(expect.arrayContaining(["delta.ts", "shark.ts", "coindcx.ts", "http.ts"]));
  });

  it.each(files)("%s mentions no write endpoint", (file) => {
    const text = source(file);
    for (const pattern of FORBIDDEN) expect(text, `${file} matches ${pattern}`).not.toMatch(pattern);
  });

  it("uses only GET, plus POST for CoinDCX's history reads", () => {
    for (const file of files) {
      const methods = [...source(file).matchAll(/method:\s*"([A-Z]+)"/g)].map((m) => m[1]);
      const allowed = file === "coindcx.ts" ? ["GET", "POST"] : ["GET"];
      for (const m of methods) expect(allowed, `${file} uses ${m}`).toContain(m);
    }
    // every CoinDCX endpoint named anywhere in its client is a read
    const paths = [...source("coindcx.ts").matchAll(/"(\/exchange\/[^"]+)"/g)].map((m) => m[1]);
    expect(paths.length).toBeGreaterThan(3);
    for (const path of paths) expect(path).toMatch(/\/trade_history$|\/futures\/trades$|\/transactions$|\/futures\/positions$|\/futures\/orders$|\/balances$|\/markets_details$/);
    // and every Delta and Shark endpoint
    const reads = [...source("delta.ts").matchAll(/"(\/v2\/[^"]+)"/g), ...source("shark.ts").matchAll(/"(\/v1\/[^"]+)"/g)].map((m) => m[1]);
    for (const path of reads) expect(path).toMatch(/^\/v2\/(fills|orders\/history|products\/?)$|^\/v1\/(user-data\/trade-history|order\/order-history|wallet\/futures-wallet\/details)$/);
  });
});
