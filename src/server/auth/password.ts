/**
 * Password hashing with scrypt from node:crypto (no native dependency). The stored string carries
 * its parameters, `scrypt$<log2 N>$<r>$<p>$<salt>$<key>` (salt and key base64url), so the cost can
 * be raised later without breaking existing hashes.
 */
import { randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "node:crypto";

export interface ScryptParams {
  log2N: number;
  r: number;
  p: number;
}

/** 64 MiB and about a tenth of a second per hash: OWASP's scrypt guidance, on the light side. */
export const DEFAULT_PARAMS: ScryptParams = { log2N: 16, r: 8, p: 1 };

const KEY_LEN = 64;
const SALT_LEN = 16;
export const MIN_PASSWORD_LENGTH = 12;
/** Long enough for any passphrase; stops someone posting megabytes to the hash. */
export const MAX_PASSWORD_LENGTH = 256;

function scrypt(password: string, salt: Buffer, params: ScryptParams): Promise<Buffer> {
  const N = 2 ** params.log2N;
  const options: ScryptOptions = { N, r: params.r, p: params.p, maxmem: 256 * N * params.r };
  return new Promise((resolve, reject) =>
    scryptCb(password.normalize("NFKC"), salt, KEY_LEN, options, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

export async function hashPassword(password: string, params: ScryptParams = DEFAULT_PARAMS): Promise<string> {
  const salt = randomBytes(SALT_LEN);
  const key = await scrypt(password, salt, params);
  return ["scrypt", params.log2N, params.r, params.p, salt.toString("base64url"), key.toString("base64url")].join("$");
}

function parse(stored: string): { params: ScryptParams; salt: Buffer; key: Buffer } | null {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return null;
  const [log2N, r, p] = parts.slice(1, 4).map(Number);
  if (![log2N, r, p].every(Number.isInteger) || log2N < 10 || log2N > 20 || r < 1 || r > 32 || p < 1 || p > 16) return null;
  const salt = Buffer.from(parts[4], "base64url");
  const key = Buffer.from(parts[5], "base64url");
  if (!salt.length || key.length !== KEY_LEN) return null;
  return { params: { log2N, r, p }, salt, key };
}

/** True when `password` matches `stored`; false for a malformed hash. Compared in constant time. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parsed = parse(stored);
  if (!parsed || password.length > MAX_PASSWORD_LENGTH) return false;
  const key = await scrypt(password, parsed.salt, parsed.params);
  return timingSafeEqual(key, parsed.key);
}

let dummy: Promise<string> | null = null;

/**
 * Checked against when the email is unknown, so a sign-in takes as long whether or not the account
 * exists and the timing doesn't reveal which emails do.
 */
export function dummyHash(): Promise<string> {
  return (dummy ??= hashPassword(randomBytes(18).toString("base64url")));
}

/** Why a new password is refused, or null when it is acceptable. */
export function passwordProblem(password: string, email: string, current?: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (password.length > MAX_PASSWORD_LENGTH) return `Use at most ${MAX_PASSWORD_LENGTH} characters.`;
  if (password.trim().toLowerCase() === email.trim().toLowerCase()) return "The password can't be your email address.";
  if (current !== undefined && password === current) return "Choose a password different from the current one.";
  return null;
}

/** A random temporary password, easy to read out: 4 groups of 5 letters and digits. */
export function generatePassword(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const chars = Array.from({ length: 20 }, () => alphabet[randomInt(alphabet.length)]);
  return [0, 5, 10, 15].map((i) => chars.slice(i, i + 5).join("")).join("-");
}
