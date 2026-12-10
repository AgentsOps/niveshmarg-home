import { pathPair } from "@/lib/candles";
import type { Mark, Pattern, Pt } from "@/content/learn/types";

/** A labelled wave end: label, candle index, price. */
type W = [label: string, i: number, price: number];

type WaveOpts = {
  /** Price at index 0 when the first wave point is not at index 0. */
  lead?: number;
  /** Points after the last labelled wave, e.g. the move that follows a correction. */
  tail: Pt[];
  marks?: Mark[];
  entry: [y: number, from: number];
  stop: [y: number, from: number];
  target: [y: number, from: number];
  seed: number;
  alt: string;
  bearAlt: string;
};

/** A bullish wave chart (dashed wave lines, wave labels, levels) plus its mirrored twin. */
function waves(points: W[], o: WaveOpts) {
  const head: Pt[] = o.lead !== undefined && points[0][1] !== 0 ? [[0, o.lead]] : [];
  const path: Pt[] = [...head, ...points.map(([, i, p]): Pt => [i, p]), ...o.tail];
  const lines: Mark[] = points.slice(1).map(([, i, p], k) => ({
    t: "line",
    from: [points[k][1], points[k][2]],
    to: [i, p],
    tone: "muted",
    dash: true,
  }));
  const labels: Mark[] = points.map(([label, i, p], k) => {
    const prev = k > 0 ? points[k - 1][2] : (o.lead ?? p + 1);
    const next = k < points.length - 1 ? points[k + 1][2] : (o.tail[0]?.[1] ?? p - 1);
    const low = p < prev || p < next;
    return {
      t: "label",
      at: [i, p],
      text: label,
      tone: "acc",
      pos: low && p <= Math.min(prev, next) ? "below" : "above",
    };
  });
  return pathPair(
    path,
    [
      ...lines,
      ...(o.marks ?? []),
      ...labels,
      { t: "level", y: o.entry[0], kind: "entry", from: o.entry[1] },
      { t: "level", y: o.stop[0], kind: "stop", from: o.stop[1] },
      { t: "level", y: o.target[0], kind: "target", from: o.target[1] },
    ],
    o.alt,
    { axis: 260, alt: o.bearAlt },
    { seed: o.seed, vol: 1 },
  );
}

const impulse = waves(
  [
    ["0", 0, 100],
    ["1", 6, 120],
    ["2", 9, 110],
    ["3", 18, 150],
    ["4", 21, 138],
    ["5", 27, 158],
  ],
  {
    tail: [[33, 146]],
    entry: [112, 9],
    stop: [99, 9],
    target: [142, 9],
    seed: 601,
    alt: "A rise in five waves: up (1), down (2), a long strong rise (3), down (4), and a final rise (5).",
    bearAlt: "A decline in five waves: down (1), up (2), a long strong fall (3), up (4), and a final fall (5).",
  },
);

const extended = waves(
  [
    ["0", 0, 100],
    ["1", 5, 114],
    ["2", 8, 107],
    ["(i)", 11, 118],
    ["(ii)", 13, 113],
    ["(iii)", 18, 140],
    ["(iv)", 20, 133],
    ["3", 23, 148],
    ["4", 26, 139],
    ["5", 31, 156],
  ],
  {
    tail: [[36, 146]],
    entry: [114, 13],
    stop: [106, 13],
    target: [140, 13],
    seed: 603,
    alt: "A five-wave rise in which wave 3 is stretched out and visibly splits into its own five smaller waves, (i) to (v).",
    bearAlt:
      "A five-wave decline in which wave 3 is stretched out and visibly splits into its own five smaller waves, (i) to (v).",
  },
);

