import { scrypt, randomBytes, timingSafeEqual } from 'crypto';
import { promisify } from 'util';

const scryptAsync = promisify(scrypt);

export const SESSION_COOKIE = 'netsat_session';
export const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7; // 7 days

// ─── Password hashing ─────────────────────────────────────────────────────────

/**
 * Hash a plaintext password with scrypt + random salt.
 * Returns a string of the form `salt:hash` (hex encoded).
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const hash = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${salt}:${hash.toString('hex')}`;
}

/**
 * Verify a plaintext password against a stored `salt:hash` string.
 */
export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const [salt, hashHex] = stored.split(':');
  if (!salt || !hashHex) return false;
  const storedHash = Buffer.from(hashHex, 'hex');
  const hash = (await scryptAsync(password, salt, 64)) as Buffer;
  return timingSafeEqual(hash, storedHash);
}

// ─── Session token ────────────────────────────────────────────────────────────

/**
 * Generate a cryptographically random session token.
 */
export function generateSessionToken(): string {
  return randomBytes(32).toString('hex');
}
