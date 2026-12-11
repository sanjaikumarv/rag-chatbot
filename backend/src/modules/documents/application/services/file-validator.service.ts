import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { extname } from 'node:path';
import type { AppEnv } from '../../../../config/env.schema.js';

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx', '.txt', '.md', '.csv', '.json']);
const ALLOWED_MIMES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'application/octet-stream',
]);

export interface UploadedDocumentFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export interface ValidatedUploadFile {
  originalFilename: string;
  sanitizedFilename: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  buffer: Buffer;
}

@Injectable()
export class FileValidatorService {
  constructor(private readonly configService: ConfigService<AppEnv, true>) {}

  validate(file: UploadedDocumentFile | undefined): ValidatedUploadFile {
    if (!file || !file.buffer || file.size === 0) {
      throw new BadRequestException('A non-empty document file is required');
    }

    const maxBytes = this.configService.get('UPLOAD_MAX_SIZE_MB', { infer: true }) * 1024 * 1024;
    if (file.size > maxBytes) {
      throw new BadRequestException(`File exceeds maximum allowed size of ${maxBytes / 1024 / 1024} MB`);
    }

    const ext = extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      throw new BadRequestException(
        `Unsupported file extension '${ext}'. Supported: ${[...ALLOWED_EXTENSIONS].join(', ')}`,
      );
    }

    if (!ALLOWED_MIMES.has(file.mimetype)) {
      throw new BadRequestException(`Unsupported MIME type '${file.mimetype}'`);
    }

    this.validateMagicBytes(ext, file.buffer);

    const sanitizedFilename = file.originalname
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 120);

    return {
      originalFilename: file.originalname,
      sanitizedFilename: sanitizedFilename || `document${ext}`,
      extension: ext,
      mimeType: this.resolveCanonicalMime(ext, file.mimetype),
      sizeBytes: file.size,
      buffer: file.buffer,
    };
  }

  private validateMagicBytes(ext: string, buffer: Buffer): void {
    if (ext === '.pdf') {
      const header = buffer.subarray(0, 5).toString('ascii');
      if (header !== '%PDF-') {
        throw new BadRequestException('Invalid PDF file signature');
      }
    } else if (ext === '.docx') {
      if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
        throw new BadRequestException('Invalid DOCX archive signature');
      }
    }
  }

  private resolveCanonicalMime(ext: string, rawMime: string): string {
    if (ext === '.pdf') return 'application/pdf';
    if (ext === '.docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (ext === '.md') return 'text/markdown';
    if (ext === '.csv') return 'text/csv';
    if (ext === '.json') return 'application/json';
    if (ext === '.txt') return 'text/plain';
    return rawMime;
  }
}
