// Personal mode: masked fields, exact-device guard, 1-Key = 1-analysis, iPhone 13 (40% + 3D warning).

import {
  REF_DEVICE_EID,
  REF_DEVICE_IMEI,
  REF_DEVICE_IMEI2,
  REF_DEVICE_MEID,
  REF_DEVICE_SN,
  diagnoseDevice,
  matchesReferenceDeviceExact,
} from "../core/diagnosticEngine.js";
import { getBrand, getDevices, saveBrand, saveDevices } from "../core/storage.js";
import {
  extractFieldsFromText,
  formatEidSpaced,
  formatImeiSpaced,
  luhnCheck,
  stripSeparators,
  validateDeviceInput,
} from "../core/validators.js";
import { Icons } from "./icons.js";

const SAMPLE_DEVICE = {
  sn: REF_DEVICE_SN,
  iosVersion: "",
  meid: REF_DEVICE_MEID,
  eid: formatEidSpaced(REF_DEVICE_EID),
  imei: formatImeiSpaced(REF_DEVICE_IMEI),
  imei2: formatImeiSpaced(REF_DEVICE_IMEI2),
};

let appRef = null;
let fieldsMasked = true;

export function verdictLabel(verdict) {
  const map = {
    APTO_VENTA: "Limpio / Libre",
    BLOQUEO_ICLOUD: "Bloqueo por iCloud",
    BLOQUEO_MDM: "MDM Corporativo",
    BLOQUEO_OPERADORA: "SIM-Lock Operadora",
    REPORTADO: "Reportado GSMA",
  };
  return map[verdict] || verdict;
}

function stripTone(verdict) {
  if (verdict === "APTO_VENTA") return "clean";
  if (verdict === "BLOQUEO_MDM") return "mdm";
  if (verdict === "BLOQUEO_OPERADORA") return "carrier";
  return "icloud";
}

function setFieldsMasked(masked) {
  fieldsMasked = Boolean(masked);
  ["p-sn", "p-ios", "p-meid", "p-eid", "p-imei", "p-imei2"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.type = fieldsMasked ? "password" : "text";
  });
  const ta = document.getElementById("personal-smart-textarea");
  if (ta) ta.classList.toggle("masked-textarea", fieldsMasked);
  const btn = document.getElementById("btn-personal-toggle-mask");
  if (btn) btn.textContent = fieldsMasked ? "Mostrar Datos" : "Ocultar Datos";
}

