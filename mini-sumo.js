// mini-sumo.js — deux mini-jeux de la Duo Party (contrat : minis.js) : « Sumo des bidons » et « La corde du géant ».
import { rng, r2, clamp, ease, lerp } from './duel.js';
import { TEAM, drawPerso, mix, skin } from './gl3d.js';
import { teinte } from './mini-ciel.js';

/* ================================================================ outils communs aux deux jeux */
const { sin, cos, PI, hypot, max, min, abs, exp } = Math, TAU = PI * 2, rnd = (a = 1) => (Math.random() - .5) * 2 * a;
const wrap = a => a - TAU * Math.round(a / TAU), smooth = x => (x = clamp(x, 0, 1), x * x * (3 - 2 * x)), buzz = x => { try { navigator.vibrate?.(x); } catch { /* pas de vibreur */ } };
const r3 = x => Math.round(x * 1000) / 1000;
/** Affichage au-dessus du jeu, écoutes et ambiance propres à un mini-jeu ; tout s'enlève d'un coup (l'écran, lui, sert encore au jeu suivant). */
function kit(stage, env, html) {
  const box = document.createElement('div'), ctl = new AbortController(), R = stage.R; let old = null;
  box.style.cssText = 'position:absolute;inset:0;pointer-events:none;font-weight:850'; box.innerHTML = html; stage.layer.appendChild(box);
  return {
    box, q: s => box.querySelector(s), on: (t, fn, el = stage.root) => el.addEventListener(t, fn, { signal: ctl.signal }),
    set: (s, v) => { const e = box.querySelector(s); if (e && e.textContent !== v) e.textContent = v; },
    env() { if (R.env !== env) { old = R.env; R.env = env; } },
    off() { ctl.abort(); box.remove(); if (R && old && R.env === env) R.env = old; },
  };
}
/** Écran fermé puis rouvert dans la même manche (même départ, à 1,5 s près) : on reprend son résultat au lieu de repartir de zéro. */
const MEMO = {}, born = (stage, t) => stage.now() - t * 1000;
const keep = (id, stage, t, v) => { MEMO[id] = { v, t, w: stage.me, at: born(stage, t) }; };
const recall = (id, stage, t) => { const m = MEMO[id]; return m && t > .5 && m.w === stage.me && abs(m.at - born(stage, t)) < 1500 ? m : null; };
const pill = (stage, w, cls, i, all) => `<span class="du-pill" style="padding:4px ${all.length > 2 ? 8 : 11}px 4px 4px;gap:5px;font-size:${all.length > 2 ? 14 : 15}px;box-shadow:inset 0 0 0 2px ${TEAM[w].c}"><img alt="" src="${stage.R ? stage.face(w).cv.toDataURL() : ''}" style="width:24px;height:24px"><span class="${cls}"></span></span>`;
const TOP = 'position:absolute;top:calc(var(--sat, 0px) + 62px);left:0;right:0;display:flex;justify-content:center;gap:6px';
const TIP = 'position:absolute;left:20px;right:20px;bottom:calc(env(safe-area-inset-bottom, 0px) + 30px);text-align:center;font-size:17px;line-height:1.35;text-shadow:0 2px 8px rgba(0,0,0,.6);transition:opacity .5s';
/** Particules et mots qui sautent : simple décor, jamais envoyés à l'autre. */
function sparks(R) {
  let L = [], W = [];
  return {
    add(p, n, { c = ['#ffffff'], v = 3, up = 2, s = .2, l = .6, g = 6, k = 'ball', glow = 0 } = {}) {
      for (let i = 0; i < n && L.length < 110; i++) L.push({ p: [...p], v: [rnd(v), up + rnd(up * .6), rnd(v)], s: s * (.6 + Math.random() * .8), l, a: 0, g, k, glow, c: c[i % c.length], r: rnd(6) });
    },
    word(p, s, color = '#ffe27a', h = .9) { W.push({ p: [...p], t: R.text(s, { color }), a: 0, h }); },
    draw(dt) {
      L = L.filter(o => (o.a += dt) < o.l);
      for (const o of L) { o.v[1] -= o.g * dt; for (let i = 0; i < 3; i++) o.p[i] += o.v[i] * dt; const s = o.s * (1 - (o.a / o.l) ** 2); R.draw(R[o.k], { p: o.p, r: [o.r * o.a, o.r * o.a * 1.3, 0], s: o.k === 'box' ? [s, s * .3, s] : s, c: o.c, glow: o.glow, shadow: false }); }
      W = W.filter(o => (o.a += dt) < .9);
      for (const o of W) R.sprite(o.t, { p: [o.p[0], o.p[1] + smooth(o.a * 2) * .9, o.p[2]], s: o.h * min(1, o.a * 9) * (1 + .25 * exp(-o.a * 9)), a: min(1, (.9 - o.a) * 4), rot: .12 * sin(o.a * 20) * exp(-o.a * 5), bias: 60 });
    },
  };
}
const cloud = (R, x, y, z, s, c = '#ffffff', glow = .25) => { for (const [i, k] of [[-.62, .72], [0, 1], [.66, .66]]) R.draw(R.ball, { p: [x + i * s, y + (k - .8) * s * .25, z], s: [s * k * 1.25, s * k * .62, s * k], c, glow, shadow: false }); };
/** Cylindre tendu entre deux points (bras). */
const limb = (R, a, b, w, c) => { const d = [0, 1, 2].map(i => b[i] - a[i]), n = hypot(...d); R.draw(R.cyl, { p: a.map((x, i) => x + d[i] / 2), r: [Math.acos(d[1] / n), Math.atan2(d[0], d[2]), 0], s: [w, n, w], c }); };
const PAPER = ['#ffd23f', '#ff5c8a', '#7c5cff', '#4fd6c2', '#ffffff'];

