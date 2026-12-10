/* Seven Tiles: a daily solo word game. Same bag for everyone, eight turns. */
(function () {
  const N = 9, TURNS = 8, BONUS = 30, CENTER = 4;
  const today = FP.today(), day = FP.dayNumber();
  const DICT = new Set(window.SEVEN_WORDS.split(' '));
  const VAL = { a: 1, e: 1, i: 1, o: 1, n: 1, r: 1, t: 1, l: 1, s: 1, u: 1, d: 2, g: 2, b: 3, c: 3, m: 3, p: 3, f: 4, h: 4, w: 4, y: 4, v: 4, k: 5, j: 8, x: 8, q: 10, z: 10 };
  const COUNTS = { e: 9, a: 7, i: 6, o: 6, n: 5, r: 5, t: 5, l: 4, s: 4, u: 3, d: 3, g: 2, b: 2, c: 2, m: 2, p: 2, f: 2, h: 2, w: 2, y: 2, v: 1, k: 1, j: 1, x: 1, q: 1, z: 1 };
  const LAYOUT = [
    'T..L.L..T',
    '.W..3..W.',
    '..L...L..',
    'L..W.W..L',
    '.3..*..3.',
    'L..W.W..L',
    '..L...L..',
    '.W..3..W.',
    'T..L.L..T',
  ];
  const PREM = { T: ['tw', 'WORD<br>×3'], W: ['dw', 'WORD<br>×2'], 3: ['tl', 'LETTER<br>×3'], L: ['dl', 'LETTER<br>×2'], '*': ['ctr', '★'] };
  const $ = id => document.getElementById(id);
  $('dayLabel').textContent = 'No. ' + day;

  // ---------- the bag, the same for everyone today ----------
  const bagAll = [];
  for (const k in COUNTS) for (let i = 0; i < COUNTS[k]; i++) bagAll.push(k);
  FP.shuffle(bagAll, FP.rng('seventiles-' + today));

  let S = FP.load('seven:' + today, null);
  if (!S) {
    S = { board: Array.from({ length: N }, () => Array(N).fill('')), bag: bagAll.slice(7), rack: bagAll.slice(0, 7), turn: 1, total: 0, log: [], last: [] };
  }
  const persist = () => FP.save('seven:' + today, S);
  let placed = [], sel = null, cursor = null, swapMode = false, swapSel = new Set();

  // ---------- board ----------
  const sqEls = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const el = document.createElement('div'), p = PREM[LAYOUT[r][c]];
    el.className = 'sq' + (p ? ' ' + p[0] : ''); if (p) el.innerHTML = p[1];
    el.onclick = () => tapSquare(r, c);
    $('board').appendChild(el); sqEls.push(el);
  }
  const at = (r, c) => { if (r < 0 || c < 0 || r >= N || c >= N) return ''; const p = placed.find(t => t.r === r && t.c === c); return p ? p.l : S.board[r][c]; };
  const isNew = (r, c) => placed.some(t => t.r === r && t.c === c);

  function render() {
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const el = sqEls[r * N + c]; el.querySelectorAll('.tile').forEach(t => t.remove());
      const l = at(r, c);
      el.style.outline = cursor && cursor.r === r && cursor.c === c ? '3px solid #2a1f3d' : '';
      if (!l) continue;
      const t = document.createElement('div');
      t.className = 'tile' + (isNew(r, c) ? ' new' : S.last.some(x => x[0] === r && x[1] === c) ? ' last' : '');
      t.innerHTML = l.toUpperCase() + '<b>' + VAL[l] + '</b>'; el.appendChild(t);
    }
    const rack = $('rack'); rack.innerHTML = '';
    S.rack.forEach((l, i) => {
      const t = document.createElement('div');
      const used = placed.some(p => p.i === i);
      t.className = 'tile' + (sel === i ? ' sel' : '') + (used ? ' gone' : '') + (swapSel.has(i) ? ' swap' : '');
      t.innerHTML = l.toUpperCase() + '<b>' + VAL[l] + '</b>';
      t.onclick = () => tapRack(i);
      rack.appendChild(t);
    });
    $('total').textContent = S.total; $('turn').textContent = Math.min(S.turn, TURNS) + '/' + TURNS; $('bag').textContent = S.bag.length;
    $('log').innerHTML = S.log.map((e, i) => `<li><b>${e.words.map(w => w.toUpperCase()).join(' + ') || 'swapped tiles'}</b><span>${e.score}</span></li>`).join('');
    const ev = evaluate();
    $('preview').textContent = swapMode ? 'Pick the tiles to swap, then press Swap again. It costs the turn.' : placed.length ? (ev.ok ? `${ev.words.map(w => w.w.toUpperCase()).join(' + ')} for ${ev.score}${ev.bonus ? ', all seven used' : ''}` : ev.msg) : S.turn > TURNS ? '' : 'Your move.';
    $('play').disabled = !ev.ok || S.turn > TURNS;
    $('swap').textContent = swapMode ? (swapSel.size ? `Swap ${swapSel.size}` : 'Cancel swap') : 'Swap tiles';
  }

  function tapRack(i) {
    if (S.turn > TURNS) return;
    if (swapMode) { swapSel.has(i) ? swapSel.delete(i) : swapSel.add(i); render(); return; }
    if (placed.some(p => p.i === i)) return;
    if (cursor && !at(cursor.r, cursor.c)) { placeAt(cursor.r, cursor.c, i); advance(); render(); return; }
    sel = sel === i ? null : i; render();
  }
  function tapSquare(r, c) {
    if (S.turn > TURNS || swapMode) return;
    const p = placed.find(t => t.r === r && t.c === c);
    if (p) { placed = placed.filter(t => t !== p); cursor = { r, c, dir: cursor ? cursor.dir : 'h' }; render(); return; }
    if (S.board[r][c]) return;
    if (sel != null) { placeAt(r, c, sel); sel = null; cursor = null; render(); return; }
    if (cursor && cursor.r === r && cursor.c === c) cursor.dir = cursor.dir === 'h' ? 'v' : 'h';
    else cursor = { r, c, dir: 'h' };
    render();
  }
  function placeAt(r, c, i) { placed.push({ r, c, l: S.rack[i], i }); }
  function advance() {
    if (!cursor) return;
    let { r, c } = cursor;
    do { if (cursor.dir === 'h') c++; else r++; } while (r < N && c < N && at(r, c));
    if (r < N && c < N) { cursor.r = r; cursor.c = c; } else cursor = null;
  }
  addEventListener('keydown', e => {
    if (S.turn > TURNS) return;
    const k = e.key.toLowerCase();
    if (k === 'enter') { e.preventDefault(); play(); return; }
    if (k === 'escape') { recall(); return; }
    if (k === 'backspace' && placed.length) { e.preventDefault(); const p = placed.pop(); cursor = { r: p.r, c: p.c, dir: cursor ? cursor.dir : 'h' }; render(); return; }
    if (/^[a-z]$/.test(k) && cursor && !at(cursor.r, cursor.c)) {
      const i = S.rack.findIndex((l, j) => l === k && !placed.some(p => p.i === j));
      if (i >= 0) { placeAt(cursor.r, cursor.c, i); advance(); render(); }
    }
  });

  // ---------- rules and scoring ----------
  function wordAt(r, c, dr, dc) {
    while (at(r - dr, c - dc)) { r -= dr; c -= dc; }
    const cells = [];
    while (at(r, c)) { cells.push([r, c]); r += dr; c += dc; }
    return cells;
  }
  function scoreCells(cells) {
    let sum = 0, mult = 1;
    for (const [r, c] of cells) {
      let v = VAL[at(r, c)];
      if (isNew(r, c)) { const k = LAYOUT[r][c]; if (k === 'L') v *= 2; if (k === '3') v *= 3; if (k === 'W' || k === '*') mult *= 2; if (k === 'T') mult *= 3; }
      sum += v;
    }
    return sum * mult;
  }
  function evaluate() {
    if (!placed.length) return { ok: false, msg: '' };
    const rows = new Set(placed.map(p => p.r)), cols = new Set(placed.map(p => p.c));
    if (rows.size > 1 && cols.size > 1) return { ok: false, msg: 'Keep the tiles in one line.' };
    const first = S.board.every(row => row.every(x => !x));
    let dir = rows.size === 1 && placed.length > 1 ? [0, 1] : cols.size === 1 && placed.length > 1 ? [1, 0] : null;
    if (!dir) { const p = placed[0]; dir = wordAt(p.r, p.c, 0, 1).length > 1 ? [0, 1] : [1, 0]; }
    const main = wordAt(placed[0].r, placed[0].c, dir[0], dir[1]);
    if (!placed.every(p => main.some(([r, c]) => r === p.r && c === p.c))) return { ok: false, msg: 'There’s a gap between your tiles.' };
    if (main.length < 2) return { ok: false, msg: 'A word needs at least two letters.' };
    if (first && !placed.some(p => p.r === CENTER && p.c === CENTER)) return { ok: false, msg: 'The first word has to cover the star.' };
    const groups = [main];
    for (const p of placed) { const cross = wordAt(p.r, p.c, dir[1], dir[0]); if (cross.length > 1) groups.push(cross); }
    if (!first && !groups.some(g => g.some(([r, c]) => !isNew(r, c)))) return { ok: false, msg: 'New words have to touch the ones already down.' };
    const words = groups.map(g => ({ w: g.map(([r, c]) => at(r, c)).join(''), s: scoreCells(g) }));
    const bad = words.find(w => !DICT.has(w.w));
    if (bad) return { ok: false, msg: `${bad.w.toUpperCase()} isn’t in our dictionary. We asked twice.` };
    const bonus = placed.length === 7 ? BONUS : 0;
    return { ok: true, words, score: words.reduce((a, w) => a + w.s, 0) + bonus, bonus };
  }

  // ---------- turns ----------
  const CHEERS = [
    [60, 'The class is pretending they weren’t watching.'],
    [35, 'Someone in the back row said ooh.'],
    [18, 'Your English teacher nodded once, which is a lot for her.'],
    [0, 'It counts. Nobody reads the small words.'],
  ];
  function refill() { while (S.rack.length < 7 && S.bag.length) S.rack.push(S.bag.shift()); }
  function play() {
    const ev = evaluate(); if (!ev.ok || S.turn > TURNS) return;
    placed.forEach(p => S.board[p.r][p.c] = p.l);
    S.last = placed.map(p => [p.r, p.c]);
    const used = new Set(placed.map(p => p.i));
    S.rack = S.rack.filter((_, i) => !used.has(i));
    S.total += ev.score; S.log.push({ words: ev.words.map(w => w.w), score: ev.score });
    placed = []; sel = null; cursor = null; refill(); S.turn++;
    persist(); render();
    FP.toast(ev.bonus ? 'All seven tiles. The teacher has asked you to stay after class, in a good way.' : CHEERS.find(c => ev.score >= c[0])[1]);
    if (S.turn > TURNS || !S.rack.length) finish();
  }
  function recall() { placed = []; sel = null; render(); }
  function swap() {
    if (S.turn > TURNS) return;
    if (!swapMode) { recall(); swapMode = true; swapSel.clear(); render(); return; }
    if (!swapSel.size) { swapMode = false; render(); return; }
    const out = [...swapSel].map(i => S.rack[i]);
    S.rack = S.rack.filter((_, i) => !swapSel.has(i));
    refill(); S.bag.push(...out);
    S.log.push({ words: [], score: 0 }); S.turn++; S.last = [];
    swapMode = false; swapSel.clear(); persist(); render();
    if (S.turn > TURNS) finish();
  }
  function verdict(t) {
    if (t >= 260) return 'This is going on the notice board.';
    if (t >= 190) return 'The quiz team has started saving you a seat.';
    if (t >= 130) return 'Solid. Nobody will check your working.';
    if (t >= 80) return 'The dictionary on the teacher’s desk has a bookmark in it now.';
    return 'Someone wrote your name on the spelling bee list without asking.';
  }
  function finish() {
    S.turn = TURNS + 1; persist(); render();
    const best = S.log.reduce((b, e) => e.score > b.score ? e : b, { score: 0, words: [] });
    FP.markDone('seventiles', { score: S.total });
    const row = S.log.map(e => e.score >= 50 ? '🟪' : e.score >= 25 ? '🟩' : e.score >= 10 ? '🟨' : '⬜').join('');
    setTimeout(() => FP.slip({
      title: S.total + ' points.',
      note: verdict(S.total),
      lines: ['Best turn: ' + (best.words.length ? best.words.map(w => w.toUpperCase()).join(' + ') + ' for ' + best.score : 'none'), row, 'New tiles tomorrow'],
      shareText: `Seven Tiles No. ${day}: ${S.total}\n${row}\nBest: ${best.words[0] ? best.words[0].toUpperCase() : '-'} (${best.score})\nFree Period · ${FP.URL}`,
    }), 600);
  }
  $('play').onclick = play;
  $('recall').onclick = recall;
  $('shuffle').onclick = () => { if (placed.length) recall(); FP.shuffle(S.rack, Math.random); persist(); render(); };
  $('swap').onclick = swap;

  render();
  if (S.turn > TURNS) setTimeout(finish, 300);
  window.__seven = { get S() { return S; }, DICT, place: (r, c, l) => { const i = S.rack.findIndex((x, j) => x === l && !placed.some(p => p.i === j)); if (i >= 0) placeAt(r, c, i); render(); return i >= 0; }, play, evaluate, swap };
})();
