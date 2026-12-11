import type { Readable } from 'node:stream';

export const STORAGE_PROVIDER_TOKEN = Symbol('STORAGE_PROVIDER_TOKEN');

export interface PutObjectInput {
  key: string;
  body: Buffer | Readable;
  contentType: string;
  sizeBytes?: number;
}

export interface StoredObjectMetadata {
  key: string;
  sizeBytes: number;
  contentType?: string;
}

export interface StorageProvider {
  readonly providerName: 'local' | 's3';
  putObject(input: PutObjectInput): Promise<StoredObjectMetadata>;
  getObjectStream(key: string): Promise<Readable>;
  getObjectBuffer(key: string): Promise<Buffer>;
  deleteObject(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
}
