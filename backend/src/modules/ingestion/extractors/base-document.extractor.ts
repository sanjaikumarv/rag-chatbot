export interface ExtractedDocument {
  text: string;
  pageCount?: number;
  metadata: Record<string, unknown>;
}

export abstract class BaseDocumentExtractor {
  abstract readonly supportedMimeTypes: string[];

  async extract(buffer: Buffer, filename: string): Promise<ExtractedDocument> {
    if (!buffer || buffer.byteLength === 0) {
      throw new Error(`Cannot extract empty file '${filename}'`);
    }
    const raw = await this.doExtract(buffer, filename);
    return {
      text: raw.text.replace(/\r\n/g, '\n'),
      pageCount: raw.pageCount,
      metadata: { ...raw.metadata, filename },
    };
  }

  protected abstract doExtract(buffer: Buffer, filename: string): Promise<ExtractedDocument>;
}
