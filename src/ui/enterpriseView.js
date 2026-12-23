// Enterprise B2B view: masked fields, exact-device guard, 1-Key = 1-analysis, Excel/CSV, KPIs & White-Label.

import { computeKpis, downloadExcelTemplate, exportInventoryExcel, parseBatchFile } from "../core/batchIO.js";
import { ENTERPRISE_PRESETS, diagnoseDevice, matchesReferenceDeviceExact } from "../core/diagnosticEngine.js";
import { DEFAULT_BRAND, getBrand, getDevices, saveBrand, saveDevices } from "../core/storage.js";
import { extractFieldsFromText, luhnCheck, stripSeparators, validateDeviceInput } from "../core/validators.js";
import { Icons } from "./icons.js";
import { renderResultCard, verdictLabel } from "./personalView.js";

let appRef = null;
let activeVerdict = "ALL";
let pendingPreview = null;
let draftBrand = null;
let entFieldsMasked = true;
let entInvMasked = true;

function setEntFieldsMasked(masked) {
  entFieldsMasked = Boolean(masked);
  ["e-sn", "e-ios", "e-meid", "e-eid", "e-imei", "e-imei2"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.type = entFieldsMasked ? "password" : "text";
  });
  const ta = document.getElementById("ent-smart-textarea");
  if (ta) ta.classList.toggle("masked-textarea", entFieldsMasked);
  const btn = document.getElementById("btn-ent-toggle-mask");
  if (btn) btn.textContent = entFieldsMasked ? "Mostrar Datos" : "Ocultar Datos";
}

function switchTab(tab) {
  ["scan", "batch", "kpis", "branding"].forEach((t) => {
    document.getElementById(`ent-view-${t}`).classList.toggle("hidden", t !== tab);
    document.getElementById(`ent-nav-${t}`).classList.toggle("is-active", t === tab);
  });
  if (tab === "batch" || tab === "kpis") refreshInventory();
  if (tab === "branding") loadBrandEditor();
}

function getFilteredEnterpriseDevices() {
  const query = document.getElementById("ent-search-input").value.trim().toLowerCase();
  const batch = document.getElementById("ent-batch-filter").value;

  return getDevices().filter((d) => {
    if (d.workspaceMode !== "EMPRESA") return false;
    if (activeVerdict !== "ALL" && d.triageVerdict !== activeVerdict) return false;
    if (batch !== "ALL" && d.batchName !== batch) return false;
    if (!query) return true;
    const hay = `${d.sn} ${d.imei} ${d.imei2} ${d.meid} ${d.eid} ${d.detectionHeadline} ${d.modelName} ${d.batchName}`.toLowerCase();
    return hay.includes(query);
  });
}

function renderKpis(kpis) {
  const total = kpis.total || 0;
  const pct = (n) => (total ? `${Math.round((n / total) * 100)}%` : "0%");
  const cards = [
    { label: "Total Auditados", val: total, sub: `Promedio: ${kpis.avgUnlockRate}%`, color: "var(--accent-color)" },
    { label: "Apto Venta", val: kpis.clean, sub: pct(kpis.clean), color: "var(--green)" },
    { label: "Bloqueo iCloud", val: kpis.icloudLocked, sub: pct(kpis.icloudLocked), color: "var(--red)" },
    { label: "MDM Corporativo", val: kpis.mdmLocked, sub: pct(kpis.mdmLocked), color: "var(--purple)" },
    { label: "Operadora", val: kpis.carrierLocked, sub: pct(kpis.carrierLocked), color: "var(--orange)" },
    { label: "Reportados GSMA", val: kpis.blacklisted, sub: pct(kpis.blacklisted), color: "#ff453a" },
  ];

  document.getElementById("ent-kpi-cards").innerHTML = cards
    .map(
      (c) => `
      <div class="kpi-card">
        <div class="kpi-label">${c.label}</div>
        <div class="kpi-value" style="color:${c.color};">${c.val}</div>
        <div class="kpi-sub">${c.sub}</div>
      </div>`,
    )
    .join("");

  const bars = [
    { name: "Apto Venta", count: kpis.clean, color: "#30d158" },
    { name: "Bloqueo iCloud", count: kpis.icloudLocked, color: "#ff453a" },
    { name: "MDM Corporativo", count: kpis.mdmLocked, color: "#bf5af2" },
    { name: "Operadora", count: kpis.carrierLocked, color: "#ff9f0a" },
    { name: "Reportados GSMA", count: kpis.blacklisted, color: "#dc2626" },
  ];

  document.getElementById("ent-kpi-chart").innerHTML = bars
    .map((b) => {
      const w = total ? Math.max(4, Math.round((b.count / total) * 100)) : 0;
      return `
        <div style="margin-bottom:12px;">
          <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:5px;">
            <span>${b.name}</span>
            <span class="mono"><strong>${b.count}</strong> (${pct(b.count)})</span>
          </div>
          <div class="rate-bar-track" style="height:10px;">
            <div style="width:${w}%;height:100%;border-radius:99px;background:${b.color};"></div>
          </div>
        </div>`;
    })
    .join("");
}

