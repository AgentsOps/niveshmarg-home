/** The exchange clients by id. */
import type { BrokerId } from "@/lib/brokers/brokers";
import type { BrokerAdapter } from "./adapter";
import { coindcx } from "./coindcx";
import { delta } from "./delta";
import { shark } from "./shark";

export const ADAPTERS: Record<BrokerId, BrokerAdapter> = { delta, shark, coindcx };
