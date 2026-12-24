// party-maison.js — le décor de « La Maison des Géants » (Duo Party) : un appartement gigantesque, ouvert comme une maison de poupée.
// Les cases sont dans party-maison-plan.js. Même contrat que party-ile.js : draw, view, vue, slots, cote, pas, playEvent, charger, controle.
// Repère : x vers la droite, z vers nous, y vers le haut. Mur du fond en z = -18, mur de gauche en x = -32 ; ni plafond, ni mur devant ou à droite.
//   chambre à gauche (lit, chevet, chaussons) · salon au milieu (canapé et son chat, table basse, télé) · bureau à droite au fond, jouets à droite devant · rebord de fenêtre derrière le canapé
import { mix, rgb } from './gl3d.js';
import { reduit, ECHELLE } from './party-cases.js';
import { plan, fin, meubles, solPlan } from './party-maison-plan.js';

const TAU = Math.PI * 2, cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t;
const sst = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const { nodes } = fin, { spots, event } = plan, CASES = plan.nodes.filter(n => !n.hors), porte = id => !plan.nodes[id].hors, genre = id => plan.nodes[id].k; // nodes : les 96 points du chemin
let camD = null; const vueCam = R => camD || R.cam; // caméra à l'échelle du décor, donnée par party-cases.js
const SERVICES = [...spots.shop, ...spots.voleur, ...spots.banque], service = id => ['shop', 'voleur', 'banque'].find(k => spots[k].includes(id));
const CAS = { bleu: '#3f8cff', rouge: '#ff4d55', event: '#2fb164', chance: '#ffb020', objet: '#ff7fbd', baron: '#5b3f8c', duel: '#ff7a33', depart: '#ffffff', pass: '#f6e7c6' };
const rayon = id => !porte(id) ? .45 : genre(id) === 'depart' ? 1.7 : 1.06;

/* ================================================================ vues conseillées */
/** Angle de la caméra : de face au milieu, un peu tournée vers la fenêtre dans la chambre et vers le salon au bureau. */
const angle = x => .24 * sst(-13, -22, x) + .13 * sst(17, 27, x);
function view(id) { const p = nodes[id].p, a = angle(p[0]); return { pos: [p[0] + Math.sin(a) * 12.5, p[1] + 9, p[2] + Math.cos(a) * 12.5], look: [p[0], p[1] + 1.2, p[2] - .6], fov: 46, near: .8 }; }
/** Vue d'ensemble : balancement devant la maison ouverte (jamais derrière un mur). */
function vue(u) { const a = 1.44 + .15 * Math.sin(u * TAU); return { pos: [5 + Math.sin(a) * 85, 72, -2 + Math.cos(a) * 85], look: [5, 2, -4], fov: 50, near: 4, far: 420 }; }

/* ================================================================ atelier : formes regroupées par couleur (mêmes outils que l'île) */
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
      return [...new Set(sacs.values())].filter(g => g.idx.length).map((g, i) => { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; g.pos.forEach((v, j) => { a[j % 3] = Math.min(a[j % 3], v); b[j % 3] = Math.max(b[j % 3], v); }); return { key: `maison/${nom}:${i}`, src: g, mat: g.mat, o: a.map((v, j) => (v + b[j]) / 2), r: Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2 }; });
    },
  };
  return X;
}
/** Coussin, galet, corps mou : boule carrée (e = 1 : boule ; e = .2 : presque une boîte). Taille 1. */
const mou = (e = .35, n = 18) => une(`m${e},${n}`, () => { const g = vide(), m = n * .6 | 0, k = (v, q) => Math.sign(v) * Math.pow(Math.abs(v), q), ec = v => v + (1 - e) * .5 * Math.sin(v * 4) * -.42; // points resserrés vers les arrondis
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const t = ec((.5 - j / m) * Math.PI), f = ec(i / n * TAU), c = Math.cos(t), s = Math.sin(t), a = Math.cos(f), b = Math.sin(f); pt(g, [k(c, e) * k(a, e) / 2, k(s, e) / 2, k(c, e) * k(b, e) / 2], nrm([k(c, 2 - e) * k(a, 2 - e), k(s, 2 - e), k(c, 2 - e) * k(b, 2 - e)])); if (i && j) { const q = j * (n + 1) + i; g.idx.push(q - n - 2, q - n - 1, q, q - n - 2, q, q - 1); } }
  return g; });
/** Tuyau le long de points [x,y,z] : lacet, câble, bras de lampe, queue ; r = rayon ou fonction de 0..1. */
function tuyau(pts, r = .05, n = 6, lisse = 0) {
  if (lisse) { const o = [], at = i => pts[cl(i, 0, pts.length - 1)]; for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < lisse; k++) { const t = k / lisse, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; o.push([0, 1, 2].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); } o.push(at(99)); pts = o; }
  const g = vide(), L = pts.length; let av = null;
  for (let i = 0; i < L; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(L - 1, i + 1)], d = nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); let u = av || (Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0]); const k = u[0] * d[0] + u[1] * d[1] + u[2] * d[2]; u = nrm([u[0] - k * d[0], u[1] - k * d[1], u[2] - k * d[2]]); av = u;
    const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], R = typeof r === 'function' ? r(i / (L - 1)) : r;
    for (let j = 0; j <= n; j++) { const f = j / n * TAU, c = Math.cos(f), s = Math.sin(f), m = [0, 1, 2].map(q => u[q] * c + v[q] * s); pt(g, [0, 1, 2].map(q => pts[i][q] + m[q] * R), m); if (i && j) { const q = i * (n + 1) + j; g.idx.push(q - n - 2, q - n - 1, q, q - n - 2, q, q - 1); } }
  }
  return g;
}
const anneau = (R = .5, r = .1, n = 18) => une(`an${R},${r},${n}`, () => tuyau(Array.from({ length: n + 1 }, (_, i) => [Math.cos(i / n * TAU) * R, 0, Math.sin(i / n * TAU) * R]), r, 7));
const coeur = d => plaque(Array.from({ length: 22 }, (_, i) => { const t = -i / 22 * TAU, s = Math.sin(t); return [+(s * s * s * .52).toFixed(3), +((13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 32 + .04).toFixed(3)]; }), d);
const etoile = d => plaque(Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? .22 : .5, a = Math.PI / 2 + i * Math.PI / 5; return [+(Math.cos(a) * r).toFixed(3), +(Math.sin(a) * r).toFixed(3)]; }), d);
/** Drap posé sur une grille : h(x,z) hauteur, col(i,j) couleur de chaque carreau (normales lissées). */
function drap(X, x0, x1, z0, z1, nx, nz, h, col, secteur) {
  const dx = (x1 - x0) / nx, dz = (z1 - z0) / nz, P = (i, j) => { const x = x0 + i * dx, z = z0 + j * dz, y = h(x, z), e = .06; return y == null ? null : { p: [x, y, z], n: nrm([((h(x - e, z) ?? y) - (h(x + e, z) ?? y)) / (2 * e), 1, ((h(x, z - e) ?? y) - (h(x, z + e) ?? y)) / (2 * e)]) }; }, G = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) G.push(P(i, j));
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = [G[j * (nx + 1) + i], G[j * (nx + 1) + i + 1], G[(j + 1) * (nx + 1) + i + 1], G[(j + 1) * (nx + 1) + i]]; if (q.some(v => !v)) continue; const g = X.sac(col(i, j), x0 + i * dx, z0 + j * dz), k = pt(g, q[0].p, q[0].n); for (const v of q.slice(1)) pt(g, v.p, v.n); g.idx.push(k, k + 2, k + 1, k, k + 3, k + 2); }
}

/* ================================================================ sol, chemin, places */
const PAL = { bois: '#c68a55', bois2: '#b37845', boisC: '#e2b27c', noyer: '#8f5d3c', creme: '#fff4e0', blanc: '#fffaf0', or: '#ffc83d', corail: '#ff7a6b', lilas: '#b7a4ff', rose: '#ff8fb1', nuit: '#3a3560', sauge: '#9dbfa4', petrole: '#2f8c8f', encre: '#33304a' };
const LIVRES = ['#e8685c', '#4c86c6', '#f2b544', '#5fae8c', '#8a6cc9', '#e88aa8', '#3f6f8f', '#d98a4e'];
/** Toboggan de couverture : le milieu suit les cases 44 à 49, la hauteur a un palier à chaque case. */
const GLISSE = [45, 46, 47, 48, 49].map(i => nodes[i].p);
function glisse(x, z) { // → [écart au milieu, hauteur] ou null
  if (z < -.6 || z > 7.6) return null; let i = 0; while (i < 3 && GLISSE[i + 1][2] < z) i++;
  const a = GLISSE[i], b = GLISSE[i + 1], u = (z - a[2]) / (b[2] - a[2]); return [x - lerp(a[0], b[0], cl(u, 0, 1.2)), lerp(a[1], b[1], sst(.3, .7, u)) - .1];
}
const sol = (x, z) => { const g = glisse(x, z), y = solPlan(x, z); return g && Math.abs(g[0]) < 2.1 && g[1] > y ? g[1] : y; };
/** Le sol est-il plat sur un rond de rayon r ? */
const plat = (x, z, r) => { const y = sol(x, z); for (let k = 0; k < 10; k++) if (Math.abs(sol(x + Math.cos(k * .628) * r, z + Math.sin(k * .628) * r) - y) > .03) return false; return x > -31.5 && x < 35.6 && z < 15.6; };
const segs = nodes.flatMap(n => n.next.map(q => [n.p, nodes[q].p, n.id, q]));
const auChemin = (x, z) => { let m = 99; for (const [a, b] of segs) { const dx = b[0] - a[0], dz = b[2] - a[2], t = cl(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz)); m = Math.min(m, Math.hypot(a[0] + dx * t - x, a[2] + dz * t - z)); } return m; };
const pas = (a, b, u) => { const p = nodes[a].p, q = nodes[b].p; return [lerp(p[0], q[0], u), lerp(p[1], q[1], sst(.3, .7, u)), lerp(p[2], q[2], u)]; };

/* ---- ce qui prend de la place : { x, z, r, h, y, nom } ; sert à placer les étoiles, à peindre les ombres et à vérifier */
const pris = [];
const prend = (x, z, r, h, y = sol(x, z), nom = '') => { const o = { x, z, r, h, y, nom }; pris.push(o); return o; };
/** Le décor o passe-t-il entre un personnage et la caméra (recul compris aux embranchements) ? */
let rayons = null;
function cache(o) {
  rayons ||= segs.flatMap(([, , i, j]) => [0, .5].map(u => { const p = pas(i, j, u), v = view(i), c = v.pos.map((q, k) => q - nodes[i].p[k]); return { p, dx: c[0], dy: c[1], dz: c[2], L: c[0] * c[0] + c[2] * c[2], n: i + (u ? '-' + j : ''), m: nodes[i].next.length > 1 ? 1.55 : 1.15 }; }));
  const R = o.r + (o.h > 1.5 ? .45 : .3);
  for (const { p, dx, dy, dz, L, n, m } of rayons) { const a = o.x - p[0], b = o.z - p[2], t = cl((a * dx + b * dz) / L, 0, m), y = p[1] + .35 + dy * t; if (t > .01 && y < o.y + o.h && y + 1.3 > o.y && Math.hypot(dx * t - a, dz * t - b) < R) return n; }
  return null;
}
/** Place libre à côté d'une case : la plus dégagée, plutôt derrière ou sur le côté que devant. */
const cotes = new Map(), ACCUEIL = { 10: [-1.8, -1.1], 21: [-1.75, -1.1], 50: [1.75, -.95], 12: [-1.6, -1.15], 34: [-.15, -1.8], 2: [-.45, -1.8], 39: [-.1, -1.8] }; // devant chaque étal, tente ou tirelire
function cote(id) {
  let o = cotes.get(id); if (o) return o;
  const [x, y, z] = nodes[id].p; let best = -99;
  if (ACCUEIL[id]) { const [a, b] = ACCUEIL[id]; o = { p: [x + a, sol(x + a, z + b), z + b], ry: Math.atan2(-a, -b) * .5 }; cotes.set(id, o); return o; }
  for (let k = 0; k < 24; k++) {
    const a = k / 24 * TAU, r = id === 0 ? 2.4 : 2, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, h = sol(X, Z);
    const n = Math.min(auChemin(X, Z), 1.6) * 2 - (plat(X, Z, .55) ? 0 : 2.5) - Math.abs(h - y + .1) * 6 - (Math.sin(a) > .3 ? 1.2 * Math.sin(a) : 0) - Math.abs(Math.cos(a)) * .3 - (pris.some(q => q.h > .15 && Math.abs(q.y - y) < 1.5 && Math.hypot(q.x - X, q.z - Z) < q.r + .45) ? 6 : 0);
    if (n > best) { best = n; o = { p: [X, Math.abs(h - y + .1) < .7 ? h : y - .1, Z], ry: Math.atan2(x - X, z - Z) * .5 }; }
  }
  cotes.set(id, o); return o;
}

/* ================================================================ petits meubles et objets réutilisés */
/** Livre couché : deux plats, un dos, des pages. */
function livre(X, p, ry, w, h, d, c) { const e = Math.min(.09, h * .16); X.push(p, ry); for (const k of [0, 1]) X.pose(c, boite(+w.toFixed(2), +e.toFixed(3), +d.toFixed(2), .02), [0, k ? h - e / 2 : e / 2, 0]); X.pose(c, boite(.1, +h.toFixed(2), +d.toFixed(2), .03), [-w / 2 + .05, h / 2, 0]); X.pose('#fbf0d9', boite(+(w - .14).toFixed(2), +(h - e * 2).toFixed(3), +(d - .14).toFixed(2), .01), [.02, h / 2, 0]); X.pose('#ffe08a', boite(.012, +(h * .3).toFixed(3), +(d * .5).toFixed(2), .004), [-w / 2 - .003, h / 2, 0]); X.pop(); }
/** Pile de livres de y0 à y1, bien droite en haut. */
function pile(X, x, z, y0, y1, g, w = 2.15, d = 1.95) { const h = hasard(g * 31 + 7); let y = y0, i = 0; while (y < y1 - .02) { let e = .34 + h() * .34; if (y1 - y - e < .3) e = y1 - y; livre(X, [x + (h() - .5) * .16, y, z + (h() - .5) * .16], (h() - .5) * .5 + (h() < .5 ? Math.PI : 0), w - h() * .1, e, d, LIVRES[(g * 3 + i++ * 5 + (h() * 2 | 0)) % LIVRES.length]); y += e; } }
/** Cube de bois peint, avec sa lettre ou son motif en relief sur les faces visibles. */
function cube(X, p, ry, s, c, m = '') { X.push(p, ry, s); X.pose('#f3d9ae', boite(1, 1, 1, .07), [0, .5, 0]); for (let k = 0; k < 4; k++) { X.push([0, .5, 0], k * Math.PI / 2); X.pose(c, boite(.86, .86, .03, .02), [0, 0, .495]); X.pose('#fff6e4', boite(.7, .7, .03, .02), [0, 0, .505]); if (m === 'coeur') X.pose(c, coeur(.04), [0, -.02, .52], 0, [.5, .5, 1]); else if (m === 'etoile') X.pose(c, etoile(.04), [0, 0, .52], 0, [.56, .56, 1]); else if (m === 'rond') X.pose(c, tube(.5, .5, 16), [0, 0, .52], [Math.PI / 2, 0, 0], [.44, .04, .44]); else for (const t of LETTRES[m] || []) X.pose(c, boite(t[2], t[3], .04, .02), [t[0], t[1], .525], [0, 0, t[4] || 0]); X.pop(); } X.pose(c, boite(.8, .02, .8, .01), [0, 1.003, 0]); X.pop(); }
const LETTRES = { A: [[-.13, 0, .1, .52, -.24], [.13, 0, .1, .52, .24], [0, -.07, .26, .09]], B: [[-.15, 0, .1, .5], [.02, .2, .28, .1], [.02, 0, .28, .1], [.02, -.2, .28, .1], [.17, .1, .1, .16], [.17, -.1, .1, .16]], D: [[-.15, 0, .1, .5], [0, .2, .26, .1], [0, -.2, .26, .1], [.17, 0, .1, .34]], U: [[-.17, .04, .1, .44], [.17, .04, .1, .44], [0, -.2, .34, .1]], O: [[-.17, 0, .1, .38], [.17, 0, .1, .38], [0, .2, .28, .1], [0, -.2, .28, .1]] };
/** Crayon de a à b (pointe en b). */
function crayon(X, a, b, c, r = .16) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d); X.push(a, [Math.PI / 2 - Math.asin(d[1] / L), Math.atan2(d[0], d[2]), 0]); X.pose('#ff9fb5', tube(.5, .5, 10), [0, .12, 0], 0, [r * 1.9, .24, r * 1.9]); X.pose('#d8dbe6', tube(.5, .5, 10), [0, .32, 0], 0, [r * 2.05, .18, r * 2.05]); const l = L - .4 - r * 3.4; X.pose(c, tube(.5, .5, 6), [0, .4 + l / 2, 0], 0, [r * 2.1, l, r * 2.1]); X.pose('#f3d3a2', tube(.18, .5, 6), [0, .4 + l + r * 1.35, 0], 0, [r * 2.1, r * 2.7, r * 2.1]); X.pose(c, cone(6), [0, L - r * .42, 0], 0, [r * .78, r * .9, r * .78]); X.pop(); }
/** Rangée de livres debout, un peu de travers au bout. */
function rangee(X, p, n, g, hh = 2.4, d = 1.5) { const h = hasard(g); let x = 0; for (let i = 0; i < n; i++) { const w = .28 + h() * .36, H2 = hh * (.72 + h() * .28), c = LIVRES[(h() * LIVRES.length) | 0], a = i === n - 1 ? .2 : 0; X.push([p[0] + x + w / 2 + (a ? .28 : 0), p[1], p[2]], [0, 0, a]); X.pose(c, boite(+w.toFixed(2), +H2.toFixed(2), d, .05), [0, H2 / 2, 0]); X.pose('#fbf0d9', boite(+(w * .7).toFixed(2), .03, d - .1, .01), [0, H2 + .004, 0]); for (const k of [.2, .8]) X.pose('#ffe6a8', boite(+(w + .01).toFixed(2), .07, .03, .01), [0, H2 * k, d / 2]); X.pop(); x += w + .02; } return x; }
/** Pelote de laine. */
function pelote(X, p, s, c, c2) { X.pose(c, boule(14), p, 0, s); const h = hasard(s * 100 | 0); for (let i = 0; i < 13; i++) X.pose(i % 3 ? c : c2, anneau(.5, .035, 16), p, [h() * 3, h() * 6, h() * 3], s * (.97 + h() * .05)); }
/** Peluche assise : ours (o = 0) ou lapin (o = 1). */
function peluche(X, p, ry, s, c, c2, o = 0) {
  X.push(p, ry, s); X.pose(c, boule(14), [0, .95, 0], 0, [1.75, 1.95, 1.55]); X.pose(c2, boule(12), [0, .88, .32], 0, [1.2, 1.4, 1.15]); X.pose(c, boule(14), [0, 2.25, .08], 0, [1.6, 1.42, 1.4]); X.pose(c2, boule(10), [0, 2.02, .62], 0, [.74, .56, .6]); X.pose('#5a3a3a', boule(7), [0, 2.16, .92], 0, [.22, .15, .14]);
  for (const k of [-1, 1]) { X.pose('#2b2030', boule(7), [.3 * k, 2.42, .7], 0, .17); X.pose('#ffffff', boule(5), [.33 * k, 2.47, .775], 0, .055); X.pose('#ff9fa8', boule(7), [.52 * k, 2.1, .58], 0, [.24, .16, .1]);
    if (o) { X.pose(c, mou(.8, 10), [.36 * k, 3.35, 0], [-.12, 0, -.16 * k], [.42, 1.6, .28]); X.pose('#ffb9c4', mou(.8, 8), [.365 * k, 3.35, .1], [-.12, 0, -.16 * k], [.24, 1.25, .16]); } else { X.pose(c, boule(9), [.6 * k, 2.85, 0], 0, [.58, .58, .36]); X.pose(c2, boule(8), [.6 * k, 2.85, .1], 0, [.36, .36, .24]); }
    X.pose(c, boule(10), [.86 * k, 1.25, .28], [-.5, 0, .5 * k], [.5, 1.15, .52]); X.pose(c, boule(10), [.62 * k, .3, .85], [.1, .3 * k, 0], [.62, .6, 1.25]); X.pose(c2, boule(9), [.72 * k, .34, 1.44], [0, .3 * k, 0], [.44, .46, .16]); }
  X.pose('#e8685c', plaque([[-.32, -.18], [-.32, .18], [0, .05], [.32, .18], [.32, -.18], [0, -.05]], .16), [0, 1.62, .72]); X.pop();
}
/** Pot de fleurs et sa plante : 0 cactus, 1 tulipes, 2 grande feuille, 3 succulente. */
function pot(X, p, s, c, k) {
  X.push(p, 0, s); X.pose(c, potier([[0, .8], [.44, .8], [.5, .84], [.56, .84], [.56, .66], [.5, .64], [.38, 0], [0, 0]], 16), V0); X.pose('#6b4a38', tube(.46, .46, 14), [0, .78, 0], 0, [1, .06, 1]);
  if (k === 0) { X.pose('#5fae74', mou(.8, 12), [0, 1.4, 0], 0, [.62, 1.3, .62]); for (let i = 0; i < 8; i++) X.pose('#4c9862', tuyau([[0, -.6, 0], [.18, -.42, 0], [.31, 0, 0], [.18, .42, 0], [0, .62, 0]], .03, 4), [0, 1.4, 0], i / 8 * TAU); X.pose('#5fae74', mou(.8, 10), [.45, 1.45, 0], [0, 0, -.5], [.28, .6, .28]); X.pose('#ff8fb1', boule(8), [0, 2.08, .04], 0, [.3, .2, .3]); X.pose('#ffd84d', boule(6), [0, 2.17, .04], 0, .1); }
  if (k === 1) for (let i = 0; i < 6; i++) { const a = i * 1.05, r = i ? .24 : 0, h = 1.1 + (i * 37 % 5) * .1, q = [Math.cos(a) * r, 0, Math.sin(a) * r]; X.pose('#5aa552', tuyau([[q[0] * .5, .7, q[2] * .5], [q[0] * 1.4, .7 + h * .6, q[2] * 1.4], [q[0] * 2, .7 + h, q[2] * 2]], .035, 5)); X.pose(['#ff6f91', '#ffcf4a', '#ff9d6b'][i % 3], potier([[0, .2], [.1, .26], [.18, .06], [.12, -.12], [0, -.16]], 8), [q[0] * 2, .8 + h, q[2] * 2]); X.pose('#6fbf62', plaque([[-.07, 0], [.07, 0], [.09, .4], [0, .85], [-.08, .4]], .02), [q[0] * .9, .72, q[2] * .9], [.35 * Math.sin(a), a, -.35 * Math.cos(a)]); }
  if (k === 2) for (let i = 0; i < 9; i++) { const a = i * 2.4, l = 1 + (i * 53 % 7) * .13, t = [Math.cos(a) * l * .62, .8 + l * 1.05, Math.sin(a) * l * .62]; X.pose('#3f8f5a', tuyau([[0, .75, 0], [t[0] * .3, t[1] * .7, t[2] * .3], t], .035, 5)); X.push(t, [0, -a, 0]); X.pose(i % 2 ? '#4fae6c' : '#3d9a5c', mou(.9, 10), [.3, -.04, 0], [0, 0, -.55], [1, .05, .78]); X.pose('#8fd49a', boite(.8, .02, .03, .005), [.31, -.02, 0], [0, 0, -.55]); X.pop(); }
  if (k === 3) for (let j = 0; j < 3; j++) for (let i = 0; i < 9 - j * 2; i++) { const a = i / (9 - j * 2) * TAU + j * .4, r = .42 - j * .13; X.pose(j === 2 ? '#c9e8b8' : j ? '#a4d6b0' : '#7fc0a0', mou(.9, 8), [Math.cos(a) * r, .9 + j * .13, Math.sin(a) * r], [0, -a, .5 + j * .25], [.5 - j * .08, .15, .24]); }
  X.pop();
}
/** Point lumineux de guirlande, entre deux attaches. */
function guirlande(X, a, b, fl = .8, n = 9) { const q = Array.from({ length: n + 1 }, (_, i) => [lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n) - Math.sin(i / n * Math.PI) * fl, lerp(a[2], b[2], i / n)]); X.pose('#6b6a52', tuyau(q, .025, 4)); q.slice(1, -1).forEach(p => mob.lampions.push([p[0], p[1] - .14, p[2]])); }

