/**
 * Same-origin WebSocket server for `/ws/live/<canonical_id>/` (Node.js port of
 * niveshmarg-edge LiveMarketDataConsumer).
 *
 * Registers its upgrade handler on `globalThis.__nmWsUpgradeHandler` inside Next.js startup
 * (`src/instrumentation.ts`), so `server.mjs` works identically in `next dev` and standalone Docker.
 */
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";
import { sessionCookieName } from "@/server/auth/cookie";
import { findSession } from "@/server/auth/store";
import { getPool } from "@/server/db/pool";
import { resolveChartInstrument } from "@/server/market/resolve";
import { liveFeed, type LiveFeedEvent } from "./feedManager";
import type { LivePriceSnapshot } from "./barBuilder";

declare global {
  var __nmWsUpgradeHandler: ((req: IncomingMessage, socket: Duplex, head: Buffer) => boolean) | undefined;
  var __nmLiveWss: WebSocketServer | undefined;
}

const LIVE_PATH_RE = /^\/ws\/live\/([^/]+)\/?$/;

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function rejectUpgrade(socket: Duplex, status: number, reason: string): void {
  try {
    socket.write(`HTTP/1.1 ${status} ${reason}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  } catch {
    /* ignore */
  }
  socket.destroy();
}

function formatLatestPrice(snap: LivePriceSnapshot | null) {
  if (!snap) return null;
  return {
    canonical_id: snap.canonicalId,
    price: snap.price,
    volume: snap.volume,
    timestamp: snap.timestamp,
    bar: snap.bar,
    ...(snap.spread !== undefined ? { spread: snap.spread } : {}),
    ...(snap.stale ? { stale: true } : {}),
  };
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState !== 1) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    /* ignore */
  }
}

export async function verifyWsSession(req: IncomingMessage): Promise<boolean> {
  const pool = getPool();
  if (!pool) return true; // test/stateless mode without DB (matches api/gochart/dal behavior)
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[sessionCookieName()];
  if (!token) return false;
  const session = await findSession(pool, token).catch(() => null);
  return session !== null && !session.user.disabled;
}

export function extractLiveSymbol(url: string | undefined): string | null {
  if (!url) return null;
  const path = url.split("?")[0];
  const m = LIVE_PATH_RE.exec(path);
  return m ? m[1] : null;
}

export function handleLiveWsUpgrade(
  req: IncomingMessage,
  socket: Duplex,
  head: Buffer,
  wss: WebSocketServer,
): boolean {
  const rawSym = extractLiveSymbol(req.url);
  if (!rawSym) return false;

  const onPreUpgradeErr = () => {
    /* ignore premature disconnect while authenticating */
  };
  socket.once("error", onPreUpgradeErr);

  void (async () => {
    try {
      const ok = await verifyWsSession(req);
      if (socket.destroyed) return;
      if (!ok) {
        socket.removeListener("error", onPreUpgradeErr);
        rejectUpgrade(socket, 401, "Unauthorized");
        return;
      }
      const { instrument: inst } = await resolveChartInstrument(rawSym);
      if (socket.destroyed) return;
      if (!inst) {
        socket.removeListener("error", onPreUpgradeErr);
        rejectUpgrade(socket, 404, "Not Found");
        return;
      }
      socket.removeListener("error", onPreUpgradeErr);
      wss.handleUpgrade(req, socket, head, (ws) => {
        const canonicalId = liveFeed.registerView(inst.id);
        const latest = formatLatestPrice(liveFeed.getLatestTick(canonicalId));
        sendJson(ws, {
          type: "connection_established",
          canonical_id: canonicalId,
          status: "subscribed",
          latest_price: latest,
        });

        const off = liveFeed.subscribe(canonicalId, (ev: LiveFeedEvent) => {
          if (ev.type === "tick") {
            sendJson(ws, {
              type: "tick",
              canonical_id: canonicalId,
              price: ev.data.price,
              volume: ev.data.volume,
              timestamp: ev.data.timestamp,
              bar: ev.data.bar,
              ...(ev.data.spread !== undefined ? { spread: ev.data.spread } : {}),
              ...(ev.snapshot ? { snapshot: true } : {}),
            });
          } else if (ev.type === "bar_closed") {
            sendJson(ws, {
              type: "bar_closed",
              canonical_id: canonicalId,
              bar: ev.data,
            });
          } else if (ev.type === "reconnected") {
            sendJson(ws, {
              type: "reconnected",
              canonical_id: canonicalId,
            });
          }
        });

        ws.on("message", (raw) => {
          try {
            const msg = JSON.parse(String(raw)) as { action?: string };
            if (msg?.action === "ping") {
              liveFeed.registerView(canonicalId);
              sendJson(ws, { action: "pong" });
            }
          } catch {
            /* ignore malformed client packet */
          }
        });

        const cleanup = () => {
          off();
        };
        ws.once("close", cleanup);
        ws.once("error", cleanup);
      });
    } catch {
      rejectUpgrade(socket, 500, "Internal Server Error");
    }
  })();

  return true;
}

export function attachWsUpgradeHandler(): void {
  if (globalThis.__nmWsUpgradeHandler) return;
  const wss = globalThis.__nmLiveWss || (globalThis.__nmLiveWss = new WebSocketServer({ noServer: true }));
  globalThis.__nmWsUpgradeHandler = (req, socket, head) => handleLiveWsUpgrade(req, socket, head, wss);
}
