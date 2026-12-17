/* Pixelsprites ritade i kod (16×16) med automatisk kontur. */
(function (root) {
  'use strict';
  const S = 16;
  const INK = '#1e1430';

  function hex(c) {
    const n = parseInt(c.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
  }

  function make(paint, outline = INK, size = S) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const img = g.createImageData(size, size);
    const d = img.data;
    const P = {
      set(x, y, col) {
        x = Math.floor(x); y = Math.floor(y);
        if (x < 0 || y < 0 || x >= size || y >= size) return;
        const [r, gg, b, a] = hex(col), i = (y * size + x) * 4;
        d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = a;
      },
      clear(x, y) { if (x < 0 || y < 0 || x >= size || y >= size) return; d[(y * size + x) * 4 + 3] = 0; },
      on(x, y) { return x >= 0 && y >= 0 && x < size && y < size && d[(y * size + x) * 4 + 3] > 0; },
      rect(x, y, w, h, col) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) P.set(i, j, col); },
      ellipse(cx, cy, rx, ry, col, test) {
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
          const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
          if (dx * dx + dy * dy <= 1 && (!test || test(x, y))) P.set(x, y, col);
        }
      },
      circle(cx, cy, r, col, test) { P.ellipse(cx, cy, r, r, col, test); },
      // klot med skugga nere till höger och ljuspunkt uppe till vänster
      ball(cx, cy, rx, ry, base, shade, light) {
        P.ellipse(cx, cy, rx, ry, base);
        P.ellipse(cx, cy, rx, ry, shade, (x, y) => ((x + 0.5 - cx) / rx) * 0.55 + ((y + 0.5 - cy) / ry) * 0.85 > 0.48);
        if (light) P.ellipse(cx - rx * 0.42, cy - ry * 0.45, Math.max(1, rx * 0.24), Math.max(1, ry * 0.22), light);
      },
      map(rows, pal, ox = 0, oy = 0) {
        rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (pal[r[x]]) P.set(ox + x, oy + y, pal[r[x]]); });
      },
    };
    paint(P);
    if (outline) {
      const mask = [];
      for (let i = 0; i < size * size; i++) mask.push(d[i * 4 + 3] > 0);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        if (mask[y * size + x]) continue;
        const n = (xx, yy) => xx >= 0 && yy >= 0 && xx < size && yy < size && mask[yy * size + xx];
        if (n(x - 1, y) || n(x + 1, y) || n(x, y - 1) || n(x, y + 1)) P.set(x, y, outline);
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  function flip(src) {
    const c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    const g = c.getContext('2d');
    g.translate(src.width, 0); g.scale(-1, 1); g.drawImage(src, 0, 0);
    return c;
  }

  // ---------- palett ----------
  const C = {
    pipBody: '#ffb238', pipShade: '#e07b1a', pipLight: '#ffe39a', leaf: '#5cc95a', leafDark: '#2d8a3e', feet: '#d9365a',
    stone1: '#a39dbb', stone2: '#6d6689', stone3: '#d2cde2',
    heart: '#e8344f', heartShade: '#a81d3a', heartLight: '#ff9db0', gold: '#f4c542', goldDark: '#b8891c', goldLight: '#fff0a8',
    block: '#3cc47a', blockDark: '#1d7f4c', blockLight: '#a6f2c4', blockGem: '#e6fff1',
    rock: '#8c87a3', rockDark: '#5a5573', rockLight: '#c5c1d8',
    tree: '#3f9e4a', treeDark: '#24703a', treeLight: '#86d66f', trunk: '#7b4a2a',
    wood: '#9b5b2c', woodDark: '#6a3a1a', woodLight: '#c27a3e', inside: '#3a1f10',
    jewel: '#5ff0ff', jewelDark: '#1f9fc4', white: '#ffffff',
    worm: '#c25bd6', wormDark: '#7e2f96', wormLight: '#eaa6f3',
    statue: '#9a93b3', statueDark: '#655e80', statueLight: '#c9c3dd', iris: '#e8344f',
    patrol: '#7a3fc4', patrolDark: '#4d2486', patrolLight: '#b18aec', wing: '#3b1d6a',
    sleeper: '#6fb7ff', sleeperDark: '#3c7dd0', sleeperLight: '#d2ebff',
    bone: '#efe6cf', boneShade: '#bfb393', boneDim: '#a49c88', boneDimShade: '#7d7666', glow: '#ff4a4a',
    egg: '#f6f1e3', eggShade: '#d6cdb6', eggSpeck: '#c4b896',
    sand: '#ead29a', sand2: '#e2c78c', sandSpeck: '#cfb173', sandLight: '#f5e4b8',
    water: '#2f6fd0', water2: '#2a63bd', waterLight: '#6fa8f0', foam: '#cfe6ff',
    brick: '#5c4a8c', brickDark: '#3b2f63', brickLight: '#7d6bb0', mortar: '#2b2148',
  };

  // ---------- spelaren: Pip ----------
  function paintPip(P, dir, pal) {
    const p = pal || C;
    if (dir === 1) P.ellipse(9.5, 13.7, 2.8, 1.5, p.feet);
    else { P.ellipse(5.2, 13.7, 2.2, 1.5, p.feet); P.ellipse(10.8, 13.7, 2.2, 1.5, p.feet); }
    P.ball(8, 8.6, 5.6, 5.4, p.pipBody, p.pipShade, p.pipLight);
    P.rect(8, 2, 1, 2, p.leafDark);
    P.ellipse(10, 2.3, 2, 1.2, p.leaf);
    P.set(10, 2, p.leafDark);
    if (dir === 2) {
      P.rect(5, 8, 2, 3, C.white); P.rect(9, 8, 2, 3, C.white);
      P.rect(6, 9, 1, 2, INK); P.rect(9, 9, 1, 2, INK);
      P.set(4, 11, '#ff8a7a'); P.set(11, 11, '#ff8a7a');
    } else if (dir === 1) {
      P.rect(8, 8, 2, 3, C.white); P.rect(11, 8, 2, 3, C.white);
      P.rect(9, 9, 1, 2, INK); P.rect(12, 9, 1, 2, INK);
      P.set(12, 11, '#ff8a7a');
    } else if (dir === 0) {
      P.rect(6, 5, 4, 1, p.pipLight);
    }
  }
  const STONE_PAL = { pipBody: C.stone1, pipShade: C.stone2, pipLight: C.stone3, leaf: C.stone2, leafDark: C.statueDark, feet: C.stone2 };

  function heartShape(P, base, shade, light) {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x + 0.5 - 8) / 5.6, v = -(y + 0.5 - 7.4) / 5.6;
      const a = u * u + v * v - 1;
      if (a * a * a - u * u * v * v * v <= 0) P.set(x, y, (u - v) > 0.95 ? shade : base);
    }
    P.set(4, 5, light); P.set(5, 5, light); P.set(4, 6, light);
  }

  function build() {
    const T = {};
    // spelare
    T.pip = [0, 1, 2].map(d => make(P => paintPip(P, d)));
    T.pip[3] = flip(T.pip[1]);
    T.pipStone = [0, 1, 2].map(d => make(P => paintPip(P, d, STONE_PAL)));
    T.pipStone[3] = flip(T.pipStone[1]);

    T.heart = make(P => heartShape(P, C.heart, C.heartShade, C.heartLight));
    T.heartShot = make(P => {
      heartShape(P, C.heart, C.heartShade, C.heartLight);
      // guldstjärna = ger två skott
      P.map(['..g..', '.gGg.', 'gGWGg', '.gGg.', '..g..'], { g: C.goldDark, G: C.gold, W: C.goldLight }, 10, 0);
    });

    T.block = make(P => {
      P.rect(1, 1, 14, 14, C.block);
      P.rect(1, 1, 14, 2, C.blockLight); P.rect(1, 1, 2, 14, C.blockLight);
      P.rect(1, 13, 14, 2, C.blockDark); P.rect(13, 1, 2, 14, C.blockDark);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const m = Math.abs(x - 7.5) + Math.abs(y - 7.5);
        if (m <= 4) P.set(x, y, m <= 2 ? C.blockGem : C.blockLight);
      }
      P.set(7, 6, C.white);
    });

    T.rock = make(P => {
      P.ball(8, 8.8, 6.5, 6, C.rock, C.rockDark, C.rockLight);
      P.set(9, 6, C.rockDark); P.set(10, 7, C.rockDark); P.set(10, 8, C.rockDark); P.set(11, 9, C.rockDark);
    });

    T.tree = make(P => {
      P.rect(7, 11, 2, 4, C.trunk);
      P.circle(8, 7, 5.6, C.treeDark);
      P.circle(7.4, 6.4, 4.8, C.tree);
      P.circle(5.8, 4.8, 1.7, C.treeLight);
      [[9, 4], [10, 7], [6, 8], [8, 9], [11, 5], [4, 7]].forEach(([x, y]) => P.set(x, y, C.treeDark));
      P.set(5, 10, C.tree); P.set(11, 10, C.tree);
    });

    T.chest = make(P => {
      P.rect(2, 3, 12, 4, C.woodLight); P.rect(2, 3, 12, 1, '#d99456');
      P.rect(2, 7, 12, 7, C.wood); P.rect(2, 13, 12, 1, C.woodDark); P.rect(2, 7, 12, 1, C.woodDark);
      P.rect(4, 3, 1, 11, C.gold); P.rect(11, 3, 1, 11, C.gold);
      P.rect(7, 6, 2, 3, C.gold); P.set(7, 7, INK); P.set(8, 7, INK);
    });
    const chestOpen = withJewel => make(P => {
      P.rect(2, 1, 12, 5, C.woodDark); P.rect(3, 2, 10, 3, C.inside);
      P.rect(4, 1, 1, 5, C.gold); P.rect(11, 1, 1, 5, C.gold);
      P.rect(2, 6, 12, 8, C.wood); P.rect(2, 6, 12, 2, C.inside); P.rect(2, 13, 12, 1, C.woodDark);
      P.rect(4, 8, 1, 6, C.gold); P.rect(11, 8, 1, 6, C.gold);
      if (withJewel) {
        P.map(['..jj..', '.jJJj.', 'jJWJJj', '.jJJj.', '..jj..'], { j: C.jewelDark, J: C.jewel, W: C.white }, 5, 3);
      }
    });
    T.chestOpen = chestOpen(true);
    T.chestEmpty = chestOpen(false);

    T.door = make(P => {
      P.ellipse(8, 7, 5, 5, C.woodDark, (x, y) => y < 7);
      P.rect(3, 7, 10, 9, C.woodDark);
      P.ellipse(8, 7, 4, 4, C.wood, (x, y) => y < 7);
      P.rect(4, 7, 8, 9, C.wood);
      P.rect(6, 3, 1, 13, C.woodDark); P.rect(9, 3, 1, 13, C.woodDark);
      P.set(11, 10, C.gold); P.set(11, 11, C.goldDark);
    }, null);
    T.doorOpen = make(P => {
      P.ellipse(8, 7, 5, 5, C.woodDark, (x, y) => y < 7);
      P.rect(3, 7, 10, 9, C.woodDark);
      P.ellipse(8, 7, 4, 4, '#fff3c2', (x, y) => y < 7);
      P.rect(4, 7, 8, 9, '#fff3c2');
      P.rect(5, 10, 6, 6, C.goldLight); P.rect(6, 13, 4, 3, C.gold);
    }, null);

    // monster
    T.worm = make(P => {
      P.ball(4.6, 12, 2.7, 2.6, C.worm, C.wormDark, null);
      P.ball(8.6, 12.4, 2.8, 2.6, C.worm, C.wormDark, null);
      P.ball(12, 10.6, 2.5, 2.5, C.worm, C.wormDark, null);
      P.ball(10.6, 6.4, 3.4, 3.4, C.worm, C.wormDark, C.wormLight);
      P.set(4, 11, C.wormLight); P.set(8, 11, C.wormLight);
      P.rect(10, 5, 2, 2, C.white); P.set(11, 6, INK);
      P.set(13, 8, '#ff5d7a'); P.set(14, 8, '#ff5d7a');
    });

    T.eye = make(P => {
      P.rect(3, 5, 10, 9, C.statue);
      P.rect(10, 5, 3, 9, C.statueDark);
      P.ellipse(8, 5, 5.5, 2.6, C.statueLight);
      P.rect(2, 13, 12, 2, C.statueDark);
      P.ellipse(8, 8.6, 4.4, 2.8, C.white);
      P.circle(8, 8.6, 2.2, C.iris);
      P.rect(7, 8, 2, 2, INK);
      P.set(7, 7, C.white);
    });

    const patrol = up => make(P => {
      const wing = up
        ? ['11....', '111...', '.111..', '..11..']
        : ['..11..', '.111..', '111...', '11....'];
      P.map(wing, { 1: C.wing }, 0, up ? 3 : 8);
      P.map(wing.map(r => r.split('').reverse().join('')), { 1: C.wing }, 10, up ? 3 : 8);
      P.ball(8, 8.5, 4.8, 4.8, C.patrol, C.patrolDark, C.patrolLight);
      P.ellipse(8, 8.5, 3, 2.3, C.white);
      P.circle(8, 8.6, 1.5, C.iris);
      P.set(7, 8, INK); P.set(8, 8, INK);
    });
    T.patrol = [patrol(true), patrol(false)];

    const sleeper = (mode) => make(P => {
      const squish = mode === 1;
      P.ellipse(8, 10.5, squish ? 6.4 : 5.8, squish ? 4.6 : 5.2, C.sleeper, (x, y) => y < 14);
      P.ellipse(8, 10.5, squish ? 6.4 : 5.8, squish ? 4.6 : 5.2, C.sleeperDark, (x, y) => y < 14 && y >= 12);
      P.circle(5, 7.5, 1.3, C.sleeperLight);
      if (mode === 2) { // sover
        P.rect(5, 10, 2, 1, INK); P.rect(9, 10, 2, 1, INK);
      } else {
        const oy = squish ? 9 : 8;
        P.rect(5, oy, 2, 3, C.white); P.rect(9, oy, 2, 3, C.white);
        P.rect(5, oy + 1, 2, 2, INK); P.rect(9, oy + 1, 2, 2, INK);
        P.set(5, oy + 1, C.white); P.set(9, oy + 1, C.white);
      }
    });
    T.sleeper = [sleeper(0), sleeper(1)];
    T.sleeperZ = sleeper(2);

    const skull = awake => make(P => {
      const b = awake ? C.bone : C.boneDim, sh = awake ? C.boneShade : C.boneDimShade;
      P.ball(8, 7, 5.6, 5.2, b, sh, null);
      P.rect(5, 10, 6, 4, b); P.rect(9, 10, 2, 4, sh);
      P.rect(4, 6, 3, 3, INK); P.rect(9, 6, 3, 3, INK);
      if (awake) { P.set(5, 7, C.glow); P.set(10, 7, C.glow); P.set(5, 8, '#ff9a6a'); P.set(10, 8, '#ff9a6a'); }
      P.set(7, 10, INK); P.set(8, 10, INK);
      P.set(6, 13, INK); P.set(8, 13, INK);
      P.set(5, 4, awake ? '#fffaf0' : C.bone);
    });
    T.skull = [skull(false), skull(true)];

    const egg = crack => make(P => {
      P.ball(8, 9, 4.9, 5.9, C.egg, C.eggShade, C.white);
      P.set(6, 11, C.eggSpeck); P.set(10, 7, C.eggSpeck); P.set(9, 12, C.eggSpeck);
      if (crack >= 1) { P.set(5, 7, INK); P.set(6, 8, INK); P.set(7, 7, INK); P.set(8, 8, INK); }
      if (crack >= 2) { P.set(9, 7, INK); P.set(10, 8, INK); P.set(11, 7, INK); P.set(7, 10, INK); P.set(8, 11, INK); }
    });
    T.egg = [egg(0), egg(1), egg(2)];

    T.arrow = make(P => {
      P.rect(3, 3, 10, 10, C.sandLight);
      P.map(['...11...', '..1111..', '.111111.', '11111111', '...11...', '...11...', '...11...'], { 1: C.brickDark }, 4, 4);
    }, null);

    return T;
  }

  // ---------- markplattor (ritas direkt i rutan) ----------
  function hash(x, y) { let h = x * 374761393 + y * 668265263; h = (h ^ (h >> 13)) * 1274126177; return (h ^ (h >> 16)) >>> 0; }

  function drawFloor(g, x, y, px, py) {
    g.fillStyle = (x + y) % 2 ? C.sand : C.sand2;
    g.fillRect(px, py, S, S);
    g.fillStyle = C.sandLight; g.fillRect(px, py, S, 1); g.fillRect(px, py, 1, S);
    g.fillStyle = C.sandSpeck;
    const h = hash(x, y);
    for (let i = 0; i < 3; i++) g.fillRect(px + 2 + ((h >> (i * 5)) % 12), py + 2 + ((h >> (i * 5 + 3)) % 12), 1, 1);
  }

  function drawWater(g, x, y, px, py, t) {
    g.fillStyle = C.water; g.fillRect(px, py, S, S);
    g.fillStyle = C.water2; g.fillRect(px, py + 12, S, 4);
    const f = Math.floor(t / 420 + (x * 3 + y) * 0.37) % 4;
    g.fillStyle = C.waterLight;
    for (let i = 0; i < 2; i++) {
      const wx = (f * 4 + i * 8 + (y % 2) * 3) % 14, wy = 3 + i * 6;
      g.fillRect(px + wx, py + wy, 3, 1); g.fillRect(px + wx + 3, py + wy - 1, 2, 1);
    }
  }

  function drawBrick(g, x, y, px, py) {
    g.fillStyle = C.brick; g.fillRect(px, py, S, S);
    g.fillStyle = C.mortar;
    for (let r = 0; r < 4; r++) {
      g.fillRect(px, py + r * 4 + 3, S, 1);
      const off = ((y * 4 + r) % 2) * 4;
      g.fillRect(px + off, py + r * 4, 1, 3); g.fillRect(px + off + 8, py + r * 4, 1, 3);
    }
    g.fillStyle = C.brickLight;
    for (let r = 0; r < 4; r++) { const off = ((y * 4 + r) % 2) * 4; g.fillRect(px + off + 1, py + r * 4, 6, 1); }
  }

  // 3×5 siffror för nedräkningar
  const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001',
    '111100111001111', '111100111101111', '111001001010010', '111101111101111', '111101111001111'];
  function drawDigit(g, n, px, py, col, bg) {
    const s = String(n);
    if (bg) { g.fillStyle = bg; g.fillRect(px - 1, py - 1, s.length * 4 + 1, 7); }
    g.fillStyle = col;
    for (let k = 0; k < s.length; k++) {
      const m = DIGITS[+s[k]];
      for (let i = 0; i < 15; i++) if (m[i] === '1') g.fillRect(px + k * 4 + (i % 3), py + Math.floor(i / 3), 1, 1);
    }
  }

  // 5×7 pixelfont för titeln
  const FONT = {
    H: ['1...1', '1...1', '1...1', '11111', '1...1', '1...1', '1...1'],
    J: ['..111', '...1.', '...1.', '...1.', '...1.', '1..1.', '.11..'],
    Ä: ['.111.', '1...1', '1...1', '11111', '1...1', '1...1', '1...1'],
    R: ['1111.', '1...1', '1...1', '1111.', '1.1..', '1..1.', '1...1'],
    T: ['11111', '..1..', '..1..', '..1..', '..1..', '..1..', '..1..'],
    V: ['1...1', '1...1', '1...1', '1...1', '1...1', '.1.1.', '..1..'],
    A: ['.111.', '1...1', '1...1', '11111', '1...1', '1...1', '1...1'],
    L: ['1....', '1....', '1....', '1....', '1....', '1....', '11111'],
  };
  function drawTitle(canvas, text) {
    const cell = 6, gap = 1, top = 3;
    const w = text.length * (5 + gap) * cell + cell * 2, h = (7 + top + 2) * cell;
    canvas.width = w; canvas.height = h;
    const g = canvas.getContext('2d');
    g.imageSmoothingEnabled = false;
    const pixels = [];
    [...text].forEach((ch, i) => {
      const glyph = FONT[ch]; if (!glyph) return;
      const ox = 1 + i * (5 + gap);
      glyph.forEach((row, y) => { for (let x = 0; x < 5; x++) if (row[x] === '1') pixels.push([ox + x, top + y]); });
      if (ch === 'Ä') { pixels.push([ox + 1, top - 2]); pixels.push([ox + 3, top - 2]); }
    });
    // skugga, kontur, fyllning
    g.fillStyle = '#120b1f';
    pixels.forEach(([x, y]) => g.fillRect((x + 0.5) * cell, (y + 0.7) * cell, cell, cell));
    g.fillStyle = INK;
    pixels.forEach(([x, y]) => g.fillRect(x * cell - 2, y * cell - 2, cell + 4, cell + 4));
    pixels.forEach(([x, y]) => {
      g.fillStyle = y < top + 3 ? C.goldLight : y < top + 5 ? C.gold : C.goldDark;
      g.fillRect(x * cell, y * cell, cell, cell);
      g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x * cell, y * cell, cell, 1);
    });
  }

  root.Sprites = { S, C, INK, build, drawFloor, drawWater, drawBrick, drawDigit, drawTitle };
})(this);
