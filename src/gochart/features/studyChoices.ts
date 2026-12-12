import { num } from '../ui/dom';
import { DEFAULT_SESSION_DAYS, EXCHANGE_SESSIONS, MAX_SESSION_DAYS, MIN_SESSION_DAYS } from './sessions';
import { EW_PARTS, ICT_PARTS, LEVEL_PARTS, MORE_PATTERN_PARTS, PA_PARTS, SMC_PARTS, WY_PARTS } from './studyParts';

export const PATTERN_KINDS = [
    { key: 'head_shoulders', label: 'Head & shoulders' },
    { key: 'double', label: 'Double top / bottom' },
    { key: 'triple', label: 'Triple top / bottom' },
    { key: 'rectangle', label: 'Rectangle' },
    { key: 'triangle', label: 'Triangles' },
    { key: 'wedge', label: 'Wedges' },
    { key: 'channel', label: 'Channels' },
    { key: 'flag', label: 'Flags & pennants' },
    { key: 'cup_handle', label: 'Cup & handle' },
] as const;

export interface StudyChoices {
    smc: boolean;
    smcParts: Record<string, boolean>;
    /** The ICT concepts drawn with Smart Money Concepts (studyParts ICT_PARTS) */
    ictParts: Record<string, boolean>;
    patterns: boolean;
    kinds: Record<string, boolean>;
    /** The Price action & gaps drawer, and which of its setups are drawn (studyParts PA_PARTS) */
    priceAction: boolean;
    paParts: Record<string, boolean>;
    /** The Market cycles drawer, and which Wyckoff structures and events and Elliott counts are drawn (studyParts WY_PARTS, EW_PARTS) */
    cycles: boolean;
    cycleParts: Record<string, boolean>;
    /** Opacity of the pattern lines, 0.1–1 (their names stay opaque) */
    patternOpacity: number;
    arrows: boolean;
    levels: boolean;
    levelParts: Record<string, boolean>;
    /** Line width of the key levels, 1–5 px (3 until changed) */
    levelWidth: number;
    sessions: boolean;
    sessionParts: Record<string, boolean>;
    /** Sessions of each exchange drawn, newest first (10 until changed) */
    sessionDays: number;
}

export const MIN_LEVEL_WIDTH = 1;
export const MAX_LEVEL_WIDTH = 5;
export const DEFAULT_LEVEL_WIDTH = 3;

export function clampWidth(v: unknown): number {
    const n = num(v);
    return n === null ? DEFAULT_LEVEL_WIDTH : Math.min(MAX_LEVEL_WIDTH, Math.max(MIN_LEVEL_WIDTH, Math.round(n)));
}

export const MIN_PATTERN_OPACITY = 0.1;
export const DEFAULT_PATTERN_OPACITY = 0.2;

export function clampDays(v: unknown): number {
    const n = num(v);
    return n === null ? DEFAULT_SESSION_DAYS : Math.min(MAX_SESSION_DAYS, Math.max(MIN_SESSION_DAYS, Math.round(n)));
}

export function clampOpacity(v: unknown): number {
    const n = num(v);
    return n === null ? 1 : Math.min(1, Math.max(MIN_PATTERN_OPACITY, n));
}

export function defaultChoices(): StudyChoices {
    return {
        smc: true,
        smcParts: Object.fromEntries(SMC_PARTS.map((p) => [p.key, p.key !== 'range'])),
        ictParts: Object.fromEntries(ICT_PARTS.map((p) => [p.key, p.on])),
        patterns: true,
        kinds: Object.fromEntries([...PATTERN_KINDS.map((k) => [k.key, true]), ...MORE_PATTERN_PARTS.map((p) => [p.key, p.on])]),
        patternOpacity: DEFAULT_PATTERN_OPACITY,
        priceAction: true,
        paParts: Object.fromEntries(PA_PARTS.map((p) => [p.key, p.on])),
        cycles: true,
        cycleParts: Object.fromEntries([...WY_PARTS, ...EW_PARTS].map((p) => [p.key, p.on])),
        arrows: true,
        levels: true,
        levelParts: Object.fromEntries(LEVEL_PARTS.map((p) => [p.key, true])),
        levelWidth: DEFAULT_LEVEL_WIDTH,
        sessions: false, // off until switched on (owner, 2026-12-10)
        sessionParts: Object.fromEntries(EXCHANGE_SESSIONS.map((s) => [s.key, s.on])),
        sessionDays: DEFAULT_SESSION_DAYS,
    };
}

export interface StudyDefaults {
    choices: StudyChoices;
    revision: string;
}

function record(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}

function checked(value: unknown, fallback: boolean): boolean {
    return typeof value === 'boolean' ? value : fallback;
}

function parts(value: unknown, base: Record<string, boolean>): Record<string, boolean> {
    const saved = record(value);
    return Object.fromEntries(Object.entries(base).map(([key, fallback]) => [key, checked(saved[key], fallback)]));
}

export function normalizeStudyChoices(value: unknown, base = defaultChoices()): StudyChoices {
    const saved = record(value);
    return {
        smc: checked(saved.smc, base.smc),
        smcParts: parts(saved.smcParts, base.smcParts),
        ictParts: parts(saved.ictParts, base.ictParts),
        patterns: checked(saved.patterns, base.patterns),
        kinds: parts(saved.kinds, base.kinds),
        patternOpacity: num(saved.patternOpacity) === null ? base.patternOpacity : clampOpacity(saved.patternOpacity),
        priceAction: checked(saved.priceAction, base.priceAction),
        paParts: parts(saved.paParts, base.paParts),
        cycles: checked(saved.cycles, base.cycles),
        cycleParts: parts(saved.cycleParts, base.cycleParts),
        arrows: checked(saved.arrows, base.arrows),
        levels: checked(saved.levels, base.levels),
        levelParts: parts(saved.levelParts, base.levelParts),
        levelWidth: num(saved.levelWidth) === null ? base.levelWidth : clampWidth(saved.levelWidth),
        sessions: checked(saved.sessions, base.sessions),
        sessionParts: parts(saved.sessionParts, base.sessionParts),
        sessionDays: num(saved.sessionDays) === null ? base.sessionDays : clampDays(saved.sessionDays),
    };
}
