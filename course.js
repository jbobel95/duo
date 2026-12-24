// course.js — « Course folle » : on court en même temps sur la même piste à 3 couloirs, vue de derrière, en direct (duel.js + gl3d.js).
//
// Données (collection `games`). Règle : un enregistrement n'a jamais deux auteurs.
//   partie { id, kind: 'course', by, to, st: 'invite' | 'play' | 'no', rounds: 1 | 3 | 5 }   `by` la crée, `to` la rejoint ou refuse (jeux.js)
//   temps  { id: `${partie}|${n}|${w}`, kind: 'course-temps', g, n, w, ms }   écrit seulement par `w`, à son arrivée (120000 = abandon)
// Une course est finie quand les deux temps existent : un point au plus rapide, rien à égalité exacte. Tout le reste s'en déduit.
//
// En direct (rien n'est gardé) : chacun simule son personnage (`stepRunner`) ; l'autre est affiché lissé d'après `state()`.
// Évènements : ban [id, couloir, s] banane posée · lance [id] banane lancée devant l'autre (qui choisit l'endroit et répond bpos [id, couloir, s])
//              prout, tour : crasses, appliquées par la personne touchée · aie [quoi, id] : « ça m'a touché »
import { rng, clamp, lerp, ease, r2 } from './duel.js';
import { drawPerso } from './gl3d.js';

export const COURSE = { id: 'course', name: 'Course folle', d: 'Sautez, esquivez, piégez-vous', c1: '#f59e0b', c2: '#ef4444' };

/* ================================================================ la piste */
const ROUNDS = [1, 3, 5], ABANDON = 120_000;
export const LEN = 800;
const LANE = 2.1, V0 = 11, V1 = 19;         // largeur d'un couloir ; vitesse au départ et à l'arrivée (m/s)
const GRAV = 37.8, JUMP = 11.35;            // saut : 0,6 s, 1,7 m de haut
const GLISSE = .62, JAUGE = 12;             // durée d'une glissade ; cœurs pour un turbo
const X = l => (l - 1) * LANE;
export const vAt = s => V0 + (V1 - V0) * clamp(s / LEN, 0, 1);
/** Où en serait, après `t` secondes, quelqu'un qui finit en `ms` sans à-coup (le « fantôme » de la barre du haut). */
const T0 = LEN / (V1 - V0) * Math.log(V1 / V0);
const ghostAt = (t, ms) => { const k = (V1 - V0) / LEN; return clamp(V0 * (Math.exp(k * Math.max(0, t) * T0 / (ms / 1000)) - 1) / k, 0, LEN); };
const DEEP = { bas: .5, haut: .5, mur: 1.2, caisse: 1.5 };
/** bas = on saute · haut = on glisse · trou = on saute · les autres : il faut changer de couloir (vide = long trou). */
export const SOLID = { mur: 1, caisse: 1, long: 1, vide: 1 };

/** Piste identique pour une même graine : { obs, coeurs, tapis, cadeaux }, triés par distance `s`. */
export function buildTrack(seed) {
  const r = rng(seed), T = { obs: [], coeurs: [], tapis: [], cadeaux: [] };
  let s = 32, gift = -45, was = '';
  const R = n => Math.floor(r() * n), one = a => a[R(a.length)];
  const beat = () => vAt(s) * lerp(1, .8, s / LEN), step = k => { s += beat() * k; };
  const put = (ks, len = 0) => ks.forEach((k, l) => { if (k) T.obs.push({ k, l, s, e: s + (len || DEEP[k]) }); });
  const heart = (l, q, y = .8) => T.coeurs.push({ l, s: q, y });
  const line = (l, a, b) => { for (let q = a; q <= b; q += 2.2) heart(l, q); };
  const arc = l => { for (let k = -2; k <= 2; k++) heart(l, s + .25 + k * 1.5, 2.3 - k * k * .28); };
  const solid = () => one(['mur', 'caisse']);
  const open = l => [0, 1, 2].map(k => (k === l ? 0 : solid()));
  const before = l => { const g = beat(); line(l, s - g * .55, s - g * .15); };
  const SEC = {
    mur() { const o = R(3); put(open(o)); if (r() < .6) before(o); },
    haie() { const k = ['bas', 'bas', 'bas'], c = R(3); if (s > 200 && r() < .6) k[c] = 'caisse'; put(k); if (r() < .6) arc((c + 1) % 3); },
    portique() { const k = ['haut', 'haut', 'haut'], c = R(3); if (s > 200 && r() < .6) k[c] = 'mur'; put(k); if (r() < .4) before((c + 1) % 3); },
    mix() {
      const k = [0, 1, 2].map(() => one([0, 'bas', 'haut', 'mur', 'caisse']));
      if (k.every(x => SOLID[x])) k[R(3)] = one(['bas', 'haut']);
      if (k.filter(x => !x).length > 1) k[R(3)] = 'mur';
      put(k); if (r() < .4) before(k.findIndex(x => !SOLID[x]));
    },
    slalom() { let o = R(3); const n = 3 + R(2); for (let i = 0; i < n; i++) { put(open(o)); before(o); if (i < n - 1) { o = o === 1 ? one([0, 2]) : 1; step(.85); } } },
    trou() { const k = ['trou', 'trou', 'trou'], c = R(3); if (s > 300 && r() < .5) k[c] = 'mur'; put(k, vAt(s) * .27); s += 1; arc((c + 1) % 3); },
    combo() { const a = r() < .5; put(Array(3).fill(a ? 'bas' : 'haut')); step(1); put(Array(3).fill(a ? 'haut' : 'bas')); if (s > 400) { step(1); put(Array(3).fill(a ? 'bas' : 'haut')); } },
    couloir() { // un long bloc sépare la piste : ce qui est à l'intérieur se passe des deux côtés sans avoir à traverser
      const m = R(3), g = beat(), s0 = s, side = [0, 1, 2].filter(l => l !== m);
      T.obs.push({ k: 'long', l: m, s: s0, e: s0 + g * 2.5 });
      for (const f of [.95, 1.9]) {
        s = s0 + g * f; const k = [0, 0, 0], c = one(side); k[c] = one(['bas', 'haut']);
        const d = side.find(l => l !== c); if (m !== 1 && r() < .6) k[d] = solid(); else if (r() < .5) k[d] = one(['bas', 'haut']);
        put(k); if (r() < .7) line(c, s - g * .6, s - g * .3);
      }
      s = s0 + g * 2.5;
    },
    pont() { const o = R(3), n = vAt(s) * .85; put([0, 1, 2].map(l => (l === o ? 0 : 'vide')), n); line(o, s, s + n); s += n * .9; },
    tapis() { const l = R(3); T.tapis.push({ l, s }); line(l, s + 4, s + beat() * 1.1); step(.75); },
    cadeaux() { const no = r() < .5 ? R(3) : -1; for (let l = 0; l < 3; l++) if (l !== no) T.cadeaux.push({ l, s }); step(-.15); },
  };
  const LIST = [['mur', 0, 2], ['haie', 0, 2], ['portique', 0, 2], ['mix', 60, 4], ['trou', 90, 2.5], ['tapis', 60, 1.5], ['slalom', 130, 2], ['combo', 180, 1.6], ['couloir', 160, 2], ['pont', 230, 1.6]];
  while (s < LEN - 52) {
    let k = 'cadeaux';
    if (s - gift > 100) gift = s;
    else {
      const L = LIST.filter(x => s >= x[1] && x[0] !== was); let z = r() * L.reduce((q, x) => q + x[2], 0);
      k = L.find(x => (z -= x[2]) < 0)?.[0] || 'mur';
    }
    was = k; SEC[k](); step(1);
  }
  for (let l = 0; l < 3; l++) T.tapis.push({ l, s: LEN - 24 });   // sprint final
  for (const k in T) { T[k].sort((p, q) => p.s - q.s || p.l - q.l); T[k].forEach((o, i) => { o.i = i; }); }
  return T;
}

/* ================================================================ le coureur (sans affichage : le robot d'essai s'en sert aussi) */
export const newRunner = l => ({ s: 0, l, x: X(l), y: 0, vy: 0, v: 0, gli: 0, turbo: 0, tapis: 0, choc: 0, vrille: 0, inv: 0, plouf: 0, saut: 0, after: 0, bump: 0, i0: 0, bris: new Map(), pris: new Set(), chocs: 0 });
const TIMERS = ['gli', 'turbo', 'tapis', 'choc', 'vrille', 'inv', 'saut', 'bump'];
export const holeAt = (T, l, s, m = 0) => T.obs.some(b => (b.k === 'trou' || b.k === 'vide') && b.l === l && s > b.s + m && s < b.e - m);

