import type { Pool } from "pg";
import { ANNOTATION_LIMITS } from "@/lib/journal/annotations";
import type { TradeValues } from "@/lib/journal/trades";
import { parseDecimal } from "@/lib/portfolio/decimal";
import { withTransaction } from "@/server/auth/store";
import { divDec, mulDec, subDec } from "@/server/brokers/numbers";

export function parseAnnotations(form: FormData) {
  const get = (name: string) =>
    String(form.get(name) ?? "")
      .replaceAll("\0", "")
      .trim();
  const notes = get("notes");
  const setup = get("setup");
  const tags = [
    ...new Set(
      get("tags")
        .split(",")
        .map((tag) => tag.trim().normalize("NFC").toLowerCase())
        .filter(Boolean),
    ),
  ];
  const mistakes = [
    ...new Set(
      form
        .getAll("mistakes")
        .map((value) => String(value).trim())
        .filter(Boolean),
    ),
  ];
  if (notes.length > ANNOTATION_LIMITS.notes) return { error: "Keep notes to 5,000 characters." } as const;
  if (setup.length > ANNOTATION_LIMITS.setup) return { error: "Keep the setup name to 80 characters." } as const;
  if (tags.length > ANNOTATION_LIMITS.tags || tags.some((tag) => tag.length > ANNOTATION_LIMITS.tag)) {
    return { error: "Use up to 12 tags with at most 40 characters each." } as const;
  }
  if (mistakes.length > 20 || mistakes.some((item) => item.length > 80 || item.includes("\0"))) {
    return { error: "The mistakes checklist contains an invalid entry." } as const;
  }
  const rating = get("rating");
  if (rating && !/^[1-5]$/.test(rating)) return { error: "Choose a rating from 1 to 5." } as const;
  const stop = get("plannedStop");
  const target = get("plannedTarget");
  const plannedStop = parseDecimal(stop);
  const plannedTarget = parseDecimal(target);
  if (
    stop.length > ANNOTATION_LIMITS.prices ||
    target.length > ANNOTATION_LIMITS.prices ||
    (stop && (!plannedStop || plannedStop === "0")) ||
    (target && (!plannedTarget || plannedTarget === "0"))
  ) {
    return { error: "Enter positive prices for the planned stop and target, or leave either blank." } as const;
  }
  return {
    values: {
      notes: notes || null,
      setup: setup || null,
      tags,
      mistakes,
      rating: rating ? Number(rating) : null,
      plannedStop,
      plannedTarget,
    },
  } as const;
}

export async function updateAnnotations(
  pool: Pool,
  userId: number,
  id: string,
  values: NonNullable<ReturnType<typeof parseAnnotations>["values"]>,
): Promise<boolean> {
  return withTransaction(pool, async (db) => {
    const { rowCount } = await db.query(
      `UPDATE journal_trades SET notes = $3, setup = $4, rating = $5, mistakes = $6, planned_stop = $7, planned_target = $8
       WHERE id = $1 AND user_id = $2`,
      [
        id,
        userId,
        values.notes,
        values.setup,
        values.rating,
        values.mistakes,
        values.plannedStop,
        values.plannedTarget,
      ],
    );
    if (!rowCount) return false;
    await db.query("DELETE FROM journal_trade_tags WHERE trade_id = $1", [id]);
    if (values.tags.length) {
      const tags = [...values.tags].sort();
      await db.query(
        `INSERT INTO journal_tags (user_id, name)
         SELECT $1, name FROM unnest($2::text[]) AS name ON CONFLICT (user_id, name) DO NOTHING`,
        [userId, tags],
      );
      await db.query(
        `INSERT INTO journal_trade_tags (trade_id, tag_id)
         SELECT $1, id FROM journal_tags WHERE user_id = $2 AND name = ANY($3::text[])`,
        [id, userId, tags],
      );
    }
    return true;
  });
}

export function tradeRisk(
  trade: TradeValues & { plannedStop: string | null; plannedTarget: string | null; quote: string | null },
) {
  const empty = { planned: null, realized: null };
  if (
    !trade.entryAvg ||
    !trade.plannedStop ||
    !trade.currency ||
    (trade.quote && trade.currency !== trade.quote.toUpperCase())
  )
    return empty;
  const long = trade.direction === "long";
  const risk = long ? subDec(trade.entryAvg, trade.plannedStop) : subDec(trade.plannedStop, trade.entryAvg);
  if (Number(risk) <= 0) return empty;
  const reward = trade.plannedTarget
    ? long
      ? subDec(trade.plannedTarget, trade.entryAvg)
      : subDec(trade.entryAvg, trade.plannedTarget)
    : null;
  const planned = reward !== null && Number(reward) > 0 ? divDec(reward, risk) : null;
  const realized =
    trade.netPnl !== null && Number(trade.closedQuantity) > 0
      ? divDec(trade.netPnl, mulDec(risk, trade.closedQuantity))
      : null;
  return { planned, realized };
}
