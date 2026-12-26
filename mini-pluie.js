// mini-pluie.js — deux mini-jeux de la Duo Party (contrat : minis.js, duel.js) :
//   pluie   « Pluie de pièces »     : on ramasse ce qui tombe du ciel (argent 1, or 5), on fuit les bombes (−3 et étourdi)
//   dalles  « Le sol se dérobe »    : chaque dalle supporte un passage, tremble au deuxième, puis tombe ; il faut rester debout
// Chacun simule son personnage ; l'autre est affiché lissé. La pluie et l'ordre des dalles viennent de la graine.
// Pièce : chacun ramasse chez soi et le signale ('p') ; si les deux la touchent au même instant, elle compte pour les deux.
// Dalle : chaque passage est daté en temps commun et envoyé ('d') ; la dalle tombe à une heure calculée avec tous les passages triés,
//         donc la même des deux côtés quel que soit l'ordre d'arrivée.
// Robots : tout leur parcours est calculé d'avance avec la graine, sans regarder les humains. Pluie : ils courent dans l'arène et leurs pièces
//         disparaissent à l'heure prévue. Dalles : ils ont leur petit radeau à eux, au fond, qui finit de tomber à leur score.
import { rng, r2, clamp, lerp, ease } from './duel.js';
import { drawPerso, mix, TEAM } from './gl3d.js';
import { teinte } from './mini-ciel.js';

const TAU = Math.PI * 2, r1 = x => Math.round(x * 10) / 10, hyp = (a, b) => Math.sqrt(a * a + b * b); // sqrt est exact partout, Math.hypot non : même calcul sur Safari et Chrome
const back = k => { k = clamp(k, 0, 1) - 1; return 1 + k * k * (2.7 * k + 1.7); }; // arrivée qui dépasse un peu
const buzz = p => { try { navigator.vibrate?.(p); } catch { /* pas de vibreur */ } };
const virg = n => n.toFixed(1).replace('.', ',') + ' s';

/* ================================================================ outils communs */
/** Personnage que je pilote : course nerveuse, bousculades, écrasement élastique. */
const actor = (x, z) => ({ x, y: 0, z, vx: 0, vy: 0, vz: 0, kx: 0, kz: 0, ry: 0, run: 0, ph: 0, sq: 1, sv: 0, bump: 0, dust: 0 });
function squash(m, dt) { m.sv += ((1 - m.sq) * 260 - m.sv * 15) * dt; m.sq = clamp(m.sq + m.sv * dt, .55, 1.45); }
function turn(m, to, dt, tau) { let d = (to - m.ry) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; m.ry += d * (1 - Math.exp(-dt / tau)); }
function drive(m, x, y, max, dt, air) {
  const l = hyp(x, y), k = l > .08 ? Math.min(1, l * 1.35) / l : 0; x *= k; y *= k;
  if (!air || k) { const tau = air ? .2 : .06; m.vx = ease(m.vx, x * max, dt, tau); m.vz = ease(m.vz, y * max, dt, tau); }
  m.kx = ease(m.kx, 0, dt, .16); m.kz = ease(m.kz, 0, dt, .16);
  m.x += (m.vx + m.kx) * dt; m.z += (m.vz + m.kz) * dt;
  if (k) turn(m, Math.atan2(x, y), dt, .05);
  const sp = hyp(m.vx, m.vz); m.run = clamp(sp / max, 0, 1); m.ph += sp * dt * 2.7;
}
/** L'autre : dernière position reçue, un peu prédite, puis lissée. */
function peer(x, z) {
  const o = actor(x, z); let q = null, at = 0;
  o.recv = (p, age) => { q = p; at = performance.now() - age * 1000; };
  o.step = dt => {
    squash(o, dt);
    if (!q) return;
    const a = clamp((performance.now() - at) / 1000, 0, .22), ox = o.x, oz = o.z;
    o.x = ease(o.x, q.x + (q.vx || 0) * a, dt, .055); o.z = ease(o.z, q.z + (q.vz || 0) * a, dt, .055); o.y = ease(o.y, (q.y || 0) + (q.y ? (q.vy || 0) * a : 0), dt, .03);
    o.vx = q.vx || 0; o.vz = q.vz || 0; turn(o, q.r, dt, .06);
    const sp = dt ? Math.min(6, hyp(o.x - ox, o.z - oz) / dt) : 0; o.run = ease(o.run, clamp(sp / 4.6, 0, 1), dt, .06); o.ph += sp * dt * 2.7;
  };
  Object.defineProperty(o, 'on', { get: () => !!q });
  return o;
}
/** On se touche : je m'écarte et je prends une partie de l'élan de l'autre (jamais l'inverse, il fait pareil chez lui). */
function shove(m, o, dt, force) {
  m.bump -= dt;
  const dx = m.x - o.x, dz = m.z - o.z, d = hyp(dx, dz) || .01, R = .86;
  if (d > R || Math.abs(m.y - o.y) > 1) return false;
  const nx = dx / d, nz = dz / d; m.x += nx * (R - d) * .5; m.z += nz * (R - d) * .5;
  if (m.bump > 0) return false;
  const v = Math.max(0, o.vx * nx + o.vz * nz); m.bump = .3; m.kx += nx * (1.2 + v * force); m.kz += nz * (1.2 + v * force); m.sv -= 3; o.sv -= 3;
  return true;
}
/** Particules, anneaux et petits textes ; tout meurt tout seul. */
function effects(R) {
  const P = [], W = [], N = [], rnd = a => (Math.random() - .5) * 2 * a;
  return {
    burst([x, y, z], n, c, { v = 3, up = 4, s = .16, life = .6, g = 13, shape = 'ball', glow = .35 } = {}) {
      for (let i = 0; i < n && P.length < 110; i++) P.push({ x, y, z, vx: rnd(v), vy: up * (.5 + Math.random() * .7), vz: rnd(v), k: 0, life: life * (.7 + Math.random() * .6), g, s: s * (.7 + Math.random() * .6), c: Array.isArray(c) && typeof c[0] === 'string' ? c[i % c.length] : c, shape, glow, r: Math.random() * 6 });
    },
    wave(p, size, c, life = .45, a = .8) { W.push({ p, size, c, life, a, k: 0 }); },
    say(s, p, color, size = .8) { N.push({ tx: R.text(s, { color }), p, size, k: 0 }); },
    draw(dt) {
      for (let i = P.length; i--;) {
        const q = P[i]; q.k += dt / q.life; if (q.k >= 1) { P.splice(i, 1); continue; }
        q.vy -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
        R.draw(R[q.shape], { p: [q.x, q.y, q.z], r: [q.r + q.k * 5, q.r * 2 + q.k * 7, 0], s: q.s * (1 - q.k * q.k), c: q.c, glow: q.glow, shadow: false });
      }
      for (let i = W.length; i--;) { const q = W[i]; q.k += dt / q.life; if (q.k >= 1) { W.splice(i, 1); continue; } const e = 1 - (1 - q.k) ** 3; R.draw(R.ring, { p: q.p, s: [q.size * e, .5, q.size * e], c: q.c, a: q.a * (1 - q.k), glow: .7 }); }
      for (let i = N.length; i--;) { const q = N[i]; q.k += dt / .95; if (q.k >= 1) { N.splice(i, 1); continue; } R.sprite(q.tx, { p: [q.p[0], q.p[1] + 1.5 * (1 - (1 - q.k) ** 2), q.p[2]], s: q.size * back(q.k * 5), a: q.k > .7 ? (1 - q.k) / .3 : 1, bias: 60 }); }
    },
  };
}
/** Bandeau : pastille de a, chrono, pastille de b. On ne retire que nos propres éléments (le jeu suivant peut déjà avoir mis les siens). */
function banner(stage, bots) {
  const mk = c => { const s = document.createElement('span'); s.className = 'du-pill ' + c; s.style.cssText = 'white-space:nowrap;padding:7px 9px;font-size:15px;gap:4px'; return s; }, P = { a: mk('p-a'), b: mk('p-b') }, T = mk(''), was = {};
  T.style.margin = '0 -4px'; T.style.minWidth = '46px'; T.style.justifyContent = 'center';
  stage.hud.replaceChildren(P.a, T, P.b);
  const row = document.createElement('div'); row.style.cssText = 'position:absolute;left:0;right:0;top:calc(var(--sat,0px) + 60px);display:flex;justify-content:center;gap:8px;font-weight:800';
  for (const { w } of bots) { P[w] = mk(''); P[w].style.cssText = `white-space:nowrap;font-size:14px;padding:5px 11px;box-shadow:inset 0 0 0 2px ${TEAM[w].c}`; row.appendChild(P[w]); }
  if (bots.length) stage.layer.appendChild(row);
  return {
    set(w, txt) { txt = (w === stage.me ? 'Toi ' : bots.some(b => b.w === w) ? (stage.emo(w) || '🤖') + ' ' : '') + txt; if (was[w] === txt) return; if (was[w]) P[w].animate?.([{ transform: 'scale(1.28)' }, { transform: 'none' }], 260); P[w].textContent = was[w] = txt; },
    time(txt, hot) { if (was.t === txt) return; T.textContent = was.t = txt; T.style.background = hot ? '#e8384f' : ''; },
    remove() { P.a.remove(); P.b.remove(); T.remove(); row.remove(); },
  };
}
/** Caméra inclinée qui cadre `half` de part et d'autre, quelle que soit la forme de l'écran. */
function aim(stage, half, tilt, look, minD) {
  const cv = stage.canvas, D = Math.max(half / (.4663 * (cv.clientWidth || 390) / (cv.clientHeight || 844)), minD);
  stage.R.cam = { pos: [look[0] * .6, look[1] + D * Math.sin(tilt), look[2] + D * Math.cos(tilt)], look, fov: 50, near: 1, far: 120 };
}
const cloud = (R, x, y, z, s, c, a) => { for (const [i, j, k] of [[0, 0, 1], [-.62, -.08, .7], [.6, -.1, .74], [.1, .12, .72]]) R.draw(R.ball, { p: [x + i * s, y + j * s, z + k * .2 * s], s: [k * s, k * s * .62, k * s * .8], c, glow: .45, shadow: false, a }); };
function toi(R, m, T, col) { R.sprite(R.text('Toi', { color: '#fff', stroke: col }), { p: [m.x, m.y + 2.5 + Math.sin(T * 6) * .12, m.z], s: .62, bias: 50 }); R.draw(R.cone, { p: [m.x, m.y + 2.05 + Math.sin(T * 6) * .12, m.z], r: [Math.PI, 0, 0], s: [.26, .24, .26], c: '#ffffff', glow: .6, shadow: false }); }

