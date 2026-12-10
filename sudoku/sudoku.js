/* Sudoku: generated in the browser from a seed, always one solution. */
(function () {
  const $ = s => document.querySelector(s);
  const LEVELS = { easy: 40, medium: 32, hard: 25 }; // target clues (hard goes as low as uniqueness allows)

  // ---- generator ----
  const ROW = i => Math.floor(i / 9), COL = i => i % 9, BOX = i => Math.floor(ROW(i) / 3) * 3 + Math.floor(COL(i) / 3);
  const PEERS = [];
  for (let i = 0; i < 81; i++) {
    const p = new Set();
    for (let j = 0; j < 81; j++) if (j !== i && (ROW(j) === ROW(i) || COL(j) === COL(i) || BOX(j) === BOX(i))) p.add(j);
    PEERS.push([...p]);
  }
  function candidates(g, i) {
    let m = 0x3fe;
    for (const p of PEERS[i]) if (g[p]) m &= ~(1 << g[p]);
    return m;
  }
  function fill(g, rnd) {
    let best = -1, bm = 0, bc = 10;
    for (let i = 0; i < 81; i++) if (!g[i]) {
      const m = candidates(g, i); const c = popcount(m);
      if (c < bc) { bc = c; best = i; bm = m; if (c === 0) return false; }
    }
    if (best < 0) return true;
    const ds = []; for (let d = 1; d <= 9; d++) if (bm & (1 << d)) ds.push(d);
    if (rnd) FP.shuffle(ds, rnd);
    for (const d of ds) { g[best] = d; if (fill(g, rnd)) return true; }
    g[best] = 0; return false;
  }
  function popcount(m) { let c = 0; while (m) { m &= m - 1; c++; } return c; }
  function countSolutions(g, limit) {
    let best = -1, bm = 0, bc = 10;
    for (let i = 0; i < 81; i++) if (!g[i]) {
      const m = candidates(g, i); const c = popcount(m);
      if (c < bc) { bc = c; best = i; bm = m; if (c === 0) return 0; }
    }
    if (best < 0) return 1;
    let n = 0;
    for (let d = 1; d <= 9 && n < limit; d++) if (bm & (1 << d)) { g[best] = d; n += countSolutions(g, limit - n); }
    g[best] = 0; return n;
  }
  function generate(seed, level) {
    const rnd = FP.rng(seed);
    const sol = new Array(81).fill(0); fill(sol, rnd);
    const puz = sol.slice();
    const order = FP.shuffle([...Array(81).keys()], rnd);
    let clues = 81; const target = LEVELS[level];
    for (const i of order) {
      if (clues <= target) break;
      const j = 80 - i; // symmetric pairs look like a real puzzle
      const a = puz[i], b = puz[j];
      if (!a) continue;
      puz[i] = 0; puz[j] = 0;
      if (countSolutions(puz.slice(), 2) !== 1) { puz[i] = a; puz[j] = b; }
      else clues -= (i === j ? 1 : 2);
    }
    // symmetry runs out of safe pairs early; finish with single squares
    for (const i of order) {
      if (clues <= target) break;
      if (!puz[i]) continue;
      const a = puz[i]; puz[i] = 0;
      if (countSolutions(puz.slice(), 2) !== 1) puz[i] = a; else clues--;
    }
    return { puz, sol };
  }

  // ---- state ----
  const params = new URLSearchParams(location.search);
  let mode = params.get('mode') === 'practice' ? 'practice' : 'daily';
  let level = LEVELS[params.get('level')] ? params.get('level') : 'medium';
  let S, timer, sel = -1, notesMode = false, showMistakes = false, finished = false;

  function key() { return mode === 'daily' ? 'sudoku:daily:' + FP.today() : 'sudoku:practice'; }

  function start(fresh) {
    let saved = !fresh && FP.load(key(), null);
    if (saved && mode === 'practice' && saved.level !== level && params.get('level')) saved = null;
    if (saved) S = saved;
    else {
      const seed = mode === 'daily' ? 'sudoku-' + FP.today() : 'practice-' + Math.random();
      const lv = mode === 'daily' ? 'medium' : level;
      const { puz, sol } = generate(seed, lv);
      S = { puz, sol, val: puz.slice(), notes: new Array(81).fill(0), time: 0, level: lv, hints: 0, done: false, undo: [] };
    }
    level = S.level; finished = S.done;
    if (timer) timer.kill();
    timer = FP.timer($('#clock'), S.time);
    if (finished) timer.stop();
    sel = S.val.findIndex(v => !v);
    paintHead(); build(); render();
  }
  function persist() { S.time = timer.get(); S.undo = S.undo.slice(-200); FP.save(key(), S); }
  setInterval(() => { if (S && !finished) persist(); }, 3000);
  addEventListener('pagehide', () => S && persist());

  // ---- board ----
  const board = $('#board');
  function build() {
    board.innerHTML = '';
    for (let i = 0; i < 81; i++) {
      const c = document.createElement('button');
      c.className = 'cell'; c.dataset.i = i; c.setAttribute('role', 'gridcell');
      if (COL(i) % 3 === 2 && COL(i) < 8) c.classList.add('br');
      if (ROW(i) % 3 === 2 && ROW(i) < 8) c.classList.add('bb');
      c.addEventListener('click', () => { sel = i; render(); });
      board.appendChild(c);
    }
  }
  function render() {
    const sv = sel >= 0 ? S.val[sel] : 0;
    for (let i = 0; i < 81; i++) {
      const c = board.children[i]; const v = S.val[i];
      c.classList.toggle('given', !!S.puz[i]);
      c.classList.toggle('sel', i === sel);
      c.classList.toggle('peer', sel >= 0 && i !== sel && (ROW(i) === ROW(sel) || COL(i) === COL(sel) || BOX(i) === BOX(sel)));
      c.classList.toggle('same', !!sv && v === sv && i !== sel);
      const wrong = v && !S.puz[i] && v !== S.sol[i];
      const clash = v && PEERS[i].some(p => S.val[p] === v);
      c.classList.toggle('bad', !!(showMistakes ? wrong : clash && !S.puz[i]));
      if (v) c.innerHTML = '<span>' + v + '</span>';
      else if (S.notes[i]) {
        let h = '<span class="notes">';
        for (let d = 1; d <= 9; d++) h += '<i>' + (S.notes[i] & (1 << d) ? d : '') + '</i>';
        c.innerHTML = h + '</span>';
      } else c.innerHTML = '';
      c.setAttribute('aria-label', 'Row ' + (ROW(i) + 1) + ' column ' + (COL(i) + 1) + (v ? ', ' + v : ', empty'));
    }
    // pad: grey out digits that are fully placed
    document.querySelectorAll('[data-d]').forEach(b => {
      const d = +b.dataset.d; b.classList.toggle('used', S.val.filter(v => v === d).length >= 9);
    });
    $('#notes').setAttribute('aria-pressed', notesMode);
    $('#mistakes').setAttribute('aria-pressed', showMistakes);
  }

  function put(d) {
    if (finished || sel < 0 || S.puz[sel]) return;
    S.undo.push([sel, S.val[sel], S.notes[sel]]);
    if (notesMode && d) {
      if (S.val[sel]) return;
      S.notes[sel] ^= (1 << d);
    } else {
      S.val[sel] = S.val[sel] === d ? 0 : d;
      if (d && S.val[sel]) PEERS[sel].forEach(p => { S.notes[p] &= ~(1 << d); }); // tidy pencil marks
      if (!d) S.notes[sel] = 0;
    }
    render(); check();
  }
  function undo() {
    const u = S.undo.pop(); if (!u || finished) return;
    [sel] = u; S.val[u[0]] = u[1]; S.notes[u[0]] = u[2]; render();
  }
  function hint() {
    if (finished) return;
    let i = sel >= 0 && !S.puz[sel] && S.val[sel] !== S.sol[sel] ? sel : -1;
    if (i < 0) { const open = S.val.map((v, j) => v !== S.sol[j] ? j : -1).filter(j => j >= 0); i = open[Math.floor(Math.random() * open.length)]; }
    if (i === undefined || i < 0) return;
    S.undo.push([i, S.val[i], S.notes[i]]);
    S.val[i] = S.sol[i]; S.hints++; sel = i; render(); check();
    FP.toast(S.hints === 1 ? 'One hint. It stays off your permanent record.' : S.hints + ' hints. The slip will remember.');
  }
  function check() {
    if (S.val.every((v, i) => v === S.sol[i])) {
      finished = true; S.done = true; timer.stop(); persist();
      board.classList.add('win');
      const t = FP.fmtTime(timer.get());
      const lines = ['Time: ' + t, 'Level: ' + S.level, 'Hints: ' + (S.hints || 'none')];
      if (mode === 'daily') {
        FP.markDone('sudoku', { time: Math.round(timer.get()), hints: S.hints });
        lines.push('Streak: ' + FP.streak('sudoku') + ' day' + (FP.streak('sudoku') === 1 ? '' : 's'));
      }
      setTimeout(() => FP.slip({
        title: mode === 'daily' ? 'Sudoku #' + FP.dayNumber() + ', done.' : 'Solved.',
        note: S.hints ? 'with a little help' : (timer.get() < 360 ? 'suspiciously quick' : 'clean sheet'),
        lines,
        shareText: mode === 'daily' ? `Free Period Sudoku #${FP.dayNumber()}\n${t}${S.hints ? ' · ' + S.hints + ' hint' + (S.hints > 1 ? 's' : '') : ' · no hints'}\n${FP.URL}` : null,
      }), 700);
    }
  }

  // ---- controls ----
  document.querySelectorAll('[data-d]').forEach(b => b.addEventListener('click', () => put(+b.dataset.d)));
  $('#erase').onclick = () => put(0);
  $('#undo').onclick = undo;
  $('#hint').onclick = hint;
  $('#notes').onclick = () => { notesMode = !notesMode; render(); };
  $('#mistakes').onclick = () => { showMistakes = !showMistakes; render(); };
  $('#restart').onclick = () => {
    if (mode === 'daily') { if (!confirm('Clear the board and start today’s puzzle again? The clock keeps its time.')) return; S.val = S.puz.slice(); S.notes.fill(0); S.undo = []; finished = S.done; render(); }
    else start(true);
  };
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) { if ((e.metaKey || e.ctrlKey) && e.key === 'z') { e.preventDefault(); undo(); } return; }
    const k = e.key;
    if (/^[1-9]$/.test(k)) put(+k);
    else if (k === 'Backspace' || k === 'Delete' || k === '0') put(0);
    else if (k === 'n' || k === 'N') { notesMode = !notesMode; render(); }
    else if (k.startsWith('Arrow')) {
      e.preventDefault(); if (sel < 0) sel = 0;
      const r = ROW(sel), c = COL(sel);
      if (k === 'ArrowUp') sel = ((r + 8) % 9) * 9 + c;
      if (k === 'ArrowDown') sel = ((r + 1) % 9) * 9 + c;
      if (k === 'ArrowLeft') sel = r * 9 + (c + 8) % 9;
      if (k === 'ArrowRight') sel = r * 9 + (c + 1) % 9;
      render();
    }
  });

  function paintHead() {
    $('#title').textContent = mode === 'daily' ? 'Sudoku #' + FP.dayNumber() : 'Sudoku, ' + level;
    $('#sub').textContent = mode === 'daily' ? 'the same board everyone else is stuck on' : 'a practice board, nobody’s counting';
    document.querySelectorAll('.fp-tabs a').forEach(a => {
      const m = a.dataset.mode, l = a.dataset.level;
      a.setAttribute('aria-pressed', m === mode && (m === 'daily' || l === level));
    });
  }
  document.querySelectorAll('.fp-tabs a').forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    if (S && !finished) persist();
    mode = a.dataset.mode;
    if (a.dataset.level) level = a.dataset.level;
    history.replaceState(null, '', a.getAttribute('href'));
    if (mode === 'practice') {
      const saved = FP.load('sudoku:practice', null);
      start(!(saved && saved.level === level && !saved.done));
    } else start(false);
  }));

  start(false);
})();
