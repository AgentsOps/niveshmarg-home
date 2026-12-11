# /go/chart for traders: full pattern coverage, dedicated drawers and trader tools

Status: Phase A built on 2026-12-11. The rail has its own drawers for Smart Money Concepts, Chart
patterns, Key levels and Exchange sessions. The entry arrows moved to Live signals. The registry
(`src/lib/quant/registry.ts`, checked by `tests/gochart/registry.test.ts`) covers all 201
catalogue entries, 39 of them detected today. /learn links are in the drawers, signals and
glossary.

Phase B built on 2026-12-11:
- A trader bar above the chart: trend chips for 5m, 15m, 1h, 4h and 1D
  (`src/lib/quant/trend.ts`, `/api/gochart/mtf/<id>`), then the market context
  (`src/server/market/context.ts`, `/api/gochart/context/<id>`). Crypto: the live 24h ticker,
  then futures funding, OI and L/S. Metals: day change, range against the ATR, live spread and
  market hours.
- An Alerts drawer: price, signal and pattern alerts, checked in the browser.
- A Position size drawer (`src/lib/gochart/sizing.ts`): costs included, with the plan as a
  draggable GoCharting order line with SL and TP.
- On Live signal cards: a "Trend agrees N/5" badge and "Size it" / "Alert" buttons.

Departures from §5:
- Funding, OI and L/S come from server REST (cached a minute), not the markPrice stream.
- Funding, OI and L/S are hidden where fapi.binance.com is unreachable, as from the dev machine.
- OANDA's order step is assumed to be whole units; to verify on the account.

Phase C1 built on 2026-12-11:
- All 26 SMC / ICT catalogue entries smc.ts lacked are detected, by 23 causal detectors in
  `src/lib/quant/ict.ts`. They sit beside smc.ts, which is unchanged, so parity holds.
- The SMC route carries them as `ict`.
- The SMC drawer has an "ICT concepts" section in four groups: Structure, Zones, Liquidity, and
  Setups and models.
  - Each concept has its own switch, with its count over the last 150 bars and a /learn link.
  - Five are on by default: MSS, breakers, EQH, EQL and OTE.
- The 11 trading concepts have backtested win rates. Their latest trades (from the last 50
  bars, up to 6) are listed in Live signals.
- Tests: `tests/gochart/ict.test.ts` has hand-built cases with near-misses, causality on four
  recorded sets, and the time budget (about 50 ms on 1500 bars).
- The registry counts 65 of 201 entries detected.

Still to know about C1:
- Volume imbalances need a market that gaps, so they show on gold and silver, not on 24/7
  crypto.
- Market maker models, Power of Three and inducement are rule-of-thumb readings, labelled
  "possible".
- Session concepts use New York time.

Phase C2 built on 2026-12-11:
- All 58 classical and harmonic catalogue entries without a detector now have one: 17 classical
  detectors in `src/lib/quant/classical.ts` and 12 harmonics in `src/lib/quant/harmonics.ts`.
  - They run on their own causal engine, `src/lib/quant/patternScan.ts`, beside
    chartPatterns.ts, which is unchanged, so parity holds.
  - Adam & Eve name the shapes of the double tops and bottoms the classic engine finds. They
    trade as those doubles, so they have no signals of their own.
  - Horizontal Channel maps to the existing rectangle.
- `src/lib/quant/morePatterns.ts` builds their chart items, signals and trade outcomes in the
  classic shape.
  - The patterns route merges them with the classic payload.
  - Win rates are backtested on 1500 bars with the classic ones.
  - Live signals lists them with their /learn pages.
- The Chart patterns drawer has a switch per pattern in four groups (Reversals, Continuations,
  Broadening and diamonds, Harmonics), each with its count and win rate.
  - Common ones start off: swing failures, AB=CD, measured moves, 1-2-3s, staircases, pipes,
    channel continuations and Adam & Eve.
