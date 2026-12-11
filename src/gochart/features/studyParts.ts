/**
 * The parts of the page's studies and their colours (the same values as edge's
 * features/studies.ts). The glossary colours the terms it explains with them; the Studies panel
 * (Phase 2) draws with them.
 */
export const SMC_PARTS = [
    { key: 'ob', label: 'Order blocks', color: '#10b981' },
    { key: 'fvg', label: 'Fair value gaps', color: '#06b6d4' },
    { key: 'structure', label: 'Structure (BOS / CHoCH)', color: '#3b82f6' },
    { key: 'liquidity', label: 'Liquidity sweeps (BSL / SSL)', color: '#f59e0b' },
    { key: 'range', label: 'Dealing range (equilibrium)', color: '#a855f7' },
    { key: 'setup', label: 'Current setup levels', color: '#ef4444' },
] as const;

/**
 * The ICT concepts of the SMC drawer (src/lib/quant/ict.ts, Phase C1), by group. `on`: drawn until
 * switched off; the rest are off until switched on (23 at once would bury the chart).
 */
export const ICT_GROUPS = ['Structure', 'Zones', 'Liquidity', 'Setups and models'] as const;
export const ICT_PARTS = [
    { key: 'mss', label: 'Market structure shift (MSS)', color: '#3b82f6', group: 'Structure', on: true },
    { key: 'displacement', label: 'Displacement', color: '#64748b', group: 'Structure', on: false },
    { key: 'cisd', label: 'Change in state of delivery (CISD)', color: '#0ea5e9', group: 'Structure', on: false },
    { key: 'inducement', label: 'Inducement (IDM)', color: '#eab308', group: 'Structure', on: false },
    { key: 'breaker', label: 'Breaker blocks', color: '#ec4899', group: 'Zones', on: true },
    { key: 'mitigation', label: 'Mitigation blocks', color: '#f472b6', group: 'Zones', on: false },
    { key: 'ifvg', label: 'Inverse fair value gaps (IFVG)', color: '#14b8a6', group: 'Zones', on: false },
    { key: 'bpr', label: 'Balanced price ranges (BPR)', color: '#8b5cf6', group: 'Zones', on: false },
    { key: 'rejection', label: 'Rejection blocks', color: '#fb923c', group: 'Zones', on: false },
    { key: 'propulsion', label: 'Propulsion blocks', color: '#22c55e', group: 'Zones', on: false },
    { key: 'unicorn', label: 'Unicorn (breaker + FVG)', color: '#d946ef', group: 'Zones', on: false },
    { key: 'vi', label: 'Volume imbalances', color: '#94a3b8', group: 'Zones', on: false },
    { key: 'void', label: 'Liquidity voids', color: '#78716c', group: 'Zones', on: false },
    { key: 'eqh', label: 'Equal highs (EQH)', color: '#f59e0b', group: 'Liquidity', on: true },
    { key: 'eql', label: 'Equal lows (EQL)', color: '#06b6d4', group: 'Liquidity', on: true },
    { key: 'erl', label: 'External range liquidity (ERL)', color: '#c084fc', group: 'Liquidity', on: false },
    { key: 'irl', label: 'Internal range liquidity (IRL)', color: '#a3e635', group: 'Liquidity', on: false },
    { key: 'ote', label: 'Optimal trade entry (OTE)', color: '#2563eb', group: 'Setups and models', on: true },
    { key: 'turtle', label: 'Turtle soup', color: '#84cc16', group: 'Setups and models', on: false },
    { key: 'judas', label: 'Judas swing', color: '#ef4444', group: 'Setups and models', on: false },
    { key: 'silver_bullet', label: 'Silver Bullet', color: '#a1a1aa', group: 'Setups and models', on: false },
    { key: 'po3', label: 'Power of Three (AMD)', color: '#0891b2', group: 'Setups and models', on: false },
    { key: 'mmm', label: 'Market maker buy / sell models', color: '#7c3aed', group: 'Setups and models', on: false },
] as const;

/**
 * The chart patterns Phase C2 added (src/lib/quant/morePatterns.ts), by group, as rows of the
 * Chart patterns drawer. `on`: drawn until switched off. The common ones (swing failures, AB=CD,
 * measured moves...) and Adam & Eve (the shapes of double tops already drawn) start off.
 */
