// Local development database: embedded PostgreSQL (PGlite) with pgvector,
// exposed over the Postgres wire protocol so Prisma can connect to it.
// Use this only when you do not have a Supabase project yet.
//   npm run db:local     (keep running in a separate terminal)
// DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:54329/postgres?sslmode=disable&connection_limit=5&pgbouncer=true"
import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import path from 'node:path';
import fs from 'node:fs';

const dataDir = path.resolve(process.env.PGLITE_DIR || '.pglite');
fs.mkdirSync(dataDir, { recursive: true });
const port = Number(process.env.PGLITE_PORT || 54329);

const db = await PGlite.create({ dataDir, extensions: { vector } });
await db.exec('CREATE EXTENSION IF NOT EXISTS vector;');

const server = new PGLiteSocketServer({ db, port, host: '127.0.0.1', maxConnections: Number(process.env.PGLITE_MAX_CONNECTIONS || 20) });
await server.start();
console.log(`[local-db] PGlite (pgvector) listening on 127.0.0.1:${port}, data in ${dataDir}`);

async function shutdown() {
  await server.stop();
  await db.close();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
