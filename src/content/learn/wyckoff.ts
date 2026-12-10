import { mirrorPath, pathChart } from "@/lib/candles";
import type { Diagram, Mark, Pattern, Pt } from "@/content/learn/types";

/* The classic accumulation schematic as a key-point path; distribution is its mirror image. */
const ACC: Pt[] = [
  [0, 160],
  [5, 140],
  [7, 146],
  [10, 118],
  [14, 140],
  [19, 122],
  [23, 136],
  [27, 124],
  [31, 138],
  [35, 112],
  [38, 128],
  [40, 119],
  [44, 143],
  [47, 134],
  [50, 146],
  [53, 141],
  [60, 166],
];
const ACC_OPTS = { seed: 501, vol: 1.1 };
const DIST_OPTS = { seed: 502, vol: 1.1 };
const AXIS = 270;

/** Accumulation names and their distribution counterparts. */
const TO_DIST: Record<string, string> = {
  PS: "PSY",
  SC: "BC",
  ST: "ST",
  Spring: "UTAD",
  SOS: "SOW",
  LPS: "LPSY",
  Creek: "Ice",
  Support: "Resistance",
  JAC: "Break",
  BUC: "Back-up",
};

const rangeLines: Mark[] = [
  { t: "line", from: [16, 140], to: [42, 140], tone: "muted", dash: true, label: "Creek", labelAt: "start" },
  {
    t: "line",
    from: [12, 118],
    to: [37, 118],
    tone: "muted",
    dash: true,
    label: "Support",
    labelAt: "start",
    labelPos: "below",
  },
];

/** An accumulation chart with the range lines plus `marks`, and its distribution mirror. */
function accChart(marks: Mark[], alt: string, distAlt: string) {
  const diagram = pathChart(ACC, [...rangeLines, ...marks], alt, ACC_OPTS);
  const altDiagram = mirrorPath(diagram, ACC, AXIS, TO_DIST, distAlt, DIST_OPTS);
  return { diagram, altDiagram };
}

const accumulation = pathChart(
  ACC,
  [
    ...rangeLines,
    { t: "label", at: [5, 140], text: "PS", tone: "acc", pos: "below" },
    { t: "label", at: [10, 118], text: "SC", tone: "acc", pos: "below" },
    { t: "label", at: [14, 140], text: "AR", tone: "acc" },
    { t: "label", at: [19, 122], text: "ST", tone: "acc", pos: "below" },
    { t: "label", at: [35, 112], text: "Spring", tone: "bull", pos: "below" },
    { t: "label", at: [40, 119], text: "Test", tone: "acc", pos: "below" },
    { t: "label", at: [44, 143], text: "SOS", tone: "bull" },
    { t: "label", at: [47, 134], text: "LPS", tone: "bull", pos: "below" },
    { t: "level", y: 135, kind: "entry", from: 47 },
    { t: "level", y: 111, kind: "stop", from: 35 },
    { t: "level", y: 166, kind: "target", from: 47 },
  ],
  "After a decline, price stops at preliminary support, plunges to a selling climax, rallies, and ranges between support and the creek. A spring dips below support, then a sign of strength breaks above the creek and the last point of support starts the markup.",
  ACC_OPTS,
);

const distribution: Diagram = mirrorPath(
  accumulation,
  ACC,
  AXIS,
  TO_DIST,
  "After a rise, price meets preliminary supply, spikes to a buying climax, falls back, and ranges between resistance and the ice. An upthrust after distribution pokes above resistance, then a sign of weakness breaks below the ice and the last point of supply starts the markdown.",
  DIST_OPTS,
);

const REACC: Pt[] = [
  [0, 100],
  [8, 135],
  [10, 140],
  [13, 128],
  [17, 139],
  [21, 129],
  [25, 138],
  [29, 124],
  [32, 133],
  [34, 130],
  [38, 143],
  [40, 139],
  [48, 160],
];

const reaccumulation = pathChart(
  REACC,
  [
    { t: "zone", x1: 10, x2: 36, y1: 127.5, y2: 140.5, tone: "acc", label: "Trading range" },
    { t: "label", at: [29, 124], text: "Shakeout", tone: "bull", pos: "below" },
    { t: "label", at: [38, 143], text: "SOS", tone: "bull" },
    { t: "label", at: [40, 139], text: "LPS", tone: "bull", pos: "below" },
    { t: "level", y: 140, kind: "entry", from: 40 },
    { t: "level", y: 123, kind: "stop", from: 29 },
    { t: "level", y: 160, kind: "target", from: 40 },
  ],
  "In an uptrend, price pauses in a trading range, dips briefly below it in a shakeout, then breaks out above the range and continues higher.",
  { seed: 505, vol: 1.1 },
);

