// Analyserar hur förlåtande en bana är: går igenom alla nåbara lägen och märker
// vilka som fortfarande går att vinna.
//   node tools/analyze.js 8
// Mått:
//   lägen        alla nåbara lägen (dödsfall räknas inte)
//   döda lägen   lägen som går att nå men inte längre går att vinna
//   fällor       drag i lösningen där minst ett annat drag förstör banan
//   timers       om lösningen använder ägg (som har nedräkning)
const E = require('../src/engine.js');
const { key } = require('./solve.js');

function analyze(def, cap = 600000) {
  const { L, s } = E.parseLevel(def);
  const ids = new Map(), states = [];
  const add = st => { const k = key(st); let id = ids.get(k); if (id === undefined) { id = states.length; ids.set(k, id); states.push(st); } return id; };
  add(s);
  const A = 6, edges = [];
  for (let i = 0; i < states.length; i++) {
    if (states.length > cap) return { ok: false, reason: 'för många lägen', states: states.length };
    const st = states[i];
    for (let a = 0; a < A; a++) {
      const r = E.step(L, st, a);
      let to;
      if (r.s.dead) to = -1; else if (r.s.won) to = -2; else { to = add(r.s); if (to === i) to = -3; }
      edges.push(to);
    }
  }
  const n = states.length;
  // baklänges: vilka lägen kan nå vinst?
  const win = new Uint8Array(n);
  const rev = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++) for (let a = 0; a < A; a++) { const to = edges[i * A + a]; if (to >= 0) rev[to].push(i); else if (to === -2) win[i] = 1; }
  const q = []; for (let i = 0; i < n; i++) if (win[i]) q.push(i);
  while (q.length) { const v = q.pop(); for (const u of rev[v]) if (!win[u]) { win[u] = 1; q.push(u); } }
  if (!win[0]) return { ok: false, reason: 'olösbar', states: n };
  // kortaste lösning (bredden först genom vinnbara lägen)
  const dist = new Int32Array(n).fill(-1), par = new Int32Array(n).fill(-1), pact = new Int8Array(n);
  dist[0] = 0; let front = [0], goal = -1, goalAct = -1;
  while (front.length && goal < 0) {
    const nx = [];
    for (const v of front) for (let a = 0; a < A; a++) {
      const to = edges[v * A + a];
      if (to === -2) { goal = v; goalAct = a; break; }
      if (to >= 0 && dist[to] < 0) { dist[to] = dist[v] + 1; par[to] = v; pact[to] = a; nx.push(to); }
    }
    front = nx;
  }
  const path = [goalAct], chain = [goal];
  for (let v = goal; par[v] >= 0; v = par[v]) { path.push(pact[v]); chain.push(par[v]); }
  path.reverse(); chain.reverse();
  let dead = 0; for (let i = 0; i < n; i++) if (!win[i]) dead++;
  let traps = 0;
  for (const v of chain) { let t = false; for (let a = 0; a < A; a++) { const to = edges[v * A + a]; if (to >= 0 && !win[to]) t = true; } if (t) traps++; }
  let usesEggs = false;
  { let c = s; for (const a of path) { const r = E.step(L, c, a); c = r.s; if (r.ev.some(e => e.hit === 'egg' || e.e === 'splash')) usesEggs = true; } }
  return { ok: true, moves: path.length, states: n, dead, deadShare: dead / n, traps, pathLen: chain.length, usesEggs, path };
}
module.exports = { analyze };

if (require.main === module) {
  const levels = require('../src/levels.js');
  const which = process.argv[2] ? [parseInt(process.argv[2], 10) - 1] : levels.map((_, i) => i);
  for (const i of which) {
    const t0 = Date.now(); const r = analyze(levels[i]);
    if (!r.ok) { console.log(`Bana ${i + 1} (${levels[i].name}): ${r.reason} (${r.states})`); continue; }
    console.log(`Bana ${i + 1} (${levels[i].name}): drag ${r.moves} | lägen ${r.states} | döda ${(100 * r.deadShare).toFixed(0)} % | fällor längs lösningen ${r.traps} av ${r.pathLen} | ägg/timers: ${r.usesEggs ? 'ja' : 'nej'} | ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
}
