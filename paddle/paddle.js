/* Paddle: table tennis seen from above. Left is you, right is Coach (or a friend). */
(function () {
  const W = 640, H = 360, cv = document.getElementById('t'), ctx = cv.getContext('2d');
  function fit() { const d = Math.min(2, devicePixelRatio || 1); cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0); }
  fit(); addEventListener('resize', fit);
  const T = { x: 70, y: 56, w: 500, h: 248 }, NET = W / 2, LX = 44, RX = W - 44, PR = 24;
  const INK = '#2a1f3d', comm = document.getElementById('comm');
  const pick = a => a[Math.floor(Math.random() * a.length)];

  let actx = null, muted = FP.load('paddle:muted', false);
  function tock(f, v = 0.08) {
    if (muted || !actx) return;
    try { const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime; o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.5, t + 0.06); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08); o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + 0.09); } catch (e) {}
  }

  const keys = {};
  addEventListener('keydown', e => {
    const k = e.key; keys[k] = true;
    if (['ArrowUp', 'ArrowDown', ' '].includes(k)) e.preventDefault();
    if (k === ' ') serveNow('L');
    if (k === 'Enter' && mode === '2' ) serveNow('R');
    if (k === 'p' || k === 'P' || k === 'Escape') paused = !paused;
    if (k === 'm' || k === 'M') { muted = !muted; FP.save('paddle:muted', muted); FP.toast(muted ? 'Sound off.' : 'Sound on.'); }
  });
  addEventListener('keyup', e => { keys[e.key] = false; });
  let pointerY = null;
  const toY = e => { const r = cv.getBoundingClientRect(); return (e.clientY - r.top) / r.height * H; };
  cv.addEventListener('pointermove', e => { if (mode === '1' || e.pointerType !== 'mouse') pointerY = toY(e); });
  cv.addEventListener('pointerdown', e => { pointerY = toY(e); serveNow('L'); });

  // ---------- match ----------
  let mode = null, L, R, ball, score, server, serves, waiting, rally, hits, paused = false, over = false, dark = 0, cutAt, cutDone, flashT = 0, lastPoint = null, longest = 0;
  function say(t) { comm.textContent = t; comm.parentElement.animate([{ transform: 'translateY(4px)', opacity: .4 }, { transform: 'none', opacity: 1 }], { duration: 220 }); }
  function newMatch(m) {
    mode = m; L = { y: H / 2, vy: 0 }; R = { y: H / 2, vy: 0, err: 0 };
    score = [0, 0]; server = Math.random() < 0.5 ? 'L' : 'R'; serves = 0; over = false; cutAt = 4 + Math.floor(Math.random() * 10); cutDone = false; dark = 0; longest = 0;
    document.getElementById('menu').hidden = true;
    try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
    say(mode === '1' ? 'Coach would like to remind you this is a friendly.' : 'Left side on W and S. Right side on the arrows.');
    readyServe();
  }
  document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => newMatch(b.dataset.mode));
  function readyServe() {
    waiting = { t: 0 }; rally = 0; hits = 0;
    ball = { x: server === 'L' ? LX + 30 : RX - 30, y: (server === 'L' ? L : R).y, vx: 0, vy: 0, z: 0, spin: 0 };
  }
  function serveNow(who) {
    if (!waiting || over || paused || server !== who) return;
    if (who === 'R' && mode === '1') return;
    waiting = null;
    const s = 300;
    ball.vx = who === 'L' ? s : -s; ball.vy = (Math.random() - 0.5) * 120;
    tock(700);
  }
  function point(to) {
    score[to === 'L' ? 0 : 1]++;
    longest = Math.max(longest, hits);
    flashT = 1; lastPoint = to;
    const [a, b] = score;
    serves++;
    const deuce = a >= 10 && b >= 10;
    if (serves >= (deuce ? 1 : 2)) { server = server === 'L' ? 'R' : 'L'; serves = 0; }
    if ((a >= 11 || b >= 11) && Math.abs(a - b) >= 2) return endMatch(a > b ? 'L' : 'R');
    if (hits >= 12) say(`A rally of ${hits}. The badminton kids have stopped to watch.`);
    else if (deuce && a === b) say('Deuce. Somebody’s parent is waiting in the car.');
    else if (mode === '1') say(to === 'L'
      ? pick(['Coach says that was out.', 'Coach would like to check the net.', 'Coach is retying a shoe that was already tied.', 'Coach blames the sun, in a gym with no windows.', 'Coach has asked if you’ve been practicing at home.'])
      : pick(['Coach didn’t even look.', 'Coach is stretching between points now.', 'Coach has started humming.', 'Coach says, and this is a quote, easy.', 'Coach is checking a phone mid-match.']));
    else say(to === 'L' ? pick(['Left side scores.', 'Point to the left. Right side calls it luck.']) : pick(['Right side scores.', 'Point to the right. Left side wants a replay.']));
    readyServe();
  }
  function endMatch(w) {
    over = true; waiting = null;
    const [a, b] = score, you = w === 'L';
    let wins = FP.load('paddle:record', { w: 0, l: 0 });
    if (mode === '1') { if (you) wins.w++; else wins.l++; FP.save('paddle:record', wins); }
    const line = mode === '2' ? (you ? 'Left side wins. Right side wants best of three.' : 'Right side wins. Left side wants best of three.')
      : you ? 'You won. Coach has started talking about an old knee injury.' : 'Coach won and will bring it up at assembly.';
    say(line);
    setTimeout(() => FP.slip({
      title: mode === '2' ? (you ? 'Left side wins.' : 'Right side wins.') : you ? 'You beat Coach.' : 'Coach wins.',
      note: line,
      lines: [`${a}-${b}`, 'Longest rally: ' + longest, mode === '1' ? `Your record against Coach: ${wins.w}-${wins.l}` : 'Rematch is free'],
      shareText: mode === '1' ? `Paddle: ${you ? 'beat' : 'lost to'} Coach ${a}-${b}. Longest rally ${longest}.\nFree Period · ${FP.URL}` : null,
    }), 900);
    setTimeout(() => { document.getElementById('menu').hidden = false; }, 1200);
  }

  // ---------- physics ----------
  function movePaddle(p, up, down, dt) {
    const target = p.y + ((down ? 1 : 0) - (up ? 1 : 0)) * 380 * dt;
    p.vy = (target - p.y) / dt; p.y = target;
  }
  function update(dt) {
    flashT = Math.max(0, flashT - dt);
    if (!mode || over || paused) return;
    // you
    const ly = L.y;
    if (keys.w || keys.W || keys.s || keys.S || (mode === '1' && (keys.ArrowUp || keys.ArrowDown))) { movePaddle(L, keys.w || keys.W || (mode === '1' && keys.ArrowUp), keys.s || keys.S || (mode === '1' && keys.ArrowDown), dt); pointerY = null; }
    else if (pointerY != null) { L.y += (pointerY - L.y) * Math.min(1, dt * 18); }
    L.vy = (L.y - ly) / dt;
    // them
    if (mode === '2') movePaddle(R, keys.ArrowUp, keys.ArrowDown, dt);
    else {
      const coming = ball.vx > 0 && !waiting;
      let target = coming ? ball.y + R.err : H / 2 + (ball.y - H / 2) * 0.3;
      if (coming) { const tt = (RX - ball.x) / ball.vx; let py = ball.y + ball.vy * tt; while (py < T.y || py > T.y + T.h) py = py < T.y ? 2 * T.y - py : 2 * (T.y + T.h) - py; target = py + R.err; }
      const sp = 250 + Math.min(120, hits * 6);
      const ry = R.y; R.y += Math.max(-sp * dt, Math.min(sp * dt, target - R.y)); R.vy = (R.y - ry) / dt;
    }
    L.y = Math.max(T.y - 6, Math.min(T.y + T.h + 6, L.y)); R.y = Math.max(T.y - 6, Math.min(T.y + T.h + 6, R.y));
    if (dark > 0) { dark -= dt; if (dark <= 0) say('The lights are back and Coach claims to have seen every shot.'); }
    if (waiting) {
      waiting.t += dt;
      ball.y = (server === 'L' ? L : R).y; ball.x = server === 'L' ? LX + 30 : RX - 30;
      if (server === 'R' && mode === '1' && waiting.t > 1) { waiting = null; ball.vx = -300; ball.vy = (Math.random() - 0.5) * 140; tock(700); }
      return;
    }
    rally += dt;
    if (!cutDone && score[0] + score[1] >= cutAt && rally > 0.8) { cutDone = true; dark = 3.5; say('The power’s gone and Coach says this happens in real tournaments.'); }
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      const d = dt / steps;
      ball.vy += ball.spin * d; ball.spin *= 1 - d * 1.5;
      ball.x += ball.vx * d; ball.y += ball.vy * d;
      if (ball.y < T.y + 4) { ball.y = T.y + 4; ball.vy = Math.abs(ball.vy); tock(320, 0.03); }
      if (ball.y > T.y + T.h - 4) { ball.y = T.y + T.h - 4; ball.vy = -Math.abs(ball.vy); tock(320, 0.03); }
      for (const [p, px, sgn] of [[L, LX, 1], [R, RX, -1]]) {
        if (Math.sign(ball.vx) === -sgn && Math.abs(ball.x - px) < 10 && Math.abs(ball.y - p.y) < PR + 6) {
          const off = (ball.y - p.y) / PR;
          const sp = Math.min(760, Math.hypot(ball.vx, ball.vy) * 1.05 + 6);
          const ang = off * 0.85;
          ball.vx = sgn * sp * Math.cos(ang); ball.vy = sp * Math.sin(ang);
          ball.spin = -p.vy * 0.6; ball.x = px + sgn * 11; hits++;
          if (p === R && mode === '1') R.err = (Math.random() - 0.5) * (40 + Math.max(0, score[1] - score[0]) * 10);
          tock(sgn > 0 ? 900 : 760);
        }
      }
      if (ball.x < 6) return point('R');
      if (ball.x > W - 6) return point('L');
    }
    ball.z = Math.abs(Math.cos((ball.x - NET) / (T.w / 2) * Math.PI)) * 14;
    if (ball.z < 0.6 && !ball.bounced) { ball.bounced = true; tock(1200, 0.04); } else if (ball.z > 2) ball.bounced = false;
  }

  // ---------- drawing ----------
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
  function drawFloor() {
    ctx.fillStyle = '#e9b77f'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(160,90,50,.22)'; ctx.lineWidth = 1;
    for (let y = 0; y < H; y += 22) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); for (let x = (y / 22 % 2) * 70; x < W; x += 140) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 22); ctx.stroke(); } }
    // court lines from some other sport
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(W / 2, H + 40, 150, Math.PI, 0); ctx.stroke();
    ctx.strokeStyle = 'rgba(194,69,107,.45)'; ctx.beginPath(); ctx.moveTo(0, 22); ctx.lineTo(W, 22); ctx.stroke();
    // a gym bag and a water bottle somebody left
    rr(18, 316, 44, 26, 8); ctx.fillStyle = '#5b6fd6'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
    rr(W - 40, 312, 12, 30, 4); ctx.fillStyle = '#ff7a59'; ctx.fill(); ctx.stroke();
  }
  function drawTable() {
    ctx.fillStyle = 'rgba(42,31,61,.25)'; rr(T.x + 6, T.y + 10, T.w, T.h, 6); ctx.fill();
    rr(T.x, T.y, T.w, T.h, 6); ctx.fillStyle = '#2f8fb5'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.strokeRect(T.x + 5, T.y + 5, T.w - 10, T.h - 10);
    ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(T.x + 5, T.y + T.h / 2); ctx.lineTo(T.x + T.w - 5, T.y + T.h / 2); ctx.stroke();
    // scores on the table
    ctx.font = 'italic 400 96px Fraunces, Georgia, serif'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,.18)';
    ctx.fillText(score ? score[0] : 0, T.x + T.w * 0.25, T.y + T.h / 2 + 34); ctx.fillText(score ? score[1] : 0, T.x + T.w * 0.75, T.y + T.h / 2 + 34);
    ctx.textAlign = 'left';
    // net
    ctx.fillStyle = 'rgba(42,31,61,.25)'; ctx.fillRect(NET + 3, T.y - 10, 4, T.h + 20);
    ctx.fillStyle = '#fff'; ctx.fillRect(NET - 2, T.y - 10, 4, T.h + 20);
    ctx.fillStyle = INK; ctx.fillRect(NET - 3, T.y - 14, 6, 6); ctx.fillRect(NET - 3, T.y + T.h + 8, 6, 6);
  }
  function drawPaddle(p, x, dir, rubber) {
    ctx.save(); ctx.translate(x, p.y);
    ctx.fillStyle = 'rgba(42,31,61,.22)'; ctx.beginPath(); ctx.ellipse(6, 10, PR, PR * 0.9, 0, 0, 7); ctx.fill();
    rr(-dir * PR - dir * 22 - 6, -6, 28, 12, 5); ctx.fillStyle = '#b07a4a'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, PR, 0, 7); ctx.fillStyle = rubber; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(-4, -6, PR * 0.5, Math.PI, Math.PI * 1.6); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();
  }
  function drawBall() {
    const z = ball.z || 0;
    ctx.fillStyle = 'rgba(42,31,61,.28)'; ctx.beginPath(); ctx.ellipse(ball.x + z * 0.6, ball.y + z * 0.8, 6, 4.5, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(ball.x, ball.y - z, 6 + z * 0.08, 0, 7); ctx.fillStyle = '#fffaf0'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke();
  }
  function draw() {
    drawFloor(); drawTable();
    if (L) {
      drawPaddle(L, LX, 1, '#e5484d'); drawPaddle(R, RX, -1, '#2a2a33');
      drawBall();
      ctx.font = '700 10px JetBrains Mono, monospace'; ctx.fillStyle = INK; ctx.textAlign = 'center';
      ctx.fillText('YOU', LX, 30); ctx.fillText(mode === '1' ? 'COACH' : 'P2', RX, 30);
      if (waiting && !over) {
        ctx.font = '600 15px Kalam, cursive';
        const msg = server === 'L' ? (matchMedia('(pointer: coarse)').matches ? 'tap to serve' : 'Space to serve') : mode === '2' ? 'Enter to serve' : 'Coach is bouncing the ball very, very slowly.';
        const w = ctx.measureText(msg).width + 26; rr(W / 2 - w / 2, H - 42, w, 26, 13); ctx.fillStyle = INK; ctx.fill(); ctx.fillStyle = '#fff4dc'; ctx.fillText(msg, W / 2, H - 24);
      }
      ctx.textAlign = 'left';
    }
    if (dark > 0) {
      const k = Math.min(1, dark * 3, 3.5 - dark + 0.2);
      ctx.fillStyle = `rgba(10,8,20,${0.93 * k})`; ctx.fillRect(0, 0, W, H);
      // the ball is the only thing you can see, and only just
      const g = ctx.createRadialGradient(ball.x, ball.y, 2, ball.x, ball.y, 40); g.addColorStop(0, 'rgba(255,250,220,.9)'); g.addColorStop(1, 'rgba(255,250,220,0)');
      ctx.fillStyle = g; ctx.fillRect(ball.x - 40, ball.y - 40, 80, 80);
      ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.font = '700 11px JetBrains Mono, monospace'; ctx.textAlign = 'center'; ctx.fillText('POWER CUT', W / 2, 30); ctx.textAlign = 'left';
    }
    if (flashT > 0 && lastPoint) { ctx.fillStyle = `rgba(255,255,255,${flashT * 0.25})`; ctx.fillRect(lastPoint === 'L' ? W / 2 : 0, 0, W / 2, H); }
    if (paused) { ctx.fillStyle = 'rgba(42,31,61,.5)'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = 'italic 40px Fraunces, Georgia, serif'; ctx.fillText('Paused', W / 2, H / 2); ctx.textAlign = 'left'; }
  }
  let last = performance.now();
  function frame(now) { const dt = Math.min(0.033, (now - last) / 1000); last = now; if (!document.hidden) update(dt); draw(); requestAnimationFrame(frame); }
  requestAnimationFrame(frame);
  window.__paddle = { get ball() { return ball; }, get score() { return score; }, newMatch, point, get dark() { return dark; } };
})();
