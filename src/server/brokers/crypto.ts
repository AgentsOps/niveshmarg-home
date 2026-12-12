/**
 * Encrypts broker API keys at rest: AES-256-GCM under BROKER_KEY_SECRET (32 bytes, base64), a
 * fresh 12-byte IV per record, and the owner and exchange bound in as additional data, so a
 * record copied onto another user's or another exchange's row fails to decrypt.
 *
 * Stored layout: 1 byte version (1) | 12 bytes IV | 16 bytes auth tag | ciphertext.
 */
import type { Env } from "./http";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

export interface Credentials {
  apiKey: string;
  apiSecret: string;
  proxyUrl?: string;
}

const VERSION = 1;

/** The encryption key from BROKER_KEY_SECRET, or null when it is unset or not 32 bytes. */
export function brokerKey(env: Env = process.env): Buffer | null {
  const raw = env.BROKER_KEY_SECRET?.trim();
  if (!raw) return null;
  const key = Buffer.from(raw, "base64");
  return key.length === 32 ? key : null;
}

/** Why BROKER_KEY_SECRET can't be used, or null when it is fine. */
export function brokerKeyProblem(env: Env = process.env): string | null {
  const raw = env.BROKER_KEY_SECRET?.trim();
  if (!raw) return "BROKER_KEY_SECRET is not set.";
  return Buffer.from(raw, "base64").length === 32
    ? null
    : "BROKER_KEY_SECRET must be 32 bytes, base64-encoded (openssl rand -base64 32).";
}

function aad(userId: number, broker: string): Buffer {
  return Buffer.from(`nm-broker:${userId}:${broker}`);
}

export function encryptCredentials(creds: Credentials, owner: { userId: number; broker: string }, key: Buffer): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(aad(owner.userId, owner.broker));
  const body = Buffer.concat([
    cipher.update(JSON.stringify({ k: creds.apiKey, s: creds.apiSecret, p: creds.proxyUrl }), "utf8"),
    cipher.final(),
  ]);
  return Buffer.concat([Buffer.from([VERSION]), iv, cipher.getAuthTag(), body]);
}

/** Throws when the record was tampered with, belongs to another owner, or the key is wrong. */
export function decryptCredentials(blob: Buffer, owner: { userId: number; broker: string }, key: Buffer): Credentials {
  if (blob.length < 1 + 12 + 16 + 2 || blob[0] !== VERSION) throw new Error("Unreadable broker credentials.");
  const decipher = createDecipheriv("aes-256-gcm", key, blob.subarray(1, 13));
  decipher.setAAD(aad(owner.userId, owner.broker));
  decipher.setAuthTag(blob.subarray(13, 29));
  const json = Buffer.concat([decipher.update(blob.subarray(29)), decipher.final()]).toString("utf8");
  const { k, s, p } = JSON.parse(json) as { k: string; s: string; p?: string };
  return { apiKey: k, apiSecret: s, ...(p ? { proxyUrl: p } : {}) };
}

/** sha256 of the API key: spots the same key added twice without storing it readably. */
export function keyFingerprint(apiKey: string): string {
  return createHash("sha256").update(apiKey).digest("hex");
}

/** The last 4 characters, which is all the page ever shows of a key. */
export function keyHint(apiKey: string): string {
  return apiKey.slice(-4);
}