/** Une action : 'l' | 'r' | 'u' | 'd'. */
export function act(o, d, ev = () => {}) {
  if (o.plouf) return;
  if (d === 'l' || d === 'r') { const l = clamp(o.l + (d === 'l' ? -1 : 1), 0, 2); if (l !== o.l) { o.l = l; ev('cote'); } else ev('bord'); }
  else if (o.turbo) return;
  else if (d === 'u') { if (o.y > 0) o.saut = .16; else { o.vy = JUMP; o.y = .001; o.gli = 0; o.after = 0; ev('saut'); } }
  else if (o.y > 0) { o.vy = Math.min(o.vy, -19); o.after = 1; o.saut = 0; }   // en l'air : on plonge
  else { o.gli = GLISSE; ev('glisse'); }
}
export function stepRunner(o, T, dt, boost = 1, ev = () => {}) { for (let left = dt; left > 1e-6 && o.s < LEN;) { const h = Math.min(left, 1 / 60); left -= h; tick(o, T, h, boost, ev); } }
function tick(o, T, h, boost, ev) {
  if (o.turbo && o.turbo <= h * 1.5) { if (holeAt(T, o.l, o.s, -1.5)) o.turbo += h; else o.inv = Math.max(o.inv, .5); } // jamais lâché au-dessus d'un trou
  for (const k of TIMERS) o[k] = Math.max(0, o[k] - h);
  if (o.plouf) { // tombé dans un trou : on ressort un peu plus loin
    o.y = Math.max(-3.4, o.y - 9 * h); o.plouf = Math.max(0, o.plouf - h);
    if (o.plouf) return;
    const l = [o.l, 1, 0, 2].find(k => !holeAt(T, k, o.s, -.8));
    if (l === undefined) o.s = Math.max(...T.obs.filter(b => b.s < o.s && b.e > o.s - 1).map(b => b.e)) + .8; else o.l = l;
    o.x = X(o.l); o.y = .6; o.vy = 7; o.v = 5; o.inv = 1.5; ev('sort'); return;
  }
  const goal = vAt(o.s) * (o.turbo ? 1.5 : o.tapis ? 1.3 : 1) * boost * (o.choc ? .4 : 1);
  o.v = ease(o.v, goal, h, goal > o.v ? .3 : .12); o.s += o.v * h;
  const m = LANE / .15 * h; o.x += clamp(X(o.l) - o.x, -m, m);
  if (o.turbo) { o.y = ease(o.y, .45, h, .1); o.vy = 0; o.gli = 0; }
  else if (o.y > 0) {
    o.y += o.vy * h - GRAV * h * h / 2; o.vy -= GRAV * h;
    if (o.y <= 0) { o.y = 0; o.vy = 0; ev('sol'); if (o.after) { o.after = 0; o.gli = GLISSE; ev('glisse'); } else if (o.saut) { o.saut = 0; act(o, 'u', ev); } }
  }
  while (o.i0 < T.obs.length && T.obs[o.i0].e < o.s - 2) o.i0++;
  for (let i = o.i0; i < T.obs.length && T.obs[i].s < o.s + 1; i++) {
    const b = T.obs[i], dx = Math.abs(o.x - X(b.l)), leaving = o.l !== b.l && dx > .5;
    if (dx > .95 || leaving && b.k !== 'long' || o.bris.has(b.i)) continue;
    if (b.k === 'trou' || b.k === 'vide') { if (!o.turbo && !o.inv && o.y <= 0 && o.s > b.s + .35 && o.s < b.e - .35) { o.plouf = .8; o.v = 0; o.gli = 0; o.chocs++; ev('plouf', b); return; } continue; }
    if (o.s < b.s - .35 || o.s > b.e + .15) continue;
    if (b.k === 'bas' && o.y > .55 || b.k === 'haut' && o.gli && o.y < .5) continue;
    if (o.turbo) { o.bris.set(b.i, 0); ev('casse', b); continue; }
    if (o.inv) continue;
    if (SOLID[b.k] && o.s > b.s + .8) { // par le côté : on rebondit dans son couloir
      if (b.k !== 'long') continue;
      o.l = clamp(b.l + (o.x < X(b.l) || b.l === 2 ? -1 : 1), 0, 2); if (!o.bump) { o.bump = .3; o.choc = Math.max(o.choc, .25); o.chocs++; ev('cogne', b); } continue;
    }
    o.bris.set(b.i, 0); trip(o, .75); o.chocs++; ev('choc', b);
  }
}
/** Trébucher : on ralentit, puis on est tranquille un instant. */
function trip(o, d) { o.choc = d; o.v *= .3; o.inv = d + .7; o.gli = 0; if (o.vy > 0) o.vy = 0; }

/* ================================================================ les décors */
const TAU = Math.PI * 2;
const THEMES = [
  {
    e: '🍳', name: 'La cuisine géante', lane: ['#eebd7d', '#f7d39d'], kerb: ['#e5484d', '#fffaf0'], under: '#dc4a32', splash: '#ff6a4a', emo: ['🍕', '🍩', '🥕', '🧀', '🍓', '🥐'],
    env: { sky: [.7, .64, .6], ground: [.46, .32, .26], sun: [.66, .56, .42], fog: '#ffe6c4', bg: ['#ff9f5f', '#ffe6c4'] },
    props: [
      (R) => { R.draw(R.cone, { p: [0, .55, 0], r: [Math.PI, 0, 0], s: [1.9, 1.7, 1.9], c: '#c9713a' }); R.draw(R.ball, { p: [0, 1.35, 0], s: [1.9, 1.2, 1.9], c: '#ff9ec4' }); R.draw(R.ball, { p: [0, 2, 0], s: .5, c: '#e11d48' }); },
      (R) => { R.draw(R.rbox(.34, 2.6, .16, .08), { p: [0, 1.3, 0], c: '#c7d0e0' }); R.draw(R.rbox(1, .4, .16, .08), { p: [0, 2.7, 0], c: '#c7d0e0' }); for (const k of [-.4, 0, .4]) R.draw(R.box, { p: [k, 3.25, 0], s: [.15, .9, .12], c: '#dfe6f2' }); },
      (R, t) => { R.draw(R.cyl, { p: [0, .7, 0], s: [2.2, 1.4, 2.2], c: '#3f4d6b' }); R.draw(R.ring, { p: [0, 1.4, 0], s: [2.4, 1.6, 2.4], c: '#9fb0cc' }); R.draw(R.box, { p: [1.8, 1.1, 0], s: [1.6, .22, .3], c: '#22283a' }); R.draw(R.ball, { p: [Math.sin(t * 2) * .2, 2 + t * .7 % 1, 0], s: .8, c: '#fff', a: .35 * (1 - t * .7 % 1), shadow: false }); },
      (R) => { R.draw(R.ball, { p: [0, .85, 0], s: [2, 1.7, 2], c: '#e8352e' }); R.draw(R.star, { p: [0, 1.72, 0], r: [-1.57, 0, 0], s: 1.1, c: '#3f9d3a' }); },
    ],
    mur(R, b) { const j = Math.max(0, Math.sin(b.i + b.t * 5)) * .22; for (const z of [-.2, .22]) R.draw(R.rbox(1.05, .9, .2, .1), { p: [0, 2.05 + j, z], c: '#dc9544' }); R.draw(R.rbox(1.85, 1.95, 1.15, .3), { p: [0, .97, 0], c: '#d5dcea' }); R.draw(R.rbox(1.3, .18, .06, .03), { p: [0, .5, .6], c: '#ff5c5c' }); },
    long(R, z, len, i) { R.draw(R.rbox(1.75, 2, 5, .8), { p: [0, 1, z], s: [1, 1, len / 5], c: '#d98a3c' }); for (const k of [-.25, .2]) R.draw(R.rbox(1.1, .1, .5, .05), { p: [0, 1.98, z + k * len], r: [0, .5, 0], c: '#f7cf8f' }); },
  },
  {
    e: '🛁', name: 'La salle de bain', lane: ['#f3fbff', '#aedff2'], kerb: ['#2fa9d0', '#ffffff'], under: '#4cc3ea', splash: '#e8fbff', emo: ['🧼', '🧽', '🪥', '🩲', '🫧', '🐠'],
    env: { sky: [.68, .74, .86], ground: [.36, .46, .56], sun: [.55, .53, .47], fog: '#dff7ff', bg: ['#69c9ff', '#dff7ff'] },
    props: [
      (R, t) => { const b = Math.sin(t * 2) * .12; R.draw(R.ball, { p: [0, .8 + b, 0], s: [1.8, 1.35, 2.2], c: '#ffd52e' }); R.draw(R.ball, { p: [0, 1.85 + b, .65], s: 1.15, c: '#ffd52e' }); R.draw(R.cone, { p: [0, 1.75 + b, 1.35], r: [1.57, 0, 0], s: [.5, .6, .3], c: '#ff8a1f' }); for (const k of [-.28, .28]) R.draw(R.ball, { p: [k, 2.05 + b, 1.12], s: .2, c: '#1d1b2e' }); },
      (R) => { for (const k of [0, 1]) { R.draw(R.cyl, { p: [k * .25, .75 + k * 1.45, 0], s: [1.9, 1.4, 1.9], c: '#ffffff' }); R.draw(R.disc, { p: [k * .25, 1.46 + k * 1.45, 0], s: [.7, 1, .7], c: '#c49a6c' }); } },
      (R, t) => { for (const k of [0, 1, 2]) { const u = (t * .25 + k / 3) % 1; R.draw(R.ball, { p: [Math.sin(k * 2 + t) * .7, u * 5, k * .4], s: .7 + k * .25, c: '#d8f4ff', a: .42 * (1 - u), shadow: false }); } },
      (R) => { R.draw(R.rbox(.42, 3.4, .3, .14), { p: [0, 1.7, 0], c: '#ff6fa8' }); R.draw(R.rbox(.5, 1, .5, .1), { p: [0, 3.2, .35], c: '#f2fbff' }); R.draw(R.rbox(.52, .3, .52, .1), { p: [0, 3.2, .38], c: '#38bdf8' }); },
    ],
    mur(R, b) { for (let k = 0; k < 4; k++) R.draw(R.rbox(1.85, .62, 1.2, .28), { p: [Math.sin(b.i + k * 2) * .07, .32 + k * .61, 0], c: ['#ff7aa8', '#ffd166', '#5ad1c0', '#8f7bff'][(b.i + k) % 4] }); },
    long(R, z, len, i) { R.draw(R.rbox(1.75, 2.1, 5, .5), { p: [0, 1.05, z], s: [1, 1, len / 5], c: ['#ff9cc2', '#9be3c9', '#ffe08a', '#b7a8ff'][i % 4] }); R.draw(R.rbox(1.1, .12, 2.6, .05), { p: [0, 2.1, z], c: '#ffffff' }); },
  },
  {
    e: '🧀', name: 'La lune en fromage', lane: ['#ffd65c', '#ffc632'], kerb: ['#ff8433', '#fff3c4'], under: '#231a57', splash: '#a78bfa', emo: ['👽', '🛸', '🐄', '🐭', '🚀', '👾'], night: 1,
    env: { sky: [.62, .6, .92], ground: [.4, .28, .5], sun: [.62, .56, .5], fog: '#4a35a0', bg: ['#0d0930', '#4a35a0'] },
    props: [
      (R) => { R.draw(R.extrude('part', [[-1.3, 0], [1.3, 0], [1.3, 1.5], [-1.3, .5]], 1.3), { p: [0, .1, 0], c: '#ffcf45' }); for (const [x, y, s] of [[.6, .8, .5], [-.4, .35, .36], [.05, .7, .28]]) R.draw(R.ball, { p: [x, y, .6], s: [s, s, .3], c: '#dd9f1c' }); },
      (R, t) => { const y = 3 + Math.sin(t * 1.6) * .4; R.draw(R.ball, { p: [0, y, 0], s: [2.8, .7, 2.8], c: '#a5b4fc' }); R.draw(R.ball, { p: [0, y + .35, 0], s: [1.3, 1.2, 1.3], c: '#7ef0d2', a: .6 }); for (let k = 0; k < 4; k++) R.draw(R.ball, { p: [Math.cos(t * 2 + k * 1.57) * 1.2, y - .1, Math.sin(t * 2 + k * 1.57) * 1.2], s: .26, c: '#fff27a', glow: 1, shadow: false }); },
      (R, t) => { R.draw(R.ball, { p: [0, 2.6, 0], s: 2, c: '#ff7ab0' }); R.draw(R.ring, { p: [0, 2.6, 0], r: [.4, t * .3, .3], s: [3.6, .7, 3.6], c: '#ffe28a' }); },
      (R) => { R.draw(R.cone, { p: [0, .5, 0], s: [2.6, 1.2, 2.6], c: '#f0b429' }); R.draw(R.ring, { p: [0, .95, 0], s: [1.1, 1, 1.1], c: '#ffd866' }); },
    ],
    mur(R, b) { R.draw(R.rbox(1.85, 2.5, 1.15, .16), { p: [0, 1.25, 0], c: '#ff9d2e' }); for (const [x, y, s] of [[-.4, 1.8, .6], [.45, 1.2, .5], [-.3, .6, .42], [.35, 2.15, .3]]) R.draw(R.ball, { p: [x, y, .52], s: [s, s, .26], c: '#c96a12' }); },
    long(R, z, len, i) { R.draw(R.rbox(1.75, 2.1, 5, .6), { p: [0, 1.05, z], s: [1, 1, len / 5], c: i % 2 ? '#7c8cff' : '#9aa7ff' }); for (const k of [-.25, .25]) for (const x of [-.88, .88]) R.draw(R.ball, { p: [x, 1.35, z + k * len], s: [.12, .7, .9], c: '#fff27a', glow: .8, shadow: false }); },
  },
];
/** Le décor change à chaque course du match. */
const themeOf = (id, n) => THEMES[(Math.floor(rng(id + '|décor')() * 3) + n) % 3];