const truncated = waves(
  [
    ["0", 0, 160],
    ["1", 6, 140],
    ["2", 9, 150],
    ["3", 17, 114],
    ["4", 21, 128],
    ["5", 26, 119],
  ],
  {
    tail: [[33, 142]],
    marks: [{ t: "line", from: [17, 114], to: [29, 114], tone: "muted", dash: true }],
    entry: [123, 27],
    stop: [118, 26],
    target: [140, 27],
    seed: 605,
    alt: "A five-wave decline whose fifth wave fails to fall below the end of wave 3. The failure warns that sellers are exhausted, and price rises.",
    bearAlt:
      "A five-wave rise whose fifth wave fails to rise above the end of wave 3. The failure warns that buyers are exhausted, and price falls.",
  },
);

const leadingDiagonal = waves(
  [
    ["0", 0, 100],
    ["1", 5, 118],
    ["2", 8, 108],
    ["3", 13, 126.5],
    ["4", 16, 117],
    ["5", 21, 134],
  ],
  {
    tail: [
      [26, 113],
      [33, 142],
    ],
    marks: [
      { t: "line", from: [5, 118], to: [21, 134], tone: "acc" },
      { t: "line", from: [8, 108], to: [21, 122.6], tone: "acc" },
    ],
    entry: [115, 26],
    stop: [99, 26],
    target: [140, 26],
    seed: 607,
    alt: "A first wave that unfolds as a narrowing wedge with overlapping waves (wave 4 dips into wave 1's range), followed by a deep pullback and a strong rise.",
    bearAlt:
      "A first wave down that unfolds as a narrowing wedge with overlapping waves, followed by a sharp bounce and a strong fall.",
  },
);

const endingDiagonal = waves(
  [
    ["1", 4, 134],
    ["2", 7, 146],
    ["3", 12, 127],
    ["4", 15, 136],
    ["5", 20, 118],
  ],
  {
    lead: 150,
    tail: [[26, 140]],
    marks: [
      { t: "line", from: [7, 146], to: [21, 128.5], tone: "acc" },
      { t: "line", from: [4, 134], to: [21, 119.1], tone: "acc" },
    ],
    entry: [129, 21],
    stop: [117, 20],
    target: [146, 21],
    seed: 609,
    alt: "The final wave of a decline forms a narrowing, falling wedge of five overlapping waves, and price then reverses sharply upward.",
    bearAlt:
      "The final wave of a rise forms a narrowing, rising wedge of five overlapping waves, and price then reverses sharply downward.",
  },
);

const abc = waves(
  [
    ["5", 6, 150],
    ["A", 11, 132],
    ["B", 15, 142],
    ["C", 21, 122],
  ],
  {
    lead: 110,
    tail: [[28, 152]],
    entry: [124, 21],
    stop: [118, 21],
    target: [150, 21],
    seed: 611,
    alt: "After a five-wave rise, price corrects in three waves: down (A), up (B), down (C). Then the larger uptrend resumes.",
    bearAlt:
      "After a five-wave fall, price corrects in three waves: up (A), down (B), up (C). Then the larger downtrend resumes.",
  },
);

const zigzag = waves(
  [
    ["Start", 5, 150],
    ["A", 10, 128],
    ["B", 13, 137],
    ["C = A", 19, 115],
  ],
  {
    lead: 112,
    tail: [[27, 148]],
    entry: [117, 19],
    stop: [111, 19],
    target: [146, 19],
    seed: 613,
    alt: "A sharp three-wave correction: a deep drop (A), a small bounce (B), and a second drop (C) about as long as A.",
    bearAlt:
      "A sharp three-wave correction upward: a strong rise (A), a small dip (B), and a second rise (C) about as long as A.",
  },
);

const doubleZigzag = waves(
  [
    ["Start", 4, 150],
    ["a", 7, 136],
    ["b", 9, 142],
    ["W", 12, 128],
    ["X", 15, 138],
    ["a", 18, 124],
    ["b", 20, 130],
    ["Y", 24, 112],
  ],
  {
    lead: 112,
    tail: [[32, 146]],
    entry: [114, 24],
    stop: [108, 24],
    target: [146, 24],
    seed: 615,
    alt: "Two zigzag corrections (W and Y) joined by a bounce (X), making a deeper correction than a single zigzag.",
    bearAlt:
      "Two upward zigzag corrections (W and Y) joined by a dip (X), making a deeper correction than a single zigzag.",
  },
);

