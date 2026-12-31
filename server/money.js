// Pure money logic. All amounts are integers in piasters (1 EGP = 100).

export const latin = v => String(v ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g, '.').replace(/٪/g, '%');

export function toPiasters(v) {
  const s = String(v ?? '')
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/٫/g, '.')
    .replace(/[,٬\s]/g, '');
  if (!/^-?\d{1,10}(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

// Sample InstaPay tariff: 0.1%, min 0.50, max 20. Editable in settings; verify before relying on it.
export function transferFee(amount, rule = { rate: 0.1, min: 50, max: 2000 }) {
  if (!rule.rate) return 0;
  return Math.min(rule.max, Math.max(rule.min, Math.round(amount * rule.rate / 100)));
}

const KEYWORDS = {
  food: ['coffee', 'قهوة', 'lunch', 'غدا', 'فطار', 'عشا', 'مطعم', 'اكل', 'أكل', 'kfc', 'talabat'],
  transport: ['uber', 'اوبر', 'أوبر', 'ميكروباص', 'تاكسي', 'مترو', 'قطر', 'مواصلات'],
  groceries: ['carrefour', 'كارفور', 'بقالة', 'سوبر', 'market'],
  bills: ['نت', 'internet', 'كهربا', 'موبايل', 'spotify', 'netflix'],
  study: ['جامعة', 'كتب', 'book', 'مصاريف']
};

export function guessCategory(text) {
  const words = String(text).toLowerCase().split(/[^\p{L}\p{N}]+/u);
  for (const [cat, keys] of Object.entries(KEYWORDS)) if (keys.some(k => words.includes(k))) return cat;
  return 'other';
}

const digits = s => s.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const NUM = String.raw`(\d[\d,]*(?:\.\d{1,2})?)`;

// "120 coffee" or "coffee 120"
export function parseQuick(text) {
  const t = latin(text).trim().replace(/(\d),(\d{1,2})(?![\d,])/g, '$1.$2');
  const m = t.match(new RegExp(NUM));
  if (!m) return null;
  const amount = toPiasters(m[1]);
  if (!amount) return null;
  const note = (t.slice(0, m.index) + t.slice(m.index + m[0].length)).trim();
  return { type: 'expense', amount, note, category: guessCategory(note) };
}

// Bank SMS: take the number next to a currency word, never the card digits or the date.
export function parseSms(text) {
  const t = digits(String(text));
  const cur = String.raw`(?:EGP|LE|جنيه(?:ا|اً)?|ج\.م)`;
  const m = t.match(new RegExp(`${cur}\\s*${NUM}`, 'i')) || t.match(new RegExp(`${NUM}\\s*${cur}`, 'i'));
  if (!m) return null;
  const amount = toPiasters(m[1]);
  if (!amount) return null;
  const income = /إيداع|ايداع|اضافة|إضافة|استلام|received|credited|deposit/i.test(t);
  const merchant = (t.match(/(?:لدى|عند|\bat\b)\s+([\p{L}\p{N}&' .-]{2,30}?)(?=\s+(?:يوم|في|بتاريخ|on)\b|\s+(?:يوم|في|بتاريخ)\s|[.,،]|$)/iu) || [])[1]?.trim() || '';
  return { type: income ? 'income' : 'expense', amount, note: merchant, category: income ? 'other' : guessCategory(merchant) };
}

export function addMonth(iso, day) {
  const [y, m] = iso.split('-').map(Number);
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(day, last))).toISOString().slice(0, 10);
}

export function summary({ accounts, txs, items, today }) {
  const bal = Object.fromEntries(accounts.map(a => [a.id, a.opening]));
  for (const t of txs) {
    if (t.type === 'income') bal[t.account] += t.amount;
    else if (t.type === 'expense') bal[t.account] -= t.amount;
    else if (t.type === 'move') bal[t.account] += t.amount; // signed: amana and debts, not income/spending
    else if (t.type === 'transfer') { bal[t.account] -= t.amount + t.fee; bal[t.to_account] += t.amount; }
  }
  const withBal = accounts.map(a => ({ ...a, balance: bal[a.id] }));
  const live = withBal.filter(a => !a.archived);
  const of = k => items.filter(i => i.kind === k);
  const total = live.filter(a => a.type !== 'credit').reduce((s, a) => s + a.balance, 0);
  const cardDue = live.filter(a => a.type === 'credit').reduce((s, a) => s + Math.max(0, -a.balance), 0);
  const horizon = new Date(Date.parse(today) + 30 * 864e5).toISOString().slice(0, 10);
  // every missed month is still owed, plus the next one if it falls inside the window
  const billDue = of('bill').reduce((s, b) => {
    let d = b.due, sum = 0;
    for (let i = 0; d < today && i < 60; i++, d = addMonth(d, b.day || Number(b.due.slice(8)))) sum += b.amount;
    return s + sum + (d <= horizon ? b.amount : 0);
  }, 0);
  const debtDue = of('debt').filter(d => d.direction === 'i_owe' && d.due && d.due <= horizon).reduce((s, d) => s + d.amount - d.paid, 0);
  const due = cardDue + billDue + debtDue;
  const savings = of('goal').reduce((s, g) => s + g.saved, 0);
  const reserved = of('reserve').reduce((s, r) => s + r.remaining, 0);
  const amana = of('amana').reduce((s, a) => s + a.remaining, 0);
  const available = total - due - savings - reserved - amana;
  const [y, m, d] = today.split('-').map(Number);
  const daysLeft = new Date(Date.UTC(y, m, 0)).getUTCDate() - d + 1;
  return { accounts: live, closed: withBal.filter(a => a.archived).map(a => ({ id: a.id, name: a.name })), total, due, savings, reserved, amana, available, daysLeft, perDay: Math.max(0, Math.floor(available / daysLeft)) };
}
