import { BaseDocumentExtractor, type ExtractedDocument } from './base-document.extractor.js';

export class TextDocumentExtractor extends BaseDocumentExtractor {
  readonly supportedMimeTypes = [
    'text/plain',
    'text/markdown',
    'text/csv',
    'application/json',
  ];

  protected async doExtract(buffer: Buffer): Promise<ExtractedDocument> {
    return {
      text: buffer.toString('utf8'),
      metadata: { extractor: 'utf8-text' },
    };
  }
}
