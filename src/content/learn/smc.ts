import { LIQUIDITY } from "@/content/learn/smc/liquidity";
import { STRUCTURE } from "@/content/learn/smc/structure";
import { ZONES } from "@/content/learn/smc/zones";
import type { Pattern } from "@/content/learn/types";

/** All Smart Money Concepts: structure first, then zones, then liquidity. */
export const SMC: Pattern[] = [...STRUCTURE, ...ZONES, ...LIQUIDITY];
