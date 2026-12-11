/**
 * The pattern registry: one row for every entry of docs/trading_pattern_catalogue.md except the
 * candlestick patterns (docs/plans/gochart-trader-tools.md §4). Each row says which drawer of
 * /go/chart shows it, its /learn page (or the closest one), whether it gives a trade (entry,
 * stop, target) or is context only, and which engine detects it today, or the phase it is
 * planned for. tests/gochart/registry.test.ts keeps this list and the catalogue in step.
 *
 * Also the /learn links for what the engines draw today (learnForPattern, learnForSmcPart,
 * learnForIct, learnForSignal). Plain data: imported by the chart's client code and the server alike.
 */

export type CatalogueSection =
  | "Classical chart patterns --- bullish reversal"
  | "Classical chart patterns --- bearish reversal"
  | "Classical chart patterns --- bullish continuation"
  | "Classical chart patterns --- bearish continuation"
  | "Classical chart patterns --- bilateral and neutral"
  | "Harmonic patterns (bullish and bearish variants)"
  | "SMC and ICT concepts"
  | "Wyckoff structures"
  | "Elliott Wave patterns"
  | "Gap patterns"
  | "Additional price-action setups";

/** The rail drawer a detection is listed and switched in. */
export type Drawer = "smc" | "patterns" | "cycles" | "priceaction";
export type Side = "bull" | "bear" | "both";
/** The plan's build phases for detectors not written yet. */
export type Phase = "C1" | "C2" | "C3" | "C4" | "C5";

export interface CatalogueEntry {
  /** Exactly as the catalogue writes it. */
  name: string;
  section: CatalogueSection;
  drawer: Drawer;
  /** `/learn/<category>/<slug>`: its own page, or the closest one. */
  learn: string;
  side: Side;
  /** Gives entry, stop and target (a signal), or is drawn as context only. */
  trades: boolean;
  /** The engine output that detects it today (`pattern:<key>`, `smc:<part>`, `ict:<key>`, `pa:<key>`, `wy:<key>` or `ew:<key>`), else null. */
  detector: string | null;
  /** When it is not detected yet: the phase that adds it. */
  phase: Phase | null;
  /** Another catalogue entry this is a second name for: one detector, one signal. */
  aliasOf?: string;
}

type Row = [name: string, learn: string, side: Side, trades: boolean, detector?: string | null, aliasOf?: string];

const CP = "/learn/chart-patterns/";
const HP = "/learn/harmonic-patterns/";
const SM = "/learn/smart-money-concepts/";
const WY = "/learn/wyckoff/";
const EW = "/learn/elliott-wave/";
const GP = "/learn/gap-patterns/";
const PA = "/learn/price-action/";

function section(name: CatalogueSection, drawer: Drawer, phase: Phase, rows: Row[]): CatalogueEntry[] {
  return rows.map(([entry, learn, side, trades, detector = null, aliasOf]) => ({
    name: entry,
    section: name,
    drawer,
    learn,
    side,
    trades,
    detector,
    phase: detector ? null : phase,
    ...(aliasOf ? { aliasOf } : {}),
  }));
}

