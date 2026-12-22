import 'server-only';

// Common & domain-specific weak passwords rejected by Section 5.3 password policy.
export const COMMON_PASSWORDS: ReadonlySet<string> = new Set([
  '123456',
  '123456789',
  '12345678',
  '1234567890',
  '123456789012',
  'password',
  'password123',
  'password1234',
  'qwerty123456',
  'admin1234567',
  'letmein12345',
  'welcome12345',
  'iloveyou1234',
  'abc123456789',
  '000000000000',
  '111111111111',
  'solana2026',
  'solana2025',
  'solana123456',
  'machinery123',
  'addisababa12',
  'ethiopia1234',
  'superadmin12',
  'changeme1234',
]);

