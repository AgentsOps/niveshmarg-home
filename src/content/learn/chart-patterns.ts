import { CONTINUATION } from "@/content/learn/chart/continuation";
import { NEUTRAL } from "@/content/learn/chart/neutral";
import { REVERSAL } from "@/content/learn/chart/reversal";
import type { Pattern } from "@/content/learn/types";

/** All chart patterns: reversals first, then continuations, then neutral. */
export const CHART_PATTERNS: Pattern[] = [...REVERSAL, ...CONTINUATION, ...NEUTRAL];
