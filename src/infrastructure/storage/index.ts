import 'server-only';
import { env } from '@/env';
import { LocalDiskProvider } from './LocalDiskProvider';
import { S3Provider } from './S3Provider';
import type { StorageProvider } from './StorageProvider';

export type { StorageProvider } from './StorageProvider';
export { LocalDiskProvider } from './LocalDiskProvider';
export { S3Provider } from './S3Provider';

export function getStorageProvider(): StorageProvider {
  if (env.STORAGE_DRIVER === 's3') {
    return new S3Provider({
      endpoint: env.S3_ENDPOINT!,
      region: env.S3_REGION!,
      bucket: env.S3_BUCKET!,
      accessKeyId: env.S3_ACCESS_KEY_ID!,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
    });
  }
  return new LocalDiskProvider(env.STORAGE_LOCAL_DIR);
}