/* ---- commerces */
/** Boutique : boîte d'allumettes et parasol de cocktail. */
function etal(X, p, ry, c = '#ff6b81', s = 1) {
  X.push(p, ry, s); X.pose(c, boite(2.5, .95, 1.05, .05), [0, .48, .3]); X.pose('#fff3dc', boite(2.52, .5, .7, .04), [0, .5, .5]); X.pose('#7a5240', boite(.05, .5, .9, .01), [1.26, .48, .3]); X.pose('#fff8ea', boite(2.64, .1, 1.2, .04), [0, 1, .32]); for (const k of [-1, 0, 1]) X.pose(k ? c : PAL.or, k ? etoile(.05) : coeur(.05), [k * .72, .5, .86], 0, [.36, .36, 1]);
  for (let i = 0; i < 8; i++) { const x = -1.05 + (i % 4) * .7, z = .1 + (i > 3 ? .38 : 0), q = ['#ff8a5c', '#5bb8e8', '#ffd84d', '#8fd468', '#c79bff'][i % 5]; if (i % 3 === 0) { X.pose('#ffffff', tube(.02, .02, 5), [x, 1.3, z], 0, [1, .5, 1]); X.pose(q, tube(.5, .5, 14), [x, 1.62, z], [Math.PI / 2, 0, 0], [.42, .1, .42]); } else if (i % 3 === 1) { X.pose(q, boule(8), [x, 1.2, z], 0, .3); for (const k of [-1, 1]) X.pose(q, cone(5), [x + k * .22, 1.2, z], [0, 0, k * Math.PI / 2], [.24, .18, .2]); } else X.pose(q, boite(.34, .4, .28, .05), [x, 1.25, z]); }
  X.pose('#e6c08a', tube(.05, .05, 7), [0, 1.8, -.45], [.06, 0, 0], [1, 3.4, 1]); const n = 12; for (let i = 0; i < n; i++) { X.pose(i % 2 ? '#fff6e6' : c, une('ombrelle' + i, () => { const g = vide(), P = [[0, .62], [.8, .36], [1.62, 0], [1.6, -.06]]; P.forEach(([r, y], j) => { for (const k of [0, 1]) { const f = (i + k) / n * TAU; pt(g, [Math.cos(f) * r, y - (j > 1 ? 0 : 0), Math.sin(f) * r], nrm([Math.cos(f) * .4, 1, Math.sin(f) * .4])); } if (j) { const a = j * 2; g.idx.push(a - 2, a - 1, a + 1, a - 2, a + 1, a); } }); return g; }), [0, 2.95, -.3], [.1, 0, 0]); X.pose('#d9a86a', tuyau([[0, .64, 0], [Math.cos(i / n * TAU) * 1.64, .02, Math.sin(i / n * TAU) * 1.64]], .022, 4), [0, 2.95, -.3], [.1, 0, 0]); }
  X.pose(PAL.or, boule(8), [0, 3.62, -.36], 0, .2); X.pop(); prend(p[0], p[2], 1.15 * s, 3.6 * s, p[1], 'boutique');
}
/** Banque : tirelire cochon. */
function tirelire(X, p, ry) {
  X.push(p, ry, .95); X.pose('#ff9fb8', mou(.85, 20), [0, 1.12, -.1], 0, [2.1, 1.75, 2.1]); X.pose('#ffb3c6', boule(12), [0, 1.22, .8], 0, [1.2, 1.1, .9]); X.pose('#ff86a4', mou(.6, 12), [0, 1.12, 1.24], 0, [.6, .44, .22]); for (const k of [-1, 1]) { X.pose('#c4587a', boule(6), [.13 * k, 1.12, 1.35], 0, [.11, .16, .06]); X.pose('#33222e', boule(7), [.34 * k, 1.46, 1.12], 0, .15); X.pose('#ffffff', boule(5), [.37 * k, 1.5, 1.18], 0, .05); X.pose('#ff86a4', cone(4), [.52 * k, 1.98, .5], [.5, 0, -.45 * k], [.46, .5, .18]); X.pose('#ff7f9e', boule(7), [.56 * k, 1.16, .98], 0, [.24, .16, .16]); for (const z of [-.6, .5]) X.pose('#f58aa8', tube(.22, .26, 10), [.56 * k, .25, z], 0, [1, .52, 1]); }
  X.pose('#7a3a52', boite(.62, .05, .16, .02), [0, 1.985, -.1]); X.pose('#ff86a4', tuyau([[0, 1.2, -1.1], [.16, 1.36, -1.24], [.02, 1.5, -1.3], [-.1, 1.36, -1.36], [.08, 1.28, -1.46]], .06, 6, 4)); for (let i = 0; i < 5; i++) { const a = i * 1.257; X.pose('#ffffff', boule(6), [.98, 1.15 + Math.cos(a) * .16, -.1 + Math.sin(a) * .16], 0, [.05, .18, .18]); } X.pose('#ffd84d', boule(6), [1.02, 1.15, -.1], 0, [.06, .14, .14]); X.pop();
  for (const [a, b, r] of [[-1.35, .4, 0], [-1.2, .62, .4], [1.35, .5, .9]]) for (let k = 0; k < 3; k++) X.pose(k % 2 ? '#ffd35a' : PAL.or, tube(.5, .5, 16), [p[0] + a + k * .03, p[1] + .06 + k * .11, p[2] + b], r, [.5, .1, .5]);
  mob.pieces.push([p[0], p[1] + 2.62, p[2] - .1]); prend(p[0], p[2], 1, 2.4, p[1], 'tirelire');
}
/** Repaire du raton : bonnet de laine et butin de boutons. */
function bonnet(X, p, ry, c1 = '#7a62b8', c2 = '#f2b544', s = 1, d = 1) {
  X.push(p, ry, s); X.pose(c1, potier([[0, 2.15], [.4, 2.06], [.85, 1.6], [1.12, .9], [1.18, .3]], 20), V0); for (let i = 0; i < 20; i++) { const f = i / 20 * TAU; if (Math.abs(f - Math.PI / 2) < .45) continue; X.pose(i % 4 === 0 ? '#ffffff' : i % 2 ? c1 : '#8f78cc', tuyau([[1.2, .3, 0], [1.15, .9, 0], [.88, 1.6, 0], [.42, 2.07, 0], [.05, 2.17, 0]].map(([r, y]) => [Math.cos(f) * r, y, Math.sin(f) * r]), .07, 5)); }
  for (let i = 0; i < 26; i++) { const f = i / 26 * TAU; if (Math.abs(f - Math.PI / 2) < .42) continue; X.pose(i % 2 ? c2 : '#e0a030', mou(.7, 8), [Math.cos(f) * 1.24, .3, Math.sin(f) * 1.24], -f, [.3, .62, .33]); } X.pose('#241a38', mou(.7, 12), [0, .55, .92], 0, [1, 1.35, .62]);
  X.pose('#fff3dc', boule(10), [0, 2.4, 0], 0, .62); for (let i = 0; i < 16; i++) { const a = i * 2.4, y = 1 - (i + .5) / 8, r = Math.sqrt(1 - y * y); X.pose(i % 2 ? '#ffffff' : '#ffe9c4', boule(5), [Math.cos(a) * r * .28, 2.4 + y * .28, Math.sin(a) * r * .28], 0, .2); }
  X.pop(); for (const [a, b, c, r] of [[1.45, .55, '#e8685c', .3], [1.62, .2, '#4c86c6', .24], [1.38, .28, '#f2b544', .2], [-1.4, .6, '#5fae8c', .26]]) { const q = [p[0] + a * d, p[1] + .05, p[2] + b]; X.pose(c, tube(.5, .5, 14), q, 0, [r * 2, .1, r * 2]); X.pose('#ffffff', anneau(.42, .06, 14), [q[0], q[1] + .04, q[2]], 0, [r * 2, 1, r * 2]); } X.pose(PAL.or, tube(.5, .5, 14), [p[0] + 1.5 * d, p[1] + .14, p[2] + .42], [.2, 0, .2], [.42, .08, .42]);
  prend(p[0], p[2], 1.15 * s, 2.7 * s, p[1], 'bonnet'); prend(p[0] + 1.5 * d, p[2] + .38, .35, .3, p[1], 'butin');
}

/* ================================================================ ce qui bouge */
const mob = { lampions: [], pieces: [], tasses: [], abats: [], etoiles: [], veilleuses: [] };
const modeles = new Map();
const modele = (nom, f) => { let m = modeles.get(nom); if (!m) { const X = chantier(nom); f(X); modeles.set(nom, m = X.finir()); } return m; };
const CHAT = { o: '#f2a353', f: '#d67b38', c: '#fff0dc', n: '#ff8fa0' };
const moustaches = X => { for (const k of [-1, 1]) for (const a of [-.12, .06, .24]) X.pose('#ffffff', tuyau([[.5 * k, -.24, .86], [1.05 * k, -.24 + a * .6, .92], [1.6 * k, -.3 + a * 1.6, .78]], .014, 4)); };
const crane = X => { // tête du chat, sans les yeux
  X.pose(CHAT.o, mou(.86, 20), V0, 0, [2.2, 1.8, 1.8]); for (const k of [-1, 1]) { X.pose(CHAT.c, boule(12), [.3 * k, -.36, .7], 0, [.78, .62, .62]); X.pose(CHAT.o, potier([[0, .62], [.12, .5], [.46, -.2], [.4, -.36]], 9), [.68 * k, .86, -.05], [0, 0, -.32 * k], [1, 1.15, .62]); X.pose('#ffb3ae', potier([[0, .5], [.1, .4], [.32, -.15]], 7), [.67 * k, .86, .1], [0, 0, -.32 * k], [.9, 1, .5]); X.pose(CHAT.f, tuyau([[.98 * k, -.02, .42], [1.05 * k, .05, .1], [1.02 * k, .1, -.25]], .06, 5)); X.pose(CHAT.f, tuyau([[.95 * k, -.3, .42], [1.03 * k, -.28, .1], [1 * k, -.22, -.25]], .06, 5)); }
  X.pose(CHAT.n, plaque([[-.15, .08], [.15, .08], [0, -.1]], .14), [0, -.16, 1]); for (const k of [-1, 1]) X.pose('#8a4a3a', tuyau([[0, -.26, 1.03], [.12 * k, -.38, 1.01], [.28 * k, -.36, .96]], .025, 4)); for (const x of [-.28, 0, .28]) X.pose(CHAT.f, tuyau([[x * .8, .86, .1], [x, .72, .5], [x * .9, .5, .76]], .075, 5)); moustaches(X);
};
const roue4 = (X, y = .16, w = .34, l = .34, c = '#e8685c') => { for (const k of [-1, 1]) for (const z of [-l, l]) { X.pose(c, tube(.5, .5, 14), [w * k, y, z], [0, 0, Math.PI / 2], [.34, .1, .34]); X.pose('#fff3dc', tube(.5, .5, 8), [(w + .06) * k, y, z], [0, 0, Math.PI / 2], [.12, .04, .12]); } };
const chose = {
  chatdort: X => { // roulé en boule, tête sur les pattes, tournée vers nous
    X.pose('#ffe2b4', mou(.55, 22), [.1, .12, .1], 0, [6.4, .55, 4.5]); X.pose('#f7b8a4', anneau(.5, .055, 28), [.1, .22, .1], 0, [6.2, 4.4, 4.3]);
    X.pose(CHAT.o, mou(.84, 26), [.5, 1.45, -.15], 0, [5, 2.75, 3.3]); X.pose(CHAT.o, boule(16), [1.85, 1.2, .55], 0, [2.5, 2.2, 2.5]); X.pose(CHAT.c, boule(12), [-.9, .75, 1], 0, [1.7, 1, 1.4]);
    for (const x of [-.7, .15, 1, 1.85, 2.5]) { const u = (x - .5) / 2.5, f = Math.pow(1 - Math.pow(Math.abs(u), 2.38), .42), q = []; for (let i = 0; i <= 10; i++) { const a = (.12 + .5 * i / 10) * Math.PI; q.push([x + Math.sin(a * 2) * .08, 1.45 + 1.39 * f * Math.sin(a) ** .84, -.15 + 1.66 * f * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** .84]); } X.pose(CHAT.f, tuyau(q, t => .13 * Math.sin(Math.PI * (.08 + t * .84)) + .015, 6)); }
    for (const x of [-2.35, -1.2]) { X.pose(CHAT.c, mou(.75, 12), [x, .5, 1.75], [0, .1, 0], [.95, .56, 1.3]); for (const k of [-.16, .16]) X.pose('#e9c9a8', tuyau([[x + k, .42, 2.4], [x + k, .62, 2.36]], .02, 4)); }
    X.push([-1.75, 1.42, 1.15], [.16, -.12, .13]); crane(X); for (const k of [-1, 1]) X.pose('#5a3428', tuyau([[.26 * k, .1, .93], [.42 * k, .0, .94], [.6 * k, .02, .88], [.74 * k, .14, .77]], .04, 5, 3)); X.pop();
  },
  chattete: X => { crane(X); for (const k of [-1, 1]) { X.pose('#ffffff', boule(12), [.48 * k, .14, .68], [0, .32 * k, 0], [.66, .68, .4]); X.pose('#9fe07a', boule(12), [.485 * k, .14, .74], [0, .32 * k, 0], [.56, .6, .36]); } },
  pupilles: X => { for (const k of [-1, 1]) { X.pose('#1d1626', boule(9), [.49 * k, .14, .88], [0, .3 * k, 0], [.24, .42, .14]); X.pose('#ffffff', boule(6), [.55 * k, .27, .96], 0, .1); } },
  patte: X => { X.pose(CHAT.o, tuyau([[0, 0, 0], [0, .1, -1.6], [0, .5, -3.4], [0, 1.2, -5.4]], t => .62 + t * .22, 12, 4)); for (const z of [-1.4, -2.4, -3.4]) X.pose(CHAT.f, anneau(.5, .07, 14), [0, .1 - z * .12, z], [Math.PI / 2 - .2, 0, 0], [1.34 - z * .04, 1.6, 1.34 - z * .04]); X.pose(CHAT.c, mou(.8, 14), [0, 0, .25], 0, [1.6, 1.25, 1.6]); for (const k of [-.48, -.16, .16, .48]) { X.pose(CHAT.c, boule(9), [k, -.05 + .08 * Math.cos(k * 3), .92], 0, [.42, .5, .5]); X.pose(CHAT.n, boule(6), [k * .95, -.34, .95], 0, [.2, .12, .22]); } X.pose(CHAT.n, boule(9), [0, -.56, .3], 0, [.6, .16, .5]); },
  coup: X => { for (const k of [-.45, 0, .45]) X.pose('#ffffff', tuyau(Array.from({ length: 13 }, (_, i) => { const a = (i / 12 - .5) * 2.1; return [Math.sin(a) * 2.2, k + .5 * Math.cos(a), Math.cos(a) * 1.5 - 1]; }), t => .1 * Math.sin(t * Math.PI) + .005, 5)); },
  poussiere: X => { // boule de duvet : un cœur tout doux, une toison de petits poils, de grands yeux
    X.pose('#e2d8ec', une('duvet', () => { const g = vide(), n = 26, m = 16; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const a = j / m * Math.PI, f = i / n * TAU, d = [Math.sin(a) * Math.cos(f), Math.cos(a), Math.sin(a) * Math.sin(f)], r = .385 * (1 + .045 * Math.sin(f * 4 + a * 3) * Math.sin(a * 5) * Math.sin(a)); pt(g, d.map(q => q * r), d); if (i && j) { const q = j * (n + 1) + i; g.idx.push(q - n - 2, q - n - 1, q, q - n - 2, q, q - 1); } } return g; }), [0, .42, 0]);
    for (let i = 0; i < 120; i++) { const y = 1 - (i + .5) / 60, a = i * 2.39996, r = Math.sqrt(1 - y * y), d = nrm([Math.cos(a) * r, y + .12, Math.sin(a) * r]); if (d[2] > .62 && Math.abs(d[1]) < .5) continue; const R = .37, e = .46 + (i * 7 % 5) * .022, w = .042, u = nrm([d[2], 0, -d[0] + .001]), v = [d[1] * u[2], d[2] * u[0] - d[0] * u[2], -d[1] * u[0]], g = X.sac(i % 3 ? '#e9e1f1' : '#d3c6e0', 0, 0), P = (k, h) => { const p = [0, 1, 2].map(q => d[q] * h + (u[q] * Math.cos(k) + v[q] * Math.sin(k)) * w); p[1] += .42; return p; }; g.idx.push(...(() => { const o = []; for (let k = 0; k < 3; k++) { o.push(pt(g, P(k * 2.094, R), d)); } const c = pt(g, [d[0] * e, d[1] * e + .42 - .012, d[2] * e], d); return [o[0], o[1], c, o[1], o[2], c, o[2], o[0], c]; })()); }
    for (const [x, z, a] of [[0, 0, .5], [.09, .03, -.8]]) X.pose('#f1ebf7', tuyau([[0, 0, 0], [.02, .12, 0], [.1, .17, 0], [.13, .1, 0], [.08, .08, 0]], .02, 5, 3), [x, .8, z], a);
    for (const k of [-1, 1]) { X.pose('#ffffff', boule(10), [.15 * k, .5, .33], [0, .25 * k, 0], [.27, .32, .17]); X.pose('#2a2038', boule(8), [.14 * k, .49, .405], 0, [.14, .18, .08]); X.pose('#ffffff', boule(5), [.165 * k, .54, .44], 0, .045); X.pose('#a994bd', boule(7), [.15 * k, .06, .12], 0, [.2, .13, .28]); X.pose('#ff9fb8', boule(7), [.29 * k, .37, .3], 0, [.14, .08, .08]); } X.pose('#7a4a68', boule(6), [0, .36, .385], 0, [.09, .06, .05]); },
  fanion: X => { X.pose('#e6c08a', tube(.03, .03, 5), [.42, .95, .1], 0, [1, 1.3, 1]); X.pose('#ff6b81', plaque([[0, .2], [.55, 0], [0, -.2]], .03), [.44, 1.38, .1]); },
  souris: X => { X.pose('#9aa0b8', mou(.9, 12), [0, .42, -.06], 0, [.56, .74, .6]); X.pose('#4c86c6', mou(.8, 12), [0, .36, -.05], 0, [.6, .5, .64]); X.pose('#9aa0b8', boule(11), [0, .92, .06], 0, [.52, .48, .56]); X.pose('#c4c8d8', cone(9), [0, .87, .36], [Math.PI / 2, 0, 0], [.28, .3, .24]); X.pose('#ff8fa0', boule(6), [0, .88, .52], 0, .1); for (const k of [-1, 1]) { X.pose('#9aa0b8', boule(9), [.28 * k, 1.17, -.02], 0, [.38, .38, .12]); X.pose('#ffb9c4', boule(8), [.28 * k, 1.17, .04], 0, [.25, .25, .08]); X.pose('#241d30', boule(6), [.12 * k, .98, .29], 0, .09); X.pose('#9aa0b8', boule(7), [.2 * k, .5, .28], [.4, 0, 0], [.13, .13, .34]); X.pose('#ffb9c4', boule(6), [.14 * k, .05, .06], 0, [.17, .1, .28]); X.pose('#ffd84d', boule(5), [.13 * k, .56, .25], 0, .06); } X.pose('#f2b544', potier([[0, .2], [.18, .16], [.25, .02], [.25, 0]], 12), [0, 1.13, .04], [-.1, 0, 0]); X.pose('#f2b544', boite(.34, .03, .2, .01), [0, 1.13, .28], [.15, 0, 0]); X.pose('#ff9fb0', tuyau([[0, .2, -.3], [.1, .14, -.6], [-.08, .2, -.85], [.05, .38, -1.05]], .03, 5, 4)); },
  chariot: X => { X.pose('#e8685c', boite(.95, .34, 1.5, .04), [0, .46, 0]); X.pose('#fff3dc', boite(.97, .2, 1, .03), [0, .46, 0]); roue4(X, .18, .5, .48, '#5fae8c'); X.pose('#7a5240', tuyau([[0, .45, .75], [0, .5, 1.3]], .03, 5)); X.pose('#f08aa4', mou(.4, 10), [-.12, .84, -.3], [0, .5, 0], [.62, .32, .5]); X.pose('#f08aa4', mou(.4, 10), [-.24, 1.05, -.47], [0, .5, 0], [.62, .5, .2]); X.pose('#d29a5b', boite(.5, .42, .5, .03), [.12, .85, .32], .3); X.pose('#fff3dc', boite(.51, .06, .12, .01), [.12, 1.05, .32], .3); X.pose('#e6c08a', tube(.03, .03, 5), [.22, 1.35, .26], [0, 0, -.1], [1, .6, 1]); X.pose('#ffd98a', cone(9), [.26, 1.66, .26], [0, 0, -.1], [.42, .32, .42]); X.pose('#4c86c6', tuyau([[.4, .66, -.6], [0, 1.24, -.4], [-.42, .66, .1]], .025, 4)); },
  aspi: X => { X.pose('#3a3d52', potier([[0, .5], [.98, .5], [1.06, .42], [1.08, .2], [1.02, .08], [0, .06]], 26), V0); X.pose('#f7f8fc', potier([[0, .64], [.7, .64], [.88, .58], [.96, .48], [.96, .42]], 26), V0); X.pose('#c9cfe0', anneau(.5, .035, 22), [0, .63, -.1], 0, [1.1, 1, 1.1]); X.pose('#e6eaf4', potier([[0, .22], [.24, .2], [.3, .1], [.3, 0]], 16), [0, .62, -.1]); X.pose('#23263a', mou(.4, 12), [0, .42, .93], [-.12, 0, 0], [.98, .34, .3]); X.pose('#ffd84d', boite(.7, .05, .14, .02), [0, .66, -.66]); },
  yeuxaspi: X => { for (const k of [-1, 1]) X.pose('#ffffff', mou(.5, 8), [.22 * k, .43, 1.06], 0, [.17, .2, .06]); },
  brosse: X => { for (let i = 0; i < 6; i++) X.pose(i % 2 ? '#ffb020' : '#5bb8e8', boite(.07, .04, .5, .01), [Math.sin(i * 1.047) * .24, 0, Math.cos(i * 1.047) * .24], i * 1.047); },
  poisson: X => { X.pose('#ff8a3c', boule(12), V0, 0, [.36, .46, .66]); X.pose('#ffc27a', boule(9), [0, -.07, .06], 0, [.3, .34, .5]); X.pose('#ff6a2e', plaque([[0, .06], [-.36, .3], [-.3, 0], [-.36, -.3], [0, -.06]], .04), [0, 0, -.26], -Math.PI / 2); X.pose('#ff6a2e', plaque([[-.18, 0], [.16, 0], [-.12, .22]], .04), [0, .2, 0], -Math.PI / 2); for (const k of [-1, 1]) { X.pose('#ffffff', boule(7), [.14 * k, .06, .2], 0, .15); X.pose('#241d30', boule(6), [.19 * k, .06, .23], 0, .08); X.pose('#ff6a2e', plaque([[0, 0], [.22, -.06], [.16, -.2]], .03), [.16 * k, -.08, .04], [0, k < 0 ? Math.PI : 0, 0]); } },
  loco: X => { X.pose('#e2b27c', boite(.62, .2, 1.2, .05), [0, .3, 0]); X.pose('#4c86c6', tube(.5, .5, 18), [0, .62, .16], [Math.PI / 2, 0, 0], [.5, .8, .5]); X.pose('#ffd84d', tube(.5, .5, 18), [0, .62, .57], [Math.PI / 2, 0, 0], [.54, .06, .54]); X.pose('#e8685c', boite(.6, .66, .4, .06), [0, .7, -.38]); X.pose('#fff3dc', boite(.62, .24, .24, .02), [0, .82, -.38]); X.pose('#4c86c6', boite(.74, .1, .54, .04), [0, 1.08, -.38]); X.pose('#e8685c', potier([[.14, .34], [.15, .28], [.09, .22], [.08, 0]], 12), [0, .84, .32]); X.pose('#fff2b8', boule(8), [0, .62, .62], 0, .18, 'g'); roue4(X, .19, .32, .36, '#f2b544'); },
  wagon: X => { X.pose('#e2b27c', boite(.62, .16, 1, .05), [0, .3, 0]); for (const k of [-1, 1]) { X.pose('#5fae8c', boite(.05, .3, .96, .02), [.29 * k, .5, 0]); X.pose('#5fae8c', boite(.6, .3, .05, .02), [0, .5, .46 * k]); } for (const [x, z, c] of [[-.12, .24, '#ff8fb1'], [.12, .08, '#ffd84d'], [-.1, -.12, '#8fd3ff'], [.12, -.26, '#c79bff'], [0, .02, '#ff9d6b']]) X.pose(c, boule(9), [x, .62 + (x ? 0 : .16), z], 0, .28); roue4(X, .19, .32, .3); },
  wagon2: X => { X.pose('#e2b27c', boite(.62, .16, 1, .05), [0, .3, 0]); roue4(X, .19, .32, .3, '#8a6cc9'); X.pose('#8a6cc9', boite(.5, .08, .7, .03), [0, .42, 0]); },
  toupie: X => { X.pose('#ff6b81', potier([[0, .95], [.05, .95], [.06, .66], [.16, .62], [.5, .5]], 20), V0); X.pose('#ffd84d', potier([[.5, .5], [.56, .42], [.5, .34]], 20), V0); X.pose('#5bb8e8', potier([[.5, .34], [.28, .14], [.04, 0], [0, 0]], 20), V0); for (let i = 0; i < 6; i++) X.pose('#ffffff', boule(6), [Math.cos(i * 1.047) * .36, .565, Math.sin(i * 1.047) * .36], 0, [.13, .05, .13]); },
  ballon: X => { X.pose('#ff4f78', plaque(Array.from({ length: 30 }, (_, i) => { const t = -i / 30 * TAU, s = Math.sin(t); return [+(s * s * s * .9).toFixed(3), +((13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 18.5 + .1).toFixed(3)]; }), .3), V0); for (const z of [-1, 1]) for (const k of [-1, 1]) X.pose('#ff4f78', boule(12), [.36 * k, .22, .12 * z], [0, 0, -.7 * k], [.86, 1.2, .6]); X.pose('#ffb3c6', boule(7), [-.42, .5, .4], [0, 0, .6], [.16, .3, .08]); X.pose('#e03f66', cone(6), [0, -.9, 0], 0, [.2, .18, .2]); },
  avion: X => { X.pose('#ffffff', plaque([[0, 0], [1.1, 0], [-.1, .5]], .02), [0, 0, .5], [Math.PI / 2 - .12, Math.PI / 2, 0]); X.pose('#f0f3ff', plaque([[0, 0], [1.1, 0], [-.1, -.5]], .02), [0, 0, .5], [Math.PI / 2 + .12, Math.PI / 2, 0]); X.pose('#d6dcf2', plaque([[-.6, 0], [.55, 0], [-.6, -.3]], .02), V0, -Math.PI / 2); },
  boitier: X => { for (const k of [0, 1, 2, 3]) { X.push([0, .95, 0], k * Math.PI / 2); X.pose(k % 2 ? '#8a6cc9' : '#7355b8', boite(1.9, 1.9, .1, .04), [0, 0, .9]); X.pose('#ffd84d', etoile(.06), [0, 0, .97], 0, [1.1, 1.1, 1]); for (const a of [-1, 1]) for (const b of [-1, 1]) X.pose('#ff8fb1', boule(6), [a * .72, b * .72, .95], 0, [.2, .2, .08]); X.pop(); } for (const a of [-1, 1]) for (const b of [-1, 1]) for (const y of [.06, 1.86]) X.pose(PAL.or, boule(7), [a * .92, y, b * .92], 0, .2); X.pose('#33264d', boite(1.8, .1, 1.8, .02), [0, .1, 0]); },
  couvercle: X => { X.pose('#8a6cc9', boite(2, .14, 2, .05), [0, .07, 1]); X.pose('#ffd84d', etoile(.06), [0, .16, 1], [-Math.PI / 2, 0, 0], [1.2, 1.2, 1]); },
  manivelle: X => { X.pose('#d8dbe6', tuyau([[0, 0, 0], [.3, 0, 0], [.3, .42, 0], [.55, .42, 0]], .05, 6)); X.pose('#e8685c', boule(8), [.62, .42, 0], 0, .22); },
  ressort: X => { const n = 90; X.pose('#c9cfe4', tuyau(Array.from({ length: n + 1 }, (_, i) => { const a = i / n * TAU * 6; return [Math.cos(a) * .42, i / n, Math.sin(a) * .42]; }), .065, 6)); },
  diablotin: X => { X.pose('#ff6b81', potier([[0, .5], [.34, .42], [.72, 0], [.66, -.06], [0, 0]], 14), [0, .1, 0]); for (let i = 0; i < 9; i++) X.pose(i % 2 ? '#ffd84d' : '#ffffff', boule(7), [Math.cos(i * .698) * .7, .12, Math.sin(i * .698) * .7], 0, .24); X.pose('#8fd3ff', boule(16), [0, 1.2, 0], 0, [1.3, 1.24, 1.2]); for (const k of [-1, 1]) { X.pose('#ffffff', boule(9), [.26 * k, 1.36, .46], 0, [.36, .44, .26]); X.pose('#241d30', boule(7), [.24 * k, 1.36, .58], 0, [.15, .2, .1]); X.pose('#ff9fb8', boule(7), [.46 * k, 1.05, .44], 0, [.24, .16, .12]); X.pose('#ff6b81', tuyau([[.5 * k, .3, 0], [1 * k, .55, .1], [1.25 * k, 1.05, .15]], .1, 7, 3)); X.pose('#ffffff', boule(8), [1.3 * k, 1.16, .16], 0, .34); X.pose('#ffd84d', tuyau([[.3 * k, 1.75, 0], [.52 * k, 2.12, 0], [.8 * k, 2.1, 0]], .06, 5, 3)); X.pose('#ff6b81', boule(7), [.86 * k, 2.08, 0], 0, .24); } X.pose('#ff4f5e', boule(9), [0, 1.18, .64], 0, .28); X.pose('#8a2f45', mou(.7, 10), [0, .9, .5], 0, [.56, .22, .2]); X.pose('#ff8fa0', boule(7), [.05, .85, .6], [.3, 0, 0], [.24, .1, .2]); },
  ventilo: X => { X.pose('#7fd0c4', potier([[0, .22], [.7, .2], [.86, .08], [.86, 0], [0, 0]], 20), V0); X.pose('#e9f7f4', tube(.12, .16, 10), [0, .8, -.1], 0, [1, 1.3, 1]); X.pose('#7fd0c4', mou(.8, 12), [0, 1.75, -.32], 0, [.7, .7, .9]); for (const z of [.02, .52]) { X.pose('#fffdf6', anneau(.5, .02, 26), [0, 1.75, z], [Math.PI / 2, 0, 0], [2.3, 2, 2.3]); } for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; X.pose('#fffdf6', tuyau([[Math.cos(a) * .2, Math.sin(a) * .2, .62], [Math.cos(a) * .8, Math.sin(a) * .8, .58], [Math.cos(a) * 1.15, Math.sin(a) * 1.15, .27], [Math.cos(a) * .8, Math.sin(a) * .8, -.04]], .018, 4), [0, 1.75, 0]); } X.pose('#ff8fb1', tube(.5, .5, 14), [0, 1.75, .63], [Math.PI / 2, 0, 0], [.44, .06, .44]); for (const k of [-.3, 0, .3]) X.pose('#ffffff', boule(6), [k, .22, .52], 0, [.16, .08, .16]); },
  pales: X => { for (let i = 0; i < 4; i++) { X.push(V0, [0, 0, i * Math.PI / 2]); X.pose(i % 2 ? '#ffb020' : '#ff8fb1', mou(.7, 10), [.55, .1, 0], [.35, 0, .12], [.95, .56, .06]); X.pop(); } X.pose('#ffffff', boule(9), V0, 0, .34); },
  spirale: X => { for (const [d, c] of [[0, '#ffffff'], [2.1, '#d8f1ef'], [4.2, '#aee0dc']]) { const g = vide(), n = 44; for (let i = 0; i <= n; i++) { const k = i / n, a = d + k * TAU * 2.1, r = .2 + k * k * 1.35, w = .05 + k * .1; for (const s of [-1, 1]) pt(g, [Math.cos(a) * r * (1 + s * .05), k * 3.7 + s * w, Math.sin(a) * r * (1 + s * .05)], nrm([Math.cos(a), .3, Math.sin(a)])); if (i) { const q = i * 2; g.idx.push(q - 2, q - 1, q + 1, q - 2, q + 1, q); } } X.pose(c, g); } },
  chaussette: X => { X.pose('#ff8fb1', tuyau([[0, .5, 0], [0, .1, 0], [.06, -.2, 0], [.4, -.3, 0]], .16, 8, 4)); for (const y of [.42, .22]) X.pose('#ffffff', anneau(.5, .1, 12), [0, y, 0], 0, [.34, .5, .34]); },
  coucou: X => { X.pose('#ffd84d', boule(9), V0, 0, [.4, .4, .6]); X.pose('#ffd84d', boule(9), [0, .24, .22], 0, .36); X.pose('#ff8a2e', cone(5), [0, .22, .46], [Math.PI / 2, 0, 0], [.14, .22, .12]); for (const k of [-1, 1]) { X.pose('#241d30', boule(5), [.12 * k, .3, .36], 0, .08); X.pose('#f2b544', boule(7), [.2 * k, .02, -.05], 0, [.12, .28, .46]); } },
  aile: X => { X.pose('#ffffff', plaque([[0, 0], [.16, .17], [.27, .1], [.2, -.03], [.2, -.16], [.07, -.13]], .015)); },
};

