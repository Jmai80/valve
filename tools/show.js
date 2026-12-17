// Visar en bana som text och spelar upp lösarens lösning.
//   node tools/show.js 4        visa varje drag
//   node tools/show.js 4 5      visa vart femte drag
//   node tools/show.js 4 5 astar
const E = require('../src/engine.js');

function render(L, s) {
  const out = [];
  for (let y = 0; y < L.h; y++) {
    let line = '';
    for (let x = 0; x < L.w; x++) {
      let c = L.t[y][x];
      if (c === 'C') c = E.allHearts(s) ? (s.jewel ? 'c' : 'J') : 'C';
      if (c === 'D') c = s.jewel ? 'O' : 'D';
      const hi = E.heartAt(s, x, y); if (hi >= 0) c = s.hearts[hi].s ? 'S' : 'H';
      if (E.blockAt(s, x, y) >= 0) c = 'B';
      const mi = E.monAt(s, x, y);
      if (mi >= 0) {
        const m = s.mons[mi];
        c = { worm: 'w', eye: 'M', sleeper: 'L', skull: 'K', patrol: 'p' }[m.type];
        if (m.st === 'egg') c = '0'; if (m.st === 'raft') c = 'Ø'; if (m.st === 'sleep') c = 'z'; if (m.st === 'dorm') c = 'k';
      }
      if (s.px === x && s.py === y) c = '@';
      line += c;
    }
    out.push(line);
  }
  return out.join('\n');
}

function replay(def, path, every) {
  const { L, s } = E.parseLevel(def);
  let cur = s;
  console.log(render(L, cur));
  path.forEach((a, i) => {
    const r = E.step(L, cur, a);
    cur = r.s;
    if (i % every === every - 1 || i === path.length - 1) {
      console.log(`\n#${i + 1} ${'URDL*.'[a]} drag=${cur.moves} skott=${cur.shots} ${r.ev.map(e => e.e).join(',')}`);
      console.log(render(L, cur));
    }
  });
  return cur;
}
module.exports = { render, replay };

if (require.main === module) {
  const levels = require('../src/levels.js');
  const { solve, astar } = require('./solve.js');
  const i = parseInt(process.argv[2], 10) - 1;
  const every = parseInt(process.argv[3] || '1', 10);
  const r = process.argv[4] === 'astar' ? astar(levels[i]) : solve(levels[i]);
  console.log(r.ok ? 'drag ' + r.moves : r.reason);
  if (r.ok) replay(levels[i], r.path, every);
}
