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

export const LEVEL_PARTS = [
    { key: 'month', label: 'Prior month high / low', color: '#a855f7' },
    { key: 'week', label: 'Prior week high / low', color: '#3b82f6' },
    { key: 'day', label: 'Prior day high / low', color: '#f59e0b' },
    { key: 'session', label: 'Prior session high / low', color: '#14b8a6' },
] as const;
