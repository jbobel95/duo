// party-heros.js — les 16 personnages de la Duo Party, tout en volume (aucune image plate).
//
//   HEROS [{ id, n, d (phrase), cri, e (emoji pour les pastilles), c, theme }]
//   drawHeros(R, id, o)      mêmes paramètres que drawPerso (p, ry, run, ph, t, pose, sq, s, tilt, a, w), plus :
//        mood 'joie'|'triste'|'peur'|'fier' · jump hauteur des pieds · vy vitesse verticale (bras, capes et oreilles suivent ; devinée si absente)
//        act 'salut'|'bravo'|'pense' · turn vitesse du demi-tour (petits pas sur place ; devinée si absente) · ring: false = sans anneau d'équipe
//   poseVictoire(R, id, o)   danse de victoire propre à chacun, en boucle selon o.t
//   prepareHeros(R, id)      fabrique les formes d'avance (pendant un chargement), pour éviter un à-coup à la première image
//   Hauteur ≈ 1,7, pieds à y = 0, regarde vers +z. Couleur de l'équipe : un gros accessoire + l'anneau au sol. 12 à 23 R.draw chacun.
//   Pour en ajouter un : une ligne dans HEROS et une entrée { v: visage, draw(), go(), danse() } dans FICHES.
import { TEAM, rgb, mix } from './gl3d.js';

export const HEROS = [
  { id: 'patate', n: 'Patate en Slip', d: 'Toujours à l’aise. Surtout sans pantalon.', cri: 'J’ai la patate !', e: '🥔', c: '#d9a45f', theme: 'potager' },
  { id: 'frites', n: 'Cornet Premier', d: 'Roi des Belges et de la sauce andalouse.', cri: 'Avec mayo, manant !', e: '🍟', c: '#ffc53d', theme: 'friterie' },
  { id: 'avocat', n: 'Maître Avocado', d: 'Plaide le matin, finit en toast à midi.', cri: 'Objection ! Trop mûr !', e: '🥑', c: '#7fae3c', theme: 'tribunal' },
  { id: 'mamie', n: 'Mamie Turbo', d: 'Flashée à 212 devant la boulangerie.', cri: 'Poussez-vous, les jeunes !', e: '👵', c: '#c9a6e8', theme: 'retraite à réaction' },
  { id: 'canard', n: 'Capitaine Pouêt', d: 'Terreur des sept baignoires.', cri: 'À l’abordage du savon !', e: '🦆', c: '#ffd52e', theme: 'salle de bain' },
  { id: 'chaussette', n: 'Solo la Chaussette', d: 'Cherche sa moitié depuis le dernier lavage.', cri: 'Quelqu’un a vu ma sœur ?', e: '🧦', c: '#f2ead8', theme: 'machine à laver' },
  { id: 'pq', n: 'Toutankarouleau', d: 'Malédiction triple épaisseur.', cri: 'Il ne reste qu’une feuille…', e: '🧻', c: '#f7f3ea', theme: 'pyramide des toilettes' },
  { id: 'yeti', n: 'Yéti Tong', d: 'Abominable, mais seulement en vacances.', cri: 'Qui a pris ma serviette ?', e: '🩴', c: '#dff1ff', theme: 'banquise à la plage' },
  { id: 'cactus', n: 'Câlinou', d: 'Veut un câlin. Personne ne veut.', cri: 'Allez, juste un petit !', e: '🌵', c: '#4fae5a', theme: 'désert affectif' },
  { id: 'croissant', n: 'Kid Croissant', d: 'Croustille dehors, cogne dedans.', cri: 'Au beurre, et sans pitié !', e: '🥐', c: '#e29a43', theme: 'boxe et boulangerie' },
  { id: 'prout', n: 'Lord Prout', d: 'Ce n’était pas moi, très cher.', cri: 'Hum. Le fauteuil a grincé.', e: '💨', c: '#b5d17c', theme: 'haute société' },
  { id: 'poulpe', n: 'DJ Tentacule', d: 'Huit bras, zéro sens du rythme.', cri: 'Levez tous vos bras !', e: '🐙', c: '#3d8ef0', theme: 'boîte de nuit' },
  { id: 'homard', n: 'Chef Homardo', d: 'Goûte à tout, sauf à la bisque.', cri: 'Qui a allumé la casserole ?!', e: '🦞', c: '#e8402f', theme: 'grande cuisine' },
  { id: 'toast', n: 'Grille-Nerfs', d: 'Quatre cafés, deux tartines, zéro calme.', cri: 'JE SUIS TRÈS CALME ! DING !', e: '🍞', c: '#cdd6e4', theme: 'petit-déjeuner' },
  { id: 'flamant', n: 'Flamant Rosé', d: 'Tient sur une patte. Avant l’apéro.', cri: 'Pas les cheveux dans l’eau !', e: '🦩', c: '#ff7fb0', theme: 'piscine' },
  { id: 'raclette', n: 'Dame Raclette', d: 'Fond dès qu’on lui fait un compliment.', cri: 'Oh, arrête, je coule !', e: '🧀', c: '#ffc94d', theme: 'chalet' },
];
const PAR = Object.fromEntries(HEROS.map((h, i) => [h.id, i]));

/* ================================================================ fabrique de formes */
const PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, max = Math.max, min = Math.min;
const cl = (x, a = 0, b = 1) => max(a, min(b, x)), lerp = (a, b, t) => a + (b - a) * t, sst = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const H = (i, k = 0) => { const x = sin(i * 127.1 + k * 311.7 + 4.1) * 43758.5453; return x - Math.floor(x); }; // hasard fixe
const vec = (a, b, f) => a.map((x, i) => f(x, b[i])), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
/** Surface u × v (0..1) → forme aux normales douces ; col(u, v, p) = couleur par sommet. */
function surf(U, V, f, col) {
  const pos = [], idx = [], co = [], P = [];
  for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) { const p = f(i / U, j / V); P.push(p); pos.push(p[0], p[1], p[2]); if (col) co.push(...rgb(col(i / U, j / V, p))); }
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const q = j * (U + 1) + i; idx.push(q, q + 1, q + U + 2, q, q + U + 2, q + U + 1); }
  const c = [0, 1, 2].map(k => P.reduce((s, p) => s + p[k], 0) / P.length), acc = new Map(), key = P.map(p => { const k = p.map(x => Math.round(x * 1e3)).join(); if (!acc.has(k)) acc.set(k, [0, 0, 0]); return acc.get(k); });
  let vol = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, d] = [P[idx[i]], P[idx[i + 1]], P[idx[i + 2]]], n = cross(vec(b, a, (x, y) => x - y), vec(d, a, (x, y) => x - y));
    for (let k = 0; k < 3; k++) { vol += n[k] * (a[k] - c[k]); for (let m = 0; m < 3; m++) key[idx[i + m]][k] += n[k]; }
  }
  const s = vol < 0 ? -1 : 1, nor = []; for (const n of key) nor.push(...nrm(n).map(x => x * s));
  return { pos, nor, idx, col: co };
}
/** Courbe lisse par les points donnés, t de 0 à 1. */
const courbe = pts => t => {
  const L = pts.length - 1, x = cl(t) * L, i = min(L - 1, Math.floor(x)), u = x - i, g = k => pts[cl(k, 0, L)], [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
  return b.map((_, k) => .5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3));
};
/** Tuyau le long d'une courbe : renvoie (angle 0..1, t 0..1, gonfle) → point. r nombre ou t → rayon. */
function tuyau(pts, r, M = 32) {
  const C = courbe(pts), c = Array.from({ length: M + 1 }, (_, i) => C(i / M)), fr = [], R1 = typeof r === 'number' ? () => r : r;
  let n = null;
  for (let i = 0; i <= M; i++) {
    const t = nrm(vec(c[min(M, i + 1)], c[max(0, i - 1)], (a, b) => a - b));
    if (!n) n = abs(t[1]) < .9 ? [0, 1, 0] : [0, 0, 1];
    const k = n[0] * t[0] + n[1] * t[1] + n[2] * t[2]; n = nrm(n.map((x, j) => x - k * t[j])); fr.push([n, cross(t, n), t]);
  }
  return (u, t, g = 1, off = 0) => { const x = cl(t) * M, i = min(M - 1, Math.floor(x)), f = x - i, a = u * TAU, rr = R1(t) * g, q = fr[f > .5 ? i + 1 : i]; return [0, 1, 2].map(k => lerp(c[i][k], c[i + 1][k], f) + (q[0][k] * cos(a) + q[1][k] * sin(a)) * rr + q[2][k] * off); };
}
/** Tube plein à bouts ronds. */
function tube(pts, r, { U = 10, V = 12, col } = {}) {
  const T = tuyau(pts, r), R1 = typeof r === 'number' ? () => r : r;
  return surf(U, V + 6, (u, v) => { const j = Math.round(v * (V + 6)); if (j < 3) { const a = j / 3 * PI / 2; return T(u, 0, sin(a), -cos(a) * R1(0)); } if (j > V + 3) { const a = (V + 6 - j) / 3 * PI / 2; return T(u, 1, sin(a), cos(a) * R1(1)); } return T(u, (j - 3) / V); }, col);
}
/** Forme tournée : profil [[rayon, y]…] ; sx, sz écrasent ; lis = nombre de points pour lisser (0 = angles vifs). */
function tourne(prof, { U = 24, lis = 0, sx = 1, sz = 1, f, col } = {}) {
  const C = lis ? Array.from({ length: lis + 1 }, (_, i) => courbe(prof)(i / lis)) : prof.flatMap((p, i) => { const q = prof[i + 1]; if (!i || !q) return [p]; const o = prof[i - 1], e = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [a[0] + (b[0] - a[0]) / l * .004, a[1] + (b[1] - a[1]) / l * .004]; }; return [e(p, o), e(p, q)]; });
  return surf(U, C.length - 1, (u, v) => { const [r, y] = C[Math.round(v * (C.length - 1))], a = u * TAU, p = [max(0, r) * cos(a) * sx, y, max(0, r) * sin(a) * sz]; return f ? f(p, u, v) : p; }, col);
}
/** Plaque arrondie : contour [[x,y]…], épaisseur d, arrondi b, bombé dome. */
function plaque(pts, d, b = .03, dome = 0, col) {
  const n = pts.length, c = [0, 1].map(k => pts.reduce((s, p) => s + p[k], 0) / n); let ar = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % n]; ar += p[0] * q[1] - q[0] * p[1]; });
  const nn = pts.map((p, i) => { const a = pts[(i + n - 1) % n], q = pts[(i + 1) % n]; return nrm([q[1] - a[1], a[0] - q[0]]).map(x => x * (ar < 0 ? -1 : 1)); });
  const L = [[-1, d / 2 + dome], [b * 2.2, d / 2 + dome * .35], [b, d / 2], [b * .3, d / 2 - b * .3], [0, d / 2 - b], [0, b - d / 2], [b * .3, b * .3 - d / 2], [b, -d / 2], [b * 2.2, -d / 2 - dome * .35], [-1, -d / 2 - dome]];
  return surf(n, L.length - 1, (u, v) => { const i = Math.round(u * n) % n, [k, z] = L[Math.round(v * 9)]; return k < 0 ? [c[0], c[1], z] : [pts[i][0] - nn[i][0] * k, pts[i][1] - nn[i][1] * k, z]; }, col);
}
/** Pastille bombée posée sur un corps rond de rayon cv (bouches, taches…). */
const pastille = (pts, cv = .5, e = .008) => surf(pts.length, 4, (u, v) => { const p = pts[Math.round(u * pts.length) % pts.length], k = min(1, v * 4 / 3), x = p[0] * k, y = p[1] * k; return [x, y, -(x * x + y * y * .4) / (2 * cv) + (v < .8 ? e * (1.6 - k * .6) : -.03)]; });
const rond = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * TAU));
const ovale = (w, h, x = 0, y = 0) => rond(18, a => [x + cos(a) * w, y + sin(a) * h]);

/* ================================================================ dessin : état du personnage en cours */
let R, N, T, A;
const F = (k, f) => R.geo('h·' + k, f);
/** Pièce rigide multicolore : q(forme, p, s, c, r). */
const B = (k, f) => R.bake('h·' + k, r => f((g, p, s, c, rot) => { // petites boules et petits anneaux : version légère
  const m = typeof s === 'number' ? s : max(...s); if (g === R.ball && m < .2) g = bille(m < .1 ? 8 : 12); else if (g === R.ring && m < .36) g = F('bague', () => tube(rond(17, a => [cos(a * 17 / 16) * .41, 0, sin(a * 17 / 16) * .41]), .09, { U: 7, V: 18 })); else if (g.key.startsWith('rb')) g = coin(g.key);
  r.draw(g, { p, s, c, r: rot });
}, r));
/** Boîte arrondie allégée (96 sommets au lieu de 600), d'après la clé de R.rbox. */
const coin = key => F('c' + key, () => {
  const [w, h, e, r] = key.slice(2).split(',').map(Number), L = [w / 2, h / 2, e / 2], k = min(r, ...L), pos = [], nor = [], idx = [];
  for (let ax = 0; ax < 3; ax++) for (const s of [1, -1]) { const u = (ax + 1) % 3, v = (ax + 2) % 3, b = pos.length / 3, S = i => [-L[i], k - L[i], L[i] - k, L[i]];
    for (const a of S(u)) for (const c of S(v)) { const p = []; p[ax] = s * L[ax]; p[u] = a; p[v] = c; const q = p.map((x, i) => cl(x, k - L[i], L[i] - k)), n = nrm(vec(p, q, (x, y) => x - y)); pos.push(...q.map((x, i) => x + n[i] * k)); nor.push(...n); }
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const q = b + i * 4 + j; idx.push(q, q + 4, q + 5, q, q + 5, q + 1); } }
  return { pos, nor, idx };
});
const bille = n => F('bille' + n, () => surf(n, n * .75, (u, v) => { const a = u * TAU, h = v * PI; return [cos(a) * sin(h) / 2, cos(h) / 2, sin(a) * sin(h) / 2]; }));
const d = (g, p, r, s, c, x) => R.draw(g, { p, r, s, c, a: A, ...x });
const caps = (r, l) => F(`caps${r},${l}`, () => tube([[0, 0, 0], [0, -l, 0]], r, { V: 2 }));
/** Groupe qui pivote autour de p, contenu en coordonnées du personnage. */
function tour(p, r, f, s) { R.push({ p, r, s }); R.push({ p: [-p[0], -p[1], -p[2]] }); f(); R.pop(); R.pop(); }
function barre(a, b, r, c) { const v = vec(b, a, (x, y) => x - y), l = Math.hypot(...v) || .001; d(R.cyl, vec(a, b, (x, y) => (x + y) / 2), [Math.acos(cl(v[1] / l, -1, 1)), Math.atan2(v[0], v[2]), 0], [r * 2, l, r * 2], c); }

/* ---- membres */
/** Main à quatre doigts au bout de l'avant-bras (dans une pièce rigide). */
function main(q, l, s, c, doigt) {
  q(R.ball, [0, -l - s * .55, 0], [s * 1.7, s * 1.7, s * 1.35], c);
  for (let i = 0; i < 3; i++) q(caps(.03, .05), [(i - 1) * s * .5, -l - s * 1.05, s * .12], s * (doigt && i === 1 ? 19 : 12), c, [-.35 * (doigt && i === 1 ? 0 : 1), 0, (i - 1) * .3]);
  q(caps(.03, .05), [-s * .65, -l - s * .3, s * .3], s * 12, c, [-.5, 0, -.9]);
}
const avant = (k, r, l, c, s, cm, plus, doigt) => B('av' + k, q => { q(caps(r, l), [0, 0, 0], 1, c); main(q, l, s, cm, doigt); plus?.(q, -l - s * .6); });
/** Bras k (−1 / 1) : épaule p, demi-longueur l ; av = avant-bras avec sa main ; suite() dessine en plus dans le repère de la main. */
function bras(k, { p, r = .05, l = .2, c, av, g, suite }) {
  const b = { ry: 0, tw: 0, ...N.bras(k), ...g }, m = N.m[k]; // les bras rejoignent leur nouvelle pose en douceur
  if (m && N.f < 1) for (const q in b) b[q] = lerp(m[q], b[q], N.f);
  N.m[k] = b;
  R.push({ p: [p[0] * k, p[1], p[2] || 0], r: [b.rx, (b.ry || 0) * k, b.out * k] });
  d(caps(r, l), [0, 0, 0], 0, 1, c);
  R.push({ p: [0, -l, 0], r: [-b.el, 0, -(b.tw || 0) * k], s: [k, 1, 1] });
  d(av, [0, 0, 0], 0, 1); suite?.();
  R.pop(); R.pop();
}
/** Jambe k : hanche [x, y], cheville à h du sol ; genou = [cuisse, tibia] pour les longues pattes ; pied = forme(s) [[g, couleur]…] posées à la cheville. */
function jambe(k, { x, y, z = 0, r = .055, c, h = .09, pied, amp = 1, genou, ouv = .14 }) {
  const f = N.pied(k), a = [x * k, y + N.bob, z], b = [x * k * (N.slide ? 1.15 : 1.05), h + f[1] * amp, z + f[0] * amp];
  if (genou) {
    const D = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = min(D, genou[0] + genou[1] - .001), al = Math.acos(cl((genou[0] ** 2 + L * L - genou[1] ** 2) / (2 * genou[0] * L), -1, 1)), an = Math.atan2(b[2] - a[2], a[1] - b[1]) - al;
    const m = [lerp(a[0], b[0], .5), a[1] - cos(an) * genou[0], a[2] + sin(an) * genou[0]]; barre(a, m, r, c); barre(m, b, r * .85, c); d(R.ball, m, 0, r * 2.7, c);
  } else barre(a, b, r, c);
  R.push({ p: b, r: [f[2], ouv * k, 0], s: [k, 1, 1] }); for (const [g, col] of pied) d(g, [0, 0, 0], 0, 1, col); R.pop();
}
const chausson = (k, c, c2 = '#ffffff', L = .3, W = .19) => B('pied' + k, q => { q(R.ball, [0, 0, L * .22], [W, .17, L], c); q(R.ball, [0, .02, -.01], [W * .85, .2, W * .95], c); q(R.rbox(W * 1.02, .05, L * 1.02, .025), [0, -.065, L * .2], 1, c2); });

