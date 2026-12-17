/* HJÄRTVALV – deterministisk, turbaserad spelmotor.
   Delas av webbläsaren och av lösaren i Node. */
(function (root) {
  'use strict';

  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // 0 upp, 1 höger, 2 ner, 3 vänster
  const ARROWS = { '^': 0, '>': 1, 'v': 2, '<': 3 };
  const EGG_TIME = 10;     // drag tills ett ägg kläcks (eller en flotte sjunker)
  const RESPAWN_TIME = 6;  // drag tills ett bortskjutet monster återvänder hem

  // Monstertecken i banfilerna
  const MONSTER_CHARS = {
    'w': { type: 'worm' },              // Mask: står still, ofarlig, kan skjutas till ägg
    'M': { type: 'eye' },               // Stirraren: står still, dödlig blick, immun mot skott
    'L': { type: 'sleeper' },           // Sömnis: följer dig, somnar bredvid dig
    'K': { type: 'skull' },             // Skalle: vaknar när alla hjärtan är tagna och jagar dig
    'u': { type: 'patrol', dir: 0 },    // Vaktöga: patrullerar, dödlig blick, immun
    'r': { type: 'patrol', dir: 1 },
    'd': { type: 'patrol', dir: 2 },
    'l': { type: 'patrol', dir: 3 },
  };

  const SHOOTABLE = { worm: true, sleeper: true, skull: true };
  const GAZERS = { eye: true, patrol: true };

  function parseLevel(def) {
    const rows = def.map;
    const h = rows.length, w = rows[0].length;
    const L = { w, h, t: [], chest: null, door: null, name: def.name };
    const s = {
      px: 0, py: 0, dir: 2, shots: def.shots || 0,
      hearts: [], blocks: [], mons: [],
      jewel: false, awake: false, dead: null, won: false, moves: 0,
    };
    for (let y = 0; y < h; y++) {
      if (rows[y].length !== w) throw new Error(def.name + ': rad ' + y + ' har fel längd');
      const line = [];
      for (let x = 0; x < w; x++) {
        const c = rows[y][x];
        let t = '.';
        if (c === '#' || c === 'T' || c === '~') t = c;
        else if (ARROWS[c] !== undefined) t = c;
        else if (c === 'C') { t = 'C'; L.chest = { x, y }; }
        else if (c === 'D') { t = 'D'; L.door = { x, y }; }
        else if (c === 'P') { s.px = x; s.py = y; }
        else if (c === 'H') s.hearts.push({ x, y, s: 0, got: false });
        else if (c === 'S') s.hearts.push({ x, y, s: 2, got: false });
        else if (c === 'B') s.blocks.push({ x, y });
        else if (MONSTER_CHARS[c]) {
          const m = MONSTER_CHARS[c];
          const st = m.type === 'skull' ? 'dorm' : 'on';
          s.mons.push({ type: m.type, x, y, hx: x, hy: y, dir: m.dir || 0, hd: m.dir || 0, st, t: 0, p: -1, a: 0 });
        } else if (c !== '.') throw new Error(def.name + ': okänt tecken ' + c);
        line.push(t);
      }
      L.t.push(line);
    }
    if (def.dir !== undefined) s.dir = def.dir;
    return { L, s };
  }

  function clone(s) {
    return {
      px: s.px, py: s.py, dir: s.dir, shots: s.shots,
      hearts: s.hearts.map(h => ({ x: h.x, y: h.y, s: h.s, got: h.got })),
      blocks: s.blocks.map(b => ({ x: b.x, y: b.y })),
      mons: s.mons.map(m => ({ type: m.type, x: m.x, y: m.y, hx: m.hx, hy: m.hy, dir: m.dir, hd: m.hd, st: m.st, t: m.t, p: m.p, a: m.a })),
      jewel: s.jewel, awake: s.awake, dead: s.dead, won: s.won, moves: s.moves,
    };
  }

  // ---------- hjälpfunktioner ----------
  function terr(L, x, y) { return (x < 0 || y < 0 || x >= L.w || y >= L.h) ? '#' : L.t[y][x]; }
  function blockAt(s, x, y) { for (let i = 0; i < s.blocks.length; i++) if (s.blocks[i].x === x && s.blocks[i].y === y) return i; return -1; }
  function present(m) { return m.st !== 'gone' && m.st !== 'vanished'; }
  function monAt(s, x, y) { for (let i = 0; i < s.mons.length; i++) { const m = s.mons[i]; if (present(m) && m.x === x && m.y === y) return i; } return -1; }
  function heartAt(s, x, y) { for (let i = 0; i < s.hearts.length; i++) { const h = s.hearts[i]; if (!h.got && h.x === x && h.y === y) return i; } return -1; }
  function allHearts(s) { for (const h of s.hearts) if (!h.got) return false; return true; }
  function heartsLeft(s) { let n = 0; for (const h of s.hearts) if (!h.got) n++; return n; }
  function canLeave(L, x, y, d) { const a = ARROWS[terr(L, x, y)]; return a === undefined || a === d; }
  function canEnter(L, x, y, d) { const a = ARROWS[terr(L, x, y)]; return a === undefined || a === d; }
  function isFloor(t) { return t === '.' || ARROWS[t] !== undefined; }

  // Kan ett knuffat föremål (block/ägg) hamna på (x,y)?
  function canPushInto(L, s, x, y, d, isEgg) {
    const t = terr(L, x, y);
    if (t === '~') return isEgg && monAt(s, x, y) < 0;
    if (!isFloor(t)) return false;
    if (!canEnter(L, x, y, d)) return false;
    if (blockAt(s, x, y) >= 0 || monAt(s, x, y) >= 0 || heartAt(s, x, y) >= 0) return false;
    if (s.px === x && s.py === y) return false;
    return true;
  }

  // Kan ett monster gå från (x,y) i riktning d?
  function monCanStep(L, s, m, d, allowPlayer) {
    const nx = m.x + DIRS[d][0], ny = m.y + DIRS[d][1];
    if (!canLeave(L, m.x, m.y, d)) return false;
    const t = terr(L, nx, ny);
    if (!isFloor(t)) return false;
    if (!canEnter(L, nx, ny, d)) return false;
    if (blockAt(s, nx, ny) >= 0 || monAt(s, nx, ny) >= 0) return false;
    if (s.px === nx && s.py === ny) return !!allowPlayer;
    return true;
  }

  // Jaktsteg: längsta axeln först, sedan den andra.
  function chaseDirs(m, px, py) {
    const dx = px - m.x, dy = py - m.y;
    const hd = dx > 0 ? 1 : dx < 0 ? 3 : -1;
    const vd = dy > 0 ? 2 : dy < 0 ? 0 : -1;
    const out = [];
    if (Math.abs(dx) >= Math.abs(dy)) { if (hd >= 0) out.push(hd); if (vd >= 0) out.push(vd); }
    else { if (vd >= 0) out.push(vd); if (hd >= 0) out.push(hd); }
    return out;
  }

  function hatchState(s, m) {
    if (m.type === 'skull') return s.awake ? 'on' : 'dorm';
    return 'on';
  }

  function adjacent(ax, ay, bx, by) { return Math.abs(ax - bx) + Math.abs(ay - by) === 1; }

  // Skallen bestämmer sitt nästa steg i förväg, så att spelaren kan se det.
  // a = 1 betyder att målrutan är spelarens ruta: står spelaren kvar blir hen tagen.
  function planSkull(L, s, m) {
    m.p = -1; m.a = 0;
    for (const d of chaseDirs(m, s.px, s.py)) {
      if (monCanStep(L, s, m, d, true)) {
        m.p = d;
        m.a = (m.x + DIRS[d][0] === s.px && m.y + DIRS[d][1] === s.py) ? 1 : 0;
        return;
      }
    }
  }

  // Strålens väg för en blick; returnerar true om spelaren syns.
  function gazeHits(L, s, m, ev) {
    for (let d = 0; d < 4; d++) {
      let x = m.x, y = m.y;
      for (;;) {
        x += DIRS[d][0]; y += DIRS[d][1];
        if (s.px === x && s.py === y) { ev.push({ e: 'gaze', from: { x: m.x, y: m.y }, to: { x, y } }); return true; }
        const t = terr(L, x, y);
        if (t === '#' || t === 'C' || t === 'D') break;
        if (blockAt(s, x, y) >= 0 || monAt(s, x, y) >= 0) break;
      }
    }
    return false;
  }

  function die(s, why, ev) { if (!s.dead) { s.dead = why; ev.push({ e: 'die', why }); } }

  function takeJewel(s, ev) {
    s.jewel = true;
    for (const m of s.mons) if (present(m) || m.st === 'gone') m.st = 'vanished';
    ev.push({ e: 'jewel' });
  }

  function collectHeart(s, i, ev) {
    const h = s.hearts[i];
    h.got = true;
    s.shots += h.s;
    ev.push({ e: 'heart', x: h.x, y: h.y, shots: h.s });
    if (allHearts(s)) { ev.push({ e: 'chest' }); s.wake = true; }
  }

  // ---------- spelarens handlingar ----------
  function tryMove(L, s, d, ev) {
    s.dir = d;
    const dx = DIRS[d][0], dy = DIRS[d][1];
    const nx = s.px + dx, ny = s.py + dy;
    if (!canLeave(L, s.px, s.py, d)) { ev.push({ e: 'bump' }); return false; }
    const t = terr(L, nx, ny);
    if (t === 'D') {
      if (!s.jewel) { ev.push({ e: 'bump' }); return false; }
      s.px = nx; s.py = ny; s.won = true; ev.push({ e: 'win' }); return true;
    }
    if (t === 'C') {
      if (!allHearts(s)) { ev.push({ e: 'bump' }); return false; }
      s.px = nx; s.py = ny;
      if (!s.jewel) takeJewel(s, ev);
      ev.push({ e: 'move' });
      return true;
    }
    if (t === '#' || t === 'T') { ev.push({ e: 'bump' }); return false; }
    if (!canEnter(L, nx, ny, d)) { ev.push({ e: 'bump' }); return false; }
    const mi = monAt(s, nx, ny);
    if (t === '~') {
      if (mi >= 0 && s.mons[mi].st === 'raft') { s.px = nx; s.py = ny; ev.push({ e: 'move' }); return true; }
      ev.push({ e: 'bump' }); return false;
    }
    const bi = blockAt(s, nx, ny);
    const isEgg = mi >= 0 && s.mons[mi].st === 'egg';
    if (bi >= 0 || isEgg) {
      const tx = nx + dx, ty = ny + dy;
      if (!canLeave(L, nx, ny, d) || !canPushInto(L, s, tx, ty, d, isEgg)) { ev.push({ e: 'bump' }); return false; }
      if (bi >= 0) { s.blocks[bi].x = tx; s.blocks[bi].y = ty; ev.push({ e: 'push' }); }
      else {
        const m = s.mons[mi]; m.x = tx; m.y = ty;
        if (terr(L, tx, ty) === '~') { m.st = 'raft'; ev.push({ e: 'splash', x: tx, y: ty }); }
        else ev.push({ e: 'push' });
      }
      s.px = nx; s.py = ny;
      return true;
    }
    if (mi >= 0) { ev.push({ e: 'bump' }); return false; }
    s.px = nx; s.py = ny;
    ev.push({ e: 'move' });
    const hi = heartAt(s, nx, ny);
    if (hi >= 0) collectHeart(s, hi, ev);
    return true;
  }

  function shoot(L, s, ev) {
    if (s.shots <= 0) { ev.push({ e: 'noshots' }); return false; }
    s.shots--;
    const dx = DIRS[s.dir][0], dy = DIRS[s.dir][1];
    let x = s.px, y = s.py;
    for (;;) {
      x += dx; y += dy;
      const t = terr(L, x, y);
      if (t === '#' || t === 'C' || t === 'D') { ev.push({ e: 'shot', to: { x, y }, hit: 'wall' }); break; }
      if (blockAt(s, x, y) >= 0) { ev.push({ e: 'shot', to: { x, y }, hit: 'wall' }); break; }
      const mi = monAt(s, x, y);
      if (mi >= 0) {
        const m = s.mons[mi];
        if (m.st === 'egg' || m.st === 'raft') {
          m.st = 'gone'; m.t = RESPAWN_TIME;
          ev.push({ e: 'shot', to: { x, y }, hit: 'eggaway' });
        } else if (SHOOTABLE[m.type]) {
          m.st = 'egg'; m.t = EGG_TIME; m.p = -1; m.a = 0;
          ev.push({ e: 'shot', to: { x, y }, hit: 'egg' });
        } else ev.push({ e: 'shot', to: { x, y }, hit: 'immune' });
        break;
      }
    }
    return true;
  }

  // ---------- en tur för världen ----------
  function worldTick(L, s, ev) {
    s.moves++;
    if (s.won || s.jewel) { s.wake = false; return; }

    // ägg, flottar och återvändande monster
    for (const m of s.mons) {
      if (m.st === 'egg' || m.st === 'raft') {
        m.t--;
        if (m.t <= 0) {
          if (m.st === 'raft') {
            if (s.px === m.x && s.py === m.y) die(s, 'drown', ev);
            m.st = 'gone'; m.t = RESPAWN_TIME;
            ev.push({ e: 'sink', x: m.x, y: m.y });
          } else {
            m.st = hatchState(s, m); m.dir = m.hd;
            ev.push({ e: 'hatch', x: m.x, y: m.y });
          }
        }
      } else if (m.st === 'gone') {
        if (m.t > 0) m.t--;
        if (m.t <= 0) {
          const free = !(s.px === m.hx && s.py === m.hy) && blockAt(s, m.hx, m.hy) < 0 && monAt(s, m.hx, m.hy) < 0;
          if (free) { m.x = m.hx; m.y = m.hy; m.dir = m.hd; m.st = hatchState(s, m); ev.push({ e: 'respawn', x: m.x, y: m.y }); }
        }
      }
    }
    if (s.dead) return;

    // monster rör sig
    for (const m of s.mons) {
      if (m.st !== 'on') continue;
      if (m.type === 'sleeper') {
        if (adjacent(m.x, m.y, s.px, s.py)) { m.st = 'sleep'; ev.push({ e: 'sleep', x: m.x, y: m.y }); continue; }
        for (const d of chaseDirs(m, s.px, s.py)) {
          if (monCanStep(L, s, m, d, false)) { m.x += DIRS[d][0]; m.y += DIRS[d][1]; m.dir = d; break; }
        }
        if (adjacent(m.x, m.y, s.px, s.py)) { m.st = 'sleep'; ev.push({ e: 'sleep', x: m.x, y: m.y }); }
      } else if (m.type === 'skull') {
        // Skallen går till rutan den markerade förra draget.
        if (m.p >= 0) {
          const tx = m.x + DIRS[m.p][0], ty = m.y + DIRS[m.p][1];
          if (s.px === tx && s.py === ty) {
            // Siktade den på dig och du stod kvar tar den dig.
            // Klev du själv in i dess väg stannar den bara.
            if (m.a) { m.x = tx; m.y = ty; m.dir = m.p; die(s, 'skull', ev); return; }
          } else if (monCanStep(L, s, m, m.p, false)) { m.x = tx; m.y = ty; m.dir = m.p; }
        }
      } else if (m.type === 'patrol') {
        let d = m.dir;
        if (!monCanStep(L, s, m, d, false)) { d = (d + 2) % 4; m.dir = d; }
        if (monCanStep(L, s, m, d, false)) { m.x += DIRS[d][0]; m.y += DIRS[d][1]; }
      }
    }

    // skallarna vaknar efter sista hjärtat (rör sig från nästa tur)
    if (s.wake) {
      s.wake = false; s.awake = true;
      for (const m of s.mons) if (m.type === 'skull' && m.st === 'dorm') { m.st = 'on'; ev.push({ e: 'wake', x: m.x, y: m.y }); }
    }

    // vakna skallar väljer och visar sitt nästa steg
    for (const m of s.mons) {
      if (m.type !== 'skull') continue;
      if (m.st === 'on') planSkull(L, s, m); else { m.p = -1; m.a = 0; }
    }

    // blickar
    for (const m of s.mons) {
      if (m.st === 'on' && GAZERS[m.type] && gazeHits(L, s, m, ev)) { die(s, 'gaze', ev); return; }
    }
  }

  // action: 0..3 = gå, 4 = skjut, 5 = vänta (stå still ett drag). Returnerar {s, ticked, ev}
  function step(L, s0, action) {
    const s = clone(s0);
    const ev = [];
    if (s.dead || s.won) return { s, ticked: false, ev };
    let acted;
    if (action === 4) acted = shoot(L, s, ev);
    else if (action === 5) { acted = true; ev.push({ e: 'wait' }); }
    else acted = tryMove(L, s, action, ev);
    if (acted) worldTick(L, s, ev);
    return { s, ticked: acted, ev };
  }

  const api = {
    DIRS, ARROWS, EGG_TIME, RESPAWN_TIME, MONSTER_CHARS,
    parseLevel, clone, step, terr, blockAt, monAt, heartAt, allHearts, heartsLeft, present,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Engine = api;
})(this);
