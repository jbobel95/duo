// party-ile.js — l'île de Duo Party : la carte (cases, embranchements) et tout le décor. Aucune règle ici.
//
//   import { ILES } from './party-ile.js';  const ile = ILES[0];
//   ile.nodes [{ id, p:[x,y,z], next:[id…], k }]   id = rang dans le tableau · k : 'bleu','rouge','event','chance','objet','baron','duel','depart','pass'
//   ile.spots { depart, shop, voleur, banque, etoiles: [id…] }     ile.event { id: 'volcan' | 'pont' | 'vague' | 'tornade' }
//   à chaque image, entre R.begin() et R.end() : ile.draw(R, { t, dt, cam, star, near, soir })
//        (règle R.env toute seule : lumière, brume, zone d'ombre) · star : case de l'étoile (halo au sol) · near : case ou [cases] à faire palpiter · soir 0..1 : coucher de soleil (derniers tours)
//   ile.view(id) → { pos, look, fov, near }   ile.vue(u) → vue d'ensemble qui tourne (u = 1 : un tour complet)
//   await ile.charger(R)  facultatif, pendant un écran d'attente : prépare le décor par étapes (sinon fait au premier dessin)
//   ile.cote(id) → { p, ry } place libre au bord de la case (étoile, marchand, raton…) · ile.pas(a, b, u) → [x,y,z] sur le chemin entre deux cases voisines
//   ile.slots(id, n) → n positions [x,y,z] (1 à 4 personnages) écartées sur la case, celles de devant puis celles de derrière
//   ile.playEvent(R, nom, u, info) avec info = { p: position de la personne, to: où elle va (facultatif) }
import { mix, rgb } from './gl3d.js';
import { allege, reduit, ECHELLE } from './party-cases.js';

const TAU = Math.PI * 2, cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t;
const sst = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };

/* ================================================================ la carte */
/** Courbe lisse passant par les points [[x,z]…]. */
function courbe(pts, ferme, n = 24) {
  const o = [], L = pts.length, at = i => ferme ? pts[(i + L) % L] : pts[cl(i, 0, L - 1)];
  for (let i = 0; i < (ferme ? L : L - 1); i++) for (let k = 0; k < n; k++) {
    const t = k / n, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    o.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
  }
  if (!ferme) o.push(pts[L - 1]);
  return o;
}
/** n intervalles égaux le long d'une courbe → n points (fermée) ou n + 1. */
function egal(c, n, ferme) {
  const q = ferme ? [...c, c[0]] : c, d = [0];
  for (let i = 1; i < q.length; i++) d.push(d[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]));
  const o = [];
  for (let k = 0, i = 1; k < (ferme ? n : n + 1); k++) {
    const s = d[d.length - 1] * k / n; while (i < d.length - 1 && d[i] < s) i++;
    const t = (s - d[i - 1]) / (d[i] - d[i - 1] || 1); o.push([lerp(q[i - 1][0], q[i][0], t), lerp(q[i - 1][1], q[i][1], t)]);
  }
  return o;
}
const S = .6, M = 1.6, H = 3.4, T = 5; // plage, prairie, plateau, pied du volcan
const nodes = [], event = {}, ANC = [], EST = [], OUEST = [], FOIRE = [], TEMPLE = [], LAC = []; // ANC : rang des 40 cases d'origine ; puis les cases de chaque région
{
  const tour = egal(courbe([[0, 11.2], [3.8, 11.3], [7, 9.8], [9.2, 7], [9.4, 3.8], [8.6, .6], [9.3, -2.6], [7.6, -5.6], [3.8, -6.4], [0, -5.6], [-3.8, -6.4], [-7.4, -5.8], [-9.6, -3], [-9.2, .4], [-8.6, 3.6], [-9.4, 6.6], [-7.4, 9.4], [-3.8, 11]], true), 28, true);
  const ht = [S, S, S, S, S, 1.1, M, M, 2.5, H, H, H, 4.2, T, T, T, 4.2, H, H, H, 2.5, M, M, 1.1, S, S, S, S];
  const kt = ['depart', 'bleu', 'bleu', 'pass', 'bleu', 'objet', 'rouge', 'bleu', 'bleu', 'bleu', 'event:tornade', 'rouge', 'bleu', 'chance', 'event:volcan', 'bleu', 'baron', 'bleu', 'pass', 'bleu', 'objet', 'duel', 'bleu', 'bleu', 'event:vague', 'rouge', 'pass', 'bleu'];
  const add = (p, y, k, next) => { const [a, e] = k.split(':'), id = nodes.length; nodes.push({ id, p: [+p[0].toFixed(3), y, +p[1].toFixed(3)], next, k: a }); if (e) event[id] = e; return id; };
  // une excursion : la courbe quitte la case a du tour d'origine et revient sur la suivante
  const virage = (a, pts, n) => egal(courbe([tour[a], ...pts, tour[a + 1]], false), n + 1, false).slice(1, -1);
  const est = virage(4, [[10.7, 9.4], [13.4, 10.1], [17.4, 10.4], [21.5, 10.4], [25.6, 9.7], [28.9, 7.9], [30.4, 5], [30.3, 1.6], [30.6, -2], [30.6, -5.6], [29.3, -9], [26.3, -10.9], [22.8, -10.9], [19.9, -9], [18.8, -5.6], [18.9, -2], [18.6, 1.4], [16.9, 4.1], [14.2, 5.5], [11.5, 6.2]], 29);
  const ouest = virage(21, [[-11.3, .8], [-13.8, 0], [-16, -1.5], [-17.2, -3.9], [-17.9, -6.5], [-19.8, -8.2], [-22.2, -7.8], [-23.7, -5.9], [-23.8, -3.5], [-22.4, -1.4], [-20, 0], [-17.4, 1.2], [-14.5, 2.6], [-11.6, 3.8]], 15);
  const yE = [S, S, S, S, S, S, S, S, S, S, 1.1, M, 2.5, H, H, H, 4.2, T, T, 4.2, H, H, H, 2.5, M, M, M, M, M], yO = [M, M, M, M, 2.5, H, H, 2.5, M, M, M, M, M, M, M];
  const kE = ['bleu', 'event:vague', 'bleu', 'pass', 'bleu', 'bleu', 'rouge', 'duel', 'bleu', 'event:vague', 'bleu', 'pass', 'bleu', 'bleu', 'bleu', 'objet', 'bleu', 'event:tornade', 'bleu', 'chance', 'baron', 'bleu', 'bleu', 'rouge', 'pass', 'bleu', 'bleu', 'event:pont', 'duel'];
  const kO = ['bleu', 'event:pont', 'bleu', 'bleu', 'bleu', 'objet', 'bleu', 'rouge', 'pass', 'bleu', 'chance', 'bleu', 'bleu', 'bleu', 'bleu'];
  tour.forEach((p, i) => { ANC[i] = add(p, ht[i], kt[i], []); if (i === 4) est.forEach((q, k) => EST.push(add(q, yE[k], kE[k], []))); if (i === 21) ouest.forEach((q, k) => OUEST.push(add(q, yO[k], kO[k], []))); });
  const N = nodes.length; nodes.forEach((n, i) => n.next.push((i + 1) % N));
  const branche = (a, b, pts, y, k) => { // de la case a à la case b
    const xz = i => [nodes[i].p[0], nodes[i].p[2]], q = egal(courbe([xz(a), ...pts, xz(b)], false), k.length + 1, false).slice(1, -1), d = nodes.length;
    nodes[a].next.push(d); return q.map((p, i) => add(p, y[i], k[i], [i < q.length - 1 ? d + i + 1 : b]));
  };
  branche(ANC[7], ANC[21], [[6.2, 2.9], [3, 2.5], [-.4, 1.5], [-4, 1.5], [-6.6, 2.4]], [M, M, M, M, M, M, M], ['bleu', 'objet', 'bleu', 'chance', 'event:pont', 'bleu', 'rouge']).forEach((d, i) => ANC[28 + i] = d);
  branche(ANC[23], ANC[26], [[-11.4, 7.1], [-11.8, 9.3], [-10.1, 11.2], [-7.5, 11.9]], [S, S, S, S], ['event:vague', 'bleu', 'duel', 'bleu']).forEach((d, i) => ANC[36 + i] = d);
  FOIRE.push(...branche(EST[5], EST[11], [[20.9, 8], [20.6, 5.6], [22.9, 4.2], [25.2, 5.2], [27.2, 3.7], [28.5, 2]], [1.1, M, M, M, M, M], ['objet', 'chance', 'bleu', 'objet', 'duel', 'chance']));
  TEMPLE.push(...branche(EST[13], EST[22], [[28.3, -5.1], [24.7, -5.9], [21.2, -5.3]], [H, H, H, H], ['rouge', 'event:tornade', 'rouge', 'event:volcan']));
  LAC.push(...branche(OUEST[3], OUEST[8], [[-20.5, -4.1]], [M, M], ['event:tornade', 'rouge']));
}
const spots = { depart: 0, shop: [3, EST[11], OUEST[8]], voleur: [EST[24], ANC[18]], banque: [EST[3], ANC[26]], etoiles: [1, 4, EST[4], EST[8], EST[14], EST[18], EST[26], ANC[9], ANC[15], ANC[19], OUEST[2], OUEST[6], OUEST[11], ANC[30], ANC[33], ANC[39], FOIRE[2], OUEST[14]] };
/** Carte d'origine : 95 points. La carte jouée (`court`) n'en garde que 55 comme cases. */
export const fin = { id: 'volcan', name: 'Île Boum-Boum', nodes, spots, event };
export const court = allege(fin, `0:depart 1:bleu* 3:pass 4:bleu* 6:event.vague 8:pass 10:bleu* 12:duel 14:bleu* 16:pass 18:bleu 20:bleu* 22:event.tornade 24:chance 25:baron 27:bleu* 29:pass 31:bleu* 32:event.pont 34:objet 36:bleu
  38:bleu* 40:rouge 42:chance 43:event.volcan 45:rouge 47:pass 48:bleu* 50:duel 52:event.pont 54:bleu 55:bleu* 57:bleu* 59:pass 61:chance 63:rouge 65:bleu* 67:bleu 68:event.vague 70:pass 71:bleu*
  73:objet 75:bleu* 77:event.pont 78:rouge 80:bleu* 82:rouge 83:objet 85:bleu* 86:objet 88:chance 90:rouge 92:event.volcan 93:event.tornade 94:bleu`);
const CASES = court.nodes.filter(n => !n.hors), porte = id => !court.nodes[id].hors, genre = id => court.nodes[id].k;
const SERVICES = [...spots.shop, ...spots.voleur, ...spots.banque], service = id => ['shop', 'voleur', 'banque'].find(k => spots[k].includes(id));
const CAS = { bleu: '#3f8cff', rouge: '#ff5a5f', event: '#3fbf6b', chance: '#ffb52e', objet: '#ff8ac2', baron: '#5b3f8c', duel: '#ff7a33', depart: '#ffffff', pass: '#f3e3c3' };

const rayon = id => !porte(id) ? .3 : genre(id) === 'depart' ? 1.7 : 1.06;
let camD = null; const vueCam = R => camD || R.cam; // caméra à l'échelle du décor, donnée par party-cases.js
/* ================================================================ vues conseillées */
function view(id) {
  const p = nodes[id].p, y = cl(p[0], -12.5, 12.5) * -.035 * (1 - sst(12.5, 20, Math.abs(p[0]))); // de face sur les îles voisines
  return { pos: [p[0] + Math.sin(-y) * 12.5, p[1] + 9, p[2] + Math.cos(y) * 12.5], look: [p[0], p[1] + 1.2, p[2] - .6], fov: 46, near: .8 };
}
function vue(u) { const a = (u + .2) * TAU, c = Math.cos(a), d = Math.sin(a); return { pos: [3 + d * 70, 46, -4 + c * 66], look: [3 + d * 9, 1.5, -3 + c * 3], fov: 52, near: 4, far: 420 }; }

/* ================================================================ atelier : formes regroupées par couleur */
const V0 = [0, 0, 0], nrm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const hasard = g => () => { g = g + 0x6D2B79F5 | 0; let t = Math.imul(g ^ g >>> 15, 1 | g); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/** Repère : rotation Y·X·Z puis échelle, comme dans gl3d. */
function rep(p = V0, r = 0, s = 1) {
  const [rx, ry, rz] = typeof r === 'number' ? [0, r, 0] : r, z = typeof s === 'number' ? [s, s, s] : s;
  const a = Math.cos(ry), b = Math.sin(ry), c = Math.cos(rx), d = Math.sin(rx), e = Math.cos(rz), f = Math.sin(rz);
  return { m: [a * e + b * d * f, c * f, -b * e + a * d * f, -a * f + b * d * e, c * e, b * f + a * d * e, b * c, -d, a * c], p, s: z };
}
const tour3 = (m, v) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
const vide = () => ({ pos: [], nor: [], uv: [], idx: [] });
const pt = (g, p, n, u = 0, v = 0) => { if (g.t) { const k = g.f ? g.f(p) : 1; g.col.push(g.t[0] * k, g.t[1] * k, g.t[2] * k); } g.pos.push(p[0], p[1], p[2]); g.nor.push(n[0], n[1], n[2]); g.uv.push(u, v); return g.pos.length / 3 - 1; };
/** Facette plate (3 ou 4 points), orientée du côté de `vers`. */
function facette(g, q, vers) {
  const [a, b, c] = q, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  let n = nrm([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
  if (vers && n[0] * vers[0] + n[1] * vers[1] + n[2] * vers[2] < 0) n = [-n[0], -n[1], -n[2]];
  const i = pt(g, a, n); pt(g, b, n); pt(g, c, n); g.idx.push(i, i + 1, i + 2); if (q[3]) { pt(g, q[3], n); g.idx.push(i, i + 2, i + 3); }
}
const memo = new Map(), une = (k, f) => { let g = memo.get(k); if (!g) memo.set(k, g = f()); return g; };
/** Forme de tour de potier : profil [[rayon, y]…] de haut en bas ; `dur` = arêtes vives. */
const potier = (prof, n = 16, dur = false) => une('p' + prof + n + dur, () => {
  const g = vide(), L = prof.length, nn = (i, j) => { const [a, b] = [prof[i], prof[j]]; return [-(b[1] - a[1]), b[0] - a[0]]; };
  const rang = (i, m) => { const l = Math.hypot(...m) || 1, k = g.pos.length / 3; for (let u = 0; u <= n; u++) { const f = u / n * TAU, c = Math.cos(f), s = Math.sin(f); pt(g, [prof[i][0] * c, prof[i][1], prof[i][0] * s], [m[0] / l * c, m[1] / l, m[0] / l * s]); } return k; };
  const lie = (a, b) => { for (let u = 0; u < n; u++) g.idx.push(a + u, a + u + 1, b + u + 1, a + u, b + u + 1, b + u); };
  if (dur) for (let i = 0; i < L - 1; i++) { const m = nn(i, i + 1); lie(rang(i, m), rang(i + 1, m)); }
  else { let av; for (let i = 0; i < L; i++) { const a = i ? nn(i - 1, i) : [0, 0], b = i < L - 1 ? nn(i, i + 1) : [0, 0], la = Math.hypot(...a) || 1, lb = Math.hypot(...b) || 1, k = rang(i, [a[0] / la + b[0] / lb, a[1] / la + b[1] / lb]); if (i) lie(av, k); av = k; } }
  return g;
});
const boule = (n = 10) => une('b' + n, () => { const m = Math.max(5, n * .7 | 0); return potier(Array.from({ length: m + 1 }, (_, i) => [Math.sin(i / m * Math.PI) * .5, Math.cos(i / m * Math.PI) * .5]), n); });
const tube = (a = .5, b = .5, n = 10) => potier([[0, .5], [a, .5], [b, -.5], [0, -.5]], n, true);
const cone = (n = 10) => tube(0, .5, n);
/** Boîte aux bords adoucis (24 sommets : les normales font l'arrondi). */
const boite = (w = 1, h = 1, d = 1, r = .06) => une(`x${w},${h},${d},${r}`, () => {
  const g = vide(), D = [w / 2, h / 2, d / 2], id = {}; r = Math.min(r, ...D);
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) for (let a = 0; a < 3; a++) { const s = [x, y, z], n = [0, 0, 0]; n[a] = s[a]; id[[x, y, z, a]] = pt(g, s.map((k, i) => k * (D[i] - (i === a ? 0 : r))), n); }
  const q = (a, b, c, e) => g.idx.push(a, b, c, a, c, e);
  for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, c = (a + 2) % 3, at = (i, j, k, ax) => { const s = []; s[a] = i; s[b] = j; s[c] = k; return id[[...s, ax]]; };
    for (const s of [-1, 1]) { q(at(s, -1, -1, a), at(s, 1, -1, a), at(s, 1, 1, a), at(s, -1, 1, a)); for (const u of [-1, 1]) q(at(-1, s, u, b), at(1, s, u, b), at(1, s, u, c), at(-1, s, u, c)); } }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) g.idx.push(id[[x, y, z, 0]], id[[x, y, z, 1]], id[[x, y, z, 2]]);
  return g;
});
/** Rocher : boule taillée à facettes. */
const roche = k => une('r' + k, () => { const h = hasard(k * 77 + 5), b = boule(7), g = vide(), mv = new Map(), P = i => { const p = b.pos.slice(i * 3, i * 3 + 3), c = p.map(x => Math.round(x * 50)).join(); if (!mv.has(c)) mv.set(c, .8 + h() * .4); return p.map(x => x * mv.get(c)); };
  for (let i = 0; i < b.idx.length; i += 3) { const q = [0, 1, 2].map(j => P(b.idx[i + j])); if (Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1], q[0][2] - q[1][2]) > .001 && Math.hypot(q[1][0] - q[2][0], q[1][1] - q[2][1], q[1][2] - q[2][2]) > .001 && Math.hypot(q[0][0] - q[2][0], q[0][1] - q[2][1], q[0][2] - q[2][2]) > .001) facette(g, q, q[0]); }
  return g; });
/** Volume à partir d'un contour [[x,y]…] convexe, épaisseur d selon z. */
const plaque = (pts, d) => une('q' + pts + d, () => { const g = vide(), c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; for (const s of [1, -1]) facette(g, [[...c, s * d / 2], [...p, s * d / 2], [...q, s * d / 2]], [0, 0, s]); facette(g, [[...p, d / 2], [...q, d / 2], [...q, -d / 2], [...p, -d / 2]], [(p[0] + q[0]) / 2 - c[0], (p[1] + q[1]) / 2 - c[1], 0]); });
  return g; });

/** Un chantier : on y pose des formes ; une seule grande forme multicolore par secteur en sort. */
function chantier(nom, secteur = 0) {
  const sacs = new Map(), pile = []; let n = 0;
  const X = {
    push(p, r, s) { pile.push(rep(p, r, s)); }, pop() { pile.pop(); },
    /** Où écrire des points de couleur c (f : éclairage peint selon la position). */
    sac(c, x = 0, z = 0, o = '', f = null) { const k = o + (secteur ? `|${Math.floor(x / secteur)},${Math.floor(z / secteur)}` : ''); let g = sacs.get(k); if (!g || g.pos.length > 140000) { if (g) sacs.set(k + '#' + n++, g); g = { ...vide(), col: [], mat: o }; sacs.set(k, g); } return { ...g, t: rgb(c), f }; },
    pose(c, f, p, r, s, o = '') {
      let A = [1, 0, 0, 0, 1, 0, 0, 0, 1], N = A, O = V0; // positions, normales, origine
      for (const t of [...pile, rep(p, r, s)]) { const q = tour3(A, t.p), m = t.m, e = t.s, mu = (B, k) => { const c = []; for (let i = 0; i < 9; i += 3) for (let l = 0; l < 3; l++) c.push((B[l] * m[i] + B[3 + l] * m[i + 1] + B[6 + l] * m[i + 2]) * k[i / 3]); return c; }; O = [O[0] + q[0], O[1] + q[1], O[2] + q[2]]; A = mu(A, e); N = mu(N, [1 / e[0], 1 / e[1], 1 / e[2]]); }
      const F = f.pos, M2 = f.nor, L = F.length, ys = new Array(L / 3); let a = 1e9, b = -1e9;
      for (let i = 0; i < L; i += 3) { const y = ys[i / 3] = A[1] * F[i] + A[4] * F[i + 1] + A[7] * F[i + 2] + O[1]; if (y < a) a = y; if (y > b) b = y; }
      const g = X.sac(c, A[0] * F[0] + A[3] * F[1] + A[6] * F[2] + O[0], A[2] * F[0] + A[5] * F[1] + A[8] * F[2] + O[2], o), k = g.pos.length / 3, h = b - a > .12 ? .24 / (b - a) : 0, T = g.t;
      for (let i = 0; i < L; i += 3) {
        const x = F[i], y = F[i + 1], z = F[i + 2], u = M2[i], v = M2[i + 1], w = M2[i + 2], Y = ys[i / 3], n0 = N[0] * u + N[3] * v + N[6] * w, n1 = N[1] * u + N[4] * v + N[7] * w, n2 = N[2] * u + N[5] * v + N[8] * w, l = Math.sqrt(n0 * n0 + n1 * n1 + n2 * n2) || 1, q = h ? .82 + h * (Y - a) : 1; // plus clair vers le haut
        g.pos.push(A[0] * x + A[3] * y + A[6] * z + O[0], Y, A[2] * x + A[5] * y + A[8] * z + O[2]); g.nor.push(n0 / l, n1 / l, n2 / l); g.uv.push(0, 0); g.col.push(T[0] * q, T[1] * q, T[2] * q);
      }
      for (const i of f.idx) g.idx.push(k + i);
    },
    /** Ramène un point du repère courant dans le monde. */
    lieu(p, f) { let v = p, ry = 0; for (const t of [...pile].reverse()) { v = tour3(t.m, [v[0] * t.s[0], v[1] * t.s[1], v[2] * t.s[2]]); v = [v[0] + t.p[0], v[1] + t.p[1], v[2] + t.p[2]]; ry += Math.atan2(t.m[6], t.m[8]); } f(v, ry); },
    finir() { // → [{ key, src, c, o, r }]
      return [...new Set(sacs.values())].filter(g => g.idx.length).map((g, i) => { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; g.pos.forEach((v, j) => { a[j % 3] = Math.min(a[j % 3], v); b[j % 3] = Math.max(b[j % 3], v); }); return { key: `${nom}:${i}`, src: g, mat: g.mat, o: a.map((v, j) => (v + b[j]) / 2), r: Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2 }; });
    },
  };
  return X;
}

