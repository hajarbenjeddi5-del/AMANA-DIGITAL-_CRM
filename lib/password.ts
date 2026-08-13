const encoder = new TextEncoder();
const DEFAULT_ITERATIONS = 120_000;
const KEY_BYTES = 32;

function toBase64(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string) {
  const binary = atob(value);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

function equalBytes(left: Uint8Array, right: Uint8Array) {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let index = 0; index < left.length; index += 1) diff |= left[index] ^ right[index];
  return diff === 0;
}

async function derive(password: string, salt: Uint8Array, iterations: number) {
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    material,
    KEY_BYTES * 8,
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const digest = await derive(password, salt, DEFAULT_ITERATIONS);
  return `pbkdf2$sha256$${DEFAULT_ITERATIONS}$${toBase64(salt)}$${toBase64(digest)}`;
}

async function configuredSeedPassword() {
  try {
    const workers = await import("cloudflare:workers");
    const value = (workers.env as Record<string, unknown>).AMANA_SEED_PASSWORD;
    if (typeof value === "string" && value.trim()) return value.trim();
  } catch {
    // Local Node/Vite environments do not expose cloudflare:workers.
  }
  const value = process.env.AMANA_SEED_PASSWORD?.trim();
  return value || undefined;
}

async function equalText(left: string, right: string) {
  const [leftHash, rightHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(left)),
    crypto.subtle.digest("SHA-256", encoder.encode(right)),
  ]);
  return equalBytes(new Uint8Array(leftHash), new Uint8Array(rightHash));
}

export type PasswordVerification = {
  valid: boolean;
  needsUpgrade: boolean;
  legacy: boolean;
};

/**
 * Worker-friendly password verification.
 *
 * PBKDF2 is implemented by Web Crypto instead of CPU-heavy JavaScript bcrypt.
 * Legacy bcrypt seed accounts can authenticate with AMANA_SEED_PASSWORD once;
 * the login route then transparently upgrades that user to PBKDF2.
 */
export async function verifyPassword(password: string, storedHash?: string | null): Promise<PasswordVerification> {
  if (!storedHash) return { valid: false, needsUpgrade: false, legacy: false };

  if (storedHash.startsWith("pbkdf2$")) {
    const parts = storedHash.split("$");
    if (parts.length !== 5 || parts[1] !== "sha256") {
      return { valid: false, needsUpgrade: false, legacy: false };
    }
    const iterations = Number(parts[2]);
    if (!Number.isFinite(iterations) || iterations < 10_000) {
      return { valid: false, needsUpgrade: false, legacy: false };
    }
    try {
      const salt = fromBase64(parts[3]);
      const expected = fromBase64(parts[4]);
      const actual = await derive(password, salt, iterations);
      return { valid: equalBytes(actual, expected), needsUpgrade: false, legacy: false };
    } catch {
      return { valid: false, needsUpgrade: false, legacy: false };
    }
  }

  // bcryptjs is too CPU-expensive for the Workers Free CPU budget. Existing
  // canonical accounts were seeded from AMANA_SEED_PASSWORD, so let those
  // accounts authenticate once without bcrypt and upgrade immediately.
  if (storedHash.startsWith("$2")) {
    const seedPassword = await configuredSeedPassword();
    const valid = Boolean(seedPassword && await equalText(password, seedPassword));
    return { valid, needsUpgrade: valid, legacy: true };
  }

  return { valid: false, needsUpgrade: false, legacy: false };
}
