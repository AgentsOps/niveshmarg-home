import { DOUBLES } from "@/content/learn/candles/doubles";
import { SINGLES } from "@/content/learn/candles/singles";
import { TRIPLES } from "@/content/learn/candles/triples";
import type { Pattern } from "@/content/learn/types";

/** All candlestick patterns, ordered by how many candles form them. */
export const CANDLESTICKS: Pattern[] = [...SINGLES, ...DOUBLES, ...TRIPLES];