/* ---------------------------------------------------------------- contours (vus du ciel) */
const aire = c => c.reduce((s, p, i) => { const q = c[(i + 1) % c.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
function contour(pts, pas = .36) { let c = courbe(pts, true, 10); if (aire(c) < 0) c.reverse(); let L = 0; c.forEach((p, i) => { const q = c[(i + 1) % c.length]; L += Math.hypot(q[0] - p[0], q[1] - p[1]); }); return egal(c, Math.round(L / pas), true); }
const dehors = c => c.map((p, i) => { const a = c[(i + c.length - 1) % c.length], b = c[(i + 1) % c.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
const rentre = (c, d) => { const n = dehors(c); return c.map((p, i) => [p[0] - n[i][0] * d, p[1] - n[i][1] * d]); };
const lignes = new Map(); // arêtes de chaque contour rangées par tranche de z
const dans = (c, x, z) => {
  let m = lignes.get(c); if (!m) { lignes.set(c, m = new Map()); c.forEach((a, i) => { const b = c[(i + 1) % c.length]; for (let k = Math.floor(Math.min(a[1], b[1])); k <= Math.floor(Math.max(a[1], b[1])); k++) { if (!m.has(k)) m.set(k, []); m.get(k).push([a, b]); } }); }
  let o = false; for (const [a, b] of m.get(Math.floor(z)) || []) if (a[1] > z !== b[1] > z && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) o = !o; return o;
};
function trianguler(c) {
  const id = c.map((_, i) => i), o = [], cr = (a, b, d) => (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]); let k = 0, tours = 0;
  while (id.length > 3 && tours < id.length * 2) {
    const n = id.length; k %= n; const ia = id[(k + n - 1) % n], ib = id[k], ic = id[(k + 1) % n], a = c[ia], b = c[ib], d = c[ic];
    if (cr(a, b, d) > 0 && !id.some(j => { if (j === ia || j === ib || j === ic) return false; const p = c[j]; return cr(a, b, p) >= 0 && cr(b, d, p) >= 0 && cr(d, a, p) >= 0; })) { o.push(ia, ib, ic); id.splice(k, 1); k += 1; tours = 0; }
    else { k++; tours++; }
  }
  o.push(...id.slice(0, 3)); return o;
}
/** Bande le long d'un contour : profil [[retrait, y]…] du dedans vers le dehors ; retrait et y peuvent être des fonctions de i. */
function bande(g, c, prof) {
  const n = dehors(c), L = c.length, v = (x, i) => typeof x === 'function' ? x(i) : x, k0 = g.pos.length / 3, R = prof.length;
  for (let j = 0; j < R; j++) for (let i = 0; i <= L; i++) {
    const q = i % L, a = prof[Math.max(0, j - 1)], b = prof[Math.min(R - 1, j + 1)], dx = -(v(b[0], q) - v(a[0], q)), dy = v(b[1], q) - v(a[1], q), d = v(prof[j][0], q), l = Math.hypot(dx, dy) || 1;
    pt(g, [c[q][0] - n[q][0] * d, v(prof[j][1], q), c[q][1] - n[q][1] * d], [n[q][0] * -dy / l, dx / l, n[q][1] * -dy / l]);
  }
  for (let j = 0; j < R - 1; j++) for (let i = 0; i < L; i++) { const a = k0 + j * (L + 1) + i, b = a + L + 1; g.idx.push(a, a + 1, b + 1, a, b + 1, b); }
}
function dessus(g, c, y, uv) { const k = g.pos.length / 3; for (const p of c) pt(g, [p[0], y, p[1]], [0, 1, 0], ...(uv ? uv(p) : [])); for (const i of trianguler(c)) g.idx.push(k + i); }

/* ================================================================ relief */
const PAL = { sable: '#eccf96', mouille: '#cfae78', pre: '#83c65a', lisiere: '#9bd86c', bois: '#4fa65e', boisL: '#6abf6c', cendre: '#8d7280', cendreL: '#a78a92',
  terre: ['#c98f5e', '#b87d50', '#d9a472'], roc: ['#a97763', '#946556', '#bd8b73'], basalte: ['#6b5068', '#5a4259', '#7d6078'], pierre: '#e6d8bf', pierre2: '#cdbb9f', planche: '#c98d55', planche2: '#b27845', poteau: '#8a5a37',
  tronc: '#93613f', blanc: '#fff7ea', lave: '#ff6a1f', braise: '#ffd25a', or: '#ffc83d' };
const NIV = { S: S - .1, M: M - .1, H: H - .1, T: T - .1 };
let C = null; // contours, calculés au premier dessin
function contours() {
  return C ||= {
    S: contour([[.2, 13.8], [4, 14], [8, 12.7], [11.7, 10.4], [12.9, 6.4], [11.8, 2], [12, -2], [11.5, -6], [9.2, -9.6], [8, -13], [6, -16.6], [2, -18.9], [-3, -18.6], [-7, -15.9], [-9.4, -10.8], [-11.7, -7.4], [-12.3, -3], [-12.6, .6], [-12.5, 4], [-10.9, 6], [-10.2, 8.6], [-8.4, 10.6], [-6.2, 12.4], [-4.3, 12.9], [-3.8, 11.2], [-3.9, 8.6], [-3.9, 5.5], [-4.1, 2.5], [-4.7, -.6], [-4, -3.1], [-2.1, -3.9], [-.2, -3.1], [.5, -.8], [-.2, 1.8], [-.4, 4.6], [-.7, 7.6], [-1, 10], [-1.1, 12.2]]),
    M: contour([[.6, 6.4], [3, 7.1], [5.4, 6.2], [7.4, 4.9], [10.2, 5.1], [11.3, 3], [11, 0], [11.3, -3], [10.8, -6.6], [8.4, -9.8], [7.4, -13], [5.6, -16.4], [1.6, -18.1], [-3, -17.8], [-6.4, -15], [-8.6, -10.4], [-10.9, -7], [-11.6, -3], [-12, .4], [-11.9, 3.9], [-10.4, 4.9], [-7.6, 5.2], [-6.2, 6.6], [-4.9, 6.3], [-4.6, 4.2], [-4.8, 1.8], [-5.4, -.8], [-4.4, -3.5], [-2, -4.35], [.3, -3.5], [1.2, -.8], [.5, 1.8], [.3, 4.2]]),
    H: contour([[10.9, -1.7], [8.6, -1.45], [6.8, -2.5], [4.6, -3.1], [2.4, -3.2], [.6, -4], [-2, -4.6], [-4.7, -4], [-6.4, -2.7], [-8.4, -1.45], [-10.9, -1.7], [-11.3, -4], [-10.5, -6.9], [-8.2, -10.2], [-6, -14.6], [-2.8, -17.3], [1.5, -17.6], [5.2, -16], [7, -12.8], [8.1, -9.5], [10.4, -6.4], [11.1, -3.8]]),
    T: contour([[3.35, -6], [3.1, -4.9], [1.6, -4.35], [-.2, -4.35], [-2, -4.75], [-3.3, -5.2], [-3.6, -6.4], [-3.9, -7.7], [-5.3, -9], [-6.2, -11.4], [-5, -14.4], [-2.5, -16.4], [1.5, -16.7], [4.6, -15.2], [6.1, -12], [5.2, -9], [3.7, -7.6]]),
    I: contour([[-18, 9.7], [-16.9, 10.6], [-16.6, 12.2], [-17.4, 13.2], [-19, 13.2], [-19.9, 11.8], [-19.4, 10.2]]),
    // l'est : port, foire, jungle
    Se: contour([[16, 11.6], [18, 12.3], [23, 12.3], [27.6, 11.7], [32, 10.8], [35.2, 8.4], [36.4, 4], [36.4, -2], [35.4, -8], [33.6, -13], [30, -18], [24.5, -19.8], [19, -18.2], [15.8, -13.5], [15.1, -8], [15.2, -2], [14.6, 3], [14.8, 6.8], [15.6, 9.2]]),
    Me: contour([[19.4, 6.5], [22.4, 6.9], [26, 6.9], [28.5, 5.7], [28.95, 3.7], [29.4, 2.4], [31.2, 2.3], [33.4, 2.8], [35.1, 2], [35.6, -2], [34.6, -8], [32.8, -12.6], [29.4, -17], [24.5, -18.9], [19.6, -17.4], [16.5, -13], [15.9, -8], [16, -2], [15.3, 3], [15.4, 5.9], [17.4, 6.2]]),
    He: contour([[29.3, -2.8], [30.7, -2.45], [32.5, -2.7], [34.5, -4.4], [33.9, -8.5], [32.1, -12.6], [28.9, -16.4], [24.5, -18.1], [20, -16.7], [17.2, -12.7], [16.7, -8], [17, -4.4], [17.6, -3], [18.9, -2.8], [20.2, -3.3], [22, -4.2], [25, -4.55], [27.6, -3.8]]),
    Te: contour([[25.9, -9.8], [23.7, -9.95], [22.6, -11.1], [20.4, -12.1], [19.8, -14], [21, -16.2], [24.5, -17.3], [28.2, -16.1], [30, -13.6], [29.2, -11.6], [27.1, -11]]),
    // l'ouest : la neige
    So: contour([[-14.4, -1.4], [-14.1, 2.6], [-16.4, 4.1], [-19.6, 3.3], [-22.8, 2.2], [-26, .8], [-28.4, -1.4], [-29.4, -5], [-29, -9], [-27.2, -13.4], [-23.6, -17], [-19.4, -17.4], [-16, -14.6], [-14.4, -10], [-14.4, -5]]),
    Mo: contour([[-14.9, -1.2], [-14.8, 1.7], [-16.4, 3.3], [-19.4, 2.5], [-22.5, 1.3], [-25.4, .1], [-27.7, -1.9], [-28.6, -5], [-28.2, -8.8], [-26.5, -12.8], [-23.2, -16.2], [-19.6, -16.6], [-16.7, -14], [-15.1, -10], [-15.1, -5]]),
    Ho: contour([[-20.5, -6.95], [-18.7, -7.1], [-16.6, -7.7], [-16, -10], [-17.3, -13.4], [-19.8, -15.8], [-22.9, -15.4], [-25.6, -12.4], [-26.8, -9.6], [-25.8, -8.2], [-23.6, -7.7], [-22.1, -7.0]]),
  };
}
const NOMS = ['Te', 'T', 'He', 'Ho', 'H', 'Me', 'Mo', 'M', 'Se', 'So', 'S', 'I']; // de haut en bas : la première lettre donne l'étage
const sol = (x, z) => { const c = contours(); for (const k of NOMS) if ((x > 13.5 ? k[1] === 'e' : x < -13.5 ? k[1] === 'o' || k === 'I' : !k[1]) && dans(c[k], x, z)) return k === 'I' ? NIV.S : NIV[k[0]]; return 0; };
/** Les trois îles : z = suffixe des contours, centre, largeur peinte et finesse de la peinture. */
const ZONES = [
  { z: '', cx: -1, cz: -2, L: 40, px: 1536, sable: ['#eccf96', '#cfae78'], etages: [['M', '#83c65a', '#9bd86c', ['#c98f5e', '#b87d50', '#d9a472']], ['H', '#4fa65e', '#6abf6c', ['#a97763', '#946556', '#bd8b73']], ['T', '#8d7280', '#a78a92', ['#6b5068', '#5a4259', '#7d6078']]], voiles: { S: ['#fff3c4', '#b07a3c'], M: ['#e4ff8a', '#1d6b3a'], H: ['#b8f58e', '#0c4a3a'], T: ['#ffd9b8', '#2c1230'] } },
  { z: 'e', cx: 25.6, cz: -3.8, L: 34, px: 1280, sable: ['#e9c58c', '#c79f6c'], etages: [['M', '#a5cf62', '#bde37a', ['#d08a62', '#bd7650', '#dfa178']], ['H', '#3d9a58', '#56b765', ['#8c7a5c', '#786a50', '#a08d6b']], ['T', '#5e9a5a', '#77b56c', ['#7d8a76', '#6b7867', '#92a088']]], voiles: { S: ['#fff0c0', '#a06a36'], M: ['#fff59a', '#4a8a30'], H: ['#a8f07a', '#063f33'], T: ['#d0f0a0', '#17402c'] } },
  { z: 'o', cx: -21.8, cz: -6.6, L: 24, px: 1024, sable: ['#c9d3dc', '#a3b4c4'], etages: [['M', '#dce8f3', '#eef5fb', ['#8ea4c0', '#7d93b1', '#a2b7cf']], ['H', '#e2ecf6', '#f2f7fc', ['#8799ba', '#7688aa', '#9caeca']]], voiles: { S: ['#ffffff', '#5a7898'], M: ['#ffffff', '#4a78b0'], H: ['#ffffff', '#4668a0'] } },
];
let damier = null; // points des bords rangés par carreau de 1,5
/** Distance au bord de terrasse le plus proche (exacte sous 1,5 ; 9 au-delà). */
const auBord = (x, z) => { const K = (a, b) => Math.floor(a / 1.5) * 1000 + Math.floor(b / 1.5); if (!damier) { damier = new Map(); for (const c of Object.values(contours())) for (const p of c) { const k = K(p[0], p[1]); if (!damier.has(k)) damier.set(k, []); damier.get(k).push(p); } } let m = 9; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const p of damier.get(K(x + i * 1.5, z + j * 1.5)) || []) m = Math.min(m, Math.hypot(p[0] - x, p[1] - z)); return m; };
const segs = nodes.flatMap(n => n.next.map(q => [n.p, nodes[q].p, n.id, q]));
const auChemin = (x, z, sauf) => { let m = 99; for (const [a, b, i, j] of segs) { if (i === sauf || j === sauf) continue; const dx = b[0] - a[0], dz = b[2] - a[2], t = cl(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz)); m = Math.min(m, Math.hypot(a[0] + dx * t - x, a[2] + dz * t - z)); } return m; };
const pas = (a, b, u) => { const p = nodes[a].p, q = nodes[b].p; return [lerp(p[0], q[0], u), lerp(p[1], q[1], sst(.3, .7, u)), lerp(p[2], q[2], u)]; };

/** Place libre à côté d'une case : la plus dégagée, plutôt derrière ou sur le côté que devant. */
const cotes = new Map(), ACCUEIL = { 3: [-1.8, -1.15], [ANC[18]]: [-.05, -1.9], [ANC[26]]: [-.45, -1.8], [EST[3]]: [-.45, -1.8], [EST[11]]: [1.75, .75], [OUEST[8]]: [-1.75, .8], [EST[24]]: [1.75, .95] }; // devant chaque étal, tente ou banque
function cote(id) {
  let o = cotes.get(id); if (o) return o;
  const [x, y, z] = nodes[id].p; let best = -99;
  if (ACCUEIL[id]) { const [a, b] = ACCUEIL[id]; o = { p: [x + a, y - .1, z + b], ry: Math.atan2(-a, -b) * .5 }; cotes.set(id, o); return o; }
  for (let k = 0; k < 24; k++) {
    const a = k / 24 * TAU, r = id === 0 ? 2.4 : 2, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, h = sol(X, Z);
    const n = Math.min(auChemin(X, Z), 1.6) * 2 + Math.min(auBord(X, Z), .7) * 1.5 - Math.abs(h - y + .1) * 6 - (Math.sin(a) > .3 ? 1.2 * Math.sin(a) : 0) - Math.abs(Math.cos(a)) * .3 - (pris.some(q => q.h > .15 && Math.hypot(q.x - X, q.z - Z) < q.r + .45) ? 6 : 0);
    if (n > best) { best = n; o = { p: [X, Math.max(h, y - .1), Z], ry: Math.atan2(x - X, z - Z) * .5 }; }
  }
  cotes.set(id, o); return o;
}

/* ---- ce qui prend de la place : { x, z, r, y, h } ; sert à semer sans gêner et à vérifier */
const pris = [];
const prend = (x, z, r, h, y = sol(x, z), nom = '') => { const o = { x, z, r, h, y, nom }; pris.push(o); return o; };
/** Le décor o cache-t-il un personnage pour la caméra conseillée ? */
let rayons = null;
function cache(o) {
  rayons ||= segs.flatMap(([a, , i, j]) => [0, .5].map(u => { const p = pas(i, j, u), c = view(i).pos, dx = c[0] - a[0], dz = c[2] - a[2]; return { p, dx, dy: c[1] - a[1], dz, L: dx * dx + dz * dz, n: i + (u ? '-' + j : '') }; }));
  const R = o.r * (o.h > 1.5 ? 1 : .85) + (o.h > 1.5 ? .45 : .3);
  for (const { p, dx, dy, dz, L, n } of rayons) { const a = o.x - p[0], b = o.z - p[2]; if (Math.abs(a) > R + 3) continue; const t = cl((a * dx + b * dz) / L), y = p[1] + .35 + dy * t; if (t > .01 && t < 1 && y < o.y + o.h && y + 1.3 > o.y && Math.hypot(dx * t - a, dz * t - b) < R) return n; }
  return null;
}
const devant = o => court.spots.shop.some(i => { const c = cote(i).p, d = o.z - c[2]; return d > 0 && d < 3.4 && Math.abs(o.x - c[0]) < o.r + .75; }); // rien entre un marchand et la caméra
const gene = o => devant(o) || auChemin(o.x, o.z) < o.r + .78 || nodes.some(n => Math.hypot(n.p[0] - o.x, n.p[2] - o.z) < o.r + rayon(n.id) + .4) || [...court.spots.etoiles, ...SERVICES].some(i => { const c = cote(i).p; return Math.hypot(c[0] - o.x, c[2] - o.z) < o.r + .6; });

/* ================================================================ modèles */
const modeles = new Map();
const modele = (nom, f) => { let m = modeles.get(nom); if (!m) { const X = chantier('ile/' + nom); f(X); modeles.set(nom, m = X.finir()); } return m; };
const feuille = (L, w, chute, n = 5) => une(`f${L},${w},${chute}`, () => { // palme : ruban plié qui retombe
  const g = vide(); for (let i = 0; i <= n; i++) { const t = i / n, W = w * Math.sin(Math.PI * (.12 + .88 * t) ** .8) + .015, x = L * Math.sin(t * 1.25) / 1.1, y = .28 * L * Math.sin(t * 2.2) - chute * t * t; for (const s of [-1, 0, 1]) pt(g, [x, y - Math.abs(s) * W * .45, s * W], nrm([-.2 + t * .5, 1, s * .7])); if (i) for (const s of [0, 1]) { const a = i * 3 + s; g.idx.push(a - 3, a - 2, a + 1, a - 3, a + 1, a); } }
  return g; });
const ARBRES = {
  rond: X => { for (const [x, y, z, s, c] of [[0, 1.5, 0, 1.5, 0], [.45, 1.25, .2, 1, 0], [-.45, 1.3, .15, 1.05, 0], [.1, 1.95, -.1, 1.05, 1], [-.1, 1.75, .35, .95, 1]]) X.pose(c ? '#8fd468' : '#6dbb56', boule(9), [x, y, z], 0, [s, s * .86, s]); },
  sombre: X => { for (const [x, y, z, s, c] of [[0, 1.4, 0, 1.4, 0], [.35, 1.8, .1, 1, 0], [-.35, 1.9, 0, .95, 1], [0, 2.3, .1, .85, 1]]) X.pose(c ? '#5bb377' : '#3f9a68', boule(9), [x, y, z], 0, [s, s * .92, s]); },
  rose: X => { for (const [x, y, z, s, c] of [[0, 1.5, 0, 1.4, 0], [.55, 1.35, .1, .95, 0], [-.55, 1.4, 0, 1, 0], [.15, 1.9, 0, 1, 1], [-.2, 1.7, .4, .85, 1]]) X.pose(c ? '#ffc4dc' : '#f79abf', boule(9), [x, y, z], 0, [s, s * .82, s]); },
  pin: X => { [[.95, .75, 1.05], [.76, 1.35, .95], [.52, 1.95, .9]].forEach(([r, y, h], i) => X.pose(i === 1 ? '#3b8f63' : '#2f7d5a', potier([[0, h], [r * .5, h * .42], [r, .06], [r * .8, -.04], [0, .1]], 9, true), [0, y, 0], i)); },
  pinDore: X => { [[.85, .75, 1.05], [.68, 1.35, .95], [.46, 1.95, .9]].forEach(([r, y, h], i) => X.pose(i === 1 ? '#f0a848' : '#e0893c', potier([[0, h], [r * .5, h * .42], [r, .06], [r * .8, -.04], [0, .1]], 9, true), [0, y, 0], i)); },
  pinNeige: X => { [[.95, .75, 1.05], [.76, 1.35, .95], [.52, 1.95, .9]].forEach(([r, y, h], i) => { X.pose('#4f8b80', potier([[0, h], [r * .5, h * .42], [r, .06], [r * .8, -.04], [0, .1]], 9, true), [0, y, 0], i); X.pose('#f7fbff', potier([[0, h + .05], [r * .5, h * .42 + .06], [r * .74, h * .22 + .05], [r * .6, h * .26]], 9), [0, y, 0], i); }); },
  jungle: X => { for (const [x, y, z, s, c] of [[0, 1.95, 0, 1.75, 0], [.75, 1.7, .15, 1.15, 0], [-.75, 1.75, .1, 1.2, 0], [.3, 2.35, -.1, 1.25, 1], [-.35, 2.2, .35, 1.1, 1]]) X.pose(c ? '#6cc25a' : '#37935a', boule(9), [x, y, z], 0, [s, s * .55, s]); for (const [a, l] of [[.5, .8], [2.2, 1], [3.9, .7], [5.2, .95]]) { X.pose('#5aa552', tube(.02, .02, 4), [Math.cos(a) * .8, 1.6 - l / 2, Math.sin(a) * .7], 0, [1, l, 1]); X.pose('#ff8fb8', boule(5), [Math.cos(a) * .8, 1.6 - l, Math.sin(a) * .7], 0, .12); } },
  palme: X => { for (let i = 0; i < 8; i++) X.pose(i % 2 ? '#6cc267' : '#4aa85c', feuille(1.75, .3, 1.25 + i % 3 * .18), [0, 0, 0], i / 8 * TAU + (i % 2) * .1); for (let i = 0; i < 3; i++) X.pose('#7a4b2c', boule(7), [Math.cos(i * 2.1) * .17, -.14, Math.sin(i * 2.1) * .17], 0, .24); },
};
const roues = X => { for (const k of [-1, 1]) for (const z of [-.26, .26]) X.pose('#3a3450', tube(.13, .13, 10), [.27 * k, .13, z], [0, 0, Math.PI / 2], [1, .08, 1]); };
const chose = {
  mouton: X => { X.pose('#fff8ef', boule(9), [0, .42, 0], 0, [.62, .5, .78]); for (const [x, y, z] of [[.2, .55, .15], [-.2, .55, .1], [0, .6, -.2], [.18, .5, -.25], [-.2, .5, -.2]]) X.pose('#fff8ef', boule(7), [x, y, z], 0, .34); X.pose('#4a3a4a', boule(8), [0, .52, .45], 0, [.26, .3, .32]); for (const k of [-1, 1]) { X.pose('#4a3a4a', boule(6), [.17 * k, .58, .4], [0, 0, k * .5], [.18, .08, .1]); for (const z of [-.2, .2]) X.pose('#4a3a4a', tube(.05, .05, 6), [.16 * k, .12, z], 0, [1, .26, 1]); } },
  ailes: X => { X.pose('#ffffff', feuille(.95, .16, .12, 4), V0); },
  mouette: X => { X.pose('#ffffff', boule(8), V0, 0, [.24, .22, .7]); X.pose('#ffffff', boule(8), [0, .1, .36], 0, .22); X.pose('#ff9d3b', cone(6), [0, .09, .52], [Math.PI / 2, 0, 0], [.08, .16, .08]); },
  voilier: X => { X.pose('#e8574f', potier([[0, .12], [.5, .16], [.44, -.12], [.2, -.3], [0, -.32]], 12), [0, .12, 0], 0, [1, 1, 2.3]); X.pose(PAL.blanc, potier([[.5, .06], [.54, .02], [.5, -.02]], 14), [0, .27, 0], 0, [1, 1, 2.3]); X.pose('#d9a066', tube(.48, .48, 12), [0, .22, 0], 0, [.96, .04, 2.2]); X.pose(PAL.poteau, tube(.04, .05, 6), [0, 1.35, .1], 0, [1, 2.3, 1]); X.pose(PAL.blanc, plaque([[0, 0], [1.05, 0], [0, 1.9]], .05), [0, .55, .02], Math.PI / 2); X.pose('#ffb84a', plaque([[0, 0], [-.7, 0], [0, 1.6]], .05), [0, .55, .2], Math.PI / 2); X.pose('#e8574f', plaque([[0, 0], [.35, .1], [0, .22]], .03), [0, 2.45, .1], Math.PI / 2); },
  ballon: X => { const n = 12; for (let i = 0; i < n; i++) { const g = une('bal' + i, () => { const o = vide(), P = [[0, 1.6], [.75, 1.42], [1.28, .85], [1.45, .1], [1.2, -.7], [.7, -1.3], [.42, -1.6]]; P.forEach(([r, y], j) => { for (const k of [0, 1]) { const f = (i + k) / n * TAU, m = nrm([Math.cos(f) * 1.2, y * .7, Math.sin(f) * 1.2]); pt(o, [Math.cos(f) * r, y, Math.sin(f) * r], m); } if (j) { const a = j * 2; o.idx.push(a - 2, a - 1, a + 1, a - 2, a + 1, a); } }); return o; }); X.pose(['#ff7a6b', '#fff3da', '#5bb8e8', '#fff3da'][i % 4], g, [0, 3, 0]); } X.pose('#b98048', boite(.62, .5, .62, .08), [0, .25, 0]); X.pose('#8a5a37', boite(.7, .09, .7, .04), [0, .5, 0]); for (const a of [-1, 1]) for (const b of [-1, 1]) X.pose('#8a5a37', tube(.015, .015, 4), [a * .32, .95, b * .32], [b * .12, 0, -a * .12], [1, .95, 1]); },
  helice: X => { for (let i = 0; i < 4; i++) { X.push(V0, [0, 0, i * Math.PI / 2]); X.pose(PAL.poteau, boite(.09, 1.9, .07, .02), [0, .95, 0]); X.pose(PAL.blanc, boite(.46, 1.45, .035, .015), [.26, 1.1, .02]); for (let k = 0; k < 4; k++) X.pose('#e8574f', boite(.46, .07, .05, .01), [.26, .5 + k * .4, .025]); X.pop(); } X.pose('#e8574f', boule(8), [0, 0, .06], 0, .28); },
  crabe: X => { X.pose('#f2603f', boule(9), [0, .2, 0], 0, [.5, .28, .38]); for (const k of [-1, 1]) { X.pose('#f2603f', boule(7), [.34 * k, .3, .16], 0, [.2, .24, .16]); X.pose('#ffffff', boule(6), [.09 * k, .4, .12], 0, .1); X.pose('#2a1a2a', boule(5), [.09 * k, .41, .165], 0, .05); for (const z of [-.12, 0, .12]) X.pose('#c9452b', boite(.2, .04, .04, .01), [.28 * k, .1, z], [0, 0, -k * .5]); } },
  dauphin: X => { const g = une('dau', () => { const o = vide(), n = 9, m = 9; for (let i = 0; i <= n; i++) { const t = i / n, r = .3 * Math.sin(Math.PI * Math.min(1, .1 + t * .95)) ** .8 * (1 - t * .35), z = .95 - t * 1.9, y = .25 * Math.sin(t * Math.PI); for (let j = 0; j <= m; j++) { const f = j / m * TAU; pt(o, [Math.cos(f) * r, y + Math.sin(f) * r, z], nrm([Math.cos(f), Math.sin(f), (t < .3 ? 1 : -.2)])); if (i && j) { const a = i * (m + 1) + j; o.idx.push(a - m - 2, a - m - 1, a, a - m - 2, a, a - 1); } } } return o; }); X.pose('#5d9fd6', g); X.pose('#e4f4ff', boule(8), [0, .02, .25], 0, [.36, .3, 1]); X.pose('#4b8bc4', plaque([[0, 0], [-.35, 0], [-.42, .32]], .06), [0, .5, .1], -Math.PI / 2); for (const k of [-1, 1]) { X.pose('#4b8bc4', plaque([[0, 0], [.42, -.22], [.12, -.3]], .05), [.2 * k, .1, .3], [.9, k < 0 ? Math.PI : 0, 0]); X.pose('#4b8bc4', plaque([[0, .06], [.4, -.18], [.3, -.32], [0, -.1]], .05), [0, .06, -.92], [Math.PI / 2, 0, k < 0 ? Math.PI : 0]); X.pose('#1a2338', boule(5), [.17 * k, .2, .66], 0, .06); } X.pose('#5d9fd6', boule(7), [0, .05, 1], 0, [.16, .12, .4]); },
  baleine: X => { X.pose('#4d7fc0', potier([[0, .75], [.6, .68], [1, .35], [1.12, 0], [1, -.4], [0, -.5]], 16), V0, 0, [1, 1, 1.5]); X.pose('#dff0ff', potier([[1.02, -.02], [1.06, -.2], [.9, -.45], [0, -.5]], 14), [0, 0, .1], 0, [1, 1, 1.46]); for (const k of [-1, 1]) { X.pose('#ffffff', boule(7), [.78 * k, .2, 1.05], 0, .22); X.pose('#1a2338', boule(6), [.83 * k, .2, 1.13], 0, .13); } },
  nageoire: X => { for (const k of [-1, 1]) X.pose('#4d7fc0', boule(8), [.36 * k, .5, 0], [0, 0, -k * .7], [.75, .3, .35]); X.pose('#4d7fc0', tube(.12, .22, 8), [0, .1, 0], 0, [1, .8, 1]); },
  loco: X => { X.pose('#e8574f', boite(.5, .34, .9, .06), [0, .34, 0]); X.pose('#3a3450', potier([[0, .42], [.2, .4], [.22, -.4], [0, -.42]], 12), [0, .52, .12], [Math.PI / 2, 0, 0]); X.pose('#e8574f', boite(.5, .56, .36, .05), [0, .68, -.36]); X.pose('#ffc83d', boite(.6, .08, .46, .03), [0, 1, -.36]); X.pose('#ffc83d', potier([[.11, .3], [.13, .24], [.07, .1], [.07, 0]], 9), [0, .7, .36]); X.pose('#fff2b8', boule(7), [0, .52, .56], 0, .16, 'g'); X.pose('#ffc83d', plaque([[-.26, 0], [.26, 0], [.1, .2], [-.1, .2]], .14), [0, .14, .52], 0); roues(X); },
  wagon: X => { X.pose('#5bb8e8', potier([[.5, .2], [.42, -.18], [0, -.2]], 4, true), [0, .42, 0], [0, Math.PI / 4, 0], [.82, 1, .82]); X.pose('#fff3dc', boite(.62, .06, .82, .02), [0, .6, 0]); for (const [x, z, c] of [[-.12, .2, '#ff9d5a'], [.14, .05, '#ff6b81'], [-.08, -.18, '#ffd84d'], [.1, -.25, '#8fd468']]) X.pose(c, boule(8), [x, .68, z], 0, .3); roues(X); },
  wagon2: X => { X.pose('#8fd468', boite(.56, .4, .8, .06), [0, .44, 0]); for (const [x, z] of [[-.1, .15], [.12, -.16]]) { X.pose('#fff8ef', boule(8), [x, .76, z], 0, [.3, .34, .3]); X.pose('#ff9d3b', cone(5), [x, .8, z + .17], [Math.PI / 2, 0, 0], [.08, .12, .08]); X.pose('#e8574f', boule(5), [x, .95, z], 0, [.06, .1, .14]); for (const k of [-1, 1]) X.pose('#2a1a2a', boule(4), [x + .07 * k, .84, z + .12], 0, .045); } roues(X); },
  barque: X => { X.pose('#4fa9a0', potier([[.5, .2], [.4, -.1], [0, -.2]], 14), [0, .12, 0], 0, [1, 1, 2]); X.pose('#fff3dc', potier([[.42, .2], [.52, .24], [.52, .16]], 14), [0, .12, 0], 0, [1, 1, 2]); X.pose('#c98d55', tube(.42, .42, 14), [0, .16, 0], 0, [1, .04, 2]); for (const z of [-.45, .3]) X.pose('#a96f3c', boite(.8, .06, .2, .02), [0, .3, z]); },
  chat: X => { X.pose('#f2a154', boule(10), [0, .28, 0], 0, [.44, .56, .42]); X.pose('#fff3dc', boule(8), [0, .26, .1], 0, [.28, .4, .28]); X.pose('#f2a154', boule(10), [0, .7, .03], 0, [.46, .4, .4]); for (const k of [-1, 1]) { X.pose('#f2a154', cone(5), [.15 * k, .93, .02], [0, 0, -.2 * k], [.16, .2, .12]); X.pose('#2a1a2a', boule(6), [.1 * k, .73, .2], 0, [.06, .08, .05]); X.pose('#f2a154', boule(7), [.14 * k, .06, .22], 0, [.16, .12, .26]); } X.pose('#ff8a9a', boule(5), [0, .66, .23], 0, .05); X.pose('#e8d08a', potier([[0, .12], [.16, .1], [.18, 0], [.42, -.03]], 12), [0, .9, 0], [-.1, 0, .06]); X.pose('#8a5a37', tube(.014, .022, 5), [.2, .72, .72], [1.05, 0, 0], [1, 1.5, 1]); X.pose('#ffffff', tube(.006, .006, 4), [.2, .62, 1.36], 0, [1, .95, 1]); X.pose('#e8574f', boule(6), [.2, .14, 1.36], 0, .13); X.pose('#d98a3e', boule(6), [-.2, .2, -.24], 0, [.12, .12, .4]); },
  flamant: X => { X.pose('#ff8fb8', une('bouee', () => potier(Array.from({ length: 11 }, (_, i) => { const a = Math.PI / 2 - i / 10 * TAU; return [.5 + .2 * Math.cos(a), .2 * Math.sin(a)]; }), 18)), [0, .08, 0]); for (let i = 0; i < 7; i++) { const a = i / 6; X.pose('#ff8fb8', boule(8), [0, .3 + a * .75, .55 + .16 * Math.sin(a * 5)], 0, .2 - .02 * i / 6); } X.pose('#ff8fb8', boule(9), [0, 1.1, .5], 0, [.24, .24, .32]); X.pose('#2a1a2a', cone(6), [0, 1.03, .7], [2.2, 0, 0], [.1, .2, .1]); for (const k of [-1, 1]) X.pose('#2a1a2a', boule(4), [.1 * k, 1.14, .58], 0, .05); X.pose('#ff6f9f', plaque([[0, 0], [-.3, .3], [-.4, .02]], .12), [0, .2, -.45], -Math.PI / 2); X.pose('#ffd84d', boule(9), [0, .32, -.02], 0, [.42, .4, .5]); X.pose('#ffd84d', boule(9), [0, .62, .1], 0, .3); X.pose('#ff8a2e', boule(6), [0, .59, .26], 0, [.16, .06, .14]); for (const k of [-1, 1]) X.pose('#1f1a2e', boule(6), [.075 * k, .66, .22], 0, [.13, .09, .05]); },
  nessie: X => { X.pose('#5fae8a', boule(12), [0, 0, -1.3], 0, [1, 1.1, 1.4]); X.pose('#5fae8a', boule(10), [0, -.05, -2.6], 0, [.75, .8, 1.1]); for (let i = 0; i < 9; i++) { const a = i / 8; X.pose('#5fae8a', boule(9), [0, a * 1.9 - .2, .15 + .25 * Math.sin(a * 3)], 0, .72 - a * .24); } X.pose('#6fbf9a', boule(11), [0, 1.85, .45], 0, [.66, .6, .95]); X.pose('#dff3d0', boule(9), [0, 1.72, .62], 0, [.5, .34, .74]); for (const k of [-1, 1]) { X.pose('#ffffff', boule(7), [.2 * k, 2.1, .45], 0, .25); X.pose('#2a1a2a', boule(6), [.22 * k, 2.12, .56], 0, .12); X.pose('#ff9ab0', boule(6), [.27 * k, 1.84, .72], 0, [.1, .1, .14]); } X.pose('#33264d', potier([[0, .5], [.24, .5], [.22, .06], [.4, .04], [.4, 0], [0, 0]], 14, true), [.04, 2.18, .22], [-.12, 0, -.16]); X.pose('#e8574f', tube(.235, .235, 14), [.05, 2.28, .21], [-.12, 0, -.16], [1, .09, 1]); for (const [y, z] of [[.6, -1.3], [.45, -2.6]]) X.pose('#ffb84a', plaque([[-.22, 0], [.22, 0], [0, .3]], .08), [0, y - .08, z], Math.PI / 2); },
  canard: X => { X.pose('#ffd84d', boule(9), [0, .24, 0], 0, [.6, .48, .76]); X.pose('#ffd84d', boule(9), [0, .62, .2], 0, .44); X.pose('#ff8a2e', boule(6), [0, .58, .43], 0, [.22, .1, .2]); for (const k of [-1, 1]) X.pose('#1f1a2e', boule(5), [.12 * k, .7, .37], 0, .08); },
  roue: X => { const n = 10; for (const z of [-.3, .3]) { for (let i = 0; i < 30; i++) { const a = i / 30 * TAU; X.pose(i % 6 < 3 ? '#ff5f86' : '#ffffff', boite(.56, .11, .09, .03), [Math.cos(a) * 2.6, Math.sin(a) * 2.6, z], [0, 0, a + Math.PI / 2]); } for (let i = 0; i < n; i++) X.pose('#e9e2ff', boite(2.6, .07, .06, .02), [Math.cos(i / n * TAU) * 1.3, Math.sin(i / n * TAU) * 1.3, z], [0, 0, i / n * TAU]); } for (let i = 0; i < n; i++) X.pose('#7c5cff', tube(.05, .05, 6), [Math.cos(i / n * TAU) * 2.6, Math.sin(i / n * TAU) * 2.6, 0], [Math.PI / 2, 0, 0], [1, .75, 1]); },
  ampoules: X => { for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; X.pose(['#ffe27a', '#ff9ed0', '#8fe3ff'][i % 3], boule(6), [Math.cos(a) * 2.6, Math.sin(a) * 2.6, .4], 0, .16); } },
  manege: X => { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, c = ['#ffffff', '#ffd84d', '#8fd3ff', '#ffb3d1', '#c7a8ff', '#a8e07a'][i], y = .5 + .12 * (i % 2); X.push([Math.cos(a) * .86, y, Math.sin(a) * .86], -a); X.pose(PAL.or, tube(.022, .022, 5), [0, .45, 0], 0, [1, 1.9, 1]); X.pose(c, boule(8), V0, 0, [.24, .26, .5]); X.pose(c, boule(7), [0, .22, .24], [.5, 0, 0], [.15, .36, .2]); X.pose('#e8574f', boite(.2, .06, .2, .02), [0, .14, -.02]); for (const k of [-1, 1]) for (const z of [-.15, .15]) X.pose(c, tube(.028, .028, 5), [.07 * k, -.2, z], [z * 3, 0, 0], [1, .24, 1]); X.pop(); } },
  nacelle: X => { X.pose('#ffffff', potier([[.3, 0], [.28, -.24], [0, -.3]], 10), [0, -.3, 0]); X.pose('#ffffff', potier([[0, .16], [.34, .02], [.32, -.02]], 10), [0, .02, 0]); for (const k of [-1, 1]) X.pose('#ffffff', tube(.018, .018, 4), [.26 * k, -.15, 0], 0, [1, .36, 1]); },
  navire: X => { X.push(V0, 0, [1, 1, 1]); const coque = une('coque', () => { const g = vide(), n = 14, P = [[1, .95], [1.06, .8], [.96, .3], [.6, -.35], [0, -.6]]; for (let i = 0; i <= n; i++) { const t = i / n * 2 - 1, w = 1.25 * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, t), 2.6)), .6) * (t < 0 ? 1 - .22 * t * t : 1), l = .55 * t * t + (t < -.4 ? .35 : 0); for (const s of [1, -1]) P.forEach(([a, b]) => pt(g, [s * a * w, b + l * (b > 0 ? 1 : .2), t * 3.7], nrm([s, -.25 + b * .2, t > .6 ? 1 : 0]))); if (i) for (let j = 0; j < 4; j++) for (const s of [0, 5]) { const k = i * 10 + s + j; g.idx.push(k - 10, k - 9, k + 1, k - 10, k + 1, k); } } return g; });
    X.pose('#a8593a', coque); X.pose('#ffd98a', coque, [0, .16, 0], 0, [1.03, .16, 1.01]); X.pose('#d9a066', boite(1.9, .1, 5.6, .03), [0, .86, -.2]); X.pose('#8f4a30', boite(1.9, .9, 1.3, .1), [0, 1.35, -2.8]); X.pose('#d9a066', boite(2.05, .1, 1.45, .03), [0, 1.82, -2.8]); for (const k of [-.5, 0, .5]) X.pose('#ffe08a', boite(.3, .34, .06, .02), [k, 1.36, -3.47], 0, 1, 'g');
    for (const [z, H2, w] of [[1.5, 4.2, 1.9], [-.7, 5.2, 2.3]]) { X.pose(PAL.poteau, tube(.07, .1, 8), [0, .9 + H2 / 2, z], 0, [1, H2, 1]); for (const [yy, ww, hh] of [[.42, w, 1.5], [.77, w * .72, 1.05]]) { X.pose(PAL.poteau, tube(.045, .045, 6), [0, .9 + H2 * yy + hh / 2, z + .08], [0, 0, Math.PI / 2], [1, ww + .3, 1]); X.pose('#fff3dc', potier([[.5, .5], [.5, -.5]], 3), V0, 0, .001); for (let i = 0; i < 5; i++) { const a = (i - 2) / 5 * ww; X.pose(i % 2 ? '#ff7f86' : '#fff7ea', boite(+(ww / 5 + .01).toFixed(2), +hh.toFixed(2), .07, .02), [a, .9 + H2 * yy, z + .2 + .16 * Math.cos((i - 2) * .7)], [.1, (i - 2) * .16, 0]); } } X.pose('#7c5cff', plaque([[0, .2], [.7, 0], [0, -.2]], .03), [0, .9 + H2 - .1, z], -Math.PI / 2 - .4); }
    X.pose(PAL.poteau, tube(.04, .07, 6), [0, 1.75, 4.2], [1.15, 0, 0], [1, 1.8, 1]); X.pose(PAL.or, boule(8), [0, 1.35, 3.75], 0, [.3, .36, .3]); X.pose(PAL.or, tube(.26, .26, 12), [0, 1.2, -3.52], [Math.PI / 2, 0, 0], [1, .06, 1]); X.pop(); },
  pingouin: X => { X.pose('#2e3350', boule(10), [0, .32, 0], 0, [.4, .6, .36]); X.pose('#ffffff', boule(9), [0, .28, .06], 0, [.3, .46, .3]); X.pose('#2e3350', boule(9), [0, .66, 0], 0, .3); X.pose('#ff9d3b', cone(5), [0, .64, .17], [Math.PI / 2, 0, 0], [.08, .14, .06]); for (const k of [-1, 1]) { X.pose('#ffffff', boule(6), [.065 * k, .7, .11], 0, .08); X.pose('#1a1a2a', boule(5), [.065 * k, .7, .145], 0, .04); X.pose('#2e3350', boule(7), [.21 * k, .36, 0], [0, 0, .5 * k], [.08, .34, .16]); X.pose('#ff9d3b', boite(.12, .04, .2, .015), [.09 * k, .03, .05]); } X.pose('#e8574f', potier([[.15, .05], [.18, 0], [.15, -.05]], 10), [0, .53, 0]); X.pose('#e8574f', boite(.08, .2, .04, .015), [.1, .44, .15]); },
  siege: X => { X.pose('#4b4668', tube(.018, .018, 4), [0, -.25, 0], 0, [1, .5, 1]); X.pose('#e8574f', boite(.5, .07, .26, .02), [0, -.5, .05]); X.pose('#e8574f', boite(.5, .3, .05, .02), [0, -.34, -.08]); },
  singe: X => { X.pose('#8a5a3c', boule(9), [0, .3, 0], 0, [.36, .46, .32]); X.pose('#e8c49a', boule(8), [0, .28, .08], 0, [.24, .32, .22]); X.pose('#8a5a3c', boule(9), [0, .68, .02], 0, .38); X.pose('#e8c49a', boule(8), [0, .65, .12], 0, [.28, .26, .2]); for (const k of [-1, 1]) { X.pose('#e8c49a', boule(6), [.2 * k, .7, 0], 0, .14); X.pose('#1a1a2a', boule(5), [.06 * k, .7, .21], 0, .05); X.pose('#8a5a3c', boule(7), [.13 * k, .07, .14], 0, [.14, .12, .3]); X.pose('#8a5a3c', tube(.045, .045, 6), [.23 * k, .42, .1], [-.7, 0, .4 * k], [1, .34, 1]); } X.pose('#ffd84d', feuille(.4, .06, .15), [-.14, .5, .28], -.2); },
  charge: X => { X.pose('#4b4668', tube(.015, .015, 4), [0, -.6, 0], 0, [1, 1.2, 1]); X.pose('#d29a5b', boite(.7, .6, .7, .05), [0, -1.5, 0]); for (const k of [-.2, .2]) X.pose('#a96f3c', boite(.74, .1, .74, .02), [0, -1.5 + k, 0]); },
  perroquet: X => { X.pose('#ef5b52', boule(8), V0, 0, [.2, .2, .5]); X.pose('#ef5b52', boule(8), [0, .1, .26], 0, .2); X.pose('#ffd84d', cone(5), [0, .08, .4], [2, 0, 0], [.08, .14, .08]); X.pose('#3f8cff', plaque([[-.05, 0], [.05, 0], [0, .5]], .03), [0, 0, -.2], [-1.6, 0, 0]); },
  petale: X => { X.pose('#ffc4dc', plaque([[-.09, 0], [0, .06], [.09, 0], [0, -.06]], .02)); },
  nuage: X => { for (const [x, y, z, s] of [[0, 0, 0, 3], [1.6, -.2, .2, 2.3], [-1.7, -.25, 0, 2.2], [.7, .7, -.2, 2.2], [-.8, .6, .1, 2], [2.8, -.5, 0, 1.4], [-2.8, -.5, .1, 1.3]]) X.pose('#ffffff', boule(10), [x, y, z], 0, [s, s * .72, s * .8]); },
  papillon: X => { X.pose('#ff9ecb', plaque([[0, 0], [.2, .16], [.24, 0], [.16, -.14]], .01), V0, [Math.PI / 2, 0, 0]); },
};

