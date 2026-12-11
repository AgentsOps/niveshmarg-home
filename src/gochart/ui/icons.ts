/** Outline icon paths (24-unit box) for the rail and panel controls. Constant data only. */
export const ICONS: Record<string, string[]> = {
    // Ask Nimo: a chat bubble with an assistant's face (antenna and eyes)
    nimo: ['M7.5 18L4 21V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2z', 'M12 6V3', 'M10.5 3h3', 'M9 11v2', 'M15 11v2'],
    // Studies: stacked layers
    studies: ['M12 3l9 5-9 5-9-5 9-5z', 'M3 13l9 5 9-5', 'M3 17.5l9 5 9-5'],
    // Strategy runner: play inside a ring
    runner: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M10 8.5v7l5.5-3.5z'],
    // Smart Money Concepts: price leaves an order block and breaks the last swing high (dashed)
    smc: ['M3 15h6v5H3z', 'M6 15l4-6 3 3 6-8', 'M15.5 4H19v3.5', 'M11.5 9h1.5', 'M15 9h1.5', 'M18.5 9h2.5'],
    // Chart patterns: an ascending triangle (flat top, rising lows) and its breakout
    patterns: ['M3 8h12', 'M3 21l12-9', 'M3 21L7 8L10 15.75L13 8L15 12', 'M15 12l6-8.5', 'M17.5 3.5H21V7'],
    // Market cycles: a price wave rising and falling around a range
    cycles: ['M2 16c3 0 3-8 6-8s3 8 6 8 3-8 6-8h2', 'M2 20h20'],
    // Price action & gaps: a candle gapping up above the last one, the gap's edges dashed
    priceaction: ['M7 13.5v2', 'M5 15.5h4v4H5z', 'M7 19.5v2', 'M17 2.5v2', 'M15 4.5h4v4.5h-4z', 'M17 9v1.5', 'M10.5 10.5h1.5', 'M13.5 10.5h1.5', 'M10.5 13.5h1.5', 'M13.5 13.5h1.5'],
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
    // Position size: a calculator with a display and +, −, ×, = keys
    calculator: ['M7 2.5h10a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2z', 'M8 5.5h8v3.5H8z', 'M8 14h3', 'M9.5 12.5v3', 'M13 14h3', 'M8.4 17.2l2.2 2.2', 'M10.6 17.2l-2.2 2.2', 'M13 17.4h3', 'M13 19.2h3'],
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
    // Market info: an i in a circle
    info: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 11v5.5', 'M12 7.6v.1'],
    // Reset settings: an arrow turning back (anticlockwise)
    reset: ['M4.5 13a7.5 7.5 0 1 0 2.2-5.3L4 10.4', 'M4 4.5v5.9h5.9'],
    send: ['M5 12h13', 'M12 5l7 7-7 7'],
    stop: ['M7 7h10v10H7z'],
    refresh: ['M20 11a8 8 0 1 0-2.3 5.7', 'M20 4v7h-7'],
    target: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z'],
    external: ['M14 4h6v6', 'M20 4l-9 9', 'M18 14v5H5V6h5'],
    trash: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13'],
    spark: ['M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z', 'M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z'],
};
