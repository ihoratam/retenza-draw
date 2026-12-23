// Storage for quizzes, results, settings and uploaded media.
// With DATABASE_URL set (Postgres) everything lives in the database and survives redeploys and restarts.
// Without it, files in DATA_DIR are used (fine on a computer, but temporary on free hosting).
const fs = require('fs');
const path = require('path');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const MEDIA_DIR = path.join(DATA_DIR, 'media');
let pool = null;

const usingDb = () => !!pool;

async function init() {
  const raw = process.env.DATABASE_URL;
  if (raw) {
    const { Pool } = require('pg');
    const u = new URL(raw);
    const wantsSsl = u.searchParams.has('sslmode') && u.searchParams.get('sslmode') !== 'disable';
    const local = /^(localhost|127\.0\.0\.1|::1)$/.test(u.hostname);
    u.searchParams.delete('sslmode'); // we set ssl ourselves below
    pool = new Pool({ connectionString: u.toString(), ssl: wantsSsl || !local ? { rejectUnauthorized: false } : false, max: 4 });
    await pool.query('create table if not exists kv (key text primary key, value jsonb not null)');
    await pool.query('create table if not exists media (name text primary key, mime text not null, data bytea not null, created timestamptz not null default now())');
    console.log('[store] using the database');
  } else {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
    console.log('[store] using files in ' + DATA_DIR + ' (temporary on free hosting - set DATABASE_URL for permanent storage)');
  }
}

async function get(key) {
  if (pool) { const r = await pool.query('select value from kv where key = $1', [key]); return r.rows[0] ? r.rows[0].value : null; }
  try { return JSON.parse(fs.readFileSync(path.join(DATA_DIR, key + '.json'), 'utf8')); } catch { return null; }
}

// json: an already serialised JSON string (a snapshot, so later changes in memory cannot sneak in half-way)
async function set(key, json) {
  if (pool) { await pool.query('insert into kv (key, value) values ($1, $2::jsonb) on conflict (key) do update set value = excluded.value', [key, json]); return; }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const f = path.join(DATA_DIR, key + '.json');
  fs.writeFileSync(f + '.tmp', json); fs.renameSync(f + '.tmp', f);
}

async function putMedia(name, mime, buf) {
  if (pool) { await pool.query('insert into media (name, mime, data) values ($1, $2, $3) on conflict (name) do update set mime = excluded.mime, data = excluded.data', [name, mime, buf]); return; }
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  fs.writeFileSync(path.join(MEDIA_DIR, name), buf);
}

async function getMedia(name) {
  if (!pool) return null; // in file mode express.static serves MEDIA_DIR
  const r = await pool.query('select mime, data from media where name = $1', [name]);
  return r.rows[0] || null;
}

// the names of stored files that start with a prefix, and removing files no longer used
async function listMedia(prefix) {
  if (pool) return (await pool.query('select name from media where name like $1', [prefix.replace(/[%_\\]/g, '\\$&') + '%'])).rows.map(r => r.name);
  try { return fs.readdirSync(MEDIA_DIR).filter(n => n.startsWith(prefix)); } catch (e) { return []; }
}
async function delMedia(names) {
  if (!names.length) return;
  if (pool) { await pool.query('delete from media where name = any($1)', [names]); return; }
  for (const n of names) try { fs.unlinkSync(path.join(MEDIA_DIR, n)); } catch (e) {}
}

module.exports = { init, get, set, putMedia, getMedia, listMedia, delMedia, usingDb, MEDIA_DIR, DATA_DIR };