/* ================================================================ chantier du décor fixe */
let outils = null; // semoirs partagés entre les îles
const PIC = { c: [-21, -12.3], y0: NIV.H, y1: 10.2 }; // sommet enneigé
const mob = { arbres: [], lampes: [], fumees: [], fenetres: [], ecueils: [], moutons: [], crabes: [], papillons: [], lampions: [], cerisiers: [], pieces: [], torches: [], singes: [] }; // ce qui bouge
let fixe = null;
const V = { c: [0, -12], y0: NIV.T, y1: 11.6 }; // volcan
const rVolcan = y => { const t = cl((y - V.y0) / (V.y1 - V.y0)); return lerp(4.75, 1.45, Math.pow(t, .62)); };
const surVolcan = (f, y, d = 0) => { const r = rVolcan(y) + d + .16 * Math.sin(f * 5 + y) + .1 * Math.sin(f * 9 - y * 2); return [V.c[0] + Math.cos(f) * r, y, V.c[1] + Math.sin(f) * r]; };

function relief(X, Z) {
  const c = contours(), h = hasard(11 + Z.L), sable = X.sac(Z.sable[0], Z.cx, Z.cz), mou = X.sac(Z.sable[1], Z.cx, Z.cz), cotier = Z.z ? ['S' + Z.z] : ['S', 'I'];
  for (const k of cotier) { bande(sable, c[k], [[.75, NIV.S], [.3, NIV.S - .05], [-.1, .28], [-.3, .16]]); bande(mou, c[k], [[-.3, .16], [-.55, .02], [-1.1, -.25]]); }
  for (const k of cotier) dessus(sable, rentre(c[k], .75), NIV.S);
  for (const [k, herbe, bord, murs] of Z.etages) {
    const bas = { M: .2, H: NIV.M, T: NIV.H }[k];
    const y = NIV[k], q = c[k + Z.z], L = q.length, goutte = i => y - .34 - .16 * Math.abs(Math.sin(i * .9)) - .1 * Math.sin(i * .37);
    dessus(X.sac(herbe, Z.cx, Z.cz), rentre(q, .3), y); bande(X.sac(bord, Z.cx, Z.cz), q, [[.3, y], [.08, y - .03], [-.06, y - .13], [-.09, y - .25], [-.04, goutte], [.1, i => goutte(i) + .02]]);
    // mur taillé : colonnes de pierre irrégulières
    const n = dehors(q), rang = [y - .22, lerp(y, bas, .45), lerp(y, bas, .75), bas - .15], P = []; let i = 0;
    while (i < L) { const st = 2 + (h() * 2 | 0); P.push({ i, d: rang.map((_, j) => [.12, -.02, -.12, -.24][j] + (h() - .5) * .2), y: rang.map((v, j) => v + (j && j < 3 ? (h() - .5) * .35 : 0)) }); i += st; }
    P.forEach((a, k2) => { const b = P[(k2 + 1) % P.length], pp = (o, j) => [q[o.i][0] - n[o.i][0] * o.d[j], o.y[j], q[o.i][1] - n[o.i][1] * o.d[j]], v = [n[a.i][0], .2, n[a.i][1]]; for (let j = 0; j < 3; j++) facette(X.sac(murs[h() * 3 | 0], Z.cx, Z.cz, '', p => lerp(.74, 1.08, cl((p[1] - bas) / (y - bas)))), [pp(a, j), pp(b, j), pp(b, j + 1), pp(a, j + 1)], v); });
    // éboulis au pied
    q.forEach((p, k2) => { if (h() < .16) { const d = -.3 - h() * .25, x = p[0] - n[k2][0] * d, z = p[1] - n[k2][1] * d, s = .25 + h() * .35; if (auChemin(x, z) > .75 + s * .6) X.pose(murs[h() * 3 | 0], roche(h() * 6 | 0), [x, Math.max(0, sol(x, z)) + s * .15, z], h() * 6, [s, s * .8, s]); } });
  }
}
function volcan(X) {
  const h = hasard(12);
  const nu = 30, ys = [V.y0 - .1, 5.7, 6.7, 7.8, 9, 10.2, 11.1, V.y1], g = (i, j) => surVolcan((i % nu + (j % 2) * .5) / nu * TAU, ys[j], (hasard(i % nu * 31 + j * 7)() - .5) * .28);
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < nu; i++) { const tri = j % 2 ? [[g(i, j), g(i + 1, j), g(i, j + 1 - 0)], [g(i + 1, j), g(i + 1, j + 1), g(i, j + 1)]] : [[g(i, j), g(i + 1, j), g(i, j + 1)], [g(i + 1, j), g(i + 1, j + 1), g(i, j + 1)]]; for (const q of tri) { const T1 = j < 1 ? ['#7a8a52', '#6d7d4b'] : j < 5 ? ['#7b5a6c', '#6d4f63', '#8a6676'] : ['#54394f', '#604259']; facette(X.sac(T1[h() * T1.length | 0], 0, 0, '', p => lerp(.8, 1.12, cl((p[1] - 5) / 5))), q, [q[0][0] - V.c[0], 1.5, q[0][2] - V.c[1]]); } }
  X.pose('#4a3047', potier([[1.05, -.7], [1.15, .05], [1.45, .16], [1.62, -.12]], 24), [V.c[0], V.y1, V.c[1]]);
  // coulées de lave
  for (const [f0, bas, w] of [[1.95, 5.05, .34], [1.1, 6.4, .26], [3.3, 5.6, .3], [5.2, 5.4, .32], [.1, 6.2, .25]]) for (const [c2, e, l] of [[PAL.lave, .16, 1], [PAL.braise, .22, .45]]) { const G = X.sac(c2, V.c[0], V.c[1], 'g'), k = G.pos.length / 3, N = 34; for (let i = 0; i <= N; i++) { const y = lerp(V.y1 + .05, bas, i / N), f = f0 + .17 * Math.sin(i * .3 + f0 * 3) * (i / N), W = w * l * (1 + .28 * Math.sin(i * .55 + f0) + i / N * .8) / rVolcan(y); for (const s of [-1, 1]) pt(G, surVolcan(f + s * W, y, e), [Math.cos(f), .5, Math.sin(f)]); if (i) { const a = k + i * 2; G.idx.push(a - 2, a - 1, a + 1, a - 2, a + 1, a); } } }
}

/** Voie du petit train, sur pilotis autour du volcan. */
const RAIL = { y: 7.35, r: 0 }, surRail = a => [V.c[0] + Math.cos(a) * RAIL.r, RAIL.y, V.c[1] + Math.sin(a) * RAIL.r];
function voie(X) {
  RAIL.r = rVolcan(RAIL.y) + .72; const n = 60;
  for (let i = 0; i < n; i++) { const a = i / n * TAU, p = surRail(a), l = TAU * RAIL.r / n; X.pose(i % 2 ? '#b98352' : '#a8744a', boite(.86, .08, .17, .02), [p[0], p[1] - .06, p[2]], -a); for (const k of [-.27, .27]) X.pose('#8e8aa6', boite(.05, .07, +(l * (1 + k * .16) + .02).toFixed(3), .01), [p[0] + Math.cos(a) * k, p[1] + .01, p[2] + Math.sin(a) * k], -a);
    if (i % 5 === 0) for (const k of [-.3, .34]) { const r = RAIL.r + k; let y = RAIL.y; while (y > 5 && rVolcan(y) + .1 < r) y -= .1; X.pose('#8a5a37', tube(.05, .065, 6), [V.c[0] + Math.cos(a) * r, (RAIL.y + y) / 2 - .1, V.c[1] + Math.sin(a) * r], 0, [1, RAIL.y - y + .1, 1]); } }
}
/** Guirlande de lampions entre deux points. */
function guirlande(X, a, b, fl = .5, n = 8) { const q = i => { const u = i / n; return [lerp(a[0], b[0], u), lerp(a[1], b[1], u) - Math.sin(u * Math.PI) * fl, lerp(a[2], b[2], u)]; }; for (let i = 0; i < n; i++) { const p = q(i), r = q(i + 1), d = [r[0] - p[0], r[1] - p[1], r[2] - p[2]], L = Math.hypot(...d); X.pose('#6a5a7a', tube(.012, .012, 4), p.map((v, k) => v + d[k] / 2), [Math.PI / 2 - Math.asin(d[1] / L), Math.atan2(d[0], d[2]), 0], [1, L, 1]); if (i) mob.lampions.push([...p, i % 5]); } }

function chemin(X) {
  for (const [a, b, i, j] of segs) {
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]), ry = Math.atan2(b[0] - a[0], b[2] - a[2]), h = hasard(i * 50 + j);
    if (a[1] !== b[1]) { // escalier
      const N = 6, bas = Math.min(a[1], b[1]); for (let k = 0; k <= N + 1; k++) { const u = lerp(.26, .74, k / (N + 1)), p = pas(i, j, u), y = lerp(a[1], b[1], cl((u - .3) / .4)) - .04, hh = y - bas + .5; X.pose(k % 2 ? PAL.pierre : PAL.pierre2, boite(1.3, +hh.toFixed(2), +(L * .48 / (N + 1) + .06).toFixed(2), .04), [p[0], y - hh / 2, p[2]], ry); }
      continue;
    }
    for (let s = rayon(i) - .2; s < L - rayon(j) + .25; s += .36) { const u = s / L, p = pas(i, j, u), y = sol(p[0], p[2]);
      if (y < p[1] - .3) X.pose(h() < .5 ? PAL.planche : PAL.planche2, boite(1.5, .1, .3, .03), [p[0], p[1] - .09, p[2]], ry + (h() - .5) * .06);
      else if (y < NIV.M && p[0] < 16) X.pose(h() < .5 ? '#dcae74' : '#cf9d64', boite(1.25, .1, .29, .03), [p[0], y + .015, p[2]], ry + (h() - .5) * .12);
      else for (const k of [-1, 1]) X.pose(p[0] < -14 ? ['#b9c9dc', '#a5b8d0'][h() * 2 | 0] : y > NIV.H && p[0] < 14 ? ['#c0a7a8', '#ad9399'][h() * 2 | 0] : p[0] > 14 && y > NIV.M ? ['#a9b08a', '#949c78'][h() * 2 | 0] : h() < .5 ? PAL.pierre : PAL.pierre2, potier([[0, .05], [.24, .05], [.29, .01], [.3, -.05]], 7), [p[0] + Math.cos(ry) * k * .3 + (h() - .5) * .1, y + .02, p[2] - Math.sin(ry) * k * .3 + (h() - .5) * .1], h() * 6, [1.05, 1, .75 + h() * .3]);
    }
    // garde-corps du pont de corde
    if (event[i] === 'pont' || event[j] === 'pont') for (const k of [-1, 1]) { const N = 8; let q = null; for (let s = 0; s <= N; s++) { const p = pas(i, j, s / N); if (sol(p[0], p[2]) > p[1] - .3) { q = null; continue; } const x = p[0] + Math.cos(ry) * k * 1.02, z = p[2] - Math.sin(ry) * k * 1.02, y = p[1] + .42; if (s % 2 === 0) X.pose(PAL.poteau, tube(.055, .065, 7), [x, p[1] + .1, z], 0, [1, .85, 1]); if (q) { const d = Math.hypot(x - q[0], z - q[2]); X.pose('#f3dfb0', tube(.03, .03, 5), [(x + q[0]) / 2, y - .03 * (s % 2 ? 1 : 1), (z + q[2]) / 2], [Math.PI / 2, ry, 0], [1, d + .04, 1]); } q = [x, y, z]; } }
  }
  for (const n of nodes) { // les cases : socle crème, pastille de couleur en relief
    const [x, y, z] = n.p, nk = genre(n.id), r = rayon(n.id), k = r / .8, g = sol(x, z);
    if (!porte(n.id)) { if (g < y - .3 && g >= .1) { X.pose(PAL.pierre2, potier([[0, 0], [.72, 0], [.78, -.08], [.78, +(g - y - .1).toFixed(2)]], 12, true), [x, y - .03, z]); } continue; } // simple palier
    X.pose(nk === 'depart' ? '#ffd98a' : '#fff1d6', potier([[.6, .0], [.76, -.005], [.82, -.05], [.82, -.16]], 28), [x, y, z], 0, [k, 1, k]);
    X.pose(CAS[nk], potier([[0, .035], [.56, .035], [.63, .02], [.67, -.02]], 28), [x, y, z], 0, [k, 1, k]);
    if (g < y - .3) { // case perchée : ponton ou palier de pierre
      if (g < .1) { X.pose(PAL.planche2, boite(2.6, .16, 2.6, .06), [x, y - .16, z], event[n.id] === 'pont' ? 0 : .3); for (const a of [-1, 1]) for (const b of [-1, 1]) { const f = .3 * (event[n.id] !== 'pont'), px = x + Math.cos(f) * a * 1.2 + Math.sin(f) * b * 1.2, pz = z - Math.sin(f) * a * 1.2 + Math.cos(f) * b * 1.2; X.pose(PAL.poteau, tube(.1, .12, 8), [px, y / 2 - .35, pz], 0, [1, y + .7, 1]); } }
      else { X.pose(PAL.pierre2, potier([[.7, -.1], [1.02, -.1], [1.08, -.2], [1.08, g - y - .1]], 12, true), [x, y, z], 0, [1.2, 1, 1.2]); X.pose(PAL.pierre, potier([[1.1, -.06], [1.16, -.12], [1.16, -.24], [1.08, -.28]], 20), [x, y, z], 0, [1.2, 1, 1.2]); }
    }
  }
}