/* ---- visage : les blancs des yeux font partie de la tête ; pupilles, paupières, sourcils et bouche bougent */
const NOIR = '#2a1838';
const blancs = (q, v) => { for (const k of [-1, 1]) q(R.ball, [v.x * k, v.y, v.z], v.r * 2, '#ffffff'); };
const paup = (r, x) => B(`pp${r},${x}`, q => { for (const k of [-1, 1]) q(F('demi', () => surf(16, 7, (u, w) => { const a = w * PI / 2, f = u * TAU; return [sin(a) * cos(f), cos(a), sin(a) * sin(f)]; })), [x * k, 0, 0], r * 1.09, '#ffffff'); });
const EXPR = {
  neutre: { lid: -.8, br: .2, dy: 0, bo: 'sourire' }, joie: { lid: -1, low: -.12, br: .3, dy: .04, bo: 'rire' }, triste: { lid: -.35, br: .5, dy: .02, bo: 'moue', gy: -.25 },
  peur: { lid: -1.4, br: .42, dy: .07, bo: 'dents', pup: .62 }, fier: { lid: -.12, br: .02, dy: 0, bo: 'coin', gy: .1 },
};
function bouche(nom, w, cv) {
  return B(`bo${nom}${w},${cv}`, (q) => {
    const P = (k, pts, c, z = 0) => q(F(`bp${nom}${k}${w},${cv}`, () => pastille(pts, cv)), [0, 0, z], 1, c), z = x => -x * x / (2 * cv) + .004;
    const L = (pts, r = .016) => q(F(`bl${nom}${w},${cv}`, () => tube(pts.map(([x, y]) => [x * w, y * w, z(x * w)]), r + w * .03, { U: 7, V: 14 })), [0, 0, 0], 1, NOIR);
    const D = (s, h, hh) => rond(24, a => [cos(a) * w * s, sin(a) > 0 ? sin(a) * h * .16 : sin(a) * h * hh]);
    if (nom === 'sourire') L([[-1, .28], [-.55, -.12], [0, -.26], [.55, -.12], [1, .28]]);
    if (nom === 'moue') L([[-.8, -.3], [-.4, .06], [0, .16], [.4, .06], [.8, -.3]]);
    if (nom === 'coin') L([[-.8, -.05], [-.2, -.14], [.4, -.02], [1, .42]]);
    if (nom === 'plat') L([[-.8, 0], [-.4, .1], [0, -.05], [.4, .1], [.8, 0]]);
    if (nom === 'rire') { const h = w * 1.05; P(0, D(1.12, h, 1.05), '#5c1530'); P(1, D(.95, h * .9, 1).map(([x, y]) => [x, max(y, -h * .24)]), '#ffffff', .009); P(2, ovale(w * .55, h * .27, 0, -h * .64), '#ff6f86', .008); }
    if (nom === 'o') { P(0, ovale(w * .55, w * .66), '#5c1530'); P(1, ovale(w * .33, w * .22, 0, -w * .34), '#ff6f86', .008); }
    if (nom === 'dents') { const r = (s, t) => rond(24, a => [Math.sign(cos(a)) * abs(cos(a)) ** .5 * w * s, Math.sign(sin(a)) * abs(sin(a)) ** .5 * w * t]); P(0, r(1.05, .52), '#5c1530'); P(1, r(.92, .4), '#ffffff', .009); for (let i = -2; i < 3; i++) q(R.box, [i * w * .32, 0, z(i * w * .32) + .017], [.011, w * .78, .008], '#5c1530'); q(R.box, [0, 0, .017], [w * 1.7, .011, .006], '#5c1530'); }
  });
}
/** v = { x écart, y, z, r yeux ; c paupières ; s sourcils (null = sans) ; m [y, z] bouche, w sa largeur, cv rayon du corps ; n expression de base ; bec: true = sans bouche } */
function visage(v) {
  const e = { ...(N.mood ? EXPR[N.mood] : { ...EXPR.neutre, ...v.n }), ...(N.mood && v[N.mood]) }, r = v.r, small = e.pup ? 'p' : '';
  if (!N.mood && N.run > .55 && !v.muet) e.bo = v.n?.court || 'rire';
  d(B(`pu${small}${r},${v.x}`, q => { const s = e.pup || 1; for (const k of [-1, 1]) { const x = v.x * k * (1 - .05); q(R.ball, [x, 0, r * .7], [r * 1.02 * s, r * 1.26 * s, r * .64], NOIR); q(R.ball, [x + r * .2 * s, r * .3 * s, r * .96], r * .4 * s, '#ffffff'); q(R.ball, [x - r * .2 * s, -r * .26 * s, r * .96], r * .2 * s, '#c9b8ff'); } }), [N.gx * r * .3, v.y + (N.gy + (e.gy || 0)) * r * .3, v.z], 0, 1, '#ffffff', { shadow: false, glow: .15, bias: .3 });
  const blink = N.blink * (v.dodo || 1);
  d(paup(r, v.x), [0, v.y, v.z], [lerp(e.lid, 1.45, blink), 0, 0], 1, v.c, { shadow: false, bias: .35 });
  if (e.low != null) d(paup(r, v.x), [0, v.y, v.z], [PI - e.low, 0, 0], 1, v.c, { shadow: false, bias: .35 });
  if (v.s) d(B(`so${e.br},${r},${v.x},${v.bt || 1}`, q => { for (const k of [-1, 1]) q(F(`sou${r},${v.bt || 1}`, () => tube([[-r * .85, -r * .12, -.02], [0, r * .14, 0], [r * .85, -r * .12, -.02]], t => (.018 + r * .11 * sin(PI * cl(t, .12, .88))) * (v.bt || 1), { U: 8 })), [v.x * k, 0, 0], 1, '#ffffff', [0, 0, -e.br * k]); }), [0, v.y + r * 1.32 + e.dy + (N.gag ? N.gag * .03 : 0) - blink * .02, v.z + r * .55], 0, 1, v.s, { shadow: false, bias: .4 });
  if (!v.bec) d(bouche(e.bo, v.w || .13, v.cv || .5), [0, v.m[0], v.m[1]], [v.m[2] || 0, 0, 0], [1, e.bo === 'rire' || e.bo === 'o' ? 1 + sin(N.t * 11) * .1 : 1, 1], '#ffffff', { shadow: false, bias: .4 });
}

/* ---- mouvement commun */
const MEM = new Map(); // dernière position de chacun : devine la vitesse verticale et le demi-tour quand le jeu ne les donne pas
function etat(id, o) {
  const t = o.t || 0, i = PAR[id], run = cl(o.run || 0), ph = o.ph || 0, y = (o.p?.[1] || 0) + (o.jump || 0), ry = o.ry || 0, k = `${o.w}${id}`;
  let m = MEM.get(k); if (!m) MEM.set(k, m = { t, y, ry, vy: 0, vr: 0, b: {} });
  const dt = t - m.t, f = dt > 0 && dt < .12 ? 1 - Math.exp(-dt * 26) : 1; if (dt > .004) { const ok = dt < .12, f = min(1, dt * 14); let dr = (ry - m.ry + PI) % TAU; dr = (dr < 0 ? dr + TAU : dr) - PI; m.vy += ((ok ? cl((y - m.y) / dt, -9, 9) : 0) - m.vy) * f; m.vr += ((ok ? cl(dr / dt, -14, 14) : 0) - m.vr) * f; m.t = t; m.y = y; m.ry = ry; } else if (dt < 0) { m.t = t; m.y = y; m.ry = ry; m.vy = m.vr = 0; }
  const vy = o.vy ?? m.vy, vr = o.turn ?? m.vr, pose = o.pose || '', slide = pose === 'slide', fall = pose === 'fall', up = pose === 'up', jump = o.jump || 0, vol = slide ? 0 : max(cl(jump / .2), o.vy == null ? cl((abs(vy) - 1) / 1.5) : 0), air = vol > .3; // vol 0..1 : en l'air
  const mood = o.mood || (up ? 'joie' : fall ? 'peur' : slide ? 'joie' : null), act = o.act, calme = run < .1 && !air && !pose, pas = calme ? cl((abs(vr) - .6) / 3) : 0; // pas : piétine en se tournant
  const u = t / 1.9 + i * .37, n = Math.floor(u), e = sst(0, .22, u - n), g = (q, z) => calme && !o.mood ? (H(q, z + i) * 2 - 1) * (H(q, 9) > .35 ? 1 : 0) : 0, bl = (t * .27 + i * .173 + .3) % 1;
  const cyc = (t + i * 1.7) % 9, gag = calme && !o.mood && !act && cyc > 6.4 ? sst(6.4, 6.7, cyc) * (1 - sst(8.6, 9, cyc)) : 0, wob = sin(t * 2.6 + i);
  const P = pas ? t * 13 : ph, rr = max(run, pas * .4), bob = slide ? 0 : (abs(cos(P)) * .06 * rr + wob * .011 * (1 - run)) * (1 - vol);
  return {
    t, i, m: m.b, f, vol, run, ph: P, vy: vy * vol, vr, pose, slide, fall, up, air, mood, act, calme, gag, wob, bob, danse: o.danse, w: o.w, o,
    gx: cl(lerp(g(n - 1, 1), g(n, 1), e) + cl(vr * .12, -1, 1), -1, 1), gy: lerp(g(n - 1, 2), g(n, 2), e) * .5, blink: bl > .955 ? sin((bl - .955) / .045 * PI) : 0,
    sw: sin(P) * rr, lag: slide ? -.4 : cl(-vy * vol * .09, -.6, .6) + run * .28, roul: sin(P) * .07 * rr, vrille: sin(P) * .13 * rr,
    bras(q) {
      const s = sin(P) * rr * q;
      if (up && act === 'salut') return q > 0 ? { rx: -2.7, out: .5 + sin(t * 11) * .3, el: .3 } : { rx: 0, out: .35, el: .3 };
      if (up) return { rx: -2.6 - sin(t * 9 + q) * .25, out: .35, el: .25 };
      if (fall) return { rx: -1.6 - sin(t * 22 + q * 2) * .9, out: .35, el: .12 };
      if (slide) return { rx: -2.7 + sin(t * 16 + q) * .1, out: .55, el: .2 };
      if (act === 'bravo') return { rx: -1.35, out: .1 + abs(sin(t * 12)) * .35, el: .7, tw: .5 };
      if (act === 'pense') return q > 0 ? { rx: -.55, out: .15, el: 2, tw: .3 } : { rx: -.5, out: .3, el: 1.3, tw: .8 };
      if (air) return { rx: -.9 - cl(vy * -.12, -.6, 1.3), out: 1 + cl(-vy * .06, -.4, .5), el: .35 };
      if (run < .1) {
        if (mood === 'joie') return { rx: -2.3 - sin(t * 10 + q * 1.4) * .4, out: .45, el: .5 };
        if (mood === 'peur') return { rx: -.95 + sin(t * 37 + q) * .05, out: .2, el: 2, tw: .25 };
        if (mood === 'fier') return { rx: .1, out: .95 + wob * .04, el: .25, tw: 1.75 };
        if (mood === 'triste') return { rx: -.12, out: .1 + sin(t * 2) * .03, el: .15 };
        if (gag > .02) return { rx: .1 * gag, out: lerp(.35, .95, gag), el: .3, tw: 1.75 * gag }; // s'impatiente, poings sur les hanches
      }
      return { rx: s * 1.15 + (1 - run) * wob * .05, out: .38 - run * .1, el: .32 + run * .85 - s * .3 };
    },
    /** Pied q → [avance, hauteur, bascule] : posé et poussé vers l'arrière la moitié du temps, levé l'autre moitié. */
    pied(q) { const s = N.sol(q); if (!vol || fall) return s; const a = [q * .1 - vy * .012, .07 + cl(vy * .02, -.06, .1), .35 + cl(vy * .1, -.6, .5)]; return s.map((x, i) => lerp(x, a[i], vol)); },
    sol(q) {
      if (slide) return [.06 + sin(t * 12 + q) * .03, .06, -.25];
      if (fall) return [sin(t * 19 + q * 1.6) * .12, max(0, sin(t * 19 + q * 1.6 + 1.5)) * (air ? .16 : .08) + (air ? .05 : 0), air ? .3 : .08];
      if (rr < .02) return [0, 0, gag && q > 0 ? -max(0, sin(t * 13)) * .4 * gag : 0]; // tape du pied
      const x = (((P + (q > 0 ? 0 : PI)) / TAU - .25) % 1 + 1) % 1; // devant quand sin est au plus haut
      if (x < .5) { const z = 1 - x * 4; return [z * .25 * rr, 0, (z > .7 ? -(z - .7) * 1.4 : z < -.4 ? (-.4 - z) * 1.1 : 0) * rr]; }
      const s = (x - .5) * 2; return [-cos(s * PI) * .25 * rr, sin(s * PI) * .17 * rr, lerp(.7, -.42, s) * rr];
    },
  };
}
/** Buste : balancement de la marche + respiration, autour des hanches (hauteur y). */
function buste(y, f, { r = 1, v = 1, b = 1, rx = 0, rz = 0, ry = 0, s = 1 } = {}) {
  const e = N.mood, br = 1 + N.wob * .012, sad = e === 'triste' ? .16 : e === 'fier' ? -.1 : e === 'peur' ? .05 : 0;
  tour([0, y, 0], [sad + rx + (N.air ? cl(N.vy * -.02, -.12, .12) : 0), N.vrille * v + N.gx * .16 + ry, N.roul * r + rz + (e === 'peur' && !N.fall ? sin(N.t * 41) * .015 : 0)], () => { R.push({ p: [0, N.bob * b, 0] }); f(); R.pop(); }, [1 / Math.sqrt(br) * s, br * s, 1 / Math.sqrt(br) * s]);
}

/* ================================================================ les 16 */
const swing = (p, f, k = 1, z = 0) => tour(p, [N.lag * k + sin(N.t * 3) * .03, 0, z + N.sw * .08], f); // accessoire souple qui traîne derrière
const fiche = {};