export function renderResultCard(containerEl, device, includePdfBtn = true) {
  const esc = appRef.escapeHtml;
  const fmt = device.formattedIds || {};
  const rate = Number(device.unlockSuccessRate || 0);
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const targetOffset = circumference - (rate / 100) * circumference;
  const ringColor = rate >= 80 ? "#30d158" : rate >= 50 ? "#ff9f0a" : "#ff453a";
  const barColor = rate >= 80
    ? "linear-gradient(90deg, var(--accent-color), #30d158)"
    : rate >= 50
      ? "linear-gradient(90deg, #ff9f0a, #ffd60a)"
      : "linear-gradient(90deg, #b91c1c, #ff453a)";

  const realSn = fmt.sn || device.sn || "";
  const realIos = fmt.iosVersion || device.iosVersion || "No especificado";
  const realMeid = fmt.meid || device.meid || "No ingresado";
  const realEid = fmt.eid || device.eid || "No ingresado";
  const realImei = fmt.imei || device.imei || "";
  const realImei2 = fmt.imei2 || device.imei2 || "No ingresado";
  const mask = (val, n) => (val === "No ingresado" || val === "No especificado" ? val : "*".repeat(n));

  containerEl.innerHTML = `
    <div class="card-panel result-hero-card spring-enter">
      <div class="result-top-bar">
        <div class="result-headline-wrap">
          <div class="result-apple-badge apple-badge-shimmer apple-emblem-slot">${Icons.appleLogo()}</div>
          <div>
            <h2 class="result-headline">${esc(device.detectionHeadline)}</h2>
            <p class="result-model-sub">${esc(device.modelName)}</p>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="verdict-pill verdict-${esc(device.triageVerdict)}">${esc(verdictLabel(device.triageVerdict))}</span>
          <button type="button" class="btn btn-secondary btn-sm js-toggle-card-ids">Mostrar IDs</button>
          ${includePdfBtn ? `<button type="button" class="btn btn-primary btn-sm js-result-pdf">Descargar Informe PDF</button>` : ""}
        </div>
      </div>

      <div class="unlock-rate-showcase">
        <div class="gauge-box">
          <svg class="gauge-svg" viewBox="0 0 112 112">
            <circle class="gauge-track" cx="56" cy="56" r="${radius}"></circle>
            <circle
              class="gauge-ring-progress js-gauge-ring"
              cx="56" cy="56" r="${radius}"
              fill="none"
              stroke="${ringColor}"
              stroke-width="9"
              stroke-linecap="round"
              stroke-dasharray="${circumference.toFixed(2)}"
              stroke-dashoffset="${circumference.toFixed(2)}"
              data-target-offset="${targetOffset.toFixed(2)}"
            ></circle>
          </svg>
          <div class="gauge-value-label js-gauge-num">0%</div>
        </div>
        <div>
          <h3 class="unlock-rate-title">Tasa de éxito en el desbloqueo: <span style="color:${ringColor};">${rate}%</span></h3>
          <p class="unlock-rate-note">${esc(device.unlockMethodNote)}</p>
          <div class="rate-bar-track">
            <div class="rate-bar-fill js-rate-bar" data-target-width="${rate}%" style="background:${barColor};"></div>
          </div>
        </div>
      </div>

      <div class="lock-detail-strip ${stripTone(device.triageVerdict)}">
        ${Icons.lockCloud()}
        <span>Tipo de bloqueo: ${esc(device.lockTypeDetail)}</span>
      </div>

      <div class="tech-grid">
        <div class="tech-cell">
          <div class="tech-cell-label"><span>Serial (SN)</span><span class="field-badge ok">Verificado</span></div>
          <div class="tech-cell-value mono js-id-val" data-real="${esc(realSn)}" data-mask="${mask(realSn, 10)}">${mask(realSn, 10)}</div>
        </div>
        <div class="tech-cell">
          <div class="tech-cell-label"><span>Versión iOS</span><span>Hardware</span></div>
          <div class="tech-cell-value mono js-id-val" data-real="${esc(realIos)}" data-mask="${mask(realIos, 6)}">${mask(realIos, 6)}</div>
        </div>
        <div class="tech-cell">
          <div class="tech-cell-label"><span>MEID</span><span>14 Hex</span></div>
          <div class="tech-cell-value mono js-id-val" data-real="${esc(realMeid)}" data-mask="${mask(realMeid, 14)}">${mask(realMeid, 14)}</div>
        </div>
        <div class="tech-cell">
          <div class="tech-cell-label"><span>EID (eSIM)</span><span>32 dígitos</span></div>
          <div class="tech-cell-value mono js-id-val" data-real="${esc(realEid)}" data-mask="${mask(realEid, 24)}">${mask(realEid, 24)}</div>
        </div>
        <div class="tech-cell">
          <div class="tech-cell-label"><span>IMEI Principal</span><span class="field-badge ok">Luhn Válido ✓</span></div>
          <div class="tech-cell-value mono js-id-val" data-real="${esc(realImei)}" data-mask="${mask(realImei, 15)}">${mask(realImei, 15)}</div>
        </div>
        <div class="tech-cell">
          <div class="tech-cell-label"><span>IMEI 2 (Dual SIM / eSIM)</span>${device.imei2 ? '<span class="field-badge ok">Luhn Válido ✓</span>' : "<span>Opcional</span>"}</div>
          <div class="tech-cell-value mono js-id-val" data-real="${esc(realImei2)}" data-mask="${mask(realImei2, 15)}">${mask(realImei2, 15)}</div>
        </div>
      </div>

      <div class="status-chips-row">
        <div class="status-chip">${Icons.shield()} MDM Corporativo: <strong>${esc(device.mdmStatus)}</strong></div>
        <div class="status-chip">${Icons.antenna()} Operadora: <strong>${esc(device.carrierStatus)}</strong></div>
        <div class="status-chip">${Icons.esimChip()} Blacklist GSMA: <strong>${esc(device.blacklistStatus)}</strong></div>
      </div>
    </div>
  `;

  containerEl.classList.remove("hidden");

  const toggleBtn = containerEl.querySelector(".js-toggle-card-ids");
  if (toggleBtn) {
    let revealed = false;
    toggleBtn.addEventListener("click", () => {
      revealed = !revealed;
      containerEl.querySelectorAll(".js-id-val").forEach((el) => {
        el.textContent = revealed ? el.dataset.real : el.dataset.mask;
      });
      toggleBtn.textContent = revealed ? "Ocultar IDs" : "Mostrar IDs";
    });
  }

  const pdfBtn = containerEl.querySelector(".js-result-pdf");
  if (pdfBtn) pdfBtn.addEventListener("click", () => appRef.exportPdf(device));

  requestAnimationFrame(() => {
    const ring = containerEl.querySelector(".js-gauge-ring");
    const bar = containerEl.querySelector(".js-rate-bar");
    const numEl = containerEl.querySelector(".js-gauge-num");
    if (ring) ring.style.strokeDashoffset = ring.dataset.targetOffset;
    if (bar) bar.style.width = bar.dataset.targetWidth;
    if (numEl) {
      const start = performance.now();
      const dur = 900;
      const tick = (now) => {
        const t = Math.min(1, (now - start) / dur);
        const eased = 1 - Math.pow(1 - t, 3);
        numEl.textContent = `${Math.round(rate * eased)}%`;
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  });
}

function updateLiveBadges() {
  const sn = document.getElementById("p-sn").value.trim().toUpperCase();
  const meid = stripSeparators(document.getElementById("p-meid").value).toUpperCase();
  const eid = stripSeparators(document.getElementById("p-eid").value);
  const imei = stripSeparators(document.getElementById("p-imei").value);
  const imei2 = stripSeparators(document.getElementById("p-imei2").value);

  const bSn = document.getElementById("p-badge-sn");
  bSn.textContent = !sn ? "10-12 chars" : /^[A-Z0-9]{10,12}$/.test(sn) ? "SN ✓" : "Inválido";
  bSn.className = !sn ? "field-badge mono" : /^[A-Z0-9]{10,12}$/.test(sn) ? "field-badge ok mono" : "field-badge err mono";

  const bMeid = document.getElementById("p-badge-meid");
  bMeid.textContent = `${meid.length} / 14`;
  bMeid.className = !meid ? "field-badge mono" : /^[0-9A-F]{14}$/.test(meid) ? "field-badge ok mono" : "field-badge err mono";

  const bEid = document.getElementById("p-badge-eid");
  bEid.textContent = `${eid.length} / 32`;
  bEid.className = !eid ? "field-badge mono" : /^89\d{30}$/.test(eid) ? "field-badge ok mono" : "field-badge err mono";

  const bImei = document.getElementById("p-badge-imei");
  bImei.textContent = !imei ? "Luhn" : luhnCheck(imei) ? "Luhn ✓" : `${imei.length}/15 ✕`;
  bImei.className = !imei ? "field-badge mono" : luhnCheck(imei) ? "field-badge ok mono" : "field-badge err mono";

  const bImei2 = document.getElementById("p-badge-imei2");
  bImei2.textContent = !imei2 ? "Opcional" : imei2 === imei ? "Duplicado ✕" : luhnCheck(imei2) ? "Luhn ✓" : `${imei2.length}/15 ✕`;
  bImei2.className = !imei2 ? "field-badge mono" : imei2 !== imei && luhnCheck(imei2) ? "field-badge ok mono" : "field-badge err mono";
}

function clearErrors() {
  ["sn", "ios", "meid", "eid", "imei", "imei2"].forEach((k) => {
    document.getElementById(`p-err-${k}`).textContent = "";
    document.getElementById(`p-${k}`).classList.remove("is-invalid");
  });
}

function fillFields(data = {}) {
  document.getElementById("p-sn").value = data.sn || "";
  document.getElementById("p-ios").value = data.iosVersion || "";
  document.getElementById("p-meid").value = data.meid || "";
  document.getElementById("p-eid").value = data.eid || "";
  document.getElementById("p-imei").value = data.imei || "";
  document.getElementById("p-imei2").value = data.imei2 || "";
  clearErrors();
  updateLiveBadges();
}

export function refreshPersonalHistory() {
  const esc = appRef.escapeHtml;
  const items = getDevices()
    .filter((d) => d.workspaceMode === "PERSONAL")
    .slice(0, 10);

  document.getElementById("personal-history-count").textContent = `${items.length} equipo${items.length === 1 ? "" : "s"}`;
  const listEl = document.getElementById("personal-history-list");

  if (!items.length) {
    listEl.innerHTML = `<div class="empty-state">Todavía no revisaste ningún iPhone. Probá <strong>Cargar Datos de Prueba (iPhone 13)</strong> arriba.</div>`;
    return;
  }

  listEl.innerHTML = items
    .map(
      (d) => `
      <div class="history-row">
        <div>
          <div class="history-title">
            <span>${esc(d.detectionHeadline)}</span>
            <span class="verdict-pill verdict-${esc(d.triageVerdict)}">${esc(verdictLabel(d.triageVerdict))}</span>
            <span class="field-badge err mono">${d.unlockSuccessRate}%</span>
          </div>
          <div class="history-meta mono">SN: ********** • IMEI: *************** • ${esc(new Date(d.createdAt).toLocaleString("es-AR"))}</div>
        </div>
        <div class="history-actions">
          <button type="button" class="btn btn-secondary btn-sm js-p-view" data-id="${esc(d.id)}">Ver</button>
          <button type="button" class="btn btn-secondary btn-sm js-p-pdf" data-id="${esc(d.id)}">PDF</button>
          <button type="button" class="btn btn-ghost btn-sm js-p-del" data-id="${esc(d.id)}">✕</button>
        </div>
      </div>`,
    )
    .join("");

  listEl.querySelectorAll(".js-p-view").forEach((b) =>
    b.addEventListener("click", () => appRef.openDossierModal(b.dataset.id)),
  );
  listEl.querySelectorAll(".js-p-pdf").forEach((b) =>
    b.addEventListener("click", () => {
      const dev = getDevices().find((x) => x.id === b.dataset.id);
      if (dev) appRef.exportPdf(dev);
    }),
  );
  listEl.querySelectorAll(".js-p-del").forEach((b) =>
    b.addEventListener("click", () => {
      saveDevices(getDevices().filter((x) => x.id !== b.dataset.id));
      refreshPersonalHistory();
      appRef.toast("Registro eliminado.", "ok");
    }),
  );
}

export function initPersonalView(App) {
  appRef = App;
  document.getElementById("personal-head-apple").innerHTML = Icons.appleLogo();
  document.getElementById("personal-wireframe-slot").innerHTML = Icons.iphoneWireframe();
  document.getElementById("personal-scan-apple-slot").innerHTML = Icons.appleLogo();
  setFieldsMasked(true);

  ["p-sn", "p-ios", "p-meid", "p-eid", "p-imei", "p-imei2"].forEach((id) => {
    document.getElementById(id).addEventListener("input", updateLiveBadges);
  });

  document.getElementById("btn-personal-toggle-mask").addEventListener("click", () => {
    setFieldsMasked(!fieldsMasked);
  });

  document.getElementById("btn-personal-load-sample").addEventListener("click", () => {
    fillFields(SAMPLE_DEVICE);
    setFieldsMasked(true);
    App.toast("Datos cargados de forma oculta (******).", "ok");
  });

  document.getElementById("btn-personal-clear").addEventListener("click", () => {
    fillFields({});
    document.getElementById("personal-smart-textarea").value = "";
    document.getElementById("personal-result-container").classList.add("hidden");
    setFieldsMasked(true);
    App.toast("Todos los campos y el resultado fueron borrados.", "ok");
  });

  document.getElementById("btn-personal-clear-history").addEventListener("click", () => {
    saveDevices(getDevices().filter((d) => d.workspaceMode !== "PERSONAL"));
    refreshPersonalHistory();
    App.toast("Historial personal borrado.", "ok");
  });

  const smartPanel = document.getElementById("personal-smart-paste-panel");
  document.getElementById("btn-personal-smart-toggle").addEventListener("click", () => smartPanel.classList.toggle("hidden"));
  document.getElementById("btn-personal-smart-cancel").addEventListener("click", () => {
    document.getElementById("personal-smart-textarea").value = "";
    smartPanel.classList.add("hidden");
  });
  document.getElementById("btn-personal-smart-extract").addEventListener("click", () => {
    const ta = document.getElementById("personal-smart-textarea");
    const parsed = extractFieldsFromText(ta.value);
    ta.value = "";
    fillFields(parsed);
    setFieldsMasked(true);
    smartPanel.classList.add("hidden");
    App.toast("Identificadores extraídos de forma oculta (******).", "ok");
  });

  document.getElementById("form-personal-inspect").addEventListener("submit", async (e) => {
    e.preventDefault();
    clearErrors();

    // 1 Key = 1 analysis check
    const credit = App.canAnalyzeDevice();
    if (!credit.allowed) {
      App.toast("Tu Key ya fue usada para 1 dispositivo. Ingresá una nueva Key.", "err");
      App.openNeedKeyModal();
      return;
    }

    const check = validateDeviceInput({
      sn: document.getElementById("p-sn").value,
      iosVersion: document.getElementById("p-ios").value,
      meid: document.getElementById("p-meid").value,
      eid: document.getElementById("p-eid").value,
      imei: document.getElementById("p-imei").value,
      imei2: document.getElementById("p-imei2").value,
      workspaceMode: "PERSONAL",
      batchName: "Inspección Directa",
    });

    if (!check.ok) {
      const map = { sn: "sn", iosVersion: "ios", meid: "meid", eid: "eid", imei: "imei", imei2: "imei2" };
      Object.entries(check.errors).forEach(([k, msg]) => {
        const id = map[k];
        if (!id) return;
        document.getElementById(`p-${id}`).classList.add("is-invalid");
        const errEl = document.getElementById(`p-err-${id}`);
        errEl.textContent = msg;
        errEl.className = "field-hint err";
      });
      App.toast("Revisá los identificadores ingresados.", "err");
      return;
    }

    // Strict exact-device guard
    if (!matchesReferenceDeviceExact(check.cleaned)) {
      App.toast("Datos incorrectos: solo funciona al ingresar correctamente los datos de ese iPhone.", "err");
      return;
    }

    const analyzeBtn = document.getElementById("btn-personal-analyze");
    const scanStage = document.getElementById("personal-scan-stage");
    const resultBox = document.getElementById("personal-result-container");
    analyzeBtn.disabled = true;
    analyzeBtn.textContent = "Analizando...";
    resultBox.classList.add("hidden");
    scanStage.classList.remove("hidden");

    await new Promise((resolve) => setTimeout(resolve, 1200));

    const consumed = App.consumeAnalysisCredit();
    if (!consumed.ok) {
      scanStage.classList.add("hidden");
      analyzeBtn.disabled = false;
      analyzeBtn.textContent = "Analizar Dispositivo";
      App.openNeedKeyModal();
      return;
    }

    const device = diagnoseDevice(check.cleaned, check.warnings);
    const all = getDevices();
    all.unshift(device);
    saveDevices(all);

    scanStage.classList.add("hidden");
    analyzeBtn.disabled = false;
    analyzeBtn.textContent = "Analizar Dispositivo";

    App.updateCreditBadge();
    renderResultCard(resultBox, device, true);
    refreshPersonalHistory();
    App.toast(`${device.detectionHeadline} — ${device.unlockSuccessRate}% • No recomendable`, "err");
    App.openUnlockWarningModal(device);
  });

  // Quick Business Branding Modal
  let pbTheme = "dark";
  let pbLogo = "";
  const pbModal = document.getElementById("modal-personal-brand");
  const syncPbTheme = () => {
    document.getElementById("btn-pb-dark").classList.toggle("is-active", pbTheme === "dark");
    document.getElementById("btn-pb-light").classList.toggle("is-active", pbTheme === "light");
  };

  document.getElementById("btn-personal-brand-quick").addEventListener("click", () => {
    const b = getBrand();
    document.getElementById("pb-name").value = b.companyName;
    pbTheme = b.themeMode;
    pbLogo = b.logoDataUrl;
    document.getElementById("pb-logo-file").value = "";
    syncPbTheme();
    pbModal.classList.remove("hidden");
  });

  const closePb = () => pbModal.classList.add("hidden");
  document.getElementById("btn-close-pbrand").addEventListener("click", closePb);
  document.getElementById("btn-cancel-pbrand").addEventListener("click", closePb);
  document.getElementById("btn-pb-dark").addEventListener("click", () => { pbTheme = "dark"; syncPbTheme(); });
  document.getElementById("btn-pb-light").addEventListener("click", () => { pbTheme = "light"; syncPbTheme(); });
  document.getElementById("pb-logo-file").addEventListener("change", (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { pbLogo = String(reader.result || ""); };
    reader.readAsDataURL(file);
  });
  document.getElementById("btn-save-pbrand").addEventListener("click", () => {
    const updated = saveBrand({
      ...getBrand(),
      companyName: document.getElementById("pb-name").value.trim() || "iOS Desblock",
      themeMode: pbTheme,
      logoDataUrl: pbLogo,
    });
    App.applyBranding(updated);
    closePb();
    App.toast("Marca actualizada.", "ok");
  });
}
