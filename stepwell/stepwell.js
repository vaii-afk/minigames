/* Stepwell: a flip-screen platformer. Climb out of a stepwell before the monsoon fills it.
   One room is 10 squares by 3 floors. The world is drawn in room coordinates, 640 × 378. */
(function () {
  const TW = 64, FH = 126, RW = 640, RH = 378, HUD = 26;
  const TOTAL_TIME = 25 * 60;
  const HANG = 98;        // feet below the ledge while hanging
  const HALF = 10;        // half body width for walls

  const cv = document.getElementById('game');
  const ctx = cv.getContext('2d');
  const W = RW, H = RH + HUD;
  function fit() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  fit(); addEventListener('resize', fit);

  // ---------- input ----------
  const keys = {}, hit = {};
  const MAP = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'up', w: 'up', W: 'up',
    ArrowDown: 'down', s: 'down', S: 'down', Shift: 'shift', ' ': 'strike', j: 'strike', J: 'strike', Enter: 'enter', p: 'pause', P: 'pause', Escape: 'pause', m: 'mute', M: 'mute' };
  addEventListener('keydown', e => {
    const k = MAP[e.key]; if (!k) return;
    if (['left', 'right', 'up', 'down', 'strike'].includes(k)) e.preventDefault();
    if (!keys[k]) hit[k] = true; keys[k] = true;
  });
  addEventListener('keyup', e => { const k = MAP[e.key]; if (k) keys[k] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  document.querySelectorAll('[data-k]').forEach(b => {
    const k = b.dataset.k;
    const on = e => { e.preventDefault(); if (!keys[k]) hit[k] = true; keys[k] = true; b.classList.add('on'); };
    const off = e => { e.preventDefault(); keys[k] = false; b.classList.remove('on'); };
    b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off);
  });
  const pressed = k => { const v = hit[k]; hit[k] = false; return v; };

  // ---------- sound (tiny, optional) ----------
  let actx = null, muted = FP.load('stepwell:muted', false);
  function sfx(type) {
    if (muted) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
      const S = { clang: [1400, 'square', .07, .08], hit: [180, 'sawtooth', .12, .12], thud: [90, 'sine', .15, .25], jar: [660, 'triangle', .1, .2], gate: [220, 'square', .04, .4], snap: [900, 'sawtooth', .05, .06], step: [120, 'sine', .03, .04] }[type];
      if (!S) return;
      o.type = S[1]; o.frequency.setValueAtTime(S[0], t); if (type === 'jar') o.frequency.linearRampToValueAtTime(990, t + S[3]);
      g.gain.setValueAtTime(S[2], t); g.gain.exponentialRampToValueAtTime(0.0001, t + S[3]);
      o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + S[3]);
    } catch (e) {}
  }

  // ---------- level ----------
  let L, grid, ROWS, COLS, guards, spikes, looses, debris, rubble, gatesOpen, gateLift, levelIndex, timeLeft, msg, msgT;
  const floorY = r => (r + 1) * FH;
  const tile = (r, c) => (r < 0 ? ' ' : r >= ROWS ? 'V' : c < 0 || c >= COLS ? '#' : grid[r][c]);
  const hasFloor = ch => ch !== ' ' && ch !== '#' && ch !== 'V';
  const isGate = ch => ch === 'A' || ch === 'B';
  const solid = (r, c) => { const ch = tile(r, c); return ch === '#' || (isGate(ch) && gateLift[ch] < 0.7); };
  const colOf = x => Math.floor(x / TW);

  const save = () => FP.save('stepwell:save', { level: levelIndex, timeLeft, maxhp: P.maxhp, armed: P.armed });

  function loadLevel(i, keepStats) {
    levelIndex = i; L = window.STEPWELL_LEVELS[i];
    grid = L.map.map(r => r.split(''));
    ROWS = grid.length; COLS = grid[0].length;
    guards = []; spikes = {}; looses = {}; debris = []; rubble = {}; gatesOpen = {}; gateLift = { A: 0, B: 0 };
    let start = [ROWS - 1, 1];
    grid.forEach((row, r) => row.forEach((ch, c) => {
      if (ch === '@') { start = [r, c]; grid[r][c] = '-'; }
      if (ch === 'G' || ch === 'C') {
        const s = ch === 'C' ? L.captain : L.guard;
        guards.push({ x: c * TW + TW / 2, row: r, dir: -1, hp: s.hp, max: s.hp, skill: s.skill, captain: ch === 'C', state: 'idle', t: 0, cool: 1, phase: 0, engaged: false, woke: false, say: '', sayT: 0, greeted: false });
        grid[r][c] = '-';
      }
      if (ch === '^') spikes[r + ',' + c] = { up: 0, near: 0 };
      if (ch === '~') looses[r + ',' + c] = { shake: -1 };
    }));
    const keep = keepStats ? { maxhp: P.maxhp, armed: P.armed } : null;
    P = newPlayer(start[0], start[1]);
    if (keep) { P.maxhp = keep.maxhp; P.hp = keep.maxhp; P.armed = keep.armed; }
    else if (levelStart) { P.maxhp = levelStart.maxhp; P.hp = levelStart.maxhp; P.armed = levelStart.armed; }
    levelStart = { maxhp: P.maxhp, armed: P.armed };
    if (P.armed) grid.forEach((row, r) => row.forEach((ch, c) => { if (ch === 'w') grid[r][c] = '-'; }));
    hintShown = {};
    // pigeons and tourists, placed the same way every time
    const R = FP.rng('stepwell-extras-' + i);
    pigeons = []; tourists = [];
    grid.forEach((row, r) => row.forEach((ch, c) => {
      if (ch !== '-' || (r === start[0] && Math.abs(c - start[1]) < 2)) return;
      if (guards.some(g => g.row === r && Math.abs(colOf(g.x) - c) < 2)) return;
      const v = R();
      if (v < 0.09) pigeons.push({ x: c * TW + 20 + R() * 24, y: floorY(r) - 6, row: r, dir: R() < 0.5 ? -1 : 1, fly: 0, vx: 0, vy: 0, seed: R() });
      else if (v > 0.965 && tourists.length < 3) tourists.push({ x: c * TW + TW / 2, row: r, dir: R() < 0.5 ? -1 : 1, flash: 0, snapped: false, line: '', phase: 0 });
    }));
  }
  let levelStart = null, hintShown = {}, pigeons = [], tourists = [];
  let stats = FP.load('stepwell:stats', null) || { selfies: 0, breaks: 0 };
  const GREET = ['Ticket, please.', 'We closed at five.', 'No photography.', 'Exit is through the gift shop.', 'You can’t sit on the steps.'];
  const CAPTAIN = ['Thirty years here. Nobody leaves without a ticket.', 'I have the only key to the toilets.'];
  const EXCUSES = ['I’m only on contract.', 'Fine. I didn’t see anything.', 'Going on lunch.', 'I’ll write it in the register.', 'This isn’t in my job description.'];
  const SNAPS = ['Got you!', 'Wait, one more.', 'Is this a show?', 'Posting this.', 'Can you do that again?'];
  const pick = a => a[Math.floor(Math.random() * a.length)];
  function guardSay(g, t, dur) { g.say = t; g.sayT = dur || 2.2; }
  function updateExtras(dt) {
    for (const g of guards) {
      g.sayT = Math.max(0, g.sayT - dt);
      if (g.state === 'dead' || g.state === 'dying') continue;
      const sameRoom = Math.floor(g.x / RW) === Math.floor(P.x / RW) && Math.floor(g.row / 3) === Math.floor(P.row / 3);
      if (!g.woke && sameRoom && P.row === g.row && Math.abs(P.x - g.x) < 260) { g.woke = true; guardSay(g, 'Five more minutes.', 1.6); g.greetAt = 1.4; }
      if (g.engaged && !g.greeted && g.sayT <= 0) { g.greeted = true; guardSay(g, g.captain ? pick(CAPTAIN) : pick(GREET), 2.4); }
    }
    for (const b of pigeons) {
      if (b.fly > 0) { b.fly += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy -= 60 * dt; continue; }
      if (b.row === P.row && Math.abs(b.x - P.x) < 80 && P.state !== 'dead' && !['stand', 'crouch', 'step'].includes(P.state)) {
        b.fly = 0.01; b.dir = Math.sign(b.x - P.x) || 1; b.vx = b.dir * (90 + Math.random() * 60); b.vy = -120 - Math.random() * 60; sfx('step');
      }
    }
    for (const t of tourists) {
      t.flash = Math.max(0, t.flash - dt * 0.8);
      if (!t.snapped && P.state !== 'dead' && Math.abs(P.row - t.row) <= 1 && Math.abs(P.x - t.x) < 120) {
        t.snapped = true; t.flash = 1; t.line = pick(SNAPS); t.dir = Math.sign(P.x - t.x) || t.dir; stats.selfies++; FP.save('stepwell:stats', stats); sfx('snap');
      }
    }
  }

  // ---------- player ----------
  let P;
  function newPlayer(r, c) {
    return { x: c * TW + TW / 2, y: floorY(r), row: r, dir: 1, state: 'stand', t: 0, vx: 0, vy: 0, hp: 3, maxhp: 3, armed: false,
      phase: 0, hang: null, jump: null, fallFrom: r, blockT: 0, flash: 0, death: '', fightWith: null, landHurt: 0 };
  }
  const setState = (s) => { P.state = s; P.t = 0; };

  function moveX(e, dx) {
    // move an entity along its row, stopping at stone and closed gates
    let nx = e.x + dx;
    const lead = nx + Math.sign(dx) * HALF;
    const c = colOf(lead);
    if (dx !== 0 && solid(e.row, c)) {
      nx = dx > 0 ? c * TW - HALF - 0.01 : (c + 1) * TW + HALF + 0.01;
      e.x = nx; return false;
    }
    e.x = nx; return true;
  }
  function onFloor(e) { return hasFloor(tile(e.row, colOf(e.x))); }
  // distance to the edge of the floor ahead (Infinity if none within a square)
  function edgeAhead(e, dir) {
    const c = colOf(e.x);
    if (!hasFloor(tile(e.row, c + dir)) && !solid(e.row, c + dir)) return dir > 0 ? (c + 1) * TW - e.x : e.x - c * TW;
    return Infinity;
  }

  function startFall(fromRow) { setState('fall'); P.vy = Math.max(P.vy, 0); P.fallFrom = fromRow; }

  function tryClimbUp() {
    const c = colOf(P.x), r = P.row;
    for (const d of [P.dir]) {
      if (tile(r - 1, c) === ' ' && hasFloor(tile(r - 1, c + d)) && !solid(r - 1, c + d)) {
        const edge = d > 0 ? (c + 1) * TW : c * TW;
        if (Math.abs(edge - P.x) < TW * 0.75) {
          P.hang = { R: r - 1, edge, face: d };
          P.jump = { x0: P.x, y0: P.y, x1: edge - d * 12, y1: floorY(r - 1) + HANG };
          setState('jumpup'); return true;
        }
      }
    }
    return false;
  }
  function tryHangDown() {
    const c = colOf(P.x), r = P.row;
    for (const d of [P.dir, -P.dir]) {
      const n = tile(r, c + d);
      if (n === ' ' && tile(r + 1, c + d) !== 'V') {
        const edge = d > 0 ? (c + 1) * TW : c * TW;
        if (Math.abs(edge - P.x) < TW * 0.6) {
          P.hang = { R: r, edge, face: -d };
          P.jump = { x0: P.x, y0: P.y, x1: edge + d * 12, y1: floorY(r) + HANG };
          P.dir = -d; setState('lower'); return true;
        }
      }
    }
    return false;
  }
  function startJump(kind) {
    const d = P.dir;
    let dist = kind === 'run' ? 196 : 104, hgt = kind === 'run' ? 34 : 30, dur = kind === 'run' ? 0.62 : 0.52;
    const ea = edgeAhead(P, d);
    if (ea < (kind === 'run' ? 70 : 44)) dist += ea; // take off from the lip, not mid-stride
    P.jump = { x0: P.x, y0: P.y, dist, hgt, dur, d };
    setState(kind === 'run' ? 'rjump' : 'sjump');
  }

  function hurt(n, pushDir) {
    if (P.state === 'dead') return;
    P.hp -= n; P.flash = 0.4; sfx('hit');
    if (P.hp <= 0) return die('cut');
    if (pushDir && !['hang', 'climb', 'fall'].includes(P.state)) {
      moveX(P, pushDir * 16);
      if (!onFloor(P)) startFall(P.row); else setState('hurt');
    }
  }
  function die(how) {
    if (P.state === 'dead') return;
    P.hp = 0; P.death = how; setState('dead'); P.fightWith = null; sfx('thud');
  }

  function land() {
    const rows = P.row - P.fallFrom;
    P.y = floorY(P.row); P.vy = 0;
    const ch = tile(P.row, colOf(P.x));
    if (ch === '^') { const s = spikes[P.row + ',' + colOf(P.x)]; s.up = 1; s.near = 1; return die('spikes'); }
    if (rows >= 3) return die('fall');
    if (rows === 2) { hurt(1); sfx('thud'); }
    setState('land');
  }

  function fighting() {
    if (!P.armed) return null;
    let best = null, bd = 1e9;
    for (const g of guards) {
      if (g.state === 'dead' || g.state === 'dying' || g.row !== P.row || !g.engaged) continue;
      const d = Math.abs(g.x - P.x);
      if (d < 170 && d < bd) { bd = d; best = g; }
    }
    return best;
  }

  function updatePlayer(dt) {
    P.t += dt; P.flash = Math.max(0, P.flash - dt); P.blockT = Math.max(0, P.blockT - dt);
    const dirKey = keys.left && !keys.right ? -1 : keys.right && !keys.left ? 1 : 0;
    const s = P.state;

    if (s === 'dead') return;

    // ---- sword fighting ----
    const foe = ['stand', 'guard', 'run', 'stop', 'land', 'advance', 'retreat', 'strike', 'block', 'hurt', 'turn'].includes(s) ? fighting() : null;
    if (foe && ['stand', 'run', 'stop', 'turn', 'land'].includes(s)) { setState('guard'); }
    if (P.state === 'guard' || P.state === 'advance' || P.state === 'retreat' || P.state === 'strike' || P.state === 'block' || (P.state === 'hurt' && foe)) {
      if (!foe && P.state !== 'strike') { setState('stand'); return; }
      if (foe) P.dir = Math.sign(foe.x - P.x) || P.dir;
      P.fightWith = foe;
      switch (P.state) {
        case 'guard':
          if (pressed('strike')) { setState('strike'); P.struck = false; }
          else if (pressed('up')) { setState('block'); P.blockT = 0.28; }
          else if (dirKey === P.dir) setState('advance');
          else if (dirKey === -P.dir) setState('retreat');
          break;
        case 'advance': case 'retreat': {
          const sgn = P.state === 'advance' ? P.dir : -P.dir;
          if (P.state === 'advance' && foe && Math.abs(foe.x - P.x) < 44) { setState('guard'); break; }
          moveX(P, sgn * 120 * dt);
          if (!onFloor(P)) { startFall(P.row); break; }
          if (P.t > 0.2) setState('guard');
          break;
        }
        case 'strike':
          if (P.t > 0.13 && !P.struck) {
            P.struck = true;
            for (const g of guards) {
              if (g.row !== P.row || g.state === 'dead' || g.state === 'dying') continue;
              const dx = (g.x - P.x) * P.dir;
              if (dx > 0 && dx < 86) {
                const canBlock = ['guard', 'idle', 'advance', 'windup'].includes(g.state) && g.state !== 'stunned';
                if (canBlock && Math.random() < g.skill * (g.state === 'windup' ? 0.4 : 0.85)) { g.state = 'gblock'; g.t = 0; sfx('clang'); }
                else hitGuard(g);
              }
            }
          }
          if (P.t > 0.42) setState(foe ? 'guard' : 'stand');
          break;
        case 'block':
          if (P.t > 0.34) setState('guard');
          break;
        case 'hurt':
          if (P.t > 0.32) setState('guard');
          break;
      }
      return;
    }

    switch (s) {
      case 'stand':
        P.vx = 0;
        if (pressed('strike') && P.armed) { setState('strike'); P.struck = false; break; }
        if (pressed('up')) {
          const c = colOf(P.x);
          if (tile(P.row, c) === '>') { setState('exit'); break; }
          if (tryClimbUp()) break;
          if (dirKey === P.dir || dirKey === -P.dir) { if (dirKey !== P.dir) P.dir = dirKey; startJump('stand'); }
          else { P.jump = { y0: P.y }; setState('hop'); }
          break;
        }
        if (pressed('down')) { if (tryHangDown()) break; setState('crouch'); break; }
        if (dirKey) {
          if (dirKey !== P.dir) { P.dir = dirKey; setState('turn'); }
          else if (keys.shift) setState('step');
          else setState('run');
        }
        break;
      case 'turn':
        if (P.t > 0.12) setState(dirKey === P.dir && !keys.shift ? 'run' : 'stand');
        break;
      case 'crouch':
        if (!keys.down && P.t > 0.15) setState('stand');
        break;
      case 'run': {
        P.vx = Math.min(185, P.vx + 900 * dt);
        P.phase += dt * 11;
        if (pressed('up')) { startJump('run'); break; }
        if (dirKey === -P.dir) { P.dir = dirKey; P.vx = 0; setState('turn'); break; }
        if (!dirKey) { setState('stop'); break; }
        if (keys.shift) { P.vx = 0; setState('stand'); break; }
        const c0 = colOf(P.x);
        if (!moveX(P, P.dir * P.vx * dt)) P.vx = 0;
        const c1 = colOf(P.x);
        if (c1 !== c0 && tile(P.row, c1) === '^') { spikeAt(P.row, c1).up = 1; return die('spikes'); }
        if (!onFloor(P)) startFall(P.row);
        break;
      }
      case 'stop':
        P.vx = Math.max(0, P.vx - 1100 * dt);
        moveX(P, P.dir * P.vx * dt);
        if (!onFloor(P)) { startFall(P.row); break; }
        if (P.vx <= 0) setState('stand');
        break;
      case 'step': {
        // careful step: never walks off an edge
        const target = 30, sp = 100 * dt;
        const ea = edgeAhead(P, P.dir);
        const room = ea === Infinity ? sp : Math.max(0, ea - 6);
        moveX(P, P.dir * Math.min(sp, room));
        P.phase += dt * 7;
        if (P.t > target / 100 || room <= 0.01) setState('stand');
        break;
      }
      case 'hop': {
        const T = 0.36, k = Math.min(1, P.t / T);
        P.y = P.jump.y0 - 22 * Math.sin(Math.PI * k);
        if (k >= 1) { P.y = P.jump.y0; setState('land'); }
        break;
      }
      case 'sjump': case 'rjump': {
        const J = P.jump, k = Math.min(1, P.t / J.dur);
        const nx = J.x0 + J.d * J.dist * k;
        if (!moveX(P, nx - P.x)) J.dist = Math.abs(P.x - J.x0) / Math.max(k, 0.01); // hit a wall: drop down it
        P.y = J.y0 - J.hgt * Math.sin(Math.PI * k);
        // grab a ledge on the way down if Up or Shift is held
        if (k >= 1) {
          P.y = J.y0;
          if (onFloor(P)) land(); else { P.vy = 120; P.vx = J.d * 60; startFall(P.row); }
        }
        break;
      }
      case 'fall': {
        P.vy = Math.min(900, P.vy + 1500 * dt);
        const handsBefore = P.y - HANG;
        P.y += P.vy * dt;
        moveX(P, (P.vx || 0) * dt);
        P.vx *= 0.96;
        const handsAfter = P.y - HANG;
        if (keys.up || keys.shift) {
          // the ledge our hands just passed
          for (let R = Math.max(0, Math.floor(handsBefore / FH) - 1); R <= Math.floor(handsAfter / FH); R++) {
            const S = floorY(R);
            if (handsBefore <= S && handsAfter >= S - 2) {
              const c = colOf(P.x);
              if (hasFloor(tile(R, c))) continue;
              for (const d of [-1, 1]) {
                const edge = d > 0 ? (c + 1) * TW : c * TW;
                if (Math.abs(edge - P.x) < 30 && hasFloor(tile(R, c + d)) && !solid(R, c + d)) {
                  P.hang = { R, edge, face: d }; P.dir = d; P.x = edge - d * 12; P.y = S + HANG; P.row = R + 1; P.vy = 0;
                  setState('hang'); return;
                }
              }
            }
          }
        }
        while (P.y >= floorY(P.row)) {
          if (P.row >= ROWS) break;
          if (onFloor(P)) { land(); return; }
          P.row++;
        }
        if (P.row >= ROWS) return die('water');
        break;
      }
      case 'land':
        if (P.t > 0.16) setState(dirKey === P.dir && !keys.shift ? 'run' : 'stand');
        break;
      case 'jumpup': case 'lower': {
        const J = P.jump, T = s === 'jumpup' ? 0.24 : 0.36, k = Math.min(1, P.t / T);
        P.x = J.x0 + (J.x1 - J.x0) * k;
        P.y = J.y0 + (J.y1 - J.y0) * (s === 'jumpup' ? Math.sin(k * Math.PI / 2) : k);
        if (k >= 1) { P.row = P.hang.R + 1; setState('hang'); if (s === 'jumpup' && keys.up) setState('climb'); }
        break;
      }
      case 'hang': {
        P.dir = P.hang.face;
        P.x = P.hang.edge - P.hang.face * 12;
        P.y = floorY(P.hang.R) + HANG;
        touchLoose(P.hang.R, colOf(P.hang.edge + P.hang.face * 2));
        if (pressed('up') || (keys.up && P.t > 0.25)) { setState('climb'); break; }
        if (pressed('down') || (P.t > 4 && !keys.up)) { P.x = P.hang.edge - P.hang.face * 14; startFall(P.hang.R); P.vy = 0; P.row = P.hang.R + 1; }
        break;
      }
      case 'climb': {
        const T = 0.56, k = Math.min(1, P.t / T), h = P.hang;
        const sy = floorY(h.R) + HANG, ey = floorY(h.R);
        P.y = sy + (ey - sy) * Math.min(1, k * 1.25);
        P.x = h.edge - h.face * 12 + h.face * 28 * k;
        if (k > 0.5) P.row = h.R;
        if (k >= 1) { P.row = h.R; P.y = ey; P.hang = null; setState('stand'); }
        break;
      }
      case 'hurt':
        if (P.t > 0.3) setState('stand');
        break;
      case 'strike':
        if (P.t > 0.13 && !P.struck) { P.struck = true; for (const g of guards) { const dx = (g.x - P.x) * P.dir; if (g.row === P.row && dx > 0 && dx < 86 && g.state !== 'dead' && g.state !== 'dying') hitGuard(g); } }
        if (P.t > 0.42) setState('stand');
        break;
      case 'exit':
        if (P.t > 0.9) nextLevel();
        break;
    }

    // things you can touch
    if (['stand', 'run', 'step', 'land', 'stop', 'crouch', 'guard'].includes(P.state)) {
      const c = colOf(P.x), ch = tile(P.row, c);
      touchLoose(P.row, c);
      if (ch === 'a' || ch === 'b') openGate(ch.toUpperCase());
      if ('hHw'.includes(ch) && Math.abs(P.x - (c * TW + TW / 2)) < 26) pickUp(P.row, c, ch);
    }
  }

  function spikeAt(r, c) { return spikes[r + ',' + c] || { up: 0 }; }
  function touchLoose(r, c) {
    const L2 = looses[r + ',' + c];
    if (L2 && L2.shake < 0 && tile(r, c) === '~') { L2.shake = 0; sfx('step'); }
  }
  function openGate(G) { if (!gatesOpen[G]) { gatesOpen[G] = true; sfx('gate'); say('Somewhere, a stone screen slides open.'); } }
  function pickUp(r, c, ch) {
    grid[r][c] = '-'; sfx('jar');
    if (ch === 'h') { P.hp = Math.min(P.maxhp, P.hp + 1); say('Water from an old jar. Tastes like 1400 AD.'); }
    if (ch === 'H') { P.maxhp++; P.hp = P.maxhp; say('A big jar. You can take one more hit.'); }
    if (ch === 'w') { P.armed = true; levelStart.armed = true; say('A sword from the gift shop. Space strikes, Up blocks.'); }
  }
  function hitGuard(g) {
    g.hp--; sfx('hit');
    if (g.hp <= 0) { g.state = 'dying'; g.t = 0; guardSay(g, pick(EXCUSES), 2.6); stats.breaks++; FP.save('stepwell:stats', stats); return; }
    g.state = 'ghurt'; g.t = 0;
    const nx = g.x + P.dir * 16;
    if (hasFloor(tile(g.row, colOf(nx))) && !solid(g.row, colOf(nx + P.dir * HALF))) g.x = nx;
  }

  // ---------- guards ----------
  function clearBetween(row, x0, x1) {
    const a = Math.min(colOf(x0), colOf(x1)), b = Math.max(colOf(x0), colOf(x1));
    for (let c = a; c <= b; c++) if (solid(row, c)) return false;
    return true;
  }
  function updateGuard(g, dt) {
    g.t += dt; g.phase += dt * 8;
    if (g.state === 'dead') return;
    if (g.state === 'dying') { if (g.t > 0.9) g.state = 'dead'; return; }
    const pAlive = P.state !== 'dead';
    const pHere = pAlive && P.row === g.row && !['hang', 'climb', 'jumpup', 'lower', 'fall'].includes(P.state);
    const dx = P.x - g.x, adx = Math.abs(dx);
    g.engaged = pHere && adx < 220 && clearBetween(g.row, g.x, P.x);
    if (['ghurt', 'gblock', 'stunned', 'windup', 'gstrike', 'recover'].includes(g.state)) {
      if (g.state === 'ghurt' && g.t > 0.35) { g.state = 'guard'; g.cool = 0.4; }
      if (g.state === 'gblock' && g.t > 0.28) { g.state = 'guard'; g.cool = 0.2; }
      if (g.state === 'stunned' && g.t > 0.7) { g.state = 'guard'; g.cool = 0.5; }
      if (g.state === 'windup' && g.t > 0.44 - g.skill * 0.14) { g.state = 'gstrike'; g.t = 0; guardSwing(g); }
      if (g.state === 'gstrike' && g.t > 0.14) { g.state = 'recover'; g.t = 0; }
      if (g.state === 'recover' && g.t > 0.3) { g.state = 'guard'; g.cool = (0.5 + Math.random() * 0.9) * (1.25 - g.skill * 0.6); }
      return;
    }
    if (!g.engaged) { g.state = 'idle'; return; }
    g.dir = Math.sign(dx) || g.dir;
    if (adx > 68) {
      g.state = 'advance';
      const step = g.dir * (60 + g.skill * 40) * dt;
      const ahead = g.x + step + g.dir * 18;
      if (hasFloor(tile(g.row, colOf(ahead))) && !solid(g.row, colOf(ahead))) g.x += step;
    } else {
      g.state = 'guard';
      if (adx < 40) { const back = g.x - g.dir * 50 * dt; if (hasFloor(tile(g.row, colOf(back - g.dir * 14)))) g.x = back; }
      g.cool -= dt;
      if (g.cool <= 0) { g.state = 'windup'; g.t = 0; }
    }
  }
  function guardSwing(g) {
    if (P.state === 'dead' || P.row !== g.row) return;
    const dx = (P.x - g.x) * g.dir;
    if (dx <= 0 || dx > 88) return;
    if (P.state === 'block' && P.blockT > 0) { g.state = 'stunned'; g.t = 0; sfx('clang'); return; }
    hurt(g.captain ? 1 : 1, g.dir);
  }

  // ---------- traps ----------
  let clock = 0;
  function updateTraps(dt) {
    clock += dt;
    for (const k in spikes) {
      const s = spikes[k], [r, c] = k.split(',').map(Number);
      const near = P.state !== 'dead' && P.row === r && Math.abs(colOf(P.x) - c) <= 1;
      if (near) s.near = 1.2; else s.near -= dt;
      s.up = s.near > 0 ? Math.min(1, s.up + dt * 10) : Math.max(0, s.up - dt * 3);
    }
    for (const k in looses) {
      const l = looses[k]; if (l.shake < 0) continue;
      l.shake += dt;
      if (l.shake > 0.42 && l.shake < 10) {
        const [r, c] = k.split(',').map(Number);
        grid[r][c] = ' '; l.shake = 99;
        let lr = r + 1; while (lr < ROWS && !hasFloor(tile(lr, c))) lr++;
        debris.push({ x: c * TW + TW / 2, y: floorY(r), vy: 0, toRow: lr, col: c });
        if (P.row === r && colOf(P.x) === c && ['stand', 'run', 'step', 'land', 'stop', 'crouch', 'guard'].includes(P.state)) startFall(r);
        if (P.state === 'hang' && P.hang.R === r && colOf(P.hang.edge + P.hang.face * 2) === c) { startFall(r); P.row = r + 1; }
      }
    }
    for (const d of debris) {
      d.vy += 1500 * dt; d.y += d.vy * dt;
      if (d.toRow < ROWS && d.y >= floorY(d.toRow)) {
        d.done = true; rubble[d.toRow + ',' + d.col] = true; sfx('thud');
        if (P.row === d.toRow && colOf(P.x) === d.col && P.state !== 'dead' && P.state !== 'fall') hurt(1);
        touchLoose(d.toRow, d.col);
      } else if (d.y > floorY(ROWS) + 40) d.done = true;
    }
    debris = debris.filter(d => !d.done);
    for (const G of ['A', 'B']) if (gatesOpen[G]) gateLift[G] = Math.min(1, gateLift[G] + dt * 0.8);
    // slicers
    if (P.state !== 'dead') {
      const c = colOf(P.x);
      if (tile(P.row, c) === '|' && Math.abs(P.x - (c * TW + TW / 2)) < 16 && slicerClosed(P.row, c) && !['hang', 'climb', 'fall', 'jumpup', 'lower'].includes(P.state)) die('slicer');
    }
  }
  const slicerPhase = (r, c) => (clock + c * 0.37 + r * 0.21) % 1.7;
  const slicerClosed = (r, c) => slicerPhase(r, c) < 0.2;

  // ---------- game flow ----------
  let mode = 'title', deadT = 0, room = { x: 0, y: 0 }, last = performance.now(), acc = 0, paused = false;
  function say(t) { msg = t; msgT = 3.2; }
  function nextLevel() {
    if (levelIndex + 1 >= window.STEPWELL_LEVELS.length) return win();
    loadLevel(levelIndex + 1, true); save();
    mode = 'card'; cardT = 0;
  }
  let cardT = 0;
  function win() {
    mode = 'won';
    FP.save('stepwell:save', null);
    const used = TOTAL_TIME - timeLeft;
    const best = FP.load('stepwell:best', null);
    if (!best || used < best) FP.save('stepwell:best', used);
    const run = Object.assign({}, stats); FP.save('stepwell:stats', null); stats = { selfies: 0, breaks: 0 };
    FP.slip({
      title: 'You climbed out.',
      note: 'the staff are writing a report',
      lines: ['Time: ' + FP.fmtTime(used), 'Guards who went on break: ' + run.breaks, 'Strangers’ photos you’re in: ' + run.selfies, best && used >= best ? 'Best: ' + FP.fmtTime(best) : 'A new best.'],
      shareText: `I climbed out of Stepwell in ${FP.fmtTime(used)}. ${run.breaks} guards went on break. I'm in ${run.selfies} strangers' photos.\nFree Period · ${FP.URL}`,
    });
  }
  function begin(fresh) {
    const s = !fresh && FP.load('stepwell:save', null);
    levelStart = null;
    if (s) { timeLeft = s.timeLeft; levelStart = { maxhp: s.maxhp, armed: s.armed }; loadLevel(s.level, false); }
    else { timeLeft = TOTAL_TIME; stats = { selfies: 0, breaks: 0 }; FP.save('stepwell:stats', stats); loadLevel(0, false); }
    mode = 'card'; cardT = 0;
    document.getElementById('menu').hidden = true;
  }
  document.getElementById('start').onclick = () => begin(true);
  const cont = document.getElementById('continue');
  const saved = FP.load('stepwell:save', null);
  if (saved) { cont.hidden = false; cont.textContent = 'Continue level ' + (saved.level + 1) + ' (' + FP.fmtTime(saved.timeLeft) + ' left)'; cont.onclick = () => begin(false); }

  function step(dt) {
    if (pressed('mute')) { muted = !muted; FP.save('stepwell:muted', muted); FP.toast(muted ? 'Sound off.' : 'Sound on.'); }
    if (mode === 'card') {
      cardT += dt;
      if (cardT > 0.5 && (pressed('enter') || pressed('strike') || pressed('up') || cardT > 3.2)) { mode = 'play'; for (const k in hit) hit[k] = false; }
      return;
    }
    if (mode !== 'play') return;
    if (pressed('pause')) paused = !paused;
    if (paused) return;
    timeLeft -= dt;
    if (timeLeft <= 0) { timeLeft = 0; mode = 'flooded'; FP.save('stepwell:save', null); return; }
    msgT = Math.max(0, (msgT || 0) - dt);
    updatePlayer(dt);
    for (const g of guards) updateGuard(g, dt);
    updateExtras(dt);
    updateTraps(dt);
    if (P.state === 'dead') {
      deadT += dt;
      if (deadT > 1.6 && (pressed('enter') || pressed('strike') || pressed('up') || deadT > 4)) { deadT = 0; loadLevel(levelIndex, false); save(); }
    } else deadT = 0;
    hit.up = hit.down = hit.strike = hit.enter = false; // a press counts on the tick it lands, not later
    // which room the camera shows
    room.x = Math.max(0, Math.min(COLS / 10 - 1, Math.floor(P.x / RW)));
    room.y = Math.max(0, Math.min(ROWS / 3 - 1, Math.floor(Math.min(P.row, ROWS - 1) / 3)));
    const hk = room.x + ',' + room.y;
    if (L.hints && L.hints[hk] && !hintShown[hk]) { hintShown[hk] = true; say(L.hints[hk]); }
  }

  // ---------- drawing ----------
  const INK = '#3a2238';
  const PAL = [
    { sky: ['#ffd8b8', '#f7a98b'], wall: '#f2bf8f', wallHi: '#ffd9ae', wallLo: '#d99a6c', niche: '#5fb8b0', stone: '#e8a873', stoneHi: '#ffd2a1', stoneLo: '#b9714a', water: ['#5fd0c6', '#2f9fa3'] },
    { sky: ['#ffd0c4', '#f39aa0'], wall: '#f0b496', wallHi: '#ffd6bf', wallLo: '#d48d7a', niche: '#6aa6d6', stone: '#e59b7f', stoneHi: '#ffc9ae', stoneLo: '#b06455', water: ['#6bd3d0', '#3497a8'] },
    { sky: ['#9fd9f2', '#ffe2a0'], wall: '#f5c782', wallHi: '#ffe3ad', wallLo: '#dca263', niche: '#4fb6a0', stone: '#ecb26c', stoneHi: '#ffd99a', stoneLo: '#b97d40', water: ['#5fd6c3', '#2e9c99'] },
  ];
  const pal = () => PAL[levelIndex] || PAL[0];
  function rr(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
  function dot(x, y, r, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }

  function drawBackground() {
    const p = pal();
    const g = ctx.createLinearGradient(0, 0, 0, RH);
    g.addColorStop(0, p.sky[0]); g.addColorStop(1, p.sky[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, RW, RH);
    const off = (room.x * 96 + room.y * 40) % 192;
    // the far wall: courses of stepped stairs, the pattern that makes a stepwell look like a stepwell
    ctx.fillStyle = p.wall; ctx.fillRect(0, 0, RW, RH);
    for (let row = 0; row < 7; row++) {
      const y = row * 58 + 18, shift = (row % 2) * 96 - off;
      for (let k = -1; k < 6; k++) {
        const x = k * 192 + shift;
        // a little pyramid of steps
        for (let s = 0; s < 5; s++) {
          ctx.fillStyle = s % 2 ? p.wallHi : p.wallLo;
          ctx.globalAlpha = 0.55;
          ctx.fillRect(x + s * 12, y + 40 - s * 8, 96 - s * 24, 8);
        }
        ctx.globalAlpha = 1;
        // an arched niche between pyramids, shaded turquoise
        const nx = x + 120, ny = y + 6;
        ctx.fillStyle = p.wallLo; ctx.beginPath(); ctx.moveTo(nx - 2, ny + 46); ctx.lineTo(nx - 2, ny + 16); ctx.quadraticCurveTo(nx + 24, ny - 12, nx + 50, ny + 16); ctx.lineTo(nx + 50, ny + 46); ctx.fill();
        ctx.fillStyle = p.niche; ctx.globalAlpha = 0.55; ctx.beginPath(); ctx.moveTo(nx + 4, ny + 46); ctx.lineTo(nx + 4, ny + 18); ctx.quadraticCurveTo(nx + 24, ny - 4, nx + 44, ny + 18); ctx.lineTo(nx + 44, ny + 46); ctx.fill(); ctx.globalAlpha = 1;
      }
    }
    // sunlight falling in from the top of the well
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 4; k++) {
      const sx = ((k * 190 + 60 - off * 0.6) % 820) - 90, a = 0.06 + 0.03 * Math.sin(clock * 0.7 + k);
      const gr = ctx.createLinearGradient(sx, 0, sx + 140, RH); gr.addColorStop(0, `rgba(255,240,200,${a * 2})`); gr.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx + 60, 0); ctx.lineTo(sx + 220, RH); ctx.lineTo(sx + 120, RH); ctx.fill();
    }
    ctx.restore();
    // dust in the light
    for (let i = 0; i < 26; i++) { ctx.globalAlpha = 0.25 + 0.25 * Math.sin(clock + i); dot((i * 83 + clock * 6 + Math.sin(clock * 0.5 + i) * 10) % RW, (i * 47 + clock * 4) % RH, 1.2, '#fff6e0'); }
    ctx.globalAlpha = 1;
    // strings of flowers and little bells across the top of each room
    const sag = 26;
    ctx.strokeStyle = 'rgba(58,34,56,.45)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.quadraticCurveTo(RW / 2, 6 + sag * 2, RW, 6); ctx.stroke();
    for (let i = 1; i < 16; i++) {
      const t = i / 16, x = t * RW, y = 6 + sag * 4 * t * (1 - t);
      dot(x, y + 2, 4, i % 3 ? '#ffb43b' : '#ff7a59'); dot(x, y + 2, 1.5, '#ffe28a');
      if (i % 4 === 2) { const sw = Math.sin(clock * 2 + i) * 0.25; ctx.save(); ctx.translate(x, y + 5); ctx.rotate(sw); ctx.strokeStyle = 'rgba(58,34,56,.5)'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 10); ctx.stroke(); ctx.fillStyle = '#e8b33f'; ctx.beginPath(); ctx.moveTo(-4, 16); ctx.quadraticCurveTo(0, 6, 4, 16); ctx.closePath(); ctx.fill(); ctx.restore(); }
    }
  }

  function block(x, y, w, h, hi) {
    const p = pal();
    rr(x + 1, y + 1, w - 2, h - 2, 5); ctx.fillStyle = hi ? p.stone : p.stoneLo; ctx.fill();
    ctx.fillStyle = p.stoneHi; ctx.globalAlpha = 0.7; ctx.fillRect(x + 5, y + 3, w - 10, 3); ctx.globalAlpha = 1;
  }
  function drawRoom() {
    const ox = room.x * 10, oy = room.y * 3, p = pal();
    for (let r = oy; r < oy + 3; r++) for (let c = ox - 1; c <= ox + 10; c++) {
      const ch = tile(r, c); const x = (c - ox) * TW, top = (r - oy) * FH, fy = top + FH;
      if (ch === '#') {
        ctx.fillStyle = p.stoneLo; ctx.fillRect(x, top, TW, FH);
        for (let k = 0; k < 4; k++) block(x + (k % 2 ? -TW / 2 : 0), top + k * 31.5, TW, 31.5, true), block(x + (k % 2 ? TW / 2 : TW), top + k * 31.5, TW, 31.5, true);
        // a carved band of little diamonds
        ctx.fillStyle = p.stoneLo;
        for (let k = 0; k < 4; k++) { const dx = x + 8 + k * 16, dy = top + FH / 2; ctx.beginPath(); ctx.moveTo(dx, dy - 5); ctx.lineTo(dx + 5, dy); ctx.lineTo(dx, dy + 5); ctx.lineTo(dx - 5, dy); ctx.fill(); }
        continue;
      }
      if (!hasFloor(ch)) continue;
      let shake = 0;
      if (ch === '~') { const l = looses[r + ',' + c]; if (l && l.shake >= 0) shake = Math.sin(l.shake * 60) * 2; }
      const plateDown = (ch === 'a' || ch === 'b') && P.row === r && colOf(P.x) === c ? 3 : 0;
      const sy = fy - 6 + shake + plateDown;
      // shadow on the wall under the slab
      ctx.fillStyle = 'rgba(80,30,40,.16)'; ctx.fillRect(x, sy + 14, TW, 10);
      rr(x, sy, TW, 16, 3); ctx.fillStyle = ch === '~' ? p.stoneLo : p.stone; ctx.fill();
      ctx.fillStyle = p.stoneHi; ctx.fillRect(x + 1, sy, TW - 2, 4);
      ctx.fillStyle = 'rgba(80,30,40,.2)'; for (let k = 0; k < 4; k++) ctx.fillRect(x + 8 + k * 16, sy + 9, 6, 2);
      if (ch === '~') { ctx.strokeStyle = INK; ctx.globalAlpha = .55; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x + 12, sy + 2); ctx.lineTo(x + 28, sy + 12); ctx.lineTo(x + 40, sy + 4); ctx.lineTo(x + 52, sy + 10); ctx.stroke(); ctx.globalAlpha = 1; }
      if (ch === 'a' || ch === 'b') { rr(x + 14, fy - 9 + plateDown, TW - 28, 5, 2); ctx.fillStyle = '#ffe28a'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke(); }
      if (rubble[r + ',' + c]) for (let k = 0; k < 5; k++) dot(x + 12 + k * 10, fy - 8 + (k % 2) * 2, 4 + (k % 3), p.stoneLo);
      if (ch === '^') {
        const s = spikes[r + ',' + c], h = 4 + (s ? s.up : 0) * 26;
        for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(x + 6 + k * 12, fy - 6); ctx.lineTo(x + 12 + k * 12, fy - 6 - h); ctx.lineTo(x + 18 + k * 12, fy - 6); ctx.closePath(); ctx.fillStyle = '#f4f1ec'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.stroke(); }
      }
      if (ch === '|') {
        const ph = slicerPhase(r, c), closed = ph < 0.2, open = closed ? 0 : Math.min(1, (ph - 0.2) / 0.25);
        const cx = x + TW / 2, gap = 2 + open * 22;
        rr(cx - 30, top + 6, 60, 9, 3); ctx.fillStyle = INK; ctx.fill(); rr(cx - 30, fy - 13, 60, 7, 3); ctx.fill();
        for (const sgn of [-1, 1]) {
          ctx.beginPath(); ctx.moveTo(cx + sgn * gap, top + 15); ctx.lineTo(cx + sgn * (gap + 12), top + 62); ctx.lineTo(cx + sgn * gap, fy - 13); ctx.closePath();
          ctx.fillStyle = closed ? '#ffffff' : '#e7ecf2'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke();
        }
        if (closed) { ctx.fillStyle = 'rgba(255,90,110,.6)'; ctx.fillRect(cx - 1, top + 30, 2, 50); }
      }
      if (isGate(ch)) {
        const lift = gateLift[ch], gx = x + TW / 2 - 9, gh = (FH - 10) * (1 - lift);
        ctx.save(); ctx.beginPath(); ctx.rect(gx - 2, top, 22, FH - 6); ctx.clip();
        rr(gx, top - 4, 18, gh + 4, 3); ctx.fillStyle = '#7a4a6a'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = '#ffd59a';
        for (let yy = top + 6; yy < top + gh - 4; yy += 12) { ctx.beginPath(); ctx.arc(gx + 9, yy, 3.4, 0, 7); ctx.fill(); }
        ctx.restore();
      }
      if (ch === '>') {
        const dx = x + 8;
        const glow = ctx.createRadialGradient(dx + 24, fy - 50, 4, dx + 24, fy - 50, 70); glow.addColorStop(0, 'rgba(255,250,220,.9)'); glow.addColorStop(1, 'rgba(255,250,220,0)');
        ctx.fillStyle = glow; ctx.fillRect(dx - 50, top - 20, 150, FH + 10);
        ctx.beginPath(); ctx.moveTo(dx, fy - 6); ctx.lineTo(dx, top + 40); ctx.quadraticCurveTo(dx + 24, top + 2, dx + 48, top + 40); ctx.lineTo(dx + 48, fy - 6);
        ctx.fillStyle = '#9fe3ff'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
        dot(dx + 32, top + 52, 6, '#fff'); dot(dx + 26, top + 54, 5, '#fff'); // a cloud, outside
      }
      if (ch === 'h' || ch === 'H') {
        const cx = x + TW / 2, big = ch === 'H' ? 1.4 : 1, bob = Math.sin(clock * 3 + c) * 1.5;
        ctx.beginPath(); ctx.ellipse(cx, fy - 16 * big + bob, 9 * big, 10 * big, 0, 0, 7); ctx.fillStyle = ch === 'H' ? '#3fc6b4' : '#e2664a'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke();
        rr(cx - 4 * big, fy - 31 * big + bob, 8 * big, 7 * big, 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(cx - 5, fy - 20 * big + bob, 3, 6);
        if (Math.sin(clock * 4 + c) > 0.9) dot(cx + 8, fy - 30 * big, 1.5, '#fff');
      }
      if (ch === 'w') {
        const cx = x + TW / 2, bob = Math.sin(clock * 3) * 2;
        ctx.save(); ctx.translate(cx, fy - 16 + bob); ctx.rotate(-0.25);
        ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-18, 0); ctx.quadraticCurveTo(4, -2, 22, -8); ctx.stroke();
        ctx.strokeStyle = '#f4f6fa'; ctx.lineWidth = 3; ctx.stroke();
        ctx.strokeStyle = '#e8b33f'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-18, -6); ctx.lineTo(-18, 6); ctx.stroke();
        ctx.restore();
        // the gift shop tag
        rr(cx + 6, fy - 40 + bob, 22, 11, 3); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = INK; ctx.font = '700 7px JetBrains Mono, monospace'; ctx.fillText('SALE', cx + 8, fy - 32 + bob);
      }
    }
  }
  function drawWater() {
    if (room.y !== ROWS / 3 - 1) return;
    const k = 1 - timeLeft / TOTAL_TIME, p = pal();
    const wy = RH - 8 - k * 46 + Math.sin(clock * 2) * 2;
    const g = ctx.createLinearGradient(0, wy, 0, RH); g.addColorStop(0, p.water[0]); g.addColorStop(1, p.water[1]);
    ctx.globalAlpha = 0.8; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, RH);
    for (let x = 0; x <= RW; x += 12) ctx.lineTo(x, wy + Math.sin(x * 0.05 + clock * 3) * 2);
    ctx.lineTo(RW, RH); ctx.fill(); ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2; ctx.beginPath();
    for (let x = 0; x <= RW; x += 12) ctx.lineTo(x, wy + Math.sin(x * 0.05 + clock * 3) * 2);
    ctx.stroke();
    for (let i = 0; i < 7; i++) { // marigolds floating on top
      const fx = (i * 97 + clock * 8) % (RW + 20) - 10, fyy = wy + Math.sin(fx * 0.05 + clock * 3) * 2;
      dot(fx, fyy, 4, i % 2 ? '#ffb43b' : '#ff7a59'); dot(fx, fyy, 1.6, '#ffe28a');
    }
  }

  // ---------- characters ----------
  // posed by joint angles: 0 points down, positive swings toward the way they face
  const LOOKS = {
    you: { skin: '#c98a5e', top: '#2fb5a6', topLo: '#22887d', legs: '#3a2a4a', scarf: '#ff7a59', hair: '#2a1a2a' },
    guard: { skin: '#b67a54', top: '#c9b27a', topLo: '#a68f5c', legs: '#6b5a44', cap: '#6b5a44', hair: '#2a1a2a' },
    captain: { skin: '#a9704c', top: '#d8c088', topLo: '#b49d62', legs: '#5a4636', cap: '#c2456b', hair: '#d8d0c8' },
    tourist: { skin: '#f0c7a0', top: '#ff8fb1', topLo: '#e46f93', legs: '#4a6fa5', cap: '#ffe28a', hair: '#e9c46a' },
  };
  function figure(e, x, y, dir, pose, o) {
    const lk = LOOKS[o.look], big = o.big ? 1.12 : 1, sc = (o.scale || 1) * big;
    ctx.save(); ctx.translate(x, y); ctx.scale(dir * sc, sc);
    if (pose.rot) ctx.rotate(pose.rot);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const hip = { x: pose.hx || 0, y: -40 + (pose.crouch || 0) };
    const lean = pose.lean || 0;
    const sh = { x: hip.x + Math.sin(lean) * 28, y: hip.y - Math.cos(lean) * 28 };
    const limb = (from, a1, a2, l1, l2, w, col) => {
      const k = { x: from.x + Math.sin(a1) * l1, y: from.y + Math.cos(a1) * l1 };
      const e2 = { x: k.x + Math.sin(a2) * l2, y: k.y + Math.cos(a2) * l2 };
      ctx.lineWidth = w + 3; ctx.strokeStyle = INK; ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(k.x, k.y); ctx.lineTo(e2.x, e2.y); ctx.stroke();
      ctx.lineWidth = w; ctx.strokeStyle = col; ctx.stroke();
      return e2;
    };
    // the scarf streams behind you, longer when you run
    if (lk.scarf) {
      const sp = Math.min(1, Math.abs(e.vx || 0) / 200 + (['run', 'rjump', 'sjump', 'fall'].includes(e.state) ? 0.8 : 0.2));
      ctx.strokeStyle = INK; ctx.lineWidth = 7;
      const sx = sh.x - 3, sy = sh.y + 3, w1 = Math.sin(clock * 14) * 4 * sp, w2 = Math.sin(clock * 11 + 1) * 6 * sp;
      const path = () => { ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx - 14 * sp - 4, sy + 2 + w1, sx - 30 * sp - 6, sy + 6 + w2); };
      path(); ctx.stroke(); ctx.strokeStyle = lk.scarf; ctx.lineWidth = 4; path(); ctx.stroke();
    }
    limb(hip, pose.lb[0], pose.lb[1], 21, 21, 6, lk.legs);
    limb(sh, pose.ab[0], pose.ab[1], 15, 15, 5, lk.topLo);
    // torso: a tunic for you, a uniform with a belly for the staff
    const belly = o.look === 'guard' || o.look === 'captain' ? 6 : 0;
    const px = -Math.cos(lean), py = -Math.sin(lean);
    ctx.beginPath();
    ctx.moveTo(sh.x + px * 7, sh.y + py * 7);
    ctx.lineTo(sh.x - px * 7, sh.y - py * 7);
    ctx.quadraticCurveTo((sh.x + hip.x) / 2 - px * (9 + belly), (sh.y + hip.y) / 2 - py * (9 + belly), hip.x - px * 9, hip.y - py * 9 + 4);
    ctx.lineTo(hip.x + px * 9, hip.y + py * 9 + 4);
    ctx.closePath();
    ctx.fillStyle = lk.top; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
    if (o.look === 'guard' || o.look === 'captain') { // belt and a badge
      ctx.strokeStyle = '#5a3a2a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(hip.x - px * 9, hip.y - py * 9); ctx.lineTo(hip.x + px * 9, hip.y + py * 9); ctx.stroke();
      dot(sh.x - px * 2 + (hip.x - sh.x) * 0.3, sh.y - py * 2 + (hip.y - sh.y) * 0.3, 2.2, o.look === 'captain' ? '#ffd23f' : '#e8e2d0');
    } else if (o.look === 'you') {
      ctx.strokeStyle = '#ffe28a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(hip.x - px * 9, hip.y - py * 9 - 2); ctx.lineTo(hip.x + px * 9, hip.y + py * 9 - 2); ctx.stroke();
    }
    limb(hip, pose.lf[0], pose.lf[1], 21, 21, 6, lk.legs);
    const hand = limb(sh, pose.af[0], pose.af[1], 15, 15, 5, lk.top);
    // head
    const hd = { x: sh.x + Math.sin(lean) * 9, y: sh.y - 10 + (o.nod ? 4 : 0) };
    ctx.beginPath(); ctx.arc(hd.x, hd.y, 7.5, 0, 7); ctx.fillStyle = lk.skin; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
    if (o.look === 'you') {
      ctx.fillStyle = lk.hair; ctx.beginPath(); ctx.arc(hd.x - 1, hd.y - 1, 7.8, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      ctx.beginPath(); ctx.ellipse(hd.x - 7, hd.y - 2, 3, 4.5, 0.4, 0, 7); ctx.fill(); // a bun
      dot(hd.x + 4, hd.y, 1.3, INK);
    } else if (o.look === 'tourist') {
      ctx.fillStyle = lk.cap; ctx.beginPath(); ctx.ellipse(hd.x, hd.y - 5, 12, 3, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(hd.x, hd.y - 5, 7, Math.PI, 0); ctx.fill();
      ctx.fillStyle = INK; rr(hd.x + 1, hd.y - 2, 7, 3, 1); ctx.fill(); // sunglasses
    } else {
      // the cap, and a mustache with opinions
      ctx.fillStyle = lk.cap; ctx.beginPath(); ctx.ellipse(hd.x - 1, hd.y - 6, 9, 4, -0.15, 0, 7); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke();
      rr(hd.x + 2, hd.y - 6, 9, 2.5, 1); ctx.fill();
      ctx.fillStyle = lk.hair; ctx.beginPath(); ctx.moveTo(hd.x + 1, hd.y + 3); ctx.quadraticCurveTo(hd.x + 5, hd.y + 1, hd.x + 9, hd.y + 4); ctx.quadraticCurveTo(hd.x + 5, hd.y + 3.5, hd.x + 1, hd.y + 3); ctx.fill();
      if (o.nod) { ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(hd.x + 3, hd.y - 1); ctx.lineTo(hd.x + 6, hd.y - 1); ctx.stroke(); }
      else dot(hd.x + 4.5, hd.y - 1, 1.3, INK);
    }
    if (o.phone) { rr(hand.x - 3, hand.y - 12, 6, 10, 1.5); ctx.fillStyle = INK; ctx.fill(); }
    if (pose.sword != null) {
      const a = pose.sword, tx = hand.x + Math.sin(a) * 36, ty = hand.y + Math.cos(a) * 36;
      const path = () => { ctx.beginPath(); ctx.moveTo(hand.x, hand.y); ctx.quadraticCurveTo(hand.x + Math.sin(a) * 20 + 3, hand.y + Math.cos(a) * 20, tx, ty); };
      ctx.strokeStyle = INK; ctx.lineWidth = 5; path(); ctx.stroke(); ctx.strokeStyle = '#f4f6fa'; ctx.lineWidth = 2.5; path(); ctx.stroke();
      ctx.strokeStyle = '#e8b33f'; ctx.lineWidth = 3.5; ctx.beginPath();
      ctx.moveTo(hand.x + Math.cos(a) * 5, hand.y - Math.sin(a) * 5); ctx.lineTo(hand.x - Math.cos(a) * 5, hand.y + Math.sin(a) * 5); ctx.stroke();
    }
    ctx.restore();
  }
  const POSE = {
    stand: { lean: 0, lf: [0.06, 0.02], lb: [-0.06, -0.02], af: [0.12, 0.18], ab: [-0.1, -0.04] },
    crouch: { lean: 0.35, crouch: 16, lf: [1.2, -0.3], lb: [0.9, -0.6], af: [0.6, 0.9], ab: [0.3, 0.6] },
    guard: { lean: 0.05, crouch: 4, lf: [0.4, 0.15], lb: [-0.45, -0.15], af: [1.2, 1.7], ab: [-0.7, 0.6], sword: 1.25 },
    windup: { lean: -0.1, crouch: 4, lf: [0.35, 0.1], lb: [-0.45, -0.15], af: [2.5, 2.9], ab: [-0.7, 0.5], sword: 2.6 },
    strike: { lean: 0.28, crouch: 6, lf: [0.75, 0.2], lb: [-0.6, -0.4], af: [1.55, 1.6], ab: [-1.2, -0.6], sword: 1.6, hx: 8 },
    block: { lean: -0.05, crouch: 4, lf: [0.3, 0.1], lb: [-0.45, -0.15], af: [1.7, 2.6], ab: [-0.6, 0.6], sword: 3.05 },
    hurt: { lean: -0.35, crouch: 2, lf: [0.2, 0.3], lb: [-0.5, -0.1], af: [-0.8, -0.2], ab: [-1.2, -0.6] },
    hang: { lean: -0.05, lf: [0.08, 0.02], lb: [-0.08, 0.02], af: [3.05, 3.1], ab: [3.1, 3.12] },
    jump: { lean: 0.2, crouch: -2, lf: [1.1, 0.2], lb: [-0.5, -1.3], af: [2.3, 2.7], ab: [-0.9, -0.4] },
    fall: { lean: 0.05, lf: [0.3, 0.1], lb: [-0.2, -0.5], af: [2.6, 2.9], ab: [2.4, 2.8] },
    dead: { rot: -1.45, lean: 0, lf: [0.2, 0.1], lb: [-0.1, 0], af: [0.8, 1.6], ab: [-0.6, 0.2] },
    doze: { lean: 0.22, crouch: 3, lf: [0.1, 0.05], lb: [-0.1, 0], af: [0.3, 0.5], ab: [0.2, 0.4] },
    selfie: { lean: -0.05, lf: [0.1, 0.05], lb: [-0.12, -0.05], af: [2.4, 2.9], ab: [-0.3, 0.6] },
  };
  function runPose(ph, amp, lean) {
    const s = Math.sin(ph), c2 = Math.cos(ph);
    return { lean, crouch: Math.abs(c2) * 2, lf: [amp * s, amp * s - amp * 1.3 * Math.max(0, -c2)], lb: [-amp * s, -amp * s - amp * 1.3 * Math.max(0, c2)],
      af: [-amp * 0.9 * s, -amp * 0.9 * s + 0.8], ab: [amp * 0.9 * s, amp * 0.9 * s + 0.8] };
  }
  function mix(a, b, k) {
    const o = {}; for (const key of ['lean', 'crouch', 'hx']) o[key] = (a[key] || 0) * (1 - k) + (b[key] || 0) * k;
    for (const key of ['lf', 'lb', 'af', 'ab']) o[key] = [a[key][0] * (1 - k) + b[key][0] * k, a[key][1] * (1 - k) + b[key][1] * k];
    return o;
  }
  function withSword(p, armed, ang) { if (armed) return Object.assign({}, p, { sword: p.sword != null ? p.sword : ang }); return p; }
  function playerPose() {
    const s = P.state, a = P.armed;
    switch (s) {
      case 'run': return withSword(runPose(P.phase, 0.75, 0.2), a, 0.3);
      case 'step': return withSword(runPose(P.phase, 0.3, 0.05), a, 0.3);
      case 'stop': return withSword(mix(POSE.stand, POSE.crouch, 0.4), a, 0.3);
      case 'turn': return withSword(mix(POSE.stand, POSE.crouch, 0.2), a, 0.3);
      case 'sjump': case 'rjump': case 'hop': return withSword(POSE.jump, a, 0.6);
      case 'fall': return POSE.fall;
      case 'land': case 'crouch': return withSword(POSE.crouch, a, 0.4);
      case 'jumpup': return mix(POSE.jump, POSE.hang, Math.min(1, P.t / 0.24));
      case 'lower': return mix(POSE.crouch, POSE.hang, Math.min(1, P.t / 0.36));
      case 'hang': return POSE.hang;
      case 'climb': { const k = Math.min(1, P.t / 0.56); return k < 0.6 ? mix(POSE.hang, POSE.crouch, k / 0.6) : mix(POSE.crouch, POSE.stand, (k - 0.6) / 0.4); }
      case 'guard': case 'advance': case 'retreat': return POSE.guard;
      case 'strike': return P.t < 0.13 ? POSE.windup : P.t < 0.26 ? POSE.strike : POSE.guard;
      case 'block': return POSE.block;
      case 'hurt': return withSword(POSE.hurt, a, 0.2);
      case 'dead': return POSE.dead;
      case 'exit': return runPose(P.t * 8, 0.3, 0.05);
      default: return withSword(POSE.stand, a, 0.3);
    }
  }
  function guardPose(g) {
    switch (g.state) {
      case 'advance': return Object.assign(runPose(g.phase, 0.35, 0.08), { sword: 1.3 });
      case 'windup': return POSE.windup;
      case 'gstrike': return POSE.strike;
      case 'gblock': return POSE.block;
      case 'ghurt': return Object.assign({}, POSE.hurt, { sword: 0.4 });
      case 'stunned': return Object.assign({}, POSE.hurt, { sword: 2.4 });
      case 'dying': case 'dead': return POSE.dead;
      case 'idle': return g.woke ? Object.assign({}, POSE.stand, { sword: 0.25 }) : Object.assign({}, POSE.doze, { sword: 0.15 });
      default: return POSE.guard;
    }
  }
  function bubble(x, y, text) {
    ctx.font = '600 13px Kalam, cursive';
    const w = ctx.measureText(text).width + 18, bx = Math.max(6, Math.min(RW - w - 6, x - w / 2));
    rr(bx, y - 26, w, 22, 11); ctx.fillStyle = '#fffaf0'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = INK; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 4, y - 4.8); ctx.lineTo(x, y + 2); ctx.lineTo(x + 4, y - 4.8); ctx.fillStyle = '#fffaf0'; ctx.fill();
    ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.fillText(text, bx + w / 2, y - 10); ctx.textAlign = 'left';
  }
  function drawPigeon(b, sx, sy) {
    ctx.save(); ctx.translate(sx, sy); ctx.scale(b.dir, 1);
    if (b.fly > 0) {
      const f = Math.sin(clock * 40) * 6;
      ctx.fillStyle = '#9aa4b8'; ctx.beginPath(); ctx.moveTo(-2, -4); ctx.lineTo(-10, -8 - f); ctx.lineTo(2, -6); ctx.fill(); ctx.beginPath(); ctx.moveTo(-2, -4); ctx.lineTo(6, -9 + f); ctx.lineTo(2, -5); ctx.fill();
    }
    const peck = b.fly > 0 ? 0 : Math.max(0, Math.sin(clock * 3 + b.seed * 9)) > 0.9 ? 3 : 0;
    ctx.beginPath(); ctx.ellipse(0, -5, 7, 4.5, 0, 0, 7); ctx.fillStyle = '#b6bfd0'; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = INK; ctx.stroke();
    dot(6, -9 + peck, 3.2, '#8a96ae'); ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = '#ffb43b'; ctx.beginPath(); ctx.moveTo(9, -9 + peck); ctx.lineTo(12, -8 + peck); ctx.lineTo(9, -7.5 + peck); ctx.fill();
    dot(7, -10 + peck, 0.9, INK);
    ctx.fillStyle = '#7cc4a8'; ctx.fillRect(3, -7, 3, 2);
    ctx.restore();
  }
  function drawEntities() {
    const ox = room.x * RW, oy = room.y * 3 * FH;
    // tourists in the galleries, filming everything
    for (const t of tourists) {
      const sx = t.x - ox, sy = floorY(t.row) - 6 - oy;
      if (sx < -40 || sx > RW + 40 || sy < 0 || sy > RH + 20) continue;
      ctx.globalAlpha = 0.9;
      figure(t, sx, sy, t.dir, POSE.selfie, { look: 'tourist', scale: 0.82, phone: true });
      ctx.globalAlpha = 1;
      if (t.flash > 0) { ctx.globalAlpha = t.flash; dot(sx + t.dir * 14, sy - 78, 18 * (1.2 - t.flash), '#fff'); ctx.globalAlpha = 1; }
      if (t.flash > 0 && t.flash < 0.9) bubble(sx, sy - 92, t.line);
    }
    for (const b of pigeons) {
      const sx = b.x - ox, sy = b.y - oy;
      if (sx < -20 || sx > RW + 20 || sy < -20 || sy > RH + 20) continue;
      drawPigeon(b, sx, sy);
    }
    for (const g of guards) {
      const sx = g.x - ox, sy = floorY(g.row) - 6 - oy;
      if (sx < -60 || sx > RW + 60 || sy < 0 || sy > RH + 20) continue;
      ctx.globalAlpha = g.state === 'dead' ? 0.5 : 1;
      const asleep = g.state === 'idle' && !g.woke;
      figure(g, sx, sy + (g.state === 'dead' || g.state === 'dying' ? 4 : 0), g.dir, guardPose(g), { look: g.captain ? 'captain' : 'guard', big: g.captain, nod: asleep });
      ctx.globalAlpha = 1;
      if (asleep) { ctx.fillStyle = INK; ctx.font = '700 12px Kalam, cursive'; for (let i = 0; i < 3; i++) { const k = (clock * 0.6 + i / 3) % 1; ctx.globalAlpha = 1 - k; ctx.fillText('z', sx + g.dir * (8 + k * 14), sy - 78 - k * 26); } ctx.globalAlpha = 1; }
      if (g.state === 'windup') { ctx.globalAlpha = 0.5 + 0.5 * Math.sin(g.t * 40); dot(sx + g.dir * 18, sy - 96, 4, '#fff6b0'); ctx.globalAlpha = 1; }
      if (g.sayT > 0) bubble(sx, sy - (g.captain ? 104 : 94), g.say);
    }
    const px = P.x - ox, py = P.y - 6 - oy;
    if (!(P.flash > 0 && Math.floor(P.flash * 20) % 2)) {
      ctx.globalAlpha = P.state === 'exit' ? Math.max(0, 1 - P.t) : 1;
      figure(P, px, py + (P.state === 'dead' ? 4 : 0), P.dir, playerPose(), { look: 'you' });
      ctx.globalAlpha = 1;
    }
    for (const d of debris) { const sx = d.x - ox, sy = d.y - oy; rr(sx - 30, sy - 6, 60, 14, 3); ctx.fillStyle = pal().stoneLo; ctx.fill(); }
  }
  function lamp(x, y, lit) {
    ctx.beginPath(); ctx.moveTo(x - 8, y); ctx.quadraticCurveTo(x, y + 9, x + 8, y); ctx.closePath();
    ctx.fillStyle = lit ? '#e8b33f' : 'rgba(58,34,56,.18)'; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = lit ? INK : 'rgba(58,34,56,.3)'; ctx.stroke();
    if (lit) { ctx.fillStyle = '#ff7a59'; ctx.beginPath(); ctx.ellipse(x, y - 5, 2.6, 5 + Math.sin(clock * 12 + x) * 0.8, 0, 0, 7); ctx.fill(); }
  }
  function drawHUD() {
    ctx.fillStyle = '#fff4e2'; ctx.fillRect(0, RH, RW, HUD);
    ctx.fillStyle = INK; ctx.fillRect(0, RH, RW, 2);
    for (let i = 0; i < P.maxhp; i++) lamp(16 + i * 22, RH + 15, i < P.hp);
    const foe = P.fightWith && P.fightWith.state !== 'dead' ? P.fightWith : guards.find(g => g.engaged && g.state !== 'dead' && g.state !== 'dying');
    if (foe) for (let i = 0; i < foe.max; i++) { ctx.beginPath(); ctx.moveTo(RW - 16 - i * 16, RH + 7); ctx.lineTo(RW - 10 - i * 16, RH + 19); ctx.lineTo(RW - 22 - i * 16, RH + 19); ctx.closePath(); ctx.fillStyle = i < foe.hp ? (foe.captain ? '#c2456b' : '#a68f5c') : 'rgba(58,34,56,.15)'; ctx.fill(); }
    ctx.fillStyle = timeLeft < 120 ? '#d6334f' : INK;
    ctx.font = '700 11px JetBrains Mono, monospace'; ctx.textAlign = 'center';
    ctx.fillText(L.name.toUpperCase() + '   ·   WATER RISES IN ' + FP.fmtTime(timeLeft), RW / 2, RH + 17);
    ctx.textAlign = 'left';
    if (msgT > 0 && msg) {
      ctx.globalAlpha = Math.min(1, msgT * 2);
      ctx.font = '600 15px Kalam, cursive';
      const w = ctx.measureText(msg).width + 30;
      rr((RW - w) / 2, 34, w, 30, 15); ctx.fillStyle = INK; ctx.fill();
      ctx.fillStyle = '#fff4dc'; ctx.textAlign = 'center'; ctx.fillText(msg, RW / 2, 54); ctx.textAlign = 'left';
      ctx.globalAlpha = 1;
    }
  }
  function card(title, sub, kicker) {
    ctx.fillStyle = 'rgba(58,34,56,.35)'; ctx.fillRect(0, 0, RW, RH);
    let fs = 34; ctx.font = `italic 400 ${fs}px Fraunces, Georgia, serif`;
    while (ctx.measureText(title).width > RW - 120 && fs > 18) { fs -= 2; ctx.font = `italic 400 ${fs}px Fraunces, Georgia, serif`; }
    const w = Math.max(340, ctx.measureText(title).width + 60), h = 130, x = (RW - w) / 2, y = (RH - h) / 2;
    rr(x, y + 4, w, h, 22); ctx.fillStyle = INK; ctx.fill();
    rr(x, y, w, h, 22); ctx.fillStyle = '#fff4e2'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
    ctx.textAlign = 'center';
    if (kicker) { ctx.font = '16px Kalam, cursive'; ctx.fillStyle = '#c2456b'; ctx.fillText(kicker, RW / 2, y + 34); }
    ctx.font = `italic 400 ${fs}px Fraunces, Georgia, serif`; ctx.fillStyle = INK; ctx.fillText(title, RW / 2, y + 74);
    if (sub) { ctx.font = '12px JetBrains Mono, monospace'; ctx.fillStyle = 'rgba(58,34,56,.75)'; ctx.fillText(sub, RW / 2, y + 104); }
    ctx.textAlign = 'left';
  }
  function drawMonkey() {
    // a monkey on the ledge has seen everything
    const x = RW - 70, y = RH - 30 + Math.max(0, 30 - deadT * 60);
    ctx.save(); ctx.translate(x, y);
    ctx.beginPath(); ctx.ellipse(0, -14, 14, 16, 0, 0, 7); ctx.fillStyle = '#a5714a'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(12, -4); ctx.quadraticCurveTo(30, 0, 26, -24); ctx.stroke(); ctx.strokeStyle = '#a5714a'; ctx.lineWidth = 1.5; ctx.stroke();
    dot(0, -38, 12, '#a5714a'); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
    dot(-12, -40, 4.5, '#e9b08a'); dot(12, -40, 4.5, '#e9b08a');
    ctx.beginPath(); ctx.ellipse(0, -35, 8, 7, 0, 0, 7); ctx.fillStyle = '#f2c9a5'; ctx.fill();
    dot(-3.5, -39, 1.6, INK); dot(3.5, -39, 1.6, INK);
    ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(0, -33, 3, 0.2, Math.PI - 0.2); ctx.stroke();
    // slow clapping
    const clap = Math.abs(Math.sin(clock * 5)) * 6;
    ctx.fillStyle = '#e9b08a'; dot(-4 - clap, -20, 4, '#e9b08a'); dot(4 + clap, -20, 4, '#e9b08a');
    ctx.restore();
  }
  const DEATHS = {
    spikes: ['They added you to the Do Not Touch sign.', 'the spikes have been here since 1340'],
    fall: ['The audio guide did mention the steps.', 'there are 3,500 of them'],
    water: ['The well took you.', 'it has had eight hundred years of practice'],
    slicer: ['Those blades were here first.', 'still sharp, still on schedule'],
    cut: ['Beaten by a man on a contract salary.', 'he gets a certificate for this'],
  };
  function draw() {
    ctx.clearRect(0, 0, W, H);
    if (!L) return;
    drawBackground(); drawRoom(); drawEntities(); drawWater(); drawHUD();
    if (mode === 'card') card('Level ' + (levelIndex + 1) + ': ' + L.name, 'press Enter or tap to begin', ['closing time was an hour ago', 'the staff have been told', 'you can see the sky from here'][levelIndex]);
    if (P.state === 'dead' && mode === 'play') { const d = DEATHS[P.death] || ['Down you go.', '']; card(d[0], deadT > 1.6 ? 'Enter, Space or tap to try the level again' : d[1], 'the clock kept going'); drawMonkey(); }
    if (paused) card('Paused', 'P to carry on');
    if (mode === 'flooded') card('The well filled.', 'Reload to start again from the bottom', 'the staff went home');
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!document.hidden) {
      acc += dt;
      while (acc >= 1 / 60) { step(1 / 60); acc -= 1 / 60; }
    }
    draw();
    requestAnimationFrame(frame);
  }
  // tap the canvas to dismiss cards
  cv.addEventListener('pointerdown', () => { hit.enter = true; });
  addEventListener('pagehide', () => { if (mode === 'play' && P && P.state !== 'dead') save(); });
  setInterval(() => { if (mode === 'play') save(); }, 5000);

  // preview behind the menu
  loadLevel(0, false); timeLeft = TOTAL_TIME; room = { x: 0, y: ROWS / 3 - 1 };
  requestAnimationFrame(frame);

  // for tests
  window.__stepwell = { get P() { return P; }, get guards() { return guards; }, get mode() { return mode; }, begin, loadLevel: (i) => { loadLevel(i, false); mode = 'play'; } };
})();