/* ---- patate : bosselée, en slip, danse des fesses */
const PAT = (u, v, g = 1, dy = 0) => { const a = u * TAU, h = v * PI, s = sin(h), k = (1 + .05 * sin(3 * a + 1) * s + .05 * sin(2 * a + h * 3)) * (1 - .13 * cos(h)) * g; return [cos(a) * s * .41 * k, .9 + cos(h) * .55 * g + dy, sin(a) * s * .36 * k]; };
fiche.patate = {
  v: { x: .15, y: 1.13, z: .23, r: .125, c: '#c98f49', s: '#6b4320', m: [.9, .375, .12], w: .13, cv: .4 },
  draw(v) {
    for (const k of [-1, 1]) jambe(k, { x: .17, y: .42, r: .06, c: '#d9a45f', pied: [[chausson('patate', '#ffffff', '#cfd6e2', .28, .19)]] });
    buste(.4, () => {
      d(B('patate', q => {
        q(F('pat', () => surf(26, 20, (u, w) => PAT(u, w), (u, w) => mix('#e9bd7c', '#c58d48', cl(w * 1.15 - .1)))), [0, 0, 0], 1, '#ffffff');
        for (const [u, w] of [[.12, .3], [.39, .42], [.06, .5], [.62, .3], [.8, .42], [.9, .28], [.7, .5], [.55, .47], [.31, .16]]) { const p = PAT(u, w, .995); q(R.ball, p, [.06, .035, .06], '#a87236'); }
        blancs(q, v); q(R.ball, [0, .715, .372], [.04, .05, .03], '#8a5a2a');
        q(F('elast', () => tube(rond(27, a => a).map(a => PAT(a / TAU * 27 / 26, .655, 1.035)), .024, { U: 6, V: 40 })), [0, 0, 0], 1, '#ffffff');
        q(R.heart, [0, .6, -.385], [.2, .2, .1], '#ffffff', [.42, 0, 0]);
      }), [0, 0, 0], 0, 1);
      d(F('slip', () => surf(36, 9, (u, w) => PAT(u, lerp(.65, .755 + .245 * sst(.3, .82, abs(sin(u * TAU))), w), 1.035))), [0, 0, 0], 0, 1, T.c);
      tour([0, 1.42, 0], [N.lag * .6, 0, sin(N.t * 4) * .1 + N.sw * .25], () => d(B('germe', q => { q(F('tige', () => tube([[0, 1.4, 0], [.02, 1.5, 0], [-.01, 1.58, 0]], t => .03 - t * .012, { V: 5 })), [0, 0, 0], 1, '#7fae3c'); for (const k of [-1, 1]) q(R.ball, [k * .085, 1.62, 0], [.19, .07, .11], '#8ecb4a', [0, 0, k * .5]); }), [0, 0, 0], 0, 1));
      visage(v);
      for (const k of [-1, 1]) bras(k, { p: [.38, .93, .02], r: .048, l: .17, c: '#d9a45f', av: avant('patate', .046, .15, '#d9a45f', .075, '#e4b574') });
    }, { r: 1.7, rz: N.danse != null ? sin(N.danse * 13) * .2 : 0 });
  },
  go: () => ({ sx: 1 + N.sw * N.sw * .03 }),
  danse: t => { const q = t % 4, dos = sst(.2, .6, q) * (1 - sst(3.2, 3.7, q)); return { ry: dos * PI, sq: 1 + sin(t * 13) * .07, tilt: [dos * .22, 0], pose: dos > .5 ? '' : 'up', mood: 'joie', jump: q > 3.4 ? abs(sin((q - 3.4) / .6 * PI)) * .35 : 0 }; },
};

/* ---- cornet de frites royal */
fiche.frites = {
  v: { x: .13, y: .86, z: .265, r: .115, c: '#f0dcb4', s: '#8a5a1e', m: [.655, .318, .28], w: .11, cv: .32, n: { lid: -.35, bo: 'coin', br: -.05 } },
  draw(v) {
    for (const k of [-1, 1]) jambe(k, { x: .12, y: .36, r: .042, c: '#ffc53d', pied: [[B('roi', q => { q(R.ball, [0, 0, .07], [.17, .16, .32], '#8c2f39'); q(R.ball, [0, .05, .23], [.09, .09, .1], '#8c2f39'); q(R.rbox(.1, .08, .03, .01), [0, .07, .12], 1, '#ffd23f', [-.7, 0, 0]); q(R.rbox(.17, .05, .3, .02), [0, -.065, .05], 1, '#5c1f28'); })]] });
    buste(.34, () => {
      const cone = (u, y, e = 0) => { const r = lerp(.17, .44, (y - .26) / .8) + e; return [cos(u * TAU) * r, y, sin(u * TAU) * r * .94]; }, haut = u => 1.03 + (abs((u * 13) % 1 - .5) - .25) * .1;
      swing([0, 1, -.36], () => d(F('capef', () => surf(22, 10, (u, w) => { const a = PI * (1.08 + u * .84), r = .4 + w * .2 + sin(u * PI * 7) * .03 * w; return [cos(a) * r, 1.03 - w * .84, sin(a) * r * .95]; })), [0, 0, 0], 0, 1, T.d));
      d(B('cornet', q => {
        q(F('cone', () => surf(52, 8, (u, w) => w < .06 ? [0, .26, 0] : cone(u, lerp(.26, haut(u), (w - .125) / .875)), (u, w) => mix('#e8d3ac', '#fff6e2', w))), [0, 0, 0], 1, '#ffffff');
        for (let i = 0; i < 30; i++) { const a = i * 2.4, r = Math.sqrt(i / 30) * .34, h = .5 + H(i) * .22; q(R.rbox(.095, .72, .095, .02), [cos(a) * r, .82 + h * .5 - r * .25, sin(a) * r * .9], 1, ['#ffcf4a', '#ffbf2e', '#ffd968', '#f2ab1f'][i % 4], [sin(a) * r * .9, (H(i, 3) - .5) * .5, -cos(a) * r * .9]); }
        q(F('hermine', () => tube(rond(25, a => [cos(a * 25 / 24) * .465, 1.0 + cos(a * 25 / 24 * 2) * .01, sin(a * 25 / 24) * .44]), t => .062 + sin(t * TAU * 12) * .01, { U: 8, V: 48 })), [0, 0, 0], 1, '#fffaf2');
        for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + .13; q(R.ball, [cos(a) * .52, 1 + (i % 2 - .5) * .04, sin(a) * .495], [.03, .05, .03], '#2a1838'); }
        q(F('mayo', () => tourne([[0, .3], [.02, .27], [.05, .2], [.1, .17], [.09, .12], [.17, .07], [.19, -.01], [.12, -.07], [0, -.08]], { lis: 26 })), [-.2, 1.24, .27], 1, '#fff3c4', [.3, 0, .22]); for (const [x, l] of [[-.33, .15], [-.22, .27], [-.12, .16]]) q(caps(.045, l), [x, 1.2, .37 + x * .25], 1, '#fff3c4', [-.12, 0, 0]);
        blancs(q, v);
      }), [0, 0, 0], 0, 1);
      d(B('rayures', q => { for (let i = 0; i < 9; i++) q(F('ray' + i, () => surf(4, 6, (u, w) => cone((i + .28 + u * .44) / 9, lerp(.28, .97, w), .006))), [0, 0, 0], 1, '#ffffff'); }), [0, 0, 0], 0, 1, T.c);
      tour([.1, 1.4, 0], [N.lag * .3, 0, -.17 + sin(N.t * 2.2) * .03 + N.sw * .07], () => d(B('couronne', q => {
        q(F('cour', () => surf(40, 5, (u, w) => { const a = u * TAU, h = w * (.12 + .13 * max(0, 1 - abs((u * 5) % 1 - .5) * 3.2)), r = .2 + h * .22; return [.1 + cos(a) * r, 1.48 + h, sin(a) * r]; })), [0, 0, 0], 1, '#ffc928');
        q(R.ball, [.1, 1.53, 0], [.37, .24, .37], '#c2334d'); q(R.ring, [.1, 1.49, 0], [.46, .3, .46], '#ffe07a');
        for (let i = 0; i < 5; i++) { const a = (i + .5) / 5 * TAU; q(R.ball, [.1 + cos(a) * .255, 1.745, sin(a) * .255], .065, '#fff3b8'); q(R.ball, [.1 + cos(a) * .21, 1.54, sin(a) * .21], .055, ['#37c8ff', '#ff5c7a', '#6be07a'][i % 3]); }
      }), [0, 0, 0], 0, 1));
      visage(v);
      for (const k of [-1, 1]) bras(k, { p: [.35, .84, .06], r: .04, l: .17, c: '#ffc53d', av: k > 0 ? avant('fritesD', .038, .14, '#ffc53d', .07, '#ffd968', (q, y) => { q(R.rbox(.045, .3, .022, .01), [0, y, .1], 1, '#c98a4b', [PI / 2 - .1, 0, 0]); q(R.rbox(.1, .06, .022, .01), [0, y + .015, .27], 1, '#c98a4b', [PI / 2 - .1, 0, 0]); for (const x of [-.036, .036]) q(R.rbox(.026, .14, .022, .01), [x, y + .025, .35], 1, '#c98a4b', [PI / 2 - .1, 0, 0]); }) : avant('fritesG', .038, .14, '#ffc53d', .07, '#ffd968') });
    }, { r: .8, rx: -.05 * N.run });
  },
  go: () => ({ rx: -N.run * .1 }), // se pavane, buste en arrière
  danse: t => { const b = t * 3.6; return { ry: sin(b / 2) * .9, tilt: [-.08, sin(b) * .14], sq: 1 + abs(sin(b)) * .08, jump: abs(sin(b)) * .18, pose: t % 4 < 2.6 ? '' : 'up', mood: t % 4 < 2.6 ? 'fier' : 'joie' }; },
};

/* ---- l'avocat en robe d'avocat */
const POIRE = courbe([[0, 1.68], [.12, 1.665], [.22, 1.59], [.275, 1.44], [.3, 1.28], [.345, 1.08], [.41, .86], [.42, .66], [.33, .44], [.17, .33], [0, .3]]);
fiche.avocat = {
  v: { x: .125, y: 1.4, z: .14, r: .112, c: '#a9cf57', s: '#3f5a1c', m: [1.165, .2], w: .11, cv: .9, n: { lid: -.55, bo: 'coin' } },
  draw(v) {
    for (const k of [-1, 1]) jambe(k, { x: .15, y: .42, r: .05, c: '#4d7a2a', pied: [[chausson('avocat', '#251f33', '#0f0b18', .32, .17)]] });
    buste(.4, () => {
      d(B('avocat', q => {
        const poire = (g, dx, dz, k) => F('poi' + k, () => surf(28, 24, (u, w) => { const [r, y] = POIRE(w), a = u * TAU; return [cos(a) * r * g, .98 + (y - .98) * (.5 + g / 2) + dx, sin(a) * r * (sin(a) > 0 ? dz : .78 * g)]; }));
        q(poire(1, 0, .3, 'a'), [0, 0, 0], 1, '#4d7a2a'); q(poire(.91, 0, .42, 'b'), [0, 0, 0], 1, '#a9cf57'); q(poire(.77, -.01, .54, 'c'), [0, 0, 0], 1, '#eef2a2');
        q(R.ball, [0, .62, .14], [.36, .37, .34], '#8a4f26'); q(R.ball, [-.07, .7, .275], [.07, .09, .04], '#c98a5a');
        q(caps(.035, .07), [0, 1.74, 0], 1, '#7a5230', [.2, 0, .2]);
        for (const k of [-1, 1]) q(F('rabat', () => surf(12, 4, (u, w) => [(u - .5) * (.1 + w * .1), -w * .24, .012 * sin(u * PI * 5) * (.4 + w)])), [k * .045, 1.06, .275], 1, '#ffffff', [-.1, 0, k * .2]);
        q(R.rbox(.16, .07, .06, .025), [0, 1.055, .255], 1, '#ffffff'); blancs(q, v);
      }), [0, 0, 0], 0, 1);
      const robe = (a, w, e = 0) => { const y = lerp(1.13, .17, w), r = lerp(.35, .44, sst(0, .4, w)) + w * w * .14 + e + sin(a * 9) * .022 * w; return [cos(a) * r, y, sin(a) * r * (sin(a) < 0 ? .92 : .84)]; };
      swing([0, 1.1, 0], () => {
        d(F('robe', () => surf(40, 9, (u, w) => robe(PI * (.74 + u * 1.52), w))), [0, 0, 0], 0, 1, '#2d2740');
        d(B('etole', q => { for (const k of [0, 1]) q(F('eto' + k, () => surf(4, 9, (u, w) => robe(PI * (k ? 2.13 + u * .15 : .87 - u * .15), w * .97, .012))), [0, 0, 0], 1, '#ffffff'); q(F('col', () => surf(30, 4, (u, w) => { const a = PI * (.72 + u * 1.56), r = .3 + w * .07; return [cos(a) * r, 1.2 - w * .1, sin(a) * r * .86]; })), [0, 0, 0], 1, '#ffffff'); }), [0, 0, 0], 0, 1, T.c);
      }, .35);
      visage(v);
      for (const k of [-1, 1]) bras(k, { p: [.34, 1.06, .04], r: .075, l: .17, c: '#2d2740', g: N.o.objection ? k > 0 ? { rx: -1.62, out: .12, el: 0 } : { rx: .1, out: .95, el: .25, tw: 1.75 } : null, av: B('avavocat' + (k > 0), q => { q(F('manche', () => tourne([[.07, .03], [.085, -.03], [.15, -.2], [.12, -.19], [.05, -.1]], { U: 18 })), [0, 0, 0], 1, '#2d2740'); q(R.cyl, [0, -.19, 0], [.12, .06, .12], '#ffffff'); main(q, .2, .068, '#8fbf45', k > 0); }) });
    });
  },
  danse: t => { const q = t % 2.4, k = Math.floor(t / 2.4) % 2 ? 1 : -1, h = sst(0, .16, q); return { ry: k * .55 * h + (q > 1.7 ? sst(1.7, 2.4, q) * TAU : 0), tilt: [.16 * h * (1 - sst(1.6, 1.8, q)), 0], sq: 1 - .2 * Math.exp(-q * 7) * cos(q * 20), objection: q < 1.7 }; },
};

