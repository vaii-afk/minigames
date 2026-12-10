/* Elbow Room: a bike race on roads that shouldn't exist, where the other riders fight dirty.
   Pseudo-3D road, eight riders, three worlds. Everything is drawn in code. */
(function () {
  const W = 640, H = 360;
  // ?attract runs a hands-free demo for previews elsewhere: no sound, no saving, the bike rides itself
  const ATTRACT = /[?&]attract\b/.test(location.search);
  if (ATTRACT) document.documentElement.classList.add('attract');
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

  // ---------- sound ----------
  let actx = null, muted = ATTRACT || FP.load('elbow:muted', false), engine = null;
  function sfx(type) {
    if (muted || !actx) return;
    try {
      const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
      const S = { punch: [180, 'square', .1, .08], kick: [100, 'square', .14, .12], crash: [70, 'sawtooth', .2, .5], horn: [520, 'triangle', .08, .4], coin: [880, 'triangle', .1, .3], boing: [220, 'sine', .14, .35], squawk: [1200, 'sawtooth', .05, .12], poof: [300, 'sine', .08, .3] }[type];
      if (!S) return;
      o.type = S[1]; o.frequency.setValueAtTime(S[0], t);
      if (type === 'crash') o.frequency.exponentialRampToValueAtTime(30, t + S[3]);
      if (type === 'boing') o.frequency.exponentialRampToValueAtTime(700, t + S[3]);
      if (type === 'coin') o.frequency.setValueAtTime(1320, t + 0.08);
      g.gain.setValueAtTime(S[2], t); g.gain.exponentialRampToValueAtTime(0.0001, t + S[3]);
      o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + S[3]);
    } catch (e) {}
  }
  function engineHum(pct) {
    if (!actx) return;
    if (!engine) { const o = actx.createOscillator(), g = actx.createGain(); o.type = 'sawtooth'; g.gain.value = 0; const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600; o.connect(f); f.connect(g); g.connect(actx.destination); o.start(); engine = { o, g }; }
    engine.o.frequency.setTargetAtTime(50 + pct * 120, actx.currentTime, 0.05);
    engine.g.gain.setTargetAtTime(mode === 'race' && !muted && !paused ? 0.03 : 0, actx.currentTime, 0.1);
  }

  // ---------- world ----------
  const SEG = 200, ROAD = 2000, CAM_H = 1000, DRAW = 220;
  const CAM_D = 1 / Math.tan(50 * Math.PI / 180);
  const PLAYER_Z = CAM_H * CAM_D;
  const INK = '#2a1f3d';

  const BIKES = [
    { id: 'puddle', name: 'Puddlejumper', price: 0, top: 9600, accel: 1.0, grip: 1.0, color: '#ff7a59', note: 'Secondhand. The previous owner left a sandwich in the seat.' },
    { id: 'comet', name: 'Comet', price: 6000, top: 11000, accel: 1.18, grip: 1.12, color: '#4fd1c5', note: 'Leaves a faint sparkle. Nobody knows why and the seller won’t say.' },
    { id: 'hoof', name: 'Thunderhoof', price: 15000, top: 12600, accel: 1.35, grip: 1.22, color: '#f6c445', note: 'Built from a retired storm. Still a little moody.' },
  ];
  const TRACKS = [
    { id: 'cloud', name: 'Cloud Nine', note: 'A road laid across the clouds at sunset. Whales cross without warning.',
      sky: ['#ff9a8b', '#ffc3a0', '#ffe4c4'], ground: ['#fff4ef', '#ffe8e1'], road: ['#c9a7b8', '#c19fb0'], line: '#fff', rumble: ['#ffffff', '#ff8fa3'], glow: false, traffic: 18, rivalSkill: 0,
      signs: [['WHALE CROSSING', 'they have right of way'], ['ROAD ENDS IN 3 KM', 'it always says that'], ['LOOK DOWN', 'at your own risk']] },
    { id: 'shroom', name: 'Mushroom Mile', note: 'A forest that glows after dark. The mushrooms on the road are springy.',
      sky: ['#1b1040', '#3b1f6b', '#6a3d8f'], ground: ['#1f3b3a', '#1b3534'], road: ['#2a2440', '#262038'], line: '#7cf3e4', rumble: ['#7cf3e4', '#ff7ad9'], glow: true, traffic: 24, rivalSkill: 0.06,
      signs: [['DON’T LICK THE MUSHROOMS', 'we have to say this'], ['IF A TREE TALKS', 'don’t answer'], ['FIREFLY ZONE', 'dim your lights']] },
    { id: 'moon', name: 'Moon Highway', note: 'Low gravity, old tire tracks and a view of everyone you left behind.',
      sky: ['#05060f', '#0e1430', '#1d2450'], ground: ['#b9b6c8', '#aeabbd'], road: ['#5d5a6e', '#58556a'], line: '#ffd36b', rumble: ['#ffd36b', '#5d5a6e'], glow: false, traffic: 26, rivalSkill: 0.12,
      signs: [['EARTH 384,400 KM', 'drive safe, call home'], ['SPEED CAMERA', 'broken since 1972'], ['ROADWORKS', 'since the dinosaurs']] },
  ];
  const CAST = [
    { kind: 'granny', name: 'Granny Morwen', color: '#8e5bd6', hp: 100, top: 0.98, dmg: 13, wind: 0.32,
      bio: 'Has ridden this road since before it was a road. Carries a handbag nobody has seen her open.',
      taunts: ['In my day we walked.', 'Mind your elbows, dear.', 'That’s for the parking spot.'] },
    { kind: 'knight', name: 'Sir Reginald', color: '#9aa5b1', hp: 170, top: 0.95, dmg: 12, wind: 0.5,
      bio: 'Full plate armor. Takes corners like a filing cabinet.',
      taunts: ['Yield!', 'Have at thee!', 'For honor and points!'] },
    { kind: 'goblin', name: 'Pip', color: '#5cbf62', hp: 70, top: 1.03, dmg: 7, wind: 0.25,
      bio: 'Food delivery goblin. Your order has been four minutes away for an hour.',
      taunts: ['Order up!', 'Rate me five stars.', 'Your fries are getting cold.'] },
    { kind: 'fairy', name: 'Luna', color: '#ff7ad9', hp: 75, top: 1.0, dmg: 8, wind: 0.28,
      bio: 'Fairy. Livestreams every race to eleven followers. Ten are her aunts.',
      taunts: ['Say hi to chat!', 'That’s going in the highlights.', 'Like and subscribe!'] },
    { kind: 'troll', name: 'Bramble', color: '#7d9a5a', hp: 140, top: 0.99, dmg: 11, wind: 0.4,
      bio: 'Troll. Not here to win. Here for the views.',
      taunts: ['Oh. Sorry. Was looking at a cloud.', 'Nice day for it.'] },
    { kind: 'ghost', name: 'Dot', color: '#e9f1ff', hp: 80, top: 1.01, dmg: 8, wind: 0.3,
      bio: 'Ghost. Rides straight through traffic and calls it skill.',
      taunts: ['Boo.', 'Couldn’t help it.', 'You look like you saw me.'] },
    { kind: 'pirate', name: 'Captain Gull', color: '#d9534f', hp: 90, top: 1.0, dmg: 9, wind: 0.3,
      bio: 'Pirate. The parrot does most of the fighting.',
      taunts: ['Squawk!', 'The parrot says hi.', 'Walk the plank! Ride the plank!'] },
  ];
  const PRIZES = [3000, 2000, 1400, 900, 500, 200, 0, 0];

  // ---------- save ----------
  const S = Object.assign({ money: 1000, bike: 'puddle', owned: ['puddle'], damage: 0, track: 0, unlocked: 1, wins: 0, races: 0 }, ATTRACT ? { bike: 'comet' } : FP.load('elbow:save', {}));
  const persist = () => { if (!ATTRACT) FP.save('elbow:save', S); };
  const bikeOf = id => BIKES.find(b => b.id === id) || BIKES[0];

  // ---------- track ----------
  let segs = [], trackLen = 0, T = TRACKS[0];
  const ease = (a, b, k) => a + (b - a) * ((-Math.cos(k * Math.PI) / 2) + 0.5);
  const lastY = () => segs.length ? segs[segs.length - 1].p2.y : 0;
  function addSeg(curve, y) { const n = segs.length; segs.push({ i: n, p1: { y: lastY(), z: n * SEG }, p2: { y, z: (n + 1) * SEG }, curve, sprites: [], hazards: [], color: Math.floor(n / 3) % 2 }); }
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
    const laps = t.id === 'cloud' ? 9 : 8;
    for (let k = 0; k < laps; k++) {
      const dir = R() < 0.5 ? -1 : 1;
      straight(50 + (R() * 60 | 0), (R() - 0.4) * (t.id === 'moon' ? 70 : 40));
      curve(70, dir * (2.5 + R() * 3), (R() - 0.5) * 50);
      straight(30, (R() - 0.5) * 30);
      curve(50, -dir * (1.5 + R() * 2.5), (R() - 0.5) * 30);
    }
    straight(90);
    trackLen = segs.length * SEG;
    let signI = 0;
    for (let n = 20; n < segs.length - 12; n++) {
      const s = segs[n], side = R() < 0.5 ? -1 : 1;
      if (n % 14 === 0) s.sprites.push({ kind: 'post', off: -1.3 }), s.sprites.push({ kind: 'post', off: 1.3 });
      if (n % 170 === 85) s.sprites.push({ kind: 'sign', off: side * 1.5, text: t.signs[signI % 3][0], sub: t.signs[signI++ % 3][1] });
      if (t.id === 'cloud') {
        if (R() < 0.22) s.sprites.push({ kind: 'puff', off: side * (1.6 + R() * 3), size: 0.7 + R() * 0.9 });
        if (R() < 0.012) s.sprites.push({ kind: 'balloon', off: side * (2 + R() * 2), size: 1 + R() * 0.5, hue: R() });
        if (n > 80 && R() < 0.012) s.hazards.push({ kind: 'sheep', x: (R() - 0.5) * 1.4 });
        if (n > 80 && R() < 0.01) s.hazards.push({ kind: 'hole', x: (R() - 0.5) * 1.2 });
      } else if (t.id === 'shroom') {
        if (R() < 0.2) s.sprites.push({ kind: 'mushroom', off: side * (1.6 + R() * 3), size: 0.7 + R() * 1.1, hue: R() });
        if (R() < 0.06) s.sprites.push({ kind: 'tree', off: side * (2.4 + R() * 3), size: 1 + R() * 0.6 });
        if (n > 80 && R() < 0.014) s.hazards.push({ kind: 'pad', x: (R() - 0.5) * 1.3 });
      } else {
        if (R() < 0.1) s.sprites.push({ kind: 'rock', off: side * (1.6 + R() * 3), size: 0.6 + R() });
        if (R() < 0.03) s.sprites.push({ kind: 'dish', off: side * (2 + R() * 2) });
        if (R() < 0.02) s.sprites.push({ kind: 'worker', off: side * 1.45 });
        if (n > 80 && R() < 0.016) s.hazards.push({ kind: 'crater', x: (R() - 0.5) * 1.3 });
      }
    }
    for (let n = segs.length - 12; n < segs.length - 9; n++) segs[n].finish = true;
    for (let n = 8; n < 11; n++) segs[n].start = true;
  }
  const segAt = z => segs[Math.max(0, Math.floor(z / SEG)) % segs.length];

  // ---------- race state ----------
  let mode = 'title', race = { t: 0 }, P = null, rivals = [], cars = [], troll = null, paused = false, results = null;
  let toast = '', toastT = 0, confetti = [], clock = 0;
  function say(t) { toast = t; toastT = 3.2; }

  function newRace() {
    T = TRACKS[S.track];
    buildTrack(T);
    const bike = bikeOf(S.bike);
    P = { z: 0, x: -0.3, speed: 0, hp: 100, bike, crash: 0, attack: null, wobble: 0, lean: 0, weapon: null, air: 0, time: 0, hitFlash: 0, slow: 0 };
    rivals = CAST.map((c, i) => {
      const skill = Math.min(1.15, 0.86 + i * 0.016 + T.rivalSkill + S.races * 0.004);
      return Object.assign({}, c, { z: 400 + (6 - i) * 180, x: i % 2 ? 0.45 : -0.45, lane: i % 2 ? 0.45 : -0.45, speed: 0, top: (8200 + skill * 1500) * c.top, skill,
        maxhp: c.hp, crash: 0, attack: null, cool: 2 + Math.random() * 2, finished: false, sayT: 0, say: '', hitT: 0, stopT: 0, fadeT: 0, parrotT: 3 + Math.random() * 3, parrot: null });
    });
    cars = [];
    const R = FP.rng('cars-' + T.id + S.races);
    for (let k = 0; k < T.traffic; k++) {
      const oncoming = R() < 0.4;
      cars.push({ z: 3000 + R() * (trackLen - 6000), x: oncoming ? 0.3 + R() * 0.45 : -(0.25 + R() * 0.5), speed: oncoming ? -(2500 + R() * 2500) : 2000 + R() * 2500, oncoming, hue: R(), kind: vehicleKind(oncoming, R) });
    }
    troll = { kind: 'tolltroll', name: 'The Toll Troll', color: '#6b8f4e', z: -2000, x: 0, speed: 0, top: 12000, hp: 160, maxhp: 160, crash: 0, attack: null, cool: 3, lane: 0, dmg: 14, wind: 0.4, taunts: ['Toll!', 'Five coins!', 'Exact change only!'], active: false, sayT: 0, say: '', hitT: 0 };
    race = { t: 0, countdown: ATTRACT ? 0.01 : 3.2, place: 8, trollWarned: false };
    if (ATTRACT) { P.speed = bike.top * 0.55; P.z = 300; }
    mode = 'race'; results = null; confetti = [];
    say(T.name + '. ' + T.note);
  }
  function vehicleKind(oncoming, R) {
    if (T.id === 'cloud') return oncoming ? 'carpet' : 'coach';
    if (T.id === 'shroom') return oncoming ? 'lantern' : 'snail';
    return oncoming ? 'shuttle' : 'rover';
  }

  // ---------- update ----------
  const reach = (a, b) => Math.abs(a.z - b.z) < 330 && Math.abs(a.x - b.x) < 0.55;
  const riders = () => troll && troll.active ? rivals.concat([troll]) : rivals;
  function update(dt) {
    clock += dt;
    if (pressed('mute')) { muted = !muted; FP.save('elbow:muted', muted); FP.toast(muted ? 'Sound off.' : 'Sound on.'); }
    for (const c of confetti) { c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 120 * dt; c.r += c.vr * dt; }
    confetti = confetti.filter(c => c.y < H + 20);
    if (mode !== 'race') return;
    if (pressed('pause')) paused = !paused;
    if (paused) return;
    toastT = Math.max(0, toastT - dt);
    if (race.countdown > 0) { race.countdown -= dt; if (race.countdown <= 0) sfx('horn'); return; }
    race.t += dt;
    if (ATTRACT) { if (race.t > 15) { S.track = (S.track + 1) % TRACKS.length; S.damage = 0; newRace(); return; } autopilot(); }
    const b = P.bike, seg = segAt(P.z + PLAYER_Z), sp = P.speed / b.top;
    // ---- you ----
    P.air = Math.max(0, P.air - dt); P.slow = Math.max(0, P.slow - dt);
    if (P.crash > 0) {
      P.crash -= dt; P.speed = Math.max(0, P.speed - 9000 * dt);
      if (P.crash <= 0) { P.hp = Math.max(P.hp, 55); P.x = Math.max(-0.8, Math.min(0.8, P.x)); }
    } else {
      if (keys.gas) P.speed += b.top * 0.42 * b.accel * dt * (1 - sp * 0.6);
      else if (keys.brake) P.speed -= b.top * 1.1 * dt;
      else P.speed -= b.top * 0.2 * dt;
      if (P.slow > 0) P.speed -= b.top * 0.9 * dt;
      const steer = (keys.left ? -1 : 0) + (keys.right ? 1 : 0);
      P.x += steer * dt * 2.2 * Math.min(1, sp * 1.4 + 0.2) * b.grip;
      if (!P.air) P.x -= dt * 2 * sp * seg.curve * 0.3 / b.grip;
      P.lean += (steer * 0.45 - P.lean) * Math.min(1, dt * 8);
      if (Math.abs(P.x) > 1.05 && P.speed > b.top * 0.35 && !P.air) { P.speed -= b.top * 1.2 * dt; P.wobble = 0.2; }
      if (!P.attack) {
        if (pressed('punch')) P.attack = { kind: 'punch', t: 0, side: sideOfNearest() };
        else if (pressed('kick')) P.attack = { kind: 'kick', t: 0, side: sideOfNearest() };
      }
      if (P.attack) {
        P.attack.t += dt;
        const wind = P.attack.kind === 'punch' ? 0.1 : 0.22;
        if (P.attack.t > wind && !P.attack.hit) {
          P.attack.hit = true; sfx(P.attack.kind);
          for (const r of riders()) {
            if (r.crash > 0 || r.finished) continue;
            if (reach(P, r) && Math.sign(r.x - P.x || P.attack.side) === P.attack.side) {
              if (r.kind === 'ghost' && r.fadeT > 0) { r.say = 'That tickles.'; r.sayT = 1.4; break; }
              hurtRider(r, (P.attack.kind === 'punch' ? 11 : 17) + (P.weapon ? 9 : 0), P.attack.side * (P.attack.kind === 'kick' ? 0.35 : 0.15));
              break;
            }
          }
        }
        if (P.attack.t > wind + 0.2) P.attack = null;
      }
    }
    P.speed = Math.max(0, Math.min(b.top * (Math.abs(P.x) > 1.05 && !P.air ? 0.5 : 1), P.speed));
    P.x = Math.max(-2.6, Math.min(2.6, P.x));
    P.wobble = Math.max(0, P.wobble - dt); P.hitFlash = Math.max(0, P.hitFlash - dt);
    P.z += P.speed * dt;
    // hazards on the road
    if (P.crash <= 0 && !P.air) {
      for (const h of seg.hazards) {
        if (h.used || Math.abs(P.x - h.x) > 0.22) continue;
        if (h.kind === 'sheep') { h.used = true; crashPlayer(10, 'You hit a sheep. It’s still asleep.'); }
        if (h.kind === 'hole') { h.used = true; P.slow = 0.8; sfx('poof'); say('You fell through a cloud for a bit.'); }
        if (h.kind === 'pad') { h.used = true; P.air = 1.1; sfx('boing'); say('Boing.'); }
        if (h.kind === 'crater') { h.used = true; P.slow = 0.5; P.air = 0.5; sfx('boing'); }
      }
      if (Math.abs(P.x) > 1) {
        for (const s of seg.sprites) {
          if (['post', 'sign', 'mushroom', 'tree', 'rock', 'dish', 'worker'].includes(s.kind) && Math.abs(P.x - s.off) < 0.22) {
            crashPlayer(s.kind === 'post' ? 12 : 18, s.kind === 'worker' ? 'You hit a road worker. He’s filing a complaint.' : s.kind === 'mushroom' ? 'You bonked a mushroom and it bonked back.' : 'Hit a ' + s.kind + '.');
            break;
          }
        }
      }
    }
    // traffic
    for (const c of cars) {
      c.z += c.speed * dt;
      if (c.z < 0 || c.z > trackLen) c.z = (c.z + trackLen) % trackLen;
      if (P.crash <= 0 && !P.air && Math.abs(c.z - P.z) < 220 && Math.abs(c.x - P.x) < 0.36) {
        crashPlayer(c.oncoming ? 28 : 16, CRASH_LINES[c.kind]);
      }
    }
    for (const r of riders()) updateRider(r, dt);
    if (!troll.active && race.t > 25) { troll.active = true; troll.z = P.z - 2500; troll.speed = P.speed; say('The Toll Troll is behind you. Don’t crash near him.'); }
    race.place = rivals.filter(r => r.finished || r.z > P.z).length + 1;
    if (P.z >= trackLen - SEG * 11) endRace('finished');
    if (S.damage >= 100) endRace('wrecked');
    engineHum(P.speed / b.top);
  }
  // demo driver: hold the gas, pick the clearest lane ahead, swing at anyone in reach
  let apLane = -0.3, apSwing = 0;
  function autopilot() {
    keys.gas = true; keys.brake = false;
    // keep the pack around: anyone left far behind rejoins up the road, so there's always someone to pass and punch
    for (const r of rivals) if (r.crash <= 0 && r.z < P.z - 900) { r.z = P.z + 1300 + Math.random() * 1500; r.x = r.lane = (Math.random() - 0.5) * 1.2; r.speed = r.top * 0.6; r.hp = Math.max(r.hp, r.maxhp * 0.6); }
    const lanes = [-0.65, -0.25, 0.15, 0.55], danger = lanes.map(() => 0);
    const near = (x, z, w) => { const dz = z - P.z; if (dz < 0 || dz > 2600) return; lanes.forEach((l, i) => { if (Math.abs(l - x) < w) danger[i] += 3000 - dz; }); };
    for (const c of cars) near(c.x, c.z, 0.42);
    for (let n = 0; n < 14; n++) { const sg = segAt(P.z + PLAYER_Z + n * SEG); for (const h of sg.hazards) if (!h.used && h.kind !== 'pad') near(h.x, P.z + n * SEG, 0.3); }
    let best = 0; lanes.forEach((l, i) => { const d = danger[i] + Math.abs(l - P.x) * 400; if (d < danger[best] + Math.abs(lanes[best] - P.x) * 400) best = i; });
    if (danger[lanes.indexOf(apLane)] === undefined || danger[lanes.indexOf(apLane)] > danger[best] + 200) apLane = lanes[best];
    const d = apLane - P.x; keys.left = d < -0.06; keys.right = d > 0.06;
    apSwing -= 1 / 60;
    if (apSwing <= 0 && !P.attack && riders().some(r => r.crash <= 0 && !r.finished && reach(P, r))) { hit[Math.random() < 0.6 ? 'punch' : 'kick'] = true; apSwing = 0.5; }
  }
  const CRASH_LINES = {
    coach: 'Rear-ended a pumpkin coach. Someone inside screamed about midnight.',
    carpet: 'Head-on with a flying carpet. It didn’t fly high enough.',
    snail: 'Hit a snail caravan. It will get there eventually. You won’t.',
    lantern: 'You hit a lantern wagon you could see glowing from a mile off.',
    rover: 'Bumped a moon rover. It sent a strongly worded message to Earth.',
    shuttle: 'Head-on with a shuttle. The shuttle is fine.',
  };
  function sideOfNearest() {
    let best = null, bd = 1e9;
    for (const r of riders()) { if (r.crash > 0) continue; const d = Math.abs(r.z - P.z) + Math.abs(r.x - P.x) * 600; if (d < bd) { bd = d; best = r; } }
    return best && Math.abs(best.z - P.z) < 600 ? (Math.sign(best.x - P.x) || 1) : (P.lean >= 0 ? 1 : -1);
  }
  function hurtRider(r, dmg, push) {
    r.hp -= dmg; r.x += push; r.hitT = 0.25;
    if (r.hp <= 0 || Math.abs(r.x) > 1.25) {
      r.crash = 3; r.hp = 0; sfx('crash');
      if (r === troll) say('You knocked down the Toll Troll. That’s not how tolls work.');
      else if (r.kind === 'granny' && !P.weapon) { P.weapon = 'handbag'; say('You took Granny Morwen’s handbag. It weighs more than you do.'); }
      else if (r.kind === 'knight') say('Sir Reginald is down. It will take him ten minutes to get up.');
      else if (r.kind === 'fairy') say('Luna is down. Her aunts are typing.');
      else if (r.kind === 'goblin') say('Pip is down. Somebody’s order is now much later.');
      else say(r.name + ' is off the road.');
    }
  }
  function crashPlayer(dmg, why) {
    P.crash = 2.4; P.speed *= 0.2; S.damage = Math.min(100, S.damage + dmg); P.hp = Math.max(0, P.hp - 10); sfx('crash');
    say(why);
    if (troll.active && Math.abs(troll.z - P.z) < 900) endRace('busted');
  }
  function updateRider(r, dt) {
    r.sayT = Math.max(0, r.sayT - dt); r.hitT = Math.max(0, r.hitT - dt);
    if (r.finished) { r.z += r.speed * dt; return; }
    if (r.crash > 0) {
      r.crash -= dt; r.speed = Math.max(0, r.speed - 9000 * dt); r.z += r.speed * dt;
      if (r.crash <= 0) { r.hp = Math.round(r.maxhp * 0.6); r.x = Math.max(-0.8, Math.min(0.8, r.x)); }
      return;
    }
    if (r === troll && !troll.active) return;
    const seg = segAt(r.z), dz = P.z - r.z;
    // Bramble stops for the view now and then
    if (r.kind === 'troll') {
      if (r.stopT > 0) { r.stopT -= dt; r.speed = Math.max(0, r.speed - 6000 * dt); r.z += r.speed * dt; return; }
      if (Math.random() < dt * 0.04 && Math.abs(dz) < 3000) { r.stopT = 4; r.say = 'Ooh, look at that.'; r.sayT = 2.5; }
    }
    if (r.kind === 'ghost') { r.fadeT = Math.max(0, r.fadeT - dt); if (r.fadeT <= 0 && Math.random() < dt * 0.2) r.fadeT = 1.6; }
    let target = r.top * (0.9 + 0.1 * Math.sin(race.t * 0.3 + r.z * 0.0001));
    if (dz > 1500) target *= 1.08; else if (dz < -3000) target *= 0.88;
    if (r === troll) target = dz > 0 ? r.top * 1.05 : P.speed * 0.95;
    target *= 1 - Math.abs(seg.curve) * 0.02;
    r.speed += (target - r.speed) * Math.min(1, dt * 0.8);
    r.z += r.speed * dt;
    let want = r.lane;
    if (Math.abs(dz) < 900 && P.crash <= 0) want = P.x + (r.x < P.x ? -0.3 : 0.3);
    if (r.kind !== 'ghost') for (const c of cars) { if (c.z > r.z && c.z - r.z < 900 && Math.abs(c.x - r.x) < 0.4) want = c.x > 0 ? c.x - 0.6 : c.x + 0.6; }
    r.x += Math.max(-1, Math.min(1, (want - r.x) * 2)) * dt * 1.2;
    r.x = Math.max(-1, Math.min(1, r.x));
    // the parrot hunts on its own
    if (r.kind === 'pirate') {
      r.parrotT -= dt;
      if (!r.parrot && r.parrotT <= 0 && Math.abs(dz) < 1500 && P.crash <= 0) { r.parrot = { t: 0 }; sfx('squawk'); }
      if (r.parrot) {
        r.parrot.t += dt;
        if (r.parrot.t > 1 && !r.parrot.done) { r.parrot.done = true; if (P.crash <= 0) { P.hp -= 6; P.hitFlash = 0.25; r.say = 'Squawk!'; r.sayT = 1.2; sfx('squawk'); checkKnockout(r); } }
        if (r.parrot.t > 1.8) { r.parrot = null; r.parrotT = 4 + Math.random() * 4; }
      }
    }
    r.cool -= dt;
    if (!r.attack && r.cool <= 0 && reach(r, P) && P.crash <= 0 && !(r.kind === 'troll' && Math.random() < 0.5)) r.attack = { t: 0, side: Math.sign(P.x - r.x) || 1 };
    if (r.attack) {
      r.attack.t += dt;
      if (r.attack.t > r.wind && !r.attack.done) {
        r.attack.done = true;
        if (reach(r, P) && P.crash <= 0 && !P.air) {
          P.hp -= r.dmg; P.x += r.attack.side * 0.12; P.hitFlash = 0.25; sfx('punch');
          if (Math.random() < 0.6) { r.say = r.taunts[Math.random() * r.taunts.length | 0]; r.sayT = 1.6; }
          checkKnockout(r);
        }
      }
      if (r.attack.t > r.wind + 0.3) { r.attack = null; r.cool = (0.9 + Math.random() * 1.4) / r.skill; }
    }
    if (r !== troll && r.z >= trackLen - SEG * 11) r.finished = true;
  }
  function checkKnockout(r) {
    if (P.hp > 0) return;
    P.hp = 0; P.crash = 2.6; P.speed *= 0.3; S.damage = Math.min(100, S.damage + 8); sfx('crash');
    if (r === troll) return endRace('busted');
    say(r.name + ' knocked you off. Get back on.');
  }

  function endRace(how) {
    if (mode !== 'race') return;
    if (ATTRACT) { S.damage = 0; S.track = (S.track + 1) % TRACKS.length; newRace(); return; }
    mode = 'results';
    const place = race.place;
    const prize = how === 'finished' ? PRIZES[place - 1] : 0;
    const fine = how === 'busted' ? Math.min(S.money, 1500) : 0;
    const tow = how === 'wrecked' ? 2500 : 0;
    S.money = Math.max(0, S.money + prize - fine - tow);
    if (how === 'wrecked') S.damage = 60;
    S.races++;
    if (how === 'finished' && place <= 3 && S.track + 1 >= S.unlocked && S.unlocked < TRACKS.length) S.unlocked = S.track + 2;
    if (how === 'finished' && place === 1) S.wins++;
    persist();
    results = { how, place, prize, fine, tow, time: race.t };
    if (prize) sfx('coin');
    if (how === 'finished' && place <= 3) for (let i = 0; i < 120; i++) confetti.push({ x: W / 2 + (Math.random() - 0.5) * 200, y: H * 0.4, vx: (Math.random() - 0.5) * 400, vy: -150 - Math.random() * 250, r: Math.random() * 6, vr: (Math.random() - 0.5) * 10, c: ['#ff7a59', '#4fd1c5', '#f6c445', '#ff7ad9', '#8e5bd6'][i % 5] });
    setTimeout(showResults, 900);
  }

  // ---------- panels ----------
  const $ = s => document.querySelector(s);
  const ord = n => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');
  const gold = n => n.toLocaleString('en-IN') + ' gold';
  function verdict(r) {
    if (r.how === 'busted') return ['Busted.', 'The Toll Troll took the fine and your snacks.'];
    if (r.how === 'wrecked') return ['Wrecked.', 'Pip is delivering your bike back in pieces. Four minutes away.'];
    if (r.place === 1) return ['First place.', 'Granny Morwen says she let you win.'];
    if (r.place <= 3) return [ord(r.place) + ' place.', 'Luna’s eleven viewers saw the whole thing.'];
    if (r.place <= 6) return [ord(r.place) + ' place.', 'Bramble finished behind you and had a lovely time.'];
    return [ord(r.place) + ' place.', 'Sir Reginald finished ahead of you, in a full suit of armor.'];
  }
  function showResults() {
    if (!results || mode !== 'results') return;
    const r = results, el = $('#panel'), [head, note] = verdict(r);
    el.innerHTML = `<div class="sheet"><p class="kicker">${T.name}</p><h2>${head}</h2><p class="verdict">${note}</p>
      <div class="ledger">
        ${r.how === 'finished' ? `<p><span>Time</span><b>${FP.fmtTime(r.time)}</b></p><p><span>Prize</span><b>${gold(r.prize)}</b></p>` : ''}
        ${r.fine ? `<p><span>Toll and fine</span><b>−${gold(r.fine)}</b></p>` : ''}
        ${r.tow ? `<p><span>Tow and repair</span><b>−${gold(r.tow)}</b></p>` : ''}
        <p><span>Purse</span><b>${gold(S.money)}</b></p>
      </div>
      <div class="row"><button class="btn btn--go" id="toGarage">To the garage</button>
      ${r.how === 'finished' && r.place <= 3 ? '<button class="btn" id="share">Share</button>' : ''}</div></div>`;
    el.hidden = false;
    $('#toGarage').onclick = garage;
    const sh = $('#share'); if (sh) sh.onclick = () => FP.share(`Elbow Room · ${T.name}\n${ord(r.place)} place in ${FP.fmtTime(r.time)}. ${note}\nFree Period · ${FP.URL}`);
  }
  function garage() {
    mode = 'garage';
    const el = $('#panel'), repairCost = Math.round(S.damage * 25);
    el.innerHTML = `<div class="sheet">
      <div class="top"><div><p class="kicker">Smells of oil and toast</p><h2>The garage</h2></div><button class="btn btn--go" id="go">Race ${TRACKS[S.track].name} →</button></div>
      <div class="ledger"><p><span>Purse</span><b>${gold(S.money)}</b></p><p><span>Bike damage</span><b>${Math.round(S.damage)}%</b></p></div>
      ${S.damage > 0 ? `<div class="row"><button class="btn" id="repair" ${S.money < repairCost ? 'disabled' : ''}>Repair for ${gold(repairCost)}</button></div>` : ''}
      <h3>Bikes</h3><div class="cards">${BIKES.map(b => {
        const own = S.owned.includes(b.id), cur = S.bike === b.id;
        return `<button class="card ${cur ? 'cur' : ''}" data-bike="${b.id}" ${!own && S.money < b.price ? 'disabled' : ''}>
          <i style="background:${b.color}"></i><b>${b.name}</b><span>${b.note}</span><em>${cur ? 'Riding' : own ? 'Ride this' : gold(b.price)}</em></button>`;
      }).join('')}</div>
      <h3>Roads</h3><div class="cards">${TRACKS.map((t, i) => `<button class="card road road--${t.id} ${S.track === i ? 'cur' : ''}" data-track="${i}" ${i >= S.unlocked ? 'disabled' : ''}>
        <b>${t.name}</b><span>${i >= S.unlocked ? 'Finish top three on the road before to open this one.' : t.note}</span></button>`).join('')}</div>
      <h3>The other seven</h3><div class="cast">${CAST.map(c => `<div><i style="background:${c.color}"></i><b>${c.name}</b><span>${c.bio}</span></div>`).join('')}</div>
    </div>`;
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

  // ---------- drawing helpers ----------
  function project(x, y, z, camX, camY, camZ) {
    const scale = CAM_D / (z - camZ);
    return { x: Math.round(W / 2 + scale * (x - camX) * W / 2), y: Math.round(H / 2 - scale * (y - camY) * H / 2), w: Math.round(scale * ROAD * W / 2), scale };
  }
  function poly(pts, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); ctx.fill(); }
  function blob(x, y, r, fill, line, lw) { ctx.beginPath(); ctx.arc(x, y, Math.max(0.1, r), 0, 7); ctx.fillStyle = fill; ctx.fill(); if (line) { ctx.lineWidth = lw; ctx.strokeStyle = line; ctx.stroke(); } }
  function rrect(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
  function hsl(h, s, l, a = 1) { return `hsla(${h},${s}%,${l}%,${a})`; }

  let skyOff = 0;
  function drawSky(curve) {
    const g = ctx.createLinearGradient(0, 0, 0, H * 0.55);
    g.addColorStop(0, T.sky[0]); g.addColorStop(0.6, T.sky[1]); g.addColorStop(1, T.sky[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    skyOff += curve * 0.002 * (P ? P.speed / P.bike.top : 0.5);
    const so = skyOff * 160;
    if (T.id === 'cloud') {
      const sun = ctx.createRadialGradient(W * 0.5 - so * 0.1, H * 0.5, 4, W * 0.5 - so * 0.1, H * 0.5, 120);
      sun.addColorStop(0, 'rgba(255,250,220,1)'); sun.addColorStop(0.25, 'rgba(255,230,170,.8)'); sun.addColorStop(1, 'rgba(255,200,150,0)');
      ctx.fillStyle = sun; ctx.fillRect(0, 0, W, H);
      // sky whales, crossing slowly
      for (let i = 0; i < 2; i++) {
        const wx = ((clock * (10 + i * 6) + i * 340 - so * 0.4) % (W + 300)) - 150, wy = 70 + i * 50, s = 1 - i * 0.35;
        ctx.save(); ctx.translate(wx, wy + Math.sin(clock * 0.8 + i) * 4); ctx.scale(s, s);
        ctx.fillStyle = 'rgba(160,140,200,.55)';
        ctx.beginPath(); ctx.ellipse(0, 0, 60, 20, 0, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-55, 0); ctx.quadraticCurveTo(-85, -18 + Math.sin(clock * 2) * 6, -95, -24); ctx.lineTo(-90, 6); ctx.quadraticCurveTo(-80, 10, -55, 6); ctx.fill();
        ctx.beginPath(); ctx.ellipse(10, 14, 16, 5, 0.4, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.ellipse(10, 8, 40, 7, 0, 0, Math.PI); ctx.fill();
        ctx.fillStyle = 'rgba(60,40,90,.6)'; ctx.beginPath(); ctx.arc(42, -4, 2, 0, 7); ctx.fill();
        ctx.restore();
      }
      // floating islands
      for (let i = 0; i < 3; i++) {
        const ix = ((i * 260 - so * 0.6) % (W + 200) + W + 200) % (W + 200) - 100, iy = 120 + (i % 2) * 26;
        ctx.fillStyle = '#c68ba6'; ctx.beginPath(); ctx.moveTo(ix - 34, iy); ctx.lineTo(ix + 34, iy); ctx.lineTo(ix + 6, iy + 34); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#9fd8a8'; ctx.beginPath(); ctx.ellipse(ix, iy, 36, 7, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff6ea'; ctx.fillRect(ix - 8, iy - 14, 14, 12); ctx.fillStyle = '#ff8fa3'; ctx.beginPath(); ctx.moveTo(ix - 11, iy - 13); ctx.lineTo(ix - 1, iy - 22); ctx.lineTo(ix + 9, iy - 13); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(ix + 20, iy + 2); ctx.lineTo(ix + 20, iy + 30 + Math.sin(clock * 3 + i) * 2); ctx.stroke();
      }
      cloudBank(H * 0.53, so * 0.9, '#ffe9e3', 26);
      cloudBank(H * 0.56, so * 1.4, '#fff6f2', 18);
    } else if (T.id === 'shroom') {
      blob(W * 0.74 - so * 0.08, 70, 34, '#fff3c9');
      ctx.fillStyle = 'rgba(255,243,201,.12)'; blob(W * 0.74 - so * 0.08, 70, 60, 'rgba(255,243,201,.10)');
      for (let i = 0; i < 50; i++) { ctx.globalAlpha = 0.3 + 0.5 * Math.abs(Math.sin(clock + i)); blob(((i * 97 - so * 0.3) % W + W) % W, (i * 41) % (H * 0.4), 0.9, '#fff'); }
      ctx.globalAlpha = 1;
      // giant mushrooms on the horizon
      for (let i = 0; i < 7; i++) {
        const mx = ((i * 120 - so * 0.5) % (W + 160) + W + 160) % (W + 160) - 80, h = 60 + (i % 3) * 24, by = H * 0.56;
        ctx.fillStyle = '#2e2058'; ctx.fillRect(mx - 6, by - h, 12, h);
        const hue = [300, 180, 260][i % 3];
        ctx.fillStyle = hsl(hue, 70, 45, 0.9); ctx.beginPath(); ctx.ellipse(mx, by - h, 40 + (i % 2) * 14, 18, 0, Math.PI, 0); ctx.fill();
        ctx.fillStyle = hsl(hue, 90, 70, 0.25); ctx.beginPath(); ctx.ellipse(mx, by - h, 56, 26, 0, 0, 7); ctx.fill();
      }
      ctx.fillStyle = '#1f3b3a'; ctx.fillRect(0, H * 0.555, W, 10);
      for (let i = 0; i < 26; i++) { ctx.globalAlpha = 0.5 + 0.5 * Math.sin(clock * 3 + i * 7); blob(((i * 53 + Math.sin(clock + i) * 20 - so) % W + W) % W, H * 0.3 + (i * 31) % 90 + Math.sin(clock * 2 + i) * 6, 1.6, '#e8ff7a'); }
      ctx.globalAlpha = 1;
    } else {
      for (let i = 0; i < 90; i++) { ctx.globalAlpha = 0.4 + 0.6 * ((i * 7) % 10) / 10; blob(((i * 73 - so * 0.2) % W + W) % W, (i * 37) % (H * 0.5), 0.8 + (i % 3) * 0.3, '#fff'); }
      ctx.globalAlpha = 1;
      // Earth, hanging there
      const ex = W * 0.28 - so * 0.06, ey = 80;
      blob(ex, ey, 30, '#3d7bd9'); ctx.fillStyle = '#5cbf62';
      ctx.beginPath(); ctx.ellipse(ex - 8, ey - 6, 10, 14, 0.5, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(ex + 12, ey + 10, 8, 6, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.ellipse(ex + 4, ey - 16, 14, 3, 0.2, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(5,6,15,.55)'; ctx.beginPath(); ctx.arc(ex + 10, ey, 30, -Math.PI / 2, Math.PI / 2); ctx.fill();
      ctx.fillStyle = '#8e8aa3'; ctx.beginPath(); ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 10) ctx.lineTo(x, H * 0.54 - 20 * Math.abs(Math.sin((x + so * 0.5) * 0.01)) - 8 * Math.sin((x + so) * 0.04));
      ctx.lineTo(W, H); ctx.fill();
    }
  }
  function cloudBank(y, off, col, r) {
    ctx.fillStyle = col;
    for (let x = -60; x < W + 60; x += r * 1.5) { const xx = ((x - off) % (W + 120) + W + 120) % (W + 120) - 60; blob(xx, y + Math.sin(xx * 0.05) * 4, r + Math.sin(x) * 4, col); }
    ctx.fillRect(0, y, W, H * 0.1);
  }

  function drawRoad() {
    const base = segAt(P.z), baseIdx = base.i, pct = (P.z % SEG) / SEG;
    const ps = segAt(P.z + PLAYER_Z), ppct = ((P.z + PLAYER_Z) % SEG) / SEG;
    const playerY = ps.p1.y + (ps.p2.y - ps.p1.y) * ppct + (P.air ? Math.sin(Math.PI * (1 - P.air / 1.1)) * 0 : 0);
    let maxy = H, x = 0, dx = -(base.curve * pct);
    drawSky(ps.curve);
    const camY = playerY + CAM_H, camX = P.x * ROAD, list = [];
    for (let n = 0; n < DRAW && baseIdx + n < segs.length; n++) {
      const s = segs[baseIdx + n];
      const a = project(-x, s.p1.y, s.p1.z, camX, camY, P.z), b = project(-x - dx, s.p2.y, s.p2.z, camX, camY, P.z);
      x += dx; dx += s.curve;
      s.clip = maxy; s.a = a; s.b = b; list.push(s);
      if (s.p1.z - P.z <= CAM_D || b.y >= maxy || b.y >= a.y) continue;
      const c = s.color;
      // fog toward the horizon
      const fog = Math.min(1, n / DRAW) * 0.75;
      poly([0, b.y, W, b.y, W, a.y, 0, a.y], T.ground[c]);
      const r1 = a.w / 7, r2 = b.w / 7;
      poly([a.x - a.w - r1, a.y, a.x - a.w, a.y, b.x - b.w, b.y, b.x - b.w - r2, b.y], T.rumble[c]);
      poly([a.x + a.w + r1, a.y, a.x + a.w, a.y, b.x + b.w, b.y, b.x + b.w + r2, b.y], T.rumble[c]);
      poly([a.x - a.w, a.y, a.x + a.w, a.y, b.x + b.w, b.y, b.x - b.w, b.y], T.road[c]);
      if (T.glow) { ctx.globalAlpha = 0.35; poly([a.x - a.w - r1 * 3, a.y, a.x - a.w, a.y, b.x - b.w, b.y, b.x - b.w - r2 * 3, b.y], T.rumble[0]); poly([a.x + a.w + r1 * 3, a.y, a.x + a.w, a.y, b.x + b.w, b.y, b.x + b.w + r2 * 3, b.y], T.rumble[1]); ctx.globalAlpha = 1; }
      if (s.start || s.finish) { const q = 8; for (let k = 0; k < q; k++) poly([a.x - a.w + 2 * a.w / q * k, a.y, a.x - a.w + 2 * a.w / q * (k + 1), a.y, b.x - b.w + 2 * b.w / q * (k + 1), b.y, b.x - b.w + 2 * b.w / q * k, b.y], (k + s.i) % 2 ? '#fff' : INK); }
      else if (c) { const l1 = a.w / 45, l2 = b.w / 45; poly([a.x - l1, a.y, a.x + l1, a.y, b.x + l2, b.y, b.x - l2, b.y], T.line); }
      if (fog > 0.05) { ctx.globalAlpha = fog * (T.id === 'cloud' ? 0.6 : 0.45); poly([0, b.y, W, b.y, W, a.y, 0, a.y], T.sky[2]); ctx.globalAlpha = 1; }
      maxy = b.y;
    }
    return list;
  }

  function drawThings(list) {
    const items = [];
    for (const c of cars) if (c.z + PLAYER_Z < trackLen) items.push({ z: c.z + PLAYER_Z, x: c.x, kind: 'v', ref: c });
    for (const r of riders()) if (r.z + PLAYER_Z < trackLen) items.push({ z: r.z + PLAYER_Z, x: r.x, kind: 'r', ref: r });
    const bySeg = new Map();
    for (const it of items) { const s = segAt(it.z); (bySeg.get(s.i) || bySeg.set(s.i, []).get(s.i)).push(it); }
    for (let n = list.length - 1; n > 0; n--) {
      const s = list[n]; if (!s.a || s.p1.z - P.z <= CAM_D) continue;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, s.clip); ctx.clip();
      for (const h of s.hazards) if (!h.used || h.kind !== 'sheep') drawHazard(h, s);
      for (const sp of s.sprites) drawProp(sp, s);
      const its = bySeg.get(s.i);
      if (its) for (const it of its.sort((a, b) => b.z - a.z)) {
        const k = (it.z % SEG) / SEG;
        const sx = s.a.x + (s.b.x - s.a.x) * k + (s.a.w + (s.b.w - s.a.w) * k) * it.x;
        const sy = s.a.y + (s.b.y - s.a.y) * k, sc = s.a.scale + (s.b.scale - s.a.scale) * k;
        if (it.kind === 'v') drawVehicle(it.ref, sx, sy, sc); else drawRider(it.ref, sx, sy, unit(sc) * 0.075, false);
      }
      ctx.restore();
    }
  }
  const unit = sc => sc * 100 * W / 2; // pixels per 100 world units

  function drawHazard(h, s) {
    const a = s.a, x = a.x + a.w * h.x, y = a.y, u = unit(a.scale);
    if (u < 1) return;
    if (h.kind === 'sheep') {
      ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.beginPath(); ctx.ellipse(x, y, u * 2.6, u * 0.5, 0, 0, 7); ctx.fill();
      for (let i = 0; i < 6; i++) blob(x - u * 1.6 + i * u * 0.65, y - u * 1.3 - (i % 2) * u * 0.4, u * 0.9, '#fff', INK, Math.max(0.5, u * 0.12));
      blob(x + u * 2.2, y - u * 1.1, u * 0.7, '#3b3346');
      ctx.fillStyle = INK; ctx.font = `${Math.max(6, u * 1.2)}px Kalam, cursive`; if (u > 4) ctx.fillText('z', x + u * 2.6, y - u * 2.6 - Math.sin(clock * 2) * u * 0.4);
    } else if (h.kind === 'hole') {
      ctx.fillStyle = 'rgba(255,180,160,.9)'; ctx.beginPath(); ctx.ellipse(x, y - u * 0.2, u * 3, u * 0.7, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(160,200,255,.9)'; ctx.beginPath(); ctx.ellipse(x, y - u * 0.2, u * 2.4, u * 0.45, 0, 0, 7); ctx.fill();
    } else if (h.kind === 'pad') {
      const bounce = Math.sin(clock * 6) * u * 0.15;
      ctx.fillStyle = '#f3e6ff'; ctx.fillRect(x - u * 0.5, y - u * 1.2, u, u * 1.2);
      ctx.fillStyle = '#ff5fc8'; ctx.beginPath(); ctx.ellipse(x, y - u * 1.2 + bounce, u * 2.6, u * 1.2, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#fff'; for (let i = -1; i <= 1; i++) blob(x + i * u * 1.2, y - u * 1.8 + bounce + Math.abs(i) * u * 0.3, u * 0.32, '#fff');
      ctx.fillStyle = 'rgba(255,95,200,.25)'; ctx.beginPath(); ctx.ellipse(x, y - u, u * 3.6, u * 1.6, 0, 0, 7); ctx.fill();
    } else if (h.kind === 'crater') {
      ctx.fillStyle = '#8f8ca1'; ctx.beginPath(); ctx.ellipse(x, y - u * 0.2, u * 3, u * 0.8, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#6f6c82'; ctx.beginPath(); ctx.ellipse(x, y - u * 0.1, u * 2.3, u * 0.5, 0, 0, 7); ctx.fill();
    }
  }
  function drawProp(sp, s) {
    const a = s.a, x = a.x + a.w * sp.off, y = a.y, u = unit(a.scale);
    if (u < 0.6) return;
    const lw = Math.max(0.6, u * 0.12);
    switch (sp.kind) {
      case 'post': {
        const h = u * 9;
        ctx.fillStyle = T.id === 'moon' ? '#9a97ad' : T.id === 'shroom' ? '#3a2c55' : '#fff'; ctx.fillRect(x - u * 0.25, y - h, u * 0.5, h);
        const col = T.id === 'shroom' ? '#7cf3e4' : T.id === 'moon' ? '#ffd36b' : '#ffb36b';
        if (T.glow || T.id === 'moon') { ctx.fillStyle = hsl(T.id === 'moon' ? 45 : 172, 90, 70, 0.18); blob(x, y - h, u * 3, ctx.fillStyle); }
        rrect(x - u * 0.9, y - h - u * 1.6, u * 1.8, u * 1.8, u * 0.4); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke();
        break;
      }
      case 'sign': {
        const w = u * 9, h = u * 3.6;
        ctx.fillStyle = '#6b5a7a'; ctx.fillRect(x - u * 0.3, y - h * 2, u * 0.6, h * 2);
        rrect(x - w / 2, y - h * 2.3, w, h, u * 0.6); ctx.fillStyle = T.id === 'shroom' ? '#2d1f55' : '#fff7e6'; ctx.fill(); ctx.lineWidth = lw * 1.5; ctx.strokeStyle = T.id === 'shroom' ? '#7cf3e4' : INK; ctx.stroke();
        if (w > 40) {
          ctx.textAlign = 'center'; ctx.fillStyle = T.id === 'shroom' ? '#e9fffb' : INK;
          ctx.font = `700 ${Math.min(w * 0.095, 24)}px JetBrains Mono, monospace`; ctx.fillText(sp.text, x, y - h * 1.78);
          ctx.font = `${Math.min(w * 0.09, 20)}px Kalam, cursive`; ctx.fillStyle = T.id === 'shroom' ? '#ff9fe6' : '#c2456b'; ctx.fillText(sp.sub, x, y - h * 1.38);
          ctx.textAlign = 'left';
        }
        break;
      }
      case 'puff': { const r = u * 3.2 * sp.size; for (let i = 0; i < 5; i++) blob(x + (i - 2) * r * 0.6, y - r * (0.5 + (i % 2) * 0.4), r * (0.7 + (i % 3) * 0.15), i % 2 ? '#fff' : '#fff1ec'); break; }
      case 'balloon': {
        const r = u * 3 * sp.size, by = y - u * 22 - Math.sin(clock + sp.off) * u;
        ctx.strokeStyle = INK; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x - r * 0.4, by + r * 0.9); ctx.lineTo(x - r * 0.3, by + r * 1.6); ctx.moveTo(x + r * 0.4, by + r * 0.9); ctx.lineTo(x + r * 0.3, by + r * 1.6); ctx.stroke();
        blob(x, by, r, hsl(sp.hue * 360, 80, 70), INK, lw);
        ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.beginPath(); ctx.ellipse(x - r * 0.35, by - r * 0.35, r * 0.25, r * 0.4, -0.5, 0, 7); ctx.fill();
        ctx.fillStyle = '#a5714a'; ctx.fillRect(x - r * 0.35, by + r * 1.6, r * 0.7, r * 0.5);
        break;
      }
      case 'mushroom': {
        const h = u * 7 * sp.size, r = u * 4.5 * sp.size, hue = [300, 180, 50][Math.floor(sp.hue * 3)];
        ctx.fillStyle = hsl(hue, 90, 65, 0.16); blob(x, y - h, r * 1.8, ctx.fillStyle);
        rrect(x - r * 0.25, y - h, r * 0.5, h, r * 0.2); ctx.fillStyle = '#efe6ff'; ctx.fill();
        ctx.beginPath(); ctx.ellipse(x, y - h, r, r * 0.6, 0, Math.PI, 0); ctx.closePath(); ctx.fillStyle = hsl(hue, 80, 55); ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke();
        for (let i = 0; i < 3; i++) blob(x + (i - 1) * r * 0.45, y - h - r * 0.3 - (i % 2) * r * 0.15, r * 0.12, '#fff');
        break;
      }
      case 'tree': {
        const h = u * 14 * sp.size;
        ctx.fillStyle = '#2b1f45'; ctx.fillRect(x - u * 0.7, y - h, u * 1.4, h);
        blob(x, y - h, u * 5 * sp.size, '#25484a'); blob(x - u * 2.4 * sp.size, y - h + u * 2, u * 3.4 * sp.size, '#2c5557');
        if (u > 3) { blob(x - u * 1.2, y - h + u * 4, u * 0.5, '#e8ff7a'); blob(x + u * 1.2, y - h + u * 4, u * 0.5, '#e8ff7a'); } // the tree is looking at you
        break;
      }
      case 'rock': { ctx.fillStyle = '#8e8aa3'; ctx.beginPath(); ctx.ellipse(x, y - u * sp.size, u * 2.6 * sp.size, u * 1.4 * sp.size, 0, Math.PI, 0); ctx.fill(); ctx.fillStyle = '#a9a6bc'; ctx.beginPath(); ctx.ellipse(x - u * 0.6, y - u * 1.6 * sp.size, u * 0.9 * sp.size, u * 0.4 * sp.size, 0, 0, 7); ctx.fill(); break; }
      case 'dish': {
        ctx.fillStyle = '#c9c6d8'; ctx.fillRect(x - u * 0.3, y - u * 6, u * 0.6, u * 6);
        ctx.beginPath(); ctx.ellipse(x, y - u * 7, u * 3.4, u * 2, -0.5, 0, 7); ctx.fillStyle = '#eceaf5'; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke();
        blob(x + u * 1.6, y - u * 8.4, u * 0.4, Math.floor(clock * 2) % 2 ? '#ff6b6b' : '#5d5a6e');
        break;
      }
      case 'worker': {
        const bob = Math.sin(clock * 4 + sp.off) * u * 0.2;
        rrect(x - u * 0.9, y - u * 4.4 + bob, u * 1.8, u * 2.6, u * 0.6); ctx.fillStyle = '#f2f2f7'; ctx.fill();
        blob(x, y - u * 5.2 + bob, u * 1.1, '#f2f2f7', INK, lw); blob(x, y - u * 5.2 + bob, u * 0.7, '#ffcc6b');
        ctx.fillStyle = '#e54b4b'; ctx.fillRect(x + u * 1.1, y - u * 6.5, u * 0.25, u * 4); blob(x + u * 1.2, y - u * 6.8, u * 0.9, '#e54b4b');
        if (u > 5) { ctx.fillStyle = '#fff'; ctx.font = `700 ${u * 0.6}px JetBrains Mono, monospace`; ctx.textAlign = 'center'; ctx.fillText('SLOW', x + u * 1.2, y - u * 6.6); ctx.textAlign = 'left'; }
        break;
      }
    }
  }
  function drawVehicle(c, x, y, sc) {
    const u = unit(sc); if (u < 0.5) return;
    const lw = Math.max(0.6, u * 0.12);
    ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.beginPath(); ctx.ellipse(x, y, u * 3.4, u * 0.5, 0, 0, 7); ctx.fill();
    ctx.lineWidth = lw; ctx.strokeStyle = INK;
    if (c.kind === 'coach') { // a pumpkin coach, rear view
      blob(x - u * 2.2, y - u * 1.1, u * 1.1, '#5a3d2b', INK, lw); blob(x + u * 2.2, y - u * 1.1, u * 1.1, '#5a3d2b', INK, lw);
      ctx.beginPath(); ctx.ellipse(x, y - u * 3.4, u * 3.4, u * 2.8, 0, 0, 7); ctx.fillStyle = '#ff9a3c'; ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(42,31,61,.35)'; for (const k of [-1.4, 0, 1.4]) { ctx.beginPath(); ctx.ellipse(x + k * u * 0.6, y - u * 3.4, u * 0.9, u * 2.7, 0, 0, 7); ctx.stroke(); }
      ctx.fillStyle = '#5cbf62'; ctx.fillRect(x - u * 0.3, y - u * 6.8, u * 0.6, u * 0.8);
      rrect(x - u * 1, y - u * 4.4, u * 2, u * 1.4, u * 0.5); ctx.fillStyle = '#ffe9a8'; ctx.fill();
    } else if (c.kind === 'carpet') { // oncoming flying carpet with a passenger
      const fy = y - u * 2.6 + Math.sin(clock * 3 + c.z) * u * 0.4;
      ctx.beginPath(); ctx.moveTo(x - u * 3.6, fy); ctx.quadraticCurveTo(x, fy - u * 0.8, x + u * 3.6, fy); ctx.lineTo(x + u * 3.6, fy + u * 0.8); ctx.quadraticCurveTo(x, fy, x - u * 3.6, fy + u * 0.8); ctx.closePath();
      ctx.fillStyle = hsl(c.hue * 360, 70, 50); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f6c445'; for (let i = -3; i <= 3; i++) ctx.fillRect(x + i * u - u * 0.15, fy + u * 0.5, u * 0.3, u * 0.6);
      rrect(x - u * 0.9, fy - u * 3, u * 1.8, u * 2.4, u * 0.6); ctx.fillStyle = '#4fd1c5'; ctx.fill(); ctx.stroke();
      blob(x, fy - u * 3.6, u * 0.9, '#ffd2b0', INK, lw);
    } else if (c.kind === 'snail') { // snail caravan
      ctx.beginPath(); ctx.ellipse(x, y - u * 0.6, u * 3.8, u * 0.8, 0, 0, 7); ctx.fillStyle = '#9be37c'; ctx.fill(); ctx.stroke();
      blob(x, y - u * 3.4, u * 2.8, '#d38b5d', INK, lw);
      ctx.strokeStyle = '#8a5235'; ctx.lineWidth = lw * 2; ctx.beginPath(); for (let t = 0; t < 12; t += 0.2) { const rr = u * 0.22 * t; ctx.lineTo(x + Math.cos(t) * rr, y - u * 3.4 + Math.sin(t) * rr); } ctx.stroke();
      blob(x, y - u * 3.4, u * 0.6, '#ffe58a');
    } else if (c.kind === 'lantern') { // oncoming lantern wagon
      rrect(x - u * 2.8, y - u * 5, u * 5.6, u * 4.2, u * 1.2); ctx.fillStyle = '#5b3a8a'; ctx.fill(); ctx.stroke();
      for (const k of [-1.6, 0, 1.6]) { ctx.fillStyle = 'rgba(255,214,107,.25)'; blob(x + k * u, y - u * 3.2, u * 1.6, ctx.fillStyle); blob(x + k * u, y - u * 3.2, u * 0.7, '#ffd66b'); }
      blob(x - u * 2, y - u * 0.7, u * 0.8, INK); blob(x + u * 2, y - u * 0.7, u * 0.8, INK);
    } else if (c.kind === 'rover') {
      rrect(x - u * 3, y - u * 3.4, u * 6, u * 2, u * 0.6); ctx.fillStyle = '#e8e6f2'; ctx.fill(); ctx.stroke();
      for (const k of [-2.2, 0, 2.2]) blob(x + k * u, y - u * 0.9, u * 0.9, '#3b3850', INK, lw);
      ctx.fillStyle = '#f6c445'; ctx.fillRect(x - u * 2.4, y - u * 3.2, u * 4.8, u * 0.5);
      ctx.strokeStyle = '#9a97ad'; ctx.beginPath(); ctx.moveTo(x + u * 2, y - u * 3.4); ctx.lineTo(x + u * 2.4, y - u * 6); ctx.stroke(); blob(x + u * 2.4, y - u * 6.2, u * 0.4, '#ff6b6b');
    } else { // shuttle, oncoming
      ctx.beginPath(); ctx.moveTo(x, y - u * 7); ctx.quadraticCurveTo(x + u * 3, y - u * 4, x + u * 2.4, y - u * 1); ctx.lineTo(x - u * 2.4, y - u * 1); ctx.quadraticCurveTo(x - u * 3, y - u * 4, x, y - u * 7); ctx.fillStyle = '#f2f2f7'; ctx.fill(); ctx.stroke();
      blob(x, y - u * 4, u * 1, '#7fc8ff', INK, lw);
      ctx.fillStyle = '#ff9a3c'; ctx.beginPath(); ctx.moveTo(x - u * 1.4, y - u); ctx.lineTo(x, y + u * (0.8 + Math.random() * 0.4)); ctx.lineTo(x + u * 1.4, y - u); ctx.fill();
    }
  }

  // a rider seen from behind, with a personality
  function drawRider(r, x, y, s, isPlayer) {
    const sz = isPlayer ? 2.5 : s;
    if (sz < 0.06) return;
    ctx.save(); ctx.translate(x, y);
    const crashed = r.crash > 0;
    if (crashed) ctx.rotate(Math.sin(r.crash * 9) * 1.1);
    if (r.kind === 'ghost' && r.fadeT > 0) ctx.globalAlpha = 0.35;
    if (isPlayer && P.air > 0) ctx.translate(0, -Math.sin(Math.PI * Math.min(1, (1.1 - P.air) / 1.1)) * 50);
    ctx.rotate((isPlayer ? r.lean : 0) * 0.4);
    ctx.scale(sz, sz);
    const lw = 1.6 / Math.max(0.6, sz) * 1.2 + 0.6;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(0, 0, 14, 3, 0, 0, 7); ctx.fill();
    const body = isPlayer ? r.bike.color : r.color;
    const atk = r.attack, side = atk ? atk.side : 0, kick = atk && atk.kind === 'kick';
    const strike = atk && atk.t > (isPlayer ? (atk.kind === 'punch' ? 0.1 : 0.22) : r.wind);
    // wheel and bike
    if (r.kind !== 'granny') {
      rrect(-4, -14, 8, 14, 3); ctx.fillStyle = '#1d1828'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(-11, -12); ctx.lineTo(11, -12); ctx.lineTo(8, -23); ctx.lineTo(-8, -23); ctx.closePath(); ctx.fillStyle = r.kind === 'troll' ? '#f6c445' : isPlayer ? body : '#4a3f63'; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke();
      blob(0, -16, 2.2, '#ff5a5a');
      if (P && P.speed > 3000 && isPlayer) { ctx.fillStyle = 'rgba(255,255,255,.5)'; for (let i = 0; i < 3; i++) blob(-6 + i * 6 + Math.sin(clock * 20 + i) * 2, 2 + (clock * 60 + i * 7) % 10, 2.5, 'rgba(255,255,255,.35)'); }
    } else { // a broom with a scooter seat
      ctx.strokeStyle = '#8a5a2a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(0, -8); ctx.stroke();
      ctx.fillStyle = '#e8c06a'; ctx.beginPath(); ctx.moveTo(-8, -10); ctx.lineTo(8, -10); ctx.lineTo(11, 0); ctx.lineTo(-11, 0); ctx.closePath(); ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke();
      ctx.fillStyle = 'rgba(255,240,200,.6)'; blob(Math.sin(clock * 30) * 3, 4, 3, ctx.fillStyle);
    }
    // legs
    ctx.fillStyle = r.kind === 'knight' ? '#c9d1da' : '#3a3150';
    rrect(-10, -27, 5, 12, 2); ctx.fill(); rrect(5, -27, 5, 12, 2); ctx.fill();
    if (kick && strike) { ctx.save(); ctx.translate(side * 7, -23); ctx.rotate(side * -1.2); rrect(-2.5, 0, 5, 20, 2); ctx.fill(); ctx.restore(); }
    // torso
    const shirt = isPlayer ? '#fff7ea' : r.kind === 'knight' ? '#c9d1da' : r.kind === 'ghost' ? '#f4f8ff' : body;
    if (r.kind === 'ghost') { ctx.beginPath(); ctx.moveTo(-11, -18); for (let i = 0; i <= 4; i++) ctx.lineTo(-11 + i * 5.5, -18 + (i % 2 ? 3 : 0) + Math.sin(clock * 8 + i) * 1.5); ctx.lineTo(9, -46); ctx.quadraticCurveTo(0, -60, -9, -46); ctx.closePath(); ctx.fillStyle = shirt; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke(); }
    else { const wide = r.kind === 'troll' ? 4 : 0; ctx.beginPath(); ctx.moveTo(-9 - wide, -25); ctx.lineTo(9 + wide, -25); ctx.lineTo(8 + wide, -41); ctx.quadraticCurveTo(0, -45, -8 - wide, -41); ctx.closePath(); ctx.fillStyle = shirt; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke(); }
    if (isPlayer) { ctx.fillStyle = body; ctx.fillRect(-8, -37, 16, 3); }
    // arms
    for (const a of [-1, 1]) {
      ctx.strokeStyle = INK; ctx.lineWidth = 5.6; ctx.beginPath(); ctx.moveTo(a * 8, -38);
      const ex = atk && a === side && !kick ? (strike ? a * 25 : a * 10) : a * 11, ey = atk && a === side && !kick ? (strike ? -37 : -46) : -25;
      ctx.lineTo(ex, ey); ctx.stroke();
      ctx.strokeStyle = r.kind === 'ghost' ? '#f4f8ff' : shirt; ctx.lineWidth = 3.8; ctx.beginPath(); ctx.moveTo(a * 8, -38); ctx.lineTo(ex, ey); ctx.stroke();
      if (atk && a === side && strike && !kick) {
        if (isPlayer ? P.weapon : r.kind === 'granny') { rrect(ex + a * 1 - 5, ey - 2, 10, 8, 2); ctx.fillStyle = '#8e3b9e'; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke(); }
        else if (r.kind === 'knight') { ctx.strokeStyle = '#e9eef5'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + a * 16, ey - 10); ctx.stroke(); }
        else blob(ex, ey, 2.8, '#ffd2b0', INK, lw * 0.8);
      }
    }
    // heads and hats
    const hy = -49;
    if (r.kind === 'granny') {
      blob(0, hy, 7, '#d9d4e6', INK, lw);
      ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(-12, hy - 3); ctx.lineTo(12, hy - 3); ctx.lineTo(3, hy - 24); ctx.quadraticCurveTo(0, hy - 26, -3, hy - 22); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8e5bd6'; ctx.fillRect(-6, hy - 7, 12, 2.5);
    } else if (r.kind === 'knight') {
      rrect(-7, hy - 9, 14, 16, 4); ctx.fillStyle = '#dfe5ec'; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke();
      ctx.fillStyle = '#e04f5f'; ctx.beginPath(); ctx.moveTo(0, hy - 9); ctx.quadraticCurveTo(8 + Math.sin(clock * 10) * 2, hy - 18, 14, hy - 8); ctx.quadraticCurveTo(6, hy - 12, 0, hy - 9); ctx.fill();
    } else if (r.kind === 'goblin') {
      blob(0, hy, 7, '#6fd477', INK, lw);
      ctx.fillStyle = '#6fd477'; for (const a of [-1, 1]) { ctx.beginPath(); ctx.moveTo(a * 6, hy - 2); ctx.lineTo(a * 15, hy - 7); ctx.lineTo(a * 6, hy + 2); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      rrect(-9, -46, 18, 14, 2); ctx.fillStyle = '#ff7a59'; ctx.fill(); ctx.stroke(); // the delivery box
      ctx.fillStyle = '#fff'; ctx.font = '700 5px JetBrains Mono, monospace'; ctx.textAlign = 'center'; ctx.fillText('HOT', 0, -37); ctx.textAlign = 'left';
    } else if (r.kind === 'fairy') {
      for (const a of [-1, 1]) { ctx.save(); ctx.translate(a * 6, -40); ctx.rotate(a * (0.6 + Math.sin(clock * 30) * 0.3)); ctx.beginPath(); ctx.ellipse(a * 8, -4, 10, 5, 0, 0, 7); ctx.fillStyle = 'rgba(200,240,255,.7)'; ctx.fill(); ctx.lineWidth = lw * 0.7; ctx.strokeStyle = INK; ctx.stroke(); ctx.restore(); }
      blob(0, hy, 7, '#ffd2b0', INK, lw); ctx.fillStyle = '#ff7ad9'; ctx.beginPath(); ctx.arc(0, hy - 1, 7.5, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#1d1828'; rrect(9, hy - 12, 6, 9, 1); ctx.fill(); blob(12, hy - 13, 1.2, Math.floor(clock * 3) % 2 ? '#ff4d4d' : '#1d1828'); // the phone, recording
    } else if (r.kind === 'troll') {
      blob(0, hy + 2, 9, '#8fb067', INK, lw); ctx.fillStyle = '#6b8a4a'; ctx.beginPath(); ctx.ellipse(-4, hy - 2, 3, 2, 0, 0, 7); ctx.fill();
    } else if (r.kind === 'ghost') {
      blob(-3, hy + 2, 1.5, INK); blob(3, hy + 2, 1.5, INK);
    } else if (r.kind === 'pirate') {
      blob(0, hy, 7, '#ffd2b0', INK, lw);
      ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(-12, hy - 2); ctx.quadraticCurveTo(0, hy - 18, 12, hy - 2); ctx.quadraticCurveTo(0, hy - 7, -12, hy - 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '6px JetBrains Mono, monospace'; ctx.textAlign = 'center'; ctx.fillText('☠', 0, hy - 7); ctx.textAlign = 'left';
      if (!r.parrot) { blob(9, -42, 3.5, '#3ec46d', INK, lw * 0.7); ctx.fillStyle = '#f6c445'; ctx.beginPath(); ctx.moveTo(12, -43); ctx.lineTo(15, -42); ctx.lineTo(12, -41); ctx.fill(); }
    } else if (r.kind === 'tolltroll') {
      blob(0, hy + 1, 9, '#7aa35a', INK, lw);
      rrect(-8, hy - 12, 16, 6, 2); ctx.fillStyle = '#2d4a8a'; ctx.fill(); ctx.stroke();
      blob(0, hy - 13, 2.2, Math.floor(clock * 6) % 2 ? '#ff3b3b' : '#3b6bff');
      for (const a of [-1, 1]) { ctx.fillStyle = '#f2efe8'; ctx.beginPath(); ctx.moveTo(a * 4, hy + 6); ctx.lineTo(a * 5, hy + 10); ctx.lineTo(a * 6, hy + 6); ctx.fill(); }
    } else { // you
      blob(0, hy, 7.5, '#2a1f3d', INK, lw);
      ctx.fillStyle = r.bike ? r.bike.color : '#ff7a59'; ctx.beginPath(); ctx.arc(0, hy, 7.5, Math.PI * 1.05, Math.PI * 1.95); ctx.lineTo(0, hy); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.ellipse(-3, hy - 4, 2, 1.2, -0.6, 0, 7); ctx.fill();
      ctx.strokeStyle = '#ff5fa2'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(4, -41); ctx.quadraticCurveTo(14, -42 + Math.sin(clock * 14) * 3, 22, -38 + Math.sin(clock * 11) * 4); ctx.stroke(); // scarf
    }
    if (r.hitT > 0 || (isPlayer && P.hitFlash > 0)) { ctx.globalAlpha = 0.5; blob(0, -36, 18, '#fff'); ctx.globalAlpha = 1; drawStar(18, -50, 5); }
    ctx.restore();
    // parrot in flight
    if (r.parrot) {
      const k = Math.min(1, r.parrot.t / 1), tx = W / 2, ty = H - 120;
      const px = x + (tx - x) * k, py = y - 60 * sz + (ty - y + 60 * sz) * k - Math.sin(k * Math.PI) * 40;
      ctx.save(); ctx.translate(px, py); blob(0, 0, 6, '#3ec46d', INK, 1.2); ctx.fillStyle = '#e04f5f';
      ctx.beginPath(); ctx.ellipse(-6, 0, 7, 3 + Math.sin(clock * 40) * 3, 0.4, 0, 7); ctx.fill(); ctx.fillStyle = '#f6c445'; ctx.beginPath(); ctx.moveTo(5, -1); ctx.lineTo(10, 1); ctx.lineTo(5, 3); ctx.fill(); ctx.restore();
    }
    // speech bubble or name
    if (!isPlayer && sz > 0.55) {
      ctx.textAlign = 'center';
      const top = y - 62 * sz;
      if (r.sayT > 0) {
        ctx.font = '600 13px Kalam, cursive'; const tw = ctx.measureText(r.say).width + 18;
        rrect(x - tw / 2, top - 30, tw, 24, 12); ctx.fillStyle = '#fffaf2'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = INK; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x - 4, top - 6.5); ctx.lineTo(x, top); ctx.lineTo(x + 5, top - 6.5); ctx.fillStyle = '#fffaf2'; ctx.fill();
        ctx.fillStyle = INK; ctx.fillText(r.say, x, top - 13);
      } else if (sz > 0.8) {
        ctx.font = '700 9px JetBrains Mono, monospace'; const tw = ctx.measureText(r.name).width + 10;
        rrect(x - tw / 2, top - 16, tw, 13, 6.5); ctx.fillStyle = 'rgba(42,31,61,.7)'; ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(r.name, x, top - 6.5);
      }
      ctx.textAlign = 'left';
    }
  }
  function drawStar(x, y, r) { ctx.fillStyle = '#ffe36b'; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.fill(); }

  // ---------- HUD ----------
  function pill(x, y, w, h) { rrect(x, y, w, h, h / 2); ctx.fillStyle = 'rgba(255,250,242,.88)'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = INK; ctx.stroke(); }
  function meter(x, y, w, v, col, label) {
    ctx.fillStyle = INK; ctx.font = '700 8px JetBrains Mono, monospace'; ctx.fillText(label, x, y - 3);
    rrect(x, y, w, 8, 4); ctx.fillStyle = 'rgba(42,31,61,.15)'; ctx.fill();
    rrect(x, y, Math.max(8, w * Math.max(0, Math.min(1, v))), 8, 4); ctx.fillStyle = col; ctx.fill();
  }
  function drawHUD() {
    rrect(10, 10, 132, 96, 16); ctx.fillStyle = 'rgba(255,250,242,.9)'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = INK; ctx.font = 'italic 400 30px Fraunces, Georgia, serif'; ctx.fillText(ord(race.place), 22, 44);
    const w = ctx.measureText(ord(race.place)).width; ctx.font = '700 9px JetBrains Mono, monospace'; ctx.fillText('of 8', 26 + w, 44);
    meter(22, 62, 108, P.hp / 100, P.hp < 30 ? '#ff5a6e' : '#3ccf91', 'YOU');
    meter(22, 86, 108, 1 - S.damage / 100, S.damage > 70 ? '#ff5a6e' : '#f6b73c', 'BIKE');
    let near = null, nd = 1e9;
    for (const r of riders()) { const d = Math.abs(r.z - P.z); if (d < 700 && d < nd && r.crash <= 0) { nd = d; near = r; } }
    if (near) { rrect(W - 152, 10, 142, 44, 14); ctx.fillStyle = 'rgba(255,250,242,.9)'; ctx.fill(); ctx.strokeStyle = INK; ctx.stroke(); meter(W - 140, 36, 118, near.hp / near.maxhp, near.color, near.name.toUpperCase()); }
    // dial
    const cx = W - 52, cy = H - 18, R = 40, k = P.speed / P.bike.top;
    ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI, 0); ctx.closePath(); ctx.fillStyle = 'rgba(255,250,242,.9)'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = INK; ctx.stroke();
    ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(42,31,61,.12)'; ctx.beginPath(); ctx.arc(cx, cy, R - 9, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    ctx.strokeStyle = k > 0.92 ? '#ff5a6e' : '#ff7a59'; ctx.beginPath(); ctx.arc(cx, cy, R - 9, Math.PI * 1.08, Math.PI * (1.08 + 0.84 * k)); ctx.stroke(); ctx.lineCap = 'butt';
    ctx.textAlign = 'center'; ctx.fillStyle = INK; ctx.font = '700 15px JetBrains Mono, monospace'; ctx.fillText(Math.round(P.speed / 60), cx, cy - 6); ctx.font = '700 7px JetBrains Mono, monospace'; ctx.fillText('KM/H', cx, cy + 2);
    // progress and clock
    const pw = 200, px0 = W / 2 - pw / 2 - 16, prog = Math.min(1, P.z / (trackLen - SEG * 11));
    rrect(px0 - 10, 10, pw + 56, 24, 12); ctx.fillStyle = 'rgba(255,250,242,.9)'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = INK; ctx.stroke();
    rrect(px0, 20, pw, 4, 2); ctx.fillStyle = 'rgba(42,31,61,.15)'; ctx.fill();
    for (const r of rivals) { const rp = Math.min(1, r.z / (trackLen - SEG * 11)); blob(px0 + pw * rp, 22, 3, r.color, INK, 1); }
    blob(px0 + pw * prog, 22, 4.5, P.bike.color, INK, 1.5);
    ctx.font = '700 8px JetBrains Mono, monospace'; ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.fillText(FP.fmtTime(race.t), px0 + pw + 16, 25);
    ctx.textAlign = 'left';
    if (P.weapon) { rrect(10, 112, 132, 20, 10); ctx.fillStyle = '#8e3b9e'; ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = '700 8px JetBrains Mono, monospace'; ctx.fillText('HOLDING A HANDBAG', 22, 125); }
    if (toastT > 0) {
      ctx.globalAlpha = Math.min(1, toastT * 2); ctx.font = '600 14px Kalam, cursive'; ctx.textAlign = 'center';
      const lines = [], words = toast.split(' '); let ln = '';
      for (const w of words) { const t = ln ? ln + ' ' + w : w; if (ctx.measureText(t).width > 300 && ln) { lines.push(ln); ln = w; } else ln = t; }
      lines.push(ln);
      const tw = Math.max(...lines.map(l => ctx.measureText(l).width)) + 30, th = lines.length * 18 + 12;
      rrect(W / 2 - tw / 2, 42, tw, th, 14); ctx.fillStyle = INK; ctx.fill(); ctx.fillStyle = '#fff4dc';
      lines.forEach((l, i) => ctx.fillText(l, W / 2, 60 + i * 18));
      ctx.textAlign = 'left'; ctx.globalAlpha = 1;
    }
    if (race.countdown > 0) {
      const n = race.countdown > 2.2 ? '3' : race.countdown > 1.2 ? '2' : race.countdown > 0.2 ? '1' : 'Go';
      const k2 = race.countdown % 1;
      ctx.save(); ctx.translate(W / 2, H / 2 - 10); ctx.scale(1 + k2 * 0.4, 1 + k2 * 0.4);
      ctx.textAlign = 'center'; ctx.font = 'italic 400 80px Fraunces, Georgia, serif'; ctx.lineWidth = 8; ctx.strokeStyle = INK; ctx.strokeText(n, 0, 0); ctx.fillStyle = '#fff4dc'; ctx.fillText(n, 0, 0); ctx.restore();
    }
    if (paused) { ctx.fillStyle = 'rgba(42,31,61,.55)'; ctx.fillRect(0, 0, W, H); ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = 'italic 40px Fraunces, Georgia, serif'; ctx.fillText('Paused', W / 2, H / 2); ctx.font = '12px JetBrains Mono, monospace'; ctx.fillText('P to carry on', W / 2, H / 2 + 24); ctx.textAlign = 'left'; }
  }

  function draw() {
    if (!segs.length) buildTrack(T);
    if (!P) P = { z: 0, x: 0, speed: 6000, bike: bikeOf(S.bike), lean: 0, hp: 100, air: 0 };
    const list = drawRoad();
    drawThings(list);
    if (mode === 'race' || mode === 'results') {
      const bounce = P.speed > 0 ? Math.sin(clock * 16) * 0.8 * (P.speed / P.bike.top) : 0;
      drawRider(P, W / 2 + (P.wobble > 0 ? Math.sin(clock * 60) * 2 : 0), H - 10 + bounce, 1, true);
    }
    if (T.id === 'cloud') { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,200,180,.12)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    for (const c of confetti) { ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.r); ctx.fillStyle = c.c; ctx.fillRect(-3, -1.5, 6, 3); ctx.restore(); }
    if (mode === 'race' && !ATTRACT) drawHUD();
  }

  let last = performance.now(), acc = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!document.hidden) { acc += dt; while (acc >= 1 / 60) { update(1 / 60); acc -= 1 / 60; } }
    if (mode === 'title' || mode === 'garage') { P.speed = 6000; P.z = (P.z + 6000 * dt) % (trackLen - 6000); }
    if (mode !== 'race') for (const k of ['punch', 'kick', 'enter']) hit[k] = false;
    draw();
    requestAnimationFrame(frame);
  }
  // the title screen previews whichever road you last chose
  T = TRACKS[S.track] || TRACKS[0]; buildTrack(T);
  P = { z: 0, x: 0, speed: 6000, bike: bikeOf(S.bike), lean: 0, hp: 100, air: 0, wobble: 0, hitFlash: 0 };
  if (ATTRACT) { S.track = 0; newRace(); }
  requestAnimationFrame(frame);
  window.__elbow = { get P() { return P; }, get rivals() { return rivals; }, get mode() { return mode; }, get race() { return race; }, newRace, S, end: endRace };
})();
