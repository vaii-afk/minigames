/* Minesweeper. Daily board is seeded and opens itself from the same square for everyone.
   Practice boards make your first tap safe. */
(function () {
  const $ = s => document.querySelector(s);
  const SIZES = {
    daily: { w: 12, h: 12, m: 24 },
    beginner: { w: 9, h: 9, m: 10 },
    intermediate: { w: 16, h: 16, m: 40 },
    expert: { w: 30, h: 16, m: 99 },
  };
  const params = new URLSearchParams(location.search);
  let mode = SIZES[params.get('mode')] && params.get('mode') !== 'daily' ? params.get('mode') : 'daily';

  let W, H, M, mine, open, flag, adj, started, over, timer, flagMode = false, tries;
  const board = $('#board');

  function idx(x, y) { return y * W + x; }
  function around(i) {
    const x = i % W, y = Math.floor(i / W), out = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < W && ny < H) out.push(idx(nx, ny));
    }
    return out;
  }
  function place(rnd, safe) {
    mine = new Array(W * H).fill(false);
    const banned = new Set(safe >= 0 ? [safe, ...around(safe)] : []);
    const cells = FP.shuffle([...Array(W * H).keys()].filter(i => !banned.has(i)), rnd);
    cells.slice(0, M).forEach(i => mine[i] = true);
    adj = mine.map((_, i) => around(i).filter(j => mine[j]).length);
  }

  function setup() {
    let s = SIZES[mode];
    // tall phones: turn the wide expert board on its side
    if (mode === 'expert' && innerWidth < 700) s = { w: s.h, h: s.w, m: s.m };
    W = s.w; H = s.h; M = s.m;
    open = new Array(W * H).fill(false); flag = new Array(W * H).fill(false);
    over = false; started = false;
    if (timer) timer.kill();
    timer = FP.timer($('#clock'), 0); timer.stop();
    $('#clock').textContent = '0:00';
    board.classList.remove('lost', 'won');
    board.style.setProperty('--w', W);
    board.style.setProperty('--h', H);
    if (mode === 'daily') {
      const rnd = FP.rng('mines-' + FP.today());
      // pick a start square, keep it and its neighbors clear, then open it for everyone
      const start = Math.floor(rnd() * W * H);
      place(rnd, start);
      tries = FP.load('mines:tries:' + FP.today(), 0);
      build(); reveal(start); started = true; timer.start();
    } else { mine = null; build(); }
    paintHead(); render();
  }

  function build() {
    board.innerHTML = '';
    for (let i = 0; i < W * H; i++) {
      const c = document.createElement('button');
      c.className = 'm'; c.dataset.i = i;
      board.appendChild(c);
    }
  }

  function reveal(i) {
    if (open[i] || flag[i]) return;
    if (!mine) { place(Math.random, i); }
    if (!started) { started = true; timer.start(); }
    if (mine[i]) return lose(i);
    const stack = [i];
    while (stack.length) {
      const j = stack.pop();
      if (open[j] || flag[j]) continue;
      open[j] = true;
      if (adj[j] === 0) around(j).forEach(k => { if (!open[k] && !mine[k]) stack.push(k); });
    }
  }
  function chord(i) {
    const n = around(i);
    if (n.filter(j => flag[j]).length !== adj[i]) return;
    n.forEach(j => { if (!over) reveal(j); });
  }
  function act(i, asFlag) {
    if (over) return;
    if (open[i]) { if (adj[i]) chord(i); }
    else if (asFlag) { if (mine || started) flag[i] = !flag[i]; }
    else reveal(i);
    render(); checkWin();
  }

  function render() {
    const kids = board.children;
    let flags = 0;
    for (let i = 0; i < W * H; i++) {
      const c = kids[i]; const o = open[i];
      c.className = 'm' + (o ? ' o n' + adj[i] : '') + (flag[i] ? ' f' : '');
      if (over && mine && mine[i] && !flag[i]) c.classList.add('x');
      if (over && flag[i] && mine && !mine[i]) c.classList.add('wrong');
      c.textContent = o && adj[i] ? adj[i] : '';
      c.setAttribute('aria-label', o ? (adj[i] ? adj[i] + ' nearby' : 'clear') : flag[i] ? 'flagged' : 'hidden');
      if (flag[i]) flags++;
    }
    $('#left').textContent = M - flags;
    $('#flagmode').setAttribute('aria-pressed', flagMode);
  }

  function lose(i) {
    over = true; timer.stop(); open[i] = true; board.classList.add('lost');
    board.children[i].classList.add('boom');
    if (mode === 'daily') { tries++; FP.save('mines:tries:' + FP.today(), tries); }
    render(); board.children[i].classList.add('boom');
    const lines = ['You opened a mine.', 'Time: ' + FP.fmtTime(timer.get())];
    setTimeout(() => {
      FP.slip({ title: 'Bell rang early.', note: 'it happens to the best', lines, shareText: null });
      const a = document.querySelector('.fp-slip__actions');
      const b = document.createElement('button'); b.className = 'fp-btn fp-btn--ink'; b.textContent = 'Try again';
      b.onclick = () => { document.querySelector('.fp-slip').remove(); setup(); };
      a.prepend(b);
    }, 900);
  }
  function checkWin() {
    if (over || !mine) return;
    for (let i = 0; i < W * H; i++) if (!mine[i] && !open[i]) return;
    over = true; timer.stop(); board.classList.add('won');
    for (let i = 0; i < W * H; i++) if (mine[i]) flag[i] = true;
    render();
    const t = FP.fmtTime(timer.get());
    const lines = ['Time: ' + t, 'Board: ' + W + '×' + H + ', ' + M + ' mines'];
    if (mode === 'daily') {
      FP.markDone('mines', { time: Math.round(timer.get()), tries: tries + 1 });
      lines.push('Attempt: ' + (tries + 1));
      lines.push('Streak: ' + FP.streak('mines') + ' day' + (FP.streak('mines') === 1 ? '' : 's'));
    } else {
      const bestK = 'mines:best:' + mode, best = FP.load(bestK, null);
      if (!best || timer.get() < best) { FP.save(bestK, timer.get()); lines.push('New personal best.'); }
      else lines.push('Best: ' + FP.fmtTime(best));
    }
    setTimeout(() => FP.slip({
      title: mode === 'daily' ? 'Minesweeper #' + FP.dayNumber() + ', cleared.' : 'Cleared.',
      note: tries ? 'persistence pays' : 'not a scratch',
      lines,
      shareText: mode === 'daily' ? `Free Period Minesweeper #${FP.dayNumber()}\n${t}${tries ? ' · attempt ' + (tries + 1) : ' · first try'}\n${FP.URL}` : null,
    }), 700);
  }

  // input: click reveals, right-click flags, long-press flags on touch
  let pressT, pressed = -1, longFired = false;
  board.addEventListener('contextmenu', e => {
    e.preventDefault();
    const c = e.target.closest('.m'); if (c && !longFired) act(+c.dataset.i, true);
  });
  board.addEventListener('pointerdown', e => {
    const c = e.target.closest('.m'); if (!c) return;
    pressed = +c.dataset.i; longFired = false;
    if (e.pointerType === 'touch') {
      clearTimeout(pressT);
      pressT = setTimeout(() => { longFired = true; act(pressed, !flagMode); if (navigator.vibrate) navigator.vibrate(15); }, 380);
    }
  });
  board.addEventListener('pointerup', e => { clearTimeout(pressT); });
  board.addEventListener('pointercancel', () => clearTimeout(pressT));
  board.addEventListener('click', e => {
    const c = e.target.closest('.m'); if (!c) return;
    if (longFired) { longFired = false; return; }
    act(+c.dataset.i, flagMode || e.shiftKey);
  });
  $('#flagmode').onclick = () => { flagMode = !flagMode; render(); };
  $('#new').onclick = setup;

  function paintHead() {
    $('#title').textContent = mode === 'daily' ? 'Minesweeper #' + FP.dayNumber() : 'Minesweeper';
    $('#sub').textContent = mode === 'daily' ? 'we opened the first square so you can’t lose on it' : 'your first tap is always safe';
    $('#new').textContent = mode === 'daily' ? 'Restart' : 'New board';
    document.querySelectorAll('.fp-tabs a').forEach(a => a.setAttribute('aria-pressed', a.dataset.mode === mode));
  }
  document.querySelectorAll('.fp-tabs a').forEach(a => a.addEventListener('click', e => {
    e.preventDefault(); mode = a.dataset.mode; history.replaceState(null, '', a.getAttribute('href')); setup();
  }));
  addEventListener('keydown', e => { if (e.key === 'f' || e.key === 'F') { flagMode = !flagMode; render(); } });

  setup();
  if (mode === 'daily' && FP.doneToday('mines')) FP.toast('Already cleared today. Replays are just for fun.');
})();
