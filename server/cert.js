// Certificate and card date math, shared by the server and the form preview. Money is in piasters.
export function addMonths(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}

export function nextDayOfMonth(day, today) {
  const [y, m] = today.split('-').map(Number);
  for (let i = 0; i < 2; i++) {
    const last = new Date(Date.UTC(y, m + i, 0)).getUTCDate();
    const date = new Date(Date.UTC(y, m - 1 + i, Math.min(day, last))).toISOString().slice(0, 10);
    if (date >= today) return date;
  }
}

// freq = months between payouts (1, 3, 6, 12), or 0 for one payout at maturity. Simple interest, no compounding.
export function certDates({ start, end, freq, first }) {
  if (!freq) return [end];
  const dates = [], base = first || addMonths(start, freq);
  for (let i = 0, d = base; d <= end && i < 600; d = addMonths(base, ++i * freq)) dates.push(d);
  return dates;
}

export function certInfo({ amount, rate, start, end, freq, first, payout }, today) {
  let months = 0;
  while (months < 600 && addMonths(start, months + 1) <= end) months++;
  const yearly = amount * rate / 100;
  const dates = certDates({ start, end, freq, first });
  const each = payout || Math.round(yearly * (freq || months) / 12);
  return { each, count: dates.length, total: each * dates.length, next: dates.find(d => d >= today) || null };
}
