import { extractText } from 'unpdf';
import { BaseDocumentExtractor, type ExtractedDocument } from './base-document.extractor.js';

export class PdfDocumentExtractor extends BaseDocumentExtractor {
  readonly supportedMimeTypes = ['application/pdf'];

  protected async doExtract(buffer: Buffer): Promise<ExtractedDocument> {
    const result = await extractText(new Uint8Array(buffer), { mergePages: true });
    return {
      text: Array.isArray(result.text) ? result.text.join('\n') : result.text,
      pageCount: result.totalPages,
      metadata: { extractor: 'unpdf', totalPages: result.totalPages },
    };
  }
}
