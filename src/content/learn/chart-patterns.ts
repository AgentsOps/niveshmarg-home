import { ADVANCED } from "@/content/learn/chart/advanced";
import { CONTINUATION } from "@/content/learn/chart/continuation";
import { NEUTRAL } from "@/content/learn/chart/neutral";
import { REVERSAL } from "@/content/learn/chart/reversal";
import type { Pattern } from "@/content/learn/types";

/** All chart patterns: the classic reversals, continuations and neutral shapes, then the less common ones. */
export const CHART_PATTERNS: Pattern[] = [...REVERSAL, ...CONTINUATION, ...NEUTRAL, ...ADVANCED];
