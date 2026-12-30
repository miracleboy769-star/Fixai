const ALIAS = { GOLD: 'XAU/USD', SILVER: 'XAG/USD', 'BRENT OIL': 'XBR/USD', 'WTI OIL': 'WTI/USD', BITCOIN: 'BTC/USD', ETHEREUM: 'ETH/USD' };
const cache = new Map();
function toSymbol(pair) {
  const name = String(pair).replace(/ OTC$/, '');
  const s = ALIAS[name] || name;
  if (!/^[A-Z]{3}\/[A-Z]{3}$/.test(s)) throw new Error('Invalid asset');
  return s;
}
async function candles(symbol, interval) {
  const key = symbol + interval, hit = cache.get(key);
  if (hit && Date.now() - hit.at < 20000) return hit.data;
  const q = new URLSearchParams({ symbol, interval, outputsize: '1500', timezone: 'UTC', order: 'ASC', apikey: process.env.TWELVE_DATA_API_KEY });
  const res = await fetch('https://api.twelvedata.com/time_series?' + q, { signal: AbortSignal.timeout(10000) });
  const j = await res.json();
  if (j.status === 'error' || !j.values) throw new Error(j.message || 'Data unavailable');
  const data = j.values.map(v => ({ t: Date.parse(v.datetime.replace(' ', 'T') + 'Z'), o: +v.open, h: +v.high, l: +v.low, c: +v.close }));
  cache.set(key, { at: Date.now(), data });
  return data;
}
module.exports = { candles, toSymbol };
