import { beforeEach, describe, expect, it } from "vitest";
import {
  canAnalyzeDevice,
  consumeAnalysisCredit,
  generateAdminKeyWithPin,
  generateLicenseKey,
  hashPassword,
  loginUser,
  redeemExtraKey,
  registerWithKey,
  verifyKeySignature,
  verifyPassword,
} from "../src/core/licensing.js";
import { resetAllStorageForTests } from "../src/core/storage.js";

beforeEach(() => {
  resetAllStorageForTests();
});

describe("Web Crypto Licensing, Auth & 1-Key = 1-Analysis", () => {
  it("generates and verifies HMAC-SHA256 license keys", async () => {
    const key = await generateLicenseKey("PRO");
    expect(key).toMatch(/^IOSD-PRO-[0-9A-F]{8}-[0-9A-F]{6}$/);
    const check = await verifyKeySignature(key);
    expect(check.valid).toBe(true);
    expect(check.tier).toBe("PRO");
  });

  it("rejects tampered or malformed license keys", async () => {
    const key = await generateLicenseKey("BIZ");
    const tampered = `${key.slice(0, -1)}${key.endsWith("A") ? "B" : "A"}`;
    expect((await verifyKeySignature(tampered)).valid).toBe(false);
    expect((await verifyKeySignature("INVALID-KEY")).valid).toBe(false);
  });

  it("hashes and verifies passwords with PBKDF2-SHA256", async () => {
    const { hashHex, saltHex } = await hashPassword("claveSegura2026");
    expect(hashHex).toHaveLength(64);
    expect(await verifyPassword("claveSegura2026", hashHex, saltHex)).toBe(true);
    expect(await verifyPassword("otraClave", hashHex, saltHex)).toBe(false);
  });

  it("registers with valid key, blocks reuse, and allows login", async () => {
    const key = await generateLicenseKey("PRO");
    const reg = await registerWithKey({ licenseKey: key, username: "demo.user", password: "safePassword" });
    expect(reg.ok).toBe(true);
    expect(reg.data.username).toBe("demo.user");
    expect(reg.data.remainingAnalyses).toBe(1);

    const reuse = await registerWithKey({ licenseKey: key, username: "other.user", password: "safePassword" });
    expect(reuse.ok).toBe(false);

    const badLogin = await loginUser({ username: "demo.user", password: "wrong" });
    expect(badLogin.ok).toBe(false);

    const okLogin = await loginUser({ username: "demo.user", password: "safePassword" });
    expect(okLogin.ok).toBe(true);
  });

  it("enforces strictly 1 device analysis per key and unlocks +1 with a new key", async () => {
    const key1 = await generateLicenseKey("PRO");
    const key2 = await generateLicenseKey("PRO");
    await registerWithKey({ licenseKey: key1, username: "single.use", password: "safePassword" });

    expect(canAnalyzeDevice().allowed).toBe(true);
    expect(canAnalyzeDevice().remaining).toBe(1);

    const first = consumeAnalysisCredit();
    expect(first.ok).toBe(true);
    expect(first.remaining).toBe(0);
    expect(canAnalyzeDevice().allowed).toBe(false);

    const blocked = consumeAnalysisCredit();
    expect(blocked.ok).toBe(false);

    // Reusing key1 must fail
    expect((await redeemExtraKey(key1)).ok).toBe(false);

    // Fresh key2 adds exactly +1 analysis
    const extra = await redeemExtraKey(key2);
    expect(extra.ok).toBe(true);
    expect(extra.data.remainingAnalyses).toBe(1);
    expect(consumeAnalysisCredit().ok).toBe(true);
    expect(canAnalyzeDevice().allowed).toBe(false);
  });

  it("validates admin master PIN before generating keys", async () => {
    const denied = await generateAdminKeyWithPin("000000", "PRO");
    expect(denied.ok).toBe(false);
    const allowed = await generateAdminKeyWithPin("202688", "ENT");
    expect(allowed.ok).toBe(true);
    expect((await verifyKeySignature(allowed.licenseKey)).valid).toBe(true);
  });
});
