/* Klondike. Drag or tap. The kid at PC 7 has opinions. */
(function () {
  const felt = document.getElementById('felt'), winCv = document.getElementById('win');
  const SUITS = ['♠', '♥', '♦', '♣'], SUIT_NAMES = ['spades', 'hearts', 'diamonds', 'clubs'];
  const RANKS = [null, 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const RANK_NAMES = [null, 'ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'];
  const red = c => c.s === 1 || c.s === 2;
  const name = c => `${RANK_NAMES[c.r]} of ${SUIT_NAMES[c.s]}`;
  const $ = id => document.getElementById(id);

  let cards = [], els = {}, stock, waste, found, tab, drawN = FP.load('sol:draw', 1), moves, startT, history, won, idleT = 0, cafe = 3600;
  const stats = FP.load('sol:stats', { played: 0, won: 0, best: null });

  // ---------- cards ----------
  for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) cards.push({ id: s * 13 + r, s, r, up: false });
  const byId = id => cards[id - 1];
  cards.forEach(c => {
    const el = document.createElement('div');
    el.className = 'card ' + (red(c) ? 'red' : 'blk');
    el.innerHTML = `<span class="tl">${RANKS[c.r]}<small>${SUITS[c.s]}</small></span><span class="mid">${SUITS[c.s]}</span><span class="br">${RANKS[c.r]}<small>${SUITS[c.s]}</small></span>`;
    el.dataset.id = c.id; felt.appendChild(el); els[c.id] = el;
  });
  const slots = {};
  function slot(key, cls, s) { const el = document.createElement('div'); el.className = 'slot ' + cls; if (s) el.dataset.s = s; felt.insertBefore(el, felt.firstChild); slots[key] = el; return el; }
  slot('stock', 'stock'); slot('waste', 'waste');
  for (let i = 0; i < 4; i++) slot('f' + i, 'found', SUITS[i]);
  for (let i = 0; i < 7; i++) slot('t' + i, 'tab');
  slots.stock.addEventListener('click', () => draw());

  // ---------- dealing ----------
  function deal() {
    const deck = FP.shuffle(cards.slice(), Math.random);
    deck.forEach(c => c.up = false);
    tab = []; for (let i = 0; i < 7; i++) { tab.push(deck.splice(0, i + 1)); tab[i][i].up = true; }
    stock = deck; waste = []; found = [[], [], [], []];
    moves = 0; startT = null; history = []; won = false; idleT = 0;
    const ctx = winCv.getContext('2d'); ctx.clearRect(0, 0, winCv.width, winCv.height);
    cards.forEach(c => els[c.id].style.visibility = '');
    stats.played++; FP.save('sol:stats', stats);
    layout(); render();
  }

  // ---------- layout ----------
  let cw, ch, gap, pos = {};
  function layout() {
    const w = felt.clientWidth;
    gap = Math.max(6, Math.round(w * 0.016));
    cw = Math.min(100, Math.floor((w - gap * 8) / 7)); ch = Math.round(cw * 1.4);
    const x = i => gap + i * (cw + gap) + Math.max(0, (w - (gap * 8 + cw * 7)) / 2);
    pos.stock = { x: x(0), y: gap }; pos.waste = { x: x(1), y: gap };
    for (let i = 0; i < 4; i++) pos['f' + i] = { x: x(3 + i), y: gap };
    for (let i = 0; i < 7; i++) pos['t' + i] = { x: x(i), y: gap * 2 + ch };
    for (const k in slots) Object.assign(slots[k].style, { left: pos[k].x + 'px', top: pos[k].y + 'px', width: cw + 'px', height: ch + 'px' });
    cards.forEach(c => { els[c.id].style.width = cw + 'px'; els[c.id].style.height = ch + 'px'; els[c.id].style.fontSize = Math.round(cw * 0.2) + 'px'; els[c.id].querySelector('.mid').style.fontSize = Math.round(cw * 0.48) + 'px'; });
    winCv.width = felt.clientWidth; winCv.height = felt.clientHeight;
  }
  function fan(pile) {
    // how far apart cards sit in a column, squeezed when the column gets long
    const avail = Math.max(320, innerHeight * 0.9) - (gap * 2 + ch) - ch;
    let down = ch * 0.12, up = ch * 0.27;
    const nd = pile.filter(c => !c.up).length, nu = pile.length - nd;
    const need = nd * down + Math.max(0, nu - 1) * up;
    if (need > avail && nu > 1) up = Math.max(ch * 0.14, (avail - nd * down) / (nu - 1));
    return { down, up };
  }
  function render() {
    let z = 1, maxY = 0;
    const place = (c, x, y, zz) => {
      const el = els[c.id]; el.classList.toggle('back', !c.up);
      el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.zIndex = zz; maxY = Math.max(maxY, y + ch);
    };
    stock.forEach((c, i) => place(c, pos.stock.x, pos.stock.y, z++));
    const show = drawN === 3 ? 3 : 1;
    waste.forEach((c, i) => { const k = Math.max(0, i - (waste.length - show)); place(c, pos.waste.x + k * cw * 0.24, pos.waste.y, z++); });
    found.forEach((p, f) => p.forEach(c => place(c, pos['f' + f].x, pos['f' + f].y, z++)));
    tab.forEach((p, t) => { const o = fan(p); let y = pos['t' + t].y; p.forEach(c => { place(c, pos['t' + t].x, y, z++); y += c.up ? o.up : o.down; }); });
    felt.style.minHeight = Math.max(480, maxY + gap * 2) + 'px';
    $('auto').hidden = !(stock.length === 0 && waste.length === 0 && tab.every(p => p.every(c => c.up))) || won;
    $('mode').textContent = 'Draw ' + drawN;
  }
  addEventListener('resize', () => { layout(); render(); });

  // ---------- rules ----------
  const canFound = (c, f) => { const p = found[f]; return p.length ? (p[p.length - 1].s === c.s && p[p.length - 1].r === c.r - 1) : c.r === 1; };
  const canTab = (c, t) => { const p = tab[t]; if (!p.length) return c.r === 13; const top = p[p.length - 1]; return top.up && red(top) !== red(c) && top.r === c.r + 1; };
  function where(c) {
    if (stock.includes(c)) return { pile: stock, key: 'stock' };
    if (waste.includes(c)) return { pile: waste, key: 'waste' };
    for (let f = 0; f < 4; f++) if (found[f].includes(c)) return { pile: found[f], key: 'f' + f, f };
    for (let t = 0; t < 7; t++) if (tab[t].includes(c)) return { pile: tab[t], key: 't' + t, t };
  }
  function snapshot() { return JSON.stringify({ s: stock.map(c => c.id), w: waste.map(c => c.id), f: found.map(p => p.map(c => c.id)), t: tab.map(p => p.map(c => c.id)), u: cards.filter(c => c.up).map(c => c.id), m: moves }); }
  function restore(js) {
    const o = JSON.parse(js), m = a => a.map(byId);
    stock = m(o.s); waste = m(o.w); found = o.f.map(m); tab = o.t.map(m); cards.forEach(c => c.up = o.u.includes(c.id)); moves = o.m;
  }
  function commit() {
    moves++; idleT = 0; if (!startT) startT = Date.now();
    tab.forEach(p => { if (p.length && !p[p.length - 1].up) p[p.length - 1].up = true; });
    render();
    $('stat').textContent = moves + ' moves · ' + FP.fmtTime(Math.round((Date.now() - startT) / 1000));
    if (found.every(p => p.length === 13)) win();
  }
  function moveCards(list, toKey) {
    const from = where(list[0]);
    history.push(snapshot()); if (history.length > 200) history.shift();
    from.pile.splice(from.pile.indexOf(list[0]), list.length);
    const dest = toKey[0] === 'f' ? found[+toKey[1]] : tab[+toKey[1]];
    dest.push(...list);
    commit();
  }
  function draw() {
    if (won) return;
    history.push(snapshot());
    if (!stock.length) { if (!waste.length) { history.pop(); return; } stock = waste.reverse(); stock.forEach(c => c.up = false); waste = []; }
    else { for (let i = 0; i < drawN && stock.length; i++) { const c = stock.pop(); c.up = true; waste.push(c); } }
    commit();
  }
  function tapCard(c) {
    if (won) return;
    const w = where(c);
    if (w.key === 'stock') return draw();
    if (!c.up) return;
    if (w.key === 'waste' && waste[waste.length - 1] !== c) return;
    const idx = w.pile.indexOf(c), list = w.pile.slice(idx);
    if (w.key[0] === 'f' && idx !== w.pile.length - 1) return;
    if (list.length === 1 && w.key[0] !== 'f') for (let f = 0; f < 4; f++) if (canFound(c, f)) return moveCards(list, 'f' + f);
    for (let t = 0; t < 7; t++) {
      if (w.key === 't' + t || !canTab(c, t)) continue;
      if (c.r === 13 && idx === 0 && w.key[0] === 't' && !tab[t].length) continue; // king already at the top of a column
      return moveCards(list, 't' + t);
    }
    els[c.id].animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { duration: 200 });
  }

  // ---------- dragging ----------
  let drag = null;
  felt.addEventListener('pointerdown', e => {
    const el = e.target.closest('.card'); if (!el || won) return;
    const c = byId(+el.dataset.id), w = where(c);
    if (w.key === 'stock') { draw(); return; }
    if (!c.up) return;
    if ((w.key === 'waste' || w.key[0] === 'f') && w.pile[w.pile.length - 1] !== c) return;
    const list = w.pile.slice(w.pile.indexOf(c));
    drag = { c, list, x: e.clientX, y: e.clientY, moved: false, orig: list.map(k => ({ l: parseFloat(els[k.id].style.left), t: parseFloat(els[k.id].style.top) })) };
    felt.setPointerCapture(e.pointerId);
  });
  felt.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true;
    drag.list.forEach((k, i) => { const el = els[k.id]; el.classList.add('drag'); el.style.zIndex = 1000 + i; el.style.left = drag.orig[i].l + dx + 'px'; el.style.top = drag.orig[i].t + dy + 'px'; });
  });
  felt.addEventListener('pointerup', e => {
    if (!drag) return;
    const d = drag; drag = null;
    d.list.forEach(k => els[k.id].classList.remove('drag'));
    if (!d.moved) return tapCard(d.c);
    const cx = parseFloat(els[d.c.id].style.left) + cw / 2, cy = parseFloat(els[d.c.id].style.top) + ch / 2;
    let target = null, bestD = 1e9;
    const consider = (key, ok) => {
      if (!ok) return;
      const p = pos[key], pile = key[0] === 'f' ? found[+key[1]] : tab[+key[1]];
      let ty = p.y; if (key[0] === 't' && pile.length) ty = parseFloat(els[pile[pile.length - 1].id].style.top);
      const dist = Math.hypot(p.x + cw / 2 - cx, ty + ch / 2 - cy);
      if (Math.abs(p.x + cw / 2 - cx) < cw * 0.9 && dist < bestD) { bestD = dist; target = key; }
    };
    const from = where(d.c).key;
    if (d.list.length === 1) for (let f = 0; f < 4; f++) if (from !== 'f' + f) consider('f' + f, canFound(d.c, f));
    for (let t = 0; t < 7; t++) if (from !== 't' + t) consider('t' + t, canTab(d.c, t));
    if (target) moveCards(d.list, target); else render();
  });

  // ---------- the kid at PC 7 ----------
  let pcT = null;
  function pc7(text) { $('pc7t').textContent = text; $('pc7').classList.add('on'); clearTimeout(pcT); pcT = setTimeout(() => $('pc7').classList.remove('on'), 4200); }
  function findHint() {
    const tops = [];
    if (waste.length) tops.push(waste[waste.length - 1]);
    tab.forEach(p => p.length && tops.push(p[p.length - 1]));
    for (const c of tops) for (let f = 0; f < 4; f++) if (canFound(c, f)) return { c, say: `The ${name(c)} can go up top.` };
    for (let t = 0; t < 7; t++) {
      const p = tab[t], i = p.findIndex(c => c.up); if (i < 0) continue;
      const c = p[i];
      for (let u = 0; u < 7; u++) if (u !== t && canTab(c, u) && !(c.r === 13 && i === 0)) return { c, say: tab[u].length ? `Put the ${name(c)} on the ${name(tab[u][tab[u].length - 1])}.` : 'Kings go in the empty space. Everyone knows that.' };
    }
    if (waste.length) { const c = waste[waste.length - 1]; for (let u = 0; u < 7; u++) if (canTab(c, u)) return { c, say: `The ${name(c)} from the pile goes on ${tab[u].length ? 'the ' + name(tab[u][tab[u].length - 1]) : 'the empty space'}.` }; }
    if (stock.length || waste.length) return { say: 'Draw a card. I would have drawn a card by now.' };
    return { say: 'That one’s dead. Deal again. I won’t tell anyone.' };
  }
  function hint(psst) {
    if (won) return;
    const h = findHint();
    pc7((psst ? 'Psst. ' : '') + h.say);
    if (h.c) { const el = els[h.c.id]; el.classList.remove('hint'); void el.offsetWidth; el.classList.add('hint'); }
  }

  // ---------- winning ----------
  function win() {
    won = true; render();
    const secs = Math.round((Date.now() - startT) / 1000);
    stats.won++; if (!stats.best || secs < stats.best) stats.best = secs; FP.save('sol:stats', stats);
    bounce(() => FP.slip({
      title: 'Solved.',
      note: 'the kid at PC 7 says they’d have done it faster',
      lines: [moves + ' moves in ' + FP.fmtTime(secs), 'Draw ' + drawN, `Won ${stats.won} of ${stats.played} deals here`],
      shareText: `Solitaire, draw ${drawN}: ${moves} moves in ${FP.fmtTime(secs)}.\nFree Period · ${FP.URL}`,
    }));
  }
  function bounce(done) {
    // every card leaps off its foundation and bounces away, leaving a trail
    const ctx = winCv.getContext('2d'); winCv.width = felt.clientWidth; winCv.height = felt.clientHeight;
    const queue = []; for (let r = 13; r >= 1; r--) for (let f = 0; f < 4; f++) queue.push(found[f][r - 1]);
    let active = null, t0 = performance.now();
    function launch() {
      const c = queue.shift(); if (!c) { setTimeout(done, 400); return; }
      els[c.id].style.visibility = 'hidden';
      const p = pos['f' + found.findIndex(pl => pl.includes(c))];
      active = { c, x: p.x, y: p.y, vx: (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 4), vy: -Math.random() * 6 };
    }
    function face(a) {
      ctx.fillStyle = '#fffaf0'; ctx.strokeStyle = '#2a1f3d'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(a.x, a.y, cw, ch, 8) : ctx.rect(a.x, a.y, cw, ch); ctx.fill(); ctx.stroke();
      ctx.fillStyle = red(a.c) ? '#d6334f' : '#2a1f3d'; ctx.font = `500 ${Math.round(cw * 0.22)}px Fraunces, serif`; ctx.fillText(RANKS[a.c.r], a.x + cw * 0.08, a.y + cw * 0.26);
      ctx.font = `${Math.round(cw * 0.5)}px Fraunces, serif`; ctx.textAlign = 'center'; ctx.fillText(SUITS[a.c.s], a.x + cw / 2, a.y + ch * 0.66); ctx.textAlign = 'left';
    }
    launch();
    (function tick() {
      if (!active) return;
      for (let k = 0; k < 2 && active; k++) {
        active.vy += 0.45; active.x += active.vx; active.y += active.vy;
        if (active.y + ch > winCv.height) { active.y = winCv.height - ch; active.vy *= -0.78; }
        face(active);
        if (active.x < -cw || active.x > winCv.width) launch();
      }
      if (active) requestAnimationFrame(tick);
    })();
  }

  // ---------- controls ----------
  $('deal').onclick = () => { if (moves > 0 && !won && !confirm('Deal again? This game counts as a loss.')) return; deal(); };
  $('mode').onclick = () => { drawN = drawN === 1 ? 3 : 1; FP.save('sol:draw', drawN); if (moves === 0) render(); else FP.toast('Draw ' + drawN + ' from the next deal.'); $('mode').textContent = 'Draw ' + drawN; };
  $('undo').onclick = () => { if (!history.length || won) return; restore(history.pop()); render(); };
  $('hint').onclick = () => hint(false);
  $('auto').onclick = () => {
    const step = () => {
      for (let t = 0; t < 7; t++) { const p = tab[t]; if (!p.length) continue; const c = p[p.length - 1]; for (let f = 0; f < 4; f++) if (canFound(c, f)) { moveCards([c], 'f' + f); if (!won) setTimeout(step, 70); return; } }
    };
    step();
  };
  addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('input')) return;
    if (e.key === 'z' || e.key === 'Z') $('undo').click();
    if (e.key === 'n' || e.key === 'N') $('deal').click();
    if (e.key === 'h' || e.key === 'H') hint(false);
  });
  setInterval(() => {
    if (startT && !won) {
      const s = Math.round((Date.now() - startT) / 1000);
      $('stat').textContent = moves + ' moves · ' + FP.fmtTime(s);
      idleT++;
      if (idleT === 45) hint(true);
    }
    cafe--;
    if (cafe <= 0) { cafe = 600; pc7('Your hour’s up. The owner added ten minutes because you look like you’re losing.'); }
    $('cafe').textContent = FP.fmtTime(cafe) + ' left';
  }, 1000);

  deal();
  window.__sol = { get state() { return { stock, waste, found, tab, won, moves }; }, tapCard, byId, win, hint, draw };
})();
