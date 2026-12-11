import { describe, expect, it } from "vitest";
import { dummyHash, generatePassword, hashPassword, passwordProblem, verifyPassword, type ScryptParams } from "@/server/auth/password";

const FAST: ScryptParams = { log2N: 10, r: 8, p: 1 }; // the real cost is 2^16; tests needn't wait

describe("passwords", () => {
  it("hashes with a fresh salt and verifies", async () => {
    const a = await hashPassword("correct horse battery", FAST);
    const b = await hashPassword("correct horse battery", FAST);
    expect(a).toMatch(/^scrypt\$10\$8\$1\$[\w-]+\$[\w-]{86}$/);
    expect(a).not.toBe(b);
    expect(await verifyPassword("correct horse battery", a)).toBe(true);
    expect(await verifyPassword("correct horse batterY", a)).toBe(false);
    expect(await verifyPassword("", a)).toBe(false);
  });

  it("verifies with the parameters stored in the hash", async () => {
    const stronger = await hashPassword("another passphrase", { log2N: 11, r: 4, p: 2 });
    expect(stronger.startsWith("scrypt$11$4$2$")).toBe(true);
    expect(await verifyPassword("another passphrase", stronger)).toBe(true);
  });

  it("treats NFC and NFD spellings alike", async () => {
    const h = await hashPassword("café au lait 42", FAST);
    expect(await verifyPassword("café au lait 42", h)).toBe(true);
  });

  it("refuses malformed or out-of-range hashes instead of throwing", async () => {
    for (const bad of ["", "plain", "bcrypt$x", "scrypt$30$8$1$c2FsdA$a2V5", "scrypt$10$8$1$c2FsdA$short", "scrypt$x$8$1$a$b"]) {
      expect(await verifyPassword("whatever password", bad)).toBe(false);
    }
  });

  it("refuses absurdly long passwords without hashing them", async () => {
    const h = await hashPassword("short enough pass", FAST);
    expect(await verifyPassword("x".repeat(10_000), h)).toBe(false);
  });

  it("has a dummy hash to spend the same time on unknown emails", async () => {
    const d = await dummyHash();
    expect(d).toBe(await dummyHash());
    expect(await verifyPassword("anything at all", d)).toBe(false);
  });

  it("says why a new password is refused", () => {
    expect(passwordProblem("short", "a@b.co")).toMatch(/at least 12/);
    expect(passwordProblem("Trader@Desk.io", "trader@desk.io")).toMatch(/email/);
    expect(passwordProblem("same old password", "a@b.co", "same old password")).toMatch(/different/);
    expect(passwordProblem("x".repeat(257), "a@b.co")).toMatch(/at most/);
    expect(passwordProblem("four unrelated words", "a@b.co", "previous one here")).toBeNull();
  });

  it("generates readable temporary passwords that pass the rules", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 50; i++) {
      const p = generatePassword();
      expect(p).toMatch(/^[a-km-zA-HJ-NP-Z2-9]{5}(-[a-km-zA-HJ-NP-Z2-9]{5}){3}$/);
      expect(passwordProblem(p, "a@b.co")).toBeNull();
      seen.add(p);
    }
    expect(seen.size).toBe(50);
  });
});
