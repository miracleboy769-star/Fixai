const last = a => a[a.length - 1];
const avg = a => a.reduce((s, x) => s + x, 0) / a.length;
function ema(v, n) { const k = 2 / (n + 1); let p = v[0]; return v.map(x => (p = x * k + p * (1 - k))); }
function rsi(c, n = 14) {
  let g = 0, l = 0;
  for (let i = 1; i < c.length; i++) {
    const d = c[i] - c[i - 1], m = i <= n ? i : n;
    g += (Math.max(d, 0) - g) / m; l += (Math.max(-d, 0) - l) / m;
  }
  return l === 0 ? (g === 0 ? 50 : 100) : 100 - 100 / (1 + g / l);
}
function macd(c) {
  const slow = ema(c, 26), line = ema(c, 12).map((x, i) => x - slow[i]), sig = ema(line, 9);
  const hist = line.map((x, i) => x - sig[i]);
  return { line: last(line), hist: last(hist), prev: hist[hist.length - 2] };
}
function stochastic(k, n = 14) {
  const w = k.slice(-n), hi = Math.max(...w.map(x => x.h)), lo = Math.min(...w.map(x => x.l));
  return hi === lo ? 50 : ((last(k).c - lo) / (hi - lo)) * 100;
}
function bollinger(c, n = 20) {
  const w = c.slice(-n), mid = avg(w), sd = Math.sqrt(avg(w.map(x => (x - mid) ** 2)));
  return { mid, up: mid + 2 * sd, low: mid - 2 * sd };
}
const trueRange = (k, i) => Math.max(k[i].h - k[i].l, Math.abs(k[i].h - k[i - 1].c), Math.abs(k[i].l - k[i - 1].c));
const atr = (k, n = 14) => avg(k.slice(-n).map((_, j) => trueRange(k, k.length - n + j)));
function adx(k, n = 14) {
  let tr = 0, p = 0, m = 0, a = 0, pdi = 0, mdi = 0;
  for (let i = 1; i < k.length; i++) {
    const up = k[i].h - k[i - 1].h, dn = k[i - 1].l - k[i].l;
    tr += (trueRange(k, i) - tr) / n;
    p += ((up > dn && up > 0 ? up : 0) - p) / n;
    m += ((dn > up && dn > 0 ? dn : 0) - m) / n;
    pdi = tr ? (100 * p) / tr : 0; mdi = tr ? (100 * m) / tr : 0;
    a += ((pdi + mdi ? (100 * Math.abs(pdi - mdi)) / (pdi + mdi) : 0) - a) / n;
  }
  return { adx: a, pdi, mdi };
}
// Support/Resistance: swing pivots (2 candle dono taraf)
function levels(k) {
  const s = [], r = [], price = last(k).c;
  for (let i = 2; i < k.length - 2; i++) {
    const w = k.slice(i - 2, i + 3);
    if (k[i].l === Math.min(...w.map(x => x.l))) s.push(k[i].l);
    if (k[i].h === Math.max(...w.map(x => x.h))) r.push(k[i].h);
  }
  const all = [...s, ...r];
  return {
    support: all.filter(x => x < price).sort((a, b) => b - a)[0] ?? null,
    resistance: all.filter(x => x > price).sort((a, b) => a - b)[0] ?? null,
    swingHighs: r.slice(-2), swingLows: s.slice(-2)
  };
}
module.exports = { last, ema, rsi, macd, stochastic, bollinger, atr, adx, levels };