- Tests: `tests/gochart/morePatterns.test.ts` has hand-built cases with near-misses, causality on
  four recorded sets, and the time budget (under 100 ms on 1500 bars).
- The registry counts 124 of 201 entries detected.

Still to know about C2:
- The textbooks describe these patterns by eye, so each needed a concrete rule. Each rule is
  written above its detector.
- Heights are measured in ATRs. The high tight flag's pole is 8 ATR, not the textbook's 90% gain.
- Island reversals need a market that gaps, so they show on gold and silver, not on 24/7 crypto.
- Bats and Crabs are rare by design and did not appear on the recorded crypto candles.
- Some detectors are weak edges: on BTC 15m, swing failures and AB=CD win under a quarter of
  their backtested trades. The drawer shows this.
- A pattern's last swing is confirmed 5 bars after it forms. A breakout that has run more than
  half the pattern's height by then is skipped, as with the classic patterns.

Phase C3 built on 2026-12-11:
- All 40 gap and price-action catalogue entries without a detector now have one, in
  `src/lib/quant/priceAction.ts` (30 detector keys). It runs on patternScan.ts: each rule is written
  for its bearish form and mirrored for the bullish one.
  - ABCD maps to the C2 harmonic AB=CD, Island Reversal Gap to the C2 island, Measuring Gap to
    runaway gaps, and Liquidity Sweep and Reclaim stays with SMC liquidity.
  - Bull and bear traps port edge's failed-breakout detector, which the port had left out. A
    breakout of a recent swing high or low, or of a triangle, rectangle, wedge or double, is a trap
    when it closes back inside within 1–3 bars on 1.2 times the 20-bar volume.
- The shared study payload (events, counts, signals, win rates) moved from ict.ts into
  `src/lib/quant/studyEvents.ts`. ICT and price action both use it. ICT's output is unchanged.
- Route `/api/gochart/priceaction/<id>`, a "Price action & gaps" rail drawer with a switch, count
  and win rate per setup in five groups, signals in Live signals (source PRICE_ACTION, win-rate key
  `PA:<key>`, /learn links), and a "Price action signals" choice for signal alerts.
- 19 setups trade. Entry is the signal bar's close. The stop is the setup's invalidation plus
  0.1 ATR, with risk from 0.3 to 3 ATR. The target is the setup's own if it is at least 1R away,
  else 2R. NR4/NR7, inside and outside bars, swing labels and the gaps other than gap and go and
  gap fade are context only.
- Context marks and the commoner trend setups start off in the drawer.
- Tests: `tests/gochart/priceAction.test.ts` has hand-built cases with near-misses, causality on
  four recorded sets, the payload, and the time budget (about 200 ms on 1500 bars).
- The registry counts 164 of 201 entries detected.

Still to know about C3:
- Gaps need a market that gaps. On Binance each candle opens at the last close, so crypto shows
  almost none; gold and silver gap over the weekend and the daily break.
- Opening range (first 30 minutes) and initial balance (first hour) use the UTC day, as crypto has
  no session open. They need bars of 15 minutes or less (ORB) and 30 minutes or less (IB).
- These are weak edges on their own. On the recorded crypto candles most setups won about 30–50%
  of their backtested trades, mostly at 2R. The drawer shows each rate.

Phase C4 built on 2026-12-11:
- All 20 Wyckoff catalogue entries now have a detector, in `src/lib/quant/wyckoff.ts` (15 keys).
  It follows one trading range at a time on patternScan.ts, written for the top and mirrored for
  the bottom:
  - the climax: a new 50-bar extreme on a bar of 1.5 ATR and twice the 20-bar volume, after a run
    of 5 ATR in 40 bars;
  - the automatic rally or reaction of 3 ATR, which fixes the range (3–12 ATR tall), with the
    preliminary support or supply before the climax;
  - secondary tests on less volume, springs and upthrusts (back inside within 3 bars; a later,
    deeper one is the UTAD), and the LPS / LPSY after them;
  - the break (JAC, or the break of the ice), then SOS / SOW and the back-up.
