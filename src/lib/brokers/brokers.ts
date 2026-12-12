/**
 * The exchanges a user can connect, with what the Brokers page tells them about each. Shared by
 * the page (client) and the server; nothing secret here. See docs/plans/brokers-journal.md.
 */

export const BROKER_IDS = ["delta", "shark", "coindcx"] as const;
export type BrokerId = (typeof BROKER_IDS)[number];
export type BrokerIps = { direct: string | null } & Record<BrokerId, string | null>;
export const MAX_BROKER_PROXY_URL = 2048;

export interface BrokerInfo {
  id: BrokerId;
  name: string;
  /** What the app reads from it. */
  markets: string;
  /** Where the user creates an API key. */
  keyPage: string;
  /** How to make a key the app can use, in order. */
  steps: string[];
  /** Whether the exchange may require the server's IP on the key. */
  ipWhitelist: "required" | "optional" | "unknown";
}

export const BROKERS: Record<BrokerId, BrokerInfo> = {
  delta: {
    id: "delta",
    name: "Delta Exchange India",
    markets: "Futures and options",
    keyPage: "https://www.delta.exchange/app/account/manageapikeys",
    steps: [
      "On Delta Exchange India, open Account → API Keys and create a new key.",
      "Tick Read Data only. Leave Trading unticked.",
      "If Delta asks for whitelisted IPs, use the outgoing IP shown below.",
      "Copy the API key and secret. The secret is shown only once.",
    ],
    ipWhitelist: "required",
  },
  shark: {
    id: "shark",
    name: "Shark Exchange",
    markets: "Perpetual futures (INR and USDT)",
    keyPage: "https://sharkexchange.in/user/api-management",
    steps: [
      "On the Shark Exchange website (not the app), open API Management and create a key.",
      "Turn off trading and withdrawal permissions if Shark offers them.",
      "If Shark requires whitelisted IPs, add the outgoing IP shown below.",
      "Copy the API key and secret. The secret is shown only once.",
    ],
    ipWhitelist: "optional",
  },
  coindcx: {
    id: "coindcx",
    name: "CoinDCX",
    markets: "Spot, and futures margined in INR or USDT",
    keyPage: "https://coindcx.com",
    steps: [
      "On CoinDCX, open the API dashboard and create a key with a label.",
      "Bind it to this server's IP (shown below) if you want it locked to the server.",
      "Confirm with the email and SMS codes, then copy the key and secret.",
    ],
    ipWhitelist: "optional",
  },
};

export function isBrokerId(value: unknown): value is BrokerId {
  return typeof value === "string" && (BROKER_IDS as readonly string[]).includes(value);
}

export type ConnectionStatus = "active" | "needs_attention" | "paused" | "disabled_by_admin";

export const STATUS_LABELS: Record<ConnectionStatus, string> = {
  active: "Active",
  needs_attention: "Needs attention",
  paused: "Paused",
  disabled_by_admin: "Disabled by admin",
};

/** Most connections one user may have. */
export const MAX_CONNECTIONS = 10;
