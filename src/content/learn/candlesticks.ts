import { DOUBLES } from "@/content/learn/candles/doubles";
import { MORE_DOUBLES } from "@/content/learn/candles/doubles-more";
import { MULTI } from "@/content/learn/candles/multi";
import { SINGLES } from "@/content/learn/candles/singles";
import { MORE_SINGLES } from "@/content/learn/candles/singles-more";
import { TRIPLES } from "@/content/learn/candles/triples";
import { MORE_TRIPLES } from "@/content/learn/candles/triples-more";
import type { Pattern } from "@/content/learn/types";

/** All candlestick patterns, ordered by how many candles form them. */
export const CANDLESTICKS: Pattern[] = [
  ...SINGLES,
  ...MORE_SINGLES,
  ...DOUBLES,
  ...MORE_DOUBLES,
  ...TRIPLES,
  ...MORE_TRIPLES,
  ...MULTI,
];