- A range is named when it resolves. A break the far side of the climax is a possible
  accumulation or distribution. Leaving through the climax side (4 closes, or half the range) is
  a possible reaccumulation or redistribution. A break before any secondary test drops the range.
- Each range gets a quality from what was seen in it (tests, an upthrust or spring, the LPS),
  following section 2's rule for subjective patterns.
- Context only, as section 4 says: no signals and no win rates.
- Route `/api/gochart/cycles/<id>` and a "Market cycles" rail drawer with a switch and count per
  structure and event. Elliott waves join both in C5.
- Tests: `tests/gochart/wyckoff.test.ts` has a hand-built distribution read in order (BC, AR, ST,
  UT, LPSY, the break, SOW, the back-up), its mirror as an accumulation, near-misses (no climax
  volume; no secondary test), causality on four recorded sets and the time (about 25 ms on 1500
  bars).
- The registry counts 184 of 201 entries detected. Only Elliott's are left.

Still to know about C4:
- Wyckoff ranges are rare by design: 0 to 5 per 1500 bars on the recorded candles, with more
  climaxes and reactions than finished ranges.
- A range's phase A events (climax, reaction) are named by the trend they stop, so a
  reaccumulation's start reads BC and AR (reaction). That is the same naming Wyckoff's
  reaccumulation schematics use.
- Volume on gold and silver is OANDA's tick count, a proxy for traded size.

Phase C5 built on 2026-12-11:
- All 18 Elliott catalogue entries now have a detector, in `src/lib/quant/elliott.ts` (18 keys).
  It is a rule-checked counter on the confirmed 5-bar swings (patternScan.ts), written for an
  uptrend and run on both orientations.
  - Motive waves: impulse, extended impulse and truncated fifth, plus leading and ending diagonals.
    The usual rules hold: wave 2 never passes the start, wave 3 is never the shortest, and wave 4
    stays clear of wave 1 except in diagonals.
  - Corrections: zigzag, regular, expanded and running flats, and other ABCs. Combinations of two
    or three corrections are double or triple zigzags when all are zigzags, else double or triple
    threes.
  - Triangles: contracting, barrier, running and expanding.
  - Expanding Triangle now maps to its own Elliott detector, not the C2 broadening pattern.
- Each count's quality comes from how close its ratios sit to the usual Fibonacci ones. Each is
  labelled "possible", and several can fit the same swings.
- Context only, as section 4 says: no signals.
- The Market cycles drawer has three Elliott groups (motive waves, corrections, triangles) beside
  Wyckoff's. A count is drawn through its swings with their wave numbers or letters, the name at
  the end. Its arrow gives the trend it belongs to.
  - The payload is `src/lib/quant/cycles.ts`, which merges Wyckoff and Elliott for
    `/api/gochart/cycles/<id>`.
  - The plain ABC and the commoner flats start off.
- Tests: `tests/gochart/elliott.test.ts` has a hand-built impulse, zigzag, flats, double zigzag
  and triangle, plus near-misses: wave 4 entering wave 1, wave 3 the shortest, a correction
  without an uptrend before it. It also checks the mirror, causality on four recorded sets, the
  drawn paths, and the time (about 10–25 ms on 1500 bars).
- The registry counts all 201 entries detected. Phase C is complete.

Still to know about C5:
- Elliott counting is subjective. These are rule-checked shapes on one degree of swing (5 bars),
  not a full multi-degree count, and the drawer says that several readings can fit.
- On the recorded candles there are about 25 to 50 counts per 1500 bars (14 on 500 daily bars),
  mostly zigzags and ABCs.
- A count is known only when its last swing is confirmed, 5 bars after it.

