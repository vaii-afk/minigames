/* Ghat Road: a pseudo-3D bike race where you can punch the competition.
   India drives on the left, so oncoming traffic comes down the right half of the road. */
(function () {
  const W = 640, H = 360;
  const cv = document.getElementById('game'), ctx = cv.getContext('2d');
  function fit() { const d = Math.min(2, devicePixelRatio || 1); cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0); }
  fit(); addEventListener('resize', fit);

  // ---------- input ----------
  const keys = {}, hit = {};
  const MAP = { ArrowUp: 'gas', w: 'gas', W: 'gas', ArrowDown: 'brake', s: 'brake', S: 'brake', ArrowLeft: 'left', a: 'left', A: 'left',
    ArrowRight: 'right', d: 'right', D: 'right', ' ': 'punch', j: 'punch', J: 'punch', k: 'kick', K: 'kick', Enter: 'enter', p: 'pause', P: 'pause', Escape: 'pause', m: 'mute', M: 'mute' };
  addEventListener('keydown', e => { const k = MAP[e.key]; if (!k) return; if (k !== 'enter' && k !== 'mute') e.preventDefault(); if (!keys[k]) hit[k] = true; keys[k] = true; });
  addEventListener('keyup', e => { const k = MAP[e.key]; if (k) keys[k] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  document.querySelectorAll('[data-k]').forEach(b => {
    const k = b.dataset.k;
    const on = e => { e.preventDefault(); if (!keys[k]) hit[k] = true; keys[k] = true; b.classList.add('on'); };
    const off = e => { e.preventDefault(); keys[k] = false; b.classList.remove('on'); };
    b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off);
  });
  const pressed = k => { const v = hit[k]; hit[k] = false; return v; };

  let actx = null, muted = FP.load('ghat:muted', false), engine = null;
  function sfx(type) {
    if (muted) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
      const S = { punch: [160, 'square', .12, .08], kick: [90, 'square', .16, .12], crash: [60, 'sawtooth', .25, .5], horn: [420, 'square', .06, .35], coin: [880, 'triangle', .1, .25], whoosh: [300, 'sawtooth', .03, .2] }[type];
      if (!S) return;
      o.type = S[1]; o.frequency.setValueAtTime(S[0], t);
      if (type === 'crash') o.frequency.exponentialRampToValueAtTime(30, t + S[3]);
      g.gain.setValueAtTime(S[2], t); g.gain.exponentialRampToValueAtTime(0.0001, t + S[3]);
      o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + S[3]);
    } catch (e) {}
  }
  function engineHum(speedPct) {
    if (muted || !actx) { if (engine) { engine.g.gain.value = 0; } return; }
    if (!engine) {
      const o = actx.createOscillator(), g = actx.createGain(); o.type = 'sawtooth'; g.gain.value = 0; o.connect(g); g.connect(actx.destination); o.start(); engine = { o, g };
    }
    engine.o.frequency.setTargetAtTime(45 + speedPct * 110, actx.currentTime, 0.05);
    engine.g.gain.setTargetAtTime(mode === 'race' ? 0.025 : 0, actx.currentTime, 0.1);
  }

  // ---------- world constants ----------
  const SEG = 200, ROAD = 2000, LANES = 2, CAM_H = 1000, FOV = 100, DRAW = 220;
  const CAM_D = 1 / Math.tan((FOV / 2) * Math.PI / 180);
  const PLAYER_Z = CAM_H * CAM_D;

  const BIKES = [
    { id: 'rattler', name: 'Rattler 125', price: 0, top: 9600, accel: 1.0, grip: 1.0, color: '#ff7448', note: 'Your cousin’s. Smells of petrol and promises.' },
    { id: 'hawk', name: 'Ghat Hawk 250', price: 6000, top: 11000, accel: 1.18, grip: 1.12, color: '#3fb6a8', note: 'Holds a hairpin like it means it.' },
    { id: 'monsoon', name: 'Monsoon 500', price: 15000, top: 12600, accel: 1.35, grip: 1.2, color: '#e3b341', note: 'Too much bike. Exactly enough.' },
  ];
  const TRACKS = [
    { id: 'ghats', name: 'The Ghats', note: 'Hairpins, rain and a long drop on your left.', sky: ['#5a7383', '#a9b8b0'], hill: '#3f6152', hill2: '#2c4a3c', grass: ['#3d6b47', '#376241'], rain: true, rumble: ['#e8d36a', '#1c1b20'], cops: false, traffic: 22, rivalSkill: 0 },
    { id: 'coast', name: 'Coast Road', note: 'Sea on one side, tourist taxis on both.', sky: ['#f39c6b', '#ffd9a8'], hill: '#c27a5a', hill2: '#7a4f5a', grass: ['#c9b27a', '#bfa86f'], sea: true, rumble: ['#f2efe8', '#cf3b32'], cops: true, traffic: 28, rivalSkill: 0.06 },
    { id: 'night', name: 'Night Highway', note: 'Trucks, dhabas and the patrol jeep’s lights.', sky: ['#0d1026', '#2a2350'], hill: '#1b1c35', hill2: '#141429', grass: ['#1f2a22', '#1b251e'], night: true, rumble: ['#f2efe8', '#1c1b20'], cops: true, traffic: 34, rivalSkill: 0.12 },
  ];
  const NAMES = ['Bunty', 'Pinky', 'Dabbu', 'Rocket', 'Mona', 'Chhotu', 'Tiger'];
  const COLORS = ['#cf3b32', '#e84393', '#6c5ce7', '#00b894', '#fdcb6e', '#0984e3', '#e17055'];
  const TAUNTS = ['Side de!', 'Horn maar ke aa!', 'Bhai, overtake?', 'Ghar ja!', 'Slow poke!', 'Petrol khatam?'];
  const PRIZES = [3000, 2000, 1400, 900, 500, 200, 0, 0];

  // ---------- save ----------
  const S = FP.load('ghat:save', null) || { money: 1000, bike: 'rattler', owned: ['rattler'], damage: 0, track: 0, unlocked: 1, wins: 0, races: 0 };
  const persist = () => FP.save('ghat:save', S);
  const bikeOf = id => BIKES.find(b => b.id === id);

  // ---------- track ----------
  let segs = [], trackLen = 0, T;
  const ease = (a, b, k) => a + (b - a) * ((-Math.cos(k * Math.PI) / 2) + 0.5);
  function lastY() { return segs.length ? segs[segs.length - 1].p2.y : 0; }
  function addSeg(curve, y) {
    const n = segs.length;
    segs.push({ i: n, p1: { x: 0, y: lastY(), z: n * SEG }, p2: { x: 0, y, z: (n + 1) * SEG }, curve, sprites: [], cars: [], color: Math.floor(n / 3) % 2 });
  }
  function addRoad(enter, hold, leave, curve, hill) {
    const y0 = lastY(), y1 = y0 + hill * SEG, total = enter + hold + leave;
    for (let n = 0; n < enter; n++) addSeg(ease(0, curve, n / enter), ease(y0, y1, n / total));
    for (let n = 0; n < hold; n++) addSeg(curve, ease(y0, y1, (enter + n) / total));
    for (let n = 0; n < leave; n++) addSeg(ease(curve, 0, n / leave), ease(y0, y1, (enter + hold + n) / total));
  }
  function buildTrack(t) {
    segs = [];
    const R = FP.rng('track-' + t.id);
    const straight = (n, h = 0) => addRoad(n / 4 | 0, n / 2 | 0, n / 4 | 0, 0, h);
    const curve = (n, c, h = 0) => addRoad(n / 4 | 0, n / 2 | 0, n / 4 | 0, c, h);
    straight(60);
    if (t.id === 'ghats') {
      for (let k = 0; k < 9; k++) {
        const dir = k % 2 ? 1 : -1;
        straight(40 + (R() * 40 | 0), (R() - 0.3) * 30);
        curve(70, dir * (4 + R() * 2.5), (R() - 0.5) * 40);   // hairpin
        straight(30, (R() - 0.5) * 20);
        curve(50, -dir * (2 + R() * 2), (R() - 0.5) * 30);
      }
    } else if (t.id === 'coast') {
      for (let k = 0; k < 8; k++) {
        straight(90 + (R() * 60 | 0), (R() - 0.5) * 30);
        curve(80, (R() < 0.5 ? -1 : 1) * (1.5 + R() * 2), (R() - 0.5) * 50);
        if (k % 3 === 2) { curve(40, 3, 0); curve(40, -3, 0); }
      }
    } else {
      for (let k = 0; k < 8; k++) {
        straight(120 + (R() * 50 | 0), (R() - 0.5) * 16);
        curve(70, (R() < 0.5 ? -1 : 1) * (2 + R() * 2.5), (R() - 0.5) * 20);
        straight(60, 0);
        curve(40, (R() < 0.5 ? -1 : 1) * 3.5, 0);
      }
    }
    straight(80);
    trackLen = segs.length * SEG;
    // roadside things
    for (let n = 20; n < segs.length - 10; n++) {
      const s = segs[n];
      if (n % 25 === 0) s.sprites.push({ kind: 'milestone', off: -1.25, km: Math.round(n * SEG / 1000) });
      if (t.id === 'ghats') {
        if (R() < 0.18) s.sprites.push({ kind: 'tree', off: -(1.5 + R() * 2.5), size: 0.8 + R() * 0.7 });
        if (R() < 0.06) s.sprites.push({ kind: 'rock', off: 1.4 + R() * 2 });
        if (Math.abs(s.curve) > 3.5 && n % 16 === 0) s.sprites.push({ kind: 'sign', off: s.curve > 0 ? -1.4 : 1.4, text: 'HAIRPIN', sub: 'drive slow' });
        if (n % 9 === 0) s.sprites.push({ kind: 'barrier', off: s.curve < 0 ? 1.15 : -1.15 });
      } else if (t.id === 'coast') {
        if (R() < 0.14) s.sprites.push({ kind: 'palm', off: -(1.5 + R() * 2), size: 0.9 + R() * 0.6 });
        if (R() < 0.04) s.sprites.push({ kind: 'shack', off: 1.6 + R() * 1.2, text: 'COCONUT ₹40' });
        if (n % 140 === 70) s.sprites.push({ kind: 'sign', off: -1.4, text: 'SPEED THRILLS', sub: 'but kills' });
      } else {
        if (n % 12 === 0) s.sprites.push({ kind: 'lamp', off: -1.3 }), s.sprites.push({ kind: 'lamp', off: 1.3 });
        if (R() < 0.03) s.sprites.push({ kind: 'dhaba', off: -(1.7 + R()), text: 'PUNJABI DHABA' });
        if (R() < 0.05) s.sprites.push({ kind: 'tree', off: 1.8 + R() * 2, size: 0.8 });
      }
    }
    for (let n = segs.length - 12; n < segs.length - 9; n++) segs[n].finish = true;
    for (let n = 8; n < 11; n++) segs[n].start = true;
  }
  const segAt = z => segs[Math.floor(z / SEG) % segs.length];

  // ---------- race state ----------
  let mode = 'title', race, P, rivals = [], cars = [], cop = null, paused = false, results = null, msg = '', msgT = 0;
  function newRace() {
    T = TRACKS[S.track];
    buildTrack(T);
    const bike = bikeOf(S.bike);
    P = { z: 0, x: -0.35, speed: 0, hp: 100, bike, crash: 0, attack: null, wobble: 0, lean: 0, weapon: null, finished: false, time: 0, hitFlash: 0 };
    rivals = NAMES.map((name, i) => {
      const skill = 0.86 + i * 0.018 + T.rivalSkill + S.races * 0.004;
      return { name, color: COLORS[i], z: (i + 1) * 260 + 400, x: i % 2 ? 0.45 : -0.45, speed: 0, top: 8200 + skill * 1500, skill: Math.min(1.15, skill),
        hp: 100, crash: 0, attack: null, cool: 2 + Math.random() * 2, lane: i % 2 ? 0.45 : -0.45, weapon: i === 3 || i === 6 ? 'stick' : null, finished: false, pos: 0, sayT: 0, say: '' };
    });
    // the bikes start strung out ahead of you, as in any race you arrive late to
    rivals.forEach((r, i) => { r.z = 400 + (6 - i) * 180; });
    cars = [];
    const R = FP.rng('cars-' + T.id + S.races);
    for (let k = 0; k < T.traffic; k++) {
      const oncoming = R() < 0.4;
      const z = 3000 + R() * (trackLen - 6000);
      const kind = R() < 0.35 ? 'truck' : R() < 0.5 ? 'bus' : 'car';
      cars.push({ z, x: oncoming ? 0.3 + R() * 0.45 : -(0.25 + R() * 0.5), speed: oncoming ? -(2500 + R() * 2500) : 2500 + R() * 2500, kind, oncoming, color: ['#d9b44a', '#cf3b32', '#3a7bd5', '#f2efe8', '#2d8a5a'][R() * 5 | 0] });
    }
    cop = T.cops ? { name: 'Patrol', z: -1500, x: 0, speed: 0, top: 12000, hp: 140, crash: 0, attack: null, cool: 3, lane: 0, cop: true, color: '#1f3a8a', weapon: 'lathi', active: false, sayT: 0, say: '' } : null;
    race = { t: 0, countdown: 3.2, place: 8 };
    mode = 'race'; results = null;
    say(T.name + '. ' + T.note);
  }
  function say(t) { msg = t; msgT = 3; }

  // ---------- update ----------
  const reach = (a, b) => Math.abs(a.z - b.z) < 330 && Math.abs(a.x - b.x) < 0.55;
  function update(dt) {
    if (pressed('mute')) { muted = !muted; FP.save('ghat:muted', muted); FP.toast(muted ? 'Sound off.' : 'Sound on.'); }
    if (mode !== 'race') return;
    if (pressed('pause')) paused = !paused;
    if (paused) return;
    msgT = Math.max(0, msgT - dt);
    if (race.countdown > 0) { race.countdown -= dt; if (race.countdown <= 0) { sfx('horn'); say('Go.'); } return; }
    race.t += dt;
    const b = P.bike, seg = segAt(P.z + PLAYER_Z), sp = P.speed / b.top;
    // ---- player ----
    if (P.crash > 0) {
      P.crash -= dt; P.speed = Math.max(0, P.speed - 9000 * dt);
      if (P.crash <= 0) { P.hp = Math.max(P.hp, 55); P.x = Math.max(-0.8, Math.min(0.8, P.x)); }
    } else {
      if (keys.gas || keys.gasTouch) P.speed += b.top * 0.42 * b.accel * dt * (1 - sp * 0.6);
      else if (keys.brake) P.speed -= b.top * 1.1 * dt;
      else P.speed -= b.top * 0.22 * dt;
      const steer = (keys.left ? -1 : 0) + (keys.right ? 1 : 0);
      P.x += steer * dt * 2.2 * Math.min(1, sp * 1.4 + 0.2) * b.grip;
      P.x -= dt * 2 * sp * seg.curve * 0.3 / b.grip;   // the corner pulls you outward
      P.lean += (steer * 0.45 - P.lean) * Math.min(1, dt * 8);
      if (Math.abs(P.x) > 1.05 && P.speed > b.top * 0.35) { P.speed -= b.top * 1.2 * dt; P.wobble = 0.2; }
      // attacks
      if (!P.attack) {
        if (pressed('punch')) P.attack = { kind: 'punch', t: 0, side: sideOfNearest(), hit: false };
        else if (pressed('kick')) P.attack = { kind: 'kick', t: 0, side: sideOfNearest(), hit: false };
      }
      if (P.attack) {
        P.attack.t += dt;
        const wind = P.attack.kind === 'punch' ? 0.1 : 0.22;
        if (P.attack.t > wind && !P.attack.hit) {
          P.attack.hit = true; sfx(P.attack.kind);
          for (const r of riders()) {
            if (r.crash > 0 || r.finished) continue;
            if (reach(P, r) && Math.sign(r.x - P.x || P.attack.side) === P.attack.side) {
              const dmg = (P.attack.kind === 'punch' ? 11 : 17) + (P.weapon ? 9 : 0);
              hurtRider(r, dmg, P.attack.side * (P.attack.kind === 'kick' ? 0.35 : 0.15));
              break;
            }
          }
        }
        if (P.attack.t > wind + 0.2) P.attack = null;
      }
    }
    P.speed = Math.max(0, Math.min(b.top * (Math.abs(P.x) > 1.05 ? 0.5 : 1), P.speed));
    P.x = Math.max(-2.6, Math.min(2.6, P.x));
    P.wobble = Math.max(0, P.wobble - dt); P.hitFlash = Math.max(0, P.hitFlash - dt);
    P.z += P.speed * dt;
    // roadside crashes
    if (P.crash <= 0 && Math.abs(P.x) > 1) {
      for (const s of seg.sprites) {
        if (s.kind === 'milestone' || s.kind === 'lamp' || s.kind === 'barrier' || s.kind === 'rock' || s.kind === 'tree' || s.kind === 'palm' || s.kind === 'sign') {
          const half = s.kind === 'tree' || s.kind === 'palm' ? 0.25 : 0.15;
          if (Math.abs(P.x - s.off) < half + 0.1) { crashPlayer(s.kind === 'milestone' ? 12 : 18, 'Hit a ' + (s.kind === 'barrier' ? 'crash barrier' : s.kind) + '.'); break; }
        }
      }
    }
    // traffic
    for (const c of cars) {
      c.z += c.speed * dt;
      if (c.z < 0 || c.z > trackLen) c.z = (c.z + trackLen) % trackLen;
      if (P.crash <= 0 && Math.abs(c.z - (P.z + PLAYER_Z * 0)) < (c.kind === 'car' ? 180 : 260) && Math.abs(c.x - P.x) < (c.kind === 'car' ? 0.32 : 0.4)) {
        crashPlayer(c.oncoming ? 30 : 18, c.oncoming ? 'Head-on with a ' + c.kind + '. Brave.' : 'Rear-ended a ' + c.kind + '.');
      }
    }
    // rivals
    for (const r of riders()) updateRider(r, dt);
    // place
    const ahead = rivals.filter(r => r.finished || r.z > P.z).length;
    race.place = ahead + 1;
    // finish
    if (!P.finished && P.z >= trackLen - SEG * 11) finishRace();
    if (S.damage >= 100 && mode === 'race') endRace('wrecked');
    engineHum(P.speed / b.top);
  }
  function riders() { return cop && cop.active ? rivals.concat([cop]) : rivals; }
  const RZ = z => z + PLAYER_Z; // everything is tracked at the rider's depth, drawn ahead of the camera
  function sideOfNearest() {
    let best = null, bd = 1e9;
    for (const r of riders()) { if (r.crash > 0) continue; const d = Math.abs(r.z - P.z) + Math.abs(r.x - P.x) * 600; if (d < bd) { bd = d; best = r; } }
    return best && Math.abs(best.z - P.z) < 600 ? (Math.sign(best.x - P.x) || 1) : (P.lean >= 0 ? 1 : -1);
  }
  function hurtRider(r, dmg, push) {
    r.hp -= dmg; r.x += push; r.hitT = 0.25;
    if (r.hp <= 0 || Math.abs(r.x) > 1.25) {
      r.crash = 3; r.hp = 0; sfx('crash');
      if (r.cop) say('You knocked down the patrol. Ride.');
      else if (r.weapon && !P.weapon) { P.weapon = r.weapon; r.weapon = null; say('Took ' + r.name + '’s stick. Hits harder now.'); }
      else say(r.name + ' is in the ditch.');
    }
  }
  function crashPlayer(dmg, why) {
    P.crash = 2.4; P.speed *= 0.2; S.damage = Math.min(100, S.damage + dmg); P.hp = Math.max(0, P.hp - 10); sfx('crash');
    say(why + ' Bike damage ' + Math.round(S.damage) + '%.');
    if (cop && cop.active && Math.abs(cop.z - P.z) < 900) endRace('busted');
  }
  function updateRider(r, dt) {
    r.sayT = Math.max(0, r.sayT - dt); r.hitT = Math.max(0, (r.hitT || 0) - dt);
    if (r.finished) { r.z += r.speed * dt; return; }
    if (r.crash > 0) {
      r.crash -= dt; r.speed = Math.max(0, r.speed - 9000 * dt); r.z += r.speed * dt;
      if (r.crash <= 0) { r.hp = 60; r.x = Math.max(-0.8, Math.min(0.8, r.x)); }
      return;
    }
    const seg = segAt(r.z);
    const dz = P.z - r.z;
    // pace: chase the player when behind, ease off a touch when far ahead
    let target = r.top * (0.9 + 0.1 * Math.sin(race.t * 0.3 + r.z * 0.0001));
    if (dz > 1500) target *= 1.08; else if (dz < -3000) target *= 0.88;
    if (r.cop) { if (!r.active) return; target = dz > 0 ? r.top * 1.05 : P.speed * 0.95; }
    target *= 1 - Math.abs(seg.curve) * 0.02;
    r.speed += (target - r.speed) * Math.min(1, dt * 0.8);
    r.z += r.speed * dt;
    // steering: hunt the player when close, otherwise hold a line and avoid traffic
    let want = r.lane;
    if (Math.abs(dz) < 900 && P.crash <= 0) want = P.x + (r.x < P.x ? -0.3 : 0.3);
    for (const c of cars) { if (c.z > r.z && c.z - r.z < 900 && Math.abs(c.x - r.x) < 0.4) want = c.x > 0 ? c.x - 0.6 : c.x + 0.6; }
    r.x += Math.max(-1, Math.min(1, (want - r.x) * 2)) * dt * 1.2;
    r.x = Math.max(-1, Math.min(1, r.x));
    // fighting
    r.cool -= dt;
    if (!r.attack && r.cool <= 0 && reach(r, P) && P.crash <= 0) { r.attack = { t: 0, side: Math.sign(P.x - r.x) || 1 }; }
    if (r.attack) {
      r.attack.t += dt;
      if (r.attack.t > 0.32 && !r.attack.done) {
        r.attack.done = true;
        if (reach(r, P) && P.crash <= 0) {
          const dmg = (r.weapon ? 15 : 9) + (r.cop ? 6 : 0);
          P.hp -= dmg; P.x += r.attack.side * 0.12; P.hitFlash = 0.25; sfx('punch');
          if (Math.random() < 0.5) { r.say = TAUNTS[Math.random() * TAUNTS.length | 0]; r.sayT = 1.4; }
          if (P.hp <= 0) {
            P.hp = 0; P.crash = 2.6; P.speed *= 0.3; S.damage = Math.min(100, S.damage + 8); sfx('crash');
            if (r.cop) return endRace('busted');
            say(r.name + ' knocked you off. Get back on.');
          }
        }
      }
      if (r.attack.t > 0.6) { r.attack = null; r.cool = (0.9 + Math.random() * 1.4) / r.skill; }
    }
    if (r.z >= trackLen - SEG * 11 && !r.cop) { r.finished = true; r.finishT = race.t; }
  }
  // the patrol shows up once you get rowdy
  setInterval(() => {
    if (mode === 'race' && cop && !cop.active && race.t > 25) { cop.active = true; cop.z = P.z - 2500; cop.speed = P.speed; say('Siren behind you. Don’t crash near the patrol.'); }
  }, 1000);

  function finishRace() {
    P.finished = true;
    endRace('finished');
  }
  function endRace(how) {
    if (mode !== 'race') return;
    mode = 'results';
    const place = race.place;
    let prize = how === 'finished' ? PRIZES[place - 1] : 0;
    let fine = how === 'busted' ? Math.min(S.money, 1500) : 0;
    const repairBill = how === 'wrecked' ? 2500 : 0;
    S.money = S.money + prize - fine - repairBill;
    if (how === 'wrecked') S.damage = 60;
    S.races++;
    if (how === 'finished' && place <= 3 && S.track + 1 >= S.unlocked && S.unlocked < TRACKS.length) { S.unlocked = S.track + 2; }
    if (how === 'finished' && place === 1) S.wins++;
    persist();
    results = { how, place, prize, fine, repairBill, time: race.t };
    if (prize) sfx('coin');
    showResults();
  }

  // ---------- garage (DOM) ----------
  const $ = s => document.querySelector(s);
  const ord = n => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');
  function showResults() {
    const r = results, el = $('#panel');
    const head = r.how === 'finished' ? (r.place === 1 ? 'First. Obviously.' : ord(r.place) + ' place.') : r.how === 'busted' ? 'Busted.' : 'Wrecked.';
    const note = r.how === 'finished' ? (r.place <= 3 ? 'the ghats remember' : 'the bike was the problem, surely') : r.how === 'busted' ? 'the patrol was not amused' : 'that’s going to cost you';
    el.innerHTML = `<p class="fp-hand">${note}</p><h2>${head}</h2>
      <div class="ledger">
        ${r.how === 'finished' ? `<p><span>Time</span><b>${FP.fmtTime(r.time)}</b></p><p><span>Prize</span><b>₹${r.prize.toLocaleString('en-IN')}</b></p>` : ''}
        ${r.fine ? `<p><span>Fine</span><b>−₹${r.fine.toLocaleString('en-IN')}</b></p>` : ''}
        ${r.repairBill ? `<p><span>Tow and repair</span><b>−₹${r.repairBill.toLocaleString('en-IN')}</b></p>` : ''}
        <p><span>Wallet</span><b>₹${S.money.toLocaleString('en-IN')}</b></p>
      </div>
      <div class="row"><button class="fp-btn fp-btn--ink" id="toGarage">To the garage</button>
      ${r.how === 'finished' && r.place <= 3 ? '<button class="fp-btn" id="share">Share</button>' : ''}</div>`;
    el.hidden = false;
    $('#toGarage').onclick = garage;
    const sh = $('#share'); if (sh) sh.onclick = () => FP.share(`Ghat Road · ${T.name}\n${ord(r.place)} place in ${FP.fmtTime(r.time)}\nFree Period · ${FP.URL}`);
  }
  function garage() {
    mode = 'garage';
    const el = $('#panel');
    const repairCost = Math.round(S.damage * 25);
    el.innerHTML = `<button class="fp-btn fp-btn--ink go" id="go">Ride ${TRACKS[S.track].name} →</button><p class="fp-hand">grease, chai and a calendar from 2009</p><h2>The garage</h2>
      <div class="ledger"><p><span>Wallet</span><b>₹${S.money.toLocaleString('en-IN')}</b></p>
      <p><span>Bike damage</span><b>${Math.round(S.damage)}%</b></p></div>
      <div class="row">${S.damage > 0 ? `<button class="fp-btn" id="repair" ${S.money < repairCost ? 'disabled' : ''}>Repair · ₹${repairCost.toLocaleString('en-IN')}</button>` : ''}</div>
      <h3>Bikes</h3><div class="bikes">${BIKES.map(b => {
        const own = S.owned.includes(b.id), cur = S.bike === b.id;
        return `<button class="bike ${cur ? 'cur' : ''}" data-bike="${b.id}" ${!own && S.money < b.price ? 'disabled' : ''}>
          <i style="background:${b.color}"></i><b>${b.name}</b><span>${b.note}</span>
          <em>${cur ? 'Riding' : own ? 'Ride this' : '₹' + b.price.toLocaleString('en-IN')}</em></button>`;
      }).join('')}</div>
      <h3>Next race</h3><div class="tracks">${TRACKS.map((t, i) => `<button class="track ${S.track === i ? 'cur' : ''}" data-track="${i}" ${i >= S.unlocked ? 'disabled' : ''}>
        <b>${t.name}</b><span>${i >= S.unlocked ? 'Finish top three on the last road to unlock.' : t.note}</span></button>`).join('')}</div>
`;
    el.hidden = false;
    const rp = $('#repair'); if (rp) rp.onclick = () => { S.money -= repairCost; S.damage = 0; persist(); garage(); };
    el.querySelectorAll('[data-bike]').forEach(b => b.onclick = () => {
      const bk = bikeOf(b.dataset.bike);
      if (!S.owned.includes(bk.id)) { if (S.money < bk.price) return; S.money -= bk.price; S.owned.push(bk.id); sfx('coin'); }
      S.bike = bk.id; persist(); garage();
    });
    el.querySelectorAll('[data-track]').forEach(b => b.onclick = () => { S.track = +b.dataset.track; persist(); garage(); });
    $('#go').onclick = () => {
      if (S.damage >= 100) { FP.toast('The bike won’t start. Repair it first.'); return; }
      el.hidden = true; newRace();
    };
  }
  $('#start').onclick = () => { $('#menu').hidden = true; try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} garage(); };

  // ---------- drawing ----------
  function project(p, camX, camY, camZ) {
    const cx = p.x - camX, cy = p.y - camY, cz = p.z - camZ;
    const scale = CAM_D / cz;
    return { x: Math.round(W / 2 + scale * cx * W / 2), y: Math.round(H / 2 - scale * cy * H / 2), w: Math.round(scale * ROAD * W / 2), scale };
  }
  function poly(x1, y1, x2, y2, x3, y3, x4, y4, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4); ctx.closePath(); ctx.fill(); }

  let skyOff = 0;
  function drawSky(curve) {
    const g = ctx.createLinearGradient(0, 0, 0, H / 2);
    g.addColorStop(0, T.sky[0]); g.addColorStop(1, T.sky[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    skyOff += curve * 0.002 * (P ? P.speed / P.bike.top : 0);
    if (T.night) { ctx.fillStyle = '#fff'; for (let i = 0; i < 60; i++) { const x = ((i * 97 + skyOff * 200) % W + W) % W, y = (i * 53) % (H / 2.4); ctx.globalAlpha = 0.3 + (i % 3) * 0.2; ctx.fillRect(x, y, 1.5, 1.5); } ctx.globalAlpha = 1; }
    if (T.id === 'coast') { ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(W * 0.7 - skyOff * 30, H * 0.36, 26, 0, 7); ctx.fill(); }
    const hills = (col, amp, base, freq, off) => {
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 8) ctx.lineTo(x, base - amp * (Math.sin((x + off) * freq) * 0.6 + Math.sin((x + off) * freq * 2.3) * 0.4));
      ctx.lineTo(W, H); ctx.fill();
    };
    hills(T.hill, 40, H * 0.48, 0.012, skyOff * 120);
    if (T.sea) { ctx.fillStyle = '#3d8fb0'; ctx.fillRect(0, H * 0.5 - 6, W, 40); }
    hills(T.hill2, 22, H * 0.52, 0.02, skyOff * 260);
    if (T.night) { for (let i = 0; i < 18; i++) { const x = ((i * 61 - skyOff * 260) % W + W) % W; ctx.fillStyle = i % 3 ? '#ffd36b' : '#ff9f6b'; ctx.fillRect(x, H * 0.47 + (i % 4) * 4, 2, 2); } }
  }
  function drawRoad() {
    const base = segAt(P.z), baseIdx = base.i;
    const pct = (P.z % SEG) / SEG;
    const playerSeg = segAt(P.z + PLAYER_Z);
    const pPct = ((P.z + PLAYER_Z) % SEG) / SEG;
    const playerY = playerSeg.p1.y + (playerSeg.p2.y - playerSeg.p1.y) * pPct;
    let maxy = H, x = 0, dx = -(base.curve * pct);
    drawSky(playerSeg.curve);
    const camY = playerY + CAM_H;
    const list = [];
    for (let n = 0; n < DRAW; n++) {
      const s = segs[(baseIdx + n) % segs.length];
      if (baseIdx + n >= segs.length) break;
      const camX = P.x * ROAD;
      const a = project({ x: -x, y: s.p1.y, z: s.p1.z }, camX, camY, P.z);
      const b = project({ x: -x - dx, y: s.p2.y, z: s.p2.z }, camX, camY, P.z);
      x += dx; dx += s.curve;
      s.clip = maxy; s.a = a; s.b = b;
      list.push(s);
      if (s.p1.z - P.z <= CAM_D || b.y >= maxy || b.y >= a.y) continue;
      const c = s.color, grass = T.grass[c], rumble = T.rumble[c];
      poly(0, b.y, W, b.y, W, a.y, 0, a.y, grass);
      const r1 = a.w / 6, r2 = b.w / 6;
      poly(a.x - a.w - r1, a.y, a.x - a.w, a.y, b.x - b.w, b.y, b.x - b.w - r2, b.y, rumble);
      poly(a.x + a.w + r1, a.y, a.x + a.w, a.y, b.x + b.w, b.y, b.x + b.w + r2, b.y, rumble);
      poly(a.x - a.w, a.y, a.x + a.w, a.y, b.x + b.w, b.y, b.x - b.w, b.y, T.night ? (c ? '#2a2a33' : '#26262e') : (c ? '#4a4a52' : '#46464e'));
      if (s.start || s.finish) { const sq = 8; for (let k = 0; k < sq; k++) poly(a.x - a.w + (2 * a.w / sq) * k, a.y, a.x - a.w + (2 * a.w / sq) * (k + 1), a.y, b.x - b.w + (2 * b.w / sq) * (k + 1), b.y, b.x - b.w + (2 * b.w / sq) * k, b.y, (k + s.i) % 2 ? '#fff' : '#111'); }
      else if (c) { const l1 = a.w / 40, l2 = b.w / 40; poly(a.x - l1, a.y, a.x + l1, a.y, b.x + l2, b.y, b.x - l2, b.y, '#e9e3d0'); }
      maxy = b.y;
    }
    return list;
  }

  // sprites, far to near
  function drawThings(list) {
    const camZ = P.z;
    // bucket cars and riders into segments
    const items = [];
    for (const c of cars) if (RZ(c.z) < trackLen) items.push({ z: RZ(c.z), x: c.x, kind: 'vehicle', ref: c });
    for (const r of riders()) if (RZ(r.z) < trackLen) items.push({ z: RZ(r.z), x: r.x, kind: 'rider', ref: r });
    const bySeg = new Map();
    for (const it of items) { const s = segAt(it.z); if (!bySeg.has(s.i)) bySeg.set(s.i, []); bySeg.get(s.i).push(it); }
    for (let n = list.length - 1; n > 0; n--) {
      const s = list[n]; if (!s.a || s.p1.z - camZ <= CAM_D) continue;
      for (const sp of s.sprites) drawProp(sp, s);
      const its = bySeg.get(s.i);
      if (its) for (const it of its) {
        const k = (it.z % SEG) / SEG;
        const sx = s.a.x + (s.b.x - s.a.x) * k + (s.a.w + (s.b.w - s.a.w) * k) * it.x;
        const sy = s.a.y + (s.b.y - s.a.y) * k;
        const sc = s.a.scale + (s.b.scale - s.a.scale) * k;
        if (sy > s.clip + 2) continue;
        if (it.kind === 'vehicle') drawVehicle(it.ref, sx, sy, sc, s.clip);
        else drawRider(it.ref, sx, sy, sc, false, s.clip);
      }
    }
  }
  function px(sc, worldW) { return sc * worldW * W / 2; }
  function drawProp(sp, s) {
    const a = s.a; const x = a.x + a.w * sp.off, y = a.y, sc = a.scale;
    if (y > s.clip + 2) return;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, s.clip); ctx.clip();
    const u = px(sc, 100); // one unit ≈ 100 world wide
    switch (sp.kind) {
      case 'tree': { const h = u * 9 * sp.size; ctx.fillStyle = '#4a3326'; ctx.fillRect(x - u * 0.5, y - h * 0.5, u, h * 0.5); ctx.fillStyle = T.night ? '#16261d' : '#2d5a3a'; ctx.beginPath(); ctx.arc(x, y - h * 0.62, h * 0.33, 0, 7); ctx.fill(); ctx.fillStyle = T.night ? '#1b2e22' : '#386b47'; ctx.beginPath(); ctx.arc(x - h * 0.12, y - h * 0.72, h * 0.22, 0, 7); ctx.fill(); break; }
      case 'palm': { const h = u * 10 * sp.size; ctx.strokeStyle = '#7a5a3a'; ctx.lineWidth = Math.max(1, u * 0.7); ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + h * 0.15, y - h * 0.5, x + h * 0.05, y - h); ctx.stroke(); ctx.strokeStyle = '#2f7a4a'; ctx.lineWidth = Math.max(1, u * 0.6); for (let k = 0; k < 6; k++) { const ang = k / 6 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(x + h * 0.05, y - h); ctx.quadraticCurveTo(x + h * 0.05 + Math.cos(ang) * h * 0.25, y - h - h * 0.12, x + h * 0.05 + Math.cos(ang) * h * 0.38, y - h + h * 0.12); ctx.stroke(); } break; }
      case 'rock': { ctx.fillStyle = '#6b6560'; ctx.beginPath(); ctx.ellipse(x, y - u * 1.2, u * 2.4, u * 1.4, 0, 0, 7); ctx.fill(); break; }
      case 'milestone': { // white stone with a yellow cap, as on any Indian highway
        const w = u * 1.6, h = u * 2.6; ctx.fillStyle = '#f2efe8'; ctx.fillRect(x - w / 2, y - h, w, h); ctx.fillStyle = '#e8c22a'; ctx.beginPath(); ctx.ellipse(x, y - h, w / 2, w / 2.2, 0, Math.PI, 0); ctx.fill();
        if (w > 10) { ctx.fillStyle = '#1c1b20'; ctx.font = `700 ${Math.max(6, w * 0.38)}px JetBrains Mono, monospace`; ctx.textAlign = 'center'; ctx.fillText(sp.km, x, y - h * 0.35); ctx.textAlign = 'left'; } break; }
      case 'sign': { const w = u * 7, h = u * 3.4; ctx.fillStyle = '#555'; ctx.fillRect(x - u * 0.3, y - h * 2, u * 0.6, h * 2); ctx.fillStyle = '#e8c22a'; ctx.fillRect(x - w / 2, y - h * 2.2, w, h); if (w > 30) { ctx.fillStyle = '#1c1b20'; ctx.textAlign = 'center'; ctx.font = `700 ${w * 0.13}px JetBrains Mono, monospace`; ctx.fillText(sp.text, x, y - h * 1.75); ctx.font = `${w * 0.1}px Kalam, cursive`; ctx.fillText(sp.sub, x, y - h * 1.38); ctx.textAlign = 'left'; } break; }
      case 'barrier': { const w = u * 6, h = u * 1.2; for (let k = 0; k < 6; k++) { ctx.fillStyle = k % 2 ? '#1c1b20' : '#e8d36a'; ctx.fillRect(x - w / 2 + k * w / 6, y - h * 1.6, w / 6, h); } ctx.fillStyle = '#888'; ctx.fillRect(x - w / 2, y - h * 0.6, u * 0.4, h * 0.6); ctx.fillRect(x + w / 2 - u * 0.4, y - h * 0.6, u * 0.4, h * 0.6); break; }
      case 'lamp': { const h = u * 10; ctx.fillStyle = '#555'; ctx.fillRect(x - u * 0.25, y - h, u * 0.5, h); ctx.fillStyle = '#ffd36b'; ctx.beginPath(); ctx.arc(x, y - h, u * 0.9, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,211,107,.12)'; ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x - u * 4, y); ctx.lineTo(x + u * 4, y); ctx.fill(); break; }
      case 'shack': case 'dhaba': { const w = u * 12, h = u * 6; ctx.fillStyle = sp.kind === 'dhaba' ? '#7a3a2a' : '#a8743f'; ctx.fillRect(x - w / 2, y - h, w, h); ctx.fillStyle = sp.kind === 'dhaba' ? '#cf3b32' : '#2f7a4a'; ctx.beginPath(); ctx.moveTo(x - w * 0.6, y - h); ctx.lineTo(x, y - h * 1.5); ctx.lineTo(x + w * 0.6, y - h); ctx.fill(); if (sp.kind === 'dhaba') { ctx.fillStyle = '#ffd36b'; ctx.fillRect(x - w * 0.3, y - h * 0.6, w * 0.15, h * 0.3); ctx.fillRect(x + w * 0.15, y - h * 0.6, w * 0.15, h * 0.3); } if (w > 50) { ctx.fillStyle = '#fff3c4'; ctx.textAlign = 'center'; ctx.font = `700 ${w * 0.075}px JetBrains Mono, monospace`; ctx.fillText(sp.text, x, y - h * 1.12); ctx.textAlign = 'left'; } break; }
    }
    ctx.restore();
  }
  function drawVehicle(c, x, y, sc, clip) {
    const u = px(sc, 100);
    const w = u * (c.kind === 'car' ? 6 : 8.4), h = u * (c.kind === 'car' ? 4.4 : 8.2);
    if (w < 2) return;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, clip); ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(x, y, w * 0.55, h * 0.06, 0, 0, 7); ctx.fill();
    ctx.fillStyle = c.color; ctx.fillRect(x - w / 2, y - h, w, h * 0.92);
    if (c.oncoming) { // the front: windscreen and headlights
      ctx.fillStyle = '#9fc4d8'; ctx.fillRect(x - w * 0.4, y - h * 0.92, w * 0.8, h * 0.32);
      ctx.fillStyle = '#fff6c8'; ctx.fillRect(x - w * 0.45, y - h * 0.32, w * 0.16, h * 0.1); ctx.fillRect(x + w * 0.29, y - h * 0.32, w * 0.16, h * 0.1);
      if (T.night) { ctx.fillStyle = 'rgba(255,246,200,.18)'; ctx.beginPath(); ctx.arc(x, y - h * 0.3, w * 0.9, 0, 7); ctx.fill(); }
    } else {
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x - w * 0.4, y - h * 0.85, w * 0.8, h * 0.28);
      ctx.fillStyle = '#ff4a3a'; ctx.fillRect(x - w * 0.45, y - h * 0.3, w * 0.12, h * 0.08); ctx.fillRect(x + w * 0.33, y - h * 0.3, w * 0.12, h * 0.08);
      if (c.kind === 'truck' && w > 30) { // the back of every Indian truck
        ctx.fillStyle = '#fff3c4'; ctx.textAlign = 'center'; ctx.font = `700 ${w * 0.11}px JetBrains Mono, monospace`; ctx.fillText('HORN', x, y - h * 0.62); ctx.fillText('PLEASE', x, y - h * 0.48); ctx.font = `${w * 0.09}px Kalam, cursive`; ctx.fillText('use dipper at night', x, y - h * 0.38); ctx.textAlign = 'left';
      }
    }
    ctx.fillStyle = '#111'; ctx.fillRect(x - w * 0.45, y - h * 0.08, w * 0.18, h * 0.08); ctx.fillRect(x + w * 0.27, y - h * 0.08, w * 0.18, h * 0.08);
    ctx.restore();
  }
  function drawRider(r, x, y, sc, isPlayer, clip) {
    const sz = isPlayer ? 2.4 : px(sc, 100) * 0.075;
    if (sz < 0.08) return;
    const u = sz;
    ctx.save();
    if (clip) { ctx.beginPath(); ctx.rect(0, 0, W, clip); ctx.clip(); }
    ctx.translate(x, y);
    const crashed = r.crash > 0;
    if (crashed) { ctx.rotate(Math.sin(r.crash * 9) * 1.2); ctx.globalAlpha = 0.85; }
    const lean = isPlayer ? r.lean : 0;
    ctx.rotate(lean * 0.4);
    ctx.scale(sz, sz);
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(0, 0, 14, 3, 0, 0, 7); ctx.fill();
    // rear wheel
    ctx.fillStyle = '#121212'; ctx.fillRect(-4, -14, 8, 14);
    // bike body
    const bikeColor = isPlayer ? r.bike.color : '#3a3a40';
    ctx.fillStyle = bikeColor; ctx.beginPath(); ctx.moveTo(-10, -12); ctx.lineTo(10, -12); ctx.lineTo(7, -22); ctx.lineTo(-7, -22); ctx.fill();
    ctx.fillStyle = '#ff4a3a'; ctx.fillRect(-3, -16, 6, 3);
    // rider
    const shirt = isPlayer ? '#f2efe8' : r.color;
    const atk = r.attack, side = atk ? atk.side : 0;
    const kick = atk && atk.kind === 'kick';
    const strike = atk && (atk.t > (atk.kind === 'punch' ? 0.1 : isPlayer ? 0.22 : 0.32));
    ctx.fillStyle = '#2b2b33'; // legs
    ctx.fillRect(-10, -26, 5, 12); ctx.fillRect(5, -26, 5, 12);
    if (kick && strike) { ctx.save(); ctx.translate(side * 7, -22); ctx.rotate(side * -1.2); ctx.fillRect(-2.5, 0, 5, 20); ctx.restore(); }
    ctx.fillStyle = shirt; ctx.beginPath(); ctx.moveTo(-9, -24); ctx.lineTo(9, -24); ctx.lineTo(7, -40); ctx.lineTo(-7, -40); ctx.fill();
    // arms
    ctx.strokeStyle = shirt; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (const a of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(a * 7, -37);
      if (atk && a === side && !kick) {
        if (strike) { ctx.lineTo(a * 24, -36); }
        else { ctx.lineTo(a * 9, -44); }
      } else ctx.lineTo(a * 10, -24);
      ctx.stroke();
      if (atk && a === side && !kick && strike && (isPlayer ? P.weapon : r.weapon)) { ctx.strokeStyle = '#8a5a2a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(a * 22, -36); ctx.lineTo(a * 40, -44); ctx.stroke(); ctx.strokeStyle = shirt; ctx.lineWidth = 4; }
    }
    // helmet
    ctx.fillStyle = r.cop ? '#f2efe8' : isPlayer ? '#1c1b20' : '#222'; ctx.beginPath(); ctx.arc(0, -46, 7, 0, 7); ctx.fill();
    if (r.cop) { ctx.fillStyle = Math.floor(race.t * 6) % 2 ? '#ff3b3b' : '#3b6bff'; ctx.fillRect(-3, -55, 6, 3); }
    else { ctx.fillStyle = isPlayer ? r.bike.color : r.color; ctx.fillRect(-7, -48, 14, 2.5); }
    if (r.hitT > 0 || (isPlayer && P.hitFlash > 0)) { ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(0, -40, 16, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
    ctx.restore();
    // name tag and taunt
    if (!isPlayer && u > 0.6) {
      ctx.textAlign = 'center';
      if (r.sayT > 0) { ctx.font = `${Math.min(16, 9 + u * 2)}px Kalam, cursive`; const tw = ctx.measureText(r.say).width + 10; ctx.fillStyle = '#fffdf6'; ctx.fillRect(x - tw / 2, y - u * 58 - 22, tw, 18); ctx.fillStyle = '#1c1b20'; ctx.fillText(r.say, x, y - u * 58 - 9); }
      else if (u > 0.9) { ctx.font = '600 9px JetBrains Mono, monospace'; ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillText(r.name, x, y - u * 58 - 6); }
      ctx.textAlign = 'left';
    }
  }
  function drawRain() {
    if (!T.rain) return;
    ctx.strokeStyle = 'rgba(220,235,245,.35)'; ctx.lineWidth = 1;
    const t = performance.now() / 1000, sp = P ? P.speed / P.bike.top : 0;
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const x = (i * 71 + t * 60) % W, y = (i * 137 + t * (500 + sp * 400)) % H;
      ctx.moveTo(x, y); ctx.lineTo(x - 3 - sp * 4, y + 10 + sp * 10);
    }
    ctx.stroke();
  }
  function bar(x, y, w, v, col, label) {
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(x, y, w, 7);
    ctx.fillStyle = col; ctx.fillRect(x, y, w * Math.max(0, Math.min(1, v)), 7);
    ctx.fillStyle = '#fff'; ctx.font = '600 9px JetBrains Mono, monospace'; ctx.fillText(label, x, y - 3);
  }
  function drawHUD() {
    ctx.fillStyle = '#fff'; ctx.font = 'italic 400 30px Fraunces, Georgia, serif';
    ctx.fillText(ord(race.place), 14, 36);
    ctx.font = '600 10px JetBrains Mono, monospace'; ctx.fillText('of 8', 14 + ctx.measureText(ord(race.place)).width * 3 + 4, 36);
    bar(14, 56, 110, P.hp / 100, P.hp < 30 ? '#ff6b5b' : '#7ee0a0', 'YOU');
    bar(14, 80, 110, 1 - S.damage / 100, S.damage > 70 ? '#ff6b5b' : '#e8d36a', 'BIKE');
    // nearest rival
    let near = null, nd = 1e9;
    for (const r of riders()) { const d = Math.abs(r.z - P.z); if (d < 700 && d < nd && r.crash <= 0) { nd = d; near = r; } }
    if (near) bar(W - 124, 56, 110, near.hp / (near.cop ? 140 : 100), near.cop ? '#6b9bff' : '#ff9f6b', near.name.toUpperCase());
    // speed
    ctx.textAlign = 'right'; ctx.font = '700 22px JetBrains Mono, monospace'; ctx.fillStyle = '#fff';
    ctx.fillText(Math.round(P.speed / 60) + '', W - 14, H - 32); ctx.font = '600 9px JetBrains Mono, monospace'; ctx.fillText('KM/H', W - 14, H - 20);
    ctx.fillText(FP.fmtTime(race.t), W - 14, 30); ctx.textAlign = 'left';
    // progress
    const prog = Math.min(1, P.z / (trackLen - SEG * 11));
    ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(W / 2 - 120, 12, 240, 4); ctx.fillStyle = '#fff'; ctx.fillRect(W / 2 - 120, 12, 240 * prog, 4);
    for (const r of rivals) { const rp = Math.min(1, r.z / (trackLen - SEG * 11)); ctx.fillStyle = r.color; ctx.fillRect(W / 2 - 120 + 240 * rp - 1, 9, 2, 10); }
    if (P.weapon) { ctx.fillStyle = '#e8d36a'; ctx.font = '600 9px JetBrains Mono, monospace'; ctx.fillText('STICK IN HAND', 14, 104); }
    if (msgT > 0) {
      ctx.globalAlpha = Math.min(1, msgT * 2); ctx.font = '15px Kalam, cursive'; ctx.textAlign = 'center';
      const w = ctx.measureText(msg).width + 24; ctx.fillStyle = 'rgba(15,15,20,.7)'; ctx.fillRect((W - w) / 2, 26, w, 26);
      ctx.fillStyle = '#fff3c4'; ctx.fillText(msg, W / 2, 44); ctx.textAlign = 'left'; ctx.globalAlpha = 1;
    }
    if (race.countdown > 0) {
      ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = 'italic 400 72px Fraunces, Georgia, serif';
      ctx.fillText(race.countdown > 2.2 ? '3' : race.countdown > 1.2 ? '2' : race.countdown > 0.2 ? '1' : 'Go', W / 2, H / 2); ctx.textAlign = 'left';
    }
    if (paused) { ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(0, 0, W, H); ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = 'italic 40px Fraunces, Georgia, serif'; ctx.fillText('Paused', W / 2, H / 2); ctx.textAlign = 'left'; }
  }
  function draw() {
    if (!T) { T = TRACKS[0]; buildTrack(T); }
    if (!P) P = { z: 0, x: 0, speed: 0, bike: BIKES[0], lean: 0, hp: 100 };
    const list = drawRoad();
    drawThings(list);
    // the player, always at the bottom middle
    const bounce = P.speed > 0 ? Math.sin(performance.now() / 60) * 0.6 * (P.speed / P.bike.top) : 0;
    if (mode === 'race' || mode === 'results') drawRider(P, W / 2 + (P.wobble > 0 ? Math.sin(performance.now() / 30) * 2 : 0), H - 12 + bounce, 1, true, 0);
    drawRain();
    if (T.night) { const g = ctx.createRadialGradient(W / 2, H, 40, W / 2, H * 0.7, W * 0.7); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.45)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    if (mode === 'race') drawHUD();
  }

  let last = performance.now(), acc = 0, attract = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!document.hidden) { acc += dt; while (acc >= 1 / 60) { update(1 / 60); acc -= 1 / 60; } }
    if (mode === 'title' || mode === 'garage') { attract += dt; if (P) { P.speed = 6000; P.z = (P.z + 6000 * dt) % (trackLen - 4000); } }
    for (const k of ['punch', 'kick', 'enter']) if (mode !== 'race') hit[k] = false;
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.__ghat = { get P() { return P; }, get rivals() { return rivals; }, get mode() { return mode; }, get race() { return race; }, newRace, S, end: endRace };
})();
