// MOTHLIGHT PIER — One Evening of Fishing.
// An original canvas fishing game: cast from a lantern-lit pier at dusk,
// read the shadows under the water, hook on the bite, win the tension
// duel, and fill the evening ledger before the moths take the light.
// No libraries, no assets, no network: every pixel is drawn in code and
// every sound is synthesised with WebAudio. Keyboard + mouse.
'use strict';

const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const W = 1280, H = 720;
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';
let seed = (parseInt(params.get('seed') || '7', 10) >>> 0) || 7;
function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
function rr(a, b) { return a + rnd() * (b - a); }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function mixc(c1, c2, t) {
  return [Math.round(lerp(c1[0], c2[0], t)), Math.round(lerp(c1[1], c2[1], t)), Math.round(lerp(c1[2], c2[2], t))];
}
function css(c, a) { return `rgba(${c[0]},${c[1]},${c[2]},${a === undefined ? 1 : a})`; }

// ---------------------------------------------------------------- species
// name, rarity tier (0 common .. 4 legendary), spawn weight, kg range,
// coins per kg, body colour, fin colour, pattern, fighting strength
const SPECIES = [
  { name: 'Pebble Minnow',   tier: 0, w: 30, kg: [0.05, 0.3],  price: 8,  body: [168, 178, 186], fin: [120, 134, 146], pat: 'spots',   fight: 0.25 },
  { name: 'Copper Dace',     tier: 0, w: 26, kg: [0.2, 0.8],   price: 10,  body: [196, 122, 74],  fin: [150, 84, 48],   pat: 'stripe',  fight: 0.35 },
  { name: 'Reed Perch',      tier: 0, w: 22, kg: [0.3, 1.1],   price: 12,  body: [116, 156, 96],  fin: [196, 84, 60],   pat: 'bars',    fight: 0.45 },
  { name: 'Moonbelly Carp',  tier: 1, w: 15, kg: [0.8, 2.6],   price: 14,  body: [214, 196, 160], fin: [176, 148, 104], pat: 'scales',  fight: 0.55 },
  { name: 'Ember Trout',     tier: 1, w: 12, kg: [0.5, 1.8],   price: 22,  body: [222, 128, 84],  fin: [250, 196, 110], pat: 'spots',   fight: 0.7 },
  { name: 'Velvet Catfish',  tier: 1, w: 10, kg: [1.2, 4.2],   price: 16,  body: [92, 84, 120],   fin: [64, 56, 92],    pat: 'plain',   fight: 0.8 },
  { name: 'Glass Eel',       tier: 2, w: 6,  kg: [0.4, 1.4],   price: 45,  body: [168, 226, 224], fin: [120, 196, 210], pat: 'glow',    fight: 0.75 },
  { name: 'Prism Pike',      tier: 2, w: 5,  kg: [1.5, 5.0],   price: 34,  body: [88, 178, 150],  fin: [240, 170, 80],  pat: 'bars',    fight: 1.05 },
  { name: 'Silt Sturgeon',   tier: 2, w: 4,  kg: [3.0, 9.0],   price: 30,  body: [128, 124, 112], fin: [92, 88, 78],    pat: 'ridge',   fight: 1.2 },
  { name: 'Starfall Salmon', tier: 3, w: 2.2, kg: [2.0, 6.5],  price: 65, body: [240, 150, 170], fin: [250, 220, 150], pat: 'stars',   fight: 1.3 },
  { name: 'Old Bell Turtle', tier: 3, w: 1.6, kg: [4.0, 11.0], price: 50,  body: [96, 140, 92],   fin: [70, 104, 66],   pat: 'shell',   fight: 1.1 },
  { name: 'The Mothfather',  tier: 4, w: 0.55, kg: [6.0, 14.0], price: 140, body: [246, 226, 170], fin: [255, 190, 90], pat: 'moth',    fight: 1.6 },
];
const TIER_NAMES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
const TIER_COLORS = ['#b8c4cc', '#8fd694', '#6fc3ff', '#c99aff', '#ffd166'];
const BAITS = [
  { name: 'Worm',      cost: 0, luck: 1.0, desc: 'free, honest' },
  { name: 'Shrimp',    cost: 3, luck: 1.7, desc: 'rarer fish notice' },
  { name: 'Glow Grub', cost: 8, luck: 3.0, desc: 'things in the deep look up' },
];
const RODS = [
  { name: 'Twig Rod',      cost: 0,   reel: 1.0,  grace: 1.0 },
  { name: 'Bamboo Rod',    cost: 60,  reel: 1.35, grace: 1.25 },
  { name: 'Lanternwood',   cost: 170, reel: 1.75, grace: 1.55 },
];

// ---------------------------------------------------------------- state
const G = {
  state: 'title',        // title | aim | charging | flying | waiting | bite | reeling | caught | dayend
  overlay: '',           // '' | ledger | help
  t: 0, dayT: 0, dayLen: 270,          // one evening, seconds
  coins: 20, baitIdx: 0, baitStock: [Infinity, 3, 1], rodIdx: 0,
  creel: [],             // {sp, kg, cm, value}
  caughtTotal: 0, soldTotal: 0, escaped: 0, snapped: 0,
  power: 0, powerDir: 1, aimX: 820,
  bobber: null,          // {x, y, vx, vy, landed}
  shadows: [],           // ambient fish silhouettes
  visitor: null,         // fish approaching the bobber
  biteT: 0, nibbleT: 0,
  hooked: null,          // {sp, kg, cm, value, dist, tension, stamina, surgeT, x, y, dir}
  lastCatch: null,
  msg: '', msgT: 0,
  particles: [], ripples: [], moths: [],
  mouse: { x: 820, y: 300, down: false },
  keys: {},
  muted: false, shake: 0, flash: 0,
  best: null,
};

function clockText() {
  const mins = 17 * 60 + 40 + (G.dayT / G.dayLen) * 240;
  const h = Math.floor(mins / 60), m = Math.floor(mins % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
function dusk() { return clamp(G.dayT / G.dayLen, 0, 1); }   // 0 sunset -> 1 night
function creelWorth() { return G.creel.reduce((s, f) => s + f.value, 0); }
function say(text, secs) { G.msg = text; G.msgT = secs || 2.6; }

// ---------------------------------------------------------------- audio
let AC = null;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(freq, dur, type, vol, slideTo, delay) {
  if (G.muted) return; const ac = audio(); if (!ac) return;
  const t0 = ac.currentTime + (delay || 0);
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(vol || 0.12, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + dur + 0.02);
}
function noiseBurst(dur, vol, freq) {
  if (G.muted) return; const ac = audio(); if (!ac) return;
  const n = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, n, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = ac.createBufferSource(); src.buffer = buf;
  const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq || 900;
  const g = ac.createGain(); g.gain.value = vol || 0.15;
  src.connect(f).connect(g).connect(ac.destination); src.start();
}
const SFX = {
  cast() { noiseBurst(0.35, 0.10, 1600); },
  splash() { noiseBurst(0.3, 0.18, 700); tone(320, 0.18, 'sine', 0.06, 140); },
  nibble() { tone(660, 0.07, 'sine', 0.05, 520); },
  bite() { tone(980, 0.12, 'square', 0.07, 1400); tone(1400, 0.16, 'square', 0.06, 1700, 0.09); },
  hook() { noiseBurst(0.2, 0.16, 1200); tone(220, 0.2, 'triangle', 0.12, 440); },
  reel() { tone(1500 + Math.random() * 500, 0.03, 'square', 0.018); },
  snap() { noiseBurst(0.12, 0.25, 3000); tone(900, 0.3, 'sawtooth', 0.08, 180); },
  coin() { tone(1320, 0.09, 'square', 0.06); tone(1760, 0.14, 'square', 0.06, null, 0.07); },
  caught(tier) {
    const base = [523, 587, 659, 784, 1046][tier] || 523;
    [0, 4, 7, 12].forEach((s, i) => tone(base * Math.pow(2, s / 12), 0.32, 'triangle', 0.13, null, i * 0.11));
    if (tier >= 3) [16, 19, 24].forEach((s, i) => tone(base * Math.pow(2, s / 12), 0.4, 'sine', 0.1, null, 0.45 + i * 0.12));
  },
};

// ---------------------------------------------------------------- fish factory
function pickSpecies(luck) {
  let total = 0;
  const weights = SPECIES.map(sp => {
    const w = sp.w * Math.pow(luck, sp.tier * 0.9) * (0.55 + dusk() * (sp.tier >= 2 ? 1.3 : 0.5));
    total += w; return w;
  });
  let roll = rnd() * total;
  for (let i = 0; i < SPECIES.length; i++) { roll -= weights[i]; if (roll <= 0) return SPECIES[i]; }
  return SPECIES[0];
}
function makeFish(sp) {
  const kg = rr(sp.kg[0], sp.kg[1]);
  const cm = Math.round(14 + Math.cbrt(kg) * rr(26, 34));
  const value = Math.max(1, Math.round(kg * sp.price * rr(0.9, 1.15)));
  return { sp, kg, cm, value };
}

// ambient shadows drifting under the surface
function spawnShadow() {
  const sp = pickSpecies(1);
  const dir = rnd() < 0.5 ? 1 : -1;
  G.shadows.push({
    sp, x: rr(420, 1220), y: rr(400, 640), dir,
    speed: rr(14, 42) * (1.4 - sp.fight * 0.3),
    size: 19 + Math.cbrt(rr(sp.kg[0], sp.kg[1])) * 21,
    phase: rr(0, 6.28),
  });
}
for (let i = 0; i < 9; i++) spawnShadow();
for (let i = 0; i < 14; i++) G.moths.push({ x: rr(60, 380), y: rr(240, 420), ph: rr(0, 6.28), r: rr(14, 60) });

// ---------------------------------------------------------------- input
function fitCanvas() {
  const s = Math.min(innerWidth / W, innerHeight / H);
  cv.style.width = Math.floor(W * s) + 'px';
  cv.style.height = Math.floor(H * s) + 'px';
}
addEventListener('resize', fitCanvas); fitCanvas();
function toGame(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
cv.addEventListener('mousemove', e => { const p = toGame(e); G.mouse.x = p.x; G.mouse.y = p.y; });
cv.addEventListener('mousedown', e => { const p = toGame(e); G.mouse.x = p.x; G.mouse.y = p.y; G.mouse.down = true; press(p); });
addEventListener('mouseup', () => { if (G.mouse.down) { G.mouse.down = false; release(); } });
addEventListener('keydown', e => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  G.keys[k] = true;
  if ([' ', 'tab', 'arrowup', 'arrowdown'].includes(k)) e.preventDefault();
  if (k === 'm') { G.muted = !G.muted; say(G.muted ? 'Sound off' : 'Sound on', 1.2); return; }
  if (k === 'h') { G.overlay = G.overlay === 'help' ? '' : 'help'; return; }
  if (k === 'l' || k === 'tab') {
    if (G.state !== 'title' && G.state !== 'dayend') G.overlay = G.overlay === 'ledger' ? '' : 'ledger';
    return;
  }
  if (k === 'escape') { G.overlay = ''; return; }
  if (G.overlay === 'ledger') { ledgerKey(k); return; }
  if (G.overlay) return;
  if (k === ' ' || k === 'enter') press(G.mouse, true);
  if (k >= '1' && k <= '3') selectBait(parseInt(k, 10) - 1);
  if (k === 'r' && (G.state === 'dayend' || G.state === 'title')) startEvening();
});
addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  G.keys[k] = false;
  if (k === ' ') release();
});