/* ---- mamie turbo et son déambulateur à réaction */
fiche.mamie = {
  v: { x: .135, y: 1.24, z: .235, r: .125, c: '#f3c3a4', s: '#f4eefc', m: [1.015, .335, .25], w: .1, cv: .3, n: { court: 'rire' } },
  draw(v) {
    const up = N.up || N.danse != null && N.danse % 4 > 2.6, g = max(N.run, N.danse != null ? 1 : 0, N.air ? .6 : 0);
    for (const k of [-1, 1]) jambe(k, { x: .12, y: .34, z: -.1, r: .045, c: '#e9b594', amp: 1.1, pied: [[B('charentaise', q => { q(R.ball, [0, 0, .06], [.18, .16, .3], '#ff9ec4'); q(R.ball, [0, .07, .12], .11, '#fff0f7'); q(R.rbox(.18, .045, .29, .02), [0, -.065, .05], 1, '#b9557f'); })]] });
    const w = N.run * sin(N.t * 47) * .012, W = up ? { p: [0, 1.12 + sin(N.t * 9) * .04, -.3], r: [.12, 0, sin(N.t * 9) * .06] } : { p: [0, w + N.bob * .2, 0], r: [N.fall ? sin(N.t * 20) * .2 : 0, 0, w * 2] };
    R.push(W);
    d(B('deambu', q => {
      const al = '#c7d0de', b = (a, c, r = .026) => { const v = vec(c, a, (x, y) => x - y), l = Math.hypot(...v); q(R.cyl, vec(a, c, (x, y) => (x + y) / 2), [r * 2, l, r * 2], al, [Math.acos(cl(v[1] / l, -1, 1)), Math.atan2(v[0], v[2]), 0]); };
      for (const k of [-1, 1]) {
        const x = .36 * k; b([x, .8, .2], [x, .8, .48]); b([x, .8, .2], [x * 1.05, .1, .14]); b([x, .8, .48], [x * 1.05, .1, .58]); b([x, .4, .18], [x, .4, .52], .02);
        for (const z of [.2, .48]) q(R.ball, [x, .8, z], .055, al); q(caps(.042, .13), [x, .8, .2], 1, '#3a3350', [-PI / 2, 0, 0]);
        q(R.ball, [x * 1.05, .07, .14], .14, '#d8f04a'); q(R.cyl, [x * 1.05, .075, .58], [.15, .06, .15], '#3a3350', [0, 0, PI / 2]); q(R.cyl, [x * 1.05, .075, .58], [.07, .075, .07], '#ffd23f', [0, 0, PI / 2]);
        q(R.cyl, [x * 1.38, .42, .18], [.17, .05, .17], '#7d879a', [PI / 2, 0, 0]); q(F('tuyere', () => tourne([[.05, .05], [.095, -.05], [.07, -.045]], { U: 16 })), [x * 1.38, .42, .1], 1, '#4d5566', [PI / 2, 0, 0]);
      }
      b([-.36, .72, .49], [.36, .72, .49], .022); b([-.36, .45, .53], [.36, .45, .53], .02);
      q(R.rbox(.46, .18, .2, .04), [0, .48, .6], 1, '#b9824a'); for (let i = 0; i < 3; i++) q(R.rbox(.475, .022, .215, .01), [0, .425 + i * .055, .6], 1, '#8f5f31');
      q(caps(.05, .4), [-.27, .86, .58], 1, '#e8a24a', [-.12, 0, .45]); for (let i = 0; i < 4; i++) q(R.rbox(.085, .018, .05, .008), [-.25 + i * .036, .81 - i * .07, .625], 1, '#ffd79a', [0, 0, .8]);
      q(caps(.035, .2), [.14, .7, .6], 1, '#f7fbe9', [0, 0, -.35]); for (const k of [-1, 0, 1]) q(R.rbox(.05, .22, .016, .007), [.2 + k * .05, .78, .6], 1, k ? '#3f9c4a' : '#5cbf5e', [0, 0, -.25 - k * .35]);
      q(R.ball, [.03, .59, .62], .15, '#ff5a4d'); q(R.ball, [-.05, .58, .56], .13, '#ff7a4d'); q(R.ball, [.32, .87, .5], .1, '#ffd23f'); q(R.cone, [.32, .87, .56], [.13, .12, .13], '#ffd23f', [-PI / 2, 0, 0]);
    }), [0, 0, 0], 0, 1);
    d(B('reacteur', q => { for (const k of [-1, 1]) { q(F('reac', () => tourne([[0, .2], [.06, .17], [.09, .08], [.095, -.1], [.075, -.16]], { U: 18 })), [.497 * k, .42, .27], 1, '#ffffff', [PI / 2, 0, 0]); q(R.rbox(.02, .16, .16, .008), [.6 * k, .42, .19], 1, '#ffffff', [0, 0, 0]); } }), [0, 0, 0], 0, 1, T.c);
    const f = .22 + g * (.85 + sin(N.t * 53) * .2); tour([0, .42, .06], [0, 0, 0], () => d(B('flamme', q => { for (const k of [-1, 1]) { const m = (r, l, c) => q(F('fl' + r, () => tourne([[r * .7, 0], [r, -.06], [r * .6, -l * .6], [0, -l]], { U: 12, lis: 8 })), [.497 * k, .42, .06], 1, c, [PI / 2, 0, 0]); m(.08, .42, '#ff7a1f'); m(.052, .3, '#ffd84a'); m(.03, .46, '#fff6c8'); } }), [0, 0, 0], 0, 1, '#ffffff', { glow: .9, shadow: false }), [1, 1, f]);
    R.pop();
    buste(.34, () => {
      d(B('robemamie', q => {
        q(F('rmam', () => tourne([[.1, .2], [.33, .19], [.34, .24], [.3, .45], [.25, .7], [.21, .92], [.1, 1.0], [0, 1.01]], { lis: 22, f: ([x, y, z], u) => [x * (1 + .03 * sin(u * TAU * 9) * (1 - y)), y, z * .9 - .1 + y * .06] })), [0, 0, 0], 1, '#4f9fc4');
        for (let i = 0; i < 26; i++) { const a = i * 2.4, y = .27 + (i % 7) * .085, r = lerp(.335, .235, (y - .24) / .6); q(R.ball, [cos(a) * r, y, sin(a) * r * .9 - .1 + y * .06], [.055, .055, .055], i % 3 ? '#ffffff' : '#ffd76b'); }
        q(F('tab', () => tube(rond(21, a => [cos(a * 1.05) * .335, .215, sin(a * 1.05) * .3 - .09]), .022, { U: 6, V: 40 })), [0, 0, 0], 1, '#ffffff');
      }), [0, 0, 0], 0, 1);
      d(B('chale', q => { q(F('chal', () => surf(30, 6, (u, w) => { const a = u * TAU, dos = max(0, -sin(a)), r = .17 + w * .13; return [cos(a) * r * 1.1, 1.0 - w * (.17 + dos * .24 + abs((u * 15) % 1 - .5) * .05 * w), sin(a) * r - .05 - dos * w * .03]; })), [0, 0, 0], 1, '#ffffff'); q(R.ball, [0, .86, .235], [.09, .09, .06], '#ffffff'); }), [0, 0, 0], 0, 1, T.c);
      tour([0, 1, 0], [N.run * -.12, N.gx * .25, sin(N.t * 2) * .03], () => {
        d(B('tetemamie', q => {
          q(R.ball, [0, 1.2, .06], [.6, .56, .56], '#f7cdb0'); q(R.ball, [0, 1.125, .355], [.09, .08, .1], '#f0ad8c'); for (const k of [-1, 1]) { q(R.ball, [k * .19, 1.09, .27], [.13, .1, .06], '#ff9d94'); q(R.ball, [k * .3, 1.17, .04], [.07, .13, .1], '#f0b797'); q(R.ball, [k * .315, 1.09, .06], .055, '#ffffff'); }
          q(R.ball, [0, 1.29, -.03], [.64, .48, .56], '#e6dcf6'); for (let i = 0; i < 9; i++) { const a = PI * (i / 8); q(R.ball, [cos(a) * .27, 1.3 + sin(a) * .16, .14 + sin(a) * .05], .17, i % 2 ? '#f2ebfd' : '#dccff0'); }
          q(R.ball, [0, 1.6, -.08], [.3, .27, .3], '#efe7fb'); q(R.ring, [0, 1.52, -.07], [.27, .25, .27], '#cdbce6'); for (const k of [-1, 1]) q(caps(.012, .4), [k * .2, 1.68, -.06], 1, '#ffb02e', [0, 0, k * -1.15]);
          blancs(q, v); for (const k of [-1, 1]) q(R.ring, [v.x * k, v.y, v.z + .075], [.32, .24, .32], '#ffc13b', [PI / 2, 0, 0]); q(caps(.014, .04), [-.02, v.y + .02, v.z + .1], 1, '#ffc13b', [0, 0, -PI / 2]);
        }), [0, 0, 0], 0, 1);
        visage(v);
      });
      const g2 = N.pose || N.act || N.mood && N.mood !== 'fier' ? (up ? { rx: -2.75, out: .3, el: .2 } : null) : { rx: -.62, out: .3, el: .75 };
      for (const k of [-1, 1]) bras(k, { p: [.21, .88, -.02], r: .05, l: .16, c: '#f1ead9', g: g2, av: avant('mamie', .047, .13, '#f1ead9', .062, '#f7cdb0') });
    }, { rx: .1, r: .7 });
  },
  go: () => ({ rx: N.run * -.06, y: N.run * abs(sin(N.t * 31)) * .015 }),
  danse: t => { const q = t % 4; return q < 2.6 ? { ry: t * 7, tilt: [-.28, .12], jump: .05 + abs(sin(t * 9)) * .04, dx: sin(t * 3) * .12 } : { pose: 'up', jump: abs(sin(t * 7)) * .25, ry: sin(t * 5) * .3 }; },
};

/* ---- canard de bain pirate */
fiche.canard = {
  v: { x: .135, y: 1.27, z: .26, r: .115, c: '#ffc81f', s: '#6b4a12', m: [0, 0], bec: true },
  draw(v) {
    jambe(1, { x: .17, y: .36, r: .042, c: '#ff8a1f', pied: [[B('palme', q => { q(F('palm', () => plaque([[-.05, -.08], [.05, -.08], [.15, .2], [.075, .17], [0, .24], [-.075, .17], [-.15, .2]], .05, .02)), [0, -.055, .02], 1, '#ff8a1f', [PI / 2, 0, 0]); q(R.ball, [0, -.01, 0], .12, '#ff8a1f'); })]] });
    jambe(-1, { x: .17, y: .36, r: .035, c: '#8a5a33', pied: [[B('pilon', q => { q(F('pil', () => tourne([[.05, .16], [.075, .13], [.06, 0], [.035, -.09], [0, -.09]], { U: 14 })), [0, 0, 0], 1, '#a06a3c'); q(R.ring, [0, .13, 0], [.17, .16, .17], '#d9dfe8'); })]] });
    buste(.36, () => {
      d(B('canard', q => {
        q(F('corpsc', () => surf(28, 20, (u, w) => { const a = u * TAU, h = w * PI, s = sin(h), x = cos(a) * s, z = sin(a) * s, b = max(0, -z); return [x * .44 * (1 - b * b * .5), .6 + cos(h) * .33 + b ** 3 * .3 + max(0, z) * .05, z * .5 - b * .02]; }, (u, w) => mix('#ffe04d', '#f7b713', sst(.35, 1, w)))), [0, 0, 0], 1, '#ffffff');
        q(R.ball, [0, .56, .33], [.5, .42, .36], '#ffe567'); q(R.cyl, [0, .9, .06], [.42, .16, .4], '#ffd836'); // cou
      }), [0, 0, 0], 0, 1);
      d(B('foulardc', q => { q(F('foul', () => tube(rond(21, a => [cos(a * 1.05) * .25, .93, .07 + sin(a * 1.05) * .24]), .05, { U: 8, V: 32 })), [0, 0, 0], 1, '#ffffff'); q(R.ball, [.0, .9, .33], [.12, .11, .09], '#ffffff'); for (const k of [-1, 1]) q(R.cone, [k * .075, .82, .345], [.13, .18, .05], '#ffffff', [-.15, 0, k * .4]); }), [0, 0, 0], 0, 1, T.c);
      tour([0, .95, .06], [N.lag * -.12, N.gx * .3, -N.sw * .16], () => {
        d(B('tetec', q => {
          q(R.ball, [0, 1.2, .08], [.66, .64, .62], '#ffdb3a'); for (const k of [-1, 1]) q(R.ball, [k * .235, 1.1, .27], [.11, .08, .07], '#ffa63d'); blancs(q, v);
          q(F('becH', () => surf(20, 12, (u, w) => { const a = u * TAU, h = w * PI, s = sin(h), z = sin(a) * s; return [cos(a) * s * .165, cos(h) * .055 + max(0, z) ** 2 * .05, z * .2]; })), [0, 1.1, .42], 1, '#ff8a1f'); for (const k of [-1, 1]) q(R.ball, [k * .04, 1.155, .46], .022, '#b3530a');
          const ch = Array.from({ length: 25 }, (_, i) => { const x = i / 12 - 1; return [x * .45, 1.4 + .3 * (1 - x * x) ** .8 + .07 * abs(x) ** 3]; }), bas = Array.from({ length: 11 }, (_, i) => { const x = 1 - i / 5; return [x * .43, 1.39 + .06 * x * x]; });
          q(F('bicorne', () => plaque([...ch, ...bas], .2, .06, .03)), [0, .0, .06], 1, '#2d2740', [-.06, 0, .0]); q(F('galon', () => tube(ch.map(([x, y]) => [x, y, 0]), .026, { U: 7, V: 30 })), [0, .0, .16], 1, '#ffe07a', [-.06, 0, 0]);
          q(R.ball, [0, 1.555, .1], [.15, .14, .06], '#ffffff'); q(R.rbox(.08, .06, .04, .015), [0, 1.485, .13], 1, '#ffffff'); for (const k of [-1, 1]) { q(R.ball, [k * .032, 1.55, .13], [.04, .045, .02], '#2d2740'); q(caps(.014, .24), [-k * .11, 1.53, .105], 1, '#ffffff', [0, 0, k * 1.15]); }
          q(R.ball, [-v.x, v.y, v.z + .07], [.25, .25, .13], '#2d2740'); q(F('elastc', () => tube([[-.27, 1.29, .28], [-.05, 1.385, .4], [.2, 1.4, .3], [.32, 1.38, .1]], .016, { U: 6 })), [0, 0, 0], 1, '#2d2740'); // bandeau
        }), [0, 0, 0], 0, 1);
        const ou = N.mood === 'joie' ? .45 + sin(N.t * 14) * .12 : N.mood === 'peur' ? .5 : N.run > .5 ? .22 + sin(N.ph * 2) * .1 : N.mood === 'triste' ? .02 : .06;
        d(B('becB', q => { q(R.ball, [0, 0, .12], [.26, .06, .28], '#f2740f'); q(R.ball, [0, .022, .13], [.17, .035, .2], '#ff6f86'); }), [0, 1.075, .33], [ou, 0, 0], 1);
        visage(v);
      });
      for (const k of [-1, 1]) bras(k, { p: [.38, .76, .02], r: .07, l: .13, c: '#ffd22f', av: B('ailec' + (k > 0), q => { q(R.ball, [0, -.12, 0], [.12, .32, .22], '#ffd22f'); for (let i = 0; i < 3; i++) q(R.ball, [0, -.24 + i * .03, -.07 + i * .07], [.07, .16, .075], '#f7b713', [.35 - i * .35, 0, 0]); if (k > 0) { q(caps(.026, .42), [0, -.22, -.1], 1, '#4fc3f7', [-PI / 2, 0, 0]); q(R.rbox(.05, .05, .13, .02), [0, -.17, .33], 1, '#ffffff'); q(R.rbox(.045, .025, .12, .01), [0, -.195, .33], 1, '#4fc3f7'); } }), g: N.pose || N.mood || N.act ? null : { out: .5 + abs(N.sw) * .5, el: k > 0 ? .8 : .1 } });
    }, { r: 2.6, v: 1.6 });
  },
  danse: t => { const b = t * 5, q = t % 5; return q < 3.4 ? { tilt: [0, sin(b) * .26], sq: 1 - abs(cos(b)) * .16, jump: abs(sin(b)) * .16, pose: 'up' } : { ry: sst(3.4, 4.9, q) * TAU * 2, sq: .82 + sin(t * 22) * .06, pose: 'fall', mood: 'joie' }; },
};

/* ---- chaussette orpheline */
const CHP = [[0, .15, .4], [0, .17, .26], [0, .2, .1], [0, .3, -.05], [0, .5, -.07], [0, .8, -.05], [0, 1.05, 0], [0, 1.27, 0]], CHR = t => .15 + .055 * sst(0, .3, t) + .06 * sst(.35, .7, t), CHAUS = () => tuyau(CHP, CHR, 48);
fiche.chaussette = {
  v: { x: .14, y: 1.06, z: .15, r: .135, c: '#eadfc6', s: '#7a6a58', m: [.8, .222, .06], w: .12, cv: .28, n: { br: .3, lid: -.6, bo: 'sourire', gy: -.05, court: 'o' } },
  draw(v) {
    const e = N.run * abs(sin(N.ph)), ty = N.sw * .1; // rampe et bondit comme une chenille
    tour([0, .1, 0], [N.lag * .15 + (N.mood === 'triste' ? .14 : 0), N.gx * .15, sin(N.t * 1.8) * .05 + ty], () => {
      const C = CHAUS(), z = (a, b, g, n = 6, U = 26) => surf(U, n, (u, w) => C(u, lerp(a, b, w), g));
      R.push({ p: [0, 0, 0], s: [1.24, 1, .92] }); // tricot plat, plus large que profond
      d(B('chaussette', q => {
        q(F('chau', () => tube(CHP, CHR, { U: 28, V: 60, col: (u, w) => w < .17 ? '#ffc24a' : mix('#efe2c4', '#fffaf0', sst(.1, .7, w)) })), [0, 0, 0], 1, '#ffffff');
        q(R.ball, [0, .235, -.075], [.42, .38, .36], '#ffc24a', [-.5, 0, 0]);
        q(F('cote', () => surf(96, 8, (u, w) => { const a = u * TAU, r = .268 + .013 * cos(a * 20) + sin(w * PI) * .02; return [cos(a) * r + w * w * .05, 1.36 + w * .24 - cos(a) * w * w * .05, sin(a) * r]; })), [0, 0, 0], 1, '#fffaf0'); q(R.ball, [.045, 1.575, 0], [.47, .05, .47], '#6b5470', [0, 0, -.18]); // bord côtelé, ouvert sur du noir
        q(R.rbox(.16, .16, .04, .018), [.15, .52, .085], 1, '#8fd0ff', [0, .85, .2]); q(R.rbox(.1, .02, .05, .008), [.153, .52, .088], 1, '#4a5a86', [0, .85, .95]); q(R.rbox(.1, .02, .05, .008), [.153, .52, .088], 1, '#4a5a86', [0, .85, -.6]); // reprise
      }), [0, 0, 0], 0, 1);
      d(B('rayc', q => { for (const [a, b] of [[.19, .235], [.4, .46], [.53, .59], [.665, .725], [.94, .975]]) q(F('rc' + a, () => z(a, b, 1.02, 5)), [0, 0, 0], 1, '#ffffff'); }), [0, 0, 0], 0, 1, T.c);
      R.pop();
      d(B('chtete', q => {
        blancs(q, v); for (const k of [-1, 1]) q(R.ball, [k * .235, .9, .135], [.1, .075, .06], '#ff9fb0');
        q(R.rbox(.05, .28, .035, .012), [-.17, 1.63, .235], 1, '#e0a765', [.1, 0, .1]); q(R.rbox(.05, .28, .035, .012), [-.17, 1.63, .19], 1, '#c98a4b', [-.12, 0, .1]); q(R.cyl, [-.17, 1.63, .213], [.045, .08, .045], '#aab4c4', [0, 0, PI / 2]); // pince à linge
      }), [0, 0, 0], 0, 1);
      visage(v);
      for (const k of [-1, 1]) bras(k, { p: [.29, .74, .0], r: .042, l: .16, c: '#f4ecd8', av: avant('chau', .04, .13, '#fffaf0', .066, '#ffc24a') });
      if (N.danse != null || N.mood === 'joie') for (let i = 0; i < 3; i++) { const q = (N.t * .7 + i / 3) % 1; d(R.heart, [(i - 1) * .34 + sin(q * 6 + i) * .06, 1.5 + q * .6, .1], [0, N.t * 2, 0], sin(q * PI) * .17, T.c, { glow: .3, shadow: false }); }
    }, [1 - e * .07, 1 + e * .13 - N.run * .06, 1 - e * .05]);
  },
  go: () => ({ y: N.run * abs(sin(N.ph)) * .17, rx: N.run * cos(N.ph) * sin(N.ph) * .3 }),
  danse: t => { const b = t * 4; return { tilt: [sin(b) * .1, sin(b * .5) * .3], sq: 1 + sin(b) * .13, jump: max(0, sin(b)) * .14, ry: sin(b * .5) * .7, pose: t % 6 > 3 ? 'up' : '', dx: sin(b * .5) * .18 }; },
};

