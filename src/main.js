// Main SPA bootstrap for iOS Desblock Web.

import "./styles/theme.css";
import "./styles/animations.css";

import {
  canAnalyzeDevice,
  consumeAnalysisCredit,
  getAuthState,
  getRemainingAnalyses,
  logoutUser,
  redeemExtraKey,
  setActiveMode,
} from "./core/licensing.js";
import { exportDevicePdf } from "./core/pdfExporter.js";
import { getBrand, getDevices } from "./core/storage.js";
import { initAuthGate, openAdminModal, showAuthGate } from "./ui/authGate.js";
import { enterEnterpriseView, initEnterpriseView } from "./ui/enterpriseView.js";
import { Icons } from "./ui/icons.js";
import { initModeSelector, updateModeSelectorUser } from "./ui/modeSelector.js";
import { initPersonalView, refreshPersonalHistory, renderResultCard } from "./ui/personalView.js";

let currentMode = "PERSONAL";
let activeDossierDevice = null;
let oldVersionUpdating = false;

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function hexToRgba(hex, alpha) {
  const clean = String(hex || "#0A84FF").replace("#", "");
  if (clean.length !== 6) return `rgba(10, 132, 255, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function toast(message, tone = "info") {
  const stack = document.getElementById("toast-stack");
  if (!stack) return;
  const el = document.createElement("div");
  el.className = `toast-item ${tone === "ok" ? "ok" : tone === "err" ? "err" : ""}`;
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transition = "opacity 0.25s ease";
    setTimeout(() => el.remove(), 260);
  }, 3400);
}

export function applyBranding(brand) {
  const b = brand || getBrand();
  const root = document.documentElement;
  root.setAttribute("data-theme", b.themeMode === "light" ? "light" : "dark");
  root.style.setProperty("--accent-color", b.accentColor || "#0A84FF");
  root.style.setProperty("--accent-soft", hexToRgba(b.accentColor, 0.16));
  root.style.setProperty("--accent-border", hexToRgba(b.accentColor, 0.42));
  root.style.setProperty("--accent-glow", hexToRgba(b.accentColor, 0.48));
  document.body.classList.toggle("apple-only-hidden", !b.showAppleLogo);
  document.title = b.companyName || "iOS Desblock";

  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
  setText("plans-brand-title", b.companyName);
  setText("auth-brand-title", b.companyName);
  setText("auth-brand-subtitle", b.companyTagline);
  setText("topbar-brand-name", b.companyName);
  setText("topbar-brand-tagline", b.companyTagline);

  const logoImg = document.getElementById("topbar-brand-logo");
  const appleSlot = document.getElementById("topbar-apple-slot");
  if (logoImg && appleSlot) {
    if (b.logoDataUrl) {
      logoImg.src = b.logoDataUrl;
      logoImg.classList.remove("hidden");
      appleSlot.classList.add("hidden");
    } else {
      logoImg.classList.add("hidden");
      appleSlot.classList.remove("hidden");
    }
  }
}

export function updateCreditBadge() {
  const badge = document.getElementById("topbar-credit-badge");
  if (!badge) return;
  const rem = getRemainingAnalyses();
  badge.textContent = rem === 1 ? "1 análisis" : `${rem} análisis`;
  badge.className = `credit-pill mono ${rem > 0 ? "ok" : "empty"}`;
}

export function showScreen(name) {
  document.getElementById("screen-plans")?.classList.toggle("hidden", name !== "plans");
  document.getElementById("screen-auth")?.classList.toggle("hidden", name !== "auth");
  document.getElementById("screen-mode-selector")?.classList.toggle("hidden", name !== "mode");
  document.getElementById("screen-workspace")?.classList.toggle("hidden", name !== "workspace");
}

export function enterWorkspace(mode) {
  currentMode = mode === "EMPRESA" ? "EMPRESA" : "PERSONAL";
  setActiveMode(currentMode);
  const isPersonal = currentMode === "PERSONAL";

  showScreen("workspace");
  updateCreditBadge();
  document.getElementById("workspace-personal")?.classList.toggle("hidden", !isPersonal);
  document.getElementById("workspace-enterprise")?.classList.toggle("hidden", isPersonal);
  document.getElementById("topbar-mode-badge").textContent = isPersonal ? "Personal" : "Empresa";
  document.getElementById("btn-switch-mode").textContent = isPersonal ? "Cambiar a Empresa" : "Cambiar a Personal";
  document.getElementById("btn-personal-brand-quick")?.classList.toggle("hidden", !isPersonal);

  if (isPersonal) {
    refreshPersonalHistory();
  } else {
    enterEnterpriseView(getAuthState().currentUser);
  }
}

export function openDossierModal(deviceId) {
  const dev = getDevices().find((d) => d.id === deviceId);
  if (!dev) return;
  activeDossierDevice = dev;
  document.getElementById("dossier-modal-title").textContent = `${dev.detectionHeadline} — Ficha Técnica`;
  renderResultCard(document.getElementById("dossier-modal-body"), dev, false);
  document.getElementById("modal-dossier")?.classList.remove("hidden");
}

function closeDossierModal() {
  document.getElementById("modal-dossier")?.classList.add("hidden");
  activeDossierDevice = null;
}

export function openUnlockWarningModal(device) {
  const modal = document.getElementById("modal-unlock-warning");
  if (!modal) return;
  const rate = Number(device?.unlockSuccessRate ?? 40);
  const headline = device?.detectionHeadline || "iPhone 13 detectado";
  const rateEl = document.getElementById("warning-3d-rate");
  const detailEl = document.getElementById("warning-3d-detail");
  const card = document.getElementById("warning-3d-card");

  if (rateEl) rateEl.textContent = `${rate}% DE DESBLOQUEO`;
  if (detailEl) {
    detailEl.textContent = device?.unlockMethodNote
      ? `${headline} — ${device.unlockMethodNote}`
      : `${headline} — No recomendable: no es posible desbloquear este equipo porque usaron herramientas gratuitas antes y trataron de desbloquearlo de manera gratis (${rate}%).`;
  }
  if (card) {
    card.classList.remove("is-entering");
    void card.offsetWidth;
    card.classList.add("is-entering");
  }
  modal.classList.remove("hidden");
}

function closeUnlockWarningModal() {
  document.getElementById("modal-unlock-warning")?.classList.add("hidden");
}

export function openNeedKeyModal() {
  const status = document.getElementById("extra-key-status");
  if (status) {
    status.classList.add("hidden");
    status.textContent = "";
  }
  document.getElementById("input-extra-key").value = "";
  document.getElementById("modal-need-key")?.classList.remove("hidden");
}

function closeNeedKeyModal() {
  document.getElementById("modal-need-key")?.classList.add("hidden");
}

function applyUpdatedPlanPrices() {
  const updates = [
    ["plan-price-1", "$41.000"],
    ["plan-price-5", "$170.000"],
    ["plan-meta-5", "$34.000 c/u"],
    ["plan-price-30", "$705.000"],
    ["plan-meta-30", "$23.500 c/u"],
  ];
  updates.forEach(([id, val]) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = val;
    el.classList.remove("price-updated-pop");
    void el.offsetWidth;
    el.classList.add("price-updated-pop");
  });
}

function initOldVersionGate() {
  const modal = document.getElementById("modal-old-version");
  const okBtn = document.getElementById("btn-old-version-ok");
  const progressWrap = document.getElementById("old-version-progress-wrap");
  const fill = document.getElementById("old-version-progress-fill");
  const pctEl = document.getElementById("old-version-pct");
  const statusEl = document.getElementById("old-version-status");
  if (!modal || !okBtn) return;

  const stages = [
    "Verificando versión instalada...",
    "Descargando paquetes de actualización...",
    "Sincronizando planes y tarifas...",
    "Aplicando nuevos precios...",
    "Finalizando actualización...",
  ];

  okBtn.addEventListener("click", () => {
    if (oldVersionUpdating) return;
    oldVersionUpdating = true;
    okBtn.disabled = true;
    okBtn.classList.add("hidden");
    progressWrap?.classList.remove("hidden");

    const durationMs = 30000;
    const startTime = performance.now();

    const tick = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const pct = Math.round(progress * 100);
      const remainingSec = Math.max(0, Math.ceil((durationMs - elapsed) / 1000));

      if (fill) fill.style.width = `${(progress * 100).toFixed(2)}%`;
      if (pctEl) pctEl.textContent = `${pct}% • ${remainingSec}s`;
      if (statusEl) {
        const idx = Math.min(stages.length - 1, Math.floor(progress * stages.length));
        statusEl.textContent = stages[idx];
      }

      if (progress < 1) {
        requestAnimationFrame(tick);
        return;
      }

      applyUpdatedPlanPrices();
      modal.classList.add("is-closing");
      setTimeout(() => {
        modal.classList.add("hidden");
        modal.classList.remove("is-closing");
        toast("Versión actualizada — Nuevos precios aplicados.", "ok");
      }, 460);
    };

    requestAnimationFrame(tick);
  });
}

function handleLogout() {
  logoutUser();
  const { hasUsers } = getAuthState();
  showAuthGate(hasUsers);
  showScreen("plans");
  toast("Sesión cerrada.", "info");
}

function initTilt3D() {
  const selector = ".btn, .tilt-3d, .mode-card, .plan-card, .warning-3d-card, .old-version-3d-card, .nav-item, .preset-chip, .filter-pill, .theme-card-btn";
  document.addEventListener("pointermove", (e) => {
    const target = e.target?.closest?.(selector);
    if (!target || target.disabled) return;
    const rect = target.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const maxTilt = target.classList.contains("warning-3d-card") || target.classList.contains("old-version-3d-card")
      ? 11
      : target.classList.contains("plan-card") || target.classList.contains("mode-card")
        ? 6.5
        : 9;
    target.style.setProperty("--rx", `${((0.5 - py) * maxTilt).toFixed(2)}deg`);
    target.style.setProperty("--ry", `${((px - 0.5) * maxTilt).toFixed(2)}deg`);
  }, { passive: true });

  document.addEventListener("pointerout", (e) => {
    const target = e.target?.closest?.(selector);
    if (!target || (e.relatedTarget && target.contains(e.relatedTarget))) return;
    target.style.setProperty("--rx", "0deg");
    target.style.setProperty("--ry", "0deg");
  }, { passive: true });
}

const AppContext = {
  escapeHtml,
  toast,
  applyBranding,
  showScreen,
  enterWorkspace,
  openDossierModal,
  openUnlockWarningModal,
  openNeedKeyModal,
  updateCreditBadge,
  canAnalyzeDevice,
  consumeAnalysisCredit,
  exportPdf: (dev) => exportDevicePdf(dev, getBrand()),
  onAuthenticated: (user) => {
    updateModeSelectorUser(user);
    updateCreditBadge();
    showScreen("mode");
  },
  logout: handleLogout,
};

function boot() {
  document.getElementById("plans-apple-emblem").innerHTML = Icons.appleLogo();
  document.getElementById("topbar-apple-slot").innerHTML = Icons.appleLogo();
  applyBranding(getBrand());
  initTilt3D();
  initOldVersionGate();
  initAuthGate(AppContext);
  initModeSelector(AppContext);
  initPersonalView(AppContext);
  initEnterpriseView(AppContext);

  document.getElementById("btn-have-key").addEventListener("click", () => {
    const { hasUsers } = getAuthState();
    showAuthGate(hasUsers);
    showScreen("auth");
  });
  document.getElementById("btn-back-to-plans").addEventListener("click", () => showScreen("plans"));
  document.getElementById("btn-plans-admin-keys").addEventListener("click", openAdminModal);

  document.getElementById("btn-topbar-redeem-key").addEventListener("click", openNeedKeyModal);
  document.getElementById("btn-switch-mode").addEventListener("click", () => {
    enterWorkspace(currentMode === "PERSONAL" ? "EMPRESA" : "PERSONAL");
  });
  document.getElementById("btn-workspace-logout").addEventListener("click", handleLogout);

  // Need New Key modal
  document.getElementById("btn-close-need-key").addEventListener("click", closeNeedKeyModal);
  document.getElementById("btn-cancel-need-key").addEventListener("click", closeNeedKeyModal);
  document.getElementById("modal-need-key").addEventListener("click", (e) => {
    if (e.target.id === "modal-need-key") closeNeedKeyModal();
  });
  document.getElementById("btn-submit-extra-key").addEventListener("click", async () => {
    const input = document.getElementById("input-extra-key");
    const status = document.getElementById("extra-key-status");
    const res = await redeemExtraKey(input.value);
    if (!res.ok) {
      status.textContent = res.error;
      status.className = "status-banner err";
      status.classList.remove("hidden");
      return;
    }
    input.value = "";
    updateCreditBadge();
    closeNeedKeyModal();
    toast("Nueva Key activada (+1 análisis disponible).", "ok");
  });

  // 3D Red Warning modal
  document.getElementById("btn-close-unlock-warning").addEventListener("click", closeUnlockWarningModal);
  document.getElementById("btn-dismiss-unlock-warning").addEventListener("click", closeUnlockWarningModal);
  document.getElementById("modal-unlock-warning").addEventListener("click", (e) => {
    if (e.target.id === "modal-unlock-warning") closeUnlockWarningModal();
  });

  // Dossier modal
  document.getElementById("btn-close-dossier").addEventListener("click", closeDossierModal);
  document.getElementById("btn-dossier-close-foot").addEventListener("click", closeDossierModal);
  document.getElementById("modal-dossier").addEventListener("click", (e) => {
    if (e.target.id === "modal-dossier") closeDossierModal();
  });
  document.getElementById("btn-dossier-export-pdf").addEventListener("click", () => {
    if (activeDossierDevice) exportDevicePdf(activeDossierDevice, getBrand());
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      // Unclosable startup modal blocks Escape completely!
      const oldVer = document.getElementById("modal-old-version");
      if (oldVer && !oldVer.classList.contains("hidden")) {
        e.preventDefault();
        return;
      }
      closeDossierModal();
      closeUnlockWarningModal();
      closeNeedKeyModal();
      document.getElementById("modal-admin-key")?.classList.add("hidden");
      document.getElementById("modal-batch-preview")?.classList.add("hidden");
      document.getElementById("modal-personal-brand")?.classList.add("hidden");
    }
  });

  const { hasUsers, currentUser } = getAuthState();
  if (currentUser) {
    updateModeSelectorUser(currentUser);
    updateCreditBadge();
    showScreen("mode");
  } else {
    showAuthGate(hasUsers);
    showScreen("plans");
  }
}

boot();