Phase D built on 2026-12-11, calendar and correlation only (owner's call). VWAP, the watchlist and
signal history on the chart are left out.
- **Economic calendar.**
  - Route `/api/gochart/calendar` (`src/server/market/calendar.ts`) reads ForexFactory's weekly
    JSON and keeps it an hour. After a failed refresh it serves the last copy marked stale and
    retries 5 minutes later.
  - `ECONOMIC_CALENDAR_URL` points it at another feed, or turns it off when empty. The feed is
    unofficial with no stated terms, as noted in section 6. The drawer says so and asks to check
    important releases at their source.
  - An "Economic calendar" rail drawer filters by currency (USD, majors or all) and impact (high,
    high and medium, or all), and lists the week by day with forecast, previous and a countdown.
    The next event is outlined.
  - With "Mark on the chart" (on by default: USD, high impact) each release time is a dashed
    vertical line in its impact's colour. Events published together share one line ("USD Core
    CPI m/m +3").
  - The rail's dot lights when high-impact USD news is under an hour away.
  - Live signals cards get a "News" warning when high-impact USD news falls within 30 minutes of
    the signal, or within the next 30 minutes while the signal is active.
- **Correlation.**
  - Route `/api/gochart/correlation/<id>` (`src/server/market/correlation.ts`, maths in
    `src/lib/quant/correlation.ts`) compares the chart's instrument with the other four. It gives
    the 30- and 90-day correlation of daily log returns, the 30-day correlation over the last 90
    days, and the last 500 returns at the chart's interval, from closed candles, kept 5 minutes.
  - Bars are matched by the period their middle falls in, so the venues' different bar opens
    line up. Gold and silver's weekend gap makes crypto's Friday-to-Monday move one return.
  - The "Correlation" drawer shows a table with a small rolling line per instrument. Clicking a
    row switches the chart to it, as the symbol search does.
  - An instrument whose candles can't be had (metals without an OANDA token) shows the reason.
  - GoCharting's compare overlay was not looked at.
- The suite now also tears down the Market cycles and Price action drawers on unmount; C3 and C4
  had left them out.
- Tests: `tests/gochart/calendarCorrelation.test.ts` covers parsing, filters, the 30-minute
  window, countdowns, the hour cache with stale fallback, turning the calendar off, Pearson edge
  cases, period matching with offset opens and weekend gaps, the rolling window, and the
  correlation route's rows (with the metals' reason).

After Phase D, on the owner's requests (2026-12-11):
- The trader bar above the chart is gone: its trend and market context are a "Market info" drawer
  behind an info icon at the foot of the rail (`src/gochart/features/marketInfo.ts`), one row
  per timeframe with its reasons written out. It still loads with the drawer closed, as Live
  signals use the trend. The chart has its full height back.
- Below it, "Reset settings" opens no drawer: after a confirmation it forgets the saved
  settings (what the study drawers draw, calendar filters, position size, alert sound, open
  drawer) and reloads (`src/gochart/features/resetSettings.ts`). Alerts, their log, recent
  symbols and GoCharting's own settings are kept.
- The Glossary grew from 36 to 99 terms with groups for ICT concepts, price action & gaps,
  chart & harmonic patterns, Wyckoff, Elliott wave, and market info & calendar, each term in
  its chart colour with its /learn page where there is one.
- New icons for Smart Money Concepts, Chart patterns, Price action & gaps and Position size;
  drawer headings are uppercase.

The plan's phases are done. Still kept for later: liquidation heatmaps, paper trading, alerts
that fire with every chart tab closed; and from D, VWAP, the watchlist and signal history.

Follows the GoCharting port (docs/plans/gocharting-nextjs-port.md, Phases 0–2 done). Same rules:
free data only, no database, Binance prices straight from the browser, heavy maths on our
server with the frame cache we already have.

## 1. What we are adding

1. **Every non-candlestick pattern in `docs/trading_pattern_catalogue.md` detected on the chart.**
   That is 201 entries (313 minus 112 candlesticks), many of them aliases or bull and bear
   twins of each other. Each detection links to its /learn page.
