const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
// .env optional hai: Render par Environment variables use hote hain
const envFile = path.join(__dirname, '.env');
for (const line of (fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8') : '').split(/\r?\n/)) {
  const i = line.indexOf('=');
  if (i > 0 && !process.env[line.slice(0, i)]) process.env[line.slice(0, i)] = line.slice(i + 1).trim();
}
process.env.KEY_SALT ||= 'AYUSH_TRADER_VIP_PRIVATE_2026::';
process.env.KEY_HASH ||= '18d6d846c0918e6811719d2977d6bb6e47571cd8b20bece29a024907b12ce5cd';
if (!process.env.TWELVE_DATA_API_KEY) console.warn('TWELVE_DATA_API_KEY set nahi hai: Render > Environment me daalein');
const { candles, toSymbol } = require('./data');
const { analyze, backtest, aggregate } = require('./strategies');
const sessions = new Set();

// File disk par same rehti hai; bhejte waqt key hash hata ke bridge jodte hain
const page = () => fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8')
  .replace(/(PRIVATE_KEY_(?:SALT|HASH) = )"[^"]*"/g, '$1""')
  .replace(/<\/body>(?![\s\S]*<\/body>)/, '<script src="/bridge.js"></script>\n</body>');

async function signal(pair, tf) {
  if (!process.env.TWELVE_DATA_API_KEY) throw new Error('Server par API key set nahi hai');
  const m = /^(\d+)(s|m)$/.exec(tf || '');
  if (!m) throw new Error('Invalid timeframe');
  const sec = +m[1] * (m[2] === 'm' ? 60 : 1), min = Math.max(1, Math.round(sec / 60));
  const native = min === 5 || min === 15;
  const interval = native ? `${min}min` : '1min', size = native ? min : 1;
  let raw = await candles(toSymbol(pair), interval);
  raw = raw.filter(x => x.t + size * 60000 <= Date.now()); // adhoori candle hatao
  const k = native || min === 1 ? raw : aggregate(raw, min);
  if (k.length < 120) throw new Error('Not enough candle data');
  const a = analyze(k.slice(-300)), end = k[k.length - 1];
  const stale = Date.now() - end.t > (min * 3 + 5) * 60000;
  if (stale) a.direction = 'WAIT';
  const warnings = [];
  if (pair.endsWith(' OTC')) warnings.push('OTC broker ka apna price hai. Ye sirf real market reference hai.');
  if (sec < 60) warnings.push('Data 1 minute ka hai, seconds expiry ke liye reliable nahi.');
  if (stale) warnings.push('Market band ya data purana hai.');
  if (a.spike) warnings.push('Achanak bada move (news?), trade avoid karein.');
  return { ...a, price: end.c, candleTime: end.t, backtest: backtest(k, 1), warnings, candles: k.slice(-30) };
}

function readBody(req) {
  return new Promise(resolve => {
    let s = '';
    req.on('data', d => { s += d; if (s.length > 1000) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(s)); } catch { resolve({}); } });
  });
}
const tries = new Map();
http.createServer(async (req, res) => {
  const send = (code, body, type = 'application/json') => {
    res.writeHead(code, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(type === 'application/json' ? JSON.stringify(body) : body);
  };
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/' || url.pathname === '/index.html') return send(200, page(), 'text/html');
    if (url.pathname === '/bridge.js') return send(200, fs.readFileSync(path.join(__dirname, 'bridge.js')), 'text/javascript');
    if (url.pathname === '/api/unlock' && req.method === 'POST') {
      const ip = req.socket.remoteAddress, t = tries.get(ip) || { n: 0, at: Date.now() };
      if (Date.now() - t.at > 60000) Object.assign(t, { n: 0, at: Date.now() });
      tries.set(ip, t);
      if (++t.n > 10) return send(429, { error: 'Too many attempts, 1 minute ruko' });
      const { key } = await readBody(req);
      const hash = crypto.createHash('sha256').update(process.env.KEY_SALT + String(key).toLowerCase()).digest('hex');
      if (hash !== process.env.KEY_HASH) return send(401, { error: 'Invalid Private Key!' });
      const token = crypto.randomBytes(24).toString('hex');
      sessions.add(token);
      return send(200, { token });
    }
    if (url.pathname === '/api/signal') {
      if (!sessions.has(req.headers['x-token'])) return send(401, { error: 'Bot dobara unlock karein' });
      return send(200, await signal(url.searchParams.get('pair') || '', url.searchParams.get('tf')));
    }
    send(404, { error: 'Not found' });
  } catch (e) {
    send(502, { error: String(e.message).replaceAll(process.env.TWELVE_DATA_API_KEY || 'NO_KEY', '***') });
  }
}).listen(process.env.PORT || 3000, () => console.log('AYUSH AI BOT: http://localhost:' + (process.env.PORT || 3000)));