/* ================================================================ décor fixe */
let fixe = null; // { o, r, src, key, mat, mur } : mur 'n' ou 'o' = caché quand la caméra passe derrière
const N = i => nodes[i].p, bloc = (x, z, r, h, nom, y) => prend(x, z, r, h, y, nom);
const FEN = { x0: 1, x1: 17, y0: 6.1, y1: 20 }, FENO = { z0: -10, z1: 6, y0: 4.4, y1: 20 }; // fenêtre du fond, fenêtre de gauche
const ZN = -18, XO = -32, HM = 23;

/** Un mur et sa fenêtre, vus de l'intérieur, posés dans le plan z = 0 (x de a à b). */
function mur(X, a, b, F, zones) {
  const pan = (x0, x1, y0, y1, c, z = -.5, e = 1) => { if (x1 - x0 > .01 && y1 - y0 > .01) X.pose(c, boite(+(x1 - x0).toFixed(2), +(y1 - y0).toFixed(2), e, .01), [(x0 + x1) / 2, (y0 + y1) / 2, z]); };
  for (const [x0, x1, c1, c2, motif] of zones) {
    const n = Math.round((x1 - x0) / 1.05), w = (x1 - x0) / n;
    for (let i = 0; i < n; i++) { const p = x0 + i * w, q = p + w, c = i % 2 ? c1 : c2, f = q > F[0] + .01 && p < F[1] - .01; // papier peint à rayures
      if (!f) pan(p, q, 4.6, HM, c); else { if (F[2] > 4.6) pan(p, q, 4.6, F[2], c); pan(p, q, F[3], HM, c); if (p < F[0]) pan(p, F[0], F[2], F[3], c); if (q > F[1]) pan(F[1], q, F[2], F[3], c); }
      if (motif && !f && i % 2) for (let y = 6 + (i % 4 ? 0 : 1.1); y < HM - 1; y += 2.2) motif(X, [(p + q) / 2, y, .02], i + (y | 0)); }
    pan(x0, x1, 0, 4.6, '#fff6e8'); // soubassement
    const m = Math.round((x1 - x0) / 3), l = (x1 - x0) / m; for (let i = 0; i < m; i++) { const x = x0 + (i + .5) * l; X.pose('#f1e2cb', boite(+(l - .7).toFixed(2), 2.5, .08, .03), [x, 2.75, .02]); X.pose('#fffaf0', boite(+(l - 1.1).toFixed(2), 2.1, .1, .03), [x, 2.75, .04]); }
  }
  X.pose('#fffaf0', boite(b - a, .34, .36, .08), [(a + b) / 2, 4.6, .1]); X.pose('#fffaf0', boite(b - a, 1.1, .3, .08), [(a + b) / 2, .5, .08]); X.pose('#fffaf0', boite(b - a, .7, .5, .1), [(a + b) / 2, HM - .3, .1]); X.pose('#ff8f7a', boite(b - a + .3, .3, 1.3, .04), [(a + b) / 2, HM + .12, -.45]); // corniche, tranche du mur
  // châssis, croisillons
  const [x0, x1, y0, y1] = F, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; for (const x of [x0, x1]) X.pose('#ffffff', boite(.6, y1 - y0 + .6, 1.2, .08), [x, cy, -.35]); for (const y of [y0, y1]) X.pose('#ffffff', boite(x1 - x0 + .6, .6, 1.2, .08), [cx, y, -.35]);
  for (let i = 1; i < 4; i++) X.pose('#ffffff', boite(i === 2 ? .5 : .24, y1 - y0, .3, .05), [lerp(x0, x1, i / 4), cy, -.6]); for (const v of [.36, .7]) X.pose('#ffffff', boite(x1 - x0, .24, .28, .05), [cx, lerp(y0, y1, v), -.6]); X.pose(PAL.or, boule(8), [cx + .3, lerp(y0, y1, .3), -.36], 0, [.2, .5, .24]);
}
/** Rideau noué : plis verticaux. */
function rideau(X, x, y0, y1, w, s, c, c2) {
  const g = une(`rid${x},${w},${s}`, () => { const g = vide(), n = 26, m = 12; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const v = j / m, serre = v < .62 ? lerp(1, .42, sst(.2, .62, v)) : lerp(.42, .72, sst(.62, 1, v)), u = i / n, px = u * w * serre * s, d = .22 * Math.sin(u * 34) * (.5 + serre * .5), a = 34 * .22 * Math.cos(u * 34) / (w * serre); pt(g, [px, lerp(y1, y0, v), d], nrm([-a * s, .05, 1])); if (i && j) { const q = j * (n + 1) + i; g.idx.push(q - n - 2, q - 1, q, q - n - 2, q, q - n - 1); } } return g; });
  X.pose(c, g, [x, 0, .75]); X.pose(c2, mou(.6, 12), [x + w * .21 * s, lerp(y1, y0, .62), .78], [0, 0, .12 * s], [w * .52, .5, .8]);
}
/** Ce qu'on voit dehors : toits de la ville en trois rangs. */
function ville(X, a, b, g) {
  const h = hasard(g); for (let k = 0; k < 3; k++) for (let x = a; x < b;) { const w = 1.6 + h() * 2, H = 4 + k * 2.6 + h() * 3.6, z = -5.6 + -k * 1.4 + 1.4, c = [['#b98aa6', '#c79a9c', '#a884ac'], ['#c3a3c4', '#d0aeb8', '#b79cc8'], ['#d9c1da', '#e2cbd6', '#cfbce0']][k][h() * 3 | 0]; X.pose(c, boite(+w.toFixed(1), +H.toFixed(1), .8, .04), [x + w / 2, H / 2 - 2, z]); if (h() < .6) X.pose(['#a8607a', '#b87a96', '#cda9c4'][k], plaque([[-w / 2 - .15, 0], [w / 2 + .15, 0], [0, w * .5]].map(q => q.map(v => +v.toFixed(2))), .9), [x + w / 2, H - 2, z]); else X.pose('#8f6a86', boite(.3, .7, .3, .03), [x + w * .7, H - 1.7, z]); for (let y = .2; y < H - 3; y += .95) for (let q = .4; q < w - .3; q += .62) if (h() < .72) X.lieu([x + q, y, z + .42], ((L) => (p, r) => L.push([...p, r]))(h() < .45 ? mob.vitres : mob.vitres2)); x += w + .1; }
}
function murs(Xn, Xo, Dn, Do) {
  const fleur = (X, p, i) => { X.pose(i % 2 ? '#f0b59a' : '#eec28f', plaque([[0, .2], [.13, 0], [0, -.2], [-.13, 0]], .02), p); }, nuitee = (X, p, i) => { X.pose('#fff3c4', etoile(.03), p, [0, 0, i], .42, 'g'); }, feuille2 = (X, p, i) => { for (const k of [-1, 1]) X.pose('#a4c4a2', mou(.9, 6), [p[0] + .1 * k, p[1], p[2]], [0, 0, -.7 * k], [.12, .34, .03]); };
  mob.vitres = []; mob.vitres2 = [];
  Xn.push([0, 0, ZN]); mur(Xn, XO, 36, [FEN.x0, FEN.x1, FEN.y0, FEN.y1], [[XO, -15, '#aab8e6', '#b6c3ec', nuitee], [-15, 18.4, '#fbe3c6', '#f8dab8', fleur], [18.4, 36, '#cfe3cb', '#c4dbc1', feuille2]]); rideau(Xn, FEN.x0 - 2.6, 6.4, 21, 4.4, 1, '#ff9d86', '#ffd98a'); rideau(Xn, FEN.x1 + 2.6, 6.4, 21, 4.4, -1, '#ff9d86', '#ffd98a'); Xn.pose('#c98d55', tube(.14, .14, 10), [9, 21.1, .75], [0, 0, Math.PI / 2], [1, 23, 1]); for (const x of [-2.6, 20.6]) Xn.pose(PAL.or, boule(10), [x, 21.1, .75], 0, .62);
  // cadres au-dessus du canapé : un cœur, deux petites maisons côte à côte, un voilier
  const cadre = (x, y, w, h, c, f) => { Xn.push([x, y, .1]); Xn.pose(c, boite(w, h, .22, .06), V0); Xn.pose('#fffaf0', boite(w - .4, h - .4, .24, .03), V0); f(); Xn.pop(); };
  cadre(-4.2, 9.4, 3, 3.3, PAL.or, () => { Xn.pose('#ffe3e8', boite(2.1, 2.4, .26, .02), V0); Xn.pose('#ff4f78', coeur(.1), [0, 0, .16], 0, [1.6, 1.6, 1]); });
  cadre(-7.9, 8.7, 2.7, 2.1, '#8f5d3c', () => { Xn.pose('#cfe8f5', boite(2, 1.4, .26, .02), V0); Xn.pose('#8fcf8a', boite(2, .4, .28, .02), [0, -.5, 0]); for (const [q, m] of [[-.4, '#8a6cc9'], [.42, '#ff8fb1']]) { Xn.pose('#fff3dc', boite(.5, .5, .06, .01), [q, -.12, .15]); Xn.pose(m, plaque([[-.36, 0], [.36, 0], [0, .34]], .06), [q, .12, .16]); } });
  cadre(-8.2, 12, 2.2, 2.6, '#fffaf0', () => { Xn.pose('#ffe0b0', boite(1.6, 2, .26, .02), V0); Xn.pose('#4c86c6', boite(1.6, .6, .28, .01), [0, -.7, 0]); Xn.pose('#ffffff', plaque([[0, 0], [.6, 0], [0, 1.1]], .05), [.04, -.4, .16]); Xn.pose('#e8685c', plaque([[0, 0], [-.45, 0], [0, .9]], .05), [-.03, -.4, .16]); });
  // étagère et livres au-dessus du bureau, pendule à coucou
  Xn.pose('#c98d55', boite(9.4, .3, 1.8, .06), [29.4, 12.6, .9]); for (const x of [25.6, 33.2]) Xn.pose('#8f5d3c', boite(.24, 1.1, 1.3, .05), [x, 12, .7]); rangee(Xn, [25.2, 12.75, .85], 9, 5, 2.6, 1.3); pot(Xn, [31, 12.75, .9], 1, '#ff8a6b', 3); Xn.pose('#4c86c6', boule(16), [33, 14, .9], 0, 1.8); Xn.pose('#8fd468', mou(.8, 8), [32.8, 14.3, 1.6], 0, [.7, .6, .5]); Xn.pose(PAL.or, anneau(.5, .03, 24), [33, 14, .9], [1.2, 0, .4], [2.1, 2, 2.1]); Xn.pose(PAL.or, tube(.3, .5, 12), [33, 12.95, .9], 0, [.8, .35, .8]);
  { const [x, y] = [21.4, 9.3]; Xn.pose('#a5683f', boite(1.9, 2, .9, .08), [x, y, .45]); for (const k of [-1, 1]) Xn.pose('#7d4a2c', boite(1.8, .22, 1.3, .05), [x + .68 * k, y + 1.35, .5], [0, 0, -.72 * k]); Xn.pose('#fffaf0', tube(.5, .5, 18), [x, y - .28, .92], [Math.PI / 2, 0, 0], [1.1, .06, 1.1]); Xn.pose('#4a2c1c', boite(.62, .62, .06, .02), [x, y + .72, .9]); for (const k of [-1, 1]) Xn.pose('#5fae74', mou(.8, 8), [x + .82 * k, y - .5, .95], [0, 0, .5 * k], [.22, .9, .1]); mob.coucou = [x, y + .72, ZN + .85]; mob.cadran = [x, y - .28, ZN + .97]; }
  Xn.pop();
  Xo.push([XO, 0, 0], Math.PI / 2); mur(Xo, -16, 18.5, [-FENO.z1, -FENO.z0, FENO.y0, FENO.y1], [[-16, 18.5, '#aab8e6', '#b6c3ec', nuitee]]); rideau(Xo, -FENO.z1 - 2.6, 1.2, 21, 4.4, 1, '#fff0d8', '#b9a7e6'); rideau(Xo, -FENO.z0 + 2.6, 1.2, 21, 4.4, -1, '#fff0d8', '#b9a7e6'); Xo.pose('#fffaf0', tube(.14, .14, 10), [2, 21.1, .75], [0, 0, Math.PI / 2], [1, 23, 1]); Xo.pop();
  // dehors
  Dn.push([0, 0, ZN]); ville(Dn, -6, 25, 3); Dn.pop(); Do.push([XO, 0, 0], Math.PI / 2); ville(Do, -14, 18, 8); Do.pop();
  // grand lampadaire dans l'angle : rangé avec le mur de gauche, il s'efface avec lui
  { const p = [-30.2, 0, 10.4]; Xo.pose('#fffaf0', potier([[0, .4], [1.3, .34], [1.5, .1], [1.5, 0]], 22), p); Xo.pose(PAL.or, tube(.14, .16, 10), [p[0], 6.2, p[2]], 0, [1, 12, 1]); mob.abats.push([p[0], 12.4, p[2], 2.3]); bloc(p[0], p[2], 1.5, 14, 'lampadaire', 0); }
}

/** Parquet en chevrons, tranche du plancher, tapis tissé, dalles de mousse. */
function sols(X) {
  const h = hasard(21), tons = ['#cf9862', '#c68c55', '#d9a56f', '#bf8450', '#d29d68'], W = 2.6, P = 1.05, S = 1.9;
  for (let c = 0; c * W < 68; c++) for (let r = -3; r < 36; r++) { const x0 = XO + c * W, x1 = Math.min(36, x0 + W), z = ZN + r * P, a = c % 2 ? S : 0, b = c % 2 ? 0 : S, lim = v => cl(v, ZN, 16), q = [[x0, 0, lim(z + a)], [x1, 0, lim(z + b)], [x1, 0, lim(z + b + P)], [x0, 0, lim(z + a + P)]]; if (q[0][2] === q[3][2] && q[1][2] === q[2][2]) continue; const g = X.sac(tons[h() * 5 | 0], x0, cl(z, -17, 15)), k = pt(g, q[0], [0, 1, 0]); for (const v of q.slice(1)) pt(g, v, [0, 1, 0]); g.idx.push(k, k + 2, k + 1, k, k + 3, k + 2); }
  for (let i = 0; i < 17; i++) { const x = XO + 2 + i * 4; X.pose('#fff3dc', boite(4, .34, .3, .03), [x, -.18, 16.1]); X.pose(i % 2 ? '#d9a56f' : '#cf9862', boite(3.96, .9, .24, .03), [x, -.8, 16.04]); X.pose('#a86f45', boite(4, .4, .4, .03), [x, -1.42, 16.05]); }
  for (let i = 0; i < 9; i++) { const z = ZN + 2 + i * 3.8; X.pose('#fff3dc', boite(.3, .34, 3.8, .03), [36.1, -.18, z]); X.pose(i % 2 ? '#d9a56f' : '#cf9862', boite(.24, .9, 3.76, .03), [36.04, -.8, z]); X.pose('#a86f45', boite(.4, .4, 3.8, .03), [36.05, -1.42, z]); }
  // tapis : chaque carreau est un point de laine
  const nx = 100, nz = 27, sx = 26 / nx, sz = 7.1 / nz, M = { b: '#4c5db4', b2: '#5a6cc4', c: '#fff0d6', r: '#ff8a78', m: '#f6bd4f', t: '#63b7ae', l: '#b7a4ff' };
  const point = (i, j) => { const a = Math.min(i, nx - 1 - i), b = Math.min(j, nz - 1 - j), d = Math.min(a, b); if (d < 1) return M.r; if (d < 2) return M.c; if (d < 4) return (i + j) % 4 < 2 ? M.m : M.r; if (d < 5) return M.c; const u = ((i - 50) % 18 + 27) % 18 - 9, v = j - 13, L = Math.abs(u) + Math.abs(v); if (L === 8) return M.c; if (L === 7) return M.r; if (L < 7) { const U = Math.abs(u), V2 = v; if ((U < 4 && V2 > -4 && V2 < 0 && !(U === 0 && V2 === -3) && !(U === 3 && V2 === -3)) || (V2 >= 0 && V2 < 4 && U < 4 - V2)) return Math.floor((i - 41) / 18) % 2 ? '#ff8fb1' : M.l; return L === 6 ? M.t : '#4252a4'; } const w = Math.abs(((i - 41) % 18 + 27) % 18 - 9) + Math.abs(v < 0 ? j - 5 : 21 - j); if (w < 1) return M.m; if (w === 2) return M.t; return (i + j) % 2 ? M.b : M.b2; };
  drap(X, -13, 13, 6.9, 14, nx, nz, () => .22, point); X.pose('#fff0d6', boite(26, .2, 7.1, .02), [0, .1, 10.45]); for (let j = 0; j < 36; j++) for (const k of [-1, 1]) X.pose(j % 2 ? '#fff0d6' : '#ffd9b0', boite(.62, .05, .1, .02), [k * 13.28, .05, 7 + j * .2], (h() - .5) * .3);
  // dalles de mousse
  const mo = ['#ffd59a', '#a5dccf', '#ffb7ab', '#b9ceff', '#d7c2f5'], L = 17.2 / 6, D = 16.2 / 6; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) X.pose(mo[(i * 2 + j * 3) % 5], boite(+(L - .03).toFixed(3), .24, +(D - .03).toFixed(3), .05), [18.2 + (i + .5) * L, .1, -3 + (j + .5) * D]);
}

