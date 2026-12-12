/**
 * What every exchange client provides. Clients only READ: there is deliberately no way here to
 * trade or move funds (tests/brokers/readOnly.test.ts checks).
 */
import type { BrokerId } from "@/lib/brokers/brokers";
import type { Credentials } from "./crypto";
import { allowedBase, type FetchLike, type Env } from "./http";

export interface AdapterContext {
  fetchImpl?: FetchLike;
  /** Optional owner-supplied proxy, decrypted with the broker key. */
  proxyUrl?: string;
  /** The clock, in ms; requests are signed with it. */
  now?: () => number;
  env?: Env;
}

export type Market = "spot" | "perpetual" | "future" | "option";

/** One execution, the same shape for every exchange (docs/plans/brokers-journal.md, section 4). */
export interface Fill {
  /** Unique per connection and stable across re-reads, so a window read twice adds nothing. */
  externalId: string;
  orderId: string | null;
  symbol: string;
  base: string | null;
  quote: string | null;
  /** The asset margin and P&L are in. */
  settle: string | null;
  market: Market;
  side: "buy" | "sell";
  /** Decimal strings. Quantity is in base units (coins), always positive. */
  quantity: string;
  price: string;
  /** Negative for a rebate. */
  fee: string;
  feeAsset: string | null;
  realizedPnl: string | null;
  liquidity: "maker" | "taker" | null;
  kind: "trade" | "liquidation" | "adl" | "settlement";
  executedAt: Date;
  raw: unknown;
}

export interface Order {
  externalId: string;
  symbol: string;
  side: "buy" | "sell" | null;
  type: string | null;
  status: string | null;
  quantity: string | null;
  filled: string | null;
  avgPrice: string | null;
  limitPrice: string | null;
  stopPrice: string | null;
  takeProfitPrice: string | null;
  createdAt: Date | null;
  updatedAt: Date | null;
  raw: unknown;
}

/** Where the next sync resumes, per feed; opaque to everything but its adapter. */
export type SyncState = Record<string, unknown>;

export interface SyncContext extends AdapterContext {
  /** Where a connection's first sync starts (ms). */
  backfillFrom: number;
  /** Waits between requests; replaced in tests. */
  sleep?: (ms: number) => Promise<void>;
  /** The most requests one sync makes; what's left is read by the next sync. */
  maxRequests?: number;
}

/** A page of results and the state to resume from once it is saved. */
export interface SyncBatch {
  fills: Fill[];
  orders: Order[];
  state: SyncState;
}

export interface BrokerAdapter {
  id: BrokerId;
  /** The exchange's API address (an override from the environment, for testnets or a local fake). */
  baseUrl(env?: Env): string;
  /**
   * One authenticated read to verify the exchange credentials before saving.
   * Throws a BrokerError saying what is wrong.
   */
  verify(creds: Credentials, ctx?: AdapterContext): Promise<void>;
  /**
   * Reads new fills and orders since `state`, a page at a time. Throws a BrokerError when the
   * exchange refuses, or BudgetSpent when it has made `maxRequests` (batches already yielded stand).
   */
  sync(creds: Credentials, state: SyncState, ctx: SyncContext): AsyncGenerator<SyncBatch>;
}

/** The base URL from `envName` when set and allowed, else the exchange's own. */
export function baseFrom(env: Env, envName: string, fallback: string): string {
  const override = env[envName]?.trim();
  return override && allowedBase(override) ? override.replace(/\/$/, "") : fallback;
}

/** A sync stopped at its request budget; it isn't an error, and the next sync carries on. */
export class BudgetSpent extends Error {
  constructor() {
    super("Request budget for this sync spent.");
    this.name = "BudgetSpent";
  }
}

export const DEFAULT_MAX_REQUESTS = 200;

/**
 * Spaces an adapter's requests at least `gapMs` apart and counts them against the sync's budget.
 * Call before each request.
 */
export function pacer(ctx: SyncContext, gapMs: number): () => Promise<void> {
  const now = ctx.now ?? Date.now;
  const sleep = ctx.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const max = ctx.maxRequests ?? DEFAULT_MAX_REQUESTS;
  let made = 0;
  let last = -Infinity;
  return async () => {
    if (made >= max) throw new BudgetSpent();
    const wait = last + gapMs - now();
    if (wait > 0) await sleep(wait);
    made++;
    last = now();
  };
}