const redistribution = mirrorPath(
  reaccumulation,
  REACC,
  260,
  { Shakeout: "Upthrust", SOS: "SOW", LPS: "LPSY" },
  "In a downtrend, price pauses in a trading range, pokes briefly above it in an upthrust, then breaks down below the range and continues lower.",
  { seed: 507, vol: 1.1 },
);

/* ---------- Event charts ---------- */

const ps = accChart(
  [
    { t: "focus", from: 3, to: 7 },
    { t: "label", at: [5, 140], text: "PS", tone: "acc", pos: "below" },
  ],
  "In a falling market, the first clear pause and bounce, well before the final low: preliminary support.",
  "In a rising market, the first clear pause and dip, well before the final high: preliminary supply.",
);

const climax = accChart(
  [
    { t: "focus", from: 8, to: 12 },
    { t: "label", at: [10, 118], text: "SC", tone: "bull", pos: "below" },
  ],
  "A sharp, wide-range plunge on heavy selling that ends the decline: the selling climax.",
  "A sharp, wide-range surge on heavy buying that ends the rise: the buying climax.",
);

const ar = accChart(
  [
    { t: "focus", from: 11, to: 15 },
    { t: "label", at: [14, 140], text: "AR", tone: "acc" },
  ],
  "Right after the selling climax, a quick rally as selling dries up. Its high marks the top of the coming range.",
  "Right after the buying climax, a quick drop as buying dries up. Its low marks the bottom of the coming range.",
);

const st = accChart(
  [
    { t: "focus", from: 17, to: 28 },
    { t: "label", at: [19, 122], text: "ST", tone: "acc", pos: "below" },
    { t: "label", at: [27, 124], text: "ST", tone: "acc", pos: "below" },
  ],
  "After the automatic rally, price drifts back toward the climax low on lighter selling, testing it without a new low.",
  "After the automatic reaction, price drifts back toward the climax high on lighter buying, testing it without a new high.",
);

const spring = pathChart(
  ACC,
  [
    ...rangeLines,
    { t: "focus", from: 33, to: 41 },
    { t: "label", at: [35, 112], text: "Spring", tone: "bull", pos: "below" },
    { t: "label", at: [40, 119], text: "Test", tone: "acc", pos: "below" },
    { t: "level", y: 120, kind: "entry", from: 40 },
    { t: "level", y: 111, kind: "stop", from: 35 },
    { t: "level", y: 140, kind: "target", from: 40 },
  ],
  "Late in the range, price dips below support, fails to keep falling, and snaps back inside. A quieter test of that low follows before price rises.",
  ACC_OPTS,
);

const upthrust = mirrorPath(
  spring,
  ACC,
  AXIS,
  { ...TO_DIST, Test: "Test" },
  "Late in the range, price pokes above resistance, fails to keep rising, and drops back inside. A quieter test of that high follows before price falls.",
  DIST_OPTS,
);

const sos = accChart(
  [
    { t: "focus", from: 41, to: 45 },
    { t: "label", at: [44, 143], text: "SOS", tone: "bull" },
    { t: "level", y: 135, kind: "entry", from: 47 },
    { t: "level", y: 118, kind: "stop", from: 40 },
    { t: "level", y: 166, kind: "target", from: 47 },
  ],
  "After the spring, a strong rally on rising volume breaks above the range's resistance: the sign of strength.",
  "After the upthrust, a sharp drop on rising volume breaks below the range's support: the sign of weakness.",
);

const lps = accChart(
  [
    { t: "focus", from: 46, to: 54 },
    { t: "label", at: [47, 134], text: "LPS", tone: "bull", pos: "below" },
    { t: "level", y: 135, kind: "entry", from: 47 },
    { t: "level", y: 130.5, kind: "stop", from: 47 },
    { t: "level", y: 166, kind: "target", from: 47 },
  ],
  "After the sign of strength, shallow pullbacks on light volume hold above the old resistance: the last points of support before the markup.",
  "After the sign of weakness, weak bounces on light volume stall below the old support: the last points of supply before the markdown.",
);