export const MORE_PATTERN_GROUPS = ['Reversals', 'Continuations', 'Broadening and diamonds', 'Harmonics'] as const;
export const MORE_PATTERN_PARTS = [
    { key: 'rounding', label: 'Rounding top / bottom', group: 'Reversals', on: true },
    { key: 'v_reversal', label: 'V reversal', group: 'Reversals', on: true },
    { key: 'island', label: 'Island reversal', group: 'Reversals', on: true },
    { key: 'adam_eve', label: 'Adam & Eve doubles', group: 'Reversals', on: false },
    { key: 'bump_run', label: 'Bump and run', group: 'Reversals', on: true },
    { key: 'quasimodo', label: 'Quasimodo', group: 'Reversals', on: true },
    { key: 'one_two_three', label: '1-2-3 reversal', group: 'Reversals', on: false },
    { key: 'sfp', label: 'Swing failure', group: 'Reversals', on: false },
    { key: 'complex_hs', label: 'Complex head & shoulders', group: 'Reversals', on: true },
    { key: 'high_tight_flag', label: 'High tight flag', group: 'Continuations', on: true },
    { key: 'channel_continuation', label: 'Channel continuation', group: 'Continuations', on: false },
    { key: 'measured_move', label: 'Measured move', group: 'Continuations', on: false },
    { key: 'staircase', label: 'Staircase', group: 'Continuations', on: false },
    { key: 'pipe', label: 'Pipe', group: 'Continuations', on: false },
    { key: 'broadening', label: 'Broadening / megaphone', group: 'Broadening and diamonds', on: true },
    { key: 'broadening_wedge', label: 'Broadening wedges', group: 'Broadening and diamonds', on: true },
    { key: 'right_angled', label: 'Right-angled broadening', group: 'Broadening and diamonds', on: true },
    { key: 'diamond', label: 'Diamonds', group: 'Broadening and diamonds', on: true },
    { key: 'abcd', label: 'AB=CD', group: 'Harmonics', on: false },
    { key: 'alt_abcd', label: 'Alternate AB=CD', group: 'Harmonics', on: false },
    { key: 'gartley', label: 'Gartley', group: 'Harmonics', on: true },
    { key: 'bat', label: 'Bat', group: 'Harmonics', on: true },
    { key: 'alt_bat', label: 'Alternate bat', group: 'Harmonics', on: true },
    { key: 'butterfly', label: 'Butterfly', group: 'Harmonics', on: true },
    { key: 'crab', label: 'Crab', group: 'Harmonics', on: true },
    { key: 'deep_crab', label: 'Deep crab', group: 'Harmonics', on: true },
    { key: 'shark', label: 'Shark', group: 'Harmonics', on: true },
    { key: 'cypher', label: 'Cypher', group: 'Harmonics', on: true },
    { key: 'five_zero', label: '5-0', group: 'Harmonics', on: true },
    { key: 'three_drives', label: 'Three drives', group: 'Harmonics', on: true },
] as const;

/**
 * The price action setups and gaps of their drawer (src/lib/quant/priceAction.ts, Phase C3), by
 * group. `on`: drawn until switched off. The context marks that come every few bars (NR4 / NR7,
 * inside and outside bars, swing labels) and the commoner trend setups start off.
 */
