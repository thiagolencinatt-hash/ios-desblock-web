// Isolated localStorage persistence with in-memory fallback (for tests/private mode).

export const STORAGE_KEYS = {
  users: "iosd_v1_users",
  session: "iosd_v1_session",
  devices: "iosd_v1_devices",
  brand: "iosd_v1_brand",
};

export const DEFAULT_BRAND = {
  companyName: "iOS Desblock",
  companyTagline: "Diagnóstico & Auditoría Profesional de Dispositivos iOS",
  logoDataUrl: "",
  themeMode: "dark",
  accentColor: "#0A84FF",
  showAppleLogo: true,
  reportFooter: "Certificado técnico generado automáticamente.",
};

const memoryStore = new Map();

function getBackend() {
  try {
    if (typeof globalThis.localStorage !== "undefined") {
      const probeKey = "__iosd_probe__";
      globalThis.localStorage.setItem(probeKey, "1");
      globalThis.localStorage.removeItem(probeKey);
      return globalThis.localStorage;
    }
  } catch {
    // Fallback below.
  }
  return {
    getItem: (k) => (memoryStore.has(k) ? memoryStore.get(k) : null),
    setItem: (k, v) => memoryStore.set(k, String(v)),
    removeItem: (k) => memoryStore.delete(k),
  };
}

function readJson(key, fallback) {
  try {
    const raw = getBackend().getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  getBackend().setItem(key, JSON.stringify(value));
}

export function getUsers() {
  const data = readJson(STORAGE_KEYS.users, []);
  return Array.isArray(data) ? data : [];
}

export function saveUsers(users) {
  writeJson(STORAGE_KEYS.users, Array.isArray(users) ? users : []);
}

export function getSession() {
  return readJson(STORAGE_KEYS.session, null);
}

export function saveSession(session) {
  if (!session) {
    getBackend().removeItem(STORAGE_KEYS.session);
    return;
  }
  writeJson(STORAGE_KEYS.session, session);
}

export function getDevices() {
  const data = readJson(STORAGE_KEYS.devices, []);
  return Array.isArray(data) ? data : [];
}

export function saveDevices(devices) {
  writeJson(STORAGE_KEYS.devices, Array.isArray(devices) ? devices : []);
}

export function getBrand() {
  const stored = readJson(STORAGE_KEYS.brand, null);
  return { ...DEFAULT_BRAND, ...(stored && typeof stored === "object" ? stored : {}) };
}

export function saveBrand(brand) {
  const merged = { ...DEFAULT_BRAND, ...(brand && typeof brand === "object" ? brand : {}) };
  writeJson(STORAGE_KEYS.brand, merged);
  return merged;
}

export function resetAllStorageForTests() {
  Object.values(STORAGE_KEYS).forEach((k) => getBackend().removeItem(k));
  memoryStore.clear();
}