const fmt = (ms, d = 2) => (ms >= ABANDON ? 'Abandon' : (ms / 1000).toFixed(d).replace('.', ',') + ' s');
const ITEMS = { ban: '🍌', prout: '💨', tour: '🥴', fus: '🚀' };

/* ================================================================ une course à l'écran */
function createRace(api, stage, { g, n, of, score, rival, solo, timeOf, onDone }) {
  const { esc, av, nameOf, haptic, reducedMotion, store } = api;
  const I = stage.me, O = stage.other, R = stage.R, seed = `${g.id}|${n}`, key = `c${n}`, name = nameOf(O);
  const trk = buildTrack(seed), th = themeOf(g.id, n), home = { a: 0, b: 2 };
  const me = Object.assign(newRunner(home[I]), { ph: 0, lean: 0, fin: 0, ms: 0, jauge: 0, item: '', roll: 0, tour: 0, prout: 0, sq: 1 });
  const Q = { s: 0, x: X(home[O]), y: 0, v: 0, ph: 0, lean: 0, p: 0, f: 0, fin: 0, sq: 1 };   // l'autre, tel qu'affiché
  let P = null, T = 0, tt = -9, poll = 0, saved = 0, started = false, slow = 0, dead = false, resumed = false, bn = 0, phase = 'run', lateSince = 0, gap = 0;
  const bananes = new Map(), parts = [], cam = { s: 0, x: 0, yaw: Math.PI - .5, d: 11, fov: 60, h: 4 };
  if (R) { Object.assign(R.env, th.env, { near: 42, far: 88, shadow: 17, dir: [.4, 1, .5], at: [0, 0, -9] }); }

  /* ---- décor planté sur les côtés */
  const deco = []; { const r = rng(seed + '|déco'); for (const side of [-1, 1]) for (let s = 14 + r() * 5; s < LEN - 6; s += 5 + r() * 4) deco.push({ s, x: side * (5.4 + r() * 5), k: r() < .3 ? -1 : Math.floor(r() * th.props.length), e: th.emo[Math.floor(r() * th.emo.length)], z: .85 + r() * .6, r: r() * TAU, t: r() * 9 }); }
  const stars = th.night ? Array.from({ length: 26 }, (_, i) => { const r = rng('étoile' + i); return [(r() - .5) * 90, 6 + r() * 46, -78 - r() * 10, .25 + r() * .35]; }) : [];

  /* ---- affichage par-dessus */
  stage.hud.innerHTML = `<div class="co-bar"><i class="co-fill"></i><span class="co-mk p-${O}">${av(O)}</span><span class="co-mk p-${I} moi">${av(I)}</span><em>🏁</em></div>`;
  const L = document.createElement('div'); L.className = 'co-ui';
  L.innerHTML = `<div class="co-info"><span class="du-pill co-n">${of > 1 ? `Course ${n}/${of} · ${score[I]}–${score[O]}` : th.name}</span><span class="du-pill co-rk"></span></div>
    <div class="co-far up" hidden>${av(O)}<b></b></div><div class="co-far down" hidden>${av(O)}<b></b></div><div class="co-far side" hidden>${av(O)}</div>
    <div class="co-jauge"><i>💗</i><span><b></b></span><em>TURBO</em></div>
    <button type="button" class="co-item" aria-label="Utiliser l'objet" hidden><i></i></button>
    <div class="co-aide"><b>${th.e} ${esc(th.name)}</b><span><i>👈👉</i>Couloir</span><span><i>👆</i>Sauter</span><span><i>👇</i>Glisser</span></div>`;
  stage.layer.appendChild(L);
  const q = s => L.querySelector(s), bar = stage.hud.firstElementChild, mk = { [I]: bar.querySelector('.moi'), [O]: bar.querySelector('.co-mk') };
  const el = { fill: bar.querySelector('.co-fill'), rk: q('.co-rk'), up: q('.co-far.up'), down: q('.co-far.down'), side: q('.co-far.side'), j: q('.co-jauge'), jb: q('.co-jauge b'), item: q('.co-item'), ii: q('.co-item i'), aide: q('.co-aide') };
  const memo = new Map(), set = (k, v, fn) => { if (memo.get(k) !== v) { memo.set(k, v); fn(v); } };   // n'écrit dans la page que ce qui change

  /* ---- particules : [s, x, y] qui volent */
  function puff(s, x, y, n, cs, { v = 4, up = 4, size = .28, life = .7, g = 9, box = 0 } = {}) {
    for (let i = 0; i < n && parts.length < 90; i++) { const a = Math.random() * TAU, k = Math.random() * v; parts.push({ s, x, y, vs: Math.cos(a) * k, vx: Math.sin(a) * k, vy: up * (.4 + Math.random()), c: cs[i % cs.length], z: size * (.6 + Math.random() * .8), t: 0, l: life * (.7 + Math.random() * .6), g, box, r: Math.random() * 6 }); }
  }
  const CONF = ['#7c5cff', '#ff5c8a', '#ffd23f', '#34d399', '#60a5fa', '#ff8a3d'];
  const party = (s, x) => { for (const k of [-1, 1]) puff(s + 1, x + k * 2.4, .5, 26, CONF, { v: 3.5, up: 11, size: .26, life: 2, g: 10, box: 1 }); };

  /* ---- ce qui arrive à mon personnage */
  const ev = (type, b) => {
    if (type === 'saut') { stage.sfx('jump', .7); me.sq = 1.25; }
    else if (type === 'sol') { stage.sfx('land', .35); me.sq = .72; puff(me.s, me.x, .1, 4, ['#ffffff'], { v: 2, up: 1.4, size: .2, life: .35 }); }
    else if (type === 'glisse') { stage.sfx('whoosh', .5); me.sq = .8; }
    else if (type === 'cote') stage.sfx('tick', .5);
    else if (type === 'casse') { stage.sfx('boom', .4); haptic(12); burstOf(b); }
    else if (type === 'choc') { stage.sfx('bad'); stage.sfx('hit', .9); haptic([25, 30, 25]); stage.shake(); burstOf(b); stage.push(); }
    else if (type === 'cogne') { stage.sfx('wall'); haptic(18); }
    else if (type === 'plouf') { stage.sfx('slip'); setTimeout(() => { if (!dead) stage.sfx('land'); }, 260); haptic([20, 40, 20]); puff(me.s, me.x, -1.6, 16, [th.splash, '#ffffff'], { v: 3.5, up: 8, size: .4, life: .9, g: 16 }); stage.flash('Plouf !', 800); stage.push(); }
    else if (type === 'sort') { stage.sfx('jump'); puff(me.s, me.x, 0, 8, [th.splash], { up: 5 }); }
  };
  const burstOf = b => puff((b.s + Math.min(b.e, b.s + 2)) / 2, X(b.l), 1, 12, b.k === 'bas' ? ['#ff4d5e', '#ffffff'] : b.k === 'haut' ? ['#38bdf8', '#fff27a'] : b.k === 'caisse' ? ['#b9783c', '#e0a464'] : [th.lane[0], '#ffffff', th.kerb[0]], { v: 6, up: 6, size: .42, life: .8, g: 14, box: 1 });
  function turbo(d, txt) { me.turbo = Math.max(me.turbo, d); me.choc = 0; me.vrille = 0; stage.sfx('whoosh'); stage.sfx('star'); haptic([10, 30, 10]); stage.flash(txt, 800); stage.push(); }

  /* ---- objets */
  function pickItem() {
    const w = solo || !stage.here() || Q.fin ? { fus: 1 } : gap > 3 ? { fus: 32, ban: 22, prout: 22, tour: 24 } : { fus: 10, ban: 42, prout: 26, tour: 22 };
    let z = Math.random() * Object.values(w).reduce((a, b) => a + b); return Object.keys(w).find(k => (z -= w[k]) < 0) || 'fus';
  }
  function use() {
    if (!me.item || me.roll || me.fin || me.plouf || !started) return;
    const k = me.item, id = I + ++bn; me.item = ''; haptic(12);
    if (k === 'fus') return turbo(2.4, '🚀 Turbo !');
    if (solo || !stage.here() || Q.fin) { stage.flash('Personne à embêter !', 900); return; }
    if (k === 'ban') {
      stage.sfx('whoosh');
      if (gap > 2) { bananes.set(id, { fly: T, s0: me.s, x0: me.x, l: 1, s: me.s + 30, wait: 1 }); stage.send('lance', [id]); stage.flash('🍌 Lancée !', 800); }
      else { const l = Math.round(me.x / LANE) + 1, s = spot(l, me.s - 1.7, -1); bananes.set(id, { l, s, mine: T, fly: T, s0: me.s, x0: me.x }); stage.send('ban', [id, l, r2(s)]); }
    } else { stage.sfx(k === 'prout' ? 'prout' : 'slip', .7); stage.send(k); }
  }
  /** Endroit libre pour une banane : ni sur un trou, ni collée à un obstacle (elle doit rester évitable). */
  function spot(l, s, dir = 1) { for (let i = 0; i < 24; i++, s += dir * 1.2) if (!trk.obs.some(b => b.l === l && s > b.s - 4 && s < b.e + 3)) return s; return s; }
  function slip(id) {
    bananes.delete(id); if (me.turbo) { puff(me.s, me.x, .5, 6, ['#ffe135']); return; }
    trip(me, .95); me.vrille = .95; me.chocs++; stage.sfx('slip'); haptic([30, 40, 30]); stage.flash('🍌 Zwip !', 900); stage.send('aie', ['ban', id]);
  }
  function crossed(b, back) { return b.s > me.s - back && b.s < me.s + .5 && Math.abs(me.x - X(b.l)) < .95 && me.y < .5; }
  function cloud() {
    me.prout = 3; stage.sfx('prout'); haptic([30, 30, 60]);
    L.querySelector('.co-prout')?.remove();
    const d = document.createElement('div'); d.className = 'co-prout';
    d.innerHTML = Array.from({ length: 11 }, (_, i) => `<i style="left:${[50, 22, 78, 38, 64, 12, 88, 50, 28, 72, 50][i]}%;top:${[48, 40, 42, 58, 60, 62, 60, 30, 72, 74, 66][i]}%;--z:${[62, 50, 52, 46, 48, 44, 44, 46, 40, 42, 50][i]}vmin;--w:${i * .13}s"></i>`).join('') + '<b>💨</b>';
    L.appendChild(d);
  }

  /* ---- arrivée */
  function finish(ms) {
    if (me.fin) return;
    me.fin = T || .001; me.ms = ms; me.s = Math.max(me.s, ms < ABANDON ? LEN : me.s); me.turbo = me.tapis = me.choc = me.plouf = me.tour = 0; me.item = ''; phase = 'fin';
    L.querySelector('.co-prout')?.remove(); stage.canvas.style.transform = '';
    if (!timeOf(n, I)) store.upsert('games', { id: `${g.id}|${n}|${I}`, kind: 'course-temps', g: g.id, n, w: I, ms }, { notify: !stage.here() });
    if (ms < ABANDON) { slow = 1.3; party(LEN + 1, me.x); stage.sfx('goal'); haptic([15, 40, 15, 40, 30]); stage.flash(fmt(ms), 1500); } else stage.flash('Temps écoulé !', 1400);
    stage.push();
  }

  /* ---------------------------------------------------------------- à chaque image */
  function simulate(dt, t) {
    if (!started) { // reprise après une fermeture de l'écran : même départ, on repart d'où on en était
      started = true; stage.sfx('whoosh', .6);
      const st = stage.now() - t * 1000, sv = JSON.parse(localStorage.getItem('duo:co-pos') || 'null');
      if (!solo && sv?.k === seed && Math.abs(sv.st - st) < 1500 && sv.s < LEN) { me.s = sv.s; me.inv = 2; resumed = true; me.i0 = 0; cam.s = me.s; }
    }
    if (t >= ABANDON / 1000) return finish(ABANDON);
    if (t - saved > 1 || t < saved) { saved = t; localStorage.setItem('duo:co-pos', JSON.stringify({ k: seed, st: Math.round(stage.now() - t * 1000), s: Math.round(me.s) })); }
    // coup de pouce discret à la personne qui est derrière
    stepRunner(me, trk, dt, 1 + (P && !solo && !Q.fin ? clamp((gap - 5) * .0035, 0, .1) : 0), ev);
    for (const k of ['tour', 'prout', 'roll']) { const was = me[k]; me[k] = Math.max(0, me[k] - dt); if (was && !me[k] && k === 'roll') { stage.sfx('coin', .7); haptic(8); } }
    const near = (o, r) => Math.abs(o.s - me.s) < r && Math.abs(X(o.l) - me.x) < 1;
    if (!me.plouf) {
      for (const c of trk.coeurs) if (c.s > me.s - 2 && c.s < me.s + 2 && !me.pris.has('c' + c.i) && near(c, .8) && Math.abs(c.y - me.y - .8) < 1.15) {
        me.pris.add('c' + c.i); stage.sfx('coin', .35); puff(c.s, X(c.l), c.y, 3, ['#ff8ab5', '#ffffff'], { v: 2, up: 3, size: .16, life: .4 });
        if (!me.turbo && ++me.jauge >= JAUGE) { me.jauge = 0; turbo(2, '💗 Turbo !'); }
      }
      for (const c of trk.cadeaux) if (!me.pris.has('g' + c.i) && near(c, .9)) {
        me.pris.add('g' + c.i); puff(c.s, X(c.l), 1, 10, CONF, { v: 4, up: 5, size: .2, box: 1 });
        if (!me.item) { me.item = pickItem(); me.roll = .65; stage.sfx('dice', .6); haptic(10); }
      }
      for (const c of trk.tapis) if (!me.pris.has('t' + c.i) && c.s < me.s + .3 && c.s > me.s - 2.6 && Math.abs(X(c.l) - me.x) < 1 && me.y < .4) { me.pris.add('t' + c.i); me.tapis = 1.1; stage.sfx('whoosh'); haptic(8); }
      for (const [id, b] of bananes) if (!b.wait && (!b.mine || T - b.mine > .6) && !me.inv && crossed(b, .5)) { slip(id); break; }
    }
    if (me.s >= LEN) finish(clamp(Math.round((t - (me.s - LEN) / Math.max(1, me.v)) * 1000), 1, ABANDON - 1));
  }

  function animate(o, dt, mine) {
    const sp = o.v * (mine && slow > 0 ? .35 : 1); o.ph += Math.min(sp, 24) * dt * 1.15; o.sq = ease(o.sq, 1, dt, .09);
    const lx = o.px === undefined ? 0 : (o.x - o.px) / Math.max(dt, .004); o.px = o.x; o.lean = ease(o.lean, clamp(-lx * .035, -.35, .35), dt, .06);
  }
  function moveOther(dt) {
    if (!P) return;
    if (solo) return;
    const a = Math.min(T - P.at, .7), y = P.y > 0 || P.w > 0 ? Math.max(0, P.y + P.w * a - GRAV * a * a / 2) : P.y, s = P.s + P.v * a;
    Q.v = P.v; Q.s = Math.abs(s - Q.s) > 14 ? s : ease(Q.s + P.v * dt, s, dt, .13);
    Q.x = ease(Q.x, P.x, dt, .07); Q.y = ease(Q.y, y, dt, .035); if (Q.p !== P.p && P.p === 0) Q.sq = .75; Q.p = P.p; Q.f = P.f;
    if (P.d && !Q.fin && Q.s >= LEN - 1) { Q.fin = T; party(LEN + 1, Q.x); if (me.fin) stage.sfx('goal'); else { stage.sfx('beep'); stage.flash(`${name} est à l'arrivée !`, 1300); } }
    if (Q.f & 1 && Math.random() < dt * 40) puff(Q.s - .4, Q.x, .5, 1, ['#ffd23f', '#ff7a1a'], { v: 1, up: 1, size: .35, life: .4, g: 0 });
    if (Q.f & 2 && Math.random() < dt * 26) puff(Q.s, Q.x, 1.2, 1, ['#9acd32', '#7aa82a'], { v: 2, up: 1.5, size: .7, life: .8, g: -1 });
  }

  function frame(dt, t, running) {
    if (dead) return;
    T += dt; tt = t; gap = P && !solo ? Q.s - me.s : 0; slow = Math.max(0, slow - dt);
    if (running && !me.fin) simulate(dt, t);
    if (me.fin) { // on finit sur sa lancée, puis on danse
      const k = slow > 0 ? .35 : 1; if (me.ms < ABANDON) { me.s = ease(me.s, LEN + 8 + (I === 'a' ? .5 : 0), dt * k, .7); me.x = ease(me.x, X(home[I]) * .5, dt * k, .4); }
      me.v = me.ms < ABANDON ? Math.max(0, LEN + 8 - me.s) * 1.5 : 0; me.y = me.v < 1.5 ? Math.abs(Math.sin(T * 7)) * .5 : ease(me.y, 0, dt, .1); me.vy = 0; me.gli = 0;
    }
    animate(me, dt, true); moveOther(dt); animate(Q, dt);
    if (me.turbo && Math.random() < dt * 60) puff(me.s - .5, me.x, me.y + .4, 1, ['#ffd23f', '#ff7a1a', '#ffffff'], { v: 1.2, up: 1.2, size: .36, life: .35, g: 0 });
    for (let i = parts.length; i--;) { const p = parts[i]; p.t += dt; if (p.t > p.l) { parts.splice(i, 1); continue; } p.s += p.vs * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= p.g * dt; if (p.y < .06 && p.vy < 0 && p.s < LEN + 30 && Math.abs(p.x) < 3.4 && p.box) { p.y = .06; p.vy = 0; p.vs *= .9; p.vx *= .9; } }
    for (const [k, v] of me.bris) me.bris.set(k, v + dt);
    if ((poll -= dt) < 0) { poll = .3; watch(); }
    if (me.tour && !reducedMotion()) stage.canvas.style.transform = `rotate(${(Math.sin(T * 3.2) * 3).toFixed(2)}deg) scale(1.13)`; else set('tr', me.tour > 0, () => { stage.canvas.style.transform = ''; });
    camera(dt, t); if (R) draw(t); hud(t);
  }

  /** Suite de la course d'après les enregistrements : l'autre a déjà couru, résultat, absence. */
  function watch() {
    const his = timeOf(n, O);
    if (!me.fin) { if (his && !solo && tt < -5) onDone('solo'); return; }   // son temps est arrivé pendant que j'attendais : je cours contre lui
    if (phase === 'res') { const w = stage.peerKey === `c${n + 1}`; set('peer', w, () => { const x = stage.root.querySelector('.co-att'); if (x) x.textContent = w ? `${name} est déjà sur la ligne de départ !` : ''; }); return; }
    if (his) {
      if (!Q.fin && !solo && his < ABANDON && P && Q.s < LEN - 1 && T - P.at < 1) return;     // laisse-moi voir son arrivée
      if (T - me.fin < 2.7 || Q.fin && T - Q.fin < 1.9) return;
      phase = 'res'; stage.end(); onDone('res');
    } else {
      const late = T - me.fin > 3 && (!P || T - P.at > 4);
      if (late !== !!lateSince) { lateSince = late ? T : 0; stage.panel(late ? `<b>Ton temps : ${fmt(me.ms)}</b><small>${esc(name)} n'est plus sur la piste. Son personnage t'attend de pied ferme : le résultat tombera dès son arrivée.</small><button type="button" class="btn ghost" data-co="quit">Quitter la piste</button>` : null); }
    }
  }

  /* ---------------------------------------------------------------- caméra */
  function camera(dt, t) {
    let s = me.s, x = me.x * .62, yaw = 0, d = 7.3, h = 4.5, fov = 62 + (me.turbo ? 13 : me.tapis ? 7 : 0), tau = .25;
    if (!me.fin && t < 0) { const k = clamp((t + 2.9) / 2.5, 0, 1), e = k * k * (3 - 2 * k); s = 0; x = me.x * .62 * e; yaw = lerp(Math.PI - .35 + Math.sin(T * .4) * .25, 0, e); d = lerp(10.5, 7.3, e); h = lerp(2.6, 4.5, e) + Math.sin(e * Math.PI) * 2; cam.yaw = yaw; cam.s = 0; tau = .01; }
    else if (me.fin) {
      tau = .5; const seeOther = P && !solo && !Q.fin && T - me.fin > 2.2 && T - P.at < 5;
      if (seeOther) { s = Q.s; x = Q.x * .62; }
      else { yaw = me.ms < ABANDON ? Math.PI - .06 + Math.sin(T * .5) * .09 : .5; x = Q.fin ? 0 : me.x * .6; d = 8.2; h = 2.5; if (Q.fin) s = LEN + 8; }
      cam.s = Math.abs(s - cam.s) < .02 ? s : seeOther && T - me.fin > 3.6 ? s : ease(cam.s, s, dt, .3);
    } else cam.s = s;
    cam.x = ease(cam.x, x, dt, me.fin ? .3 : .09); cam.yaw = ease(cam.yaw, yaw, dt, tau); cam.d = ease(cam.d, d, dt, .25); cam.h = ease(cam.h, h, dt, .25); cam.fov = ease(cam.fov, fov, dt, .18);
    if (!R) return;
    const f = (1 + Math.cos(cam.yaw)) / 2;    // 1 = de dos, 0 = de face
    R.cam = { pos: [cam.x + Math.sin(cam.yaw) * cam.d, cam.h + me.y * .12, Math.cos(cam.yaw) * cam.d], look: [cam.x, cam.ly = ease(cam.ly ?? 1.2, phase === 'res' ? -1.5 : 1.2, dt, .3), lerp(0, -5.5, f)], fov: cam.fov, far: 130 };
    cam.ahead = lerp(16, 86, f); cam.back = lerp(74, 9, f);
  }

  /* ---------------------------------------------------------------- dessin : le monde s'enroule doucement vers le bas et sur les côtés */
  const CURVE = .0013; let bx = 0;
  const at = (s, x, y) => { const d = s - cam.s; return [x + bx * d * d, y - CURVE * d * d, -d]; };
  const dir = s => { const d = s - cam.s; return [-Math.atan(2 * CURVE * d), -Math.atan(2 * bx * d), 0]; };
  const seen = (s, e = s) => e > cam.s - cam.back && s < cam.s + cam.ahead;
  const CELL = 5;

  function floor() {
    const a = Math.max(-3, Math.floor((cam.s - cam.back) / CELL)), z = Math.min(Math.ceil((LEN + 45) / CELL), Math.ceil((cam.s + cam.ahead) / CELL));
    const holes = trk.obs.filter(b => (b.k === 'trou' || b.k === 'vide') && seen(b.s, b.e));
    for (let c = a; c < z; c++) {
      const s0 = c * CELL, s1 = s0 + CELL, dd = dir(s0 + CELL / 2);
      for (let l = 0; l < 3; l++) {
        let bits = [[s0, s1]];
        for (const h of holes) if (h.l === l && h.s < s1 && h.e > s0) bits = bits.flatMap(([p, q]) => [[p, Math.min(q, h.s)], [Math.max(p, h.e), q]]).filter(([p, q]) => q - p > .05);
        for (const [p, q] of bits) R.draw(R.box, { p: at((p + q) / 2, X(l), -.3), r: dir((p + q) / 2), s: [LANE + .01, .6, q - p + .04], c: th.lane[(c + l & 1)] });
      }
      for (const k of [-1, 1]) R.draw(R.box, { p: at(s0 + CELL / 2, k * (LANE * 1.5 + .17), -.2), r: dd, s: [.34, .8, CELL + .05], c: th.kerb[c & 1] });
    }
    for (const h of holes) if (h.e < LEN) for (const q of [h.s - .12, h.e + .12]) R.draw(R.box, { p: at(q, X(h.l), .01), r: dir(q), s: [LANE, .05, .24], c: '#ffffff', shadow: false }); // bords bien visibles
    for (let d = -cam.back - 6; d < cam.ahead + 14; d += 14) { const s = cam.s + d; R.draw(R.plane, { p: at(s, 0, -3), r: dir(s), s: [170, 1, 14.6], c: th.under, shadow: false }); }
    for (const [s0, w] of [[0, 1], [LEN, 1]]) if (seen(s0)) for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) R.draw(R.box, { p: at(s0 + j * .7, (i - 2.5) * LANE / 2, .01), s: [LANE / 2, .04 * w, .7], c: i + j & 1 ? '#1d1b2e' : '#ffffff', shadow: false });
  }
  const arrow = c => R.texture('fl' + c, 128, 96, (x, w, h) => { x.lineWidth = 26; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#1b1030'; for (const [col, lw] of [['#1b1030', 30], ['#fff27a', 17]]) { x.strokeStyle = col; x.lineWidth = lw; x.beginPath(); x.moveTo(24, h - 26); x.lineTo(w / 2, 26); x.lineTo(w - 24, h - 26); x.stroke(); } });
  /** Un obstacle dépassé rentre dans le sol : il ne passe jamais devant la caméra. */
  const sunk = e => (me.fin ? 0 : clamp((me.s - e - .5) * 1.4, 0, 4));
  function obstacle(b) {
    if (b.k === 'trou' || b.k === 'vide') return;
    const hit = me.bris.get(b.i); if (hit > .7 || hit !== undefined && b.k === 'long') return;
    const fly = hit || 0, x = X(b.l), mid = (b.s + b.e) / 2;
    if (b.k === 'long') { const nb = Math.max(1, Math.round((b.e - b.s) / 5)), len = (b.e - b.s) / nb; for (let i = 0; i < nb; i++) { const s = b.s + (i + .5) * len; const low = sunk(s + len / 2); if (low < 2.4 && seen(s - 3, s + 3)) { R.push({ p: at(s, x, -low), r: dir(s) }); th.long(R, 0, len - .15, b.i + i); R.pop(); } } return; }
    const r = dir(mid), low = hit === undefined ? sunk(b.e) : 0; if (low > 3.2) return;
    R.push({ p: at(mid + fly * 9, x + (b.i & 1 ? 1 : -1) * fly * 5, fly ? fly * 7 - fly * fly * 9 : -low), r: [r[0] - fly * 8, r[1], fly * 5], s: fly ? 1 - fly : 1 });
    if (b.k === 'bas') {
      for (const k of [-.82, .82]) R.draw(R.cyl, { p: [k, .4, 0], s: [.17, .8, .17], c: '#3b3357' });
      R.draw(R.rbox(1.9, .42, .24, .1), { p: [0, .56, 0], c: '#ff3f55' });
      for (const k of [-.55, 0, .55]) R.draw(R.box, { p: [k, .56, 0], r: [0, 0, -.45], s: [.2, .4, .26], c: '#ffffff' });
      R.sprite(arrow(''), { p: [0, 1.15 + Math.sin(T * 6) * .08, .1], s: .42 });
    } else if (b.k === 'haut') {
      for (const k of [-.93, .93]) R.draw(R.cyl, { p: [k, 1.25, 0], s: [.16, 2.5, .16], c: '#3b3357' });
      R.draw(R.rbox(1.95, 1.2, .3, .12), { p: [0, 1.85, 0], c: '#1fa2f0' });
      R.draw(R.rbox(1.95, .2, .34, .08), { p: [0, 1.28, 0], c: '#fff27a' });
      R.sprite(arrow(''), { p: [0, 1.88 - Math.sin(T * 6) * .08, .25], s: .62, rot: Math.PI });
    } else if (b.k === 'mur') { b.t = T; th.mur(R, b); }
    else for (const [y, a, s] of [[.62, .12, 1.24], [1.78, -.2, 1.1]]) { // caisses empilées
      R.push({ p: [0, y, 0], r: [0, a * (b.i % 3), 0], s: [s * 1.35, s, s * 1.1] });
      R.draw(R.box, { s: .96, c: '#c98a4b' }); for (const k of [-.44, .44]) { R.draw(R.box, { p: [0, k, 0], s: [1.02, .13, 1.02], c: '#8f5a2a' }); }
      R.draw(R.box, { p: [0, 0, .48], r: [0, 0, .75], s: [.14, 1.1, .06], c: '#8f5a2a' }); R.pop();
    }
    R.pop();
  }
  function perso(o, w, { slide, fall, party: up, spin = 0, a = 1, dizzy }) {
    R.push({ p: at(o.s, o.x, o.y), r: [0, 0, o.lean] });
    drawPerso(R, { p: [0, 0, 0], ry: Math.PI + spin, w, face: stage.face(w), run: up || slide || o.y > .05 && !fall ? .15 : clamp(o.v / 9, 0, 1), ph: o.ph, t: T, sq: o.sq, a, pose: up ? 'up' : slide ? 'slide' : fall || o.y > .9 ? 'fall' : '', tilt: [fall ? .5 : 0, 0] });
    if (dizzy) for (let k = 0; k < 3; k++) R.sprite(R.emoji('⭐'), { p: [Math.cos(T * 7 + k * 2.1) * .6, 2, Math.sin(T * 7 + k * 2.1) * .6], s: .32, a });
    R.pop();
  }
  function draw(t) {
    bx = .0011 * Math.sin(cam.s / 95 + n * 2) * clamp(cam.s / 60, 0, 1);
    R.begin(); floor();
    for (const s of stars) R.draw(R.ball, { p: [s[0] + cam.x, s[1] - 6, s[2]], s: s[3] * (1 + Math.sin(T * 3 + s[0]) * .3), c: '#fff8d6', glow: 1, shadow: false });
    for (const o of deco) if (seen(o.s)) {
      if (o.k < 0) R.sprite(R.emoji(o.e), { p: at(o.s, o.x, -.6 + Math.sin(T * 2 + o.t) * .25), s: 2.6 * o.z, up: true });
      else { R.push({ p: at(o.s, o.x, -3), r: [0, o.r, 0], s: o.z * 1.35 }); th.props[o.k](R, T + o.t); R.pop(); }
    }
    for (const b of trk.obs) if (seen(b.s, b.e)) obstacle(b);
    for (const c of trk.tapis) if (seen(c.s)) {
      R.draw(R.box, { p: at(c.s + 1.1, X(c.l), .03), r: dir(c.s), s: [1.8, .06, 3.4], c: '#22d3ee', glow: .55, shadow: false });
      for (let k = 0; k < 3; k++) { const u = (T * 1.6 + k / 3) % 1; R.sprite(arrow(''), { p: at(c.s - .4 + u * 3, X(c.l), .1), flat: [-1.57, 0, 0], s: .8, a: Math.sin(u * Math.PI) }); }
    }
    for (const c of trk.coeurs) if (seen(c.s) && c.s > cam.s - 6 && !me.pris.has('c' + c.i)) R.draw(R.heart, { p: at(c.s, X(c.l), c.y + Math.sin(T * 4 + c.s) * .07), r: [0, T * 3 + c.s * .3, 0], s: .62, c: '#ff4f8b', glow: .3 });
    for (const c of trk.cadeaux) if (seen(c.s) && !me.pris.has('g' + c.i)) {
      R.push({ p: at(c.s, X(c.l), .95 + Math.sin(T * 3 + c.l) * .12), r: [0, T * 1.6 + c.l, 0] });
      R.draw(R.rbox(1.05, .95, 1.05, .12), { c: ['#8b5cf6', '#ec4899', '#10b981'][c.l], glow: .15 });
      R.draw(R.box, { s: [.24, 1, 1.1], c: '#ffe27a', glow: .2 }); R.draw(R.box, { s: [1.1, 1, .24], c: '#ffe27a', glow: .2 }); R.draw(R.ball, { p: [0, .56, 0], s: .34, c: '#ffe27a', glow: .2 }); R.pop();
    }
    for (const b of bananes.values()) {
      const u = b.fly ? clamp((T - b.fly) / .45, 0, 1) : 1; if (b.wait && u === 1) continue;
      const s = lerp(b.s0 ?? b.s, b.s, u), x = lerp(b.x0 ?? X(b.l), X(b.l), u);
      if (seen(s)) { R.sprite(R.emoji('🍌'), { p: at(s, x, .42 + Math.sin(u * Math.PI) * 2.4), s: .95, rot: (1 - u) * 9 }); if (u === 1) R.draw(R.disc, { p: at(s, x, .03), s: [.9, 1, .9], c: '#5b4500', a: .3 }); }
    }
    if (seen(LEN - 3, LEN + 3)) { // arche d'arrivée
      for (const k of [-1, 1]) { R.draw(R.rbox(.55, 5.4, .55, .2), { p: at(LEN, k * 3.75, 2.4), c: k < 0 ? '#7c5cff' : '#ff5c8a' }); R.draw(R.ball, { p: at(LEN, k * 3.75, 5.4), s: .9, c: '#ffd23f', glow: .3 }); }
      R.draw(R.rbox(8, 1.25, .4, .2), { p: at(LEN, 0, 4.7), c: '#1d1b2e' });
      R.sprite(R.text('ARRIVÉE', { color: '#ffe27a' }), { p: at(LEN - .3, 0, 4.72), flat: [0, 0, 0], s: 1.35 }); R.sprite(R.text('ARRIVÉE', { color: '#ffe27a' }), { p: at(LEN + .3, 0, 4.72), flat: [0, Math.PI, 0], s: 1.35 });
    }
    if (seen(LEN - 14, LEN + 22)) for (let i = 0; i < 14; i++) { const s = LEN - 12 + (i >> 1) * 5; R.sprite(R.emoji(['🥳', '👏', '🎉', '🤩', '📣', '🐥'][i % 6]), { p: at(s, (i & 1 ? 1 : -1) * 4.7, .9 + Math.abs(Math.sin(T * 5 + i)) * .7), s: 1.5 }); }
    const f = me.fin && me.v < 1.5 && me.ms < ABANDON;
    perso(me, I, { slide: me.gli > 0, fall: me.choc > 0 || me.plouf > 0, party: f, spin: me.vrille ? me.vrille * 13 : f ? Math.PI + Math.sin(T * 3) * .4 : 0, a: me.inv && !me.choc && !me.turbo && T * 9 % 1 < .4 ? .55 : 1, dizzy: me.choc > 0 || me.tour > 0 });
    if (me.turbo) { R.draw(R.cone, { p: at(me.s - 1, me.x, me.y + .55), r: [1.57, 0, 0], s: [.6, 1.1 + Math.random() * .7, .6], c: '#ffb020', glow: 1, a: .85 }); for (let i = 0; i < 12; i++) { const u = (T * 2.6 + i * .37) % 1; R.draw(R.box, { p: at(me.s + 26 - u * 34, Math.sin(i * 2.4) * 4.6, 1 + (i * 1.7) % 4), s: [.05, .05, 4], c: '#ffffff', a: .45, glow: 1 }); } }
    if (P && !solo) {
      const d = Q.s - cam.s, away = T - P.at > 2, up = Q.fin && Q.v < 1.5, blocks = !me.fin && d < 1 && (d < -.4 ? Math.abs(Q.x - cam.x) < 1.6 : Math.abs(Q.x - me.x) < 1.1), // ne me cache jamais
        side = me.fin ? 0 : clamp(1.3 - Math.abs(d), 0, 1) * clamp(1.1 - Math.abs(Q.x - me.x), 0, 1) * .6 * (O === 'b' ? 1 : -1);
      if (seen(Q.s)) { perso({ ...Q, x: Q.x + side }, O, { slide: Q.p === 1, fall: Q.p === 2 || Q.p === 3, party: up, spin: Q.f & 8 ? T * 13 : up ? Math.PI + Math.sin(T * 3) * .4 : 0, a: away ? .35 : blocks ? .4 : 1, dizzy: Q.p === 2 || Q.f & 4 }); if (!blocks) R.sprite(R.text(name, { color: O === 'a' ? '#d9ceff' : '#ffd0de' }), { p: at(Q.s, Q.x, Q.y + 2.25), s: .5 + clamp(d, 0, 50) * .012 }); }
      if (Q.f & 1 && seen(Q.s)) R.draw(R.cone, { p: at(Q.s - 1, Q.x, Q.y + .55), r: [1.57, 0, 0], s: [.6, 1.4, .6], c: '#ffb020', glow: 1, a: .8 });
    }
    for (const p of parts) if (seen(p.s)) { const k = 1 - p.t / p.l; if (p.box) R.draw(R.box, { p: at(p.s, p.x, p.y), r: [p.r + p.t * 7, p.r, p.t * 5], s: [p.z, p.z * .7, p.z * .2], c: p.c, glow: .25, shadow: false }); else R.draw(R.ball, { p: at(p.s, p.x, p.y), s: p.z * (.4 + k * .6), c: p.c, a: Math.min(.9, k * 1.4), glow: .5, shadow: false }); }
    R.end();
  }

  /* ---------------------------------------------------------------- bandeau, repères, bouton */
  function hud(t) {
    const his = solo ? (tt > 0 ? ghostAt(tt, rival) : 0) : Q.s, pct = s => r2(clamp(s / LEN, 0, 1) * 100);
    set('m', pct(me.s), v => { mk[I].style.left = v + '%'; el.fill.style.width = v + '%'; }); set('o', pct(his), v => { mk[O].style.left = v + '%'; });
    const g = his - me.s, on = started && !me.fin;
    set('rk', me.fin ? (Q.fin || solo ? '' : `👀 ${name} court encore`) : solo ? `À battre : ${fmt(rival)}` : on ? (Math.abs(g) < 1 ? '🤝' : g < 0 ? '🥇' : '🥈') : '', v => { el.rk.textContent = v; el.rk.hidden = !v; el.rk.classList.toggle('big', v.length < 3); });
    const far = on && P && !solo, up = far && g > 48, down = far && g < -3.2;
    set('up', up, v => { el.up.hidden = !v; }); set('dn', down, v => { el.down.hidden = !v; });
    if (up || down) { const k = up ? el.up : el.down; set('fm', `${Math.round(Math.abs(g))} m`, v => { el.up.lastElementChild.textContent = el.down.lastElementChild.textContent = v; }); set('fx', Math.round(50 + clamp((Q.x - cam.x) * 11, -36, 36)), () => {}); k.style.left = memo.get('fx') + '%'; }
    const z = far && !up && !down && R ? R.project(at(Q.s, Q.x, 1.1)) : null, w = R ? R.size.w : 0, cote = z?.ok ? (z.x < 14 ? 'g' : z.x > w - 14 ? 'd' : '') : '';   // à ma hauteur, mais hors de l'écran
    set('sd', cote, v => { el.side.hidden = !v; el.side.classList.toggle('g', v === 'g'); }); if (cote) set('sy', Math.round(clamp(z.y, 160, R.size.h - 170) / 6) * 6, v => { el.side.style.top = v + 'px'; });
    set('ph', !me.fin ? '' : phase === 'res' ? 'fin res' : 'fin', v => { L.className = 'co-ui ' + v; });
    set('j', me.turbo ? 'T' : me.jauge, v => { el.j.classList.toggle('on', v === 'T'); el.jb.style.width = v === 'T' ? '100%' : v / JAUGE * 100 + '%'; });
    const roll = me.roll > 0; set('it', on && me.item ? (roll ? Object.values(ITEMS)[Math.floor(T * 14) % 4] : ITEMS[me.item]) : '', v => { el.item.hidden = !v; el.ii.textContent = v; }); set('rl', roll, v => el.item.classList.toggle('roll', v));
    set('ai', t < 2.2 && !me.fin && !resumed, v => el.aide.classList.toggle('out', !v));
    if (!me.prout) set('pr', 0, () => {}); else if (memo.get('pr') !== 1) memo.set('pr', 1);
    if (!me.prout) L.querySelector('.co-prout:not(.out)')?.classList.add('out');
  }

  return {
    frame, n, key, solo, me, Q, trk, bananes, use,
    get other() { return P; }, get phase() { return phase; }, get gap() { return gap; },
    input(d) {
      if (!started || me.fin) return;
      if (me.tour && (d === 'l' || d === 'r')) d = d === 'l' ? 'r' : 'l';
      act(me, d, ev);
    },
    state: () => ({ s: r2(me.s), x: r2(me.x), y: r2(me.y), w: me.y > 0 && !me.fin ? r2(me.vy) : 0, v: started ? r2(me.plouf ? 0 : me.v) : 0, p: me.plouf ? 3 : me.choc ? 2 : me.gli ? 1 : 0, f: (me.turbo ? 1 : 0) | (me.prout ? 2 : 0) | (me.tour ? 4 : 0) | (me.vrille ? 8 : 0), d: me.fin ? me.ms : 0 }),
    recv(p, age) {
      const w = p.w - GRAV * age;
      const first = !P; P = { ...p, at: T, s: p.s + p.v * age, y: p.y > 0 && p.w ? Math.max(0, p.y + p.w * age - GRAV * age * age / 2) : p.y, w: p.w ? w : 0 };
      if (first) { Q.s = P.s; Q.x = P.x; }
    },
    event(type, d, age) {
      if (type === 'aie') { const [k, id] = d; if (id) bananes.delete(id); stage.sfx('coin'); haptic([8, 30, 8]); stage.flash({ ban: `🍌 ${name} a glissé !`, prout: `💨 Dans le nez de ${name} !`, tour: `🥴 ${name} a le tournis !` }[k], 1100); if (k === 'ban') puff(Q.s, Q.x, 1, 10, ['#ffe135', '#ffffff']); return; }
      if (type === 'bpos') { const b = bananes.get(d[0]); if (b) { b.l = d[1]; b.s = d[2]; b.wait = 0; b.s0 = me.s; b.x0 = me.x; b.fly = T; } return; }
      if (me.fin || !started) return;
      if (type === 'ban') { // déjà franchie pendant le trajet du message ? alors elle compte quand même
        const b = { l: d[1], s: d[2], fly: T, s0: Q.s, x0: Q.x }; bananes.set(d[0], b);
        if (!me.inv && age < 1 && crossed(b, me.v * age + .5)) slip(d[0]);
      } else if (age > 3) return;                    // trop vieux : l'autre était hors ligne
      else if (type === 'lance') { const l = me.l, s = spot(l, me.s + Math.max(11, me.v * 1.05)); bananes.set(d[0], { l, s, fly: T, s0: Q.s, x0: Q.x }); stage.send('bpos', [d[0], l, r2(s)]); stage.sfx('whoosh'); stage.flash('🍌 Attention devant !', 800); }
      else if (type === 'prout') { cloud(); stage.send('aie', ['prout']); }
      else if (type === 'tour') { me.tour = 4; stage.sfx('slip'); haptic([20, 30, 20, 30, 20]); stage.flash('🥴 Tout est à l\'envers !', 1300); stage.send('aie', ['tour']); }
    },
    dispose() { dead = true; L.remove(); bar.remove(); stage.canvas.style.transform = ''; },
  };
}

/* ================================================================ le module : invitation, écran de l'onglet, enchaînement des courses */
export function createCourse(api) {
  const { $, $$, esc, me, other, nameOf, openSheet, toast, haptic, confetti, store, uid, ic, av } = api;
  let root = null, gid = null, lastKey = '', timer = null, stage = null, race = null, asked = 0;
  const joined = new Set();
  const fresh = id => { const r = store.get('games', id); return r && !r.deleted ? r : null; };
  const roundsOf = g => (ROUNDS.includes(+g.rounds) ? +g.rounds : 3);
  const timeOf = (g, n, w) => fresh(`${g.id}|${n}|${w}`)?.ms || 0;

  function stateOf(g) {
    const R = roundsOf(g), rs = [], score = { a: 0, b: 0 }; let cur = 0;
    for (let n = 1; n <= R; n++) {
      const a = timeOf(g, n, 'a'), b = timeOf(g, n, 'b'), both = !!a && !!b, winner = both && a !== b ? (a < b ? 'a' : 'b') : null;
      if (winner) score[winner]++; if (!both && !cur) cur = n;
      rs.push({ n, a, b, both, winner });
    }
    return { R, rs, cur, score, done: !cur, winner: !cur && score.a !== score.b ? (score.a > score.b ? 'a' : 'b') : null };
  }
  function summary(game) {
    const g = fresh(game.id) || game, s = stateOf(g), M = me(), O = other(M), out = { line: '', mine: false, done: false, winner: null, score: s.score, round: { n: s.cur || s.R, of: s.R } };
    if (g.st === 'no') return { ...out, line: `${nameOf(g.to)} ne peut pas jouer` };
    if (g.st === 'invite') return g.to === M ? { ...out, mine: true, line: `${nameOf(g.by)} t'invite à la course folle` } : { ...out, line: `En attente de ${nameOf(g.to)}…` };
    if (s.done) { const w = s.winner, x = s.score[M], y = s.score[O]; return { ...out, done: true, winner: w, line: w === M ? `Tu as gagné ${x}–${y} 🏆` : w ? `${nameOf(w)} a gagné ${y}–${x}` : `Égalité ${x}–${y}` }; }
    const r = s.rs[s.cur - 1], head = s.R > 1 ? `Course ${s.cur}/${s.R} · ` : '';
    if (r[M]) return { ...out, line: `${head}${nameOf(O)} doit encore courir` };
    return { ...out, mine: true, line: head + (r[O] ? `à toi de battre ${fmt(r[O])}` : 'rendez-vous sur la ligne de départ') };
  }

  /* ---------------------------------------------------------------- écran de jeu */
  function enter() {
    const g = fresh(gid); if (!g || g.st !== 'play' || stage) return;
    const s = stateOf(g); if (s.done || s.rs[s.cur - 1][me()]) return;
    const S = stage = api.duel.open({ g: g.id, title: 'Course folle', e: '🏃' });
    if (!S.R) { S.panel('<b>Pas de 3D ici 😕</b><small>Ce téléphone ne sait pas afficher la piste. Mets-le à jour, puis réessaie.</small><button type="button" class="btn ghost" data-co="quit">Fermer</button>'); }
    controls(S);
    S.on('click', e => { const k = e.target.closest('[data-co]')?.dataset.co; if (!k) return; haptic(6); if (k === 'next') start(race.n + 1); else S.close(); });
    S.on('close', () => { if (stage !== S) return; stage = race = null; lastKey = ''; rerender(); });
    if (S.R) start(s.cur);
  }
  function start(n) {
    const g = fresh(gid), S = stage; if (!g || !S) return;
    const s = stateOf(g), M = me(), O = other(M); if (n > s.R) return S.close();
    const rival = s.rs[n - 1][O], solo = !!rival;
    race = createRace(api, S, { g, n, of: s.R, score: s.score, rival, solo, timeOf: (k, w) => timeOf(g, k, w), onDone: what => (what === 'solo' ? start(n) : result(g, n)) });
    S.course = race; S.begin(race, { key: race.key, solo });
  }
  function result(g, n) {
    const s = stateOf(g), M = me(), O = other(M), r = s.rs[n - 1], w = r.winner, d = r.a && r.b && fmt(r.a) === fmt(r.b) && r.a !== r.b ? 3 : 2;
    stage.sfx(w === M ? 'win' : w ? 'lose' : 'star');
    const last = s.done, T = s.score;
    stage.panel(`<div class="co-res"><span class="co-res-e">${w === M ? '🏆' : w ? '🐌' : '🤝'}</span><b>${w === M ? 'Course gagnée !' : w ? `${esc(nameOf(w))} gagne la course` : 'Égalité parfaite !'}</b>
      <div class="co-tps">${[M, O].sort((x, y) => r[x] - r[y]).map(x => `<span class="${x === w ? 'top' : ''}">${av(x, 'mid')}<b>${x === M ? 'Toi' : esc(nameOf(x))}</b><em>${fmt(r[x], d)}</em></span>`).join('')}</div>
      ${s.R > 1 ? `<div class="co-pts"><b>${T[M]}</b><small>${last ? 'score final' : `après ${n} course${n > 1 ? 's' : ''}`}</small><b>${T[O]}</b></div>` : ''}<small class="co-att"></small>
      <button type="button" class="btn primary block" data-co="${last ? 'quit' : 'next'}">${last ? '🏁 Voir le résultat' : `Course suivante (${n + 1}/${s.R})`}</button></div>`);
  }
  /** Doigts et clavier : un glissement compte dès qu'il est lancé, sans attendre que le doigt se lève. */
  function controls(S) {
    const F = new Map(), no = 'button:not(.co-item),.du-panel,.du-emos';
    S.on('pointerdown', e => { if (!e.target.closest(no)) F.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp, t0: e.timeStamp, d: '', item: !!e.target.closest('.co-item') }); });
    S.on('pointermove', e => {
      const f = F.get(e.pointerId); if (!f) return;
      const dx = e.clientX - f.x, dy = e.clientY - f.y, ax = Math.abs(dx), ay = Math.abs(dy), d = ax > ay ? (dx < 0 ? 'l' : 'r') : dy < 0 ? 'u' : 'd';
      if (Math.max(ax, ay) > (d === f.d ? 70 : 22)) { race?.input(d); f.d = d; f.x = e.clientX; f.y = e.clientY; f.t = e.timeStamp; }
      else if (e.timeStamp - f.t > 260) { f.x = e.clientX; f.y = e.clientY; f.t = e.timeStamp; }   // doigt posé qui dérive : ce n'est pas un geste
    });
    const end = e => { const f = F.get(e.pointerId); F.delete(e.pointerId); if (!f || f.d || e.type !== 'pointerup' || e.timeStamp - f.t0 > 350) return; if (f.item) race?.use(); else race?.input('u'); };
    S.on('pointerup', end); S.on('pointercancel', end);
    const kb = e => { const d = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd' }[e.key]; if (d) { e.preventDefault(); if (!e.repeat) race?.input(d); } else if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && !S.root.querySelector('.du-panel:not([hidden])')) { e.preventDefault(); race?.use(); } };
    window.addEventListener('keydown', kb); S.on('close', () => window.removeEventListener('keydown', kb));
  }

  /* ---------------------------------------------------------------- écran dans l'onglet */
  const dots = '<span class="co-dots"><i></i><i></i><i></i></span>';
  function topHTML(s) {
    const M = me(), O = other(M);
    return `<div class="co-top"><div class="bn-sc p-${M}"><small>${esc(nameOf(M))}</small><b>${s.score[M]}</b></div>
      <div class="co-round"><small>${s.done ? 'Terminé' : `Course ${s.cur}/${s.R}`}</small><span>${s.rs.map(r => `<i class="${r.winner ? 'w-' + r.winner : r.both ? 'eq' : r.n === s.cur ? 'cur' : ''}"></i>`).join('')}</span></div>
      <div class="bn-sc r p-${O}"><small>${esc(nameOf(O))}</small><b>${s.score[O]}</b></div></div>`;
  }
  const road = () => `<div class="co-road" aria-hidden="true"><i class="co-l1"></i><i class="co-l2"></i><span class="r1">${av('a', 'mid')}</span><span class="r2">${av('b', 'mid')}</span><em class="e1">🍌</em><em class="e2">🎁</em><em class="e3">🚧</em></div>`;
  const history = s => {
    const L = s.rs.filter(r => r.a || r.b), M = me(); if (!L.length) return '';
    return `<div class="co-h">Les courses</div><ul class="co-hist">${L.map(r => `<li><span>${r.n}</span>${[M, other(M)].map(w => `<b class="${r.winner === w ? 'top' : ''}">${av(w)}${r[w] ? fmt(r[w], r.both && r.a !== r.b && fmt(r.a) === fmt(r.b) ? 3 : 2) : '…'}</b>`).join('')}<small>${!r.both ? 'en cours' : r.winner ? `${r.winner === M ? 'Toi' : esc(nameOf(r.winner))} 🏆` : 'Égalité'}</small></li>`).join('')}</ul>`;
  };
  function view(g) {
    const M = me(), O = other(M), s = stateOf(g), sig = JSON.stringify([s.rs, store.data.meta?.updatedAt]);
    if (g.st === 'invite') return { key: 'inv|' + g.id, html: `<div class="co-hero">${road()}<h2>Invitation envoyée</h2><p>${dots} En attente de ${esc(nameOf(g.to))}</p></div>
      <p class="co-note">${s.R > 1 ? `Match en ${s.R} courses` : 'Une seule course, tout se joue là-dessus'}. Dès que ${esc(nameOf(g.to))} accepte, vous filez sur la ligne de départ.</p>
      <button type="button" class="btn ghost block co-cancel" data-cancel>Annuler l'invitation</button>` };
    if (s.done) {
      const w = s.winner, sc = s.score;
      return { key: `fin|${g.id}|${sig}`, end: w, html: `<div class="co-final ${w === M ? 'win' : w ? 'lose' : 'tie'}"><div class="co-tro">${w === M ? '🏆' : w ? '🐌' : '🤝'}</div><h2>${w === M ? 'Tu as gagné !' : w ? `${esc(nameOf(w))} a gagné !` : 'Égalité parfaite !'}</h2>
          <p>${w === M ? 'Des baskets en feu 🔥' : w ? 'La revanche te tend les bras 😏' : 'Impossible de vous départager 💜'}</p>
          <div class="co-pod">${[M, O].map(x => `<div class="${x === w ? 'top' : ''}">${x === w ? '<i>👑</i>' : ''}${av(x, 'big')}<b>${sc[x]}</b><small>${esc(nameOf(x))}</small></div>`).join('<span>–</span>')}</div></div>
        ${history(s)}<button type="button" class="co-go" data-again>🔁 Revanche</button><button type="button" class="btn ghost block" data-back>Retour aux jeux</button>` };
    }
    const r = s.rs[s.cur - 1], th = themeOf(g.id, s.cur);
    const body = r[M] ? `<h2>${fmt(r[M])}</h2><p>${dots} ${esc(nameOf(O))} doit encore courir cette course</p>`
      : `<h2>${s.R > 1 ? `Course ${s.cur}` : 'À vos marques !'}</h2><p>${th.e} ${th.name}${r[O] ? ` · temps à battre : <b>${fmt(r[O])}</b>` : ''}</p>`;
    return { key: `play|${g.id}|${sig}`, html: `${topHTML(s)}<div class="co-hero">${road()}${body}</div>
      ${r[M] ? '' : `<button type="button" class="co-go" data-start>${r[O] ? '🏃 Courir contre son temps' : '🏁 Sur la ligne de départ'}</button>`}<p class="co-note" data-wait></p>${history(s)}` };
  }
  /** L'autre attend-il déjà ? (change sans que les données changent : relu chaque seconde) */
  function refresh() {
    const x = root && $('[data-wait]', root), g = gid && fresh(gid); if (!x || !g) return;
    const s = stateOf(g), r = s.rs[(s.cur || 1) - 1], O = other(me()), here = !r[me()] && !r[O] && api.duel.waiting(gid);
    const t = r[me()] ? 'Ton temps est enregistré, tu peux faire autre chose.' : r[O] ? 'Ta course part toute seule, sans attendre.' : here ? `👋 ${nameOf(O)} t'attend déjà sur la ligne de départ !` : 'La course part quand vous êtes là tous les deux.';
    if (x.textContent !== t) x.textContent = t;
    x.classList.toggle('hot', here); $('[data-start]', root)?.classList.toggle('hot', here);
  }
  const rerender = () => { const g = root && gid && fresh(gid); if (g) render(root, g); };

  function render(el, game) {
    if (el !== root) { root?.removeEventListener('click', onClick); root = el; lastKey = ''; el.addEventListener('click', onClick); }
    if (gid !== game.id) { gid = game.id; lastKey = ''; }
    timer ||= setInterval(refresh, 1000);
    const g = fresh(game.id) || game, v = view(g);
    if (v.key !== lastKey) {
      const intro = v.key.split('|')[0] !== lastKey.split('|')[0]; lastKey = v.key;
      el.innerHTML = `<div class="co ${intro ? 'in' : ''}">${v.html}</div>`;
      if ('end' in v && !stage) {
        const seen = JSON.parse(localStorage.getItem('duo:co-fin') || '[]');
        if (!seen.includes(g.id)) { localStorage.setItem('duo:co-fin', JSON.stringify([...seen, g.id].slice(-30))); if (v.end === me()) { confetti(); haptic([10, 50, 10, 50, 30]); } }
      }
    }
    refresh();
    // je viens d'accepter l'invitation : directement sur la ligne de départ
    if (g.st === 'play' && g.to === me() && g.eb === me() && Date.now() - (g.updatedAt || 0) < 4000 && !joined.has(g.id) && !stage) { joined.add(g.id); enter(); }
  }
  function cleanup() {
    root?.removeEventListener('click', onClick); clearInterval(timer); timer = null;
    root = null; gid = null; lastKey = ''; const S = stage; stage = race = null; S?.close();
  }

  function onClick(e) {
    const hit = s => e.target.closest(s);
    if (hit('[data-start]')) { haptic([8, 40, 8]); return enter(); }
    if (hit('[data-again]')) {
      haptic([8, 40, 8]); const g = fresh(gid), M = me();
      const his = store.list('games').find(r => r.kind === 'course' && r.st === 'invite' && r.to === M && !r.deleted && (r.createdAt || 0) > (g?.createdAt || 0)); // l'autre a déjà demandé la revanche
      return his ? api.open(his.id) : invite(g ? roundsOf(g) : 3);
    }
    if (hit('[data-back]')) { haptic(5); return api.back(); }
    if (hit('[data-cancel]')) {
      const g = fresh(gid); if (!g || g.st !== 'invite' || g.by !== me()) return;
      if (Date.now() - asked > 3000) { asked = Date.now(); haptic(6); return toast("Touche encore pour annuler l'invitation"); }
      asked = 0; store.remove('games', g.id); toast('Invitation annulée'); api.back();
    }
  }
  function invite(rounds) {
    const id = uid(), to = other(me());
    store.upsert('games', { id, kind: 'course', by: me(), to, st: 'invite', rounds }, { notify: true });
    api.open(id); toast(`Invitation envoyée à ${nameOf(to)} 🏃`);
  }
  function newGame() {
    const to = other(me()); let n = 3;
    openSheet(`<div class="sheet-head"><h3>Course folle</h3><button class="icon-btn sm" data-close aria-label="Fermer">${ic('close')}</button></div>
      <p class="co-lead">${av(to, 'mid')}<span>Vous courez <b>en même temps</b> sur la même piste. Ça secoue, ça glisse, ça sent mauvais.</span></p>
      <div class="field-label">Nombre de courses</div>
      <div class="co-nb">${ROUNDS.map(k => `<button type="button" data-n="${k}" class="${k === n ? 'on' : ''}"><b>${k}</b><small>course${k > 1 ? 's' : ''}</small></button>`).join('')}</div>
      <ul class="co-rules">
        <li><i>👆</i><span><b>Glisse le doigt</b> : côtés pour changer de couloir, haut pour sauter, bas pour glisser</span></li>
        <li><i>🎁</i><span>Les cadeaux donnent de quoi <b>embêter ${esc(nameOf(to))}</b> : banane, prout, tournis</span></li>
        <li><i>💗</i><span>${JAUGE} cœurs ramassés = <b>turbo</b>, tu défonces tout sur ton passage</span></li>
      </ul>
      <div class="sheet-actions"><button class="btn primary co-inv" data-go>🏃 Inviter ${esc(nameOf(to))}</button></div>`, {
      onMount(sheet, close) {
        sheet.addEventListener('click', e => {
          const b = e.target.closest('[data-n]');
          if (b) { n = +b.dataset.n; $$('[data-n]', sheet).forEach(x => x.classList.toggle('on', x === b)); haptic(5); return; }
          if (!e.target.closest('[data-go]')) return;
          haptic([8, 40, 8]); close(); invite(n);
        });
      },
    });
  }
  return { newGame, render, summary, cleanup };
}
