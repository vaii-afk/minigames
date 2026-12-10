/* Snake on the family phone. 30 × 23 cells on a 240 × 200 LCD. */
(function () {
  const cv = document.getElementById('lcd'), ctx = cv.getContext('2d');
  const COLS = 30, ROWS = 23, C = 8, TOP = 16;
  const BG = '#b8d48a', INK = '#22301a', MID = '#86a35e';
  const $ = id => document.getElementById(id);
  let best = FP.load('snake:best', 0), missedLife = FP.load('snake:missed', 0);
  $('best').textContent = best; $('missed').textContent = missedLife;

  // ---------- sound ----------
  let actx = null, muted = FP.load('snake:muted', false);
  function beep(f, d, type = 'square', v = 0.05) {
    if (muted) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
      o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + d);
    } catch (e) {}
  }
  const ring = () => { [0, 120, 240].forEach((d, i) => setTimeout(() => beep(i % 2 ? 1320 : 990, 0.1, 'square', 0.04), d)); };

  // ---------- state ----------
  let mode = 'idle', snake, dir, queue, food, bonus, charger, score, eaten, tickMs, acc = 0, battery, playT, nextCall, call, declines, answered, talkT, overWhy, flash = 0;
  function reset() {
    snake = [{ x: 8, y: 11 }, { x: 7, y: 11 }, { x: 6, y: 11 }, { x: 5, y: 11 }];
    dir = { x: 1, y: 0 }; queue = []; score = 0; eaten = 0; tickMs = 135; battery = 100; playT = 0;
    nextCall = 18 + Math.random() * 20; call = null; declines = 0; answered = 0; bonus = null; charger = null;
    food = freeCell();
  }
  function freeCell() {
    for (let k = 0; k < 500; k++) {
      const c = { x: Math.floor(Math.random() * COLS), y: Math.floor(Math.random() * ROWS) };
      if (!snake.some(s => s.x === c.x && s.y === c.y) && !(food && food.x === c.x && food.y === c.y)) return c;
    }
    return { x: 0, y: 0 };
  }
  function start() {
    reset(); mode = 'play'; $('go').textContent = 'Restart';
    try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
  }
  $('go').onclick = () => { start(); $('go').blur(); };

  function turn(dx, dy) {
    if (mode === 'idle' || mode === 'over') { start(); return; }
    if (mode !== 'play') return;
    const last = queue.length ? queue[queue.length - 1] : dir;
    if (last.x === -dx && last.y === -dy) return;
    if (last.x === dx && last.y === dy) return;
    if (queue.length < 3) queue.push({ x: dx, y: dy });
  }
  function pause() {
    if (mode === 'play') mode = 'paused';
    else if (mode === 'paused') mode = 'play';
    else if (mode === 'idle' || mode === 'over') start();
  }

  // ---------- the calls ----------
  const MOM = ['Have you eaten?', 'Why is your phone always busy?', 'Nothing. I just called.', 'Are you wearing a sweater?'];
  function ringIn() {
    const who = declines >= 2 ? 'Dad' : declines === 1 ? 'Mom (2)' : 'Mom';
    call = { who, t: 0 }; mode = 'call'; ring();
  }
  function answer() {
    if (mode !== 'call') return;
    answered++;
    call.line = call.who === 'Dad' ? 'Call your mother.' : MOM[Math.floor(Math.random() * MOM.length)];
    mode = 'talk'; talkT = 0; beep(660, 0.08);
  }
  function decline(auto) {
    if (mode !== 'call') return;
    declines++; missedLife++; FP.save('snake:missed', missedLife); $('missed').textContent = missedLife;
    beep(220, 0.15); call = null; mode = 'play'; nextCall = playT + 14 + Math.random() * 18;
  }
  $('softL').onclick = answer; $('softR').onclick = () => decline(false);

  // ---------- input ----------
  addEventListener('keydown', e => {
    const k = e.key;
    const m = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0], 2: [0, -1], 8: [0, 1], 4: [-1, 0], 6: [1, 0] }[k];
    if (m) { e.preventDefault(); turn(m[0], m[1]); return; }
    if (k === ' ' || k === '5') { e.preventDefault(); pause(); }
    if (k === 'y' || k === 'Y') answer();
    if (k === 'n' || k === 'N') decline(false);
    if (k === 'Enter' && (mode === 'idle' || mode === 'over')) start();
    if (k === 'm' || k === 'M') { muted = !muted; FP.save('snake:muted', muted); FP.toast(muted ? 'Sound off.' : 'Sound on.'); }
  });
  $('pad').addEventListener('pointerdown', e => {
    const b = e.target.closest('button'); if (!b) return; e.preventDefault();
    const n = b.dataset.n; beep(880, 0.03);
    if (n === '2') turn(0, -1); else if (n === '8') turn(0, 1); else if (n === '4') turn(-1, 0); else if (n === '6') turn(1, 0); else if (n === '5') pause();
    else if (mode === 'idle' || mode === 'over') start();
  });
  let sw = null;
  cv.addEventListener('pointerdown', e => { sw = { x: e.clientX, y: e.clientY }; });
  cv.addEventListener('pointerup', e => {
    if (!sw) return; const dx = e.clientX - sw.x, dy = e.clientY - sw.y; sw = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) { if (mode !== 'play') pause(); return; }
    if (Math.abs(dx) > Math.abs(dy)) turn(Math.sign(dx), 0); else turn(0, Math.sign(dy));
  });

  // ---------- the game ----------
  function step() {
    if (queue.length) dir = queue.shift();
    const h = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
    if (h.x < 0 || h.y < 0 || h.x >= COLS || h.y >= ROWS) return over('wall');
    if (snake.slice(0, -1).some(s => s.x === h.x && s.y === h.y)) return over('self');
    snake.unshift(h);
    let grow = false;
    if (h.x === food.x && h.y === food.y) {
      grow = true; score += 1; eaten++; beep(1200, 0.04); food = freeCell(); tickMs = Math.max(62, tickMs - 2.5);
      if (eaten % 5 === 0) bonus = Object.assign(freeCell(), { t: 7 });
    }
    if (bonus && h.x === bonus.x && h.y === bonus.y) { grow = true; score += Math.max(2, Math.ceil(bonus.t * 2)); bonus = null; beep(1600, 0.08); flash = 0.3; }
    if (charger && h.x === charger.x && h.y === charger.y) { battery = 100; charger = null; score += 3; beep(500, 0.1, 'triangle'); beep(1000, 0.15, 'triangle'); flash = 0.4; }
    if (!grow) snake.pop();
  }
  function over(why) {
    mode = 'over'; overWhy = why; beep(150, 0.4, 'sawtooth', 0.06);
    const newBest = score > best; if (newBest) { best = score; FP.save('snake:best', best); $('best').textContent = best; }
    const verdict = why === 'battery' ? 'The battery died before anyone could see the score.' : score < 5 ? 'Your little brother says he can do better.' : score < 15 ? 'Your cousin’s score is still on this phone.' : score < 30 ? 'Good enough to show someone at lunch.' : 'Nobody at school will believe you.';
    const what = { wall: 'You hit the wall.', self: 'You ate yourself.', battery: 'The battery died.' }[why];
    setTimeout(() => FP.slip({
      title: what,
      note: verdict,
      lines: ['Score: ' + score + (newBest ? ' (a new best)' : ''), 'Calls declined: ' + declines + (answered ? ', answered: ' + answered : ''), 'Battery left: ' + Math.max(0, Math.round(battery)) + '%'],
      shareText: `Snake: ${score}. ${declines ? 'Declined ' + declines + ' call' + (declines > 1 ? 's' : '') + ' from family.' : 'Took every call.'}\nFree Period · ${FP.URL}`,
    }), 700);
  }
  function update(dt) {
    flash = Math.max(0, flash - dt);
    if (mode === 'call') { call.t += dt; if (Math.floor(call.t) !== Math.floor(call.t - dt)) ring(); if (call.t > 9) decline(true); return; }
    if (mode === 'talk') { talkT += dt; if (talkT > 2.6) { call = null; mode = 'play'; nextCall = playT + 18 + Math.random() * 20; } return; }
    if (mode !== 'play') return;
    playT += dt;
    battery -= dt * (100 / 140);
    if (battery < 22 && !charger) { charger = freeCell(); beep(440, 0.2, 'triangle'); }
    if (battery <= 0) { battery = 0; return over('battery'); }
    if (bonus) { bonus.t -= dt; if (bonus.t <= 0) bonus = null; }
    if (playT > nextCall) return ringIn();
    acc += dt * 1000;
    while (acc >= tickMs && mode === 'play') { acc -= tickMs; step(); }
  }

  // ---------- drawing ----------
  function px(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }
  function text(t, x, y, size = 10, align = 'left', weight = 700) { ctx.font = `${weight} ${size}px JetBrains Mono, monospace`; ctx.textAlign = align; ctx.fillStyle = INK; ctx.fillText(t, x, y); ctx.textAlign = 'left'; }
  function statusBar() {
    for (let i = 0; i < 4; i++) px(4 + i * 4, 11 - i * 2, 3, 2 + i * 2, INK);
    // battery
    const bx = 214;
    px(bx, 4, 20, 9, INK); px(bx + 20, 6, 2, 5, INK); px(bx + 1, 5, 18, 7, BG);
    const bars = Math.ceil((battery || 0) / 25);
    if (!(battery < 22 && Math.floor(performance.now() / 400) % 2)) for (let i = 0; i < bars; i++) px(bx + 2 + i * 4, 6, 3, 5, INK);
    if (declines) {
      // a tiny phone and the count
      px(26, 5, 7, 2, INK); px(26, 5, 2, 7, INK); px(31, 5, 2, 7, INK);
      text(declines + ' missed', 37, 12, 9);
    }
    if (mode !== 'idle') text(String(score).padStart(4, '0'), 120, 12, 10, 'center');
    px(0, TOP - 2, 240, 1, INK);
  }
  function drawField() {
    // food is a small diamond
    const fx = food.x * C, fy = TOP + food.y * C;
    px(fx + 3, fy + 1, 2, 6, INK); px(fx + 1, fy + 3, 6, 2, INK);
    if (bonus && (bonus.t > 2 || Math.floor(bonus.t * 6) % 2)) {
      const x = bonus.x * C, y = TOP + bonus.y * C; // a little bug
      px(x + 1, y + 2, 6, 4, INK); px(x, y + 1, 1, 2, INK); px(x + 7, y + 1, 1, 2, INK); px(x + 2, y + 6, 1, 2, INK); px(x + 5, y + 6, 1, 2, INK);
    }
    if (charger) {
      const x = charger.x * C, y = TOP + charger.y * C, on = Math.floor(performance.now() / 300) % 2;
      px(x + 2, y, 4, 5, INK); px(x + 1, y - 1, 1, 2, on ? INK : MID); px(x + 6, y - 1, 1, 2, on ? INK : MID); px(x + 3, y + 5, 2, 3, INK);
    }
    snake.forEach((s, i) => {
      const x = s.x * C, y = TOP + s.y * C;
      if (i === 0) { px(x, y, 8, 8, INK); const ex = dir.x === 1 ? 5 : dir.x === -1 ? 1 : 2, ey = dir.y === 1 ? 5 : dir.y === -1 ? 1 : 2; px(x + ex, y + ey, 2, 2, BG); if (!dir.x) px(x + ex + 3, y + ey, 2, 2, BG); else px(x + ex, y + ey + 3, 2, 2, BG); }
      else { px(x + 1, y + 1, 6, 6, INK); if (i % 2) px(x + 3, y + 3, 2, 2, BG); }
    });
  }
  function box(lines, y0) {
    px(20, y0, 200, lines.length * 14 + 14, BG); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(21, y0 + 1, 198, lines.length * 14 + 12);
    lines.forEach((l, i) => text(l[0], 120, y0 + 19 + i * 14, l[1] || 10, 'center', l[2] || 700));
  }
  function draw() {
    px(0, 0, 240, 200, BG);
    // a faint grid, as old screens had
    ctx.globalAlpha = 0.07; for (let x = 0; x < 240; x += 2) px(x, 0, 1, 200, INK); ctx.globalAlpha = 1;
    if (flash > 0) { ctx.globalAlpha = flash; px(0, 0, 240, 200, '#e9f7c8'); ctx.globalAlpha = 1; }
    statusBar();
    if (mode === 'idle') {
      text('SNAKE', 120, 80, 26, 'center');
      text('press 5 to play', 120, 112, 10, 'center', 500);
      // a decorative snake
      for (let i = 0; i < 12; i++) px(54 + i * 11, 140 + Math.round(Math.sin(performance.now() / 300 + i * 0.6) * 4), 9, 9, INK);
      return;
    }
    drawField();
    if (mode === 'paused') box([['PAUSED'], ['5 to carry on', 9, 500]], 70);
    if (mode === 'call' || mode === 'talk') {
      px(0, TOP - 1, 240, 200 - TOP, BG);
      if (mode === 'call') {
        const shake = Math.sin(performance.now() / 30) * (Math.floor(call.t * 2) % 2 ? 2 : 0);
        // a ringing handset
        ctx.save(); ctx.translate(120 + shake, 66);
        px(-16, -8, 32, 8, INK); px(-18, -4, 10, 14, INK); px(8, -4, 10, 14, INK);
        ctx.restore();
        text('incoming call', 120, 100, 9, 'center', 500);
        text(call.who, 120, 124, 18, 'center');
        text('Answer          Decline', 120, 186, 9, 'center', 500);
      } else {
        text(call.who + ':', 120, 80, 11, 'center');
        ctx.font = '700 12px JetBrains Mono, monospace';
        const words = call.line.split(' '), lines = []; let ln = '';
        for (const w of words) { const t = ln ? ln + ' ' + w : w; if (ctx.measureText(t).width > 210 && ln) { lines.push(ln); ln = w; } else ln = t; }
        lines.push(ln);
        lines.forEach((l, i) => text(l, 120, 108 + i * 16, 12, 'center'));
        text('0:0' + Math.min(9, Math.floor(talkT * 2 + 2)), 120, 180, 9, 'center', 500);
      }
    }
    if (mode === 'over') box([[{ wall: 'WALL', self: 'OUCH', battery: 'BATTERY DIED' }[overWhy] || 'GAME OVER', 12], ['score ' + score, 10, 500], ['5 to play again', 9, 500]], 64);
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!document.hidden) update(dt);
    else if (mode === 'play') mode = 'paused';
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.__snake = { get mode() { return mode; }, get score() { return score; }, start, ringIn, get battery() { return battery; }, set battery(v) { battery = v; }, turn };
})();
