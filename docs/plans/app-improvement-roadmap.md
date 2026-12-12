# Niveshmarg Edge improvement roadmap

Repository reviewed on 12 December 2026.

Start with two parallel tracks. Make recorded signals reproducible from confirmed candles, and measure the chart from navigation through first candle and first interaction. Build replay and performance analytics on the corrected signal history. Use the chart measurements to decide where to spend engineering time.

## What exists today

| Area | What the app already does | Improvement to prioritize |
| --- | --- | --- |
| Public site and learning | Product pages, interactive demos, a pattern library, search metadata and share images | Connect the demo request form to an approved destination, replace placeholder guide links, and label links and demos by the capabilities users can actually open in this app. Add chart-to-Learn links for individual studies. |
| Charts and market data | GoCharting, Binance spot data for BTC/ETH/SOL and OANDA spot data for gold/silver, live streams, candle repair, overlays, trend, market context, calendar and correlation | Put candles on the critical path. Show venue, price type, last confirmed candle and stale/reconnecting states. Stage optional study work after the chart becomes usable. |
| Signals and alerts | SMC, ICT, pattern and price action signals, setup statistics, chart alerts, notification bell and a recorder admin page | Publish from confirmed bars, persist the full signal lifecycle and expose the reliability of the statistics. Move selected alerts to an account-level service after the event feed is dependable. |
| Dashboard and portfolio | Watchlist, ten-coin market table, manually recorded holdings and transactions, valuation, performance, and transaction export | Align chart coverage with demand from the market table. Separate fast price reads from sparkline work. Show price source and timestamp where they affect valuation. |
| Brokers and journal | Read-only Delta Exchange India, Shark and CoinDCX connections, fill/order sync, journal reconstruction, manual trades, annotations and attachments | Expose sync coverage and lag at the point of use. Link a signal to a journal trade with an explicit trader action, then compare planned and actual execution. Keep imported broker fills distinct from the manual holdings ledger. |
| Accounts and operations | Admin-managed access, session and role checks, chart defaults, recorder and broker operations pages | Add durable recorder health, gap counts and lateness alerts. Reuse the existing admin surfaces and run the database suite in CI. |

References by area include the [app route tree](../../src/app), [chart suite](../../src/gochart/suite.ts), [dashboard widget loader](../../src/app/(app)/dashboard/page.tsx), and [existing product and operations documentation](../../README.md). The route tree and repository were the review scope. Existing product decisions around paper trading, the strategy runner and AI tools are outside this roadmap.

## Highest-priority signal findings

| Priority | Finding | Effect and proposed change |
| --- | --- | --- |
| P0 | The chart patterns service sends the entire latest window to both pattern engines. SMC, ICT and price action already have explicit handling for a forming candle. A fixture probe against the patterns service produced an active BTCUSDT 15-minute high-tight flag halfway through its signal candle. | Use one confirmed-candle contract for detections and outcome transitions. Preserve forming candles for live price display. Carry venue finality where available, make gap checks session-aware, and retry until the expected completed bar is present. Store the candle time separately from the time the signal was confirmed and published. |
| P0 | Classic pattern scoring stacks same-direction patterns within one bar on either side of the trigger. The following bar can change a score shown for the earlier signal. | Restrict score inputs to information available at confirmation. Test future-bar invariance for signal identity, trigger, levels, and score while allowing later outcome updates. |
| P0 | The recorder reads response payloads intended for charts. The merged pattern list caps at 20 and the ICT and price-action event builder returns at most six signals per study from a 50-bar window. The recorder marks the period done even when individual studies return errors. API reads also write signals, and the database update can replace original trade levels or statuses. | Record all eligible detections through a canonical job with durable checkpoints by venue, symbol, timeframe and study. Retry incomplete work, catch up missed bars in order, and resolve open signals even after they age out of a chart list. Use atomic writes, stable identifiers and explicit state transitions. Freeze the published plan and track later marks and corrections in events. Remove viewer-driven writes after the replacement covers supported timeframes. |
| P1 | Outcome assumptions vary. The live pattern service can consult one-minute candles for same-bar stop/target collisions on selected intervals. Rolling pattern win rates omit that lookup. SMC/ICT/price action use stop-first logic in their shared simulator, and ICT/price-action stats come from a zero-fee run. Rolling win rates count target/stop outcomes and omit timeouts from the denominator. | Reuse a documented execution and labeling model across live outcomes and replay. Version timing, cost and expiry assumptions. Show gross and net results, ambiguous or missing data, expiries and trade coverage alongside hit rate. |