/* ---- rouleau de papier toilette momie */
fiche.pq = {
  v: { x: .14, y: 1.2, z: .3, r: .12, c: '#e3dcca', s: '#5a4a3a', m: [.985, .415], w: .15, cv: .4, n: { bo: 'plat', lid: -.5, court: 'o' } },
  draw(v) {
    for (const k of [-1, 1]) jambe(k, { x: .18, y: .42, r: .062, c: '#efe8d8', pied: [[B('piedpq', q => { q(R.ball, [0, 0, .06], [.2, .18, .31], '#f7f1e3'); for (let i = 0; i < 3; i++) q(R.ring, [0, .0, -.01 + i * .08], [.21 - i * .015, .16, .19 - i * .02], '#d3c8b2', [PI / 2 - .2, 0, 0]); q(R.ring, [0, .08, 0], [.17, .2, .17], '#d3c8b2', [.2, 0, 0]); })]] });
    buste(.4, () => {
      const f = N.danse != null;
      tour([0, 1.38, -.3], [N.lag * 1.1 + sin(N.t * 3.4) * .06 - (N.danse != null ? .8 : 0), 0, sin(N.t * 2.2) * .1 + N.sw * .2], () => d(B('traine', q => {
        q(F('trai', () => surf(8, 22, (u, w) => [(u - .5) * .42 + sin(w * 5) * .03, 1.44 - w * 1.18 + max(0, w - .85) * .35, -.36 - sin(w * 7.5) * .06 * w - w * .16 - max(0, w - .8) * .7])), [0, 0, 0], 1, '#fffdf6');
        for (let i = 1; i < 4; i++) for (let j = 0; j < 5; j++) { const w = i / 4; q(R.rbox(.045, .012, .02, .004), [(j - 2) * .085 + sin(w * 5) * .03, 1.44 - w * 1.18, -.362 - sin(w * 7.5) * .06 * w - w * .16], 1, '#c9bfa8'); }
      }), [0, 0, 0], 0, 1));
      d(B('rouleau', q => {
        q(F('roul', () => tourne([[.14, 1.38], [.15, 1.49], [.37, 1.49], [.41, 1.45], [.415, 1.0], [.41, .4], [.37, .36], [0, .36]], { U: 32, col: (u, w, p) => mix('#e6dfd0', '#fffdf7', sst(.3, 1.1, p[1])) })), [0, 0, 0], 1, '#ffffff');
        q(F('carton', () => tourne([[.12, 1.2], [.125, 1.5], [.15, 1.505], [.152, 1.4]], { U: 22 })), [0, 0, 0], 1, '#b98a5a'); q(R.disc, [0, 1.3, 0], .26, '#5a3d28');
        for (let i = 0; i < 3; i++) q(R.ring, [0, 1.482, 0], [.5 + i * .1, .1, .5 + i * .1], '#ddd4c2');
        const bande = (y, rx, rz, h, c) => q(F(`bd${y}`, () => surf(36, 3, (u, w) => { const a = u * TAU, r = .424 + sin(w * PI) * .006; return [cos(a) * r, y + (w - .5) * h + cos(a) * rz + sin(a) * rx, sin(a) * r]; })), [0, 0, 0], 1, c);
        q(F('fente', () => pastille(rond(28, a => [Math.sign(cos(a)) * abs(cos(a)) ** .6 * .3, Math.sign(sin(a)) * abs(sin(a)) ** .7 * .125]), .4)), [0, v.y, .418], 1, '#4a3550'); // les yeux au fond des bandelettes
        bande(1.385, -.02, .05, .085, '#f3ecdc'); bande(1.03, .025, -.05, .07, '#e9e0cc'); bande(.62, -.03, .07, .1, '#efe7d6'); bande(.5, .03, -.06, .08, '#e4dac5');
        blancs(q, v); q(R.rbox(.1, .28, .09, .04), [0, .75, .485], 1, '#2f6fb0', [-.12, 0, 0]); for (let i = 0; i < 4; i++) q(R.rbox(.112, .03, .1, .012), [0, .66 + i * .063, .497 - i * .008], 1, '#ffc928', [-.12, 0, 0]); // barbe de pharaon
        q(F('cobra', () => tube([[0, 1.37, .43], [0, 1.44, .5], [0, 1.52, .47], [0, 1.6, .45], [0, 1.65, .5]], t => .034 - t * .004, { V: 14 })), [0, 0, 0], 1, '#ffc928'); q(R.ball, [0, 1.5, .462], [.2, .22, .06], '#ffc928'); q(R.ball, [0, 1.5, .485], [.1, .16, .04], '#2f9fd0'); for (const k of [-1, 1]) q(R.ball, [k * .03, 1.655, .52], .025, '#d6293e');
      }), [0, 0, 0], 0, 1);
      d(B('pectoral', q => { q(F('pect', () => surf(36, 5, (u, w) => { const a = u * TAU, r = .425 + w * .02; return [cos(a) * r, .9 - w * (.12 + .1 * max(0, sin(a)) ** 2), sin(a) * r]; })), [0, 0, 0], 1, '#ffffff'); }), [0, 0, 0], 0, 1, T.c);
      d(B('perles', q => { for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; q(R.ball, [cos(a) * .445, .785 - .1 * max(0, sin(a)) ** 2, sin(a) * .445], [.05, .06, .04], '#ffc928'); q(R.ball, [cos(a) * .43, .9, sin(a) * .43], .04, '#ffc928'); } }), [0, 0, 0], 0, 1);
      visage(v);
      const g = !N.pose && !N.act && N.run > .1 ? 1 : 0; // marche de momie, bras tendus
      for (const k of [-1, 1]) bras(k, { p: [.4, .95, .04], r: .055, l: .17, c: '#f3ecdc', g: g && !N.air ? { rx: -1.5 + N.sw * .12 * k, out: .08, el: .1 } : N.o.egypte ? { rx: 0, out: 1.45, el: 0, tw: (Math.round(N.danse / .3) % 2 ? 1 : -1) * k * 1.5 } : null, av: avant('pq', .054, .14, '#f7f1e3', .075, '#fffaf0', q => { for (let i = 0; i < 3; i++) q(R.ring, [0, -.03 - i * .055, 0], [.135, .2, .135], '#d3c8b2', [.25, 0, i % 2 ? .3 : -.3]); }) });
    }, { r: 1.5 });
  },
  danse: t => { const q = t % 4; return q < 2.4 ? { ry: Math.round(q / .3) % 2 ? .5 : -.5, sq: 1 + abs(sin(t * 10.5)) * .06, egypte: 1, tilt: [0, 0] } : { ry: .5 + sst(2.4, 3.9, q) * TAU * 2, pose: 'up', jump: sin(sst(2.4, 3.9, q) * PI) * .3 }; },
};

/* ---- yéti en tongs */
fiche.yeti = {
  v: { x: .14, y: 1.27, z: .315, r: .115, c: '#6fbbe6', s: '#ffffff', bt: 1.35, m: [1.04, .435], w: .15, cv: .42 },
  draw(v) {
    for (const k of [-1, 1]) jambe(k, { x: .22, y: .4, r: .12, c: '#d5e9f8', h: .11, pied: [[B('piedyeti', q => { q(R.ball, [0, .01, .07], [.27, .17, .38], '#6fbbe6'); for (let i = 0; i < 4; i++) q(R.ball, [(i - 1.5) * .065, 0, .25 - abs(i - 1) * .015], [.08, .09, .1], '#8fd0f2'); q(R.ball, [0, .08, -.02], [.3, .2, .28], '#e3f2ff'); })], [B('tong', q => { q(F('seme', () => plaque(ovale(.16, .235), .05, .015)), [0, -.085, .075], 1, '#ffffff', [PI / 2, 0, 0]); for (const s of [-1, 1]) q(F('lani' + s, () => tube([[0, -.03, .24], [s * .07, .075, .14], [s * .145, -.05, .02]], .02, { U: 7 })), [0, 0, 0], 1, '#ffffff'); }), T.c]] });
    buste(.42, () => {
      d(B('yeti', q => {
        const et = [[.3, .46], [.62, .52], [.86, .5], [1.08, .455], [1.3, .4], [1.52, .3]]; // six étages de poils
        for (const [i, [y, r]] of et.entries()) q(F('poil' + i, () => surf(52, 6, (u, w) => { const a = u * TAU, dent = abs((u * 13 + i * .5) % 1 - .5) * 2, h = i === 5 ? .19 : .27, k = i === 5 ? sin(w * PI / 2) : lerp(.8, 1.04, w); return [cos(a) * r * k, y + h * (1 - w) - (w === 1 ? dent * .13 - .03 : 0) - (i ? 0 : -.06), sin(a) * r * k * .86]; }, (u, w) => mix('#f7fcff', '#bcdcf2', w ** 2.2))), [0, 0, 0], 1, '#ffffff');
        q(R.ball, [0, .7, 0], [.8, .9, .7], '#cfe6f7');
        q(F('facey', () => pastille(rond(36, a => [cos(a) * .285 * (1 + .1 * abs(cos(a))), sin(a) * .25 + .035 * abs(cos(a)) - .02]), .4, .03)), [0, 1.17, .405], [1, 1, 1], '#6fbbe6'); q(R.ball, [0, 1.145, .43], [.12, .085, .1], '#3f86b5');
        for (const k of [-1, 1]) { q(F('corne', () => tube([[0, 0, 0], [.07, .05, 0], [.1, .15, .01]], t => .05 * (1 - t * .75), { V: 8 })), [k * .27, 1.5, .0], [k, 1, 1], '#7a6a8a'); q(R.ball, [k * .23, 1.09, .355], [.1, .07, .05], '#ff9fb8'); }
        blancs(q, v); for (const k of [-1, 1]) q(R.cone, [k * .075, 1.01 + .03, .455], [.05, .07, .04], '#ffffff', [PI, 0, 0]);
        for (let i = 0; i < 13; i++) { const a = i / 13 * TAU, x = cos(a) * .47, z = sin(a) * .43 + .02, y = .87 - .09 * max(0, sin(a)); for (let j = 0; j < 5; j++) q(R.ball, [x + cos(a + PI / 2) * cos(j * 1.257) * .05, y + sin(j * 1.257) * .05, z + sin(a + PI / 2) * cos(j * 1.257) * .05], .072, ['#ff7fa6', '#ffd23f', '#ffffff', '#ff9a3d'][i % 4]); q(R.ball, [x * 1.07, y, z * 1.07], .055, i % 4 === 1 ? '#ff7a2f' : '#ffe07a'); } // collier de fleurs
      }), [0, 0, 0], 0, 1);
      d(B('lunettes', q => { for (const k of [-1, 1]) q(R.ring, [k * .135, 1.545, .285], [.25, .34, .21], '#ffffff', [PI / 2 - .55, 0, 0]); q(R.rbox(.09, .04, .04, .015), [0, 1.56, .3], 1, '#ffffff'); for (const k of [-1, 1]) q(caps(.018, .26), [k * .25, 1.55, .27], 1, '#ffffff', [PI / 2 - .1, 0, 0]); }), [0, 0, 0], 0, 1, T.c);
      d(B('verres', q => { for (const k of [-1, 1]) q(R.ball, [k * .135, 1.545, .285], [.21, .17, .06], '#2a2448', [-.55, 0, 0]); }), [0, 0, 0], 0, 1);
      visage(v);
      for (const k of [-1, 1]) bras(k, { p: [.4, 1.02, .02], r: .1, l: .2, c: '#e3f2ff', g: N.o.hula ? { rx: -.25, out: 1.25 + sin(N.t * 4.2 + k) * .3, el: .35, tw: -.35 - sin(N.t * 8.4) * .3 } : N.pose || N.mood || N.act || N.air ? null : k > 0 ? { el: 1.5, rx: -.1 + N.sw * .2, out: .3 } : { el: .3 + N.run * .3, out: .4 }, av: B('avyeti' + (k > 0), q => {
        q(F('manchon', () => surf(28, 6, (u, w) => { const a = u * TAU, r = .095 + w * .045; return [cos(a) * r, .04 - w * .2 - (w === 1 ? abs((u * 7) % 1 - .5) * .1 : 0), sin(a) * r]; }, (u, w) => mix('#f7fcff', '#bcdcf2', w * w))), [0, 0, 0], 1, '#ffffff'); q(R.ball, [0, 0, 0], .2, '#eef8ff'); main(q, .18, .1, '#6fbbe6');
        if (k > 0) { q(F('gauf', () => tourne([[0, -.13], [.075, .1], [.06, .1], [0, 0]], { U: 14 })), [0, -.24, .13], 1, '#e0a050', [PI / 2, 0, 0]); q(R.ball, [0, -.24, .27], .17, '#ff9fc4'); q(R.ball, [.0, -.24, .37], .14, '#b9f0d0'); q(R.ball, [0, -.24, .45], .055, '#e8293e'); }
      }) });
    }, { r: 1.9, v: 1.5 });
  },
  go: () => ({ y: 0, rx: N.run * .04 }),
  danse: t => { const b = t * 4.2; return { tilt: [0, sin(b) * .13], ry: sin(b * .25) * .5, dx: sin(b) * .13, sq: 1 - abs(sin(b)) * .05, hula: 1, jump: t % 6 > 5 ? sin((t % 6 - 5) * PI) * .4 : 0 }; },
};