2. **Dedicated drawers in the right rail**: Smart Money Concepts, Chart patterns, Key levels and
   Exchange sessions each get their own icon. Today they share one Studies panel. The new
   families (harmonics, Wyckoff, Elliott, price action and gaps) get drawers too (section 3).
3. **Must-haves**: alerts, position size calculator, multi-timeframe trend strip, market context
   bar.
4. **Nice-to-haves**: economic calendar, anchored and session VWAP, watchlist, signal history on
   the chart, correlation.

**Later, not now:** liquidation heatmaps, paper trading, alerts that fire with every chart tab
closed (those need storage and push or Telegram).

## 2. Coverage today against the catalogue

| Catalogue section | Entries | Detected today | New work |
|---|---|---|---|
| Classical chart patterns | 73 | about 28 (H&S, double, triple, rectangle, triangles, wedges, channels, flags and pennants, cup and handle, in their bull and bear forms) | 45: rounding, V, diamond, island, the four Adam/Eve variants, bump and run, broadening family, quasimodo, 1-2-3, swing failure, complex H&S, high tight flag, measured move, staircase, pipe, horizontal channel, the continuation-or-reversal label from the prior trend |
| Harmonic patterns | 12 | 0 | all 12 (one XABCD engine, a ratio table for each pattern) |
| SMC and ICT | 37 | about 10 (BOS, CHoCH, order blocks, FVGs, liquidity sweeps, buy- and sell-side liquidity, premium / discount) | 27: MSS, IFVG, BPR, breaker, mitigation, rejection and propulsion blocks, EQH / EQL, inducement, displacement, OTE, internal / external range liquidity, liquidity void, volume imbalance, Power of Three, Judas swing, turtle soup, Silver Bullet, Market Maker buy / sell models, Unicorn, CISD |
| Wyckoff | 20 | 0 | all 20 (event detector plus schematic and phase labels) |
| Elliott Wave | 18 | 0 | all 18 (rule-checked wave counter) |
| Gaps | 11 | 0 | all 11 |
| Price action | 30 | 0 (edge's failed-breakout detector was left out in Phase 2) | all 30 |

Edge has no detectors for any of the new work (its `strategy_setups.py` only filters the SMC and
pattern detectors we already ported), so there's no Python to match. Section 6 says how these are
tested instead.

### Honest limits to keep in the UI
- **Subjective patterns** (Elliott counts, Wyckoff schematics, Adam/Eve shapes, Market Maker
  models) are heuristic. They're drawn as "possible" with a quality score, never as certain.
- **Gaps barely happen on crypto**, which trades 24/7 (the catalogue says so too). Gold and
  silver have the weekend and the daily break, so gaps show up there. On crypto the detector
  runs but will rarely fire.
- **Volume on gold and silver is OANDA's tick count** (number of price changes), not traded
  size. Wyckoff and volume-based rules use it as a proxy on metals and say so.

## 3. The rail and its drawers

Today's rail: Studies, Live signals, Glossary. Proposed rail, top to bottom:

| Icon | Drawer | What's in it |
|---|---|---|
| Watchlist | Watchlist | The 5 instruments: last price, 24h %, a small trend line, the trend strip's verdict. Click switches the chart. |
| Live signals | Live signals | Signals from every family, with sizing, alerts and the entry arrows switch (moved here from Studies). |
| SMC | Smart Money Concepts | Structure, zones, liquidity, ICT setups. One switch per concept, with the track record. |
| Chart patterns | Chart patterns | Two sections: Classical and Harmonic. |
| Wyckoff & Elliott | Market cycles | Wyckoff events, schematic and phases; Elliott count and corrections. |
| Price action | Price action & gaps | The 30 setups and 11 gap types. |
| Key levels | Key levels | Prior month / week / day / session highs and lows (from Studies). |
| Exchange time | Exchange sessions | Session boxes, plus open / closed and countdown for each exchange (from Studies). |
| Calendar | Economic calendar | This week's events, with countdowns. |
| Alerts | Alerts | Every alert, on or off, for all 5 instruments. |
| Calculator | Position size | Standalone calculator; also opened from a signal. |
| Glossary | Glossary | As today, plus links to /learn. |

That's 12 icons, about 530 px of rail. It fits a 1080p screen; on shorter windows the rail scrolls.

**Every pattern drawer works the same way:**
- a master switch and a switch for each pattern;
- a count, and a list of what's on the chart (click scrolls the chart to it);
- a "Learn" link to `/learn/<category>/<slug>`;
- a backtested win rate for each pattern that trades.

Data loads only while a drawer's master switch is on. One route per drawer:
`/api/gochart/smc`, `/patterns` (classical plus harmonic), `/cycles` (Wyckoff plus Elliott) and
`/priceaction` (price action plus gaps). Each is cached per frame, as today.

## 4. One pattern registry

`src/lib/quant/registry.ts` holds one row per catalogue entry:
- the catalogue name and its aliases;
- the detector key and the variant (bull / bear);
- the drawer;
- the /learn slug (or the closest page);
- whether it trades (gives entry / stop / target) or is context only.

The catalogue says to keep detection apart from trade generation, so:
- **Trades:** the classical patterns, harmonics, SMC setups (OB retest, FVG, turtle soup, Silver
  Bullet, Unicorn, OTE), and the breakout and failure setups in price action (ORB, IB, Darvas,
  VCP, traps, retests, compression, first pullback, second entry, three pushes, Wolfe, Ross hook).
- **Context only (drawn, no signal):** Wyckoff events and phases, Elliott counts, HH/HL and
  LH/LL labels, premium / discount, liquidity pools, NR4 / NR7, inside / outside days, gaps
  except gap and go and gap fade.

A test reads `docs/trading_pattern_catalogue.md` and fails if any non-candlestick entry has no
registry row. That's how "we have all of them" stays true.

**Mismatch with /learn:** some catalogue entries have no /learn page of their own. Examples are
Alternate Bat, Deep Crab, Triple Zigzag, Barrier Triangle, UTAD, BUC, NR4 / NR7 and the Adam/Eve
variants. For those I'd link to the closest page (Bat, Crab, Zigzag, Elliott triangle, Upthrust,
Jump Across the Creek, Narrow range, Adam and Eve) rather than write new /learn pages now.

