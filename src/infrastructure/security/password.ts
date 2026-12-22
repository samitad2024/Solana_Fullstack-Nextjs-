import 'server-only';
import crypto from 'node:crypto';
import { hash as argon2Hash, verify as argon2Verify } from '@node-rs/argon2';
import { ValidationError } from '@/domain/errors/DomainError';
import { COMMON_PASSWORDS } from './common-passwords';

const ARGON2_OPTIONS = {
  algorithm: 2, // Algorithm.Argon2id
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

// Precomputed Argon2id dummy hash for constant-time unknown-user login rejection (BE-6-15).
const DUMMY_PASSWORD_HASH =
  '$argon2id$v=19$m=19456,t=2,p=1$c29sYW5hZHVtbXlzYWx0$7N7o5H7hU2n8Q6kV2M4z8r1pL9xW3vT5yB1cN6qA8mE';

export interface PasswordPolicyResult {
  valid: boolean;
  errors: string[];
}

export function validatePasswordPolicy(password: string): PasswordPolicyResult {
  const errors: string[] = [];

  if (password.length < 1) {
    errors.push('Password is required.');
  }
  if (password.length > 128) {
    errors.push('Password must be at most 128 characters long.');
  }

  const lower = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lower)) {
    errors.push('Password is too common. Choose a less predictable password.');
  }

  return { valid: errors.length === 0, errors };
}

export function assertPasswordPolicy(password: string): void {
  const result = validatePasswordPolicy(password);
  if (!result.valid) {
    throw new ValidationError(result.errors[0] ?? 'Password does not meet security policy.');
  }
}

export async function hashPassword(password: string): Promise<string> {
  return argon2Hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(storedHash: string, candidate: string): Promise<boolean> {
  try {
    return await argon2Verify(storedHash, candidate);
  } catch {
    return false;
  }
}

export async function verifyDummyPassword(candidate: string): Promise<void> {
  try {
    await argon2Verify(DUMMY_PASSWORD_HASH, candidate);
  } catch {
    // Ignore mismatch; purpose is constant-time CPU work.
  }
}

export function generateTemporaryPassword(length = 24): string {
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const symbols = '!@#$%^&*-_+=';
  const all = `${lower}${upper}${digits}${symbols}`;

  const chars: string[] = [
    lower[crypto.randomInt(lower.length)]!,
    upper[crypto.randomInt(upper.length)]!,
    digits[crypto.randomInt(digits.length)]!,
    symbols[crypto.randomInt(symbols.length)]!,
  ];

  const targetLen = Math.max(24, length);
  while (chars.length < targetLen) {
    chars.push(all[crypto.randomInt(all.length)]!);
  }

  // Fisher-Yates shuffle with crypto.randomInt
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    const tmp = chars[i]!;
    chars[i] = chars[j]!;
    chars[j] = tmp;
  }

  return chars.join('');
}
