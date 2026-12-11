import { Pool } from 'pg';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

if (typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile();
  } catch {
    // .env file optional
  }
}

async function run(): Promise<void> {
  const databaseUrl =
    process.env.DATABASE_URL ?? 'postgresql://rag_user:rag_password@localhost:5432/rag_chatbot';
  const pool = new Pool({ connectionString: databaseUrl });
  try {
    const migrationsDir = join(import.meta.dirname, 'migrations');
    const files = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
    await pool.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    const existing = await pool.query<{ version: string }>('SELECT version FROM schema_migrations');
    const applied = new Set(existing.rows.map((r) => r.version));

    for (const file of files) {
      if (applied.has(file)) continue;
      const sql = await readFile(join(migrationsDir, file), 'utf8');
      await pool.query('BEGIN');
      await pool.query(sql);
      await pool.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
      await pool.query('COMMIT');
      console.log(`Applied ${file}`);
    }
  } finally {
    await pool.end();
  }
}

await run();
