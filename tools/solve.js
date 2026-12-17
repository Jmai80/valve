// Lösare för Hjärtvalv. Bevisar att en bana går att klara och mäter minsta antal drag.
//   node tools/solve.js            alla banor
//   node tools/solve.js 4          bara bana 4
//   node tools/solve.js 4 astar    viktad A* (snabbare på stora banor, inte garanterat kortast)
// Handlingar: 0–3 gå, 4 skjut, 5 vänta. Vändning mot vägg kostar 0 drag.
const E = require('../src/engine.js');

const NAMES = ['U', 'R', 'D', 'L', '*', '.'];

function key(s) {
  let k = s.px + ',' + s.py + ',' + (s.shots > 0 ? s.dir : 0) + ',' + s.shots + ',' + (s.jewel ? 1 : 0) + '|';
  for (const h of s.hearts) k += h.got ? '1' : '0';
  k += '|';
  const bs = s.blocks.map(b => b.x * 100 + b.y).sort((a, b) => a - b);
  k += bs.join(',') + '|';
  for (const m of s.mons) k += m.st[0] + m.st[1] + m.x + ',' + m.y + ',' + (m.type === 'patrol' ? m.dir : 0) + ',' + m.t + ',' + m.p + m.a + ';';
  return k;
}

function trace(seen, k) {
  const acts = [];
  while (seen.get(k).prev !== null) { const n = seen.get(k); acts.push(n.act); k = n.prev; }
  return acts.reverse();
}

// Bredden först (vändningar = 0 kostnad, expanderas på samma nivå). Ger kortaste lösningen.
function solve(def, opts = {}) {
  const { L, s } = E.parseLevel(def);
  const maxStates = opts.maxStates || 6e6;
  const seen = new Map();
  const k0 = key(s);
  seen.set(k0, { prev: null, act: null });
  let front = [s], frontK = [k0], cost = 0, total = 1;
  while (front.length) {
    const next = [], nextK = [];
    for (let i = 0; i < front.length; i++) {
      const cur = front[i], ck = frontK[i];
      for (let a = 0; a < 6; a++) {
        const r = E.step(L, cur, a);
        if (r.s.dead) continue;
        const nk = key(r.s);
        if (seen.has(nk)) continue;
        if (!r.ticked && nk === ck) continue;
        seen.set(nk, { prev: ck, act: a });
        total++;
        if (r.s.won) return { ok: true, moves: cost + 1, path: trace(seen, nk), states: total };
        if (r.ticked) { next.push(r.s); nextK.push(nk); } else { front.push(r.s); frontK.push(nk); }
      }
      if (total > maxStates) return { ok: false, reason: 'för många tillstånd', states: total };
    }
    front = next; frontK = nextK; cost++;
  }
  return { ok: false, reason: 'olösbar', states: total };
}

function heuristic(L, s) {
  const md = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
  if (s.jewel) return md(s.px, s.py, L.door.x, L.door.y);
  const left = s.hearts.filter(h => !h.got);
  const c = L.chest;
  if (!left.length) return md(s.px, s.py, c.x, c.y) + md(c.x, c.y, L.door.x, L.door.y);
  let far = 0, toChest = Infinity;
  for (const h of left) { far = Math.max(far, md(s.px, s.py, h.x, h.y)); toChest = Math.min(toChest, md(h.x, h.y, c.x, c.y)); }
  return far + toChest + md(c.x, c.y, L.door.x, L.door.y);
}

class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(p, v) { const a = this.a; a.push([p, v]); let i = a.length - 1; while (i > 0) { const j = (i - 1) >> 1; if (a[j][0] <= a[i][0]) break; [a[i], a[j]] = [a[j], a[i]]; i = j; } }
  pop() { const a = this.a, top = a[0], last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[i], a[m]] = [a[m], a[i]]; i = m; } } return top[1]; }
}

function astar(def, w = 1.5, maxStates = 8e6) {
  const { L, s } = E.parseLevel(def);
  const seen = new Map();
  const k0 = key(s);
  seen.set(k0, { prev: null, act: null, g: 0 });
  const heap = new Heap();
  heap.push(w * heuristic(L, s), { s, k: k0, g: 0 });
  let total = 1;
  while (heap.size) {
    const { s: cur, k: ck, g } = heap.pop();
    if (seen.get(ck).g < g) continue;
    for (let a = 0; a < 6; a++) {
      const r = E.step(L, cur, a);
      if (r.s.dead) continue;
      const nk = key(r.s);
      const ng = g + (r.ticked ? 1 : 0);
      const old = seen.get(nk);
      if (old && old.g <= ng) continue;
      seen.set(nk, { prev: ck, act: a, g: ng });
      total++;
      if (r.s.won) return { ok: true, moves: ng, path: trace(seen, nk), states: total };
      heap.push(ng + w * heuristic(L, r.s), { s: r.s, k: nk, g: ng });
    }
    if (total > maxStates) return { ok: false, reason: 'för många tillstånd', states: total };
  }
  return { ok: false, reason: 'olösbar', states: total };
}

// Spelar upp en lösning och kontrollerar att den vinner.
function verify(def, path) {
  const { L, s } = E.parseLevel(def);
  let cur = s;
  for (const a of path) { cur = E.step(L, cur, a).s; if (cur.dead) return false; }
  return cur.won;
}

module.exports = { solve, astar, verify, key, NAMES };

if (require.main === module) {
  const levels = require('../src/levels.js');
  const only = process.argv[2] ? [parseInt(process.argv[2], 10) - 1] : levels.map((_, i) => i);
  const useA = process.argv[3] === 'astar';
  for (const i of only) {
    const t0 = Date.now();
    const r = useA ? astar(levels[i]) : solve(levels[i]);
    const ok = r.ok && verify(levels[i], r.path);
    console.log(`Bana ${i + 1} (${levels[i].name}): ${ok ? 'LÖSBAR' : 'EJ LÖST – ' + (r.reason || 'verifiering misslyckades')}  drag=${r.moves || '-'}${useA ? ' (A*)' : ''}  tillstånd=${r.states}  ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    if (r.ok) console.log('  ' + r.path.map(a => NAMES[a]).join(''));
  }
}