function salon(X) {
  const C1 = '#2f8f92', C2 = '#3aa3a3', C3 = '#277a80';
  /* ---- canapé */
  for (const x of [-8.6, .6, 9.8]) for (const z of [-6, -13.6]) X.pose('#8f5d3c', tube(.34, .22, 10), [x, .5, z], 0, [1, 1, 1]);
  X.pose(C3, boite(19.6, 1.5, 9, .3), [.6, 1.7, -9.9]); X.pose(C1, boite(15.4, 1.1, 7.5, .3), [.5, 2.75, -9.2]);
  for (const k of [0, 1]) { const x = -7.1 + 3.8 + k * 7.6; X.pose(C2, boite(7.58, 1.15, 7.6, .32), [x, 3.425, -9.2]); X.pose('#1f6b72', boite(7.3, .07, .08, .02), [x, 3.44, -5.4]); }
  for (const [x, s] of [[-8.3, -1], [9.4, 1]]) { X.pose(C1, boite(s < 0 ? 2.4 : 2.6, 4.4, 7.9, .5), [x, 3.2, -9.05]); X.pose(C2, boite(1.5, 3.2, .1, .05), [x, 3.2, -5.08]); for (const y of [2.2, 3.2, 4.2]) X.pose('#f6bd4f', boule(8), [x, y, -5.03], 0, [.26, .26, .12]); }
  X.pose(C1, boite(20, 5, 1.6, .5), [.6, 3.6, -13.8]); // dossier
  for (const [x, w, c] of [[-4.6, 4.7, C2], [6.4, 3.3, C2]]) { X.pose(c, mou(.4, 18), [x, 4.9, -12.5], [-.12, 0, 0], [w, 2.5, 1.3]); X.pose('#1f6b72', boule(6), [x, 4.95, -11.86], 0, [.26, .26, .1]); } bloc(6.4, -12.5, 1.6, 2.4, 'coussin', 4); bloc(-5.6, -12.6, 1.2, 2.4, 'coussin', 4);
  X.pose('#f6bd4f', mou(.42, 16), [-3.35, 4.85, -11.5], [-.35, .2, .1], [1.9, 1.8, .72]); X.pose('#fff0d6', coeur(.12), [-3.28, 4.95, -11.1], [-.35, .2, .1], [1, 1, 1]);
  mob.chat = [5.2, 4, -9.95]; bloc(3.4, -9.5, 1.5, 2.9, 'chat', 4); bloc(5.4, -9.9, 1.9, 2.8, 'chat', 4); bloc(7, -9.9, 1, 2.5, 'chat', 4);
  bonnet(X, [N(34)[0] - .15, 4, N(34)[2] - 2.95], .15);
  { const n = 9; for (let i = 0; i < 24; i++) for (const s of [0]) { const x = 3.6 + i * .24; X.pose(['#ff8a78', '#fff0d6', '#f6bd4f', '#fff0d6'][(i >> 1) % 4], une('plaid', () => tuyauPlat([[0, 3.2, -14.9], [0, 5.7, -14.72], [0, 6.12, -14.3], [0, 6.16, -13.4], [0, 5.9, -12.92], [0, 4.9, -12.9]], .25)), [x, 0, 0]); } } // plaid sur le dossier
  /* ---- table basse */
  X.pose('#a8693f', boite(13.4, .36, 6, .18), [.7, 2.42, 3]); X.pose('#e9bd86', boite(13, .12, 5.6, .05), [.7, 2.56, 3]); for (const x of [-5.2, 6.6]) for (const z of [.8, 5.2]) X.pose('#8f5d3c', tube(.32, .22, 10), [x, 1.15, z], [z < 3 ? .06 : -.06, 0, x < 0 ? -.06 : .06], [1, 2.3, 1]); X.pose('#c68a55', boite(11.4, .16, 4.2, .06), [.7, .95, 3]); for (let i = 0; i < 3; i++) livre(X, [2.6 + i * .1, 1.03 + i * .3, 4], .1 * i - .1, 2.6, .3, 1.9, LIVRES[i * 3 % 8]); livre(X, [-2.6, 1.03, 4], .2, 2.4, .4, 1.8, LIVRES[4]);
  { const y = 2.62, p = [.6, y, 1.35]; mob.bocal = p; X.pose('#8f7a5e', tube(.7, .74, 18), [p[0], y + .05, p[2]], 0, [1, .1, 1]); const h = hasard(6); for (let i = 0; i < 26; i++) { const a = h() * TAU, r = Math.sqrt(h()) * .74; X.pose(['#ffd98a', '#ff9d86', '#b7a4ff', '#fff3dc'][i % 4], boule(5), [p[0] + Math.cos(a) * r, y + .3 + h() * .1, p[2] + Math.sin(a) * r], 0, .2); } X.pose('#b9a7e6', boite(.42, .7, .36, .04), [p[0] - .4, y + .66, p[2] - .25]); X.pose('#8a6cc9', cone(8), [p[0] - .4, y + 1.2, p[2] - .25], 0, [.62, .44, .62]); X.pose('#33264d', boite(.16, .28, .04, .02), [p[0] - .4, y + .5, p[2] - .06]); for (const k of [0, 1, 2]) X.pose('#5fae74', tuyau([[0, 0, 0], [.08, .3, 0], [-.06, .6, 0], [.06, .95 - k * .15, 0]], .04, 5, 4), [p[0] + .42 + k * .13, y + .3, p[2] - .3 + k * .12]); bloc(p[0], p[2], 1.2, 2.4, 'bocal', y - .02); }
  for (const [x, z, c, r] of [[3.9, 1.5, '#8a6cc9', .5], [5.85, 1.75, '#ff8fb1', 2.5]]) tasse(X, [x, 2.62, z], c, r, coeur(.06));
  { const p = [-4.55, 2.62, 4.9]; X.pose('#fffaf0', potier([[.86, .12], [.92, .12], [.7, .02], [0, .02]], 20), p); X.pose('#ff8a78', anneau(.5, .02, 24), [p[0], p[1] + .12, p[2]], 0, [1.78, 1, 1.78]); for (const [a, b, y] of [[-.3, .1, .16], [.32, .2, .16], [0, -.32, .16], [.05, .05, .32]]) { X.pose('#d99a55', tube(.36, .36, 14), [p[0] + a, p[1] + y, p[2] + b], [.05, 0, .06], [1, .15, 1]); for (let i = 0; i < 5; i++) X.pose('#6b4030', boule(5), [p[0] + a + Math.cos(i * 1.3) * .2, p[1] + y + .08, p[2] + b + Math.sin(i * 1.3) * .2], 0, .1); } bloc(p[0], p[2], .85, .45, 'biscuits', 2.6); }
  /* ---- meuble télé */
  { const [x, z] = [14.1, 2.2]; X.pose('#c98d55', boite(4.9, 1.6, 2.5, .12), [x, 1.1, z]); X.pose('#fff3dc', boite(4.5, 1.2, .1, .04), [x, 1.1, z + 1.24]); X.pose('#8f5d3c', boite(.08, 1.2, .12, .01), [x, 1.1, z + 1.27]); for (const k of [-1, 1]) { X.pose(PAL.or, boule(8), [x + .24 * k, 1.1, z + 1.36], 0, .22); for (const q of [-.9, .9]) X.pose('#8f5d3c', tube(.14, .1, 8), [x + 2 * k, .18, z + q], 0, [1, .4, 1]); }
    X.pose('#ff8a78', boite(4.3, 3.3, 2.2, .42), [x, 3.65, z]); X.pose('#fff3dc', boite(3.9, 2.9, .2, .1), [x, 3.65, z + 1.08]); X.pose('#2a2440', boite(2.86, 2.36, .16, .08), [x - .42, 3.68, z + 1.16]); for (const y of [4.55, 3.85]) { X.pose('#8f5d3c', tube(.26, .28, 14), [x + 1.46, y, z + 1.24], [Math.PI / 2, 0, 0], [1, .16, 1]); X.pose('#fff3dc', boite(.06, .34, .05, .01), [x + 1.46, y, z + 1.34], [0, 0, y]); } for (let i = 0; i < 5; i++) X.pose('#c9a98a', boite(.62, .07, .05, .02), [x + 1.46, 3.2 - i * .16, z + 1.2]);
    X.pose('#8f5d3c', boule(10), [x, 5.34, z], 0, [.9, .4, .7]); for (const k of [-1, 1]) { X.pose('#d8dbe6', tuyau([[0, 0, 0], [1.15 * k, 1.9, 0]], .04, 5), [x, 5.4, z]); X.pose('#ff6b81', boule(7), [x + 1.15 * k, 7.3, z], 0, .2); } mob.tele = [x - .42, 3.68, z + 1.26]; bloc(x - 1.3, z, 1.4, 5.2, 'télé', 0); bloc(x + 1.3, z, 1.4, 5.2, 'télé', 0); }
  /* ---- arche de départ : deux aiguilles à tricoter dans leurs pelotes */
  { const [x, , z] = N(0), y = .22; for (const k of [-1, 1]) { const c = k < 0 ? '#8a6cc9' : '#ff8fb1'; pelote(X, [x + 2.15 * k, y + .62, z - 1.95], 1.3, c, k < 0 ? '#a58ae0' : '#ffb3c8'); X.pose('#e8c48e', tube(.07, .09, 8), [x + 2.02 * k, y + 1.9, z - 1.95], [0, 0, .07 * k], [1, 3.3, 1]); X.pose(PAL.or, boule(9), [x + 1.9 * k, y + 3.6, z - 1.95], 0, .34); bloc(x + 2.15 * k, z - 1.95, .62, 1.4, 'pelote', y); } X.pose('#fff3dc', boite(3.6, .86, .1, .06), [x, y + 2.95, z - 1.92]); X.pose('#ff8a78', boite(3.8, 1.04, .06, .06), [x, y + 2.95, z - 1.96]); X.pose('#8a6cc9', tuyau([[x - 2.6, y + .2, z - 1.9], [x - 3.2, y + .05, z - .8], [x - 3.9, y + .05, z - 1.1], [x - 4.4, y + .05, z - .7], [x - 4.1, y + .05, z - .3], [x - 4.8, y + .05, z - .5]], .05, 5, 5)); }
  tirelire(X, [N(2)[0] - .3, .22, N(2)[2] - 2.85], -.05);
}
/** Bande souple (plaid) : largeur w selon x, le long de points [x,y,z]. */
function tuyauPlat(pts, w) { const g = vide(); pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], n = nrm([0, b[2] - a[2], -(b[1] - a[1])]); for (const s of [-1, 1]) pt(g, [p[0] + s * w / 2, p[1], p[2]], n); if (i) { const k = i * 2; g.idx.push(k - 2, k - 1, k + 1, k - 2, k + 1, k); } }); return g; }
function tasse(X, p, c, ry, deco) {
  X.push(p, ry); X.pose(c, potier([[.62, 1.5], [.7, 1.54], [.76, 1.48], [.76, .2], [.66, .04], [0, 0]], 22), V0); X.pose(c, potier([[0, 1.18], [.66, 1.2], [.64, 1.5]], 18), V0); X.pose('#7a4a30', tube(.65, .65, 18), [0, 1.24, 0], 0, [1, .04, 1]); X.pose('#e9cba6', anneau(.5, .05, 16), [0, 1.26, 0], 0, [.6, .4, .6]); X.pose(c, tuyau([[.7, 1.2, 0], [1.12, 1.18, 0], [1.24, .8, 0], [1.08, .46, 0], [.7, .42, 0]], .11, 7, 4)); X.pop();
  if (deco) X.pose('#fff6e8', deco, [p[0], p[1] + .78, p[2] + .76], 0, [.72, .72, 1]); mob.tasses.push([p[0], p[1] + 1.4, p[2]]); bloc(p[0], p[2], .8, 1.6, 'tasse', p[1] - .02);
}

/* ---- la chambre */
const PATCH = ['#f7b3c2', '#fff0d8', '#b9a7e6', '#f8cf78', '#9fcfda', '#f59a86'];
const PX = 2.4;
/** Le tissu de la couette : (u, v) en unités de tissu → [x, y, z, u, v] ; il retombe sur trois côtés. */
function tissu(u, v) {
  const a = u - 33.4, b = v - 17.2, ox = Math.max(0, -30.9 - a, a + 16.7), oz = Math.max(0, b + .5), x = cl(a, -30.9, -16.7), z = Math.min(b, -.5), s = a < -24 ? -1 : 1, pli = Math.sin(a * 2.3 + b * 2.1), y = hautLit(x, z) ?? 3.38;
  return [x + s * (Math.min(ox, .3) + (ox > .3 ? .1 * pli * (ox - .3) : 0)), y - Math.max(0, ox - .12) * .94 - Math.max(0, oz - .12) * .94 + (ox && oz ? .3 * Math.min(ox, oz) : 0), z + Math.min(oz, .3) + (oz > .3 ? .1 * pli * (oz - .3) : 0), u, v];
}
/** Le bout de couette qui sert de toboggan : plat au milieu, les bords tombent jusqu'au parquet. */
function toboggan(u, v) {
  const z = -1.4 + v, i = z < GLISSE[1][2] ? 0 : z < GLISSE[2][2] ? 1 : z < GLISSE[3][2] ? 2 : 3, A = GLISSE[i], B = GLISSE[i + 1], c = lerp(A[0], B[0], cl((z - A[2]) / (B[2] - A[2]), 0, 1.2)), w = (u - .5) * 2, y = Math.max(.03, (z < -.55 ? 3.4 : glisse(c, z)?.[1] ?? .03)) + .012, m = Math.min(1, Math.abs(w) / .64), e = Math.max(0, (Math.abs(w) - .64) / .36);
  return [c + Math.sign(w) * (m * 2.12 + e * (.3 + .16 * Math.sin(v * 2.4) + .3 * Math.min(1, y))), Math.max(.03, y - .02 * m ** 4 - Math.pow(e, .75) * y), z, 33.4 + c + w * 2.8 + 0, 17.2 + z];
}
let libresLit = null;
function hautLit(x, z) { // hauteur de la couette (lit, retombées, toboggan) ou null
  let y = null; const d = Math.max(-31 - x, x + 16.6, -17.2 - z, z + .4);
  if (d <= 0) { libresLit ||= [39, 43, 45].map(i => cote(i).p); const m = sst(1.15, 2.1, auChemin(x, z)) * Math.min(...libresLit.map(p => sst(.8, 1.6, Math.hypot(p[0] - x, p[2] - z)))) * sst(-11.6, -10.6, z) * sst(0, -1.2, d); y = 3.38 + .3 * m * Math.pow(Math.abs(Math.sin(Math.PI * (x + 31) / 2.4) * Math.sin(Math.PI * (z + 17.2) / 2.4)), .6) - .3 * (1 - sst(0, -.7, d)) ** 2 * (Math.abs(glisse(x, z)?.[0] ?? 9) < 2.2 ? 0 : 1); }
  else if (d < .75) y = 3.08 - d * 3.2 + .12 * Math.sin(x * 2.1 + z * 1.7) * d;
  const g = glisse(x, z); if (g && z > -.5) { const a = Math.abs(g[0]), k = a < 2.15 ? 1 : 1 - (a - 2.15) / .7; if (k > 0 && z < 7.2) { const q = Math.max(.02, g[1] * Math.pow(k, .7) + .05 * Math.sin(x * 3 + z) * (a > 1 ? 1 : 0)); if (y == null || q > y) y = q; } }
  return y;
}
function chambre(X) {
  X.pose('#a8693f', boite(14.6, 1.3, 16.6, .2), [-23.8, 1.15, -8.9]); X.pose('#fff6e8', boite(14.3, 1.7, 16.4, .5), [-23.8, 2.4, -8.8]); for (const x of [-30.4, -17.2]) X.pose('#8f5d3c', tube(.4, .3, 10), [x, .4, -1.2], 0, [1, .9, 1]);
  X.pose('#8c9fdd', boite(15.6, 8.4, .9, .45), [-23.8, 4.6, -17.5]); X.pose('#a8693f', boite(16, .5, 1.1, .16), [-23.8, 8.9, -17.5]); for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) X.pose('#6f82c6', boule(7), [-30 + i * 2.07 + (j ? 1.03 : 0), 7.6 - j * 1.4, -17.03], 0, [.26, .26, .12]); for (const x of [-31.6, -16]) X.pose(PAL.or, boule(10), [x, 9.35, -17.5], 0, .8);
  // couette en patchwork : la couleur des carrés ici, leurs motifs et coutures dans la peinture « couette »
  { const patch = (u, v) => PATCH[((Math.floor(u / PX) * 7 + Math.floor(v / PX) * 5 + (Math.floor(u / PX) * Math.floor(v / PX)) % 3) % 6 + 6) % 6]; mob.couette = vide();
    for (const [f, nu, nv, u0, v0, pu, pv] of [[tissu, 64, 60, 0, 0, .3, .3], [toboggan, 44, 30, 0, 0, 1 / 44, .3]]) {
      const P = [], C = (i, j) => P[j * (nu + 1) + i]; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(f(u0 + i * pu, v0 + j * pv));
      const n = (i, j) => { const a = C(Math.max(0, i - 1), j), b = C(Math.min(nu, i + 1), j), c = C(i, Math.max(0, j - 1)), d = C(i, Math.min(nv, j + 1)), e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], g = [d[0] - c[0], d[1] - c[1], d[2] - c[2]]; return nrm([g[1] * e[2] - g[2] * e[1], g[2] * e[0] - g[0] * e[2], g[0] * e[1] - g[1] * e[0]]); }, N2 = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) N2.push(n(i, j));
      const k0 = mob.couette.pos.length / 3; P.forEach((p, i) => pt(mob.couette, [(p[0] + N2[i][0] * .014) / (768 / 1152), p[1] + N2[i][1] * .014, p[2] + N2[i][2] * .014], [0, 1, 0], p[3] / 19.2, p[4] / 28.8));
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = [j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i], m = P[q[0]], w = P[q[2]], g = X.sac(patch((m[3] + w[3]) / 2, (m[4] + w[4]) / 2), m[0], m[2]), k = g.pos.length / 3; for (const e of q) pt(g, P[e], N2[e]); g.idx.push(k, k + 2, k + 1, k, k + 3, k + 2); mob.couette.idx.push(...[0, 2, 1, 0, 3, 2].map(e => k0 + q[e])); } } }
  for (const [x, c, c2] of [[-27.2, '#d9cff7', '#8a6cc9'], [-21.75, '#ffd3de', '#ff8fb1']]) { X.pose(c, boite(5.35, 1.7, 4.7, .62), [x, 3.77, -14.55]); X.pose('#fffaf0', boite(5.36, .5, 4.72, .2), [x, 3.76, -14.55]); X.pose(c2, coeur(.06), [x + (x < -25 ? -1.7 : 1.9), 4.63, -15.6], [-Math.PI / 2, 0, 0], [1, 1, 1]); X.pose(c, mou(.45, 16), [x, 5.7, -16.35], [-.18, 0, 0], [4.4, 2.7, 1.1]); } bloc(-27.4, -16.4, 1.6, 2.4, 'oreiller', 4.6); bloc(-21.6, -16.4, 1.6, 2.4, 'oreiller', 4.6);
  peluche(X, [-24.5, 4.5, -16.1], .06, .86, '#c98d5e', '#f3d8b0'); bloc(-24.5, -16.1, .95, 3, 'ourson', 4.6);
  { const p = [-18.7, 3.4, -4.3]; livre(X, p, .5, 1.9, .24, 2.5, '#4c86c6'); X.pose('#ffd84d', etoile(.03), [p[0], p[1] + .26, p[2]], [-Math.PI / 2, 0, .5], .9); bloc(p[0], p[2], 1.3, .3, 'livre', 3.4); for (const k of [-1, 1]) X.pose('#33304a', anneau(.5, .09, 14), [p[0] + .1 + .33 * k, p[1] + .33, p[2] + .1 - .15 * k], [0, .4, 0], [.62, .6, .56]); }
  { const p = [-21.8, 3.4, -4.6]; X.pose('#5a6ac0', boite(1.9, .36, 1.2, .17), [p[0], p[1] + .18, p[2]], -.3); for (const k of [-1, 1]) X.pose('#4a59a8', mou(.7, 10), [p[0] + .8 * k, p[1] + .2, p[2] + .3 + .24 * k], -.3, [.6, .44, 1.1]); for (const [a, b, c] of [[.52, -.1, '#ff6b81'], [.76, .1, '#ffd84d'], [.6, .22, '#8fd468']]) X.pose(c, boule(6), [p[0] + a, p[1] + .38, p[2] + b], 0, .17); X.pose('#33304a', boite(.4, .06, .13, .02), [p[0] - .55, p[1] + .38, p[2] - .16], -.3); X.pose('#33304a', boite(.13, .06, .4, .02), [p[0] - .55, p[1] + .38, p[2] - .16], -.3); X.pose('#33304a', tuyau([[0, 0, 0], [.4, 0, .6], [1.1, 0, .5], [1.4, 0, 1.3], [2.2, 0, 1.4]], .045, 5, 4), [p[0] + .2, p[1] + .08, p[2] - .8]); bloc(p[0], p[2], 1.1, .5, 'manette', 3.4); } // manette de jeu
  tirelire(X, [N(39)[0] + .05, 3.4, N(39)[2] - 2.9], .05);
  /* ---- chevet : réveil, lampe, cadre au cœur */
  { const [x, z] = [-12.05, -9.7]; X.pose('#fff6e8', boite(4.9, 3.7, 7.2, .2), [x, 2.35, z]); X.pose('#d99a62', boite(5.1, .34, 7.5, .14), [x, 4.33, z]); for (const y of [3.2, 1.6]) { X.pose('#f1dcc0', boite(4.2, 1.35, .12, .05), [x, y, -6.08]); X.pose(PAL.or, boule(9), [x, y, -5.98], 0, [.5, .3, .3]); } for (const a of [-1, 1]) X.pose('#d99a62', tube(.26, .18, 8), [x + 2.1 * a, .3, -6.5], 0, [1, .6, 1]);
    const r = [-10.9, 4.5, -10.6]; X.pose('#ff6b81', tube(.5, .5, 26), [r[0], r[1] + 1.12, r[2]], [Math.PI / 2, 0, 0], [2, .8, 2]); X.pose('#fffaf0', tube(.5, .5, 26), [r[0], r[1] + 1.12, r[2] + .39], [Math.PI / 2, 0, 0], [1.72, .06, 1.72]); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; X.pose('#33304a', boite(i % 3 ? .05 : .09, i % 3 ? .12 : .22, .03, .01), [r[0] + Math.sin(a) * .7, r[1] + 1.12 + Math.cos(a) * .7, r[2] + .43], [0, 0, -a]); } for (const k of [-1, 1]) { X.pose(PAL.or, potier([[0, .34], [.3, .24], [.42, 0], [.36, -.04]], 14), [r[0] + .62 * k, r[1] + 2, r[2]], [0, 0, -.5 * k]); X.pose('#33304a', tube(.08, .12, 7), [r[0] + .62 * k, r[1] + .14, r[2]], [0, 0, .4 * k], [1, .4, 1]); } X.pose('#33304a', boite(.3, .12, .16, .04), [r[0], r[1] + 2.42, r[2]]); X.pose('#33304a', tube(.04, .04, 5), [r[0], r[1] + 2.25, r[2]], 0, [1, .3, 1]); mob.reveil = [r[0], r[1] + 1.12, r[2] + .45]; bloc(r[0], r[2], 1.05, 2.6, 'réveil', 4.5);
    lampe(X, [-13.3, 4.5, -11.3], '#8fd3c8', 1); bloc(-13.3, -11.3, .9, 4.2, 'lampe', 4.5); X.push([-13.55, 4.5, -9.25], [-.16, .3, 0]); X.pose(PAL.or, boite(1.2, 1.4, .14, .04), [0, .7, 0]); X.pose('#fffaf0', boite(.96, 1.16, .16, .02), [0, .7, 0]); X.pose('#ff4f78', coeur(.06), [0, .7, .09], 0, [.74, .74, 1]); X.pop(); bloc(-13.55, -9.25, .55, 1.4, 'cadre', 4.5); }
  /* ---- bibliothèque contre le mur */
  { const x = -12.4, z = -16.8; X.pose('#c98d55', boite(6.2, 15.4, .3, .05), [x, 7.7, z - 1]); for (const k of [-1, 1]) X.pose('#b37845', boite(.34, 15.4, 2.2, .08), [x + 3.1 * k, 7.7, z]); for (let i = 0; i < 6; i++) { const y = .3 + i * 3; X.pose('#d99a62', boite(6, .3, 2.1, .06), [x, y, z]); if (i > 1 && i < 5) { const w = rangee(X, [x - 2.8, y + .15, z + .05], i === 3 ? 6 : 8, 40 + i, 2.3, 1.4); if (i === 3) pot(X, [x + 1.7, y + .15, z + .2], 1, '#8a6cc9', 1); else if (w < 4.6) X.pose(LIVRES[i], boule(12), [x + 2.2, y + .7, z + .2], 0, 1.1); } } X.pose('#fff3dc', boite(6.6, .4, 2.5, .1), [x, 15.5, z]); pot(X, [x - 1.6, 15.7, z], 1.3, '#ff8a78', 2); }
  /* ---- descente de lit et deux paires de chaussons */
  { const h = hasard(8), p = [-19.6, 0, 2.6]; X.pose('#fff3e2', potier([[0, .12], [3.4, .12], [3.6, .05], [3.6, 0]], 30), p, 0, [1, 1, .72]); for (let i = 0; i < 110; i++) { const a = i * 2.4, r = Math.sqrt(i / 110) * 3.5; X.pose(i % 3 ? '#fff6ea' : '#f6e2ce', boule(5), [p[0] + Math.cos(a) * r, .12, p[2] + Math.sin(a) * r * .72], h(), [.62, .2, .56]); } }
  for (const [x, z, c, c2, m] of [[-21.4, 2.5, '#8a6cc9', '#d9cff7', 0], [-18.1, 2.4, '#ff8fb1', '#ffe0e8', 1]]) for (const k of [-1, 1]) { X.push([x + .72 * k, .18, z], .06 * k + (k > 0 ? .1 : 0)); X.pose('#fff3dc', mou(.6, 14), [0, .1, 0], 0, [1.2, .2, 2.7]); X.pose(c, mou(.75, 14), [0, .4, .62], 0, [1.24, .95, 1.5]); X.pose(c2, mou(.7, 12), [0, .45, -.05], [.4, 0, 0], [.96, .62, .4]); for (let i = 0; i < 7; i++) X.pose(c2, boule(6), [Math.cos(i / 6 * Math.PI) * .56, .42 + Math.sin(i / 6 * Math.PI) * .42, .02], 0, .3); if (m) X.pose('#ffffff', coeur(.05), [0, .72, 1.06], [-.75, 0, 0], [.5, .5, 1]); else X.pose('#ffd84d', etoile(.05), [0, .72, 1.06], [-.75, 0, 0], [.56, .56, 1]); X.pop(); } bloc(-21.4, 2.5, 1.35, 1, 'chaussons', 0); bloc(-18.1, 2.4, 1.35, 1, 'chaussons', 0);
  etal(X, [N(50)[0] - .3, 0, N(50)[2] - 2.85], .15, '#5bb8e8');
}
/** Lampe à abat-jour : l'abat-jour est dessiné à part, il s'allume le soir. */
function lampe(X, p, c, s = 1) { X.push(p, 0, s); X.pose(c, potier([[0, 2], [.12, 2], [.16, 1.6], [.6, 1], [.66, .6], [.4, .14], [.5, 0], [0, 0]], 18), V0); X.pose(PAL.or, tube(.06, .06, 6), [0, 2.3, 0], 0, [1, .8, 1]); X.pop(); mob.abats.push([p[0], p[1] + 2.5 * s, p[2], s]); }

