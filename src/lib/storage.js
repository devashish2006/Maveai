import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

// File storage abstraction. Original files are kept here — never in database rows.
//   STORAGE_PROVIDER=supabase  → Supabase Storage (private bucket, service-role key, server-side only)
//   STORAGE_PROVIDER=local     → ./storage on disk (development only)

let supabaseClient;
let bucketReady = false;

function bucketName() {
  return process.env.SUPABASE_STORAGE_BUCKET || 'knowledge';
}

function supabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase Storage is not configured: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
  supabaseClient ||= createClient(url, key, { auth: { persistSession: false } });
  return supabaseClient;
}

async function ensureBucket() {
  if (bucketReady) return;
  const client = supabase();
  const { data } = await client.storage.getBucket(bucketName());
  if (!data) {
    const { error } = await client.storage.createBucket(bucketName(), { public: false });
    if (error && !/exists/i.test(error.message)) throw new Error(`Could not create storage bucket: ${error.message}`);
  }
  bucketReady = true;
}

const supabaseProvider = {
  id: 'supabase',
  bucket: bucketName,
  async upload(storagePath, buffer, contentType) {
    await ensureBucket();
    const { error } = await supabase().storage.from(bucketName()).upload(storagePath, buffer, {
      contentType: contentType || 'application/octet-stream',
      upsert: true,
    });
    if (error) throw new Error(`Storage upload failed: ${error.message}`);
  },
  async download(storagePath) {
    const { data, error } = await supabase().storage.from(bucketName()).download(storagePath);
    if (error) throw new Error(`Storage download failed: ${error.message}`);
    return Buffer.from(await data.arrayBuffer());
  },
  async remove(paths) {
    if (!paths.length) return;
    const { error } = await supabase().storage.from(bucketName()).remove(paths);
    if (error) console.warn('[storage] remove failed', error.message);
  },
};

const localRoot = () => path.resolve(process.cwd(), 'storage', bucketName());
function localPath(storagePath) {
  const full = path.resolve(localRoot(), storagePath);
  if (!full.startsWith(localRoot())) throw new Error('Invalid storage path');
  return full;
}

const localProvider = {
  id: 'local',
  bucket: bucketName,
  async upload(storagePath, buffer) {
    const full = localPath(storagePath);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, buffer);
  },
  async download(storagePath) {
    return fs.readFile(localPath(storagePath));
  },
  async remove(paths) {
    for (const p of paths) await fs.rm(localPath(p), { force: true });
  },
};

export function getStorage() {
  const id = (process.env.STORAGE_PROVIDER || 'supabase').toLowerCase();
  if (id === 'local') return localProvider;
  if (id === 'supabase') return supabaseProvider;
  throw new Error(`Unknown STORAGE_PROVIDER "${id}"`);
}

export function storageStatus() {
  const id = (process.env.STORAGE_PROVIDER || 'supabase').toLowerCase();
  const configured = id === 'local' || (!!process.env.SUPABASE_URL && !!process.env.SUPABASE_SERVICE_ROLE_KEY);
  return { provider: id, bucket: bucketName(), configured };
}

export function safeFileName(name) {
  return name.replace(/[^\w.\-]+/g, '_').replace(/_+/g, '_').slice(-180) || 'file';
}