export const PA_GROUPS = ['Gaps', 'Breakouts', 'Traps and retests', 'Trend setups', 'Bars and structure'] as const;
export const PA_PARTS = [
    { key: 'gap', label: 'Gaps up / down', color: '#64748b', group: 'Gaps', on: true },
    { key: 'common_gap', label: 'Common gaps', color: '#94a3b8', group: 'Gaps', on: false },
    { key: 'breakaway_gap', label: 'Breakaway gaps', color: '#22c55e', group: 'Gaps', on: true },
    { key: 'runaway_gap', label: 'Runaway (measuring) gaps', color: '#0ea5e9', group: 'Gaps', on: true },
    { key: 'exhaustion_gap', label: 'Exhaustion gaps', color: '#ef4444', group: 'Gaps', on: true },
    { key: 'gap_fill', label: 'Gap fills', color: '#a1a1aa', group: 'Gaps', on: false },
    { key: 'gap_and_go', label: 'Gap and go', color: '#16a34a', group: 'Gaps', on: true },
    { key: 'gap_fade', label: 'Gap fade', color: '#dc2626', group: 'Gaps', on: true },
    { key: 'orb', label: 'Opening range breakout', color: '#3b82f6', group: 'Breakouts', on: true },
    { key: 'ib', label: 'Initial balance breakout', color: '#6366f1', group: 'Breakouts', on: false },
    { key: 'darvas', label: 'Darvas box', color: '#f59e0b', group: 'Breakouts', on: true },
    { key: 'compression', label: 'Compression breakout', color: '#14b8a6', group: 'Breakouts', on: true },
    { key: 'inside_inside', label: 'Inside-inside breakout', color: '#8b5cf6', group: 'Breakouts', on: false },
    { key: 'outside_inside', label: 'Outside-inside breakout', color: '#a855f7', group: 'Breakouts', on: false },
    { key: 'vcp', label: 'Volatility contraction (VCP)', color: '#10b981', group: 'Breakouts', on: true },
    { key: 'bull_trap', label: 'Bull traps (failed breakouts)', color: '#e11d48', group: 'Traps and retests', on: true },
    { key: 'bear_trap', label: 'Bear traps (failed breakdowns)', color: '#059669', group: 'Traps and retests', on: true },
    { key: 'break_retest', label: 'Break and retest', color: '#0891b2', group: 'Traps and retests', on: false },
    { key: 'sr_flip', label: 'Support / resistance flip', color: '#d97706', group: 'Traps and retests', on: true },
    { key: 'trendline_break', label: 'Trendline breaks', color: '#7c3aed', group: 'Traps and retests', on: false },
    { key: 'ross_hook', label: 'Ross hook', color: '#2563eb', group: 'Trend setups', on: false },
    { key: 'first_pullback', label: 'First pullback', color: '#0284c7', group: 'Trend setups', on: false },
    { key: 'second_entry', label: 'Second entry (H2 / L2)', color: '#4f46e5', group: 'Trend setups', on: false },
    { key: 'three_pushes', label: 'Three pushes', color: '#db2777', group: 'Trend setups', on: true },
    { key: 'wolfe', label: 'Wolfe wave', color: '#9333ea', group: 'Trend setups', on: true },
    { key: 'nr4', label: 'NR4', color: '#94a3b8', group: 'Bars and structure', on: false },
    { key: 'nr7', label: 'NR7', color: '#64748b', group: 'Bars and structure', on: false },
    { key: 'inside_bar', label: 'Inside bars / days', color: '#a3a3a3', group: 'Bars and structure', on: false },
    { key: 'outside_bar', label: 'Outside bars / days', color: '#737373', group: 'Bars and structure', on: false },
    { key: 'hhhl', label: 'HH / HL and LH / LL labels', color: '#0f766e', group: 'Bars and structure', on: false },
] as const;

/**
 * The Market cycles drawer's Wyckoff structures and events (src/lib/quant/wyckoff.ts, Phase C4),
 * by group. Context only.
 */