/* ================================================================ 1. Pluie de pièces */
const LX = 3.75, LZ = 6, RAIN = 28, STAY = 4.3, BOOM = 1.45, DROP = { p: 1.35, g: 1.5, b: 1.75 };
/** Toute la pluie, tirée de la graine. Par deux, en miroir : la même chance pour chacun. */
function forecast(seed) {
  const r = rng(seed + '|pluie'), L = [], add = (k, t, x, z) => L.push({ k, t, x, z });
  const free = (x, z, t, d) => L.every(o => Math.abs(o.t - t) > 3 || hyp(o.x - x, o.z - z) > d);
  const pair = (k, t, d, gap = 0) => {
    let x, z; for (let i = 0; i < 12; i++) { x = (r() * 2 - 1) * (LX - .2); z = (r() * 2 - 1) * (LZ - .2); if (hyp(x, z) > .8 && free(x, z, t, d) && free(-x, -z, t, d)) break; }
    const s = r() < .5 ? 1 : -1; add(k, t, x * s, z * s); add(k, t + gap, -x * s, -z * s);
  };
  const H = 7 + r() * 10, shape = Math.floor(r() * 4), turn = r() * TAU, late = r() < .5; // un dessin de pièces, à un moment et d'une forme jamais pareils
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * TAU, s = Math.sin(a), q = 1 + .45 * Math.cos(5 * a), [x, z] = [
      () => [s * s * s * 2.7, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * .17], // un cœur
      () => [s * 2.7, Math.cos(a) * 2.7],                                                                               // un anneau
      () => [Math.sin(a + turn) * q * 1.95, Math.cos(a + turn) * q * 1.95],                                             // une fleur
      () => [(i % 2 ? 1 : -1) * (i < 8 ? 1.1 : 2.6), (i % 8 - 3.5) * .95]][shape]();                                    // des allées
    add('p', H + (late ? Math.abs(i - 8) : i / 2) * .07, r2(x), r2(z));
  }
  add('g', H + .8, 0, 0); for (let k = 0; k < 2; k++) add('g', 3 + r() * 5 + k * 11, 0, (r() - .5) * 8);
  for (let k = 0; k < 3; k++) pair('g', 5 + k * 5.4 + r() * 4, 1.4);
  const B0 = 20.8 + r() * 2.4, fast = .88 + r() * .26, mines = .82 + r() * .4, storm = 6 + r() * 14;
  for (let t = B0; t < Math.min(27, B0 + 4.4); t += .85) pair('g', t, 1.1, .2);     // le bouquet final
  for (let t = .5 + r() * .7; t < 27.2; t += lerp(.82, .5, t / RAIN) * fast * (.8 + r() * .4)) if (Math.abs(t - H) > 1) pair('p', t, 1.15, .1 + r() * .3);
  for (let t = 2.6 + r() * 2.4; t < 26.6; t += lerp(2.3, 1.15, t / RAIN) * mines * (.75 + r() * .5) * (Math.abs(t - storm) < 1.6 ? .5 : 1)) pair('b', t, 1.1, .3 + r() * .4); // et une averse de bombes
  return L.sort((a, b) => a.t - b.t);
}
/** Un robot sous la pluie : parcours complet calculé d'avance (pas de 0,05 s). Le niveau règle la vitesse, l'attention, les hésitations et la prudence. */
const SKILL = [{ v: 2.2, see: .1, skip: .5, rest: 1.1, care: .4 }, { v: 2.7, see: .3, skip: .4, rest: .72, care: .75 }, { v: 3.4, see: .6, skip: .22, rest: .4, care: .92 }], STEP = .05;
function rainBot(seed, level, w) {
  const S = SKILL[level] || SKILL[1], r = rng(`${seed}|pluie|${w}|${level}`), items = forecast(seed).map(q => ({ ...q, no: r() < (q.k === 'b' ? 1 - S.care : S.skip) }));
  const path = [], picks = [], hits = [], line = []; let x = w === 'c' ? -1.9 : 1.9, z = -2.2, n = 0, stun = -1, safe = -1, rest = r() * .6, goal = null;
  for (let i = 0; i * STEP <= RAIN; i++) {
    const t = i * STEP, D = q => hyp(q.x - x, q.z - z); let mx = 0, mz = 0;
    for (const q of items) if (q.k === 'b' && !q.done && t >= q.t) { q.done = true; if (D(q) < BOOM && t > safe) { const lost = Math.min(3, n); n -= lost; stun = t + 1.15; safe = t + 2.2; goal = null; hits.push([t, lost]); } }
    const near = items.filter(q => q.k === 'b' && !q.done && !q.no && q.t - t < 1.2), risk = near.find(q => D(q) < BOOM + .3);
    if (t > stun && risk) { const d = D(risk) || 1; mx = (x - risk.x) / d; mz = (z - risk.z) / d; if (!mx && !mz) mx = 1; goal = null; }
    else if (t > stun && t > rest) {
      if (goal && (goal.done || t > goal.t + STAY)) goal = null;
      if (!goal) { let best = 0; for (const q of items) { if (q.k === 'b' || q.done || q.no || q.t - t > S.see) continue; const d = D(q), at = Math.max(q.t, t + d / S.v); if (at > q.t + STAY - .1 || near.some(b => hyp(b.x - q.x, b.z - q.z) < BOOM)) continue; const g = (q.k === 'g' ? 5 : 1) / (at - t + .35); if (g > best) { best = g; goal = q; } } }
      if (goal) { const d = D(goal); if (d > .12) { mx = (goal.x - x) / d; mz = (goal.z - z) / d; } }
    }
    x = clamp(x + mx * S.v * STEP, -LX, LX); z = clamp(z + mz * S.v * STEP, -LZ, LZ);
    if (t > stun) for (let k = 0; k < items.length; k++) { const q = items[k]; if (q.k !== 'b' && !q.done && t >= q.t && t < q.t + STAY && D(q) < .6) { q.done = true; n += q.k === 'g' ? 5 : 1; picks.push([k, t]); rest = t + r() * S.rest; } }
    path.push(x, z); line.push(n);
  }
  return { score: n, at: t => (t <= 0 ? 0 : line[Math.min(line.length - 1, Math.floor(t / STEP))]), path, picks, hits };
}
const COIN = { p: ['#dfe9ff', '#8fa8e8'], g: ['#ffc91f', '#fff0a0'] }, pieces = n => `${n} pièce${n > 1 ? 's' : ''}`;