/* ---- le bureau et la fenêtre */
function bureau(X) {
  const B = '#86b3a0', B2 = '#9cc6b2'; X.pose('#8f5d3c', boite(21.6, .3, 12.8, .1), [23.8, 4.6, -11.6]); X.pose('#e6b982', boite(21.8, .34, 13, .13), [23.8, 4.83, -11.65]);
  for (const x of [16.2, 31.4]) { X.pose(B, boite(5.6, 4.3, 12, .12), [x, 2.4, -11.6]); for (const [y, h] of [[3.75, 1.2], [2.35, 1.3], [.95, 1.2]]) { X.pose(B2, boite(5, h, .14, .06), [x, y, -5.56]); X.pose('#76a390', boite(4.5, h - .4, .06, .03), [x, y, -5.49]); X.pose(PAL.or, tuyau([[-.55, 0, 0], [-.5, 0, .28], [.5, 0, .28], [.55, 0, 0]], .08, 6), [x, y, -5.5]); } }
  X.pose('#4a5a5c', boite(9.6, 4.4, .3, .05), [23.8, 2.3, -14]); X.pose('#f0a06a', potier([[1.1, 2.2], [1.2, 2.2], [.9, 0], [0, 0]], 16), [26.6, 0, -8]); for (let i = 0; i < 6; i++) X.pose('#fffaf0', boule(6), [26.6 + Math.cos(i * 2.3) * .5, 2.1 + (i % 2) * .4, -8 + Math.sin(i * 2.3) * .5], i, .8); X.pose('#33304a', tuyau([[23, 4.4, -12], [22.6, 2, -10], [21.8, .3, -9], [20.4, .1, -8]], .07, 6, 5));
  const y = 5;
  /* ---- écran, clavier, souris, papillons adhésifs */
  { const [x, z] = [22.9, -15.6]; X.pose('#d8dbe6', tube(1.3, 1.4, 22), [x, y + .1, z], 0, [1, .2, 1]); X.pose('#c9cfe0', boite(.6, 2, .3, .08), [x, y + 1.1, z - .2]); X.pose('#fffaf0', boite(7.6, 4.7, .4, .18), [x, y + 4.1, z]); X.pose('#33304a', boite(7.1, 4.1, .1, .05), [x, y + 4.2, z + .19]); mob.ecran = [x, y + 4.2, z + .26]; bloc(x - 2, z, 1.5, 6.3, 'écran', y); bloc(x + 2, z, 1.5, 6.3, 'écran', y); for (const [a, b, c, r] of [[-3.3, 2.3, '#ffe27a', .1], [3.4, 2.1, '#ffb3c6', -.12]]) X.pose(c, boite(1, 1, .03, .01), [x + a, y + b, z + .24], [0, 0, r]); X.pose('#ff4f78', coeur(.03), [x + 3.4, y + 2.1, z + .28], [0, 0, -.12], [.5, .5, 1]); }
  { const [x, z] = [22.4, -11.7], h = hasard(9), T = ['#fffaf0', '#fff0dc', '#f3ecff']; mob.clavier = [x, y, z]; X.pose('#b7a4ff', boite(7.4, .3, 2.7, .13), [x, y + .17, z], [.03, 0, 0]); for (let j = 0; j < 4; j++) for (let i = 0; i < 13; i++) { const e = j === 3 && i > 3 && i < 9; if (e && i !== 6) continue; X.pose(e ? '#ff8fb1' : i === 12 && j === 1 ? '#63b7ae' : i === 0 && j === 0 ? '#ff8a78' : T[h() * 3 | 0], boite(e ? 2.62 : .47, .26, .5, .08), [x + (i - 6) * .54, y + .42 - j * .012, z - .92 + j * .6]); } bloc(x - 2.2, z, 1.4, .6, 'clavier', y); bloc(x + .2, z, 1.4, .6, 'clavier', y); bloc(x + 2.4, z, 1.4, .6, 'clavier', y); }
  /* ---- pot à crayons, tasse fumante, livres, lampe d'architecte */
  { const p = [18.6, y, -14.9]; X.pose('#ff8a78', potier([[.84, 2.1], [.95, 2.1], [.95, 0], [0, 0]], 20), p); X.pose('#fff3dc', potier([[.965, 1.5], [.965, .7]], 20), p); for (const [a, b, c, l] of [[-.35, -.2, '#ffc83d', 4.4], [.3, .1, '#4c86c6', 4], [0, .4, '#5fae8c', 3.7], [.4, -.4, '#e8685c', 4.6]]) crayon(X, [p[0] + a * .5, y + .2, p[2] + b * .5], [p[0] + a * 2, y + l, p[2] + b * 1.6], c, .15); X.pose('#ffe08a', boite(.7, 4.4, .08, .02), [p[0] - .1, y + 2.4, p[2] - .55], [.05, 0, .12]); bloc(p[0], p[2], .95, 4.6, 'pot à crayons', y); }
  tasse(X, [30.7, y, -10.9], '#4c86c6', .5, etoile(.06)); mob.tasses.pop(); mob.tasses.push([30.7, y + 1.4, -10.9]);
  rangee(X, [27.3, y, -16.2], 7, 77, 3.4, 1.9); X.pose('#8a6cc9', boite(.3, 2.2, 1.7, .08), [30.6, y + 1.1, -16.2]); bloc(28.8, -16.2, 1.6, 3.4, 'livres', y);
  { const p = [32.9, y, -14.2]; X.pose('#ffc83d', potier([[0, .3], [1, .28], [1.2, .1], [1.2, 0], [0, 0]], 22), p); const a = [p[0], y + .3, p[2]], b = [33.6, y + 4.3, -15.2], c = [31.2, y + 7.4, -13.8]; for (const k of [-.1, .1]) { X.pose('#fffaf0', tuyau([[a[0], a[1], a[2] + k], [b[0], b[1], b[2] + k]], .08, 7)); X.pose('#fffaf0', tuyau([[b[0], b[1], b[2] + k], [c[0], c[1], c[2] + k]], .08, 7)); } for (const q of [b, c]) X.pose('#ff8a78', tube(.3, .3, 12), q, [Math.PI / 2, 0, 0], [1, .6, 1]); X.push(c, [.18, 0, -.5]); X.pose('#ffc83d', potier([[0, .5], [.34, .46], [.5, .1], [1.35, -1.1], [1.28, -1.12], [.4, 0]], 22), [-.5, -.3, .2]); X.pop(); mob.archi = [c[0] - 1.35, c[1] - .95, c[2] + .35]; bloc(p[0], p[2], 1.2, 8, 'lampe', y); }
  etal(X, [N(21)[0] + .4, y, N(21)[2] - 2.75], -.12, '#8a6cc9');
  { const q = [18.9, y, -11.6]; for (let i = 0; i < 5; i++) X.pose(['#ffe27a', '#ffe27a', '#ffd35a'][i % 3], boite(1.5, .07, 1.5, .01), [q[0], y + .05 + i * .07, q[2]], .2 + i * .03); X.pose('#5a6ac0', coeur(.02), [q[0], y + .4, q[2]], [-Math.PI / 2, .3, 0], .9); bloc(q[0], q[2], .95, .4, 'notes', y); }
  X.pose('#ff9fb5', boite(1.15, .4, .62, .1), [24.9, y + .2, -5.95], .3); X.pose('#4c86c6', boite(.56, .42, .64, .08), [25.2, y + .21, -6.04], .3); for (const [x, z, r, c] of [[18.4, -5.8, .4, '#d8dbe6'], [19.2, -6.05, 1.5, '#ffc83d'], [28.6, -5.9, .9, '#d8dbe6']]) X.pose(c, tuyau([[-.3, 0, .1], [.25, 0, .1], [.3, 0, 0], [.25, 0, -.1], [-.25, 0, -.1], [-.3, 0, -.02], [.12, 0, -.01]], .03, 5, 3), [x, y + .04, z], r);
  /* ---- rebord de la fenêtre et ses plantes */
  X.pose('#fffaf0', boite(17.6, .5, 4.4, .16), [8.8, 5.86, -16.05]); X.pose('#f1e2cb', boite(17, 5.4, 3.2, .1), [8.8, 2.9, -16.4]);
  pot(X, [2, 6.1, -17], 1.05, '#ff8a78', 2); pot(X, [4.3, 6.1, -17.1], .86, '#63b7ae', 0); pot(X, [6.4, 6.1, -17.05], .95, '#ffd98a', 1); pot(X, [8.7, 6.1, -17.1], .92, '#b7a4ff', 3); pot(X, [11, 6.1, -17.05], .95, '#ff8fb1', 1); pot(X, [13.2, 6.1, -17], 1, '#5bb8e8', 0); pot(X, [15.6, 6.1, -16.9], 1.2, '#f6bd4f', 2); for (const x of [2, 4.3, 6.4, 8.7, 11, 13.2, 15.6]) bloc(x, -17, .6, x === 2 || x > 15 ? 2.6 : 1.8, 'plante', 6.1);
  { const p = [16.3, 6.1, -15.1]; X.pose('#63b7ae', mou(.6, 14), [p[0], p[1] + .58, p[2]], 0, [1.05, 1.15, .95]); X.pose('#63b7ae', tuyau([[-.4, .3, 0], [-.85, .65, 0], [-1.05, 1.15, 0]], .1, 7, 3), p); X.pose('#4f9f96', potier([[.26, .12], [.1, -.06]], 10), [p[0] - 1.1, p[1] + 1.24, p[2]], [0, 0, .5]); X.pose('#4f9f96', tuyau([[.45, .9, 0], [.95, .95, 0], [.95, .3, 0], [.45, .24, 0]], .07, 6, 4), p); bloc(p[0], p[2], .7, 1.3, 'arrosoir', 6.1); }
  guirlande(X, [-.8, 12.4, -17.6], [8.8, 12.9, -17.4], 1.4, 12); guirlande(X, [8.8, 12.9, -17.4], [18.6, 12.4, -17.6], 1.4, 12); guirlande(X, [-31, 9.2, -16.9], [-23.8, 9.6, -16.9], .9, 9); guirlande(X, [-23.8, 9.6, -16.9], [-16.6, 9.2, -16.9], .9, 9); guirlande(X, [24.4, 12.3, -16.1], [34.2, 12.3, -16.1], .8, 11);
}

/* ---- le coin des jouets */
const RAIL = { c: [24.3, 0], rx: 4.5, rz: 1.95 }, surRail = a => [RAIL.c[0] + Math.cos(a) * RAIL.rx, .3, RAIL.c[1] + Math.sin(a) * RAIL.rz], capRail = a => Math.atan2(-Math.sin(a) * RAIL.rx, Math.cos(a) * RAIL.rz);
function carte(X, p, r, i) { X.push(p, r); X.pose('#fffaf0', boite(.92, 1.3, .035, .02), [0, .65, 0]); const c = i % 2 ? '#ff5f78' : '#4a59a8'; for (const s of [-1, 1]) { X.pose(c, boite(.74, 1.1, .01, .004), [0, .65, .02 * s]); X.pose('#fffaf0', i % 3 ? coeur(.01) : plaque([[0, .24], [.17, 0], [0, -.24], [-.17, 0]], .01), [0, .65, .028 * s], 0, i % 3 ? [.4, .4, 1] : 1); } X.pop(); }
function jouets(X) {
  const y = .22;
  { const n = 44; for (let i = 0; i < n; i++) { const a = i / n * TAU, p = surRail(a), q = surRail(a + TAU / n), L = Math.hypot(q[0] - p[0], q[2] - p[2]), ry = capRail(a + TAU / n / 2), m = [(p[0] + q[0]) / 2, 0, (p[2] + q[2]) / 2]; X.pose(i % 2 ? '#e2b27c' : '#d9a56c', boite(.95, .1, +(L + .06).toFixed(3), .02), [m[0], y + .05, m[2]], ry); for (const k of [-.3, .3]) X.pose('#a8744a', boite(.1, .02, +(L + .05).toFixed(3), .005), [m[0] + Math.cos(ry) * k, y + .105, m[2] - Math.sin(ry) * k], ry); if (i % 4 === 0) bloc(m[0], m[2], .5, .14, 'rails', y); } }
  { const [x, z] = RAIL.c; let i = 0; for (let e = 0; e < 3; e++) { const n = 3 - e, yy = y + e * 1.24; for (let k = 0; k < n; k++) { const c = x + (k - (n - 1) / 2) * 1.06; for (const s of [-1, 1]) carte(X, [c + .46 * s, yy, z], [0, Math.PI / 2, .37 * s], i++); if (k < n - 1) { X.pose('#fffaf0', boite(1.24, .04, .92, .02), [c + .53, yy + 1.225, z]); X.pose('#ff5f78', boite(1, .045, .7, .01), [c + .53, yy + 1.23, z]); } } } bloc(x, z, 1.45, 1.3, 'château de cartes', y); bloc(x, z, .8, 3.8, 'château de cartes', y); }
  { const a = Math.PI * .98, p = surRail(a); for (const k of [-1, 1]) cube(X, [p[0], y, p[2] + 1.05 * k], .05 * k, .9, k < 0 ? '#e8685c' : '#4c86c6', k < 0 ? 'A' : 'O'); for (const k of [-1, 1]) cube(X, [p[0], y + .9, p[2] + 1.05 * k], -.08 * k, .9, k < 0 ? '#5fae8c' : '#f2b544', k < 0 ? 'rond' : 'etoile'); X.pose('#e8685c', plaque([[-1.6, 0], [1.6, 0], [1.15, .72], [-1.15, .72]], 1), [p[0], y + 1.8, p[2]], Math.PI / 2); X.pose('#fff3dc', etoile(.05), [p[0] + .53, y + 2.15, p[2]], Math.PI / 2, .5); bloc(p[0], p[2] + 1.05, .6, 1.8, 'tunnel', y); bloc(p[0], p[2] - 1.05, .6, 2.5, 'tunnel', y); }
  { const p = [26.7, 0, -4]; X.pose('#f2b544', boite(4.6, 1.9, 1.7, .12), [p[0], .98, p[2]]); X.pose('#e09c30', boite(4.7, .22, 1.8, .08), [p[0], 1.9, p[2]]); for (const [k, m, c] of [[-1.4, coeur(.06), '#ff6b81'], [0, etoile(.06), '#5bb8e8'], [1.4, coeur(.06), '#8a6cc9']]) X.pose(c, m, [p[0] + k, 1, p[2] + .87], 0, [.8, .8, 1]); X.pose('#ff8fb1', boule(14), [p[0] - 1.4, 2.3, p[2]], 0, 1.3); for (let i = 0; i < 6; i++) X.pose('#fffaf0', boule(6), [p[0] - 1.4 + Math.cos(i) * .5, 2.5 + Math.sin(i * 2) * .3, p[2] + .45], 0, .24); X.pose('#8fd3ff', potier([[0, 1.5], [.2, 1.1], [.38, .5], [.34, -.4], [0, -.4]], 14), [p[0] + .1, 2.4, p[2]], [0, 0, -.25]); X.pose('#e8685c', cone(12), [p[0] + .46, 3.7, p[2]], [0, 0, -.25], [.5, .7, .5]); for (const k of [-1, 1]) X.pose('#c8b2f0', mou(.8, 8), [p[0] + 1.45 + .22 * k, 2.7, p[2]], [0, 0, -.2 * k], [.34, 1.6, .22]); X.pose('#c8b2f0', boule(10), [p[0] + 1.45, 2, p[2]], 0, [1, .8, .8]); bloc(p[0] - 1.2, p[2], 1.1, 2.9, 'coffre', 0); bloc(p[0] + 1.2, p[2], 1.1, 3.4, 'coffre', 0); }
  cube(X, [21.4, 0, -4.1], .2, 1.3, '#5fae8c', 'D'); cube(X, [22.95, 0, -4.2], -.12, 1.3, '#e8685c', 'U'); cube(X, [22.1, 1.3, -4.15], .1, 1.3, '#4c86c6', 'O'); bloc(22.1, -4.15, 1.4, 2.6, 'cubes', 0);
  { const p = [33.9, y, -1.6]; X.pose('#e2b27c', tube(.95, 1.05, 20), [p[0], y + .12, p[2]], 0, [1, .24, 1]); ['#8a6cc9', '#4c86c6', '#5fae8c', '#f2b544', '#ff8a5c', '#ff5f78'].forEach((c, i) => X.pose(c, anneau(.5, .2, 22), [p[0], y + .46 + i * .4, p[2]], 0, [1.75 - i * .21, 1.05, 1.75 - i * .21])); X.pose('#fff3dc', boule(10), [p[0], y + 3, p[2]], 0, .62); bloc(p[0], p[2], 1.05, 3.2, 'anneaux', y); }
  peluche(X, [34, y, 3.7], -.55, 1.12, '#d9cbe8', '#fff6ea', 1); bloc(34.1, 3.6, 1.15, 4.4, 'lapin', y);
  { mob.boite = [34, y, 8]; bloc(34, 8, 1.2, 2, 'boîte à ressort', y); }
  bonnet(X, [27.6, y, 7.45], .3, '#e8685c', '#63b7ae', .85, -1);
  etal(X, [24.35, y, 8.72], .12, '#ff6b81', .7);
  { const h = hasard(15); for (let i = 0; i < 9; i++) { const x = 19.5 + i * 1.7 + h() * .6, z = 12.35 + h() * .5; if (i % 3 === 0) crayon(X, [x - .9, y + .13, z], [x + .9, y + .13, z + .2 - h() * .5], LIVRES[i % 8], .12); else brique(X, [x, y, z], h() * 3, ['#ff6b81', '#5bb8e8', '#ffd84d', '#8fd468'][i % 4], 1 + i % 2); } }
  for (const [x, z, c, s] of [[25.9, 6.5, '#7fd3ff', .5], [26.7, 6.9, '#ff9ecb', .42], [22.7, 7, '#9be07a', .46], [28.2, 2, '#ffc27a', .5], [30, -3.6, '#c79bff', .44]]) { X.pose(c, boule(12), [x, y + s / 2, z], 0, s); X.pose('#ffffff', boule(6), [x - s * .16, y + s * .82, z + s * .2], 0, s * .2); }
  brique(X, [20.2, y, 3.3], .3, '#5bb8e8', 2); brique(X, [20.3, y + .4, 3.25], .1, '#ffd84d', 1); bloc(20.2, 3.3, .7, .9, 'briques', y);
  mob.toupie = [26.4, y, 2.6]; mob.nuit = [32.9, y, 11.6]; X.pose('#fff6e8', potier([[.22, .7], [.3, .3], [.42, 0]], 14), mob.nuit); bloc(32.9, 11.6, .7, 1.5, 'veilleuse', y);
}
/** Brique à tenons. */
function brique(X, p, ry, c, n) { X.push(p, ry); X.pose(c, boite(.5 * n + .3, .4, .8, .03), [0, .2, 0]); for (let i = 0; i < n + (n > 1 ? 0 : 0); i++) for (const k of [-.2, .2]) X.pose(c, tube(.13, .13, 10), [(i - (n - 1) / 2) * .5, .45, k], 0, [1, .1, 1]); X.pop(); }

/* ---- entre les meubles : la maison de la souris, la basket, les prises… */
function coins(X) {
  { const p = [-9.35, 0, 1.7]; X.push(p, .06); X.pose('#e9c79a', boite(3, 2, 2.1, .06), [0, 1, 0]); X.pose('#d29a5b', boite(3.02, .1, 2.12, .01), [0, 1.05, 0]); X.pose('#ff8a78', boite(3.3, .5, 2.4, .08), [0, 2.2, 0]); X.pose('#fff3dc', boite(3.32, .12, 2.42, .02), [0, 2.02, 0]); X.pose('#6b4030', mou(.8, 12), [-.55, .5, 1.04], 0, [.86, 1.24, .08]); X.pose('#4a2c1c', mou(.8, 12), [-.55, .48, 1.07], 0, [.7, 1.08, .06]); for (const x of [.5, 1.1]) { X.pose('#fffaf0', boite(.5, .56, .06, .02), [x, 1.2, 1.06]); mobPoint(X, [x, 1.2, 1.09], [.38, .44, .03]); } X.pose('#8fd468', boite(1.2, .12, .16, .03), [.8, .86, 1.12]); for (let i = 0; i < 5; i++) X.pose(['#ff6b81', '#ffd84d'][i % 2], boule(5), [.36 + i * .22, .97, 1.14], 0, .14); X.pose('#b98052', tube(.16, .18, 9), [.9, 2.75, -.4], 0, [1, .8, 1]); X.pose(PAL.or, tube(.22, .22, 9), [.9, 3.1, -.4], 0, [1, .1, 1]); X.pose('#fffaf0', boite(1.1, .4, .06, .02), [-.55, 1.52, 1.08]); X.pose('#e2603c', plaque([[0, .12], [.24, 0], [0, -.12]], .03), [-.6, 1.52, 1.12]); X.pop(); bloc(p[0], p[2], 1.55, 3, 'maison de la souris', 0); mob.fumee = [p[0] + .9, 3.3, p[2] - .4]; }
  { const p = [-9.4, 0, -2.9]; X.push(p, Math.PI / 2 + .1, 1.02); X.pose('#ffffff', mou(.55, 18), [0, .22, 0], 0, [1.75, .5, 4.5]); X.pose('#ff6b81', boite(1.72, .08, 4.1, .03), [0, .3, 0]); X.pose('#4c86c6', mou(.7, 18), [0, .85, .1], 0, [1.6, 1.3, 4.1]); X.pose('#4c86c6', mou(.6, 16), [0, 1.35, -1.1], 0, [1.5, 1.7, 1.9]); X.pose('#33304a', mou(.7, 12), [0, 2.02, -1.1], 0, [1.1, .5, 1.35]); X.pose('#ffffff', mou(.75, 14), [0, .72, 1.62], 0, [1.5, .95, 1.1]); X.pose('#ffffff', plaque([[-.4, 0], [.4, 0], [.3, 1.9], [-.3, 1.9]], .12), [0, 1.32, 1.2], [-1.15, 0, 0]); for (let i = 0; i < 4; i++) X.pose('#ffd84d', tuyau([[-.55, 0, 0], [0, .12, .06], [.55, 0, 0]], .06, 6, 3), [0, 1.42 + i * .16, .92 - i * .33]); for (const k of [-1, 1]) X.pose('#ffd84d', tuyau([[0, 0, 0], [.4 * k, .34, .1], [.7 * k, .1, .1], [.2 * k, 0, 0]], .055, 6, 4), [0, 1.98, -.12]); X.pose('#ffd84d', etoile(.06), [.79, 1.15, -.9], Math.PI / 2, .8); X.pop(); bloc(p[0] - 1.2, p[2], 1.1, 2.3, 'basket', 0); bloc(p[0] + 1.2, p[2], 1.05, 1.6, 'basket', 0); }
  // lacet qui sert de rampe le long de la descente du chevet
  { const q = []; for (const i of [89, 90, 91, 92]) { const [x, y, z] = N(i); X.pose('#e8c48e', tube(.07, .08, 7), [x + 1.02, y + .42, z], 0, [1, 1, 1]); X.pose(PAL.or, boule(7), [x + 1.02, y + .98, z], 0, .2); q.push([x + 1.02, y + .82, z], [x + 1.02, y + .2, z + 1.2]); } q.pop(); q.push([-11.9, .1, 3], [-11.4, .06, 3.6], [-11.6, .06, 4.2]); X.pose('#ffd84d', tuyau(q, .06, 6, 4)); }
  // prise de courant et son fil, moutons sous le canapé
  X.pose('#33304a', tuyau([[14.1, 1, .9], [14.4, .1, -.2], [12.2, .07, -3.2], [11.9, .07, -4.6]], .07, 6, 6)); 
  for (const [x, c] of [[-6.2, '#ff8fb1'], [16.4, '#5fae8c'], [-24, '#4c86c6']]) { X.pose(c, tube(.5, .5, 16), [x, .07, 15.4], 0, [1.1, .14, 1.1]); X.pose(c, anneau(.44, .07, 18), [x, .13, 15.4], 0, [1.1, .9, 1.1]); for (const a of [-.14, .14]) for (const b of [-.14, .14]) X.pose('#33264d', tube(.06, .06, 6), [x + a, .145, 15.4 + b], 0, [1, .02, 1]); }
  crayon(X, [-19.5, .16, 13.4], [-14.8, .16, 14.1], '#ffc83d', .16); pelote(X, [-27.6, .8, 11.6], 1.6, '#63b7ae', '#8fd3c8'); X.pose('#63b7ae', tuyau([[-26.9, .1, 11.9], [-25.4, .05, 12.6], [-23.8, .05, 11.9], [-22.4, .05, 12.9], [-20.6, .05, 12.5]], .05, 5, 5)); bloc(-27.6, 11.6, .8, 1.6, 'pelote', 0);
  { const p = [15.9, 0, 8.2]; X.pose('#f2b544', boite(1.5, .5, 1, .06), [p[0], .25, p[2]], .4); X.pose('#fff3dc', boite(1.3, .1, .8, .03), [p[0], .52, p[2]], .4); X.pose('#ff6b81', plaque([[-.5, 0], [.5, 0], [0, .1]], .5), [p[0], .55, p[2]], .4); bloc(p[0], p[2], .8, .7, 'boîte', 0); }
}
/** Fenêtre de la souris : s'allume le soir. */
const mobPoint = (X, p, s) => X.lieu(p, (q, r) => mob.veilleuses.push({ p: q, s, r }));

