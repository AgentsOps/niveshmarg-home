/**
 * The broker plumbing that needs no database: key encryption, each exchange's request signing
 * and key check (against a fake fetch), error mapping, and the HTTP client's guard rails.
 */
import { createHmac, randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { describe, expect, it } from "vitest";
import { coindcx, coindcxBody, coindcxSignature } from "@/server/brokers/coindcx";
import { brokerKey, brokerKeyProblem, decryptCredentials, encryptCredentials, keyFingerprint, keyHint } from "@/server/brokers/crypto";
import { delta, deltaSignature } from "@/server/brokers/delta";
import { egressIp, forgetEgressIp } from "@/server/brokers/egress";
import { allowedBase, BrokerError, safeMessage, send, type FetchLike } from "@/server/brokers/http";
import { validateBrokerProxy } from "@/server/brokers/proxy";
import { shark, sharkQuery, sharkSignature } from "@/server/brokers/shark";

const CREDS = { apiKey: "AKdemo1234key5678", apiSecret: "S3cr3t-demo-secret-0000" };
const NOW = 1_765_500_000_123; // ms

interface Seen {
  url: string;
  init: RequestInit;
}

/** A fetch that records the request and answers with `status` and `body`. */
function fakeFetch(status: number, body: unknown, headers: Record<string, string> = {}): { fetchImpl: FetchLike; seen: Seen[] } {
  const seen: Seen[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    seen.push({ url, init });
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers });
  };
  return { fetchImpl, seen };
}

const header = (s: Seen, name: string) => (s.init.headers as Record<string, string>)[name];

it("tunnels Delta and Shark history requests through the selected proxies without putting exchange keys in CONNECT", async () => {
  const connects: { url: string | undefined; proxyAuth: string | undefined; apiKey: string | string[] | undefined }[] = [];
  const proxy = createServer();
  proxy.on("connect", (request, socket) => {
    connects.push({ url: request.url, proxyAuth: request.headers["proxy-authorization"], apiKey: request.headers["api-key"] });
    socket.end("HTTP/1.1 407 Proxy Authentication Required\r\nContent-Length: 0\r\n\r\n");
  });
  proxy.listen(0, "127.0.0.1");
  try {
    await once(proxy, "listening");
    const address = proxy.address();
    if (!address || typeof address === "string") throw new Error("Expected a TCP proxy");
    const env = { BROKER_DELTA_PROXY_URL: `http://demo:p%40ss@127.0.0.1:${address.port}` };
    await expect(delta.verify(CREDS, { env })).rejects.toMatchObject({ kind: "network", message: expect.stringMatching(/proxy/i) });
    await expect(delta.sync(CREDS, {}, { env, backfillFrom: NOW - 86_400_000 }).next()).rejects.toMatchObject({ kind: "network" });
    const expected = { url: "api.india.delta.exchange:443", proxyAuth: "Basic " + Buffer.from("demo:p@ss").toString("base64"), apiKey: undefined };
    expect(connects).toEqual([expected, expected]);
    const sharkDefault = { BROKER_SHARK_PROXY_URL: env.BROKER_DELTA_PROXY_URL };
    const custom = `http://custom:secret@127.0.0.1:${address.port}`;
    await expect(shark.verify(CREDS, { env: sharkDefault })).rejects.toMatchObject({ kind: "network" });
    await expect(shark.sync(CREDS, {}, { env: sharkDefault, proxyUrl: custom, backfillFrom: NOW - 86_400_000 }).next()).rejects.toMatchObject({ kind: "network" });
    expect(connects.slice(2)).toEqual([
      { ...expected, url: "api.sharkexchange.in:443" },
      { ...expected, url: "api.sharkexchange.in:443", proxyAuth: "Basic " + Buffer.from("custom:secret").toString("base64") },
    ]);
    await expect(shark.verify(CREDS, { env: {}, proxyUrl: custom })).rejects.toMatchObject({ kind: "network", message: expect.stringContaining("approved") });
    expect(connects).toHaveLength(4);
    await expect(delta.verify(CREDS, { env: { BROKER_DELTA_PROXY_URL: "bad proxy" } }))
      .rejects.toMatchObject({ kind: "network", message: expect.stringContaining("URL is invalid") });
  } finally {
    await new Promise<void>((resolve) => proxy.close(() => resolve()));
  }
});

it("allows user-entered proxies only at approved origins, regardless of URL credentials", () => {
  const env = { BROKER_SHARK_PROXY_URL: "http://default:secret@proxy.example:8080", BROKER_PROXY_ALLOWED_ORIGINS: "https://second.example:9000" };
  expect(validateBrokerProxy("http://user:pass@proxy.example:8080", env)).toBeNull();
  expect(validateBrokerProxy("https://second.example:9000", env)).toBeNull();
  for (const denied of ["http://proxy.example:8081", "http://proxy.example:8080@127.0.0.1", "http://proxy.example:8080/path", "socks5://proxy.example:8080"]) {
    expect(validateBrokerProxy(denied, env)).toBeTruthy();
  }
});