/* ---- cactus en manque de câlins */
fiche.cactus = {
  v: { x: .125, y: 1.24, z: .2, r: .12, c: '#4aa656', s: '#1f5a32', m: [.99, .335], w: .13, cv: .36, n: { br: .45, lid: -.95, bo: 'sourire' } },
  draw(v) {
    const h = N.run * sin(N.ph) * .16;
    d(B('pot', q => { q(F('potc', () => tourne([[0, 0], [.24, 0], [.33, .34], [.33, .34], [.385, .34], [.385, .45], [.34, .45], [.33, .4], [0, .4]], { U: 30, col: (u, w, p) => mix('#c9c4d6', '#ffffff', sst(0, .4, p[1])) })), [0, 0, 0], 1, '#ffffff'); }), [0, 0, 0], 0, 1, T.c);
    d(B('terre', q => { q(R.ball, [0, .4, 0], [.64, .12, .64], '#6b4630'); for (let i = 0; i < 9; i++) q(R.ball, [cos(i * 2.4) * .26, .44, sin(i * 2.4) * .26], .06, i % 2 ? '#d8c7ae' : '#a58c70'); q(R.heart, [0, .18, .3], [.2, .2, .12], '#ffffff', [.26, 0, 0]); }), [0, 0, 0], 0, 1);
    tour([0, .42, 0], [N.lag * .2 + (N.mood === 'triste' ? .22 : 0), N.gx * .25, -h * .9 + sin(N.t * 1.7) * .035], () => {
      const cote = (a, r) => r * (1 + .075 * cos(a * 9)), HA = [[.2, .4], [.27, .52], [.3, .8], [.305, 1.15], [.27, 1.42], [.17, 1.57], [.06, 1.62], [0, 1.625]], P = courbe(HA);
      d(B('cactus', q => {
        q(F('cact', () => surf(72, 22, (u, w) => { const [r, y] = P(w), a = u * TAU, k = cote(a, max(0, r)); return [cos(a) * k, y, sin(a) * k]; }, u => mix('#3a9148', '#67c06b', (cos(u * TAU * 9) + 1) / 2))), [0, 0, 0], 1, '#ffffff');
        for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) { const a = i / 9 * TAU, [r, y] = P(.12 + j * .125 + (i % 2) * .05); if (sin(a) > .55 && y > .9 && y < 1.38) continue; q(R.cone, [cos(a) * (r * 1.075 + .025), y, sin(a) * (r * 1.075 + .025)], [.022, .075, .022], '#fff7d6', [PI / 2, PI / 2 - a, 0]); }
        blancs(q, v); for (const k of [-1, 1]) q(R.ball, [k * .2, 1.07, .235], [.11, .08, .05], '#ff9fa8');
      }), [0, 0, 0], 0, 1);
      tour([0, 1.6, 0], [N.lag * .3, N.t * .3, sin(N.t * 3) * .06], () => d(B('fleur', q => { for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; q(R.ball, [cos(a) * .115, 1.675, sin(a) * .115], [.17, .05, .11], i % 2 ? '#ff7fb5' : '#ff9cc8', [0, -a, .45]); } q(R.ball, [0, 1.69, 0], [.13, .1, .13], '#ffd23f'); }), [0, 0, 0], 0, 1));
      visage(v);
      // bras en U : grands ouverts, ils se referment pour le câlin
      const t = N.t, ap = N.gag * (sin(t * 7) * .35 + .3), cal = N.danse != null ? .5 - cos(N.danse * 2.6) * .5 : 0;
      for (const k of [-1, 1]) {
        const b = N.bras(k), up = N.up, f = N.fall, ry = up ? 0 : f ? 0 : -(.35 + ap + cal * 1.15 + (N.mood === 'peur' ? .7 : 0)) * k, rz = (up ? .18 + sin(t * 9 + k) * .28 : N.slide ? .8 : N.air ? .35 + N.lag * .7 : N.mood === 'triste' ? -.75 : .06 + sin(t * 2 + k) * .07 + N.sw * .3 * k) * k;
        R.push({ p: [.25 * k, .92, .02], r: [f ? b.rx + 1.2 : 0, ry, rz], s: [k, 1, 1] });
        d(B('brascact', q => { const Q = [[0, 0, 0], [.13, -.015, 0], [.245, .03, 0], [.285, .16, 0], [.285, .34, 0]]; q(F('brca', () => { const C = tuyau(Q, .092); return surf(50, 20, (u, w) => { const j = w * 20, e = j > 16 ? sin((20 - j) / 4 * PI / 2) : 1; return C(u, min(1, j / 16), e * (1 + .08 * cos(u * TAU * 7)), j > 16 ? cos((20 - j) / 4 * PI / 2) * .09 : 0); }, u => mix('#3a9148', '#67c06b', (cos(u * TAU * 7) + 1) / 2)); }), [0, 0, 0], 1, '#ffffff'); for (let i = 0; i < 12; i++) { const a = i * 2.4; q(R.cone, [.285 + cos(a) * .11, .1 + (i % 6) * .05, sin(a) * .11], [.018, .06, .018], '#fff7d6', [PI / 2, PI / 2 - a, 0]); } }), [0, 0, 0], 0, 1);
        R.pop();
      }
      if (cal > .6) for (let i = 0; i < 2; i++) { const q = (t * .9 + i / 2) % 1; d(R.heart, [(i - .5) * .5, 1.5 + q * .5, .2], [0, t * 3, 0], sin(q * PI) * .2, '#ff4f81', { glow: .3, shadow: false }); }
    }, [1, 1 + abs(h) * .3, 1]);
  },
  go: () => ({ y: N.run * abs(sin(N.ph)) * .14, rz: N.run * sin(N.ph) * .17, sy: 1 - N.run * max(0, .25 - abs(sin(N.ph))) * .35 }), // sautille d'un bord du pot sur l'autre
  danse: t => ({ tilt: [0, sin(t * 2.6) * .16], ry: sin(t * 1.3) * .5, jump: abs(sin(t * 5.2)) * .1, sq: 1 + sin(t * 10.4) * .04, mood: 'joie' }),
};

/* ---- croissant boxeur */
fiche.croissant = {
  v: { x: .135, y: 1.36, z: .3, r: .112, c: '#d98b36', s: '#6b3a12', bt: 1.3, m: [1.13, .415], w: .12, cv: .36, n: { br: -.32, lid: -.35, bo: 'coin', court: 'plat' }, fier: { br: -.35 }, joie: { br: -.1 } },
  draw(v) {
    for (const k of [-1, 1]) jambe(k, { x: .15, y: .5, r: .055, c: '#eab868', h: .1, ouv: .3, pied: [[B('botte', q => { q(R.ball, [0, 0, .06], [.19, .18, .31], '#ffffff'); q(R.cyl, [0, .1, -.01], [.16, .17, .16], '#ffffff'); q(R.rbox(.19, .05, .31, .02), [0, -.075, .05], 1, '#c23b3b'); for (let i = 0; i < 3; i++) q(R.rbox(.1, .018, .03, .007), [0, .06 + i * .045, .085 - i * .012], 1, '#c23b3b'); })]] });
    const saute = N.calme && !N.mood ? abs(sin(N.t * 5.5)) * .035 : 0;
    R.push({ p: [0, saute, 0] });
    buste(.48, () => {
      d(B('croissant', q => {
        q(R.ball, [0, .78, 0], [.52, .62, .44], '#f0c275'); q(R.cyl, [0, .635, 0], [.49, .085, .43], '#ffffff'); q(R.rbox(.16, .11, .05, .025), [0, .635, .205], 1, '#ffc928');
        const pts = [[-.5, .56, .13], [-.52, .8, .08], [-.4, 1.1, .02], [0, 1.27, 0], [.4, 1.1, .02], [.52, .8, .08], [.5, .56, .13]], R1 = t => { const x = abs(t - .5) * 2, n = 4.2, s = (x * n) % 1; return (.345 * (1 - x ** 1.55) + .05) * (1 + .13 * (1 - s) - .05); };
        q(F('crois', () => tube(pts, R1, { U: 26, V: 92, col: (u, w) => { const x = abs((w * 98 - 3) / 92 - .5) * 2, s = (x * 4.2) % 1; return mix(mix('#f6bd62', '#d98730', s), '#a9581a', cl(max(sst(.85, 1, s), x ** 5))); } })), [0, 0, 0], 1, '#ffffff');
        blancs(q, v); for (const k of [-1, 1]) q(R.rbox(.15, .05, .02, .009), [.27, 1.2, .325], 1, '#ffe3c4', [0, .55, k * .75]); // sparadrap
      }), [0, 0, 0], 0, 1);
      d(B('short', q => { q(F('shor', () => tourne([[.22, .64], [.27, .58], [.29, .46], [.2, .42], [0, .42]], { U: 26, sz: .88 })), [0, 0, 0], 1, '#ffffff'); for (const k of [-1, 1]) q(F('jamb', () => tourne([[.13, .5], [.155, .33], [.13, .335], [0, .4]], { U: 18 })), [k * .15, 0, 0], 1, '#ffffff', [0, 0, k * .1]); }), [0, 0, 0], 0, 1, T.c);
      visage(v);
      const jab = N.calme && !N.mood ? max(0, sin(N.t * 2.3)) ** 12 : 0, garde = !N.pose && !N.act && !N.air && (!N.mood || N.run > .1);
      for (const k of [-1, 1]) { const j = k > 0 ? jab : N.calme && !N.mood ? max(0, sin(N.t * 2.3 - .5)) ** 12 : 0; bras(k, { p: [.25, .9, .1], r: .05, l: .17, c: '#eab868', g: garde ? { rx: -.7 - j * .75 + N.sw * k * .35, out: .28 - j * .15, el: 1.75 - j * 1.6, tw: .12 } : N.o.upper ? N.o.upper === k ? { rx: -.5 - N.o.coup * 2.2, out: .25, el: 1.5 - N.o.coup * .9 } : { rx: -.7, out: .28, el: 1.75, tw: .12 } : null, av: B('avcrois', q => { q(caps(.048, .14), [0, 0, 0], 1, '#eab868'); q(R.cyl, [0, -.12, 0], [.14, .07, .14], '#ffffff'); }), suite: () => d(B('gant', q => { q(R.ball, [0, -.25, .015], [.25, .27, .25], '#ffffff'); q(R.ball, [-.1, -.22, .07], [.1, .16, .11], '#e9e6f0', [.2, 0, -.3]); q(R.cyl, [0, -.15, 0], [.17, .06, .17], '#e4e0ee'); }), [0, 0, 0], 0, 1, T.c) }); }
    }, { v: 1.6 });
    R.pop();
  },
  danse: t => { const q = t % .9, k = Math.floor(t / .9) % 2 ? 1 : -1, h = sst(.12, .3, q) * (1 - sst(.55, .85, q)); return t % 5 < 3.6 ? { upper: k, coup: h, jump: h * .32, ry: k * (.5 - h * .9), sq: 1 - (1 - sst(0, .15, abs(q - .12))) * .2, tilt: [0, k * -.1 * h], mood: 'fier' } : { pose: 'up', ry: sin(t * 3) * .5, jump: abs(sin(t * 8)) * .15 }; },
};

/* ---- Lord Prout, nuage très distingué */
fiche.prout = {
  v: { x: .15, y: 1.06, z: .31, r: .12, c: '#a9c76d', s: '#4a5a2a', m: [.765, .42], w: .09, cv: .4, n: { lid: -.02, br: -.12, bo: 'coin', court: 'o' }, fier: { lid: .15 } },
  draw(v) {
    const t = N.t, puff = N.danse != null ? 1 : max(N.run, N.gag * .8, N.vy > 1 ? 1 : 0), fl = sin(t * 2.1) * .04;
    R.push({ p: [0, fl, 0] });
    tour([0, .5, 0], [N.lag * .8, 0, sin(t * 3) * .12 + N.sw * .2], () => d(F('queue', () => tube([[0, .62, -.02], [.04, .46, -.05], [-.05, .33, -.1], [-.02, .22, -.2], [.1, .2, -.22], [.12, .27, -.17]], u => .2 * (1 - u) ** 1.2 + .022, { U: 14, V: 26, col: (u, w) => mix('#b9d67f', '#8fae55', w) })), [0, 0, 0], 0, 1, '#ffffff'));
    buste(.6, () => {
      R.push({ p: [0, .9, 0], s: [1 + sin(t * 2.6) * .025, 1 - sin(t * 2.6) * .025, 1] }); R.push({ p: [0, -.9, 0] });
      d(B('nuage', q => {
        for (const [x, y, z, s, c] of [[0, .92, 0, .84, 0], [-.33, .84, 0, .5, 1], [.34, .86, -.02, .48, 1], [-.24, 1.13, -.03, .5, 0], [.24, 1.15, -.04, .48, 0], [0, 1.2, -.08, .5, 0], [-.18, .66, .06, .42, 2], [.2, .67, .04, .42, 2], [0, .62, 0, .4, 2], [-.2, .9, -.27, .46, 1], [.2, .88, -.28, .48, 1], [0, 1.08, -.26, .46, 0], [-.42, .98, .03, .3, 0], [.43, 1.0, .02, .3, 0]]) q(R.ball, [x, y, z], s, ['#cfe79a', '#bcd982', '#a5c468'][c]);
        blancs(q, v); for (const k of [-1, 1]) q(R.ball, [k * .27, .88, .33], [.13, .09, .06], '#f2b28a');
        q(R.ring, [v.x, v.y, v.z + .11], [.34, .28, .34], '#ffc13b', [PI / 2, 0, 0]); q(F('chaine', () => tube([[v.x + .14, 1.0, .37], [.35, .82, .36], [.33, .66, .3]], .011, { U: 5 })), [0, 0, 0], 1, '#ffc13b'); // monocle
        for (const k of [-1, 1]) q(F('moust', () => tube([[0, 0, 0], [.09, -.035, .01], [.19, -.01, -.02], [.24, .07, -.05], [.2, .11, -.05]], u => .042 * (1 - u) + .012, { U: 8, V: 18 })), [0, .85, .425], [k, 1, 1], '#4a3420');
      }), [0, 0, 0], 0, 1);
      R.pop(); R.pop();
      d(B('noeud', q => { for (const k of [-1, 1]) q(R.cone, [k * .085, .56, .27], [.17, .17, .09], '#ffffff', [0, 0, k * PI / 2]); q(R.ball, [0, .56, .285], .09, '#f0e8ff'); }), [0, 0, 0], 0, 1, T.c);
      const salut = N.danse != null ? sst(0, .3, N.danse % 3) * (1 - sst(1.2, 1.5, N.danse % 3)) : 0;
      tour([0, 1.36, 0], [N.lag * .25, 0, .13 + sin(t * 2) * .02], () => { R.push({ p: [0, salut * .28 + (N.vy > 1 ? .08 : 0), 0], r: [0, 0, salut * .4] });
        d(B('hautf', q => { q(F('hau', () => tourne([[0, 1.74], [.2, 1.74], [.215, 1.72], [.185, 1.42], [.3, 1.41], [.31, 1.39], [.28, 1.375], [0, 1.375]], { U: 28 })), [0, 0, 0], 1, '#2d2740'); }), [0, 0, 0], 0, 1);
        d(F('ruban', () => tourne([[.193, 1.425], [.2, 1.5]], { U: 28 })), [0, 0, 0], 0, 1, T.c); R.pop(); });
      visage(v);
      for (const k of [-1, 1]) bras(k, { p: [.42, .84, .06], r: .035, l: .14, c: '#a5c468', g: N.danse != null && !N.pose && k < 0 ? { rx: -1.2 * salut, out: .5 + salut * 1.5, el: .3 } : N.pose || N.mood && N.mood !== 'fier' || N.act ? null : k > 0 ? { rx: -.35 + N.sw * .3, out: .25, el: 1 } : { rx: .25, out: .45, el: .9, tw: 1.3 }, av: k > 0 ? avant('proutD', .034, .11, '#a5c468', .072, '#ffffff', (q, y) => { q(caps(.02, .62), [0, y - .02, .16], 1, '#5a3520', [1.05, 0, 0]); q(R.ball, [0, y - .02, .16], .085, '#ffc13b'); }) : avant('proutG', .034, .11, '#a5c468', .072, '#ffffff') });
    });
    if (puff > .05) for (let i = 0; i < 4; i++) { const q = (t * 1.6 + i / 4) % 1; d(R.ball, [sin(i * 2.4) * .12, .5 + q * .12 + sin(i * 5) * .08, -.38 - q * .75], 0, (.14 + q * .3) * puff, i % 2 ? '#bfe25a' : '#d9f08a', { a: A * (1 - q) * .85, shadow: false, glow: .45 }); }
    R.pop();
  },
  go: () => ({ y: .04 + N.run * abs(sin(N.ph)) * .05, rx: N.run * .1 }),
  danse: t => { const q = t % 3; return q < 1.5 ? { tilt: [sst(0, .3, q) * (1 - sst(1.2, 1.5, q)) * .42, 0], mood: 'fier' } : { jump: sin((q - 1.5) / 1.5 * PI) * .75, vy: cos((q - 1.5) / 1.5 * PI) * 3, ry: sst(1.6, 2.8, q) * TAU, pose: 'up' }; },
};

