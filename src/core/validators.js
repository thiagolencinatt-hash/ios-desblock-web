// Identifier normalization, Luhn check, device validation, and Smart-Paste extraction.

export function stripSeparators(val) {
  return String(val ?? "").replace(/[\s\-]+/g, "");
}

export function formatImeiSpaced(imei) {
  const d = stripSeparators(imei);
  if (d.length !== 15) return String(imei || "");
  return `${d.slice(0, 2)} ${d.slice(2, 8)} ${d.slice(8, 14)} ${d.slice(14)}`;
}

export function formatEidSpaced(eid) {
  const d = stripSeparators(eid);
  if (d.length !== 32) return String(eid || "");
  return `${d.slice(0, 8)} ${d.slice(8, 16)} ${d.slice(16, 24)} ${d.slice(24)}`;
}

export function luhnCheck(val) {
  const digits = stripSeparators(val);
  if (!/^\d{15}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 15; i++) {
    let digit = Number(digits[14 - i]);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

export function isValidImei(val) {
  return luhnCheck(val);
}

export function validateDeviceInput(raw = {}) {
  const sn = String(raw.sn || "").trim().toUpperCase();
  const iosRaw = String(raw.iosVersion ?? raw.ios_version ?? "").trim();
  const iosClean = iosRaw.replace(/^iOS\s*/i, "").trim();
  const meid = stripSeparators(raw.meid).toUpperCase();
  const eid = stripSeparators(raw.eid);
  const imei = stripSeparators(raw.imei);
  const imei2 = stripSeparators(raw.imei2);
  const workspaceMode = raw.workspaceMode === "EMPRESA" ? "EMPRESA" : "PERSONAL";
  const batchName = String(raw.batchName || "").trim();

  const errors = {};
  const warnings = [];

  if (!sn) {
    errors.sn = "El número de serie (SN) es obligatorio.";
  } else if (!/^[A-Z0-9]{10,12}$/.test(sn)) {
    errors.sn = "El SN debe tener entre 10 y 12 caracteres alfanuméricos.";
  }

  if (iosClean && !/^\d{1,2}(\.\d{1,2}){0,2}([A-Za-z0-9\- ]+)?$/.test(iosClean)) {
    warnings.push(`Formato iOS inusual ("${iosRaw}"), registrado tal cual.`);
  }

  if (meid && !/^[0-9A-F]{14}$/.test(meid)) {
    errors.meid = "El MEID debe tener exactamente 14 caracteres hexadecimales.";
  }

  if (eid && !/^89\d{30}$/.test(eid)) {
    errors.eid = "El EID debe tener 32 dígitos numéricos e iniciar con 89.";
  }

  if (!imei) {
    errors.imei = "El IMEI principal es obligatorio.";
  } else if (!/^\d{15}$/.test(imei)) {
    errors.imei = "El IMEI principal debe tener exactamente 15 dígitos.";
  } else if (!luhnCheck(imei)) {
    errors.imei = "El IMEI principal no supera la verificación Luhn.";
  }

  if (imei2) {
    if (!/^\d{15}$/.test(imei2)) {
      errors.imei2 = "El IMEI 2 debe tener exactamente 15 dígitos.";
    } else if (imei2 === imei) {
      errors.imei2 = "El IMEI 2 no puede ser idéntico al IMEI principal.";
    } else if (!luhnCheck(imei2)) {
      errors.imei2 = "El IMEI 2 no supera la verificación Luhn.";
    }
  }

  if (meid && imei.length === 15 && meid !== imei.slice(0, 14)) {
    warnings.push("El MEID no coincide exactamente con los primeros 14 dígitos del IMEI.");
  }

  const ok = Object.keys(errors).length === 0;
  return {
    ok,
    errors,
    warnings,
    cleaned: {
      sn,
      iosVersion: iosClean || "No especificado",
      meid,
      eid,
      imei,
      imei2,
      workspaceMode,
      batchName,
    },
  };
}

export function extractFieldsFromText(rawText) {
  const text = String(rawText || "");
  const out = { sn: "", iosVersion: "", meid: "", eid: "", imei: "", imei2: "" };

  const snMatch = text.match(/(?:serial(?:\s*number)?|n\.?\s*[º°]?\s*de\s*serie|s\/n|sn)\s*[:=\-]?\s*([A-Z0-9]{10,12})/i);
  if (snMatch) out.sn = snMatch[1].toUpperCase();

  const iosMatch = text.match(/(?:versi[oó]n\s*(?:de\s*)?ios|ios)\s*[:=\-]?\s*(?:ios\s*)?(\d{1,2}(?:\.\d{1,2}){1,2})/i);
  if (iosMatch) out.iosVersion = iosMatch[1];

  const meidMatch = text.match(/\bmeid\s*[:=\-]?\s*([0-9A-F\s\-]{14,20})/i);
  if (meidMatch) {
    const clean = stripSeparators(meidMatch[1]).toUpperCase().slice(0, 14);
    if (/^[0-9A-F]{14}$/.test(clean)) out.meid = clean;
  }

  const eidMatch = text.match(/\beid\s*[:=\-]?\s*(89[\d\s\-]{30,42})/i);
  if (eidMatch) {
    const clean = stripSeparators(eidMatch[1]).slice(0, 32);
    if (/^89\d{30}$/.test(clean)) out.eid = clean;
  }

  const imei2Match = text.match(/\bimei\s*2\s*[:=\-]?\s*([\d\s\-]{15,24})/i);
  if (imei2Match) {
    const clean = stripSeparators(imei2Match[1]).slice(0, 15);
    if (/^\d{15}$/.test(clean)) out.imei2 = clean;
  }

  const imei1Match = text.match(/\bimei(?!\s*2)\s*[:=\-]?\s*([\d\s\-]{15,24})/i);
  if (imei1Match) {
    const clean = stripSeparators(imei1Match[1]).slice(0, 15);
    if (/^\d{15}$/.test(clean)) out.imei = clean;
  }

  // Fallback token scan if labels weren't present
  if (!out.eid) {
    const rawEid = text.match(/\b89\d{30}\b/);
    if (rawEid) out.eid = rawEid[0];
  }
  if (!out.imei) {
    const rawImeis = [...text.matchAll(/\b(\d{15})\b/g)].map((m) => m[1]).filter(luhnCheck);
    if (rawImeis[0]) out.imei = rawImeis[0];
    if (!out.imei2 && rawImeis[1] && rawImeis[1] !== out.imei) out.imei2 = rawImeis[1];
  }

  return out;
}
