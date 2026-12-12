/**
 * What every exchange client provides. Clients only READ: there is deliberately no way here to
 * trade or move funds (tests/brokers/readOnly.test.ts checks).
 */
import type { BrokerId } from "@/lib/brokers/brokers";
import type { Credentials } from "./crypto";
import { allowedBase, type FetchLike, type Env } from "./http";

export interface AdapterContext {
  fetchImpl?: FetchLike;
  /** The clock, in ms; requests are signed with it. */
  now?: () => number;
  env?: Env;
}

export interface BrokerAdapter {
  id: BrokerId;
  /** The exchange's API address (an override from the environment, for testnets or a local fake). */
  baseUrl(env?: Env): string;
  /**
   * One cheap authenticated read of the same history the sync will fetch, so a key that saves is a
   * key that can sync. Throws a BrokerError saying what is wrong.
   */
  verify(creds: Credentials, ctx?: AdapterContext): Promise<void>;
}

/** The base URL from `envName` when set and allowed, else the exchange's own. */
export function baseFrom(env: Env, envName: string, fallback: string): string {
  const override = env[envName]?.trim();
  return override && allowedBase(override) ? override.replace(/\/$/, "") : fallback;
}
