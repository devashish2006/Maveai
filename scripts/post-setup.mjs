// Runs after `prisma db push`: creates search indexes Prisma cannot express.
// Safe to run repeatedly.
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const statements = [
  `CREATE EXTENSION IF NOT EXISTS vector`,
  // Full-text search indexes (keyword retrieval / fallback when embeddings are off)
  `CREATE INDEX IF NOT EXISTS document_chunk_fts_idx ON "DocumentChunk" USING GIN (to_tsvector('english', content))`,
  `CREATE INDEX IF NOT EXISTS technical_object_fts_idx ON "TechnicalObject" USING GIN (to_tsvector('english', name || ' ' || coalesce(description, '')))`,
];

// Approximate-nearest-neighbour index needs a fixed dimension.
const dims = Number(process.env.EMBEDDING_DIMENSIONS || 0);
if (process.env.EMBEDDING_PROVIDER && process.env.EMBEDDING_PROVIDER !== 'none' && dims > 0) {
  statements.push(
    `CREATE INDEX IF NOT EXISTS document_chunk_embedding_idx ON "DocumentChunk" USING hnsw ((embedding::vector(${dims})) vector_cosine_ops)`
  );
}

// Supabase exposes the public schema through its Data API (PostgREST) to anyone
// holding the publishable/anon key. The app only uses Prisma as the table owner,
// which bypasses RLS, so enabling RLS with no policies closes that API path.
const tables = await prisma.$queryRawUnsafe(`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`);
for (const { tablename } of tables) statements.push(`ALTER TABLE "public"."${tablename.replace(/"/g, '""')}" ENABLE ROW LEVEL SECURITY`);

for (const sql of statements) {
  try {
    await prisma.$executeRawUnsafe(sql);
    console.log('ok  ', sql.slice(0, 90));
  } catch (err) {
    console.warn('skip', sql.slice(0, 90), '-', err.message.split('\n').pop());
  }
}
await prisma.$disconnect();
