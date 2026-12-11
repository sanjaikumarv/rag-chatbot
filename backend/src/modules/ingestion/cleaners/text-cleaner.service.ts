import { Injectable } from '@nestjs/common';

@Injectable()
export class TextCleanerService {
  clean(rawText: string): string {
    const withoutControls = Array.from(rawText)
      .filter((ch) => {
        const code = ch.charCodeAt(0);
        return code === 9 || code === 10 || code === 13 || (code >= 32 && code !== 127);
      })
      .join('');

    return withoutControls
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  }
}
