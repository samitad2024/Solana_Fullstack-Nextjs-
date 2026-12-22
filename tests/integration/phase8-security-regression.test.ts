import fs from 'node:fs/promises';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { middleware } from '@/middleware';

async function collectFiles(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(full)));
    } else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

describe('§15 Security Regression Suite', () => {
  it('BE-15-06/07/11/12/13: no legacy prototype vulnerabilities remain in src/', async () => {
    const srcFiles = await collectFiles(path.resolve(process.cwd(), 'src'));
    const forbidden = [
      'solana2026',
      '$2b$10$wK1',
      'solana_machinery_db_v3',
      'StorageContext',
      '`pay-${',
      '`stu-${',
      '320000',
      'Number(paidAmount)',
      'Number(totalFee)',
    ];

    for (const file of srcFiles) {
      if (file.includes(`${path.sep}generated${path.sep}`)) continue;
      if (file.endsWith('common-passwords.ts')) continue;
      const content = await fs.readFile(file, 'utf8');
      for (const pattern of forbidden) {
        expect(content, `Found forbidden pattern "${pattern}" in ${file}`).not.toContain(pattern);
      }
    }
  });

  it('BE-15-16: middleware sets baseline security headers', () => {
    const req = new NextRequest('http://localhost:3000/login');
    const res = middleware(req);
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(res.headers.get('X-Frame-Options')).toBe('DENY');
    expect(res.headers.get('Permissions-Policy')).toBe('camera=(), microphone=(), geolocation=()');
    expect(res.headers.get('Content-Security-Policy')).toContain("default-src 'self'");
  });

  it('BE-15-15: client bundle (.next/static) contains no server secrets', async () => {
    const staticDir = path.resolve(process.cwd(), '.next/static');
    try {
      await fs.access(staticDir);
    } catch {
      return; // Skip if build hasn't been run yet
    }
    const staticFiles = await collectFiles(staticDir);
    for (const file of staticFiles) {
      const content = await fs.readFile(file, 'utf8');
      expect(content).not.toContain('DATABASE_URL');
      expect(content).not.toContain('SESSION_SECRET');
      expect(content).not.toContain('@node-rs/argon2');
    }
  });
});