export const WY_GROUPS = ['Wyckoff structures', 'Wyckoff events'] as const;
export const WY_PARTS = [
    { key: 'accumulation', label: 'Accumulation', color: '#16a34a', group: 'Wyckoff structures', on: true },
    { key: 'distribution', label: 'Distribution', color: '#dc2626', group: 'Wyckoff structures', on: true },
    { key: 'reaccumulation', label: 'Reaccumulation', color: '#0d9488', group: 'Wyckoff structures', on: true },
    { key: 'redistribution', label: 'Redistribution', color: '#ea580c', group: 'Wyckoff structures', on: true },
    { key: 'ps', label: 'Preliminary support / supply (PS / PSY)', color: '#94a3b8', group: 'Wyckoff events', on: true },
    { key: 'climax', label: 'Selling / buying climax (SC / BC)', color: '#7c3aed', group: 'Wyckoff events', on: true },
    { key: 'ar', label: 'Automatic rally / reaction (AR)', color: '#2563eb', group: 'Wyckoff events', on: true },
    { key: 'st', label: 'Secondary test (ST)', color: '#0891b2', group: 'Wyckoff events', on: true },
    { key: 'spring', label: 'Spring', color: '#22c55e', group: 'Wyckoff events', on: true },
    { key: 'upthrust', label: 'Upthrust (UT)', color: '#ef4444', group: 'Wyckoff events', on: true },
    { key: 'utad', label: 'Upthrust after distribution (UTAD)', color: '#b91c1c', group: 'Wyckoff events', on: true },
    { key: 'sos', label: 'Sign of strength / weakness (SOS / SOW)', color: '#d97706', group: 'Wyckoff events', on: true },
    { key: 'lps', label: 'Last point of support / supply (LPS / LPSY)', color: '#db2777', group: 'Wyckoff events', on: true },
    { key: 'jac', label: 'Jump across the creek / break of the ice', color: '#4f46e5', group: 'Wyckoff events', on: true },
    { key: 'buc', label: 'Back up to the creek / ice (BUC)', color: '#0284c7', group: 'Wyckoff events', on: true },
] as const;

/**
 * The Market cycles drawer's Elliott counts (src/lib/quant/elliott.ts, Phase C5), by group.
 * Context only. The plain ABC and the commoner flats start off.
 */
export const EW_GROUPS = ['Elliott motive waves', 'Elliott corrections', 'Elliott triangles'] as const;
export const EW_PARTS = [
    { key: 'impulse', label: 'Five-wave impulse', color: '#2563eb', group: 'Elliott motive waves', on: true },
    { key: 'extended_impulse', label: 'Extended impulse', color: '#1d4ed8', group: 'Elliott motive waves', on: true },
    { key: 'truncated_fifth', label: 'Truncated fifth', color: '#9333ea', group: 'Elliott motive waves', on: true },
    { key: 'leading_diagonal', label: 'Leading diagonal', color: '#0891b2', group: 'Elliott motive waves', on: true },
    { key: 'ending_diagonal', label: 'Ending diagonal', color: '#c026d3', group: 'Elliott motive waves', on: true },
    { key: 'zigzag', label: 'Zigzag', color: '#ea580c', group: 'Elliott corrections', on: true },
    { key: 'double_zigzag', label: 'Double zigzag', color: '#c2410c', group: 'Elliott corrections', on: true },
    { key: 'triple_zigzag', label: 'Triple zigzag', color: '#9a3412', group: 'Elliott corrections', on: true },
    { key: 'regular_flat', label: 'Regular flat', color: '#ca8a04', group: 'Elliott corrections', on: true },
    { key: 'expanded_flat', label: 'Expanded flat', color: '#a16207', group: 'Elliott corrections', on: false },
    { key: 'running_flat', label: 'Running flat', color: '#854d0e', group: 'Elliott corrections', on: false },
    { key: 'double_three', label: 'Double three (WXY)', color: '#be185d', group: 'Elliott corrections', on: true },
    { key: 'triple_three', label: 'Triple three (WXYXZ)', color: '#9d174d', group: 'Elliott corrections', on: true },
    { key: 'abc', label: 'Other ABC corrections', color: '#a8a29e', group: 'Elliott corrections', on: false },
    { key: 'contracting_triangle', label: 'Contracting triangle', color: '#059669', group: 'Elliott triangles', on: true },
    { key: 'expanding_triangle', label: 'Expanding triangle', color: '#dc2626', group: 'Elliott triangles', on: true },
    { key: 'barrier_triangle', label: 'Barrier triangle', color: '#0d9488', group: 'Elliott triangles', on: true },
    { key: 'running_triangle', label: 'Running triangle', color: '#16a34a', group: 'Elliott triangles', on: true },
] as const;

export const LEVEL_PARTS = [
    { key: 'month', label: 'Prior month high / low', color: '#a855f7' },
    { key: 'week', label: 'Prior week high / low', color: '#3b82f6' },
    { key: 'day', label: 'Prior day high / low', color: '#f59e0b' },
    { key: 'session', label: 'Prior session high / low', color: '#14b8a6' },
] as const;
