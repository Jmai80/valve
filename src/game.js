/* HJÄRTVALV – rendering, input, ljud och skärmar */
(function () {
  'use strict';
  const E = window.Engine, LV = window.LEVELS, SP = window.Sprites;
  const TS = SP.S;
  const $ = id => document.getElementById(id);
  const REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- lagring (kan saknas i vissa miljöer) ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem('hjartvalv.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('hjartvalv.' + k, JSON.stringify(v)); } catch (e) { /* ignoreras */ } },
  };

  // ---------- ljud ----------
  const Snd = {
    ctx: null, on: store.get('sound', true),
    init() {
      if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ctx = null; } }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    },
    tone(f, dur, type, vol, slide, delay) {
      const c = this.ctx; if (!c) return;
      const t = c.currentTime + (delay || 0);
      const o = c.createOscillator(), g = c.createGain();
      o.type = type || 'square'; o.frequency.setValueAtTime(f, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
      g.gain.setValueAtTime(vol || 0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
    },
    noise(dur, vol, delay, freq) {
      const c = this.ctx; if (!c) return;
      const t = c.currentTime + (delay || 0);
      const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
      const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = c.createBufferSource(); src.buffer = buf;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq || 1200;
      const g = c.createGain(); g.gain.setValueAtTime(vol || 0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(c.destination); src.start(t);
    },
    play(n) {
      if (!this.on || !this.ctx) return;
      switch (n) {
        case 'step': this.tone(180, 0.04, 'triangle', 0.04); break;
        case 'bump': this.tone(90, 0.05, 'square', 0.025); break;
        case 'push': this.tone(110, 0.09, 'triangle', 0.09, 70); this.noise(0.06, 0.04, 0, 500); break;
        case 'heart': this.tone(660, 0.08, 'square', 0.04); this.tone(990, 0.12, 'square', 0.04, null, 0.07); break;
        case 'star': this.tone(880, 0.06, 'square', 0.035); this.tone(1175, 0.06, 'square', 0.035, null, 0.06); this.tone(1568, 0.12, 'square', 0.035, null, 0.12); break;
        case 'shot': this.tone(1400, 0.14, 'square', 0.035, 380); break;
        case 'pop': this.tone(520, 0.08, 'square', 0.05, 900, 0.1); break;
        case 'immune': this.tone(300, 0.1, 'sawtooth', 0.03, 200, 0.1); break;
        case 'away': this.tone(500, 0.25, 'square', 0.035, 1600, 0.1); break;
        case 'splash': this.noise(0.25, 0.08, 0, 1800); break;
        case 'sink': this.tone(400, 0.3, 'sine', 0.06, 120); break;
        case 'hatch': this.noise(0.05, 0.06, 0, 3000); this.tone(700, 0.06, 'square', 0.03, null, 0.05); break;
        case 'sleep': this.tone(300, 0.15, 'sine', 0.04, 200); break;
        case 'chest': [523, 659, 784].forEach((f, i) => this.tone(f, 0.12, 'square', 0.04, null, i * 0.08)); break;
        case 'jewel': [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.16, 'square', 0.04, null, i * 0.07)); break;
        case 'wake': this.tone(110, 0.3, 'sawtooth', 0.05, 82); this.tone(104, 0.4, 'sawtooth', 0.05, 69, 0.25); break;
        case 'die': this.tone(440, 0.6, 'square', 0.05, 60); break;
        case 'win': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.14, 'square', 0.045, null, i * 0.09)); break;
        case 'click': this.tone(600, 0.03, 'square', 0.025); break;
        case 'wait': this.tone(240, 0.05, 'triangle', 0.035); this.tone(240, 0.05, 'triangle', 0.025, null, 0.09); break;
      }
    },
  };

  // ---------- spelets tillstånd ----------
  const G = {
    mode: 'title', li: 0, L: null, s: null, prev: null, undo: [],
    anim: null, fx: [], parts: [], beam: null, deathAt: 0, shake: 0,
    overlay: null, pending: null, hintIx: 0, showGaze: store.get('gaze', true),
    best: store.get('best', {}),
  };

  let T = null; // sprites
  const canvas = $('board'), ctx = canvas.getContext('2d');
  let scale = 3;

  const SHORT = {
    heart: 'Ta alla för att öppna kistan.', heartShot: 'Ett hjärta som ger två skott.', chest: 'Ta juvelen när kistan har öppnats.',
    door: 'Utgången. Juvelen öppnar den.', block: 'Knuffa det. Stoppar blickar och skott.', tree: 'Stoppar dig, men inte blickar.',
    rock: 'Stoppar allt.', eye: 'Ser dig i rak linje åt alla fyra håll.', worm: 'Ofarlig. Skjut den så blir den ett ägg.',
    egg: 'Kan knuffas. Kläcks efter tio drag.', water: 'Ett ägg i vattnet blir en flotte.', sleeper: 'Följer dig och somnar bredvid dig.',
    patrol: 'Går fram och tillbaka och ser åt alla håll.', skull: 'Vaknar vid sista hjärtat. Flytta dig när den siktar på din ruta.',
    arrow: 'Passeras bara i pilens riktning. Blickar går över den.',
  };
  const INFO = {
    heart: { name: 'Hjärta', text: 'Ta alla hjärtan för att öppna kistan.' },
    heartShot: { name: 'Stjärnhjärta', text: 'Ett hjärta som också ger dig två skott.' },
    chest: { name: 'Kistan', text: 'Öppnas när alla hjärtan är tagna. Kliv på den och ta juvelen, så försvinner alla monster.' },
    door: { name: 'Dörren', text: 'Öppnas när du har juvelen. Gå ut genom den för att klara banan.' },
    block: { name: 'Kristallblock', text: 'Knuffa det en ruta i taget. Stoppar blickar och skott. Kan inte knuffas upp på hjärtan.' },
    tree: { name: 'Träd', text: 'Går inte att passera, men blickar och skott går rakt igenom.' },
    rock: { name: 'Sten och mur', text: 'Stoppar allt: dig, blickar och skott.' },
    arrow: { name: 'Pilplatta', text: 'Kan bara passeras i pilens riktning, både av dig, av block du knuffar och av monster. Blickar och skott går rakt över den.' },
    eye: { name: 'Stirraren', text: 'Står still och ser åt alla fyra håll. Står du i rak linje med den, utan något emellan, blir du förstenad. Tål skott.' },
    worm: { name: 'Masken', text: 'Står still och är ofarlig, men stoppar blickar. Skjut den så blir den ett ägg.' },
    egg: { name: 'Ägg', text: 'Kan knuffas och stoppar blickar. Kläcks efter tio drag. Skjuter du ägget flyger det iväg, och monstret kommer tillbaka hem efter sex drag.' },
    water: { name: 'Vatten', text: 'Knuffa ett ägg i vattnet så blir det en flotte du kan stå på. Den sjunker när nedräkningen tar slut.' },
    sleeper: { name: 'Sömnisen', text: 'Går ett steg mot dig varje drag, längs den längsta sträckan först, och somnar när den står bredvid dig. Kommer den inte fram står den still. Somnar den står den kvar och stoppar blickar.' },
    patrol: { name: 'Vaktögat', text: 'Går fram och tillbaka och vänder vid hinder. Ser åt alla fyra håll. Tål skott.' },
    skull: { name: 'Skallen', text: 'Sover tills alla hjärtan är tagna. Sedan går den ett steg mot dig varje drag, längs den längsta sträckan först, och markerar i förväg rutan den ska gå till. Står du i vägen stannar den. Den tar dig bara om den siktar på rutan du står på och du står kvar, så flytta dig när din ruta lyser rött.' },
  };
  const ICON = {};
  function iconFor(k) {
    if (ICON[k]) return ICON[k];
    const c = document.createElement('canvas'); c.width = c.height = TS;
    const g = c.getContext('2d');
    const spr = { heart: T.heart, heartShot: T.heartShot, chest: T.chest, door: T.door, block: T.block, tree: T.tree, rock: T.rock, eye: T.eye, worm: T.worm, egg: T.egg[0], sleeper: T.sleeper[0], patrol: T.patrol[0], skull: T.skull[1] }[k];
    if (k === 'water') SP.drawWater(g, 0, 0, 0, 0, 0);
    else if (k === 'door') { SP.drawBrick(g, 0, 0, 0, 0); g.drawImage(spr, 0, 0); }
    else if (k === 'arrow') { SP.drawFloor(g, 1, 0, 0, 0); g.drawImage(T.arrow, 0, 0); }
    else g.drawImage(spr, 0, 0);
    ICON[k] = c.toDataURL();
    return ICON[k];
  }

  // ---------- banor ----------
  function loadLevel(i, withIntro) {
    G.li = i;
    const p = E.parseLevel(LV[i]);
    G.L = p.L; G.s = p.s; G.prev = p.s; G.start = p.s;
    G.undo = []; G.anim = null; G.fx = []; G.parts = []; G.beam = null; G.pending = null; G.hintIx = 0;
    G.mode = 'play'; G._woke = false;
    clearToast();
    showScreen('game');
    $('lvlNum').textContent = 'Bana ' + (i + 1) + ' av ' + LV.length;
    $('lvlName').textContent = LV[i].name;
    updateHud();
    resize();
    if (withIntro) showIntro(); else closeOverlay();
  }

  function restart() {
    if (!G.L) return;
    if (G.s !== G.start && !G.s.won) G.undo.push(G.s);
    G.s = G.start; G.prev = G.s; G.anim = null; G.fx = []; G.parts = []; G.beam = null; G.pending = null;
    clearToast(); closeOverlay(); updateHud();
  }

  function undo() {
    if (!G.undo.length) return;
    G.s = G.undo.pop(); G.prev = G.s; G.anim = null; G.fx = []; G.beam = null; G.pending = null;
    closeOverlay(); updateHud(); Snd.play('click');
  }

  // ---------- handlingar ----------
  function act(a) {
    if (G.mode !== 'play' || G.overlay) return;
    if (G.s.dead || G.s.won) return;
    finishAnim();
    const r = E.step(G.L, G.s, a);
    if (!r.ticked) {
      G.s = r.s; // bara vändning
      for (const e of r.ev) {
        if (e.e === 'noshots') { toast('Inga skott kvar. Hjärtan med stjärna ger två skott.'); Snd.play('bump'); }
        if (e.e === 'bump') Snd.play('bump');
      }
      return;
    }
    G.undo.push(G.s);
    if (G.undo.length > 3000) G.undo.shift();
    G.prev = G.s; G.s = r.s;
    G.anim = { t0: performance.now(), dur: 115 };
    handleEvents(r.ev);
    updateHud();
  }

  function finishAnim() { G.anim = null; G.prev = G.s; }

  function center(x, y) { return { x: x * TS + TS / 2, y: y * TS + TS / 2 }; }

  function burst(x, y, cols, n, spd) {
    const c = center(x, y);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (spd || 40) * (0.4 + Math.random());
      G.parts.push({ x: c.x, y: c.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, life: 0.5 + Math.random() * 0.3, t: 0, col: cols[i % cols.length] });
    }
  }

  function handleEvents(evs) {
    const now = performance.now();
    let moved = false;
    for (const e of evs) {
      switch (e.e) {
        case 'move': moved = true; break;
        case 'wait': Snd.play('wait'); break;
        case 'push': Snd.play('push'); break;
        case 'heart':
          burst(e.x, e.y, ['#ff9db0', '#e8344f', '#fff'], 10, 45);
          if (e.shots) { Snd.play('star'); toast('Två skott! Tryck Skjut för att skjuta åt det håll du tittar.'); }
          else Snd.play('heart');
          break;
        case 'chest': Snd.play('chest'); toast('Kistan är öppen.'); break;
        case 'jewel':
          Snd.play('jewel'); toast('Juvelen är din. Monstren försvann och dörren är öppen.');
          burst(G.L.chest.x, G.L.chest.y, ['#5ff0ff', '#fff', '#f4c542'], 18, 60);
          G.fx.push({ k: 'flash', t0: now, dur: 300, col: 'rgba(255,255,230,' });
          break;
        case 'shot':
          Snd.play('shot');
          G.fx.push({ k: 'shot', t0: now, dur: 150, from: { x: G.prev.px, y: G.prev.py }, to: e.to, hit: e.hit });
          if (e.hit === 'egg') { Snd.play('pop'); setTimeout(() => burst(e.to.x, e.to.y, ['#fff', '#f6f1e3', '#f4c542'], 8, 35), 140); }
          if (e.hit === 'eggaway') { Snd.play('away'); G.fx.push({ k: 'fly', t0: now + 140, dur: 600, x: e.to.x, y: e.to.y }); }
          if (e.hit === 'immune') { Snd.play('immune'); }
          break;
        case 'splash': Snd.play('splash'); burst(e.x, e.y, ['#cfe6ff', '#6fa8f0', '#fff'], 12, 40); break;
        case 'sink': Snd.play('sink'); burst(e.x, e.y, ['#cfe6ff', '#6fa8f0'], 8, 25); break;
        case 'hatch': Snd.play('hatch'); burst(e.x, e.y, ['#f6f1e3', '#d6cdb6'], 8, 30); break;
        case 'respawn': burst(e.x, e.y, ['#b9add6', '#fff'], 6, 25); break;
        case 'sleep': Snd.play('sleep'); break;
        case 'wake':
          if (!G._woke) { Snd.play('wake'); toast('Skallarna vaknar! Rutan de ska gå till är markerad.'); G.shake = REDUCED ? 0 : 6; }
          G._woke = true; setTimeout(() => { G._woke = false; }, 50);
          break;
        case 'gaze': G.beam = e; break;
        case 'die':
          Snd.play('die'); G.deathAt = now; G.shake = REDUCED ? 0 : 4; clearToast();
          G.pending = { at: now + 750, fn: () => showDeath(e.why) };
          break;
        case 'win':
          Snd.play('win'); clearToast();
          G.pending = { at: now + 450, fn: showWin };
          break;
      }
    }
    if (moved) Snd.play('step');
  }

  // ---------- HUD ----------
  function updateHud() {
    const s = G.s; if (!s) return;
    const left = E.heartsLeft(s);
    $('statHearts').textContent = s.jewel ? '0' : String(left);
    $('statHeartsLabel').textContent = left === 1 ? 'hjärta kvar' : 'hjärtan kvar';
    $('statShots').textContent = String(s.shots);
    $('statMoves').textContent = String(s.moves);
    $('undoBtn').disabled = !G.undo.length;
    $('shootBtn').classList.toggle('empty', s.shots <= 0);
  }

  let toastTimer = 0;
  function clearToast() { clearTimeout(toastTimer); $('toast').classList.remove('show'); }
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  // ---------- overlays ----------
  function openOverlay(html, kind) {
    const o = $('overlay');
    o.innerHTML = '<div class="card ' + (kind || '') + '">' + html + '</div>';
    o.hidden = false; G.overlay = kind || 'card';
    const btn = o.querySelector('[data-primary]') || o.querySelector('button');
    if (btn) setTimeout(() => btn.focus({ preventScroll: true }), 30);
  }
  function closeOverlay() { const o = $('overlay'); o.hidden = true; o.innerHTML = ''; G.overlay = null; }

  function newsHtml(keys, short) {
    return '<ul class="news' + (short ? ' short' : '') + '">' + keys.map(k => '<li><img src="' + iconFor(k) + '" alt=""><div><b>' + INFO[k].name + '</b><span>' + (short ? SHORT[k] : INFO[k].text) + '</span></div></li>').join('') + '</ul>';
  }

  function showIntro() {
    const lv = LV[G.li];
    const news = lv.news && lv.news.length ? '<p class="sub">Nytt i den här banan</p>' + newsHtml(lv.news, true) : '';
    openOverlay(
      '<div class="scroll"><p class="kicker">Bana ' + (G.li + 1) + '</p><h2>' + lv.name + '</h2><p>' + lv.intro + '</p>' + news + '</div>' +
      '<div class="row"><button class="btn gold" data-primary data-act="play">Spela</button></div>', 'intro');
  }

  const DEATH = {
    gaze: ['Förstenad', 'Du hamnade i en blicklinje utan något emellan.'],
    skull: ['Skallen tog dig', 'Den siktade på din ruta och du stod kvar. Flytta dig när rutan du står på lyser rött.'],
    drown: ['Flotten sjönk', 'Ägget i vattnet sjönk med dig ombord.'],
  };
  function showDeath(why) {
    const d = DEATH[why] || ['Aj', ''];
    openOverlay('<h2>' + d[0] + '</h2><p>' + d[1] + '</p><div class="row"><button class="btn gold" data-primary data-act="undo">Ångra draget</button><button class="btn" data-act="restart">Börja om</button></div>', 'death');
  }

  function showWin() {
    const n = G.s.moves, i = G.li;
    const prevBest = G.best[i];
    const record = !prevBest || n < prevBest;
    if (record) { G.best[i] = n; store.set('best', G.best); }
    const last = i === LV.length - 1;
    const note = record ? (prevBest ? 'Nytt rekord.' : '') : 'Ditt bästa är ' + prevBest + ' drag.';
    openOverlay(
      '<p class="kicker">Bana ' + (i + 1) + ' klar</p><h2>' + (last ? 'Alla valv är dina' : 'Ut ur valvet') + '</h2>' +
      '<p>Du klarade ' + LV[i].name + ' på ' + n + ' drag. ' + note + '</p>' +
      '<div class="row">' + (last ? '<button class="btn gold" data-primary data-act="menu">Till banorna</button>' : '<button class="btn gold" data-primary data-act="next">Nästa bana</button>') +
      '<button class="btn" data-act="restart">Spela igen</button></div>', 'win');
    renderLevelList();
  }

  function showHint() {
    if (G.mode !== 'play') return;
    const hs = LV[G.li].hints;
    const n = Math.min(G.hintIx + 1, hs.length);
    G.hintIx = n;
    let html = '<p class="kicker">Ledtrådar för ' + LV[G.li].name + '</p><ol class="hints">';
    for (let i = 0; i < n; i++) html += '<li>' + hs[i] + '</li>';
    html += '</ol><div class="row">' + (n < hs.length ? '<button class="btn" data-act="hint">Visa en till</button>' : '') + '<button class="btn gold" data-primary data-act="close">Fortsätt</button></div>';
    openOverlay(html, 'hint');
  }

  function showHelp() {
    const keys = ['heart', 'heartShot', 'chest', 'door', 'block', 'tree', 'rock', 'arrow', 'eye', 'worm', 'egg', 'water', 'sleeper', 'patrol', 'skull'];
    $('helpBody').innerHTML =
      '<ol class="goal"><li>Ta alla hjärtan.</li><li>Kistan öppnas. Kliv på den och ta juvelen.</li><li>Gå ut genom dörren.</li></ol>' +
      '<p>Allt rör sig bara när du rör dig. Varje steg eller skott är ett drag, och monstren svarar efter varje drag. Går du mot en vägg vänder du dig utan att det kostar ett drag.</p>' +
      '<p>Mittknappen i styrkorset låter dig stå still ett drag medan monstren rör sig. Det behövs ofta för att locka eller vänta in dem.</p>' +
      '<h3>Kontroller</h3><p>Pilknapparna eller ett svep på brädet flyttar dig. Skjut skjuter åt det håll du tittar. Ångra tar tillbaka senaste draget, även efter att du dött.</p>' +
      '<p class="keyline">På tangentbord: piltangenter eller WASD, Q eller punkt för att vänta, mellanslag för att skjuta, Z för att ångra, R för att börja om.</p>' +
      '<h3>Det här finns i valven</h3>' + newsHtml(keys);
    $('gazeToggle').checked = G.showGaze;
    $('help').hidden = false;
    $('helpClose').focus({ preventScroll: true });
  }

  // ---------- skärmar ----------
  function showScreen(name) {
    $('title').hidden = name !== 'title';
    $('game').hidden = name !== 'game';
    if (name === 'title') { G.mode = 'title'; closeOverlay(); renderLevelList(); }
  }

  function renderLevelList() {
    const ol = $('levelList');
    ol.innerHTML = '';
    LV.forEach((lv, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.className = 'lvlbtn';
      const best = G.best[i];
      b.innerHTML = '<span class="num">' + (i + 1) + '</span><span class="nm"><b>' + lv.name + '</b><small>' + (best ? 'Klarad på ' + best + ' drag' : 'Inte klarad än') + '</small></span>' + (best ? '<img src="' + iconFor('heart') + '" alt="Klarad">' : '');
      b.addEventListener('click', () => { Snd.init(); Snd.play('click'); loadLevel(i, true); });
      li.appendChild(b); ol.appendChild(li);
    });
  }

  // ---------- rendering ----------
  function isBrick(L, x, y) {
    if (x === 0 || y === 0 || x === L.w - 1 || y === L.h - 1) return true;
    const t = (xx, yy) => E.terr(L, xx, yy) === '#';
    return t(x - 1, y) || t(x + 1, y) || t(x, y - 1) || t(x, y + 1);
  }

  function gazeTiles(L, s) {
    const out = new Set();
    for (const m of s.mons) {
      if (m.st !== 'on' || (m.type !== 'eye' && m.type !== 'patrol')) continue;
      for (let d = 0; d < 4; d++) {
        let x = m.x, y = m.y;
        for (;;) {
          x += E.DIRS[d][0]; y += E.DIRS[d][1];
          const t = E.terr(L, x, y);
          if (t === '#' || t === 'C' || t === 'D') break;
          if (E.blockAt(s, x, y) >= 0 || E.monAt(s, x, y) >= 0) break;
          out.add(x + ',' + y);
          if (s.px === x && s.py === y) break;
        }
      }
    }
    return out;
  }

  function ease(p) { return 1 - (1 - p) * (1 - p); }

  function draw(now) {
    requestAnimationFrame(draw);
    if (G.mode !== 'play' || !G.L) return;
    if (G.pending && now >= G.pending.at) { const f = G.pending.fn; G.pending = null; f(); }
    const L = G.L, s = G.s, pv = G.prev;
    let p = 1;
    if (G.anim) { p = Math.min(1, (now - G.anim.t0) / G.anim.dur); if (p >= 1) finishAnim(); }
    const ep = ease(p);
    const g = ctx;
    let sx = 0, sy = 0;
    if (G.shake > 0) { sx = (Math.random() - 0.5) * G.shake; sy = (Math.random() - 0.5) * G.shake; G.shake *= 0.88; if (G.shake < 0.3) G.shake = 0; }
    g.setTransform(scale, 0, 0, scale, Math.round(sx * scale), Math.round(sy * scale));
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#1e1430'; g.fillRect(-8, -8, L.w * TS + 16, L.h * TS + 16);

    // mark
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      const t = L.t[y][x], px = x * TS, py = y * TS;
      if (t === '#') {
        if (isBrick(L, x, y)) SP.drawBrick(g, x, y, px, py);
        else { SP.drawFloor(g, x, y, px, py); g.drawImage(T.rock, px, py); }
      } else if (t === '~') {
        SP.drawWater(g, x, y, px, py, now);
        if (E.terr(L, x, y - 1) !== '~') { g.fillStyle = SP.C.foam; g.fillRect(px, py, TS, 1); }
      } else if (t === 'D') {
        SP.drawBrick(g, x, y, px, py);
        g.drawImage(s.jewel ? T.doorOpen : T.door, px, py);
      } else {
        SP.drawFloor(g, x, y, px, py);
        if (t === 'T') g.drawImage(T.tree, px, py);
        else if (E.ARROWS[t] !== undefined) {
          g.save(); g.translate(px + 8, py + 8); g.rotate(E.ARROWS[t] * Math.PI / 2); g.drawImage(T.arrow, -8, -8); g.restore();
        } else if (t === 'C') {
          const open = E.allHearts(s);
          g.drawImage(!open ? T.chest : s.jewel ? T.chestEmpty : T.chestOpen, px, py);
          if (open && !s.jewel && Math.floor(now / 250) % 3 === 0) { g.fillStyle = '#fff'; g.fillRect(px + 10, py + 3, 1, 1); g.fillRect(px + 4, py + 5, 1, 1); }
        }
      }
    }

    // blicklinjer
    if (G.showGaze && !s.jewel) {
      const tiles = gazeTiles(L, s);
      g.fillStyle = 'rgba(232,52,79,0.22)';
      tiles.forEach(k => { const [x, y] = k.split(',').map(Number); g.fillRect(x * TS, y * TS, TS, TS); });
      g.fillStyle = 'rgba(232,52,79,0.45)';
      tiles.forEach(k => {
        const [x, y] = k.split(',').map(Number);
        for (let i = 0; i < TS; i += 4) g.fillRect(x * TS + i, y * TS + ((i + Math.floor(now / 120)) % TS), 2, 1);
      });
    }

    // skallarnas nästa steg: hörnmarkering, fylld och pulserande när de siktar på dig
    if (!s.jewel) {
      for (const m of s.mons) {
        if (m.type !== 'skull' || m.st !== 'on' || m.p < 0) continue;
        const tx = (m.x + E.DIRS[m.p][0]) * TS, ty = (m.y + E.DIRS[m.p][1]) * TS;
        const pulse = REDUCED ? 1 : 0.6 + 0.4 * Math.abs(Math.sin(now / 180));
        if (m.a) { g.fillStyle = 'rgba(255,74,74,' + (0.38 * pulse).toFixed(3) + ')'; g.fillRect(tx, ty, TS, TS); }
        g.fillStyle = m.a ? '#ff4a4a' : 'rgba(255,74,74,0.85)';
        const w = m.a ? 2 : 1, len = 5;
        g.fillRect(tx, ty, len, w); g.fillRect(tx, ty, w, len);
        g.fillRect(tx + TS - len, ty, len, w); g.fillRect(tx + TS - w, ty, w, len);
        g.fillRect(tx, ty + TS - w, len, w); g.fillRect(tx, ty + TS - len, w, len);
        g.fillRect(tx + TS - len, ty + TS - w, len, w); g.fillRect(tx + TS - w, ty + TS - len, w, len);
      }
    }

    // hjärtan
    for (const h of s.hearts) {
      if (h.got) continue;
      const bob = REDUCED ? 0 : Math.round(Math.sin(now / 280 + h.x * 0.9 + h.y) * 1);
      g.drawImage(h.s ? T.heartShot : T.heart, h.x * TS, h.y * TS + bob);
    }

    // enheter i y-ordning
    const ents = [];
    s.blocks.forEach((b, i) => {
      const a = pv.blocks[i] || b;
      ents.push({ y: b.y, draw: () => g.drawImage(T.block, Math.round((a.x + (b.x - a.x) * ep) * TS), Math.round((a.y + (b.y - a.y) * ep) * TS)) });
    });
    s.mons.forEach((m, i) => {
      if (m.st === 'gone' || m.st === 'vanished') return;
      const a = pv.mons[i] || m;
      const jump = a.st === 'gone' || a.st === 'vanished' || Math.abs(a.x - m.x) + Math.abs(a.y - m.y) > 1;
      const fx = jump ? m.x : a.x + (m.x - a.x) * ep, fy = jump ? m.y : a.y + (m.y - a.y) * ep;
      ents.push({ y: m.y, draw: () => drawMonster(g, m, Math.round(fx * TS), Math.round(fy * TS), now) });
    });
    ents.push({ y: s.py + 0.5, draw: () => drawPlayer(g, pv, s, ep, p, now) });
    ents.sort((a, b) => a.y - b.y).forEach(e => e.draw());

    // effekter
    G.fx = G.fx.filter(f => now < f.t0 + f.dur);
    for (const f of G.fx) {
      const q = Math.max(0, (now - f.t0) / f.dur);
      if (now < f.t0) continue;
      if (f.k === 'shot') {
        const a = center(f.from.x, f.from.y), b = center(f.to.x, f.to.y);
        const x = a.x + (b.x - a.x) * q, y = a.y + (b.y - a.y) * q;
        g.fillStyle = '#fff3a8'; g.fillRect(Math.round(x) - 2, Math.round(y) - 2, 4, 4);
        g.fillStyle = '#f4c542'; g.fillRect(Math.round(x) - 1, Math.round(y) - 3, 2, 6); g.fillRect(Math.round(x) - 3, Math.round(y) - 1, 6, 2);
      } else if (f.k === 'fly') {
        const c = center(f.x, f.y);
        g.globalAlpha = 1 - q;
        g.drawImage(T.egg[0], Math.round(c.x - 8), Math.round(c.y - 8 - q * 70));
        g.globalAlpha = 1;
      } else if (f.k === 'flash') {
        g.fillStyle = f.col + (0.5 * (1 - q)) + ')'; g.fillRect(0, 0, L.w * TS, L.h * TS);
      }
    }

    // partiklar
    const dt = 1 / 60;
    G.parts = G.parts.filter(pt => (pt.t += dt) < pt.life);
    for (const pt of G.parts) {
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 120 * dt;
      g.fillStyle = pt.col; g.fillRect(Math.round(pt.x), Math.round(pt.y), 2, 2);
    }

    // död
    if (s.dead) {
      const q = Math.min(1, (now - G.deathAt) / 500);
      if (s.dead === 'gaze' && G.beam) {
        const a = center(G.beam.from.x, G.beam.from.y), b = center(G.beam.to.x, G.beam.to.y);
        g.fillStyle = Math.floor(now / 70) % 2 ? '#ff4a4a' : '#fff0a8';
        const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y);
        g.fillRect(Math.round(x0) - 1, Math.round(y0) - 1, Math.round(Math.abs(b.x - a.x)) + 2, Math.round(Math.abs(b.y - a.y)) + 2);
      }
      g.fillStyle = 'rgba(30,20,48,' + (0.35 * q) + ')';
      g.fillRect(0, 0, L.w * TS, L.h * TS);
    }
  }

  function drawMonster(g, m, x, y, now) {
    const tick = Math.floor(now / 380);
    if (m.st === 'egg' || m.st === 'raft') {
      const spr = T.egg[m.t > 6 ? 0 : m.t > 3 ? 1 : 2];
      if (m.st === 'raft') {
        const bob = Math.round(Math.sin(now / 300) * 1);
        g.save(); g.beginPath(); g.rect(x, y, TS, 12 + bob); g.clip();
        g.drawImage(spr, x, y + 3 + bob); g.restore();
        g.fillStyle = SP.C.foam; g.fillRect(x + 2, y + 12 + bob, 12, 1);
      } else g.drawImage(spr, x, y);
      SP.drawDigit(g, m.t, x + (m.t >= 10 ? 8 : 12), y + 1, m.t <= 3 ? '#ff4a4a' : '#ffffff', '#1e1430');
      return;
    }
    switch (m.type) {
      case 'worm': g.drawImage(T.worm, x, y); break;
      case 'eye': g.drawImage(T.eye, x, y); break;
      case 'patrol': {
        g.fillStyle = 'rgba(30,20,48,.35)'; g.fillRect(x + 4, y + 14, 8, 2);
        const f = Math.floor(now / 160) % 2;
        g.drawImage(T.patrol[f], x, y - 1 - (REDUCED ? 0 : f));
        // riktningspil
        g.fillStyle = '#fff0a8';
        const d = E.DIRS[m.dir];
        g.fillRect(x + 7 + d[0] * 7, y + 7 + d[1] * 7, 2, 2);
        break;
      }
      case 'sleeper':
        if (m.st === 'sleep') {
          g.drawImage(T.sleeperZ, x, y);
          const zt = (now / 900) % 1;
          drawZ(g, x + 10 + Math.round(zt * 3), y + 2 - Math.round(zt * 5));
        } else g.drawImage(T.sleeper[REDUCED ? 0 : tick % 2], x, y);
        break;
      case 'skull':
        if (m.st === 'dorm') { g.drawImage(T.skull[0], x, y); drawZ(g, x + 11, y + 1 - Math.round(((now / 1100) % 1) * 3)); }
        else g.drawImage(T.skull[1], x + (REDUCED ? 0 : (tick % 2 ? 1 : 0)), y);
        break;
    }
  }

  function drawZ(g, x, y) {
    g.fillStyle = '#1e1430'; g.fillRect(x - 1, y - 1, 5, 5);
    g.fillStyle = '#ffffff'; g.fillRect(x, y, 3, 1); g.fillRect(x + 1, y + 1, 1, 1); g.fillRect(x, y + 2, 3, 1);
  }

  function drawPlayer(g, pv, s, ep, p, now) {
    let x = (pv.px + (s.px - pv.px) * ep) * TS, y = (pv.py + (s.py - pv.py) * ep) * TS;
    const movingNow = (pv.px !== s.px || pv.py !== s.py) && p < 1;
    if (movingNow && !REDUCED) y -= Math.sin(p * Math.PI) * 2;
    let spr = T.pip[s.dir];
    if (s.dead === 'gaze') spr = T.pipStone[s.dir];
    if (s.dead === 'skull' && Math.floor((now - G.deathAt) / 90) % 2) return;
    if (s.dead === 'drown') {
      const q = Math.min(1, (now - G.deathAt) / 700);
      const bx = Math.round(x), by = Math.round(y);
      g.save(); g.beginPath(); g.rect(bx, by - 4, TS, TS - 2); g.clip();
      g.drawImage(spr, bx, by + Math.round(q * 12)); g.restore();
      return;
    }
    g.drawImage(spr, Math.round(x), Math.round(y));
  }

  // ---------- storlek ----------
  function resize() {
    if (!G.L) return;
    const st = $('stage');
    const w = st.clientWidth - 8, h = st.clientHeight - 8;
    const lw = G.L.w * TS, lh = G.L.h * TS;
    const dpr = window.devicePixelRatio || 1;
    const fit = Math.max(0.5, Math.min(w / lw, h / lh));
    const ideal = fit * dpr;
    let k = Math.floor(ideal), css;
    // heltalsskala när den nästan fyller ytan (skarpast), annars full storlek
    if (k >= 1 && k / ideal >= 0.88) css = k / dpr;
    else { k = Math.max(1, Math.ceil(ideal)); css = fit; }
    scale = k;
    canvas.width = lw * k; canvas.height = lh * k;
    canvas.style.width = Math.floor(lw * css) + 'px';
    canvas.style.height = Math.floor(lh * css) + 'px';
  }

  // ---------- input ----------
  const KEYS = {
    ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3,
    Space: 4, Enter: 4, KeyX: 4, KeyK: 4, KeyQ: 5, Period: 5, Numpad5: 5,
  };
  let lastKey = 0;
  window.addEventListener('keydown', e => {
    if (!$('help').hidden) { if (e.code === 'Escape') closeHelp(); return; }
    if (G.mode !== 'play') return;
    if (G.overlay) {
      if (e.code === 'KeyZ' || e.code === 'Backspace' || e.code === 'KeyU') { e.preventDefault(); undo(); }
      else if (e.code === 'KeyR') { e.preventDefault(); restart(); }
      else if (e.code === 'Escape' && G.overlay !== 'death' && G.overlay !== 'win') closeOverlay();
      return;
    }
    Snd.init();
    const a = KEYS[e.code];
    if (a !== undefined) {
      e.preventDefault();
      const now = performance.now();
      if (e.repeat && now - lastKey < 120) return;
      lastKey = now; act(a);
    } else if (e.code === 'KeyZ' || e.code === 'Backspace' || e.code === 'KeyU') { e.preventDefault(); undo(); }
    else if (e.code === 'KeyR') { e.preventDefault(); restart(); }
    else if (e.code === 'KeyH') showHint();
    else if (e.code === 'Escape') showScreen('title');
  });

  // D-pad med upprepning när man håller inne
  let rep = null;
  function stopRep() { if (rep) { clearTimeout(rep); rep = null; } }
  document.querySelectorAll('[data-dir]').forEach(b => {
    const d = +b.dataset.dir;
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); Snd.init(); stopRep();
      b.setPointerCapture && b.setPointerCapture(e.pointerId);
      act(d);
      const loop = () => { act(d); rep = setTimeout(loop, 150); };
      rep = setTimeout(loop, 300);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => b.addEventListener(n, stopRep));
    b.addEventListener('contextmenu', e => e.preventDefault());
  });
  window.addEventListener('blur', stopRep);

  function press(id, fn) {
    const b = $(id);
    b.addEventListener('click', e => { e.preventDefault(); Snd.init(); fn(); });
  }
  $('shootBtn').addEventListener('pointerdown', e => { e.preventDefault(); Snd.init(); act(4); });
  $('shootBtn').addEventListener('keydown', e => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); e.stopPropagation(); act(4); } });
  press('undoBtn', undo);
  press('restartBtn', () => { if (!G.s || G.s.moves === 0) return; Snd.play('click'); restart(); toast('Banan började om. Ångra tar dig tillbaka.'); });
  press('menuBtn', () => { Snd.play('click'); showScreen('title'); });
  press('hintBtn', () => { Snd.play('click'); if (!G.overlay) showHint(); });
  press('helpBtn', () => { Snd.play('click'); showHelp(); });
  press('howBtn', () => { Snd.play('click'); showHelp(); });
  press('helpClose', closeHelp);
  $('gazeToggle').addEventListener('change', e => { G.showGaze = e.target.checked; store.set('gaze', G.showGaze); });
  function closeHelp() { $('help').hidden = true; }
  function syncSound() {
    document.querySelectorAll('.soundBtn').forEach(b => { b.setAttribute('aria-pressed', String(Snd.on)); b.classList.toggle('off', !Snd.on); b.setAttribute('aria-label', Snd.on ? 'Stäng av ljud' : 'Slå på ljud'); });
  }
  document.querySelectorAll('.soundBtn').forEach(b => b.addEventListener('click', () => { Snd.on = !Snd.on; store.set('sound', Snd.on); Snd.init(); syncSound(); Snd.play('click'); }));

  $('overlay').addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    Snd.init(); Snd.play('click');
    const a = b.dataset.act;
    if (a === 'play' || a === 'close') closeOverlay();
    else if (a === 'undo') undo();
    else if (a === 'restart') restart();
    else if (a === 'next') loadLevel(G.li + 1, true);
    else if (a === 'menu') showScreen('title');
    else if (a === 'hint') showHint();
  });

  // svep på brädet: varje ~26 px dragning = ett steg
  let sw = null;
  canvas.addEventListener('pointerdown', e => { Snd.init(); sw = { x: e.clientX, y: e.clientY, id: e.pointerId }; canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!sw || e.pointerId !== sw.id) return;
    const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
    const th = Math.max(22, canvas.clientWidth / 14);
    if (Math.max(Math.abs(dx), Math.abs(dy)) < th) return;
    const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
    act(d);
    sw.x = e.clientX; sw.y = e.clientY;
  });
  ['pointerup', 'pointercancel'].forEach(n => canvas.addEventListener(n, () => { sw = null; }));

  window.addEventListener('resize', resize);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
  document.addEventListener('gesturestart', e => e.preventDefault());

  // ---------- start ----------
  function boot() {
    T = SP.build();
    SP.drawTitle($('logo'), 'HJÄRTVALV');
    $('icoHeart').src = iconFor('heart');
    // stjärnikon för skott
    const sc = document.createElement('canvas'); sc.width = sc.height = 9;
    const sg = sc.getContext('2d');
    ['....1....', '...121...', '...121...', '111232111', '122232221', '.1222221.', '.1221221.', '.121.121.', '.11...11.'].forEach((r, y) => {
      for (let x = 0; x < 9; x++) { const c = r[x]; if (c === '1') sg.fillStyle = '#1e1430'; else if (c === '2') sg.fillStyle = '#f4c542'; else if (c === '3') sg.fillStyle = '#fff0a8'; else continue; sg.fillRect(x, y, 1, 1); }
    });
    $('icoShot').src = sc.toDataURL();
    // dekorrad på titelskärmen
    const parade = $('parade'), pg = parade.getContext('2d');
    parade.width = 6 * 20; parade.height = 18;
    [T.pip[2], T.heart, T.block, T.chestOpen, T.eye, T.skull[1]].forEach((sp, i) => pg.drawImage(sp, i * 20 + 2, 1));
    syncSound();
    renderLevelList();
    showScreen('title');
    requestAnimationFrame(draw);
  }
  boot();
})();