export function refreshInventory() {
  const esc = appRef.escapeHtml;
  const allEnt = getDevices().filter((d) => d.workspaceMode === "EMPRESA");
  const batches = [...new Set(allEnt.map((d) => d.batchName))];

  const sel = document.getElementById("ent-batch-filter");
  const prev = sel.value || "ALL";
  sel.innerHTML = `<option value="ALL">Todos los lotes</option>` +
    batches.map((b) => `<option value="${esc(b)}">${esc(b)}</option>`).join("");
  sel.value = batches.includes(prev) ? prev : "ALL";

  const items = getFilteredEnterpriseDevices();
  const tbody = document.getElementById("ent-inventory-tbody");
  if (!items.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-state">No hay equipos registrados para los filtros actuales.</td></tr>`;
  } else {
    tbody.innerHTML = items
      .map(
        (d) => `
        <tr>
          <td><strong>${esc(d.detectionHeadline)}</strong><div class="history-meta">${esc(d.modelName)}</div></td>
          <td class="mono">${entInvMasked ? "**********" : esc(d.sn)}</td>
          <td class="mono">${entInvMasked ? "***************" : esc(d.imei)}</td>
          <td>${esc(d.batchName)}</td>
          <td><span class="verdict-pill verdict-${esc(d.triageVerdict)}">${esc(verdictLabel(d.triageVerdict))}</span></td>
          <td class="mono"><strong>${d.unlockSuccessRate}%</strong></td>
          <td style="text-align:right;white-space:nowrap;">
            <button type="button" class="btn btn-secondary btn-sm js-e-view" data-id="${esc(d.id)}">Ver</button>
            <button type="button" class="btn btn-secondary btn-sm js-e-pdf" data-id="${esc(d.id)}">PDF</button>
            <button type="button" class="btn btn-ghost btn-sm js-e-del" data-id="${esc(d.id)}">✕</button>
          </td>
        </tr>`,
      )
      .join("");

    tbody.querySelectorAll(".js-e-view").forEach((b) =>
      b.addEventListener("click", () => appRef.openDossierModal(b.dataset.id)),
    );
    tbody.querySelectorAll(".js-e-pdf").forEach((b) =>
      b.addEventListener("click", () => {
        const dev = getDevices().find((x) => x.id === b.dataset.id);
        if (dev) appRef.exportPdf(dev);
      }),
    );
    tbody.querySelectorAll(".js-e-del").forEach((b) =>
      b.addEventListener("click", () => {
        saveDevices(getDevices().filter((x) => x.id !== b.dataset.id));
        refreshInventory();
        appRef.toast("Equipo eliminado.", "ok");
      }),
    );
  }

  renderKpis(computeKpis(items));
}

function updateEntBadges() {
  const eid = stripSeparators(document.getElementById("e-eid").value);
  const imei = stripSeparators(document.getElementById("e-imei").value);
  const imei2 = stripSeparators(document.getElementById("e-imei2").value);

  const bEid = document.getElementById("e-badge-eid");
  bEid.textContent = `${eid.length} / 32`;
  bEid.className = !eid ? "field-badge mono" : /^89\d{30}$/.test(eid) ? "field-badge ok mono" : "field-badge err mono";

  const b1 = document.getElementById("e-badge-imei");
  b1.textContent = !imei ? "Luhn" : luhnCheck(imei) ? "Luhn ✓" : `${imei.length}/15 ✕`;
  b1.className = !imei ? "field-badge mono" : luhnCheck(imei) ? "field-badge ok mono" : "field-badge err mono";

  const b2 = document.getElementById("e-badge-imei2");
  b2.textContent = !imei2 ? "Opcional" : imei2 === imei ? "Duplicado ✕" : luhnCheck(imei2) ? "Luhn ✓" : `${imei2.length}/15 ✕`;
  b2.className = !imei2 ? "field-badge mono" : imei2 !== imei && luhnCheck(imei2) ? "field-badge ok mono" : "field-badge err mono";
}

