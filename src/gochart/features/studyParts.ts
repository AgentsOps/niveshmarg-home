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

export const LEVEL_PARTS = [
    { key: 'month', label: 'Prior month high / low', color: '#a855f7' },
    { key: 'week', label: 'Prior week high / low', color: '#3b82f6' },
    { key: 'day', label: 'Prior day high / low', color: '#f59e0b' },
    { key: 'session', label: 'Prior session high / low', color: '#14b8a6' },
] as const;