function maison(X, p, ry, o) { // petite maison : murs, colombages, toit à deux pans, cheminée, fenêtres
  const { w = 1.7, h = 1.3, d = 1.5, mur = '#fff3dc', toit = '#e8674f', toit2 = '#d45540' } = o;
  X.push(p, ry); X.pose(PAL.pierre2, boite(w + .16, .3, d + .16, .05), [0, .1, 0]); X.pose(mur, boite(w, h, d, .06), [0, h / 2 + .1, 0]);
  X.pose(mur, plaque([[-w / 2, 0], [w / 2, 0], [0, w * .48]], d - .04), [0, h + .08, 0]);
  const a = Math.atan2(.48, .5), l = w * .7 + .3;
  for (const k of [-1, 1]) { X.push([k * (w / 4 + .06), h + w * .24 + .1, 0], [0, 0, -k * a]); X.pose(toit, boite(l, .14, d + .4, .05), V0); for (const s of [-.3, 0, .3]) X.pose(toit2, boite(.07, .05, d + .42, .02), [s * l, .08, 0]); X.pop(); }
  X.pose('#a5562f', boite(.5, .86, .08, .03), [0, .52, d / 2 + .02]); X.pose(PAL.or, boule(6), [.15, .52, d / 2 + .08], 0, .07); X.pose(PAL.poteau, boite(.64, .1, .14, .03), [0, 1, d / 2 + .02]);
  for (const k of [-1, 1]) { X.pose(PAL.blanc, boite(.4, .44, .07, .02), [k * w * .335, .82, d / 2 + .01]); mobPoint(X, 'fenetre', [k * w * .335, .82, d / 2 + .05], [.28, .32, .03]); X.pose('#8bc34a', boite(.44, .12, .16, .04), [k * w * .335, .55, d / 2 + .08]); for (const s of [-.12, 0, .12]) X.pose(s ? '#ff7fa8' : '#ffd84d', boule(6), [k * w * .335 + s, .64, d / 2 + .1], 0, .11); }
  X.pose('#c4826a', boite(.26, .7, .26, .04), [w * .27, h + w * .42, -d * .2]); X.pose(PAL.pierre2, boite(.34, .1, .34, .03), [w * .27, h + w * .42 + .36, -d * .2]);
  X.pop(); if (o.fumee !== false) mob.fumees.push([p[0] + (w * .27) * Math.cos(ry) - d * .2 * Math.sin(ry), p[1] + h + w * .42 + .5, p[2] - w * .27 * Math.sin(ry) - d * .2 * Math.cos(ry)]);
}
/** Fenêtre : dessinée à chaque image, car elle s'allume le soir. */
const mobPoint = (X, k, p, s) => X.lieu(p, (q, r) => mob.fenetres.push({ p: q, s, r }));
function lampadaire(X, x, z) { const y = sol(x, z); X.pose('#4b4668', potier([[.05, 1.75], [.045, .4], [.12, .1], [.15, 0]], 8), [x, y, z]); X.pose('#4b4668', cone(8), [x, y + 2.14, z], 0, [.36, .16, .36]); X.pose('#4b4668', tube(.12, .08, 8), [x, y + 1.78, z], 0, [1, .08, 1]); mob.lampes.push({ p: [x, y + 1.94, z], s: [.22, .26, .22] }); prend(x, z, .16, 2.2, y, 'lampadaire'); }
function baril(X, x, z, y = sol(x, z), c = '#b9763f') { X.pose(c, potier([[0, .62], [.2, .62], [.27, .31], [.2, 0]], 12), [x, y, z]); for (const k of [.14, .48]) X.pose('#5d5870', tube(.255, .255, 12), [x, y + k, z], 0, [1, .05, 1]); }
function caisse(X, x, z, s = .5, r = .2, y = sol(x, z)) { X.pose('#d29a5b', boite(1, 1, 1, .05), [x, y + s / 2, z], r, s); for (const k of [-1, 1]) X.pose('#a96f3c', boite(1.05, .16, 1.05, .03), [x, y + s / 2 + k * s * .42, z], r, s); }

/** Boutique : étal rayé. */
function etal(X, p, ry, c1 = '#ff6b81') { X.push(p, ry);
    X.pose('#c98d55', boite(2.5, .12, 1.7, .04), [0, .05, -.15]); X.pose('#e9b872', boite(2.2, .75, .55, .06), [0, .42, .45]); X.pose('#fff3dc', boite(2.4, .1, .72, .04), [0, .84, .45]); for (let i = -2; i <= 2; i++) X.pose('#d58f4c', boite(.08, .7, .04, .01), [i * .5, .42, .74]);
    for (const k of [-1, 1]) { X.pose(PAL.poteau, tube(.055, .06, 8), [1.14 * k, 1.1, .5], 0, [1, 2.2, 1]); X.pose(PAL.poteau, tube(.055, .06, 8), [1.14 * k, 1.25, -.75], 0, [1, 2.5, 1]); }
    X.pose('#b87442', boite(2.4, 2, .1, .03), [0, 1.1, -.82]); for (const yy of [1, 1.55]) X.pose('#e9c08a', boite(2.1, .07, .3, .02), [0, yy, -.63]);
    for (let i = 0; i < 9; i++) X.pose(['#ff6b81', '#5bb8e8', '#ffd84d', '#8fd468', '#a78bfa'][i % 5], i % 3 ? potier([[.05, .34], [.05, .24], [.12, .16], [.12, 0]], 8) : boite(.22, .24, .2, .04), [-.88 + i % 5 * .44, (i > 4 ? 1.59 : 1.04) + (i % 3 ? 0 : .12), -.62]);
    for (let i = 0; i < 7; i++) { const c = i % 2 ? '#fff7ea' : c1, w = 2.8 / 7, xx = (i - 3) * w; X.push([xx, 2.3, -.05], [.34, 0, 0]); X.pose(c, boite(w, .08, 1.75, .03), V0); X.pop(); X.pose(c, potier([[0, .5], [.5, .5], [.5, -.1], [.36, -.42], [0, -.5]], 10), [xx, 1.93, .78], 0, [w, .28, .07]); }
    X.pose('#7c5cff', boite(1.3, .5, .1, .08), [0, 2.78, .1]); X.pose('#7c5cff', tube(.03, .03, 5), [-.4, 2.45, .1], 0, [1, .5, 1]); X.pose('#7c5cff', tube(.03, .03, 5), [.4, 2.45, .1], 0, [1, .5, 1]); for (const k of [-1, 0, 1]) X.pose(PAL.or, tube(.5, .5, 14), [k * .36, 2.78, .17], [Math.PI / 2, 0, 0], [.26, .05, .26]);
    for (let i = 0; i < 6; i++) X.pose(i % 2 ? '#ff8f3f' : '#ff5a5f', boule(7), [-.85 + i % 3 * .19, .98 + (i > 2 ? .13 : 0), .42 + (i > 2 ? .02 : .08)], 0, .2);
    X.pop(); prend(p[0], p[2], 1.1, 2.9, p[1], 'boutique'); }
/** Banque : petit temple et sa grosse pièce. */
function banque(X, p, ry) { X.push(p, ry, .88);
    for (const [w, yy] of [[2.7, .08], [2.45, .22]]) X.pose(PAL.pierre, boite(w, .16, w * .72, .04), [0, yy, 0]); X.pose('#fbf3e2', boite(1.9, 1.35, 1.1, .05), [0, .95, -.15]);
    for (const k of [-1.5, -.5, .5, 1.5]) { X.pose('#fffaf0', tube(.1, .12, 10), [k * .6, .95, .62], 0, [1, 1.2, 1]); for (const yy of [.35, 1.55]) X.pose(PAL.or, boite(.3, .1, .3, .03), [k * .6, yy, .62]); }
    X.pose('#4a7d74', boite(.62, .95, .06, .02), [0, .78, .42]); X.pose(PAL.or, boule(6), [.18, .78, .47], 0, .09);
    X.pose(PAL.pierre, boite(2.45, .2, 1.75, .05), [0, 1.7, 0]); X.pose('#58b7a4', plaque([[-1.35, 0], [1.35, 0], [0, .78]], 1.8), [0, 1.78, 0]); X.pose('#fffaf0', plaque([[-1, 0], [1, 0], [0, .56]], .06), [0, 1.86, .9]);
    X.pop(); mob.pieces.push([p[0], p[1] + 2.62, p[2]]); X.pose(PAL.or, tube(.06, .08, 8), [p[0], p[1] + 2.24, p[2]], 0, [1, .3, 1]); prend(p[0], p[2], .9, 2.6, p[1], 'banque'); }
/** Repaire du raton : tente rapiécée et sacs de butin. */
function tente(X, p, ry, c1 = '#7a62b8', c2 = '#9a83d6', bx = 1.5, bz = .35) { X.push(p, ry);
    X.pose(c1, potier([[0, 2.25], [.12, 2.05], [.75, .95], [1.3, 0]], 8, true), V0); for (let i = 0; i < 8; i += 2) { const f = (i + .5) / 8 * TAU; X.push(V0, -f); X.pose(c2, plaque([[0, 0], [.5, 0], [.25, .1]], .03), [1.06, .02, -.25], [0, Math.PI / 2, 0]); X.pop(); }
    X.pose('#33264d', plaque([[-.46, 0], [.46, 0], [0, 1.25]], .1), [.12, .02, 1.02], [-.5, .1, 0]); X.pose('#ffb84a', boite(.36, .36, .04, .02), [-.62, .75, .62], [-.45, -.6, .2]); X.pose('#ff7f9e', boite(.3, .3, .04, .02), [.72, .9, .35], [-.45, .8, -.2]);
    X.pose(PAL.poteau, tube(.04, .05, 6), [0, 2.35, 0], 0, [1, .6, 1]); X.pose('#ff7f9e', plaque([[0, .2], [.55, 0], [0, -.2]], .03), [.02, 2.5, 0]);
    X.pop(); prend(p[0], p[2], 1, 2.7, p[1], 'tente');
  for (const [dx, dz, s] of [[0, 0, .5], [.3, -.25, .38]]) X.pose('#d9b27c', potier([[0, 1], [.12, .95], [.1, .82], [.42, .5], [.46, .2], [.3, 0]], 10), [p[0] + bx + dx, p[1], p[2] + bz + dz], 0, s * 1.1); X.pose(PAL.or, boule(7), [p[0] + bx - .15, p[1] + .06, p[2] + bz + .37], 0, [.24, .1, .24]); prend(p[0] + bx + .1, p[2] + bz - .05, .4, .6, p[1], 'butin'); }