/* ---- poulpe DJ */
fiche.poulpe = {
  v: { x: .15, y: 1.1, z: .33, r: .13, c: '#2f7fe0', s: '#174a94', m: [.875, .4], w: .15, cv: .42, n: { bo: 'rire', lid: -.6, br: .3 } },
  draw(v) {
    const t = N.t, beat = N.calme && !N.act ? abs(sin(t * 4)) : 0, G = B('tentacule', q => { const Q = [[0, 0, 0], [0, -.16, .09], [0, -.34, .17], [0, -.41, .3], [0, -.38, .43], [0, -.29, .46], [0, -.27, .4]], r = u => .098 * (1 - u) + .024; q(F('tent', () => tube(Q, r, { U: 12, V: 26, col: (u, w) => mix('#3d8ef0', '#5fa8ff', w) })), [0, 0, 0], 1, '#ffffff'); const C = courbe(Q); for (let i = 0; i < 6; i++) { const u = .42 + i * .085, p = C(u); q(R.ball, [0, p[1] - (u < .8 ? r(u) * .8 : -r(u) * .2), p[2] + (u < .62 ? .02 : r(u) * .7)], [.07 - i * .006, .035, .06 - i * .005], '#ffd1e3', [u < .62 ? 0 : -1.2, 0, 0]); } });
    for (let i = 0; i < 6; i++) { const a = (i + .5) / 6 * TAU + PI / 6, ph = N.ph + (i % 2 ? PI : 0) , l = N.run * max(0, sin(ph + i * .3)), s = N.run * cos(ph + i * .3) * .3; R.push({ p: [cos(a) * .16, .47 + N.bob * .5, sin(a) * .14], r: [0, PI / 2 - a + s * .7, 0] }); d(G, [0, 0, 0], [-l * .6 - (N.air ? .45 + N.lag * .9 : 0) - (N.fall ? .5 + sin(t * 17 + i) * .4 : 0) - max(0, sin(t * 2 + i * 2)) * .06, 0, sin(t * 2.3 + i) * .05], [1, 1, 1]); R.pop(); }
    buste(.5, () => { R.push({ p: [0, -beat * .035, 0], r: [beat * .06, 0, N.calme ? sin(t * 4) * .035 : 0] });
      d(B('poulpe', q => {
        const P = courbe([[0, 1.66], [.16, 1.64], [.33, 1.52], [.42, 1.3], [.415, 1.08], [.35, .88], [.28, .7], [.25, .54], [.14, .44], [0, .42]]);
        q(F('pou', () => surf(30, 26, (u, w) => { const [r, y] = P(w), a = u * TAU; return [cos(a) * r, y, sin(a) * r * .93 - max(0, y - 1.2) * .22]; }, (u, w) => mix('#6db4ff', '#2f7fe0', sst(.1, .8, w)))), [0, 0, 0], 1, '#ffffff');
        for (const [a, y, r, s] of [[2.2, 1.45, .35, .1], [2.65, 1.33, .4, .07], [.7, 1.48, .33, .08], [4.3, 1.35, .43, .13], [5.1, 1.2, .42, .09], [3.8, 1.12, .41, .08], [4.9, 1.47, .4, .08]]) q(R.ball, [cos(a) * r, y, sin(a) * r * .93 - (y - 1.2) * .22], [s, s, s * .8], '#2468c4');
        blancs(q, v); for (const k of [-1, 1]) q(R.ball, [k * .29, .94, .27], [.11, .08, .06], '#ff9fc4');
        q(F('chaid', () => tube([[-.25, .72, .12], [-.17, .6, .28], [0, .56, .33], [.17, .6, .28], [.25, .72, .12]], .02, { U: 6 })), [0, 0, 0], 1, '#ffc928'); q(R.cyl, [0, .55, .355], [.25, .025, .25], '#241c33', [PI / 2 - .1, 0, 0]); for (const s of [.2, .15]) q(R.ring, [0, .55, .368], [s, .06, s], '#4a3f63', [PI / 2 - .1, 0, 0]); q(R.cyl, [0, .55, .366], [.1, .03, .1], '#ffc928', [PI / 2 - .1, 0, 0]);
        for (const k of [-1, 1]) q(R.cyl, [k * .4, 1.2, 0], [.25, .09, .25], '#241c33', [0, 0, PI / 2]);
      }), [0, 0, 0], 0, 1);
      d(B('casque', q => { q(F('arceau', () => tube(Array.from({ length: 11 }, (_, i) => { const a = i / 10 * PI; return [cos(a) * .475, 1.2 + sin(a) * .54, -.03]; }), .042, { U: 8, V: 30 })), [0, 0, 0], 1, '#ffffff'); for (const k of [-1, 1]) q(F('coq', () => tourne([[.15, 0], [.15, .05], [.1, .1], [0, .105]], { U: 22 })), [k * .435, 1.2, 0], 1, '#ffffff', [0, 0, -k * PI / 2]); }), [0, 0, 0], 0, 1, T.c);
      visage(v); R.pop();
      const dj = N.danse != null || N.calme && !N.mood && !N.act;
      for (const k of [-1, 1]) bras(k, { p: [.28, .72, .08], r: .065, l: .17, c: '#7cc0ff', g: dj && !N.up ? k > 0 ? { rx: -.4, out: 1.05, el: 2.1, tw: -.1 } : { rx: -.75 + sin(t * 8) * .12, out: .4 + sin(t * 8) * .22, el: .7 } : null, av: B('avpou', q => { const Q = [[0, 0, 0], [0, -.13, 0], [0, -.24, .04], [0, -.28, .13], [0, -.21, .18], [0, -.16, .13]]; q(F('avp', () => tube(Q, u => .066 * (1 - u) + .024, { U: 12, V: 22 })), [0, 0, 0], 1, '#7cc0ff'); for (let i = 0; i < 4; i++) q(R.ball, [0, -.08 - i * .05, .058 - i * .002], [.045, .04, .025], '#ffd1e3'); }) });
    }, { r: .8 });
  },
  danse: t => { const b = t * 4; return { sq: 1 - abs(sin(b)) * .12, ry: t % 6 > 4.5 ? sst(4.5, 5.9, t % 6) * TAU : sin(b / 2) * .35, tilt: [.05, sin(b) * .1], jump: t % 6 > 4.5 ? abs(sin((t % 6 - 4.5) / 1.5 * PI)) * .4 : 0, pose: t % 3 > 2 ? 'up' : '' }; },
};

/* ---- homard chef cuisinier */
fiche.homard = {
  v: { x: .13, y: 1.3, z: .26, r: .12, c: '#c92f22', s: '#7a120c', m: [1.03, .285], w: .12, cv: .28 },
  draw(v) {
    const t = N.t;
    for (const k of [-1, 1]) jambe(k, { x: .15, y: .42, r: .042, c: '#d93a2b', pied: [[B('sabot', q => { q(R.ball, [0, 0, .06], [.18, .17, .3], '#ffffff'); q(R.rbox(.18, .05, .29, .02), [0, -.065, .05], 1, '#d9d4e4'); })]] });
    buste(.4, () => {
      swing([0, .5, -.2], () => d(B('queueh', q => { for (let i = 0; i < 4; i++) q(R.ball, [0, .46 - i * .075, -.2 - i * .085], [.36 - i * .05, .2, .2], i % 2 ? '#d93a2b' : '#ef5140', [.7, 0, 0]); for (let i = 0; i < 5; i++) { const a = (i - 2) * .5; q(R.ball, [sin(a) * .15, .15 + abs(i - 2) * .015, -.55 - cos(a) * .08], [.12, .05, .23], i % 2 ? '#ef5140' : '#d93a2b', [-.25, a + PI, 0]); } }), [0, 0, 0], 0, 1), .5);
      d(B('homard', q => {
        const P = courbe([[0, 1.42], [.17, 1.4], [.27, 1.26], [.29, 1.08], [.275, .92], [.26, .78]]); q(F('tho', () => surf(26, 18, (u, w) => { const [r, y] = P(w), a = u * TAU; return [cos(a) * r, y, sin(a) * r * .9]; }, (u, w) => mix('#f2604c', '#dc3a2a', w))), [0, 0, 0], 1, '#ffffff');
        for (let i = 0; i < 4; i++) q(F('seg' + i, () => tourne([[.2, .86 - i * .115], [.275 - i * .012, .82 - i * .115], [.285 - i * .014, .73 - i * .115], [.2, .7 - i * .115]], { U: 24, sz: .88 })), [0, 0, 0], 1, i % 2 ? '#e8462f' : '#d23525'); q(R.ball, [0, .42, 0], [.44, .2, .4], '#d23525');
        for (const k of [-1, 1]) { q(caps(.05, .12), [k * .12, 1.34, .14], 1, '#ef5140', [-1.1, 0, 0]); for (let i = 0; i < 2; i++) q(F('patt', () => tube([[0, 0, 0], [.14, .04, 0], [.2, -.1, .02]], .024, { U: 6 })), [k * .24, .72 - i * .13, .02], [k, 1, 1], '#c92f22'); q(R.ball, [k * .19, 1.12, .21], [.1, .07, .05], '#ffab8f'); }
        q(F('foulh', () => tube(rond(21, a => [cos(a * 1.05) * .275, .9 + .02 * sin(a * 1.05), sin(a * 1.05) * .25]), .04, { U: 8, V: 30 })), [0, 0, 0], 1, '#ffffff'); blancs(q, v);
      }), [0, 0, 0], 0, 1);
      d(B('tablier', q => { q(F('tabl', () => surf(20, 10, (u, w) => { const a = PI * (.5 + (u - .5) * lerp(.55, 1.05, sst(.1, .45, w))), r = .3 + w * w * .06; return [cos(a) * r, .86 - w * .54, sin(a) * r * .93 + .008]; })), [0, 0, 0], 1, '#ffffff'); q(R.rbox(.22, .14, .02, .009), [0, .55, .305], 1, '#e4e0ee', [.06, 0, 0]); }), [0, 0, 0], 0, 1, T.c);
      tour([0, 1.36, .1], [N.lag * -.7 + sin(t * 2.7) * .06, 0, sin(t * 2) * .04], () => d(B('antennes', q => { for (const k of [-1, 1]) q(F('ant', () => tube([[.09, 1.38, .16], [.25, 1.6, .24], [.46, 1.66, .1], [.62, 1.5, -.08]], u => .024 * (1 - u) + .009, { U: 6, V: 20 })), [0, 0, 0], [k, 1, 1], '#b3261b'); }), [0, 0, 0], 0, 1));
      tour([0, 1.42, -.02], [-.08 + N.lag * .25, 0, .07 + N.sw * .1 + sin(t * 2.4) * .02], () => d(B('toque', q => { q(F('toq', () => tourne([[.2, 1.38], [.205, 1.55], [.2, 1.56]], { U: 26 })), [0, 0, -.03], 1, '#ffffff'); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; q(R.ball, [cos(a) * .15, 1.64, -.03 + sin(a) * .15], [.25, .25, .25], i % 2 ? '#ffffff' : '#f0ecf7'); } q(R.ball, [0, 1.7, -.03], [.34, .24, .34], '#ffffff'); }), [0, 0, 0], 0, 1), 1 + (N.vy < -1 ? .1 : 0));
      visage(v);
      for (const k of [-1, 1]) { const sn = N.danse != null ? abs(sin(t * 12)) : N.mood === 'joie' || N.run > .3 ? abs(sin(t * 9 + k)) : max(0, sin(t * 3 + k * 1.3)) ** 6;
        bras(k, { p: [.27, .96, .04], r: .042, l: .17, c: '#d93a2b', g: N.pose || N.mood || N.act || N.air ? null : { rx: -.1 + N.sw * k * .5, out: 1.15 + sin(t * 2.2 + k) * .06, el: 1.75, tw: -.55 }, av: B('pinceA', q => { q(caps(.042, .1), [0, 0, 0], 1, '#d93a2b'); q(R.ball, [0, -.24, 0], [.33, .33, .2], '#ef5140'); q(F('doigtA', () => tube([[.05, -.3, 0], [.15, -.41, 0], [.14, -.54, 0], [.03, -.64, 0]], u => .1 * (1 - u) + .022, { U: 12, V: 16, col: (u, w) => mix('#ef5140', '#ff8a6b', w) })), [0, 0, 0], 1, '#ffffff'); for (let i = 0; i < 3; i++) q(R.ball, [.075 + i * .008, -.42 - i * .06, 0], .045, '#ffe6d6'); for (let i = 0; i < 3; i++) q(R.ball, [-.05 + i * .05, -.2 - (i % 2) * .05, .085], .04, '#ff9a80'); }), suite: () => { d(F('pinceB', () => tube([[0, 0, 0], [-.05, -.09, 0], [-.045, -.2, 0], [.03, -.29, 0]], u => .07 * (1 - u) + .02, { U: 10, V: 14, col: (u, w) => mix('#f2604c', '#ff8a6b', w) })), [-.07, -.32, 0], [0, 0, -.15 - sn * .6], 1); } }); }
    }, { v: 1.8 });
  },
  go: () => ({ ry: N.run * sin(N.ph * .5) * .25 }), // trottine un peu en crabe
  danse: t => { const q = t % 4; return { ry: q > 2.8 ? sst(2.8, 3.9, q) * TAU : sin(t * 3.2) * .6, jump: abs(sin(t * 6.4)) * .1, pose: 'up', tilt: [-.1, sin(t * 3.2) * .13] }; },
};

/* ---- grille-pain au bord de la crise de nerfs */
fiche.toast = {
  v: { x: .15, y: .9, z: .195, r: .13, c: '#b9c4d6', s: '#3a4256', m: [.655, .262], w: .13, cv: 4, n: { lid: -1.35, br: .2, bo: 'dents', pup: .6, court: 'dents' }, joie: { pup: .8 } },
  draw(v) {
    const t = N.t, ner = (N.calme ? .4 + N.gag : .3) * .012, j = N.danse != null ? max(0, sin(N.danse * 5)) : N.air ? .75 : N.up ? abs(sin(t * 8)) * .8 : max(N.run * abs(sin(N.ph)) * .4, N.mood === 'peur' ? .7 : 0, max(0, sin(t * 1.1 + N.i)) ** 24);
    for (const k of [-1, 1]) jambe(k, { x: .2, y: .42, r: .035, c: '#5a6378', amp: 1.1, pied: [[chausson('toast', '#ffffff', '#ff6b57', .33, .19)]] });
    buste(.42, () => { R.push({ p: [sin(t * 57) * ner, sin(t * 71) * ner * .5, 0], r: [0, 0, sin(t * 49) * ner] });
      for (const k of [-1, 1]) { const h = j * (k > 0 ? 1 : .82) * (N.danse != null ? 1.15 : .34); d(B('tartine', q => { const p = [...Array.from({ length: 9 }, (_, i) => { const a = i / 8 * PI * 1.15 - .24; return [.17 + cos(a) * .115, .15 + sin(a) * .1]; }), ...Array.from({ length: 9 }, (_, i) => { const a = i / 8 * PI * 1.15 - .24; return [-.17 + cos(a) * .115, .15 + sin(a) * .1]; }), [-.25, -.2], [.25, -.2]]; q(F('pain', () => plaque(p, .1, .03)), [0, 0, 0], 1, '#b8742e'); q(F('mie', () => plaque(p.map(([x, y]) => [x * .84, y * .84 - .005]), .115, .02)), [0, 0, 0], 1, '#f3cf8d'); q(R.rbox(.13, .1, .13, .02), [.04, .06, 0], 1, '#ffe667', [0, 0, .3]); }), [0, 1.13 + h, k * .1], [0, 0, N.danse != null ? h * k * 1.2 : sin(t * 3 + k) * .03], 1); }
      swing([0, .6, -.25], () => d(B('cordon', q => { q(F('cor', () => tube([[.2, .55, -.24], [.22, .42, -.42], [.08, .3, -.42], [-.06, .34, -.52], [-.12, .5, -.6], [-.02, .6, -.7]], .022, { U: 7, V: 30 })), [0, 0, 0], 1, '#3a4256'); q(R.rbox(.11, .12, .08, .025), [0, .65, -.73], 1, '#3a4256', [-.6, 0, -.3]); for (const k of [-1, 1]) q(R.cyl, [.03 + k * .028, .73, -.78], [.02, .09, .02], '#ffd23f', [-.6, 0, -.3]); }), [0, 0, 0], 0, 1), .8);
      d(B('toaster', q => {
        q(F('coque', () => { const s = (a, e) => Math.sign(a) * abs(a) ** e; return surf(40, 22, (u, w) => { const a = u * TAU, h = w * PI, k = s(sin(h), .34); return [s(cos(a), .42) * k * .46, .76 + s(cos(h), .42) * .36, s(sin(a), .42) * k * .26]; }, (u, w, p) => mix('#a9b6cb', '#f4f8ff', sst(.42, 1.05, p[1]))); }), [0, 0, 0], 1, '#ffffff');
        for (const k of [-1, 1]) { q(R.rbox(.6, .04, .125, .018), [0, 1.112, k * .1], 1, '#2f3546'); q(R.ball, [k * .33, .74, .245], [.11, .075, .04], '#ff9fa8'); } q(R.rbox(.84, .07, .46, .03), [0, .405, 0], 1, '#3a4256');
        q(R.rbox(.03, .34, .05, .012), [.462, .83, .0], 1, '#2f3546'); q(R.cyl, [-.468, .62, .06], [.13, .05, .13], '#ff6b57', [0, 0, PI / 2]); q(R.rbox(.02, .08, .02, .005), [-.5, .645, .06], 1, '#ffffff'); blancs(q, v);
      }), [0, 0, 0], 0, 1);
      d(B('bandet', q => { q(F('bant', () => { const s = (a, e) => Math.sign(a) * abs(a) ** e; return surf(40, 3, (u, w) => { const a = u * TAU; return [s(cos(a), .42) * .468, .465 + w * .085, s(sin(a), .42) * .268]; }); }), [0, 0, 0], 1, '#ffffff'); }), [0, 0, 0], 0, 1, T.c);
      d(R.rbox(.09, .06, .12, .025), [.505, .95 - j * .18, 0], 0, 1, T.c);
      const oeil = N.gag > .1 ? max(0, sin(t * 23)) * .22 : 0; if (oeil) N.blink = max(N.blink, oeil); visage(v); R.pop();
      for (const k of [-1, 1]) bras(k, { p: [.45, .74, .03], r: .032, l: .16, c: '#5a6378', g: N.pose || N.mood || N.act || N.air || N.run > .1 ? null : k > 0 ? { rx: -.35 + sin(t * 43) * .03, out: .35, el: 1.45 } : null, av: k > 0 ? avant('toastD', .031, .12, '#5a6378', .075, '#ff6b57', (q, y) => { q(F('tasse', () => tourne([[0, -.09], [.075, -.09], [.09, .09], [.075, .085], [.06, .04], [0, .04]], { U: 18 })), [0, y, .15], 1, '#ffffff', [PI / 2, 0, 0]); q(R.disc, [0, y, .2], .14, '#5a3520', [PI / 2, 0, 0]); q(R.ring, [-.1, y, .15], [.11, .14, .11], '#ffffff', [0, 0, 0]); }) : avant('toastG', .031, .12, '#5a6378', .075, '#ff6b57') });
    }, { r: .7, v: .6 });
  },
  danse: t => ({ sq: 1 - max(0, -sin(t * 5)) * .22 + max(0, sin(t * 5)) * .07, jump: max(0, sin(t * 5)) * .12, ry: sin(t * 1.25) * .6, pose: 'up', tilt: [0, sin(t * 19) * .025] }),
};