function selectBait(i) {
  if (G.baitStock[i] <= 0) { say(`No ${BAITS[i].name} left — buy more in the ledger (L)`, 2.2); return; }
  G.baitIdx = i; say(`Bait: ${BAITS[i].name} — ${BAITS[i].desc}`, 1.6);
  tone(880, 0.06, 'sine', 0.05);
}
function ledgerKey(k) {
  if (k === 's') sellAll();
  if (k === '2') buyBait(1);
  if (k === '3') buyBait(2);
  if (k === 'u') buyRod();
  if (k >= '1' && k <= '3' && k !== '2' && k !== '3') selectBait(0);
}
function sellAll() {
  if (!G.creel.length) { say('Creel is empty — nothing to sell', 1.8); return; }
  const sum = creelWorth();
  G.coins += sum; G.soldTotal += sum; G.creel = [];
  SFX.coin(); say(`Sold the creel for ${sum} coins`, 2.4);
}
function buyBait(i) {
  const b = BAITS[i];
  if (G.coins < b.cost) { say(`Need ${b.cost} coins for ${b.name}`, 1.8); return; }
  G.coins -= b.cost; G.baitStock[i] += 1; SFX.coin();
  say(`Bought 1 ${b.name} (stock ${G.baitStock[i]})`, 1.8);
}
function buyRod() {
  const next = RODS[G.rodIdx + 1];
  if (!next) { say('You already hold the finest rod on the pier', 2); return; }
  if (G.coins < next.cost) { say(`${next.name} costs ${next.cost} coins`, 2); return; }
  G.coins -= next.cost; G.rodIdx += 1; SFX.coin();
  say(`New rod: ${next.name}! Reels faster, forgives tension`, 2.6);
}

// buttons (drawn + clickable), rebuilt each frame
let buttons = [];
function button(x, y, w, h, label, fn, accent) {
  buttons.push({ x, y, w, h, label, fn, accent });
}
function clickButton(p) {
  for (const b of buttons) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { b.fn(); return true; }
  }
  return false;
}

function press(p, fromKey) {
  audio();
  if (!fromKey && clickButton(p)) return;
  if (G.overlay) return;
  if (G.state === 'title') { startEvening(); return; }
  if (G.state === 'dayend') { startEvening(); return; }
  if (G.state === 'caught') { G.state = 'aim'; return; }
  if (G.state === 'aim') { G.state = 'charging'; G.power = 0; G.powerDir = 1; return; }
  if (G.state === 'waiting') {
    // struck too soon: the visitor bolts
    if (G.visitor) { say('Too soon! It felt the tug and vanished…', 2.2); scareVisitor(); }
    else say('Nothing is nibbling yet — watch the bobber', 1.6);
    return;
  }
  if (G.state === 'bite') { hookFish(); return; }
}
function release() {
  if (G.overlay) return;
  if (G.state === 'charging') castLine();
}
function startEvening() {
  G.state = 'aim'; G.overlay = ''; G.dayT = 0;
  G.coins = 20; G.baitIdx = 0; G.baitStock = [Infinity, 3, 1]; G.rodIdx = 0;
  G.creel = []; G.caughtTotal = 0; G.soldTotal = 0; G.escaped = 0; G.snapped = 0;
  G.bobber = null; G.visitor = null; G.hooked = null; G.best = null;
  say('The lanterns are lit. Hold mouse / Space to cast!', 3.2);
}

// ---------------------------------------------------------------- fishing flow
const ROD_TIP = { x: 392, y: 300 };
function castLine() {
  const power = G.power;
  const targetX = clamp(440 + power * 7.4 + (G.aimX - 820) * 0.25, 430, 1210);
  G.bobber = { x: ROD_TIP.x, y: ROD_TIP.y, tx: targetX, ty: 344, t: 0, dur: 0.55 + power / 160, landed: false, sx: ROD_TIP.x, sy: ROD_TIP.y };
  G.state = 'flying';
  SFX.cast();
  if (G.baitStock[G.baitIdx] !== Infinity) G.baitStock[G.baitIdx] -= 1;
}
function landBobber() {
  const b = G.bobber;
  b.landed = true; b.x = b.tx; b.y = b.ty;
  splash(b.x, b.y, 26); ripple(b.x, b.y);
  SFX.splash();
  G.state = 'waiting';
  G.nibbleT = rr(1.2, 3.2);
  G.visitor = null;
}
function summonVisitor() {
  const sp = pickSpecies(BAITS[G.baitIdx].luck);
  const fromLeft = rnd() < 0.5;
  G.visitor = {
    sp, fish: makeFish(sp),
    x: G.bobber.x + (fromLeft ? -rr(220, 340) : rr(220, 340)),
    y: rr(430, 560), dir: fromLeft ? 1 : -1,
    phase: rr(0, 6.28), stage: 'approach', t: 0,
    size: 30 + Math.cbrt(rr(sp.kg[0], sp.kg[1])) * 34,
  };
}
function scareVisitor() {
  if (!G.visitor) return;
  G.visitor.stage = 'flee'; G.visitor.t = 0;
  splash(G.bobber.x, G.bobber.y, 12);
  setTimeoutSafe(() => { if (G.state === 'waiting') { G.visitor = null; G.nibbleT = rr(1.5, 3.5); } }, 900);
}
let timers = [];
function setTimeoutSafe(fn, ms) { timers.push({ at: performance.now() + ms, fn }); }
function hookFish() {
  const v = G.visitor;
  if (!v) return;
  const f = v.fish;
  G.hooked = {
    sp: f.sp, kg: f.kg, cm: f.cm, value: f.value,
    dist: clamp((G.bobber.x - 360) / 8.5, 18, 100),   // metres of line out
    tension: 34, stamina: 55 + f.sp.fight * 55, maxStamina: 55 + f.sp.fight * 55,
    x: G.bobber.x, y: v.y, dir: v.dir, phase: v.phase,
    surgeT: rr(1.2, 2.4), surging: 0, size: v.size, reelClick: 0,
  };
  G.visitor = null; G.bobber = null;
  G.state = 'reeling';
  G.shake = 5; G.flash = 0.25;
  splash(G.hooked.x, 344, 34); ripple(G.hooked.x, 344);
  SFX.hook();
  say('Hooked! Hold to reel — ease off when tension screams red', 2.8);
}
function landFish() {
  const h = G.hooked;
  const f = { sp: h.sp, kg: h.kg, cm: h.cm, value: h.value };
  G.creel.push(f); G.caughtTotal += 1; G.lastCatch = f;
  if (!G.best || f.value > G.best.value) G.best = f;
  G.hooked = null; G.state = 'caught';
  splash(400, 360, 40);
  for (let i = 0; i < 46; i++) {
    G.particles.push({
      x: 640 + rr(-160, 160), y: 300 + rr(-90, 60), vx: rr(-30, 30), vy: rr(-70, -10),
      life: rr(0.7, 1.6), t: 0, size: rr(2, 4.5),
      col: TIER_COLORS[f.sp.tier], star: true,
    });
  }
  SFX.caught(f.sp.tier);
}
function loseFish(reason) {
  if (reason === 'snap') { G.snapped += 1; SFX.snap(); G.shake = 7; say('SNAP! The line gave way — too much tension', 2.8); }
  else { G.escaped += 1; say('It shook the hook and slipped into the dark…', 2.6); }
  G.hooked = null; G.bobber = null; G.visitor = null;
  G.state = 'aim';
}
function splash(x, y, n) {
  for (let i = 0; i < n; i++) {
    G.particles.push({
      x: x + rr(-8, 8), y, vx: rr(-90, 90), vy: rr(-260, -60),
      life: rr(0.35, 0.8), t: 0, size: rr(1.6, 3.6), col: '#cfe9ff', grav: 620,
    });
  }
}
function ripple(x, y) { G.ripples.push({ x, y, r: 6, t: 0 }); }

