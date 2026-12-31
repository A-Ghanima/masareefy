// Categories, tags, assets, budgets, gam'eya, planned income, account removal, spend warnings and forecast.
export const DEFAULT_CATS = [['food'], ['groceries', 'food'], ['restaurants', 'food'], ['coffee', 'food'], ['shopping'], ['supermarket', 'shopping'], ['transport'], ['bills'], ['study'], ['other']]
  .map(([id, parent = '']) => ({ id, name: '', parent }));
export const ASSET_TYPES = ['gold24', 'gold21', 'gold18', 'goldcoin', 'silver999', 'silver925', 'silver800', 'USD', 'EUR', 'SAR', 'AED', 'KWD', 'GBP', 'other'];

export function parseTags(v) {
  return [...new Set(String(v ?? '').split(/[,،]/).map(s => s.trim().replace(/^#+/, '').slice(0, 30)).filter(Boolean))].slice(0, 10).join(',');
}

export function features(x) {
  const { q, one, run, item, bad, feeFor, str, money, date, today, state, addTx, account, saveItem, C, M, newId, settings, saveSettings } = x;
  const cats = u => { const v = one('SELECT cats FROM users WHERE id=?', u)?.cats; return v ? JSON.parse(v) : DEFAULT_CATS.map(c => ({ ...c })); };
  const saveCats = (u, list) => run('UPDATE users SET cats=? WHERE id=?', JSON.stringify(list), u);
  const family = (list, id) => [id, ...list.filter(c => c.parent === id).map(c => c.id)];
  const retag = (u, from, to) => {
    for (const t of q("SELECT id,tags FROM txs WHERE user=? AND tags<>''", u)) {
      const tags = t.tags.split(',');
      if (tags.includes(from)) run('UPDATE txs SET tags=? WHERE id=?', parseTags(tags.map(g => g === from ? to : g).join(',')), t.id);
    }
  };

  // ---- gam'eya ----
  const installment = (g, i) => C.addMonths(g.start, i); // i = 0 .. months-1
  const whole = (v, lo, hi) => { const n = Number(M.latin(v)); if (!Number.isInteger(n) || n < lo || n > hi) bad(); return n; };

  // ---- routes, ready-made packs and trips ----
  const catOr = (u, c) => cats(u).some(v => v.id === c) ? c : 'other';
  const rows = (b, key, max) => Array.from({ length: max }, (_, i) => i).filter(i => String(b[key + i] ?? '').trim());
  const tripId = (u, v) => v ? item(u, v, 'trip').id : null;
  const goRoute = (u, r, { account: acc, back, trip }) => {
    const legs = back ? r.legs.map(l => ({ from: l.to, to: l.from, fare: l.fare })).reverse() : r.legs;
    for (const l of legs) if (l.fare) addTx(u, { type: 'expense', amount: l.fare, account: acc, category: catOr(u, 'transport'), note: `${l.from} › ${l.to}`, trip });
  };

  // ---- split one expense across categories; cid makes a resent offline entry harmless ----
  const parts = (u, b, total) => {
    const list = [0, 1, 2, 3].filter(i => String(b['part' + i] ?? '').trim()).map(i => ({ amount: money(b['part' + i]), category: catOr(u, b['partCat' + i]) }));
    const sum = list.reduce((n, p) => n + p.amount, 0);
    if (sum > total) bad('split_over');
    return { list, rest: total - sum };
  };
  function addNew(u, b, t) {
    const cid = str(b.cid, 40, false) || null;
    if (cid && one('SELECT 1 FROM txs WHERE user=? AND cid=?', u, cid)) return;
    if (t.type !== 'expense') return addTx(u, { ...t, cid });
    const { list, rest } = parts(u, b, t.amount);
    if (rest) addTx(u, { ...t, amount: rest, cid });
    for (const p of list) addTx(u, { ...t, ...p, cid });
  }

  // ---- payouts and fees waiting to be confirmed ----
  const feeDate = f => C.addMonths(f.start, f.n * (f.freq || 1));
  function pending(s) {
    const out = [];
    for (const a of s.accounts) {
      const c = a.meta?.cert;
      if (!c) continue;
      const since = c.since || C.addMonths(s.today, -1);
      const day = C.certDates(c).find(d => d >= since && d > (c.received || '') && d <= s.today);
      if (day) out.push({ kind: 'interest', ref: a.id, account: a.id, date: day, amount: c.each, title: a.name });
    }
    for (const f of s.items.filter(i => i.kind === 'accfee')) if (feeDate(f) <= s.today) out.push({ kind: 'fee', ref: f.id, account: f.account, date: feeDate(f), amount: f.amount, title: f.title });
    return out;
  }
  function record(u, b) {
    const p = pending(state(u)).find(v => v.kind === b.kind && v.ref === Number(b.ref) && v.date === b.date) || bad('done');
    const skip = b.skip === '1', amount = skip ? 0 : money(b.amount);
    if (p.kind === 'interest') {
      if (!skip) addTx(u, { type: 'income', amount, account: account(u, b.account).id, category: 'interest', note: p.title, date: p.date,
        ref: { k: 'interest', id: p.ref, date: p.date, was: JSON.parse(account(u, p.ref).meta).cert.received || '' } });
      const meta = JSON.parse(account(u, p.ref).meta);
      meta.cert.received = p.date;
      run('UPDATE accounts SET meta=? WHERE id=? AND user=?', JSON.stringify(meta), p.ref, u);
    } else {
      const f = item(u, p.ref, 'accfee');
      if (!skip) addTx(u, { type: 'expense', amount, account: account(u, p.account).id, category: 'bills', note: p.title, date: p.date, ref: { k: 'fee', id: f.id, n: f.n } });
      f.n++; saveItem(u, 'accfee', f);
    }
    return { ok: true };
  }

  // ---- bank statement (CSV) ----
  function table(text) {
    const head = text.split('\n').slice(0, 20).join('\n'), sep = ['\t', ';', ','].reduce((a, c) => head.split(c).length > head.split(a).length ? c : a, ',');
    const out = []; let row = [], cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
      else if (c === '"') quoted = true;
      else if (c === sep) { row.push(cell.trim()); cell = ''; }
      else if (c === '\n') { row.push(cell.trim()); out.push(row); row = []; cell = ''; }
      else cell += c;
    }
    row.push(cell.trim()); out.push(row);
    return out.filter(r => r.some(Boolean));
  }
  const latin = v => String(v ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g, '.').replace(/[٬،]/g, '');
  function cellAmount(v) {
    const s = latin(v).trim(), m = s.replace(/,/g, '').match(/\d+(\.\d+)?/);
    if (!m) return 0;
    const negative = /^\(.*\)$|^-|-$|\bDR\b|-\s*\d/i.test(s);
    return (negative ? -1 : 1) * Math.round(Number(m[0]) * 100);
  }
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  function cellDate(v, mdy) {
    const s = latin(v).trim();
    let y, m, d, x;
    if ((x = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) [, y, m, d] = x;
    else if ((x = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})/))) { [, d, m, y] = x; if (mdy) [d, m] = [m, d]; }
    else if ((x = s.match(/^(\d{1,2})[-\s]([A-Za-z]{3})[A-Za-z]*[-\s,]+(\d{4}|\d{2})/))) { d = x[1]; m = MONTHS.indexOf(x[2].toLowerCase()) + 1; y = x[3]; }
    else return '';
    if (String(y).length === 2) y = '20' + y;
    const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return !Number.isNaN(Date.parse(iso)) && new Date(iso).toISOString().slice(0, 10) === iso ? iso : '';
  }
  const COLUMNS = { date: /date|تاريخ/i, debit: /debit|withdraw|مدين|مسحوب|سحب|خصم/i, credit: /credit|deposit|دائن|إيداع|ايداع/i, amount: /amount|المبلغ|القيمة/i, desc: /desc|detail|narrat|particular|transaction|بيان|وصف|تفاصيل/i };
  function statement(u, b) {
    const acc = account(u, b.account), all = table(String(b.text || '').replace(/^\ufeff/, ''));
    if (all.length < 2 || all.length > 2100) bad('file');
    let at = all.slice(0, 30).findIndex(r => r.some(c => COLUMNS.date.test(c)) && r.some(c => COLUMNS.amount.test(c) || COLUMNS.debit.test(c) || COLUMNS.credit.test(c)));
    if (at < 0) at = Math.max(0, all.findIndex(r => r.filter(Boolean).length >= 3));
    const headers = all[at], data = all.slice(at + 1), map = {};
    for (const [key, re] of Object.entries(COLUMNS)) {
      const chosen = b.map?.[key];
      const found = headers.findIndex((h, i) => re.test(h) && !Object.values(map).includes(i) && !(key !== 'date' && COLUMNS.date.test(h)));
      map[key] = chosen === undefined || chosen === '' ? found : Number(chosen);
    }
    const mdy = data.some(r => { const x = latin(r[map.date]).match(/^\d{1,2}[-/.](\d{1,2})[-/.]\d{2}/); return x && Number(x[1]) > 12; });
    const seen = {};
    for (const t of q('SELECT * FROM txs WHERE user=? AND (account=? OR to_account=?)', u, acc.id, acc.id)) {
      const signed = t.to_account === acc.id ? t.amount : t.type === 'income' || t.type === 'move' ? t.amount : -(t.amount + t.fee);
      seen[`${t.date}|${signed}`] = (seen[`${t.date}|${signed}`] || 0) + 1;
    }
    let skipped = 0;
    const rows = [];
    for (const r of data) {
      const day = cellDate(r[map.date], mdy);
      const debit = map.debit >= 0 ? Math.abs(cellAmount(r[map.debit])) : 0, credit = map.credit >= 0 ? Math.abs(cellAmount(r[map.credit])) : 0;
      let signed = debit || credit ? credit - debit : map.amount >= 0 ? cellAmount(r[map.amount]) : 0;
      if (b.flip === 'on') signed = -signed;
      if (!day || !signed || Math.abs(signed) > 1e12) { skipped++; continue; }
      const note = String(r[map.desc] ?? '').slice(0, 200), key = `${day}|${signed}`, dup = seen[key] > 0;
      if (dup) seen[key]--;
      const type = signed > 0 ? 'income' : 'expense';
      rows.push({ date: day, type, amount: Math.abs(signed), note, dup, category: type === 'income' ? 'other' : catOr(u, M.guessCategory(note)) });
    }
    const fresh = rows.filter(r => !r.dup);
    if (b.commit === true) {
      for (const r of fresh) addTx(u, { ...r, account: acc.id });
      // the balance typed when the account was added already includes these: shift the opening to keep it
      if (b.keep === 'on') run('UPDATE accounts SET opening=opening-? WHERE id=?', fresh.reduce((n, r) => n + (r.type === 'income' ? r.amount : -r.amount), 0), acc.id);
    }
    return { headers, map, rows: rows.slice(0, 50), count: fresh.length, dups: rows.length - fresh.length, skipped };
  }

  const create = {
    accfee: (u, b) => saveItem(u, 'accfee', { account: account(u, b.account).id, title: str(b.title, 60), amount: money(b.amount), start: date(b.start), freq: [1, 3, 12].includes(Number(b.freq)) ? Number(b.freq) : 1, n: 0 }),
    route: (u, b) => {
      let from = str(b.from, 40);
      const legs = rows(b, 'to', 8).map(i => { const to = str(b['to' + i], 40), leg = { from, to, fare: money(b['fare' + i] || 0, { zero: true }) }; from = to; return leg; });
      if (!legs.some(l => l.fare)) bad('amount');
      saveItem(u, 'route', { title: str(b.title, 60, false) || [legs[0].from, ...legs.map(l => l.to)].join(' › '), legs });
    },
    pack: (u, b) => {
      const route = b.route ? item(u, b.route, 'route').id : null;
      const lines = rows(b, 'name', 6).map(i => ({ title: str(b['name' + i], 60), amount: money(b['amount' + i]), category: catOr(u, b['cat' + i]) }));
      if (!route && !lines.length) bad();
      saveItem(u, 'pack', { title: str(b.title, 60), route, back: b.back === 'on', lines });
    },
    trip: (u, b) => saveItem(u, 'trip', { title: str(b.title, 60), start: date(b.start), budget: b.budget ? money(b.budget) : 0, planned: [] }),
    budget: (u, b) => {
      const list = cats(u), category = list.some(c => c.id === b.category) ? b.category : bad();
      const old = state(u).items.find(i => i.kind === 'budget' && i.category === category);
      saveItem(u, 'budget', { id: old?.id, category, limit: money(b.limit) });
    },
    gameya: (u, b) => {
      const months = whole(b.months, 2, 60), paid = whole(b.paid || 0, 0, months);
      saveItem(u, 'gameya', { title: str(b.title), monthly: money(b.monthly), months, turn: whole(b.turn, 1, months), start: date(b.start || 'x'), paid, received: b.received === 'on' });
    },
    salary: (u, b) => saveItem(u, 'salary', { title: str(b.title), amount: money(b.amount), day: whole(b.day, 1, 31) }),
    asset: (u, b) => {
      if (!ASSET_TYPES.includes(b.type)) bad();
      const qty = Number(M.latin(b.qty));
      if (!(qty > 0 && qty <= 1e9)) bad('amount');
      saveItem(u, 'asset', { title: str(b.title, 60, false), type: b.type, qty, price: b.type === 'other' ? money(b.price) : 0,
        bought: date(b.bought, false), buyPrice: b.buyPrice ? money(b.buyPrice) : 0 });
    }
  };

  const actions = {
    'route/go': (u, r, b) => goRoute(u, r, { account: account(u, b.account).id, back: b.back === 'on', trip: tripId(u, b.trip) }),
    'pack/go': (u, p, b) => {
      const acc = account(u, b.account).id, trip = tripId(u, b.trip);
      if (p.route) {
        const r = state(u).items.find(i => i.kind === 'route' && i.id === p.route) || bad('route_gone');
        goRoute(u, r, { account: acc, trip });
        if (p.back) goRoute(u, r, { account: acc, trip, back: true });
      }
      for (const l of p.lines) addTx(u, { type: 'expense', amount: l.amount, account: acc, category: catOr(u, l.category), note: l.title, trip });
    },
    'trip/plan': (u, t, b) => { if (t.planned.length >= 40) bad(); t.planned.push({ pid: newId(), title: str(b.title, 60), amount: money(b.amount), category: catOr(u, b.category) }); },
    'trip/unplan': (u, t, b) => { t.planned = t.planned.filter(p => p.pid !== b.index); },
    'trip/log': (u, t, b) => {
      const p = t.planned.find(v => v.pid === b.pid) || bad('not_found', 404);
      if (one('SELECT 1 FROM txs WHERE user=? AND trip=? AND plan=?', u, t.id, p.pid)) bad('done');
      addTx(u, { type: 'expense', amount: p.amount, account: account(u, b.account).id, category: catOr(u, p.category), note: p.title, trip: t.id, plan: p.pid });
    },
    'asset/edit': (u, a, b) => { const qty = Number(M.latin(b.qty)); if (!(qty > 0 && qty <= 1e9)) bad('amount');
      Object.assign(a, { title: str(b.title, 60, false), qty, price: a.type === 'other' ? money(b.price) : 0, buyPrice: b.buyPrice ? money(b.buyPrice) : 0 }); },
    'gameya/edit': (u, g, b) => Object.assign(g, { title: str(b.title), monthly: money(b.monthly) }),
    'gameya/pay': (u, g, b) => { if (g.paid >= g.months) bad('done'); g.paid++;
      addTx(u, { type: 'move', amount: -g.monthly, account: account(u, b.account).id, category: 'gameya', note: g.title, ref: { k: 'gpay', id: g.id } }); },
    'gameya/receive': (u, g, b) => { if (g.received) bad('done'); g.received = true;
      addTx(u, { type: 'move', amount: g.monthly * g.months, account: account(u, b.account).id, category: 'gameya', note: g.title, ref: { k: 'greceive', id: g.id } }); }
  };

  // ---- removing an account ----
  function removeAccount(u, id, b) {
    const a = account(u, id);
    const others = q('SELECT id FROM accounts WHERE user=? AND archived=0 AND id<>?', u, a.id);
    if (!others.length) bad('last_account');
    if (!['erase', 'keep', 'move'].includes(b.history)) bad();
    let heir = others[0].id;
    if (b.history === 'move') {
      heir = account(u, b.target).id;
      if (heir === a.id) bad('same_account');
      // transfers between the two would become self-transfers: only the fee remains a real cost
      for (const t of q("SELECT * FROM txs WHERE user=? AND type='transfer' AND ((account=? AND to_account=?) OR (account=? AND to_account=?))", u, a.id, heir, heir, a.id)) {
        if (t.fee) addTx(u, { type: 'expense', amount: t.fee, account: heir, category: 'other', note: t.note, date: t.date });
        run('DELETE FROM txs WHERE id=?', t.id);
      }
      run('UPDATE txs SET account=? WHERE user=? AND account=?', heir, u, a.id);
      run('UPDATE txs SET to_account=? WHERE user=? AND to_account=?', heir, u, a.id);
      run('UPDATE accounts SET opening=opening+? WHERE id=?', a.opening, heir);
    } else if (b.history === 'erase') {
      // other accounts keep their balances: their side of a transfer stays as a plain movement
      for (const t of q("SELECT * FROM txs WHERE user=? AND type='transfer' AND (account=? OR to_account=?)", u, a.id, a.id)) {
        const out = t.account === a.id;
        addTx(u, { type: 'move', amount: out ? t.amount : -(t.amount + t.fee), account: out ? t.to_account : t.account, category: 'adjust', note: t.note, date: t.date });
        run('DELETE FROM txs WHERE id=?', t.id);
      }
      run('DELETE FROM txs WHERE user=? AND account=?', u, a.id);
    }
    for (const r of q("SELECT id,data FROM items WHERE user=? AND kind='split'", u)) {
      const s = JSON.parse(r.data);
      if (s.account === a.id) run('UPDATE items SET data=? WHERE id=?', JSON.stringify({ ...s, account: heir }), r.id);
    }
    for (const r of q("SELECT id,data FROM items WHERE user=? AND kind='accfee'", u)) {
      const f = JSON.parse(r.data);
      if (f.account !== a.id) continue;
      if (b.history === 'move') run('UPDATE items SET data=? WHERE id=?', JSON.stringify({ ...f, account: heir }), r.id);
      else run('DELETE FROM items WHERE id=?', r.id);
    }
    if (b.history === 'keep') run('UPDATE accounts SET archived=1 WHERE id=?', a.id);
    else run('DELETE FROM accounts WHERE id=?', a.id);
  }

  // ---- forecast ----
  function forecast(s, { days = 60, extra = 0, daily = true } = {}) {
    const end = new Date(Date.parse(s.today) + days * 864e5).toISOString().slice(0, 10);
    const events = [];
    const add = (d, amount, label) => { if (d && d <= end) events.push({ date: d < s.today ? s.today : d, amount, label }); };
    const monthly = (from, fn) => { for (let i = 0, d = from; d <= end && i < 24; d = C.addMonths(from, ++i)) fn(d, i); };
    for (const i of s.items) {
      if (i.kind === 'bill') for (let n = 0, d = i.due; d <= end && n < 24; n++, d = M.addMonth(d, i.day || Number(i.due.slice(8)))) add(d, -i.amount, i.title);
      if (i.kind === 'salary') for (let n = 0, d = C.nextDayOfMonth(i.day, s.today); d <= end && n < 24; n++, d = M.addMonth(d, i.day)) {
        const early = new Date(Date.parse(d) - 5 * 864e5).toISOString().slice(0, 10);
        if (!s.txs.some(t => t.type === 'income' && t.amount === i.amount && t.date >= early && t.date <= s.today)) add(d, i.amount, i.title);
      }
      if (i.kind === 'debt' && i.due && i.amount > i.paid) add(i.due, (i.direction === 'i_owe' ? -1 : 1) * (i.amount - i.paid), i.person);
      if (i.kind === 'accfee') for (let n = i.n; n < i.n + 24 && feeDate({ ...i, n }) <= end; n++) add(feeDate({ ...i, n }), -i.amount, i.title);
      if (i.kind === 'gameya') {
        for (let n = i.paid; n < i.months; n++) add(installment(i, n), -i.monthly, i.title);
        const turn = installment(i, i.turn - 1);
        if (!i.received && turn >= s.today) add(turn, i.monthly * i.months, i.title);
      }
    }
    for (const a of s.accounts) {
      if (a.type === 'credit' && a.balance < 0) add(a.meta?.nextPayment || end, a.balance, a.name);
      const c = a.meta?.cert;
      if (c?.next) for (let i = 0, d = c.next; d <= c.end && d <= end && i < 24; d = C.addMonths(c.next, ++i * (c.freq || 1))) { if (d > (c.received || '')) add(d, c.each, a.name); if (!c.freq) break; }
    }
    const since = new Date(Date.parse(s.today) - 29 * 864e5).toISOString().slice(0, 10);
    const perDay = daily ? Math.round(s.txs.filter(t => t.type === 'expense' && t.category !== 'bills' && t.date >= since && t.date <= s.today).reduce((n, t) => n + t.amount, 0) / 30) : 0;
    let balance = s.total - s.savings - s.reserved - s.amana - extra;
    const points = [];
    for (let i = 0; i <= days; i++) {
      const d = new Date(Date.parse(s.today) + i * 864e5).toISOString().slice(0, 10);
      const list = events.filter(e => e.date === d);
      balance += list.reduce((n, e) => n + e.amount, 0) - (i ? perDay : 0);
      points.push({ date: d, balance, events: list });
    }
    const low = points.reduce((a, b) => b.balance < a.balance ? b : a);
    return { points, perDay, low: { date: low.date, balance: low.balance }, tight: points.find(p => p.balance < 0)?.date || null };
  }

  // ---- warnings shown before saving a new transaction ----
  function check(u, b) {
    const s = state(u), amount = money(b.amount), a = account(u, b.account), acc = s.accounts.find(v => v.id === a.id), out = [];
    if (b.type === 'income') return out;
    const to = b.type === 'transfer' && s.accounts.find(v => v.id === Number(b.to_account));
    const fee = b.type === 'transfer' ? feeFor(u, a, to, amount, b) : 0;
    if (acc.type === 'credit') {
      const limit = acc.meta?.limit;
      if (limit && -acc.balance + amount > limit) out.push({ code: 'w_limit', value: -acc.balance + amount - limit });
    } else if (amount + fee > acc.balance) out.push({ code: 'w_overdraft', value: amount + fee - acc.balance });
    if (b.type !== 'expense') return out;
    if (amount > s.available) out.push({ code: 'w_available', value: amount - Math.max(0, s.available) });
    else if (s.available > 0 && amount * 100 >= s.available * s.bigPct) out.push({ code: 'w_big', percent: Math.round(amount * 100 / s.available), value: Math.floor((s.available - amount) / s.daysLeft) });
    const list = s.cats;
    for (const g of s.items.filter(i => i.kind === 'budget' && String(b.date || s.today).startsWith(s.today.slice(0, 7)))) {
      const ids = family(list, g.category), split = parts(u, b, amount);
      const add = [{ amount: split.rest, category: b.category }, ...split.list].reduce((n, p) => n + (ids.includes(p.category) ? p.amount : 0), 0);
      if (!add) continue;
      const after = g.spent + add;
      if (after > g.limit) out.push({ code: 'w_budget', category: g.category, value: after - g.limit });
      else if (after * 100 >= g.limit * 80) out.push({ code: 'w_budget80', category: g.category, percent: Math.round(after * 100 / g.limit) });
    }
    const next = forecast(s, { extra: amount }), before = forecast(s);
    if (next.tight && (!before.tight || next.tight < before.tight)) out.push({ code: 'w_tight', date: next.tight });
    return out;
  }

  // ---- extra fields on top of the basic state ----
  function decorate(s, u) {
    const cfg = settings(u);
    s.cats = cats(u);
    s.bigPct = cfg.bigPct ?? 30;
    s.prices = cfg.prices || {};
    const month = s.today.slice(0, 7), horizon = new Date(Date.parse(s.today) + 30 * 864e5).toISOString().slice(0, 10);
    let due = 0;
    for (const i of s.items) {
      if (i.kind === 'budget') {
        const ids = family(s.cats, i.category);
        i.spent = s.txs.filter(t => t.type === 'expense' && t.date.startsWith(month) && ids.includes(t.category)).reduce((n, t) => n + t.amount, 0);
      }
      if (i.kind === 'gameya') {
        i.next = i.paid < i.months ? installment(i, i.paid) : '';
        i.turnDate = installment(i, i.turn - 1);
        for (let n = i.paid; n < i.months && installment(i, n) <= horizon; n++) due += i.monthly;
      }
      if (i.kind === 'route') i.total = i.legs.reduce((n, l) => n + l.fare, 0);
      if (i.kind === 'trip') {
        const list = s.txs.filter(t => t.type === 'expense' && t.trip === i.id);
        i.spent = list.reduce((n, t) => n + t.amount, 0);
        for (const p of i.planned) p.done = list.some(t => t.plan === p.pid);
        i.left = i.planned.filter(p => !p.done).reduce((n, p) => n + p.amount, 0);
      }
      if (i.kind === 'accfee') { i.next = feeDate(i); for (let n = i.n; n < i.n + 24 && C.addMonths(i.start, n * (i.freq || 1)) <= horizon; n++) due += i.amount; }
      if (i.kind === 'asset') {
        i.value = Math.round(i.qty * (i.type === 'other' ? i.price : s.prices[i.type] || 0));
        i.gain = i.buyPrice && i.value ? i.value - Math.round(i.qty * i.buyPrice) : null;
      }
    }
    for (const p of s.items.filter(i => i.kind === 'pack')) {
      const r = p.route && s.items.find(i => i.kind === 'route' && i.id === p.route);
      p.gone = Boolean(p.route && !r);
      p.total = (r ? r.legs.reduce((n, l) => n + l.fare, 0) * (p.back ? 2 : 1) : 0) + p.lines.reduce((n, l) => n + l.amount, 0);
    }
    s.due += due;
    s.available -= due;
    if (cfg.salaryDay) {
      const tomorrow = new Date(Date.parse(s.today) + 864e5).toISOString().slice(0, 10);
      s.daysLeft = Math.round((Date.parse(C.nextDayOfMonth(cfg.salaryDay, tomorrow)) - Date.parse(s.today)) / 864e5);
      s.toSalary = true;
    }
    s.perDay = Math.max(0, Math.floor(s.available / s.daysLeft));
    s.pending = pending(s);
    return s;
  }

  function route(u, method, path, b) {
    let m;
    if (method === 'GET' && path === '/forecast') return forecast(state(u));
    if (method !== 'POST') return;
    if (path === '/check') return check(u, b);
    if (path === '/pending/record') return x.atomic(() => record(u, b));
    if (path === '/statement') return x.atomic(() => statement(u, b));
    if (path === '/cats') {
      const list = cats(u), parent = b.parent ? (list.find(c => c.id === b.parent && !c.parent) || bad()).id : '';
      if (list.length >= 100) bad();
      list.push({ id: 'c_' + newId(), name: str(b.name, 40), parent });
      saveCats(u, list); return { ok: true };
    }
    if ((m = path.match(/^\/cats\/(\w+)\/(rename|delete)$/))) {
      const list = cats(u), c = list.find(v => v.id === m[1]) || bad('not_found', 404);
      if (m[2] === 'rename') c.name = str(b.name, 40);
      else {
        if (c.id === 'other') bad('keep_other');
        const gone = family(list, c.id), to = b.target && !gone.includes(b.target) && list.some(v => v.id === b.target) ? b.target : 'other';
        for (const id of gone) run('UPDATE txs SET category=? WHERE user=? AND category=?', to, u, id);
        for (const i of state(u).items) if (i.kind === 'budget' && gone.includes(i.category)) run('DELETE FROM items WHERE id=? AND user=?', i.id, u);
        list.splice(0, list.length, ...list.filter(v => !gone.includes(v.id)));
      }
      saveCats(u, list); return { ok: true };
    }
    if (path === '/tags/rename' || path === '/tags/delete') {
      retag(u, str(b.tag, 30), path.endsWith('delete') ? '' : parseTags(str(b.name, 30)).split(',')[0]);
      return { ok: true };
    }
    if (path === '/prices') {
      const prices = {};
      for (const k of ASSET_TYPES) if (k !== 'other' && b[k]) prices[k] = money(b[k], { zero: true });
      saveSettings(u, { prices }); return { ok: true };
    }
    if (path === '/alerts') {
      saveSettings(u, { bigPct: whole(b.bigPct, 1, 100) }); return { ok: true };
    }
    if ((m = path.match(/^\/accounts\/(\d+)\/rename$/))) {
      const a = account(u, m[1]), name = str(b.name, 40);
      if (one('SELECT 1 FROM accounts WHERE user=? AND name=? AND id<>? AND archived=0', u, name, a.id)) bad('name_taken');
      run('UPDATE accounts SET name=? WHERE id=?', name, a.id); return { ok: true };
    }
    if ((m = path.match(/^\/accounts\/(\d+)\/remove$/))) { x.atomic(() => removeAccount(u, m[1], b)); return { ok: true }; }
  }

  return { create, actions, route, decorate, cats, addNew, has: (u, id) => cats(u).some(c => c.id === id) };
}
