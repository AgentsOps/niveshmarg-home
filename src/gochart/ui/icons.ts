/** Outline icon paths (24-unit box) for the rail and panel controls. Constant data only. */
export const ICONS: Record<string, string[]> = {
    // Ask Nimo: a chat bubble with an assistant's face (antenna and eyes)
    nimo: ['M7.5 18L4 21V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2z', 'M12 6V3', 'M10.5 3h3', 'M9 11v2', 'M15 11v2'],
    // Studies: stacked layers
    studies: ['M12 3l9 5-9 5-9-5 9-5z', 'M3 13l9 5 9-5', 'M3 17.5l9 5 9-5'],
    // Strategy runner: play inside a ring
    runner: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M10 8.5v7l5.5-3.5z'],
    // Smart Money Concepts: an order block with price leaving it upward
    smc: ['M3 14h9v6H3z', 'M6 11l5-5 3 3 6-6', 'M16 3h4v4'],
    // Chart patterns: a head and shoulders over its neckline
    patterns: ['M2 18L6 12L9 15L12 6L15 15L18 12L22 18', 'M4 15.5h16'],
    // Market cycles: a price wave rising and falling around a range
    cycles: ['M2 16c3 0 3-8 6-8s3 8 6 8 3-8 6-8h2', 'M2 20h20'],
    // Price action & gaps: two candles with a gap between them
    priceaction: ['M6 4v3', 'M4 7h4v8H4z', 'M6 15v3', 'M18 9v2', 'M16 11h4v7h-4z', 'M18 18v2', 'M10 9h4'],
    // Economic calendar: a calendar page
    calendar: ['M4 6h16v15H4z', 'M4 10h16', 'M8 3v5', 'M16 3v5', 'M8 14h2', 'M14 14h2', 'M8 17.5h2'],
    // Correlation: two lines moving together
    correlation: ['M3 17l5-6 4 3 8-9', 'M3 21l5-6 4 3 8-9'],
    // Key levels: price lines, the middle one dashed
    levels: ['M3 6h18', 'M3 12h3.5', 'M10.25 12h3.5', 'M17.5 12h3.5', 'M3 18h18'],
    // Exchange sessions: a clock
    sessions: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 7v5l3.5 2'],
    // Alerts: a bell
    bell: ['M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z', 'M10 20.5a2 2 0 0 0 4 0'],
    // Position size: a calculator
    calculator: ['M6 3h12v18H6z', 'M8.5 6h7v3.5h-7z', 'M9 13h.01', 'M12 13h.01', 'M15 13h.01', 'M9 16.5h.01', 'M12 16.5h.01', 'M15 16.5h.01'],
    // Live signals: broadcast waves
    signals: ['M12 12h.01', 'M8.5 15.5a5 5 0 0 1 0-7', 'M15.5 8.5a5 5 0 0 1 0 7', 'M5.6 18.4a9 9 0 0 1 0-12.8', 'M18.4 5.6a9 9 0 0 1 0 12.8'],
    // Trade: up and down arrows (buy / sell)
    trade: ['M8 20V5', 'M4.5 8.5L8 5l3.5 3.5', 'M16 4v15', 'M12.5 15.5L16 19l3.5-3.5'],
    // Positions & orders: briefcase
    positions: ['M4 8h16v11H4z', 'M9 8V5.5h6V8', 'M4 13h16'],
    // Backtest results: history clock
    backtest: ['M3 12a9 9 0 1 0 3-6.7', 'M3 4v4.5h4.5', 'M12 7.5V12l3 2'],
    // Glossary: an open book
    glossary: ['M12 6.5C10 5 7 4.5 3 5v13c4-.5 7 0 9 1.5', 'M12 6.5C14 5 17 4.5 21 5v13c-4-.5-7 0-9 1.5', 'M12 6.5v13'],
    close: ['M6 6l12 12', 'M18 6L6 18'],
    search: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'M20 20l-4-4'],
    chevron: ['M9 6l6 6-6 6'],
    info: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 11v5', 'M12 7.5h.01'],
    send: ['M5 12h13', 'M12 5l7 7-7 7'],
    stop: ['M7 7h10v10H7z'],
    refresh: ['M20 11a8 8 0 1 0-2.3 5.7', 'M20 4v7h-7'],
    target: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z'],
    external: ['M14 4h6v6', 'M20 4l-9 9', 'M18 14v5H5V6h5'],
    trash: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13'],
    spark: ['M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z', 'M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z'],
};