describe("key encryption", () => {
  const key = randomBytes(32);
  const owner = { userId: 7, broker: "delta" };

  it("round-trips, with a fresh IV each time", () => {
    const a = encryptCredentials(CREDS, owner, key);
    const b = encryptCredentials(CREDS, owner, key);
    expect(a.equals(b)).toBe(false);
    expect(a.includes(Buffer.from(CREDS.apiSecret))).toBe(false);
    expect(decryptCredentials(a, owner, key)).toEqual(CREDS);
  });

  it("refuses a tampered record, the wrong key, and another owner's or exchange's row", () => {
    const blob = encryptCredentials(CREDS, owner, key);
    const tampered = Buffer.from(blob);
    tampered[tampered.length - 1] ^= 1;
    expect(() => decryptCredentials(tampered, owner, key)).toThrow();
    expect(() => decryptCredentials(blob, owner, randomBytes(32))).toThrow();
    expect(() => decryptCredentials(blob, { userId: 8, broker: "delta" }, key)).toThrow();
    expect(() => decryptCredentials(blob, { userId: 7, broker: "shark" }, key)).toThrow();
    expect(() => decryptCredentials(Buffer.from([2, 1, 2]), owner, key)).toThrow();
  });

  it("reads BROKER_KEY_SECRET only when it is 32 bytes of base64", () => {
    const good = randomBytes(32).toString("base64");
    expect(brokerKey({ BROKER_KEY_SECRET: good })?.length).toBe(32);
    expect(brokerKey({})).toBeNull();
    expect(brokerKey({ BROKER_KEY_SECRET: randomBytes(16).toString("base64") })).toBeNull();
    expect(brokerKeyProblem({ BROKER_KEY_SECRET: good })).toBeNull();
    expect(brokerKeyProblem({})).toMatch(/not set/);
    expect(brokerKeyProblem({ BROKER_KEY_SECRET: "short" })).toMatch(/32 bytes/);
  });

  it("keeps only a hint and a fingerprint of the key readable", () => {
    expect(keyHint(CREDS.apiKey)).toBe("5678");
    expect(keyFingerprint(CREDS.apiKey)).toMatch(/^[0-9a-f]{64}$/);
    expect(keyFingerprint(CREDS.apiKey)).not.toContain(CREDS.apiKey);
  });
});

