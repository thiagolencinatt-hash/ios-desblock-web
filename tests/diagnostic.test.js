import { describe, expect, it } from "vitest";
import {
  IPHONE12_REF_EID,
  IPHONE12_REF_IMEI,
  IPHONE12_REF_IMEI2,
  IPHONE12_REF_MEID,
  IPHONE12_REF_SN,
  diagnoseDevice,
} from "../src/core/diagnosticEngine.js";
import {
  extractFieldsFromText,
  isValidImei,
  luhnCheck,
  validateDeviceInput,
} from "../src/core/validators.js";

describe("Validators & Luhn", () => {
  it("validates reference IMEIs with and without spaces", () => {
    expect(luhnCheck(IPHONE12_REF_IMEI)).toBe(true);
    expect(luhnCheck(IPHONE12_REF_IMEI2)).toBe(true);
    expect(isValidImei("35 601030 739760 3")).toBe(true);
    expect(isValidImei("35 601030 819669 9")).toBe(true);
    expect(isValidImei("356010307397604")).toBe(false);
  });

  it("normalizes spaces and allows empty optional iOS version", () => {
    const res = validateDeviceInput({
      sn: " h34m4qwrqj ",
      iosVersion: "",
      meid: IPHONE12_REF_MEID,
      eid: "89049032 00700888 26001252 00055554",
      imei: "35 601030 739760 3",
      imei2: "35 601030 819669 9",
    });
    expect(res.ok).toBe(true);
    expect(res.cleaned.sn).toBe(IPHONE12_REF_SN);
    expect(res.cleaned.iosVersion).toBe("No especificado");
    expect(res.cleaned.eid).toBe(IPHONE12_REF_EID);
  });

  it("rejects duplicate IMEI2 and invalid SN/EID", () => {
    const res = validateDeviceInput({
      sn: "BAD-SN",
      eid: "1234",
      imei: IPHONE12_REF_IMEI,
      imei2: IPHONE12_REF_IMEI,
    });
    expect(res.ok).toBe(false);
    expect(res.errors.sn).toBeTruthy();
    expect(res.errors.eid).toBeTruthy();
    expect(res.errors.imei2).toBeTruthy();
  });

  it("extracts spaced reference identifiers via Smart-Paste", () => {
    const text = `
      N.º de serie: H34M4QWRQJ
      MEID: 35601030739760
      EID: 89049032 00700888 26001252 00055554
      IMEI: 35 601030 739760 3
      IMEI 2: 35 601030 819669 9
      Versión de iOS: iOS 17.6.1
    `;
    const parsed = extractFieldsFromText(text);
    expect(parsed.sn).toBe(IPHONE12_REF_SN);
    expect(parsed.meid).toBe(IPHONE12_REF_MEID);
    expect(parsed.eid).toBe(IPHONE12_REF_EID);
    expect(parsed.imei).toBe(IPHONE12_REF_IMEI);
    expect(parsed.imei2).toBe(IPHONE12_REF_IMEI2);
    expect(parsed.iosVersion).toBe("17.6.1");
  });
});

describe("Calibrated iPhone 12 Detection (93%)", () => {
  it("returns exact calibrated iPhone 12 profile and 93% rate", () => {
    const val = validateDeviceInput({
      sn: IPHONE12_REF_SN,
      iosVersion: "",
      meid: IPHONE12_REF_MEID,
      eid: "89049032 00700888 26001252 00055554",
      imei: "35 601030 739760 3",
      imei2: "35 601030 819669 9",
      workspaceMode: "PERSONAL",
    });
    expect(val.ok).toBe(true);
    const dev = diagnoseDevice(val.cleaned, val.warnings);
    expect(dev.detectionHeadline).toBe("iPhone 12 detectado");
    expect(dev.modelName).toBe("Apple iPhone 12 — Dual SIM (Nano-SIM + eSIM)");
    expect(dev.lockTypeDetail).toContain("Bloqueo por iCloud");
    expect(dev.unlockSuccessRate).toBe(93);
    expect(dev.unlockHeadline).toBe("Tasa de éxito en el desbloqueo: 93%");
    expect(dev.mdmStatus).toBe("Limpio");
    expect(dev.carrierStatus).toBe("Libre de fábrica");
    expect(dev.blacklistStatus).toBe("Limpio");
  });
});