/* ---- flamant rose dans sa bouée */
fiche.flamant = {
  v: { x: .1, y: 1.56, z: .235, r: .092, c: '#ff8fbb', s: '#c23b75', m: [0, 0], bec: true, n: { lid: -.35, br: .3 } },
  draw(v) {
    const t = N.t, une = N.calme && !N.act && (!N.mood || N.mood === 'fier') || N.danse != null && N.danse % 5 > 2.6 ? 1 : 0; // au repos, sur une patte
    const F0 = N.pied; if (une) N.pied = k => k > 0 ? F0(k) : [-.02, .3 + sin(t * 1.5) * .015, .9]; else if (N.run > .1 && !N.air) N.pied = k => { const [a, b, c] = F0(k); return [a, b * 1.9, c]; };
    for (const k of [-1, 1]) jambe(k, { x: une ? .055 : .1, y: .78, r: .027, c: '#ff6fa3', genou: [.39, .37], ouv: .2, pied: [[B('palmef', q => { q(F('palf', () => plaque([[-.035, -.06], [.035, -.06], [.115, .17], [.055, .145], [0, .2], [-.055, .145], [-.115, .17]], .04, .015)), [0, -.065, .02], 1, '#ff6fa3', [PI / 2, 0, 0]); q(R.ball, [0, -.02, 0], .08, '#ff6fa3'); })]] });
    N.pied = F0;
    buste(.75, () => {
      d(B('flamant', q => {
        q(F('corf', () => surf(24, 18, (u, w) => { const a = u * TAU, h = w * PI, s = sin(h), z = sin(a) * s, b = max(0, -z); return [cos(a) * s * .28 * (1 - b * .35), .93 + cos(h) * .22 + b * b * .12, z * .38]; }, (u, w) => mix('#ff9cc4', '#ff6fa3', w))), [0, 0, 0], 1, '#ffffff');
        for (let i = 0; i < 5; i++) q(R.ball, [(i - 2) * .06, 1.05 + (2 - abs(i - 2)) * .025, -.42], [.09, .09, .28], i % 2 ? '#ff5f98' : '#ffb3d1', [.45, (i - 2) * -.22, 0]);
      }), [0, 0, 0], 0, 1);
      tour([0, .85, 0], [N.lag * .15, 0, sin(t * 2.4) * .04], () => {
        const bou = (a, f, g = 1) => { const r = .395 + cos(f) * .13 * g; return [cos(a) * r, .85 + sin(f) * .12 * g, sin(a) * r]; };
        d(F('bouee', () => surf(40, 14, (u, w) => bou(u * TAU, w * TAU))), [0, 0, 0], 0, 1, T.c);
        d(B('bandesb', q => { for (let i = 0; i < 5; i++) q(F('bb' + i, () => surf(6, 14, (u, w) => bou((i + u * .42) / 5 * TAU - .26, w * TAU, 1.035))), [0, 0, 0], 1, '#ffffff'); }), [0, 0, 0], 0, 1);
      });
      // cou : avance et recule à chaque pas, comme une poule
      tour([0, 1.0, .2], [(N.run ? sin(N.ph * 2) * .16 * N.run : sin(t * 2) * .03) + N.lag * -.2 + (N.mood === 'triste' ? .3 : 0), N.gx * .4, -N.sw * .1], () => {
        d(F('cou', () => tube([[0, .92, .16], [0, 1.03, .29], [0, 1.16, .3], [0, 1.28, .2], [0, 1.4, .09], [0, 1.52, .09]], u => .085 - u * .025, { U: 14, V: 28, col: (u, w) => mix('#ff7fae', '#ff9cc4', w) })), [0, 0, 0], 0, 1);
        d(B('tetef', q => {
          q(R.ball, [0, 1.555, .13], [.37, .34, .36], '#ff9cc4'); blancs(q, v); for (const k of [-1, 1]) q(R.ball, [k * .15, 1.46, .23], [.07, .05, .04], '#ff5f98');
          q(F('becf', () => tube([[0, 1.49, .24], [0, 1.47, .36], [0, 1.4, .43], [0, 1.31, .45]], u => .078 * (1 - u * .62), { U: 12, V: 14, col: (u, w) => w > .56 ? '#2a1838' : '#fff0e0' })), [0, 0, 0], 1, '#ffffff');
          for (let i = 0; i < 3; i++) q(R.ball, [0, 1.74, .06 - i * .06], [.05, .13, .07], '#ff5f98', [-.3 - i * .45, 0, 0]);
          q(caps(.01, .22), [.17, 1.83, .02], 1, '#b98a5a', [0, 0, .25]); q(F('parasol', () => surf(16, 3, (u, w) => { const a = u * TAU; return [cos(a) * .16 * w, -.075 * w * w, sin(a) * .16 * w]; }, u => (u * 8) % 2 < 1 ? '#ffd23f' : '#ff8a3d')), [.175, 1.85, .02], 1, '#ffffff', [0, 0, -.25]);
        }), [0, 0, 0], 0, 1);
        const ou = N.mood === 'joie' ? .5 + sin(t * 14) * .15 : N.mood === 'peur' ? .55 : N.run > .5 ? .25 : .08;
        d(F('becfb', () => tube([[0, 0, 0], [0, -.03, .1], [0, -.09, .15]], u => .05 * (1 - u * .6), { U: 9, V: 8 })), [0, 1.43, .25], [ou, 0, 0], 1, '#ffd6bf'); visage(v);
      });
      for (const k of [-1, 1]) bras(k, { p: [.25, 1.04, .02], r: .045, l: .15, c: '#ff8fbb', g: N.pose || N.mood || N.act || N.air ? null : k > 0 ? { rx: -.25 + N.sw * .25, out: .75, el: 1.3 } : { rx: .1 - N.sw * .5, out: .9, el: .5 }, av: B('avf' + (k > 0), q => { q(caps(.045, .1), [0, 0, 0], 1, '#ff8fbb'); for (let i = 0; i < 3; i++) q(R.ball, [0, -.17 + abs(i - 1) * .02, (i - 1) * .05], [.07, .2, .08], i === 1 ? '#ff6fa3' : '#ffb3d1', [(1 - i) * .3, 0, 0]); if (k > 0) { q(F('verre', () => tourne([[0, -.13], [.055, -.13], [.012, -.115], [.012, -.02], [.06, .03], [.068, .12], [.055, .12]], { U: 14 })), [0, -.2, .13], 1, '#eaf6ff', [PI / 2, 0, 0]); q(R.ball, [0, -.2, .19], [.12, .12, .1], '#ff9fae'); } }) });
    }, { r: .8 });
  },
  danse: t => { const q = t % 5; return q < 2.6 ? { tilt: [0, sin(t * 6) * .13], jump: abs(sin(t * 6)) * .14, pose: 'up', ry: sin(t * 3) * .5 } : { ry: sst(2.6, 4.9, q) * TAU * 3, sq: 1.05, pose: 'up' }; },
};

/* ---- raclette qui coule */
fiche.raclette = {
  v: { x: .16, y: .99, z: .17, r: .13, c: '#ffd873', s: '#a8651f', m: [.755, .25], w: .13, cv: 2, n: { lid: -.45, bo: 'sourire', br: .1 } },
  draw(v) {
    const t = N.t, mou = sin(t * 3.1) * .02, fond = N.danse != null ? .5 + .5 * sin(N.danse * 2.4) : N.mood === 'triste' ? .5 : 0;
    for (const k of [-1, 1]) jambe(k, { x: .19, y: .46, r: .05, c: '#e8b04a', h: .1, pied: [[B('apres', q => { q(R.ball, [0, 0, .06], [.22, .2, .33], '#ffffff'); q(F('apr', () => tourne([[.09, .2], [.105, .17], [.1, 0], [.1, -.05]], { U: 16 })), [0, 0, 0], 1, '#ffffff'); }), T.c], [B('fourrure', q => { for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; q(R.ball, [cos(a) * .085, .19, sin(a) * .085], .08, '#fffaf0'); } q(R.rbox(.23, .05, .34, .022), [0, -.075, .055], 1, '#4a3a3a'); })]] });
    buste(.45, () => {
      const demi = (g = 1, dy = 0) => [...Array.from({ length: 25 }, (_, i) => { const a = PI + i / 24 * PI; return [cos(a) * .54 * g, 1.2 + sin(a) * .83 * g + dy]; }), [.5 * g, 1.27 * g + (1 - g) * 1.2 + dy], [0, 1.28 * g + (1 - g) * 1.2 + dy], [-.5 * g, 1.27 * g + (1 - g) * 1.2 + dy]];
      d(B('raclette', q => {
        q(F('meule', () => plaque(demi(), .42, .07)), [0, 0, 0], 1, '#cf8f3f'); q(F('tranche', () => plaque(demi(.9, .015), .47, .03, .012)), [0, 0, 0], 1, '#ffdc6e');
        for (const [x, y, r] of [[-.3, .82, .05], [.33, .8, .06], [.22, .56, .045], [-.17, .53, .055], [.02, .47, .03]]) for (const s of [-1, 1]) q(R.ball, [x * s, y, .242 * s], [r, r * 1.1, .02], '#eebf57');
        blancs(q, v); for (const k of [-1, 1]) q(R.ball, [k * .3, .885, .245], [.12, .08, .04], '#ffab7a');
        q(R.ball, [-.2, 1.42, 0], [.27, .23, .25], '#e2b36a'); q(R.ball, [-.14, 1.5, .08], [.05, .03, .04], '#b98440'); q(caps(.06, .19), [.3, 1.5, .06], 1, '#6fa53a', [0, 0, -1.25]); for (let i = 0; i < 5; i++) q(R.ball, [.225 - i * .035, 1.51 - i * .026, .115 + (i % 2) * .012], .03, '#a5d668'); // patate et cornichon
        q(caps(.01, .3), [-.2, 1.78, 0], 1, '#d9b07a');
      }), [0, 0, 0], 0, 1);
      // nappe fondue : coulures devant et derrière, qui s'allongent doucement
      tour([0, 1.3, 0], [0, 0, 0], () => d(F('coule', () => surf(64, 14, (u, w) => {
        const a = u * TAU, dr = .1 + .3 * (sin(u * TAU * 5 + .6) * .5 + .5) ** 1.6 + .07 * sin(u * TAU * 2 + 1), f = Math.sign(cos(a)) * abs(cos(a)) ** .55, g = Math.sign(sin(a)) * abs(sin(a)) ** .55, top = min(1, w / .45), b = max(0, (w - .45) / .55), yeux = sin(a) > .3 && abs(cos(a)) < .75 ? .42 : 1;
        return [f * (.545 * top + (b > 0 ? .012 * sin(b * PI) : 0)) * (1 - b * .04), 1.345 - top ** 4 * .035 - b * dr * yeux, g * (.3 * top + .025 * sin(min(1, b * 1.15) * PI / 1.15))];
      }, (u, w) => mix('#ffc531', '#ffb01f', w))), [0, 0, 0], 0, 1, '#ffffff'), [1, 1.05 + mou * 3 + fond * .35 + N.lag * .3, 1]);
      d(F('drapeau', () => surf(8, 4, (u, w) => [u * .24, (w - .5) * .15, sin(u * 5) * .025 * u + .001])), [-.195, 1.705, 0], [0, sin(t * 5) * .25 - N.lag, 0], 1, T.c);
      visage(v);
      for (const k of [-1, 1]) bras(k, { p: [.48, .98, .04], r: .046, l: .16, c: '#f2bd4e', g: N.pose || N.mood || N.act || N.air || N.run > .1 ? null : { rx: .05 + sin(t * 1.6 + k) * .1, out: .5 + mou * 3, el: .45 }, av: k > 0 ? avant('racD', .045, .12, '#f2bd4e', .075, '#c23b3b', (q, y) => { q(R.rbox(.05, .03, .2, .012), [0, y, .12], 1, '#a06a3c'); q(R.rbox(.2, .045, .2, .02), [0, y, .3], 1, '#3a3344'); q(R.rbox(.16, .03, .16, .012), [0, y + .018, .3], 1, '#ffc531'); }) : avant('racG', .045, .12, '#f2bd4e', .075, '#c23b3b') });
    }, { r: 1.5, rz: mou });
    for (let i = 0; i < 2; i++) { const q = (t * .55 + i * .5) % 1; d(R.ball, [(i ? .27 : -.33), max(.02, .62 - q * q * .85), .25], 0, q < .84 ? [.05, .075, .05] : [.13, .02, .13], '#ffb01f', { shadow: false }); }
  },
  go: () => ({ sy: 1 + N.run * sin(N.ph * 2) * .06, sx: 1 - N.run * sin(N.ph * 2) * .04 }), // tremblote
  danse: t => { const q = t % 3.4, f = sst(.2, 1, q) * (1 - sst(1.5, 1.72, q)), j = cl((q - 1.65) / .8); return { sq: 1 - f * .6 + (j > 0 && j < 1 ? .12 : 0) - (q > 2.45 ? Math.exp(-(q - 2.45) * 6) * cos((q - 2.45) * 20) * .2 : 0), jump: j < 1 ? sin(j * PI) * .7 : 0, pose: q > 1.5 && q < 2.9 ? 'up' : '', ry: sin(t * 2) * .3, mood: 'joie' }; },
};
const FICHES = fiche;

/* ================================================================ interface */
export function drawHeros(r, id, o) {
  if (!(id in PAR)) id = HEROS[0].id;
  const f = FICHES[id], sq = o.sq || 1, s = o.s || 1, p = o.p || [0, 0, 0], tl = o.tilt || [0, 0];
  R = r; T = TEAM[o.w] || TEAM.a; A = o.a ?? 1; N = etat(id, o);
  const g = f.go?.() || {}, y = p[1] + (o.jump || 0) + (g.y || 0) * s;
  R.push({ p: [p[0], y, p[2]], r: [N.slide ? -1.15 : tl[0] + N.run * .13 + (g.rx || 0), (o.ry || 0) + (g.ry || 0), tl[1] + (g.rz || 0) - cl(N.vr * .02, -.12, .12)], s: [s / Math.sqrt(sq) * (g.sx || 1), s * sq * (g.sy || 1), s / Math.sqrt(sq) * (g.sx || 1)] });
  if (N.slide) { R.push({ p: [0, .1, .1] }); f.draw(f.v); R.pop(); } else f.draw(f.v);
  R.pop();
  if (o.ring !== false && !N.slide && !N.fall) d(R.ring, [p[0], p[1] + .035, p[2]], 0, [1.02 * s * (1 - cl(N.o.jump || 0) * .3), .5 * s, 1.02 * s * (1 - cl(N.o.jump || 0) * .3)], T.c, { glow: .35, shadow: false });
}
/** Fabrique d'avance toutes les formes d'un personnage (50 à 150 ms sur PC) : à appeler pendant un chargement, un personnage à la fois. */
export function prepareHeros(r, id) {
  const faux = { ...r, push() {}, pop() {}, draw(g) { g.src ||= g.make(); } };
  for (const o of [{}, { run: 1 }, { mood: 'joie' }, { mood: 'triste' }, { mood: 'peur' }, { mood: 'fier' }, { pose: 'slide' }]) drawHeros(faux, id, { w: 'a', t: 1, ...o });
  poseVictoire(faux, id, { w: 'a', t: 1, p: [0, 0, 0] });
}
export function poseVictoire(r, id, o) {
  if (!(id in PAR)) id = HEROS[0].id;
  const t = o.t || 0, x = FICHES[id].danse(t);
  drawHeros(r, id, { ...o, run: 0, mood: 'joie', vy: 0, turn: 0, ...x, danse: t, ry: (o.ry || 0) + (x.ry || 0), jump: (o.jump || 0) + (x.jump || 0), sq: (o.sq || 1) * (x.sq || 1), p: x.dx ? [o.p[0] + cos(o.ry || 0) * x.dx * (o.s || 1), o.p[1], o.p[2] - sin(o.ry || 0) * x.dx * (o.s || 1)] : o.p });
}
