import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { StructuredLogger } from '../../common/logger/structured-logger.service.js';
import { DatabaseService } from './database.service.js';

@Injectable()
export class MigrationRunner implements OnModuleInit {
  constructor(
    private readonly db: DatabaseService,
    private readonly logger: StructuredLogger,
  ) {}

  async onModuleInit(): Promise<void> {
    if (process.env.NODE_ENV === 'test' || process.env.AUTO_MIGRATE === 'false') {
      return;
    }
    await this.runPendingMigrations().catch((error) => {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Auto-migration skipped (DB unavailable?): ${msg}`, 'Migrations');
    });
  }

  async runPendingMigrations(): Promise<string[]> {
    const migrationsDir = join(import.meta.dirname, 'migrations');
    const files = (await readdir(migrationsDir))
      .filter((f) => f.endsWith('.sql'))
      .sort();

    await this.db.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const appliedRows = await this.db.query<{ version: string }>(
      'SELECT version FROM schema_migrations',
    );
    const applied = new Set(appliedRows.rows.map((r) => r.version));
    const newlyApplied: string[] = [];

    for (const file of files) {
      if (applied.has(file)) {
        continue;
      }
      const sql = await readFile(join(migrationsDir, file), 'utf8');
      await this.db.withTransaction(async (client) => {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
      });
      newlyApplied.push(file);
      this.logger.log(`Applied database migration ${file}`, 'Migrations');
    }

    return newlyApplied;
  }
}
