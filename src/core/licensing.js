// Client-side Web Crypto API licensing (HMAC-SHA256), PBKDF2 auth, and 1-Key = 1-analysis enforcement.

import { getSession, getUsers, saveSession, saveUsers } from "./storage.js";

const MASTER_SECRET_SEED = "IOSD-2026-WEB-OFFLINE-MASTER-SEED-7C3E9A1F4B";
// Admin PIN stored strictly as a salted PBKDF2-SHA256 digest (100,000 iterations).
const ADMIN_PIN_SALT = "9864c1969a5997cdb59665adea741c3c";
const ADMIN_PIN_HASH = "e4812f4dbc2282ca6acc9446835a329d9c99eef019e9d09f74adbc3ac111bf25";
const PBKDF2_ITERATIONS = 100_000;

export const VALID_TIERS = ["PRO", "BIZ", "ENT", "ALL"];

const KEY_PATTERN = /^IOSD-(PRO|BIZ|ENT|ALL)-([0-9A-F]{8})-([0-9A-F]{6})$/;
const USERNAME_PATTERN = /^[A-Za-z0-9._-]{3,32}$/;

const textEncoder = new TextEncoder();

function getSubtle() {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error("Web Crypto API no disponible en este entorno.");
  }
  return subtle;
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex) {
  const clean = String(hex || "").trim();
  if (clean.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(clean)) {
    throw new Error("Hex inválido.");
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqual(a, b) {
  const sa = String(a || "");
  const sb = String(b || "");
  if (sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

export function normalizeLicenseKey(rawKey) {
  return String(rawKey || "").replace(/\s+/g, "").toUpperCase();
}

export async function computeKeySignature(tier, code8) {
  const subtle = getSubtle();
  const key = await subtle.importKey(
    "raw",
    textEncoder.encode(MASTER_SECRET_SEED),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const payload = textEncoder.encode(`${String(tier).toUpperCase()}:${String(code8).toUpperCase()}`);
  const sigBuffer = await subtle.sign("HMAC", key, payload);
  return bytesToHex(new Uint8Array(sigBuffer)).slice(0, 6).toUpperCase();
}

export async function generateLicenseKey(tier = "PRO", code8 = null) {
  const cleanTier = VALID_TIERS.includes(String(tier).toUpperCase())
    ? String(tier).toUpperCase()
    : "PRO";

  let cleanCode = code8 ? String(code8).trim().toUpperCase() : "";
  if (!cleanCode) {
    const rnd = new Uint8Array(4);
    globalThis.crypto.getRandomValues(rnd);
    cleanCode = bytesToHex(rnd).toUpperCase();
  }
  if (!/^[0-9A-F]{8}$/.test(cleanCode)) {
    throw new Error("code8 debe tener exactamente 8 caracteres hexadecimales.");
  }
  const sig6 = await computeKeySignature(cleanTier, cleanCode);
  return `IOSD-${cleanTier}-${cleanCode}-${sig6}`;
}

export async function verifyKeySignature(rawKey) {
  const normalizedKey = normalizeLicenseKey(rawKey);
  if (!normalizedKey) {
    return { valid: false, tier: null, normalizedKey, reason: "Ingresá una License Key para continuar." };
  }

  const match = KEY_PATTERN.exec(normalizedKey);
  if (!match) {
    return {
      valid: false,
      tier: null,
      normalizedKey,
      reason: "Formato inválido. Debe ser IOSD-<TIER>-<8 HEX>-<6 HEX>.",
    };
  }

  const [, tier, code8, providedSig] = match;
  const expectedSig = await computeKeySignature(tier, code8);
  if (!timingSafeEqual(providedSig, expectedSig)) {
    return {
      valid: false,
      tier: null,
      normalizedKey,
      reason: "Firma criptográfica inválida. Verificá que la Key sea auténtica.",
    };
  }

  return { valid: true, tier, normalizedKey, reason: "Licencia auténtica verificada." };
}

export async function hashPassword(password, saltHex = null) {
  const subtle = getSubtle();
  let saltBytes;
  let finalSaltHex = saltHex;
  if (finalSaltHex) {
    saltBytes = hexToBytes(finalSaltHex);
  } else {
    saltBytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(saltBytes);
    finalSaltHex = bytesToHex(saltBytes);
  }

  const baseKey = await subtle.importKey(
    "raw",
    textEncoder.encode(String(password)),
    { name: "PBKDF2" },
    false,
    ["deriveBits"],
  );
  const derived = await subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    baseKey,
    256,
  );
  return { hashHex: bytesToHex(new Uint8Array(derived)), saltHex: finalSaltHex };
}

export async function verifyPassword(password, storedHash, saltHex) {
  if (!password || !storedHash || !saltHex) return false;
  try {
    const { hashHex } = await hashPassword(password, saltHex);
    return timingSafeEqual(hashHex.toLowerCase(), String(storedHash).toLowerCase());
  } catch {
    return false;
  }
}

export async function verifyAdminPin(adminPin) {
  const clean = String(adminPin || "").trim();
  if (!clean) return false;
  return verifyPassword(clean, ADMIN_PIN_HASH, ADMIN_PIN_SALT);
}

export async function generateAdminKeyWithPin(adminPin, tier = "PRO") {
  const ok = await verifyAdminPin(adminPin);
  if (!ok) {
    return { ok: false, error: "PIN maestro incorrecto." };
  }
  const cleanTier = VALID_TIERS.includes(String(tier).toUpperCase())
    ? String(tier).toUpperCase()
    : "PRO";
  const licenseKey = await generateLicenseKey(cleanTier);
  return { ok: true, licenseKey, tier: cleanTier };
}

function isKeyAlreadyUsed(users, normalizedKey) {
  return users.some((u) => {
    if (u.licenseKey === normalizedKey) return true;
    return Array.isArray(u.usedKeys) && u.usedKeys.includes(normalizedKey);
  });
}

function buildSessionFromUser(user, activeMode = "PERSONAL") {
  const analysesUsed = Number(user.analysesUsed || 0);
  const maxAnalyses = Number(user.maxAnalyses ?? 1);
  return {
    username: user.username,
    tier: user.tier,
    activeMode: activeMode === "EMPRESA" ? "EMPRESA" : "PERSONAL",
    analysesUsed,
    maxAnalyses,
    remainingAnalyses: Math.max(0, maxAnalyses - analysesUsed),
  };
}

export async function registerWithKey({ licenseKey, username, password }) {
  const keyCheck = await verifyKeySignature(licenseKey);
  if (!keyCheck.valid) {
    return { ok: false, error: keyCheck.reason };
  }

  const cleanUser = String(username || "").trim();
  if (!USERNAME_PATTERN.test(cleanUser)) {
    return {
      ok: false,
      error: "El usuario debe tener entre 3 y 32 caracteres (letras, números, punto, guión).",
    };
  }
  if (!password || String(password).length < 4) {
    return { ok: false, error: "La contraseña debe tener al menos 4 caracteres." };
  }

  const users = getUsers();
  if (isKeyAlreadyUsed(users, keyCheck.normalizedKey)) {
    return { ok: false, error: "Esta License Key ya fue utilizada y no puede reutilizarse." };
  }
  if (users.some((u) => u.username.toLowerCase() === cleanUser.toLowerCase())) {
    return { ok: false, error: "Ese nombre de usuario ya existe. Elegí otro o iniciá sesión." };
  }

  const { hashHex, saltHex } = await hashPassword(password);
  const newUser = {
    username: cleanUser,
    passwordHash: hashHex,
    passwordSalt: saltHex,
    licenseKey: keyCheck.normalizedKey,
    usedKeys: [keyCheck.normalizedKey],
    tier: keyCheck.tier,
    analysesUsed: 0,
    maxAnalyses: 1,
    createdAt: new Date().toISOString(),
  };
  users.push(newUser);
  saveUsers(users);

  const session = buildSessionFromUser(newUser, "PERSONAL");
  saveSession(session);
  return { ok: true, data: session };
}

export async function loginUser({ username, password }) {
  const cleanUser = String(username || "").trim();
  if (!cleanUser || !password) {
    return { ok: false, error: "Ingresá tu usuario y contraseña." };
  }

  const users = getUsers();
  const user = users.find((u) => u.username.toLowerCase() === cleanUser.toLowerCase());
  if (!user) {
    return { ok: false, error: "Usuario o contraseña incorrectos." };
  }

  const valid = await verifyPassword(password, user.passwordHash, user.passwordSalt);
  if (!valid) {
    return { ok: false, error: "Usuario o contraseña incorrectos." };
  }

  const session = buildSessionFromUser(user, "PERSONAL");
  saveSession(session);
  return { ok: true, data: session };
}

export function getRemainingAnalyses() {
  const session = getSession();
  if (!session) return 0;
  const users = getUsers();
  const user = users.find((u) => u.username.toLowerCase() === String(session.username || "").toLowerCase());
  if (!user) return 0;
  const used = Number(user.analysesUsed || 0);
  const max = Number(user.maxAnalyses ?? 1);
  return Math.max(0, max - used);
}

export function canAnalyzeDevice() {
  const remaining = getRemainingAnalyses();
  return { allowed: remaining > 0, remaining };
}

export function consumeAnalysisCredit() {
  const session = getSession();
  if (!session) return { ok: false, remaining: 0, error: "Sesión no iniciada." };

  const users = getUsers();
  const idx = users.findIndex((u) => u.username.toLowerCase() === String(session.username || "").toLowerCase());
  if (idx < 0) return { ok: false, remaining: 0, error: "Usuario no encontrado." };

  const user = users[idx];
  const used = Number(user.analysesUsed || 0);
  const max = Number(user.maxAnalyses ?? 1);
  if (used >= max) {
    return {
      ok: false,
      remaining: 0,
      error: "Esta License Key ya fue usada para analizar 1 dispositivo. Ingresá una nueva Key para continuar.",
    };
  }

  user.analysesUsed = used + 1;
  user.maxAnalyses = max;
  users[idx] = user;
  saveUsers(users);

  const updatedSession = buildSessionFromUser(user, session.activeMode);
  saveSession(updatedSession);
  return { ok: true, remaining: updatedSession.remainingAnalyses, session: updatedSession };
}

export async function redeemExtraKey(rawKey) {
  const session = getSession();
  if (!session) return { ok: false, error: "Iniciá sesión primero." };

  const keyCheck = await verifyKeySignature(rawKey);
  if (!keyCheck.valid) return { ok: false, error: keyCheck.reason };

  const users = getUsers();
  if (isKeyAlreadyUsed(users, keyCheck.normalizedKey)) {
    return { ok: false, error: "Esta License Key ya fue utilizada. Ingresá una Key nueva sin usar." };
  }

  const idx = users.findIndex((u) => u.username.toLowerCase() === String(session.username || "").toLowerCase());
  if (idx < 0) return { ok: false, error: "Usuario no encontrado." };

  const user = users[idx];
  const usedKeys = Array.isArray(user.usedKeys) ? [...user.usedKeys] : [user.licenseKey];
  usedKeys.push(keyCheck.normalizedKey);
  user.usedKeys = usedKeys;
  user.maxAnalyses = Number(user.maxAnalyses ?? 1) + 1;
  users[idx] = user;
  saveUsers(users);

  const updatedSession = buildSessionFromUser(user, session.activeMode);
  saveSession(updatedSession);
  return { ok: true, data: updatedSession };
}

export function logoutUser() {
  saveSession(null);
}

export function getAuthState() {
  const session = getSession();
  if (session) {
    const users = getUsers();
    const user = users.find((u) => u.username.toLowerCase() === String(session.username || "").toLowerCase());
    if (user) {
      const synced = buildSessionFromUser(user, session.activeMode);
      saveSession(synced);
      return { hasUsers: users.length > 0, currentUser: synced };
    }
  }
  return {
    hasUsers: getUsers().length > 0,
    currentUser: null,
  };
}

export function setActiveMode(mode) {
  const current = getSession();
  if (!current) return null;
  const updated = { ...current, activeMode: mode === "EMPRESA" ? "EMPRESA" : "PERSONAL" };
  saveSession(updated);
  return updated;
}