export const CATALOGUE: CatalogueEntry[] = [
  ...section("Classical chart patterns --- bullish reversal", "patterns", "C2", [
    ["Inverse Head and Shoulders", `${CP}inverse-head-and-shoulders`, "bull", true, "pattern:head_shoulders"],
    ["Double Bottom", `${CP}double-bottom`, "bull", true, "pattern:double"],
    ["Triple Bottom", `${CP}triple-bottom`, "bull", true, "pattern:triple"],
    ["Rounding Bottom (Saucer)", `${CP}rounding-bottom`, "bull", true, "pattern:rounding"],
    ["Falling Wedge", `${CP}falling-wedge`, "bull", true, "pattern:wedge"],
    ["V-Shaped Bottom", `${CP}v-shaped-reversal`, "bull", true, "pattern:v_reversal"],
    ["Diamond Bottom", `${CP}diamond`, "bull", true, "pattern:diamond"],
    ["Island Bottom", `${CP}island-reversal`, "bull", true, "pattern:island"],
    ["Adam and Adam Double Bottom", `${CP}adam-and-eve`, "bull", true, "pattern:adam_eve"],
    ["Adam and Eve Double Bottom", `${CP}adam-and-eve`, "bull", true, "pattern:adam_eve"],
    ["Eve and Adam Double Bottom", `${CP}adam-and-eve`, "bull", true, "pattern:adam_eve"],
    ["Eve and Eve Double Bottom", `${CP}adam-and-eve`, "bull", true, "pattern:adam_eve"],
    ["Bump and Run Reversal Bottom", `${CP}bump-and-run-reversal`, "bull", true, "pattern:bump_run"],
    ["Broadening Bottom", `${CP}broadening-formation`, "bull", true, "pattern:broadening"],
    ["Bullish Quasimodo", `${CP}quasimodo`, "bull", true, "pattern:quasimodo"],
    ["1-2-3 Bullish Reversal", `${CP}one-two-three-reversal`, "bull", true, "pattern:one_two_three"],
    ["Bullish Swing Failure Pattern", `${CP}swing-failure-pattern`, "bull", true, "pattern:sfp"],
    ["Complex Inverse Head and Shoulders", `${CP}complex-head-and-shoulders`, "bull", true, "pattern:complex_hs"],
  ]),
  ...section("Classical chart patterns --- bearish reversal", "patterns", "C2", [
    ["Head and Shoulders", `${CP}head-and-shoulders`, "bear", true, "pattern:head_shoulders"],
    ["Double Top", `${CP}double-top`, "bear", true, "pattern:double"],
    ["Triple Top", `${CP}triple-top`, "bear", true, "pattern:triple"],
    ["Rounding Top", `${CP}rounding-top`, "bear", true, "pattern:rounding"],
    ["Rising Wedge", `${CP}rising-wedge`, "bear", true, "pattern:wedge"],
    ["Inverted V-Shaped Top", `${CP}v-shaped-reversal`, "bear", true, "pattern:v_reversal"],
    ["Diamond Top", `${CP}diamond`, "bear", true, "pattern:diamond"],
    ["Island Top", `${CP}island-reversal`, "bear", true, "pattern:island"],
    ["Adam and Adam Double Top", `${CP}adam-and-eve`, "bear", true, "pattern:adam_eve"],
    ["Adam and Eve Double Top", `${CP}adam-and-eve`, "bear", true, "pattern:adam_eve"],
    ["Eve and Adam Double Top", `${CP}adam-and-eve`, "bear", true, "pattern:adam_eve"],
    ["Eve and Eve Double Top", `${CP}adam-and-eve`, "bear", true, "pattern:adam_eve"],
    ["Bump and Run Reversal Top", `${CP}bump-and-run-reversal`, "bear", true, "pattern:bump_run"],
    ["Broadening Top", `${CP}broadening-formation`, "bear", true, "pattern:broadening"],
    ["Bearish Quasimodo", `${CP}quasimodo`, "bear", true, "pattern:quasimodo"],
    ["1-2-3 Bearish Reversal", `${CP}one-two-three-reversal`, "bear", true, "pattern:one_two_three"],
    ["Bearish Swing Failure Pattern", `${CP}swing-failure-pattern`, "bear", true, "pattern:sfp"],
    ["Complex Head and Shoulders", `${CP}complex-head-and-shoulders`, "bear", true, "pattern:complex_hs"],
  ]),
  ...section("Classical chart patterns --- bullish continuation", "patterns", "C2", [
    ["Bull Flag", `${CP}bull-flag`, "bull", true, "pattern:flag"],
    ["Bullish Pennant", `${CP}bull-pennant`, "bull", true, "pattern:flag"],
    ["Ascending Triangle", `${CP}ascending-triangle`, "bull", true, "pattern:triangle"],
    ["Cup and Handle", `${CP}cup-and-handle`, "bull", true, "pattern:cup_handle"],
    ["Bullish Rectangle", `${CP}rectangle`, "bull", true, "pattern:rectangle"],
    ["High Tight Flag", `${CP}high-tight-flag`, "bull", true, "pattern:high_tight_flag"],
    ["Bullish Falling Wedge", `${CP}falling-wedge`, "bull", true, "pattern:wedge"],
    ["Bullish Symmetrical Triangle", `${CP}symmetrical-triangle`, "bull", true, "pattern:triangle"],
    ["Ascending Channel Continuation", `${CP}ascending-channel`, "bull", true, "pattern:channel_continuation"],
    ["Bullish Measured Move", `${CP}measured-move`, "bull", true, "pattern:measured_move"],
    ["Bullish Staircase", `${CP}staircase`, "bull", true, "pattern:staircase"],
    ["Bullish Pipe Formation", `${CP}pipe`, "bull", true, "pattern:pipe"],
  ]),
  ...section("Classical chart patterns --- bearish continuation", "patterns", "C2", [
    ["Bear Flag", `${CP}bear-flag`, "bear", true, "pattern:flag"],
    ["Bearish Pennant", `${CP}bear-pennant`, "bear", true, "pattern:flag"],
    ["Descending Triangle", `${CP}descending-triangle`, "bear", true, "pattern:triangle"],
    ["Inverted Cup and Handle", `${CP}inverted-cup-and-handle`, "bear", true, "pattern:cup_handle"],
    ["Bearish Rectangle", `${CP}rectangle`, "bear", true, "pattern:rectangle"],
    ["Bearish Rising Wedge", `${CP}rising-wedge`, "bear", true, "pattern:wedge"],
    ["Bearish Symmetrical Triangle", `${CP}symmetrical-triangle`, "bear", true, "pattern:triangle"],
    ["Descending Channel Continuation", `${CP}descending-channel`, "bear", true, "pattern:channel_continuation"],
    ["Bearish Measured Move", `${CP}measured-move`, "bear", true, "pattern:measured_move"],
    ["Bearish Staircase", `${CP}staircase`, "bear", true, "pattern:staircase"],
    ["Bearish Pipe Formation", `${CP}pipe`, "bear", true, "pattern:pipe"],
  ]),
  ...section("Classical chart patterns --- bilateral and neutral", "patterns", "C2", [
    ["Symmetrical Triangle", `${CP}symmetrical-triangle`, "both", true, "pattern:triangle"],
    ["Broadening Formation", `${CP}broadening-formation`, "both", true, "pattern:broadening"],
    ["Megaphone Pattern", `${CP}broadening-formation`, "both", true, "pattern:broadening", "Broadening Formation"],
    ["Diamond Formation", `${CP}diamond`, "both", true, "pattern:diamond"],
    ["Rectangle Formation", `${CP}rectangle`, "both", true, "pattern:rectangle"],
    ["Ascending Channel", `${CP}ascending-channel`, "both", true, "pattern:channel"],
    ["Descending Channel", `${CP}descending-channel`, "both", true, "pattern:channel"],
    ["Horizontal Channel", `${CP}rectangle`, "both", true, "pattern:rectangle"],
    ["Ascending Broadening Wedge", `${CP}broadening-wedge`, "both", true, "pattern:broadening_wedge"],
    ["Descending Broadening Wedge", `${CP}broadening-wedge`, "both", true, "pattern:broadening_wedge"],
    ["Expanding Triangle", `${CP}broadening-formation`, "both", true, "pattern:broadening", "Broadening Formation"],
    ["Contracting Triangle", `${CP}symmetrical-triangle`, "both", true, "pattern:triangle", "Symmetrical Triangle"],
    ["Broadening Right-Angled Ascending Formation", `${CP}right-angled-broadening`, "both", true, "pattern:right_angled"],
    ["Broadening Right-Angled Descending Formation", `${CP}right-angled-broadening`, "both", true, "pattern:right_angled"],
  ]),
  ...section("Harmonic patterns (bullish and bearish variants)", "patterns", "C2", [
    ["AB=CD", `${HP}abcd-pattern`, "both", true, "pattern:abcd"],
    ["Alternate AB=CD", `${HP}abcd-pattern`, "both", true, "pattern:alt_abcd"],
    ["Gartley", `${HP}gartley`, "both", true, "pattern:gartley"],
    ["Bat", `${HP}bat`, "both", true, "pattern:bat"],
    ["Alternate Bat", `${HP}bat`, "both", true, "pattern:alt_bat"],
    ["Butterfly", `${HP}butterfly`, "both", true, "pattern:butterfly"],
    ["Crab", `${HP}crab`, "both", true, "pattern:crab"],
    ["Deep Crab", `${HP}crab`, "both", true, "pattern:deep_crab"],
    ["Shark", `${HP}shark`, "both", true, "pattern:shark"],
    ["Cypher", `${HP}cypher`, "both", true, "pattern:cypher"],
    ["5-0 Pattern", `${HP}five-zero-pattern`, "both", true, "pattern:five_zero"],
    ["Three Drives Pattern", `${HP}three-drives`, "both", true, "pattern:three_drives"],
  ]),
  ...section("SMC and ICT concepts", "smc", "C1", [
    ["Break of Structure (BOS)", `${SM}break-of-structure`, "both", false, "smc:structure"],
    ["Change of Character (CHoCH)", `${SM}change-of-character`, "both", false, "smc:structure"],
    ["Market Structure Shift (MSS)", `${SM}change-of-character`, "both", false, "ict:mss"],
    ["Bullish Order Block", `${SM}order-block`, "bull", true, "smc:ob"],
    ["Bearish Order Block", `${SM}order-block`, "bear", true, "smc:ob"],
    ["Bullish Fair Value Gap (FVG)", `${SM}fair-value-gap`, "bull", true, "smc:fvg"],
    ["Bearish Fair Value Gap", `${SM}fair-value-gap`, "bear", true, "smc:fvg"],
    ["Inverse Fair Value Gap (IFVG)", `${SM}inverse-fvg`, "both", true, "ict:ifvg"],
    ["Balanced Price Range (BPR)", `${SM}balanced-price-range`, "both", true, "ict:bpr"],
    ["Bullish Breaker Block", `${SM}breaker-block`, "bull", true, "ict:breaker"],
    ["Bearish Breaker Block", `${SM}breaker-block`, "bear", true, "ict:breaker"],
    ["Bullish Mitigation Block", `${SM}mitigation-block`, "bull", true, "ict:mitigation"],
    ["Bearish Mitigation Block", `${SM}mitigation-block`, "bear", true, "ict:mitigation"],
    ["Rejection Block", `${SM}rejection-block`, "both", true, "ict:rejection"],
    ["Propulsion Block", `${SM}propulsion-block`, "both", true, "ict:propulsion"],
    ["Liquidity Sweep", `${SM}liquidity-sweep`, "both", false, "smc:liquidity"],
    ["Liquidity Grab", `${SM}liquidity-sweep`, "both", false, "smc:liquidity", "Liquidity Sweep"],
    ["Buy-Side Liquidity", `${SM}liquidity`, "bear", false, "smc:liquidity"],
    ["Sell-Side Liquidity", `${SM}liquidity`, "bull", false, "smc:liquidity"],
    ["Equal Highs (EQH)", `${SM}equal-highs-lows`, "bear", false, "ict:eqh"],
    ["Equal Lows (EQL)", `${SM}equal-highs-lows`, "bull", false, "ict:eql"],
    ["Inducement", `${SM}inducement`, "both", false, "ict:inducement"],
    ["Displacement", `${SM}displacement`, "both", false, "ict:displacement"],
    ["Optimal Trade Entry (OTE)", `${SM}optimal-trade-entry`, "both", true, "ict:ote"],
    ["Premium and Discount Zones", `${SM}premium-and-discount`, "both", false, "smc:range"],
    ["Internal Range Liquidity", `${SM}range-liquidity`, "both", false, "ict:irl"],
    ["External Range Liquidity", `${SM}range-liquidity`, "both", false, "ict:erl"],
    ["Liquidity Void", `${SM}liquidity-void`, "both", false, "ict:void"],
    ["Volume Imbalance", `${SM}volume-imbalance`, "both", false, "ict:vi"],
    ["Power of Three (AMD)", `${SM}power-of-three`, "both", false, "ict:po3"],
    ["Judas Swing", `${SM}judas-swing`, "both", true, "ict:judas"],
    ["Turtle Soup", `${SM}turtle-soup`, "both", true, "ict:turtle"],
    ["ICT Silver Bullet Setup", `${SM}silver-bullet`, "both", true, "ict:silver_bullet"],
    ["Market Maker Buy Model", `${SM}market-maker-model`, "bull", false, "ict:mmm"],
    ["Market Maker Sell Model", `${SM}market-maker-model`, "bear", false, "ict:mmm"],
    ["Unicorn Model", `${SM}unicorn-model`, "both", true, "ict:unicorn"],
    ["Change in State of Delivery (CISD)", `${SM}change-in-state-of-delivery`, "both", false, "ict:cisd"],
  ]),
  ...section("Wyckoff structures", "cycles", "C4", [
    ["Accumulation", `${WY}wyckoff-accumulation`, "bull", false, "wy:accumulation"],
    ["Distribution", `${WY}wyckoff-distribution`, "bear", false, "wy:distribution"],
    ["Reaccumulation", `${WY}wyckoff-reaccumulation`, "bull", false, "wy:reaccumulation"],
    ["Redistribution", `${WY}wyckoff-redistribution`, "bear", false, "wy:redistribution"],
    ["Spring", `${WY}wyckoff-spring`, "bull", false, "wy:spring"],
    ["Upthrust (UT)", `${WY}wyckoff-upthrust`, "bear", false, "wy:upthrust"],
    ["Upthrust After Distribution (UTAD)", `${WY}wyckoff-upthrust`, "bear", false, "wy:utad"],
    ["Selling Climax (SC)", `${WY}wyckoff-climax`, "bull", false, "wy:climax"],
    ["Buying Climax (BC)", `${WY}wyckoff-climax`, "bear", false, "wy:climax"],
    ["Automatic Rally (AR)", `${WY}wyckoff-automatic-rally`, "bull", false, "wy:ar"],
    ["Automatic Reaction (AR)", `${WY}wyckoff-automatic-rally`, "bear", false, "wy:ar"],
    ["Secondary Test (ST)", `${WY}wyckoff-secondary-test`, "both", false, "wy:st"],
    ["Sign of Strength (SOS)", `${WY}wyckoff-sign-of-strength`, "bull", false, "wy:sos"],
    ["Sign of Weakness (SOW)", `${WY}wyckoff-sign-of-strength`, "bear", false, "wy:sos"],
    ["Last Point of Support (LPS)", `${WY}wyckoff-last-point-of-support`, "bull", false, "wy:lps"],
    ["Last Point of Supply (LPSY)", `${WY}wyckoff-last-point-of-support`, "bear", false, "wy:lps"],
    ["Jump Across the Creek (JAC)", `${WY}wyckoff-jump-across-the-creek`, "bull", false, "wy:jac"],
    ["Back Up to the Creek (BUC)", `${WY}wyckoff-jump-across-the-creek`, "bull", false, "wy:buc"],
    ["Preliminary Support (PS)", `${WY}wyckoff-preliminary-support`, "bull", false, "wy:ps"],
    ["Preliminary Supply (PSY)", `${WY}wyckoff-preliminary-support`, "bear", false, "wy:ps"],
  ]),
  ...section("Elliott Wave patterns", "cycles", "C5", [
    ["Five-Wave Impulse", `${EW}five-wave-impulse`, "both", false, "ew:impulse"],
    ["ABC Correction", `${EW}abc-correction`, "both", false, "ew:abc"],
    ["Zigzag Correction", `${EW}zigzag-correction`, "both", false, "ew:zigzag"],
    ["Double Zigzag", `${EW}double-zigzag`, "both", false, "ew:double_zigzag"],
    ["Triple Zigzag", `${EW}double-zigzag`, "both", false, "ew:triple_zigzag"],
    ["Regular Flat", `${EW}regular-flat`, "both", false, "ew:regular_flat"],
    ["Expanded Flat", `${EW}expanded-flat`, "both", false, "ew:expanded_flat"],
    ["Running Flat", `${EW}running-flat`, "both", false, "ew:running_flat"],
    ["Contracting Triangle", `${EW}elliott-triangle`, "both", false, "ew:contracting_triangle"],
    ["Expanding Triangle", `${EW}elliott-triangle`, "both", false, "ew:expanding_triangle"],
    ["Barrier Triangle", `${EW}elliott-triangle`, "both", false, "ew:barrier_triangle"],
    ["Running Triangle", `${EW}elliott-triangle`, "both", false, "ew:running_triangle"],
    ["Leading Diagonal", `${EW}leading-diagonal`, "both", false, "ew:leading_diagonal"],
    ["Ending Diagonal", `${EW}ending-diagonal`, "both", false, "ew:ending_diagonal"],
    ["Double Three (WXY)", `${EW}double-three`, "both", false, "ew:double_three"],
    ["Triple Three (WXYXZ)", `${EW}double-three`, "both", false, "ew:triple_three"],
    ["Extended Impulse", `${EW}extended-impulse`, "both", false, "ew:extended_impulse"],
    ["Truncated Fifth Wave", `${EW}truncated-fifth`, "both", false, "ew:truncated_fifth"],
  ]),
  ...section("Gap patterns", "priceaction", "C3", [
    ["Common Gap", `${GP}common-gap`, "both", false, "pa:common_gap"],
    ["Breakaway Gap", `${GP}breakaway-gap`, "both", false, "pa:breakaway_gap"],
    ["Runaway Gap", `${GP}runaway-gap`, "both", false, "pa:runaway_gap"],
    ["Measuring Gap", `${GP}runaway-gap`, "both", false, "pa:runaway_gap", "Runaway Gap"],
    ["Exhaustion Gap", `${GP}exhaustion-gap`, "both", false, "pa:exhaustion_gap"],
    ["Island Reversal Gap", `${CP}island-reversal`, "both", false, "pattern:island"],
    ["Gap Up", `${GP}gap-up-and-gap-down`, "bull", false, "pa:gap"],
    ["Gap Down", `${GP}gap-up-and-gap-down`, "bear", false, "pa:gap"],
    ["Gap and Go", `${GP}gap-and-go`, "both", true, "pa:gap_and_go"],
    ["Gap Fill", `${GP}gap-fill`, "both", false, "pa:gap_fill"],
    ["Gap Fade", `${GP}gap-fade`, "both", true, "pa:gap_fade"],
  ]),
  ...section("Additional price-action setups", "priceaction", "C3", [
    ["ABCD Pattern", `${HP}abcd-pattern`, "both", true, "pattern:abcd", "AB=CD"],
    ["Wolfe Wave", `${PA}wolfe-wave`, "both", true, "pa:wolfe"],
    ["Ross Hook", `${PA}ross-hook`, "both", true, "pa:ross_hook"],
    ["Darvas Box", `${PA}darvas-box`, "both", true, "pa:darvas"],
    ["Opening Range Breakout (ORB)", `${PA}opening-range-breakout`, "both", true, "pa:orb"],
    ["Initial Balance Breakout", `${PA}initial-balance-breakout`, "both", true, "pa:ib"],
    ["NR4 (Narrow Range 4)", `${PA}narrow-range`, "both", false, "pa:nr4"],
    ["NR7 (Narrow Range 7)", `${PA}narrow-range`, "both", false, "pa:nr7"],
    ["Inside Day", `${PA}inside-inside`, "both", false, "pa:inside_bar"],
    ["Outside Day", `${PA}outside-inside`, "both", false, "pa:outside_bar"],
    ["Inside-Inside Pattern", `${PA}inside-inside`, "both", true, "pa:inside_inside"],
    ["Outside-Inside Pattern", `${PA}outside-inside`, "both", true, "pa:outside_inside"],
    ["Volatility Contraction Pattern (VCP)", `${PA}volatility-contraction-pattern`, "bull", true, "pa:vcp"],
    ["Bull Trap", `${PA}bull-and-bear-trap`, "bear", true, "pa:bull_trap"],
    ["Bear Trap", `${PA}bull-and-bear-trap`, "bull", true, "pa:bear_trap"],
    ["Failed Breakout", `${PA}bull-and-bear-trap`, "bear", true, "pa:bull_trap", "Bull Trap"],
    ["Failed Breakdown", `${PA}bull-and-bear-trap`, "bull", true, "pa:bear_trap", "Bear Trap"],
    ["Breakout and Retest", `${PA}breakout-and-retest`, "bull", true, "pa:break_retest"],
    ["Breakdown and Retest", `${PA}breakout-and-retest`, "bear", true, "pa:break_retest"],
    ["Support Resistance Flip", `${PA}support-resistance-flip`, "both", true, "pa:sr_flip"],
    ["Trendline Breakout", `${PA}trendline-break`, "bull", true, "pa:trendline_break"],
    ["Trendline Breakdown", `${PA}trendline-break`, "bear", true, "pa:trendline_break"],
    ["Higher High and Higher Low", `${SM}market-structure`, "bull", false, "pa:hhhl"],
    ["Lower High and Lower Low", `${SM}market-structure`, "bear", false, "pa:hhhl"],
    ["Liquidity Sweep and Reclaim", `${SM}liquidity-sweep`, "both", true, "smc:liquidity"],
    ["Compression Breakout", `${PA}compression-breakout`, "both", true, "pa:compression"],
    ["First Pullback", `${PA}first-pullback`, "both", true, "pa:first_pullback"],
    ["Second Entry Pattern", `${PA}second-entry`, "both", true, "pa:second_entry"],
    ["Three Pushes Up", `${PA}three-pushes`, "bear", true, "pa:three_pushes"],
    ["Three Pushes Down", `${PA}three-pushes`, "bull", true, "pa:three_pushes"],
  ]),
];