## 5. Must-haves

### 5.1 Alerts
- **Kinds:**
  - price crosses a value;
  - price touches a key level or zone (right-click it on the chart);
  - a new signal (any, or only some families or setups);
  - a pattern detected;
  - an economic event in 15 minutes.
- **Delivery:** browser notification (permission asked on the first alert), a sound and a toast.
- **Where they run:** stored in localStorage. They run in any open /go/chart tab, for all 5
  instruments, not just the one on screen. The tab subscribes to the other crypto symbols'
  `@aggTrade` on the connection it already has, and to the metals' SSE.
- Before building, I'll check whether GoCharting has its own price alerts. If it does, ours
  cover only what it can't (signals, patterns, levels, events).

### 5.2 Position size calculator
- **Inputs:** account size, risk % or a fixed amount, entry, stop and target. Entry, stop and
  target can be typed, taken from a signal ("Size it") or dragged on the chart.
- **Outputs:**
  - quantity, rounded down to Binance's lot step (from `exchangeInfo`) or OANDA's units;
  - notional value and margin at a chosen leverage;
  - round-trip fees at our cost rule (0.07% a side for crypto, 0.05% for metals);
  - money at risk, reward:risk after fees, and the break-even price.
- Inputs are kept in localStorage.

### 5.3 Multi-timeframe trend strip
- A thin row over the chart for 5m, 15m, 1h, 4h and 1d. Each timeframe shows:
  - its trend: the direction of the last BOS / CHoCH, plus EMA 50 / 200 alignment;
  - where price sits in its dealing range (premium / discount).
