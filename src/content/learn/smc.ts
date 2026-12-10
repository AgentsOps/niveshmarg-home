import { ICT } from "@/content/learn/smc/ict";
import { LIQUIDITY } from "@/content/learn/smc/liquidity";
import { STRUCTURE } from "@/content/learn/smc/structure";
import { ZONES } from "@/content/learn/smc/zones";
import type { Pattern } from "@/content/learn/types";

/** All Smart Money Concepts: structure, zones and liquidity, then the ICT additions (the category page regroups them by kind). */
export const SMC: Pattern[] = [...STRUCTURE, ...ZONES, ...LIQUIDITY, ...ICT];