// ---------------------------------------------------------------- links for today's engines

/** The chart pattern families detected (chartPatterns.ts PATTERN_KEYS and morePatterns.ts MORE_PATTERN_KEYS): bull and bear pages. */
const PATTERN_LEARN: Record<string, { bull: string; bear: string }> = {
  head_shoulders: { bull: `${CP}inverse-head-and-shoulders`, bear: `${CP}head-and-shoulders` },
  double: { bull: `${CP}double-bottom`, bear: `${CP}double-top` },
  triple: { bull: `${CP}triple-bottom`, bear: `${CP}triple-top` },
  rectangle: { bull: `${CP}rectangle`, bear: `${CP}rectangle` },
  triangle: { bull: `${CP}symmetrical-triangle`, bear: `${CP}symmetrical-triangle` },
  wedge: { bull: `${CP}falling-wedge`, bear: `${CP}rising-wedge` },
  // The engine trades a descending channel's breakout up and an ascending channel's breakdown
  channel: { bull: `${CP}descending-channel`, bear: `${CP}ascending-channel` },
  flag: { bull: `${CP}bull-flag`, bear: `${CP}bear-flag` },
  cup_handle: { bull: `${CP}cup-and-handle`, bear: `${CP}inverted-cup-and-handle` },
  // Phase C2 (morePatterns.ts)
  rounding: { bull: `${CP}rounding-bottom`, bear: `${CP}rounding-top` },
  v_reversal: { bull: `${CP}v-shaped-reversal`, bear: `${CP}v-shaped-reversal` },
  island: { bull: `${CP}island-reversal`, bear: `${CP}island-reversal` },
  adam_eve: { bull: `${CP}adam-and-eve`, bear: `${CP}adam-and-eve` },
  bump_run: { bull: `${CP}bump-and-run-reversal`, bear: `${CP}bump-and-run-reversal` },
  quasimodo: { bull: `${CP}quasimodo`, bear: `${CP}quasimodo` },
  one_two_three: { bull: `${CP}one-two-three-reversal`, bear: `${CP}one-two-three-reversal` },
  sfp: { bull: `${CP}swing-failure-pattern`, bear: `${CP}swing-failure-pattern` },
  complex_hs: { bull: `${CP}complex-head-and-shoulders`, bear: `${CP}complex-head-and-shoulders` },
  high_tight_flag: { bull: `${CP}high-tight-flag`, bear: `${CP}high-tight-flag` },
  channel_continuation: { bull: `${CP}ascending-channel`, bear: `${CP}descending-channel` },
  measured_move: { bull: `${CP}measured-move`, bear: `${CP}measured-move` },
  staircase: { bull: `${CP}staircase`, bear: `${CP}staircase` },
  pipe: { bull: `${CP}pipe`, bear: `${CP}pipe` },
  broadening: { bull: `${CP}broadening-formation`, bear: `${CP}broadening-formation` },
  broadening_wedge: { bull: `${CP}broadening-wedge`, bear: `${CP}broadening-wedge` },
  right_angled: { bull: `${CP}right-angled-broadening`, bear: `${CP}right-angled-broadening` },
  diamond: { bull: `${CP}diamond`, bear: `${CP}diamond` },
  abcd: { bull: `${HP}abcd-pattern`, bear: `${HP}abcd-pattern` },
  alt_abcd: { bull: `${HP}abcd-pattern`, bear: `${HP}abcd-pattern` },
  gartley: { bull: `${HP}gartley`, bear: `${HP}gartley` },
  bat: { bull: `${HP}bat`, bear: `${HP}bat` },
  alt_bat: { bull: `${HP}bat`, bear: `${HP}bat` },
  butterfly: { bull: `${HP}butterfly`, bear: `${HP}butterfly` },
  crab: { bull: `${HP}crab`, bear: `${HP}crab` },
  deep_crab: { bull: `${HP}crab`, bear: `${HP}crab` },
  shark: { bull: `${HP}shark`, bear: `${HP}shark` },
  cypher: { bull: `${HP}cypher`, bear: `${HP}cypher` },
  five_zero: { bull: `${HP}five-zero-pattern`, bear: `${HP}five-zero-pattern` },
  three_drives: { bull: `${HP}three-drives`, bear: `${HP}three-drives` },
};