function pluie(stage, { seed, bots = [] }) {
  const R = stage.R, I = stage.me, O = stage.other, joy = stage.joystick(), hud = banner(stage, bots), fx = effects(R), items = forecast(seed);
  const side = w => (w === 'a' ? -1.9 : 1.9), me = actor(side(I), 1), P = peer(side(O), 1);
  let score = 0, his = 0, stun = 0, safe = 0, joyT = 0, hisJoy = 0, hisStun = 0, T = 0, last = 0, over = false, pig = 0, pigV = 0, told = 0, sec = 99, scorch = [];
  const crew = bots.map(({ w, level }) => { const B = rainBot(seed, level, w), m = actor(B.path[0], B.path[1]); for (const [i, at] of B.picks) items[i].bt = Math.min(items[i].bt ?? 99, at); return { w, B, m, p: 0, h: 0, stun: 0, joy: 0, n: 0 }; });
  const env = teinte({ sky: [.66, .7, .86], ground: [.42, .38, .46], sun: [.62, .56, .44], dir: [.35, 1, .3], fog: '#4cc3ee', near: 26, far: 60, bg: ['#4cc3ee', '#2aa7de'], shadow: 10, at: [0, 0, -.6] }, seed);

  function hurt(it, d) {
    const lost = Math.min(3, score), k = d > .05 ? 1 / d : 0; score -= lost; stun = 1.15; safe = 2.2; joyT = 0;
    me.kx = (me.x - it.x) * k * 9; me.kz = (me.z - it.z) * k * 9; me.vx = me.vz = 0; me.sv = -9;
    if (lost) { fx.burst([me.x, 1, me.z], lost, COIN.p[0], { shape: 'coin', s: .5, up: 7, v: 4, life: .9, glow: .1 }); fx.say('−' + lost, [me.x, 1.9, me.z], '#ff6b7d', 1.05); }
    stage.sfx('bad'); stage.shake(); buzz([40, 40, 70]); stage.send('b', lost);
  }
  function explode(it, run) {
    fx.burst([it.x, .4, it.z], 12, ['#ffb52e', '#ff6a3d', '#fff1c2'], { v: 6, up: 6, s: .34, life: .55 }); fx.burst([it.x, .5, it.z], 6, '#5d5470', { v: 2.4, up: 3, s: .55, life: .8, g: 1, glow: .1 });
    fx.wave([it.x, .12, it.z], BOOM * 2.5, '#ffdf8a'); scorch.push({ x: it.x, z: it.z, k: 1 }); pigV = 5;
    const d = hyp(me.x - it.x, me.z - it.z); stage.sfx('boom', clamp(.75 - d * .07, .2, .75));
    if (run && d < BOOM && safe <= 0) hurt(it, d);
  }
  function take(it, i) {
    const v = it.k === 'g' ? 5 : 1; it.m = true; score += v; me.sv = 5; if (v > 1) joyT = .8;
    fx.burst([it.x, .7, it.z], v > 1 ? 14 : 5, COIN[it.k], { shape: v > 1 ? 'star' : 'ball', s: v > 1 ? .3 : .15, up: 5 }); fx.say('+' + v, [me.x, 1.9, me.z], v > 1 ? '#ffdc4a' : '#ffffff', v > 1 ? 1.15 : .75);
    if (v > 1) fx.wave([it.x, .1, it.z], 2.6, '#ffe27a');
    stage.sfx(v > 1 ? 'star' : 'coin', .7); buzz(v > 1 ? 30 : 8); stage.send('p', i);
  }
  function scene() {
    const up = back(T * 1.5);
    R.push({ p: [0, (up - 1) * 7, 0] });
    R.draw(R.rbox(9.2, 1.2, 13.7, .5), { p: [0, -.72, 0], c: '#f4d9a8' }); R.draw(R.rbox(8.5, .5, 13, .24), { p: [0, -.24, 0], c: '#69cf8d' });
    for (let i = 0; i < 6; i++) for (let j = i % 2; j < 9; j += 2) R.draw(R.rbox(1.3, .1, 1.3, .05), { p: [(i - 2.5) * 1.36, -.036, (j - 4) * 1.4], c: '#83e0a2' });
    for (const s of [-1, 1]) for (let j = 0; j < 8; j++) R.draw(R.ball, { p: [s * 4.34, .06, (j - 3.5) * 1.82], s: [.44, .5, .44], c: j % 2 ? '#ffffff' : s < 0 ? TEAM.a.l : TEAM.b.c });
    for (const s of [-1, 1]) for (let j = 0; j < 5; j++) R.draw(R.ball, { p: [(j - 2) * 1.75, .06, s * 6.6], s: [.44, .5, .44], c: j % 2 ? '#ffd23f' : '#ffffff' });
    // la tirelire géante regarde le spectacle et sursaute à chaque bombe
    R.push({ p: [0, .05 + pig, -7.8], r: [0, Math.sin(T * 1.3) * .12, Math.sin(T * 2.1) * .03], s: 1.12 });
    R.draw(R.rbox(3.2, .5, 2, .2), { p: [0, -.5 - pig, 0], c: '#f4d9a8' });
    R.draw(R.ball, { p: [0, .95, 0], s: [2.3, 1.85, 2], c: '#ff9dbb' }); R.draw(R.cyl, { p: [0, .85, .98], r: [Math.PI / 2, 0, 0], s: [.72, .3, .58], c: '#ff7fa6' });
    R.draw(R.rbox(.72, .08, .16, .03), { p: [0, 1.88, .05], c: '#8c3555' });
    for (const s of [-1, 1]) { R.draw(R.ball, { p: [s * .15, .86, 1.12], s: [.12, .17, .1], c: '#c24a75' }); R.draw(R.ball, { p: [s * .46, 1.28, .8], s: [.2, .26, .14], c: '#2b1830' }); R.draw(R.ball, { p: [s * .49, 1.34, .86], s: .08, c: '#ffffff', glow: 1 }); R.draw(R.cone, { p: [s * .72, 1.83, .15], r: [.2, 0, -s * .5], s: [.55, .6, .3], c: '#ff7fa6' }); R.draw(R.cyl, { p: [s * .6, .05, .45], s: [.42, .6, .42], c: '#ff7fa6' }); }
    R.pop();
    for (const s of [-1, 1]) { // palmiers et tas de pièces
      const w = Math.sin(T * 1.6 + s) * .06; R.push({ p: [s * 3.7, -.3, -7.6], r: [0, 0, w - s * .1] });
      R.draw(R.cyl, { p: [0, 1, 0], s: [.3, 2.4, .3], c: '#b9794a' }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; R.draw(R.ball, { p: [Math.cos(a) * .72, 2.15, Math.sin(a) * .72], r: [0, -a, -.42], s: [1.5, .2, .52], c: i % 2 ? '#2fb46f' : '#45cf83' }); } R.pop();
      for (let i = 0; i < 4; i++) R.draw(R.coin, { p: [s * 2.35 + (i % 2) * .1, -.1 + i * .11, -7.1], r: [Math.PI / 2, 0, 0], s: .75, c: i % 2 ? '#ffd84a' : '#ffc21f' });
    }
    R.pop();
    R.draw(R.plane, { p: [0, -1.5, 0], s: [90, 1, 90], c: '#35b6e8', shadow: false });
    for (let i = 0; i < 3; i++) { const k = (T * .22 + i / 3) % 1; R.draw(R.rbox(9.2, .05, 13.7, .02), { p: [0, -1.46 + i * .004, 0], s: [1 + k * .2, 1, 1 + k * .16], c: '#d9f6ff', a: .32 * (1 - k), glow: .5 }); }
  }
  function drops(c, dt, run) {
    items.forEach((it, i) => {
      const a = c - it.t + DROP[it.k]; if (a < 0 || it.m || it.x0 || over) return;
      const k = Math.min(1, a / DROP[it.k]), y = 12 * (1 - k ** 1.5), bomb = it.k === 'b', late = c - it.t;
      if (bomb) {
        if (late >= 0) { it.x0 = true; if (late < .35) explode(it, run); return; }
        if (!it.w && k > .35) { it.w = true; stage.sfx('whoosh', .25); }
        const p = .5 + .5 * Math.sin(T * (10 + k * 22));
        R.draw(R.disc, { p: [it.x, .03, it.z], s: BOOM * 2, c: '#ff2e4a', a: .16 + .2 * p * k, glow: .8 }); R.draw(R.disc, { p: [it.x, .035, it.z], s: BOOM * 2 * k, c: '#ff2e4a', a: .3, glow: .8 }); R.draw(R.ring, { p: [it.x, .05, it.z], s: [BOOM * 2, .3, BOOM * 2], c: '#ff2e4a', glow: .5, shadow: false });
        R.push({ p: [it.x, y + .5, it.z], r: [T * 3, 0, .4] }); R.draw(R.ball, { s: .92, c: mix('#2a2540', '#ff3b4e', p * k * .8), shadow: false }); R.draw(R.cyl, { p: [0, .48, 0], s: [.3, .2, .3], c: '#6b6288', shadow: false }); R.draw(R.ball, { p: [0, .68, 0], s: .22 + p * .16, c: '#ffd23f', glow: 1, shadow: false }); R.pop();
        return;
      }
      if (late > STAY || it.o || c >= it.bt) return;
      const gold = it.k === 'g', s = gold ? 1.02 : .7, land = late > 0 ? Math.abs(Math.sin(Math.min(late * 7, Math.PI))) * .5 * (late < .45 ? 1 : 0) : 0, Y = y + s * .56 + land + (late > .45 ? Math.sin(T * 3 + i) * .06 : 0);
      if (late > STAY - 1.1 && Math.sin(T * 26) > .25) { /* clignote avant de disparaître */ } else {
        R.draw(R.disc, { p: [it.x, .02 + i % 9 * .001, it.z], s: s * (.45 + .6 * k), c: gold ? '#7a4a00' : '#0d3b2a', a: .16 + .26 * k });
        if (gold) R.draw(R.ring, { p: [it.x, .06, it.z], s: [1.35 + Math.sin(T * 7) * .12, .3, 1.35 + Math.sin(T * 7) * .12], c: '#ffe27a', a: .75 * k, glow: 1 });
        R.push({ p: [it.x, Y, it.z], r: [-.35, T * (k < 1 ? 7 : 3.2) + i, 0], s }); R.draw(R.coin, { c: COIN[it.k][0], glow: gold ? .32 : .12, shadow: false }); R.draw(R.coin, { s: [.72, .72, 1.25], c: COIN[it.k][1], glow: gold ? .3 : .1, shadow: false });
        if (gold) R.draw(R.star, { s: [.5, .5, 1], c: '#ff9d1f', glow: .3, shadow: false }); R.pop();
      }
      if (run && !it.m && stun <= 0 && Y < 1.75 && hyp(me.x - it.x, me.z - it.z) < (gold ? .86 : .76)) take(it, i);
    });
  }
  function robots(c, dt) {
    for (const o of crew) {
      const { B, m } = o, f = clamp(c / STEP, 0, B.path.length / 2 - 1.001), i = Math.floor(f), k = f - i, x = lerp(B.path[i * 2], B.path[i * 2 + 2], k), z = lerp(B.path[i * 2 + 1], B.path[i * 2 + 3], k), dx = x - m.x, dz = z - m.z, d = hyp(dx, dz);
      if (dt > 0) m.run = ease(m.run, clamp(d / dt / 4, 0, 1), dt, .07);
      m.ph += Math.min(d, .4) * 2.7; if (d > .01) turn(m, Math.atan2(dx, dz), dt, .08); m.x = x; m.z = z; squash(m, dt); o.stun -= dt; o.joy -= dt; o.n = B.at(c);
      for (; o.p < B.picks.length && B.picks[o.p][1] <= c; o.p++) { const [j, at] = B.picks[o.p], q = items[j], g = q.k === 'g'; if (c - at > .4) continue; m.sv = 5; if (g) o.joy = .8; fx.burst([q.x, .7, q.z], g ? 8 : 3, COIN[q.k], { s: .15 }); if (g) fx.say('+5', [m.x, 1.9, m.z], TEAM[o.w].l, .8); }
      for (; o.h < B.hits.length && B.hits[o.h][0] <= c; o.h++) { const [at, lost] = B.hits[o.h]; if (c - at > .4) continue; o.stun = 1.1; m.sv = -9; if (lost) fx.say('−' + lost, [m.x, 1.9, m.z], '#ff9aa6', .8); }
    }
  }
  const dizzy = m => { for (let i = 0; i < 3; i++) { const a = T * 6 + i * TAU / 3; R.draw(R.star, { p: [m.x + Math.cos(a) * .6, 2.05 + Math.sin(T * 9 + i) * .06, m.z + Math.sin(a) * .35], r: [0, T * 5, 0], s: .32, c: '#ffe14a', glow: .7, shadow: false }); } };

  return {
    frame(dt, t, run) {
      T += dt; if (run) last = Math.max(0, t); else if (last > RAIN - .6 && !over) { over = true; fx.burst([me.x, 2, me.z], 16, ['#ffd23f', '#ffffff', TEAM[I].l], { up: 7, v: 4, s: .24, shape: 'star', life: 1 }); }
      const c = run || t < 0 ? t : last, left = RAIN - last;
      stun -= dt; safe -= dt; joyT -= dt; hisJoy -= dt; hisStun -= dt;
      if (run) {
        if (stun > 0) drive(me, 0, 0, 5, dt); else drive(me, joy.x, joy.y, 5, dt);
        if (P.on && stage.here() && shove(me, P, dt, 1)) { stage.sfx('hit', .35); buzz(12); fx.burst([(me.x + P.x) / 2, .8, (me.z + P.z) / 2], 4, '#ffffff', { s: .14 }); }
        me.x = clamp(me.x, -LX, LX); me.z = clamp(me.z, -LZ, LZ);
        me.dust += me.run * dt; if (me.dust > .13) { me.dust = 0; fx.burst([me.x, .1, me.z], 1, '#d8f7e2', { v: .6, up: 1, s: .22, life: .4, g: 1 }); }
        if (left < 5.6 && !told) { told = 1; stage.flash('Pluie d\'or !', 1200); stage.sfx('go'); }
        const s = Math.ceil(left); if (s !== sec) { if (s <= 5 && s > 0) stage.sfx('tick'); sec = s; }
      } else { me.vx = me.vz = 0; me.run = ease(me.run, 0, dt, .08); }
      squash(me, dt); P.step(dt); pigV -= 26 * dt; pig += pigV * dt; if (pig < 0) { pig = 0; pigV = 0; }

      R.env = env; aim(stage, 5.2, .98, [me.x * .1, -.2, -.25 + me.z * .07], 17);
      R.begin(); scene();
      scorch = scorch.filter(q => (q.k -= dt / 2.2) > 0); for (const q of scorch) R.draw(R.disc, { p: [q.x, .015, q.z], s: BOOM * 1.5, c: '#24402f', a: .45 * q.k });
      drops(c, dt, run); robots(c, dt);
      const all = [[I, score], ...(P.on ? [[O, his]] : []), ...crew.map(o => [o.w, o.n])], top = Math.max(...all.map(q => q[1])), first = all.filter(q => q[1] === top), king = first.length === 1 && all.length > 1 ? first[0][0] : null, drop = k => (1 - clamp(T * 1.6 - k, 0, 1) ** 2) * 9;
      for (const [w, m, st, jo] of [...crew.map(o => [o.w, o.m, o.stun, o.joy]), [O, P, hisStun, hisJoy], [I, me, stun, joyT]]) {
        if (w === O && !P.on) continue;
        const party = over && first.some(q => q[0] === w), hop = party ? Math.abs(Math.sin(T * 7)) * .45 : 0, y = m.y + hop + drop(w === I ? .7 : .85);
        if (w === I && safe > 0 && stun <= 0 && Math.sin(T * 40) > .3) { /* clignote : à l'abri un instant */ } else drawPerso(R, { p: [m.x, y, m.z], ry: over ? 0 : m.ry, w, face: stage.face(w), run: st > 0 ? 0 : m.run, ph: m.ph, t: T, sq: m.sq, pose: st > 0 ? 'fall' : party || jo > 0 ? 'up' : null, tilt: st > 0 ? [Math.sin(T * 11) * .16, Math.sin(T * 9) * .22] : over && !party ? [.3, 0] : null });
        if (st > 0) dizzy(m);
        if (w === king) R.sprite(R.emoji('👑'), { p: [m.x, y + 2.02 + Math.sin(T * 4) * .04, m.z], s: .62, bias: 1.2 });
      }
      if (t < 1.6 && T > 1.2) toi(R, me, T, TEAM[I].d);
      fx.draw(dt); R.end();
      hud.set(I, '' + score); hud.set(O, '' + his); for (const o of crew) hud.set(o.w, '' + o.n); hud.time('' + Math.max(0, Math.ceil(left)), run && left <= 5);
    },
    state: () => ({ x: r2(me.x), z: r2(me.z), vx: r2(stun > 0 ? 0 : me.vx), vz: r2(stun > 0 ? 0 : me.vz), r: r2(me.ry), s: score }),
    recv(p, age) { P.recv(p, age); his = p.s; },
    event(type, d) {
      if (type === 'p') { const it = items[d]; if (!it) return; it.o = true; if (it.m) return; const g = it.k === 'g'; P.sv = 5; if (g) hisJoy = .8; fx.burst([it.x, .7, it.z], g ? 8 : 3, COIN[it.k], { s: .15 }); if (g) fx.say('+5', [P.x, 1.9, P.z], TEAM[O].l, .8); stage.sfx('tick', .4); }
      if (type === 'b') { hisStun = 1.1; P.sv = -9; if (d) fx.say('−' + d, [P.x, 1.9, P.z], '#ff9aa6', .8); fx.burst([P.x, 1, P.z], d, COIN.p[0], { shape: 'coin', s: .5, up: 7, v: 4, life: .9 }); }
    },
    dispose() { hud.remove(); },
    score: () => score, done: () => false, label: pieces,
    items,
  };
}

