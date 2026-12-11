import mammoth from 'mammoth';
import { BaseDocumentExtractor, type ExtractedDocument } from './base-document.extractor.js';

export class DocxDocumentExtractor extends BaseDocumentExtractor {
  readonly supportedMimeTypes = [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ];

  protected async doExtract(buffer: Buffer): Promise<ExtractedDocument> {
    const result = await mammoth.extractRawText({ buffer });
    return {
      text: result.value,
      metadata: {
        extractor: 'mammoth',
        warnings: result.messages.length,
      },
    };
  }
}
