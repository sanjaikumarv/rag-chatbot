import { Global, Module } from '@nestjs/common';
import { DatabaseService } from './database.service.js';
import { MigrationRunner } from './migration.runner.js';

@Global()
@Module({
  providers: [DatabaseService, MigrationRunner],
  exports: [DatabaseService, MigrationRunner],
})
export class DatabaseModule {}
