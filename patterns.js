const body = x => Math.abs(x.c - x.o);
const green = x => x.c > x.o, red = x => x.c < x.o;
const upper = x => x.h - Math.max(x.o, x.c), lower = x => Math.min(x.o, x.c) - x.l;
// Return: [naam, direction(+1 buy, -1 sell, 0 indecision), strength]
function detect(k) {
  const [a, b, c] = k.slice(-3), out = [];
  const range = c.h - c.l || 1e-9;
  const drift = k[k.length - 2].c - k[Math.max(0, k.length - 7)].c;
  if (body(c) / range < 0.1) out.push(['Doji', 0, 0]);
  if (green(c) && red(b) && c.c >= b.o && c.o <= b.c && body(c) > body(b)) out.push(['Bullish Engulfing', 1, 1]);
  if (red(c) && green(b) && c.o >= b.c && c.c <= b.o && body(c) > body(b)) out.push(['Bearish Engulfing', -1, 1]);
  if (lower(c) > 2 * body(c) && upper(c) < body(c) && drift < 0) out.push(['Hammer', 1, 0.8]);
  if (upper(c) > 2 * body(c) && lower(c) < body(c) && drift > 0) out.push(['Shooting Star', -1, 0.8]);
  if (red(a) && body(b) < body(a) * 0.4 && green(c) && c.c > (a.o + a.c) / 2) out.push(['Morning Star', 1, 1]);
  if (green(a) && body(b) < body(a) * 0.4 && red(c) && c.c < (a.o + a.c) / 2) out.push(['Evening Star', -1, 1]);
  if ([a, b, c].every(green) && b.c > a.c && c.c > b.c) out.push(['Three White Soldiers', 1, 0.7]);
  if ([a, b, c].every(red) && b.c < a.c && c.c < b.c) out.push(['Three Black Crows', -1, 0.7]);
  return out;
}
module.exports = { detect };
