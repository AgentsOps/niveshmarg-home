import { isTimeframe } from "@/lib/gochart/instruments";

export const DEFAULT_TIMEFRAMES = ["5m", "15m", "1h", "4h", "1d"];

export interface RecorderConfig {
  enabled: boolean;
  timeframes: string[];
  durable: boolean;
}

export function recorderConfig(env: Record<string, string | undefined> = process.env): RecorderConfig {
  const off = ["off", "false", "0", "no"].includes(String(env.SIGNAL_RECORDER || "").trim().toLowerCase());
  const listed = String(env.SIGNAL_RECORD_TIMEFRAMES || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  const hasDatabase = Boolean(env.DATABASE_URL?.trim());
  return {
    enabled: !off && hasDatabase,
    timeframes: listed.length ? [...new Set(listed.filter(isTimeframe))] : DEFAULT_TIMEFRAMES,
    durable: hasDatabase && ["on", "true", "1", "yes"].includes(String(env.SIGNAL_RECORDER_DURABLE || "").trim().toLowerCase()),
  };
}

export function usesDurableRecorder(config: RecorderConfig, id: string, tf: string): boolean {
  return config.durable && (id === "BINANCE:BTCUSDT" || id === "BINANCE:ETHUSDT") &&
    (tf === "15m" || tf === "1h") && config.timeframes.includes(tf);
}