/* ================================================================ 2. Le sol se dérobe */
const HR = .92, HW = HR * Math.sqrt(3), ROWS = [4, 5, 6, 5, 6, 5, 6, 5, 4], CAMP = 1, RUN = 4.3, G = 19;
const HEX = Array.from({ length: 6 }, (_, i) => [Math.cos((i + .5) * TAU / 6), Math.sin((i + .5) * TAU / 6)]);
/** Distance au bord d'une dalle : ≤ 0 dedans. */
const edge = (dx, dz) => Math.max(Math.abs(dx), Math.abs(dx) * .5 + Math.abs(dz) * .866) - HW / 2;
const shaky = w => lerp(1.15, .6, clamp(w / 34, 0, 1)); // durée du tremblement avant la chute
/** Les dalles et l'heure où chacune se met à trembler toute seule : quatre façons de s'effondrer, tirées au sort, de plus en plus vite, tout est tombé avant 37 s. */
function floor(seed) {
  const r = rng(seed + '|dalles'), L = ROWS.flatMap((n, j) => Array.from({ length: n }, (_, i) => ({ x: (i - (n - 1) / 2) * HW, z: (j - 4) * HR * 1.5, c: (i + j * 2) % 3, h: [], w: 0, dip: 0, heat: 0, told: 0 })));
  const fx = (r() * 2 - 1) * 2.6, fz = (r() * 2 - 1) * 4, m = Math.floor(r() * 4), a = r() * TAU, sx = r() < .5 ? -1 : 1, noise = 2.5 + r() * 2.5;
  const key = [q => hyp(q.x - fx, q.z - fz), q => 5 + (q.x * Math.sin(a) + q.z * Math.cos(a)) * .75, q => Math.min(hyp(q.x - fx, q.z - 3.4), hyp(q.x + fx, q.z + 3.4)) * 1.3, q => Math.abs(q.x * sx * .8 + q.z * .6) * 1.5][m]; // vers un refuge, en vague, vers deux îlots, ou vers une diagonale
  L.map(q => [q, key(q) + r() * noise]).sort((a, b) => b[1] - a[1]).forEach(([q], k) => { q.s = q.w = r2(4.5 + 31.5 * (k / (L.length - 1)) ** .72); });
  return L;
}