function decor(X) {
  const h = hasard(2024), N = id => nodes[ANC[id]].p; let x, y, z;
  const bloc = (x, z, r, hh, nom, y) => prend(x, z, r, hh, y, nom);
  /* ---- arche de départ, derrière la case */
  [x, y, z] = N(0); y = NIV.S;
  for (const k of [-1, 1]) { X.pose(PAL.blanc, tube(.12, .15, 10), [x + 1.9 * k, y + 1.5, z - 1.15], 0, [1, 3, 1]); for (let i = 0; i < 4; i++) X.pose('#ff6b81', tube(.14, .15, 10), [x + 1.9 * k, y + .35 + i * .75, z - 1.15], 0, [1.06, .3, 1.06]); X.pose(PAL.or, boule(9), [x + 1.9 * k, y + 3.12, z - 1.15], 0, .36); bloc(x + 1.9 * k, z - 1.15, .2, 3.2, 'arche', y); }
  X.pose('#ff6b81', boite(3.7, .8, .14, .08), [x, y + 2.75, z - 1.15]); X.pose(PAL.blanc, boite(3.45, .58, .16, .05), [x, y + 2.75, z - 1.15]);
  /* ---- boutique, banque, repaire du raton */
  { const [a, , b] = N(3); etal(X, [a - .95, NIV.S, b - 2.65], .22); caisse(X, a - 2.8, b - 2.1, .5, .3); caisse(X, a - 2.85, b - 2.05, .36, .8, NIV.S + .5); bloc(a - 2.8, b - 2.1, .35, .9, 'caisses'); }
  { const [a, , b] = N(26); banque(X, [a - .5, NIV.S, b - 2.75], -.06); }
  { const [a, , b] = N(18); tente(X, [a - .35, NIV.H, b - 2.95], .25); }
  /* ---- hameau de la prairie */
  maison(X, [2.6, NIV.M, -1.1], .12, { toit: '#e8674f', toit2: '#d45540' }); bloc(2.6, -1.1, 1.15, 2.7, 'maison');
  maison(X, [6.72, NIV.M, -.55], -.3, { w: 1.5, h: 1.2, d: 1.3, mur: '#e6f0ff', toit: '#5b8fd9', toit2: '#4a7cc4' }); bloc(6.72, -.55, .95, 2.5, 'maison');
  maison(X, [-7.2, NIV.M, -.3], .3, { w: 1.5, h: 1.2, d: 1.3, mur: '#ffe9d6', toit: '#f0a43c', toit2: '#da8c28' }); bloc(-7.2, -.3, 1.05, 2.5, 'maison');
  { const p = [4.75, NIV.M, -1.2]; X.pose('#fbf1df', potier([[0, 2.75], [.56, 2.75], [.6, 2.6], [.86, 0]], 14), p); X.pose(PAL.pierre2, potier([[.86, .4], [.95, .35], [1, 0]], 14), p); X.pose('#e8674f', potier([[0, .85], [.12, .8], [.72, .06], [.66, 0]], 14), [p[0], p[1] + 2.72, p[2]]); X.pose('#a5562f', boite(.5, .85, .1, .03), [p[0], p[1] + .5, p[2] + .82], [-.1, 0, 0]); mobPoint(X, 'fenetre', [p[0], p[1] + 1.6, p[2] + .72], [.3, .36, .05]); X.pose(PAL.poteau, tube(.07, .07, 8), [p[0], p[1] + 2.35, p[2] + .75], [Math.PI / 2, 0, 0], [1, .5, 1]); mob.moulin = [p[0], p[1] + 2.35, p[2] + 1.02]; bloc(p[0], p[2], 1, 3.6, 'moulin'); }
  /* ---- phare sur son îlot */
  { const p = [-18.4, NIV.S, 11.2]; X.pose(PAL.pierre2, potier([[0, .3], [1, .3], [1.15, 0], [1.15, -.2]], 14, true), p); for (let i = 0; i < 5; i++) { const r = i => .78 - i * .075; X.pose(i % 2 ? '#fff7ea' : '#f0605a', potier([[0, .86], [r(i + 1), .86], [r(i), 0]], 16, true), [p[0], p[1] + .3 + i * .85, p[2]]); }
    const t = p[1] + 4.55; X.pose('#4b4668', tube(.62, .55, 14), [p[0], t + .06, p[2]], 0, [1, .16, 1]); for (let i = 0; i < 8; i++) X.pose('#4b4668', tube(.02, .02, 5), [p[0] + Math.cos(i / 8 * TAU) * .56, t + .3, p[2] + Math.sin(i / 8 * TAU) * .56], 0, [1, .35, 1]); X.pose('#4b4668', potier([[.55, .03], [.6, 0], [.55, -.03]], 16), [p[0], t + .48, p[2]]); X.pose('#f0605a', potier([[0, .55], [.1, .5], [.5, .08], [.44, 0]], 14), [p[0], t + .85, p[2]]); X.pose(PAL.or, boule(7), [p[0], t + 1.44, p[2]], 0, .16);
    X.pose('#7a4b2c', boite(.44, .8, .1, .03), [p[0] + .45, p[1] + .7, p[2] + .62], .63); mob.phare = [p[0], t + .5, p[2]]; bloc(p[0], p[2], 1.1, 6, 'phare', NIV.S); }
  /* ---- fort de tonneaux du Baron */
  { const [a, , b] = N(16), q = [a - .1, NIV.H, b - 2.3]; if (sol(q[0], q[2]) === NIV.H) { baril(X, q[0] - .5, q[2], NIV.H, '#c4473f'); baril(X, q[0] + .08, q[2] - .1, NIV.H, '#c4473f'); baril(X, q[0] - .2, q[2] - .05, NIV.H + .62, '#c4473f'); X.pose('#2f2640', boule(10), [q[0] + .6, NIV.H + .28, q[2] + .15], 0, .56); X.pose('#e9dcc0', tube(.03, .03, 5), [q[0] + .68, NIV.H + .62, q[2] + .15], [0, 0, -.4], [1, .22, 1]); mob.meche = [q[0] + .73, NIV.H + .74, q[2] + .15]; bloc(q[0], q[2], .85, 1.3, 'fort', NIV.H); } }
  /* ---- cascade : gueule de pierre dans la falaise */
  { const yy = NIV.H; for (const k of [-1, 1]) { X.pose('#8f7a86', roche(1 + (k > 0)), [-2 + 1.35 * k, yy - .5, -4.15], k, [1, 1.7, 1.1]); X.pose('#a08a95', roche(3), [-2 + 1.55 * k, yy - 2, -4], k * 2, [1.1, 1.6, 1]); X.pose('#8f7a86', roche(4), [-2 + 1.5 * k, .15, -3.3], k * 2, [1.1, .9, 1]); } X.pose('#a08a95', roche(2), [-2, yy + .22, -4.15], .4, [2.9, .75, 1.15]); X.pose('#3a2c44', boite(2, 1.1, .3, .1), [-2, yy - .5, -4.5]); for (const [dx, dy, s] of [[-1, .55, .5], [.9, .6, .45], [0, .62, .4]]) X.pose(PAL.boisL, boule(8), [-2 + dx, yy + dy, -4], 0, [s * 1.6, s, s * 1.2]); }
  /* ---- plage : parasols, serviettes, château, planches, barque */
  const parasol = (x, z, c) => { const y = NIV.S; X.pose(PAL.blanc, tube(.035, .035, 6), [x, y + .85, z], [0, 0, .12], [1, 1.7, 1]); for (let i = 0; i < 10; i++) X.pose(i % 2 ? PAL.blanc : c, une('para' + i, () => { const g = vide(), P = [[0, .42], [.45, .34], [.8, .16], [1, 0]]; P.forEach(([r, yy], j) => { for (const k of [0, 1]) { const f = (i + k) / 10 * TAU; pt(g, [Math.cos(f) * r, yy, Math.sin(f) * r], nrm([Math.cos(f) * r * .6, 1, Math.sin(f) * r * .6])); } if (j) { const a = j * 2; g.idx.push(a - 2, a - 1, a + 1, a - 2, a + 1, a); } }); return g; }), [x - .1, y + 1.55, z], [0, 0, .12]); };
  const serviette = (x, z, r, c) => { X.pose(c, boite(.72, .05, 1.35, .02), [x, NIV.S + .03, z], r); for (const k of [-.4, .4]) X.pose(PAL.blanc, boite(.73, .055, .16, .02), [x + Math.sin(r) * k, NIV.S + .03, z + Math.cos(r) * k], r); };
  
  parasol(2.4, 8.4, '#4fb7d9'); bloc(2.4, 8.4, .9, 1.95, 'parasol'); serviette(1.3, 8.9, .3, '#ff7fa8'); bloc(1.3, 8.9, .5, .1, 'serviette');
  { const p = [2.6, 13.05]; for (const [dx, dz, s, hh] of [[0, 0, .3, .5], [-.35, .1, .2, .36], [.35, .08, .2, .36], [0, .3, .17, .26]]) { X.pose('#f5dca4', tube(.42, .5, 10), [p[0] + dx, NIV.S + hh / 2 - .03, p[1] + dz], 0, [s * 1.3, hh, s * 1.3]); X.pose('#e2bf80', cone(10), [p[0] + dx, NIV.S + hh + .07, p[1] + dz], 0, [s * 1.4, .2, s * 1.4]); } X.pose('#ff5a5f', plaque([[0, .07], [.2, 0], [0, -.07]], .02), [p[0], NIV.S + .82, p[1]]); X.pose(PAL.poteau, tube(.012, .012, 4), [p[0], NIV.S + .74, p[1]], 0, [1, .3, 1]); bloc(p[0], p[1], .5, .7, 'château'); }
  for (const [xx, c, r] of [[-6.95, '#5bb8e8', -.12], [-7.5, '#ffb84a', .1]]) { X.pose(c, potier([[0, .5], [.26, .3], [.34, -.05], [.26, -.38], [0, -.5]], 14), [xx, NIV.S + .85, 7], [0, 0, r], [.95, 1.9, .14]); X.pose(PAL.blanc, boite(.07, 1.5, .15, .02), [xx, NIV.S + .85, 7], [0, 0, r]); } bloc(-7.22, 7, .6, 1.8, 'planches');
  /* ---- champ de tulipes du pré */
  for (let j = 0; j < 3; j++) { const z = 4.35 + j * .56; X.pose('#8a6248', boite(3.7, .1, .36, .05), [3.9, NIV.M + .02, z]); for (let i = 0; i < 15; i++) { const xx = 2.2 + i * .243 + (h() - .5) * .06, c = ['#ff5f7e', '#ffd04a', '#c79bff'][j], H2 = .3 + h() * .07; X.pose('#4d9a48', tube(.02, .025, 4), [xx, NIV.M + H2 / 2, z], 0, [1, H2, 1]); X.pose('#5cae52', plaque([[-.04, 0], [.04, 0], [0, .26]], .02), [xx + .04, NIV.M + .04, z], [0, h(), -.3]); X.pose(c, potier([[0, .1], [.05, .13], [.085, .02], [.05, -.07], [0, -.08]], 6), [xx, NIV.M + H2 + .05, z]); } for (let i = 0; i < 5; i++) bloc(2.4 + i * .75, z, .36, .5, 'tulipes', NIV.M); }
  { const p = [6.15, NIV.M, 4.7]; X.pose(PAL.poteau, tube(.05, .06, 6), [p[0], p[1] + .55, p[2]], 0, [1, 1.1, 1]); X.pose(PAL.poteau, tube(.04, .04, 6), [p[0], p[1] + .85, p[2]], [0, 0, Math.PI / 2], [1, 1, 1]); X.pose('#5b8fd9', boite(.46, .5, .26, .08), [p[0], p[1] + .75, p[2]]); X.pose('#e9c98a', boule(9), [p[0], p[1] + 1.22, p[2]], 0, .4); X.pose('#d9a24a', potier([[0, .26], [.14, .2], [.16, .03], [.36, 0]], 12), [p[0], p[1] + 1.36, p[2]], [0, 0, .15]); for (const k of [-1, 1]) { X.pose('#2a1a2a', boule(5), [p[0] + .08 * k, p[1] + 1.25, p[2] + .18], 0, .06); X.pose('#e9c98a', boule(6), [p[0] + .52 * k, p[1] + .85, p[2]], 0, .16); } X.pose('#33304a', boule(7), [p[0] + .5, p[1] + 1, p[2]], 0, [.16, .16, .3]); X.pose('#ff9d3b', cone(5), [p[0] + .5, p[1] + 1.02, p[2] + .2], [Math.PI / 2, 0, 0], [.05, .12, .05]); bloc(p[0], p[2], .45, 1.5, 'épouvantail'); }
  /* ---- grotte à cristaux */
  { const p = [-5.75, NIV.M, -3.05]; X.push(p, .35); X.pose('#241a38', potier([[0, 1.5], [.5, 1.35], [.78, .8], [.8, 0]], 12), [0, 0, 0], 0, [1, 1, .5]); for (let i = 0; i < 7; i++) { const a = i / 6 * Math.PI; X.pose(i % 2 ? '#a97763' : '#8f6654', roche(i % 6), [Math.cos(a) * .92, Math.sin(a) * 1.5 + .08, .22], i, [.62, .6, .62]); } for (const [x, yy, z, c, s, q] of [[-.35, 0, .48, '#b58cff', .75, .25], [-.12, 0, .55, '#7fe3ff', .5, -.1], [.3, 0, .5, '#ff9be8', .62, -.3], [.52, 0, .62, '#7fe3ff', .36, -.5], [-.6, 0, .66, '#ff9be8', .34, .5]]) X.pose(c, potier([[0, 1], [.16, .72], [.18, 0]], 5, true), [x, yy, z], [.15, 0, q], s, 'g'); X.pop(); mob.grotte = [p[0] + .2, p[1] + .6, p[2] + .7]; bloc(p[0] + .1, p[2] + .25, .95, 1.6, 'grotte', NIV.M); }
  /* ---- guirlandes du hameau */
  guirlande(X, [3.3, NIV.M + 2.15, -.35], [4.4, NIV.M + 2.75, -.45], .3, 6); guirlande(X, [5.2, NIV.M + 2.75, -.45], [6.3, NIV.M + 1.95, -.1], .35, 6); guirlande(X, [1.05, NIV.M + 1.9, -.4], [2, NIV.M + 2.1, -.35], .25, 5); X.pose(PAL.poteau, tube(.05, .06, 7), [1.05, NIV.M + .95, -.4], 0, [1, 1.9, 1]); bloc(1.05, -.4, .15, 1.9, 'poteau');
  /* ---- croix du trésor */
  { const p = [9.6, NIV.S + .04, 11.75]; if (!bloque(p[0], p[2], .5)) { for (const k of [-1, 1]) X.pose('#e8574f', boite(.16, .05, .9, .02), p, k * .78); X.pose(PAL.poteau, tube(.03, .03, 6), [p[0] + .55, p[1] + .45, p[2] - .2], [0, 0, -.2], [1, .9, 1]); X.pose('#8e8aa6', plaque([[-.13, 0], [.13, 0], [.13, -.2], [0, -.32], [-.13, -.2]], .04), [p[0] + .46, p[1] + .1, p[2] - .2], [0, 0, -.2]); bloc(p[0], p[2], .5, .8, 'trésor'); } }
  /* ---- lampadaires le long du chemin, clôtures du pré */
  for (const [i, dx, dz] of [[2, .1, -1.3], [24, .95, -.95], [29, 0, -1.35], [33, .2, -1.35], [10, 1.15, .6], [17, -.3, -1.4], [6, 1.25, .1], [21, 1, -.95], [31, .1, -1.35], [23, -.2, -1.35], [4, 1.3, .1]]) { const [a, , b] = N(i); if (!bloque(a + dx, b + dz, .12) && sol(a + dx, b + dz) > .3 && cache({ x: a + dx, z: b + dz, r: .4, y: sol(a + dx, b + dz), h: 2.7 }) == null) lampadaire(X, a + dx, b + dz); }
  /* ---- palmiers, arbres, rochers, fleurs : semés sans gêner */
  const semer = (n, y, r, hh, f, zone, e = 40) => { let ok = 0; for (let k = 0; k < n * e && ok < n; k++) { const x = lerp(zone[0], zone[1], h()), z = lerp(zone[2], zone[3], h()); if (auBord(x, z) < r + .28 || Math.abs(sol(x, z) - y) > .01 || bloque(x, z, r)) continue; const o = { x, z, r, y, h: hh }; if (hh > .5 && cache(o) != null) continue; if (hh > 2.7 && (Math.hypot(x - 1, z - 10) < 4.2 || cache({ x, z, r: 1.7, y: y + 2.2, h: 1.4 }) != null)) continue; f(x, z, y, h); pris.push({ ...o, nom: 'semis' }); ok++; } return ok; };
  const arbre = k => (x, z, y, h) => { const s = k === 'palme' ? .95 + h() * .3 : .72 + h() * .34, a = h() * TAU;
    if (k === 'palme') { const px = Math.cos(a) * .55, pz = Math.sin(a) * .55, H2 = 2.5 * s; for (let i = 0; i < 7; i++) { const t = i / 7; X.pose(i % 2 ? '#b98352' : '#a8744a', tube(.4, .5, 8), [x + px * t * t, y + H2 * (t + .07), z + pz * t * t], [pz * t * .5, 0, -px * t * .5], [.3 - t * .08, H2 / 6.6, .3 - t * .08]); } mob.arbres.push({ k, p: [x + px, y + H2, z + pz], s, a }); X.pose(PAL.sable, boule(8), [x, y, z], 0, [.8, .22, .8]); }
    else { X.pose(k === 'rose' ? '#7d4f45' : PAL.tronc, potier(k === 'jungle' ? [[.12, 1.7], [.13, .6], [.3, 0]] : [[.1, 1.1], [.11, .5], [.2, 0]], 8), [x, y, z], a, s); mob.arbres.push({ k, p: [x, y, z], s, a }); if (k === 'rose') mob.cerisiers.push([x, y, z]); } };
  semer(5, NIV.S, .42, 3.2, arbre('palme'), [-11, 11.6, 7, 13.6]); semer(2, NIV.S, .4, 3.2, arbre('palme'), [10.5, 12, -1, 8]); semer(1, NIV.S, .3, 2.8, arbre('palme'), [-15.6, -12.9, 7.2, 9.7]);
  semer(3, NIV.M, .62, 2.1, arbre('rose'), [-1, 9, -3, 1.5]); semer(3, NIV.M, .62, 2.1, arbre('rose'), [-9, -4, -3, 7]); semer(6, NIV.M, .62, 2.1, arbre('rond'), [-10, 11, -3, 7]);
  semer(5, NIV.H, .6, 2.4, arbre('sombre'), [5, 11, -10, -2]); semer(12, NIV.H, .6, 2.6, arbre('pin'), [4, 11, -16, -2]); semer(5, NIV.H, .6, 2.6, arbre('pinDore'), [-11, -4, -16, -2]); semer(9, NIV.H, .6, 2.6, arbre('pin'), [-11, -3, -18, -2]); semer(4, NIV.H, .6, 2.4, arbre('sombre'), [-11, -5, -10, -1.5]);
  semer(4, NIV.M, .6, 2.6, arbre('pin'), [-9, 9, -18, -9]);
  for (const [k, pas2, y] of [['T', 3, NIV.H], ['H', 4, NIV.M]]) { const q = contours()[k], n = dehors(q); // falaise nord : petits sapins et buissons sur les corniches
    for (let i = 0; i < q.length; i += pas2) { const d = .5 + h() * .1, x = q[i][0] + n[i][0] * d, z = q[i][1] + n[i][1] * d; if (z > -9 || auChemin(x, z) < 1.7 || Math.abs(sol(x, z) - y) > .01 || pris.some(o => Math.hypot(o.x - x, o.z - z) < o.r + .3)) continue; const s = .6 + h() * .35;
      if (h() < .62) { X.pose(PAL.tronc, tube(.08, .1, 6), [x, y + .2 * s, z], 0, [1, .6 * s, 1]); X.pose(['#e0893c', '#3b8f63', '#2f7d5a', '#4fa36e'][h() * 4 | 0], potier([[0, 2.3], [.42, 1.4], [.3, 1.36], [.66, .72], [.5, .68], [.86, .1], [0, .2]], 9, true), [x, y + .2 * s, z], h(), [s * .62, s * .85, s * .62]); }
      else { X.pose('#66b86f', boule(8), [x, y + .16, z], 0, [.62 * s, .55 * s, .62 * s]); X.pose(['#ff8fb8', '#ffe27a', '#ffffff'][h() * 3 | 0], boule(5), [x + n[i][0] * .2, y + .32, z + n[i][1] * .2], 0, .13); } } }
  semer(5, NIV.H, .4, 1.1, (x, z, y, h) => { const s = .7 + h() * .5; X.pose('#fff3dc', potier([[.12, .6], [.13, .3], [.2, 0]], 9), [x, y, z], 0, s); X.pose('#ef5b52', potier([[0, .42], [.3, .34], [.48, .1], [.46, 0], [0, .02]], 12), [x, y + .52 * s, z], 0, s); for (let i = 0; i < 6; i++) { const a = i * 1.05; X.pose('#fff7ea', boule(6), [x + Math.cos(a) * .32 * s, y + (.52 + .28) * s, z + Math.sin(a) * .32 * s], 0, [.13 * s, .07 * s, .13 * s]); } }, [4.5, 11, -9.5, -1.6]);
  const buisson = (x, z, y, h) => { const c = y > 3 ? ['#4f9f62', '#66b86f'] : ['#69b757', '#86cf66'], s = .55 + h() * .3; for (const [dx, dz, k] of [[0, 0, 1], [.32, .08, .75], [-.3, .05, .7]]) X.pose(k === 1 ? c[0] : c[1], boule(8), [x + dx * s, y + .2 * s * k + .05, z + dz * s], 0, [s * k, s * k * .82, s * k]); if (h() < .6) { const f = ['#ff8fb8', '#ffe27a', '#ffffff'][h() * 3 | 0]; for (let i = 0; i < 6; i++) { const a = h() * TAU, r = h() * .4; X.pose(f, boule(5), [x + Math.cos(a) * r * s, y + (.52 - r * .5) * s + .05, z + Math.sin(a) * r * s + .08], 0, .1); } } };
  semer(12, NIV.M, .3, .5, buisson, [-10, 10, -18.5, -7]); semer(8, NIV.H, .3, .5, buisson, [-9, 9, -18, -9]); semer(16, NIV.M, .34, .5, buisson, [-11, 11, -4, 7]); semer(14, NIV.H, .34, .5, buisson, [-11, 11, -10, -1.4]);
  const fleurs = (x, z, y, h) => { const c = ['#ff7fa8', '#ffd84d', '#ffffff', '#b79bff', '#ff9d5a'][h() * 5 | 0]; for (let i = 0; i < 6; i++) { const a = h() * TAU, r = .08 + h() * .3, X2 = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, H2 = .16 + h() * .12; X.pose('#4d9a48', tube(.02, .02, 4), [X2, y + H2 / 2, Z], 0, [1, H2, 1]); X.pose(c, potier([[0, .03], [.07, .05], [.085, 0], [0, -.04]], 7), [X2, y + H2, Z], [.3, 0, 0]); X.pose(c === '#ffd84d' ? '#ff9d3b' : '#ffd84d', boule(5), [X2, y + H2 + .035, Z + .01], 0, .06); } };
  semer(34, NIV.M, .24, .2, fleurs, [-11, 11, -4, 7]); semer(12, NIV.H, .24, .2, fleurs, [-11, 11, -10, -1.4]);
  const herbe = (x, z, y, h) => { const c = y > 3 ? '#74c878' : '#a4dc72'; for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + h(); X.pose(c, plaque([[-.035, 0], [.035, 0], [0, .3]], .02), [x + Math.cos(a) * .07, y, z + Math.sin(a) * .07], [.35 * Math.sin(a), h() * 3, -.35 * Math.cos(a)]); } };
  semer(46, NIV.M, .12, .2, herbe, [-11, 11, -4, 7]); semer(30, NIV.H, .12, .2, herbe, [-11, 11, -10, -1.4]);
  semer(7, NIV.M, .3, .45, (x, z, y, h) => { const s = .4 + h() * .25; X.pose('#b9b4c4', roche(h() * 6 | 0), [x, y + s * .25, z], h() * 6, [s, s * .8, s]); X.pose('#a19bb0', roche(h() * 6 | 0), [x + s * .6, y + s * .1, z + .1], h() * 6, s * .5); }, [-11, 11, -4, 7]);
  semer(16, NIV.T, .3, .5, (x, z, y, h) => { const s = .4 + h() * .45; X.pose(PAL.basalte[h() * 3 | 0], roche(h() * 6 | 0), [x, y + s * .2, z], h() * 6, [s, s * .9, s]); }, [-6, 6, -16, -4.6]);
  semer(5, NIV.T, .3, .4, (x, z, y, h) => { for (let i = 0; i < 3; i++) X.pose(i % 2 ? '#ffb35c' : '#ff7d4d', cone(5), [x + (i - 1) * .14, y + .2, z + (i % 2) * .1], [0, 0, (1 - i) * .3], [.16, .55 - Math.abs(i - 1) * .15, .16]); }, [-4, 4, -8, -4.6]); // cristaux de feu
  semer(8, NIV.S, .22, .25, (x, z, y, h) => { const c = ['#ff9d7a', '#ffd3b8', '#ff8fb8'][h() * 3 | 0]; if (h() < .5) X.pose(c, plaque(Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? .1 : .24, a = i / 10 * TAU; return [Math.cos(a) * r, Math.sin(a) * r]; }), .07), [x, y + .04, z], [Math.PI / 2, 0, h()]); else { X.pose(c, cone(8), [x, y + .06, z], [1.4, h() * 6, 0], [.18, .3, .18]); } }, [-10, 11.5, 7, 13.7]);
  semer(6, NIV.S, .28, .4, (x, z, y, h) => { const s = .35 + h() * .3; X.pose('#b9b0b8', roche(h() * 6 | 0), [x, y + s * .15, z], h() * 6, [s, s * .75, s]); }, [-11, 12, 5, 13.6]);
  semer(3, NIV.S, .3, .3, (x, z, y, h) => { for (let i = 0; i < 7; i++) X.pose('#8fbf6a', plaque([[-.03, 0], [.03, 0], [0, .5]], .02), [x + (h() - .5) * .25, y, z + (h() - .5) * .25], [(h() - .5) * .8, h() * 3, (h() - .5) * .8]); }, [-10, 12, 6.5, 12]);
  semer(4, NIV.M, .55, .8, (x, z, y, h) => mob.moutons.push([x, y, z, h() * TAU]), [-1, 9, 3, 6.6]); semer(2, NIV.S, .5, .3, (x, z, y) => mob.crabes.push([x, y, z]), [-9, 11, 8, 13.5]);
  for (const o of pris.filter(o => o.nom === 'semis' && o.r === .24).filter((_, i) => i % 6 === 2)) mob.papillons.push([o.x, o.y, o.z]);
  outils = { h, bloc, semer, arbre, buisson, fleurs, herbe };
  /* ---- îlots au loin */
  for (const [x, z, s] of [[-38, -40, 1.6], [28, -50, 2], [58, 10, 1.5], [-52, 14, 1.8], [22, 48, 1.5], [-22, 52, 1.2]]) { X.pose(PAL.sable, boule(12), [x, 0, z], 0, [6 * s, 1.1 * s, 4.6 * s]); X.pose(PAL.pre, boule(12), [x, .3 * s, z], 0, [4.4 * s, 1.7 * s, 3.2 * s]); X.pose(PAL.roc[0], roche(1), [x - s, .9 * s, z - .4 * s], x, [2 * s, 2.6 * s, 2 * s]); for (const [a, b, q] of [[1, .3, 1.1], [1.7, -.3, .8], [-.2, .9, .8]]) { X.pose(PAL.tronc, tube(.4, .5, 7), [x + a * s, 1.9 * s, z + b * s], [0, 0, -.12], [.24 * s, 2.4 * s * q, .24 * s]); for (let i = 0; i < 7; i++) X.pose('#4aa85c', feuille(1.75, .3, 1.25), [x + (a + .14) * s, (1.9 + 1.2 * q) * s, z + b * s], i / 7 * TAU, s * .9); } }
  /* ---- rochers en mer */
  for (const [x, z, s] of [[38.5, 9, 1.3], [39.4, 8.2, .8], [-31.5, -9, 1.6], [-32.4, -8, 1], [12.4, -17, 1.6], [37.5, -13, 1.3], [7, 17, .8], [-5, -21.5, 1.6], [-9.2, 14.6, .7]]) { X.pose(PAL.basalte[1], roche(2), [x, .1, z], x, [s, s * 1.2, s]); X.pose('#8fbf6a', boule(7), [x, s * .55, z], 0, [s * .55, s * .18, s * .55]); mob.ecueils.push([x, z, s]); }
}
/* ================================================================ l'est : port, foire, jungle et temple de la grenouille */
function batirEst(X) {
  const N = i => nodes[EST[i]].p, bloc = (x, z, r, hh, nom, y) => prend(x, z, r, hh, y, nom);
  { const [a, , b] = N(3); banque(X, [a - .5, NIV.S, b - 2.75], -.06); }
  { const [a, , b] = N(11); etal(X, [a + 2.45, NIV.M, b - .55], -.3, '#3fb8c9'); }
  { const [a, , b] = N(24); tente(X, [a + 2.45, NIV.M, b - .45], -.2, '#e08a3c', '#f2ab62', -.1, -1.45); }
  /* ---- port : maisons, caisses, quai de pierre, grue */
  maison(X, [23.5, NIV.S, 8.25], .08, { w: 1.5, h: 1.25, d: 1.05, mur: '#ffd9c2', toit: '#4f8fc4', toit2: '#417cae' }); bloc(23.5, 8.25, .95, 2.4, 'maison du port');
  { const q = contours().Se, n = dehors(q); q.forEach((p, i) => { if (i % 3 || p[1] < 8.8 || p[0] < 16 || p[0] > 34.5) return; const ry = Math.atan2(n[i][0], n[i][1]), d = .45; X.pose(i % 2 ? '#b9b3a8' : '#cbc4b6', boite(1.12, .95, .62, .07), [p[0] - n[i][0] * d, .2, p[1] - n[i][1] * d], ry); if (i % 9 === 0) { X.pose('#4b4668', potier([[0, .34], [.17, .32], [.17, .24], [.1, .2], [.13, 0]], 10), [p[0] - n[i][0] * .5, .66, p[1] - n[i][1] * .5]); } }); }
  for (const [x, z, s, r] of [[25.7, 7.7, .62, .2], [26.35, 7.75, .5, .7], [25.95, 7.75, .42, 0]]) caisse(X, x, z, s, r, NIV.S + (s === .42 ? .62 : 0)); bloc(26, 7.7, .6, 1.05, 'caisses');
  baril(X, 22.55, 7.45); baril(X, 22.3, 7.1, NIV.S, '#4fa9a0'); bloc(22.42, 7.28, .3, .7, 'tonneaux');
  { const x = 33.4, z = 8.9, y = NIV.S; X.pose('#f2b33d', boite(1.1, .5, 1.1, .08), [x, y + .25, z]); for (const a of [-1, 1]) for (const b of [-1, 1]) X.pose('#f2b33d', tube(.05, .06, 6), [x + a * .28, y + 2, z + b * .28], 0, [1, 3.2, 1]); for (let i = 0; i < 5; i++) X.pose('#e09c28', boite(.6, .06, .6, .02), [x, y + .8 + i * .65, z]); X.pose('#e8674f', boite(.9, .7, .8, .1), [x, y + 3.75, z]); X.pose('#9ad8ef', boite(.5, .35, .1, .03), [x, y + 3.8, z + .4]); X.pose('#f2b33d', boite(3.6, .16, .3, .04), [x + 1.1, y + 4.2, z], .5); mob.grue = [x + 1.1 + 1.5 * Math.cos(.5), y + 4.1, z - 1.5 * Math.sin(.5)]; bloc(x, z, .7, 4.4, 'grue'); }
  /* ---- foire : grande roue, manège, chapiteau, kiosques, guirlandes */
  { const [x, z] = [25.1, 1.1], y = NIV.M; mob.roue = [x, y + 3.25, z]; for (const k of [-1, 1]) for (const a of [-1, 1]) X.pose('#f6f0ff', tube(.07, .09, 7), [x + a * .62, y + 1.62, z + k * .42], [0, 0, a * .365], [1, 3.5, 1]); X.pose('#7c5cff', boite(2.6, .22, 1.5, .08), [x, y + .1, z]); X.pose(PAL.or, tube(.16, .16, 12), [x, y + 3.25, z], [Math.PI / 2, 0, 0], [1, 1.05, 1]); bloc(x, z, 1.5, 1.2, 'grande roue'); for (const k of [-1.6, 1.6]) bloc(x + k, z, .8, 5.9, 'grande roue', y + .9); }
  { const [x, z] = [28.1, -1.3], y = NIV.M; X.pose('#ff8fb8', tube(1.2, 1.28, 20), [x, y + .1, z], 0, [1, .22, 1]); X.pose(PAL.or, tube(.16, .2, 12), [x, y + 1.1, z], 0, [1, 2, 1]); for (let i = 0; i < 12; i++) X.pose(i % 2 ? '#fff7ea' : '#ff5f86', une('dais' + i, () => { const g = vide(), P = [[0, .85], [.55, .45], [1.38, .1], [1.38, -.14]]; P.forEach(([r, yy], j) => { for (const k of [0, 1]) { const f = (i + k) / 12 * TAU; pt(g, [Math.cos(f) * r, yy, Math.sin(f) * r], nrm([Math.cos(f), j > 1 ? .2 : 1.2, Math.sin(f)])); } if (j) { const a = j * 2; g.idx.push(a - 2, a - 1, a + 1, a - 2, a + 1, a); } }); return g; }), [x, y + 2.15, z]); X.pose(PAL.or, boule(8), [x, y + 3.05, z], 0, .24); mob.manege = [x, y + .22, z]; bloc(x, z, 1.25, 3.1, 'manège'); }
  { const [x, z] = [33.5, 5.1], y = NIV.S; for (let i = 0; i < 14; i++) X.pose(i % 2 ? '#fff7ea' : '#5b8fd9', une('chap' + i, () => { const g = vide(), P = [[0, 3.1], [.35, 2.5], [1.65, 1.5], [1.72, 1.3], [1.5, 1.28], [1.5, 0]]; P.forEach(([r, yy], j) => { for (const k of [0, 1]) { const f = (i + k) / 14 * TAU; pt(g, [Math.cos(f) * r, yy, Math.sin(f) * r], nrm([Math.cos(f), j < 3 ? 1 : .1, Math.sin(f)])); } if (j) { const a = j * 2; g.idx.push(a - 2, a - 1, a + 1, a - 2, a + 1, a); } }); return g; }), [x, y, z]); X.pose('#33264d', plaque([[-.36, 0], [.36, 0], [0, 1.1]], .1), [x - .62, y, z + 1.4], -.42); X.pose('#ff5f86', plaque([[0, .16], [.5, 0], [0, -.16]], .03), [x + .03, y + 3.35, z]); X.pose(PAL.poteau, tube(.03, .03, 5), [x, y + 3.3, z], 0, [1, .6, 1]); bloc(x, z, 1.65, 3.4, 'chapiteau'); }
  for (const [x, z, c, g] of [[20.75, 2.6, '#ffb52e', '#ff8ac2'], [22.7, -2.05, '#58b7a4', '#ffd84d']]) { const y = NIV.M; X.pose(c, boite(.95, .75, .6, .06), [x, y + .38, z]); X.pose('#fff3dc', boite(1.1, .08, .78, .03), [x, y + .78, z]); for (const k of [-1, 1]) X.pose(PAL.blanc, tube(.03, .03, 6), [x + .46 * k, y + 1.1, z + .25], 0, [1, .7, 1]); X.pose(c, potier([[0, .5], [.12, .42], [.72, .06], [.68, 0]], 4, true), [x, y + 1.42, z], Math.PI / 4); for (let i = 0; i < 3; i++) { X.pose('#f0c890', cone(6), [x - .28 + i * .28, y + .95, z + .1], [Math.PI, 0, 0], [.1, .24, .1]); X.pose(i % 2 ? '#8fd3ff' : g, boule(8), [x - .28 + i * .28, y + 1.12, z + .1], 0, .2); } bloc(x, z, .62, 1.9, 'kiosque'); }
  guirlande(X, [20.75, NIV.M + 1.95, 2.6], [24.2, NIV.M + 3.2, 1.55], .5, 8); guirlande(X, [26, NIV.M + 3.2, 1.55], [28.1, NIV.M + 2.9, -.1], .45, 7);
  /* ---- temple de la grenouille dorée */
  { const x = 24.7, z = -14.7, y = NIV.T; for (let i = 0; i < 4; i++) { const w = 4.7 - i * .95; X.pose(i % 2 ? '#c9bd96' : '#b8ab85', boite(+w.toFixed(2), .82, +w.toFixed(2), .08), [x, y + .4 + i * .8, z]); X.pose('#8fae6a', boite(+(w * .3).toFixed(2), .1, .3, .04), [x - w * .28, y + .83 + i * .8, z + w / 2 - .12]); for (const k of [-1, 1]) X.pose('#a3966f', boite(.34, .34, .1, .04), [x + k * w * .34, y + .42 + i * .8, z + w / 2 + .02]); }
    for (let i = 0; i < 9; i++) X.pose(i % 2 ? '#d9cda6' : '#c9bd96', boite(1.1, .36, .34, .04), [x, y + .1 + i * .36, z + 2.62 - i * .19]);
    const h = y + 3.2; X.pose('#2c2440', boite(1.1, 1, .3, .05), [x, h + .5, z + .42]); for (const k of [-1, 1]) X.pose('#c9bd96', tube(.15, .18, 8), [x + .68 * k, h + .55, z + .6], 0, [1, 1.1, 1]); X.pose('#b8ab85', boite(1.75, 1, 1.1, .06), [x, h + .5, z - .2]); X.pose('#d9cda6', boite(2.1, .26, 1.8, .08), [x, h + 1.2, z + .05]);
    const f = [x, h + 1.32, z + .1]; X.push(f, 0, 1.15); X.pose('#f2c033', boule(12), [0, .42, 0], 0, [1.05, .8, .9]); X.pose('#ffe08a', boule(10), [0, .34, .16], 0, [.78, .56, .7]); for (const k of [-1, 1]) { X.pose('#f2c033', boule(9), [.3 * k, .84, .12], 0, .36); X.pose('#7dffb0', boule(8), [.3 * k, .88, .25], 0, .22, 'g'); X.pose('#f2c033', boule(9), [.5 * k, .16, .1], [0, .4 * k, 0], [.36, .34, .62]); X.pose('#f2c033', boule(7), [.42 * k, .06, .46], 0, [.3, .12, .26]); } X.pose('#a8741c', boite(.62, .05, .06, .02), [0, .46, .47]); X.pop();
    bloc(x, z, 2.45, 5.8, 'temple', y); for (const k of [-1, 1]) { const q = [x + 2.75 * k, y, z + 2.2]; X.pose('#8c8468', potier([[0, 1.1], [.26, 1.1], [.2, .9], [.13, .8], [.15, .1], [.24, 0]], 8), q); mob.torches.push([q[0], q[1] + 1.2, q[2]]); bloc(q[0], q[2], .25, 1.5, 'torche', y); } }
  for (const [x, z, h2, c] of [[32.6, -6.6, 1.5, 0], [33, -8, .8, 1], [18, -11.2, 1.3, 0], [31.4, -11.2, 1.7, 0]]) { const y = sol(x, z); X.pose('#b8ab85', tube(.24, .28, 9), [x, y + h2 / 2, z], c ? [0, 0, .12] : 0, [1, h2, 1]); X.pose('#d9cda6', boite(.72, .2, .72, .05), [x, y + .06, z], .2); if (!c) X.pose('#d9cda6', boite(.7, .2, .7, .05), [x, y + h2, z], .1); X.pose('#6fae5c', boule(7), [x + .14, y + h2 * .7, z + .18], 0, [.3, .5, .2]); bloc(x, z, .4, h2, 'colonne', y); }
}
function semerEst(X) {
  const { h, semer, arbre, buisson, fleurs, herbe } = outils, zoneH = [16.5, 34.5, -17.5, -2.8], zoneM = [15.5, 35.4, -3, 6.8];
  for (const [i, a, b] of [[4, .2, -1.35], [6, .3, -1.35], [9, 1.3, .2], [23, -1.25, 0], [12, 1.3, .1]]) { const p = nodes[EST[i]].p; lampeSi(X, p[0] + a, p[2] + b); }
  { const p = nodes[FOIRE[2]].p; lampeSi(X, p[0] - .1, p[2] - 1.35); }
  semer(3, NIV.S, .42, 3.2, arbre('palme'), [30, 36, 3, 10]); semer(2, NIV.S, .4, 3.2, arbre('palme'), [15, 17, -14, 9]);
  semer(9, NIV.H, .55, 3.2, arbre('palme'), zoneH); semer(15, NIV.H, .6, 2.9, arbre('jungle'), zoneH); semer(4, NIV.T, .5, 2.9, arbre('jungle'), [19, 31, -17, -11]);
  const fougere = (x, z, y, h) => { const n = 7, s = .5 + h() * .3; for (let i = 0; i < n; i++) X.pose(i % 2 ? '#7fd06a' : '#4fb05a', feuille(1.1, .17, .7), [x, y + .04, z], i / n * TAU + h(), s); };
  const geante = (x, z, y, h) => { const c = ['#ff6fa0', '#ff9a4a', '#c78bff'][h() * 3 | 0], s = .75 + h() * .35; X.pose('#3f8f4a', tube(.04, .06, 6), [x, y + .4 * s, z], 0, [1, .8 * s, 1]); for (let i = 0; i < 6; i++) X.pose(c, boule(8), [x + Math.cos(i * 1.05) * .24 * s, y + .84 * s, z + Math.sin(i * 1.05) * .24 * s], [0, -i * 1.05, .35], [.4 * s, .12 * s, .26 * s]); X.pose('#ffe27a', boule(8), [x, y + .89 * s, z], 0, .24 * s); for (const k of [0, 2.4]) X.pose('#5cbf5e', feuille(.7, .15, .5), [x, y + .03, z], k + h(), s); };
  semer(16, NIV.H, .36, .55, fougere, zoneH); semer(9, NIV.H, .34, .95, geante, zoneH); semer(4, NIV.T, .32, .5, fougere, [19.5, 30.5, -17, -9.8]); semer(12, NIV.H, .34, .5, buisson, zoneH); semer(24, NIV.H, .12, .2, herbe, zoneH);
  semer(4, NIV.M, .6, 2.1, arbre('rond'), zoneM); semer(10, NIV.M, .34, .5, buisson, zoneM); semer(20, NIV.M, .24, .2, fleurs, zoneM); semer(24, NIV.M, .12, .2, herbe, zoneM);
  semer(8, NIV.M, .16, .1, (x, z, y, h) => { for (let i = 0; i < 9; i++) X.pose(['#ff6b81', '#ffd84d', '#5bb8e8', '#a78bfa', '#ffffff'][h() * 5 | 0], boite(.09, .015, .06, .005), [x + (h() - .5) * .9, y + .02, z + (h() - .5) * .9], h() * 6); }, [19, 30, -2, 6.4]); // confettis
  semer(5, NIV.S, .3, .4, (x, z, y, h) => { const s = .35 + h() * .3; X.pose('#b0a898', roche(h() * 6 | 0), [x, y + s * .15, z], h() * 6, [s, s * .75, s]); }, [15, 36, -10, 9]); semer(1, NIV.S, .5, .3, (x, z, y) => mob.crabes.push([x, y, z]), [28, 35, 7, 10.5]);
  semer(3, NIV.H, .45, 1.1, (x, z, y, h) => mob.singes.push([x, y, z, h() * 1.2 - .6]), [18, 33, -9.5, -4]);
  corniche(X, 'He', NIV.M, -13, ['#3d9a58', '#57b765', '#2f8a54']);
}
/* ================================================================ l'ouest : neige, lac gelé et grand sommet */
function pic(X) { // trois pics accolés : roche bleutée, neige épaisse au-dessus d'une ligne irrégulière
  const h = hasard(77);
  for (const [cx, cz, R0, y1, ph, nu] of [[...PIC.c, 3.1, PIC.y1, .6, 22], [PIC.c[0] - 2.2, PIC.c[1] - 1.1, 2, 7.6, 2.1, 16], [PIC.c[0] + 2.3, PIC.c[1] - .9, 1.9, 6.9, 4, 16]]) {
    const H = y1 - PIC.y0, nv = R0 > 3 ? 8 : 6, g = (i, j) => { const q = i % nu, t = j / nv, f = (q + (j % 2) * .5) / nu * TAU, al = hasard(q * 17 + j * 5 + nu)(), a2 = Math.abs(Math.sin(f * 2.5 + ph)), rr = R0 * Math.pow(1 - t, .92) * (1 + .2 * (a2 - .5) * Math.min(1, t * 4 + .3)) + (j && j < nv ? (al - .5) * .3 : 0); return [cx + Math.cos(f) * rr + .35 * t * t, PIC.y0 - .15 + H * t + (j && j < nv ? (al - .5) * .35 : 0), cz + Math.sin(f) * rr]; };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) for (const q of j === nv - 1 ? [[g(i, j), g(i + 1, j), g(i, j + 1)]] : j % 2 ? [[g(i, j), g(i + 1, j), g(i + 1, j + 1)], [g(i, j), g(i + 1, j + 1), g(i, j + 1)]] : [[g(i, j), g(i + 1, j), g(i, j + 1)], [g(i + 1, j), g(i + 1, j + 1), g(i, j + 1)]]) {
      const m = (q[0][1] + q[1][1] + q[2][1]) / 3, fm = Math.atan2(q[0][2] - cz, q[0][0] - cx), neige = m > PIC.y0 + H * (.4 + .13 * Math.sin(fm * 5 + ph) + .05 * Math.sin(fm * 11));
      facette(X.sac(neige ? ['#ffffff', '#f6faff'][h() * 2 | 0] : ['#7d90c2', '#7286b8', '#8a9cca'][h() * 3 | 0], ...PIC.c, '', neige ? () => 1.3 : p => lerp(.86, 1.12, cl((p[1] - 3.3) / 4))), q, [q[0][0] - cx, 1.4, q[0][2] - cz]);
    }
  }
}
function batirOuest(X) {
  const N = i => nodes[OUEST[i]].p, bloc = (x, z, r, hh, nom, y) => prend(x, z, r, hh, y, nom), y = NIV.M;
  { const [a, , b] = N(8); etal(X, [a - 2.5, y, b - .5], .35, '#4f9be0'); }
  /* ---- lac gelé : glace, congères, trou de pêche */
  { const c = [-20.45, -4], ov = (rx, rz, n = 30) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU, k = 1 + .06 * Math.sin(a * 3 + 1); return [c[0] + Math.cos(a) * rx * k, c[1] + Math.sin(a) * rz * k]; }); dessus(X.sac('#e9f4fc', ...c), ov(2.62, 1.5), y + .02); dessus(X.sac('#9fd8f2', ...c), ov(2.45, 1.34), y + .035); dessus(X.sac('#bfe8f9', ...c), ov(1.9, .95), y + .045); for (const [a, b, l, r] of [[-1.3, .5, .9, .3], [.3, -.75, 1.2, -.2], [1.2, .55, .7, .5], [-.2, .72, .6, -.4]]) X.pose('#f4fbff', boite(l, .02, .035, .005), [c[0] + a, y + .055, c[1] + b], r); mob.lac = [c[0], y + .05, c[1]]; }
  /* ---- chalets, bonhomme, igloo, télésiège */
  { const toits = { toit: '#f4f9ff', toit2: '#dbe7f4' }; maison(X, [-16.9, NIV.H, -10.1], -.25, { ...toits, w: 1.5, h: 1.15, d: 1.2, mur: '#b9794a' }); bloc(-16.9, -10.1, .95, 2.4, 'chalet', NIV.H); maison(X, [-26.3, y, -7.6], .4, { ...toits, w: 1.5, h: 1.15, d: 1.2, mur: '#a96f45' }); bloc(-26.3, -7.6, .95, 2.4, 'chalet', y); }
  { const p = [-20.2, y, -1.85]; if (sol(p[0], p[2]) === y) { for (const [yy, s] of [[.3, .62], [.74, .46], [1.1, .34]]) X.pose('#f7fbff', boule(10), [p[0], y + yy, p[2]], 0, s); X.pose('#ff8a2e', cone(6), [p[0], y + 1.1, p[2] + .23], [Math.PI / 2, 0, 0], [.07, .24, .07]); for (const k of [-1, 1]) { X.pose('#22203a', boule(5), [p[0] + .07 * k, y + 1.17, p[2] + .14], 0, .05); X.pose(PAL.poteau, tube(.015, .02, 4), [p[0] + .36 * k, y + .85, p[2]], [0, 0, -k * 1], [1, .45, 1]); } X.pose('#e8574f', potier([[.2, .06], [.24, 0], [.2, -.06]], 12), [p[0], y + .94, p[2]]); X.pose('#33264d', potier([[0, .3], [.14, .3], [.13, .03], [.23, .02], [.23, 0], [0, 0]], 12, true), [p[0], y + 1.24, p[2]], [0, 0, .12]); bloc(p[0], p[2], .32, 1.5, 'bonhomme'); } }
  { const p = [-24.3, NIV.H, -10.2]; X.pose('#f1f8ff', potier([[0, .95], [.5, .82], [.82, .48], [.95, 0]], 14), p); for (let i = 0; i < 9; i++) X.pose('#cfe1f2', boite(.4, .03, .05, .01), [p[0] + Math.cos(.4 + i * .3) * .86, p[1] + .3 + i % 2 * .24, p[2] + Math.sin(.4 + i * .3) * .82], -(.4 + i * .3) + Math.PI / 2); X.pose('#f1f8ff', tube(.42, .42, 12), [p[0] + .15, p[1] + .24, p[2] + .95], [Math.PI / 2, 0, 0], [1, .55, 1]); X.pose('#33406a', tube(.3, .3, 12), [p[0] + .15, p[1] + .24, p[2] + 1.2], [Math.PI / 2, 0, 0], [1, .08, 1]); bloc(p[0], p[2], 1, 1, 'igloo', NIV.H); }
  { const a = [-26.6, y + 1.9, -10.9], b = [-21.9, 8.9, -11.7]; mob.telesiege = [a, b]; for (const [q, hh] of [[a, 1.9], [[(a[0] + b[0]) / 2 - .7, (a[1] + b[1]) / 2 - .75, (a[2] + b[2]) / 2], 1.6]]) { X.pose('#5b6b92', tube(.07, .1, 7), [q[0], q[1] - hh / 2, q[2]], 0, [1, hh, 1]); X.pose('#e8574f', boite(.3, .12, 1, .04), [q[0], q[1], q[2]]); } const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d); for (const k of [-.35, .35]) X.pose('#4b4668', tube(.018, .018, 4), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + k], [Math.PI / 2 - Math.asin(d[1] / L), Math.atan2(d[0], d[2]), 0], [1, L, 1]); X.pose('#e8574f', boite(.5, .3, 1.1, .06), b); bloc(a[0], a[2], .4, 2.1, 'télésiège', y); }
}
function semerOuest(X) {
  const { h, semer, arbre } = outils, zM = [-28.5, -14.8, -9, 3.2], zH = [-26.8, -16, -15.8, -7];
  for (const [i, a, b] of [[2, 1.2, -.5], [5, .1, -1.35], [9, 1.3, .2], [12, .2, -1.35]]) { const p = nodes[OUEST[i]].p; lampeSi(X, p[0] + a, p[2] + b); }
  semer(9, NIV.H, .55, 2.6, arbre('pinNeige'), zH); semer(12, NIV.M, .55, 2.6, arbre('pinNeige'), zM);
  semer(16, NIV.M, .34, .3, (x, z, y, h) => { const s = .5 + h() * .5; X.pose('#f7fbff', boule(9), [x, y, z], h(), [s * 1.5, s * .5, s]); X.pose('#eaf3fb', boule(8), [x + s * .5, y, z + .1], 0, [s, s * .36, s * .8]); }, zM); // congères
  semer(7, NIV.M, .28, .5, (x, z, y, h) => { for (let i = 0; i < 4; i++) { const a = i * 1.6 + h(), s = .35 + h() * .4; X.pose(['#a8e4ff', '#c9b8ff', '#8fd0f5'][i % 3], potier([[0, 1], [.16, .72], [.18, 0]], 5, true), [x + Math.cos(a) * .14, y, z + Math.sin(a) * .14], [Math.sin(a) * .35, 0, -Math.cos(a) * .35], s, 'g'); } }, zM); // cristaux de glace
  semer(8, NIV.M, .28, .4, (x, z, y, h) => { const s = .4 + h() * .25; X.pose('#8b9cc0', roche(h() * 6 | 0), [x, y + s * .2, z], h() * 6, [s, s * .8, s]); X.pose('#f7fbff', boule(7), [x, y + s * .5, z], 0, [s * .8, s * .3, s * .8]); }, zM);
  semer(5, NIV.S, .3, .3, (x, z, y, h) => { const s = .5 + h() * .3; X.pose('#f1f8ff', roche(h() * 6 | 0), [x, y + .1, z], h() * 6, [s, s * .5, s]); }, [-29, -14, -12, 4]);
  for (const [x, z, s] of [[-31, 1.5, 1.1], [-17.5, 6.2, .9], [-23.5, 5.2, 1.3], [-32.5, -5, .8]]) { X.pose('#f1f8ff', roche(3), [x, .05, z], x, [2 * s, .6 * s, 1.6 * s]); X.pose('#bfe3f5', roche(1), [x, -.1, z], x + 1, [2.3 * s, .5 * s, 1.9 * s]); } // glaçons
  corniche(X, 'Ho', NIV.M, -11.5, ['#5f9c8c', '#4f8b80', '#6fae9b']);
}
/** Lampadaire seulement si rien ne gêne. */
const lampeSi = (X, x, z) => { if (!bloque(x, z, .12) && sol(x, z) > .3 && cache({ x, z, r: .4, y: sol(x, z), h: 2.7 }) == null) lampadaire(X, x, z); };
/** Petits sapins et buissons sur les corniches du nord (z < fond), au pied du contour k. */
function corniche(X, k, y, fond, tons) {
  const { h } = outils, q = contours()[k], n = dehors(q);
  for (let i = 0; i < q.length; i += 3) { const d = .45 + h() * .1, x = q[i][0] + n[i][0] * d, z = q[i][1] + n[i][1] * d; if (z > fond || auChemin(x, z) < 1.7 || Math.abs(sol(x, z) - y) > .01 || pris.some(o => Math.hypot(o.x - x, o.z - z) < o.r + .3)) continue; const s = .6 + h() * .35;
    if (h() < .6) { X.pose(PAL.tronc, tube(.08, .1, 6), [x, y + .2 * s, z], 0, [1, .6 * s, 1]); X.pose(tons[h() * tons.length | 0], potier([[0, 2.3], [.42, 1.4], [.3, 1.36], [.66, .72], [.5, .68], [.86, .1], [0, .2]], 9, true), [x, y + .2 * s, z], h(), [s * .6, s * .85, s * .6]); } else X.pose(tons[1], boule(8), [x, y + .16, z], 0, [.62 * s, .55 * s, .62 * s]); }
}

