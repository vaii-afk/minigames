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
        guards.push({ x: c * TW + TW / 2, row: r, dir: -1, hp: s.hp, max: s.hp, skill: s.skill, captain: ch === 'C', state: 'idle', t: 0, cool: 1, phase: 0, engaged: false });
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
  }
  let levelStart = null, hintShown = {};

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
  function openGate(G) { if (!gatesOpen[G]) { gatesOpen[G] = true; sfx('gate'); say('Somewhere, a jaali screen slides open.'); } }
  function pickUp(r, c, ch) {
    grid[r][c] = '-'; sfx('jar');
    if (ch === 'h') { P.hp = Math.min(P.maxhp, P.hp + 1); say('Cold water. One more lamp.'); }
    if (ch === 'H') { P.maxhp++; P.hp = P.maxhp; say('A big jar. You can take one more hit now.'); }
    if (ch === 'w') { P.armed = true; levelStart.armed = true; say('A talwar. Space strikes, Up blocks when a guard swings.'); }
  }
  function hitGuard(g) {
    g.hp--; sfx('hit');
    if (g.hp <= 0) { g.state = 'dying'; g.t = 0; return; }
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
    FP.slip({
      title: 'You climbed out.',
      note: 'and the rain kept falling',
      lines: ['Time: ' + FP.fmtTime(used), 'Water left to rise: ' + FP.fmtTime(timeLeft), best && used >= best ? 'Best: ' + FP.fmtTime(best) : 'A new best.'],
      shareText: `I climbed out of Stepwell in ${FP.fmtTime(used)}.\nFree Period · ${FP.URL}`,
    });
  }
  function begin(fresh) {
    const s = !fresh && FP.load('stepwell:save', null);
    levelStart = null;
    if (s) { timeLeft = s.timeLeft; levelStart = { maxhp: s.maxhp, armed: s.armed }; loadLevel(s.level, false); }
    else { timeLeft = TOTAL_TIME; loadLevel(0, false); }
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
  const INK = '#1f1330';
  function stone(x, y, w, h, light) {
    ctx.fillStyle = light ? '#d79a62' : '#b97b4b'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,230,190,.35)'; ctx.fillRect(x, y, w, 3);
    ctx.fillStyle = 'rgba(40,20,30,.25)'; ctx.fillRect(x, y + h - 3, w, 3);
  }
  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, RH);
    g.addColorStop(0, L.sky[0]); g.addColorStop(1, L.sky[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, RW, RH);
    // the far wall of the well: stepped stairs running both ways, receding
    ctx.save(); ctx.globalAlpha = 0.18; ctx.fillStyle = INK;
    const off = (room.x * 37 + room.y * 53) % 64;
    for (let k = -2; k < 12; k++) {
      const bx = k * 128 - off;
      for (let s = 0; s < 6; s++) { ctx.fillRect(bx + s * 10, RH - 40 - s * 22 - (k % 2) * 60, 128 - s * 20, 6); }
    }
    ctx.globalAlpha = 0.12;
    for (let k = 0; k < 6; k++) {   // arched niches
      const nx = 40 + k * 110 - off / 2, ny = 60 + (k % 2) * 140;
      ctx.beginPath(); ctx.moveTo(nx, ny + 60); ctx.lineTo(nx, ny + 18); ctx.quadraticCurveTo(nx + 18, ny - 6, nx + 36, ny + 18); ctx.lineTo(nx + 36, ny + 60); ctx.fill();
    }
    ctx.restore();
  }
  function drawRoom() {
    const ox = room.x * 10, oy = room.y * 3;
    for (let r = oy; r < oy + 3; r++) for (let c = ox - 1; c <= ox + 10; c++) {
      const ch = tile(r, c); const x = (c - ox) * TW, top = (r - oy) * FH, fy = top + FH;
      if (ch === '#') {
        stone(x, top, TW, FH, false);
        ctx.strokeStyle = 'rgba(40,20,30,.25)'; ctx.lineWidth = 1;
        for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.moveTo(x, top + k * 32); ctx.lineTo(x + TW, top + k * 32); ctx.stroke(); }
        continue;
      }
      if (!hasFloor(ch)) continue;
      // floor slab, with the next floor's underside hanging from it
      let shake = 0;
      if (ch === '~') { const l = looses[r + ',' + c]; if (l && l.shake >= 0) shake = Math.sin(l.shake * 60) * 2; }
      const plateDown = (ch === 'a' || ch === 'b') && P.row === r && colOf(P.x) === c ? 3 : 0;
      stone(x, fy - 6 + shake + plateDown, TW, 16, ch !== '~');
      if (ch === '~') { ctx.strokeStyle = INK; ctx.globalAlpha = .5; ctx.beginPath(); ctx.moveTo(x + 12, fy - 4 + shake); ctx.lineTo(x + 28, fy + 6 + shake); ctx.lineTo(x + 40, fy - 2 + shake); ctx.stroke(); ctx.globalAlpha = 1; }
      if (ch === 'a' || ch === 'b') { ctx.fillStyle = '#f2d39b'; ctx.fillRect(x + 14, fy - 8 + plateDown, TW - 28, 4); }
      if (rubble[r + ',' + c]) { ctx.fillStyle = '#8a5a3c'; for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(x + 12 + k * 10, fy - 7 + (k % 2) * 2, 4 + (k % 3), 0, 7); ctx.fill(); } }
      if (ch === '^') {
        const s = spikes[r + ',' + c], h = 4 + (s ? s.up : 0) * 26;
        ctx.fillStyle = '#d9d4cf';
        for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(x + 6 + k * 12, fy - 6); ctx.lineTo(x + 12 + k * 12, fy - 6 - h); ctx.lineTo(x + 18 + k * 12, fy - 6); ctx.fill(); }
      }
      if (ch === '|') {
        const ph = slicerPhase(r, c), closed = ph < 0.2, open = closed ? 0 : Math.min(1, (ph - 0.2) / 0.25);
        const cx = x + TW / 2, gap = 2 + open * 22;
        ctx.fillStyle = '#3a2a3a'; ctx.fillRect(cx - 30, top + 6, 60, 8); ctx.fillRect(cx - 30, fy - 12, 60, 6);
        ctx.fillStyle = closed ? '#f3efe8' : '#cfcac2';
        ctx.beginPath(); ctx.moveTo(cx - gap, top + 14); ctx.lineTo(cx - gap - 10, top + 60); ctx.lineTo(cx - gap, fy - 12); ctx.fill();
        ctx.beginPath(); ctx.moveTo(cx + gap, top + 14); ctx.lineTo(cx + gap + 10, top + 60); ctx.lineTo(cx + gap, fy - 12); ctx.fill();
        if (closed) { ctx.fillStyle = 'rgba(207,59,50,.5)'; ctx.fillRect(cx - 1, top + 30, 2, 50); }
      }
      if (isGate(ch)) {
        const lift = gateLift[ch], gx = x + TW / 2 - 8, gh = (FH - 10) * (1 - lift);
        ctx.save(); ctx.beginPath(); ctx.rect(gx, top, 16, FH - 6); ctx.clip();
        ctx.fillStyle = '#5a3a2a'; ctx.fillRect(gx, top, 16, gh);
        ctx.strokeStyle = '#e6b77a'; ctx.lineWidth = 1.5;
        for (let yy = top - 16 + (FH - gh) * 0; yy < top + gh; yy += 12) { ctx.beginPath(); ctx.moveTo(gx, yy); ctx.lineTo(gx + 8, yy + 6); ctx.lineTo(gx + 16, yy); ctx.moveTo(gx, yy + 12); ctx.lineTo(gx + 8, yy + 6); ctx.lineTo(gx + 16, yy + 12); ctx.stroke(); }
        ctx.restore();
      }
      if (ch === '>') {
        const dx = x + 10;
        ctx.fillStyle = '#ffe9b8'; ctx.beginPath(); ctx.moveTo(dx, fy - 6); ctx.lineTo(dx, top + 40); ctx.quadraticCurveTo(dx + 22, top + 4, dx + 44, top + 40); ctx.lineTo(dx + 44, fy - 6); ctx.fill();
        ctx.fillStyle = 'rgba(255,190,90,.6)'; for (let k = 0; k < 4; k++) ctx.fillRect(dx + 6, fy - 16 - k * 14, 32 - k * 4, 4);
        ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      }
      if (ch === 'h' || ch === 'H') {
        const cx = x + TW / 2, big = ch === 'H' ? 1.4 : 1;
        ctx.fillStyle = ch === 'H' ? '#3fb6a8' : '#b8452f';
        ctx.beginPath(); ctx.ellipse(cx, fy - 16 * big, 9 * big, 10 * big, 0, 0, 7); ctx.fill();
        ctx.fillRect(cx - 4 * big, fy - 32 * big, 8 * big, 8 * big);
        ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(cx - 5, fy - 20 * big, 3, 6);
      }
      if (ch === 'w') {
        const cx = x + TW / 2; ctx.strokeStyle = '#eee'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(cx - 20, fy - 9); ctx.quadraticCurveTo(cx, fy - 12, cx + 20, fy - 16); ctx.stroke();
        ctx.strokeStyle = '#e3b341'; ctx.beginPath(); ctx.moveTo(cx - 20, fy - 14); ctx.lineTo(cx - 20, fy - 4); ctx.stroke();
      }
    }
  }
  function drawWater() {
    // the well fills: water creeps up the bottom room as the clock runs down
    if (room.y !== ROWS / 3 - 1) return;
    const k = 1 - timeLeft / TOTAL_TIME;
    const wy = RH - 10 - k * 40 + Math.sin(clock * 2) * 2;
    ctx.fillStyle = 'rgba(79,163,184,.55)'; ctx.fillRect(0, wy, RW, RH - wy);
    ctx.strokeStyle = 'rgba(220,245,250,.6)'; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let x = 0; x <= RW; x += 16) ctx.lineTo(x, wy + Math.sin(x * 0.05 + clock * 3) * 2);
    ctx.stroke();
  }

  // a figure made of sticks, posed by joint angles. 0 points down, positive swings toward the way it faces.
  function figure(e, x, y, dir, pose, o) {
    const scale = o.big ? 1.12 : 1;
    ctx.save(); ctx.translate(x, y); ctx.scale(dir * scale, scale);
    if (pose.rot) { ctx.rotate(pose.rot); }
    ctx.strokeStyle = o.color || INK; ctx.fillStyle = o.color || INK; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const hip = { x: pose.hx || 0, y: -40 + (pose.crouch || 0) };
    const sh = { x: hip.x + Math.sin(pose.lean || 0) * 28, y: hip.y - Math.cos(pose.lean || 0) * 28 };
    const limb = (from, a1, a2, l1, l2, w) => {
      const k = { x: from.x + Math.sin(a1) * l1, y: from.y + Math.cos(a1) * l1 };
      const e2 = { x: k.x + Math.sin(a2) * l2, y: k.y + Math.cos(a2) * l2 };
      ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(k.x, k.y); ctx.lineTo(e2.x, e2.y); ctx.stroke();
      return e2;
    };
    ctx.globalAlpha = 0.85; limb(hip, pose.lb[0], pose.lb[1], 21, 21, 6); limb(sh, pose.ab[0], pose.ab[1], 15, 15, 5); ctx.globalAlpha = 1;
    ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(hip.x, hip.y); ctx.lineTo(sh.x, sh.y); ctx.stroke();
    limb(hip, pose.lf[0], pose.lf[1], 21, 21, 6);
    const hand = limb(sh, pose.af[0], pose.af[1], 15, 15, 5);
    // head and wrap
    const hd = { x: sh.x + Math.sin(pose.lean || 0) * 9, y: sh.y - 10 };
    ctx.beginPath(); ctx.arc(hd.x, hd.y, 7, 0, 7); ctx.fill();
    ctx.fillStyle = o.wrap; ctx.beginPath(); ctx.ellipse(hd.x - 1, hd.y - 5, 8, 4.5, -0.2, 0, 7); ctx.fill();
    if (o.sash) { ctx.strokeStyle = o.wrap; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(hip.x - 4, hip.y - 2); ctx.lineTo(hip.x - 12, hip.y + 8 + Math.sin(e.phase || 0) * 2); ctx.stroke(); }
    if (pose.sword != null) {
      ctx.strokeStyle = '#e9e6e0'; ctx.lineWidth = 2.5;
      const a = pose.sword;
      ctx.beginPath(); ctx.moveTo(hand.x, hand.y); ctx.quadraticCurveTo(hand.x + Math.sin(a) * 20 + 3, hand.y + Math.cos(a) * 20, hand.x + Math.sin(a) * 36, hand.y + Math.cos(a) * 36); ctx.stroke();
      ctx.strokeStyle = '#e3b341'; ctx.lineWidth = 3; ctx.beginPath();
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
      case 'idle': return Object.assign({}, POSE.stand, { sword: 0.25 });
      default: return POSE.guard;
    }
  }
  function drawEntities() {
    const ox = room.x * RW, oy = room.y * 3 * FH;
    for (const g of guards) {
      const sx = g.x - ox, sy = floorY(g.row) - 6 - oy;
      if (sx < -60 || sx > RW + 60 || sy < 0 || sy > RH + 20) continue;
      const fade = g.state === 'dead' ? 0.35 : 1;
      ctx.globalAlpha = fade;
      figure(g, sx, sy + (g.state === 'dead' || g.state === 'dying' ? 4 : 0), g.dir, guardPose(g), { wrap: g.captain ? '#e3b341' : '#c0392b', big: g.captain, sash: true });
      ctx.globalAlpha = 1;
      if (g.state === 'windup') { ctx.fillStyle = '#fff2b0'; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(g.t * 40); ctx.beginPath(); ctx.arc(sx + g.dir * 18, sy - 92, 3, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
    }
    // player
    const px = P.x - ox, py = P.y - 6 - oy;
    if (!(P.flash > 0 && Math.floor(P.flash * 20) % 2)) {
      ctx.globalAlpha = P.state === 'exit' ? Math.max(0, 1 - P.t) : 1;
      figure(P, px, py + (P.state === 'dead' ? 4 : 0), P.dir, playerPose(), { wrap: '#3fb6a8', sash: true });
      ctx.globalAlpha = 1;
    }
    for (const d of debris) { const sx = d.x - ox, sy = d.y - oy; ctx.fillStyle = '#b97b4b'; ctx.fillRect(sx - 30, sy - 6, 60, 14); }
  }
  function lamp(x, y, lit) {
    ctx.fillStyle = lit ? '#e3b341' : 'rgba(255,255,255,.18)';
    ctx.beginPath(); ctx.moveTo(x - 8, y); ctx.quadraticCurveTo(x, y + 8, x + 8, y); ctx.closePath(); ctx.fill();
    if (lit) { ctx.fillStyle = '#ffd36b'; ctx.beginPath(); ctx.ellipse(x, y - 5, 2.5, 5 + Math.sin(clock * 12 + x) * 0.8, 0, 0, 7); ctx.fill(); }
  }
  function drawHUD() {
    ctx.fillStyle = '#140c1e'; ctx.fillRect(0, RH, RW, HUD);
    for (let i = 0; i < P.maxhp; i++) lamp(16 + i * 22, RH + 15, i < P.hp);
    const foe = P.fightWith && P.fightWith.state !== 'dead' ? P.fightWith : guards.find(g => g.engaged && g.state !== 'dead' && g.state !== 'dying');
    if (foe) for (let i = 0; i < foe.max; i++) { ctx.fillStyle = i < foe.hp ? (foe.captain ? '#e3b341' : '#c0392b') : 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.moveTo(RW - 16 - i * 16, RH + 7); ctx.lineTo(RW - 10 - i * 16, RH + 19); ctx.lineTo(RW - 22 - i * 16, RH + 19); ctx.fill(); }
    ctx.fillStyle = timeLeft < 120 ? '#ff8a7a' : '#e9dcc8';
    ctx.font = '600 12px JetBrains Mono, monospace'; ctx.textAlign = 'center';
    ctx.fillText((msgT > 0 ? '' : L.name + '  ·  ') + 'water rises in ' + FP.fmtTime(timeLeft), RW / 2, RH + 17);
    ctx.textAlign = 'left';
    if (msgT > 0 && msg) {
      ctx.globalAlpha = Math.min(1, msgT * 2);
      ctx.font = '15px Kalam, cursive';
      const w = ctx.measureText(msg).width + 24;
      ctx.fillStyle = 'rgba(20,12,30,.78)'; ctx.fillRect((RW - w) / 2, 10, w, 28);
      ctx.fillStyle = '#ffe9c8'; ctx.textAlign = 'center'; ctx.fillText(msg, RW / 2, 29); ctx.textAlign = 'left';
      ctx.globalAlpha = 1;
    }
  }
  function centerText(lines, sub) {
    ctx.fillStyle = 'rgba(20,12,30,.72)'; ctx.fillRect(0, 0, RW, RH);
    ctx.textAlign = 'center'; ctx.fillStyle = '#ffe9c8';
    ctx.font = 'italic 400 40px Fraunces, Georgia, serif'; ctx.fillText(lines[0], RW / 2, RH / 2 - 8);
    if (lines[1]) { ctx.font = '13px JetBrains Mono, monospace'; ctx.fillStyle = '#e9dcc8'; ctx.fillText(lines[1], RW / 2, RH / 2 + 22); }
    if (sub) { ctx.font = '15px Kalam, cursive'; ctx.fillStyle = '#ffd9a8'; ctx.fillText(sub, RW / 2, RH / 2 - 52); }
    ctx.textAlign = 'left';
  }
  const DEATHS = { spikes: 'Ran into the spikes.', fall: 'Too far to fall.', water: 'The well took you.', slicer: 'Timing is everything.', cut: 'Out-fenced.' };
  function draw() {
    ctx.clearRect(0, 0, W, H);
    if (!L) { return; }
    drawBackground(); drawRoom(); drawEntities(); drawWater(); drawHUD();
    if (mode === 'card') centerText(['Level ' + (levelIndex + 1) + ': ' + L.name, 'press Enter or tap to begin'], levelIndex === 0 ? 'the monsoon is filling the well' : 'up, always up');
    if (P.state === 'dead' && mode === 'play') centerText([DEATHS[P.death] || 'Down you go.', deadT > 1.6 ? 'Enter, Space or tap to try the level again' : ''], 'the clock didn’t stop');
    if (paused) centerText(['Paused', 'P to carry on']);
    if (mode === 'flooded') centerText(['The well filled.', 'Reload to try again from the bottom'], 'out of time');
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
