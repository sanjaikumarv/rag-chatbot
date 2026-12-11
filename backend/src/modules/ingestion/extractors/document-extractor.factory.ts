import { Injectable } from '@nestjs/common';
import { extname } from 'node:path';
import { AppException } from '../../../common/exceptions/app.exception.js';
import type { BaseDocumentExtractor } from './base-document.extractor.js';
import { DocxDocumentExtractor } from './docx-document.extractor.js';
import { PdfDocumentExtractor } from './pdf-document.extractor.js';
import { TextDocumentExtractor } from './text-document.extractor.js';

@Injectable()
export class DocumentExtractorFactory {
  private readonly pdfExtractor = new PdfDocumentExtractor();
  private readonly docxExtractor = new DocxDocumentExtractor();
  private readonly textExtractor = new TextDocumentExtractor();

  create(mimeType: string, filename: string): BaseDocumentExtractor {
    const ext = extname(filename).toLowerCase();
    if (mimeType === 'application/pdf' || ext === '.pdf') {
      return this.pdfExtractor;
    }
    if (
      mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      ext === '.docx'
    ) {
      return this.docxExtractor;
    }
    if (
      this.textExtractor.supportedMimeTypes.includes(mimeType) ||
      ['.txt', '.md', '.csv', '.json'].includes(ext)
    ) {
      return this.textExtractor;
    }

    throw new AppException('UNSUPPORTED_FORMAT', `No extractor registered for ${mimeType}`);
  }
}