/* ================================================================ 1. Sumo des bidons */
const LEV = [3.75, 3.15, 2.6], SUM = 1.22, COOL = 1.3; // rayons du ring, distance de contact, recharge
const chutesRing = seed => { const r = rng(seed + '|ring'), a = 6 + r() * 9; return [a, a + 6 + r() * 5]; }; // instants où un anneau tombe
const ringR = (t, many, D) => t < D[0] ? LEV[0] : many || t < D[1] ? LEV[1] : LEV[2]; // à trois ou quatre, le second anneau reste : il faut de la place
const SUNSET = { sky: [.72, .62, .82], ground: [.5, .3, .42], sun: [.66, .52, .38], dir: [.5, 1, .45], fog: '#a765b5', near: 21, far: 40, bg: ['#ffb27d', '#6d45b0'], shadow: 6.5, at: [0, 0, 0] };
/** Morceau d'anneau plein (dessus, bords) centré sur l'origine. */
function sector(ri, ro, h, A, N = 6) {
  const pos = [], nor = [], idx = [], P = (a, r, y) => [sin(a) * r, y, cos(a) * r];
  const quad = (p, n) => { const k = pos.length / 3; for (let i = 0; i < 4; i++) { pos.push(...p[i]); nor.push(...n[i % n.length]); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (let i = 0; i < N; i++) {
    const a = -A / 2 + A * i / N, b = a + A / N;
    quad([P(a, ri, 0), P(b, ri, 0), P(b, ro, 0), P(a, ro, 0)], [[0, 1, 0]]);
    quad([P(a, ro, 0), P(b, ro, 0), P(b, ro, -h), P(a, ro, -h)], [P(a, 1, 0), P(b, 1, 0), P(b, 1, 0), P(a, 1, 0)]);
  }
  for (const s of [-1, 1]) quad([P(s * A / 2, ri, 0), P(s * A / 2, ro, 0), P(s * A / 2, ro, -h), P(s * A / 2, ri, -h)], [[s * cos(A / 2), 0, -sin(A / 2)]]);
  return { pos, nor, idx };
}
/** Le personnage version sumo : un gros bidon qui ballotte, une ceinture, un chignon. */
function bidon(R, o) {
  const C = TEAM[o.w], t = o.t, run = o.run || 0, sw = sin(o.ph || 0) * run, sq = o.sq || 1, q = 1 / Math.sqrt(sq), wb = o.wob || 0, pose = o.pose, peau = '#ffe3cc';
  R.push({ p: [o.p[0], o.p[1] + .65, o.p[2]], r: [o.rx || 0, o.ry, (o.rz || 0) + sw * .13] }); R.push({ p: [0, -.65, 0], s: skin[o.w] ? [1.38, 1.14, 1.38] : [q, sq, q] });
  if (skin[o.w]) { // personnage choisi dans la Party : le même, en version bien nourrie, avec la ceinture
    skin[o.w](R, { p: [0, o.stomp ? abs(o.stomp) * .06 : 0, 0], ry: 0, w: o.w, face: o.face, run, ph: o.ph, t, sq: sq - wb * .2, ring: false, pose: pose === 'dash' ? '' : pose, mood: pose === 'fall' ? 'peur' : pose === 'up' ? 'joie' : pose === 'dash' ? 'fier' : undefined });
    R.draw(R.ring, { p: [0, .4, 0], s: [1.02 * q, 1.3, .98 * q], c: '#fff7ea' }); R.pop(); R.pop(); return;
  }
  for (const k of [-1, 1]) {
    const lift = max(0, sw * k) * .25 + (o.stomp ? max(0, o.stomp * k) * .5 : 0);
    R.draw(R.ball, { p: [.33 * k, .13 + lift, .08 + sw * k * .3], s: [.4, .3, .52], c: peau });
    R.draw(R.ball, { p: [.31 * k, .34 + lift * .6, sw * k * .14], s: [.5, .5, .5], c: C.c });
    const up = pose === 'up' ? 2.7 + sin(t * 10 + k) * .25 : pose === 'fall' ? 1.6 + sin(t * 24 + k * 2) * 1.1 : pose === 'dash' ? -.9 : .55 + sw * k * .6;
    R.push({ p: [.56 * k, 1, .02], r: [-up, 0, (pose === 'fall' ? .9 : .55) * k] });
    R.draw(R.ball, { p: [0, -.16, 0], s: [.27, .5, .27], c: C.c }); R.draw(R.ball, { p: [0, -.42, 0], s: .25, c: peau });
    R.pop();
  }
  R.draw(R.ball, { p: [0, .74, 0], s: [1.3, 1.16, 1.16], c: C.c });
  R.draw(R.ball, { p: [wb * .1, .74 + abs(wb) * .05, .17], s: [1.04 + wb * .16, .94 - wb * .16, 1.02 + wb * .12], c: C.l });  // le ventre
  R.draw(R.ball, { p: [wb * .12, .76, .67 + wb * .05], s: [.1, .12, .06], c: C.d });                                      // le nombril
  R.draw(R.ring, { p: [0, .44, .03], s: [1.34, 1.5, 1.22], c: '#fff7ea' }); R.draw(R.rbox(.4, .34, .1, .05), { p: [0, .33, .6], r: [.25, 0, 0], c: '#fff7ea' });
  if (o.face) {
    R.sprite(o.face, { p: [0, 1.62, .06], s: 1.02, rot: -(o.rz || 0) * .8 + sw * .07, bias: .6 });
    R.draw(R.ball, { p: [0, 2.12, -.1], s: [.3, .26, .3], c: '#2c1b3d' }); R.draw(R.ball, { p: [0, 2.27, -.08], s: [.17, .2, .17], c: '#2c1b3d' });
  }
  R.pop(); R.pop();
}

/** Un robot sumo : ses chutes (instants) et son trajet ne dépendent que de la graine ; les humains le bousculent « pour rire », il revient comme un culbuto. */
function sumoBot(seed, level, w) {
  const D = chutesRing(seed);
  const r = rng(`${seed}|sumo|${w}|${level}`), n = [4, 2, 1][level] + (r() * [3, 3, 1.5][level] | 0), falls = []; // facile 4 à 6 chutes, moyen 2 à 4, difficile 1 (parfois 2)
  for (let i = 0; i < n; i++) falls.push(3.2 + (i + .1 + r() * .55) * 25 / n);
  const p0 = w === 'c' ? PI : 0, dir = r() < .5 ? -1 : 1, f1 = r() * TAU, f2 = r() * TAU, sp = .5 + level * .12;
  const spot = t => { // place sur le ring ; juste avant une chute, il va faire le malin au bord
    const a = p0 + dir * .55 * t * sp + .7 * (sin(t * 1.3 * sp + f1) - sin(f1)); let d = ringR(t, true, D) * (.52 + .16 * sin(t * .9 + f2)); d = lerp(1.9, d, smooth(t / 2.5));
    const f = falls.find(x => t < x + 1.15 && t > x - 1.5); if (f) d = lerp(d, ringR(f, true, D) + .1, smooth((t - f + 1.5) / 1.5)); return [sin(a) * d, cos(a) * d];
  };
  return { falls, spot, score: 10 - n, at: t => 10 - falls.filter(x => x <= t).length };
}

function sumo(stage, { seed, bots = [] }) {
  const R = stage.R, joy = stage.joystick(), side = w => w === 'a' || w === 'c' ? -1 : 1, me = stage.me, ot = stage.other;
  const body = w => ({ w, x: 1.7 * side(w), z: 0, y: 0, vx: 0, vz: 0, vy: 0, r: -side(w) * PI / 2, ph: 0, n: 0, dash: 0, cd: 0, stun: 0, prot: 0, out: 0, joy: 0, hitAt: -9, amp: 0, wasEdge: 0 });
  const M = body(me), Q = body(ot);                 // mon corps (simulé ici) et celui de l'autre (affiché)
  const RB = bots.map(o => Object.assign(body(o.w), { rob: sumoBot(seed, o.level, o.w), lv: o.level, x: 0, z: 1.9 * side(o.w), kx: 0, kz: 0, bx: 0, bz: 0 })), ALL = [M, Q, ...RB];
  let P = null, bot = false, clk = 0, last = -1, T = -9, run = false, ran = false, over = false, bumpAt = 0, dashes = 0, pred = 0, hist = [], hype = 0, camX = 0, camZ = 0, camD = 18, joyOn = true;
  const el = joyOn && stage.root.querySelector('.du-joy'); if (el) el.style.display = '';
  const DROP = chutesRing(seed), rim = t => ringR(t, bots.length > 0, DROP), drops = bots.length ? DROP.slice(0, 1) : DROP;
  const K = kit(stage, teinte(SUNSET, seed), `<div style="${TOP}">${['a', 'b', ...bots.map(o => o.w)].map((w, i, all) => pill(stage, w, 'n' + w, i, all)).join('')}</div>
    <button type="button" class="bim" aria-label="Coup de ventre" style="--k:1;position:absolute;right:18px;bottom:calc(env(safe-area-inset-bottom, 0px) + 40px);width:96px;height:96px;border-radius:50%;pointer-events:auto;touch-action:none;display:grid;place-items:center;font-size:15px;font-weight:900;color:#fff;text-shadow:0 2px 4px rgba(0,0,0,.45);
      background:radial-gradient(circle at 50% 35%, rgba(255,255,255,.35), transparent 60%), radial-gradient(closest-side, #ff7a3d 82%, transparent 84%), conic-gradient(#ffe27a calc(var(--k) * 100%), rgba(20,8,40,.5) 0);box-shadow:0 8px 22px rgba(40,10,60,.45);transition:transform .12s"><span style="text-align:center;line-height:1.05"><span style="font-size:34px;display:block">💥</span>BIDON</span></button>
    <div class="tip" style="${TIP};right:124px;text-align:left">Glisse le pouce pour bouger.<br>Bouton ou petit toucher : coup de ventre !</div>`);
  const F = R && sparks(R), btn = K.q('.bim');
  const jiggle = (b, a) => { b.hitAt = clk; b.amp = a; };

  /* ---- mon coup de ventre */
  function charge(b, dx, dz, foes) {
    if (b.out || b.y > .3 || clk < b.cd || clk < b.stun) return false;
    let n = hypot(dx, dz); if (n < .2) { dx = sin(b.r); dz = cos(b.r); n = 1; } dx /= n; dz /= n;
    const foe = foes.filter(solid).sort((p, q) => hypot(p.x - b.x, p.z - b.z) - hypot(q.x - b.x, q.z - b.z))[0] || foes[0]; // un peu d'aide à la visée quand quelqu'un est presque en face
    const fx = foe.x - b.x, fz = foe.z - b.z, d = hypot(fx, fz) || 1; if (!foe.out && d < 3.4 && (dx * fx + dz * fz) / d > .72) { dx = lerp(dx, fx / d, .6); dz = lerp(dz, fz / d, .6); n = hypot(dx, dz); dx /= n; dz /= n; }
    b.vx = dx * 9.4; b.vz = dz * 9.4; b.r = Math.atan2(dx, dz); b.dash = .21; b.cd = clk + COOL; b.prot = 0; b.hit = false;
    trail(b); return true;
  }
  function trail(b) { F?.add([b.x - sin(b.r) * .6, .5, b.z - cos(b.r) * .6], 9, { v: 1.6, up: 1.2, s: .42, g: -1, c: ['#ffffff', '#ffe9d6'] }); }
  function go() { if (run && charge(M, joy.x, joy.y, [Q, ...RB])) { stage.sfx(++dashes % 4 ? 'whoosh' : 'prout', .8); buzz(12); stage.push(); btn.style.transform = 'scale(.86)'; setTimeout(() => btn.style.transform = '', 120); } }
  let tap = null; const fingers = new Set();
  K.on('pointerdown', e => { e.preventDefault(); go(); }, btn);
  K.on('pointerdown', e => { if (e.target.closest('button,.du-panel')) return; fingers.add(e.pointerId); if (fingers.size > 1) go(); else tap = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now() }; });
  K.on('pointermove', e => { if (tap?.id === e.pointerId && hypot(e.clientX - tap.x, e.clientY - tap.y) > 12) tap = null; });
  for (const t of ['pointerup', 'pointercancel']) K.on(t, e => { fingers.delete(e.pointerId); if (tap?.id === e.pointerId) { if (t === 'pointerup' && performance.now() - tap.at < 220) go(); tap = null; } });
  K.on('keydown', e => { if (e.key === ' ' && !e.repeat) { e.preventDefault(); go(); } }, window);

  /* ---- chocs */
  const solid = b => !b.out && b.y < .8;
  function boing(x, z, f, mine) { // effet visuel du choc, tout de suite sur les deux téléphones
    F?.add([x, .9, z], 14, { c: ['#ffffff', '#ffe27a', '#ff9a5c'], v: 5, up: 3, s: .2, glow: .5, k: 'star' });
    F?.word([x, 2.4, z], ['BOING !', 'PAF !', 'BIDON !', 'BLOUP !'][Math.random() * 4 | 0], mine ? '#ffe27a' : '#ffb0c4', .78);
    stage.sfx('hit', 1); stage.sfx('boom', .45); stage.shake(); hype = 1;
  }
  function take(b, dx, dz, f) { // je reçois un coup : la poussée remplace ma vitesse dans cet axe
    const s = b.vx * -dz + b.vz * dx; b.vx = dx * f - dz * s * .3; b.vz = dz * f + dx * s * .3; b.dash = 0; b.stun = clk + .34; jiggle(b, .34);
  }
  function strike(b, foe) { // celui qui fonce décide du choc, avec une petite marge
    const nx = foe.x - b.x, nz = foe.z - b.z, d = hypot(nx, nz) || 1, v = hypot(b.vx, b.vz) || 1, dx = b.vx / v, dz = b.vz / v;
    if (b.hit || d > SUM + .24 || (nx * dx + nz * dz) / d < .3 || !solid(foe) || foe.prot > clk) return;
    let hx = nx / d + dx, hz = nz / d + dz; const h = hypot(hx, hz); hx /= h; hz /= h; const f = 7.4 + 2 * clamp(T / 30, 0, 1);
    b.hit = true; b.dash = 0; b.vx = -nx / d * 2.6; b.vz = -nz / d * 2.6; jiggle(b, .22); boing((b.x + foe.x) / 2, (b.z + foe.z) / 2, f, b === M);
    if (foe.rob) { shove(foe, hx, hz, f); if (b === M) { buzz(25); if (!bot) stage.send('r', { w: foe.w, d: [r3(hx), r3(hz)], f: r2(f) }); } }
    else if (b === M && !bot) { stage.send('h', { x: r2(M.x), z: r2(M.z), d: [r3(hx), r3(hz)], f: r2(f) }); Q.vx = hx * f; Q.vz = hz * f; pred = clk + .24; jiggle(Q, .34); buzz(25); }
    else { take(foe, hx, hz, f); if (foe === M) buzz([30, 30, 40]); }
  }
  function touch(b, foe, dt) { // simple contact : chacun se pousse chez soi
    const dx = b.x - foe.x, dz = b.z - foe.z, d = hypot(dx, dz) || 1; if (d >= SUM || !solid(foe) || b.y >= .8) return;
    const nx = dx / d, nz = dz / d, k = min(1, 4.6 / (hypot(foe.vx, foe.vz) || 1)), ap = (foe.vx * k - b.vx) * nx + (foe.vz * k - b.vz) * nz, o = (SUM - d) * min(1, dt * 12) * .6;
    b.x += nx * o; b.z += nz * o; if (ap > 0 && b.dash <= 0) { const i = ap * .75 + (ap > 2 ? .8 : 0); b.vx += nx * i; b.vz += nz * i; }
    if (ap > 2.2 && clk - bumpAt > .25) { bumpAt = clk; jiggle(b, .16); stage.sfx('hit', .35); }
  }
  const shove = (o, dx, dz, f) => { o.kx += dx * f * .8; o.kz += dz * f * .8; o.stun = clk + .4; jiggle(o, .4); };
  /** Les robots : même trajet sur les deux téléphones, plus un petit écart élastique quand on les cogne. */
  function robots(dt) {
    for (const o of RB) {
      const t = max(0, T), f = o.rob.falls.findLast(x => x <= t), e = f == null ? 99 : t - f, [x, z] = o.rob.spot(e < 1.15 ? f : t), k = exp(-dt / .25), n = 10 - o.rob.at(t);
      o.kx *= k; o.kz *= k; o.bx = (o.bx + o.kx * dt) * exp(-dt / .35); o.bz = (o.bz + o.kz * dt) * exp(-dt / .35);
      const q = hypot(x + o.bx, z + o.bz), lim = e > 1.15 && q > rim(t) - .15 && !o.rob.falls.some(v => v > t && v < t + 1.5) ? (rim(t) - .15) / q : 1, nx = (x + o.bx) * lim, nz = (z + o.bz) * lim;
      if (dt > 0) { o.vx = clamp((nx - o.x) / dt, -6, 6); o.vz = clamp((nz - o.z) / dt, -6, 6); } o.x = nx; o.z = nz; if (over) o.vx = o.vz = 0;
      if (n > o.n && run) { F?.add([x, .5, z], 14, { c: PAPER, k: 'box', v: 4, up: 5, s: .24, l: 1 }); stage.sfx('slip'); F?.word([x * .8, 1.6, z * .8], 'Oups !', TEAM[o.w].l, .8); } o.n = n;
      if (e < 1.15) { if (!o.out) o.out = clk - e; const d = hypot(x, z) || 1; o.x = x + x / d * 3 * e; o.z = z + z / d * 3 * e; o.y = 3.4 * e - 12 * e * e; }
      else { const y0 = o.y; o.out = 0; o.y = e < 1.75 ? 8 * (1 - ((e - 1.15) / .6) ** 2) : 0; o.prot = e < 3 ? clk + .1 : 0; if (y0 > .1 && !o.y) { jiggle(o, .38); stage.sfx('land', .4); } if (e < 1.8) o.vx = o.vz = 0; }
      o.ph += hypot(o.vx, o.vz) * dt * 3.2; const c = [M, Q].filter(solid).sort((p, q) => hypot(p.x - o.x, p.z - o.z) - hypot(q.x - o.x, q.z - o.z))[0]; // il regarde l'humain le plus proche
      if (c) o.r += wrap(Math.atan2(c.x - o.x, c.z - o.z) - o.r) * (1 - exp(-dt / .15));
      if (run && t > 2 && solid(o) && !(o.prot > clk) && clk > o.cd && clk > o.stun && solid(M) && !(M.prot > clk) && hypot(M.x - o.x, M.z - o.z) < SUM + .12) { // petit coup de bidon à qui le touche : chacun l'applique chez soi
        const dx = M.x - o.x, dz = M.z - o.z, d = hypot(dx, dz) || 1; o.cd = clk + 3.4 - o.lv * .5; take(M, dx / d, dz / d, 3.2 + o.lv * .7); jiggle(o, .25); boing((M.x + o.x) / 2, (M.z + o.z) / 2, 4, false); buzz(25);
      }
    }
  }
  /** Un pas de simulation pour un corps que CE téléphone fait vivre (le mien, ou celui du robot en solo). */
  function step(b, ix, iz, dt, foe, live, more = []) {
    if (b.out) {
      b.vy -= 24 * dt; b.y += b.vy * dt; b.x += b.vx * dt; b.z += b.vz * dt;
      if (clk - b.out > 1.15 && live) { // retour par le ciel, loin de l'autre
        const a = hypot(foe.x, foe.z) > .4 ? Math.atan2(-foe.x, -foe.z) : side(b.w) * PI / 2, d = rim(T) * .45;
        Object.assign(b, { out: 0, x: sin(a) * d, z: cos(a) * d, y: 8, vx: 0, vz: 0, vy: -4, r: a + PI, prot: clk + 2.1, cd: clk + .5, stun: 0, dash: 0 });
      }
      return;
    }
    const n = hypot(ix, iz);
    if (b.y > 0) { b.vy -= 26 * dt; b.y += b.vy * dt; if (b.y <= 0) { b.y = b.vy = 0; jiggle(b, .38); F?.add([b.x, .1, b.z], 10, { v: 3, up: .8, s: .3, c: ['#ffe9c4'] }); stage.sfx('land', 1); if (b === M) buzz(15); } }
    if (b.dash > 0) { b.dash -= dt; for (const o of [foe, ...more]) strike(b, o); if (b.dash <= 0 && !b.hit) { b.vx *= .6; b.vz *= .6; } }
    else if (clk < b.stun) { const k = exp(-dt / .42); b.vx *= k; b.vz *= k; }
    else { const tau = n > .1 ? .2 : .27; b.vx = ease(b.vx, ix * 4.3, dt, tau); b.vz = ease(b.vz, iz * 4.3, dt, tau); if (n > .1) b.r += wrap(Math.atan2(ix, iz) - b.r) * (1 - exp(-dt / .07)); }
    for (const o of [foe, ...more]) touch(b, o, dt);
    b.x += b.vx * dt; b.z += b.vz * dt; b.ph += hypot(b.vx, b.vz) * dt * 3.2;
    if (b.y <= .3 && hypot(b.x, b.z) > rim(T) + .16) {
      b.out = clk; b.vy = 3.4; const v = max(1, hypot(b.vx, b.vz) / 4); b.vx /= v; b.vz /= v; b.dash = 0;
      if (live) { b.n++; stage.sfx('slip'); if (b === M) { buzz([40, 40, 90]); stage.flash(['Oups !', 'Aaaah !', 'Adieu !'][b.n % 3], 900); stage.push(); } else fell(b); }
    }
  }
  function fell(b) { M.joy = clk + 1.3; hype = 1.5; F?.add([b.x, .5, b.z], 22, { c: PAPER, k: 'box', v: 4, up: 5, s: .26, l: 1.2 }); stage.sfx('coin', .8); stage.flash('Dehors !', 900); }
  /** Robot d'entraînement, seulement quand personne n'est en face (partie lancée en solo). */
  function robot(b, dt) {
    const dx = M.x - b.x, dz = M.z - b.z, d = hypot(dx, dz) || 1, e = hypot(b.x, b.z), k = sin(clk * 1.7) * .7; let ix = dx / d - dz / d * k, iz = dz / d + dx / d * k;
    if (e > rim(T) - .9) { ix = -b.x / e; iz = -b.z / e; } else if (solid(M) && d < 2.1 && sin(clk * 5) > .6) charge(b, dx, dz, [M]);
    step(b, ix * .75, iz * .75, dt, M, true);
  }
  /** Le corps de l'autre : position reçue, avancée du retard, rejointe en douceur. */
  function follow(dt) {
    if (!P) return;
    const since = clamp(clk - P.at, 0, .2), x = P.x + P.vx * since, z = P.z + P.vz * since, y = P.o || P.y > .05 ? P.y + P.vy * since : 0;
    if (P.n > Q.n) { if (run) { fell(Q); stage.sfx('slip'); } Q.n = P.n; }
    if (P.o && !Q.out) Q.out = clk; else if (!P.o && Q.out) { Q.out = 0; Q.x = x; Q.z = z; Q.y = y; }
    if (clk < pred && !P.o) { Q.x += Q.vx * dt; Q.z += Q.vz * dt; const k = exp(-dt / .42); Q.vx *= k; Q.vz *= k; } // mon coup vient de partir : je montre déjà son effet
    else if (hypot(x - Q.x, z - Q.z) > 4) { Q.x = x; Q.z = z; }
    else { Q.x = ease(Q.x, x, dt, .06); Q.z = ease(Q.z, z, dt, .06); Q.vx = P.vx; Q.vz = P.vz; }
    const fell0 = Q.y > .2; Q.y = abs(y - Q.y) > 4 ? y : ease(Q.y, y, dt, .04); if (fell0 && Q.y <= .2 && !P.o) { jiggle(Q, .38); stage.sfx('land', .5); }
    Q.r += wrap(P.r - Q.r) * (1 - exp(-dt / .06)); Q.ph += hypot(P.vx, P.vz) * dt * 3.2;
    if (P.d && !Q.dash) trail(Q); Q.dash = P.d; Q.prot = P.p ? clk + .1 : 0; Q.stun = P.s ? clk + .1 : 0;
  }

  /* ---- dessin */
  function drawBody(b, here) {
    if (b.y < -16) return;
    const e = clk - b.hitAt, w = b.amp * exp(-e * 5) * cos(e * 24), edge = !b.out && b.y < .1 && hypot(b.x, b.z) > rim(T) - .3, v = hypot(b.vx, b.vz), win = over && b.n <= min(...ALL.map(o => o.n));
    const pose = b.out || b.y > .3 ? 'fall' : edge ? 'fall' : b.dash > 0 ? 'dash' : win || clk < b.joy ? 'up' : '';
    const stomp = T < 0 && T > -8 ? sin(clk * 4.2 + side(b.w)) : 0, hop = win ? abs(sin(clk * 7)) * .35 : clk < b.joy ? abs(sin(clk * 9)) * .25 : 0;
    const spin = b.out ? (clk - b.out) * 8 : 0;
    if (b.prot > clk && !b.out) R.draw(R.ball, { p: [b.x, b.y + 1, b.z], s: 2.5 + sin(clk * 9) * .1, c: '#bff3ff', a: .3, glow: .5 });
    if (b === M && !b.out && b.y < 2 && !over) R.sprite(R.text('▼', { color: '#ffe27a' }), { p: [b.x, b.y + 2.75 + sin(clk * 5) * .08, b.z], s: .5, bias: 3 });
    bidon(R, { p: [b.x, b.y + hop, b.z], ry: over ? b.r + wrap(-b.r) * min(1, (clk - over) * 3) : b.r, rx: spin || (b.dash > 0 ? .5 : clk < b.stun ? -.45 : min(.22, v * .05)), rz: stomp * .22 + (edge ? sin(clk * 15) * .16 : 0), stomp, w: b.w, face: bot && b === Q ? R.emoji('🤖') : stage.face(b.w), run: b.y > .1 ? 0 : min(1, v / 3.5), ph: b.ph, t: clk, pose, sq: 1 - w * .55 + sin(clk * 3 + side(b.w)) * .012, wob: w * 2 + sin(b.ph * 2) * min(1, v / 4) * .16 });
    if (clk < b.stun && !b.out) for (let i = 0; i < 3; i++) R.draw(R.star, { p: [b.x + sin(clk * 9 + i * 2.1) * .6, b.y + 2.35, b.z + cos(clk * 9 + i * 2.1) * .6], r: [0, clk * 5, 0], s: .28, c: '#ffe27a', glow: .6, shadow: false });
    if (!here && b === Q && !bot) R.sprite(R.emoji('💤'), { p: [b.x + .5, b.y + 2.5 + sin(clk * 2) * .1, b.z], s: .7, bias: 3 });
  }
  const FANS = ['🐸', '🐼', '🐷', '🐱', '🐻', '🐰', '🐵'];
  function scene(dt) {
    const rr = rim(T);
    R.draw(R.cyl, { p: [0, -.4, 0], s: [LEV[2] * 2, .8, LEV[2] * 2], c: '#f3cd92' });
    R.draw(R.disc, { p: [0, .006, 0], s: 2.1, c: '#f8dcae', shadow: false }); R.draw(R.disc, { p: [0, .012, 0], s: 1.86, c: '#f3cd92', shadow: false });
    for (const k of [-1, 1]) R.draw(R.box, { p: [.45 * k, .012, 0], s: [.12, .02, .95], c: '#fffaf0', shadow: false });
    R.draw(R.cone, { p: [0, -5.3, 0], r: [PI, 0, 0], s: [LEV[2] * 1.9, 9.2, LEV[2] * 1.9], c: '#8a5a72', shadow: false });
    for (let l = 0; l < 2; l++) { // les deux anneaux qui tombent l'un après l'autre
      const g = R.geo('sumo' + l, () => sector(LEV[l + 1], LEV[l], .5, TAU / 12)), at = drops[l] ?? 99, w = at - T; if (T - at > 2) continue;
      for (let i = 0; i < 12; i++) {
        const q = max(0, T - at - (i * 5 % 12) * .035), blink = w > 0 && w < 1.8 && sin(w * 22) > 0;
        R.draw(g, { p: [0, -13 * q * q + (w > 0 && w < 1.8 ? rnd(.025) : 0), 0], r: [q * .25, i * TAU / 12, q * .3], c: blink ? '#ff5b4a' : i % 2 ? '#efbd78' : '#f8d8a4', glow: blink ? .5 : 0 });
      }
    }
    const nb = Math.round(rr * 7.4); // bottes de paille du bord
    for (let i = 0; i < nb; i++) { const a = (i + .5) / nb * TAU; R.draw(R.rbox(.74, .24, .24, .11), { p: [sin(a) * (rr - .06), .05, cos(a) * (rr - .06)], r: a, c: i % 2 ? '#e0a043' : '#cf8b32' }); }
    // public sur son nuage, soleil, portique et lampions
    hype = max(0, hype - dt); const jmp = .1 + min(1, hype) * .7 + (over ? .5 : 0);
    R.draw(R.ball, { p: [0, -.6, -9.5], s: [8.4, 8.4, .4], c: '#ffe08f', glow: 1, shadow: false });
    cloud(R, -1.7, -.9, -5.6, 2.3, '#ffe4e8'); cloud(R, 1.7, -.8, -5.8, 2.3, '#ffe4e8');
    FANS.forEach((f, i) => R.sprite(R.emoji(f), { p: [(i - 3) * .98, .55 + (i % 2) * .3 + abs(sin(clk * (5 + i % 3) + i)) * jmp, -5.3 - (i % 2) * .5], s: .95, rot: sin(clk * 4 + i) * .12 }));
    for (const k of [-1, 1]) { R.draw(R.cyl, { p: [k * 2.6, .6, -7.4], s: [.34, 6, .34], c: '#e2453c', shadow: false }); }
    R.draw(R.rbox(7, .42, .5, .16), { p: [0, 3.55, -7.4], c: '#3a2350', shadow: false }); R.draw(R.box, { p: [0, 2.8, -7.4], s: [5.7, .28, .3], c: '#e2453c', shadow: false });
    for (let i = 0; i < 5; i++) { const x = (i - 2) * 1.12, y = 2.15 - (i % 2) * .18 + sin(clk * 1.6 + i) * .05; R.draw(R.ball, { p: [x, y, -7.2], s: [.55, .66, .55], c: i % 2 ? '#ff8a4c' : '#ffd23f', glow: .65, shadow: false }); R.draw(R.box, { p: [x, y + .4, -7.2], s: [.24, .1, .24], c: '#3a2350', shadow: false }); }
    const dr = sin(clk * .25) * .6;
    for (const [x, y, z, s] of [[-3.4, -5, 4.5, 2.6], [3.6, -6, 3.2, 3], [-4.6, -7, -1, 3.2], [4.8, -5.5, -3, 2.8], [.6, -8, 6.6, 3.4], [-2.2, -9, 9, 3], [3.2, -9.5, 9.5, 3]]) cloud(R, x + dr * (s > 2.9 ? 1 : -1), y, z, s, '#f7bcd8', .6);
  }

  const game = {
    frame(dt, t, running) {
      clk += dt; run = running;
      if (running) {
        if (!ran) { ran = true; bot = !P; if (bot) Q.n = 0; const m = recall('sumo', stage, t); if (m) { M.n = m.v; last = m.t; } }
        if (last > 0 && t - last > 2 && !bot) { M.n++; M.out = clk; M.vx = M.vz = 0; M.y = 0; M.vy = 3; stage.flash('Sieste = chute !', 1300); } // absence : une chute, pas plus
        for (const [i, at] of drops.entries()) { if (last < at - 1.8 && t >= at - 1.8 && t < at) { stage.flash('Ça rétrécit !', 1000); stage.sfx('bad', .5); } if (last < at && t >= at && t < at + 1) { stage.sfx('boom', .7); stage.shake(); } }
        last = T = t; keep('sumo', stage, t, M.n); if (t > 4.5) K.q('.tip').style.opacity = 0;
        for (let k = Math.ceil(dt / .017), i = 0; i < k; i++) { step(M, joy.x, joy.y, dt / k, Q, true, RB); if (bot) robot(Q, dt / k); }
        hist.push([clk, M.x, M.z]); while (hist[0][0] < clk - .5) hist.shift();
        if (M.dash > 0) F?.add([M.x, .3, M.z], 1, { v: .5, up: .5, s: .3, g: 0, l: .35, c: ['#ffffff'] });
      } else if (ran && t > 0) {
        if (!over) { over = clk; if (M.n <= min(...ALL.map(o => o.n))) F?.add([M.x, 1.5, M.z], 40, { c: PAPER, k: 'box', v: 4, up: 6, s: .26, l: 1.8 }); stage.sfx(M.n < Q.n ? 'win' : 'goal'); btn.style.opacity = 0; }
        step(M, 0, 0, dt, { x: 99, z: 0, vx: 0, vz: 0, y: 0, out: 1 }, M.out > 0 && clk - M.out > 1.15); if (bot) step(Q, 0, 0, dt, { x: 99, z: 0, vx: 0, vz: 0, y: 0, out: 1 }, Q.out > 0 && clk - Q.out > 1.15);
      } else if (!ran) T = t;
      if (!bot) follow(dt);
      robots(dt);
      btn.style.setProperty('--k', clamp(1 - (M.cd - clk) / COOL, 0, 1).toFixed(2));
      for (const o of ALL) K.set('.n' + o.w, RB.length ? `${o.n} 💫` : `${o.n} chute${o.n > 1 ? 's' : ''}`);
      if (!R) return;
      const mx = M.out ? 0 : M.x, mz = M.out ? 0 : M.z; camX = ease(camX, mx * .16, dt, .4); camZ = ease(camZ, mz * .12, dt, .4); camD = ease(camD, over ? 15 : T < 0 ? 17.4 : 13.6 + rim(T) * 1.25, dt, .6);
      K.env(); R.cam = { pos: [camX * 1.6, camD * .74, camZ + camD * .68], look: [camX, -.1, camZ + .25], fov: 50 };
      R.begin(); scene(dt); drawBody(M, true); drawBody(Q, bot || stage.here()); for (const o of RB) drawBody(o, true); F.draw(dt); R.end();
    },
    state: () => ({ x: r2(M.x), z: r2(M.z), y: r2(M.y), vx: r2(M.vx), vz: r2(M.vz), vy: r2(M.vy), r: r2(wrap(M.r)), n: M.n, o: M.out ? 1 : 0, d: M.dash > 0 ? 1 : 0, p: M.prot > clk ? 1 : 0, s: M.stun > clk ? 1 : 0 }),
    recv(p, age) { P = p; P.at = clk - age; if (!ran) { Q.x = p.x; Q.z = p.z; Q.r = p.r; } },
    event(type, h) {
      if (type === 'r') { const o = RB.find(x => x.w === h.w); if (o) { shove(o, h.d[0], h.d[1], h.f); stage.sfx('hit', .6); } return; }
      if (type !== 'h' || !run || M.out || M.prot > clk || M.y > .8) return;
      if (hist.length && min(...hist.map(p => hypot(p[1] - h.x, p[2] - h.z))) > SUM + .8) return; // j'étais vraiment ailleurs : esquivé
      const f = M.hit && clk - M.hitAt < .3 ? h.f * .8 : h.f; // choc de face : les deux reculent
      take(M, h.d[0], h.d[1], f); boing(M.x - h.d[0] * .6, M.z - h.d[1] * .6, f, false); buzz([30, 30, 40]); stage.push();
    },
    score: () => max(0, 10 - M.n), done: () => false,
    dispose() { K.off(); },
  };
  game.dbg = { M, Q, RB, go, joy }; // pour les essais
  return game;
}

/* ================================================================ 2. La corde du géant */
const DUR = 40, STEP = 1 / 120, AIR = .52, HIGH = 1.3, CLEAR = .48, PR = 2.65, ANG = { a: -.42, b: .42, c: -1.12, d: 1.12 }, HALF = .085, TURN = .7;
const SWEET = { sky: [.72, .74, .88], ground: [.52, .4, .46], sun: [.56, .5, .42], dir: [.4, 1, .5], fog: '#bfe6ff', near: 20, far: 46, bg: ['#58b7ff', '#ffd6ea'], shadow: 5.6, at: [0, 0, 0] };
/** Tout le parcours de la barre, calculé une fois avec la graine : même angle au même instant des deux côtés. */
export function plan(seed) {
  const r = rng(seed + '|saut'), want = [], hi = [], todo = ['r', 'h', 'r', 'h', r() < .5 ? 'r' : 'h'].map(k => [r(), k]).sort((x, y) => x[0] - y[0]);
  let c = 4.5 + r() * 4; for (const [, k] of todo) { if (k === 'r') { if (c < 36) want.push(c); c += 3.8 + r() * 1.6; } else { const l = 4.6 + r() * 2.6; if (c < 33) hi.push([c + 1.2, c + 1.2 + l]); c += l + 2.4 + r() * 1.4; } } // demi-tours et nattes, dans un ordre et à des moments tirés au sort
  const v1 = 2.4 + r() * .45, v2 = .17 + r() * .05;
  const N = Math.ceil((DUR + 3) / STEP), TH = new Float64Array(N + 1), rev = [];
  let a = PI, dir = r() < .5 ? -1 : 1, v = 0, turn = -1, k = 0;
  for (let i = 0; i <= N; i++) {
    const t = i * STEP, h = hi.findIndex(x => t > x[0] - 1.2 && t < x[1]); TH[i] = a;
    const goal = t > DUR ? 0 : h >= 0 ? 3.6 + min(h, 1) * .9 : v1 + v2 * t; v += (goal - v) * (t > DUR ? .03 : .0165);
    // demi-tour : seulement quand la barre va s'arrêter derrière le géant, jamais sur quelqu'un
    if (turn < 0 && k < want.length && t >= want[k] && cos(a + dir * v * TURN / 4) < -.97) { turn = t; rev.push(t); }
    let f = 1; if (turn >= 0) { f = 1 - 2 * (t - turn) / TURN; if (f <= -1) { dir = -dir; turn = -1; k++; f = 1; } }
    a += dir * v * f * STEP;
  }
  return { TH, rev, hi, angle: t => { const x = clamp(t, 0, DUR + 3) / STEP, i = min(N - 1, x | 0); return TH[i] + (TH[i + 1] - TH[i]) * (x - i); }, high: t => { let e = 0; for (const [p, q] of hi) e = max(e, min(clamp((t - p) / .9, 0, 1), clamp((q + .6 - t) / .6, 0, 1))); return e; } };
}
const arc = a => a <= 0 || a >= AIR ? 0 : 4 * HIGH * (a / AIR) * (1 - a / AIR);
/** Hauteur des pieds et accroupissement, déduits des instants (j saut, c saut coupé, d baisse, u relève) : l'autre rejoue exactement mon geste. */
const yAt = (m, t) => m.c > m.j && t > m.c ? (t - m.j > AIR ? 0 : max(0, arc(m.c - m.j) - 16 * (t - m.c))) : arc(t - m.j);
const lowAt = (m, t) => t >= m.d + .03 && t <= m.u && yAt(m, t) < .15;
const sec = n => n.toFixed(1).replace('.', ',') + ' s';

/** Un robot sauteur : ses gestes et l'instant où il se fait percuter viennent de la graine ; la barre est alors vraiment sur lui. */
function sautBot(seed, level, w, B = plan(seed)) {
  const r = rng(`${seed}|corde|${w}|${level}`), goal = [6, 15, 27][level] + r() * [9, 12, 12.4][level], acts = []; let out = DUR, p = wrap(B.angle(0) - ANG[w]);
  for (let t = STEP; t < DUR; t += STEP) {
    const a = wrap(B.angle(t) - ANG[w]), b = wrap(a + PI), low = p * a <= 0 && abs(a) < 1, high = wrap(p + PI) * b <= 0 && abs(b) < 1 && B.high(t) > .75; p = a; if (!low && !high) continue;
    const z = (r() - .5) * .1, end = t >= goal; if (end) out = r3(t - .02);
    if (low) acts.push(end ? { k: 'j', t: t + (r() < .5 ? -.72 : .05) } : { k: 'j', t: t - AIR / 2 + z }); else if (!end) acts.push({ k: 'd', t: t - .24 + z, u: t + .26 });
    if (end) break;
  }
  return { acts, score: out, at: t => clamp(t, 0, out) };
}

function saut(stage, { seed, bots = [] }) {
  const R = stage.R, B = plan(seed), me = stage.me, ot = stage.other, body = w => ({ w, j: -9, c: -9, d: -9, u: -9, o: 0, s: 1, y: 0, sq: 1, seen: -9, landAt: -9 });
  const M = body(me), Q = body(ot), RB = bots.map(o => Object.assign(body(o.w), { rob: sautBot(seed, o.level, o.w, B) })), ALL = [M, Q, ...RB]; let alone = true, T = -9, clk = 0, at = 0, run = false, ran = false, over = 0, buf = -9, hold = null, air = false, passL = 0, passH = 0, nextTalk = 0, prevSide = {}, kick = 0;
  const jr = stage.root.querySelector('.du-joy'); if (jr) jr.style.display = 'none'; // le joystick d'un mini-jeu précédent ne sert pas ici
  const K = kit(stage, teinte(SWEET, seed), `<div style="${TOP}">${['a', 'b', ...bots.map(o => o.w)].map((w, i, all) => pill(stage, w, 'n' + w, i, all)).join('')}</div><div class="tip" style="${TIP}">Touche : tu sautes la canne en sucre.<br>Glisse vers le bas : tu passes sous la natte.</div>`);
  const F = R && sparks(R), place = w => [sin(ANG[w]) * PR, 0, cos(ANG[w]) * PR], now = () => T + (performance.now() - at) / 1000;
  const talk = [...B.rev.map(t => [t - 1.1, 'Demi-tour !']), ...B.hi.map(h => [h[0] - 1.3, 'Baisse-toi !']), ...B.hi.map(h => [h[1] + .5, 'Plus vite !'])].sort((x, y) => x[0] - y[0]);

  /* ---- gestes */
  function jump() {
    if (!run || M.o) return; const t = now();
    if (yAt(M, t) > 0) { buf = t; return; }
    M.u = min(M.u, t); M.j = t; M.c = -9; buf = -9; air = true; M.snd = false; stage.push();
  }
  function duck() { if (!run || M.o) return; const t = now(); if (yAt(M, t) > 0 && M.c < M.j) M.c = t; M.d = t; M.u = 999; buf = -9; stage.sfx('tick', .7); stage.push(); }
  const rise = () => { if (M.u === 999) { M.u = max(now(), M.d + .5); stage.push(); } };
  K.on('pointerdown', e => { if (hold || e.target.closest('button,.du-panel')) return; hold = { id: e.pointerId, y: e.clientY, low: false }; jump(); });
  K.on('pointermove', e => { if (hold?.id !== e.pointerId) return; if (!hold.low && e.clientY - hold.y > 20) { hold.low = true; duck(); } else if (e.clientY < hold.y) hold.y = e.clientY; });
  for (const t of ['pointerup', 'pointercancel']) K.on(t, e => { if (hold?.id === e.pointerId) { hold = null; rise(); } });
  K.on('keydown', e => { if (e.repeat) return; if (e.key === ' ' || e.key === 'ArrowUp') { e.preventDefault(); jump(); } if (e.key === 'ArrowDown') duck(); }, window);
  K.on('keyup', e => { if (e.key === 'ArrowDown') rise(); }, window);

  /** Prochain passage sur la place `w` : { in: secondes, high }. */
  function next(w, t, far = .5) { let p = wrap(B.angle(t) - ANG[w]), q = wrap(p + PI); for (let s = .02; s < far; s += .02) { const a = wrap(B.angle(t + s) - ANG[w]), b = wrap(a + PI); if (p * a <= 0 && abs(a) < 1) return { in: s, high: false }; if (q * b <= 0 && abs(b) < 1 && B.high(t + s) > .75) return { in: s, high: true }; p = a; q = b; } return null; }
  /** Vérifie tout ce qui s'est passé entre deux images, pas à pas : même résultat à 30 ou 120 images/s, et même après une absence. */
  function check(from, to) {
    for (let t = from; t < to; t += STEP) {
      const a = wrap(B.angle(t) - ANG[me]), b = wrap(a + PI), y = yAt(M, t);
      if (abs(a) < HALF && y < CLEAR) return bam(t, wrap(B.angle(t + .01) - B.angle(t - .01)) < 0 ? -1 : 1);
      if (abs(b) < HALF && B.high(t) > .75 && !lowAt(M, t)) return bam(t, wrap(B.angle(t + .01) - B.angle(t - .01)) < 0 ? -1 : 1);
      if (prevSide.a * a < 0 && abs(a) < 1) passed(y, false); if (prevSide.b * b < 0 && abs(b) < 1 && B.high(t) > .75) passed(y, true);
      prevSide = { a, b };
    }
  }
  function passed(y, high) {
    if (high) passH++; else passL++;
    stage.sfx('whoosh', .5); const p = place(me);
    if (!high && y < .75) { F?.word([p[0], 2.6, p[2]], 'Ouf !', '#a8ffce', .7); stage.sfx('coin', .4); } else F?.add([p[0], .3, p[2]], 5, { c: ['#ffffff', '#ffe27a'], k: 'star', s: .2, v: 2, glow: .5 });
  }
  function bam(t, s) {
    M.o = r3(max(.1, t)); M.s = s; M.seen = clk; kick = clk; stage.sfx('boom', 1); stage.sfx('slip'); stage.shake(); stage.flash(['BOÏNG !', 'Et hop !', 'Bon vol !'][Math.random() * 3 | 0], 1000); buzz([60, 40, 120]);
    const p = place(me); F?.add([p[0], .9, p[2]], 24, { c: PAPER, k: 'star', v: 5, up: 4, s: .3, glow: .4, l: .8 }); stage.push(); setTimeout(() => stage.closed || stage.sfx('land', 1), 480);
  }

  function gone(m) { // quelqu'un d'autre s'envole
    m.told = true; m.seen = kick = clk; if (!M.o && run && !m.rob) stage.flash('Bon voyage !', 1000); stage.sfx('hit', m.rob ? .6 : 1); stage.sfx('slip'); const p = place(m.w); F?.add([p[0], .9, p[2]], 20, { c: PAPER, k: 'star', v: 5, up: 4, s: .3, glow: .4, l: .8 });
  }

  /* ---- dessin */
  function person(m, eye, fwd, up) {
    const w = m.w, p = place(w), t = T, face = stage.face(w), ry = ANG[w] * .4;
    if (m.o) { // la personne s'envole : la mienne s'écrase sur l'écran, l'autre finit en étoile dans le ciel
      const e = clk - m.seen, mine = m === M;
      if (mine && e < 2.3) {
        const k = smooth(e / .5), g = max(0, e - .75), q = [0, 1, 2].map(i => eye[i] + fwd[i] * 3.1 - up[i] * (.62 + g * g * 1.6)), z = p.map((x, i) => lerp(x, q[i], k) + (i === 1 ? sin(k * PI) * 2.2 : 0));
        drawPerso(R, { p: z, ry: e < .5 ? e * 16 : 0, tilt: e < .5 ? [e * 9, e * 6 * m.s] : [-.7, sin(g * 9) * .06], w, face, t: clk, pose: e < .5 ? 'fall' : 'up', sq: e > .5 ? 1 - .3 * exp(-(e - .5) * 5) * cos((e - .5) * 22) : 1, s: lerp(1.2, .95, k) }); return;
      }
      if (!mine && e < 1.5) {
        const k = e / 1.05; if (k < 1) drawPerso(R, { p: [p[0] + m.s * 4 * k, 7.5 * k - 1.2 * k * k, p[2] - 22 * k], ry: e * 14, tilt: [e * 11, e * 8], w, face, t: clk, pose: 'fall', s: 1.2 });
        else { if (!m.ding) { m.ding = true; stage.sfx('star'); } const j = (e - 1.05) / .45; R.draw(R.star, { p: [p[0] + m.s * 4, 6.3, p[2] - 22], r: [0, 0, j * 3], s: 3.4 * sin(j * PI), c: '#fff7c2', glow: 1, shadow: false }); } return;
      }
      // ensuite, au premier rang sur un petit nuage
      const s = min(1, (e - (mine ? 2.3 : 1.5)) * 4), x = { a: -1.3, b: 1.3, c: -.46, d: .46 }[w], z = m.rob ? 6.3 : 5.2, y = (m.rob ? -1.75 : -1.25) + sin(clk * 1.8 + x) * .1; cloud(R, x, y - .15, z, (m.rob ? .7 : 1.05) * s);
      drawPerso(R, { p: [x, y + .05, z], ry: PI + x * .25, w, face, t: clk, s: (m.rob ? .62 : .85) * s, pose: over ? 'up' : '' });
      for (let i = 0; i < 3; i++) R.draw(R.star, { p: [x + sin(clk * 5 + i * 2.1) * .5, y + (m.rob ? 1.3 : 1.75), z + cos(clk * 5 + i * 2.1) * .5], s: .2 * s, c: '#ffe27a', glow: .6, shadow: false }); return;
    }
    const y = m === M ? yAt(m, t) : m.y, low = m === M ? lowAt(m, t) : m.low, e = clk - m.landAt, win = over || t > DUR;
    m.sq = ease(m.sq, low ? .5 : y > 0 ? 1.12 : 1, m.dt, .03); const sq = m.sq - (low ? 0 : .3 * exp(-e * 9) * cos(e * 26)), n = run && !win && next(w, t, .42);
    R.draw(R.disc, { p: [p[0], .012, p[2]], s: 1.5, c: TEAM[w].l, shadow: false }); R.draw(R.disc, { p: [p[0], .018, p[2]], s: 1.22, c: '#fff3e0', shadow: false });
    drawPerso(R, { p: [p[0], y + (win ? abs(sin(clk * 8)) * .4 : 0), p[2]], ry, w, face, t: clk, run: y > 0 ? .6 : 0, ph: 1.2, sq, s: 1.2, pose: win || y > .25 ? 'up' : n && n.in < .25 ? 'fall' : '' });
    if (m === M && !win) {
      if (n && (n.high ? passH < 2 : passL < 2)) R.sprite(R.text(n.high ? 'GLISSE ↓' : 'TOUCHE !', { color: n.high ? '#ffb05c' : '#ffe27a' }), { p: [p[0] * .8, 3.15, p[2]], s: .8 + sin(clk * 24) * .06, bias: 9 });
      else R.sprite(R.text('▼', { color: TEAM[w].l }), { p: [p[0], y + 2.55 * (low ? .65 : 1) + sin(clk * 5) * .07, p[2]], s: .45, bias: 3 });
    }
  }
  function giant(t) {
    const a = B.angle(t), e = B.high(t), heat = clamp(t / DUR, 0, 1), end = t > DUR, warn = B.rev.some(x => t > x - 1.1 && t < x + .2), c = mix(mix('#79d66f', '#ff7a4a', heat * heat), '#ff5a3c', warn ? .5 + .5 * sin(clk * 20) : 0), l = mix(c, '#ffffff', .45), st = sin(clk * (5 + heat * 8));
    const laugh = kick && clk - kick < 1.4;
    R.push({ r: [end ? .12 * sin(clk * 3) : 0, a, end ? .16 * sin(clk * 2.3) : st * .035] });
    for (const k of [-1, 1]) {
      R.draw(R.ball, { p: [.5 * k, .16 + max(0, st * k) * .16, .12], s: [.66, .36, .86], c: mix(c, '#20401f', .25) });
      limb(R, [.8 * k, 1.72, .3], [.22 * k, .66, 1.12], .34, c); R.draw(R.ball, { p: [.8 * k, 1.72, .28], s: .5, c }); R.draw(R.ball, { p: [.2 * k, .62, 1.1], s: .46, c: l });  // bras vers la canne
      R.draw(R.ball, { p: [.27 * k, 2.86, .52], s: end ? [.42, .42, .3] : [.36, .44, .3], c: '#ffffff' }); R.draw(R.ball, { p: [(.25 + (end ? sin(clk * 9) * .05 : 0)) * k, 2.84 + (end ? cos(clk * 9) * .06 : 0), .66], s: .17, c: '#2a1838' });
      R.draw(R.rbox(.42, .1, .14, .05), { p: [.28 * k, 3.13 + (laugh ? .1 : 0), .6], r: [0, 0, (laugh ? .2 : -.35 - heat * .25) * -k], c: '#d96a1e' });
      R.draw(R.ball, { p: [.7 * k, 2.72, 0], s: [.26, .38, .2], c: l }); R.draw(R.cone, { p: [.34 * k, 3.42, 0], r: [0, 0, -.35 * k], s: [.24, .42, .24], c: '#fff3d6' });
    }
    R.draw(R.ball, { p: [0, 1.2, 0], s: [1.95, 2.1, 1.8], c }); R.draw(R.ball, { p: [0, 1.1, .2], s: [1.5, 1.6, 1.6], c: l }); R.draw(R.ring, { p: [0, .62, 0], s: [1.98, 2, 1.86], c: '#7c5cff' });
    R.draw(R.ball, { p: [0, 2.72, 0], s: [1.4, 1.34, 1.24], c }); R.draw(R.ball, { p: [0, 2.68, .68], s: [.32, .28, .3], c: mix(c, '#ff6a6a', .5) });
    R.draw(R.ball, { p: [0, 2.42, .52], s: laugh || warn ? [.56, .4, .3] : [.5, .16, .28], c: '#5a1830' }); for (const k of [-1, 1]) R.draw(R.box, { p: [.13 * k, 2.5, .66], s: [.1, .1, .05], c: '#ffffff' });
    for (let i = 0; i < 9; i++) R.draw(R.cyl, { p: [0, .32, 1.02 + i * .28], r: [PI / 2, 0, 0], s: [.32, .282, .32], c: i % 2 ? '#ffffff' : '#ff3f5f', glow: .12 }); R.draw(R.ball, { p: [0, .32, 3.5], s: .5, c: '#ff3f5f', glow: .12 }); // la canne en sucre
    const n = 10; R.draw(R.ball, { p: [0, 3.4, -.14], s: .55 * (1 - e * .45), c: '#ff9d2e' });                               // la natte, roulée en chignon ou lancée
    if (e > .02) { for (let i = 0; i < n; i++) { const k = i / (n - 1), z = -.45 - k * 3 * e, y = lerp(3.1, 1.66, smooth(k * 3.2 * max(e, .3))); R.draw(R.ball, { p: [sin(i * 1.9 + clk * 10) * .035, y, z], s: [.42, .38, .42], c: i % 2 ? '#ff9d2e' : '#ffbe4d', glow: .12 }); } R.draw(R.heart, { p: [0, 1.66, -.5 - 3.1 * e], r: [0, 0, clk * 6], s: .5, c: '#4aa8ff', glow: .25 }); }
    R.pop();
    if (end) for (let i = 0; i < 4; i++) R.draw(R.star, { p: [sin(clk * 5 + i * PI / 2) * 1.1, 3.9, cos(clk * 5 + i * PI / 2) * 1.1], s: .36, c: '#ffe27a', glow: .6, shadow: false });
    const w = B.rev.find(x => t > x - 1.1 && t < x + .1); if (w) R.sprite(R.text('⇄', { color: '#ffffff' }), { p: [0, 4.5, 0], s: 1.3 + sin(clk * 20) * .1, bias: 9 });
    else if (B.hi.some(h => t > h[0] - 1.3 && t < h[0] + .6)) R.sprite(R.text('↓', { color: '#ffb05c' }), { p: [0, 4.6 - abs(sin(clk * 8)) * .3, 0], s: 1.4, bias: 9 });
  }
  const r0 = rng('gateau'), DOTS = Array.from({ length: 26 }, () => { const a = r0() * TAU, d = 1.2 + r0() * 2.1; return [sin(a) * d, cos(a) * d, r0() * TAU, r0() * 5 | 0]; });
  function cake() {
    R.draw(R.cyl, { p: [0, -.2, 0], s: [7, .4, 7], c: '#ffe8c6' }); R.draw(R.cyl, { p: [0, -.28, 0], s: [7.16, .4, 7.16], c: '#ff9ec2' });
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, h = .5 + (i * 7 % 5) * .13; R.draw(R.rbox(.62, 1.2, .3, .15), { p: [sin(a) * 3.5, -.12 - h / 2, cos(a) * 3.5], r: a, s: [1, h, 1], c: '#ff9ec2' }); }
    R.draw(R.cyl, { p: [0, -1.1, 0], s: [6.7, 1.5, 6.7], c: '#f0bd7c' }); R.draw(R.cyl, { p: [0, -1.15, 0], s: [6.76, .22, 6.76], c: '#fff7ec' });
    R.draw(R.cyl, { p: [0, -2.6, 0], s: [9, 1.7, 9], c: '#ffc7dc' }); R.draw(R.cyl, { p: [0, -1.78, 0], s: [9.1, .2, 9.1], c: '#fff7ec' }); R.draw(R.cyl, { p: [0, -3.7, 0], s: [12.5, .3, 12.5], c: '#8fcdf2' });
    for (const [x, z, r, c] of DOTS) R.draw(R.rbox(.24, .06, .08, .03), { p: [x, .02, z], r, c: PAPER[c], shadow: false });
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + .22, f = abs(wrap(a)); if (f < .75) continue; R.draw(R.ball, { p: [sin(a) * 3.28, .14, cos(a) * 3.28], s: [.36, .4, .36], c: i % 2 ? '#ff3b55' : '#ffffff' }); }
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; R.draw(R.ball, { p: [sin(a) * 4.2, -1.6, cos(a) * 4.2], s: .55, c: i % 2 ? '#ffffff' : '#ff6f9c' }); }
    for (let i = 0; i < 5; i++) { const a = PI + (i - 2) * .3, x = sin(a) * 4.1, z = cos(a) * 4.1, f = 1 + sin(clk * 13 + i * 2) * .14; R.draw(R.cyl, { p: [x, -.7, z], s: [.24, 2, .24], c: PAPER[i] }); R.draw(R.ball, { p: [x, .52, z], s: [.22, .42 * f, .22], c: '#ffc93f', glow: 1, shadow: false }); }
    const d = sin(clk * .3) * .5; for (const [x, y, z, s] of [[-4.4, 1.2, -9, 2.6], [4.2, 3.4, -11, 3], [-3, -5.5, 5.5, 2.6], [3.4, -6, 4.6, 2.8], [-5, -4, -4, 3], [5.4, -4.5, -5, 3], [0, -7, 8, 3.2], [-1.4, 6.4, -13, 2.4]]) cloud(R, x + d, y, z, s);
  }

  return {
    frame(dt, t, running) {
      clk += dt; for (const m of ALL) m.dt = dt; let from = ran ? T : 0;
      if (running) {
        const first = !ran; ran = true; run = true; T = t; at = performance.now();
        if (first) { const m = recall('saut', stage, t); if (m) { from = m.t; if (m.v) Object.assign(M, m.v, { seen: clk - 9 }); } const a = wrap(B.angle(from) - ANG[me]); prevSide = { a, b: wrap(a + PI) }; }
        if (!M.o && from < DUR) check(max(0, from), min(t, DUR));
        for (; nextTalk < talk.length && t >= talk[nextTalk][0]; nextTalk++) if (t - talk[nextTalk][0] < .5) { stage.flash(talk[nextTalk][1], 1000); stage.sfx(talk[nextTalk][1][0] === 'P' ? 'go' : 'bad', .5); }
        keep('saut', stage, t, M.o ? { o: M.o, s: M.s } : null);
        const y = yAt(M, t); if (air && !M.snd && t - M.j > .07) { M.snd = true; if (M.c < M.j) { stage.sfx('jump', .9); buzz(8); } }
        if (air && y <= 0 && t - M.j > .05) { air = false; if (!M.o) { M.landAt = clk; stage.sfx('land', .5); const p = place(me); F?.add([p[0], .1, p[2]], 6, { v: 2.4, up: .7, s: .22, l: .4, c: ['#ffffff', '#ffd6ea'] }); if (t - buf < .15) jump(); } }
        if (t > 5) K.q('.tip').style.opacity = 0;
      } else { run = false; if (ran && t > 0) { if (!over) { over = clk; if (ALL.every(m => (M.o || DUR) >= (m.o || (m === Q && alone ? 0 : DUR)))) stage.sfx('win'); } if (t > DUR || !M.o) T += dt; else T = t; } else if (!ran) T = min(t, 0); }
      if (!alone) { // l'autre : même formule que chez lui, un rien lissée
        const y = yAt(Q, T); if (Q.y > .1 && y <= .02) Q.landAt = clk; Q.y = ease(Q.y, y, dt, .025); if (Q.y < .01) Q.y = 0; Q.low = lowAt(Q, T);
        if (Q.o && !Q.told) gone(Q);
      }
      for (const m of RB) { // les robots : le dernier geste commencé, comme pour l'autre
        for (const a of m.rob.acts) if (a.t <= T) { if (a.k === 'j') { m.j = a.t; m.u = min(m.u, a.t); } else { m.d = a.t; m.u = a.u; } }
        const y = yAt(m, T); if (m.y > .1 && !y) m.landAt = clk; m.y = y; m.low = lowAt(m, T);
        if (!m.o && T >= m.rob.score && m.rob.score < DUR) { m.o = m.rob.score; m.s = wrap(B.angle(m.o + .01) - B.angle(m.o - .01)) < 0 ? -1 : 1; gone(m); }
      }
      const live = clamp(T, 0, DUR), many = RB.length > 0; for (const m of ALL) K.set('.n' + m.w, m === Q && alone ? '…' : many ? (m.o || live).toFixed(1).replace('.', ',') : sec(m.o || live) + (m.o ? ' 💫' : '')); if (many) for (const m of ALL) { const e = K.q('.n' + m.w).parentNode; e.style.opacity = m.o ? .6 : 1; }
      if (!R) return;
      const z = clamp(T / DUR, 0, 1), look = [0, .75, .75], eye = [sin(clk * .4) * .25, 9.1 - z * .5, 13.6 - z * .6], f = [0, 1, 2].map(i => look[i] - eye[i]), n = hypot(...f), fwd = f.map(x => x / n), up = [-fwd[0] * fwd[1], 1 - fwd[1] * fwd[1], -fwd[2] * fwd[1]], u = hypot(...up);
      K.env(); R.cam = { pos: eye, look, fov: 50 }; R.begin(); cake(); giant(max(0, T)); person(M, eye, fwd, up.map(x => x / u)); if (!alone) person(Q, eye, fwd, up); for (const m of RB) person(m, eye, fwd, up); F.draw(dt); R.end();
    },
    state: () => ({ j: r3(M.j), c: r3(M.c), d: r3(M.d), u: r3(M.u), o: M.o, s: M.s }),
    recv(p) { alone = false; Object.assign(Q, p); },
    event() {},
    score: () => M.o || r3(clamp(T, 0, DUR)), done: () => !!M.o,
    dispose() { K.off(); if (jr) jr.style.display = ''; },
    dbg: { M, Q, RB, B, jump, duck, rise, next: t => next(me, t), now }, // pour les essais
  };
}

export const MINIS = [
  { id: 'sumo', name: 'Sumo des bidons', e: '🥋', rule: 'Pousse l\'autre hors du ring à coups de ventre !', d: 30, create: sumo, bot: sumoBot, label: n => n <= 0 ? '10 chutes ou plus' : n >= 9 ? `${10 - n} chute` : `${10 - n} chutes` },
  { id: 'saut', name: 'La corde du géant', e: '🍭', rule: 'Touche pour sauter, glisse vers le bas pour te baisser', d: DUR, create: saut, bot: (seed, level, w) => sautBot(seed, level, w), label: sec },
];
