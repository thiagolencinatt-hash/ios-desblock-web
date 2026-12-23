// Client-side Excel (.xlsx) and CSV batch import/export using SheetJS.

import * as XLSX from "xlsx";
import { ENTERPRISE_PRESETS } from "./diagnosticEngine.js";
import { validateDeviceInput } from "./validators.js";

const TEMPLATE_HEADERS = ["SN", "iOS", "MEID", "EID", "IMEI", "IMEI 2"];

const HEADER_ALIASES = {
  sn: ["sn", "serial", "serie", "n. de serie", "serial number"],
  iosVersion: ["ios", "version ios", "ios version", "version"],
  meid: ["meid"],
  eid: ["eid", "esim", "eid esim"],
  imei: ["imei", "imei 1", "imei principal", "imei1"],
  imei2: ["imei 2", "imei2", "dual sim", "imei secundario"],
};

function normalizeHeader(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[º°:_\-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function mapColumns(headers) {
  const map = {};
  headers.forEach((h, idx) => {
    const norm = normalizeHeader(h);
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      if (map[field] === undefined && aliases.includes(norm)) {
        map[field] = idx;
      }
    }
  });
  return map;
}

export function downloadExcelTemplate() {
  const rows = [
    TEMPLATE_HEADERS,
    ...ENTERPRISE_PRESETS.slice(0, 4).map((p) => [
      p.sn,
      p.iosVersion || "17.6.1",
      p.meid,
      p.eid.replace(/\s+/g, ""),
      p.imei.replace(/\s+/g, ""),
      p.imei2.replace(/\s+/g, ""),
    ]),
  ];

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = [
    { wch: 16 },
    { wch: 10 },
    { wch: 18 },
    { wch: 36 },
    { wch: 19 },
    { wch: 19 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Carga iPhones");
  XLSX.writeFile(wb, "plantilla_carga_iphones.xlsx");
}

export async function parseBatchFile(file) {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: "array" });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    throw new Error("El archivo no contiene ninguna hoja legible.");
  }

  const ws = wb.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: "" });
  const nonEmpty = matrix.filter((row) => row.some((c) => String(c || "").trim() !== ""));
  if (nonEmpty.length < 2) {
    return { fileName: file.name, totalRows: 0, validRows: [], invalidRows: [] };
  }

  const colMap = mapColumns(nonEmpty[0]);
  if (colMap.sn === undefined || colMap.imei === undefined) {
    throw new Error("El archivo debe incluir al menos las columnas 'SN' e 'IMEI'.");
  }

  const validRows = [];
  const invalidRows = [];

  for (let i = 1; i < nonEmpty.length; i++) {
    const row = nonEmpty[i];
    const raw = {
      sn: colMap.sn !== undefined ? row[colMap.sn] : "",
      iosVersion: colMap.iosVersion !== undefined ? row[colMap.iosVersion] : "",
      meid: colMap.meid !== undefined ? row[colMap.meid] : "",
      eid: colMap.eid !== undefined ? row[colMap.eid] : "",
      imei: colMap.imei !== undefined ? row[colMap.imei] : "",
      imei2: colMap.imei2 !== undefined ? row[colMap.imei2] : "",
      workspaceMode: "EMPRESA",
    };

    const result = validateDeviceInput(raw);
    if (result.ok) {
      validRows.push({ rowNumber: i + 1, cleaned: result.cleaned, warnings: result.warnings });
    } else {
      invalidRows.push({
        rowNumber: i + 1,
        sn: String(raw.sn || "").trim(),
        imei: String(raw.imei || "").trim(),
        errorMessage: Object.values(result.errors).join(" "),
      });
    }
  }

  return {
    fileName: file.name,
    totalRows: validRows.length + invalidRows.length,
    validRows,
    invalidRows,
  };
}

export function computeKpis(devices) {
  const list = Array.isArray(devices) ? devices : [];
  const total = list.length;
  const clean = list.filter((d) => d.triageVerdict === "APTO_VENTA").length;
  const icloudLocked = list.filter((d) => d.triageVerdict === "BLOQUEO_ICLOUD").length;
  const mdmLocked = list.filter((d) => d.triageVerdict === "BLOQUEO_MDM").length;
  const carrierLocked = list.filter((d) => d.triageVerdict === "BLOQUEO_OPERADORA").length;
  const blacklisted = list.filter((d) => d.triageVerdict === "REPORTADO").length;
  const avgUnlockRate = total
    ? Math.round(list.reduce((acc, d) => acc + Number(d.unlockSuccessRate || 0), 0) / total)
    : 0;

  return { total, clean, icloudLocked, mdmLocked, carrierLocked, blacklisted, avgUnlockRate };
}

export function exportInventoryExcel(devices, brand) {
  const kpis = computeKpis(devices);
  const company = brand?.companyName || "iOS Desblock";

  const summaryRows = [
    [`${company} — Resumen Ejecutivo de Auditoría`],
    ["Generado", new Date().toLocaleString("es-AR")],
    [],
    ["Métrica", "Cantidad", "Porcentaje"],
    ["Total Auditados", kpis.total, kpis.total ? "100%" : "0%"],
    ["Apto Venta / Limpios", kpis.clean, kpis.total ? `${Math.round((kpis.clean / kpis.total) * 100)}%` : "0%"],
    ["Bloqueo iCloud", kpis.icloudLocked, kpis.total ? `${Math.round((kpis.icloudLocked / kpis.total) * 100)}%` : "0%"],
    ["MDM Corporativo", kpis.mdmLocked, kpis.total ? `${Math.round((kpis.mdmLocked / kpis.total) * 100)}%` : "0%"],
    ["Bloqueo Operadora", kpis.carrierLocked, kpis.total ? `${Math.round((kpis.carrierLocked / kpis.total) * 100)}%` : "0%"],
    ["Reportados GSMA", kpis.blacklisted, kpis.total ? `${Math.round((kpis.blacklisted / kpis.total) * 100)}%` : "0%"],
    ["Tasa de éxito promedio", `${kpis.avgUnlockRate}%`, ""],
  ];

  const invHeaders = [
    "Modelo Detectado", "SN", "iOS", "MEID", "EID", "IMEI", "IMEI 2",
    "Lote", "Veredicto", "iCloud", "MDM", "Operadora", "Blacklist GSMA",
    "Éxito Desbloqueo (%)", "Fecha",
  ];

  const invRows = [
    invHeaders,
    ...devices.map((d) => [
      d.detectionHeadline,
      d.sn,
      d.iosVersion,
      d.meid || "-",
      d.eid || "-",
      d.imei,
      d.imei2 || "-",
      d.batchName,
      d.triageVerdict,
      d.icloudStatus,
      d.mdmStatus,
      d.carrierStatus,
      d.blacklistStatus,
      d.unlockSuccessRate,
      new Date(d.createdAt).toLocaleString("es-AR"),
    ]),
  ];

  const wb = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary["!cols"] = [{ wch: 28 }, { wch: 16 }, { wch: 16 }];
  const wsInv = XLSX.utils.aoa_to_sheet(invRows);
  wsInv["!cols"] = invHeaders.map((h) => ({ wch: Math.max(14, h.length + 4) }));

  XLSX.utils.book_append_sheet(wb, wsSummary, "Resumen Ejecutivo");
  XLSX.utils.book_append_sheet(wb, wsInv, "Inventario Auditado");
  XLSX.writeFile(wb, "inventario_auditoria_iphones.xlsx");
}