const regularFlat = waves(
  [
    ["Start", 5, 150],
    ["A", 10, 130],
    ["B", 15, 149],
    ["C", 21, 128],
  ],
  {
    lead: 112,
    tail: [[29, 152]],
    marks: [
      { t: "line", from: [5, 150], to: [21, 150], tone: "muted" },
      { t: "line", from: [10, 130], to: [23, 130], tone: "muted" },
    ],
    entry: [130, 21],
    stop: [124, 21],
    target: [152, 21],
    seed: 617,
    alt: "A sideways three-wave correction: A drops, B climbs back to about the start, and C ends just beyond the end of A.",
    bearAlt:
      "A sideways three-wave correction upward: A rises, B falls back to about the start, and C ends just beyond the end of A.",
  },
);

const expandedFlat = waves(
  [
    ["Start", 5, 146],
    ["A", 10, 130],
    ["B", 15, 152],
    ["C", 22, 120],
  ],
  {
    lead: 112,
    tail: [[30, 152]],
    marks: [
      { t: "line", from: [5, 146], to: [22, 146], tone: "muted" },
      { t: "line", from: [10, 130], to: [24, 130], tone: "muted" },
    ],
    entry: [122, 22],
    stop: [115, 22],
    target: [152, 22],
    seed: 619,
    alt: "A flat correction where B rises beyond the start of A, and C falls well beyond the end of A.",
    bearAlt: "A flat correction where B falls beyond the start of A, and C rises well beyond the end of A.",
  },
);

const runningFlat = waves(
  [
    ["Start", 5, 146],
    ["A", 10, 130],
    ["B", 15, 153],
    ["C", 20, 136],
  ],
  {
    lead: 112,
    tail: [[28, 160]],
    marks: [
      { t: "line", from: [5, 146], to: [20, 146], tone: "muted" },
      { t: "line", from: [10, 130], to: [22, 130], tone: "muted" },
    ],
    entry: [138, 20],
    stop: [129, 20],
    target: [160, 20],
    seed: 621,
    alt: "A flat correction where B rises beyond the start of A, but C fails to reach the end of A: a sign of a very strong trend.",
    bearAlt:
      "A flat correction where B falls beyond the start of A, but C fails to reach the end of A: a sign of a very strong downtrend.",
  },
);

const triangle = waves(
  [
    ["Start", 5, 150],
    ["A", 8, 134],
    ["B", 11, 146],
    ["C", 14, 137],
    ["D", 17, 144],
    ["E", 19, 139.5],
  ],
  {
    lead: 110,
    tail: [[25, 158]],
    marks: [
      { t: "line", from: [11, 146], to: [20, 143], tone: "acc" },
      { t: "line", from: [8, 134], to: [20, 140], tone: "acc" },
    ],
    entry: [141, 19],
    stop: [136.5, 19],
    target: [158, 19],
    seed: 623,
    alt: "A sideways correction in five waves (A to E) that narrow between converging lines, followed by a quick thrust higher.",
    bearAlt:
      "A sideways correction in five waves (A to E) that narrow between converging lines, followed by a quick thrust lower.",
  },
);

const doubleThree = waves(
  [
    ["Start", 4, 150],
    ["a", 7, 138],
    ["b", 10, 146],
    ["W", 13, 136],
    ["X", 16, 146],
    ["a", 19, 134],
    ["b", 22, 142],
    ["Y", 25, 133],
  ],
  {
    lead: 112,
    tail: [[32, 155]],
    entry: [135, 25],
    stop: [130, 25],
    target: [155, 25],
    seed: 625,
    alt: "Two sideways three-wave corrections (W and Y) joined by a bounce (X): a long, choppy pause before the trend resumes.",
    bearAlt:
      "Two sideways three-wave corrections (W and Y) joined by a dip (X): a long, choppy pause before the downtrend resumes.",
  },
);

const base = { category: "elliott-wave", bias: "both" } as const;

