// Routes only the central server uses: the app's preferences, and whole-account backup, restore and reset.
// The backup has the same shape as the iPhone's, so data moves both ways.
const PREFS = ['lang', 'dark', 'name', 'photo', 'weekStart', 'salaryDay', 'welcomed', 'defaultAccount', 'hidden', 'shortcuts', 'tags', 'hiddenTags'];
const MONEY = ['rate', 'min', 'max', 'bigPct', 'prices'];
const KINDS = ['reserve', 'goal', 'bill', 'debt', 'amana', 'split', 'accfee', 'route', 'pack', 'trip', 'budget', 'gameya', 'salary', 'asset'];
const REF_KIND = { splitNew: 'split', split: 'split', amanaNew: 'amana', amana: 'amana', reserve: 'reserve', bill: 'bill', debt: 'debt', gpay: 'gameya', greceive: 'gameya', fee: 'accfee' };

export function hosted({ q, one, run, atomic, bad, state, settings, token }) {
  const pick = (o, keys) => Object.fromEntries(keys.filter(k => o?.[k] !== undefined).map(k => [k, o[k]]));
  const save = (u, s) => run('UPDATE users SET settings=? WHERE id=?', JSON.stringify(s), u);
  const wipe = u => { for (const t of ['txs', 'items', 'accounts']) run(`DELETE FROM ${t} WHERE user=?`, u); };

  // every value of an uploaded file is checked before it reaches the database
  const int = v => Number.isSafeInteger(v) ? v : bad('file');
  const text = (v, max) => typeof (v ?? '') === 'string' && String(v ?? '').length <= max ? String(v ?? '') : bad('file');
  const one_of = (v, list) => list.includes(v) ? v : bad('file');
  const day = v => /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : bad('file');
  const obj = v => { const o = typeof v === 'string' ? JSON.parse(v) : v; return o && typeof o === 'object' && !Array.isArray(o) ? o : bad('file'); };

  function restore(u, raw) {
    const j = obj(raw);
    if (j.masareefy !== 1 || ![j.accounts, j.txs, j.items].every(Array.isArray)) bad('file');
    if (j.accounts.length > 300 || j.txs.length > 50000 || j.items.length > 5000 || !j.accounts.length) bad('file');
    wipe(u);
    const accounts = new Map(), items = new Map();
    for (const a of j.accounts) {
      const bank = text(a.bank, 40);
      if (!/^[a-z0-9-]*$/.test(bank)) bad('file');
      accounts.set(a.id, Number(run('INSERT INTO accounts(user,name,type,opening,bank,meta,fees,archived) VALUES(?,?,?,?,?,?,?,?)', u, text(a.name, 60),
        one_of(a.type, ['bank', 'wallet', 'cash', 'credit']), int(a.opening), bank, a.meta ? JSON.stringify(obj(a.meta)) : '', a.fees ? JSON.stringify(obj(a.fees)) : '', a.archived ? 1 : 0).lastInsertRowid));
    }
    const acc = id => accounts.get(id) ?? bad('file');
    const made = j.items.map(i => {
      const data = obj(i.data), kind = one_of(i.kind, KINDS);
      if (JSON.stringify(data).length > 20000) bad('file');
      const id = Number(run('INSERT INTO items(user,kind,data) VALUES(?,?,?)', u, kind, '{}').lastInsertRowid);
      items.set(i.id, { id, kind });
      return { id, kind, data };
    });
    for (const { id, kind, data } of made) {
      delete data.id; delete data.kind;
      if ((kind === 'split' || kind === 'accfee') && data.account !== undefined) data.account = accounts.get(data.account) ?? 0;
      if (kind === 'pack' && data.route) data.route = items.get(data.route)?.id ?? null;
      // payment links are secrets: a file cannot choose them
      if (kind === 'split') data.people = (Array.isArray(data.people) ? data.people : bad('file')).map(p => ({ ...p, token: token() }));
      run('UPDATE items SET data=? WHERE id=?', JSON.stringify(data), id);
    }
    for (const t of j.txs) {
      let ref = '';
      if (t.ref) {
        const r = obj(t.ref);
        const target = r.k === 'interest' ? accounts.get(r.id) : items.get(r.id)?.kind === REF_KIND[r.k] ? items.get(r.id).id : undefined;
        ref = JSON.stringify(target === undefined ? { k: 'gone' } : { ...r, id: target });
      }
      run('INSERT INTO txs(user,type,amount,fee,account,to_account,category,note,date,tags,trip,plan,cid,ref,memo) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        u, one_of(t.type, ['income', 'expense', 'transfer', 'move']), int(t.amount), int(t.fee || 0), acc(t.account), t.type === 'transfer' ? acc(t.to_account) : null,
        text(t.category, 40) || 'other', text(t.note, 200), day(t.date), text(t.tags, 400), items.get(t.trip)?.id ?? null, t.plan ? text(t.plan, 40) : null, t.cid ? text(t.cid, 40) : null, ref, text(t.memo, 200));
    }
    const s = j.user?.settings ? obj(j.user.settings) : {};
    const prefs = pick(s, [...PREFS, ...MONEY]);
    if (prefs.defaultAccount) prefs.defaultAccount = accounts.get(Number(prefs.defaultAccount)) ?? '';
    save(u, prefs);
    let cats = '';
    if (j.user?.cats) {
      const list = JSON.parse(j.user.cats);
      if (!Array.isArray(list) || list.length > 100 || !list.every(c => /^\w{1,20}$/.test(c?.id) && /^\w{0,20}$/.test(c.parent ?? ''))) bad('file');
      cats = JSON.stringify(list.map(c => ({ id: c.id, name: text(c.name, 40), parent: c.parent || '' })));
    }
    run('UPDATE users SET cats=? WHERE id=?', cats, u);
    state(u); // a file that cannot be shown is rolled back
  }

  return (u, route, body) => {
    if (route === 'GET /prefs') return { name: one('SELECT username FROM users WHERE id=?', u).username, ...settings(u) };
    if (route === 'POST /prefs') {
      const next = { ...settings(u), ...pick(body, PREFS) };
      if (JSON.stringify(next).length > 500000) bad('too_large');
      save(u, next);
      return next;
    }
    if (route === 'GET /backup') return { masareefy: 1, user: one('SELECT settings,cats FROM users WHERE id=?', u),
      accounts: q('SELECT * FROM accounts WHERE user=?', u), txs: q('SELECT * FROM txs WHERE user=?', u), items: q('SELECT * FROM items WHERE user=?', u) };
    if (route === 'POST /restore') {
      try { atomic(() => restore(u, String(body.text || ''))); } catch (e) { if (!e.status) console.error('restore:', e.message); bad('file'); }
      return { ok: true };
    }
    if (route === 'POST /reset') {
      atomic(() => {
        wipe(u);
        save(u, pick(settings(u), ['lang', 'dark', 'name', 'photo', 'weekStart', 'salaryDay', 'welcomed']));
        run("UPDATE users SET cats='' WHERE id=?", u);
        run("INSERT INTO accounts(user,name,type,opening) VALUES(?,'Cash','cash',0)", u);
      });
      return { ok: true };
    }
  };
}
