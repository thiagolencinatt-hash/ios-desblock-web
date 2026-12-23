// Dual mode selector screen (Personal vs Empresa).

import { Icons } from "./icons.js";

export function updateModeSelectorUser(user) {
  if (!user) return;
  document.getElementById("mode-welcome-user").textContent = user.username || "Usuario";
  document.getElementById("mode-tier-label").textContent = user.tier || "PRO";
}

export function initModeSelector(App) {
  document.getElementById("mode-apple-emblem").innerHTML = Icons.appleLogo();
  document.getElementById("icon-mode-personal").innerHTML = Icons.iphonePro();
  document.getElementById("icon-mode-enterprise").innerHTML = Icons.enterpriseNet();

  document.getElementById("btn-select-personal").addEventListener("click", () => {
    App.enterWorkspace("PERSONAL");
  });
  document.getElementById("btn-select-enterprise").addEventListener("click", () => {
    App.enterWorkspace("EMPRESA");
  });
  document.getElementById("btn-mode-logout").addEventListener("click", () => {
    App.logout();
  });
}