Code references [study endpoint computation](../../src/server/market/studies.ts#L162), [pattern scoring](../../src/lib/quant/chartPatterns.ts#L702), [recorder](../../src/server/signals/recorder.ts#L41), [signal store](../../src/server/signals/store.ts#L168), [signal list limits](../../src/lib/quant/studyEvents.ts#L63), [pattern merge](../../src/lib/quant/morePatterns.ts#L208), and [rolling outcomes](../../src/lib/quant/winRates.ts#L65).

### How to improve signal accuracy

1. **Create an auditable baseline.** Retain versioned closed candles, feed/venue metadata, gaps and the timestamps of confirmation, publication and resolution. Keep the original signal plan and the parameters used. Run the replacement alongside the current recorder, explain discrepancies, and mark older records by provenance. Start with BTC and ETH on 15m and 1h. Add SOL and metals as data is verified, with separate assumptions for spot prices, metal tick volume and market sessions.
2. **Replay the live rules.** Feed the detectors only candles and features available at each decision. Use the first executable price under the chosen entry rule and model costs appropriate to the signal venue and price type. Where finer-grained data fails to establish event order, record ambiguity and use a disclosed conservative assumption. Define gaps, timeouts, unavailable candles and unfilled entries. Use deterministic fixtures for each case.
3. **Evaluate filters one at a time.** Test higher-timeframe alignment using closed candles, breakout/retest confirmation, ATR-normalized stop distance and volatility, relative volume with feed-specific interpretation, session liquidity, and scheduled news windows with point-in-time inputs. Start with features already available in chart context. Compare every candidate with the same unfiltered baseline. Freeze thresholds before held-out evaluation, use chronological walk-forward folds with separation around overlapping trade horizons, and shadow-test a promoted candidate on incoming bars.
4. **Measure the trade-off explicitly.** Report target-before-stop rate, net expectancy in units of planned risk, drawdown, signal count and frequency, fill rate, and expiry/ambiguity rate. Segment by setup, timeframe, venue and market regime. Show sample sizes and uncertainty. Approve a change only if held-out net expectancy improves with useful coverage and acceptable drawdown across agreed cohorts. Keep the current score labeled as a heuristic. Show estimated probabilities only after checking their calibration out of sample.

## Chart performance plan

There are already useful safeguards. History and study requests have in-process promise caches, metals streaming is shared on the server, some hidden-tab work is deferred, and overlays use keyed updates with time-sliced drawing. Keep those mechanisms and measure their effect before changing architecture. See [history caching](../../src/server/market/history.ts#L28), [metals streaming hub](../../src/server/market/metalsHub.ts), and [overlay commits](../../src/gochart/overlay.ts#L259).

| Order | Change | What to measure |
| --- | --- | --- |
| 1 | Instrument SDK download, chart ready, first visible candles, first pan/zoom, first live update, first overlays and switch/reconnect settling. Record study CPU, upstream calls, cache hits, payload sizes and main-thread work. Baseline cold and warm runs on desktop and a throttled mobile profile, using BTC 15m and gold 15m where credentials are available. Include all default studies on, a candles-only control, long back-scroll, rapid switches and a multi-tab session. | Per-stage p50/p95 time, request waterfall, upstream calls per closed bar, reconnect gap length, animation frame delays, memory and active subscriptions. Keep SDK, market data, application work and overlay timing visible as separate measurements. |
| 2 | Keep the first viewport’s candle request ahead of the default study work. Defer optional drawers and market context until the candle view is interactive. Load enough history for the initial viewport and continue loading older pages with the current exclusive cursor. Preserve overlays and saved preferences while staging when they draw. | Time to first candles and first interaction, first viewport request count, time to complete default overlays, and continuous history when users scroll back. |
| 3 | Refresh confirmed studies by candle revision. Give market context and calendar independent schedules. Share in-flight results among drawers and signals, including manual refreshes, and cancel superseded work after a symbol/timeframe switch. Deduplicate lower-timeframe ambiguity requests. Reuse history across compatible lookbacks and cache finalized payloads by venue, symbol, timeframe, candle revision and detector version. | Duplicate work at close, recalculations without an input revision, stale updates after a switch, upstream time, and bytes transferred. |
| 4 | Profile heavy analysis under concurrent chart and recorder load. Move rolling statistics out of request-time study computation where they dominate, then consider a worker or shared cache if process contention or multi-replica cache misses warrant it. For browser bottlenecks, prioritize visible overlays, count SDK shape mutations and coalesce forming-bar renders while preserving candle extrema, volume and close events. | App event-loop delay, uncached and cached study p95, overlay work during pan/zoom, dropped updates, memory and subscription count after repeated switch/teardown cycles. |

The immediate duplication risks are grounded in the code. Drawers can force a minute refresh, Live Signals loads studies on ready even when the drawer is closed, and the shared study cache is cleared on every close. Server history keys separate each exact row count, while study digests can respond to a moving close and miss revisions to other candle fields. See [drawer timers](../../src/gochart/features/studyDrawers.ts#L53), [Live Signals](../../src/gochart/features/signals.ts#L113), [client study caching](../../src/gochart/features/data.ts#L44), [history cache keys](../../src/server/market/history.ts#L33), and [study cache keys](../../src/server/market/studies.ts#L63).

Provisional performance gates after the baseline are a 25% lower p95 time to first candles and 30% fewer study requests during a steady chart session, measured against the same workload. Require one computation per study and confirmed input revision under concurrent viewers, except explicit retry or repair. Also require unchanged candle continuity, live latency, and overlay correctness in the replay and reconnect scenarios.

### First implementation pass

- SMC, ICT, patterns and price action now use confirmed history for signals. Pattern confluence uses detections available on the trigger bar or the preceding bar. Latest candle pages expire at interval boundaries, and revisions to any OHLCV field can invalidate a cached study.
- The default recorder retries incomplete studies and waits for the expected Binance candle. The opt-in BTC/ETH pilot on 15m and 1h now persists per-study checkpoints and uncapped confirmed detections, freezes their plans, and settles outcomes after signals leave the chart. Legacy records and charts outside the pilot still need reconciliation and rollout.
- Chart studies refresh on the displayed interval's boundary and share concurrent requests. The fallback polling remains available. Market context starts after the SDK reports data ready or the existing first-page fallback runs.
- Capture a browser Performance recording during a chart reload. The local User Timing marks use the `niveshmarg:chart:` prefix and cover client mount, SDK script ready, SDK chart ready, initial history ready, SDK data ready when available, and the first live bar. Check the first visible candles in the screenshot track and collect the study requests from the Network panel. Disable the browser cache for cold runs and use cache-enabled reloads for warm runs. The history-ready mark means decoded candles are ready to return to the SDK. The screenshot confirms the first visible paint.

### Local BTC 15m startup baseline

Six Chrome runs on 12 December 2026 used a local production build, the real GoCharting demo SDK and fixture responses for the chart APIs. The mobile profile used a 390 × 844 viewport, 4× CPU throttling, 150 ms latency and 200 KB/s download throughput. The table gives observed times from navigation. Canvas visibility is a proxy for the first candle paint.

| Profile | Initial history ready | Chart canvas observed visible |
| --- | --- | --- |
| Desktop | 7.15 s on the first run, 1.24–1.29 s on two reloads | 7.67 s on the first run, 1.73–1.81 s on two reloads |
| Throttled mobile | 12.60 s on the first run, 11.38–11.52 s on two reloads | 14.41 s on the first run, 12.49–12.73 s on two reloads |

Every run requested history, calendar, patterns, SMC, price action, trend, market context, cycles and levels once. The calendar request preceded history. On mobile the SDK script became ready at 9.22–10.18 s, before history became ready at 11.38–12.60 s. Prioritize the SDK and history waterfall and defer the initial calendar request. These local samples provide a repeatable comparison point. Production timings, verified cache behavior, first candle paint and a larger sample for percentile estimates remain to be collected.

A separate desktop reconnect smoke test used the real SDK, a simulated Binance socket disconnect, and a fixture response containing one missed candle. The chart opened a replacement socket, requested 30m and then 15m history, and recovered the missed 15m candle in 1.63 s. Production reconnect timing will depend on venue and network conditions.

### Chart startup follow-up

The chart now starts fetching its 200-candle viewport while the SDK loads. The SDK consumes that request once if the instrument, interval and page size match. Stale, failed and mismatched prefetches fall back to the regular history path. The economic calendar loads after chart readiness, unless the trader opens it first. Its news warnings update independently of the signal list.

The follow-up repeated the six-run local browser setup. Each run made one initial history request, and history preceded the calendar. Desktop reloads delivered initial history in 0.70–0.91 s. Throttled mobile reloads delivered it in 11.45–11.52 s, similar to the earlier sample. The mobile first run took 24.38 s to history, with the SDK script ready at 19.87 s. This set showed an earlier request and faster desktop reloads. Mobile latency remains dominated by SDK loading and the time between SDK readiness and handing off candles. These small samples do not establish a production speedup.

The browser loaded 50 older candles through the exclusive cursor and recovered a missed 15m candle after a simulated disconnect. The reconnect fetched 30m history and then 15m history, independently of the startup prefetch.

### Throttled mobile trace

Five local Chrome runs on 12 December 2026 used the real GoCharting SDK, the same 390 × 844 viewport and throttling profile, and fixture responses for the app's chart APIs. The chart now marks when the history prefetch finishes decoding, when SDK construction starts, and when the SDK requests history. Chrome did not report a disk-cache hit for the primary SDK request in these runs.

| Stage | Observation |
| --- | --- |
| Main SDK resource | About 1.20 MB encoded and 7.60–7.77 s from request to download completion under throttling. |
| SDK script execution | The traced run recorded 73 ms in the main SDK bundle's evaluation and 88 ms in the indicator catalogue's evaluation. |
| SDK construction | The call to construct the chart reached SDK-ready in 23–142 ms across the five runs. |
| SDK-ready to its history request | 2.02–2.15 s across the five runs. The candle page had finished decoding before the SDK requested it and handed off in 0–1 ms. |
| Candles visible in the traced run | History-ready at 10.41 s. The last screenshot before handoff showed the loading state. The first sampled screenshot with candles was at about 11.20 s. A 459 ms main-thread task overlapped the handoff. |

The two priorities are delivery of the main SDK resource and the SDK's work between chart-ready and requesting candles. The measured network and execution times make another history-prefetch change a lower priority. Before judging the 25% p95 target, collect matched traces across deployment cache states and repeat with a larger sample. The cause of the roughly two-second SDK request delay remains open.

### Higher-timeframe trend experiment

The offline replay uses the durable recorder's same detectors, lookbacks, and signal eligibility rules. It compares an unfiltered baseline with a fixed rule that retains only same-direction trends on the last confirmed 1h candle for 15m signals and 4h candle for 1h signals. It uses the chart's existing trend calculation on 400 confirmed higher-timeframe candles. Mixed and unavailable trends fail the filter. The rule and timeframe pairing were fixed for both windows.

The reference window was 14–28 November 2026 UTC, followed by the 28 November–12 December held-out window. BTCUSDT and ETHUSDT use continuous spot OHLCV snapshots at 15m, 1h, and 4h. Each window allows the full 100-candle outcome horizon before its endpoint. There are 1,244 eligible signal candles per 15m cohort and 236 per 1h cohort in each window. The runner validates continuity and reports snapshot hashes. [Binance Spot candle endpoint](https://developers.binance.com/en/docs/catalog/core-trading-spot-trading/api/rest-api/market#klinecandlestick-data)

The fill model enters at the next candle's open and counts opening gaps through the bracket as unfilled. It uses the recorder's stop-first rule, expires at 100 candles, and applies the app's assumed 0.07% cost per side. Net results are measured in units of the original planned risk. Drawdown comes from additive unit-risk outcomes ordered by exit, including overlapping trades. The model leaves out venue latency, financing and portfolio sizing. Short outcomes are directional simulations on spot prices.

Run `node scripts/run-trend-alignment.mjs <snapshot-directory>` with the six `<pair>_<timeframe>.json` candle arrays. The output includes separate metrics for each pair, timeframe, and window.

| Window | Rule | Filled signals | Net expectancy per fill | Target before stop | Total net result | Drawdown |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Reference | Baseline | 1,537 | −0.204R | 35.36% | −312.93R | 325.35R |
| Reference | Trend alignment | 779 | +0.079R | 44.76% | +61.25R | 107.92R |
| Held-out | Baseline | 1,550 | −0.146R | 36.72% | −225.78R | 292.41R |
| Held-out | Trend alignment | 673 | −0.198R | 35.18% | −133.29R | 173.58R |

| Held-out cohort | Signals retained | Baseline net R per fill | Aligned net R per fill |
| --- | ---: | ---: | ---: |
| BTCUSDT 15m | 338 / 646 | −0.227 | −0.256 |
| BTCUSDT 1h | 25 / 132 | +0.061 | −0.298 |
| ETHUSDT 15m | 276 / 654 | −0.152 | −0.174 |
| ETHUSDT 1h | 34 / 118 | +0.104 | +0.255 |

Keep trend alignment out of live signal eligibility. The held-out filter retained 43.4% of signals, with smaller total losses and drawdown alongside worse expectancy per fill. Only ETHUSDT 1h improved on the held-out window, and its 34 retained fills make it a candidate for a separate test on fresh dates. The reference-window improvement reversed on the held-out sample.

### Durable recorder rehearsal

On 12 December 2026, a disposable PostgreSQL instance processed live Binance history snapshots for BTC and ETH on 15m and 1h. Each chart used 16 confirmed candles after its warm-up window. One run processed each candle in turn. Another committed the first candle, opened a new PostgreSQL connection pool, and caught up from its saved checkpoints. The two runs returned the same 31 signal identities and plans, 31 activation events, nine outcome events, and final checkpoints across all four charts. An automated fixture test exercises the same comparison.

The same local setup also stopped one process before the 18:15 IST Binance close and started a new process after the settlement delay. BTC and ETH 15m each committed the newly confirmed candle and advanced all four study checkpoints. Shared-staging deployment remains pending.

## Delivery sequence and features

| Milestone | Work | Exit criteria |
| --- | --- | --- |
| 0 · Baseline | Add the chart and recorder measurements. Inventory public CTAs, guide links and dashboard-to-chart handoffs. Capture an untouched detector baseline and wire up isolated Postgres CI coverage. | A saved chart trace and request baseline for desktop/mobile, plus a fixture and repeatable harness for signal comparisons. Recorder metrics distinguish expected bars, recorded bars and errors. |
| 1 · Correctness and chart startup | Confirm candle finality, fix future-bar scoring, add durable per-study progress and idempotent signal events. Stage chart startup, coalesce requests, and handle stale responses on switches. Do the signal migration in shadow mode with historical provenance preserved. | Live and replay produce matching confirmed events on fixtures. Failure, restart, catch-up, concurrent-runner and out-of-window settlement tests pass. Chart meets agreed staging budgets. |
| 2 · Signal analytics and replay | Ship bar-by-bar chart replay with confirmation markers and a signal detail page showing evidence, original levels, outcome timeline and sample-aware setup metrics. Run walk-forward tests and put promising filters into shadow mode. | A trader can reproduce a recorded signal from its chart link. Every published metric shows its source, model version, sample and outcome policy. |
| 3 · Alerts and journal | Add opt-in server-side confirmed-signal alerts with delivery history, deduplication and preferences. Follow with venue-aware price alerts and explicit signal-to-journal linking, including planned vs actual entry, fees and result. Add saved signal filters and watchlist-scoped alerts. | Selected alerts arrive with the chart closed and are delivered once per subscription/event. Journal links are user-scoped and preserve both original signal data and actual fills. |
| 4 · Broader product coverage | Expand watchlist-to-chart coverage from demand and provider capacity. Pilot saved workspaces and a quick market screen for supported instruments. Improve broker sync coverage display and portfolio quote freshness. Ship public guide and contact fixes early if independent of the core milestones. | New chart symbols have market-data and workload coverage. Public journeys are verified end to end, including confirmed demo form delivery and guide destinations. |

### Initial repository review

- Repository lint and type checking passed. All 406 tests across 37 files passed with a disposable local Postgres instance.
- A temporary probe exercised the real pattern service with mocked history from the checked-in BTC fixture and confirmed the pre-close signal. It used the recorded candle snapshot as a simulated mid-bar input. The probe tested whether the release gate exists, independent of how the candle actually traded mid-bar.
- Production browser timings, live provider timing and historical performance were outside this repository review. The chart targets are proposed verification gates. The replay dataset and held-out evaluation will establish whether changes improve signal performance.
