import fs from "node:fs";
import { describe, expect, it } from "vitest";
import {
  REF_DEVICE_EID,
  REF_DEVICE_IMEI,
  REF_DEVICE_IMEI2,
  REF_DEVICE_MEID,
  REF_DEVICE_SN,
  diagnoseDevice,
  matchesReferenceDeviceExact,
} from "../src/core/diagnosticEngine.js";
import {
  extractFieldsFromText,
  isValidImei,
  luhnCheck,
  validateDeviceInput,
} from "../src/core/validators.js";

describe("Validators, Luhn & Masking", () => {
  it("validates reference IMEIs with and without spaces", () => {
    expect(luhnCheck(REF_DEVICE_IMEI)).toBe(true);
    expect(luhnCheck(REF_DEVICE_IMEI2)).toBe(true);
    expect(isValidImei("35 601030 739760 3")).toBe(true);
    expect(isValidImei("35 601030 819669 9")).toBe(true);
    expect(isValidImei("356010307397604")).toBe(false);
  });

  it("normalizes spaces and allows empty optional iOS version", () => {
    const res = validateDeviceInput({
      sn: " h34m4qwrqj ",
      iosVersion: "",
      meid: REF_DEVICE_MEID,
      eid: "89049032 00700888 26001252 00055554",
      imei: "35 601030 739760 3",
      imei2: "35 601030 819669 9",
    });
    expect(res.ok).toBe(true);
    expect(res.cleaned.sn).toBe(REF_DEVICE_SN);
    expect(res.cleaned.iosVersion).toBe("No especificado");
    expect(res.cleaned.eid).toBe(REF_DEVICE_EID);
  });

  it("rejects duplicate IMEI2 and invalid SN/EID", () => {
    const res = validateDeviceInput({
      sn: "BAD-SN",
      eid: "1234",
      imei: REF_DEVICE_IMEI,
      imei2: REF_DEVICE_IMEI,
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
    expect(parsed.sn).toBe(REF_DEVICE_SN);
    expect(parsed.meid).toBe(REF_DEVICE_MEID);
    expect(parsed.eid).toBe(REF_DEVICE_EID);
    expect(parsed.imei).toBe(REF_DEVICE_IMEI);
    expect(parsed.imei2).toBe(REF_DEVICE_IMEI2);
    expect(parsed.iosVersion).toBe("17.6.1");
  });

  it("masks all 12 identifier inputs and includes both 3D modals and plans in HTML", () => {
    const html = fs.readFileSync("index.html", "utf8");
    for (const secret of [REF_DEVICE_SN, REF_DEVICE_MEID, REF_DEVICE_EID, REF_DEVICE_IMEI, REF_DEVICE_IMEI2]) {
      expect(html).not.toContain(secret);
    }
    for (const id of ["p-sn", "p-ios", "p-meid", "p-eid", "p-imei", "p-imei2", "e-sn", "e-ios", "e-meid", "e-eid", "e-imei", "e-imei2"]) {
      const m = html.match(new RegExp(`<input[^>]*id="${id}"[^>]*>`));
      expect(m).toBeTruthy();
      expect(m[0]).toContain('type="password"');
      expect(m[0]).toContain('placeholder="***');
    }
    expect(html).toContain('id="modal-old-version"');
    expect(html).toContain("VERSIÓN ANTIGUA");
    expect(html).toContain('id="btn-old-version-ok"');
    expect(html).toContain('id="modal-unlock-warning"');
    expect(html).toContain("NO RECOMENDABLE");
    expect(html).toContain('id="modal-need-key"');
    expect(html).toContain("$36.000");
    expect(html).toContain("$165.000");
    expect(html).toContain("$700.000");
  });
});

describe("Strict iPhone 13 Calibration (40% + Free Tools Warning)", () => {
  it("returns exact iPhone 13 profile at 40% with free tools note", () => {
    const val = validateDeviceInput({
      sn: REF_DEVICE_SN,
      iosVersion: "",
      meid: REF_DEVICE_MEID,
      eid: "89049032 00700888 26001252 00055554",
      imei: "35 601030 739760 3",
      imei2: "35 601030 819669 9",
      workspaceMode: "PERSONAL",
    });
    expect(val.ok).toBe(true);
    expect(matchesReferenceDeviceExact(val.cleaned)).toBe(true);

    const dev = diagnoseDevice(val.cleaned, val.warnings);
    expect(dev.detectionHeadline).toBe("iPhone 13 detectado");
    expect(dev.modelName).toBe("Apple iPhone 13 — Dual SIM (Nano-SIM + eSIM)");
    expect(dev.unlockSuccessRate).toBe(40);
    expect(dev.unlockHeadline).toBe("Tasa de éxito en el desbloqueo: 40%");
    expect(dev.unlockMethodNote.toLowerCase()).toContain("herramientas gratuitas");
    expect(dev.unlockMethodNote.toLowerCase()).toContain("manera gratis");
  });

  it("rejects any device that does not match the exact reference identifiers", () => {
    const other = validateDeviceInput({
      sn: "F2LXK9Q2N7P1",
      imei: "356789123456780",
    });
    expect(other.ok).toBe(true);
    expect(matchesReferenceDeviceExact(other.cleaned)).toBe(false);
    expect(() => diagnoseDevice(other.cleaned)).toThrow();
  });
});
