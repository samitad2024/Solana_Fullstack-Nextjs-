import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';
import { ValidationError } from '@/domain/errors/DomainError';
import type { StorageProvider } from './StorageProvider';

export class LocalDiskProvider implements StorageProvider {
  private readonly rootDir: string;

  constructor(baseDir: string) {
    this.rootDir = path.resolve(baseDir);
  }

  private resolveSafePath(key: string): string {
    if (!key || key.includes('\0') || key.includes('..') || path.isAbsolute(key)) {
      throw new ValidationError('Invalid storage key.');
    }
    const resolved = path.resolve(this.rootDir, key);
    const rootWithSep = this.rootDir.endsWith(path.sep)
      ? this.rootDir
      : `${this.rootDir}${path.sep}`;
    if (!resolved.startsWith(rootWithSep)) {
      throw new ValidationError('Invalid storage key.');
    }
    return resolved;
  }

  async put(key: string, buffer: Buffer): Promise<void> {
    const target = this.resolveSafePath(key);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, buffer);
  }

  async get(key: string): Promise<Buffer> {
    const target = this.resolveSafePath(key);
    return fs.readFile(target);
  }

  async delete(key: string): Promise<void> {
    const target = this.resolveSafePath(key);
    await fs.rm(target, { force: true });
  }

  async exists(key: string): Promise<boolean> {
    const target = this.resolveSafePath(key);
    try {
      await fs.access(target);
      return true;
    } catch {
      return false;
    }
  }
}