/** Un robot sur son radeau : seule compte l'heure de sa chute. */
function tileBot(seed, level, w) {
  const r = rng(`${seed}|dalles|${w}|${level}`), [a, b] = [[6, 14], [14, 23], [20.5, 28.5]][level] || [14, 23], score = r1(a + (b - a) * (r() + r()) / 2);
  return { score, at: t => r1(clamp(t, 0, score)) };
}
const RAFT = [[-.5, .5], [.5, .5], [0, -.36], [-1, -.36]];

function dalles(stage, { seed, bots = [] }) {
  const R = stage.R, I = stage.me, O = stage.other, joy = stage.joystick(), hud = banner(stage, bots), fx = effects(R), tiles = floor(seed);
  const side = w => (w === 'a' ? -1.5 : 1.5) * HW, me = actor(side(I), 0), P = peer(side(O), 0);
  let T = 0, last = 0, tile = null, since = null, ground = true, coy = 0, want = 0, dir = [0, 0], dirAt = -9, camX = 0, camZ = 0;
  let out = null, win = null, hisOut = null, heard = 0, hisWin = false, warned = false, gone = false, hisGone = false, alone = null;
  // radeau d'un robot : 4 dalles qui tombent l'une après l'autre, la dernière à l'heure de son score
  const crew = bots.map(({ w, level }) => { const B = tileBot(seed, level, w), r = rng(`${seed}|radeau|${w}`), X = w === 'c' ? -2.5 : 2.5, q = RAFT.map(([x, z], i) => ({ x: X + x * HW, z: -9.1 + z * HR * 1.7, f: i === 3 ? B.score : B.score * (i + 1) / 4 + (r() - .5) * 1.4, c: i % 3, heat: 0, told: 0 })); return { w, B, q, m: actor(q[0].x, q[0].z), i: 0, out: false }; });
  const env = teinte({ sky: [.7, .62, .88], ground: [.5, .32, .48], sun: [.66, .5, .42], dir: [.4, 1, .35], fog: '#ffa98f', near: 24, far: 46, bg: ['#5b3bb0', '#ffa98f'], shadow: 10, at: [0, 0, 0] }, seed);
  const slab = R.geo('dalle-hexa', () => { // prisme hexagonal aux bords adoucis, dessus à y = 0
    const pos = [], nor = [], idx = [], L = [[HR - .13, 0], [HR - .04, -.09], [HR * .8, -.62]];
    const v = (p, n) => (pos.push(...p), nor.push(...n), pos.length / 3 - 1), at = (i, [r, y]) => [HEX[i % 6][0] * r, y, HEX[i % 6][1] * r];
    const c = v([0, 0, 0], [0, 1, 0]), ring = HEX.map((_, i) => v(at(i, L[0]), [0, 1, 0])); ring.forEach((p, i) => idx.push(c, ring[(i + 1) % 6], p));
    for (let l = 0; l < 2; l++) for (let i = 0; i < 6; i++) { const a = (i + 1) * TAU / 6, ny = l ? -.2 : .7, n = [Math.cos(a) * .8, ny, Math.sin(a) * .8], q = [at(i, L[l]), at(i + 1, L[l]), at(i + 1, L[l + 1]), at(i, L[l + 1])].map(p => v(p, n)); idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
    return { pos, nor, idx };
  });
  const cracks = R.texture('dalle-fissures', 128, 128, x => { x.strokeStyle = '#6b2b12'; x.lineCap = 'round'; const r = rng('fissures'); for (let i = 0; i < 6; i++) { let a = i / 6 * TAU + r() * .6, X = 64, Y = 64; x.lineWidth = 5; x.beginPath(); x.moveTo(X, Y); for (let k = 0; k < 4; k++) { a += (r() - .5) * 1.3; X += Math.cos(a) * 13; Y += Math.sin(a) * 13; x.lineTo(X, Y); } x.stroke(); } });

  /* ---- commandes : bouton, petit toucher rapide, deuxième doigt, ou barre d'espace */
  const btn = document.createElement('button'); btn.type = 'button'; btn.innerHTML = '<span style="font-size:32px;line-height:1">⤴</span>Saut'; btn.setAttribute('aria-label', 'Sauter');
  btn.style.cssText = 'position:absolute;right:16px;bottom:calc(env(safe-area-inset-bottom,0px) + 30px);width:88px;height:88px;border-radius:50%;pointer-events:auto;touch-action:none;display:grid;place-content:center;justify-items:center;color:#fff;font-weight:850;font-size:15px;background:rgba(255,92,138,.82);border:3px solid rgba(255,255,255,.75);box-shadow:0 7px 0 rgba(120,20,60,.55)';
  stage.layer.appendChild(btn);
  const hop = () => { want = .16; }, press = d => { btn.style.transform = d ? 'translateY(5px) scale(.95)' : ''; }, fingers = new Map();
  const listeners = [
    [btn, 'pointerdown', () => { hop(); press(1); }], [btn, 'pointerup', () => press(0)], [btn, 'pointercancel', () => press(0)], [btn, 'pointerleave', () => press(0)],
    [stage.root, 'pointerdown', e => { if (e.target.closest('button,.du-panel')) return; if (fingers.size) hop(); fingers.set(e.pointerId, [e.clientX, e.clientY, performance.now(), fingers.size]); }],
    [stage.root, 'pointerup', e => { const f = fingers.get(e.pointerId); fingers.delete(e.pointerId); if (f && !f[3] && performance.now() - f[2] < 190 && hyp(e.clientX - f[0], e.clientY - f[1]) < 14) hop(); }],
    [stage.root, 'pointercancel', e => fingers.delete(e.pointerId)],
    [window, 'keydown', e => { if (e.key === ' ' && !e.repeat) { e.preventDefault(); hop(); } }],
  ];
  for (const [el, k, f] of listeners) el.addEventListener(k, f);

  /* ---- dalles */
  const falls = q => q.w + shaky(q.w);
  function mark(q, at) { q.h.push(at); q.h.sort((a, b) => a - b); q.w = Math.min(q.s, q.h[1] ?? Infinity); q.dip = .16; }
  function touch(i, t) { const q = tiles[i]; if (q.w <= t) return; const at = r2(t); mark(q, at); stage.send('d', [i, at]); stage.sfx(q.w <= at ? 'wall' : 'tick', .5); }
  /** La dalle qui me porte : je garde la mienne tant que je n'en suis pas nettement sorti. */
  function support(t) {
    let b = null, bd = .2; tiles.forEach((q, i) => { if (t >= falls(q)) return; const d = edge(me.x - q.x, me.z - q.z) - (i === tile ? .16 : 0); if (d < bd) { bd = d; b = i; } });
    return b;
  }
  function lose(at) { out = r1(at); want = 0; stage.send('out', out); stage.push(); stage.sfx('slip'); buzz([30, 30, 90]); stage.flash(hisOut === null ? 'Plouf !' : virg(out), 1300); }

  function play(dt, t) {
    if (t - last > .5 && ground && tile !== null && falls(tiles[tile]) < t) { ground = false; me.y = -.4; lose(Math.max(last, falls(tiles[tile]))); return; } // absent quand la dalle est tombée
    if (hyp(joy.x, joy.y) > .3) { dir = [joy.x, joy.y]; dirAt = T; }
    drive(me, joy.x, joy.y, RUN, dt, !ground);
    if (P.on && hisOut === null && stage.here() && shove(me, P, dt, 1.1)) { stage.sfx('hit', .4); buzz(12); fx.burst([(me.x + P.x) / 2, me.y + .8, (me.z + P.z) / 2], 4, '#ffffff', { s: .14 }); }
    want -= dt; const on = support(t);
    if (ground) { if (on === null) { coy += dt; if (coy > .09) { ground = false; me.vy = -1.5; } } else coy = 0; }
    if (want > 0 && (ground || coy < .12 && me.vy < 0 && me.y > -.2)) { // le toucher suit souvent un lever de pouce : on garde l'élan
      want = 0; ground = false; coy = 1; me.vy = 6.7; me.sv = 6; if (hyp(joy.x, joy.y) < .3 && T - dirAt < .4) { const l = hyp(...dir) || 1; me.vx = dir[0] / l * RUN; me.vz = dir[1] / l * RUN; }
      stage.sfx('jump', .8); buzz(10); fx.burst([me.x, .1, me.z], 5, '#ffffff', { v: 2, up: 1.5, s: .2, life: .4, g: 3 });
    }
    if (!ground) {
      me.vy -= G * dt; me.y += me.vy * dt;
      if (me.y <= 0 && me.vy < 0) {
        if (on !== null && me.y > -.45) { me.y = 0; me.vy = 0; ground = true; coy = 0; tile = null; me.sv = -7; stage.sfx('land', .6); fx.wave([me.x, .06, me.z], 1.5, '#ffffff', .3, .5); }
        else if (me.y < -.4) { lose(t); return; }
      }
    }
    if (ground && on !== null) { if (on !== tile) { since = since === null ? t + 1.2 : t; tile = on; touch(on, t); } else if (t - since > CAMP) { since = t; touch(on, t); } }
    if (alone !== null && t - alone > 1.5) { win = r1(t); me.y = 0; stage.sfx('win'); fx.burst([me.x, 2.2, me.z], 24, ['#ffd23f', '#ffffff', TEAM[I].l], { up: 8, v: 4.5, s: .26, shape: 'star', life: 1.1 }); }
  }
  function sink(m) { m.vy = Math.max(-15, m.vy - G * dt0); m.y += m.vy * dt0; m.x += m.vx * dt0 * .5; m.z += m.vz * dt0 * .5; }
  let dt0 = 0;

  const FRESH = ['#5fe0cf', '#4fc3ee', '#86a8ff'];
  function drawTiles(c, dt) {
    for (const q of tiles) {
      const f = falls(q), k = c - f; if (k > 1.25) continue;
      const rise = back(T * 1.35 - hyp(q.x, q.z) * .09), trem = c >= q.w && k < 0; q.dip = ease(q.dip, 0, dt, .12);
      q.heat = ease(q.heat, c >= q.w ? 2 : q.h.length ? 1 : 0, dt, .07);
      if (trem && !q.told) { q.told = 1; fx.burst([q.x, .1, q.z], 3, '#ffe0c8', { v: 1.6, up: 2, s: .14, shape: 'box' }); }
      if (k >= 0 && q.told < 2) { q.told = 2; if (k < .3) { const n = clamp(1 - hyp(me.x - q.x, me.z - q.z) / 9, .15, 1); stage.sfx('land', .75 * n); fx.burst([q.x, -.3, q.z], 5, ['#ff8a6b', '#ffd9a8'], { v: 2.2, up: 2.5, s: .2, shape: 'box' }); } }
      const j = trem ? .3 + .7 * (c - q.w) / (f - q.w) : 0, fall = Math.max(0, k), y = (rise - 1) * 9 - q.dip - fall * fall * 11, col = hot(q.c, q.heat), p = trem ? .5 + .5 * Math.sin(T * 24) : 0;
      hex(q, j, y, fall, col, p, trem);
    }
  }
  function hex(q, j, y, fall, col, p, trem) {
    R.push({ p: [q.x + Math.sin(T * 71 + q.z) * .045 * j, y + Math.sin(T * 53 + q.x) * .03 * j, q.z + Math.cos(T * 63) * .045 * j], r: [Math.sin(T * 47 + q.x) * .05 * j + fall * (q.c - 1) * 1.5, 0, Math.cos(T * 41 + q.z) * .05 * j + fall * (q.c ? 1.2 : -1.3)], s: 1 - fall * .35 });
    R.draw(slab, { c: col, glow: p * .45 }); R.draw(slab, { p: [0, .035, 0], s: [.76, .05, .76], c: mix(col, '#ffffff', .24 + p * .3), glow: p * .5 });
    if (q.heat > .5) R.sprite(cracks, { p: [0, .05, 0], s: 1.45, flat: [-Math.PI / 2, 0, 0], a: clamp(q.heat - .3, 0, 1) * (trem ? .95 : .6) });
    R.pop();
  }
  const hot = (c, h) => (h < 1 ? mix(FRESH[c], '#ffc64a', h) : mix('#ffc64a', '#ff4058', h - 1));
  function rafts(c, dt) {
    for (const o of crew) {
      const { q, m, B } = o, up = back(T * 1.35 - .8);
      q.forEach((e, i) => {
        const f = e.f - (i === 3 ? .25 : 0), k = Math.max(0, c - f), trem = c > f - .9 && !k; if (k > 1.25) return;
        e.heat = ease(e.heat, c > f - .9 ? 2 : o.i >= i && c > 0 ? 1 : 0, dt, .07);
        hex(e, trem ? 1 + (c - f) / 1.3 : 0, (up - 1) * 9 - k * k * 11, k, hot(e.c, e.heat), trem ? .5 + .5 * Math.sin(T * 24) : 0, trem);
      });
      const n = o.i < 3 && q[o.i + 1], h = clamp((c - q[o.i].f + .5) / .42, 0, 1); squash(m, dt); 
      if (n) { const e = q[o.i]; m.x = lerp(e.x, n.x, h); m.z = lerp(e.z, n.z, h); m.y = Math.sin(h * Math.PI) * 1.1; if (h > 0) turn(m, Math.atan2(n.x - e.x, n.z - e.z), dt, .06); if (h >= 1) { o.i++; m.sv = -6; } }
      else if (c > B.score - .25) { const k = c - B.score + .25; m.y = -G / 2 * k * k; if (c >= B.score && !o.out) { o.out = true; if (c - B.score < .4) { stage.sfx('slip'); fx.say(virg(B.score), [m.x, 1, m.z], TEAM[o.w].l, 1); } } }
      else turn(m, Math.sin(T * .8 + q[0].x) * .6, dt, .2);
      if (m.y > -11) drawPerso(R, { p: [m.x, m.y + (up - 1) * 9, m.z], ry: m.ry + (o.out ? T * 5 : 0), w: o.w, face: stage.face(o.w), t: T, sq: m.sq, pose: m.y < -.05 ? 'fall' : m.y > .08 || (o.i === 3 && c > B.score - 1.1) ? 'up' : null });
    }
  }
  function sky() {
    for (let i = 0; i < 15; i++) { const a = i * 2.4, r = 3 + i % 5 * 2.6, d = ((T * (.25 + i % 3 * .12) + i * 3.7) % 26) - 13; cloud(R, d, -11.5 - i % 3 * 1.1, Math.sin(a) * r * 1.3, 3.6 + i % 4, ['#ffe3d6', '#ffd0cf', '#fff4ea'][i % 3]); }
    for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, z = -8.5 + i * 2.7; R.draw(R.gem, { p: [s * (5.6 + i % 3 * .3), -2.6 + Math.sin(T * 1.2 + i * 2) * .4, z], r: [.2, T * .7 + i, .2], s: .9 + i % 3 * .25, c: ['#ffd23f', '#ff7ab0', '#8ff0ff'][i % 3], glow: .35, shadow: false }); }
    if (!bots.length) for (const [x, z, s] of [[-2.9, -9.2, 1.1], [2.7, -9.9, 1.3]]) { const y = -1.2 + Math.sin(T * .9 + x) * .25; R.draw(R.cone, { p: [x, y - .9 * s, z], r: [Math.PI, 0, 0], s: [2.2 * s, 1.7 * s, 2 * s], c: '#a5688c' }); R.draw(R.cyl, { p: [x, y, z], s: [2.3 * s, .3, 2.1 * s], c: '#7fdc9c' }); R.draw(R.cyl, { p: [x, y + .5, z], s: [.22, .8, .22], c: '#9a5f45' }); R.draw(R.ball, { p: [x, y + 1.25, z], s: 1.15 * s, c: '#ff8fb8' }); R.draw(R.ball, { p: [x + .4, y + 1, z + .2], s: .75 * s, c: '#ffb1cd' }); }
  }

  return {
    frame(dt, t, run) {
      T += dt; dt0 = dt; const c = run ? Math.max(0, t) : t < 0 ? 0 : last;
      if (run && t >= 0) {
        if (out === null && win === null) play(dt, t);
        if (!warned && t > 17) { warned = true; if (out === null) stage.flash('Ça s\'accélère !', 1100); }
        last = t;
        if (alone === null && out === null && hisOut !== null && crew.every(o => o.out)) { alone = Math.max(heard, ...crew.map(o => o.B.score)); stage.flash('C\'est gagné !', 1300); stage.sfx('star'); }
      } else { want = 0; me.run = ease(me.run, 0, dt, .08); if (t < 0) me.vx = me.vz = 0; }
      if (out !== null && me.y > -14) { sink(me); if (me.y < -10 && !gone) { gone = true; fx.burst([me.x, -9.5, me.z], 16, '#fff4ea', { v: 4, up: 7, s: .9, life: .9, g: 9 }); stage.sfx('whoosh', .8); } }
      squash(me, dt); P.step(dt); if (hisOut !== null && P.y < -10 && !hisGone) { hisGone = true; fx.burst([P.x, -9.5, P.z], 16, '#fff4ea', { v: 4, up: 7, s: .9, life: .9, g: 9 }); }

      const eye = out !== null && hisOut === null && P.on ? P : out !== null ? { x: 0, z: 0 } : me; camX = ease(camX, eye.x * .16, dt, .35); camZ = ease(camZ, eye.z * .12, dt, .35);
      R.env = env; aim(stage, win !== null || hisWin ? 4.7 : 5.35, 1, [camX, -.3, .35 + camZ], 16.5);
      R.begin(); sky(); drawTiles(c, dt); rafts(c, dt);
      const drop = k => (1 - clamp(T * 1.5 - k, 0, 1) ** 2) * 10;
      for (const [w, m, o, v] of [[O, P, hisOut, hisWin], [I, me, out, win !== null]]) {
        if ((w === O && !P.on) || m.y < -11) continue;
        const up = v ? .35 + Math.abs(Math.sin(T * 7)) * .4 : 0, y = m.y + up + drop(w === I ? 1.1 : 1.25), air = m.y > .08;
        if (v) cloud(R, m.x, .05, m.z, 1.25, '#ffffff');
        if (air) R.draw(R.disc, { p: [m.x, .07, m.z], s: .75 - m.y * .15, c: '#1d1240', a: .35 });
        drawPerso(R, { p: [m.x, y, m.z], ry: v ? 0 : m.ry + (o !== null ? T * 5 : 0), w, face: stage.face(w), run: air ? .4 : m.run, ph: m.ph, t: T, sq: m.sq, pose: o !== null ? 'fall' : v || air ? 'up' : null, tilt: o !== null ? [.35, Math.sin(T * 8) * .3] : null });
        if (v) R.sprite(R.emoji('👑'), { p: [m.x, y + 2.02, m.z], s: .66, bias: 1.2 });
      }
      if (t < 1.6 && T > 1.4) toi(R, me, T, TEAM[I].d);
      fx.draw(dt); R.end();
      const pill = (o, v) => (o !== null ? '💨' + virg(o).slice(0, -2) : v ? '👑' : '🙂');
      hud.set(I, pill(out, win !== null)); hud.set(O, pill(hisOut, hisWin)); for (const o of crew) hud.set(o.w, pill(o.out ? o.B.score : null)); hud.time(virg(win ?? last), false);
      btn.style.opacity = out !== null || win !== null ? 0 : 1;
    },
    state: () => ({ x: r2(me.x), y: r2(me.y), z: r2(me.z), vx: r2(me.vx + me.kx), vy: r2(ground ? 0 : me.vy), vz: r2(me.vz + me.kz), r: r2(me.ry), w: win === null ? 0 : 1 }),
    recv(p, age) { P.recv(p, age); hisWin = !!p.w; },
    event(type, d) {
      if (type === 'd') { const q = tiles[d[0]]; if (q) mark(q, d[1]); }
      if (type === 'out') { hisOut = d; heard = last; if (out === null && crew.some(o => !o.out)) stage.flash(`${stage.name(O)} : plouf !`, 1100); }
    },
    dispose() { for (const [el, k, f] of listeners) el.removeEventListener(k, f); btn.remove(); hud.remove(); },
    score: () => out ?? win ?? r1(clamp(last, 0, 40)), done: () => out !== null || win !== null, label: virg,
    tiles, falls,
  };
}

export const MINIS = [
  { id: 'pluie', name: 'Pluie de pièces', e: '🪙', rule: 'Ramasse les pièces (l\'or vaut 5), fuis les bombes !', d: RAIN, create: pluie, bot: (seed, level, w) => { const { score, at } = rainBot(seed, level, w); return { score, at }; }, label: pieces },
  { id: 'dalles', name: 'Le sol se dérobe', e: '🧊', rule: 'Bouge et saute : le sol tombe sous tes pieds !', d: 40, create: dalles, bot: tileBot, label: virg },
];