- Clicking a timeframe switches the chart to it.
- Each signal gets an "agrees with N of 5" badge.
- New route `/api/gochart/mtf/[id]`. It reuses the SMC engine and the history cache.

### 5.4 Market context bar
- **Crypto:**
  - 24h change, high, low and volume (Binance `@ticker`, straight from the browser);
  - funding rate and time to the next funding (futures `@markPrice` stream);
  - open interest and its 24h change;
  - long/short account ratio.
  - The last two come from Binance's public futures REST, through our server with a 1 minute
    cache.
- **Metals:** spread, today's range against the 14-day ATR, and session open / closed.
- **Risk:** Binance's futures API is blocked in some countries. I couldn't reach it from this
  machine (spot timed out from here too, so that proves nothing either way). Each field hides
  when its source is unreachable.

## 6. Nice-to-haves

- **Economic calendar.** Source: ForexFactory's weekly JSON
  (`nfs.faireconomy.media/ff_calendar_thisweek.json`; it answered 200 with this week's events
  and their impact).
  - It's unofficial and its terms of use aren't stated, so I'll confirm before relying on it.
  - Our server caches it for an hour.
  - USD events (and others by impact) appear as vertical markers on the chart and as a list with
    countdowns.
  - Signals within 30 minutes of a high-impact event get a warning.
- **Anchored and session VWAP.** First check GoCharting's Indicators menu. If it's missing,
  build session VWAP (UTC day, London, New York) and anchored VWAP from a clicked bar or swing,
  with ±1σ / ±2σ bands.
- **Watchlist.** The drawer in section 3.
- **Signal history on the chart.** Past signals from the backtest we already run, each marked
  as reached target, stopped or still open, with the R result on hover. A switch in Live
  signals.
- **Correlation.** Rolling correlation (30-day daily returns and the last 500 bars) for BTC
  against gold, ETH against BTC and so on, in a small panel. I'll also check whether GoCharting's
  compare feature can overlay a second symbol.

## 7. Testing the new detectors

There's no edge output to match, so each detector gets three kinds of test:

1. **Hand-built series.** Candles constructed so the pattern clearly forms, plus near-misses
   that must not fire (the rule just broken).
2. **The /learn diagrams.** Every /learn page carries a candle diagram of its pattern. Where a
   diagram has enough bars for swing detection, its detector must find the pattern in it.
3. **Recorded candles.** The six fixture sets from Phase 2. These check:
   - causality: truncating the data never changes a past detection;
   - no crashes;
   - a time budget for each route (target under 1 s on 1500 bars, cold).

The registry test from section 4 checks the catalogue coverage. The SMC and classical detectors
we ported keep their parity tests; new rules go beside them, never inside them, so parity holds.

## 8. Phases

| Phase | What | Size |
|---|---|---|
| A | Rail and drawers: split Studies into SMC, Chart patterns, Key levels and Exchange sessions; entry arrows move to Live signals; registry and catalogue test; Learn links | S |
| B | Must-haves: alerts, position size, trend strip, market context | M |
| C1 | SMC / ICT additions (27) | M |
| C2 | Classical additions (45) and harmonics (12) | L |
| C3 | Price action (30) and gaps (11), including the failed-breakout detector edge has | M |
| C4 | Wyckoff (20) | M |
| C5 | Elliott Wave (18) | L |
| D | Nice-to-haves: calendar, VWAP, watchlist, signal history, correlation | M |

Order: A first (small, and every later phase builds on it). B and C can then run in either
order. D last.

## 9. Decisions needed

1. **Rail grouping** (section 3): harmonics inside Chart patterns, Wyckoff with Elliott,
   gaps with price action. The alternative is one drawer per family, which means 15 icons.
2. **Catalogue entries without a /learn page:** link to the closest page (proposed), or write the
   missing pages.
3. **Phase order** after A: must-haves (B) first, or patterns (C) first.