/** A pattern family's /learn page for one side; `name` ("Ascending triangle breakout") picks a triangle's own page. */
export function learnForPattern(key: string, side: "bull" | "bear", name = ""): string | null {
  if (key === "triangle") {
    if (/ascending/i.test(name)) return `${CP}ascending-triangle`;
    if (/descending/i.test(name)) return `${CP}descending-triangle`;
  }
  if (key === "flag" && /pennant/i.test(name)) return side === "bull" ? `${CP}bull-pennant` : `${CP}bear-pennant`;
  return PATTERN_LEARN[key]?.[side] ?? null;
}

/** The family's main page, for the drawer's row (the bearish form's, as the catalogue lists tops first). */
export function learnForPatternFamily(key: string): string | null {
  return PATTERN_LEARN[key]?.bear ?? null;
}

const SMC_PART_LEARN: Record<string, string> = {
  ob: `${SM}order-block`,
  fvg: `${SM}fair-value-gap`,
  structure: `${SM}market-structure`,
  liquidity: `${SM}liquidity-sweep`,
  range: `${SM}premium-and-discount`,
  setup: `${SM}order-block`,
};

/** The /learn page of a part of the SMC study (studyParts.ts SMC_PARTS). */
export function learnForSmcPart(key: string): string | null {
  return SMC_PART_LEARN[key] ?? null;
}