// ---------------------------------------------------------------- update
function update(dt) {
  G.t += dt;
  const now = performance.now();
  timers = timers.filter(tm => { if (now >= tm.at) { tm.fn(); return false; } return true; });
  if (G.msgT > 0) G.msgT -= dt;
  G.shake = Math.max(0, G.shake - dt * 22);
  G.flash = Math.max(0, G.flash - dt * 1.4);

  // particles & ripples & moths always drift
  for (const p of G.particles) {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.grav) p.vy += p.grav * dt;
  }
  G.particles = G.particles.filter(p => p.t < p.life);
  for (const r of G.ripples) { r.t += dt; r.r += dt * 46; }
  G.ripples = G.ripples.filter(r => r.t < 1.6);
  for (const m of G.moths) m.ph += dt * rr(0.9, 1.1);

  // ambient shadows
  for (const s of G.shadows) {
    s.x += s.dir * s.speed * dt;
    s.phase += dt * 5;
    if (s.x < 390) s.dir = 1;
    if (s.x > 1240) s.dir = -1;
  }
  if (G.shadows.length < 9 && rnd() < dt * 0.4) spawnShadow();

  if (G.overlay || SHOT) return;   // overlays & staged shots pause the duel

  if (G.state !== 'title' && G.state !== 'dayend') {
    G.dayT += dt;
    if (G.dayT >= G.dayLen && G.state !== 'reeling' && G.state !== 'caught') {
      G.state = 'dayend'; G.bobber = null; G.visitor = null;
      say('', 0);
      return;
    }
  }

  if (G.state === 'aim') {
    G.aimX = clamp(G.mouse.x, 430, 1210);
  } else if (G.state === 'charging') {
    G.power += G.powerDir * dt * 95;
    if (G.power >= 100) { G.power = 100; G.powerDir = -1; }
    if (G.power <= 0) { G.power = 0; G.powerDir = 1; }
    G.aimX = clamp(G.mouse.x, 430, 1210);
  } else if (G.state === 'flying' && G.bobber) {
    const b = G.bobber;
    b.t += dt / b.dur;
    const t = Math.min(1, b.t);
    b.x = lerp(b.sx, b.tx, t);
    b.y = lerp(b.sy, b.ty, t) - Math.sin(t * Math.PI) * (120 + G.power * 0.9);
    if (b.t >= 1) landBobber();
  } else if (G.state === 'waiting') {
    if (!G.visitor) {
      G.nibbleT -= dt;
      if (G.nibbleT <= 0) summonVisitor();
    } else {
      const v = G.visitor;
      v.phase += dt * 6; v.t += dt;
      const targetX = G.bobber.x + Math.sin(G.t * 0.9) * 26;
      const targetY = 408 + Math.sin(G.t * 1.7) * 10;
      if (v.stage === 'approach') {
        const dx = targetX - v.x, dy = targetY - v.y;
        const d = Math.hypot(dx, dy) || 1;
        const sp = clamp(d * 1.6, 40, 190);
        v.x += dx / d * sp * dt; v.y += dy / d * sp * dt;
        v.dir = dx >= 0 ? 1 : -1;
        if (d < 30) { v.stage = 'nibble'; v.t = 0; v.nibbles = 1 + Math.floor(rnd() * 3); }
      } else if (v.stage === 'nibble') {
        v.x += (targetX - v.x) * dt * 3; v.y += (targetY - v.y) * dt * 3;
        if (v.t > rr(0.55, 0.85)) {
          v.t = 0; v.nibbles -= 1;
          ripple(G.bobber.x, G.bobber.y); SFX.nibble();
          G.bobberDip = 0.22;
          if (v.nibbles <= 0) {
            G.state = 'bite'; G.biteT = 0.95;
            splash(G.bobber.x, G.bobber.y, 20); ripple(G.bobber.x, G.bobber.y);
            SFX.bite();
          }
        }
      } else if (v.stage === 'flee') {
        v.x += v.dir * -1 * 340 * dt; v.y += 60 * dt;
      }
    }
    if (G.bobberDip > 0) G.bobberDip -= dt;
    if (rnd() < dt * 0.5 && G.bobber) ripple(G.bobber.x + rr(-30, 30), G.bobber.y + rr(-4, 8));
  } else if (G.state === 'bite') {
    G.biteT -= dt;
    if (G.visitor) { G.visitor.phase += dt * 9; }
    if (G.biteT <= 0) {
      say('It spat the bait and was gone. Strike on the !', 2.4);
      G.visitor = null; G.bobber = null; G.state = 'aim';
      if (G.baitStock[G.baitIdx] <= 0 && G.baitIdx !== 0) G.baitIdx = 0;
    }
  } else if (G.state === 'reeling' && G.hooked) {
    const h = G.hooked, rod = RODS[G.rodIdx];
    const reeling = G.mouse.down || G.keys[' '];
    h.phase += dt * (6 + h.sp.fight * 4);
    h.surgeT -= dt;
    if (h.surgeT <= 0) { h.surging = rr(0.7, 1.3); h.surgeT = rr(1.6, 3.0) / (0.6 + h.sp.fight * 0.5); }
    if (h.surging > 0) h.surging -= dt;
    const tired = 1 - (h.stamina / h.maxStamina) * 0.55;
    const pull = h.sp.fight * tired * (h.surging > 0 ? 2.15 : 0.85);
    if (reeling) {
      h.dist -= dt * (7.5 * rod.reel) * (1.15 - h.sp.fight * 0.28);
      h.tension += dt * (26 + pull * 30) / rod.grace;
      h.stamina -= dt * (7 + rod.reel * 5);
      h.reelClick -= dt;
      if (h.reelClick <= 0) { SFX.reel(); h.reelClick = 0.07; }
    } else {
      h.dist += dt * pull * 4.6;
      h.tension -= dt * 46;
      h.stamina -= dt * 1.6;
    }
    h.tension = clamp(h.tension, 0, 112);
    h.dist = clamp(h.dist, 0, 115);
    // fish position follows distance: near pier = close & shallow
    const fx = 400 + h.dist * 7.6;
    h.dir = fx >= h.x ? 1 : -1;
    h.x += (fx - h.x) * dt * 2.6;
    h.y += ((430 + Math.sin(G.t * 2.2) * 46 + h.dist * 0.9) - h.y) * dt * 2.2;
    if (rnd() < dt * (2 + pull * 3)) { splash(h.x, 344, 5); ripple(h.x, 344); }
    if (h.tension >= 100) { loseFish('snap'); return; }
    if (h.dist > 112) { loseFish('escape'); return; }
    if (h.dist <= 1.5 || h.stamina <= 0 && h.dist < 26) { landFish(); return; }
    if (h.stamina < 0) h.stamina = 0;
  }
}

