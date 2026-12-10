/* The Mini: a five-by-five crossword, one a day. */
(function () {
  const $ = s => document.querySelector(s);
  const N = 5;
  const day = FP.dayNumber();
  const params = new URLSearchParams(location.search);
  // the back of the notebook only holds puzzles that have already been someone's daily
  const past = Math.max(1, Math.min(MINIS.length, day - 1));
  const archive = params.has('p') ? Math.max(1, Math.min(past, +params.get('p') || 1)) : null;
  const pIndex = archive ? archive - 1 : ((day - 1) % MINIS.length + MINIS.length) % MINIS.length;
  const P = MINIS[pIndex];
  const daily = !archive;
  const G = P.grid.map(r => r.toUpperCase().split(''));
  const black = (r, c) => G[r][c] === '#';

  // ---- number the grid and build the word list ----
  const num = Array.from({ length: N }, () => Array(N).fill(0));
  const words = []; let n = 0;
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (black(r, c)) continue;
    const a = (c === 0 || black(r, c - 1)) && c + 1 < N && !black(r, c + 1);
    const d = (r === 0 || black(r - 1, c)) && r + 1 < N && !black(r + 1, c);
    if (a || d) { n++; num[r][c] = n; }
    if (a) { const cells = []; for (let x = c; x < N && !black(r, x); x++) cells.push([r, x]); words.push({ dir: 'a', n, cells }); }
    if (d) { const cells = []; for (let y = r; y < N && !black(y, c); y++) cells.push([y, c]); words.push({ dir: 'd', n, cells }); }
  }
  words.forEach(w => {
    w.ans = w.cells.map(([r, c]) => G[r][c]).join('');
    w.clue = P.clues[w.ans];
    if (!w.clue) console.warn('Missing clue for', w.ans);
  });
  const wordAt = (r, c, dir) => words.find(w => w.dir === dir && w.cells.some(([y, x]) => y === r && x === c));

  // ---- state ----
  const key = daily ? 'mini:daily:' + FP.today() : 'mini:p' + (pIndex + 1);
  const S = FP.load(key, null) || { val: Array.from({ length: N }, () => Array(N).fill('')), time: 0, done: false, checked: 0, revealed: 0, wrongMarks: [] };
  let cur = { r: 0, c: 0, dir: 'a' };
  for (let r = 0, f = false; r < N && !f; r++) for (let c = 0; c < N; c++) if (!black(r, c)) { cur = { r, c, dir: 'a' }; f = true; break; }
  let finished = S.done;
  const timer = FP.timer($('#clock'), S.time);
  if (finished) timer.stop();
  const persist = () => { S.time = timer.get(); FP.save(key, S); };
  setInterval(() => !finished && persist(), 3000);
  addEventListener('pagehide', persist);
  const wrong = new Set(S.wrongMarks);

  // ---- build ----
  const board = $('#board');
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const el = document.createElement('div');
    el.className = 'sq' + (black(r, c) ? ' blk' : '');
    el.dataset.r = r; el.dataset.c = c;
    el.innerHTML = (num[r][c] ? '<small>' + num[r][c] + '</small>' : '') + '<b></b>';
    if (!black(r, c)) el.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (cur.r === r && cur.c === c) cur.dir = cur.dir === 'a' ? 'd' : 'a';
      else { cur.r = r; cur.c = c; if (!wordAt(r, c, cur.dir)) cur.dir = cur.dir === 'a' ? 'd' : 'a'; }
      focusInput(); render();
    });
    board.appendChild(el);
  }
  const lists = { a: $('#across'), d: $('#down') };
  words.forEach(w => {
    const li = document.createElement('li');
    li.innerHTML = '<b>' + w.n + '</b><span>' + (w.clue || '') + '</span>';
    li.onclick = () => { cur = { r: w.cells[0][0], c: w.cells[0][1], dir: w.dir }; jumpEmpty(w); focusInput(); render(); };
    w.li = li; lists[w.dir].appendChild(li);
  });

  // hidden input so phones raise the keyboard
  const inp = $('#ghost');
  function focusInput() { if (!finished) inp.focus({ preventScroll: true }); }

  function render() {
    const w = wordAt(cur.r, cur.c, cur.dir);
    const inWord = new Set(w ? w.cells.map(([r, c]) => r * N + c) : []);
    [...board.children].forEach(el => {
      const r = +el.dataset.r, c = +el.dataset.c; if (black(r, c)) return;
      el.querySelector('b').textContent = S.val[r][c];
      el.classList.toggle('word', inWord.has(r * N + c));
      el.classList.toggle('cur', r === cur.r && c === cur.c && !finished);
      el.classList.toggle('wrong', wrong.has(r * N + c));
    });
    words.forEach(x => { x.li.classList.toggle('on', x === w); x.li.classList.toggle('filled', x.cells.every(([r, c]) => S.val[r][c])); });
    if (w) { $('#barnum').textContent = w.n + (w.dir === 'a' ? 'A' : 'D'); $('#bartext').textContent = w.clue; }
  }

  function jumpEmpty(w) {
    const e = w.cells.find(([r, c]) => !S.val[r][c]);
    if (e) { cur.r = e[0]; cur.c = e[1]; }
  }
  function nextWord(step) {
    const order = words.filter(x => x.dir === 'a').concat(words.filter(x => x.dir === 'd'));
    let i = order.indexOf(wordAt(cur.r, cur.c, cur.dir));
    for (let k = 0; k < order.length; k++) {
      i = (i + step + order.length) % order.length;
      const w = order[i];
      if (w.cells.some(([r, c]) => !S.val[r][c]) || k === order.length - 1) {
        cur = { r: w.cells[0][0], c: w.cells[0][1], dir: w.dir }; jumpEmpty(w); return;
      }
    }
  }
  function advance() {
    const w = wordAt(cur.r, cur.c, cur.dir);
    const i = w.cells.findIndex(([r, c]) => r === cur.r && c === cur.c);
    // next empty square in this word, wrapping; else next word
    for (let k = 1; k < w.cells.length; k++) {
      const [r, c] = w.cells[(i + k) % w.cells.length];
      if (!S.val[r][c]) { cur.r = r; cur.c = c; return; }
    }
    if (w.cells.every(([r, c]) => S.val[r][c])) nextWord(1);
  }
  function type(ch) {
    if (finished) return;
    S.val[cur.r][cur.c] = ch; wrong.delete(cur.r * N + cur.c);
    advance(); render(); check();
  }
  function back() {
    if (finished) return;
    if (S.val[cur.r][cur.c]) { S.val[cur.r][cur.c] = ''; }
    else {
      const w = wordAt(cur.r, cur.c, cur.dir);
      const i = w.cells.findIndex(([r, c]) => r === cur.r && c === cur.c);
      if (i > 0) { [cur.r, cur.c] = w.cells[i - 1]; S.val[cur.r][cur.c] = ''; }
    }
    wrong.delete(cur.r * N + cur.c); render();
  }
  function move(dr, dc) {
    const want = dr ? 'd' : 'a';
    if (cur.dir !== want && wordAt(cur.r, cur.c, want)) { cur.dir = want; render(); return; }
    let r = cur.r + dr, c = cur.c + dc;
    while (r >= 0 && c >= 0 && r < N && c < N) { if (!black(r, c)) { cur.r = r; cur.c = c; break; } r += dr; c += dc; }
    render();
  }

  inp.addEventListener('input', () => {
    const v = inp.value.replace(/[^a-z]/gi, '').toUpperCase(); inp.value = '';
    for (const ch of v) type(ch);
  });
  inp.addEventListener('keydown', e => {
    if (e.key === 'Backspace') { e.preventDefault(); back(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); move(0, -1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); move(0, 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1, 0); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); move(1, 0); }
    else if (e.key === 'Tab' || e.key === 'Enter') { e.preventDefault(); nextWord(e.shiftKey ? -1 : 1); render(); }
    else if (e.key === ' ') { e.preventDefault(); cur.dir = cur.dir === 'a' ? 'd' : 'a'; if (!wordAt(cur.r, cur.c, cur.dir)) cur.dir = cur.dir === 'a' ? 'd' : 'a'; render(); }
  });
  $('#bar').addEventListener('click', () => { cur.dir = cur.dir === 'a' ? 'd' : 'a'; if (!wordAt(cur.r, cur.c, cur.dir)) cur.dir = cur.dir === 'a' ? 'd' : 'a'; focusInput(); render(); });
  $('#prev').onclick = e => { e.stopPropagation(); nextWord(-1); focusInput(); render(); };
  $('#next').onclick = e => { e.stopPropagation(); nextWord(1); focusInput(); render(); };

  // check & reveal
  function cellsFor(scope) {
    if (scope === 'square') return [[cur.r, cur.c]];
    if (scope === 'word') return wordAt(cur.r, cur.c, cur.dir).cells;
    const all = []; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!black(r, c)) all.push([r, c]); return all;
  }
  function doCheck(scope) {
    let bad = 0;
    cellsFor(scope).forEach(([r, c]) => { if (S.val[r][c] && S.val[r][c] !== G[r][c]) { wrong.add(r * N + c); bad++; } });
    S.checked++; S.wrongMarks = [...wrong]; render();
    FP.toast(bad ? bad + ' wrong. Crossed out in red.' : 'All good so far.');
  }
  function doReveal(scope) {
    cellsFor(scope).forEach(([r, c]) => { if (S.val[r][c] !== G[r][c]) { S.val[r][c] = G[r][c]; S.revealed++; wrong.delete(r * N + c); } });
    render(); check(true);
  }
  document.querySelectorAll('[data-check]').forEach(b => b.onclick = () => { doCheck(b.dataset.check); focusInput(); });
  document.querySelectorAll('[data-reveal]').forEach(b => b.onclick = () => { doReveal(b.dataset.reveal); focusInput(); });
  $('#clear').onclick = () => { if (finished) return; S.val = S.val.map(r => r.map(() => '')); wrong.clear(); render(); focusInput(); };

  function check() {
    let full = true, right = true;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!black(r, c)) {
      if (!S.val[r][c]) full = false; else if (S.val[r][c] !== G[r][c]) right = false;
    }
    if (!full) return;
    if (!right) { FP.toast('Full, but something’s off.'); return; }
    finished = true; S.done = true; timer.stop(); persist(); inp.blur(); render();
    board.classList.add('win');
    const t = FP.fmtTime(timer.get());
    const help = S.revealed ? S.revealed + ' revealed' : S.checked ? 'checked ' + S.checked + '×' : 'no help';
    const lines = ['Time: ' + t, 'Help: ' + help];
    if (daily) {
      FP.markDone('mini', { time: Math.round(timer.get()), revealed: S.revealed });
      lines.push('Streak: ' + FP.streak('mini') + ' day' + (FP.streak('mini') === 1 ? '' : 's'));
    }
    const label = daily ? 'The Mini #' + day : 'Mini no. ' + (pIndex + 1);
    setTimeout(() => FP.slip({
      title: label + ', solved.',
      note: timer.get() < 60 ? 'under a minute. show-off.' : S.revealed ? 'we’ll call it teamwork' : 'pen, not pencil',
      lines,
      shareText: daily ? `Free Period · The Mini #${day}\n${t} · ${help}\n${FP.URL}` : null,
    }), 700);
  }

  $('#title').textContent = daily ? 'The Mini #' + day : 'Mini no. ' + (pIndex + 1);
  $('#sub').textContent = daily ? 'five by five, in pen if you’re feeling brave' : 'an old one from the back of the notebook';
  const arch = $('#archive');
  for (let i = 1; i <= past; i++) {
    const a = document.createElement('a'); a.className = 'fp-btn fp-btn--sm'; a.href = '?p=' + i; a.textContent = i;
    if (FP.load('mini:p' + i, {}).done) a.classList.add('is-done');
    if (archive === i) a.setAttribute('aria-pressed', 'true');
    arch.appendChild(a);
  }
  render();
  if (!finished) setTimeout(focusInput, 200);
})();