/** The /learn page of an ICT concept the SMC drawer draws (src/lib/quant/ict.ts keys). */
export function learnForIct(key: string): string | null {
  return CATALOGUE.find((e) => e.detector === `ict:${key}`)?.learn ?? null;
}

/** A signal's /learn page: its pattern's for a pattern signal, its setup's for an SMC one. */
export function learnForSignal(sig: { source?: string; ict_key?: string; pa_key?: string; pattern_key?: string; setup?: string; action?: string; direction?: string; pattern?: string }): string | null {
  const bull = sig.action === "BUY" || sig.direction === "LONG";
  if (sig.ict_key) return learnForIct(sig.ict_key);
  if (sig.pa_key) return learnForPriceAction(sig.pa_key);
  if (sig.source === "SMC") return sig.setup === "FVG" ? `${SM}fair-value-gap` : `${SM}order-block`;
  if (sig.pattern_key) return learnForPattern(sig.pattern_key, bull ? "bull" : "bear", sig.pattern || "");
  return null;
}

/** The /learn page of a price action or gap detector (priceAction.ts PA_KEYS): its catalogue entry's. */
export function learnForPriceAction(key: string): string | null {
  return CATALOGUE.find((e) => e.detector === `pa:${key}`)?.learn ?? null;
}

/** The /learn page of a Wyckoff detector (wyckoff.ts WY_KEYS): its catalogue entry's. */
export function learnForWyckoff(key: string): string | null {
  return CATALOGUE.find((e) => e.detector === `wy:${key}`)?.learn ?? null;
}

/** The /learn page of an Elliott count (elliott.ts EW_KEYS): its catalogue entry's. */
export function learnForElliott(key: string): string | null {
  return CATALOGUE.find((e) => e.detector === `ew:${key}`)?.learn ?? null;
}

/** Every /learn path this file links to (the registry test checks each exists). */
export function allLearnLinks(): string[] {
  const out = new Set<string>(CATALOGUE.map((e) => e.learn));
  for (const v of Object.values(PATTERN_LEARN)) [v.bull, v.bear].forEach((p) => out.add(p));
  for (const v of Object.values(SMC_PART_LEARN)) out.add(v);
  [`${CP}ascending-triangle`, `${CP}descending-triangle`, `${CP}bull-pennant`, `${CP}bear-pennant`].forEach((p) => out.add(p));
  return [...out];
}