export const ELLIOTT: Pattern[] = [
  {
    ...base,
    slug: "five-wave-impulse",
    name: "Five-Wave Impulse",
    aka: ["Impulse wave", "Motive wave", "12345"],
    kind: "impulse",
    summary:
      "The basic trend move in Elliott Wave theory: five waves, three in the trend's direction (1, 3, 5) and two against it (2, 4).",
    identify: [
      "Waves 1, 3 and 5 move with the trend; waves 2 and 4 correct.",
      "Rule: wave 2 never retraces more than 100% of wave 1.",
      "Rule: wave 3 is never the shortest of waves 1, 3 and 5.",
      "Rule: wave 4 does not enter wave 1's price territory.",
    ],
    psychology: [
      "Wave 1: early buyers. Wave 2: doubt. Wave 3: the crowd joins.",
      "Wave 4: profit-taking. Wave 5: late, often weaker buying.",
    ],
    confirmation: [
      "All three rules hold.",
      "Wave 3 typically reaches 161.8% of wave 1.",
      "Momentum often peaks in wave 3, not wave 5.",
    ],
    trade: {
      entry: "At the end of wave 2, aiming to ride wave 3.",
      stopLoss: "Below the start of wave 1 (the wave count is wrong if broken).",
      target: "161.8% of wave 1, projected from the end of wave 2.",
    },
    invalidation: [
      "Any of the three rules is broken: recount the waves.",
      "Mistake: forcing a count. Several counts can fit the same chart.",
    ],
    related: ["extended-impulse", "abc-correction", "measured-move"],
    ...impulse,
  },
  {
    ...base,
    slug: "extended-impulse",
    name: "Extended Impulse",
    aka: ["Wave extension", "Extended third wave"],
    kind: "impulse",
    summary:
      "An impulse in which one wave, usually wave 3, is stretched so far that its own five subwaves are clearly visible.",
    identify: [
      "One of waves 1, 3 or 5 is much longer than the other two.",
      "The extended wave visibly splits into five smaller waves, (i) to (v).",
      "In stocks, wave 3 is the one that extends most often.",
    ],
    psychology: [
      "The extension is where the trend's conviction peaks.",
      "News and broad participation usually line up during it.",
    ],
    confirmation: [
      "The extended wave reaches 161.8% to 261.8% of wave 1.",
      "The other two motive waves are often similar in size.",
    ],
    trade: {
      entry: "At the end of subwave (ii), inside the extending wave.",
      stopLoss: "Below the start of subwave (i).",
      target: "The extension's projected end, then wave 5.",
    },
    invalidation: [
      "The 'extension' overlaps earlier waves and breaks the impulse rules.",
      "Mistake: expecting wave 5 to also extend after an extended wave 3. It is usually shorter.",
    ],
    related: ["five-wave-impulse", "truncated-fifth", "high-tight-flag"],
    ...extended,
  },
  {
    ...base,
    slug: "truncated-fifth",
    name: "Truncated Fifth Wave",
    aka: ["Failed fifth", "Truncation"],
    kind: "impulse",
    summary:
      "A fifth wave that fails to go beyond the end of wave 3: a sign of exhaustion that often precedes a sharp reversal.",
    identify: [
      "A complete five-wave count.",
      "Wave 5 ends short of wave 3's extreme.",
      "Wave 5 still has its own five subwaves.",
    ],
    psychology: [
      "Trend traders cannot even match the previous extreme.",
      "The failure shows the trend's fuel is gone.",
    ],
    confirmation: [
      "Price breaks the end of wave 4 after the truncated fifth.",
      "Momentum divergence between waves 3 and 5.",
    ],
    trade: {
      entry: "When price breaks back beyond the end of wave 4.",
      stopLoss: "Beyond the end of wave 5.",
      target: "At least the start of wave 5, often much further.",
    },
    invalidation: [
      "Price goes on to exceed wave 3's extreme: the fifth was not finished.",
      "Mistake: calling every weak fifth truncated before the wave 4 level breaks.",
    ],
    related: ["five-wave-impulse", "ending-diagonal", "double-top"],
    ...truncated,
  },
  {
    ...base,
    slug: "leading-diagonal",
    name: "Leading Diagonal",
    aka: ["Leading wedge"],
    kind: "impulse",
    summary:
      "A wedge-shaped first wave (wave 1 or A) whose subwaves overlap: an unusual start to a new trend, often followed by a deep wave 2.",
    identify: [
      "Appears as wave 1 of an impulse or wave A of a zigzag.",
      "Five subwaves inside converging (sometimes diverging) lines.",
      "Wave 4 overlaps wave 1's territory, which a normal impulse does not allow.",
    ],
    psychology: [
      "The new trend starts hesitantly, with lots of back-and-forth.",
      "The deep pullback that follows shakes out the early participants.",
    ],
    confirmation: ["A deep retracement (wave 2) that holds above the diagonal's start."],
    trade: {
      entry: "At the end of the following wave 2.",
      stopLoss: "Below the start of the diagonal.",
      target: "A wave 3 of at least the diagonal's length.",
    },
    invalidation: [
      "Price breaks below the diagonal's start.",
      "Mistake: confusing it with a rising wedge at the end of a trend. Position in the count decides.",
    ],
    related: ["ending-diagonal", "five-wave-impulse", "rising-wedge"],
    ...leadingDiagonal,
  },
  {
    ...base,
    slug: "ending-diagonal",
    name: "Ending Diagonal",
    aka: ["Ending wedge", "Terminal diagonal"],
    kind: "impulse",
    summary:
      "A wedge-shaped final wave (wave 5 or C) with overlapping subwaves: the trend is exhausted, and reversals are often sharp.",
    identify: [
      "Appears as wave 5 of an impulse or wave C of a correction.",
      "Five overlapping subwaves inside converging lines.",
      "Each subwave is usually a three-wave move.",
    ],
    psychology: [
      "The trend still pushes, but with less and less progress.",
      "Once it ends, price often returns quickly to where the diagonal began.",
    ],
    confirmation: [
      "A break back through the diagonal's lower (or upper) line.",
      "Momentum divergence into the end of wave 5.",
    ],
    trade: {
      entry: "On the break back through the diagonal's line.",
      stopLoss: "Beyond the end of wave 5.",
      target: "The start of the diagonal.",
    },
    invalidation: [
      "Price breaks out of the diagonal in the trend's direction with strength.",
      "Mistake: entering before the line breaks. Diagonals can throw over before reversing.",
    ],
    related: ["leading-diagonal", "falling-wedge", "rising-wedge"],
    ...endingDiagonal,
  },
  {
    ...base,
    slug: "abc-correction",
    name: "ABC Correction",
    aka: ["Three-wave correction", "Corrective wave"],
    kind: "correction",
    summary: "Corrections usually move in three waves (A, B, C) against the trend, then the larger trend resumes.",
    identify: [
      "Follows a five-wave impulse.",
      "Wave A moves against the trend, wave B partly retraces A, wave C moves against the trend again.",
      "Main families: zigzags (sharp), flats (sideways) and triangles.",
    ],
    psychology: [
      "Profit-taking and doubt after the impulse.",
      "Once the correction is complete, the trend's participants return.",
    ],
    confirmation: [
      "Wave C often equals wave A, or reaches 61.8% or 161.8% of it.",
      "The whole correction often retraces 38.2% to 61.8% of the impulse.",
    ],
    trade: {
      entry: "Near the projected end of wave C.",
      stopLoss: "Beyond the end of wave C, or the start of the impulse.",
      target: "The end of the impulse, then beyond.",
    },
    invalidation: [
      "Wave C goes beyond the start of the impulse.",
      "Mistake: treating a new impulse in the other direction as wave A.",
    ],
    related: ["zigzag-correction", "regular-flat", "elliott-triangle"],
    ...abc,
  },
  {
    ...base,
    slug: "zigzag-correction",
    name: "Zigzag Correction",
    aka: ["Zigzag", "5-3-5 correction"],
    kind: "correction",
    summary: "A sharp three-wave correction (5-3-5): a deep A, a shallow B, and a C about as long as A.",
    identify: [
      "Wave A: five subwaves.",
      "Wave B: three subwaves, retracing no more than about 61.8% of A.",
      "Wave C: five subwaves, often equal to A.",
    ],
    psychology: [
      "A quick, sharp shakeout against the trend.",
      "B's shallow bounce shows the counter-move still has momentum.",
    ],
    confirmation: ["C ends near equality with A.", "The correction ends at a support level or Fibonacci retracement."],
    trade: {
      entry: "Near where C equals A.",
      stopLoss: "Beyond the 161.8% extension of A.",
      target: "The start of the zigzag, then beyond.",
    },
    invalidation: [
      "C extends far beyond 161.8% of A.",
      "Mistake: mistaking a new trend's first two waves for a zigzag.",
    ],
    related: ["double-zigzag", "abc-correction", "measured-move"],
    ...zigzag,
  },
  {
    ...base,
    slug: "double-zigzag",
    name: "Double Zigzag",
    aka: ["Triple zigzag", "WXY zigzag", "WXYXZ zigzag"],
    kind: "correction",
    summary:
      "Two zigzags (W and Y) linked by a connecting wave (X): a correction that needed more time or depth than one zigzag.",
    identify: [
      "Zigzag W, then a connecting wave X (usually a three-wave bounce), then zigzag Y.",
      "Y often goes beyond W's end.",
      "Triple zigzag: a third zigzag (Z) after another X. Rare.",
    ],
    psychology: [
      "The first correction did not shake out enough participants.",
      "The second extends the correction to a deeper level.",
    ],
    confirmation: ["Y equals W in length, or reaches 61.8% or 161.8% of it."],
    trade: {
      entry: "Near the projected end of Y.",
      stopLoss: "Beyond Y's extreme.",
      target: "The start of the correction.",
    },
    invalidation: [
      "The correction continues beyond any reasonable Y projection.",
      "Mistake: expecting Z after every Y. Triple zigzags are uncommon.",
    ],
    related: ["zigzag-correction", "double-three", "abc-correction"],
    ...doubleZigzag,
  },
  {
    ...base,
    slug: "regular-flat",
    name: "Regular Flat",
    aka: ["Flat correction", "3-3-5 correction"],
    kind: "correction",
    summary: "A sideways correction (3-3-5): B returns to about where A began, and C ends just beyond A's end.",
    identify: [
      "Wave A: three subwaves.",
      "Wave B: three subwaves, retracing about 90% to 105% of A.",
      "Wave C: five subwaves, ending slightly beyond A's end.",
    ],
    psychology: ["The trend is strong enough that the correction moves sideways rather than deep."],
    confirmation: ["C equals A, ending just beyond A's end."],
    trade: {
      entry: "Just beyond the end of A, as C completes.",
      stopLoss: "Beyond 138.2% of A.",
      target: "The end of B, then beyond.",
    },
    invalidation: [
      "C falls far beyond A, which makes it an expanded flat or something else.",
      "Mistake: buying at the end of A, before C has run.",
    ],
    related: ["expanded-flat", "running-flat", "rectangle"],
    ...regularFlat,
  },
  {
    ...base,
    slug: "expanded-flat",
    name: "Expanded Flat",
    aka: ["Irregular flat"],
    kind: "correction",
    summary: "The most common flat: B overshoots the start of A, and C overshoots the end of A, often to 161.8% of A.",
    identify: [
      "Wave A: three subwaves.",
      "Wave B: goes beyond A's start, often to 123.6% of A.",
      "Wave C: five subwaves, ending well beyond A's end, often 161.8% of A.",
    ],
    psychology: [
      "B's new extreme traps trend followers who think the trend has resumed.",
      "C's overshoot then shakes out the other side.",
    ],
    confirmation: ["C reaches around 161.8% of A.", "Momentum divergence at C's end."],
    trade: {
      entry: "Near the 161.8% extension of A.",
      stopLoss: "Beyond 200% of A, or a fixed buffer beyond C.",
      target: "The end of B.",
    },
    invalidation: [
      "C continues far beyond 200% of A.",
      "Mistake: treating B's new extreme as the start of a new impulse.",
    ],
    related: ["regular-flat", "running-flat", "broadening-formation"],
    ...expandedFlat,
  },
  {
    ...base,
    slug: "running-flat",
    name: "Running Flat",
    kind: "correction",
    summary:
      "A flat where B overshoots A's start but C fails to reach A's end: the trend is so strong the correction barely corrects.",
    identify: [
      "Wave B: goes beyond the start of A.",
      "Wave C: ends short of A's end.",
      "Rare. Many apparent running flats are better counted another way.",
    ],
    psychology: ["Buyers (in an uptrend) step in before the correction can complete normally."],
    confirmation: ["A strong impulse resumes immediately after C."],
    trade: {
      entry: "At the end of C, as momentum returns.",
      stopLoss: "Beyond A's end.",
      target: "Beyond the end of B.",
    },
    invalidation: [
      "Price drops beyond A's end, making it a regular or expanded flat.",
      "Mistake: counting running flats often. Check other counts first.",
    ],
    related: ["expanded-flat", "regular-flat", "bull-flag"],
    ...runningFlat,
  },
  {
    ...base,
    slug: "elliott-triangle",
    name: "Elliott Triangle",
    aka: ["Contracting triangle", "Expanding triangle", "Barrier triangle", "Running triangle", "ABCDE triangle"],
    kind: "correction",
    summary:
      "A sideways correction in five three-wave legs (A to E) between converging lines, usually as wave 4 or wave B.",
    identify: [
      "Five legs, A to E, each made of three subwaves.",
      "Contracting: the lines converge (most common).",
      "Barrier: one line is flat. Expanding: the lines diverge. Running: B goes beyond the triangle's start.",
      "Usually appears in wave 4, wave B or wave X, almost never in wave 2.",
    ],
    psychology: [
      "Buyers and sellers are in balance, and swings get smaller.",
      "When it ends, a quick thrust follows in the direction of the larger trend.",
    ],
    confirmation: ["A break of the B–D line after wave E."],
    trade: {
      entry: "On the thrust out of the triangle after wave E.",
      stopLoss: "Beyond the end of wave E.",
      target: "About the triangle's widest part, projected from the breakout.",
    },
    invalidation: [
      "Price breaks the A–C line instead, in the wrong direction.",
      "Mistake: trading inside the triangle. The swings are small and choppy.",
    ],
    related: ["symmetrical-triangle", "abc-correction", "broadening-formation"],
    ...triangle,
  },
  {
    ...base,
    slug: "double-three",
    name: "Double Three",
    aka: ["WXY", "Triple three", "WXYXZ", "Combination correction"],
    kind: "correction",
    summary: "Two sideways corrections (W and Y) joined by a connecting wave X: a long, choppy pause in the trend.",
    identify: [
      "W: a simple correction (a zigzag, flat or triangle).",
      "X: a connecting three-wave move.",
      "Y: another simple correction, often of a different type than W.",
      "Triple three adds a second X and a third correction (Z).",
    ],
    psychology: [
      "The market needs time, rather than price, to correct.",
      "Patience runs out and participants give up before the trend resumes.",
    ],
    confirmation: ["The overall movement is sideways rather than deep.", "A strong impulse begins after Y (or Z)."],
    trade: {
      entry: "At the end of Y, when an impulse begins.",
      stopLoss: "Beyond the extreme of the whole correction.",
      target: "Beyond the start of the correction.",
    },
    invalidation: [
      "Price moves decisively against the larger trend, beyond the correction's range.",
      "Mistake: trying to count every subwave in real time. Wait for the breakout.",
    ],
    related: ["double-zigzag", "rectangle", "elliott-triangle"],
    ...doubleThree,
  },
];
