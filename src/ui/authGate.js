// Auth gate: HMAC License Key activation, PBKDF2 registration/login, and Admin Key modal (Ctrl+Shift+K).

import {
  generateAdminKeyWithPin,
  loginUser,
  registerWithKey,
  verifyKeySignature,
} from "../core/licensing.js";
import { Icons } from "./icons.js";

let keyCheckTimer = null;

function setTab(tab) {
  const seg = document.getElementById("auth-segmented");
  const isLogin = tab === "login";
  seg.dataset.active = isLogin ? "login" : "activate";
  document.getElementById("tab-btn-activate").classList.toggle("is-active", !isLogin);
  document.getElementById("tab-btn-login").classList.toggle("is-active", isLogin);
  document.getElementById("form-activate").classList.toggle("hidden", isLogin);
  document.getElementById("form-login").classList.toggle("hidden", !isLogin);
}

export function showAuthGate(hasUsers = false) {
  setTab(hasUsers ? "login" : "activate");
}

export function openAdminModal() {
  const adminModal = document.getElementById("modal-admin-key");
  const adminOut = document.getElementById("admin-key-result");
  const adminCopy = document.getElementById("btn-copy-admin-key");
  if (!adminModal) return;
  adminOut?.classList.add("hidden");
  adminCopy?.classList.add("hidden");
  const pinInput = document.getElementById("admin-pin-input");
  if (pinInput) pinInput.value = "";
  adminModal.classList.remove("hidden");
}

export function initAuthGate(App) {
  document.getElementById("auth-apple-emblem").innerHTML = Icons.appleLogo();

  document.getElementById("tab-btn-activate").addEventListener("click", () => setTab("activate"));
  document.getElementById("tab-btn-login").addEventListener("click", () => setTab("login"));

  const keyInput = document.getElementById("input-license-key");
  const tierBadge = document.getElementById("badge-key-tier");
  const banner = document.getElementById("key-status-banner");
  const revealWrap = document.getElementById("register-fields-wrap");
  const submitBtn = document.getElementById("btn-activate-submit");

  const runLiveKeyCheck = async () => {
    const raw = keyInput.value.trim();
    if (!raw) {
      tierBadge.textContent = "HMAC-SHA256";
      tierBadge.className = "field-badge mono";
      banner.textContent = "Ingresá tu License Key para habilitar la creación de usuario y contraseña.";
      banner.className = "status-banner";
      revealWrap.classList.remove("is-open");
      submitBtn.disabled = true;
      return;
    }

    const res = await verifyKeySignature(raw);
    if (res.valid) {
      tierBadge.textContent = `✓ ${res.tier}`;
      tierBadge.className = "field-badge ok mono";
      banner.textContent = "✓ Licencia auténtica verificada. Creá tu usuario y contraseña.";
      banner.className = "status-banner ok";
      revealWrap.classList.add("is-open");
      submitBtn.disabled = false;
    } else {
      tierBadge.textContent = "Inválida";
      tierBadge.className = "field-badge err mono";
      banner.textContent = res.reason;
      banner.className = "status-banner err";
      revealWrap.classList.remove("is-open");
      submitBtn.disabled = true;
    }
  };

  keyInput.addEventListener("input", () => {
    clearTimeout(keyCheckTimer);
    keyCheckTimer = setTimeout(runLiveKeyCheck, 160);
  });

  document.getElementById("form-activate").addEventListener("submit", async (e) => {
    e.preventDefault();
    submitBtn.disabled = true;
    const res = await registerWithKey({
      licenseKey: keyInput.value,
      username: document.getElementById("input-reg-username").value,
      password: document.getElementById("input-reg-password").value,
    });
    submitBtn.disabled = false;
    if (!res.ok) {
      banner.textContent = res.error;
      banner.className = "status-banner err";
      App.toast(res.error, "err");
      return;
    }
    keyInput.value = "";
    document.getElementById("input-reg-username").value = "";
    document.getElementById("input-reg-password").value = "";
    revealWrap.classList.remove("is-open");
    App.toast("Licencia activada correctamente.", "ok");
    App.onAuthenticated(res.data);
  });

  document.getElementById("form-login").addEventListener("submit", async (e) => {
    e.preventDefault();
    const res = await loginUser({
      username: document.getElementById("input-login-username").value,
      password: document.getElementById("input-login-password").value,
    });
    if (!res.ok) {
      App.toast(res.error, "err");
      return;
    }
    document.getElementById("input-login-password").value = "";
    App.toast(`Bienvenido, ${res.data.username}.`, "ok");
    App.onAuthenticated(res.data);
  });

  // Admin Key Generator Modal (Ctrl + Shift + K or footer button)
  const adminModal = document.getElementById("modal-admin-key");
  const adminOut = document.getElementById("admin-key-result");
  const adminCopy = document.getElementById("btn-copy-admin-key");

  const openAdmin = openAdminModal;
  const closeAdmin = () => adminModal.classList.add("hidden");

  document.getElementById("btn-open-admin-keys").addEventListener("click", openAdmin);
  document.getElementById("btn-close-admin-modal").addEventListener("click", closeAdmin);
  adminModal.addEventListener("click", (e) => {
    if (e.target === adminModal) closeAdmin();
  });

  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "k") {
      e.preventDefault();
      openAdmin();
    }
  });

  document.getElementById("btn-generate-admin-key").addEventListener("click", async () => {
    const pin = document.getElementById("admin-pin-input").value;
    const tier = document.getElementById("admin-tier-select").value;
    const res = await generateAdminKeyWithPin(pin, tier);
    if (!res.ok) {
      App.toast(res.error, "err");
      return;
    }
    adminOut.textContent = res.licenseKey;
    adminOut.classList.remove("hidden");
    adminCopy.classList.remove("hidden");
    App.toast(`Key ${res.tier} generada.`, "ok");
  });

  adminCopy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(adminOut.textContent || "");
      App.toast("Key copiada al portapapeles.", "ok");
    } catch {
      App.toast("Seleccioná y copiá la Key manualmente.", "info");
    }
  });
}