const jac = accChart(
  [
    { t: "focus", from: 41, to: 48 },
    { t: "label", at: [44, 143], text: "JAC", tone: "bull" },
    { t: "label", at: [47, 134], text: "BUC", tone: "bull", pos: "below" },
    { t: "level", y: 136, kind: "entry", from: 47 },
    { t: "level", y: 130.5, kind: "stop", from: 47 },
    { t: "level", y: 166, kind: "target", from: 47 },
  ],
  "Price jumps across the creek (the range's resistance) with force, then backs up to test it from above before continuing higher.",
  "Price falls through the ice (the range's support) with force, then backs up to test it from below before continuing lower.",
);

export const WYCKOFF: Pattern[] = [
  {
    slug: "wyckoff-accumulation",
    name: "Wyckoff Accumulation",
    aka: ["Accumulation schematic"],
    category: "wyckoff",
    bias: "bullish",
    kind: "schematic",
    summary: "A trading range at the end of a decline where large players quietly buy, before the price is marked up.",
    identify: [
      "Phase A: preliminary support (PS), a selling climax (SC), an automatic rally (AR) and a secondary test (ST) stop the decline and set the range.",
      "Phase B: a long sideways stretch with repeated tests of the range.",
      "Phase C: a spring, a dip below support that quickly reverses (not always present).",
      "Phases D and E: a sign of strength (SOS) breaks out and last points of support (LPS) lead into the markup.",
    ],
    psychology: [
      "Large buyers cannot buy all at once without lifting price, so they buy over time within a range.",
      "The spring shakes out weak holders and tests whether any supply is left.",
    ],
    confirmation: [
      "Volume is heavy at the climax and on rallies, and lighter on tests and pullbacks.",
      "The breakout above the range holds on the pullback (the LPS).",
    ],
    trade: {
      entry: "At the spring's test, or more safely at the LPS after the sign of strength.",
      stopLoss: "Below the spring (or below the LPS for a tighter stop).",
      target: "A projection from the range's width (Wyckoff's point and figure count), or the next major resistance.",
    },
    invalidation: [
      "Price breaks below the spring and keeps falling: the range was a pause in a downtrend.",
      "Mistake: labelling every event in real time. The schematic is clearest in hindsight.",
    ],
    related: ["wyckoff-distribution", "wyckoff-spring", "rounding-bottom"],
    diagram: accumulation,
  },
  {
    slug: "wyckoff-distribution",
    name: "Wyckoff Distribution",
    aka: ["Distribution schematic"],
    category: "wyckoff",
    bias: "bearish",
    kind: "schematic",
    summary: "A trading range at the end of a rise where large players quietly sell, before the price is marked down.",
    identify: [
      "Phase A: preliminary supply (PSY), a buying climax (BC), an automatic reaction (AR) and a secondary test (ST).",
      "Phase B: a long sideways stretch, often with upthrusts (UT) above resistance.",
      "Phase C: an upthrust after distribution (UTAD), a final false breakout above the range.",
      "Phases D and E: a sign of weakness (SOW) breaks down and last points of supply (LPSY) lead into the markdown.",
    ],
    psychology: [
      "Large holders sell into strength over time so they do not crush the price.",
      "The UTAD lures in breakout buyers just before the fall.",
    ],
    confirmation: [
      "Rallies come on falling volume while drops come on rising volume.",
      "The break below the range holds on the bounce (the LPSY).",
    ],
    trade: {
      entry: "At the LPSY after the sign of weakness, or on the UTAD's failure.",
      stopLoss: "Above the UTAD (or above the LPSY).",
      target: "A projection from the range's width, or the next major support.",
    },
    invalidation: [
      "Price breaks above the UTAD and holds: the range was a pause in an uptrend.",
      "Mistake: shorting every upthrust in phase B. The UTAD is clearest after the sign of weakness.",
    ],
    related: ["wyckoff-accumulation", "wyckoff-upthrust", "rounding-top"],
    diagram: distribution,
  },
  {
    slug: "wyckoff-reaccumulation",
    name: "Wyckoff Reaccumulation",
    aka: ["Reaccumulation"],
    category: "wyckoff",
    bias: "bullish",
    kind: "schematic",
    summary: "A pause inside an uptrend where large players add to positions, then the uptrend continues.",
    identify: [
      "Appears after a clear advance, not at the bottom of a decline.",
      "A trading range forms with many of the accumulation events, usually less pronounced.",
      "Often a shakeout below the range, then a breakout above it.",
    ],
    psychology: [
      "Early buyers take profits; stronger hands absorb their shares.",
      "The trend resumes once that supply has been absorbed.",
    ],
    confirmation: [
      "Shallow, low-volume dips inside the range.",
      "A strong breakout above the range that holds on the retest.",
    ],
    trade: {
      entry: "At the LPS after the breakout, or after a shakeout's test.",
      stopLoss: "Below the shakeout low.",
      target: "The size of the advance before the range, projected from the breakout.",
    },
    invalidation: [
      "A break below the range on heavy volume, which suggests distribution instead.",
      "Mistake: telling reaccumulation from distribution too early. The break decides.",
    ],
    related: ["wyckoff-accumulation", "wyckoff-redistribution", "rectangle"],
    diagram: reaccumulation,
  },
  {
    slug: "wyckoff-redistribution",
    name: "Wyckoff Redistribution",
    aka: ["Redistribution"],
    category: "wyckoff",
    bias: "bearish",
    kind: "schematic",
    summary: "A pause inside a downtrend where large players sell more, then the downtrend continues.",
    identify: [
      "Appears after a clear decline, not at the top of an advance.",
      "A trading range forms with many distribution events, usually less pronounced.",
      "Often an upthrust above the range, then a breakdown below it.",
    ],
    psychology: [
      "Short sellers cover and bargain hunters buy; large sellers use that demand to sell more.",
      "The decline resumes once that demand is used up.",
    ],
    confirmation: [
      "Weak, low-volume rallies inside the range.",
      "A strong breakdown below the range that holds on the retest.",
    ],
    trade: {
      entry: "At the LPSY after the breakdown, or after an upthrust's failure.",
      stopLoss: "Above the upthrust high.",
      target: "The size of the decline before the range, projected from the breakdown.",
    },
    invalidation: [
      "A break above the range on heavy volume, which suggests accumulation instead.",
      "Mistake: assuming every range in a downtrend is redistribution.",
    ],
    related: ["wyckoff-distribution", "wyckoff-reaccumulation", "rectangle"],
    diagram: redistribution,
  },
  {
    slug: "wyckoff-spring",
    name: "Spring",
    aka: ["Wyckoff spring", "Shakeout"],
    category: "wyckoff",
    bias: "bullish",
    kind: "event",
    summary:
      "A dip below a trading range's support that quickly reverses back inside: a final shakeout before the markup.",
    identify: [
      "Late in an accumulation range (phase C).",
      "Price breaks below the range's support.",
      "It quickly closes back inside the range.",
      "A later test of the spring low comes on lighter volume.",
    ],
    psychology: [
      "Stops below support are triggered, and breakdown sellers jump in.",
      "Large buyers absorb that selling, and the failure to fall exposes the lack of supply.",
    ],
    confirmation: ["The test of the spring holds above its low, on low volume.", "A sign of strength follows."],
    trade: {
      entry: "On the test of the spring, or when price climbs back above support.",
      stopLoss: "Below the spring low.",
      target: "The top of the range (the creek), then beyond.",
    },
    invalidation: [
      "Price closes and stays below support, with heavy volume.",
      "Mistake: buying the breakdown itself before it reverses.",
    ],
    related: ["wyckoff-accumulation", "liquidity-sweep", "turtle-soup"],
    diagram: spring,
  },
  {
    slug: "wyckoff-upthrust",
    name: "Upthrust and UTAD",
    aka: ["Upthrust", "UT", "UTAD", "Upthrust after distribution"],
    category: "wyckoff",
    bias: "bearish",
    kind: "event",
    summary:
      "A poke above a trading range's resistance that quickly fails back inside. A UTAD is the last and most important one.",
    identify: [
      "Upthrust (UT): price breaks above resistance during the range and falls back.",
      "UTAD: an upthrust late in distribution (phase C), just before the markdown.",
      "A later test of the high comes on lighter buying.",
    ],
    psychology: [
      "Breakout buyers and stops above resistance supply liquidity to large sellers.",
      "The failure to hold the breakout reveals a lack of demand.",
    ],
    confirmation: ["The test of the UTAD fails below its high.", "A sign of weakness follows."],
    trade: {
      entry: "As price falls back below resistance, or on the failed test.",
      stopLoss: "Above the UTAD high.",
      target: "The bottom of the range, then beyond.",
    },
    invalidation: [
      "Price holds above resistance and keeps rising.",
      "Mistake: shorting every upthrust in a strong uptrend. Context decides.",
    ],
    related: ["wyckoff-distribution", "liquidity-sweep", "swing-failure-pattern"],
    diagram: upthrust,
  },
  {
    slug: "wyckoff-climax",
    name: "Selling and Buying Climax",
    aka: ["Selling climax", "Buying climax", "SC", "BC"],
    category: "wyckoff",
    bias: "both",
    kind: "event",
    summary:
      "A sharp, high-volume extreme that ends a trend: panic selling at a low (SC) or euphoric buying at a high (BC).",
    identify: [
      "Selling climax: wide-range down candles and very heavy volume after a long decline.",
      "Buying climax: wide-range up candles and very heavy volume after a long rise.",
      "Often leaves a long wick as the extreme is rejected.",
    ],
    psychology: [
      "The public panics (or chases) all at once.",
      "Large players take the other side, absorbing the flood of orders.",
    ],
    confirmation: ["An automatic rally (or reaction) follows quickly.", "Volume dries up on the later secondary test."],
    trade: {
      entry: "Not usually traded directly. It marks the start of a range.",
      stopLoss: "Not applicable.",
      target: "Not applicable.",
    },
    invalidation: [
      "Price keeps trending with heavy volume after the 'climax'.",
      "Mistake: assuming the first big candle is the climax.",
    ],
    related: ["wyckoff-automatic-rally", "wyckoff-secondary-test", "v-shaped-reversal"],
    ...climax,
  },
  {
    slug: "wyckoff-automatic-rally",
    name: "Automatic Rally and Reaction",
    aka: ["Automatic rally", "Automatic reaction", "AR"],
    category: "wyckoff",
    bias: "both",
    kind: "event",
    summary:
      "The quick bounce after a selling climax (or drop after a buying climax). Its extreme sets the other edge of the range.",
    identify: [
      "Follows a climax almost immediately.",
      "Driven by short covering (or profit-taking), not new demand (or supply).",
      "Its high (or low) marks the top (or bottom) of the coming range.",
    ],
    psychology: [
      "With the panic over, the pressure that drove the trend lifts.",
      "Price snaps back until new sellers (or buyers) appear.",
    ],
    confirmation: ["Together with the climax, it defines the trading range."],
    trade: {
      entry: "Not usually traded. Use it to mark the range.",
      stopLoss: "Not applicable.",
      target: "Not applicable.",
    },
    invalidation: ["No clear AR: the climax may not be real.", "Mistake: buying the AR as if it were the new trend."],
    related: ["wyckoff-climax", "wyckoff-secondary-test", "wyckoff-accumulation"],
    ...ar,
  },
  {
    slug: "wyckoff-secondary-test",
    name: "Secondary Test",
    aka: ["ST"],
    category: "wyckoff",
    bias: "both",
    kind: "event",
    summary: "A return to the climax area on lighter volume, testing whether supply (or demand) is exhausted.",
    identify: [
      "Price revisits the climax low (or high) after the automatic rally (or reaction).",
      "Volume and range are smaller than at the climax.",
      "There can be several secondary tests during phase B.",
    ],
    psychology: [
      "A lighter test shows that the panic sellers (or eager buyers) are gone.",
      "It confirms that the climax really ended the trend.",
    ],
    confirmation: ["Lower volume than at the climax.", "The test holds near, ideally above, the climax low."],
    trade: {
      entry: "Aggressive traders buy a successful test; most wait for later events.",
      stopLoss: "Beyond the climax extreme.",
      target: "The top of the range.",
    },
    invalidation: [
      "Heavy volume on the test, or a strong break beyond the climax.",
      "Mistake: treating it as the end of the range. Phase B can last long.",
    ],
    related: ["wyckoff-climax", "wyckoff-spring", "double-bottom"],
    ...st,
  },
  {
    slug: "wyckoff-sign-of-strength",
    name: "Sign of Strength and Weakness",
    aka: ["Sign of strength", "Sign of weakness", "SOS", "SOW"],
    category: "wyckoff",
    bias: "both",
    kind: "event",
    summary:
      "A forceful move on rising volume that breaks out of the range: demand (SOS) or supply (SOW) is now in control.",
    identify: [
      "SOS: a strong advance on rising volume that breaks above the range's resistance.",
      "SOW: a strong decline on rising volume that breaks below the range's support.",
      "Usually follows a spring or UTAD.",
    ],
    psychology: [
      "Large players have finished building positions and now let price move.",
      "Wide candles and volume show urgency.",
    ],
    confirmation: ["The break holds on the following pullback (LPS or LPSY)."],
    trade: {
      entry: "On the pullback after the SOS (the LPS), not the SOS candle itself.",
      stopLoss: "Below the LPS, or below the spring's test.",
      target: "The range's projected count, or the next major level.",
    },
    invalidation: ["Price falls straight back into the range.", "Mistake: chasing the SOS candle far above the range."],
    related: ["wyckoff-last-point-of-support", "wyckoff-jump-across-the-creek", "breakout-and-retest"],
    ...sos,
  },
  {
    slug: "wyckoff-last-point-of-support",
    name: "Last Point of Support and Supply",
    aka: ["LPS", "LPSY", "Last point of support", "Last point of supply"],
    category: "wyckoff",
    bias: "both",
    kind: "event",
    summary:
      "The shallow pullback (LPS) or weak bounce (LPSY) after the breakout: often the best-placed entry in the whole range.",
    identify: [
      "LPS: after the sign of strength, a pullback on light volume that holds above the old resistance.",
      "LPSY: after the sign of weakness, a bounce on light volume that stalls below the old support.",
      "There can be more than one.",
    ],
    psychology: [
      "Supply (or demand) is exhausted, so pullbacks stay shallow.",
      "Late buyers (or sellers) step in here before the trend accelerates.",
    ],
    confirmation: ["Light volume on the pullback.", "A higher low (LPS) or lower high (LPSY)."],
    trade: {
      entry: "At the LPS (or LPSY), as it turns.",
      stopLoss: "Just beyond the LPS low (or LPSY high).",
      target: "The range's projected count, or the next major level.",
    },
    invalidation: ["Price falls back deep into the range.", "Mistake: waiting for a perfect LPS and missing the move."],
    related: ["wyckoff-sign-of-strength", "breakout-and-retest", "wyckoff-accumulation"],
    ...lps,
  },
  {
    slug: "wyckoff-jump-across-the-creek",
    name: "Jump Across the Creek",
    aka: ["JAC", "Back up to the creek", "BUC", "Fall through the ice"],
    category: "wyckoff",
    bias: "both",
    kind: "event",
    summary:
      "Wyckoff's picture of a breakout: price jumps across the creek (resistance), then backs up to it before moving on.",
    identify: [
      "The creek: the wavy resistance line along the range's highs.",
      "Jump across the creek (JAC): a strong break above it.",
      "Back up to the creek (BUC): a pullback that tests it from above.",
      "Bearish version: a fall through the ice (support), then a bounce back up to it.",
    ],
    psychology: [
      "Crossing the creek shows demand overpowering the sellers who held the range down.",
      "The back-up shows that sellers no longer defend that level.",
    ],
    confirmation: ["The BUC holds above the creek on lighter volume."],
    trade: {
      entry: "On the back-up to the creek.",
      stopLoss: "Back inside the range, below the creek.",
      target: "The range's projected count.",
    },
    invalidation: [
      "Price falls back below the creek and stays there.",
      "Mistake: drawing the creek as a single exact line. It is a zone.",
    ],
    related: ["wyckoff-sign-of-strength", "breakout-and-retest", "support-resistance-flip"],
    ...jac,
  },
  {
    slug: "wyckoff-preliminary-support",
    name: "Preliminary Support and Supply",
    aka: ["Preliminary support", "Preliminary supply", "PS", "PSY"],
    category: "wyckoff",
    bias: "both",
    kind: "event",
    summary:
      "The first sign a trend is ending: buying (PS) or selling (PSY) strong enough to pause the move, before the climax.",
    identify: [
      "PS: during a decline, volume rises and price pauses or bounces.",
      "PSY: during a rise, volume rises and price pauses or dips.",
      "The trend usually resumes into a climax afterwards.",
    ],
    psychology: ["Large players start taking the other side, but not yet enough to stop the trend."],
    confirmation: ["A climax follows soon after."],
    trade: {
      entry: "Not traded. It is an early warning.",
      stopLoss: "Not applicable.",
      target: "Not applicable.",
    },
    invalidation: [
      "The trend continues without a climax or range.",
      "Mistake: buying the PS as if it were the bottom.",
    ],
    related: ["wyckoff-climax", "wyckoff-accumulation", "wyckoff-distribution"],
    ...ps,
  },
];
