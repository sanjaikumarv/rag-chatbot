import { Global, Module } from '@nestjs/common';
import { StructuredLogger } from './logger/structured-logger.service.js';

@Global()
@Module({
  providers: [StructuredLogger],
  exports: [StructuredLogger],
})
export class CommonModule {}