const bloque = (x, z, r) => gene({ x, z, r }) || pris.some(q => Math.hypot(q.x - x, q.z - z) < q.r + r) || auBord(x, z) < r + .28 || (Math.hypot(x - V.c[0], z - V.c[1]) < 4.9 + r) || (Math.hypot(x + 2, z + 4) < 1.9 + r) || (Math.hypot(x - PIC.c[0], z - PIC.c[1]) < 3.3 + r);

/* ================================================================ peintures (dessinées une fois) */
const X0 = 3, Z0 = -4; // centre de la mer peinte
const suit = (x, c) => { x.beginPath(); c.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0], p[1])); x.closePath(); };
const peindreSol = Z => (x, w) => { // voiles d'ombre et de lumière posés sur les prairies et le sable
  const co = contours(), h = hasard(5), k = w / Z.L, c = { S: co['S' + Z.z], M: co['M' + Z.z], H: co['H' + Z.z], T: co['T' + Z.z] }, dx = Z.L * .36, ax = Z.cx - dx, bx = Z.cx + dx, az = Z.cz - Z.L / 2, bz = Z.cz + Z.L / 2; x.scale(k, k); x.translate(Z.L / 2 - Z.cx, Z.L / 2 - Z.cz); x.lineJoin = x.lineCap = 'round';
  for (const [q, dessus1, n, cl1, fo] of [['S', 'M', 150], ['M', 'H', 240], ['H', c.T && 'T', 200], ['T', null, 60]].filter(q => c[q[0]]).map(q => [...q, ...Z.voiles[q[0]]])) {
    x.save(); suit(x, c[q]); x.clip(); if (dessus1) { x.beginPath(); x.rect(-60, -60, 120, 120); c[dessus1].forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0], p[1])); x.closePath(); x.clip('evenodd'); }
    for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? cl1 : fo; x.globalAlpha = i % 2 ? .13 : .07; const a = h() * TAU, r = .4 + h() * 1.3; x.beginPath(); x.ellipse(lerp(ax, bx, h()), lerp(az, bz, h()), r, r * (.45 + h() * .5), a, 0, TAU); x.fill(); }
    if (q !== 'S' && q !== 'T') { x.strokeStyle = cl1; x.lineWidth = .045; x.globalAlpha = .4; for (let i = 0; i < 420; i++) { const X = lerp(ax, bx, h()), Y = lerp(az, bz, h()); x.beginPath(); x.moveTo(X - .09, Y - .12); x.lineTo(X, Y); x.lineTo(X + .07, Y - .14); x.stroke(); } }
    if (q === 'S') { x.fillStyle = '#a8763c'; x.globalAlpha = .22; for (let i = 0; i < 700; i++) { x.beginPath(); x.arc(lerp(ax, bx, h()), lerp(az, bz, h()), .025 + h() * .03, 0, TAU); x.fill(); } x.strokeStyle = '#fff6d8'; x.globalAlpha = .3; x.lineWidth = .06; for (let i = 0; i < 60; i++) { const X = lerp(ax, bx, h()), Y = lerp(6, 14, h()); x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + .4, Y - .16, X + .8, Y); x.quadraticCurveTo(X + 1.1, Y + .12, X + 1.5, Y); x.stroke(); } }
    x.strokeStyle = cl1; x.globalAlpha = .28; x.lineWidth = .16; suit(x, rentre(c[q], .42)); if (q !== 'S') x.stroke();
    x.strokeStyle = '#2a1238'; for (const l of [2.6, 2.1, 1.6, 1.15, .8, .5]) { x.globalAlpha = .06; x.lineWidth = l; if (dessus1) { suit(x, c[dessus1]); x.stroke(); } if (q === 'S') { suit(x, c.M); } }
    // ombre douce du chemin et du décor
    x.beginPath(); for (const [a, b] of segs) { x.moveTo(a[0], a[2]); x.lineTo(b[0], b[2]); } for (const l of [2.3, 2, 1.75]) { x.globalAlpha = .055; x.lineWidth = l; x.stroke(); }
    const Y = NIV[q]; x.fillStyle = '#2a1238'; for (const o of pris) if (Math.abs(o.y - Y) < .1 && o.r > .2) for (const s of [1.5, 1.2, .9]) { x.globalAlpha = .07; x.beginPath(); x.arc(o.x, o.z, o.r * s + .08, 0, TAU); x.fill(); }
    x.restore();
  }
}
function peindreReflets(x, w) { // filet de lumière qui se raccorde bord à bord
  const h = hasard(33), P = [], I = x.createImageData(w, w), tor = v => Math.min(Math.abs(v), 1 - Math.abs(v));
  for (let k = 0; k < 900 && P.length < 24; k++) { const q = [h(), h()]; if (!P.some(p => Math.hypot(tor(p[0] - q[0]), tor(p[1] - q[1])) < .15)) P.push(q); }
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { let a = 9, b = 9; const X = (i / w + .03 * Math.sin(j / w * TAU * 2) + 1) % 1, Y = (j / w + .03 * Math.sin(i / w * TAU * 2) + 1) % 1; for (const p of P) { let dx = Math.abs(p[0] - X), dy = Math.abs(p[1] - Y); if (dx > .5) dx = 1 - dx; if (dy > .5) dy = 1 - dy; const d = Math.sqrt(dx * dx + dy * dy); if (d < a) { b = a; a = d; } else if (d < b) b = d; } const v = Math.max(0, 1 - (b - a) * 24), o = (j * w + i) * 4; I.data[o] = I.data[o + 1] = I.data[o + 2] = 255; I.data[o + 3] = v * v * v * 255; }
  x.putImageData(I, 0, 0);
}
function peindreChute(x, w, hh) { const h = hasard(4); for (let i = 0; i < 34; i++) { const X = h() * w, l = 1.5 + h() * 5, y = h() * hh, L = hh * (.2 + h() * .5); for (const d of [-hh, 0, hh]) { const g = x.createLinearGradient(0, y + d, 0, y + d + L); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, `rgba(255,255,255,${.35 + h() * .1})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(X, y + d, l, L); } } }
const flou = R => R.texture('ile/flou', 64, 64, x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.4, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
const ICONES = {
  bleu(x) { trait(x, [[[34, 64], [94, 64]], [[64, 34], [64, 94]]], 19); }, rouge(x) { trait(x, [[[34, 64], [94, 64]]], 20); },
  event(x) { x.font = '900 92px -apple-system,"Segoe UI",Roboto,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', 64, 69); },
  chance(x) { for (let i = 0; i < 4; i++) { x.save(); x.translate(64, 60); x.rotate(i * Math.PI / 2 + Math.PI / 4); x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(-34, -20, -20, -46, 0, -32); x.bezierCurveTo(20, -46, 34, -20, 0, 0); x.fill(); x.restore(); } trait(x, [[[64, 62], [76, 104]]], 7); },
  objet(x) { x.fillRect(32, 62, 64, 38); x.fillRect(27, 44, 74, 15); x.beginPath(); x.ellipse(49, 34, 14, 8, .5, 0, 7); x.ellipse(79, 34, 14, 8, -.5, 0, 7); x.fill(); x.globalCompositeOperation = 'destination-out'; x.fillRect(59, 44, 10, 60); x.globalCompositeOperation = 'source-over'; },
  baron(x) { x.beginPath(); x.arc(60, 72, 31, 0, 7); x.fill(); trait(x, [[[80, 48], [90, 36], [102, 38]]], 8); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(49, 68, 6, 0, 7); x.arc(71, 68, 6, 0, 7); x.fill(); x.fillRect(46, 82, 28, 5); x.globalCompositeOperation = 'source-over'; },
  duel(x) { trait(x, [[[34, 34], [90, 90]], [[94, 34], [38, 90]]], 11); trait(x, [[[72, 96], [96, 72]], [[56, 96], [32, 72]]], 9); },
  depart(x) { x.fillStyle = '#ff6b81'; x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 22 : 48; x.lineTo(64 + Math.cos(a) * r, 66 + Math.sin(a) * r); } x.fill(); },
  shop(x) { x.fillRect(32, 54, 64, 46); x.lineWidth = 9; x.beginPath(); x.arc(64, 54, 18, Math.PI, 0); x.stroke(); },
  voleur(x) { x.beginPath(); x.ellipse(64, 64, 42, 22, 0, 0, 7); x.fill(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.ellipse(46, 64, 10, 8, .3, 0, 7); x.ellipse(82, 64, 10, 8, -.3, 0, 7); x.fill(); x.globalCompositeOperation = 'source-over'; },
  banque(x) { x.beginPath(); x.moveTo(64, 26); x.lineTo(104, 52); x.lineTo(24, 52); x.fill(); for (const k of [34, 57, 80]) x.fillRect(k, 58, 14, 30); x.fillRect(26, 92, 76, 10); },
};
const trait = (x, L, w) => { x.lineWidth = w; x.lineCap = x.lineJoin = 'round'; for (const l of L) { x.beginPath(); l.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.stroke(); } };
const icone = (R, k) => R.texture('ile/i' + k, 128, 128, x => { const brun = ['shop', 'voleur', 'banque'].includes(k); x.shadowColor = 'rgba(30,10,50,.35)'; x.shadowOffsetY = 4; x.shadowBlur = 3; x.fillStyle = x.strokeStyle = brun ? '#9a6a3c' : '#ffffff'; ICONES[k](x); });

/* ================================================================ dessin */
const JOUR = { sky: [.5, .55, .7], ground: [.4, .34, .36], sun: [.64, .56, .42], dir: [.55, 1, .5], fog: '#b4e2f4', near: 45, far: 175, bg: ['#4aa3ea', '#d2f0fb'], shadow: 15 };
const SOIR = { sky: [.46, .4, .6], ground: [.4, .25, .34], sun: [.82, .47, .26], dir: [.95, .75, .42], fog: '#f3ae92', near: 40, far: 165, bg: ['#5d4aa0', '#ffb988'], shadow: 15 };
const melange = k => { if (k <= 0) return JOUR; const o = {}; for (const q in JOUR) o[q] = q === 'bg' ? [0, 1].map(i => mix(JOUR.bg[i], SOIR.bg[i], k)) : typeof JOUR[q] === 'number' ? lerp(JOUR[q], SOIR[q], k) : mix(JOUR[q], SOIR[q], k); return o; };
let voit = () => true; // champ de la caméra, refait à chaque image
function champ(R) {
  const { pos: e, look: l, fov = 50 } = vueCam(R), f = nrm([l[0] - e[0], l[1] - e[1], l[2] - e[2]]), x = nrm([-f[2], 0, f[0]]), y = [x[1] * f[2] - x[2] * f[1], x[2] * f[0] - x[0] * f[2], x[0] * f[1] - x[1] * f[0]];
  const tv = Math.tan(fov * Math.PI / 360), th = tv * R.size.w / R.size.h, kv = Math.hypot(1, tv), kh = Math.hypot(1, th);
  voit = (p, r) => { const a = p[0] - e[0], b = p[1] - e[1], c = p[2] - e[2], d = a * f[0] + b * f[1] + c * f[2]; if (d < -r || d > 170 || (d > 48 && r < .95)) return false; /* de très loin, les petits détails ne se voient plus */ return Math.abs(a * x[0] + c * x[2]) < d * th + r * kh && Math.abs(a * y[0] + b * y[1] + c * y[2]) < d * tv + r * kv; };
}
/** Pose un modèle ; o.a, o.glow facultatifs. */
function met(R, nom, p, r, s, o) { const m = modeles.get(nom) || modele(nom, chose[nom] || ARBRES[nom]); R.push({ p, r, s }); for (const q of m) R.draw(R.geo(q.key, () => q.src), q.mat === 'g' ? { glow: .75, shadow: false, ...o } : o); R.pop(); }
/** Image étendue sur une forme libre (la mer, les voiles du sol) : gl3d ne sait habiller que son carré, on le lui remplace le temps d'un appel. */
function tapis(R, key, src, tex, o = {}) { const q = R.quad; R.quad = R.geo(key, src); R.sprite(tex, { s: 1, flat: V0, ...o }); R.quad = q; }
let nappe = null;
const textures = R => { R.texture('ile/reflets', 256, 256, peindreReflets); for (const Z of ZONES) R.texture('ile/sol' + Z.z, Z.px, Z.px, peindreSol(Z)); };
const etapes = (() => { let X; return [() => relief(X = chantier('ile/f', 14), ZONES[0]), () => { volcan(X); voie(X); pic(X); }, () => relief(X, ZONES[1]), () => relief(X, ZONES[2]), () => { batirEst(X); batirOuest(X); }, () => decor(X), () => semerEst(X), () => semerOuest(X), () => chemin(X), () => { fixe = X.finir(); }, etendre]; })(); let faites = 0;
/** Tout préparer d'un coup (fait au premier dessin si besoin). */
function preparer(R) { while (faites < etapes.length) etapes[faites++](); }
/** À appeler pendant un écran d'attente : prépare l'île par petits morceaux, sans figer la page. */
async function charger(R) {
  const souffle = () => new Promise(f => setTimeout(f, 0));
  while (faites < etapes.length) { etapes[faites++](); await souffle(); }
  R.texture('ile/reflets', 256, 256, peindreReflets); for (const Z of ZONES) { await souffle(); R.texture('ile/sol' + Z.z, Z.px, Z.px, peindreSol(Z)); }
  // modèles animés construits d'avance, par petits lots : le premier passage dans une zone ne saccade pas
  let k = 0; for (const [nom, f] of Object.entries({ ...ARBRES, ...chose })) { if (typeof f !== 'function') continue; modele(nom, f); if (++k % 5 === 0) await souffle(); }
}
function etendre() { // mer, voiles du sol, reflets, écume
  const c = contours(), cotes2 = ['S', 'I', 'Se', 'So'];
  nappe = { sols: ZONES.map(Z => { const g = vide(), uv = p => [(p[0] - Z.cx) / Z.L + .5, (p[1] - Z.cz) / Z.L + .5]; for (const [k, d] of [...(Z.z ? [] : [['I', .75]]), ['S', .75], ['M', .3], ['H', .3], ['T', .3]]) if (c[k === 'I' ? k : k + Z.z]) dessus(g, rentre(c[k === 'I' ? k : k + Z.z], d), NIV[k] ? NIV[k] + .012 : NIV.S + .012, uv); return g; }), mer: { ...vide(), col: [] }, reflets: vide(), ecume: [] };
  { // la mer : du sable mouillé au turquoise du lagon, puis au bleu du large (couleur peinte sur chaque sommet)
    const bords = cotes2.map(k => c[k]), tons = [[0, '#b4f4e2'], [.8, '#7be8dc'], [2.4, '#43d2dc'], [5, '#25abd8'], [10, '#1b86c8'], [20, '#1873b6']].map(([d, q]) => [d, rgb(q)]), h = hasard(9), g = nappe.mer;
    const axe = (o, l, n) => { const v = [-60, -46, -34, -25, -18, -12, -7, -3].map(d => o - l + d); for (let i = 0; i <= n; i++) v.push(o - l + 2 * l * i / n); return [...v, ...[3, 7, 12, 18, 25, 34, 46, 60].map(d => o + l + d)]; }, xs = axe(X0 + .6, 37, 82), zs = axe(Z0 + .5, 22, 48), N = xs.length; // carreaux fins près des îles
    const taches = Array.from({ length: 60 }, () => [lerp(-32, 38, h()), lerp(-25, 17, h()), 1.2 + h() * 2.4, h() < .5 ? -.16 : .2]);
    zs.forEach((z, j) => xs.forEach((x, i) => {
      let d = 1e9; for (const b of bords) { let q = 0, m = 1e9; for (let k = 0; k < b.length; k += 6) { const e = (b[k][0] - x) ** 2 + (b[k][1] - z) ** 2; if (e < m) { m = e; q = k; } } if (m < d + 40) for (let k = q - 6; k <= q + 6; k++) { const p = b[(k + b.length) % b.length], e = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (e < d) d = e; } }
      d = Math.sqrt(d); if (d < 14 && cotes2.some(k => dans(c[k], x, z))) d = 0; let k = 1; while (k < tons.length - 1 && tons[k][0] < d) k++;
      const q = mix(tons[k - 1][1], tons[k][1], cl((d - tons[k - 1][0]) / (tons[k][0] - tons[k - 1][0]))); let l = 1; for (const [a, b, r, f] of taches) { const e = Math.hypot(a - x, b - z) / r; if (e < 1) l += f * (1 - e * e) * cl((d - 1.5) / 3); }
      g.pos.push(x, 0, z); g.nor.push(0, 1, 0); g.col.push(q[0] * l, q[1] * l, q[2] * l); if (i && j) { const a = j * N + i; g.idx.push(a - N - 1, a - 1, a, a - N - 1, a, a - N); }
    }));
  }
  for (let i = -16; i < 16; i++) for (let j = -16; j < 16; j++) { const k = nappe.reflets.pos.length / 3; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) pt(nappe.reflets, [(i + a) * 5, 0, (j + b) * 5], [0, 1, 0], a, b); nappe.reflets.idx.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  for (let i = 0; i < 6; i++) { const g = vide(), d = -.42 - i * .24; for (const k of cotes2) bande(g, c[k], [[q => d + .1 + .06 * Math.sin(q * .7 + i), .03], [q => d - .1 - .07 * Math.sin(q * .43 + i * 2), .03]]); nappe.ecume.push(g); }
}
const chutes = R => R.texture('ile/chute', 128, 128, peindreChute);
const rideau = une('rideau', () => { const g = vide(), n = 8; for (let i = 0; i <= n; i++) { const a = (i / n - .5) * 2, x = a * 1.05, z = .38 * Math.cos(a * 1.4); for (const [y, v] of [[2.4, 0], [0, 1]]) pt(g, [x, y, z], nrm([a * .7, .25, 1]), i / n, v); if (i) { const k = i * 2; g.idx.push(k - 2, k - 1, k + 1, k - 2, k + 1, k); } } return g; });

function draw(R, { t = 0, star = null, near = null, soir = 0 } = {}) {
  preparer(R); champ(R);
  const E = Object.assign(R.env, melange(cl(soir))), cam = vueCam(R), loin = Math.hypot(cam.pos[0] - cam.look[0], cam.pos[1] - cam.look[1], cam.pos[2] - cam.look[2]) > 36;
  if (loin) { E.near = 85; E.far = 330; }
  E.shadow = loin ? 42 : 13; E.at = loin ? [3, 2, -4] : [cam.look[0], cam.look[1], cam.look[2] - 2.5];
  { const dx = cam.look[1] - cam.pos[1], hz = Math.hypot(cam.look[0] - cam.pos[0], cam.look[2] - cam.pos[2]), v = .5 + Math.tan(-Math.atan2(dx, hz)) / Math.tan((cam.fov || 50) * Math.PI / 360) / 2; E.bg = [mix(E.fog, E.bg[0], cl((1 - v) * 2.4)), E.fog]; }
  const B = R.ball, D = (g, o) => R.draw(g, o), G = (k, s) => R.geo('ile/' + k, () => s), F = flou(R);
  /* ---- la mer */
  const lum = mix('#ffffff', '#c79ad0', soir);
  D(R.grid(900, 900, 8), { p: [X0, -.35, Z0], c: rgb('#1873b6').map((v, i) => v * lum[i]), shadow: false });
  const maree = .035 * Math.sin(t * .75); D(G('mer', nappe.mer), { p: [0, maree, 0], c: lum, shadow: false });
  textures(R); const ref = R.texture('ile/reflets', 256, 256, peindreReflets), ex = Math.round(cam.look[0] / 5) * 5, ez = Math.round(cam.look[2] / 5) * 5;
  for (const [vx, vz, a, y] of [[.2, .12, .3, .05], [-.15, .17, .17, .055]]) tapis(R, 'ile/reflets', () => nappe.reflets, ref, { p: [ex + (t * vx) % 5, y, ez + (t * vz) % 5 + a * 9], bias: -7e6, a, c: mix('#e6fffb', '#ffc9a0', soir) });
  nappe.ecume.forEach((g, i) => { let a = 0; for (const d of [0, .5]) { const f = 1 - (t * .16 + d) % 1; a = Math.max(a, 1 - Math.abs(f * 1.25 - .1 - i / 6) * 4.2); } if (a > .02) R.draw(G('ec' + i, g), { p: [0, maree + .03 + i * .002, 0], c: '#ffffff', a: Math.min(1, a) * .8, glow: .8, bias: -6e6 }); });
  { const eclat = R.texture('ile/eclat', 64, 64, x => { x.fillStyle = '#fff'; x.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? 4 : 31; x.lineTo(32 + Math.cos(a) * q, 32 + Math.sin(a) * q); } x.fill(); }), base = [Math.round(cam.look[0] / 4), Math.round(cam.look[2] / 4)]; // le soleil joue sur l'eau
    for (let i = -4; i <= 4; i++) for (let j = loin ? -8 : -7; j <= 4; j++) { const a = base[0] + i, b = base[1] + j, k = Math.sin(a * 127.1 + b * 311.7) * 43758.5, q = k - Math.floor(k), f = Math.sin(t * (1.2 + q) + q * 40); if (f < .35) continue; const pp = [a * 4 + q * 3.4, .16, b * 4 + (q * 7 % 1) * 3.4]; if (voit(pp, .95) && !sol(pp[0], pp[2])) R.sprite(eclat, { p: pp, s: (.5 + q * .45) * (f - .35), a: .9, c: mix('#ffffff', '#ffe0b0', soir), rot: q, bias: -5.5e6 }); } }
  if (soir > .02) { const d = nrm([SOIR.dir[0], 0, SOIR.dir[2]]), q = [d[0] * 150, 10, d[2] * 150]; R.sprite(F, { p: q, s: 74, c: '#ffb36b', a: .7 * soir }); R.sprite(F, { p: q, s: 26, c: '#fff0c0', a: soir }); R.sprite(F, { p: [d[0] * 62, .2, d[2] * 62], s: 80, flat: [-Math.PI / 2, 0, 0], c: '#ffb070', a: .5 * soir, bias: -5.4e6 }); }
  /* ---- l'île */
  for (const q of fixe) if (voit(q.o, q.r)) D(R.geo(q.key, () => q.src), { glow: q.mat === 'g' ? .78 + .2 * Math.sin(t * 2.2) : 0, shadow: q.mat !== 'g' });
  ZONES.forEach((Z, i) => { if (voit([Z.cx, 2, Z.cz], Z.L * .62)) tapis(R, 'ile/sol' + Z.z, () => nappe.sols[i], R.texture('ile/sol' + Z.z, Z.px, Z.px, peindreSol(Z)), { p: V0, bias: -5e6, a: lerp(1, .8, soir) }); });
  /* ---- symboles des cases */
  const pres = near == null ? [] : [].concat(near);
  for (const c of CASES) { const n = { id: c.id, k: c.k, p: nodes[c.id].p }; if (!voit(n.p, 1.6)) continue;
    const k = rayon(n.id) / .8, i = n.k === 'pass' ? service(n.id) : n.k; if (ICONES[i]) R.sprite(icone(R, i), { p: [n.p[0], n.p[1] + .045, n.p[2]], s: 1.02 * k, flat: [-Math.PI / 2, 0, 0], a: .96 });
    if (pres.includes(n.id)) { const u = (t * .9) % 1; D(R.ring, { p: [n.p[0], n.p[1] + .02, n.p[2]], s: [(1.75 + u * .5) * k, .25, (1.75 + u * .5) * k], c: '#fff2b0', a: .8 * (1 - u), glow: .8, shadow: false }); }
    if (n.id === star) { const q = cote(n.id).p; R.sprite(F, { p: [q[0], q[1] + .05, q[2]], s: 2.6 + .2 * Math.sin(t * 3), flat: [-Math.PI / 2, 0, 0], c: '#ffe27a', a: .75 }); R.draw(R.geo('ile/rai', () => potier([[.75, 4.5], [.4, 0]], 18)), { p: q, c: '#fff0a8', a: .16 + .05 * Math.sin(t * 2.5), glow: 1 }); }
  }
  /* ---- végétation qui se balance */
  for (const q of mob.arbres) { const hp = q.k === 'palme'; if (voit([q.p[0], q.p[1] + (hp ? 0 : 1.4 * q.s), q.p[2]], hp ? 2 : 1.7 * q.s)) { const v = Math.sin(t * 1.3 + q.p[0] * .5 + q.p[2] * .3) + .4 * Math.sin(t * 2.9 + q.a); met(R, q.k, q.p, [v * (hp ? .055 : .022), q.a, v * (hp ? .04 : .018)], q.s); } }
  /* ---- volcan : lave, braises, fumée */
  D(R.disc, { p: [V.c[0], V.y1 - .32 + .05 * Math.sin(t * 1.7), V.c[1]], s: 2.4, c: mix(PAL.lave, PAL.braise, .35 + .3 * Math.sin(t * 2.4)), glow: .95, shadow: false });
  if (voit([V.c[0], 13, V.c[1]], 6)) { for (let i = 0; i < 12; i++) { const u = (t * .11 + i / 12) % 1, s = 1 + u * 2.7; R.sprite(F, { p: [V.c[0] + Math.sin(i * 2.4 + u * 3) * .5 + u * 2.6, V.y1 + .3 + u * 6.5, V.c[1] + Math.cos(i * 1.7) * .4], s: s * 1.9, c: mix(mix('#ffb27a', '#77698a', cl(u * 3.5)), '#ffb8a0', soir * .45), a: .85 * (1 - u) * cl(u * 8) }); } for (let i = 0; i < 6; i++) { const u = (t * .45 + i / 6) % 1, a = i * 2.4 + Math.floor(t * .45 + i / 6); D(B, { p: [V.c[0] + Math.cos(a) * u * 2, V.y1 + 3.6 * u - 4 * u * u, V.c[1] + Math.sin(a) * u * 2], s: .2 * (1 - u * .6), c: PAL.braise, glow: 1, shadow: false }); } }
  R.sprite(F, { p: [V.c[0], V.y1 + .5, V.c[1]], s: 6 + .4 * Math.sin(t * 2), c: '#ff8a3c', a: .3 + soir * .25 });
  /* ---- cascade */
  if (voit([-2, 1.5, -3.2], 3.5)) {
    const cx = -2, cz = -4.15; D(G('rideau', rideau), { p: [cx, -.6, cz], s: [1, (NIV.H + .35) / 2.4, 1], c: '#7fdcf2', glow: .25 });
    for (const [v, d, a, s] of [[.62, .03, .95, 1], [.95, .07, .7, 1.02]]) { const u = (t * v) % 1; for (let k = -1; k < 2; k++) { const y = -1.6 + (1 - u + k) * 2.4; if (y + 2.4 > NIV.H + 1) continue; tapis(R, 'ile/rideau', () => rideau, chutes(R), { p: [cx, y, cz + d], flat: V0, s: 1, a, bias: 1 }); } }
    for (let i = 0; i < 9; i++) { const u = (t * .8 + i / 9) % 1, a = i * 2.2; D(B, { p: [cx + Math.sin(a) * 1.15, .02 + .16 * Math.sin(u * Math.PI), cz + .75 + Math.cos(a) * .3 + u * .5], s: (.42 + .1 * Math.sin(a * 3)) * Math.sin(Math.PI * (.15 + u * .85)), c: '#ffffff', glow: .45, shadow: false }); }
    for (let i = 0; i < 4; i++) { const u = (t * .3 + i / 4) % 1; R.sprite(F, { p: [cx + Math.sin(i * 2) * .8, .3 + u * 1.5, cz + 1.2 + u * .4], s: 1.6 + u, a: .34 * Math.sin(u * Math.PI) }); R.draw(R.ring, { p: [cx, .04, cz + 1.5], s: [1.2 + u * 2.6, .1, .8 + u * 2.2], c: '#ffffff', a: .4 * (1 - u), glow: .7 }); }
    R.sprite(R.texture('ile/arc', 256, 256, x => { ['#ff7d7d', '#ffb566', '#ffe97a', '#8fe08a', '#74c8ff', '#b79bff'].forEach((c, i) => { x.strokeStyle = c; x.lineWidth = 8; x.beginPath(); x.arc(128, 190, 118 - i * 7.5, Math.PI * 1.02, Math.PI * 1.98); x.stroke(); }); }), { p: [cx + .5, 1.6, cz + 1.9], s: 3.8, a: .3 + .06 * Math.sin(t) });
  }
  /* ---- bâtiments : tout ce qui bouge ou s'allume */
  const nuit = cl(soir * 1.4), feu = mix('#a8d8f0', '#ffd873', nuit);
  for (const q of mob.fenetres) if (voit(q.p, .5)) D(R.box, { p: q.p, r: q.r, s: q.s, c: feu, glow: nuit * .95, shadow: false });
  for (const q of mob.lampes) if (voit(q.p, 1.4)) { D(B, { p: q.p, s: q.s, c: mix('#fff3cf', '#ffd873', nuit), glow: .5 + nuit * .5, shadow: false }); if (nuit > .1) R.sprite(F, { p: q.p, s: 1.9, c: '#ffcf70', a: .5 * nuit }); }
  if (voit(mob.moulin, 2.2)) met(R, 'helice', mob.moulin, [0, 0, -t * .8], .82);
  for (const q of mob.pieces) if (voit(q, .8)) D(R.coin, { p: [q[0], q[1] + .06 * Math.sin(t * 2), q[2]], r: t * 1.4, s: [.8, .8, .9], c: PAL.or, glow: .15 });
  if (mob.meche && voit(mob.meche, .6)) for (let i = 0; i < 3; i++) { const u = (t * 2.2 + i / 3) % 1; D(R.star, { p: [mob.meche[0] + Math.cos(i * 2 + t) * u * .22, mob.meche[1] + u * .2, mob.meche[2] + .05], r: [0, 0, t * 5 + i], s: .2 * (1 - u), c: PAL.braise, glow: 1, shadow: false }); }
  for (const [i, q] of mob.fumees.entries()) if (voit(q, 2)) for (let k = 0; k < 4; k++) { const u = (t * .22 + k / 4 + i * .13) % 1, s = .2 + u * .45; R.sprite(F, { p: [q[0] + u * .5 + .08 * Math.sin(t + k), q[1] + u * 1.4, q[2]], s: s * 2.1, a: .8 * (1 - u) * cl(u * 6) }); }
  { const p = mob.phare; D(B, { p, s: [.5, .6, .5], c: '#fff2b8', glow: 1, shadow: false }); R.sprite(F, { p, s: 2.4, c: '#ffe48a', a: .35 + .4 * nuit }); for (const k of [0, Math.PI]) R.draw(R.cone, { p: [p[0] + Math.sin(t * .7 + k) * 3.1, p[1], p[2] + Math.cos(t * .7 + k) * 3.1], r: [-Math.PI / 2, t * .7 + k, 0], s: [1.5, 6, 1.5], c: '#fff0a8', a: .09 + .12 * nuit, glow: 1 }); }
  /* ---- guirlande de fanions du départ */
  { const [x, , z] = nodes[0].p, y = NIV.S + 2.75; if (voit([x, y, z], 3)) { for (let i = 0; i < 11; i++) { const k = i / 10 - .5; D(R.geo('ile/fanion', () => plaque([[-.13, 0], [.13, 0], [0, -.3]], .03)), { p: [x + k * 3.6, y - .42 - .1 * Math.cos(k * Math.PI), z - 1.05], r: [.25 * Math.sin(t * 3 + i * .8), 0, 0], c: ['#ff6b81', '#ffd84d', '#5bb8e8', '#8fd468'][i % 4] }); } R.sprite(R.text('DÉPART', { color: '#4a2f8a', stroke: '' }), { p: [x, y, z - 1.05], s: .56, flat: V0 }); } }
  /* ---- bêtes */
  mob.moutons.forEach(([x, y, z, a], i) => { if (voit([x, y, z], .8)) { const s = t * .35 + i * 2.1, k = Math.floor(s), u = s - k, hop = u > .8 ? Math.sin((u - .8) * 5 * Math.PI) : 0; met(R, 'mouton', [x + .12 * Math.sin(k * 2.3), y + hop * .22, z + .12 * Math.cos(k * 1.7)], [u < .5 ? .1 * Math.sin(u * 30) * (i % 2) : 0, a + Math.sin(k * 1.9) * .7, 0], .82); } });
  (mob.crabes || []).forEach(([x, y, z], i) => { if (voit([x, y, z], .9)) { const k = Math.sin(t * .8 + i * 2); met(R, 'crabe', [x + k * .3, y + Math.abs(Math.sin(t * 9)) * .04, z], .1 * k, .75); } });
  (mob.papillons || []).forEach(([x, y, z], i) => { const p = [x + Math.sin(t * .7 + i) * .7, y + .65 + .25 * Math.sin(t * 1.9 + i * 2), z + Math.cos(t * .9 + i * 1.3) * .5]; if (voit(p, .4)) for (const k of [-1, 1]) { const b = .25 + .9 * Math.abs(Math.sin(t * 11 + i)); R.push({ p, r: [0, Math.cos(t * .7 + i) * 2 + (k < 0 ? Math.PI : 0), b * .9], s: .85 }); D(R.geo('ile/aile', () => chose_aile), { c: ['#ff9ecb', '#ffd84d', '#9ad8ff', '#ffb37a'][i % 4], shadow: false }); R.pop(); } });
  for (let i = 0; i < 10; i++) { const a = t * (.16 + i * .012) + i * 1.05, r = i < 6 ? 13.5 + 3.5 * Math.sin(i * 2.3) : 9 + i * .5, p = [(i < 6 ? -1 : i < 8 ? 25 : -21) + Math.cos(a) * r, 5.6 + i % 3 * .9 + .4 * Math.sin(t * .8 + i), -2 + Math.sin(a) * r * 1.15]; if (Math.hypot(p[0] - cam.pos[0], p[1] - cam.pos[1], p[2] - cam.pos[2]) < 17 || !voit(p, 1.2)) continue; const f = Math.sin(t * 6 + i) * (Math.sin(t * .6 + i * 2) > -.2 ? .55 : .1); R.push({ p, r: [0, -a, .25] }); met(R, 'mouette', V0, 0, 1); for (const k of [0, 1]) met(R, 'ailes', [k ? -.06 : .06, .05, 0], [0, k ? Math.PI : 0, f + .1], 1); R.pop(); }
  /* ---- petit train du volcan */
  if (voit([V.c[0], RAIL.y, V.c[1]], RAIL.r + 1)) { const a0 = -t * .2; ['loco', 'wagon', 'wagon2'].forEach((k, i) => { const a = a0 + i * .29, p = surRail(a); p[1] += .06 + .015 * Math.sin(t * 13 + i); if (voit(p, 1)) met(R, k, p, [0, Math.PI - a, .03 * Math.sin(t * 6 + i)], .92); }); for (let i = 0; i < 5; i++) { const u = (t * .8 + i / 5) % 1, p = surRail(a0 + .22 * u - .1); R.sprite(F, { p: [p[0], p[1] + 1 + u * 1.3, p[2]], s: .5 + u * 1.1, a: .95 * (1 - u) }); } }
  /* ---- lampions, cristaux, pétales, lucioles, canard du cratère */
  if (voit([4, 3.6, -.3], 4) || voit([25, 4, 1.5], 5)) R.draw(R.geo('ile/lampions', () => { const X = chantier('l'); for (const [x, y, z, k] of mob.lampions) X.pose(['#ff7f6b', '#ffd35a', '#7fd3ff', '#a8e07a', '#ff9ed0'][k], boule(8), [x, y - .13, z], 0, [.2, .23, .2]); return X.finir()[0].src; }), { glow: .15 + .8 * nuit, shadow: false });
  if (nuit > .1) for (const [i, q] of mob.lampions.entries()) if (i % 2 && voit(q, 1)) R.sprite(F, { p: [q[0], q[1] - .13, q[2]], s: 1, c: '#ffc27a', a: .5 * nuit });
  if (voit(mob.grotte, 1.5)) R.sprite(F, { p: mob.grotte, s: 2.6 + .3 * Math.sin(t * 1.6), c: '#b9a0ff', a: .42 + .12 * Math.sin(t * 2.1) });
  for (const [i, q] of mob.cerisiers.entries()) if (voit([q[0], q[1] + 1, q[2]], 2)) for (let k = 0; k < 5; k++) { const u = (t * .16 + k / 5 + i * .37) % 1; met(R, 'petale', [q[0] + Math.sin(k * 2.4 + i) * .6 + u * 1.7 + .2 * Math.sin(t * 2 + k), q[1] + 1.7 * (1 - u) + .05, q[2] + .5 + Math.cos(k * 1.9) * .5], [t * 2 + k, k, t * 1.6], 1.25 * Math.min(1, u * 8, (1 - u) * 8), { shadow: false }); }
  if (nuit > .15) for (let i = 0; i < 60; i++) { const p = [-9 + (i * 7.3) % 42, 0, -9 + (i * 4.7) % 15]; p[1] = 2.2 + (p[2] < -1.5 ? 1.8 : 0) + .4 * Math.sin(t * .9 + i); p[0] += Math.sin(t * .5 + i) * .8; if (voit(p, .3)) R.sprite(F, { p, s: .34, c: '#f4ff9a', a: nuit * (.5 + .5 * Math.sin(t * 2.4 + i * 1.7)) }); }
  if (voit([V.c[0], V.y1, V.c[1]], 1)) met(R, 'canard', [V.c[0] + .5 * Math.cos(t * .5), V.y1 - .3 + .05 * Math.sin(t * 2), V.c[1] + .35 * Math.sin(t * .5)], -t * .5, .62);
  /* ---- foire : la roue tourne, le manège aussi */
  if (voit(mob.roue, 3.2)) { const a = t * .16; met(R, 'roue', mob.roue, [0, 0, a]); met(R, 'ampoules', mob.roue, [0, 0, a], 1, { glow: .25 + .7 * nuit, shadow: false }); for (let i = 0; i < 10; i++) { const f = a + i / 10 * TAU; met(R, 'nacelle', [mob.roue[0] + Math.cos(f) * 2.6, mob.roue[1] + Math.sin(f) * 2.6, mob.roue[2]], [0, 0, .1 * Math.sin(t * 1.3 + i)], 1, { c: ['#ff7f6b', '#ffd35a', '#7fd3ff', '#a8e07a', '#c79bff'][i % 5] }); } if (nuit > .1) R.sprite(F, { p: [mob.roue[0], mob.roue[1], mob.roue[2] + .5], s: 8, c: '#ff9ed0', a: .22 * nuit }); }
  if (voit([mob.manege[0], mob.manege[1] + 1, mob.manege[2]], 1.6)) met(R, 'manege', [mob.manege[0], mob.manege[1] + .1 + .06 * Math.sin(t * 2), mob.manege[2]], t * .7);
  /* ---- port : grand voilier, grue, barques */
  { const p = [14.05, .1 + .05 * Math.sin(t * .9), -2.9]; if (voit([p[0], 2.6, p[2]], 5)) met(R, 'navire', p, [.012 * Math.sin(t * .8), 0, .03 * Math.sin(t * .7)], .82); }
  if (voit([mob.grue[0], mob.grue[1] - 1, mob.grue[2]], 1.6)) met(R, 'charge', mob.grue, [.09 * Math.sin(t * 1.1), .3 * Math.sin(t * .4), .12 * Math.sin(t * .9)]);
  for (const [x, z, a] of [[20.6, 13.7, 1.4], [26.2, 13.4, 1.8]]) { const p = [x, .05 + .04 * Math.sin(t * 1.3 + x), z]; if (voit(p, 1.4)) met(R, 'barque', p, [0, a, .05 * Math.sin(t * 1.5 + x)], .85); }
  /* ---- jungle : torches, singes, perroquets */
  for (const [i, q] of mob.torches.entries()) if (voit(q, 1)) { for (let k = 0; k < 3; k++) { const u = (t * 1.6 + k / 3 + i * .3) % 1; D(B, { p: [q[0] + .05 * Math.sin(t * 9 + k), q[1] + u * .5, q[2]], s: [.3 * (1 - u), .42 * (1 - u), .3 * (1 - u)], c: mix(PAL.braise, PAL.lave, u), glow: 1, shadow: false }); } R.sprite(F, { p: q, s: 2 + .2 * Math.sin(t * 8), c: '#ff9a3c', a: .35 + .35 * nuit }); }
  for (const [i, [x, y, z, a]] of mob.singes.entries()) if (voit([x, y + .4, z], .9)) { const s = t * .5 + i * 1.7, u = s % 1, k = u > .72 ? Math.sin((u - .72) / .28 * Math.PI) : 0; met(R, 'singe', [x, y + k * .4, z], [0, a + .3 * Math.sin(t * .8 + i), .08 * Math.sin(t * 3 + i)], .95); }
  for (let i = 0; i < 3; i++) { const a = -t * (.3 + i * .05) + i * 2.1, p = [25 + Math.cos(a) * (5 + i), 7.4 + i * .7 + .3 * Math.sin(t + i), -8.5 + Math.sin(a) * 4]; if (Math.hypot(p[0] - cam.pos[0], p[1] - cam.pos[1], p[2] - cam.pos[2]) < 11 || !voit(p, .8)) continue; R.push({ p, r: [0, Math.PI - a, -.2], s: 1.05 }); met(R, 'perroquet', V0, 0, 1); for (const k of [0, 1]) met(R, 'ailes', [k ? -.05 : .05, .04, 0], [0, k ? Math.PI : 0, Math.sin(t * 11 + i) * .7 + .1], .62, { c: i % 2 ? '#ffd84d' : '#4fc3ff' }); R.pop(); }
  /* ---- neige : pingouins patineurs, télésiège, flocons, aurore du soir */
  if (voit(mob.lac, 3)) for (let i = 0; i < 3; i++) { const a = t * (.55 + i * .07) + i * 2.1, p = [mob.lac[0] + Math.cos(a) * (2 - i * .12), mob.lac[1], mob.lac[2] + Math.sin(a) * (.98 - i * .03)]; if (auChemin(p[0], p[2]) > .1) met(R, 'pingouin', p, [0, Math.atan2(-Math.sin(a) * 2, Math.cos(a)), .16 * Math.sin(t * 3 + i)], .62); }
  { const [a, b] = mob.telesiege; for (let i = 0; i < 6; i++) { const u = (t * .045 + i / 6) % 1, m = u < .5 ? u * 2 : 2 - u * 2, k = u < .5 ? .35 : -.35, p = [lerp(a[0], b[0], m), lerp(a[1], b[1], m), lerp(a[2], b[2], m) + k]; if (voit(p, .7)) met(R, 'siege', p, [.08 * Math.sin(t * 2 + i), 1.2, 0]); } }
  { const v = cl((-10.5 - cam.look[0]) / 5) * (loin ? 0 : 1); if (v > 0) for (let i = 0; i < 34; i++) { const q = (i * .618) % 1, w = (i * .371) % 1, u = (t * (.09 + q * .05) + i * .137) % 1; R.sprite(F, { p: [cam.look[0] - 4.5 + ((q * 9 + t * .3 + .5 * Math.sin(t + i)) % 9), cam.look[1] + 6.5 - u * 8, cam.look[2] - 4 + w * 9], s: .13 + .1 * w, a: .95 * v }); } }
  if (nuit > .15) for (let k = 0; k < 2; k++) { const p = [-21 + k * 4, 14 + k * 2.4, -25 - k * 4]; if (voit(p, 14)) R.draw(R.geo('ile/aurore', () => { const g = { ...vide(), col: [] }; for (let i = 0; i <= 40; i++) { const x = (i / 40 - .5) * 26, z = 1.6 * Math.sin(i * .5), c = mix('#5dffc0', '#a78bff', i / 40); for (const y of [0, 5]) { g.pos.push(x, y + .8 * Math.sin(i * .35), z); g.nor.push(0, 0, 1); g.uv.push(0, 0); g.col.push(...(y ? c.map(v => v * .5) : c)); } if (i) { const a = i * 2; g.idx.push(a - 2, a - 1, a + 1, a - 2, a + 1, a); } } return g; }), { p: [p[0] + Math.sin(t * .2 + k) * 1.5, p[1], p[2]], r: [.1 * Math.sin(t * .3), .1 * k, 0], s: [1, 1 + .15 * Math.sin(t * .7 + k), 1], a: .3 * nuit, glow: 1 }); }
  /* ---- mer vivante, ciel */
  { const p = [-13.7, .05 + .04 * Math.sin(t * 1.4), 12.2]; if (voit(p, 2)) { R.push({ p, r: [.04 * Math.sin(t * 1.1), 2.1, .06 * Math.sin(t * 1.6)] }); met(R, 'barque', V0, 0, 1); met(R, 'chat', [0, .3, .1], [0, .15 * Math.sin(t * .6), 0], .95); R.pop(); } }
  { const p = [-2.35 + .15 * Math.sin(t * .4), .02 + .06 * Math.sin(t * 1.6), 14.7]; if (voit(p, 1.4)) met(R, 'flamant', p, [.06 * Math.sin(t * 1.3), .4 + .5 * Math.sin(t * .25), .07 * Math.sin(t * 1.7)], .85); }
  { const p = [13.1, -.5 + .4 * Math.sin(t * .45), -11.5]; if (voit(p, 3)) { met(R, 'nessie', p, -.75 + .25 * Math.sin(t * .3), .85); R.draw(R.ring, { p: [p[0], .08, p[2]], s: [1.5 + .3 * Math.sin(t * 2), .1, 1.5 + .3 * Math.sin(t * 2)], c: '#ffffff', a: .4, glow: .6 }); } }
  for (const [x, z, a, s] of [[9, 18.5, .3, 1.15], [-34, 3, 2, 1], [10, -25, 1.2, 1], [41, -4, .9, 1.1]]) { const p = [x + Math.sin(t * .12 + a) * 1.6, .02 + .06 * Math.sin(t * 1.3 + a), z + Math.cos(t * .12 + a) * 1.2]; if (voit(p, 2.6)) { met(R, 'voilier', p, [.05 * Math.sin(t * 1.1 + a), a + t * .03, .07 * Math.sin(t * 1.5 + a)], s); R.sprite(F, { p: [p[0], .05, p[2]], s: 3.4, flat: [-Math.PI / 2, 0, 0], a: .3 }); } }
  for (const [x, z, a, d] of [[5.6, 17.8, 1.57, 0], [31, 14.6, 1.4, 2.6], [-9, 18, 1.2, 3.4], [-26, 6.5, 1.5, 1.4]]) for (let k = 0; k < 2; k++) { const u = ((t + d + k * .45) % 6.5) / 1.5, dx = Math.sin(a), dz = Math.cos(a), px = x + dz * k * .9, pz = z - dx * k * .9; if (u < 1 && voit([px, 1, pz], 3)) met(R, 'dauphin', [px + dx * (u * 3.6 - 1.8), Math.sin(u * Math.PI) * 1.7 - .45, pz + dz * (u * 3.6 - 1.8)], [-Math.cos(u * Math.PI) * 1, a, 0], .85); for (const [q, w] of [[0, u], [1, u - 1]]) if (w > 0 && w < .8) { const s = w / .8, P = [px + dx * (q * 3.6 - 1.8), .05, pz + dz * (q * 3.6 - 1.8)]; if (voit(P, 1.5)) { R.draw(R.ring, { p: P, s: [.5 + s * 1.8, .12, .5 + s * 1.8], c: '#ffffff', a: .8 * (1 - s), glow: .7 }); gerbe(R, P, s, 6, .8); } } }
  { const u = (t * .09) % 1, k = u < .5 ? Math.sin(u * TAU) : 0, p = [-28, -1.1 + .95 * k, 11.5]; if (k > .02 && voit(p, 3)) { met(R, 'baleine', p, -1 + .1 * Math.sin(t), 1.1); if (u > .15 && u < .35) gerbe(R, [p[0], p[1] + .8, p[2]], (t * 1.6) % 1, 9, 1.5); } }
  { const a = t * .035 + .4, p = [Math.cos(a) * 14, 8.4 + .6 * Math.sin(t * .5), -21.5 + Math.sin(a) * 4.5]; if (voit([p[0], p[1] + 2.4, p[2]], 3)) met(R, 'ballon', p, [.03 * Math.sin(t * .7), t * .1, .04 * Math.sin(t * .9)], .95); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + t * .008, r = 36 + 7 * Math.sin(i * 4.1), p = [3 + Math.cos(a) * r * 1.4, 9 + 2.5 * Math.sin(i * 2.7), -4 + Math.sin(a) * r], s = 1.35 + .5 * Math.sin(i * 1.9); if (Math.hypot(p[0] - cam.pos[0], p[2] - cam.pos[2]) > (loin ? 62 : 18) && voit(p, 4)) met(R, 'nuage', p, Math.PI / 2 - a, s, { glow: .5, c: mix('#ffffff', '#ffc0ac', soir), shadow: false }); }
}
const chose_aile = plaque([[0, 0], [.16, .17], [.27, .1], [.2, -.03], [.2, -.16], [.07, -.13]], .015);

/* ================================================================ événements */
/** Gouttes (ou éclats) qui jaillissent d'un point ; u de 0 à 1. */
function gerbe(R, p, u, n = 10, f = 1, c = '#ffffff', g = .55) { if (u <= 0 || u >= 1) return; for (let i = 0; i < n; i++) { const a = i * 2.4, v = (.5 + (i * 37 % 10) / 14) * f, s = .26 * f ** .5 * (1 - u); R.draw(R.ball, { p: [p[0] + Math.cos(a) * u * v * 1.2, p[1] + (3.4 * u - 3.6 * u * u) * v * 1.2, p[2] + Math.sin(a) * u * v * 1.2], s, c, glow: g, shadow: false }); } }
const onde = (R, p, u, r, c = '#ffffff') => { if (u > 0 && u < 1) R.draw(R.ring, { p: [p[0], p[1] + .08, p[2]], s: [.4 + u * r, .3 * (1 - u) + .05, .4 + u * r], c, a: .85 * (1 - u), glow: .7 }); };
/** n pièces qui tombent en pluie autour de p ou partent de `de`. */
function pluie(R, p, u, n, de) { for (let i = 0; i < n; i++) { const w = cl(u * 1.5 - i / n * .5), a = i * 2.4, r = .5 + (i * 53 % 10) / 8, q = [p[0] + Math.cos(a) * r, p[1] + .25, p[2] + Math.sin(a) * r * .8]; if (w <= 0 || w >= 1) continue; const k = Math.min(1, w / .7), reb = w > .7 ? Math.abs(Math.sin((w - .7) / .3 * Math.PI)) * .5 : 0, s = .42 * cl((1 - w) * 6), o = de || [q[0], q[1] + 7, q[2]]; R.draw(R.coin, { p: [lerp(o[0], q[0], k), lerp(o[1], q[1], de ? k : k * k) + (de ? Math.sin(k * Math.PI) * 4 : 0) + reb, lerp(o[2], q[2], k)], r: [0, u * 14 + i, 0], s, c: PAL.or, glow: .3 }); } }
chose.vague = X => { // dos bombé, crête d'écume, creux turquoise ; les bouts s'effilent
  const P = [[-2.3, 0, '#1f8fd0'], [-1.7, .3, '#2a9ed8'], [-1.1, .85, '#3db4e0'], [-.55, 1.4, '#5fcdea'], [-.1, 1.85, '#9be8f4'], [.35, 2.05, '#f4ffff'], [.72, 1.88, '#ffffff'], [.62, 1.52, '#c9f6fa'], [.3, 1.2, '#7fe0ee'], [.2, .7, '#4fc6e4'], [.4, .25, '#7fdcee'], [.9, 0, '#f4ffff']], n = 26;
  const g = X.sac('#ffffff'), k0 = g.pos.length / 3, L = P.length;
  for (let i = 0; i <= n; i++) { const w = i / n * 2 - 1, x = w * 3.1, k = Math.pow(Math.max(0, 1 - w * w), .55) * (1 + .05 * Math.sin(i * 1.9)) + .02; P.forEach(([z, y, c], j) => { const p = P[Math.max(0, j - 1)], q = P[Math.min(L - 1, j + 1)]; g.t = rgb(c).map(v => v * (1 + .09 * Math.sin(i * 1.3 + j * .8))); pt(g, [x, y * k, z * (.35 + .65 * k) - w * w * 1.5], nrm([w * .8, q[0] - p[0], -(q[1] - p[1])])); }); if (i) for (let j = 0; j < L - 1; j++) { const a = k0 + i * L + j; g.idx.push(a - L, a, a + 1, a - L, a + 1, a - L + 1); } }
};
chose.spirale = X => { for (const [d, c] of [[0, '#ffffff'], [2.1, '#cfe0ee'], [4.2, '#a9bfd6']]) { const g = vide(), n = 44; for (let i = 0; i <= n; i++) { const k = i / n, a = d + k * TAU * 2.1, r = .16 + k * k * 1.35, w = .07 + k * .13; for (const s of [-1, 1]) pt(g, [Math.cos(a) * r * (1 + s * .05), k * 3.8 + s * w, Math.sin(a) * r * (1 + s * .05)], nrm([Math.cos(a), .3, Math.sin(a)])); if (i) { const q = i * 2; g.idx.push(q - 2, q - 1, q + 1, q - 2, q + 1, q); } } X.pose(c, g); } };
chose.poisson = X => { X.pose('#ff9d4d', boule(12), V0, 0, [.8, 1.05, 1.6]); X.pose('#ffe0b0', boule(10), [0, -.16, .1], 0, [.66, .8, 1.3]); for (const z of [-.25, .2]) X.pose('#fff7ea', tube(.5, .5, 12), [0, .03, z], [Math.PI / 2, 0, 0], [.8, .12, 1.02]); X.pose('#ff7a3c', plaque([[0, 0], [-.6, .5], [-.45, 0], [-.6, -.5]], .1), [0, 0, -.7], -Math.PI / 2); X.pose('#ff7a3c', plaque([[-.3, 0], [.35, 0], [-.1, .4]], .1), [0, .45, 0], -Math.PI / 2); for (const k of [-1, 1]) { X.pose('#ffffff', boule(8), [.3 * k, .2, .5], 0, .28); X.pose('#241a38', boule(6), [.38 * k, .21, .6], 0, .15); } X.pose('#e8574f', boule(7), [0, -.08, .8], 0, [.3, .2, .14]); };

const dureeEvent = { volcan: 3, pont: 2.8, vague: 3, tornade: 3 };
/** u de 0 à 1 ; info = { p, to, i } : i = 1 mésaventure (la personne part vers `to` de u = .35 à .85), i = 0 bonne surprise. */
function playEvent(R, nom, u, { p = nodes[0].p, to, i = 1 } = {}) {
  to ||= p; const v = cl((u - .35) / .5), F = flou(R), S1 = (a, b) => cl((u - a) / (b - a)), P = [lerp(p[0], to[0], v), lerp(p[1], to[1], v), lerp(p[2], to[2], v)], bouche = p[0] > 14 ? [24.7, NIV.T + 5.2, -14.4] : [V.c[0], V.y1, V.c[1]]; // à l'est, c'est la grenouille du temple qui crache le feu
  if (nom === 'volcan') {
    const f = Math.sin(cl(u * 1.15) * Math.PI); // colonne de feu au cratère
    for (let k = 0; k < 9; k++) { const w = (u * 4 + k / 9) % 1; R.draw(R.ball, { p: [bouche[0] + Math.sin(k * 2.1) * .5 * w, bouche[1] + w * 6 * f, bouche[2] + Math.cos(k * 1.3) * .5 * w], s: (1.7 - w) * f + .01, c: mix(PAL.braise, PAL.lave, w), glow: 1, shadow: false }); }
    R.sprite(F, { p: bouche, s: 13 * f + .1, c: '#ff9a3c', a: .55 * f });
    if (i) {
      for (let k = 0; k < 9; k++) { const w = cl(u * 1.7 - k * .09), a = k * 2.4, r = k ? 1.3 + k * .28 : 0, q = [p[0] + Math.cos(a) * r, p[1], p[2] + Math.sin(a) * r]; if (w > 0 && w < .6) { const m = w / .6, z = [lerp(bouche[0], q[0], m), lerp(bouche[1], q[1], m) + Math.sin(m * Math.PI) * 5, lerp(bouche[2], q[2], m)]; R.draw(R.geo('ile/roche1', () => roche(1)), { p: z, r: [u * 20, k, u * 15], s: .75, c: '#4a3047' }); R.draw(R.ball, { p: z, s: .68, c: PAL.lave, glow: 1, shadow: false }); R.sprite(F, { p: z, s: 1.8, c: '#ff9a3c', a: .7 }); } else if (w >= .6) { onde(R, q, (w - .6) / .4, 2, '#ffb35c'); gerbe(R, q, (w - .6) / .4, 6, .9, PAL.lave, 1); } }
      const g = S1(.3, .62); if (g > 0 && g < 1) for (let k = 0; k < 8; k++) { const w = (g * 1.6 + k / 8) % 1; R.draw(R.ball, { p: [p[0] + Math.sin(k * 3) * .3, p[1] + w * 3.6, p[2] + Math.cos(k * 3) * .3], s: 1.05 * (1 - w) * Math.sin(g * Math.PI) + .01, c: mix(PAL.braise, PAL.lave, w), glow: 1, shadow: false }); } // geyser qui éjecte
      for (let k = 1; k < 6; k++) { const w = v - k * .05; if (v < 1 && w > 0) R.draw(R.ball, { p: [lerp(p[0], to[0], w), lerp(p[1], to[1], w) + Math.sin(w * Math.PI) * 3, lerp(p[2], to[2], w)], s: .5 - k * .07, c: '#6d6078', a: .6, glow: .2 }); }
      onde(R, to, S1(.85, 1), 3, '#ffe0b0'); gerbe(R, to, S1(.85, 1), 9, 1, '#d8c3a8', .2);
    } else { pluie(R, p, S1(.12, 1), 26, bouche); R.sprite(F, { p: [p[0], p[1] + 1, p[2]], s: 4, c: '#ffe27a', a: .45 * Math.sin(S1(.3, 1) * Math.PI) }); }
  } else if (nom === 'pont') {
    const eau = [p[0], .06, p[2] + .2];
    if (i) {
      const c = S1(.12, .5); if (c > 0 && c < 1) for (let k = 0; k < 7; k++) R.draw(R.geo('ile/planchette', () => boite(1.5, .1, .28, .03)), { p: [p[0] + (k % 3 - 1) * .5 + Math.sin(k * 3) * c, p[1] + .1 + Math.sin(c * 2.4) * 1.1 - c * c * 3.4, p[2] + (k - 3) * .3 + Math.cos(k * 2) * c * .7], r: [c * 6 + k, k, c * 5], c: k % 2 ? PAL.planche : PAL.planche2 });
      for (const d of [0, .1, .2]) { onde(R, eau, S1(.35 + d, .7 + d), 3.6); } gerbe(R, eau, S1(.38, .72), 18, 1.9, '#d6f6ff');
      if (v > 0 && v < 1) for (let k = 0; k < 9; k++) { const w = cl(v - k * .018), y = Math.max(.1, lerp(.1, to[1], cl((w - .75) * 4))); R.draw(R.ball, { p: [lerp(p[0], to[0], w) + Math.sin(k * 2 + u * 20) * .45, y + .12 * Math.sin(u * 30 + k), lerp(p[2], to[2], w) + Math.cos(k * 2.6) * .4], s: .7 - k * .04, c: k % 2 ? '#ffffff' : '#7fdcf2', glow: .4, shadow: false }); }
      onde(R, to, S1(.84, 1), 3); gerbe(R, to, S1(.84, 1), 12, 1.2, '#d6f6ff');
    } else {
      const w = S1(.18, .72), q = [p[0] - 2 + w * 4, Math.sin(w * Math.PI) * 5.6 - .6, p[2] - .75]; onde(R, [p[0] - 2, .06, p[2] - .7], S1(.16, .45), 3); gerbe(R, [p[0] - 2, .06, p[2] - .7], S1(.16, .45), 12, 1.5, '#d6f6ff');
      if (w > 0 && w < 1) { met(R, 'poisson', q, [-Math.cos(w * Math.PI) * 1.1, Math.PI / 2, Math.sin(u * 40) * .08], 1.15); gerbe(R, q, (u * 5) % 1, 5, .7, '#d6f6ff'); }
      onde(R, [p[0] + 2, .06, p[2] - .7], S1(.7, .98), 3); gerbe(R, [p[0] + 2, .06, p[2] - .7], S1(.7, .98), 12, 1.5, '#d6f6ff'); pluie(R, p, S1(.4, 1), 14, [p[0], p[1] + 4.4, p[2] - .7]);
    }
  } else if (nom === 'vague') {
    let d = nrm(p[0] > 14 ? [p[0] - 25, 0, p[2] + 4] : [p[0] + 1, 0, p[2] - 2]); if (Math.abs(d[0]) < .3) d = [0, 0, 1]; const de = [p[0] + d[0] * 9, 0, p[2] + d[2] * 9], a = S1(0, .33), arr = i ? 0 : S1(.45, .9);
    let q = [lerp(de[0], p[0], a), 0, lerp(de[2], p[2], a)], ry = Math.atan2(-d[0], -d[2]), k = lerp(.35, 1.1, a);
    if (i && v > 0) { q = [P[0], 0, P[2]]; ry = Math.atan2(to[0] - p[0] || .01, to[2] - p[2]); k = 1.1 * (1 - S1(.8, .98)); } else if (!i && arr > 0) { q = [lerp(p[0], de[0], arr), 0, lerp(p[2], de[2], arr)]; k = 1.05 * (1 - arr); }
    const y = Math.max(0, (v > 0 ? P[1] : p[1] * a) - .35) * (arr ? 1 - arr : 1);
    if (k > .03) { R.push({ p: [q[0] - Math.sin(ry) * .9, y, q[2] - Math.cos(ry) * .9], r: ry, s: [k, k * (1 + .06 * Math.sin(u * 40)), k] }); met(R, 'vague', V0, 0, 1); for (let n = 0; n < 9; n++) { const w = (n / 8 - .5) * 1.8, h = Math.pow(1 - w * w, .55); R.draw(R.ball, { p: [w * 3.1, 1.95 * h + .08 * Math.sin(u * 50 + n * 2), .6 * h - w * w * 1.5], s: (.5 + .14 * Math.sin(n * 5)) * (.45 + .55 * h), c: '#ffffff', glow: .4 }); } R.pop(); for (let n = 0; n < 7; n++) { const w = (u * 5 + n / 7) % 1; R.sprite(F, { p: [q[0] + Math.sin(n * 2.4) * 2 * k, y + .3 + w, q[2] + Math.cos(n * 1.7) * k], s: 1.3 * k, a: .5 * (1 - w) }); } }
    onde(R, p, S1(.3, .62), 5); gerbe(R, p, S1(.3, .62), 20, 2, '#d6f6ff');
    if (i) { onde(R, to, S1(.82, 1), 4); gerbe(R, to, S1(.82, 1), 14, 1.5, '#d6f6ff'); } else pluie(R, p, S1(.34, 1), 16);
  } else if (nom === 'tornade') {
    const a = S1(0, .28), b = S1(.86, 1), e = a < 1 ? 1 - a : 0, q = [P[0] + e * 6 + b * 5, P[1], P[2] - e * 4 - b * 4], k = Math.min(1, a * 2.5) * (1 - b * b);
    if (k > .02) {
      for (let n = 0; n < 2; n++) { R.push({ p: [q[0] + .12 * Math.sin(u * 40), q[1], q[2]], r: [.06 * Math.sin(u * 25), -u * (46 + n * 17), .07 * Math.cos(u * 21)], s: [k * (1 - n * .3), k * 1.05, k * (1 - n * .3)] }); met(R, 'spirale', V0, 0, 1); R.pop(); }
      R.draw(R.geo('ile/trombe', () => potier([[1.6, 4], [1, 2.9], [.55, 1.6], [.28, .6], [.2, 0]], 16)), { p: q, s: k, c: '#dbe7f2', a: .3, glow: .4 });
      for (let n = 0; n < 16; n++) { const h = (n * .37 + u * 1.4) % 1, r = (.5 + h * h * 1.6) * k, f = -u * 34 + n * 2.4; R.draw(n % 3 ? R.geo('ile/fane', () => plaque([[-.16, 0], [0, .09], [.16, 0], [0, -.09]], .03)) : R.box, { p: [q[0] + Math.cos(f) * r, q[1] + .2 + h * 3.6 * k, q[2] + Math.sin(f) * r], r: [f, n, u * 30], s: n % 3 ? 1.2 : .16, c: ['#8fd468', '#ff9d5a', '#f79abf', '#d29a5b'][n % 4], shadow: false }); }
      for (let n = 0; n < 6; n++) { const w = (u * 6 + n / 6) % 1, f = n * 1.05 + u * 10; R.sprite(F, { p: [q[0] + Math.cos(f) * (.4 + w), q[1] + .25, q[2] + Math.sin(f) * (.4 + w)], s: 1.2 * k, c: '#eadfce', a: .6 * (1 - w) }); }
    }
    onde(R, to, S1(.85, 1), 3); gerbe(R, to, S1(.85, 1), 8, .9, '#eadfce', .2);
  }
}

/** Places de n personnages sur une case : en quinconce, pour que personne n'en cache un autre. */
const RANGS = [[], [[0, 0]], [[-.45, .05], [.45, .05]], [[-.45, .3], [.45, .3], [0, -.4]], [[-.4, .36], [.4, .36], [-.74, -.34], [.74, -.34]]];
function slots(id, n) {
  const [x, y, z] = nodes[id].p, k = nodes[id].k === 'depart' ? 1.3 : 1;
  return RANGS[cl(n | 0, 0, 4)].map(([a, b]) => [x + a * k, y, z + b * k]);
}
/** Pour les essais : le décor laisse-t-il le chemin, les places et la vue libres ? */
function controle() {
  const sur = [], vue2 = [], place = [];
  for (const o of pris) { const n = o.nom || 'semis', d = auChemin(o.x, o.z); if (d < o.r + .5) sur.push(`${n} ${d.toFixed(2)}`); const c = cache(o); if (c != null) vue2.push(`${n}(${o.x.toFixed(1)},${o.z.toFixed(1)}) cache ${c}`); }
  const pris1 = (p, r) => pris.find(o => Math.hypot(o.x - p[0], o.z - p[2]) < o.r + r && o.h > .15);
  for (const n of CASES) for (let k = 1; k <= 4; k++) for (const p of slots(n.id, k).map(p => p.map((v, i) => nodes[n.id].p[i] + (v - nodes[n.id].p[i]) / ECHELLE))) { const o = pris1(p, .33); if (o) place.push(`case ${n.id} : ${o.nom}`); }
  for (const i of [...court.spots.etoiles, ...SERVICES]) { const c = cote(i).p, o = pris1(c, .33); if (o) place.push(`côté ${i} : ${o.nom}`); if (auChemin(c[0], c[2]) < 1.1) place.push(`côté ${i} à ${auChemin(c[0], c[2]).toFixed(2)} du chemin`); if (Math.abs(sol(c[0], c[2]) - nodes[i].p[1] + .1) > .05) place.push(`côté ${i} pas au sol`); }
  return { decor: pris.length, surChemin: sur, cachent: vue2, places: place, triangles: fixe.reduce((s, q) => s + q.src.idx.length / 3, 0) | 0, formes: fixe.length };
}

const ile = { env: { ...JOUR }, view, vue, slots, cote, pas, contours, draw, playEvent, dureeEvent, preparer, charger, controle, camera: c => { camD = c; } };
export const ILES = [reduit(ile, court, fin)];
