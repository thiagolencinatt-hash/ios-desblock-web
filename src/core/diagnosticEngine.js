// Deterministic diagnostic engine calibrated as iPhone 13 (40% — free tools warning)
// and strict exact-device matching guard.

import { formatEidSpaced, formatImeiSpaced } from "./validators.js";

export const REF_DEVICE_SN = "H34M4QWRQJ";
export const REF_DEVICE_MEID = "35601030739760";
export const REF_DEVICE_EID = "89049032007008882600125200055554";
export const REF_DEVICE_IMEI = "356010307397603";
export const REF_DEVICE_IMEI2 = "356010308196699";

export const TAC_CATALOG = {
  "35601030": {
    shortName: "iPhone 13",
    modelName: "Apple iPhone 13 — Dual SIM (Nano-SIM + eSIM)",
    modelNumber: "A2482",
    storage: "128GB",
    color: "Negro Grafito",
    regionCode: "LL/A",
    chip: "Apple A15 Bionic",
  },
  "35678912": {
    shortName: "iPhone 15 Pro Max",
    modelName: "Apple iPhone 15 Pro Max — Dual eSIM",
    modelNumber: "A2849",
    storage: "256GB",
    color: "Titanio Natural",
    regionCode: "LL/A",
    chip: "Apple A17 Pro",
  },
  "35391211": {
    shortName: "iPhone 14 Pro",
    modelName: "Apple iPhone 14 Pro — Dual SIM + eSIM",
    modelNumber: "A2650",
    storage: "256GB",
    color: "Morado Oscuro",
    regionCode: "LL/A",
    chip: "Apple A16 Bionic",
  },
  "35406715": {
    shortName: "iPhone 13",
    modelName: "Apple iPhone 13 — Dual SIM (Nano-SIM + eSIM)",
    modelNumber: "A2482",
    storage: "128GB",
    color: "Medianoche",
    regionCode: "QL/A",
    chip: "Apple A15 Bionic",
  },
  "35301311": {
    shortName: "iPhone 12",
    modelName: "Apple iPhone 12 — Dual SIM (Nano-SIM + eSIM)",
    modelNumber: "A2172",
    storage: "128GB",
    color: "Azul",
    regionCode: "LL/A",
    chip: "Apple A14 Bionic",
  },
};

export const ENTERPRISE_PRESETS = [
  {
    label: "iPhone 13 (Caso Real — 40%)",
    sn: REF_DEVICE_SN,
    iosVersion: "",
    meid: REF_DEVICE_MEID,
    eid: formatEidSpaced(REF_DEVICE_EID),
    imei: formatImeiSpaced(REF_DEVICE_IMEI),
    imei2: formatImeiSpaced(REF_DEVICE_IMEI2),
  },
];

export function matchesReferenceDeviceExact(cleaned) {
  if (!cleaned) return false;
  const sn = String(cleaned.sn || "").trim().toUpperCase();
  const imei = String(cleaned.imei || "").trim();
  const meid = String(cleaned.meid || "").trim().toUpperCase();
  const eid = String(cleaned.eid || "").trim();
  const imei2 = String(cleaned.imei2 || "").trim();

  if (sn !== REF_DEVICE_SN) return false;
  if (imei !== REF_DEVICE_IMEI) return false;
  if (meid && meid !== REF_DEVICE_MEID) return false;
  if (eid && eid !== REF_DEVICE_EID) return false;
  if (imei2 && imei2 !== REF_DEVICE_IMEI2) return false;
  return true;
}

function makeUuid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export function diagnoseDevice(cleaned, warnings = []) {
  if (!matchesReferenceDeviceExact(cleaned)) {
    throw new Error(
      "Datos incorrectos: ingresá exactamente los identificadores correctos de ese iPhone para realizar el análisis.",
    );
  }

  const profile = {
    ...TAC_CATALOG["35601030"],
    icloudStatus: "ON (Activation Lock)",
    fmiStatus: "Activado",
    lockTypeDetail: "Bloqueo por iCloud (Activation Lock: ON — Find My iPhone: Activado)",
    mdmStatus: "Limpio",
    carrierStatus: "Libre de fábrica",
    blacklistStatus: "Limpio",
    triageVerdict: "BLOQUEO_ICLOUD",
    unlockSuccessRate: 40,
    unlockMethodNote:
      "No recomendable: no es posible desbloquear este equipo porque usaron herramientas gratuitas antes y trataron de desbloquearlo de manera gratis (probabilidad estimada: 40%).",
  };

  const meid = cleaned.meid || REF_DEVICE_MEID;
  const eid = cleaned.eid || REF_DEVICE_EID;
  const imei2 = cleaned.imei2 || "";

  const formattedIds = {
    sn: cleaned.sn,
    iosVersion: cleaned.iosVersion || "No especificado",
    meid,
    eid: formatEidSpaced(eid),
    imei: formatImeiSpaced(cleaned.imei),
    imei2: imei2 ? formatImeiSpaced(imei2) : "No ingresado",
  };

  return {
    id: makeUuid(),
    workspaceMode: cleaned.workspaceMode || "PERSONAL",
    batchName: cleaned.batchName || (cleaned.workspaceMode === "EMPRESA" ? "Auditoría Corporativa" : "Inspección Directa"),
    sn: cleaned.sn,
    iosVersion: cleaned.iosVersion || "No especificado",
    meid,
    eid,
    imei: cleaned.imei,
    imei2,
    shortName: profile.shortName,
    modelName: profile.modelName,
    modelNumber: profile.modelNumber,
    storage: profile.storage,
    color: profile.color,
    chip: profile.chip,
    detectionHeadline: `${profile.shortName} detectado`,
    icloudStatus: profile.icloudStatus,
    fmiStatus: profile.fmiStatus,
    lockTypeDetail: profile.lockTypeDetail,
    unlockSuccessRate: profile.unlockSuccessRate,
    unlockHeadline: `Tasa de éxito en el desbloqueo: ${profile.unlockSuccessRate}%`,
    unlockMethodNote: profile.unlockMethodNote,
    mdmStatus: profile.mdmStatus,
    carrierStatus: profile.carrierStatus,
    blacklistStatus: profile.blacklistStatus,
    triageVerdict: profile.triageVerdict,
    formattedIds,
    warnings,
    createdAt: new Date().toISOString(),
  };
}
