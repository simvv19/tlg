import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import bodyParser from 'body-parser';
import sqlite3 from 'sqlite3';
import { open } from 'sqlite';
import { TelegramClient } from 'telegram';
import { Api } from 'telegram/tl/index.js';
import { StringSession } from 'telegram/sessions/index.js';
import accountsRouter from './accounts.mjs';

const app = express();
app.use(cors());
app.use(bodyParser.json());

// Account-management dashboard (static UI + REST API).
app.use(express.static('public'));
app.use('/api', accountsRouter);

const apiId = Number(process.env.TG_API_ID);
const apiHash = process.env.TG_API_HASH;
const mockMode = process.env.MOCK === '1';

const db = await open({ filename: './sessions.db', driver: sqlite3.Database });
await db.exec(`CREATE TABLE IF NOT EXISTS user_sessions (user_id TEXT PRIMARY KEY, session TEXT NOT NULL)`);

async function makeClient(sessionString = '') {
  const session = new StringSession(sessionString);
  const client = new TelegramClient(session, apiId, apiHash, { connectionRetries: 5 });
  await client.connect();
  return client;
}

// Mock responses
function mockSendCode() { return { phoneCodeHash: 'mock_hash' }; }
function mockSignIn() { return { ok: true }; }
function mockTwoFA() { return { ok: true }; }
function mockMe() { return { id: '123456', username: 'mockuser', firstName: 'Mock' }; }

app.post('/api/telegram/sendCode', async (req, res) => {
  if (mockMode) return res.json(mockSendCode());
  const { userId, phone } = req.body;
  if (!userId || !phone) return res.status(400).json({ error: 'userId et phone requis' });
  try {
    const client = await makeClient('');
    const result = await client.invoke(new Api.auth.SendCode({ phoneNumber: phone, apiId, apiHash, settings: new Api.CodeSettings({}) }));
    res.json({ phoneCodeHash: result.phoneCodeHash });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/telegram/signIn', async (req, res) => {
  if (mockMode) return res.json(mockSignIn());
  const { userId, phone, code, phoneCodeHash } = req.body;
  if (!userId || !phone || !code || !phoneCodeHash) return res.status(400).json({ error: 'Paramètres manquants' });
  try {
    const client = await makeClient('');
    try {
      await client.invoke(new Api.auth.SignIn({ phoneNumber: phone, phoneCodeHash, phoneCode: code }));
      const sessionString = client.session.save();
      await db.run('INSERT OR REPLACE INTO user_sessions(user_id, session) VALUES (?, ?)', userId, sessionString);
      return res.json({ ok: true });
    } catch (err) {
      if (String(err).includes('SESSION_PASSWORD_NEEDED')) return res.status(401).json({ twoFactorRequired: true });
      throw err;
    }
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/telegram/twoFactor', async (req, res) => {
  if (mockMode) return res.json(mockTwoFA());
  const { userId, password } = req.body;
  if (!userId || !password) return res.status(400).json({ error: 'Paramètres manquants' });
  try {
    const row = await db.get('SELECT session FROM user_sessions WHERE user_id = ?', userId);
    const client = await makeClient(row?.session || '');
    await client.checkPassword(password);
    const sessionString = client.session.save();
    await db.run('INSERT OR REPLACE INTO user_sessions(user_id, session) VALUES (?, ?)', userId, sessionString);
    res.json({ ok: true });
  } catch (e) { res.status(401).json({ error: 'Mot de passe 2FA incorrect', details: e.message }); }
});

app.get('/api/telegram/me', async (req, res) => {
  if (mockMode) return res.json(mockMe());
  const { userId } = req.query;
  if (!userId) return res.status(400).json({ error: 'userId requis' });
  try {
    const row = await db.get('SELECT session FROM user_sessions WHERE user_id = ?', userId);
    if (!row) return res.status(401).json({ error: 'Non connecté' });
    const client = await makeClient(row.session);
    const me = await client.getMe();
    res.json({ id: me.id?.toString(), username: me.username, firstName: me.firstName });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/telegram/logout', async (req, res) => {
  const { userId } = req.body;
  if (!userId) return res.status(400).json({ error: 'userId requis' });
  await db.run('DELETE FROM user_sessions WHERE user_id = ?', userId);
  res.json({ ok: true });
});

const port = process.env.PORT || 3001;
app.listen(port, () => console.log(`API Telegram auth on :${port}`));
