import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { randomBytes, randomInt, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import * as M from './money.js';
import * as C from './cert.js';
import { features, parseTags } from './features.js';
import { mailer } from './mail.js';
import { hosted } from './hosted.js';

const hashPw = promisify(scrypt);
const DIR = import.meta.dirname;
const DATA = process.env.DATA_DIR || path.join(DIR, 'data');
const SECURE = process.env.SECURE_COOKIE === '1';
mkdirSync(DATA, { recursive: true });
const db = new DatabaseSync(path.join(DATA, 'masareefy.db'));
db.exec(`
PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, username TEXT UNIQUE NOT NULL, salt BLOB NOT NULL, hash BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS accounts(id INTEGER PRIMARY KEY, user INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, name TEXT NOT NULL, type TEXT NOT NULL, opening INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS txs(id INTEGER PRIMARY KEY, user INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, type TEXT NOT NULL, amount INTEGER NOT NULL, fee INTEGER NOT NULL DEFAULT 0,
  account INTEGER NOT NULL REFERENCES accounts, to_account INTEGER REFERENCES accounts, category TEXT NOT NULL DEFAULT 'other', note TEXT NOT NULL DEFAULT '', date TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS items(id INTEGER PRIMARY KEY, user INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, kind TEXT NOT NULL, data TEXT NOT NULL);
`);
if (!db.prepare('PRAGMA table_info(accounts)').all().some(c => c.name === 'bank')) db.exec("ALTER TABLE accounts ADD COLUMN bank TEXT NOT NULL DEFAULT ''");
if (!db.prepare('PRAGMA table_info(accounts)').all().some(c => c.name === 'meta')) db.exec("ALTER TABLE accounts ADD COLUMN meta TEXT NOT NULL DEFAULT ''");
if (!db.prepare('PRAGMA table_info(users)').all().some(c => c.name === 'settings')) db.exec("ALTER TABLE users ADD COLUMN settings TEXT NOT NULL DEFAULT ''");
const addColumn = (table, name, def) => { if (!db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${def}`); };
addColumn('users', 'cats', "TEXT NOT NULL DEFAULT ''");
addColumn('users', 'verified', 'INTEGER NOT NULL DEFAULT 1');
addColumn('accounts', 'archived', 'INTEGER NOT NULL DEFAULT 0');
addColumn('txs', 'tags', "TEXT NOT NULL DEFAULT ''");
addColumn('txs', 'trip', 'INTEGER');
addColumn('txs', 'plan', 'TEXT');
addColumn('txs', 'cid', 'TEXT');
addColumn('accounts', 'fees', "TEXT NOT NULL DEFAULT ''"); // wallet transfer / cash-out fees
addColumn('txs', 'memo', "TEXT NOT NULL DEFAULT ''");
addColumn('txs', 'ref', "TEXT NOT NULL DEFAULT ''"); // what created it, so deleting it can undo that
db.exec('CREATE TABLE IF NOT EXISTS codes(user INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, purpose TEXT NOT NULL, hash TEXT NOT NULL, expires INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(user, purpose))');
const q = (sql, ...a) => db.prepare(sql).all(...a);
const one = (sql, ...a) => db.prepare(sql).get(...a);
const run = (sql, ...a) => db.prepare(sql).run(...a);
const atomic = fn => { db.exec('BEGIN'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };

class HttpError extends Error { constructor(status, code) { super(code); this.status = status; } }
const bad = (code = 'invalid', status = 400) => { throw new HttpError(status, code); };
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
const str = (v, max = 100, required = true) => { const s = String(v ?? '').trim(); if ((required && !s) || s.length > max) bad(); return s; };
const money = (v, { zero = false, negative = false } = {}) => {
  const n = M.toPiasters(v);
  if (n === null || (!negative && n < 0) || (!zero && n === 0)) bad('amount');
  return n;
};
const date = (v, required = true) => {
  if (!v && !required) return '';
  const s = v || today();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s)) || new Date(s).toISOString().slice(0, 10) !== s) bad('date');
  return s;
};

// ---- ownership-checked access ----
const account = (u, id) => one('SELECT * FROM accounts WHERE id=? AND user=? AND archived=0', Number(id), u) || bad('account');
const items = (u, kind) => q(`SELECT * FROM items WHERE user=?${kind ? ' AND kind=?' : ''}`, ...(kind ? [u, kind] : [u])).map(r => ({ ...JSON.parse(r.data), id: r.id, kind: r.kind }));
const item = (u, id, kind) => { const r = one('SELECT * FROM items WHERE id=? AND user=? AND kind=?', Number(id), u, kind) || bad('not_found', 404); return { ...JSON.parse(r.data), id: r.id }; };
const saveItem = (u, kind, { id, kind: _, ...data }) => id
  ? run('UPDATE items SET data=? WHERE id=? AND user=?', JSON.stringify(data), id, u)
  : run('INSERT INTO items(user,kind,data) VALUES(?,?,?)', u, kind, JSON.stringify(data));
const addTx = (u, t) => run('INSERT INTO txs(user,type,amount,fee,account,to_account,category,note,date,tags,trip,plan,cid,ref,memo) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
  u, t.type, t.amount, t.fee || 0, t.account, t.to_account ?? null, t.category || 'other', t.note || '', t.date || today(), t.tags || '', t.trip ?? null, t.plan ?? null, t.cid ?? null, t.ref ? JSON.stringify(t.ref) : '', t.memo || '');

const state = u => {
  const accounts = q('SELECT id,name,type,opening,bank,meta,archived,fees FROM accounts WHERE user=? ORDER BY id', u);
  const txs = q("SELECT id,type,amount,fee,account,to_account,category,note,date,tags,trip,plan,memo,ref<>'' AS linked FROM txs WHERE user=? ORDER BY date DESC,id DESC", u);
  const all = items(u);
  for (const a of accounts) {
    const meta = a.meta ? JSON.parse(a.meta) : null;
    a.fees = a.fees ? JSON.parse(a.fees) : null;
    a.meta = meta && { ...meta, nextPayment: C.nextDayOfMonth(meta.dueDay, today()), cert: meta.cert && { ...meta.cert, ...C.certInfo(meta.cert, today()) } };
  }
  return F.decorate({ ...M.summary({ accounts, txs, items: all, today: today() }), txs, items: all, today: today(), fee: feeRule(u) }, u);
};

// a typed fee wins; otherwise a wallet charges what was entered for it, and a bank transfer pays the InstaPay tariff
function walletFee(spec, amount) {
  const v = String(spec ?? '');
  return v.endsWith('%') ? Math.round(amount * Number(v.slice(0, -1)) / 100) : Number(v) || 0;
}
function feeFor(u, from, to, amount, b) {
  const typed = String(b.fee ?? '').replace(/EGP|ج\.م/gi, '').trim();
  if (typed) return money(typed, { zero: true });
  if (from.type === 'wallet') {
    if (!from.fees) return 0;
    const f = JSON.parse(from.fees);
    return walletFee(to?.type === 'cash' ? f.cash : to?.type === 'wallet' && to.bank === from.bank ? f.send : f.other ?? f.send, amount);
  }
  // paying a card and taking out cash carry no InstaPay fee
  return from.type === 'bank' && to && !['cash', 'credit'].includes(to.type) ? M.transferFee(amount, feeRule(u)) : 0;
}

// ---- undoing what a transaction did ----
const linkedTxs = (u, k, id) => q("SELECT * FROM txs WHERE user=? AND ref<>''", u).filter(t => { const r = JSON.parse(t.ref); return r.k === k && r.id === id; });
const REF_KIND = { splitNew: 'split', split: 'split', amanaNew: 'amana', amana: 'amana', reserve: 'reserve', bill: 'bill', debt: 'debt', gpay: 'gameya', greceive: 'gameya', fee: 'accfee' };
function removeTx(u, tx) {
  const ref = tx.ref ? JSON.parse(tx.ref) : null;
  const drop = () => run('DELETE FROM txs WHERE id=?', tx.id);
  // balance corrections belong to nothing else, so they can be removed like any entry
  if (!ref) { if (tx.type === 'move' && tx.category !== 'adjust') bad('linked'); return drop(); }
  if (ref.k === 'gone') return drop();
  if (ref.k === 'interest') {
    const a = one('SELECT meta FROM accounts WHERE id=? AND user=?', ref.id, u), meta = a?.meta && JSON.parse(a.meta);
    if (meta?.cert?.received === ref.date) { meta.cert.received = ref.was; run('UPDATE accounts SET meta=? WHERE id=?', JSON.stringify(meta), ref.id); }
    return drop();
  }
  const row = one('SELECT * FROM items WHERE id=? AND user=? AND kind=?', ref.id, u, REF_KIND[ref.k] || '');
  if (!row) return drop();
  const it = { ...JSON.parse(row.data), id: row.id }, amount = Math.abs(tx.amount);
  const remove = () => run('DELETE FROM items WHERE id=?', it.id);
  if (ref.k === 'splitNew') { // the split itself was a mistake: only while nobody has paid
    if (it.people.some(p => p.status === 'received')) bad('linked_used');
    for (const t of linkedTxs(u, 'splitNew', it.id)) run('DELETE FROM txs WHERE id=?', t.id);
    return remove();
  }
  if (ref.k === 'amanaNew') {
    if (it.remaining < amount) bad('linked_used');
    it.remaining -= amount;
    drop();
    return it.remaining ? saveItem(u, row.kind, it) : remove();
  }
  if (ref.k === 'reserve') it.remaining += amount;
  if (ref.k === 'bill' && it.due === ref.next) it.due = ref.was;
  if (ref.k === 'debt') it.paid = Math.max(0, it.paid - amount);
  if (ref.k === 'amana') it.remaining += amount;
  if (ref.k === 'gpay') it.paid = Math.max(0, it.paid - 1);
  if (ref.k === 'greceive') it.received = false;
  if (ref.k === 'split' && it.people[ref.i]) { it.people[ref.i].status = 'pending'; it.log.push(`${today()} ${it.people[ref.i].name}: confirmation undone`); }
  if (ref.k === 'fee' && it.n === ref.n + 1) it.n = ref.n;
  saveItem(u, row.kind, it);
  drop();
}

function txFromBody(u, b) {
  if (!['expense', 'income', 'transfer'].includes(b.type)) bad();
  const t = { type: b.type, amount: money(b.amount), account: account(u, b.account).id, category: str(b.category || 'other', 40), note: str(b.note, 200, false), memo: str(b.memo, 200, false), date: date(b.date), tags: parseTags(b.tags), trip: b.trip ? item(u, b.trip, 'trip').id : null };
  if (t.type === 'transfer') {
    const from = account(u, b.account), to = account(u, b.to_account);
    t.to_account = to.id;
    if (t.to_account === t.account) bad('same_account');
    t.fee = feeFor(u, from, to, t.amount, b);
    t.category = 'transfer';
  }
  return t;
}

// ---- credit card details ----
function cardMeta(b) {
  const dueDay = Number(b.dueDay);
  if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) bad('due_day');
  const meta = { limit: money(b.limit), dueDay };
  if (!['yes', 'no'].includes(b.linked)) bad();
  if (b.linked === 'yes') {
    const c = { amount: money(b.certAmount), rate: Number(b.certRate), start: date(b.certStart || 'x'), end: date(b.certEnd || 'x'), freq: Number(b.certFreq) };
    if (!(c.rate > 0 && c.rate <= 100) || ![0, 1, 3, 6, 12].includes(c.freq)) bad('cert_rate');
    if (c.end <= c.start || c.end > C.addMonths(c.start, 600)) bad('cert_dates');
    c.first = c.freq ? date(b.certFirst, false) : '';
    if (c.first && (c.first <= c.start || c.first > c.end)) bad('cert_dates');
    c.payout = b.certPayout ? money(b.certPayout) : 0;
    c.since = today(); // earlier payouts are already part of the balances entered now
    meta.cert = c;
  }
  return JSON.stringify(meta);
}
// imported files are untrusted: run them through the same checks
function importMeta(m) {
  if (!m) return '';
  const c = m.cert, egp = v => v / 100;
  return cardMeta({ limit: egp(m.limit), dueDay: m.dueDay, linked: c ? 'yes' : 'no',
    ...(c && { certAmount: egp(c.amount), certRate: c.rate, certStart: c.start, certEnd: c.end, certFreq: c.freq, certFirst: c.first, certPayout: c.payout ? egp(c.payout) : '' }) });
}

const feeSpec = v => {
  const t = M.latin(v).trim();
  if (!t) return 0;
  if (t.endsWith('%')) { const n = Number(t.slice(0, -1)); if (!(n >= 0 && n <= 100)) bad('amount'); return n + '%'; }
  return money(t, { zero: true });
};
const walletFees = b => {
  const send = feeSpec(b.sendFee), cash = feeSpec(b.cashFee), other = feeSpec(b.otherFee ?? b.sendFee);
  return send || cash || other ? JSON.stringify({ send, cash, other }) : '';
};

const settings = u => JSON.parse(one('SELECT settings FROM users WHERE id=?', u)?.settings || '{}');
const saveSettings = (u, patch) => run('UPDATE users SET settings=? WHERE id=?', JSON.stringify({ ...settings(u), ...patch }), u);
const feeRule = u => { const s = settings(u); return { rate: s.rate ?? 0.1, min: s.min ?? 50, max: s.max ?? 2000 }; };

// ---- kinds of planning items ----
const create = {
  reserve: (u, b) => { const amount = money(b.amount); if (amount > state(u).available) bad('not_enough'); saveItem(u, 'reserve', { title: str(b.title), remaining: amount }); },
  goal: (u, b) => saveItem(u, 'goal', { title: str(b.title), target: money(b.target), saved: 0 }),
  bill: (u, b) => { const due = date(b.due); saveItem(u, 'bill', { title: str(b.title), amount: money(b.amount), due, day: Number(due.slice(8)) }); },
  debt: (u, b) => { if (!['owed_to_me', 'i_owe'].includes(b.direction)) bad(); saveItem(u, 'debt', { person: str(b.person), direction: b.direction, amount: money(b.amount), paid: 0, due: date(b.due, false) }); },
  amana: (u, b) => { const amount = money(b.amount), acc = account(u, b.account).id, person = str(b.person);
    const id = Number(saveItem(u, 'amana', { person, remaining: amount }).lastInsertRowid);
    addTx(u, { type: 'move', amount, account: acc, category: 'amana', note: person, ref: { k: 'amanaNew', id } }); },
  split: (u, b) => {
    const total = money(b.total), title = str(b.title), acc = account(u, b.account).id;
    const rows = Array.from({ length: 30 }, (_, n) => ({ name: String(b['name' + n] ?? '').trim(), share: b['share' + n] })).filter(r => r.name);
    const names = rows.length ? rows.map(r => r.name) : String(b.people || '').split(/[,،\n]/).map(s => s.trim()).filter(Boolean);
    if (!names.length || names.length > 30 || names.some(n => n.length > 50)) bad('people');
    const even = Math.floor(total / (names.length + 1));
    const shares = b.equal === 'no' ? rows.map(r => money(r.share)) : names.map(() => even);
    if (shares.length !== names.length || shares.some(v => !v)) bad('amount');
    const lent = shares.reduce((n, v) => n + v, 0);
    if (lent > total) bad('split_over');
    const maxTimes = Math.min(5, Math.max(0, Number(b.maxTimes) || 0));
    const id = Number(saveItem(u, 'split', { title, total, account: acc, maxDate: date(b.maxDate, false), maxTimes, log: [`${today()} created`],
      people: names.map((name, n) => ({ name, share: shares[n], token: randomBytes(18).toString('base64url'), status: 'pending', times: 0, until: '', method: '' })) }).lastInsertRowid);
    const ref = { k: 'splitNew', id };
    // my share is my spending; the rest is money lent, not spending
    if (total > lent) addTx(u, { type: 'expense', amount: total - lent, account: acc, category: F.has(u, b.category) ? b.category : 'other', note: title, ref });
    addTx(u, { type: 'move', amount: -lent, account: acc, category: 'split', note: title, ref });
  }
};

const actions = {
  'bill/edit': (u, x, b) => { const due = date(b.due); Object.assign(x, { title: str(b.title), amount: money(b.amount), due, day: Number(due.slice(8)) }); },
  'goal/edit': (u, g, b) => Object.assign(g, { title: str(b.title), target: money(b.target) }),
  'reserve/add': (u, r, b) => { const a = money(b.amount); if (a > state(u).available) bad('not_enough'); r.remaining += a; },
  'reserve/release': (u, r, b) => { const a = money(b.amount); if (a > r.remaining) bad('amount'); r.remaining -= a; },
  'reserve/spend': (u, r, b) => { const a = money(b.amount); if (a > r.remaining) bad('amount'); r.remaining -= a;
    addTx(u, { type: 'expense', amount: a, account: account(u, b.account).id, category: 'other', note: r.title, ref: { k: 'reserve', id: r.id } }); },
  'goal/save': (u, g, b) => { const a = money(b.amount, { negative: true }); if (a > state(u).available) bad('not_enough'); if (g.saved + a < 0) bad('amount'); g.saved += a; },
  'bill/pay': (u, x, b) => { const was = x.due; x.due = M.addMonth(x.due, x.day);
    addTx(u, { type: 'expense', amount: x.amount, account: account(u, b.account).id, category: 'bills', note: x.title, ref: { k: 'bill', id: x.id, was, next: x.due } }); },
  'debt/pay': (u, d, b) => { const a = money(b.amount); if (a > d.amount - d.paid) bad('amount'); d.paid += a;
    addTx(u, { type: 'move', amount: d.direction === 'owed_to_me' ? a : -a, account: account(u, b.account).id, category: 'debt', note: d.person, ref: { k: 'debt', id: d.id } }); },
  'debt/edit': (u, d, b) => { const amount = money(b.amount); if (amount < d.paid) bad('amount'); Object.assign(d, { person: str(b.person), amount, due: date(b.due, false) }); },
  'amana/return': (u, x, b) => { const a = money(b.amount); if (a > x.remaining) bad('amount'); x.remaining -= a;
    addTx(u, { type: 'move', amount: -a, account: account(u, b.account).id, category: 'amana', note: x.person, ref: { k: 'amana', id: x.id } }); },
  'split/confirm': (u, s, b) => { const p = s.people[Number(b.index)] || bad(); if (p.status === 'received') bad('done'); p.status = 'received';
    s.log.push(`${today()} ${p.name}: received`);
    addTx(u, { type: 'move', amount: p.share, account: b.account ? account(u, b.account).id : s.account, category: 'split', note: `${s.title} - ${p.name}`, ref: { k: 'split', id: s.id, i: Number(b.index) } }); }
};

const newId = () => randomBytes(5).toString('hex');
const F = features({ q, one, run, atomic, item, bad, feeFor, str, money, date, today, state, addTx, account, saveItem, C, M, newId, settings, saveSettings });
Object.assign(create, F.create);
Object.assign(actions, F.actions);

const extraRoutes = hosted({ q, one, run, atomic, bad, state, settings, token: () => randomBytes(18).toString('base64url') });

// ---- auth ----
const attempts = new Map();
function throttle(key, max = 10) {
  const now = Date.now(), a = attempts.get(key);
  if (!a || a.until < now) { if (attempts.size > 5000) attempts.clear(); attempts.set(key, { n: 1, until: now + 15 * 60e3 }); return; }
  if (++a.n > max) bad('slow_down', 429);
}
const sha = s => createHash('sha256').update(s).digest('hex');
const cookie = (res, value, age) => res.setHeader('Set-Cookie', `sid=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${age}${SECURE ? '; Secure' : ''}`);
function startSession(res, user) {
  const token = randomBytes(32).toString('base64url');
  run('DELETE FROM sessions WHERE expires<?', Date.now());
  run('INSERT INTO sessions VALUES(?,?,?)', sha(token), user, Date.now() + 30 * 864e5);
  cookie(res, token, 30 * 86400);
}
function sendCode(user, email, purpose) {
  const code = String(randomInt(0, 1e6)).padStart(6, '0');
  run('INSERT OR REPLACE INTO codes(user,purpose,hash,expires,tries) VALUES(?,?,?,?,0)', user, purpose, sha(code), Date.now() + 10 * 60e3);
  const subject = purpose === 'reset' ? 'إعادة تعيين كلمة السر · Password reset' : 'تأكيد الحساب · Verify your account';
  mailer.send(email, subject, `Masareefy code: ${code}\nValid for 10 minutes.\nالكود صالح لمدة 10 دقايق.`).catch(e => console.error('mail failed:', e.message));
}
function useCode(user, purpose, code) {
  const row = user && one('SELECT * FROM codes WHERE user=? AND purpose=?', user, purpose);
  if (!row || row.expires < Date.now() || row.tries >= 5) bad('bad_code');
  run('UPDATE codes SET tries=tries+1 WHERE user=? AND purpose=?', user, purpose);
  if (sha(String(code ?? '').trim()) !== row.hash) bad('bad_code');
  run('DELETE FROM codes WHERE user=? AND purpose=?', user, purpose);
}
const session = req => {
  const token = /(?:^|;\s*)sid=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
  const row = token && one('SELECT user FROM sessions WHERE token=? AND expires>?', sha(token), Date.now());
  return row ? { user: row.user, hash: sha(token) } : null;
};

const csvCell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; return `"${s.replaceAll('"', '""')}"`; };
function csvRows(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(Boolean));
}

// ---- public split payment page API ----
const findShare = token => {
  for (const r of q("SELECT * FROM items WHERE kind='split'")) {
    const s = { ...JSON.parse(r.data), id: r.id }, p = s.people.find(x => x.token === token);
    if (p) return { s, p, user: r.user };
  }
  bad('not_found', 404);
};
const shareView = ({ s, p, user }) => ({ from: one('SELECT username FROM users WHERE id=?', user).username, title: s.title, name: p.name, share: p.share, status: p.status, until: p.until, maxDate: s.maxDate, left: s.maxTimes - p.times });

async function api(req, res, url, body) {
  const route = `${req.method} ${url.pathname.slice(4)}`;
  const ip = req.socket.remoteAddress;

  let m = url.pathname.match(/^\/api\/pay\/([\w-]{20,40})$/);
  if (m) {
    throttle('pay:' + ip, 100);
    const f = findShare(m[1]);
    if (req.method === 'POST') {
      if (f.p.status === 'received') bad('done');
      if (body.action === 'paid') { f.p.status = 'claimed'; f.p.method = str(body.method, 30); f.s.log.push(`${today()} ${f.p.name}: says paid`); }
      else if (body.action === 'postpone') {
        const until = date(body.until);
        if (f.p.times >= f.s.maxTimes || !f.s.maxDate || until > f.s.maxDate || until < today()) bad('postpone');
        f.p.status = 'postponed'; f.p.until = until; f.p.times++; f.s.log.push(`${today()} ${f.p.name}: postponed to ${until}`);
      } else bad();
      saveItem(f.user, 'split', f.s);
    }
    return shareView(f);
  }

  if (route === 'POST /register') {

    if (process.env.SIGNUP === '0') bad('signup_closed', 403);
    throttle('reg:' + ip);
    const email = str(body.email, 120).toLowerCase(), username = str(body.username, 30).toLowerCase(), pw = String(body.password ?? '');
    if (!/^\S+@\S+\.\S+$/.test(email) || !/^[\p{L}\p{N}_.-]{3,30}$/u.test(username)) bad('invalid');
    if (pw.length < 8 || pw.length > 200) bad('weak_password');
    run('DELETE FROM users WHERE verified=0 AND (email=? OR username=?) AND NOT EXISTS(SELECT 1 FROM codes WHERE codes.user=users.id AND expires>?)', email, username, Date.now());
    if (one('SELECT 1 FROM users WHERE email=? OR username=?', email, username)) bad('taken', 409);
    const salt = randomBytes(16);
    const id = Number(run('INSERT INTO users(email,username,salt,hash,verified) VALUES(?,?,?,?,0)', email, username, salt, await hashPw(pw, salt, 64)).lastInsertRowid);
    run('INSERT INTO accounts(user,name,type,opening) VALUES(?,?,?,0)', id, 'Cash', 'cash');
    sendCode(id, email, 'verify');
    return { verify: email };
  }
  if (route === 'POST /verify') {
    const email = str(body.email, 120).toLowerCase(), row = one('SELECT id FROM users WHERE email=? AND verified=0', email);
    throttle('code:' + ip, 30);
    useCode(row?.id, 'verify', body.code);
    run('UPDATE users SET verified=1 WHERE id=?', row.id);
    startSession(res, row.id);
    return { ok: true };
  }
  if (route === 'POST /resend') {
    const email = str(body.email, 120).toLowerCase(), row = one('SELECT id FROM users WHERE email=? AND verified=0', email);
    throttle('send:' + email, 5);
    if (row) sendCode(row.id, email, 'verify');
    return { ok: true };
  }
  if (route === 'POST /forgot') {
    const email = str(body.email, 120).toLowerCase(), row = one('SELECT id FROM users WHERE email=?', email);
    throttle('send:' + email, 5); throttle('forgot:' + ip, 20);
    if (row) sendCode(row.id, email, 'reset');
    return { ok: true }; // same answer whether or not the address exists
  }
  if (route === 'POST /reset') {
    const email = str(body.email, 120).toLowerCase(), pw = String(body.password ?? ''), row = one('SELECT id FROM users WHERE email=?', email);
    throttle('code:' + ip, 30);
    if (pw.length < 8 || pw.length > 200) bad('weak_password');
    useCode(row?.id, 'reset', body.code);
    const salt = randomBytes(16);
    run('UPDATE users SET salt=?, hash=?, verified=1 WHERE id=?', salt, await hashPw(pw, salt, 64), row.id);
    run('DELETE FROM sessions WHERE user=?', row.id);
    startSession(res, row.id);
    return { ok: true };
  }
  if (route === 'POST /login') {
    const who = str(body.who, 120).toLowerCase();
    throttle('login:' + ip, 30); throttle('who:' + who);
    const u = one('SELECT * FROM users WHERE email=? OR username=?', who, who);
    const h = await hashPw(String(body.password ?? '').slice(0, 200), u?.salt || Buffer.alloc(16), 64);
    if (!u || !timingSafeEqual(h, u.hash)) bad('credentials', 401);
    attempts.delete('who:' + who);
    if (!u.verified) { throttle('send:' + u.email, 5); sendCode(u.id, u.email, 'verify'); return { verify: u.email }; }
    startSession(res, u.id);
    return { ok: true };
  }

  const s = session(req) || bad('auth', 401), u = s.user;
  if (route === 'GET /state') return { ...state(u), user: one('SELECT username,email FROM users WHERE id=?', u) };
  const own = extraRoutes(u, route, body);
  if (own !== undefined) return own;
  if (route === 'POST /logout') { run('DELETE FROM sessions WHERE token=?', s.hash); cookie(res, '', 0); return { ok: true }; }
  if (route === 'POST /logout-others') { run('DELETE FROM sessions WHERE user=? AND token<>?', u, s.hash); return { ok: true }; }
  if (route === 'POST /password') {
    throttle('pw:' + u);
    const row = one('SELECT * FROM users WHERE id=?', u), next = String(body.password ?? '');
    if (!timingSafeEqual(await hashPw(String(body.current ?? '').slice(0, 200), row.salt, 64), row.hash)) bad('credentials', 403);
    if (next.length < 8 || next.length > 200) bad('weak_password');
    const salt = randomBytes(16);
    run('UPDATE users SET salt=?, hash=? WHERE id=?', salt, await hashPw(next, salt, 64), u);
    run('DELETE FROM sessions WHERE user=? AND token<>?', u, s.hash);
    return { ok: true };
  }
  if (route === 'POST /delete-me') {
    const row = one('SELECT * FROM users WHERE id=?', u);
    if (!timingSafeEqual(await hashPw(String(body.password ?? '').slice(0, 200), row.salt, 64), row.hash)) bad('credentials', 403);
    atomic(() => { run('DELETE FROM txs WHERE user=?', u); run('DELETE FROM users WHERE id=?', u); });
    cookie(res, '', 0); return { ok: true };
  }
  if (route === 'POST /settings') {
    const rate = Number(body.rate), min = money(body.min, { zero: true }), max = money(body.max, { zero: true });
    if (!(rate >= 0 && rate <= 10) || min > max) bad();
    saveSettings(u, { rate, min, max });
    return { ok: true };
  }
  if (route === 'POST /parse') {
    const r = (body.sms ? M.parseSms(String(body.text).slice(0, 500)) : M.parseQuick(String(body.text).slice(0, 200))) || bad('parse');
    const list = F.cats(u), named = list.find(c => c.name && r.note.toLowerCase().includes(c.name.toLowerCase()));
    r.category = named?.id || (list.some(c => c.id === r.category) ? r.category : 'other');
    return r;
  }
  const extra = F.route(u, req.method, url.pathname.slice(4), body);
  if (extra !== undefined) return extra;
  if (route === 'POST /accounts') {
    if (!['bank', 'wallet', 'cash', 'credit'].includes(body.type)) bad();
    const name = str(body.name, 40), bank = str(body.bank, 40, false);
    if (bank && !/^[a-z0-9-]+$/.test(bank)) bad();
    if (one('SELECT 1 FROM accounts WHERE user=? AND name=? AND archived=0', u, name)) bad('name_taken');
    const type = body.type === 'bank' && body.card === 'credit' ? 'credit' : body.type;
    let opening = money(body.opening || 0, { zero: true, negative: true });
    if (body.card === 'credit') opening = -Math.abs(opening); // entered as the amount owed
    const meta = body.card === 'credit' ? cardMeta(body) : '';
    run('INSERT INTO accounts(user,name,type,opening,bank,meta,fees) VALUES(?,?,?,?,?,?,?)', u, name, type, opening, bank, meta, type === 'wallet' ? walletFees(body) : '');
    return { ok: true };
  }
  if ((m = url.pathname.match(/^\/api\/accounts\/(\d+)\/adjust$/)) && req.method === 'POST') {
    const a = account(u, m[1]), real = money(body.balance, { zero: true, negative: true });
    const diff = real - state(u).accounts.find(x => x.id === a.id).balance;
    if (diff) addTx(u, { type: 'move', amount: diff, account: a.id, category: 'adjust' });
    return { ok: true };
  }
  if ((m = url.pathname.match(/^\/api\/accounts\/(\d+)\/fees$/)) && req.method === 'POST') {
    const a = account(u, m[1]);
    if (a.type !== 'wallet') bad();
    run('UPDATE accounts SET fees=? WHERE id=?', walletFees(body), a.id);
    return { ok: true };
  }
  if (route === 'POST /txs') { atomic(() => F.addNew(u, body, txFromBody(u, body))); return { ok: true }; }
  if ((m = url.pathname.match(/^\/api\/txs\/(\d+)$/))) {
    const old = one('SELECT * FROM txs WHERE id=? AND user=?', Number(m[1]), u) || bad('not_found', 404);
    if (req.method === 'DELETE') atomic(() => removeTx(u, old));
    else if (req.method === 'PUT') {
      if (old.type === 'move') bad('linked'); // change it from the debt / held money / split that owns it
      if (old.type === 'transfer' && body.type === 'transfer' && M.toPiasters(body.fee) === old.fee) {
        const from = one('SELECT * FROM accounts WHERE id=?', old.account), to = one('SELECT * FROM accounts WHERE id=?', old.to_account);
        if (feeFor(u, from, to, old.amount, {}) === old.fee) body = { ...body, fee: '' };
      }
      const t = txFromBody(u, body), ref = old.ref && JSON.parse(old.ref);
      // a changed amount here would leave the reserve or split that created it out of step
      if (ref && (t.type !== old.type || (['reserve', 'splitNew'].includes(ref.k) && t.amount !== old.amount))) bad('linked_edit');
      run('UPDATE txs SET type=?,amount=?,fee=?,account=?,to_account=?,category=?,note=?,date=?,tags=?,trip=?,memo=? WHERE id=?', t.type, t.amount, t.fee || 0, t.account, t.to_account ?? null, t.category, t.note, t.date, t.tags, t.trip, t.memo, old.id);
    } else bad('method', 405);
    return { ok: true };
  }
  if ((m = url.pathname.match(/^\/api\/items\/(\w+)$/)) && req.method === 'POST' && Object.hasOwn(create, m[1])) {
    atomic(() => create[m[1]](u, body)); return { ok: true };
  }
  if ((m = url.pathname.match(/^\/api\/items\/(\w+)\/(\d+)\/(\w+)$/)) && req.method === 'POST') {
    const [, kind, id, name] = m, key = `${kind}/${name}`;
    if (!Object.hasOwn(actions, key)) bad('not_found', 404);
    atomic(() => { const it = item(u, id, kind); actions[key](u, it, body); saveItem(u, kind, it); });
    return { ok: true };
  }
  if ((m = url.pathname.match(/^\/api\/items\/(\w+)\/(\d+)$/)) && req.method === 'DELETE') {
    const it = item(u, m[2], m[1]);
    // an entry added by mistake takes its money movement with it; a used one keeps its history
    if (m[1] === 'split' && !it.people.some(p => p.status === 'received')) for (const t of linkedTxs(u, 'splitNew', it.id)) run('DELETE FROM txs WHERE id=?', t.id);
    if (m[1] === 'amana' && it.remaining) {
      const [made] = linkedTxs(u, 'amanaNew', it.id);
      if (made) { if (made.amount !== it.remaining) bad('linked_used'); run('DELETE FROM txs WHERE id=?', made.id); }
    }
    if (m[1] === 'trip') run('UPDATE txs SET trip=NULL, plan=NULL WHERE trip=? AND user=?', Number(m[2]), u);
    for (const [k, kind] of Object.entries(REF_KIND)) if (kind === m[1]) for (const t of linkedTxs(u, k, it.id)) run('UPDATE txs SET ref=? WHERE id=?', '{"k":"gone"}', t.id);
    run('DELETE FROM items WHERE id=? AND user=?', Number(m[2]), u); return { ok: true };
  }
  if (route === 'GET /export.json') {
    res.setHeader('Content-Disposition', 'attachment; filename="masareefy.json"');
    const st = state(u);
    return { version: 2, cats: st.cats, accounts: q('SELECT id,name,type,opening,bank,meta,archived,fees FROM accounts WHERE user=?', u).map(a => ({ ...a, meta: a.meta ? JSON.parse(a.meta) : null, fees: a.fees ? JSON.parse(a.fees) : null })), txs: st.txs, items: st.items };
  }
  if (route === 'GET /export.csv') {
    const st = state(u), name = id => [...st.accounts, ...st.closed].find(a => a.id === id)?.name ?? '';
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="masareefy.csv"');
    return '\ufeffdate,type,amount,account,category,note,to_account,fee,tags,memo\n' + st.txs.map(t =>
      [t.date, t.type, (t.amount / 100).toFixed(2), name(t.account), t.category, t.note, name(t.to_account), (t.fee / 100).toFixed(2), t.tags, t.memo].map(csvCell).join(',')).join('\n');
  }
  if (route === 'POST /import') {
    // CSV: date,type,amount,account,category,note. JSON: our own export (accounts + transactions).
    const text = String(body.text || '').replace(/^\ufeff/, '');
    let accs = [], rows, cats;
    if (text.trim().startsWith('{')) {
      let j; try { j = JSON.parse(text); } catch { bad('file'); }
      if (!Array.isArray(j.accounts) || !Array.isArray(j.txs)) bad('file');
      accs = j.accounts;
      const name = id => accs.some(a => a.id === id) ? '#' + id : undefined;
      rows = j.txs.map(t => ({ date: t.date, type: t.type, amount: t.amount / 100, account: name(t.account), to: name(t.to_account), fee: (t.fee || 0) / 100, category: t.category, note: t.note, tags: t.tags, memo: t.memo }));
      if (Array.isArray(j.cats)) cats = j.cats.slice(0, 100).filter(c => /^\w{1,20}$/.test(c?.id)).map(c => ({ id: c.id, name: String(c.name || '').slice(0, 40), parent: /^\w{1,20}$/.test(c.parent) ? c.parent : '' }));
    } else {
      const [head, ...data] = csvRows(text);
      if (!head || !['date', 'type', 'amount', 'account'].every(h => head.includes(h))) bad('file');
      rows = data.map(r => { const o = Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])); return { ...o, to: o.to_account }; });
    }
    if (rows.length > 20000) bad('file');
    let count = 0;
    atomic(() => {
      const accountId = (n, extra) => {
        const nm = str(n, 40);
        return one('SELECT id FROM accounts WHERE user=? AND name=?', u, nm)?.id ?? Number(run('INSERT INTO accounts(user,name,type,opening,bank,meta,fees) VALUES(?,?,?,?,?,?,?)', u, nm,
          ['bank', 'wallet', 'cash', 'credit'].includes(extra?.type) ? extra.type : 'bank', Number.isSafeInteger(extra?.opening) ? extra.opening : 0,
          /^[a-z]{1,20}$/.test(extra?.bank ?? '') ? extra.bank : '', importMeta(extra?.meta),
          extra?.type === 'wallet' && extra.fees ? '' : '').lastInsertRowid);
      };
      const byRef = new Map();
      for (const a of accs) {
        const id = accountId(a.name, a);
        byRef.set('#' + a.id, id);
        if (a.archived) run('UPDATE accounts SET archived=1 WHERE id=?', id);
      }
      if (cats?.length) run('UPDATE users SET cats=? WHERE id=?', JSON.stringify(cats), u);
      const ref = n => byRef.get(n) ?? accountId(n);
      const have = new Map(), met = new Map();
      for (const r of rows) {
        if (!['income', 'expense', 'transfer', 'move'].includes(r.type)) bad('file');
        const amount = money(r.amount, { negative: r.type === 'move' }), acc = ref(r.account);
        const t = { type: r.type, amount, account: acc, to_account: r.type === 'transfer' ? ref(r.to) : null, tags: parseTags(r.tags),
          fee: money(r.fee || 0, { zero: true }), category: str(r.category || 'other', 40), note: str(String(r.note || '').slice(0, 200), 200, false), memo: String(r.memo || '').slice(0, 200), date: date(r.date) };
        const key = JSON.stringify([t.type, t.amount, t.account, t.date, t.note]);
        if (!have.has(key)) have.set(key, one('SELECT COUNT(*) AS n FROM txs WHERE user=? AND type=? AND amount=? AND account=? AND date=? AND note=?', u, t.type, t.amount, t.account, t.date, t.note).n);
        met.set(key, (met.get(key) || 0) + 1);
        if (met.get(key) > have.get(key)) { addTx(u, t); count++; }
      }
    });
    return { count };
  }
  bad('not_found', 404);
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
export const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store');
      let body = {};
      if (req.method !== 'GET') {
        // JSON-only writes: blocks cross-site form posts
        if (!String(req.headers['content-type']).startsWith('application/json')) bad('content_type', 415);
        const chunks = []; let size = 0;
        for await (const c of req) { size += c.length; if (size > (url.pathname === '/api/restore' ? 12e6 : 3e6)) bad('too_large', 413); chunks.push(c); }
        try { body = JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch { bad(); }
        if (!body || typeof body !== 'object') bad();
      }
      const out = await api(req, res, url, body);
      if (!res.hasHeader('Content-Type')) res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(typeof out === 'string' ? out : JSON.stringify(out));
    }
    // only the files the build put there: a flat name, or one folder of fonts or logos
      const name = url.pathname === '/' ? 'index.html' : url.pathname.startsWith('/pay/') ? 'pay.html' : url.pathname.slice(1);
      if (!/^((fonts|logos)\/)?[\w-]+(\.[\w-]+)+$/.test(name)) bad('not_found', 404);
    const file = await readFile(path.join(DIR, 'public', name)).catch(() => bad('not_found', 404));
    const type = TYPES[path.extname(name)] || 'application/octet-stream';
    res.setHeader('Content-Type', /png|woff2/.test(type) ? type : `${type}; charset=utf-8`);
    res.end(file);
  } catch (e) {
    if (!e.status) console.error(e);
    res.statusCode = e.status || 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: e.status ? e.message : 'server' }));
  }
});

if (process.argv[1] === import.meta.filename) {
  const port = Number(process.env.PORT || 3000);
  server.listen(port, () => console.log(`masareefy on http://localhost:${port}`));
}