// ---------------------------------------------------------------- drawing
function rrPath(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panel(x, y, w, h, alpha) {
  ctx.fillStyle = `rgba(18,16,42,${alpha === undefined ? 0.88 : alpha})`;
  rrPath(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.45)'; ctx.lineWidth = 1.6;
  rrPath(x, y, w, h, 14); ctx.stroke();
}
function text(str, x, y, size, col, align, weight, font) {
  ctx.fillStyle = col || '#f4ead2';
  ctx.font = `${weight || 600} ${size}px ${font || 'Georgia, "Times New Roman", serif'}`;
  ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function drawSky() {
  const d = dusk();
  const top = mixc([58, 48, 110], [10, 12, 38], d);
  const mid = mixc([196, 96, 110], [38, 34, 84], d);
  const low = mixc([255, 166, 88], [92, 62, 96], d);
  const g = ctx.createLinearGradient(0, 0, 0, 350);
  g.addColorStop(0, css(top)); g.addColorStop(0.55, css(mid)); g.addColorStop(1, css(low));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, 352);
  // stars fade in
  if (d > 0.15) {
    for (let i = 0; i < 110; i++) {
      const sx = (i * 173.3) % W, sy = (i * 97.7) % 250;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(G.t * 1.4 + i));
      ctx.fillStyle = `rgba(255,246,220,${(d - 0.15) * tw * 0.9})`;
      ctx.fillRect(sx, sy, 2, 2);
    }
  }
  // sun sinking / moon rising
  const sunY = lerp(238, 372, clamp(d * 1.25, 0, 1));
  const sg = ctx.createRadialGradient(905, sunY, 8, 905, sunY, 150);
  sg.addColorStop(0, 'rgba(255,214,140,0.95)'); sg.addColorStop(0.25, 'rgba(255,160,90,0.55)'); sg.addColorStop(1, 'rgba(255,140,80,0)');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(905, sunY, 150, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#ffd98f'; ctx.beginPath(); ctx.arc(905, sunY, 40, 0, 6.29); ctx.fill();
  const moonY = lerp(360, 92, clamp((d - 0.25) * 1.5, 0, 1));
  ctx.fillStyle = 'rgba(240,238,220,0.95)';
  ctx.beginPath(); ctx.arc(660, moonY, 26, 0, 6.29); ctx.fill();
  ctx.fillStyle = css(mixc([80, 64, 120], [16, 18, 48], d));
  ctx.beginPath(); ctx.arc(648, moonY - 7, 22, 0, 6.29); ctx.fill();
  // far hills + lighthouse point
  ctx.fillStyle = css(mixc([74, 54, 96], [22, 24, 54], d), 0.92);
  ctx.beginPath(); ctx.moveTo(0, 352);
  ctx.lineTo(0, 300); ctx.quadraticCurveTo(220, 252, 470, 306);
  ctx.quadraticCurveTo(700, 344, 940, 300); ctx.quadraticCurveTo(1130, 268, 1280, 318);
  ctx.lineTo(1280, 352); ctx.closePath(); ctx.fill();
  ctx.fillStyle = css(mixc([52, 40, 82], [16, 18, 44], d));
  ctx.beginPath(); ctx.moveTo(0, 352); ctx.lineTo(0, 326);
  ctx.quadraticCurveTo(360, 292, 760, 332); ctx.quadraticCurveTo(1060, 352, 1280, 334);
  ctx.lineTo(1280, 352); ctx.closePath(); ctx.fill();
  // lighthouse beam
  const lx = 1186, ly = 262;
  ctx.fillStyle = '#e8ddc8'; ctx.fillRect(lx - 7, ly, 14, 62);
  ctx.fillStyle = '#c65b4e'; ctx.fillRect(lx - 7, ly + 14, 14, 11); ctx.fillRect(lx - 7, ly + 38, 14, 11);
  ctx.fillStyle = '#2c2440'; ctx.fillRect(lx - 9, ly - 10, 18, 10);
  const beamA = 0.25 + d * 0.5;
  const bg = ctx.createLinearGradient(lx, ly, lx - 420, ly + 60);
  bg.addColorStop(0, `rgba(255,236,180,${beamA})`); bg.addColorStop(1, 'rgba(255,236,180,0)');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.moveTo(lx - 4, ly - 4);
  ctx.lineTo(lx - 430, ly + 26 + Math.sin(G.t * 0.5) * 22);
  ctx.lineTo(lx - 430, ly + 96 + Math.sin(G.t * 0.5) * 22);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(lx, ly - 4, 5, 0, 6.29); ctx.fill();
}

function drawWater() {
  const d = dusk();
  const g = ctx.createLinearGradient(0, 344, 0, H);
  g.addColorStop(0, css(mixc([64, 110, 150], [24, 44, 86], d)));
  g.addColorStop(0.35, css(mixc([36, 84, 128], [16, 36, 74], d)));
  g.addColorStop(1, css(mixc([14, 44, 82], [8, 20, 50], d)));
  ctx.fillStyle = g; ctx.fillRect(0, 344, W, H - 344);
  // sun glitter path
  for (let i = 0; i < 46; i++) {
    const gy = 352 + i * 8;
    const spread = 26 + i * 3.4;
    const gx = 905 + Math.sin(i * 12.9 + G.t * 1.8) * spread * 0.55;
    const len = rr2(i) * spread;
    ctx.fillStyle = `rgba(255,${180 - i * 2},110,${(0.5 - d * 0.32) * (1 - i / 52)})`;
    ctx.fillRect(gx - len / 2, gy, len, 2.4);
  }
  // surface wave lines
  ctx.strokeStyle = 'rgba(210,235,255,0.28)'; ctx.lineWidth = 1.6;
  for (let row = 0; row < 5; row++) {
    ctx.beginPath();
    for (let x = 0; x <= W; x += 16) {
      const y = 350 + row * 26 + Math.sin(x * 0.02 + G.t * (1.1 + row * 0.22) + row * 2) * 2.6;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // underwater god-rays + weed + rocks
  ctx.fillStyle = 'rgba(160,220,255,0.05)';
  for (let i = 0; i < 5; i++) {
    const rx = 520 + i * 165 + Math.sin(G.t * 0.4 + i) * 14;
    ctx.beginPath(); ctx.moveTo(rx, 348); ctx.lineTo(rx + 54, 348);
    ctx.lineTo(rx + 130, 720); ctx.lineTo(rx + 30, 720); ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(52,130,96,0.75)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const wx = 430 + i * 54 + ((i * 37) % 23);
    const wh = 54 + ((i * 53) % 70);
    ctx.beginPath(); ctx.moveTo(wx, 720);
    ctx.quadraticCurveTo(wx + Math.sin(G.t * 1.3 + i) * 12, 720 - wh * 0.6, wx + Math.sin(G.t * 1.3 + i + 0.6) * 18, 720 - wh);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(30,42,66,0.9)';
  for (const [rx, rw] of [[470, 90], [760, 130], [1060, 110], [1240, 80]]) {
    ctx.beginPath(); ctx.ellipse(rx, 722, rw, 34, 0, Math.PI, 6.29); ctx.fill();
  }
  // ripples
  for (const r of G.ripples) {
    ctx.strokeStyle = `rgba(220,242,255,${0.55 * (1 - r.t / 1.6)})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.24, 0, 0, 6.29); ctx.stroke();
  }
}
function rr2(i) { const x = Math.sin(i * 127.1) * 43758.5453; return 0.3 + (x - Math.floor(x)) * 0.7; }

function drawFishShape(sp, x, y, size, dir, phase, alpha, silhouette) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(dir, 1);
  ctx.globalAlpha = alpha === undefined ? 1 : alpha;
  const L = size * 2.1, Hh = size * 0.92;
  const wag = Math.sin(phase) * size * 0.22;
  const body = silhouette ? [16, 30, 58] : sp.body;
  const fin = silhouette ? [12, 24, 48] : sp.fin;
  if (sp.pat === 'moth' && !silhouette) {
    // great pale wings
    ctx.fillStyle = 'rgba(255,220,150,0.5)';
    for (const s of [-1, 1]) {
      ctx.save(); ctx.rotate(s * (0.7 + Math.sin(phase * 0.7) * 0.18));
      ctx.beginPath(); ctx.ellipse(-size * 0.2, -size * 0.85, size * 0.95, size * 0.42, -0.5, 0, 6.29); ctx.fill();
      ctx.restore();
    }
  }
  // tail
  ctx.fillStyle = css(fin);
  ctx.beginPath();
  ctx.moveTo(-L * 0.42, 0);
  ctx.lineTo(-L * 0.72, -Hh * 0.62 + wag);
  ctx.lineTo(-L * 0.62, wag * 0.4);
  ctx.lineTo(-L * 0.72, Hh * 0.62 + wag);
  ctx.closePath(); ctx.fill();
  // dorsal fin
  ctx.beginPath();
  ctx.moveTo(-L * 0.18, -Hh * 0.42);
  ctx.quadraticCurveTo(L * 0.05, -Hh * 0.95, L * 0.3, -Hh * 0.4);
  ctx.closePath(); ctx.fill();
  // body
  const bg = ctx.createLinearGradient(0, -Hh / 2, 0, Hh / 2);
  bg.addColorStop(0, css(body));
  bg.addColorStop(0.55, css(mixc(body, [255, 255, 255], silhouette ? 0 : 0.16)));
  bg.addColorStop(1, css(mixc(body, [10, 16, 40], 0.32)));
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(-L * 0.48, 0);
  ctx.quadraticCurveTo(-L * 0.1, -Hh * 0.58, L * 0.34, -Hh * 0.34);
  ctx.quadraticCurveTo(L * 0.56, -Hh * 0.08, L * 0.52, 0);
  ctx.quadraticCurveTo(L * 0.56, Hh * 0.1, L * 0.34, Hh * 0.36);
  ctx.quadraticCurveTo(-L * 0.1, Hh * 0.58, -L * 0.48, 0);
  ctx.fill();
  if (!silhouette) {
    ctx.save(); ctx.clip();
    if (sp.pat === 'bars' || sp.pat === 'ridge') {
      ctx.fillStyle = css(mixc(body, [0, 0, 0], 0.34), 0.55);
      for (let i = 0; i < 5; i++) ctx.fillRect(-L * 0.34 + i * L * 0.17, -Hh / 2, L * 0.07, Hh);
    } else if (sp.pat === 'stripe') {
      ctx.fillStyle = css(fin, 0.8); ctx.fillRect(-L * 0.5, -Hh * 0.09, L, Hh * 0.18);
    } else if (sp.pat === 'spots' || sp.pat === 'stars') {
      ctx.fillStyle = sp.pat === 'stars' ? 'rgba(255,240,190,0.95)' : css(mixc(body, [0, 0, 0], 0.4), 0.6);
      for (let i = 0; i < 14; i++) {
        const px = -L * 0.4 + ((i * 53) % 80) / 100 * L;
        const py = -Hh * 0.34 + ((i * 37) % 68) / 100 * Hh;
        ctx.beginPath(); ctx.arc(px, py, size * (sp.pat === 'stars' ? 0.055 : 0.07), 0, 6.29); ctx.fill();
      }
    } else if (sp.pat === 'scales') {
      ctx.strokeStyle = css(mixc(body, [120, 90, 40], 0.5), 0.5); ctx.lineWidth = 1.6;
      for (let r2 = 0; r2 < 3; r2++) for (let i = 0; i < 7; i++) {
        ctx.beginPath(); ctx.arc(-L * 0.36 + i * L * 0.13, -Hh * 0.24 + r2 * Hh * 0.24, size * 0.17, 0.2, 2.9); ctx.stroke();
      }
    } else if (sp.pat === 'glow') {
      ctx.fillStyle = 'rgba(190,255,250,0.85)';
      for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(-L * 0.36 + i * L * 0.13, 0, size * 0.06, 0, 6.29); ctx.fill(); }
    } else if (sp.pat === 'shell') {
      ctx.fillStyle = css(mixc(body, [40, 70, 40], 0.45));
      ctx.beginPath(); ctx.ellipse(-L * 0.02, -Hh * 0.06, L * 0.4, Hh * 0.5, 0, Math.PI, 6.29); ctx.fill();
      ctx.strokeStyle = 'rgba(240,230,190,0.7)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(-L * 0.02, -Hh * 0.06, L * 0.4, Hh * 0.5, 0, Math.PI, 6.29); ctx.stroke();
    }
    ctx.restore();
    // pectoral fin + gill + eye + mouth
    ctx.fillStyle = css(fin, 0.92);
    ctx.beginPath();
    ctx.moveTo(L * 0.08, Hh * 0.1);
    ctx.quadraticCurveTo(-L * 0.12, Hh * 0.52 + wag * 0.4, L * 0.2, Hh * 0.42);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(20,24,44,0.4)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(L * 0.26, 0, Hh * 0.36, -1.1, 1.1); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(L * 0.38, -Hh * 0.14, size * 0.11, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#141428'; ctx.beginPath(); ctx.arc(L * 0.4, -Hh * 0.14, size * 0.058, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(20,24,44,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(L * 0.5, Hh * 0.05, size * 0.1, 2.4, 4.2); ctx.stroke();
    if (sp.name === 'Velvet Catfish') {
      ctx.strokeStyle = css(fin); ctx.lineWidth = 2.4;
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(L * 0.5, s * Hh * 0.08);
        ctx.quadraticCurveTo(L * 0.72, s * Hh * 0.3, L * 0.86, s * Hh * 0.16 + wag * 0.3); ctx.stroke();
      }
    }
  }
  ctx.restore();
}

function drawPier() {
  const d = dusk();
  // posts
  ctx.fillStyle = '#3a2a34';
  for (const px of [40, 150, 260, 352]) ctx.fillRect(px, 428, 16, 292);
  ctx.fillStyle = 'rgba(20,14,26,0.55)';
  for (const px of [40, 150, 260, 352]) ctx.fillRect(px + 10, 428, 6, 292);
  // deck planks
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = i % 2 ? '#5d4038' : '#6b4a3e';
    ctx.fillRect(i * 46, 414, 44, 18);
  }
  ctx.fillStyle = '#4a322c'; ctx.fillRect(0, 430, 400, 10);
  ctx.fillStyle = 'rgba(255,190,120,0.25)'; ctx.fillRect(0, 414, 400, 3);
  // crates, bucket, creel basket
  ctx.fillStyle = '#7a5a3a'; ctx.fillRect(52, 376, 52, 38);
  ctx.strokeStyle = '#553d26'; ctx.lineWidth = 3; ctx.strokeRect(52, 376, 52, 38);
  ctx.beginPath(); ctx.moveTo(52, 376); ctx.lineTo(104, 414); ctx.moveTo(104, 376); ctx.lineTo(52, 414); ctx.stroke();
  ctx.fillStyle = '#8a6a42';
  ctx.beginPath(); ctx.moveTo(150, 414); ctx.lineTo(158, 378); ctx.lineTo(196, 378); ctx.lineTo(204, 414); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(70,48,26,0.8)'; ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(154 + i * 2, 390 + i * 9); ctx.lineTo(200 - i * 2, 390 + i * 9); ctx.stroke(); }
  if (G.creel.length) {
    const top = G.creel[G.creel.length - 1];
    drawFishShape(top.sp, 177, 374, 15, 1, G.t * 3, 1, false);
  }
  // lantern posts + glow + moths
  for (const lx of [96, 374]) {
    ctx.fillStyle = '#2e2233'; ctx.fillRect(lx - 3, 300, 6, 116);
    const flick = 0.9 + Math.sin(G.t * 11 + lx) * 0.06 + Math.sin(G.t * 23 + lx) * 0.04;
    const lg = ctx.createRadialGradient(lx, 292, 4, lx, 292, 120 * flick);
    lg.addColorStop(0, `rgba(255,214,140,${0.75 + d * 0.2})`);
    lg.addColorStop(0.35, 'rgba(255,180,100,0.28)'); lg.addColorStop(1, 'rgba(255,170,90,0)');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx, 292, 120 * flick, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#241c2e'; rrPath(lx - 13, 276, 26, 34, 5); ctx.fill();
    ctx.fillStyle = '#ffd98f'; rrPath(lx - 8, 281, 16, 24, 4); ctx.fill();
    ctx.fillStyle = '#fff3cf'; ctx.beginPath(); ctx.ellipse(lx, 293, 4.5, 8, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#241c2e';
    ctx.beginPath(); ctx.moveTo(lx - 16, 278); ctx.lineTo(lx, 264); ctx.lineTo(lx + 16, 278); ctx.closePath(); ctx.fill();
  }
  for (const m of G.moths) {
    const cx = m.x < 220 ? 96 : 374;
    const mx = cx + Math.cos(m.ph * 1.7) * m.r;
    const my = 292 + Math.sin(m.ph * 2.3) * m.r * 0.55;
    const flap = Math.sin(G.t * 26 + m.ph * 9) * 0.7;
    ctx.fillStyle = 'rgba(246,232,200,0.9)';
    for (const s of [-1, 1]) {
      ctx.save(); ctx.translate(mx, my); ctx.rotate(s * (0.5 + flap * 0.4));
      ctx.beginPath(); ctx.ellipse(s * 4.5, 0, 5.5, 2.6, 0, 0, 6.29); ctx.fill(); ctx.restore();
    }
  }
  // reeds on the right bank
  ctx.strokeStyle = 'rgba(38,84,62,0.95)'; ctx.lineCap = 'round';
  for (let i = 0; i < 22; i++) {
    const rx = 1150 + i * 6 + ((i * 29) % 17);
    const rh = 90 + ((i * 47) % 80);
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(rx, 470);
    ctx.quadraticCurveTo(rx + Math.sin(G.t * 1.1 + i) * 7, 470 - rh * 0.6, rx + Math.sin(G.t * 1.1 + i + 0.5) * 13, 470 - rh);
    ctx.stroke();
    if (i % 4 === 0) { ctx.fillStyle = '#6b4a2e'; ctx.fillRect(rx - 3 + Math.sin(G.t * 1.1 + i + 0.5) * 13, 470 - rh - 16, 6, 22); }
  }
}

function drawFisher() {
  const x = 308, feet = 414;
  const bend = G.state === 'reeling' && G.hooked ? G.hooked.tension / 100 : G.state === 'charging' ? -G.power / 130 : 0.12;
  const lean = G.state === 'reeling' ? -6 : G.state === 'charging' ? -G.power * 0.08 : 0;
  ctx.save(); ctx.translate(x + lean, feet);
  // legs + boots
  ctx.fillStyle = '#2c2a44';
  ctx.fillRect(-13, -58, 11, 54); ctx.fillRect(4, -58, 11, 54);
  ctx.fillStyle = '#1c1a2c'; ctx.fillRect(-16, -6, 17, 7); ctx.fillRect(3, -6, 18, 7);
  // coat
  const cg = ctx.createLinearGradient(0, -150, 0, -50);
  cg.addColorStop(0, '#7a4a56'); cg.addColorStop(1, '#54323e');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.moveTo(-19, -52); ctx.quadraticCurveTo(-23, -118, -13, -140);
  ctx.lineTo(15, -140); ctx.quadraticCurveTo(24, -112, 20, -52);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.fillRect(-19, -78, 40, 5);   // belt
  ctx.fillStyle = '#e8c39a'; ctx.beginPath(); ctx.arc(2, -156, 15, 0, 6.29); ctx.fill(); // head
  ctx.fillStyle = '#3d2c33'; ctx.beginPath(); ctx.arc(0, -160, 15.5, Math.PI * 0.95, Math.PI * 1.95); ctx.fill(); // hair
  // wide hat with lantern pin
  ctx.fillStyle = '#c9a35c';
  ctx.beginPath(); ctx.ellipse(2, -168, 30, 7, -0.06, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.ellipse(2, -174, 17, 10, 0, Math.PI, 6.29); ctx.fill();
  ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(24, -166, 3.4, 0, 6.29); ctx.fill();
  // scarf
  ctx.fillStyle = '#3f7d8c'; rrPath(-12, -144, 30, 10, 5); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-12, -136); ctx.lineTo(-24 - Math.sin(G.t * 2.4) * 4, -104); ctx.lineTo(-8, -102); ctx.closePath(); ctx.fill();
  // arms to rod grip
  ctx.strokeStyle = '#6b404c'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(10, -128); ctx.quadraticCurveTo(34, -116, 52, -104); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(8, -118); ctx.quadraticCurveTo(28, -102, 42, -94); ctx.stroke();
  ctx.fillStyle = '#e8c39a';
  ctx.beginPath(); ctx.arc(53, -103, 6, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(43, -93, 6, 0, 6.29); ctx.fill();
  ctx.restore();
  // rod: grip -> bent tip
  const grip = { x: x + lean + 44, y: feet - 98 };
  const tip = { x: ROD_TIP.x + bend * 26, y: ROD_TIP.y + bend * 44 - (G.state === 'charging' ? G.power * 0.25 : 0) };
  const mid = { x: (grip.x + tip.x) / 2 + bend * 10, y: (grip.y + tip.y) / 2 - 26 + bend * 30 };
  ctx.strokeStyle = G.rodIdx === 2 ? '#8a5a2e' : G.rodIdx === 1 ? '#a87c48' : '#5d4632';
  ctx.lineWidth = 4.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(grip.x - 16, grip.y + 12);
  ctx.quadraticCurveTo(mid.x, mid.y, tip.x, tip.y); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,220,160,0.5)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(grip.x - 16, grip.y + 10);
  ctx.quadraticCurveTo(mid.x, mid.y - 2, tip.x, tip.y - 1); ctx.stroke();
  // reel
  ctx.fillStyle = '#c9a35c'; ctx.beginPath(); ctx.arc(grip.x + 2, grip.y + 10, 8, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#7a5a26'; ctx.beginPath(); ctx.arc(grip.x + 2, grip.y + 10, 3.4, 0, 6.29); ctx.fill();
  return tip;
}

function drawLineAndBobber(tip) {
  ctx.strokeStyle = 'rgba(240,246,255,0.85)'; ctx.lineWidth = 1.6;
  if (G.state === 'aim' || G.state === 'charging') {
    // dotted cast preview
    const power = G.state === 'charging' ? G.power : 46;
    const tx = clamp(440 + power * 7.4 + (G.aimX - 820) * 0.25, 430, 1210);
    ctx.fillStyle = 'rgba(255,233,168,0.85)';
    for (let i = 1; i <= 22; i++) {
      const t = i / 22;
      const px = lerp(tip.x, tx, t);
      const py = lerp(tip.y, 344, t) - Math.sin(t * Math.PI) * (120 + power * 0.9);
      ctx.beginPath(); ctx.arc(px, py, 2.6 - t * 0.9, 0, 6.29); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,233,168,0.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(tx, 346, 20 + Math.sin(G.t * 4) * 3, 5.5, 0, 0, 6.29); ctx.stroke();
    // dangling lure
    const lx = tip.x + Math.sin(G.t * 1.8) * 5, ly = tip.y + 44;
    ctx.strokeStyle = 'rgba(240,246,255,0.7)';
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.quadraticCurveTo(tip.x + 4, tip.y + 26, lx, ly); ctx.stroke();
    ctx.fillStyle = G.baitIdx === 2 ? '#aef2c8' : G.baitIdx === 1 ? '#ffb3a0' : '#e8d8b0';
    ctx.beginPath(); ctx.arc(lx, ly + 4, 5, 0, 6.29); ctx.fill();
    if (G.baitIdx === 2) {
      const gg = ctx.createRadialGradient(lx, ly + 4, 2, lx, ly + 4, 26);
      gg.addColorStop(0, 'rgba(160,255,200,0.8)'); gg.addColorStop(1, 'rgba(160,255,200,0)');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(lx, ly + 4, 26, 0, 6.29); ctx.fill();
    }
  }
  if (G.bobber) {
    const b = G.bobber;
    const dip = G.state === 'bite' ? 13 : (G.bobberDip > 0 ? 7 : Math.sin(G.t * 2.6) * 2.4);
    const by = b.landed ? b.y + dip : b.y;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + b.x) / 2, Math.min(tip.y, by) - 30, b.x, by - 6);
    ctx.stroke();
    if (b.landed) {
      ctx.strokeStyle = 'rgba(240,246,255,0.45)';
      ctx.beginPath(); ctx.moveTo(b.x, by); ctx.lineTo(b.x + Math.sin(G.t * 2) * 4, by + 52); ctx.stroke();
      ctx.fillStyle = G.baitIdx === 2 ? '#aef2c8' : '#e8d8b0';
      ctx.beginPath(); ctx.arc(b.x + Math.sin(G.t * 2) * 4, by + 56, 4.5, 0, 6.29); ctx.fill();
    }
    // bobber: red/white with lantern stripe
    ctx.fillStyle = '#f4ead2'; ctx.beginPath(); ctx.arc(b.x, by, 9, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#d84a4a'; ctx.beginPath(); ctx.arc(b.x, by, 9, Math.PI, 6.29); ctx.fill();
    ctx.fillStyle = '#ffd166'; ctx.fillRect(b.x - 1.6, by - 17, 3.2, 9);
    ctx.beginPath(); ctx.arc(b.x, by - 18, 3.4, 0, 6.29); ctx.fill();
    if (G.state === 'bite') {
      const s = 1 + Math.sin(G.t * 18) * 0.16;
      ctx.save(); ctx.translate(b.x, by - 58); ctx.scale(s, s);
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(0, 0, 24, 0, 6.29); ctx.fill();
      ctx.strokeStyle = '#8a5a10'; ctx.lineWidth = 3; ctx.stroke();
      text('!', 0, 2, 36, '#5a3a08', 'center', 900);
      ctx.restore();
      text('STRIKE!  Space / Click', b.x, by - 102, 21, '#ffe9a8', 'center', 800);
    }
  }
  if (G.state === 'reeling' && G.hooked) {
    const h = G.hooked;
    const mouthX = h.x + h.dir * h.size * 1.05, mouthY = h.y;
    ctx.strokeStyle = h.tension > 78 ? 'rgba(255,120,110,0.95)' : 'rgba(240,246,255,0.9)';
    ctx.lineWidth = h.tension > 78 ? 2.2 : 1.6;
    const sag = clamp(60 - h.tension * 0.55, 2, 60);
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + mouthX) / 2, (tip.y + mouthY) / 2 + sag, mouthX, mouthY);
    ctx.stroke();
  }
}

function drawHUD() {
  buttons = buttons.filter(b => b.hud);
  panel(14, 12, 1252, 54, 0.72);
  text('MOTHLIGHT PIER', 30, 39, 21, '#ffd98f', 'left', 800);
  text(`☾ ${clockText()}`, 252, 39, 20, '#f4ead2', 'left', 700);
  // evening progress
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; rrPath(356, 32, 150, 13, 6); ctx.fill();
  const pg = ctx.createLinearGradient(356, 0, 506, 0);
  pg.addColorStop(0, '#ffb35c'); pg.addColorStop(1, '#7a6fd0');
  ctx.fillStyle = pg; rrPath(356, 32, Math.max(10, 150 * dusk()), 13, 6); ctx.fill();
  text(`◉ ${G.coins} coins`, 532, 39, 20, '#ffe9a8', 'left', 800);
  text(`🐟 caught ${G.caughtTotal}`, 700, 39, 20, '#bfe8ff', 'left', 800);
  text(`creel ${G.creel.length} · worth ${creelWorth()}`, 880, 39, 19, '#aef2c8', 'left', 700);
  const bx = 1092;
  ctx.fillStyle = 'rgba(255,209,102,0.16)'; rrPath(bx, 22, 78, 34, 9); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.6)'; ctx.lineWidth = 1.4; rrPath(bx, 22, 78, 34, 9); ctx.stroke();
  text('Ledger L', bx + 39, 40, 16, '#ffe9a8', 'center', 800);
  buttons.push({ x: bx, y: 22, w: 78, h: 34, hud: true, fn: () => { G.overlay = G.overlay === 'ledger' ? '' : 'ledger'; } });
  ctx.fillStyle = 'rgba(255,255,255,0.1)'; rrPath(bx + 86, 22, 74, 34, 9); ctx.fill();
  text(G.muted ? 'Muted M' : 'Help H', bx + 123, 40, 16, '#d8dcff', 'center', 700);
  buttons.push({ x: bx + 86, y: 22, w: 74, h: 34, hud: true, fn: () => { G.overlay = G.overlay === 'help' ? '' : 'help'; } });

  // bait + rod strip, bottom left
  panel(14, 640, 470, 66, 0.72);
  text(RODS[G.rodIdx].name, 30, 660, 17, '#ffd98f', 'left', 800);
  BAITS.forEach((b, i) => {
    const x = 30 + i * 148;
    const active = G.baitIdx === i;
    ctx.fillStyle = active ? 'rgba(255,209,102,0.3)' : 'rgba(255,255,255,0.08)';
    rrPath(x, 676, 138, 24, 7); ctx.fill();
    if (active) { ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.6; rrPath(x, 676, 138, 24, 7); ctx.stroke(); }
    const stock = G.baitStock[i] === Infinity ? '∞' : G.baitStock[i];
    text(`${i + 1} ${b.name} ×${stock}`, x + 69, 688, 15, active ? '#ffe9a8' : '#cfd4ee', 'center', 700);
    buttons.push({ x, y: 676, w: 138, h: 24, hud: true, fn: () => selectBait(i) });
  });

  // contextual prompt, bottom centre
  let prompt = '';
  if (G.state === 'aim') prompt = 'Aim with the mouse · HOLD mouse / Space to charge the cast';
  else if (G.state === 'charging') prompt = 'Release to cast — farther water, deeper shadows…';
  else if (G.state === 'waiting') prompt = G.visitor && G.visitor.stage === 'nibble' ? 'Nibbles… wait for the !' : 'Watch the bobber. A shadow is deciding…';
  else if (G.state === 'bite') prompt = 'STRIKE NOW!';
  else if (G.state === 'reeling') prompt = 'HOLD to reel · RELEASE to let tension fall';
  if (prompt && !G.overlay) {
    ctx.font = '700 19px Georgia, serif';
    const wdt = ctx.measureText(prompt).width + 44;
    panel(775 - wdt / 2, 664, wdt, 40, 0.78);
    text(prompt, 775, 685, 19, '#f4ead2', 'center', 700);
  }
  if (G.msgT > 0 && G.msg) {
    ctx.font = '700 20px Georgia, serif';
    const wdt = ctx.measureText(G.msg).width + 48;
    panel(640 - wdt / 2, 78, wdt, 42, 0.85);
    text(G.msg, 640, 100, 20, '#ffe9a8', 'center', 700);
  }
  // power meter
  if (G.state === 'charging') {
    panel(500, 596, 280, 44, 0.85);
    text('CAST POWER', 640, 610, 14, '#cfd4ee', 'center', 800);
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; rrPath(516, 620, 248, 13, 6); ctx.fill();
    const pg2 = ctx.createLinearGradient(516, 0, 764, 0);
    pg2.addColorStop(0, '#8fd694'); pg2.addColorStop(0.7, '#ffd166'); pg2.addColorStop(1, '#ff8a6b');
    ctx.fillStyle = pg2; rrPath(516, 620, Math.max(8, 248 * G.power / 100), 13, 6); ctx.fill();
  }
}

function drawReelMeters() {
  const h = G.hooked;
  panel(856, 84, 396, 138, 0.88);
  text('ON THE LINE', 876, 106, 15, '#cfd4ee', 'left', 800);
  text(h.sp.tier >= 2 ? 'Something rare is fighting…' : 'A fish is fighting…', 1232, 106, 16, TIER_COLORS[h.sp.tier], 'right', 700);
  // tension
  text('TENSION', 876, 136, 14, '#ffb3a0', 'left', 800);
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; rrPath(876, 148, 356, 17, 8); ctx.fill();
  const tg = ctx.createLinearGradient(876, 0, 1232, 0);
  tg.addColorStop(0, '#8fd694'); tg.addColorStop(0.62, '#ffd166'); tg.addColorStop(0.85, '#ff8a6b'); tg.addColorStop(1, '#ff4a4a');
  ctx.fillStyle = tg; rrPath(876, 148, Math.max(10, 356 * clamp(h.tension, 0, 100) / 100), 17, 8); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillRect(876 + 356 * 0.86, 145, 2.4, 23);
  text(h.tension > 82 ? 'EASE OFF!' : h.surging > 0 ? 'It surges!' : 'Steady…', 1232, 136, 16, h.tension > 82 ? '#ff8a7a' : '#f4ead2', 'right', 800);
  // distance
  text(`LINE OUT  ${h.dist.toFixed(0)} m`, 876, 188, 14, '#bfe8ff', 'left', 800);
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; rrPath(876, 198, 356, 11, 5); ctx.fill();
  ctx.fillStyle = '#6fc3ff'; rrPath(876, 198, Math.max(8, 356 * (1 - h.dist / 112)), 11, 5); ctx.fill();
  text('pier', 876, 220 - 4, 12, '#8fa3c8', 'left', 600);
  text('deep', 1232, 216, 12, '#8fa3c8', 'right', 600);
}

function drawCaught() {
  const f = G.lastCatch;
  ctx.fillStyle = 'rgba(10,8,28,0.45)'; ctx.fillRect(0, 0, W, H);
  panel(340, 128, 600, 430, 0.94);
  text('CAUGHT!', 640, 172, 40, '#ffd98f', 'center', 900);
  text(`catch #${G.caughtTotal} of the evening`, 640, 206, 18, '#cfd4ee', 'center', 600);
  // halo + fish
  const hg = ctx.createRadialGradient(640, 310, 10, 640, 310, 210);
  hg.addColorStop(0, TIER_COLORS[f.sp.tier] + '55'); hg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(640, 310, 210, 0, 6.29); ctx.fill();
  drawFishShape(f.sp, 640, 312 + Math.sin(G.t * 2.4) * 6, 92, 1, G.t * 6, 1, false);
  text(f.sp.name, 640, 436, 34, '#f4ead2', 'center', 900);
  const stars = '★'.repeat(f.sp.tier + 1) + '☆'.repeat(4 - f.sp.tier);
  text(`${stars}  ${TIER_NAMES[f.sp.tier]}`, 640, 470, 19, TIER_COLORS[f.sp.tier], 'center', 800);
  text(`${f.kg.toFixed(2)} kg · ${f.cm} cm · worth ${f.value} coins`, 640, 502, 21, '#aef2c8', 'center', 800);
  text(`Creel: ${G.creel.length} fish · total worth ${creelWorth()} coins · L for the ledger & shop`, 640, 534, 16, '#cfd4ee', 'center', 600);
  buttons.push({ x: 520, y: 566, w: 240, h: 44, fn: () => { G.state = 'aim'; } });
  ctx.fillStyle = 'rgba(255,209,102,0.25)'; rrPath(520, 566, 240, 44, 11); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.8; rrPath(520, 566, 240, 44, 11); ctx.stroke();
  text('Keep fishing  ⏎', 640, 589, 20, '#ffe9a8', 'center', 800);
}

function drawLedger() {
  ctx.fillStyle = 'rgba(10,8,28,0.55)'; ctx.fillRect(0, 0, W, H);
  panel(150, 74, 980, 580, 0.96);
  text('THE EVENING LEDGER', 190, 112, 30, '#ffd98f', 'left', 900);
  text(`${clockText()} · caught ${G.caughtTotal} · escaped ${G.escaped} · lines snapped ${G.snapped}`, 1090, 112, 17, '#cfd4ee', 'right', 600);
  ctx.strokeStyle = 'rgba(255,209,102,0.4)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(190, 134); ctx.lineTo(1090, 134); ctx.stroke();
  // catch log (left)
  text('CATCH LOG — in the creel', 190, 158, 16, '#bfe8ff', 'left', 800);
  if (!G.creel.length) {
    text('The creel is empty. The moths are patient; the fish are not.', 190, 196, 18, '#9aa3c8', 'left', 600);
    text('Cast far, strike on the !, and mind the tension.', 190, 226, 18, '#9aa3c8', 'left', 600);
  } else {
    const rows = G.creel.slice(-11);
    rows.forEach((f, i) => {
      const y = 188 + i * 33;
      drawFishShape(f.sp, 232, y, 17, 1, G.t * 4 + i, 1, false);
      text(f.sp.name, 282, y, 18, '#f4ead2', 'left', 700);
      text('★'.repeat(f.sp.tier + 1), 452, y, 15, TIER_COLORS[f.sp.tier], 'left', 800);
      text(`${f.kg.toFixed(2)} kg · ${f.cm} cm`, 640, y, 17, '#cfd4ee', 'right', 600);
      text(`${f.value} ◉`, 716, y, 18, '#aef2c8', 'right', 800);
    });
    if (G.creel.length > 11) text(`…and ${G.creel.length - 11} earlier fish`, 190, 188 + 11 * 33, 15, '#9aa3c8', 'left', 600);
  }
  ctx.strokeStyle = 'rgba(255,209,102,0.3)';
  ctx.beginPath(); ctx.moveTo(190, 566); ctx.lineTo(716, 566); ctx.stroke();
  text(`Creel worth: ${creelWorth()} coins`, 190, 592, 21, '#ffe9a8', 'left', 900);
  text(`Sold so far: ${G.soldTotal} · Purse: ${G.coins}`, 716, 592, 17, '#cfd4ee', 'right', 700);
  // shop (right)
  const sx = 756;
  ctx.strokeStyle = 'rgba(255,209,102,0.3)';
  ctx.beginPath(); ctx.moveTo(738, 150); ctx.lineTo(738, 610); ctx.stroke();
  text('PIER SHOP', sx, 158, 16, '#ffd98f', 'left', 800);
  const shopBtn = (y, label, sub, fn, enabled) => {
    ctx.fillStyle = enabled ? 'rgba(255,209,102,0.16)' : 'rgba(255,255,255,0.05)';
    rrPath(sx, y, 334, 56, 10); ctx.fill();
    ctx.strokeStyle = enabled ? 'rgba(255,209,102,0.65)' : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1.5; rrPath(sx, y, 334, 56, 10); ctx.stroke();
    text(label, sx + 16, y + 19, 18, enabled ? '#f4ead2' : '#8a90b0', 'left', 800);
    text(sub, sx + 16, y + 40, 14, '#9aa3c8', 'left', 600);
    buttons.push({ x: sx, y, w: 334, h: 56, fn });
  };
  shopBtn(178, `Sell the whole creel  [S]`, G.creel.length ? `${G.creel.length} fish → +${creelWorth()} coins` : 'creel is empty', sellAll, G.creel.length > 0);
  shopBtn(246, `Shrimp bait  [2]  ·  3 ◉`, `stock ${G.baitStock[1]} · rarer fish notice it`, () => buyBait(1), G.coins >= 3);
  shopBtn(314, `Glow Grub  [3]  ·  8 ◉`, `stock ${G.baitStock[2]} · the deep looks up`, () => buyBait(2), G.coins >= 8);
  const next = RODS[G.rodIdx + 1];
  shopBtn(382, next ? `${next.name}  [U]  ·  ${next.cost} ◉` : 'Finest rod owned', next ? 'reels faster, forgives tension' : RODS[G.rodIdx].name, buyRod, !!next && G.coins >= next.cost);
  text('Species seen tonight:', sx, 474, 15, '#bfe8ff', 'left', 800);
  const seen = [...new Set(G.creel.map(f => f.sp.name))];
  text(seen.length ? `${seen.length} of ${SPECIES.length}` : `0 of ${SPECIES.length} — 12 kinds swim here`, sx, 500, 16, '#cfd4ee', 'left', 600);
  if (G.best) text(`Best: ${G.best.sp.name} (${G.best.value} ◉)`, sx, 528, 16, TIER_COLORS[G.best.sp.tier], 'left', 700);
  text('The rarest bite after dark,', sx, 562, 15, '#9aa3c8', 'left', 600);
  text('on glow bait, far out.', sx, 584, 15, '#9aa3c8', 'left', 600);
  buttons.push({ x: 560, y: 676, w: 160, h: 0, fn: () => {} });
  text('L / Esc — back to the pier', 640, 632, 16, '#9aa3c8', 'center', 600);
}

function drawHelp() {
  ctx.fillStyle = 'rgba(10,8,28,0.55)'; ctx.fillRect(0, 0, W, H);
  panel(290, 96, 700, 520, 0.96);
  text('HOW TO FISH THE MOTHLIGHT', 640, 140, 27, '#ffd98f', 'center', 900);
  const lines = [
    ['Aim', 'Move the mouse — the dotted arc shows where the bobber lands.'],
    ['Cast', 'HOLD mouse or Space to charge power, release to cast.'],
    ['Wait', 'A shadow will circle and nibble. Do not strike yet!'],
    ['Strike', 'On the golden !, click or press Space within a heartbeat.'],
    ['Reel', 'HOLD to reel in; tension climbs. RELEASE to let it fall.'],
    ['', 'Red tension snaps the line. A surging fish must be given line.'],
    ['Ledger', 'L opens the catch log & pier shop: sell, buy bait, upgrade rod.'],
    ['Bait', '1 Worm (free) · 2 Shrimp · 3 Glow Grub — rarer fish, later, deeper.'],
    ['Evening', '17:40 → 21:40. The dark brings the rarest of the 12 species.'],
    ['Keys', 'H help · M mute · Esc close · R new evening (on end screen)'],
  ];
  lines.forEach((ln, i) => {
    const y = 192 + i * 40;
    text(ln[0], 350, y, 18, '#ffd98f', 'left', 800);
    text(ln[1], 470, y, 17, '#f4ead2', 'left', 600);
  });
  text('H / Esc — close', 640, 592, 16, '#9aa3c8', 'center', 600);
}

function drawTitle() {
  ctx.fillStyle = 'rgba(10,8,28,0.34)'; ctx.fillRect(0, 0, W, H);
  text('MOTHLIGHT PIER', 640, 150, 76, '#ffd98f', 'center', 900);
  text('— one evening of fishing —', 640, 204, 26, '#f4ead2', 'center', 600);
  panel(390, 238, 500, 218, 0.88);
  const lines = [
    'Cast from the lantern pier into dusk water.',
    'Read the shadows. Strike on the golden !',
    'Win the tension duel, fill the creel,',
    'and let the evening ledger judge your worth.',
    '',
    '12 species · 3 baits · 3 rods · 1 legend',
  ];
  lines.forEach((ln, i) => text(ln, 640, 276 + i * 30, 19, i === 5 ? '#aef2c8' : '#f4ead2', 'center', i === 5 ? 800 : 600));
  const pulse = 1 + Math.sin(G.t * 3.2) * 0.03;
  ctx.save(); ctx.translate(640, 512); ctx.scale(pulse, pulse);
  ctx.fillStyle = 'rgba(255,209,102,0.3)'; rrPath(-170, -30, 340, 60, 14); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.2; rrPath(-170, -30, 340, 60, 14); ctx.stroke();
  text('Light the lanterns  ⏎', 0, 2, 25, '#ffe9a8', 'center', 900);
  ctx.restore();
  text('Mouse + keyboard · H for help · sound on for the bite', 640, 576, 16, '#cfd4ee', 'center', 600);
}

function drawDayEnd() {
  ctx.fillStyle = 'rgba(8,8,30,0.62)'; ctx.fillRect(0, 0, W, H);
  panel(330, 84, 620, 552, 0.96);
  text('THE MOTHS TAKE THE LIGHT', 640, 132, 33, '#ffd98f', 'center', 900);
  text('21:40 — the evening ledger closes', 640, 168, 18, '#cfd4ee', 'center', 600);
  const total = G.soldTotal + creelWorth();
  const rows = [
    ['Fish caught', `${G.caughtTotal}`],
    ['In the creel', `${G.creel.length} fish · ${creelWorth()} coins`],
    ['Sold at the shop', `${G.soldTotal} coins`],
    ['Purse', `${G.coins} coins`],
    ['Escaped / snapped', `${G.escaped} / ${G.snapped}`],
    ['Best catch', G.best ? `${G.best.sp.name} — ${G.best.kg.toFixed(2)} kg (${G.best.value} ◉)` : 'the one that got away'],
  ];
  rows.forEach((r2, i) => {
    const y = 216 + i * 42;
    text(r2[0], 400, y, 19, '#9aa3c8', 'left', 700);
    text(r2[1], 880, y, 19, '#f4ead2', 'right', 800);
  });
  ctx.strokeStyle = 'rgba(255,209,102,0.45)';
  ctx.beginPath(); ctx.moveTo(400, 478); ctx.lineTo(880, 478); ctx.stroke();
  text('WHAT THE DAY WAS WORTH', 640, 508, 17, '#bfe8ff', 'center', 800);
  text(`${total} coins`, 640, 548, 44, '#aef2c8', 'center', 900);
  const grade = total >= 700 ? 'S — Keeper of the Mothlight' : total >= 480 ? 'A — Lantern Angler' :
    total >= 320 ? 'B — Dusk Fisher' : total >= 180 ? 'C — Pier Regular' : total >= 80 ? 'D — Bait Thief’s Friend' : 'E — The moths ate better';
  text(grade, 640, 590, 21, '#ffd98f', 'center', 800);
  buttons.push({ x: 470, y: 612 - 34, w: 340, h: 0, fn: () => {} });
  text('Click or press R — a new evening', 640, 622, 16, '#9aa3c8', 'center', 600);
}

function draw() {
  buttons = buttons.filter(b => false);
  ctx.save();
  if (G.shake > 0) ctx.translate(rr(-G.shake, G.shake), rr(-G.shake, G.shake));
  drawSky();
  drawWater();
  // ambient shadows
  for (const s of G.shadows) drawFishShape(s.sp, s.x, s.y, s.size, s.dir, s.phase, 0.5, true);
  // visitor / hooked fish (full colour, near the line)
  if (G.visitor && (G.state === 'waiting' || G.state === 'bite')) {
    const v = G.visitor;
    drawFishShape(v.sp, v.x, v.y, v.size, v.dir, v.phase, 0.96, false);
  }
  if (G.state === 'reeling' && G.hooked) {
    const h = G.hooked;
    const thrash = Math.sin(G.t * 14) * (h.surging > 0 ? 7 : 3);
    drawFishShape(h.sp, h.x, h.y + thrash * 0.4, h.size, h.dir, h.phase, 1, false);
  }
  drawPier();
  const tip = drawFisher();
  drawLineAndBobber(tip);
  // particles
  for (const p of G.particles) {
    const a = 1 - p.t / p.life;
    ctx.globalAlpha = a;
    ctx.fillStyle = p.col;
    if (p.star) {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(G.t * 3 + p.x);
      ctx.fillRect(-p.size, -1.2, p.size * 2, 2.4); ctx.fillRect(-1.2, -p.size, 2.4, p.size * 2);
      ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 6.29); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  if (G.flash > 0) { ctx.fillStyle = `rgba(255,240,200,${G.flash * 0.5})`; ctx.fillRect(0, 0, W, H); }
  if (G.state !== 'title') drawHUD();
  if (G.state === 'reeling' && G.hooked && !G.overlay) drawReelMeters();
  if (G.state === 'caught' && !G.overlay) drawCaught();
  if (G.state === 'title') drawTitle();
  if (G.state === 'dayend') drawDayEnd();
  if (G.overlay === 'ledger') drawLedger();
  if (G.overlay === 'help') drawHelp();
}

// ---------------------------------------------------------------- staged screenshots
function stageShot(name) {
  G.dayT = G.dayLen * 0.42;
  const addCatch = (idx, kg) => {
    const sp = SPECIES[idx];
    const f = { sp, kg, cm: Math.round(14 + Math.cbrt(kg) * 30), value: Math.round(kg * sp.price) };
    G.creel.push(f); G.caughtTotal += 1;
    if (!G.best || f.value > G.best.value) G.best = f;
    return f;
  };
  if (name === 'cast') {
    G.state = 'charging'; G.power = 68; G.aimX = 900; G.coins = 47;
    addCatch(1, 0.62); addCatch(3, 1.84);
    G.baitIdx = 2; G.baitStock = [Infinity, 4, 2]; G.rodIdx = 1;
  } else if (name === 'reel') {
    G.state = 'reeling'; G.coins = 83; G.baitIdx = 2; G.baitStock = [Infinity, 3, 1]; G.rodIdx = 1;
    addCatch(2, 0.9); addCatch(4, 1.32); addCatch(3, 2.1);
    const sp = SPECIES[7]; // Prism Pike
    G.hooked = {
      sp, kg: 3.42, cm: 74, value: 212, dist: 44, tension: 71,
      stamina: 62, maxStamina: 113, x: 760, y: 470, dir: -1,
      phase: 1.2, surgeT: 2, surging: 0.6, size: 58, reelClick: 0,
    };
    splash(760, 344, 18); ripple(760, 344);
  } else if (name === 'catch') {
    G.state = 'caught'; G.coins = 96; G.rodIdx = 1; G.baitIdx = 2;
    addCatch(1, 0.62); addCatch(3, 1.84); addCatch(4, 1.32); addCatch(6, 0.94);
    G.lastCatch = addCatch(9, 4.86); // Starfall Salmon
    G.dayT = G.dayLen * 0.72;
  } else if (name === 'ledger') {
    G.state = 'aim'; G.overlay = 'ledger'; G.coins = 128; G.rodIdx = 1;
    G.baitStock = [Infinity, 5, 2]; G.soldTotal = 164; G.escaped = 2; G.snapped = 1;
    addCatch(0, 0.21); addCatch(1, 0.62); addCatch(2, 0.9); addCatch(3, 1.84);
    addCatch(4, 1.32); addCatch(5, 2.74); addCatch(6, 0.94); addCatch(7, 3.42);
    addCatch(9, 4.86); addCatch(10, 7.2);
    G.dayT = G.dayLen * 0.8;
  }
  say('', 0);
}
if (SHOT) stageShot(SHOT);

// ---------------------------------------------------------------- main loop
let last = performance.now(), frames = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  frames += 1;
  if (frames === 12) window.__shotReady = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
