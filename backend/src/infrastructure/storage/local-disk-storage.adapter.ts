import { createReadStream, createWriteStream } from 'node:fs';
import { access, mkdir, readFile, stat, unlink } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { StorageException } from '../../common/exceptions/app.exception.js';
import type {
  PutObjectInput,
  StorageProvider,
  StoredObjectMetadata,
} from '../../shared/interfaces/storage.interface.js';

export class LocalDiskStorageAdapter implements StorageProvider {
  readonly providerName = 'local' as const;
  private readonly rootDir: string;

  constructor(baseDir: string) {
    this.rootDir = resolve(baseDir);
  }

  async putObject(input: PutObjectInput): Promise<StoredObjectMetadata> {
    const filePath = this.resolveSafePath(input.key);
    await mkdir(dirname(filePath), { recursive: true });

    if (Buffer.isBuffer(input.body)) {
      const stream = Readable.from(input.body);
      await pipeline(stream, createWriteStream(filePath));
    } else {
      await pipeline(input.body, createWriteStream(filePath));
    }

    const fileStat = await stat(filePath);
    return {
      key: input.key,
      sizeBytes: fileStat.size,
      contentType: input.contentType,
    };
  }

  async getObjectStream(key: string): Promise<Readable> {
    const filePath = this.resolveSafePath(key);
    const present = await this.exists(key);
    if (!present) {
      throw new StorageException(`Object '${key}' not found on local storage`);
    }
    return createReadStream(filePath);
  }

  async getObjectBuffer(key: string): Promise<Buffer> {
    const filePath = this.resolveSafePath(key);
    try {
      return await readFile(filePath);
    } catch {
      throw new StorageException(`Failed to read object '${key}' from local storage`);
    }
  }

  async deleteObject(key: string): Promise<void> {
    const filePath = this.resolveSafePath(key);
    try {
      await unlink(filePath);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT') {
        throw new StorageException(`Failed to delete object '${key}'`);
      }
    }
  }

  async exists(key: string): Promise<boolean> {
    const filePath = this.resolveSafePath(key);
    try {
      await access(filePath);
      return true;
    } catch {
      return false;
    }
  }

  private resolveSafePath(key: string): string {
    const normalized = key.replace(/\\/g, '/').replace(/^\/+/, '');
    const resolved = resolve(this.rootDir, normalized);
    const rootWithSep = this.rootDir.endsWith(sep) ? this.rootDir : `${this.rootDir}${sep}`;
    if (!resolved.startsWith(rootWithSep)) {
      throw new StorageException('Invalid object key: path traversal detected');
    }
    return resolved;
  }
}