/* ---- le chemin : ruban, marches, piles de livres, cases-capsules */
const capsule = une('capsule', () => { const g = vide(), P = [[0, .0, 0, 1], [.74, 0, .1, 1], [.82, -.035, .7, .7], [.88, -.1, 1, .1], [.88, -.2, 1, 0]], n = 44; P.forEach(([r, y, a, b], j) => { for (let i = 0; i <= n; i++) { const f = i / n * TAU, q = r * (1 + (j > 1 ? .028 * Math.cos(f * 22) : 0)); pt(g, [Math.cos(f) * q, y, Math.sin(f) * q], nrm([Math.cos(f) * a, b, Math.sin(f) * a])); if (i && j) { const k = j * (n + 1) + i; g.idx.push(k - n - 2, k - n - 1, k, k - n - 2, k, k - 1); } } }); return g; });
const SOUTIEN = { 14: 'c', 15: 'c', 16: 'c', 17: 'l', 18: 'l', 27: 'r', 59: 'c', 60: 'c', 29: 'm', 34: 'm', 81: 'm', 82: 'm', 83: 'm', 87: 'm', 84: 'm', 85: 'm', 86: 'm' };
function chemin(X) {
  for (const [a, b, i, j] of segs) {
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]), ry = Math.atan2(b[0] - a[0], b[2] - a[2]), drap2 = i >= 45 && i <= 48;
    if (i === 26 || i === 27) continue; // la règle
    if (Math.abs(a[1] - b[1]) > .16 && !drap2) { // trois marches de bois
      const bas = Math.min(a[1], b[1]), k0 = a[1] < b[1] ? 0 : 1; for (let k = 0; k < 3; k++) { const u = lerp(.36, .64, (k + .5) / 3), p = pas(i, j, u), y = lerp(a[1], b[1], (k + .5) / 3) - .03, f = Math.max(Math.min(sol(p[0], p[2]), bas), bas - .9), hh = Math.max(.24, y - f); X.pose(['#f0c48e', '#e2b27c', '#d9a56c'][(k + i) % 3], boite(1.16, +hh.toFixed(2), +(L * .125).toFixed(2), .05), [p[0], y - hh / 2, p[2]], ry); X.pose('#fff6e4', boite(.9, .02, .06, .01), [p[0], y + .005, p[2]], ry); }
      continue;
    }
    // ruban cousu
    const n = 5, pr = []; for (let s = 0; s <= n; s++) { const u = lerp(porte(i) ? .3 : 0, porte(j) ? .7 : 1, s / n), p = pas(i, j, u); pr.push([p[0], (drap2 ? hautLit(p[0], p[2]) : p[1] - .1) + .045, p[2]]); } if (pr.some(p => sol(p[0], p[2]) < p[1] - .5)) { for (const k of [-.42, 0, .42]) crayon(X, [a[0] + Math.cos(ry) * k + Math.sin(ry) * .5, a[1] - .16, a[2] - Math.sin(ry) * k + Math.cos(ry) * .5], [b[0] + Math.cos(ry) * k - Math.sin(ry) * .5, b[1] - .16, b[2] - Math.sin(ry) * k - Math.cos(ry) * .5], LIVRES[(i + k * 7 + 8 | 0) % 8], .19); continue; }
    for (const [w, c, e] of [[.52, '#ff9d86', 0], [.42, '#fff3dc', .012]]) { const g = X.sac(c, a[0], a[2]), k = g.pos.length / 3; pr.forEach((p, s) => { for (const q of [-1, 1]) pt(g, [p[0] + Math.cos(ry) * w * q, p[1] + e, p[2] - Math.sin(ry) * w * q], [0, 1, 0]); if (s) { const m = k + s * 2; g.idx.push(m - 2, m - 1, m + 1, m - 2, m + 1, m); } }); }
    for (let s = 0; s < 4; s++) { const u = lerp(.36, .64, s / 3), p = pas(i, j, u), y = (drap2 ? hautLit(p[0], p[2]) : p[1] - .1) + .065; X.pose('#ffb84a', plaque([[-.17, -.05], [0, .1], [.17, -.05], [.17, .04], [0, .2], [-.17, .04]].slice(0, 3), .012), [p[0], y, p[2]], [-Math.PI / 2, ry + Math.PI, 0]); }
  }
  { const [x, y, z] = N(27); X.push([x, y - .19, z], [0, .06, .13]); X.pose('#ffd84d', boite(4.4, .14, 1.9, .03), V0); for (let i = 0; i < 22; i++) for (const s of [-1, 1]) X.pose('#6b4030', boite(.035, .02, i % 5 ? .2 : .36, .004), [-2.08 + i * .198, .075, s * (.93 - (i % 5 ? .1 : .18))]); X.pop(); }
  for (const n of nodes) {
    const [x, y, z] = n.p, nk = genre(n.id), ici = porte(n.id), r = rayon(n.id), k = ici ? r / .8 : 1, s = sol(x, z), q = SOUTIEN[n.id];
    if (!ici && n.id !== 26 && n.id !== 28) for (const [w, c, e] of [[.52, '#ff9d86', 0], [.42, '#fff3dc', .012]]) X.pose(c, tube(w, w, 20), [x, (n.id >= 45 && n.id <= 48 ? hautLit(x, z) : y - .1) + .035 + e, z], 0, [1, .02, 1]); // le ruban continue
    if (ici) {
    X.pose(nk === 'depart' ? '#ffd98a' : '#fff4de', capsule, [x, y, z], n.id, [k, 1, k]); X.pose(CAS[nk], potier([[0, .035], [.56, .035], [.63, .02], [.67, -.02]], 26), [x, y, z], 0, [k, 1, k]);
    if (nk !== 'depart' && nk !== 'pass') X.pose(mix(CAS[nk], '#ffffff', .45), anneau(.5, .018, 26), [x, y + .034, z], 0, [1.2 * k, .6, 1.2 * k]);
    }
    if (s < y - .16 && q !== 'r') { const h = y - .13; if (q === 'm') { const e = Math.max(.24, h - s); X.pose(['#ffd3de', '#d9cff7', '#ffe3b0'][n.id % 3], mou(.5, 18), [x, h - e / 2, z], n.id, [2.2, e * 1.08, 2.2]); } else if (q === 'c') { let yy = s, i = 0; while (yy < h - .05) { const e = Math.min(1.35, h - yy); if (e > 1) cube(X, [x, yy, z], n.id + i * .2, e, LIVRES[(n.id + i * 3) % 8], ['A', 'coeur', 'O', 'etoile', 'B', 'D'][(n.id + i) % 6]); else { X.pose('#f3d9ae', boite(1.75, +e.toFixed(2), 1.75, .08), [x, yy + e / 2, z], n.id * .3 + i * .2); X.pose(LIVRES[(n.id + i * 3 + 2) % 8], boite(1.78, +(e * .5).toFixed(2), 1.78, .05), [x, yy + e / 2, z], n.id * .3 + i * .2); } yy += e; i++; } } else pile(X, x, z, s, h, n.id); }
  }
}

