/* Free Period: shared bits for every game.
   Daily puzzles are keyed to the date in India, so everyone gets the same board on the same day.
   Everything is saved in the visitor's browser. No accounts, no tracking. */
(function () {
  const FP = {};
  // where the arcade lives, used in share text. Change it here if the address changes.
  FP.URL = 'antibrand.in/freeperiod';

  // today's date in IST as YYYY-MM-DD
  FP.today = function () {
    const d = new Date(Date.now() + 5.5 * 3600 * 1000);
    return d.toISOString().slice(0, 10);
  };
  FP.dayNumber = function (key) {
    const start = Date.UTC(2026, 11, 1); // puzzle #1 is 1 Dec 2026
    const [y, m, d] = (key || FP.today()).split('-').map(Number);
    return Math.round((Date.UTC(y, m - 1, d) - start) / 86400000) + 1;
  };

  // seeded random (mulberry32) from any string
  FP.rng = function (seedStr) {
    let h = 1779033703 ^ seedStr.length;
    for (let i = 0; i < seedStr.length; i++) {
      h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    let a = h >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  FP.shuffle = function (arr, rnd) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };

  // storage
  FP.load = function (k, fallback) {
    try { const v = localStorage.getItem('fp:' + k); return v === null ? fallback : JSON.parse(v); }
    catch (e) { return fallback; }
  };
  FP.save = function (k, v) { try { localStorage.setItem('fp:' + k, JSON.stringify(v)); } catch (e) {} };

  // daily results: fp:done:<game> = { 'YYYY-MM-DD': {time, ...} }
  FP.markDone = function (game, result) {
    const all = FP.load('done:' + game, {});
    if (!all[FP.today()]) { all[FP.today()] = result; FP.save('done:' + game, all); }
    return all[FP.today()];
  };
  FP.doneToday = function (game) { return FP.load('done:' + game, {})[FP.today()] || null; };
  FP.streak = function (game) {
    const all = FP.load('done:' + game, {});
    let n = 0; const d = new Date(Date.now() + 5.5 * 3600 * 1000);
    if (!all[d.toISOString().slice(0, 10)]) d.setUTCDate(d.getUTCDate() - 1); // today not done yet: streak still alive
    while (all[d.toISOString().slice(0, 10)]) { n++; d.setUTCDate(d.getUTCDate() - 1); }
    return n;
  };

  FP.fmtTime = function (s) {
    s = Math.max(0, Math.floor(s));
    const m = Math.floor(s / 60), r = s % 60;
    return m + ':' + String(r).padStart(2, '0');
  };

  // a timer that pauses when the tab is hidden
  FP.timer = function (el, startAt) {
    let t = startAt || 0, last = performance.now(), running = true, raf;
    function tick(now) {
      if (running && !document.hidden) t += (now - last) / 1000;
      last = now;
      if (el) el.textContent = FP.fmtTime(t);
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return {
      get: () => t,
      stop: () => { running = false; },
      start: () => { running = true; last = performance.now(); },
      reset: () => { t = 0; },
      kill: () => cancelAnimationFrame(raf),
    };
  };

  FP.toast = function (msg) {
    let el = document.querySelector('.fp-toast');
    if (!el) { el = document.createElement('div'); el.className = 'fp-toast'; document.body.appendChild(el); }
    el.textContent = msg; el.classList.add('is-on');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('is-on'), 2200);
  };

  FP.share = async function (text) {
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ text }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text); FP.toast('Copied. Go ruin the group chat.'); }
    catch (e) { prompt('Copy this:', text); }
  };

  // a modal "result slip" shown when a daily is finished
  FP.slip = function ({ title, lines, shareText, note }) {
    let el = document.querySelector('.fp-slip');
    if (el) el.remove();
    el = document.createElement('div');
    el.className = 'fp-slip';
    el.innerHTML = `<div class="fp-slip__card" role="dialog" aria-modal="true" aria-label="${title}">
      <button class="fp-slip__x" aria-label="Close">×</button>
      <p class="fp-hand">${note || 'not bad for a free period'}</p>
      <h2>${title}</h2>
      <div class="fp-slip__lines">${lines.map(l => `<p>${l}</p>`).join('')}</div>
      <div class="fp-slip__actions">
        ${shareText ? '<button class="fp-btn fp-btn--ink" data-share>Share result</button>' : ''}
        <a class="fp-btn" href="../">Back to the arcade</a>
      </div>
    </div>`;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('is-on'));
    el.querySelector('.fp-slip__x').onclick = () => el.remove();
    el.addEventListener('click', e => { if (e.target === el) el.remove(); });
    const sb = el.querySelector('[data-share]');
    if (sb) sb.onclick = () => FP.share(shareText);
  };

  window.FP = FP;
})();
