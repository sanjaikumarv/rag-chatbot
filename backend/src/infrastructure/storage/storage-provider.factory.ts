import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema.js';
import type { StorageProvider } from '../../shared/interfaces/storage.interface.js';
import { LocalDiskStorageAdapter } from './local-disk-storage.adapter.js';
import { S3StorageAdapter } from './s3-storage.adapter.js';

@Injectable()
export class StorageProviderFactory {
  constructor(private readonly configService: ConfigService<AppEnv, true>) {}

  create(): StorageProvider {
    const provider = this.configService.get('STORAGE_PROVIDER', { infer: true });
    if (provider === 's3') {
      return new S3StorageAdapter({
        bucket: this.configService.get('S3_BUCKET', { infer: true }) ?? '',
        region: this.configService.get('S3_REGION', { infer: true }),
        endpoint: this.configService.get('S3_ENDPOINT', { infer: true }),
        accessKeyId: this.configService.get('S3_ACCESS_KEY_ID', { infer: true }),
        secretAccessKey: this.configService.get('S3_SECRET_ACCESS_KEY', { infer: true }),
        forcePathStyle: this.configService.get('S3_FORCE_PATH_STYLE', { infer: true }),
      });
    }

    const localDir = this.configService.get('STORAGE_LOCAL_DIR', { infer: true });
    return new LocalDiskStorageAdapter(localDir);
  }
}