/* ================================================================ peintures (dessinées une fois) */
const SURF = [['sol', -32, 36, -18, 16, 0], ...meubles.filter(m => !['lit', 'oreillers'].includes(m[0]))].sort((a, b) => a[5] - b[5]), RETRAIT = { assise: .12, bras: .5, dossier: .42, bureau: .16, rebord: .18, chevet: .16, table: .2, sol: 0 };
/** Voiles posés sur les surfaces : veines, joints, ombres douces au pied des choses et sous le chemin. */
function peindreVoiles(x, w) {
  const h = hasard(5), k = w / 68; x.scale(k, k); x.translate(32, 18); x.lineJoin = x.lineCap = 'round';
  const boiteOmbre = (a, b, c, d, f = .06) => { x.strokeStyle = x.fillStyle = '#2c1432'; for (const l of [2.6, 2, 1.45, .95, .5]) { x.globalAlpha = f; x.lineWidth = l; x.beginPath(); x.rect(a, c, b - a, d - c); x.stroke(); } x.globalAlpha = .42; x.beginPath(); x.rect(a, c, b - a, d - c); x.fill(); };
  for (const [nom, x0, x1, z0, z1, y] of SURF) {
    x.save(); x.beginPath(); x.rect(x0, z0, x1 - x0, z1 - z0); x.clip(); x.clearRect(x0, z0, x1 - x0, z1 - z0);
    if (nom === 'sol') { // joints et veines du parquet
      const W = 2.6, P = 1.05, S = 1.9; for (let c = 0; c * W < 68; c++) { const X = -32 + c * W, a = c % 2 ? S : 0, b = c % 2 ? 0 : S; x.strokeStyle = '#5c3118'; x.globalAlpha = .5; x.lineWidth = .045; x.beginPath(); x.moveTo(X, -18); x.lineTo(X, 16); x.stroke(); for (let r = -3; r < 36; r++) { const z = -18 + r * P; x.globalAlpha = .42; x.lineWidth = .04; x.beginPath(); x.moveTo(X, z + a); x.lineTo(X + W, z + b); x.stroke(); x.lineWidth = .028; for (let i = 0; i < 4; i++) { const u = h() * .6, v = .2 + h() * .7, q = u + .15 + h() * .35; x.strokeStyle = i % 2 ? '#fff0c8' : '#6b3a1c'; x.globalAlpha = i % 2 ? .13 : .15; x.beginPath(); x.moveTo(X + W * u, z + lerp(a, b, u) + v * P); x.lineTo(X + W * q, z + lerp(a, b, q) + v * P); x.stroke(); } x.strokeStyle = '#5c3118'; } }
      for (const [a, b, c, d] of [[-9.8, 10.9, -14.6, -5.3], [-31.2, -16.4, -18, -.3], [12.9, 34.8, -18, -5.2], [-14.6, -9.4, -18, -6], [11.6, 16.6, .9, 3.5], [0, 13, -18, -13.6]]) boiteOmbre(a, b, c, d); boiteOmbre(-5.8, 7.2, .2, 5.8, .035); boiteOmbre(-13.1, 13.1, 6.85, 14.1, .03); boiteOmbre(18.1, 35.5, -3.1, 13.3, .03); boiteOmbre(-33, 37, -20, -17.6); boiteOmbre(-34, -31.4, -20, 17);
      x.strokeStyle = '#2c1432'; for (const l of [6, 5.2, 4.4]) { x.globalAlpha = .05; x.lineWidth = l; x.beginPath(); GLISSE.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0], p[2])); x.stroke(); }
    }
    if (nom === 'tapis') { x.globalAlpha = .1; x.strokeStyle = '#1c1c3c'; x.lineWidth = .05; for (let i = 0; i < 27; i++) { x.beginPath(); x.moveTo(-13, 6.9 + i * 7.1 / 27); x.lineTo(13, 6.9 + i * 7.1 / 27); x.stroke(); } boiteOmbre(-5.8, 7.2, -1, 5.7, .04); }
    if (nom === 'mousse') { const L = 17.2 / 6, D = 16.2 / 6; x.strokeStyle = '#6a4a6a'; x.lineWidth = .05; x.globalAlpha = .3; for (let i = 0; i <= 6; i++) for (let j = 0; j < 6; j++) for (const q of [.3, .7]) { x.beginPath(); x.arc(18.2 + i * L + (j % 2 ? .1 : -.1), -3 + (j + q) * D, .2, 0, TAU); x.stroke(); x.beginPath(); x.arc(18.2 + (j + q) * L, -3 + i * D + (j % 2 ? .1 : -.1), .2, 0, TAU); x.stroke(); } x.fillStyle = '#ffffff'; x.globalAlpha = .1; for (let i = 0; i < 900; i++) x.fillRect(lerp(18, 35.4, h()), lerp(-3, 13.2, h()), .05, .05); }
    if (['table', 'bureau', 'chevet'].includes(nom)) for (let i = 0; i < (z1 - z0) * 9; i++) { const Z = lerp(z0, z1, h()), X = lerp(x0 - 3, x1, h()), l = 2 + h() * 6; x.strokeStyle = i % 2 ? '#fff3d0' : '#7a4520'; x.globalAlpha = .12; x.lineWidth = .03 + h() * .05; x.beginPath(); x.moveTo(X, Z); x.bezierCurveTo(X + l * .3, Z + .1, X + l * .6, Z - .1, X + l, Z + (h() - .5) * .2); x.stroke(); }
    if (['assise', 'bras', 'dossier'].includes(nom)) { x.strokeStyle = '#0d4a50'; x.lineWidth = .05; x.globalAlpha = .16; for (let X = x0; X < x1; X += .2) { x.beginPath(); x.moveTo(X, z0); x.lineTo(X, z1); x.stroke(); } if (nom === 'assise') { x.globalAlpha = .4; x.lineWidth = .1; x.beginPath(); x.moveTo(.5, z0); x.lineTo(.5, z1); x.stroke(); boiteOmbre(x0 - 1, x1 + 1, z0 - 1, z0 + .3); boiteOmbre(x0 - 1, x0 - .1, z0, z1); boiteOmbre(x1 + .1, x1 + 1, z0, z1); } }
    if (nom === 'rebord') boiteOmbre(-1, 19, -20, -17.8);
    // ombre du chemin, puis de tout ce qui est posé là
    const ici = nodes.filter(n => Math.abs(n.p[1] - .1 - y) < .6); x.fillStyle = x.strokeStyle = '#2c1432'; for (const n of ici) for (const r of [1.5, 1.25, 1.03]) { x.globalAlpha = .1; x.beginPath(); x.arc(n.p[0] + .06, n.p[2] + .05, r * rayon(n.id) / .8, 0, TAU); x.fill(); }
    x.beginPath(); for (const [a, b] of segs) if (Math.abs(a[1] - .1 - y) < .3 && Math.abs(b[1] - .1 - y) < .3) { x.moveTo(a[0], a[2]); x.lineTo(b[0], b[2]); } for (const l of [1.7, 1.45, 1.25]) { x.globalAlpha = .06; x.lineWidth = l; x.stroke(); }
    for (const o of pris) if (Math.abs(o.y - y) < .16 && o.r > .2 && o.nom !== 'rails') for (const s of [1.45, 1.2, 1]) { x.globalAlpha = .085; x.beginPath(); x.arc(o.x + .08, o.z, o.r * s + .06, 0, TAU); x.fill(); }
    x.restore();
  }
}
/** Taches de soleil : l'ombre des croisillons, et quelques feuilles. */
function peindreJour(x, w) {
  const k = w / 68, h = hasard(12); x.scale(k, k); x.translate(32, 18);
  const carreaux = (X, Z, l, p, nx, nz, s, a) => { for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) for (const e of [0, .05, .1]) { const q = (u, v) => [X + u * l + v * p * s, Z + v * p], g = .12 / 1, [u0, u1, v0, v1] = [(i + g * .5) / nx + e / l * .8, (i + 1 - g * .5) / nx - e / l * .8, (j + g * .5) / nz + e / p * .8, (j + 1 - g * .5) / nz - e / p * .8]; x.fillStyle = '#fff0b4'; x.globalAlpha = a / 3; x.beginPath(); x.moveTo(...q(u0, v0)); x.lineTo(...q(u1, v0)); x.lineTo(...q(u1, v1)); x.lineTo(...q(u0, v1)); x.fill(); } };
  carreaux(-10.5, 7.3, 8.5, 6.4, 3, 3, .55, .42); carreaux(2.6, 7.3, 8, 6.4, 3, 3, .55, .42); carreaux(20, -1.5, 9.5, 12.5, 3, 4, .3, .4); carreaux(-24, 7.6, 7.5, 7, 3, 3, .5, .4); carreaux(-6, -12.6, 6, 7, 2, 3, .4, .3); carreaux(17.6, -17, 9, 11.4, 3, 3, .25, .32); carreaux(-3, .3, 7, 5.5, 3, 2, .4, .32);
  x.globalCompositeOperation = 'destination-out'; for (const [a, b] of [[-4, 9], [8, 10], [27, 4], [-18, 11], [24, -12]]) for (let i = 0; i < 9; i++) { const f = i * .7 + h(), r = .4 + h() * 1.2; x.globalAlpha = .5; x.beginPath(); x.ellipse(a + Math.cos(f) * r, b + Math.sin(f) * r * .8, .55, .2, f, 0, TAU); x.fill(); }
}
/** Motifs cousus de la couette : cœurs, pois, rayures, étoiles, vichy, et surpiqûres. */
function peindreCouette(x, w) {
  const k = w / 19.2; x.scale(k, k); x.lineCap = x.lineJoin = 'round';
  const coeur2 = (X, Y, s) => { x.beginPath(); x.moveTo(X, Y + s * .5); x.bezierCurveTo(X - s * .9, Y - s * .1, X - s * .45, Y - s * .75, X, Y - s * .25); x.bezierCurveTo(X + s * .45, Y - s * .75, X + s * .9, Y - s * .1, X, Y + s * .5); x.fill(); };
  for (let i = 0; i < 8; i++) for (let j = 0; j < 12; j++) {
    const X = i * PX, Y = j * PX, m = (i * 3 + j * 2) % 6; x.save(); x.beginPath(); x.rect(X, Y, PX, PX); x.clip(); x.fillStyle = x.strokeStyle = '#ffffff'; x.globalAlpha = .62;
    if (m === 0) coeur2(X + 1.2, Y + 1.25, 1.25); if (m === 1) for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) { x.beginPath(); x.arc(X + a * .6 + (b % 2) * .3, Y + b * .6, .1, 0, TAU); x.fill(); } if (m === 2) { x.globalAlpha = .4; x.lineWidth = .3; for (let a = -4; a < 5; a++) { x.beginPath(); x.moveTo(X + a * .8, Y); x.lineTo(X + a * .8 + 2.4, Y + 2.4); x.stroke(); } }
    if (m === 3) for (const [a, b] of [[.65, .7], [1.75, .7], [.65, 1.75], [1.75, 1.75]]) { x.beginPath(); for (let q = 0; q < 10; q++) { const f = q * Math.PI / 5 - Math.PI / 2, d = q % 2 ? .15 : .34; x.lineTo(X + a + Math.cos(f) * d, Y + b + Math.sin(f) * d); } x.fill(); } if (m === 4) { x.globalAlpha = .28; for (let a = 0; a < 4; a++) { x.fillRect(X + a * .6, Y, .3, PX); x.fillRect(X, Y + a * .6, PX, .3); } }
    if (m === 5) for (const [a, b] of [[.6, .6], [1.8, 1.1], [.9, 1.8]]) { for (let q = 0; q < 5; q++) { x.beginPath(); x.arc(X + a + Math.cos(q * TAU / 5) * .2, Y + b + Math.sin(q * TAU / 5) * .2, .15, 0, TAU); x.fill(); } x.fillStyle = '#ffb84a'; x.beginPath(); x.arc(X + a, Y + b, .12, 0, TAU); x.fill(); x.fillStyle = '#ffffff'; }
    x.restore();
  }
  x.strokeStyle = '#5a2c5c'; for (const [l, a] of [[.34, .05], [.2, .07], [.06, .3]]) { x.lineWidth = l; x.globalAlpha = a; x.beginPath(); for (let i = 0; i <= 8; i++) { x.moveTo(i * PX, 0); x.lineTo(i * PX, 28.8); } for (let j = 0; j <= 12; j++) { x.moveTo(0, j * PX); x.lineTo(19.2, j * PX); } x.stroke(); }
  x.strokeStyle = '#ffffff'; x.globalAlpha = .75; x.lineWidth = .05; x.setLineDash([.16, .13]); x.beginPath(); for (let i = 0; i < 8; i++) for (let j = 0; j < 12; j++) x.rect(i * PX + .16, j * PX + .16, PX - .32, PX - .32); x.stroke(); x.setLineDash([]);
}
const flou = R => R.texture('maison/flou', 64, 64, x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.4, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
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
const icone = (R, k) => R.texture('maison/i' + k, 128, 128, x => { const brun = ['shop', 'voleur', 'banque'].includes(k); x.shadowColor = 'rgba(30,10,50,.35)'; x.shadowOffsetY = 4; x.shadowBlur = 3; x.fillStyle = x.strokeStyle = brun ? '#9a6a3c' : '#ffffff'; ICONES[k](x); });


/* ================================================================ dessin */
const JOUR = { sky: [.6, .56, .62], ground: [.5, .37, .33], sun: [.62, .51, .35], dir: [-.55, 1, .5], fog: '#f7dfc4', near: 45, far: 190, bg: ['#f0bf9c', '#fdebd6'], shadow: 13 };
const SOIR = { sky: [.37, .34, .62], ground: [.37, .24, .36], sun: [.5, .35, .27], dir: [.35, 1, .42], fog: '#4a3b72', near: 40, far: 180, bg: ['#231d49', '#4a3b72'], shadow: 13 };
const melange = k => { const o = {}; for (const q in JOUR) o[q] = q === 'bg' ? [0, 1].map(i => mix(JOUR.bg[i], SOIR.bg[i], k)) : typeof JOUR[q] === 'number' ? lerp(JOUR[q], SOIR[q], k) : mix(JOUR[q], SOIR[q], k); return o; };
let voit = () => true, image = 0; const absent = { chat: -9, aspi: -9 }; // le vrai chat s'efface pendant qu'il est ailleurs, dans un événement
function champ(R) {
  const { pos: e, look: l, fov = 50 } = vueCam(R), f = nrm([l[0] - e[0], l[1] - e[1], l[2] - e[2]]), x = nrm([-f[2], 0, f[0]]), y = [x[1] * f[2] - x[2] * f[1], x[2] * f[0] - x[0] * f[2], x[0] * f[1] - x[1] * f[0]];
  const tv = Math.tan(fov * Math.PI / 360), th = tv * R.size.w / R.size.h, kv = Math.hypot(1, tv), kh = Math.hypot(1, th);
  voit = (p, r) => { const a = p[0] - e[0], b = p[1] - e[1], c = p[2] - e[2], d = a * f[0] + b * f[1] + c * f[2]; if (d < -r || d > 190 || (d > 48 && r < .95)) return false; return Math.abs(a * x[0] + c * x[2]) < d * th + r * kh && Math.abs(a * y[0] + b * y[1] + c * y[2]) < d * tv + r * kv; };
}
/** Pose un modèle ; o.a, o.glow, o.c facultatifs. */
function met(R, nom, p, r, s, o) { const m = modeles.get(nom) || modele(nom, chose[nom]); R.push({ p, r, s }); for (const q of m) R.draw(R.geo(q.key, () => q.src), q.mat === 'g' ? { glow: .75, shadow: false, ...o } : o); R.pop(); }
/** Image étendue sur une forme libre : gl3d ne sait habiller que son carré, on le lui remplace le temps d'un appel. */
function tapis(R, key, src, tex, o = {}) { const q = R.quad; R.quad = R.geo(key, src); R.sprite(tex, { s: 1, flat: V0, ...o }); R.quad = q; }
const voiles = R => R.texture('maison/voiles', 2048, 1024, peindreVoiles), couture = R => R.texture('maison/couette', 768, 1152, peindreCouette), taches = R => R.texture('maison/jour', 1024, 512, peindreJour);
let nappe = null;
const etapes = (() => { let X, n, o, dn, dox; const S = f => () => { X ||= chantier('f', 15); f(X); }; return [S(sols), () => { n = chantier('mn', 24); o = chantier('mo', 24); dn = chantier('dn'); dox = chantier('do'); murs(n, o, dn, dox); }, S(salon), S(jouets), S(bureau), S(coins), S(chemin), S(chambre), () => { fixe = X.finir(); for (const [q, m] of [[n, 'n'], [o, 'o'], [dn, 'dn'], [dox, 'do']]) for (const f of q.finir()) fixe.push({ ...f, mur: m }); }, etendre]; })(); let faites = 0;
function preparer() { while (faites < etapes.length) etapes[faites++](); }
/** À appeler pendant un écran d'attente : prépare la maison par petits morceaux, sans figer la page. */
async function charger(R) {
  const souffle = () => new Promise(f => setTimeout(f, 0));
  while (faites < etapes.length) { etapes[faites++](); await souffle(); }
  voiles(R); await souffle(); taches(R); await souffle(); couture(R); await souffle();
  let k = 0; for (const [nom, f] of Object.entries(chose)) { modele(nom, f); if (++k % 3 === 0) await souffle(); }
}
function etendre() {
  const g = vide(); for (const [nom, x0, x1, z0, z1, y] of SURF) { const e = RETRAIT[nom] ?? .03, k = g.pos.length / 3, Y = y + (y ? .014 : .01); for (const [a, b] of [[x0 + e, z0 + e], [x1 - e, z0 + e], [x1 - e, z1 - e], [x0 + e, z1 - e]]) pt(g, [a / 2, Y, b], [0, 1, 0], (a + 32) / 68, (b + 18) / 34); /* x / 2 : une image deux fois plus large que haute est étirée d'autant */ g.idx.push(k, k + 2, k + 1, k, k + 3, k + 2); }
  const vitres = L => { const g = vide(); for (const [x, y, z, r] of L) { const c = Math.cos(r) * .17, s = -Math.sin(r) * .17, k = g.pos.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pt(g, [x + c * a, y + .27 * b, z + s * a], [Math.sin(r), 0, Math.cos(r)]); g.idx.push(k, k + 1, k + 2, k, k + 2, k + 3); } return g; };
  const ciel = (a, b, f) => { const g = { ...vide(), col: [] }, C = [[-7, [1, .93, .84]], [5, [1, .95, .88]], [11, [.78, .9, 1]], [16, [.6, .82, 1]]]; C.forEach(([y, c], j) => { for (const q of [a, b]) { g.pos.push(...f(q, y)); g.nor.push(0, 0, 1); g.uv.push(0, 0); g.col.push(...c); } if (j) { const k = j * 2; g.idx.push(k - 2, k - 1, k + 1, k - 2, k + 1, k); } }); return g; };
  const X = chantier('lp'); mob.lampions.forEach((p, i) => X.pose(['#ffd98a', '#ff9d86', '#ffe9b8', '#b7a4ff', '#ff8fb1'][i % 5], boule(7), p, 0, [.2, .27, .2]));
  const rayons2 = vide(); for (const [z, l] of [[-8.6, 2.6], [-4.6, 2.6], [-.6, 2.6], [3.4, 2.4]]) { const k = rayons2.pos.length / 3; for (const [s, y] of [[0, 19.5], [0, 5], [1, 0], [1, 0]].slice(0, 2)) for (const q of [0, 1]) { const L = (y - 3.3) / 1; pt(rayons2, [XO, y, z + q * l], [0, 0, 1]); pt(rayons2, [XO + L * .62, 3.3, z + q * l - L * .16], [0, 0, 1]); } rayons2.idx.push(k, k + 1, k + 5, k, k + 5, k + 4, k + 2, k + 3, k + 7, k + 2, k + 7, k + 6); }
  nappe = { voiles: g, v1: [0, 1].map(k => vitres(mob.vitres.filter(q => !!q[3] === !!k))), v2: [0, 1].map(k => vitres(mob.vitres2.filter(q => !!q[3] === !!k))), cielN: ciel(-7, 25, (q, y) => [q, y, -24.8]), cielO: ciel(-19, 15, (q, y) => [-38.8, y, q]), lampions: X.finir()[0].src, rayons: rayons2 };
}
const abatjour = potier([[.62, 1], [1.12, -.55], [1.06, -.56], [.58, .98]], 22), bol = potier([[.74, 1.9], [.82, 1.92], [.8, 1.82], [1.08, 1.3], [1.16, .85], [1, .3], [.7, .04], [0, 0]], 24);
/** Position sur un tour de ronde carré-rond. */
const ronde = (a, c, rx, rz, e = .7) => { const s = Math.sin(a), k = Math.cos(a), q = v => Math.sign(v) * Math.pow(Math.abs(v), e); return [c[0] + q(k) * rx, 0, c[1] + q(s) * rz]; }, capRonde = (a, c, rx, rz, e) => { const p = ronde(a, c, rx, rz, e), q = ronde(a + .06, c, rx, rz, e); return Math.atan2(q[0] - p[0], q[2] - p[2]); };

function draw(R, { t = 0, star = null, near = null, soir = 0 } = {}) {
  preparer(); champ(R); image++; soir = cl(soir);
  const E = Object.assign(R.env, melange(soir)), cam = vueCam(R), loin = Math.hypot(cam.pos[0] - cam.look[0], cam.pos[1] - cam.look[1], cam.pos[2] - cam.look[2]) > 36;
  if (loin) { E.near = 95; E.far = 380; }
  E.shadow = loin ? 42 : 13; E.at = loin ? [2, 2, -2] : [cam.look[0], cam.look[1], cam.look[2] - 3];
  const B = R.ball, D = (g, o) => R.draw(g, o), G = (k, s) => R.geo('maison/' + k, typeof s === 'function' ? s : () => s), F = flou(R), nuit = cl(soir * 1.3), chaud = '#ffc06a';
  const murN = cam.pos[2] > ZN + .5, murO = cam.pos[0] > XO + .5, cotesVus = { n: murN, dn: murN, o: murO, do: murO };
  /* ---- sous la maison : un plateau clair, et son ombre */
  if (loin) { D(R.disc, { p: [2, -2.4, -1], s: 900, c: E.fog, glow: 1, shadow: false }); R.sprite(F, { p: [3, -2.3, 0], s: 62, flat: [-Math.PI / 2, 0, 0], c: '#6b3a4a', a: .38, bias: -9e6 }); R.sprite(F, { p: [-12, -2.3, 0], s: 58, flat: [-Math.PI / 2, 0, 0], c: '#6b3a4a', a: .3, bias: -9e6 }); R.sprite(F, { p: [20, -2.3, 0], s: 58, flat: [-Math.PI / 2, 0, 0], c: '#6b3a4a', a: .3, bias: -9e6 }); }
  /* ---- dehors, derrière les vitres. De loin, tout est aplati contre le mur pour ne pas dépasser derrière lui */
  const ep = loin ? .07 : 1, rec = loin ? 1.05 : 0, plat3 = [{ p: [0, 0, ZN * (1 - ep) - rec], s: [1, 1, ep] }, { p: [XO * (1 - ep) - rec, 0, 0], s: [ep, 1, 1] }];
  for (const [vu, k, g, c, r, sens] of [[murN, 'cielN', nappe.cielN, [9, 12, ZN], 11, 0], [murO, 'cielO', nappe.cielO, [XO, 12, -2], 11, 1]]) if (vu && voit(c, r)) {
    R.push(plat3[sens]); D(G(k, g), { c: mix('#ffffff', '#5a4192', soir), glow: 1, shadow: false }); D(G('v1' + sens, nappe.v1[sens]), { c: mix('#fff3e0', '#ffd873', nuit), glow: 1, shadow: false }); D(G('v2' + sens, nappe.v2[sens]), { c: mix('#dcc0d8', nuit > .6 ? '#ffbd66' : '#4a3a70', nuit), glow: .9, shadow: false }); R.pop(); const P = (x, y, z) => (z = z * ep - rec, sens ? [XO + z, y, -x] : [x + 9, y, ZN + z]);
    R.sprite(F, { p: P(4, lerp(16, 13, soir), -6.4), s: 9, c: mix('#fff6c8', '#cfc4ff', soir), a: lerp(.8, .5, soir) }); D(B, { p: P(4, lerp(16, 13, soir), -6.5), s: sens ? [1.9 * ep, 1.9, 1.9] : [1.9, 1.9, 1.9 * ep], c: mix('#fffbe0', '#fff8e4', soir), glow: 1, shadow: false });
    for (let i = 0; i < 4; i++) { const x = ((i * 6.3 + t * .22) % 25) - 12.5, y = 11 + (i * 37 % 5); for (const [a, b, s] of [[0, 0, 3.6], [1.3, -.2, 2.6], [-1.3, -.25, 2.8]]) R.sprite(F, { p: P(x + a, y + b, -6.2), s, c: mix('#ffffff', '#8a74c0', soir), a: .95 * cl((12 - Math.abs(x)) / 3) }); }
    if (nuit > .2) for (let i = 0; i < 12; i++) R.sprite(F, { p: P(-8 + (i * 5.3) % 16, 10 + (i * 3.7) % 9, -6.6), s: .34 + .16 * Math.sin(t * 2 + i * 2), c: '#ffffff', a: nuit });
  }
  /* ---- la maison */
  for (const q of fixe) if ((!q.mur || cotesVus[q.mur]) && voit(q.o, q.r)) { const dehors = q.mur === 'dn' || q.mur === 'do'; if (dehors) R.push(plat3[q.mur === 'do' ? 1 : 0]); D(R.geo(q.key, () => q.src), q.mat === 'g' ? { glow: .1 + .9 * nuit, shadow: false } : dehors ? { c: mix('#ffffff', '#6b559c', soir), glow: .72, shadow: false } : q.mur ? { glow: lerp(.34, .1, soir), shadow: false } : {}); if (dehors) R.pop(); }
  tapis(R, 'maison/nappe', () => nappe.voiles, voiles(R), { p: V0, bias: -8e6 }); if (soir < .97) tapis(R, 'maison/nappe', () => nappe.voiles, taches(R), { p: V0, bias: -7.9e6, a: 1 - soir });
  if (voit([-24, 2, -4], 13)) tapis(R, 'maison/couture', () => mob.couette, couture(R), { p: V0, bias: -7.95e6 });
  if (loin && murO && soir < .9 && voit([-26, 9, -3], 11)) D(G('rayons', nappe.rayons), { c: '#fff3c4', a: (.1 + .025 * Math.sin(t * .5)) * (1 - soir), glow: 1 });
  if (murN && voit([9, 13, ZN], 11)) R.sprite(F, { p: [9, 13, ZN + 1.4], s: 19, c: mix('#fff0c4', '#8f7ae0', soir), a: lerp(.3, .14, soir) });
  /* ---- symboles des cases, étoile */
  const pres = near == null ? [] : [].concat(near);
  for (const c of CASES) { const n = { id: c.id, k: c.k, p: nodes[c.id].p }; if (!voit(n.p, 1.6)) continue;
    const k = rayon(n.id) / .8, i = n.k === 'pass' ? service(n.id) : n.k; if (ICONES[i]) R.sprite(icone(R, i), { p: [n.p[0], n.p[1] + .05, n.p[2]], s: 1.02 * k, flat: [-Math.PI / 2, 0, 0], a: .97 });
    if (pres.includes(n.id)) { const u = (t * .9) % 1; D(R.ring, { p: [n.p[0], n.p[1] + .02, n.p[2]], s: [(1.8 + u * .5) * k, .25, (1.8 + u * .5) * k], c: '#fff2b0', a: .8 * (1 - u), glow: .8, shadow: false }); }
    if (n.id === star) { const q = cote(n.id).p; R.sprite(F, { p: [q[0], q[1] + .06, q[2]], s: 2.6 + .2 * Math.sin(t * 3), flat: [-Math.PI / 2, 0, 0], c: '#ffe27a', a: .75 }); D(G('rai', () => potier([[.75, 4.5], [.4, 0]], 18)), { p: q, c: '#fff0a8', a: .16 + .05 * Math.sin(t * 2.5), glow: 1 }); }
  }
  /* ---- lampes, guirlandes : de plus en plus fort le soir */
  const fort = loin ? 1.7 : 1, halo = (p, s, a, c = chaud) => { a = Math.min(.95, a * fort); if (a * nuit > .02 && voit(p, s * .4)) R.sprite(F, { p, s, c, a: a * nuit }); }, flaque = (p, s, a, c = chaud) => { a = Math.min(.85, a * fort); if (nuit > .05 && voit(p, s * .5)) R.sprite(F, { p, s, flat: [-Math.PI / 2, 0, 0], c, a: a * nuit, bias: -6e6 }); };
  D(G('lampions', nappe.lampions), { glow: .25 + .75 * nuit, shadow: false }); if (nuit > .1) mob.lampions.forEach((q, i) => { if (!loin || i % 3 === 0) halo(q, loin ? 2.4 : 1.1, .42 + .2 * Math.sin(t * 2.2 + i * 1.7)); });
  for (const [x, y, z, s] of mob.abats) if ((s < 2 || murO) && voit([x, y, z], 1.4)) { D(G('abat', abatjour), { p: [x, y + .5 * s, z], s, c: mix('#fff3dc', '#ffd58a', nuit), glow: .08 + .85 * nuit, shadow: s < 2 }); halo([x, y + .4, z + 1], 7 + (s - 1) * 3, .5); }
  flaque([-12.6, 4.56, -9], 7, .6); flaque([-19, 3.75, -8], 11, .35);
  { const p = mob.archi; if (voit(p, 6)) { D(B, { p, s: .7, c: mix('#fff6dc', '#ffe39a', nuit), glow: .5 + .5 * nuit, shadow: false }); halo(p, 5, .7); if (nuit > .05) D(G('faisceau', () => potier([[.4, 0], [3.3, -6.4]], 22)), { p: [p[0], p[1] - .2, p[2]], r: [.06, 0, -.12], c: '#ffe2a0', a: .13 * nuit, glow: 1 }); flaque([p[0] - .7, 5.05, p[2] + .5], 10, .75); } }
  { const p = mob.nuit; if (voit([p[0], p[1] + 1, p[2]], 1.2)) { D(G('champi', () => { const X = chantier('cp'); X.pose('#ff6b81', potier([[0, .62], [.45, .5], [.76, .1], [.7, 0], [0, 0]], 18), V0); for (const [a, y, r] of [[0, .6, 0], [.4, .42, .46], [2.1, .4, .5], [3.6, .42, .46], [5, .38, .52]]) X.pose('#ffffff', boule(7), [Math.cos(a) * r, y, Math.sin(a) * r], 0, [.24, .12, .24]); return X.finir()[0].src; }), { p: [p[0], p[1] + .66, p[2]], glow: .1 + .8 * nuit }); halo([p[0], p[1] + 1, p[2]], 4.5, .6, '#ff9fae'); flaque([p[0], p[1] + .05, p[2]], 6, .6, '#ff9fae'); } }
  for (const q of mob.veilleuses) if (voit(q.p, .5)) { D(R.box, { p: q.p, r: q.r, s: q.s, c: mix('#a8d8f0', '#ffd873', nuit), glow: nuit * .95, shadow: false }); halo(q.p, 1.8, .4); }
  flaque([1, .3, 8.4], 15, .42); flaque([25.5, .3, 4], 19, .36, '#ffb0a0'); flaque([9, 6.15, -15], 16, .4); flaque([-26.4, .1, 8.6], 12, .75); flaque([24, 5.05, -11], 16, .3); if (murN) for (const [x, y, s, a] of [[-24, 11, 17, .3], [9, 13, 20, .16], [29, 14, 13, .34]]) halo([x, y, ZN + 1], s, a);
  /* ---- le chat dort : il respire, sa queue remue */
  if (image - absent.chat > 1 && voit([mob.chat[0], 5.6, mob.chat[2]], 4)) {
    const p = mob.chat, r = Math.sin(t * 1.5) * .5 + .5; met(R, 'chatdort', p, 0, [1 + r * .008, 1 + r * .035, 1 + r * .012]);
    for (let i = 0; i < 11; i++) { const u = i / 10, a = .1 - u * 1.9, w = u * u * Math.sin(t * 1.1 + u * 2) * .5; D(B, { p: [p[0] + .3 + Math.cos(a) * 2.95 * (1 - u * .16), p[1] + .42 + (u > .75 ? (u - .75) * 1.6 * (.5 + .5 * Math.sin(t * 1.1)) : 0), p[2] + .35 - Math.sin(a) * 2.05 + w * .3], s: .74 - u * .22, c: i % 3 === 2 || i > 9 ? CHAT.f : CHAT.o }); }
    for (let i = 0; i < 3; i++) { const u = (t * .28 + i / 3) % 1; R.sprite(R.text('z', { color: '#ffffff', stroke: '#5a4a8a' }), { p: [p[0] - 1.9 + u * .9 + .15 * Math.sin(t * 2 + i), p[1] + 2.9 + u * 1.9, p[2] + 1.6], s: .35 + u * .5, a: Math.sin(u * Math.PI) * .95 }); }
  }
  /* ---- moutons de poussière : l'armée en marche, les timides sous le canapé, ceux qui tapent au clavier */
  const saute = (x, z, y, ph, ry, s = 1, v = 5) => { const q = Math.abs(Math.sin(t * v + ph)); if (voit([x, y + .5, z], .6)) met(R, 'poussiere', [x, y + q * .28 * s, z], [0, ry, 0], [s * (1.06 - q * .1), s * (.92 + q * .14), s * (1.06 - q * .1)]); };
  for (let i = 0; i < 8; i++) { const u = (t * .9 - i * 1.15 + 900) % 66, x = -31 + u; if (u < 65 && voit([x, .5, 14.95], .9)) { saute(x, 14.95, 0, i * 1.1, Math.PI / 2 - .5, i ? .95 : 1.15); if (!i) met(R, 'fanion', [x, .28 * Math.abs(Math.sin(t * 5)), 14.95], [0, .3, .08 * Math.sin(t * 5)], 1.1); } }
  for (const [x, k] of [[-5.4, 0], [-1.6, 1.7], [1.4, 2.9], [6.4, 4.1]]) { const q = sst(-.2, .5, Math.sin(t * .55 + k)); saute(x + .4 * Math.sin(k), -5.9 + q * .95, 0, k, .3 * Math.sin(t * .8 + k), .86, q > .9 ? 3 : 0); }
  for (let i = 0; i < 2; i++) { const s = t * 1.7 + i * .5, k = Math.floor(s), u = s - k, q = j => [mob.clavier[0] + (((j * 7 + i * 5) % 11) - 5) * .54, mob.clavier[2] - .9 + ((j * 5 + i) % 3) * .6], a = q(k), b = q(k + 1); const p = [lerp(a[0], b[0], u), mob.clavier[1] + .54 + Math.sin(u * Math.PI) * .9, lerp(a[1], b[1], u)]; if (voit(p, .6)) { met(R, 'poussiere', p, [0, .5 * Math.sin(k), 0], .82); D(R.rbox(.5, .1, .52, .04), { p: [a[0], mob.clavier[1] + .55, a[1]], c: i ? '#ff8fb1' : '#ffd84d', a: 1 - u, glow: .6 }); } }
  for (const [x, z, k] of [[-1.25, 7.7, 0], [0, 7.45, 1.3], [1.25, 7.7, 2.6]]) saute(x, z, .24, k, .12 * Math.sin(t + k), .8, 4.4);
  /* ---- le robot aspirateur et le mouton qui le fuit */
  if (image - absent.aspi > 1) { const c = [14.1, 2.2], a = -t * .3, p = ronde(a, c, 3.55, 4.05), v = capRonde(a, c, 3.55, 4.05) + Math.PI + .16 * Math.sin(t * 2.3); if (voit([p[0], .5, p[2]], 1.4)) aspi(R, p, v, t, 1, '#7ff0ff'); const f = a - .5 - .08 * Math.sin(t * 1.7), q = ronde(f, c, 3.55, 4.05); saute(q[0], q[2], 0, 0, capRonde(f, c, 3.55, 4.05) + Math.PI + 2.6, .9, 11); }
  /* ---- la souris déménage */
  { const c = [-9.35, 1.7], q = [0, .34, .7]; ['souris', 'chariot', 'souris'].forEach((n, i) => { const a = -t * .42 + q[i], p = ronde(a, c, 2.05, 1.95, .8); if (voit([p[0], .6, p[2]], 1)) met(R, n, [p[0], i === 1 ? .02 : .06 * Math.abs(Math.sin(t * 8 + i)), p[2]], [0, capRonde(a, c, 2.05, 1.95, .8) + Math.PI, i === 1 ? .03 * Math.sin(t * 9) : .05 * Math.sin(t * 8 + i)], i === 1 ? .8 : .86); }); if (voit(mob.fumee, 1)) for (let k = 0; k < 3; k++) { const u = (t * .3 + k / 3) % 1; R.sprite(F, { p: [mob.fumee[0] + .15 * Math.sin(t + k), mob.fumee[1] + u * 1.2, mob.fumee[2]], s: .5 + u * .7, a: .7 * (1 - u) * cl(u * 6) }); } }
  /* ---- le bocal */
  if (voit([mob.bocal[0], 3.6, mob.bocal[2]], 1.6)) { const [x, y, z] = mob.bocal, a = t * .7, e = .08 * Math.sin(t * 1.3); met(R, 'poisson', [x + Math.cos(a) * .55, y + .95 + e, z + Math.sin(a) * .5], [0, -a, .1 * Math.sin(t * 7)], .82); D(G('eau', () => potier([[0, 1.42], [1.02, 1.42], [1.1, .95], [.96, .34], [.68, .1], [0, .08]], 22)), { p: [x, y, z], c: '#7fd8f0', a: .3, glow: .25 }); D(G('bol', bol), { p: [x, y, z], c: '#e8fbff', a: .26, glow: .3 }); D(R.disc, { p: [x, y + 1.42 + .01 * Math.sin(t * 2), z], s: 2.02, c: '#d6f6ff', a: .4, glow: .4 }); D(R.ring, { p: [x, y + 1.9, z], s: [1.72, .5, 1.72], c: '#ffffff', a: .75, glow: .5 }); for (let i = 0; i < 4; i++) { const u = (t * .5 + i / 4) % 1; D(B, { p: [x - .35 + .06 * Math.sin(t * 5 + i), y + .5 + u * .9, z + .15], s: .06 + .05 * (i % 2), c: '#ffffff', a: .8, glow: .6 }); } R.sprite(F, { p: [x - .5, y + 1.25, z + .95], s: .55, a: .75 }); }
  /* ---- vapeur des tasses, pièces des tirelires */
  for (const [i, q] of mob.tasses.entries()) if (voit([q[0], q[1] + 1, q[2]], 1.4)) for (let k = 0; k < 4; k++) { const u = (t * .24 + k / 4 + i * .2) % 1; R.sprite(F, { p: [q[0] + .22 * Math.sin(u * 5 + k * 2 + t * .6), q[1] + u * 2, q[2]], s: .6 + u * .9, a: .55 * (1 - u) * cl(u * 5) }); }
  for (const q of mob.pieces) if (voit(q, .8)) D(R.coin, { p: [q[0], q[1] + .08 * Math.sin(t * 2), q[2]], r: t * 1.4, s: [.8, .8, .9], c: PAL.or, glow: .15 });
  /* ---- télé : deux amoureux dansent ; écran du bureau : une page qui s'écrit */
  if (voit(mob.tele, 2) && cam.pos[2] > 3) { const [x, y, z] = mob.tele, k = Math.floor(t / 4) % 3; D(R.box, { p: [x, y, z], s: [2.6, 2.1, .02], c: ['#8fd9ea', '#ffd59a', '#c9b8ff'][k], glow: .95, shadow: false }); D(R.box, { p: [x, y - .8, z + .012], s: [2.6, .5, .02], c: ['#8fcf8a', '#ff9d86', '#7a6ad0'][k], glow: .95, shadow: false }); for (const s of [-1, 1]) { const q = Math.abs(Math.sin(t * 4 + (s > 0 ? .8 : 0))), p = [x + s * (.5 - .12 * Math.sin(t * 2)), y - .32 + q * .2, z + .03]; D(B, { p, s: [.56, .62 + q * .08, .04], c: s < 0 ? '#8a6cc9' : '#ff6f9c', glow: .95, shadow: false }); for (const e of [-1, 1]) D(B, { p: [p[0] + .1 * e - s * .06, p[1] + .1, z + .055], s: [.1, .14, .02], c: '#ffffff', glow: 1, shadow: false }); } D(G('coeurplat', () => coeur(.04)), { p: [x, y + .55 + .06 * Math.sin(t * 4), z + .04], s: [.6 + .1 * Math.sin(t * 6), .6 + .1 * Math.sin(t * 6), .6], c: '#ff4f78', glow: 1, shadow: false }); halo([x, y, z + .6], 7, .45, '#a8d4ff'); flaque([x, .06, z + 3], 8, .45, '#a8d4ff'); }
  if (voit(mob.ecran, 4) && cam.pos[2] > -10) { const [x, y, z] = mob.ecran; D(R.box, { p: [x, y, z], s: [6.9, 3.9, .02], c: '#39437a', glow: .92, shadow: false }); D(R.box, { p: [x, y + 1.72, z + .012], s: [6.9, .46, .02], c: '#5a66a8', glow: .92, shadow: false }); const L = [3.2, 4.6, 2.4, 3.9, 1.6], T = (t * 3.2) % 26; let s = 0; for (let i = 0; i < 5; i++) { const l = cl(T - s, 0, L[i]); s += L[i] + .4; if (l > .02) D(R.box, { p: [x - 3 + l / 2, y + 1.05 - i * .56, z + .02], s: [l, .2, .02], c: ['#ff8fb1', '#8fe0c0', '#ffd98a', '#b7c4ff', '#ff9d86'][i], glow: 1, shadow: false }); } D(G('coeurplat', () => coeur(.04)), { p: [x + 2.4, y - .8, z + .03], s: 1.3 + .14 * Math.sin(t * 3), c: '#ff6b8f', glow: 1, shadow: false }); halo([x, y, z + .8], 11, .35, '#9fb4ff'); }
  /* ---- pendule à coucou, réveil : ils donnent la vraie heure */
  { const d = new Date(), m = d.getMinutes() + d.getSeconds() / 60, H = d.getHours() % 12 + m / 60, aig = (p, a, l, w, c) => D(R.box, { p: [p[0] + Math.sin(a) * l * .42, p[1] + Math.cos(a) * l * .42, p[2]], r: [0, 0, -a], s: [w, l, .04], c, shadow: false }); if (voit(mob.reveil, 1.2)) { const p = mob.reveil; aig(p, H / 12 * TAU, .5, .1, '#33304a'); aig([p[0], p[1], p[2] + .02], m / 60 * TAU, .72, .07, '#33304a'); aig([p[0], p[1], p[2] + .04], d.getSeconds() / 60 * TAU, .7, .03, '#ff4f5e'); }
    if (murN && voit(mob.cadran, 1.6)) { const p = mob.cadran; aig(p, H / 12 * TAU, .34, .07, '#33304a'); aig([p[0], p[1], p[2] + .02], m / 60 * TAU, .48, .05, '#33304a'); const a = .4 * Math.sin(t * 2.6); D(R.box, { p: [p[0] + Math.sin(a) * .8, p[1] - .7 - Math.cos(a) * .8, p[2] - .3], r: [0, 0, a], s: [.06, 1.5, .04], c: PAL.or }); D(B, { p: [p[0] + Math.sin(a) * 1.55, p[1] - .7 - Math.cos(a) * 1.55, p[2] - .3], s: [.5, .5, .16], c: PAL.or }); const u = t % 13, k = u < 2.4 ? cl(u * 5) * cl((2.4 - u) * 5) : 0; if (k > .02) { const c = mob.coucou; met(R, 'coucou', [c[0], c[1] - .05, c[2] - .3 + k * .95], [.25 * Math.sin(u * 16) * k, 0, 0], .95); } } }
  /* ---- le train, la toupie, la boîte à surprise */
  { const a0 = t * .42; ['loco', 'wagon', 'wagon2'].forEach((n, i) => { const a = a0 - i * .32 - (i ? .04 : 0), p = surRail(a); if (voit([p[0], .8, p[2]], .9)) { met(R, n, [p[0], .34 + .012 * Math.sin(t * 15 + i), p[2]], [0, capRail(a), .02 * Math.sin(t * 8 + i)], .98); if (i === 2) met(R, 'poussiere', [p[0], .72, p[2]], [0, capRail(a), .1 * Math.sin(t * 5)], .7); } }); for (let i = 0; i < 4; i++) { const u = (t * .7 + i / 4) % 1, p = surRail(a0 - .3 * u + .06); if (voit([p[0], 2, p[2]], .9)) R.sprite(F, { p: [p[0], 1.6 + u * 1.3, p[2]], s: .5 + u, a: .9 * (1 - u) }); } }
  if (voit(mob.toupie, 1)) { const p = mob.toupie; met(R, 'toupie', [p[0] + .3 * Math.cos(t * .9), p[1] + .02, p[2] + .2 * Math.sin(t * .9)], [.14 * Math.cos(t * 3), t * 13, .14 * Math.sin(t * 3)], .95); }
  if (voit([mob.boite[0], 1.4, mob.boite[2]], 2)) { const p = mob.boite, u = (t * .16) % 1, k = u > .82 ? Math.sin((u - .82) / .18 * Math.PI) : 0; R.push({ p, r: -.35, s: .95 }); boiteSurprise(R, k * 1.1, k * 1.1, t * 2, k * .4 * Math.sin(t * 9)); R.pop(); }
  /* ---- ballon-cœur, avion en papier, papillons, poussière dorée */
  { const p = [-8.4 + .3 * Math.sin(t * .6), 9.7 + .2 * Math.sin(t * .9), -11.6]; if (voit(p, 3.6)) { const L = Math.hypot(p[0] + 8.3, p[1] - 5.9); D(R.cyl, { p: [(p[0] - 8.3) / 2, (p[1] + 4.5) / 2, p[2]], r: [0, 0, -(p[0] + 8.3) / L], s: [.035, p[1] - 6.4, .035], c: '#ffffff' }); met(R, 'ballon', [p[0], p[1], p[2]], [0, .3 * Math.sin(t * .5), .08 * Math.sin(t * .6)], 1.15); } }
  { const a = t * .16, p = [2 + Math.cos(a) * 17, 11.6 + 1.6 * Math.sin(t * .5), -7 + Math.sin(a * 2) * 5], v = [-Math.sin(a) * 17, Math.cos(a * 2) * 10]; if (Math.hypot(p[0] - cam.pos[0], p[1] - cam.pos[1], p[2] - cam.pos[2]) > 11 && voit(p, 1.6)) met(R, 'avion', p, [.1 * Math.cos(t * .5), Math.atan2(v[0], v[1]), .35 * Math.sin(a * 2)], 1.25); }
  for (let i = 0; i < 4; i++) { const p = [4 + i * 3.6 + Math.sin(t * .6 + i * 2), 8 + .5 * Math.sin(t * 1.7 + i), -16.6 + .5 * Math.cos(t * .8 + i)]; if (voit(p, .4)) for (const k of [0, 1]) { const b = .2 + .95 * Math.abs(Math.sin(t * 10 + i)); R.push({ p, r: [0, .6 * Math.sin(t * .5 + i) + k * Math.PI, b * .9], s: 1.35 }); met(R, 'aile', V0, 0, 1, { c: ['#ff9ecb', '#ffd84d', '#9ad8ff', '#c79bff'][i], shadow: false }); R.pop(); } }
  if (!loin) for (let i = 0; i < 18; i++) { const q = (i * .618) % 1, w = (i * .371) % 1, u = (t * (.02 + q * .02) + i * .137) % 1; R.sprite(F, { p: [cam.look[0] - 4.5 + ((q * 9 + .5 * Math.sin(t * .4 + i) + 9) % 9), cam.look[1] - 1 + u * 7, cam.look[2] - 5 + w * 9], s: .1 + .07 * w, c: mix('#fff2c0', '#ffd08a', soir), a: .75 * Math.sin(u * Math.PI) * (.6 + .4 * Math.sin(t * 1.3 + i * 2)) }); }
  /* ---- fanions du départ */
  { const [x, y, z] = nodes[0].p, h = y + 2.85; if (voit([x, h, z], 3)) { D(G('fanions', () => { const X = chantier('fa'); for (let i = 0; i < 9; i++) { const k = i / 8 - .5; X.pose(['#8a6cc9', '#ffd84d', '#ff8fb1', '#63b7ae'][i % 4], plaque([[-.16, 0], [.16, 0], [0, -.34]], .03), [k * 3.3, -.09 * Math.cos(k * Math.PI), 0]); } return X.finir()[0].src; }), { p: [x, h - .5, z - 1.86], r: [.22 * Math.sin(t * 3), 0, .015 * Math.sin(t * 2)] }); R.sprite(R.text('DÉPART', { color: '#5a3f9a', stroke: '' }), { p: [x, h, z - 1.85], s: .6, flat: V0 }); } }
}
/** Robot aspirateur : corps, yeux lumineux, brosses. */
function aspi(R, p, ry, t, s, c) { R.push({ p, r: ry, s }); met(R, 'aspi', V0, 0, 1); met(R, 'yeuxaspi', V0, 0, [1, (t * .4) % 1 > .95 ? .2 : 1, 1], { c, glow: 1, shadow: false }); for (const k of [-1, 1]) met(R, 'brosse', [.72 * k, .06, .72], [0, t * 9 * k, 0], 1); R.pop(); }
/** Boîte à surprise : o = ouverture du couvercle, h = hauteur du diablotin, m = manivelle. */
function boiteSurprise(R, o, h, m, penche = 0) { met(R, 'boitier', V0, 0, 1); met(R, 'couvercle', [0, 1.9, -.95], [-Math.min(2.1, o * 2.1), 0, 0], 1); met(R, 'manivelle', [.98, .95, 0], [m, 0, 0], 1); if (h > .03) { met(R, 'ressort', [0, .3, 0], [0, 0, penche * .4], [1, .3 + h * 1.9, 1]); met(R, 'diablotin', [-penche * h * .8, .55 + h * 1.9, 0], [0, 0, penche], .92 * Math.min(1, .55 + h * .6)); } }

/* ================================================================ événements */
function gerbe(R, p, u, n = 10, f = 1, c = '#ffffff', g = .55) { if (u <= 0 || u >= 1) return; for (let i = 0; i < n; i++) { const a = i * 2.4, v = (.5 + (i * 37 % 10) / 14) * f, s = .26 * f ** .5 * (1 - u); R.draw(R.ball, { p: [p[0] + Math.cos(a) * u * v * 1.2, p[1] + (3.4 * u - 3.6 * u * u) * v * 1.2, p[2] + Math.sin(a) * u * v * 1.2], s, c, glow: g, shadow: false }); } }
const onde = (R, p, u, r, c = '#ffffff') => { if (u > 0 && u < 1) R.draw(R.ring, { p: [p[0], p[1] + .08, p[2]], s: [.4 + u * r, .3 * (1 - u) + .05, .4 + u * r], c, a: .85 * (1 - u), glow: .7 }); };
/** n pièces qui tombent en pluie autour de p ou partent de `de`. */
function pluie(R, p, u, n, de) { for (let i = 0; i < n; i++) { const w = cl(u * 1.5 - i / n * .5), a = i * 2.4, r = .5 + (i * 53 % 10) / 8, q = [p[0] + Math.cos(a) * r, p[1] + .25, p[2] + Math.sin(a) * r * .8]; if (w <= 0 || w >= 1) continue; const k = Math.min(1, w / .7), reb = w > .7 ? Math.abs(Math.sin((w - .7) / .3 * Math.PI)) * .5 : 0, s = .42 * cl((1 - w) * 6), o = de || [q[0], q[1] + 7, q[2]]; R.draw(R.coin, { p: [lerp(o[0], q[0], k), lerp(o[1], q[1], de ? k : k * k) + (de ? Math.sin(k * Math.PI) * 4 : 0) + reb, lerp(o[2], q[2], k)], r: [0, u * 14 + i, 0], s, c: PAL.or, glow: .3 }); } }
const dureeEvent = { volcan: 3, pont: 3, vague: 3, tornade: 3 };
/** u de 0 à 1 ; info = { p, to, i } : i = 1 mésaventure (la personne part vers `to` de u = .35 à .85), i = 0 bonne surprise. */
/** Où poser un gros accessoire près d'une case : le premier endroit au bon niveau ; sinon on l'empile sur des livres. */
function poseA(R, p, coins2) {
  const y = p[1] - .1, L = coins2.map(([a, b]) => [p[0] + a, y, p[2] + b]), e = q => Math.max(...[[0, 0], [.7, 0], [-.7, 0], [0, .6], [0, -.6]].map(([a, b]) => Math.abs(sol(q[0] + a, q[2] + b) - y))), o = L.find(q => e(q) < .25) || L.reduce((a, b) => e(b) < e(a) - .05 ? b : a);
  const bas = sol(o[0], o[2]), h = y - bas; if (h > .2) { const n = Math.max(1, Math.round(h / .7)); for (let i = 0; i < n; i++) { const c = [o[0], bas + (i + .5) * h / n, o[2]], ry = .2 * Math.sin(i * 2.3); R.draw(R.rbox(2.1, .5, 1.8, .05), { p: c, r: ry, s: [1, h / n / .5, 1], c: LIVRES[(i * 3 + 2) % 8] }); R.draw(R.box, { p: [c[0], c[1], c[2] + .05], r: ry, s: [1.98, h / n * .66, 1.8], c: '#fff4dc' }); } }
  return o;
}
function playEvent(R, nom, u, { p = nodes[0].p, to, i = 1 } = {}) {
  to ||= p; const v = cl((u - .35) / .5), F = flou(R), S1 = (a, b) => cl((u - a) / (b - a)), P = [lerp(p[0], to[0], v), lerp(p[1], to[1], v), lerp(p[2], to[2], v)], t = u * 3, y = p[1] - .1;
  const traine = (c, h = 3) => { for (let k = 1; k < 7; k++) { const w = v - k * .045; if (v < 1 && w > 0) R.sprite(F, { p: [lerp(p[0], to[0], w), lerp(p[1], to[1], w) + Math.sin(w * Math.PI) * h + .6, lerp(p[2], to[2], w)], s: 1.5 - k * .16, c, a: .75 - k * .09 }); } }, arrivee = c => { onde(R, to, S1(.85, 1), 3, '#ffe0b0'); gerbe(R, to, S1(.85, 1), 9, 1, c, .2); };
  if (nom === 'volcan') { // la boîte à ressort
    const chute = (a, b) => { const w = S1(a, b); return w < 1 ? (1 - w * w) * 9 : Math.abs(Math.sin(S1(b, b + .12) * Math.PI)) * .5; }, ecr = 1 - .22 * Math.sin(S1(.14, .22) * Math.PI);
    if (!i) {
      const o = poseA(R, p, [[0, -2.05], [-1.9, -1.5], [1.9, -1.5]]), h = S1(.36, .44) * (1 + .28 * Math.sin(S1(.44, .8) * 16) * (1 - S1(.44, .8))), f = 1 - S1(.93, 1); R.push({ p: [o[0], o[1] + chute(0, .14), o[2]], r: [0, .1, u < .36 ? .05 * Math.sin(u * 90) * S1(.2, .26) : 0], s: [f / Math.sqrt(ecr), f * ecr, f / Math.sqrt(ecr)] }); boiteSurprise(R, S1(.34, .4) * 1.1, h, Math.min(u, .36) * 60, .22 * Math.sin(u * 26) * h); R.pop();
      onde(R, o, S1(.14, .36), 4, '#ffe0b0'); if (u > .36) { R.sprite(F, { p: [o[0], o[1] + 3, o[2] + .4], s: 7, c: '#ffe27a', a: .5 * Math.sin(S1(.36, .9) * Math.PI) }); for (let k = 0; k < 26; k++) { const w = S1(.37 + (k % 5) * .012, .95), a = k * 2.4, q = 1 + (k * 37 % 10) / 7; if (w > 0 && w < 1) R.draw(R.box, { p: [o[0] + Math.cos(a) * q * 1.5 * Math.sqrt(w), o[1] + 2.6 + 4.2 * w - 6.6 * w * w + .6 * q * w, o[2] + .5 + Math.sin(a) * q * Math.sqrt(w)], r: [u * 20 + k, k, u * 14], s: [.2, .02, .12], c: LIVRES[k % 8], glow: .4, shadow: false }); } pluie(R, p, S1(.38, 1), 26, [o[0], o[1] + 3, o[2]]); }
    } else {
      const m = S1(.02, .2) * (1 - S1(.72, .9)); if (m > .02) for (let k = 0; k < 4; k++) { const ouvre = S1(.33, .38) * 1.75; R.push({ p: [p[0], y, p[2]], r: k * Math.PI / 2 }); R.push({ p: [0, 0, 1.12], r: [ouvre, 0, 0] }); const H = k ? 1.55 : .75; R.draw(R.rbox(2.24, 1, .12, .04), { p: [0, H * m / 2, 0], s: [1, H * m, 1], c: k % 2 ? '#8a6cc9' : '#7355b8' }); R.draw(R.star, { p: [0, H * m / 2, .07], s: .7 * m * (k ? 1 : .7), c: '#ffd84d', glow: .2 }); R.pop(); R.pop(); }
      if (u < .34) for (let k = 0; k < 3; k++) { const w = (u * 9 + k / 3) % 1; R.sprite(R.text('?', { color: '#ffd84d', stroke: '#5a3f9a' }), { p: [p[0] + (k - 1) * .9, y + 2.4 + w * .9, p[2]], s: .7, a: S1(.1, .2) * Math.sin(w * Math.PI) }); }
      const h = S1(.34, .4) * (1 + .3 * Math.sin(S1(.4, .75) * 18) * (1 - S1(.4, .75))) * (1 - S1(.76, .88)); if (h > .02) { met(R, 'ressort', [p[0], y + .1, p[2]], [0, 0, .1 * Math.sin(u * 40)], [1.5, 3.6 * h, 1.5]); R.draw(R.geo('maison/gant', () => { const X = chantier('gt'); X.pose('#ff5f6f', mou(.7, 14), [0, .4, 0], 0, [1.5, 1, 1.3]); X.pose('#ff5f6f', mou(.8, 10), [.66, .45, .35], [0, 0, -.3], [.6, .55, .7]); X.pose('#fff3dc', mou(.5, 12), [0, -.12, 0], 0, [1.1, .36, 1.05]); X.pose('#ffd84d', etoile(.06), [0, .92, 0], [-Math.PI / 2, 0, 0], .8); return X.finir()[0].src; }), { p: [p[0], y + 3.6 * h + .1, p[2]], r: [0, u * 6, .1 * Math.sin(u * 40)] }); }
      onde(R, p, S1(.34, .6), 5, '#ffe27a'); gerbe(R, [p[0], p[1] + 1, p[2]], S1(.34, .66), 14, 1.6, '#ffd84d', .8); traine('#fff0c8'); arrivee('#ffe0b0');
    }
  } else if (nom === 'pont') { // le chat se réveille
    absent.chat = image; const a = sst(0, .2, u) * (1 - sst(.86, 1, u)), S = 1.3, tete = [p[0] - (i ? 1 : .8), y - 2.4 + a * 5.1, p[2] - 3.6], fache = i && u < .62, cligne = (u > .14 && u < .17) || (!i && u > .55 && u < .66) ? .12 : 1;
    if (a > .01) { R.push({ p: tete, r: [.14 + .03 * Math.sin(u * 20), .16 + (fache ? -.12 : .1) * Math.sin(u * 9), fache ? -.08 : .1 * Math.sin(u * 14)], s: S }); met(R, 'chattete', V0, 0, 1); met(R, 'pupilles', [0, .14 * (1 - cligne), 0], 0, [fache ? .8 : 1, cligne, 1]); R.draw(R.geo('maison/corpschat', () => { const X = chantier('cc'); X.pose(CHAT.o, mou(.85, 18), [.1, -2.1, -.9], 0, [2.7, 3.4, 2.3]); X.pose(CHAT.c, boule(12), [.05, -1.7, .02], 0, [1.5, 2.2, .9]); for (const k of [-1, 0, 1]) X.pose(CHAT.f, tuyau([[-1.3, -1.7 + k * .7, -.6], [-1.42, -1.7 + k * .7, -1.1]], .1, 5)); return X.finir()[0].src; })); for (const k of [-1, 1]) R.draw(R.box, { p: [.48 * k, .56 + (fache ? 0 : .1), .82], r: [0, .3 * k, (fache ? .42 : -.2) * k], s: [.5, .09, .08], c: CHAT.f }); R.pop(); }
    if (i) {
      const arme = sst(.16, .3, u), frappe = sst(.33, .42, u), rentre = sst(.6, .8, u), q = [p[0] + lerp(lerp(5.5, 2.9, arme), -2.6, frappe), y + lerp(lerp(4.2, 3, arme), .85, Math.sin(cl(frappe * 1.3) * Math.PI / 2)) + rentre * 1.5, p[2] - rentre * 6 + .1]; if (u > .12 && rentre < 1) met(R, 'patte', q, [-.12, .28 - frappe * .5, .2 - frappe * .35], 1.02);
      const c = S1(.34, .5); if (c > 0 && c < 1) met(R, 'coup', [p[0] - c * 1.4, y + 1.1, p[2] + .9], [0, 0, .1], 1 + c * .4, { a: 1 - c, glow: 1, shadow: false }); onde(R, p, S1(.36, .6), 4.4, '#ffffff'); gerbe(R, [p[0], p[1] + .6, p[2]], S1(.36, .62), 12, 1.5, '#ffe27a', .7); traine('#fff0dc'); arrivee('#ffe9d0');
    } else {
      const w = sst(.24, .52, u), r = sst(.62, .84, u), q = [p[0] + lerp(5.2, 1.75, w) + r * 4, y + .62 + r * 1.4, p[2] + .25]; if (u > .18 && r < 1) { met(R, 'patte', q, [-.1, -.62, .05], .98); for (let k = 0; k < 8; k++) { const e = S1(.52 + k * .012, .8 + k * .02), b = [q[0] - 1.35 - (k % 3) * .34, y + .14 + (k >> 2) * .13, p[2] + .5 + ((k * 5) % 4 - 1.5) * .3]; if (e < 1) R.draw(R.coin, { p: e ? [lerp(b[0], p[0], e), lerp(b[1], p[1] + 1.1, e) + Math.sin(e * Math.PI) * 1.8, lerp(b[2], p[2], e)] : b, r: e ? [0, u * 20 + k, 0] : [Math.PI / 2, k, 0], s: .56 * (1 - e * .4), c: PAL.or, glow: .25 }); } } R.sprite(F, { p: [p[0], p[1] + 1, p[2]], s: 4, c: '#ffe27a', a: .5 * Math.sin(S1(.5, 1) * Math.PI) }); for (let k = 0; k < 4; k++) { const w2 = S1(.4 + k * .08, .75 + k * .08); if (w2 > 0 && w2 < 1) R.draw(R.heart, { p: [tete[0] + 1.6 + Math.sin(k * 3 + w2 * 5) * .4, tete[1] + 1 + w2 * 2.2, tete[2] + 1], s: .6 * Math.sin(w2 * Math.PI), c: '#ff6b8f', glow: .5, shadow: false }); }
    }
  } else if (nom === 'vague') { // le robot aspirateur
    absent.aspi = image; let d = nrm([to[0] - p[0], 0, to[2] - p[2]]); if (!i || Math.hypot(to[0] - p[0], to[2] - p[2]) < .1) d = [-1, 0, .1]; const a = sst(0, i ? .34 : .28, u), part = i ? 0 : sst(.72, .98, u), S = 1.28, recul = i ? 1.75 : 2.1;
    let q = [p[0] - d[0] * lerp(10, recul, a), y, p[2] - d[2] * lerp(10, recul, a)]; if (i && v > 0) q = [P[0] - d[0] * recul, P[1] - .1, P[2] - d[2] * recul]; q[0] -= d[0] * part * 9; q[2] -= d[2] * part * 9; const tremble = !i && u > .3 && u < .62 ? .06 : i ? .03 : 0, f = i ? 1 - S1(.93, 1) : 1;
    if (f > .02) aspi(R, [q[0] + Math.sin(u * 120) * tremble, q[1] + Math.abs(Math.sin(u * 70)) * tremble, q[2]], Math.atan2(d[0], d[2]) + (part ? Math.PI * sst(.72, .78, u) : 0), 1 + u * 6, S * f, i ? '#ff4f5e' : '#7ff0ff');
    for (let n = 0; n < 9; n++) { const w = (u * 5 + n / 9) % 1; R.sprite(F, { p: [q[0] - d[0] * (1.2 + w * 2) + Math.sin(n * 2.4) * .9, q[1] + .3 + w * 1.1, q[2] - d[2] * (1.2 + w * 2) + Math.cos(n * 1.7) * .7], s: 1.1 + w * 1.2, c: '#d9cbe0', a: .6 * (1 - w) }); }
    if (i) { for (let n = 0; n < 3; n++) { const k = (u * 6 + n / 3) % 1; if (u > .1 && u < .85) R.draw(R.ring, { p: [q[0] + d[0] * (1.5 + (1 - k) * 1.8), q[1] + .6, q[2] + d[2] * (1.5 + (1 - k) * 1.8)], r: [Math.PI / 2, Math.atan2(d[0], d[2]), 0], s: [.7 + (1 - k) * 1.3, .4, .7 + (1 - k) * 1.3], c: '#ffffff', a: .5 * k, glow: .8 }); } onde(R, p, S1(.32, .56), 4); arrivee('#d9cbe0'); }
    else { const b = [q[0] + d[0] * .4, q[1] + .9, q[2]]; if (u > .34) { pluie(R, p, S1(.34, 1), 18, b); for (let k = 0; k < 4; k++) { const w = S1(.36 + k * .05, .72 + k * .05); if (w > 0 && w < 1) met(R, k % 2 ? 'chaussette' : 'poussiere', [b[0] + d[0] * w * (1.4 + k * .5), b[1] + Math.sin(w * Math.PI) * 2.6 - w * .8, b[2] + (k - 1.5) * w * 1.3], [w * 9, k, w * 7], .75); } } onde(R, b, S1(.34, .6), 3); }
  } else if (nom === 'tornade') { // le ventilateur
    const e = S1(0, .15), o = poseA(R, p, [[-2.35, -1.75], [2.35, -1.75], [0, -2.5], [-2.6, 1.2], [2.6, 1.2]]), b = S1(.88, 1), hh = e < 1 ? (1 - e * e) * 9 : Math.abs(Math.sin(S1(.15, .26) * Math.PI)) * .5, k = S1(.24, .4) * (1 - S1(.86, .97)), ry = Math.atan2(p[0] - o[0], p[2] - o[2]);
    if (b < 1) { R.push({ p: [o[0], o[1] + hh + b * b * 9, o[2]], r: [0, ry + .18 * Math.sin(u * 14), k * .05 * Math.sin(u * 110)], s: 1.12 }); met(R, 'ventilo', V0, 0, 1); met(R, 'pales', [0, 1.75, .27], [0, 0, -(u * 12 + Math.max(0, u - .2) ** 2 * 260)], 1); if (k > .1) R.draw(R.disc, { p: [0, 1.75, .3], r: [Math.PI / 2, 0, 0], s: 2, c: '#ffe0b0', a: .3 * k, glow: .5 }); R.pop(); } onde(R, o, S1(.15, .36), 3.4, '#ffe0b0');
    if (k > .02) {
      for (let n = 0; n < 2; n++) { R.push({ p: [P[0] + .1 * Math.sin(u * 40), P[1], P[2]], r: [.06 * Math.sin(u * 25), -u * (44 + n * 17), .07 * Math.cos(u * 21)], s: [k * (1.05 - n * .32), k * 1.02, k * (1.05 - n * .32)] }); met(R, 'spirale', V0, 0, 1, { a: .82, glow: .4 }); R.pop(); }
      for (let n = 0; n < 8; n++) { const w = (u * 3.4 + n / 8) % 1; R.sprite(F, { p: [lerp(o[0], P[0], w), lerp(o[1] + 1.9, P[1] + .9, w) + Math.sin(w * 6 + n) * .5, lerp(o[2], P[2], w) + Math.cos(n * 2) * .5], s: .9 + w, c: '#eefcfa', a: .5 * k * Math.sin(w * Math.PI) }); }
      for (let n = 0; n < 14; n++) { const h = (n * .37 + u * 1.4) % 1, r = (.7 + h * h * 1.6) * k, f = -u * 32 + n * 2.4, q = [P[0] + Math.cos(f) * r, P[1] + .3 + h * 3.6 * k, P[2] + Math.sin(f) * r]; if (n % 5 === 0) met(R, 'chaussette', q, [f, n, u * 20], .95); else if (n % 5 === 1) met(R, 'poussiere', q, [f, n, 0], .6); else R.draw(R.box, { p: q, r: [f, n, u * 30], s: [.42, .02, .3], c: ['#ffffff', '#ffe27a', '#ffb3c6', '#bfe3ff'][n % 4], glow: .2, shadow: false }); }
    }
    arrivee('#eefcfa');
  }
}

/** Places de n personnages sur une case : en quinconce, pour que personne n'en cache un autre. */
const RANGS = [[], [[0, 0]], [[-.45, .05], [.45, .05]], [[-.45, .3], [.45, .3], [0, -.4]], [[-.4, .36], [.4, .36], [-.74, -.34], [.74, -.34]]];
function slots(id, n) { const [x, y, z] = nodes[id].p, k = nodes[id].k === 'depart' ? 1.3 : 1; return RANGS[cl(n | 0, 0, 4)].map(([a, b]) => [x + a * k, y, z + b * k]); }
/** Pour les essais : le décor laisse-t-il le chemin, les places et la vue libres ? */
function controle() {
  const sur = [], vue2 = [], place = [], pres = o => nodes.some(n => Math.abs(n.p[1] - o.y) < 1.2 && Math.hypot(n.p[0] - o.x, n.p[2] - o.z) < o.r + rayon(n.id) + .06) || segs.some(([a, b]) => { if (Math.min(Math.abs(a[1] - o.y), Math.abs(b[1] - o.y)) > 1.2) return false; const dx = b[0] - a[0], dz = b[2] - a[2], t = cl(((o.x - a[0]) * dx + (o.z - a[2]) * dz) / (dx * dx + dz * dz)); return Math.hypot(a[0] + dx * t - o.x, a[2] + dz * t - o.z) < o.r + .5; });
  for (const o of pris) { const q = `${o.nom}(${o.x.toFixed(1)},${o.z.toFixed(1)})`; if (pres(o)) sur.push(q); const c = cache(o); if (c != null) vue2.push(`${q} cache ${c}`); }
  const gene = (p, r) => pris.find(o => Math.abs(o.y - p[1]) < 1.5 && Math.hypot(o.x - p[0], o.z - p[2]) < o.r + r && o.h > .15);
  for (const n of CASES) for (let k = 1; k <= 4; k++) for (const p of slots(n.id, k).map(p => p.map((v, i) => nodes[n.id].p[i] + (v - nodes[n.id].p[i]) / ECHELLE))) { const o = gene(p, .33); if (o) place.push(`case ${n.id} : ${o.nom}`); }
  for (const i of [...spots.etoiles, ...SERVICES]) { const c = cote(i).p, o = gene(c, .33); if (o) place.push(`côté ${i} : ${o.nom}`); if (auChemin(c[0], c[2]) < 1.1) place.push(`côté ${i} à ${auChemin(c[0], c[2]).toFixed(2)} du chemin`); if (Math.abs(sol(c[0], c[2]) - c[1]) > .05) place.push(`côté ${i} pas au sol`); }
  return { decor: pris.length, surChemin: sur, cachent: vue2, places: place, triangles: fixe.reduce((s, q) => s + q.src.idx.length / 3, 0) | 0, formes: fixe.length, sommetsMax: Math.max(...fixe.map(q => q.src.pos.length / 3)) };
}

export const ILES = [reduit({ id: plan.id, env: { ...JOUR }, envSoir: melange, view, vue, slots, cote, pas, draw, playEvent, dureeEvent, preparer, charger, controle, camera: c => { camD = c; } }, plan, fin)];
