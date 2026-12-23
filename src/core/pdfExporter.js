// Client-side Technical Certificate PDF exporter using jsPDF.

import { jsPDF } from "jspdf";

function hexToRgb(hex) {
  const clean = String(hex || "#0A84FF").replace("#", "");
  if (clean.length !== 6) return [10, 132, 255];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function pdfSafe(text) {
  return String(text ?? "")
    .replace(/[—–]/g, "-")
    .replace(/✓/g, "OK")
    .replace(/•/g, "|");
}

export function exportDevicePdf(device, brand) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const [ar, ag, ab] = hexToRgb(brand?.accentColor);
  const company = pdfSafe(brand?.companyName || "iOS Desblock");
  const tagline = pdfSafe(brand?.companyTagline || "Diagnóstico & Auditoría Profesional iOS");
  const footer = pdfSafe(brand?.reportFooter || "Certificado técnico generado automáticamente.");

  // Top accent bar
  doc.setFillColor(ar, ag, ab);
  doc.rect(0, 0, 210, 6, "F");

  let headerX = 16;
  if (brand?.logoDataUrl && brand.logoDataUrl.startsWith("data:image/")) {
    try {
      const fmt = brand.logoDataUrl.includes("image/jpeg") ? "JPEG" : "PNG";
      doc.addImage(brand.logoDataUrl, fmt, 16, 14, 16, 16);
      headerX = 36;
    } catch {
      headerX = 16;
    }
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(18, 22, 32);
  doc.text(company, headerX, 21);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(96, 106, 124);
  doc.text(tagline, headerX, 27);

  doc.setFontSize(9);
  doc.text(`Emitido: ${new Date().toLocaleString("es-AR")}`, 194, 21, { align: "right" });
  doc.text(`Ref: ${String(device.id || "").slice(0, 8).toUpperCase()}`, 194, 27, { align: "right" });

  // Divider
  doc.setDrawColor(220, 225, 232);
  doc.line(16, 36, 194, 36);

  // Headline banner
  doc.setFillColor(244, 247, 252);
  doc.roundedRect(16, 42, 178, 24, 3, 3, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfSafe(device.detectionHeadline), 22, 52);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(71, 85, 105);
  doc.text(pdfSafe(device.modelName), 22, 59);

  // Unlock rate pill on right
  const rate = Number(device.unlockSuccessRate || 0);
  const pillColor = rate >= 80 ? [22, 163, 74] : rate >= 50 ? [217, 119, 6] : [220, 38, 38];
  doc.setFillColor(pillColor[0], pillColor[1], pillColor[2]);
  doc.roundedRect(142, 46, 46, 16, 3, 3, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text(`Éxito: ${rate}%`, 165, 56, { align: "center" });

  // Unlock note box
  let y = 76;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(ar, ag, ab);
  doc.text(pdfSafe(`Tasa de éxito en el desbloqueo: ${rate}%`), 16, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  const noteLines = doc.splitTextToSize(pdfSafe(device.unlockMethodNote), 178);
  doc.text(noteLines, 16, y);
  y += noteLines.length * 5.2 + 6;

  // Lock status strip
  doc.setFillColor(254, 242, 242);
  if (device.triageVerdict === "APTO_VENTA") doc.setFillColor(240, 253, 244);
  if (device.triageVerdict === "BLOQUEO_MDM") doc.setFillColor(250, 245, 255);
  if (device.triageVerdict === "BLOQUEO_OPERADORA") doc.setFillColor(255, 247, 237);
  doc.roundedRect(16, y, 178, 12, 2, 2, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.8);
  doc.setTextColor(30, 41, 59);
  doc.text(pdfSafe(`Tipo de bloqueo: ${device.lockTypeDetail}`), 20, y + 7.5);
  y += 20;

  // Technical table
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11.5);
  doc.setTextColor(15, 23, 42);
  doc.text("Identificadores y Estado Técnico Verificado", 16, y);
  y += 6;

  const fmt = device.formattedIds || {};
  const rows = [
    ["Número de Serie (SN)", fmt.sn || device.sn],
    ["Versión de iOS", fmt.iosVersion || device.iosVersion],
    ["MEID", fmt.meid || device.meid || "No ingresado"],
    ["EID (eSIM)", fmt.eid || device.eid || "No ingresado"],
    ["IMEI Principal (Luhn OK)", fmt.imei || device.imei],
    ["IMEI 2 (Dual SIM / eSIM)", fmt.imei2 || device.imei2 || "No ingresado"],
    ["Estado iCloud / FMI", `${device.icloudStatus} / ${device.fmiStatus || "-"}`],
    ["MDM Corporativo", device.mdmStatus],
    ["Operadora / SIM-Lock", device.carrierStatus],
    ["Blacklist GSMA", device.blacklistStatus],
    ["Lote / Espacio", `${device.batchName} (${device.workspaceMode})`],
  ];

  rows.forEach(([label, value], idx) => {
    if (idx % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(16, y - 4.5, 178, 8.5, "F");
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text(pdfSafe(label), 20, y + 1);

    doc.setFont("courier", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafe(value), 82, y + 1);
    y += 8.5;
  });

  // Footer
  doc.setDrawColor(220, 225, 232);
  doc.line(16, 274, 194, 274);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(120, 130, 146);
  doc.text(footer, 16, 281);
  doc.text("Documento técnico — Solo uso diagnóstico", 194, 281, { align: "right" });

  const fileSlug = String(device.sn || "iphone").replace(/[^A-Za-z0-9_-]/g, "");
  doc.save(`certificado_${fileSlug}.pdf`);
}