describe("Delta Exchange India", () => {
  it("signs METHOD + timestamp + path + ?query + body, as in Delta's own example", () => {
    // docs.delta.exchange: echo -n "GET1542110948/v2/orders?product_id=1&state=open" | openssl dgst -sha256 -hmac <secret>
    const expected = createHmac("sha256", "secret").update("GET1542110948/v2/orders?product_id=1&state=open").digest("hex");
    expect(deltaSignature("secret", "GET", "1542110948", "/v2/orders", "product_id=1&state=open", "")).toBe(expected);
    expect(deltaSignature("secret", "GET", "1", "/v2/fills", "", "")).toBe(createHmac("sha256", "secret").update("GET1/v2/fills").digest("hex"));
  });

  it("checks a key by reading one fill, signed with a seconds timestamp", async () => {
    const { fetchImpl, seen } = fakeFetch(200, { success: true, result: [], meta: { after: null } });
    await delta.verify(CREDS, { fetchImpl, now: () => NOW, env: {} });
    const [req] = seen;
    expect(req.url).toBe("https://api.india.delta.exchange/v2/fills?page_size=1");
    expect(req.init.method).toBe("GET");
    expect(req.init.redirect).toBe("error");
    expect(header(req, "api-key")).toBe(CREDS.apiKey);
    expect(header(req, "timestamp")).toBe("1765500000");
    expect(header(req, "signature")).toBe(deltaSignature(CREDS.apiSecret, "GET", "1765500000", "/v2/fills", "page_size=1", ""));
    expect(header(req, "user-agent")).toMatch(/niveshmarg/);
  });

  it.each([
    [401, { success: false, error: { code: "invalid_api_key" } }, "auth", /Delta Exchange India key/],
    [401, { success: false, error: { code: "ip_not_whitelisted_for_api_key", context: { client_ip: "203.0.113.9" } } }, "ip", /203\.0\.113\.9/],
    [401, { error: "SignatureExpired", message: "your signature has expired" }, "clock", /clock/],
    [403, { success: false, error: { code: "UnauthorizedApiAccess" } }, "permission", /Read Data/],
    [401, { success: false, error: { code: "Signature Mismatch" } }, "auth", /secret/],
    [500, { success: false, error: { code: "internal_error" } }, "exchange", /HTTP 500/],
  ])("explains HTTP %i %j as %s", async (status, body, kind, text) => {
    const { fetchImpl } = fakeFetch(status, body);
    const err = await delta.verify(CREDS, { fetchImpl, now: () => NOW, env: {} }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(BrokerError);
    expect((err as BrokerError).kind).toBe(kind);
    expect((err as BrokerError).message).toMatch(text);
    expect((err as BrokerError).message).not.toContain(CREDS.apiSecret);
  });

  it("waits as long as a 429 asks", async () => {
    const { fetchImpl } = fakeFetch(429, { error: { code: "rate_limit" } }, { "X-RATE-LIMIT-RESET": "2500" });
    const err = (await delta.verify(CREDS, { fetchImpl, now: () => NOW, env: {} }).catch((e: unknown) => e)) as BrokerError;
    expect(err.kind).toBe("rate_limit");
    expect(err.retryAfterMs).toBe(2500);
  });

  it("can point at a testnet or a local fake, but only https or this machine", () => {
    expect(delta.baseUrl({ BROKER_DELTA_URL: "https://cdn-ind.testnet.deltaex.org/" })).toBe("https://cdn-ind.testnet.deltaex.org");
    expect(delta.baseUrl({ BROKER_DELTA_URL: "http://127.0.0.1:4100" })).toBe("http://127.0.0.1:4100");
    expect(delta.baseUrl({ BROKER_DELTA_URL: "http://evil.example" })).toBe("https://api.india.delta.exchange");
  });
});

describe("Shark Exchange", () => {
  it("verifies a key with one signed futures-wallet read, timestamp (ms) last", async () => {
    expect(sharkQuery({ pageSize: 1, symbol: "BTCINR" }, NOW)).toBe(`pageSize=1&symbol=BTCINR&timestamp=${NOW}`);
    const { fetchImpl, seen } = fakeFetch(200, { walletBalance: "0", marginAsset: "INR" });
    await shark.verify(CREDS, { fetchImpl, now: () => NOW, env: {} });
    expect(seen).toHaveLength(1);
    const [req] = seen;
    const query = `marginAsset=INR&timestamp=${NOW}`;
    expect(req.url).toBe(`https://api.sharkexchange.in/v1/wallet/futures-wallet/details?${query}`);
    expect(header(req, "api-key")).toBe(CREDS.apiKey);
    expect(header(req, "signature")).toBe(sharkSignature(CREDS.apiSecret, query));
    expect(header(req, "signature")).toBe(createHmac("sha256", CREDS.apiSecret).update(query).digest("hex"));
  });

  it("maps refusals by status and message, without echoing the key", async () => {
    const auth = await shark.verify(CREDS, { ...fakeFetch(401, { message: `Invalid api-key ${CREDS.apiKey}` }), now: () => NOW, env: {} }).catch((e: unknown) => e);
    expect((auth as BrokerError).kind).toBe("auth");
    expect((auth as BrokerError).message).not.toContain(CREDS.apiKey);
    const limit = await shark.verify(CREDS, { ...fakeFetch(400, { code: 3020, message: "API request limit exceeded" }), now: () => NOW, env: {} }).catch((e: unknown) => e);
    expect((limit as BrokerError).kind).toBe("rate_limit");
    const stale = await shark.verify(CREDS, { ...fakeFetch(400, { message: "Timestamp outside recvWindow" }), now: () => NOW, env: {} }).catch((e: unknown) => e);
    expect((stale as BrokerError).kind).toBe("clock");
    await expect(shark.verify(CREDS, { ...fakeFetch(403, { message: "Access denied", details: "IP 203.0.113.5 is not white listed" }), env: {} }))
      .rejects.toMatchObject({ kind: "ip", message: expect.stringContaining("203.0.113.5") });
    await expect(shark.verify(CREDS, { ...fakeFetch(200, { error: "4002", message: "Access denied" }), env: {} })).rejects.toMatchObject({ kind: "auth" });
    const refused = await shark.verify(CREDS, { ...fakeFetch(200, { success: false, message: "nope" }), now: () => NOW, env: {} }).catch((e: unknown) => e);
    expect((refused as BrokerError).kind).toBe("exchange");
    await expect(shark.verify(CREDS, { ...fakeFetch(200, { message: "Unexpected response" }), env: {} })).rejects.toMatchObject({ kind: "exchange", message: expect.stringContaining("futures wallet") });
  });
});

describe("CoinDCX", () => {
  it("POSTs the compact JSON body it signs, timestamp (ms) included", async () => {
    expect(coindcxBody({ limit: 1 }, NOW)).toBe(`{"limit":1,"timestamp":${NOW}}`);
    const { fetchImpl, seen } = fakeFetch(200, []);
    await coindcx.verify(CREDS, { fetchImpl, now: () => NOW, env: {} });
    const [req] = seen;
    expect(req.url).toBe("https://api.coindcx.com/exchange/v1/orders/trade_history");
    expect(req.init.method).toBe("POST");
    expect(req.init.body).toBe(`{"limit":1,"timestamp":${NOW}}`);
    expect(header(req, "x-auth-apikey")).toBe(CREDS.apiKey);
    expect(header(req, "x-auth-signature")).toBe(coindcxSignature(CREDS.apiSecret, String(req.init.body)));
    expect(header(req, "content-type")).toBe("application/json");
  });

  it("treats anything but a list as a refusal", async () => {
    const auth = await coindcx.verify(CREDS, { ...fakeFetch(401, { code: 401, message: "Invalid credentials", status: "error" }), now: () => NOW, env: {} }).catch((e: unknown) => e);
    expect((auth as BrokerError).kind).toBe("auth");
    const ip = await coindcx.verify(CREDS, { ...fakeFetch(403, { message: "IP not allowed for this API key" }), now: () => NOW, env: {} }).catch((e: unknown) => e);
    expect((ip as BrokerError).kind).toBe("ip");
    const odd = await coindcx.verify(CREDS, { ...fakeFetch(200, { message: "maintenance" }), now: () => NOW, env: {} }).catch((e: unknown) => e);
    expect((odd as BrokerError).kind).toBe("exchange");
  });
});

describe("the HTTP client", () => {
  it("allows https, and http only to this machine", () => {
    expect(allowedBase("https://api.coindcx.com")).toBe(true);
    expect(allowedBase("http://localhost:4100")).toBe(true);
    expect(allowedBase("http://127.0.0.1:4100")).toBe(true);
    expect(allowedBase("http://api.coindcx.com")).toBe(false);
    expect(allowedBase("https://user:pw@api.coindcx.com")).toBe(false);
    expect(allowedBase("ftp://x")).toBe(false);
    expect(allowedBase("not a url")).toBe(false);
  });

  it("refuses a disallowed base before sending anything", async () => {
    const { fetchImpl, seen } = fakeFetch(200, {});
    await expect(send({ base: "http://10.0.0.5", method: "GET", path: "/x", headers: {}, fetchImpl })).rejects.toMatchObject({ kind: "network" });
    expect(seen).toHaveLength(0);
  });

  it("reports a timeout or an unreachable exchange as a network error", async () => {
    const timeout: FetchLike = async () => {
      throw Object.assign(new Error("timed out"), { name: "TimeoutError" });
    };
    await expect(send({ base: "https://api.coindcx.com", method: "GET", path: "/", headers: {}, fetchImpl: timeout })).rejects.toMatchObject({ kind: "network", message: /15 seconds/ });
    const down: FetchLike = async () => {
      throw new TypeError("fetch failed");
    };
    await expect(send({ base: "https://api.coindcx.com", method: "GET", path: "/", headers: {}, fetchImpl: down })).rejects.toMatchObject({ kind: "network" });
  });

  it("keeps non-JSON answers short, and strips secrets and token-like strings from messages", async () => {
    const res = await send({ base: "https://api.coindcx.com", method: "GET", path: "/", headers: {}, fetchImpl: fakeFetch(502, "<html>Bad gateway</html>").fetchImpl });
    expect(res.status).toBe(502);
    expect(res.body).toEqual({ nonJson: "<html>Bad gateway</html>" });
    expect(safeMessage(`bad key ${CREDS.apiKey} and ${"x".repeat(40)}`, [CREDS.apiKey])).toBe("bad key … and …");
    expect(safeMessage("a".repeat(500)).length).toBeLessThanOrEqual(160);
  });
});

describe("the server's outgoing IP", () => {
  it("uses BROKER_EGRESS_IP without a lookup, else asks once and remembers", async () => {
    let calls = 0;
    const echo = (async () => {
      calls++;
      return new Response(JSON.stringify({ ip: "198.51.100.4" }));
    }) as unknown as typeof fetch;
    forgetEgressIp();
    expect(await egressIp({ BROKER_EGRESS_IP: "203.0.113.1" }, echo)).toBe("203.0.113.1");
    expect(calls).toBe(0);
    expect(await egressIp({}, echo, 1000)).toBe("198.51.100.4");
    expect(await egressIp({}, echo, 2000)).toBe("198.51.100.4");
    expect(calls).toBe(1);
    forgetEgressIp();
    const broken = (async () => new Response("<html>")) as unknown as typeof fetch;
    expect(await egressIp({}, broken)).toBeNull();
    forgetEgressIp();
  });
});
