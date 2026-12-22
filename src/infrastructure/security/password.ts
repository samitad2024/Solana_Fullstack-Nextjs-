import 'server-only';
import crypto from 'node:crypto';
import { hash as argon2Hash, verify as argon2Verify } from '@node-rs/argon2';
import { ValidationError } from '@/domain/errors/DomainError';
import { env } from '@/env';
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

export function validatePasswordPolicy(
  password: string,
  username?: string,
): PasswordPolicyResult {
  const errors: string[] = [];
  const minLen = env.PASSWORD_MIN_LENGTH;

  if (password.length < minLen) {
    errors.push(`Password must be at least ${minLen} characters long.`);
  }
  if (password.length > 128) {
    errors.push('Password must be at most 128 characters long.');
  }

  let classes = 0;
  if (/[a-z]/.test(password)) classes += 1;
  if (/[A-Z]/.test(password)) classes += 1;
  if (/\d/.test(password)) classes += 1;
  if (/[^a-zA-Z0-9]/.test(password)) classes += 1;

  if (classes < 3) {
    errors.push(
      'Password must contain at least three of: lowercase, uppercase, digit, symbol.',
    );
  }

  const lower = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lower)) {
    errors.push('Password is too common. Choose a less predictable password.');
  }

  if (lower.includes('solana')) {
    errors.push('Password must not contain the centre name (solana).');
  }

  if (username && username.trim().length >= 3 && lower.includes(username.trim().toLowerCase())) {
    errors.push('Password must not contain your username.');
  }

  return { valid: errors.length === 0, errors };
}

export function assertPasswordPolicy(password: string, username?: string): void {
  const result = validatePasswordPolicy(password, username);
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