function fillEntForm(d = {}) {
  document.getElementById("e-sn").value = d.sn || "";
  document.getElementById("e-ios").value = d.iosVersion || "";
  document.getElementById("e-meid").value = d.meid || "";
  document.getElementById("e-eid").value = d.eid || "";
  document.getElementById("e-imei").value = d.imei || "";
  document.getElementById("e-imei2").value = d.imei2 || "";
  updateEntBadges();
}

function syncBrandPreview() {
  if (!draftBrand) return;
  appRef.applyBranding(draftBrand);
  document.getElementById("btn-b-theme-dark").classList.toggle("is-active", draftBrand.themeMode === "dark");
  document.getElementById("btn-b-theme-light").classList.toggle("is-active", draftBrand.themeMode === "light");
  document.querySelectorAll(".swatch-btn").forEach((b) => {
    b.classList.toggle("is-active", b.dataset.accent.toLowerCase() === (draftBrand.accentColor || "").toLowerCase());
  });
  document.getElementById("preview-brand-name").textContent = draftBrand.companyName;
  document.getElementById("preview-brand-tagline").textContent = draftBrand.companyTagline;
  document.getElementById("preview-brand-footer").textContent = draftBrand.reportFooter;
  const img = document.getElementById("preview-brand-logo");
  const apple = document.getElementById("preview-brand-apple");
  if (draftBrand.logoDataUrl) {
    img.src = draftBrand.logoDataUrl;
    img.classList.remove("hidden");
    apple.classList.add("hidden");
  } else {
    img.classList.add("hidden");
    apple.classList.remove("hidden");
  }
}

function loadBrandEditor() {
  draftBrand = { ...getBrand() };
  document.getElementById("b-company-name").value = draftBrand.companyName;
  document.getElementById("b-company-tagline").value = draftBrand.companyTagline;
  document.getElementById("b-accent-picker").value = draftBrand.accentColor;
  document.getElementById("b-accent-hex").value = draftBrand.accentColor;
  document.getElementById("b-show-apple").checked = Boolean(draftBrand.showAppleLogo);
  document.getElementById("b-report-footer").value = draftBrand.reportFooter;
  syncBrandPreview();
}

export function enterEnterpriseView(user) {
  if (user) {
    document.getElementById("ent-sidebar-user").textContent = user.username;
    document.getElementById("ent-sidebar-tier").textContent = `Tier ${user.tier || "PRO"} • 1 Key = 1 análisis`;
  }
  switchTab("scan");
}

