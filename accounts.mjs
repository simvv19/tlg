import express from 'express';
import sqlite3 from 'sqlite3';
import { open } from 'sqlite';

// Lifecycle pipeline for a social account, in order.
export const STATUSES = [
  'new',          // row created, email + proxy assigned, nothing done yet
  'created',      // account created on Dolphin (VA done)
  'to_migrate',   // ready to be pushed onto a GeeLark cloud phone
  'migrated',     // GeeLark profile created + logged in
  'warming',      // warmup in progress
  'active',       // ready to operate / post
  'banned',       // dead account
];

const db = await open({ filename: './accounts.db', driver: sqlite3.Database });
await db.exec(`
  CREATE TABLE IF NOT EXISTS accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    platform TEXT NOT NULL DEFAULT 'instagram',
    email TEXT,
    password TEXT,
    username TEXT,
    proxy_session TEXT,
    birthdate TEXT,
    full_name TEXT,
    dolphin_profile_id TEXT,
    geelark_profile_id TEXT,
    status TEXT NOT NULL DEFAULT 'new',
    warmup_day INTEGER NOT NULL DEFAULT 0,
    assigned_to TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )
`);

const router = express.Router();

// Optional shared-token auth. Set DASHBOARD_TOKEN in the environment to require it.
router.use((req, res, next) => {
  const required = process.env.DASHBOARD_TOKEN;
  if (!required) return next();
  const provided = req.get('x-access-token') || req.query.token;
  if (provided === required) return next();
  return res.status(401).json({ error: 'Unauthorized' });
});

const EDITABLE = [
  'platform', 'email', 'password', 'username', 'proxy_session', 'birthdate',
  'full_name', 'dolphin_profile_id', 'geelark_profile_id', 'status',
  'warmup_day', 'assigned_to', 'notes',
];

function clean(body) {
  const out = {};
  for (const key of EDITABLE) {
    if (body[key] !== undefined) out[key] = body[key];
  }
  return out;
}

// List accounts, with optional ?status= and ?platform= filters.
router.get('/accounts', async (req, res) => {
  const { status, platform } = req.query;
  const where = [];
  const params = [];
  if (status) { where.push('status = ?'); params.push(status); }
  if (platform) { where.push('platform = ?'); params.push(platform); }
  const sql = `SELECT * FROM accounts ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC`;
  res.json(await db.all(sql, params));
});

router.get('/accounts/:id', async (req, res) => {
  const row = await db.get('SELECT * FROM accounts WHERE id = ?', req.params.id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  res.json(row);
});

router.post('/accounts', async (req, res) => {
  const data = clean(req.body);
  const cols = Object.keys(data);
  if (!cols.length) return res.status(400).json({ error: 'No fields provided' });
  const placeholders = cols.map(() => '?').join(', ');
  const r = await db.run(
    `INSERT INTO accounts (${cols.join(', ')}) VALUES (${placeholders})`,
    cols.map((c) => data[c])
  );
  res.status(201).json(await db.get('SELECT * FROM accounts WHERE id = ?', r.lastID));
});

// Bulk insert: body = { accounts: [ {...}, {...} ] }
router.post('/accounts/bulk', async (req, res) => {
  const list = Array.isArray(req.body.accounts) ? req.body.accounts : [];
  if (!list.length) return res.status(400).json({ error: 'accounts array required' });
  const created = [];
  for (const item of list) {
    const data = clean(item);
    const cols = Object.keys(data);
    if (!cols.length) continue;
    const placeholders = cols.map(() => '?').join(', ');
    const r = await db.run(
      `INSERT INTO accounts (${cols.join(', ')}) VALUES (${placeholders})`,
      cols.map((c) => data[c])
    );
    created.push(r.lastID);
  }
  res.status(201).json({ inserted: created.length, ids: created });
});

router.patch('/accounts/:id', async (req, res) => {
  const data = clean(req.body);
  const cols = Object.keys(data);
  if (!cols.length) return res.status(400).json({ error: 'No fields to update' });
  const setClause = cols.map((c) => `${c} = ?`).join(', ');
  await db.run(
    `UPDATE accounts SET ${setClause}, updated_at = datetime('now') WHERE id = ?`,
    [...cols.map((c) => data[c]), req.params.id]
  );
  const row = await db.get('SELECT * FROM accounts WHERE id = ?', req.params.id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  res.json(row);
});

router.delete('/accounts/:id', async (req, res) => {
  await db.run('DELETE FROM accounts WHERE id = ?', req.params.id);
  res.json({ ok: true });
});

// Counts per status and per platform, for the dashboard header.
router.get('/stats', async (_req, res) => {
  const byStatus = await db.all('SELECT status, COUNT(*) AS n FROM accounts GROUP BY status');
  const byPlatform = await db.all('SELECT platform, COUNT(*) AS n FROM accounts GROUP BY platform');
  res.json({ byStatus, byPlatform, statuses: STATUSES });
});

export default router;
