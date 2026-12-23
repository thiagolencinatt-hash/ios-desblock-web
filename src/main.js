// Main SPA bootstrap for iOS Desblock Web.

import "./styles/theme.css";
import "./styles/animations.css";

import { getAuthState, logoutUser, setActiveMode } from "./core/licensing.js";
import { exportDevicePdf } from "./core/pdfExporter.js";
import { getBrand, getDevices } from "./core/storage.js";
import { initAuthGate, showAuthGate } from "./ui/authGate.js";
import { enterEnterpriseView, initEnterpriseView } from "./ui/enterpriseView.js";
import { Icons } from "./ui/icons.js";
import { initModeSelector, updateModeSelectorUser } from "./ui/modeSelector.js";
import { initPersonalView, refreshPersonalHistory, renderResultCard } from "./ui/personalView.js";

let currentMode = "PERSONAL";
let activeDossierDevice = null;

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
  }, 3200);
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

export function showScreen(name) {
  document.getElementById("screen-auth")?.classList.toggle("hidden", name !== "auth");
  document.getElementById("screen-mode-selector")?.classList.toggle("hidden", name !== "mode");
  document.getElementById("screen-workspace")?.classList.toggle("hidden", name !== "workspace");
}

export function enterWorkspace(mode) {
  currentMode = mode === "EMPRESA" ? "EMPRESA" : "PERSONAL";
  setActiveMode(currentMode);
  const isPersonal = currentMode === "PERSONAL";

  showScreen("workspace");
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

function handleLogout() {
  logoutUser();
  const { hasUsers } = getAuthState();
  showAuthGate(hasUsers);
  showScreen("auth");
  toast("Sesión cerrada.", "info");
}

function initTilt3D() {
  document.addEventListener("pointermove", (e) => {
    const target = e.target?.closest?.(".tilt-3d");
    if (!target) return;
    const rect = target.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    target.style.setProperty("--rx", `${((0.5 - py) * 7).toFixed(2)}deg`);
    target.style.setProperty("--ry", `${((px - 0.5) * 7).toFixed(2)}deg`);
  }, { passive: true });

  document.addEventListener("pointerout", (e) => {
    const target = e.target?.closest?.(".tilt-3d");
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
  exportPdf: (dev) => exportDevicePdf(dev, getBrand()),
  onAuthenticated: (user) => {
    updateModeSelectorUser(user);
    showScreen("mode");
  },
  logout: handleLogout,
};

function boot() {
  document.getElementById("topbar-apple-slot").innerHTML = Icons.appleLogo();
  applyBranding(getBrand());
  initTilt3D();
  initAuthGate(AppContext);
  initModeSelector(AppContext);
  initPersonalView(AppContext);
  initEnterpriseView(AppContext);

  document.getElementById("btn-switch-mode").addEventListener("click", () => {
    enterWorkspace(currentMode === "PERSONAL" ? "EMPRESA" : "PERSONAL");
  });
  document.getElementById("btn-workspace-logout").addEventListener("click", handleLogout);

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
      closeDossierModal();
      document.getElementById("modal-admin-key")?.classList.add("hidden");
      document.getElementById("modal-batch-preview")?.classList.add("hidden");
      document.getElementById("modal-personal-brand")?.classList.add("hidden");
    }
  });

  const { hasUsers, currentUser } = getAuthState();
  if (currentUser) {
    updateModeSelectorUser(currentUser);
    showScreen("mode");
  } else {
    showAuthGate(hasUsers);
    showScreen("auth");
  }
}

boot();