export function initEnterpriseView(App) {
  appRef = App;
  document.getElementById("preview-brand-apple").innerHTML = Icons.appleLogo();
  setEntFieldsMasked(true);

  document.querySelectorAll("[data-ent-tab]").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.entTab));
  });

  const presetStrip = document.getElementById("ent-preset-strip");
  presetStrip.innerHTML = ENTERPRISE_PRESETS.map(
    (p, i) => `<button type="button" class="preset-chip" data-idx="${i}">${App.escapeHtml(p.label)}</button>`,
  ).join("");
  presetStrip.querySelectorAll(".preset-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      fillEntForm(ENTERPRISE_PRESETS[Number(btn.dataset.idx)]);
      setEntFieldsMasked(true);
      App.toast("Datos cargados de forma oculta (******).", "ok");
    });
  });

  ["e-eid", "e-imei", "e-imei2"].forEach((id) => {
    document.getElementById(id).addEventListener("input", updateEntBadges);
  });

  document.getElementById("btn-ent-toggle-mask").addEventListener("click", () => {
    setEntFieldsMasked(!entFieldsMasked);
  });
  document.getElementById("btn-ent-inv-toggle-mask").addEventListener("click", (e) => {
    entInvMasked = !entInvMasked;
    e.target.textContent = entInvMasked ? "Mostrar IDs" : "Ocultar IDs";
    refreshInventory();
  });

  const smartPanel = document.getElementById("ent-smart-paste-panel");
  document.getElementById("btn-ent-smart-toggle").addEventListener("click", () => smartPanel.classList.toggle("hidden"));
  document.getElementById("btn-ent-smart-cancel").addEventListener("click", () => {
    document.getElementById("ent-smart-textarea").value = "";
    smartPanel.classList.add("hidden");
  });
  document.getElementById("btn-ent-smart-extract").addEventListener("click", () => {
    const ta = document.getElementById("ent-smart-textarea");
    fillEntForm(extractFieldsFromText(ta.value));
    ta.value = "";
    setEntFieldsMasked(true);
    smartPanel.classList.add("hidden");
    App.toast("Campos extraídos de forma oculta (******).", "ok");
  });

  document.getElementById("btn-ent-clear").addEventListener("click", () => {
    fillEntForm({});
    document.getElementById("ent-scan-result").classList.add("hidden");
    setEntFieldsMasked(true);
    App.toast("Todos los campos fueron borrados.", "ok");
  });

  document.getElementById("form-ent-inspect").addEventListener("submit", (e) => {
    e.preventDefault();
    const credit = App.canAnalyzeDevice();
    if (!credit.allowed) {
      App.toast("Tu Key ya fue usada para 1 dispositivo. Ingresá una nueva Key.", "err");
      App.openNeedKeyModal();
      return;
    }

    const check = validateDeviceInput({
      sn: document.getElementById("e-sn").value,
      iosVersion: document.getElementById("e-ios").value,
      meid: document.getElementById("e-meid").value,
      eid: document.getElementById("e-eid").value,
      imei: document.getElementById("e-imei").value,
      imei2: document.getElementById("e-imei2").value,
      workspaceMode: "EMPRESA",
      batchName: document.getElementById("e-batch").value || "Auditoría Corporativa",
    });
    if (!check.ok) {
      App.toast(Object.values(check.errors)[0] || "Datos inválidos.", "err");
      return;
    }
    if (!matchesReferenceDeviceExact(check.cleaned)) {
      App.toast("Datos incorrectos: solo funciona al ingresar correctamente los datos de ese iPhone.", "err");
      return;
    }

    const consumed = App.consumeAnalysisCredit();
    if (!consumed.ok) {
      App.openNeedKeyModal();
      return;
    }

    const dev = diagnoseDevice(check.cleaned, check.warnings);
    saveDevices([dev, ...getDevices()]);
    App.updateCreditBadge();
    renderResultCard(document.getElementById("ent-scan-result"), dev, true);
    App.toast(`No recomendable: ${dev.detectionHeadline} (${dev.unlockSuccessRate}%)`, "err");
    App.openUnlockWarningModal(dev);
  });

  // Batch Excel / CSV
  document.getElementById("btn-ent-template").addEventListener("click", () => {
    downloadExcelTemplate();
    App.toast("Plantilla .xlsx descargada.", "ok");
  });

  document.getElementById("input-ent-import").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const preview = await parseBatchFile(file);
      pendingPreview = preview;
      document.getElementById("batch-preview-filename").textContent = preview.fileName;
      document.getElementById("batch-preview-name").value = preview.fileName.replace(/\.(xlsx|csv)$/i, "");
      document.getElementById("batch-preview-summary").innerHTML = `
        <span class="field-badge ok">✓ ${preview.validRows.length} válidas</span>
        <span class="field-badge ${preview.invalidRows.length ? "err" : ""}">✕ ${preview.invalidRows.length} con error</span>
      `;
      const rows = [
        ...preview.validRows.map((r) => `<tr><td>#${r.rowNumber}</td><td class="mono">**********</td><td class="mono">***************</td><td>${matchesReferenceDeviceExact(r.cleaned) ? "Válido" : "No coincide"}</td></tr>`),
        ...preview.invalidRows.map((r) => `<tr><td>#${r.rowNumber}</td><td class="mono">**********</td><td class="mono">***************</td><td style="color:var(--red);">${App.escapeHtml(r.errorMessage)}</td></tr>`),
      ].join("");
      document.getElementById("batch-preview-table-wrap").innerHTML = `
        <table class="data-table"><thead><tr><th>Fila</th><th>SN</th><th>IMEI</th><th>Estado</th></tr></thead><tbody>${rows}</tbody></table>
      `;
      const commitBtn = document.getElementById("btn-confirm-batch-commit");
      commitBtn.disabled = preview.validRows.length === 0;
      commitBtn.textContent = "Confirmar e Importar";
      document.getElementById("modal-batch-preview").classList.remove("hidden");
    } catch (err) {
      App.toast(err.message || "Error leyendo archivo.", "err");
    }
  });

  const closeBatch = () => document.getElementById("modal-batch-preview").classList.add("hidden");
  document.getElementById("btn-close-batch-modal").addEventListener("click", closeBatch);
  document.getElementById("btn-cancel-batch-modal").addEventListener("click", closeBatch);
  document.getElementById("btn-confirm-batch-commit").addEventListener("click", () => {
    if (!pendingPreview) return;
    const credit = App.canAnalyzeDevice();
    if (!credit.allowed) {
      closeBatch();
      App.openNeedKeyModal();
      return;
    }
    const matching = pendingPreview.validRows.filter((r) => matchesReferenceDeviceExact(r.cleaned));
    if (!matching.length) {
      App.toast("Ninguna fila coincide exactamente con los datos del equipo requerido.", "err");
      return;
    }
    const row = matching[0];
    const consumed = App.consumeAnalysisCredit();
    if (!consumed.ok) {
      closeBatch();
      App.openNeedKeyModal();
      return;
    }
    const batchName = document.getElementById("batch-preview-name").value.trim() || "Lote Corporativo";
    const dev = diagnoseDevice({ ...row.cleaned, workspaceMode: "EMPRESA", batchName }, row.warnings);
    saveDevices([dev, ...getDevices()]);
    App.updateCreditBadge();
    closeBatch();
    refreshInventory();
    App.openUnlockWarningModal(dev);
    App.toast(`1 equipo importado (1 análisis por Key) en "${batchName}".`, "ok");
  });

  document.getElementById("btn-ent-export-xlsx").addEventListener("click", () => {
    const items = getFilteredEnterpriseDevices();
    exportInventoryExcel(items, getBrand());
    App.toast(`Excel exportado (${items.length} equipos).`, "ok");
  });

  document.getElementById("btn-ent-clear-history").addEventListener("click", () => {
    saveDevices(getDevices().filter((d) => d.workspaceMode !== "EMPRESA"));
    refreshInventory();
    App.toast("Inventario corporativo vaciado.", "ok");
  });

  document.getElementById("ent-search-input").addEventListener("input", refreshInventory);
  document.getElementById("ent-batch-filter").addEventListener("change", refreshInventory);
  document.querySelectorAll("#ent-verdict-filters .filter-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      activeVerdict = pill.dataset.verdict;
      document.querySelectorAll("#ent-verdict-filters .filter-pill").forEach((p) => p.classList.toggle("is-active", p === pill));
      refreshInventory();
    });
  });

  // White-Label Brand Editor
  document.getElementById("b-company-name").addEventListener("input", (e) => { draftBrand.companyName = e.target.value || "iOS Desblock"; syncBrandPreview(); });
  document.getElementById("b-company-tagline").addEventListener("input", (e) => { draftBrand.companyTagline = e.target.value; syncBrandPreview(); });
  document.getElementById("b-report-footer").addEventListener("input", (e) => { draftBrand.reportFooter = e.target.value; syncBrandPreview(); });
  document.getElementById("b-show-apple").addEventListener("change", (e) => { draftBrand.showAppleLogo = e.target.checked; syncBrandPreview(); });
  document.getElementById("btn-b-theme-dark").addEventListener("click", () => { draftBrand.themeMode = "dark"; syncBrandPreview(); });
  document.getElementById("btn-b-theme-light").addEventListener("click", () => { draftBrand.themeMode = "light"; syncBrandPreview(); });
  document.querySelectorAll(".swatch-btn").forEach((sw) => {
    sw.addEventListener("click", () => {
      draftBrand.accentColor = sw.dataset.accent;
      document.getElementById("b-accent-picker").value = sw.dataset.accent;
      document.getElementById("b-accent-hex").value = sw.dataset.accent;
      syncBrandPreview();
    });
  });
  document.getElementById("b-accent-picker").addEventListener("input", (e) => {
    draftBrand.accentColor = e.target.value;
    document.getElementById("b-accent-hex").value = e.target.value.toUpperCase();
    syncBrandPreview();
  });
  document.getElementById("b-accent-hex").addEventListener("input", (e) => {
    if (/^#[0-9A-Fa-f]{6}$/.test(e.target.value.trim())) {
      draftBrand.accentColor = e.target.value.trim();
      document.getElementById("b-accent-picker").value = draftBrand.accentColor;
      syncBrandPreview();
    }
  });
  document.getElementById("b-logo-file").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { draftBrand.logoDataUrl = String(reader.result || ""); syncBrandPreview(); };
    reader.readAsDataURL(file);
  });
  document.getElementById("btn-b-remove-logo").addEventListener("click", () => {
    draftBrand.logoDataUrl = "";
    document.getElementById("b-logo-file").value = "";
    syncBrandPreview();
  });
  document.getElementById("btn-b-reset").addEventListener("click", () => {
    draftBrand = { ...DEFAULT_BRAND };
    loadBrandEditor();
  });
  document.getElementById("btn-b-save").addEventListener("click", () => {
    const saved = saveBrand(draftBrand);
    App.applyBranding(saved);
    App.toast("Configuración White-Label guardada.", "ok");
  });
}
