// party-espace.js — « Station Zinzin » : le décor spatial de Duo Party (planètes, ponts d'étoiles, trou noir, habitants, événements).
// Même contrat que party-ile.js ; les cases et les textes sont dans party-espace-plan.js. Aucune règle ici.
import { mix, rgb } from './gl3d.js';
import { reduit, ECHELLE } from './party-cases.js';
import { plan, fin, ASTRES, ANNEAU, surface, TROU } from './party-espace-plan.js';

const TAU = Math.PI * 2, PI = Math.PI, sin = Math.sin, cos = Math.cos, cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t;
const sst = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const { nodes } = fin, { spots, event } = plan, CASES = plan.nodes.filter(n => !n.hors), porte = id => !plan.nodes[id].hors, genre = id => plan.nodes[id].k; // nodes : les 95 points du chemin
let camD = null; const vueCam = R => camD || R.cam; // caméra à l'échelle du décor, donnée par party-cases.js
const SERVICES = [...spots.shop, ...spots.voleur, ...spots.banque], service = id => ['shop', 'voleur', 'banque'].find(k => spots[k].includes(id));
const CAS = { bleu: '#2f86ff', rouge: '#ff4d58', event: '#23b86a', chance: '#ffab1f', objet: '#ff74bd', baron: '#5a35a8', duel: '#ff7426', depart: '#ffffff', pass: '#fbeccb' };
const rayon = id => !porte(id) ? -.05 : genre(id) === 'depart' ? 1.7 : 1.06;
const TROUNOIR = [1.4, -5.6, -2.6]; // au centre de la carte, sous le raccourci

/* ================================================================ vues conseillées */
function view(id) {
  const p = nodes[id].p, a = cl(p[0], -14, 14) * .02 * (1 - sst(14, 24, Math.abs(p[0])));
  return { pos: [p[0] + sin(a) * 12.8, p[1] + 8.8, p[2] + cos(a) * 12.8], look: [p[0], p[1] + 1.2, p[2] - .7], fov: 46, near: .8 };
}
/** Vue d'ensemble : la caméra tourne autour de la carte et s'approche autant que le permet un écran de téléphone (375 × 760). */
const BORDS = Object.values(ASTRES).map(a => [a.x, a.z, a.R + .3]).concat([[ANNEAU.x, ANNEAU.z, ANNEAU.r1 + .4]], nodes.map(n => [n.p[0], n.p[2], 1.3]));
function vue(u) {
  const a = u * TAU, c = Math.cos(a), d = Math.sin(a), th = Math.tan(26 * Math.PI / 180) * 375 / 760, B = BORDS.map(([x, z, r]) => [x * c - z * d, (x * d + z * c) * .6, r]);
  let m = 0, D = 100; for (let k = 0; k < 12; k++) { let g = 0, h = 0; for (const [l, f, r] of B) { g = Math.max(g, (l - m + r) / th + f); h = Math.max(h, (m - l + r) / th + f); } m += (g - h) / 2 * th * .5; D = Math.max(g, h); }
  D *= 1.015; const x = m * c, z = -m * d, f = -2.5 * c; /* le regard reste au milieu de la carte */ return { pos: [x + d * (D * .61 + f), D * .79, z + c * (D * .61 + f)], look: [x + d * f, 0, z + c * f], fov: 52, near: 6, far: 460 };
}

/* ================================================================ atelier : formes regroupées par couleur */
const V0 = [0, 0, 0], nrm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, croix = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], moins = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const hasard = g => () => { g = g + 0x6D2B79F5 | 0; let t = Math.imul(g ^ g >>> 15, 1 | g); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/** Bruit lisse à trois dimensions, de 0 à 1. */
const alea = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 - 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
function bruit(x, y, z) {
  const a = Math.floor(x), b = Math.floor(y), c = Math.floor(z); x -= a; y -= b; z -= c; x = x * x * (3 - 2 * x); y = y * y * (3 - 2 * y); z = z * z * (3 - 2 * z);
  const f = k => lerp(lerp(alea(a, b, c + k), alea(a + 1, b, c + k), x), lerp(alea(a, b + 1, c + k), alea(a + 1, b + 1, c + k), x), y); return lerp(f(0), f(1), z);
}
const nuages = (x, y, z, n = 4) => { let s = 0, a = .5; for (let i = 0; i < n; i++) { s += a * bruit(x, y, z); a *= .5; x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; z = z * 2.03 + 5.3; } return s / (1 - a * 2); };
/** Repère : rotation Y·X·Z puis échelle, comme dans gl3d. */
function rep(p = V0, r = 0, s = 1) {
  const [rx, ry, rz] = typeof r === 'number' ? [0, r, 0] : r, z = typeof s === 'number' ? [s, s, s] : s;
  const a = cos(ry), b = sin(ry), c = cos(rx), d = sin(rx), e = cos(rz), f = sin(rz);
  return { m: [a * e + b * d * f, c * f, -b * e + a * d * f, -a * f + b * d * e, c * e, b * f + a * d * e, b * c, -d, a * c], p, s: z };
}
const tour3 = (m, v) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
const vide = () => ({ pos: [], nor: [], uv: [], idx: [] });
const pt = (g, p, n, u = 0, v = 0, c = g.t) => { if (c) g.col.push(c[0], c[1], c[2]); g.pos.push(p[0], p[1], p[2]); g.nor.push(n[0], n[1], n[2]); g.uv.push(u, v); return g.pos.length / 3 - 1; };
/** Facette plate (3 ou 4 points), orientée du côté de `vers`. */
function facette(g, q, vers, c) {
  let n = nrm(croix(moins(q[1], q[0]), moins(q[2], q[0]))); if (vers && n[0] * vers[0] + n[1] * vers[1] + n[2] * vers[2] < 0) n = [-n[0], -n[1], -n[2]];
  const i = pt(g, q[0], n, 0, 0, c); pt(g, q[1], n, 0, 0, c); pt(g, q[2], n, 0, 0, c); g.idx.push(i, i + 1, i + 2); if (q[3]) { pt(g, q[3], n, 0, 0, c); g.idx.push(i, i + 2, i + 3); }
}
const memo = new Map(), une = (k, f) => { let g = memo.get(k); if (!g) memo.set(k, g = f()); return g; };
/** Forme de tour de potier : profil [[rayon, y]…] de haut en bas ; `dur` = arêtes vives. */
const potier = (prof, n = 16, dur = false) => une('p' + prof + n + dur, () => {
  const g = vide(), L = prof.length, nn = (i, j) => { const [a, b] = [prof[i], prof[j]]; return [-(b[1] - a[1]), b[0] - a[0]]; };
  const rang = (i, m) => { const l = Math.hypot(...m) || 1, k = g.pos.length / 3; for (let u = 0; u <= n; u++) { const f = u / n * TAU, c = cos(f), s = sin(f); pt(g, [prof[i][0] * c, prof[i][1], prof[i][0] * s], [m[0] / l * c, m[1] / l, m[0] / l * s]); } return k; };
  const lie = (a, b) => { for (let u = 0; u < n; u++) g.idx.push(a + u, a + u + 1, b + u + 1, a + u, b + u + 1, b + u); };
  if (dur) for (let i = 0; i < L - 1; i++) { const m = nn(i, i + 1); lie(rang(i, m), rang(i + 1, m)); }
  else { let av; for (let i = 0; i < L; i++) { const a = i ? nn(i - 1, i) : [0, 0], b = i < L - 1 ? nn(i, i + 1) : [0, 0], la = Math.hypot(...a) || 1, lb = Math.hypot(...b) || 1, k = rang(i, [a[0] / la + b[0] / lb, a[1] / la + b[1] / lb]); if (i) lie(av, k); av = k; } }
  return g;
});
const boule = (n = 10) => une('b' + n, () => { const m = Math.max(5, n * .7 | 0); return potier(Array.from({ length: m + 1 }, (_, i) => [sin(i / m * PI) * .5, cos(i / m * PI) * .5]), n); });
const tube = (a = .5, b = .5, n = 10) => potier([[0, .5], [a, .5], [b, -.5], [0, -.5]], n, true), cone = (n = 10) => tube(0, .5, n);
const tore = (R, r, n = 24, m = 8) => une(`t${R},${r},${n},${m}`, () => { const g = vide(); for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const f = i / n * TAU, a = j / m * TAU, q = [cos(a) * cos(f), sin(a), cos(a) * sin(f)]; pt(g, [(R + r * cos(a)) * cos(f), r * sin(a), (R + r * cos(a)) * sin(f)], q); if (i && j) { const k = i * (m + 1) + j; g.idx.push(k - m - 2, k - m - 1, k, k - m - 2, k, k - 1); } } return g; }); // à plat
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
const roche = k => une('r' + k, () => { const h = hasard(k * 77 + 5), b = boule(7), g = vide(), mv = new Map(), P = i => { const p = b.pos.slice(i * 3, i * 3 + 3), c = p.map(x => Math.round(x * 50)).join(); if (!mv.has(c)) mv.set(c, .78 + h() * .44); return p.map(x => x * mv.get(c)); };
  for (let i = 0; i < b.idx.length; i += 3) { const q = [0, 1, 2].map(j => P(b.idx[i + j])), d = (a, b) => Math.hypot(...moins(a, b)); if (d(q[0], q[1]) > .001 && d(q[1], q[2]) > .001 && d(q[0], q[2]) > .001) facette(g, q, q[0]); }
  return g; });
/** Volume à partir d'un contour [[x,y]…] visible depuis son centre, épaisseur d selon z. */
const plaque = (pts, d) => une('q' + pts + d, () => { const g = vide(), c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; for (const s of [1, -1]) facette(g, [[...c, s * d / 2], [...p, s * d / 2], [...q, s * d / 2]], [0, 0, s]); facette(g, [[...p, d / 2], [...q, d / 2], [...q, -d / 2], [...p, -d / 2]], [(p[0] + q[0]) / 2 - c[0], (p[1] + q[1]) / 2 - c[1], 0]); });
  return g; });
const branches = (n, a, b) => Array.from({ length: n * 2 }, (_, i) => { const f = PI / 2 + i * PI / n, r = i % 2 ? b : a; return [+(cos(f) * r).toFixed(3), +(sin(f) * r).toFixed(3)]; });
const etoile = (a, b, d) => plaque(branches(5, a, b), d), cristal = une('cristal', () => potier([[0, 1], [.15, .74], [.19, 0], [.12, -.14]], 6, true));
const feuille = (L, w, chute, n = 5) => une(`f${L},${w},${chute}`, () => { // ruban plié qui retombe
  const g = vide(); for (let i = 0; i <= n; i++) { const t = i / n, W = w * sin(PI * (.12 + .88 * t) ** .8) + .015, x = L * sin(t * 1.25) / 1.1, y = .28 * L * sin(t * 2.2) - chute * t * t; for (const s of [-1, 0, 1]) pt(g, [x, y - Math.abs(s) * W * .45, s * W], nrm([-.2 + t * .5, 1, s * .7])); if (i) for (const s of [0, 1]) { const a = i * 3 + s; g.idx.push(a - 3, a - 2, a + 1, a - 3, a + 1, a); } }
  return g; });
/** Chapeau rayé (dais, parasol) : part i sur n d'un profil. */
const part = (P, i, n) => une(`pt${P}${i},${n}`, () => { const g = vide(); P.forEach(([r, y], j) => { const a = P[Math.max(0, j - 1)], b = P[Math.min(P.length - 1, j + 1)]; for (const k of [0, 1]) { const f = (i + k) / n * TAU; pt(g, [cos(f) * r, y, sin(f) * r], nrm([cos(f) * (a[1] - b[1]), b[0] - a[0], sin(f) * (a[1] - b[1])])); } if (j) { const q = j * 2; g.idx.push(q - 2, q - 1, q + 1, q - 2, q + 1, q); } }); return g; });

/** Un chantier : on y pose des formes ; une seule grande forme multicolore par secteur et par matière en sort. Matières : '' éclairée, c case (plus vive), k cristal, n néon. */
function chantier(nom, secteur = 0, plat = false) {
  const sacs = new Map(), pile = []; let n = 0;
  const X = {
    push(p, r, s) { pile.push(rep(p, r, s)); }, pop() { pile.pop(); },
    sac(x = 0, z = 0, o = '') { const k = o + (secteur ? `|${Math.floor((x + 7) / secteur)},${Math.floor((z + 4) / secteur)}` : ''); let g = sacs.get(k); if (!g || g.pos.length > 140000) { if (g) sacs.set(k + '#' + n++, g); g = { ...vide(), col: [], mat: o }; sacs.set(k, g); } return g; },
    pose(c, f, p, r, s, o = '') {
      if (o && (plat || o === 'c')) { c = rgb(c).map(v => v * (o === 'c' ? 1 : o === 'k' ? 1.12 : 1.3)); o = ''; } // un seul dessin par modèle : la lueur devient une couleur plus vive
      let A = [1, 0, 0, 0, 1, 0, 0, 0, 1], N = A, O = V0;
      for (const t of [...pile, rep(p, r, s)]) { const q = tour3(A, t.p), m = t.m, e = t.s, mu = (B, k) => { const c = []; for (let i = 0; i < 9; i += 3) for (let l = 0; l < 3; l++) c.push((B[l] * m[i] + B[3 + l] * m[i + 1] + B[6 + l] * m[i + 2]) * k[i / 3]); return c; }; O = [O[0] + q[0], O[1] + q[1], O[2] + q[2]]; A = mu(A, e); N = mu(N, [1 / e[0], 1 / e[1], 1 / e[2]]); }
      const F = f.pos, M2 = f.nor, L = F.length, ys = new Array(L / 3); let a = 1e9, b = -1e9;
      for (let i = 0; i < L; i += 3) { const y = ys[i / 3] = A[1] * F[i] + A[4] * F[i + 1] + A[7] * F[i + 2] + O[1]; if (y < a) a = y; if (y > b) b = y; }
      const g = X.sac(O[0], O[2], o), T = rgb(c), k = g.pos.length / 3, h = b - a > .12 ? (o ? .14 : .26) / (b - a) : 0;
      for (let i = 0; i < L; i += 3) {
        const x = F[i], y = F[i + 1], z = F[i + 2], u = M2[i], v = M2[i + 1], w = M2[i + 2], Y = ys[i / 3], n0 = N[0] * u + N[3] * v + N[6] * w, n1 = N[1] * u + N[4] * v + N[7] * w, n2 = N[2] * u + N[5] * v + N[8] * w, l = Math.sqrt(n0 * n0 + n1 * n1 + n2 * n2) || 1, q = h ? (o ? .9 : .82) + h * (Y - a) : 1; // plus clair vers le haut
        g.pos.push(A[0] * x + A[3] * y + A[6] * z + O[0], Y, A[2] * x + A[5] * y + A[8] * z + O[2]); g.nor.push(n0 / l, n1 / l, n2 / l); g.uv.push(0, 0); g.col.push(T[0] * q, T[1] * q, T[2] * q);
      }
      for (const i of f.idx) g.idx.push(k + i);
    },
    /** Barre ronde de a à b. */
    barre(c, a, b, r = .03, o = '', n = 5) { const d = moins(b, a), L = Math.hypot(...d); X.pose(c, tube(.5, .5, n), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [PI / 2 - Math.asin(d[1] / L), Math.atan2(d[0], d[2]), 0], [r * 2, L, r * 2], o); },
    /** Ramène un point du repère courant dans le monde. */
    lieu(p) { let v = p; for (const t of [...pile].reverse()) { v = tour3(t.m, [v[0] * t.s[0], v[1] * t.s[1], v[2] * t.s[2]]); v = [v[0] + t.p[0], v[1] + t.p[1], v[2] + t.p[2]]; } return v; },
    finir() { return [...new Set(sacs.values())].filter(g => g.idx.length).map((g, i) => { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; g.pos.forEach((v, j) => { a[j % 3] = Math.min(a[j % 3], v); b[j % 3] = Math.max(b[j % 3], v); }); return { key: `${nom}:${i}`, src: g, mat: g.mat, o: a.map((v, j) => (v + b[j]) / 2), r: Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2 }; }); },
  };
  return X;
}
/** Surface en quadrillage : P[j][i] = [x,y,z] (tour fermé en i), couleur(p, j) → [r,g,b] ; normales tournées à l'opposé de `c`. */
function maille(g, P, c, couleur) {
  const k0 = g.pos.length / 3, N = P[0].length;
  P.forEach((L, j) => L.forEach((p, i) => { const a = P[Math.max(0, j - 1)][i], b = P[Math.min(P.length - 1, j + 1)][i], e = L[(i + 1) % (N - 1)], f = L[(i + N - 2) % (N - 1)]; let n = croix(moins(b, a), moins(e, f)); if (Math.hypot(...n) < 1e-7) n = moins(p, c); n = nrm(n); if (n[0] * (p[0] - c[0]) + n[1] * (p[1] - c[1]) + n[2] * (p[2] - c[2]) < 0) n = n.map(v => -v); pt(g, p, n, 0, 0, couleur(p, j, i)); if (i && j) { const q = k0 + j * N + i; g.idx.push(q - N - 1, q - N, q, q - N - 1, q, q - 1); } }));
}

/* ================================================================ sol, chemin, places */
const sol = (x, z) => surface(x, z), astreDe = (x, z) => { let m = 1e9, o = 'base'; for (const k in ASTRES) { const a = ASTRES[k], d = Math.hypot(x - a.x, z - a.z) - a.R; if (d < m) { m = d; o = k; } } return m < 0 ? o : Math.hypot(x - ANNEAU.x, z - ANNEAU.z) < ANNEAU.r1 && surface(x, z) != null ? 'anneau' : null; };
const segs = nodes.flatMap(n => n.next.map(q => [n.p, nodes[q].p, n.id, q]));
const auChemin = (x, z) => { let m = 99; for (const [a, b] of segs) { const dx = b[0] - a[0], dz = b[2] - a[2], t = cl(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz)); m = Math.min(m, Math.hypot(a[0] + dx * t - x, a[2] + dz * t - z)); } return m; };
const pas = (a, b, u) => { const p = nodes[a].p, q = nodes[b].p, x = lerp(p[0], q[0], u), z = lerp(p[2], q[2], u), h = u > 0 && u < 1 ? sol(x, z) : null, y = lerp(p[1], q[1], u); return [x, h != null && h > y - .6 ? Math.max(y, h + .1) : y, z]; };
const pris = [], prend = (x, z, r, h, y = sol(x, z) ?? 0, nom = '') => { const o = { x, z, r, h, y, nom }; pris.push(o); return o; }; // ce qui prend de la place
let rayons = null;
/** Le décor o cache-t-il un personnage pour la caméra conseillée ? */
function cache(o) {
  rayons ||= segs.flatMap(([a, , i, j]) => [0, .5].map(u => { const p = pas(i, j, u), c = view(i).pos, dx = c[0] - a[0], dz = c[2] - a[2]; return { p, dx, dy: c[1] - a[1], dz, L: dx * dx + dz * dz, n: i + (u ? '-' + j : '') }; }));
  const R = o.r * (o.h > 1.5 ? 1 : .85) + (o.h > 1.5 ? .45 : .3);
  for (const { p, dx, dy, dz, L, n } of rayons) { const a = o.x - p[0], b = o.z - p[2]; if (Math.abs(a) > R + 3) continue; const t = cl((a * dx + b * dz) / L), y = p[1] + .35 + dy * t; if (t > .01 && t < 1 && y < o.y + o.h && y + 1.3 > o.y && Math.hypot(dx * t - a, dz * t - b) < R) return n; }
  return null;
}
const ACCUEIL = { [spots.shop[0]]: [-1.8, -1.15], [spots.shop[1]]: [1.1, -1.75], [spots.shop[2]]: [.1, -1.85], [spots.voleur[0]]: [1.85, -.45], [spots.voleur[1]]: [0, -1.85], [spots.banque[0]]: [-1.85, -.1], [spots.banque[1]]: [.35, -1.8] };
const cotes = new Map();
/** Place libre au bord d'une case ; au-dessus du vide, `quai` = un petit ponton flottant y est construit. */
function cote(id) {
  let o = cotes.get(id); if (o) return o; const [x, y, z] = nodes[id].p; let best = -99;
  const fait = (X, Z) => { const h = sol(X, Z), q = h == null || h < y - .75; return { p: [X, q ? y - .1 : h + .02, Z], ry: Math.atan2(x - X, z - Z) * .5, quai: q }; };
  if (ACCUEIL[id]) o = fait(x + ACCUEIL[id][0], z + ACCUEIL[id][1]);
  else for (let k = 0; k < 24; k++) { const a = k / 24 * TAU, r = id ? 2.05 : 2.4, X = x + cos(a) * r, Z = z + sin(a) * r, f = fait(X, Z), n = Math.min(auChemin(X, Z), 1.6) * 2 - (f.quai ? .9 : Math.abs(f.p[1] - y + .1) * 3) - (sin(a) > .3 ? 1.2 * sin(a) : 0) - Math.abs(cos(a)) * .2 - (pris.some(q => q.h > .15 && Math.hypot(q.x - X, q.z - Z) < q.r + .45) ? 6 : 0); if (n > best) { best = n; o = f; } }
  cotes.set(id, o); return o;
}
const CLES = [...spots.etoiles, ...SERVICES];
const gene = o => auChemin(o.x, o.z) < o.r + .8 || nodes.some(n => Math.hypot(n.p[0] - o.x, n.p[2] - o.z) < o.r + rayon(n.id) + .4) || CLES.some(i => { const c = cote(i).p; return Math.hypot(c[0] - o.x, c[2] - o.z) < o.r + .62; });
const bloque = (x, z, r) => gene({ x, z, r }) || pris.some(q => Math.hypot(q.x - x, q.z - z) < q.r + r);

/* ================================================================ modèles qui bougent */
const PAL = { metal: '#e9e6f8', metal2: '#bdb7dc', sombre: '#4a4378', nuit: '#2a2356', or: '#ffc83d', rouge: '#ff5a62', cyan: '#5fe6ff', rose: '#ff7ad0', lime: '#b6ff5c', violet: '#a77bff', blanc: '#fffaf4', orange: '#ff9a3d' };
const modeles = new Map(), modele = (nom, f) => { let m = modeles.get(nom); if (!m) { const X = chantier('espace/' + nom, 0, true); f(X); modeles.set(nom, m = X.finir()); } return m; };
const oeil = (X, p, s, d = .1) => { X.pose('#ffffff', boule(9), p, 0, s); X.pose('#1d1438', boule(7), [p[0] + d * .25 * s, p[1], p[2] + s * .36], 0, s * .5); X.pose('#ffffff', boule(5), [p[0] + s * .12, p[1] + s * .13, p[2] + s * .56], 0, s * .16, 'n'); };
const voiture = (c, c2) => X => { // voiture volante des années 50
  X.pose(c, boite(.78, .3, 1.7, .14), [0, .3, 0]); X.pose(c, boite(.66, .16, .7, .07), [0, .46, .5]); X.pose(PAL.blanc, boite(.8, .07, 1.5, .03), [0, .27, 0]); X.pose(c2, boite(.6, .2, .5, .06), [0, .46, -.2]);
  for (const k of [-1, 1]) { X.pose(c, plaque([[-.35, 0], [.2, 0], [-.42, .34]], .07), [.35 * k, .4, -.55], -PI / 2); X.pose(PAL.rouge, boule(6), [.35 * k, .5, -.95], 0, [.11, .11, .16], 'n'); X.pose('#fff3b8', boule(7), [.25 * k, .38, .84], 0, [.17, .17, .1], 'n'); X.pose(PAL.cyan, tube(.16, .1, 8), [.28 * k, .1, k * 0 - .4], 0, [1, .1, 1], 'n'); X.pose(PAL.cyan, tube(.16, .1, 8), [.28 * k, .1, .45], 0, [1, .1, 1], 'n'); }
  X.pose(PAL.metal, boite(.62, .08, .1, .03), [0, .24, .86]); X.pose('#9fe9ff', boite(.56, .22, .05, .02), [0, .62, .16], [-.5, 0, 0], 1, 'n'); X.pose('#8fe06a', boule(8), [0, .68, -.14], 0, [.3, .34, .3]); oeil(X, [0, .74, 0], .16);
};
const zin = { // les Zinzins, habitants de la station (corps clairs, teintés à la pose)
  zin0: X => { X.pose('#8be35a', boule(12), [0, .38, 0], 0, [.58, .72, .52]); X.pose('#c9ff9a', boule(9), [0, .28, .1], 0, [.38, .44, .38]); oeil(X, [0, .56, .17], .3); X.pose('#8be35a', tube(.025, .03, 5), [0, .82, 0], [0, 0, -.15], [1, .26, 1]); X.pose('#ffe14d', boule(7), [.03, .97, 0], 0, .13, 'n'); X.pose('#3d6b2a', boule(6), [0, .3, .26], 0, [.16, .07, .05]); for (const k of [-1, 1]) X.pose('#6cc044', boule(7), [.15 * k, .06, .07], 0, [.2, .12, .26]); },
  zin1: X => { X.pose('#ff9ad5', boule(12), [0, .34, 0], 0, [.66, .64, .56]); X.pose('#ffd3ee', boule(9), [0, .26, .1], 0, [.44, .4, .42]); for (const k of [-1, 1]) { oeil(X, [.14 * k, .48, .19], .2); X.pose('#ff9ad5', tube(.02, .03, 5), [.17 * k, .74, 0], [0, 0, -.35 * k], [1, .26, 1]); X.pose('#7df3ff', boule(7), [.22 * k, .87, 0], 0, .12, 'n'); X.pose('#e070b4', boule(7), [.17 * k, .05, .08], 0, [.2, .11, .26]); X.pose('#ff6fae', boule(5), [.25 * k, .36, .2], 0, [.1, .06, .05]); } X.pose('#8f2f66', boule(6), [0, .31, .28], 0, [.12, .09, .05]); },
  zin2: X => { X.pose('#6fb7ff', potier([[0, 1.05], [.17, .98], [.24, .78], [.23, .4], [.29, .08], [0, 0]], 12), V0); X.pose('#c3e4ff', boule(8), [0, .36, .1], 0, [.32, .5, .32]); oeil(X, [0, .9, .17], .19); for (const k of [-1, 1]) oeil(X, [.14 * k, .72, .17], .17); X.pose('#254a86', boule(6), [0, .54, .22], 0, [.16, .06, .05]); X.pose(PAL.orange, tube(.02, .19, 9), [0, 1.17, 0], [0, 0, .1], [1, .26, 1]); X.pose('#ffe14d', boule(6), [-.02, 1.32, 0], 0, .1, 'n'); },
  zin3: X => { X.pose('#ffb04d', boule(12), [0, .32, 0], 0, [.76, .6, .6]); X.pose('#ffe2a8', boule(9), [0, .24, .12], 0, [.5, .36, .44]); for (const k of [-1, 1]) { oeil(X, [.15 * k, .44, .22], .18); X.pose('#fff3dc', cone(6), [.24 * k, .64, 0], [0, 0, -.5 * k], [.12, .24, .12]); X.pose('#e08a2c', boule(7), [.2 * k, .05, .08], 0, [.22, .11, .28]); } X.pose('#7a3a1a', boite(.26, .07, .06, .02), [0, .26, .3]); for (const k of [-.06, .06]) X.pose('#ffffff', cone(4), [k, .25, .33], [PI, 0, 0], [.06, .08, .04]); },
};
const TEINTE = ['#8be35a', '#ff9ad5', '#6fb7ff', '#ffb04d'];
[[.27, .42], [.3, .4], [.2, .55], [.36, .36]].forEach(([e, h], k) => { const f = zin['zin' + k]; zin['zin' + k] = X => { f(X); X.barre(TEINTE[k], [-e, h, .04], [-e - .2, h - .15, .08], .04); X.pose(TEINTE[k], boule(6), [-e - .22, h - .17, .09], 0, .13); }; });
const chose = {
  ...zin,
  bras: X => { X.pose('#ffffff', tube(.035, .045, 6), [0, .13, 0], 0, [1, .28, 1]); X.pose('#ffffff', boule(7), [0, .29, 0], 0, .13); },
  vache: X => { X.pose('#ffffff', boite(.5, .46, .86, .16), [0, .56, 0]); for (const [x, y, z, a, b] of [[.22, .66, .1, .1, .26], [-.23, .56, -.18, .1, .3], [.1, .78, -.22, .26, .08], [-.08, .78, .2, .22, .06]]) X.pose('#3a2d55', boule(7), [x, y, z], 0, [a, b === .26 || b === .3 ? .28 : .1, .3]); X.pose('#ffffff', boule(9), [0, .84, .5], 0, [.36, .34, .38]); X.pose('#ffb3cc', boule(8), [0, .76, .66], 0, [.3, .2, .2]); for (const k of [-1, 1]) { X.pose('#a3486e', boule(4), [.06 * k, .78, .755], 0, .045); X.pose('#1d1438', boule(6), [.11 * k, .9, .645], 0, [.07, .09, .05]); X.pose('#ffffff', boule(6), [.24 * k, .88, .46], [0, 0, -.4 * k], [.18, .09, .1]); X.pose('#f1d9a6', cone(5), [.1 * k, 1.03, .46], [0, 0, -.3 * k], [.07, .15, .07]); for (const z of [-.28, .28]) { X.pose('#ffffff', tube(.06, .06, 6), [.16 * k, .24, z], 0, [1, .36, 1]); X.pose('#3a2d55', tube(.07, .07, 6), [.16 * k, .05, z], 0, [1, .1, 1]); } } X.pose('#ffb3cc', boule(7), [0, .33, -.16], 0, [.22, .14, .22]); X.pose('#ffffff', tube(.018, .018, 4), [0, .5, -.48], [.35, 0, 0], [1, .4, 1]); X.pose('#3a2d55', boule(5), [0, .3, -.55], 0, .1); X.pose(PAL.or, boule(6), [0, .62, .56], 0, .13); },
  soucoupe: X => { X.pose('#d9d4f2', potier([[0, .22], [.55, .2], [1.15, .04], [1.2, -.03], [.9, -.16], [.4, -.26], [0, -.28]], 26), V0); X.pose('#ff7ad0', potier([[1.12, .07], [1.24, .01], [1.12, -.06]], 26), V0); X.pose('#9d95cc', potier([[.6, .23], [.62, .17], [.5, .16]], 20), V0); for (let i = 0; i < 10; i++) X.pose(i % 2 ? '#ffe14d' : '#7df3ff', boule(6), [cos(i / 10 * TAU) * .95, -.1, sin(i / 10 * TAU) * .95], 0, .15, 'n'); X.pose('#a8f7ff', tube(.42, .3, 14), [0, -.29, 0], 0, [1, .07, 1], 'n'); X.pose('#8be35a', boule(10), [0, .42, 0], 0, [.4, .46, .38]); for (const k of [-1, 1]) oeil(X, [.09 * k, .5, .14], .15); X.pose('#8be35a', tube(.015, .02, 4), [0, .72, 0], 0, [1, .2, 1]); X.pose('#ffe14d', boule(5), [0, .83, 0], 0, .08, 'n'); },
  mini: X => { X.pose('#ffffff', potier([[0, .12], [.3, .11], [.62, .02], [.64, -.03], [.4, -.14], [0, -.16]], 16), V0); for (let i = 0; i < 6; i++) X.pose('#fff0a0', boule(5), [cos(i / 6 * TAU) * .53, -.05, sin(i / 6 * TAU) * .53], 0, .09, 'n'); },
  fusee: X => { // la fusée du pas de tir
    X.pose(PAL.blanc, potier([[0, 4.6], [.16, 4.4], [.5, 3.7], [.78, 2.8], [.84, 1.9], [.74, .9], [.56, .45], [0, .45]], 22), V0); X.pose(PAL.rouge, potier([[0, 4.64], [.18, 4.42], [.53, 3.7], [.54, 3.64], [0, 3.66]], 22), V0); X.pose(PAL.rouge, potier([[.8, 1.5], [.83, 1.44], [.8, 1.24], [.76, 1.18]], 22), V0); X.pose(PAL.or, potier([[.55, 3.66], [.6, 3.6], [.57, 3.52]], 22), V0);
    for (const [y, r] of [[2.75, .3], [2, .22]]) { X.pose(PAL.or, tore(.34, .06, 18, 6), [0, y, y > 2.5 ? .8 : .83], [PI / 2, 0, 0], r / .3); X.pose('#8ff0ff', boule(10), [0, y, y > 2.5 ? .76 : .8], 0, [r * 2, r * 2, .14], 'n'); }
    for (let i = 0; i < 3; i++) { X.push(V0, i / 3 * TAU + .5); X.pose(PAL.rouge, plaque([[.6, 1.5], [1.35, .55], [1.42, -.05], [1.2, .12], [.55, .62]], .13), V0); X.pose(PAL.or, boule(7), [1.4, -.02, 0], 0, [.2, .14, .24]); X.pop(); }
    X.pose(PAL.sombre, potier([[.3, .5], [.48, .06], [.4, .06], [.2, .4]], 16), V0); X.pose('#ffe14d', etoile(.24, .11, .05), [0, 1.34, .82], 0);
  },
  astro: X => { X.pose('#ffffff', boule(12), [0, .74, 0], 0, .62); X.pose('#ffc23d', boule(10), [0, .74, .1], 0, [.48, .4, .5]); X.pose('#fff6cf', boule(6), [-.1, .82, .31], 0, [.13, .08, .06], 'n'); X.pose('#ffffff', boite(.5, .52, .36, .14), [0, .28, 0]); X.pose('#c9c3e8', boite(.44, .5, .22, .06), [0, .34, -.26]); X.pose(PAL.rouge, boite(.2, .12, .05, .02), [.08, .36, .19]); X.pose(PAL.cyan, boule(5), [-.12, .36, .19], 0, .08, 'n'); for (const k of [-1, 1]) { X.pose('#ffffff', boule(8), [.36 * k, .44, .05], [0, 0, k * .9], [.18, .42, .18]); X.pose(PAL.orange, boule(7), [.52 * k, .56, .08], 0, .19); X.pose('#ffffff', boule(8), [.14 * k, -.08, .04], [.3 * k, 0, 0], [.2, .44, .2]); X.pose(PAL.orange, boule(7), [.14 * k, -.29, .1 - k * .05], 0, [.22, .16, .3]); } },
  robot: X => { X.pose('#d9d4f2', boite(.52, .5, .42, .1), [0, .48, 0]); X.pose(PAL.nuit, tube(.24, .24, 12), [0, .14, 0], [0, 0, PI / 2], [1, .3, 1]); X.pose(PAL.metal2, tube(.12, .12, 10), [0, .14, 0], [0, 0, PI / 2], [1, .34, 1]); X.pose('#ffffff', boite(.58, .42, .44, .12), [0, .98, 0]); X.pose(PAL.nuit, boite(.46, .28, .05, .05), [0, .98, .21]); for (const k of [-1, 1]) X.pose(PAL.cyan, boite(.08, .13, .04, .02), [.1 * k, 1, .235], 0, 1, 'n'); X.pose(PAL.orange, tube(.02, .02, 4), [0, 1.28, 0], 0, [1, .2, 1]); X.pose(PAL.rouge, boule(6), [0, 1.4, 0], 0, .11, 'n'); X.pose(PAL.or, boite(.2, .08, .04, .01), [0, .52, .21]); for (const k of [-1, 1]) X.barre(PAL.metal2, [.27 * k, .6, 0], [.12 * k + .04, .55 - k * .06, .36], .04); },
  balai: X => { X.pose('#ffb04d', tube(.028, .028, 6), [0, .1, 0], 0, [1, 1.3, 1]); X.pose(PAL.rouge, boite(.46, .09, .12, .03), [0, -.55, 0]); X.pose('#ffe08a', boite(.44, .2, .1, .03), [0, -.68, 0]); },
  meduse: X => { X.pose('#ffffff', potier([[0, .5], [.26, .46], [.5, .24], [.56, 0], [.44, .02], [.3, .1], [0, .16]], 16), V0); for (let i = 0; i < 8; i++) X.pose('#fff6c0', boule(5), [cos(i / 8 * TAU) * .52, .03, sin(i / 8 * TAU) * .52], 0, .1, 'n'); for (const k of [-1, 1]) { X.pose('#2a1a50', boule(5), [.12 * k, .22, .43], 0, .08); } },
  tentac: X => { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; for (let k = 0; k < 6; k++) X.pose('#ffffff', boule(5), [cos(a) * (.3 - k * .012) + .05 * sin(k * 1.3 + i), -k * .17, sin(a) * (.3 - k * .012)], 0, [.09 - k * .009, .2, .09 - k * .009]); } },
  manege: X => { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, c = ['#ff7ad0', '#7df3ff', '#b6ff5c', '#ffd84d', '#c39bff', '#ff9a5a'][i]; X.push([cos(a) * 1.55, 1 + .22 * (i % 2), sin(a) * 1.55], -a + PI / 2); X.pose(PAL.or, tube(.025, .025, 5), [0, .62, 0], 0, [1, 1.25, 1]); X.pose(c, potier([[0, .1], [.28, .1], [.5, .01], [.5, -.05], [.3, -.14], [0, -.15]], 16), V0); X.pose('#fff7d0', potier([[.49, .03], [.54, -.02], [.49, -.06]], 16), V0, 0, 1, 'n'); X.pose(TEINTE[i % 4], boule(8), [.12, .24, 0], 0, [.26, .34, .26]); oeil(X, [.12, .32, .08], .14); X.pop(); } },
  milk: X => { X.pose('#ffc1e2', potier([[.62, 1.7], [.42, .3], [.3, .2], [.12, .14], [.12, .05], [.42, 0]], 18), V0); X.pose('#fff3fb', potier([[.64, 1.74], [.68, 1.68], [.62, 1.62]], 18), V0); for (const [x, y, z, s] of [[0, 1.8, 0, .95], [.18, 2.05, .05, .6], [-.16, 2.02, 0, .55], [0, 2.26, 0, .4]]) X.pose('#fffaf4', boule(9), [x, y, z], 0, [s, s * .62, s]); X.pose('#ff3f5a', boule(9), [.02, 2.5, .04], 0, .28); X.pose('#4fc26a', tube(.015, .015, 4), [.06, 2.7, .04], [0, 0, -.4], [1, .24, 1]); for (let i = 0; i < 6; i++) X.pose(i % 2 ? '#ffffff' : PAL.rouge, tube(.055, .055, 8), [-.34 - i * .055, 1.9 + i * .17, -.05], [0, 0, .31], [1, .18, 1]); for (const [x, y, z, c] of [[.35, 1.97, .3, PAL.lime], [-.1, 2.12, .32, PAL.cyan], [.3, 2.15, .16, '#ffd84d'], [-.36, 1.94, .24, PAL.orange]]) X.pose(c, tube(.02, .02, 4), [x, y, z], [1, y * 5, 0], [1, .12, 1], 'n'); },
  burger: X => { X.pose('#e8a04a', potier([[0, .42], [.35, .37], [.58, .16], [.56, .04], [0, .02]], 18), [0, .12, 0]); for (let i = 0; i < 9; i++) X.pose('#fff0cc', boule(4), [cos(i * 2.4) * .06 * i ** .8, .5 - i * .012, sin(i * 2.4) * .06 * i ** .8], 0, [.07, .03, .05]); X.pose('#6fd64a', potier([[.62, .06], [.7, 0], [.6, -.05]], 11, true), [0, .08, 0]); X.pose('#ffd23d', boite(.95, .05, .95, .02), [0, .02, 0], .7); X.pose('#8a4a2c', tube(.58, .58, 16), [0, -.08, 0], 0, [1, .16, 1]); X.pose('#e8a04a', potier([[.56, -.16], [.58, -.3], [.4, -.36], [0, -.37]], 18), V0); },
  satellite: X => { X.pose(PAL.or, boite(.5, .5, .8, .08), V0); for (const k of [-1, 1]) { X.pose(PAL.metal2, tube(.03, .03, 5), [.45 * k, 0, 0], [0, 0, PI / 2], [1, .5, 1]); for (let i = 0; i < 3; i++) { X.pose('#4a7dff', boite(.42, .62, .04, .015), [(.9 + i * .46) * k, 0, 0]); X.pose('#9fc4ff', boite(.4, .03, .05, .01), [(.9 + i * .46) * k, 0, 0]); } } X.pose('#ffffff', potier([[.4, .16], [.24, .03], [0, 0]], 14), [0, .1, .46], [PI / 2, 0, 0]); X.pose(PAL.rouge, boule(5), [0, .1, .66], 0, .1, 'n'); },
  parabole: X => { X.pose('#ffffff', potier([[1, .42], [.7, .18], [.35, .05], [0, 0]], 22), V0, [.9, 0, 0]); X.pose(PAL.rose, potier([[.98, .44], [1.05, .43], [1, .38]], 22), V0, [.9, 0, 0]); X.barre(PAL.metal2, V0, [0, .5, .63], .035); X.pose('#ff5a62', boule(7), [0, .52, .66], 0, .18, 'n'); },
  rover: X => { X.pose('#ffffff', boite(.7, .22, 1, .08), [0, .36, 0]); X.pose(PAL.or, boite(.6, .12, .5, .05), [0, .5, -.16]); X.pose('#4a7dff', boite(.62, .04, .42, .01), [0, .64, -.2], [-.2, 0, 0]); X.barre(PAL.metal2, [0, .45, .32], [0, .92, .36], .03); X.pose('#ffffff', boite(.36, .2, .2, .06), [0, .98, .38]); for (const k of [-1, 1]) { X.pose('#1d1438', tube(.07, .07, 8), [.09 * k, .98, .49], [PI / 2, 0, 0], [1, .06, 1]); X.pose(PAL.cyan, boule(5), [.09 * k, .98, .52], 0, .07, 'n'); for (const z of [-.36, 0, .36]) X.pose(PAL.sombre, tube(.17, .17, 10), [.4 * k, .17, z], [0, 0, PI / 2], [1, .14, 1]); } },
  gobe: X => { // tête de plante carnivore (mâchoire du bas)
    X.pose('#ff5f9e', potier([[.52, .08], [.5, -.12], [.3, -.34], [0, -.42]], 14), V0); X.pose('#a81f5c', tube(.48, .48, 14), [0, .03, 0], 0, [1, .05, 1]); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; X.pose('#ffffff', cone(5), [cos(a) * .47, .16, sin(a) * .47], 0, [.12, .22, .12]); } for (const [x, y, z] of [[.3, -.18, .3], [-.32, -.16, .26], [0, -.3, .26]]) X.pose('#ffd84d', boule(6), [x, y, z], 0, .14); },
  tige: X => { for (let k = 0; k < 4; k++) X.pose(k % 2 ? '#7fe04f' : '#4fc26a', boule(7), [.06 * sin(k * 2), .12 + k * .2, 0], 0, [.2, .3, .2]); for (const a of [.4, 3.4]) X.pose('#7fe04f', feuille(.6, .14, .3), [0, .1, 0], a); },
  gobe2: X => { X.pose('#ff5f9e', potier([[0, .42], [.3, .34], [.5, .12], [.52, -.08]], 14), V0); for (let i = 0; i < 9; i++) { const a = (i + .5) / 9 * TAU; X.pose('#ffffff', cone(5), [cos(a) * .47, -.14, sin(a) * .47], [PI, 0, 0], [.12, .22, .12]); } for (const k of [-1, 1]) oeil(X, [.2 * k, .34, .24], .22); },
  soleil: X => { // le soleil grognon, celui qui souffle
    X.pose('#ffc93d', boule(18), V0, 0, 1.7, 'n'); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; X.pose(i % 2 ? '#ff9a2e' : '#ffd95a', cone(5), [cos(a) * 1.06, sin(a) * 1.06, -.05], [0, 0, a - PI / 2], [.36, i % 2 ? .42 : .6, .2], 'n'); } for (const k of [-1, 1]) { X.pose('#ffffff', boule(9), [.3 * k, .2, .7], 0, [.32, .38, .2]); X.pose('#4a1f2a', boule(7), [.27 * k, .15, .79], 0, [.15, .19, .1]); X.pose('#b85a14', boite(.4, .1, .1, .04), [.3 * k, .42, .74], [0, 0, .35 * k]); X.pose('#ff8a5a', boule(8), [.55 * k, -.16, .58], 0, [.42, .38, .3], 'n'); } X.pose('#a8401a', tore(.12, .06, 12, 6), [0, -.24, .82], [PI / 2, 0, 0]); X.pose('#5a1a14', boule(7), [0, -.24, .8], 0, [.2, .2, .08]); },
  canon: X => { X.pose('#6d4fd0', potier([[0, 1.55], [.44, 1.55], [.5, 1.42], [.42, 1.3], [.4, .5], [.5, 0], [.36, -.32], [0, -.42]], 18), V0); X.pose('#1d1438', tube(.33, .33, 16), [0, 1.53, 0], 0, [1, .07, 1]); for (const y of [1.44, .72, .08]) X.pose(PAL.or, potier([[.44, .07], [.54, 0], [.44, -.07]], 18), [0, y, 0]); X.pose(PAL.or, boule(8), [0, -.5, 0], 0, .24); for (const [a, y] of [[1.2, 1.02], [1.57, .4], [2.1, 1.1], [.9, .45]]) X.pose('#ffe14d', etoile(.13, .06, .05), [cos(a) * .42, y, sin(a) * .42], PI / 2 - a, 1, 'n'); },
  fanions0: X => { for (let i = 0; i < 9; i += 2) X.pose(['#ff5f8f', '#7df3ff'][i / 2 % 2], plaque([[-.17, .02], [.17, .02], [0, -.36]], .04), [-1.6 + i * .4, -.06 * sin(i / 8 * PI), 0], 0, .75); },
  fanions1: X => { for (let i = 1; i < 9; i += 2) X.pose(['#ffe14d', '#b6ff5c'][(i - 1) / 2 % 2], plaque([[-.17, .02], [.17, .02], [0, -.36]], .04), [-1.6 + i * .4, -.06 * sin(i / 8 * PI), 0], 0, .75); },
  affut: X => { for (const k of [-1, 1]) { X.pose(PAL.orange, tore(.42, .08, 18, 6), [.55 * k, .42, 0], [0, 0, PI / 2]); for (let i = 0; i < 4; i++) X.pose(PAL.or, boite(.05, .8, .08, .02), [.55 * k, .42, 0], [i * PI / 4, 0, 0]); X.pose(PAL.blanc, boule(6), [.58 * k, .42, 0], 0, .2); } X.pose(PAL.sombre, boite(1, .16, .3, .05), [0, .42, 0]); },
  sommeil: X => { X.pose('#b9b2de', roche(2), V0, 0, [3.1, 2.7, 2.8]); X.pose('#cfc9ee', roche(4), [-.5, .8, .1], 1, [1.8, 1.2, 1.6]); for (const k of [-1, 1]) { X.pose('#5a4f92', boite(.42, .07, .1, .03), [.42 * k, .2, 1.32], [0, 0, .12 * k]); X.pose('#ff9ac0', boule(7), [.78 * k, -.1, 1.14], 0, [.34, .2, .16]); } X.pose('#5a4f92', boule(7), [0, -.22, 1.36], 0, [.24, .2, .12]); X.pose('#7a5cff', potier([[0, 1.1], [.18, .8], [.75, .06], [.8, 0]], 14), [.3, 1.25, 0], [0, 0, -.35]); X.pose('#ffffff', tore(.78, .12, 16, 6), [.32, 1.27, 0], [0, 0, -.35]); X.pose('#ffe14d', boule(7), [.72, 2.28, 0], 0, .3, 'n'); },
  chaussette: X => { X.pose('#ff7ad0', tube(.17, .17, 9), [0, .25, 0], 0, [1, .5, 1]); X.pose('#ff7ad0', boule(8), [0, 0, .1], 0, [.34, .3, .56]); X.pose('#ffffff', tube(.19, .19, 9), [0, .5, 0], 0, [1, .14, 1]); X.pose(PAL.cyan, tube(.178, .178, 9), [0, .3, 0], 0, [1, .1, 1]); X.pose(PAL.cyan, boule(7), [0, -.01, .3], 0, [.28, .26, .24]); },
  pain: X => { X.pose(PAL.metal, boite(.7, .5, .42, .12), V0); for (const k of [-.1, .1]) X.pose('#e8a04a', boite(.42, .4, .1, .05), [0, .3, k]); X.pose(PAL.rouge, boite(.06, .14, .12, .02), [.37, .05, 0]); },
  tele: X => { X.pose(PAL.orange, boite(.8, .62, .5, .1), V0); X.pose('#8ff0ff', boite(.5, .42, .05, .05), [-.08, 0, .24], 0, 1, 'n'); for (const k of [-1, 1]) X.barre(PAL.metal2, [0, .3, 0], [.24 * k, .66, 0], .018); },
  navette: X => { X.pose(PAL.blanc, potier([[0, .9], [.22, .7], [.3, .2], [.3, -.7], [0, -.75]], 14), V0, [PI / 2, 0, 0]); X.pose(PAL.cyan, boule(8), [0, .2, .5], 0, [.3, .2, .4], 'n'); for (const k of [-1, 1]) X.pose(PAL.violet, plaque([[0, 0], [.8, -.5], [.8, -.7], [0, -.62]], .07), [.2 * k, 0, 0], [PI / 2, 0, 0], [k, 1, 1]); X.pose(PAL.violet, plaque([[0, 0], [-.4, .5], [-.55, .5], [-.5, 0]], .07), [0, .22, -.2], -PI / 2); },
  torestation: X => { X.pose('#e9e6f8', tore(5, .62, 48, 10), V0); X.pose('#8d84c4', tore(5, .64, 48, 4), [0, .06, 0], 0, [1.005, .4, 1.005]); X.pose('#e9e6f8', potier([[0, 1.7], [.5, 1.5], [.9, .6], [.9, -.6], [.5, -1.5], [0, -1.7]], 16), V0); for (let i = 0; i < 4; i++) X.pose('#bdb7dc', tube(.22, .22, 8), [cos(i * PI / 2) * 2.7, 0, sin(i * PI / 2) * 2.7], [PI / 2, PI / 2 - i * PI / 2, 0], [1, 4.4, 1]); for (let i = 0; i < 32; i++) { const a = i / 32 * TAU; X.pose(i % 4 ? '#ffe9a0' : PAL.rose, boite(.4, .24, .1, .03), [cos(a) * 5.6, .1, sin(a) * 5.6], PI / 2 - a, 1, 'n'); } X.pose(PAL.cyan, tore(1, .1, 24, 6), [0, .3, 0], 0, 1, 'n'); X.barre(PAL.metal2, [0, 1.6, 0], [0, 3.4, 0], .06); X.pose(PAL.rouge, boule(7), [0, 3.5, 0], 0, .4, 'n'); },
};
[['#ff6f7d', '#ffe1c4'], ['#5fd3c4', '#fff3dc'], ['#ffd04a', '#fff3dc']].forEach((c, i) => { chose['auto' + i] = voiture(...c); });
for (let k = 0; k < 4; k++) chose['cailloux' + k] = X => { const h = hasard(40 + k * 9); for (let i = 0; i < 9; i++) { const s = .25 + h() ** 2 * 1.1; X.pose(['#b3add2', '#9b94c2', '#c6a9d6', '#a6b4dc'][h() * 4 | 0], roche(h() * 6 | 0), [(h() - .5) * 8, (h() - .5) * 3.4, (h() - .5) * 8], [h() * 6, h() * 6, 0], [s, s * .8, s * .95]); } };

/* ================================================================ planètes */
const FRAC = [0, .09, .18, .27, .36, .44, .52, .6, .67, .74, .8, .86, .91, .95, .98], ROC = k => k.startsWith('roc');
const teinte = L => { const q = L.map(([d, c]) => [d, rgb(c)]); return v => { let k = 1; while (k < q.length - 1 && q[k][0] < v) k++; return mix(q[k - 1][1], q[k][1], cl((v - q[k - 1][0]) / (q[k][0] - q[k - 1][0]))); }; };
const PEAU = {
  base: teinte([[.25, '#8379c0'], [.45, '#a69cdb'], [.55, '#b3aae4'], [.75, '#cdc6f4']]), cristal: teinte([[.25, '#2f9dbd'], [.45, '#4fbecb'], [.55, '#66d2cd'], [.75, '#95ead9']]),
  jungle: teinte([[.25, '#7a48c4'], [.44, '#9560d8'], [.52, '#a877e4'], [.57, '#6fc9a8'], [.75, '#56c48c']]), diner: teinte([[.25, '#d44f8f'], [.45, '#ee78ac'], [.55, '#f592bd'], [.75, '#ffb9d6']]),
  bague: teinte([[0, '#f2bf78'], [.16, '#e8a553'], [.3, '#f5cf95'], [.42, '#e88d43'], [.55, '#f2b76c'], [.68, '#dd7340'], [.8, '#f0aa62'], [1, '#c25a3a']]), roc: teinte([[.25, '#7b73ab'], [.5, '#978ec4'], [.75, '#b3aadb']]),
  dessous: { base: '#6f62b8', cristal: '#2f74b8', jungle: '#5c34ac', diner: '#b03f8c', bague: '#c2553a' },
};
const rangs = (a, k, f) => { const n = ROC(k) ? 22 : 72; return f.map(q => Array.from({ length: n + 1 }, (_, i) => { const r = q * a.R, t = i / n * TAU; return [a.x + cos(t) * r, a.y - a.b * (1 - Math.pow(1 - Math.pow(q, a.e), 1 / a.e)), a.z + sin(t) * r]; })); };
function astre(X, k) {
  const a = ASTRES[k], ye = a.y - a.b, g = X.sac(a.x, a.z), P = rangs(a, k, [...FRAC, 1]), roc = ROC(k), bl = a.R * (roc ? 1.05 : .78), n = P[0].length - 1, m = roc ? 5 : 14, h = hasard(a.R * 100 | 0);
  for (let j = 1; j <= m; j++) { const f = j / m * PI / 2, L = []; for (let i = 0; i <= n; i++) { const t = i % n / n * TAU, q = roc && j < m ? 1 + (alea(i % n, j, a.R * 9 | 0) - .5) * .34 : 1, r = a.R * cos(f) ** (roc ? 1.25 : .92) * q; L.push([a.x + cos(t) * r, ye - bl * sin(f) * (roc ? .8 + .3 * alea(i % n, j, 5) : 1), a.z + sin(t) * r]); } P.push(L); }
  if (roc) { for (let j = 1; j < P.length; j++) for (let i = 0; i < n; i++) for (const q of [[P[j - 1][i], P[j - 1][i + 1], P[j][i]], [P[j - 1][i + 1], P[j][i + 1], P[j][i]]]) { const y = (q[0][1] + q[1][1] + q[2][1]) / 3, c = PEAU.roc(.35 + h() * .28 + (y > ye + .5 ? .14 : -.12)); facette(g, q, [q[0][0] - a.x, y > ye ? 2 : y - ye, q[0][2] - a.z], c); } return; }
  const bas = rgb(PEAU.dessous[k]);
  maille(g, P, [a.x, ye, a.z], p => {
    const d = cl((ye - p[1]) / bl), r = Math.hypot(p[0] - a.x, p[2] - a.z) / a.R;
    const v = k === 'bague' ? cl(d > 0 ? .55 + d * .45 : r * .56) + .035 * sin(Math.atan2(p[2] - a.z, p[0] - a.x) * 3 + p[1] * 2) : nuages(p[0] * .24 + 9, p[1] * .4 + 3, p[2] * .24 + 5);
    let c = PEAU[k](v); if (k !== 'bague' && d > .02) { const b = .5 + .5 * sin(d * 15 + 1.6 * nuages(p[0] * .2, p[1] * .3, p[2] * .2)); c = mix(c, mix(bas, c, .35 * b), sst(0, .3, d)); } return c;
  });
}
const RUBAN = teinte([[0, '#ffe9c4'], [.1, '#ffc0d6'], [.2, '#fff3da'], [.3, '#a9ecf5'], [.42, '#d6f8fa'], [.52, '#ffe3ae'], [.62, '#ffb8d2'], [.72, '#fff0d8'], [.82, '#c6b1ff'], [.93, '#e8deff'], [1, '#fff6e2']]);
const rangsAnneau = () => { const q = ANNEAU, n = 96, o = []; for (let j = 0; j <= 22; j++) o.push(Array.from({ length: n + 1 }, (_, i) => { const r = lerp(q.r0, q.r1, j / 22), t = i / n * TAU; return [q.x + cos(t) * r, q.y, q.z + sin(t) * r]; })); return o; };
function anneau(X) {
  const q = ANNEAU, g = X.sac(q.x, q.z), P = rangsAnneau(), h = hasard(3); maille(g, P, [q.x, -90, q.z], (p, j, i) => RUBAN(j / 22).map(v => v * (.78 + .08 * alea(i % 96, j, 1))));
  X.pose('#ffd9a0', potier([[q.r1, 0], [q.r1 + .13, -.1], [q.r1 + .1, -.3], [q.r1 - .1, -.36], [q.r0, -.36], [q.r0 - .1, -.24], [q.r0 - .06, -.06], [q.r0, 0]], 96), [q.x, q.y, q.z]);
  X.pose(PAL.rose, tore(q.r1 + .12, .06, 96, 5), [q.x, q.y - .02, q.z], 0, 1, 'n'); X.pose(PAL.cyan, tore(q.r0 - .08, .05, 80, 5), [q.x, q.y - .02, q.z], 0, 1, 'n');
  for (let i = 0; i < 46; i++) { const a = h() * TAU, r = q.r1 + .5 + h() * 1.1, s = .1 + h() * .3; X.pose(['#ffd9a0', '#ffc0d6', '#c6b1ff', '#a9ecf5'][i % 4], roche(i % 6), [q.x + cos(a) * r, q.y - .2 + (h() - .5) * .5, q.z + sin(a) * r], a, s); } // éclats en bordure
}

/* ================================================================ chemin */
const mob = { lampes: [], fenetres: [], pieces: [], zins: [], canons: {}, soleils: {}, portes: {}, trous: {}, arbres: [], gobes: [], bulles: [], quais: [], verres: [], enseignes: [], feux: [] };
const VOIE = (i, j) => { const m = Math.min(i, j); return TROU.includes(i) || TROU.includes(j) ? 'neon' : (i >= 4 && i <= 6) || (i >= 26 && i <= 28) || (i >= 58 && i <= 61) ? 'etoile' : 'plaque'; };
/** Accélérateurs : grands arcs de part et d'autre du chemin, ouverts partout où ils passeraient devant un personnage. */
const ACCELERE = [15, 16, 38, 39, 48, 49, 52];
const arcs = (i, j) => {
  const a = nodes[i].p, b = nodes[j].p, ry = Math.atan2(b[0] - a[0], b[2] - a[2]), p = pas(i, j, .5), P = f => [p[0] + cos(ry) * cos(f) * 2.55, p[1] + 1.15 + sin(f) * 2.55, p[2] - sin(ry) * cos(f) * 2.55];
  const libre = f => { const q = P(f); return !nodes.some(n => { const c = view(n.id).pos, d = [c[0] - n.p[0], c[1] - n.p[1] - 1, c[2] - n.p[2]], w = (q[2] - n.p[2]) / d[2]; return w > .02 && w < 1 && Math.abs(n.p[0] + d[0] * w - q[0]) < 1.3 * (1 - w) + .2 && Math.abs(n.p[1] + .8 + d[1] * w - q[1]) < 1.35 * (1 - w) + .2; }); };
  const L = []; let t = null; for (let k = 0; k <= 48; k++) { const f = -PI / 2 + k / 48 * TAU; if (k < 48 && libre(f)) (t ||= []).push(P(f)); else { if (t && t.length > 5) L.push(t); t = null; } } return L;
};
const reacteur = (X, p, s = 1) => { X.pose(PAL.sombre, potier([[.34, 0], [.42, -.2], [.3, -.24]], 12), p, 0, s); X.pose('#7df3ff', potier([[.32, -.2], [.2, -.55], [0, -1]], 12), p, 0, s, 'n'); };
function quai(X, p, r = .95, c = PAL.violet) { X.pose(PAL.metal, potier([[0, 0], [r - .12, 0], [r, -.06], [r, -.2], [r * .6, -.34], [0, -.36]], 24), p); X.pose(c, tore(r + .02, .045, 28, 5), [p[0], p[1] - .1, p[2]], 0, 1, 'n'); reacteur(X, [p[0], p[1] - .34, p[2]], cl(r * .8, .7, 1.4)); }
const HEXA = potier([[0, 0], [.92, 0], [1, -.08], [1, -.2], [.6, -.36], [0, -.38]], 6, true);
function chemin(X, L) {
    for (const [a, b, i, j] of segs) {
    const D = Math.hypot(b[0] - a[0], b[2] - a[2]), ry = Math.atan2(b[0] - a[0], b[2] - a[2]), px = cos(ry), pz = -sin(ry), h = hasard(i * 50 + j), pente = -Math.atan2(b[1] - a[1], D), type = VOIE(i, j), d0 = rayon(i) + .3, d1 = D - rayon(j) - .3, n = Math.max(1, Math.round((d1 - d0) / .4));
    if (type !== 'neon' || sol(...[0, 2].map(k => (a[k] + b[k]) / 2)) != null) for (let k = 0; k < 3; k++) { const p = pas(i, j, lerp(rayon(i) + .2, D - rayon(j) - .2, k / 2) / D), g = sol(p[0], p[2]), y = Math.max(p[1] - .06, (g ?? -9) + .04); for (const u of [-.8, .8]) L.pose('#ffffff', boule(6), [p[0] + px * u, Math.max(y, (sol(p[0] + px * u, p[2] + pz * u) ?? -9) + .04), p[2] + pz * u], 0, .13, 'l' + k); }
    for (let k = 0; k <= n; k++) {
      const s = lerp(d0, d1, k / n), p = pas(i, j, s / D), g = sol(p[0], p[2]), T = g != null && p[1] - g < .55 ? astreDe(p[0], p[2]) : null, y = T ? Math.max(g + .02, p[1] - .12) : p[1] - .08, q = [p[0], y, p[2]], cote2 = (u, v = 0) => [p[0] + px * u, y + v, p[2] + pz * u], pair = k % 2;
      if (T === 'base') { X.pose(pair ? '#ffffff' : '#c3bbea', boite(1.16, .1, .33, .03), q, [pente, ry, 0]); for (const u of [-.6, .6]) X.pose(pair ? PAL.or : PAL.sombre, boite(.12, .12, .33, .02), cote2(u), [pente, ry, 0]); }
      else if (T === 'cristal') for (const u of [-.3, .3]) X.pose(h() < .5 ? '#ffffff' : '#c8f6ff', potier([[0, .05], [.27, .05], [.31, 0], [.31, -.06]], 6, true), cote2(u + (h() - .5) * .08), h(), [1, 1, .72], pair ? 'k' : '');
      else if (T === 'jungle') { X.pose(pair ? '#7fe3a4' : '#a5f27c', potier([[0, .07], [.3, .05], [.5, -.02], [.5, -.06]], 12), cote2((pair - .5) * .3), 0, [1, 1, .6]); X.pose('#f4ffd0', boule(5), cote2((pair - .5) * .3 + .2, .05), 0, [.12, .05, .1]); }
      else if (T === 'diner') for (let u = -1; u < 2; u++) X.pose((k + u + 9) % 2 ? '#ffffff' : '#4a3a86', boite(.42, .08, .4, .02), cote2(u * .42), [pente, ry, 0]);
      else if (T === 'anneau' || T === 'bague') X.pose(pair ? '#fffaf0' : '#ff8fb8', boite(1.15, .09, .27, .04), q, [pente, ry, 0]);
      else if (T) X.pose(pair ? '#ece7ff' : '#d3cbf3', potier([[0, .05], [.42, .05], [.5, 0], [.5, -.08]], 7, true), cote2((h() - .5) * .16), h() * 6, [1.1, 1, .44]);
      else if (type === 'neon') { X.pose(pair ? '#7a5ce0' : '#5d43c4', boite(1.4, .12, .3, .03), q, [pente, ry, 0], 1, 's'); for (const u of [-1, 1]) X.pose(u < 0 ? PAL.rose : PAL.cyan, boite(.09, .15, .36, .03), cote2(u * .73), [pente, ry, 0], 1, 'n'); }
      else if (type === 'etoile') X.pose(pair ? '#fff3b8' : '#ffd24a', etoile(.4, .2, .12), cote2((pair - .5) * .5), [PI / 2, h() * 2, 0], 1, 'c');
      else X.pose(pair ? '#f4f1ff' : '#cfc8f2', boite(1.2, .12, .3, .04), q, [pente, ry, 0]);
    }
    if (ACCELERE.includes(i) && j === i + 1) for (const t of arcs(i, j)) { const c = i % 2 ? PAL.rose : PAL.cyan; for (let k = 1; k < t.length; k++) { X.barre(c, t[k - 1], t[k], .09, 'n'); if (k % 5 === 2) X.pose(PAL.metal, boule(7), t[k], 0, .26); } for (const e of [t[0], t[t.length - 1]]) { X.pose(PAL.metal, boule(9), e, 0, .42); X.pose(PAL.or, boule(7), [e[0], e[1] + .2, e[2]], 0, .2, 'n'); } }
  }
  for (const { id, k: nk } of CASES) { // les cases
    const n = nodes[id], [x, y, z] = n.p, r = rayon(n.id), k = r / .8, g = sol(x, z), vol = g == null || y - g > .55, c = CAS[nk], om = vol && TROU.includes(n.id) ? 's' : '';
    X.pose(nk === 'depart' ? '#ffd23d' : '#ffffff', potier([[.6, 0], [.76, -.005], [.83, -.05], [.83, -.2]], 28), [x, y, z], 0, [k, 1, k], om); X.pose(c, potier([[0, .035], [.56, .035], [.63, .02], [.67, -.02]], 28), [x, y, z], 0, [k, 1, k], om || 'c');
    X.pose(nk === 'depart' ? '#ffe27a' : nk === 'pass' ? '#ffd98a' : mix(c, '#ffffff', .4), tore(.87, .04, 30, 5), [x, y - .1, z], 0, [k, 1, k], 'n');
    if (!vol) { X.pose('#8f86cc', potier([[.83, -.15], [.9, -.3], [.92, -.7]], 22), [x, y, z], 0, [k, 1, k]); continue; }
    const v = n.next.map(q => VOIE(n.id, q))[0], q = [x, y - .14, z], ry = Math.atan2(nodes[n.next[0]].p[0] - x, nodes[n.next[0]].p[2] - z);
    if (v === 'etoile') { X.pose('#ffd24a', etoile(2.1, 1.25, .26), [x, y - .22, z], [PI / 2, n.id * .7, 0], 1, 'c'); X.pose('#ffb52e', etoile(1.35, .8, .3), [x, y - .42, z], [PI / 2, n.id * .7, 0]); X.pose('#fff3b8', potier([[.4, 0], [.25, -.5], [0, -.9]], 10), [x, y - .5, z], 0, 1, 'n'); }
    else if (v === 'neon') { X.pose('#4a34a8', potier([[0, 0], [1.36, 0], [1.46, -.08], [1.36, -.24], [0, -.4]], 8, true), q, ry + PI / 8, 1, 's'); X.pose(n.id % 2 ? PAL.rose : PAL.cyan, tore(1.45, .05, 8, 5), [x, y - .2, z], ry + PI / 8, 1, 'n'); reacteur(X, [x, y - .5, z], .9); }
    else { X.pose('#e3dff8', HEXA, q, ry, 1.6); X.pose('#8f86cc', potier([[1.02, -.06], [1.05, -.12], [1.02, -.18]], 6, true), q, ry, 1.6); reacteur(X, [x, y - .62, z], 1.1); }
  }
}

/* ================================================================ constructions */
const bloc = (x, z, r, hh, nom, y) => prend(x, z, r, hh, y, nom), feu = (X, p, s = .2, c = '#fff0b0') => { X.pose(c, boule(8), p, 0, s, 'n'); mob.lampes.push([...X.lieu(p), s, c]); };
function lampadaire(X, x, z, c = '#ffe9a0') { const y = sol(x, z); X.pose(PAL.metal2, potier([[.045, 1.8], [.05, .4], [.13, .1], [.16, 0]], 8), [x, y, z]); X.pose(PAL.metal2, tore(.2, .035, 14, 5), [x, y + 1.95, z], [PI / 2, 0, 0]); feu(X, [x, y + 1.95, z], .24, c); bloc(x, z, .16, 2.2, 'lampadaire', y); }
const lampe = (X, x, z, c) => { if (sol(x, z) != null && !bloque(x, z, .14) && cache({ x, z, r: .3, y: sol(x, z), h: 2.2 }) == null) lampadaire(X, x, z, c); };
/** Échoppe : comptoir sous une soucoupe retournée. */
function echoppe(X, p, ry, c1, c2) {
  if (sol(p[0], p[2]) == null || p[1] - sol(p[0], p[2]) > .3) quai(X, [p[0], p[1], p[2]], 1.75, c1); X.push(p, ry);
  X.pose(PAL.metal, potier([[0, .1], [1.35, .1], [1.42, 0], [1.42, -.4]], 22), [0, 0, -.1]); X.pose(c1, potier([[1.05, .86], [1.12, .8], [1.05, .1]], 22), V0, 0, [1, 1, .62]); X.pose(PAL.blanc, potier([[0, .95], [1.12, .95], [1.2, .9], [1.12, .84]], 22), V0, 0, [1, 1, .64]); for (let i = 0; i < 7; i++) { const a = .35 + i / 6 * (PI - .7); X.pose(i % 2 ? PAL.or : PAL.blanc, etoile(.12, .055, .04), [cos(a) * 1.13, .48, sin(a) * .71], PI / 2 - a, 1, 'c'); }
  for (const k of [-1, 1]) X.pose(PAL.metal2, tube(.05, .06, 8), [1.02 * k, 1.2, -.35], 0, [1, 2.2, 1]); X.pose(PAL.sombre, boite(1.9, 1.5, .12, .05), [0, 1.2, -.72]); for (const y of [1.05, 1.5]) X.pose(PAL.metal2, boite(1.7, .06, .28, .02), [0, y, -.56]);
  for (let i = 0; i < 8; i++) { const q = [-.66 + i % 4 * .44, i > 3 ? 1.54 : 1.09, -.56], c = ['#ff7ad0', '#7df3ff', '#ffd84d', '#b6ff5c', '#c39bff'][i % 5]; i % 3 ? X.pose(c, potier([[.05, .3], [.05, .22], [.12, .14], [.12, 0]], 8), q, 0, 1, 'k') : X.pose(c, boite(.2, .2, .18, .04), [q[0], q[1] + .1, q[2]]); }
  X.pose('#e3dff8', potier([[0, .52], [.4, .5], [.62, .34], [1.55, .02], [1.6, -.06], [1.2, -.18], [0, -.2]], 28), [0, 2.35, -.1], [.1, 0, 0]); X.pose(c1, potier([[1.52, .06], [1.66, -.02], [1.52, -.1]], 28), [0, 2.35, -.1], [.1, 0, 0]); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; X.pose(i % 2 ? '#ffe14d' : c2, boule(6), [cos(a) * 1.36, 2.42 - sin(a) * .13, sin(a) * 1.36 - .1], 0, .16, 'n'); }
  X.pose(c2, boule(10), [0, 2.86, -.1], 0, [.7, .5, .7], 'k'); X.pose(PAL.or, etoile(.34, .16, .1), [0, 3.2, -.1], 0, 1, 'c'); for (let i = 0; i < 3; i++) X.pose(['#ff9a3d', '#7df3ff', '#ff7ad0'][i], boule(8), [-.6 + i * .24, 1.04, .1 + i % 2 * .1], 0, .2, 'k');
  X.pop(); bloc(p[0], p[2], 1.1, 3, 'échoppe', p[1]);
}
/** Banque : coffre-fort géant. */
function coffre(X, p, ry) {
  X.push(p, ry); X.pose(PAL.metal, potier([[0, .22], [1.2, .22], [1.28, .12], [1.4, .1], [1.45, 0], [1.45, -.4]], 26), V0); X.pose('#6fd0c4', boite(1.9, 1.7, 1.35, .22), [0, 1.08, -.1]); X.pose('#58b5ab', boite(2, .16, 1.45, .06), [0, .34, -.1]); X.pose('#58b5ab', boite(2, .16, 1.45, .06), [0, 1.86, -.1]);
  X.pose(PAL.or, tore(.6, .1, 26, 7), [0, 1.08, .58], [PI / 2, 0, 0]); X.pose('#f1eeff', tube(.56, .56, 26), [0, 1.08, .6], [PI / 2, 0, 0], [1, .1, 1]); for (let i = 0; i < 8; i++) X.pose(PAL.or, boule(6), [cos(i / 8 * TAU) * .44, 1.08 + sin(i / 8 * TAU) * .44, .66], 0, .09); for (let i = 0; i < 3; i++) X.pose(PAL.or, boite(.62, .08, .08, .03), [0, 1.08, .72], [0, 0, i * PI / 3]); X.pose(PAL.or, boule(8), [0, 1.08, .74], 0, .2);
  for (const k of [-1, 1]) { feu(X, [.78 * k, 2.04, .45], .2, '#ffe27a'); X.pose(PAL.or, tube(.16, .16, 12), [1.12 * k, .28, .52], 0, [1, .1, 1]); X.pose(PAL.or, tube(.16, .16, 12), [1.1 * k, .38, .5], 0, [1, .1, 1]); X.pose(PAL.or, tube(.16, .16, 12), [1.13 * k, .48, .53], 0, [1, .1, 1]); }
  X.pop(); mob.pieces.push([p[0], p[1] + 2.5, p[2]]); bloc(p[0], p[2], 1.1, 2.7, 'banque', p[1]);
}
/** Repaire du raton : capsule écrasée, rapiécée, et sacs de butin. */
function capsule(X, p, ry, bx = 1.25, bz = .5) {
  if (sol(p[0], p[2]) == null || p[1] - sol(p[0], p[2]) > .3) quai(X, p, 1.6, PAL.orange); X.push(p, ry, .95);
  X.push([0, .1, 0], [.05, 0, .13]); X.pose('#d9d4f2', potier([[0, 2], [.32, 1.96], [.42, 1.8], [1.15, .35], [1.18, .15], [.95, -.1], [0, -.2]], 14), V0); X.pose(PAL.orange, potier([[1.13, .42], [1.22, .3], [1.2, .14]], 14), V0); X.pose(PAL.orange, potier([[.42, 1.82], [.5, 1.72], [.46, 1.62]], 14), V0); X.pose(PAL.nuit, boite(.68, .92, .1, .16), [0, .62, .93], [-.42, 0, 0]); X.pose('#ffd84d', boite(.8, .08, .12, .03), [0, 1.08, .77], [-.42, 0, 0]);
  X.pose('#ff7ad0', boite(.34, .34, .05, .02), [-.6, .95, .55], [-.45, -.75, .2]); X.pose('#7df3ff', boite(.3, .3, .05, .02), [.62, 1.12, .42], [-.45, .85, -.2]); X.pose(PAL.cyan, tore(.2, .05, 14, 5), [.02, 1.46, .55], [PI / 2 - .45, 0, 0], 1, 'n'); X.barre(PAL.metal2, [0, 2, 0], [.1, 2.7, 0], .025); X.pose(PAL.rouge, boule(6), [.1, 2.74, 0], 0, .15, 'n'); X.pop(); X.pop(); bloc(p[0], p[2], 1.05, 2.5, 'capsule', p[1]);
  if (bx != null) for (const [dx, dz, s] of [[0, 0, .55], [.32, -.28, .42]]) { const q = [p[0] + bx + dx, p[1], p[2] + bz + dz]; X.pose('#c39bff', potier([[0, 1], [.12, .95], [.1, .82], [.42, .5], [.46, .2], [.3, 0]], 10), q, 0, s); X.pose(PAL.or, etoile(.14, .065, .04), [q[0], q[1] + .36 * s * 1.1, q[2] + .43 * s], 0); } if (bx != null) bloc(p[0] + bx + .1, p[2] + bz - .05, .4, .6, 'butin', p[1]);
}
const grappe = (X, x, y, z, s, h, C = ['#ff8ae0', '#b18cff', '#7df0ff', '#fff0a8'], n = 6) => { for (let i = 0; i < n; i++) { const a = i / (n - 1) * TAU + h(), q = i ? .35 + h() * .35 : 1, d = i ? .24 * s : 0; X.pose(C[(h() * C.length) | 0], cristal, [x + cos(a) * d, y - .03, z + sin(a) * d], [sin(a) * (i ? .5 : .05), 0, -cos(a) * (i ? .5 : .05)], [s * q * 1.15, s * q, s * q * 1.15], 'k'); } };

function semeur(X, h) {
  return (n, k, r, hh, f, max = .84, min = 0) => { const a = ASTRES[k]; let ok = 0; for (let e = 0; e < n * 40 && ok < n; e++) { const t = h() * TAU, d = Math.sqrt(lerp(min * min, max * max, h())) * a.R, x = a.x + cos(t) * d, z = a.z + sin(t) * d; if (d + r > a.R * .95 || bloque(x, z, r)) continue; const y = sol(x, z), o = { x, z, r, y, h: hh, nom: 'semis' }; if (hh > .5 && cache(o) != null) continue; pris.push(o); f(x, y - .03, z, h); ok++; } return ok; };
}
const PAD = [.4, 13.9], TOURNE = [-1, -26], DINER = [-19.5, -13.6], PRE = [8.4, 2.6, -8.9], DORT = [-10.4, .8, 8.2], STATION = [15.2, .5, -33];
function batirBase(X, h, semer) {
  const y0 = (x, z) => sol(x, z), N = i => nodes[i].p;
  { const [a, y, b] = N(0); for (const k of [-1, 1]) { X.pose(PAL.metal, potier([[.16, 3], [.18, .5], [.34, .2], [.38, -.2]], 12), [a + 2.05 * k, y - .1, b - 1.3]); for (let i = 0; i < 3; i++) X.pose(k > 0 ? PAL.rose : PAL.cyan, tore(.22, .05, 16, 5), [a + 2.05 * k, y + .8 + i * .7, b - 1.3], 0, 1, 'n'); feu(X, [a + 2.05 * k, y + 3.1, b - 1.3], .36, '#ffe27a'); bloc(a + 2.05 * k, b - 1.3, .3, 3.2, 'arche', y); } X.pose(PAL.sombre, boite(3.9, .86, .2, .14), [a, y + 2.75, b - 1.3]); X.pose('#ffffff', boite(3.7, .68, .24, .1), [a, y + 2.75, b - 1.3]); X.pose('#5b3fd0', boite(3.56, .56, .28, .08), [a, y + 2.75, b - 1.3]); }
  { const [a, , b] = N(3), q = [a - .95, 0, b - 2.65]; q[1] = y0(q[0], q[2]); echoppe(X, q, .2, '#ff5f8f', '#7df3ff'); }
  { const [a, , b] = N(62), q = [a + .55, 0, b - 2.95]; q[1] = y0(q[0], q[2]); coffre(X, q, .12); }
  { // pas de tir
    const [x, z] = PAD, y = y0(x, z); X.pose('#8d84c4', potier([[0, .3], [1.75, .3], [1.9, .2], [2.1, -.3]], 28), [x, y, z]); X.pose(PAL.metal, potier([[0, .34], [1.35, .34], [1.4, .28]], 28), [x, y, z]); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; X.pose(i % 2 ? '#ffd23d' : '#3a2f6e', boite(.34, .06, .62, .02), [x + cos(a) * 1.6, y + .3, z + sin(a) * 1.6], PI / 2 - a); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .78, p = [x + cos(a) * 1.75, y + .55, z + sin(a) * 1.75]; X.pose(PAL.metal2, tube(.08, .1, 7), [p[0], y + .3, p[2]], 0, [1, .5, 1]); feu(X, p, .22, i % 2 ? '#ff6a7a' : '#ffe27a'); }
    const tx = x + 2.2, tz = z - .6; for (const a of [-1, 1]) for (const b of [-1, 1]) X.pose(PAL.rouge, tube(.055, .07, 6), [tx + a * .34, y + 2.4, tz + b * .34], 0, [1, 5, 1]); for (let i = 0; i < 6; i++) { X.pose('#ffb0b6', boite(.8, .07, .8, .02), [tx, y + .5 + i * .85, tz]); for (const k of [-1, 1]) X.barre('#ffb0b6', [tx - .34 * k, y + .5 + i * .85, tz + .36], [tx + .34 * k, y + 1.35 + i * .85, tz + .36], .025); } X.barre(PAL.metal, [tx, y + 3.3, tz], [x + .7, y + 3.3, z], .09); X.barre(PAL.metal, [tx, y + 1.9, tz], [x + .75, y + 1.9, z], .07); X.pose(PAL.metal, boite(1, .7, .9, .12), [tx, y + 5.1, tz]); X.pose('#8ff0ff', boite(.7, .3, .1, .04), [tx, y + 5.14, tz + .44], 0, 1, 'n'); feu(X, [tx, y + 5.65, tz], .22, '#ff6a7a'); mob.tour = [tx, y + 5.1, tz]; mob.fusee = [x, y + .32, z]; bloc(x, z, 1.9, .6, 'pas de tir', y); bloc(x, z, 1.3, 5.2, 'fusée', y); bloc(tx, tz, .7, 5.8, 'tour', y);
  }
  { const p = [-3.9, 0, 13.2]; p[1] = y0(p[0], p[2]); X.pose(PAL.metal, potier([[1.5, .3], [1.62, .24], [1.7, -.3]], 28), p); X.pose('#7a4b34', tube(1.46, 1.46, 26), [p[0], p[1] + .16, p[2]], 0, [1, .16, 1]); X.pose(PAL.cyan, tore(1.56, .05, 30, 5), [p[0], p[1] + .32, p[2]], 0, 1, 'n'); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = .25 + (i % 3) * .42, s = .5 + h() * .5; X.pose('#4fb85a', tube(.03, .04, 5), [p[0] + cos(a) * r, p[1] + .4 * s, p[2] + sin(a) * r], 0, [1, .7 * s, 1]); X.pose(['#7fe06a', '#58cc70', '#ff8a5a'][i % 3], boule(8), [p[0] + cos(a) * r, p[1] + .8 * s, p[2] + sin(a) * r], 0, [.5 * s, .56 * s, .5 * s]); } mob.verres.push([p[0], p[1] + .28, p[2], 3.05]); bloc(p[0], p[2], 1.65, 1.8, 'serre', p[1]); } // serre sous verre
  { const p = [5.1, 0, 13.9]; p[1] = y0(p[0], p[2]); X.push(p, -.5); X.pose(PAL.blanc, tube(.75, .75, 18), [0, .7, 0], [0, 0, PI / 2], [1, 2.4, 1]); for (const k of [-1, 1]) { X.pose(PAL.metal2, boule(14), [1.2 * k, .7, 0], 0, [.7, 1.5, 1.5]); X.pose(PAL.orange, tore(.76, .06, 20, 5), [.72 * k, .7, 0], [0, 0, PI / 2]); } for (const k of [-.36, .36]) { X.pose(PAL.sombre, tore(.2, .05, 14, 5), [k, .84, .73], [PI / 2 - .2, 0, 0]); X.pose('#ffe9a0', boule(8), [k, .84, .7], 0, [.38, .38, .1], 'n'); } X.pose(PAL.metal2, tube(.5, .55, 14), [0, 1.5, 0], 0, [1, .3, 1]); X.pop(); mob.parabole = [p[0], p[1] + 1.95, p[2]]; bloc(p[0], p[2], 1.5, 2.6, 'module', p[1]); }
  const cratere = (x, y, z, h) => { const s = .5 + h() * .5; X.pose('#e9e4fc', potier([[.5, .02], [.68, .16], [.9, .05], [1.08, -.08]], 18), [x, y, z], 0, s); X.pose('#9d93d4', potier([[0, .015], [.52, .03]], 18), [x, y, z], 0, s); };
  semer(3, 'base', .85, .14, cratere, .85, .5); semer(6, 'base', .5, .14, (x, y, z, h) => cratere(x, y, z, () => h() * .3), .88);
  { const [x, z] = [-1.6, 17.6], y = y0(x, z); if (!bloque(x, z, .3)) { X.pose(PAL.metal2, tube(.03, .035, 6), [x, y + .75, z], 0, [1, 1.5, 1]); X.pose('#b6ff5c', boite(.72, .44, .04, .02), [x + .38, y + 1.24, z]); X.pose('#5b3fd0', boule(7), [x + .38, y + 1.26, z + .02], 0, [.24, .28, .05]); X.pose('#ffffff', boule(6), [x + .38, y + 1.28, z + .045], 0, [.11, .13, .03]); bloc(x, z, .4, 1.5, 'drapeau', y); } }
  for (const [i, a, b] of [[64, 0, -1.4], [2, .5, -1.35], [63, -1.2, .8], [1, .3, 1.4], [4, -.3, 1.5]]) lampe(X, N(i)[0] + a, N(i)[2] + b);
  semer(7, 'base', .5, .14, cratere, .9); semer(5, 'base', .42, .5, (x, y, z, h) => { const a = h() * .8 - .4; X.push([x, y, z], a); X.pose(PAL.metal2, tube(.04, .05, 6), [0, .2, 0], 0, [1, .4, 1]); X.pose('#ffffff', boite(.86, .05, .56, .02), [0, .42, 0], [.45, 0, 0]); for (const u of [-.21, .21]) for (const v of [-.13, .13]) X.pose('#4a7dff', boite(.36, .03, .22, .01), [u, .45 - v * .43, v * .9 + .01], [.45, 0, 0]); X.pop(); }, .9);
  semer(9, 'base', .22, .3, (x, y, z, h) => { for (let i = 0; i < 3; i++) { const a = h() * TAU, H = .16 + h() * .16; X.pose('#8fe0c0', tube(.015, .02, 4), [x + cos(a) * .12, y + H / 2, z + sin(a) * .12], 0, [1, H, 1]); X.pose(['#fff27a', '#ff9ae6', '#7df3ff'][i], etoile(.12, .055, .05), [x + cos(a) * .12, y + H + .05, z + sin(a) * .12], [-.7, 0, h()], 1, 'c'); } }, .92);
  semer(9, 'base', .3, .4, (x, y, z, h) => { const s = .3 + h() * .35; X.pose(['#beb5e6', '#a89fd8'][h() * 2 | 0], roche(h() * 6 | 0), [x, y + s * .2, z], h() * 6, [s, s * .75, s]); }, .9);
  semer(4, 'base', .32, .6, (x, y, z, h) => { X.pose(['#ff9a3d', '#5fd3ff', '#ffffff'][h() * 3 | 0], boite(.46, .4, .46, .06), [x, y + .2, z], h()); X.pose(PAL.sombre, boite(.48, .08, .48, .02), [x, y + .2, z], 0); }, .8);
}
function batirCristal(X, h, semer) {
  const N = i => nodes[i].p, a = ASTRES.cristal;
  { const [x, , z] = N(13), q = [x + 2.8, 0, z + .3]; q[1] = sol(q[0], q[2]); capsule(X, q, -.45, null); }
  { const x = a.x - 2.1, z = a.z - .4, y = sol(x, z); for (const [dx, dz, s, c, r, q] of [[0, 0, 4.1, '#c9a4ff', .03, -.05], [.75, .25, 2.9, '#ff9ae6', .1, -.3], [-.8, .2, 3.1, '#8ff2ff', .08, .28], [.15, .85, 2.1, '#ffe9a0', .35, -.05], [-.35, -.6, 3.3, '#ff9ae6', -.12, .12], [1.2, -.4, 1.9, '#8ff2ff', -.05, -.5], [-1.35, .5, 1.6, '#c9a4ff', .25, .55]]) X.pose(c, cristal, [x + dx, y - .1, z + dz], [r, 0, q], [s * 1.25, s, s * 1.25], 'k'); mob.coeur = [x, y + 1.6, z]; bloc(x, z, 1.35, 3.9, 'grand cristal', y); }
  for (let i = 0; i < 6; i++) { const x = a.x + .2 + i * .42, z = a.z + 2.4 - .1 * (i - 2.5) ** 2 * .2, y = sol(x, z); X.pose(['#ff7a8a', '#ffb04d', '#ffe14d', '#a5f27c', '#7df3ff', '#c39bff'][i], cristal, [x, y, z], 0, [1.15, 1.35 - i * .14, 1.15], 'k'); } mob.orgue = [a.x + 1.25, sol(a.x + 1.25, a.z + 2.4), a.z + 2.4]; bloc(a.x + 1.25, a.z + 2.4, 1.35, 1.4, 'orgue'); bloc(a.x + 2.9, a.z + 2.2, .4, .9, 'musicien'); // orgue de cristal
  { const x = a.x - 3.9, z = a.z + 1.9, y = sol(x, z); X.pose('#ffffff', potier([[1, .06], [1.2, .1], [1.34, -.06]], 26), [x, y, z], 0, [1, 1, .72]); X.pose('#ff9ae6', potier([[0, .05], [1.02, .05]], 26), [x, y, z], 0, [1, 1, .72], 'k'); mob.bulles.push([x, y + .06, z, '#ffd0f4']); bloc(x, z, 1.1, .15, 'source', y); }
  semer(7, 'cristal', .55, 1.4, (x, y, z, h) => grappe(X, x, y, z, .9 + h() * .6, h), .9); semer(24, 'cristal', .26, .5, (x, y, z, h) => grappe(X, x, y, z, .38 + h() * .3, h, undefined, 4), .92); semer(8, 'cristal', .24, .3, (x, y, z, h) => { const s = .3 + h() * .2; X.pose('#e6fffb', roche(h() * 6 | 0), [x, y + .05, z], h() * 6, [s * 1.3, s, s]); }, .92);
  for (let i = 0; i < 30; i++) { const f = i / 30 * TAU + h() * .2, e = .25 + h() * .9, r = a.R * cos(e) ** .92, y = a.y - a.b - a.R * .78 * sin(e), s = .9 + h() * 1.5; X.pose(['#ff8ae0', '#b18cff', '#7df0ff', '#fff0a8'][i % 4], cristal, [a.x + cos(f) * r * .97, y, a.z + sin(f) * r * .97], [PI / 2 + e * .7, PI / 2 - f, 0], [s * 1.3, s, s * 1.3], 'k'); } // pointes sous la planète
  for (const [i, u, v] of [[8, .1, -1.4], [11, -1.4, 0], [6, .2, 1.5]]) lampe(X, N(i)[0] + u, N(i)[2] + v, '#ffd0f4');
}
const champi = (X, x, y, z, s, c, c2 = '#fff6c0') => { X.pose('#fff0dc', potier([[.13, .95], [.12, .5], [.22, 0]], 10), [x, y, z], 0, s); X.pose(c, potier([[0, .52], [.34, .44], [.6, .16], [.62, 0], [.5, -.04], [0, .06]], 18), [x, y + .86 * s, z], 0, s); X.pose('#ffd9ec', potier([[.56, 0], [.14, -.06]], 16), [x, y + .85 * s, z], 0, s); for (let i = 0; i < 6; i++) { const a = i * 1.05 + s, r = i ? .36 : 0; X.pose(c2, boule(6), [x + cos(a) * r * s, y + (i ? 1.24 : 1.37) * s, z + sin(a) * r * s], 0, [.18 * s, .08 * s, .18 * s], 'n'); } };
chose.arbreA = X => { X.pose('#6b4fb8', potier([[.1, 1.5], [.11, .8], [.26, 0]], 9), V0); for (const [x, y, z, s, c] of [[0, 1.85, 0, 1.35, '#4fe0a0'], [.5, 1.6, .15, .9, '#36c890'], [-.5, 1.65, .1, .95, '#36c890'], [.1, 2.25, .1, .85, '#8bf5a8'], [-.1, 1.8, .45, .8, '#8bf5a8']]) X.pose(c, boule(10), [x, y, z], 0, [s, s * .8, s]); for (const [x, y, z] of [[.4, 1.95, .5], [-.45, 1.9, .5], [.05, 1.55, .72], [.66, 1.6, .4], [0, 2.5, .4]]) X.pose('#fff27a', boule(6), [x, y, z], 0, .16, 'n'); };
chose.arbreB = X => { X.pose('#3a8fb0', potier([[.06, 1.9], [.08, .9], [.2, 0]], 8), V0); for (let i = 0; i < 7; i++) X.pose(i % 2 ? '#ff8a4a' : '#ffb04d', feuille(1.05, .2, .8), [0, 1.88, 0], i / 7 * TAU); X.pose('#ff5fa8', boule(9), [0, 2, 0], 0, .42); X.pose('#ffe14d', boule(6), [0, 2.2, 0], 0, .16, 'n'); };
chose.arbreC = X => { for (let i = 0; i < 12; i++) { const u = i / 11, a = u * 5.6, r = u > .5 ? .34 * (1 - (u - .5) * 1.1) : 0; X.pose(i % 2 ? '#a5f27c' : '#7fe04f', boule(8), u < .5 ? [.06 * sin(u * 9), u * 2.9, 0] : [.34 - cos((u - .5) * 9.5) * r, 1.45 + sin((u - .5) * 9.5) * r + .1, 0], 0, .3 - u * .15); } X.pose('#ff7ad0', boule(7), [.3, 1.55, 0], 0, .2, 'n'); };
function batirJungle(X, h, semer) {
  const N = i => nodes[i].p, a = ASTRES.jungle;
  { const [x, , z] = N(26), q = [x + 1.6, N(26)[1] - .1, z - 2.75]; echoppe(X, q, -.25, '#8b5cff', '#b6ff5c'); }
  { const [x, , z] = N(20), q = [x - 2.95, 0, z - .75]; q[1] = sol(q[0], q[2]); coffre(X, q, .35); }
  { const x = a.x - .3, z = a.z - 1.1, y = sol(x, z); champi(X, x, y, z, 2.05, '#ff6f9e'); champi(X, x - 1.35, y, z + .7, 1.15, '#ff9a4a'); champi(X, x + 1.4, y, z + .5, .95, '#8b6cff'); bloc(x, z, 1.3, 2.7, 'grand champignon', y); bloc(x, z + .6, 1.8, 1.4, 'champignons', y); }
  { const x = a.x + 1, z = a.z + 3.3, y = sol(x, z); X.pose('#7fe3a4', potier([[1.1, .05], [1.3, .12], [1.45, -.06]], 24), [x, y, z], 0, [1, 1, .66]); X.pose('#d4ff6a', potier([[0, .05], [1.12, .05]], 24), [x, y, z], 0, [1, 1, .66], 'k'); for (const [u, v, s] of [[-.5, .1, .4], [.4, -.2, .32]]) X.pose('#4fc26a', potier([[0, .09], [.5, .07], [.5, .05]], 12), [x + u, y, z + v], 0, [s * 1.6, 1, s * 1.4]); mob.bulles.push([x, y + .06, z, '#f0ffb0']); bloc(x, z, 1.25, .15, 'mare', y); }
  semer(3, 'jungle', .5, 1.5, (x, y, z, h) => mob.gobes.push([x, y, z, h() * TAU]), .84, .3);
  let na = 0; const arbre = (k, s0) => (x, y, z, h) => { const s = s0 + h() * .3, a = h() * TAU; if (na++ % 2) { X.push([x, y, z], a, s); chose[k](X); X.pop(); } else mob.arbres.push({ k, p: [x, y, z], s, a }); };
  semer(6, 'jungle', .8, 2.7, arbre('arbreA', .72), .9); semer(5, 'jungle', .95, 2.9, arbre('arbreB', .75), .9); semer(5, 'jungle', .4, 1.9, arbre('arbreC', .75), .9);
  semer(9, 'jungle', .36, 1, (x, y, z, h) => { const c = ['#ff6f9e', '#ff9a4a', '#5fb8ff', '#8b6cff'][h() * 4 | 0], s = .45 + h() * .35; champi(X, x, y, z, s, c); champi(X, x + .3 * s, y, z + .3, s * .55, c); }, .9);
  semer(14, 'jungle', .34, .5, (x, y, z, h) => { const c = [['#4fe0a0', '#a5f27c'], ['#ff8a4a', '#ffc04d'], ['#4fc8ff', '#9be8ff']][h() * 3 | 0], s = .5 + h() * .35, n = 7; for (let i = 0; i < n; i++) X.pose(c[i % 2], feuille(1.1, .17, .7), [x, y + .04, z], i / n * TAU + h(), s); }, .92);
  semer(12, 'jungle', .2, .5, (x, y, z, h) => { for (let i = 0; i < 4; i++) { const a = h() * TAU, r = h() * .2, H = .3 + h() * .4, c = ['#fff27a', '#7df3ff', '#ff9ae6'][h() * 3 | 0]; X.pose('#5ad08a', tube(.015, .02, 4), [x + cos(a) * r, y + H / 2, z + sin(a) * r], 0, [1, H, 1]); X.pose(c, boule(6), [x + cos(a) * r, y + H + .05, z + sin(a) * r], 0, .14, 'n'); } }, .92);
  for (let i = 0; i < 34; i++) { const f = i / 34 * TAU + h() * .15, L = 1 + h() * 2.6, r = a.R * .99; for (let k = 0; k < 4; k++) X.pose(k % 2 ? '#7fe04f' : '#4fc26a', boule(6), [a.x + cos(f) * r, a.y - a.b * .72 - k * L / 4, a.z + sin(f) * r], 0, [.26 - k * .04, L / 3.4, .26 - k * .04]); if (i % 3 === 0) X.pose('#fff27a', boule(6), [a.x + cos(f) * r, a.y - a.b * .72 - L * .95, a.z + sin(f) * r], 0, .28, 'n'); } // lianes du bord
}
function batirBague(X, h, semer) {
  const N = i => nodes[i].p, [x, z] = TOURNE, y = sol(x, z);
  X.pose('#fff3dc', potier([[0, .22], [2.05, .22], [2.15, .14], [2.2, -.5]], 30), [x, y, z]); X.pose(PAL.rose, tore(2.14, .06, 34, 5), [x, y + .2, z], 0, 1, 'n'); X.pose(PAL.or, tube(.18, .22, 12), [x, y + 1.3, z], 0, [1, 2.4, 1]); const P = [[0, 1.15], [.7, .62], [2.2, .1], [2.2, -.16]]; for (let i = 0; i < 14; i++) { X.pose(i % 2 ? '#fff7ea' : '#ff5f9e', part(P, i, 14), [x, y + 2.35, z]); feu(X, [x + cos(i / 14 * TAU) * 2.2, y + 2.2, z + sin(i / 14 * TAU) * 2.2], .15, i % 2 ? '#ffe27a' : '#9df3ff'); } mob.lampes.length -= 12; X.pose(PAL.or, etoile(.42, .19, .12), [x, y + 3.75, z], 0, 1, 'c'); mob.manege = [x, y + .3, z]; bloc(x, z, 2.2, 3.6, 'manège', y);
  for (const [dx, dz, c] of [[3.6, .4, '#7df3ff'], [-3.5, .9, '#ffd84d']]) { const q = [x + dx, 0, z + dz]; q[1] = sol(q[0], q[2]) ?? 5; if (bloque(q[0], q[2], .5)) continue; X.pose(c, boite(.9, .8, .6, .1), [q[0], q[1] + .4, q[2]]); X.pose('#fff7ea', boite(1.06, .1, .76, .04), [q[0], q[1] + .84, q[2]]); for (let i = 0; i < 8; i++) X.pose(i % 2 ? '#fff7ea' : '#ff5f9e', part([[0, .4], [.4, .24], [.7, 0]], i, 8), [q[0], q[1] + 1.75, q[2]]); X.pose(PAL.metal, tube(.03, .03, 5), [q[0], q[1] + 1.35, q[2]], 0, [1, 1, 1]); for (let i = 0; i < 9; i++) X.pose(['#fffaf4', '#fff0b8', '#ffc0d6'][i % 3], boule(6), [q[0] - .24 + i % 3 * .22, q[1] + .95 + (i > 5 ? .1 : 0), q[2] - .12 + (i / 3 | 0) * .14], 0, .2); bloc(q[0], q[2], .55, 2.1, 'kiosque', q[1]); }
  semer(5, 'bague', .34, 1.6, (x, y, z, h) => { const c = ['#ff7ad0', '#7df3ff', '#b6ff5c', '#c39bff'][h() * 4 | 0]; X.pose('#ffffff', tube(.035, .035, 6), [x, y + .5, z], 0, [1, 1, 1]); X.pose(c, tube(.34, .34, 18), [x, y + 1.15, z], [PI / 2, 0, 0], [1, .13, 1]); X.pose('#ffffff', tore(.18, .035, 14, 5), [x, y + 1.15, z + .07], [PI / 2, 0, 0]); }, .8); // sucettes
  semer(8, 'bague', .24, .3, (x, y, z, h) => { const s = .24 + h() * .3; X.pose(['#ffe9bd', '#f58a4f', '#ffd0e2'][h() * 3 | 0], boule(8), [x, y, z], 0, [s * 1.5, s, s * 1.5]); }, .9);
  for (let i = 0; i < 26; i++) { const f = i / 26 * TAU, r = i % 2 ? 7.75 : 10.95, q = [ANNEAU.x + cos(f) * r, ANNEAU.y, ANNEAU.z + sin(f) * r]; if (bloque(q[0], q[2], .14)) continue; X.pose(PAL.metal, potier([[.05, .5], [.05, .1], [.12, 0]], 7), q); feu(X, [q[0], q[1] + .58, q[2]], .2, i % 2 ? '#ffd0f4' : '#9df3ff'); if (i % 3) mob.lampes.pop(); }
}
function batirDiner(X, h, semer) {
  const N = i => nodes[i].p, [x, z] = DINER, y = sol(x, z);
  { const [a, , b] = N(46), q = [a + .75, 0, b - 2.75]; q[1] = sol(q[0], q[2]); echoppe(X, q, .05, '#38c6c0', '#ff7ad0'); }
  X.push([x, y, z], .12); // le wagon-restaurant chromé
  X.pose(PAL.sombre, boite(6.4, .5, 3, .2), [0, .1, 0]); X.pose('#f1eeff', boite(6.1, 2.1, 2.7, .5), [0, 1.35, 0]); X.pose('#38c6c0', boite(6.2, .34, 2.8, .16), [0, .72, 0]); X.pose('#ff5f8f', boite(6.2, .14, 2.8, .06), [0, 1, 0]); X.pose(PAL.nuit, boite(4.9, .86, 2.76, .2), [0, 1.62, 0]); for (let i = 0; i < 6; i++) X.pose('#ffe9a0', boite(.68, .66, .06, .08), [-2 + i * .8, 1.62, 1.37], 0, 1, 'n');
  X.pose('#ff5f8f', boite(6.3, .3, 2.95, .14), [0, 2.42, 0]); X.pose(PAL.cyan, boite(6.36, .09, 3.02, .04), [0, 2.6, 0], 0, 1, 'n'); X.pose(PAL.rose, boite(6.36, .09, 3.02, .04), [0, 2.2, 0], 0, 1, 'n'); X.pose('#e3dff8', boite(5.4, .3, 2.2, .14), [0, 2.74, 0]);
  X.pose('#38c6c0', boite(1.1, 1.75, .5, .12), [0, 1.05, 1.4]); X.pose('#9ff3ff', boite(.7, 1.3, .1, .06), [0, .95, 1.64], 0, 1, 'k'); for (const k of [-1, 1]) X.pose('#ffffff', boite(.05, 1.3, .12, .02), [.02 * k, .95, 1.66]);
  X.pose(PAL.sombre, boite(3.5, 1.06, .2, .3), [-.55, 3.45, .5]); X.pose('#ff5fae', boite(3.36, .92, .24, .26), [-.55, 3.45, .5], 0, 1, 'n'); X.pose('#3a1f78', boite(3.2, .78, .28, .22), [-.55, 3.45, .5]); for (const k of [-1.6, .6]) X.pose(PAL.metal2, tube(.06, .06, 6), [k, 2.95, .45], 0, [1, .5, 1]); mob.enseigne = X.lieu([-.55, 3.45, .5]); mob.milk = X.lieu([2.15, 2.85, .1]); X.pop(); for (const k of [-1.6, 0, 1.6]) bloc(x + k, z - k * .1, 1.5, 3, 'diner', y); bloc(x + 2.1, z, .7, 5.2, 'milk-shake', y); bloc(x - .5, z + .5, 1.4, 4, 'enseigne', y);
  for (const [dx, dz, c] of [[2.6, 3.6, '#ff5f8f'], [-.4, 4, '#38c6c0']]) { const q = [x + dx, 0, z + dz]; q[1] = sol(q[0], q[2]); if (bloque(q[0], q[2], .8)) continue; X.pose(PAL.metal2, tube(.04, .05, 6), [q[0], q[1] + .9, q[2]], 0, [1, 1.8, 1]); X.pose('#ffffff', tube(.5, .5, 18), [q[0], q[1] + .62, q[2]], 0, [1, .07, 1]); for (let i = 0; i < 10; i++) X.pose(i % 2 ? '#ffffff' : c, part([[0, .3], [.45, .2], [.85, 0]], i, 10), [q[0], q[1] + 1.65, q[2]]); X.pose('#e8a04a', boule(8), [q[0] + .18, q[1] + .72, q[2] + .1], 0, [.22, .14, .22]); X.pose('#ff8ad0', tube(.07, .05, 8), [q[0] - .2, q[1] + .76, q[2] + .08], 0, [1, .2, 1]); for (const k of [-1, 1]) { X.pose(c, tube(.2, .2, 12), [q[0] + .72 * k, q[1] + .4, q[2]], 0, [1, .1, 1]); X.pose(PAL.metal2, tube(.04, .1, 7), [q[0] + .72 * k, q[1] + .2, q[2]], 0, [1, .4, 1]); mob.zins.push([q[0] + .72 * k, q[1] + .45, q[2], (k > 0 ? 1 : 2), -k * 1, .62, 1]); } bloc(q[0], q[2], .85, 1.95, 'terrasse', q[1]); }
  { const q = [x - 4, 0, z - 1]; q[1] = sol(q[0], q[2]) ?? 3.6; X.barre(PAL.metal2, [q[0], q[1], q[2]], [q[0], q[1] + 3.1, q[2]], .08); mob.burger = [q[0], q[1] + 3.8, q[2]]; bloc(q[0], q[2], .6, 4.6, 'burger', q[1]); }
  for (let i = 0; i < 5; i++) { const q = N(44 + i % 3), a = h() * TAU, p = [q[0] + cos(a) * 1.7, 0, q[2] + sin(a) * 1.7]; p[1] = sol(p[0], p[2]); if (p[1] == null || bloque(p[0], p[2], .25)) continue; for (let k = 0; k < 6; k++) X.pose(['#ffe27a', '#fff6c0', '#ffc0f0'][k % 3], etoile(.12, .055, .05), [p[0] + (h() - .5) * .4, p[1] + .05 + k * .025, p[2] + (h() - .5) * .4], [1.2 + h(), h() * 6, 0], 1, 'c'); }
  for (const [i, u, v] of [[45, 0, 1.45], [47, -.2, 1.45], [41, 1.4, .2], [43, 1.2, .9], [44, .4, 1.4]]) lampe(X, N(i)[0] + u, N(i)[2] + v, '#ff9fe0');
  semer(7, 'diner', .3, .9, (x, y, z, h) => { const s = .6 + h() * .4; X.pose('#5fd08a', potier([[0, .9], [.16, .8], [.2, .4], [.16, 0]], 10), [x, y, z], 0, s); X.pose('#5fd08a', boule(7), [x + .26 * s, y + .5 * s, z], 0, [.3 * s, .16 * s, .16 * s]); X.pose('#5fd08a', boule(7), [x + .36 * s, y + .64 * s, z], 0, [.14 * s, .32 * s, .14 * s]); X.pose('#ffe14d', boule(6), [x, y + .92 * s, z], 0, .16 * s, 'n'); }, .92); // cactus de l'espace
  semer(9, 'diner', .3, .25, (x, y, z, h) => { const s = .35 + h() * .3; X.pose(h() < .5 ? '#ffd0e6' : '#e95f9f', roche(h() * 6 | 0), [x, y + s * .12, z], h() * 6, [s, s * .6, s]); }, .92);
}
function batirRocs(X, h, semer) {
  const N = i => nodes[i].p;
  { const [x, y, z] = N(56); capsule(X, [x - .1, y - .1, z - 3], .1, -1.1, .55); }
  { const x = -23, z = 5.5, y = sol(x, z); if (y != null) { X.push([x, y, z], .3); X.pose('#ff5f8f', boite(.5, 1.15, .4, .1), [0, .6, 0]); X.pose('#ffffff', boite(.4, .4, .06, .03), [0, .82, .2]); X.pose(PAL.cyan, boite(.3, .16, .08, .02), [0, .88, .21], 0, 1, 'n'); X.pose('#ffe14d', tube(.3, .3, 14), [0, 1.45, 0], [PI / 2, 0, 0], [1, .14, 1], 'n'); X.pose('#ff5f8f', etoile(.17, .08, .16), [0, 1.45, 0]); X.barre(PAL.nuit, [.26, .8, 0], [.42, .35, .1], .03); X.pop(); bloc(x, z, .35, 1.7, 'pompe', y); } }
  { const x = -17.2, z = 1.9, y = sol(x, z); if (y != null && !bloque(x, z, .5)) { for (let i = 0; i < 3; i++) X.barre(PAL.or, [x, y + .8, z], [x + cos(i * 2.1) * .4, y, z + sin(i * 2.1) * .4], .03); X.push([x, y + .95, z], [-.7, .5, 0]); X.pose('#5b8fff', tube(.15, .2, 12), V0, [PI / 2, 0, 0], [1, 1.1, 1]); X.pose(PAL.or, tore(.2, .04, 14, 5), [0, 0, .55], [PI / 2, 0, 0]); X.pop(); bloc(x, z, .5, 1.5, 'télescope', y); mob.zins.push([x - .1, y, z - .75, 0, .4, .8, 0]); } }
  { const [a, , b] = N(58), q = [a + 1.3, 0, b - 3.1]; q[1] = sol(q[0], q[2]); if (q[1] != null) { for (const [u, v, w] of [[-.3, 0, 0], [.28, -.05, 0], [0, 0, .6]]) { X.pose('#c4473f', potier([[0, .62], [.2, .62], [.27, .31], [.2, 0]], 12), [q[0] + u, q[1] + w, q[2] + v]); for (const k of [.14, .48]) X.pose(PAL.sombre, tube(.255, .255, 12), [q[0] + u, q[1] + w + k, q[2] + v], 0, [1, .05, 1]); } bloc(q[0], q[2], .55, 1.3, 'barils', q[1]); } }
  for (const k of ['roc1', 'roc2', 'roc3', 'roc4']) { semer(3, k, .3, .4, (x, y, z, h) => { X.pose('#e2dcfa', potier([[.3, .02], [.42, .12], [.6, -.04]], 12), [x, y, z], 0, .6 + h() * .3); X.pose('#8a80bd', potier([[0, .015], [.32, .03]], 12), [x, y, z], 0, .6); }, .85); semer(2, k, .26, .6, (x, y, z, h) => grappe(X, x, y, z, .5 + h() * .3, h, ['#ffb04d', '#ffe14d', '#ff7a8a'], 4), .85); const a = ASTRES[k]; for (let i = 0; i < 5; i++) { const f = h() * TAU, r = a.R * .86; X.pose(['#ffb04d', '#ff7a8a'][i % 2], cristal, [a.x + cos(f) * r, a.y - a.b - .9 - h(), a.z + sin(f) * r], [PI / 2 + .4, PI / 2 - f, 0], [1.4, 1.1, 1.4], 'k'); } }
  for (const [i, u, v] of [[50, 1.3, .3], [54, -.4, 1.4], [57, -1.3, .8]]) lampe(X, N(i)[0] + u, N(i)[2] + v, '#ffd0a0');
}
function batirVide(X, h) {
  { // le petit pré des vaches
    const [x, y, z] = PRE; X.pose('#7fdc5a', potier([[0, 0], [1.3, -.02], [1.95, -.14], [2.2, -.4], [2.1, -.6]], 22), PRE); X.pose('#a5f27c', potier([[0, .02], [.9, 0]], 16), PRE); X.pose('#b98a6a', potier([[2.12, -.5], [1.9, -1.1], [1.2, -1.9], [.4, -2.5], [0, -2.6]], 12, true), PRE);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, b = (i + 1) / 12 * TAU, p = q => [x + cos(q) * 1.85, y - .1, z + sin(q) * 1.85]; X.pose('#fff7ea', boite(.09, .5, .09, .03), [p(a)[0], y + .1, p(a)[2]]); if (i !== 2) for (const k of [.1, .26]) X.barre('#fff7ea', [p(a)[0], y + k, p(a)[2]], [p(b)[0], y + k, p(b)[2]], .03); } for (let i = 0; i < 26; i++) { const a = h() * TAU, r = h() * 1.6; X.pose(i % 5 ? '#5fc24a' : '#fff27a', i % 5 ? plaque([[-.03, 0], [.03, 0], [0, .2]], .02) : boule(5), [x + cos(a) * r, y + (i % 5 ? 0 : .06), z + sin(a) * r], [0, h() * 3, 0], i % 5 ? 1 : .1); }
  }
  for (const id in event) { // canons, soleils, téléporteurs et petits trous noirs au bord de leurs cases
    const n = nodes[id], [x, y, z] = n.p, e = event[id], place = r0 => { let b = -99, o; for (let k = 0; k < 96; k++) { const a = k / 24 * TAU, r1 = r0 + (k / 24 | 0) * .3, X1 = x + cos(a) * r1, Z1 = z + sin(a) * r1, g = sol(X1, Z1), s = Math.min(auChemin(X1, Z1), 2) * 5 - r1 - sin(a) * 1.4 - (pris.some(q => Math.hypot(q.x - X1, q.z - Z1) < q.r + .75) || CLES.some(i => Math.hypot(cote(i).p[0] - X1, cote(i).p[2] - Z1) < 1.35) ? 7 : 0) - (cache({ x: X1, z: Z1, r: .75, y, h: 1.8 }) != null ? 6 : 0) + (g != null && Math.abs(g - y) < .6 ? .5 : 0); if (s > b) { b = s; o = [X1, g != null && Math.abs(g - y) < .7 ? g : y - .1, Z1, g == null || Math.abs(g - y) >= .7]; } } return o; };
    if (e === 'volcan') { const p = place(2.05); if (p[3]) quai(X, p, .95, PAL.orange); mob.canons[id] = p; bloc(p[0], p[2], .75, 1.7, 'canon', p[1]); }
    else if (e === 'vague') { const p = place(2.2); mob.soleils[id] = [p[0], p[1] + 1.15, p[2]]; bloc(p[0], p[2], .75, 1.9, 'soleil', p[1]); }
    else if (e === 'pont') mob.trous[id] = [x, y - 2.3, z - .6];
    else { for (const k of [-1, 1]) { const q = [x + .95 * k, y, z - 1.45]; X.pose(PAL.sombre, potier([[.12, 2.3], [.16, 1.2], [.22, .1], [.3, -.1], [.2, -.3]], 10), q, [0, 0, k * .06]); for (let i = 0; i < 4; i++) X.pose(i % 2 ? PAL.rose : PAL.cyan, tore(.2, .045, 12, 5), [q[0] - k * i * .025, y + .5 + i * .5, q[2]], 0, 1, 'n'); feu(X, [q[0] - .13 * k, y + 2.4, q[2]], .26, k > 0 ? '#ff9fe0' : '#9df3ff'); bloc(q[0], q[2], .2, 2.5, 'téléporteur', y - .1); if (sol(q[0], q[2]) == null || y - sol(q[0], q[2]) > .5) X.pose(PAL.metal, potier([[0, -.12], [.45, -.12], [.5, -.2], [.3, -.4]], 14), q); } mob.portes[id] = [x, y + 1.25, z - 1.45]; }
  }
  for (const i of CLES) { const c = cote(i); if (c.quai) quai(X, c.p, .8, SERVICES.includes(i) ? PAL.cyan : PAL.or); }
}
/** Petits habitants qui saluent, au bord du chemin. */
function peupler() {
  const h = hasard(808); let n = 0; for (const i of [1, 6, 8, 11, 14, 18, 22, 25, 30, 33, 35, 37, 41, 45, 47, 51, 54, 57, 63, 80, 81, 86, 88, 91]) { const [x, y, z] = nodes[i].p; for (let e = 0; e < 14; e++) { const a = h() * TAU, r = 1.45 + h() * .5, X = x + cos(a) * r, Z = z + sin(a) * r, g = sol(X, Z); if (g == null || Math.abs(g - y) > .6 || bloque(X, Z, .28) || cache({ x: X, z: Z, r: .28, y: g, h: 1 }) != null) continue; mob.zins.push([X, g, Z, n % 4, Math.atan2(x - X, z - Z) * .35, .74 + h() * .16, 0]); bloc(X, Z, .28, 1, 'zinzin', g); n++; break; } }
}

/* ================================================================ peintures (dessinées une fois) */
const PEINT = [
  { k: 'base', L: 18.4, px: 704, as: ['base'], clair: '#ffffff', fonce: '#7a6cc0' }, { k: 'cristal', L: 16.4, px: 640, as: ['cristal'], clair: '#ffffff', fonce: '#2f8fb8' }, { k: 'jungle', L: 19.2, px: 768, as: ['jungle'], clair: '#f0ffd0', fonce: '#6a2fc0' },
  { k: 'bague', L: 22.6, px: 896, as: ['bague', 'anneau'], clair: '#fffbe8', fonce: '#b8502f' }, { k: 'diner', L: 17.2, px: 640, as: ['diner'], clair: '#ffffff', fonce: '#c23a86' }, { k: 'rocs', cx: -21.3, cz: 6.7, L: 18.8, px: 640, as: ['roc1', 'roc2', 'roc3', 'roc4'], clair: '#ffffff', fonce: '#5a4f92' },
].map(Z => ({ cx: ASTRES[Z.k]?.x, cz: ASTRES[Z.k]?.z, ...Z }));
const peindreSol = Z => (x, w) => {
  const h = hasard(Z.px + Z.L * 10), k = w / Z.L; x.scale(k, k); x.translate(Z.L / 2 - Z.cx, Z.L / 2 - Z.cz); x.lineJoin = x.lineCap = 'round';
  for (const n of Z.as) {
    const an = n === 'anneau', a = an ? { x: ANNEAU.x, z: ANNEAU.z, R: ANNEAU.r1 + .1 } : ASTRES[n], R = a.R, roc = ROC(n), rd = m => [a.x + (h() - .5) * 2 * R * m, a.z + (h() - .5) * 2 * R * m]; x.save(); x.beginPath(); x.arc(a.x, a.z, R * (roc ? .85 : an ? 1 : .975), 0, TAU); if (an) x.arc(a.x, a.z, ANNEAU.r0, 0, TAU, true); x.clip();
    for (let i = 0; i < R * 26; i++) { const [X, Y] = rd(1), r = .12 + h() * h() * .8; x.globalAlpha = i % 2 ? .08 : .05; x.fillStyle = i % 2 ? Z.clair : Z.fonce; x.beginPath(); x.ellipse(X, Y, r, r * (.45 + h() * .5), h() * 3, 0, TAU); x.fill(); }
    if (n === 'base') { x.strokeStyle = '#8f84cc'; for (const [r, l, o] of [[3.1, .07, .5], [3.5, .16, .35]]) { x.globalAlpha = o; x.lineWidth = l; x.beginPath(); x.arc(PAD[0], PAD[1], r, 0, TAU); x.stroke(); } { const [a0, , b0] = nodes[0].p; for (let i = 0; i < 46; i++) { const u = i / 45, X = a0 - 5.5 + u * 11, Y = b0 + 2.1 + 1.5 * sin(u * 7) * .5 + .12 * (i % 2), d = Math.atan2(5.2 * cos(u * 7), 11); x.fillStyle = '#6257ae'; x.globalAlpha = .42; x.beginPath(); x.ellipse(X, Y, .13, .07, d, 0, TAU); x.fill(); } } x.fillStyle = '#6f62b8'; for (let i = 0; i < 26; i++) { const [X, Y] = rd(.9), r = .12 + h() * .3; x.globalAlpha = .22; x.beginPath(); x.arc(X, Y, r, 0, TAU); x.fill(); x.globalAlpha = .5; x.strokeStyle = '#ffffff'; x.lineWidth = .05; x.beginPath(); x.arc(X, Y, r, .3, 2.6); x.stroke(); } }
    if (n === 'cristal') { x.strokeStyle = '#ffffff'; for (let i = 0; i < 46; i++) { let [X, Y] = rd(1), d = h() * TAU; x.globalAlpha = .5; x.lineWidth = .035 + h() * .05; x.beginPath(); x.moveTo(X, Y); for (let j = 0; j < 4; j++) { d += (h() - .5) * 1.6; X += cos(d) * .6; Y += sin(d) * .6; x.lineTo(X, Y); } x.stroke(); } }
    if (n === 'jungle') for (let i = 0; i < 120; i++) { const [X, Y] = rd(1), r = .06 + h() * .16; x.globalAlpha = .55; x.fillStyle = ['#d8ff8a', '#8ff5d0', '#ffb8f0'][i % 3]; x.beginPath(); x.arc(X, Y, r, 0, TAU); x.fill(); x.globalAlpha = .35; x.strokeStyle = '#ffffff'; x.lineWidth = .03; x.beginPath(); x.arc(X, Y, r + .06, 0, TAU); x.stroke(); }
    if (n === 'bague') { x.strokeStyle = '#ffffff'; for (let i = 0; i < 22; i++) { const r = 1 + h() * 5, f = h() * TAU; x.globalAlpha = .28; x.lineWidth = .06 + h() * .1; x.beginPath(); x.arc(a.x, a.z, r, f, f + .4 + h()); x.stroke(); } }
    if (an) { x.strokeStyle = '#ffffff'; for (let i = 0; i < 60; i++) { const r = lerp(ANNEAU.r0, ANNEAU.r1, h()), f = h() * TAU; x.globalAlpha = .4; x.lineWidth = .02 + h() * .05; x.beginPath(); x.arc(a.x, a.z, r, f, f + .15 + h() * .5); x.stroke(); } x.fillStyle = '#ffffff'; x.globalAlpha = .85; for (let i = 0; i < 260; i++) { const r = lerp(ANNEAU.r0, ANNEAU.r1, h()), f = h() * TAU; x.beginPath(); x.arc(a.x + cos(f) * r, a.z + sin(f) * r, .015 + h() * .035, 0, TAU); x.fill(); } }
    if (n === 'diner') { x.save(); x.translate(DINER[0], DINER[1] + 1.7); x.rotate(-.12); for (let i = -9; i < 9; i++) for (let j = 0; j < 7; j++) { x.globalAlpha = .62 * cl(1.5 - Math.abs(i + .5) / 9 - j / 10); x.fillStyle = (i + j) & 1 ? '#ffffff' : '#7a3fa8'; x.fillRect(i * .42, j * .42, .42, .42); } x.restore(); }
    if (roc) { x.strokeStyle = '#6a5fa8'; for (let i = 0; i < 9; i++) { let [X, Y] = rd(.9), d = h() * TAU; x.globalAlpha = .3; x.lineWidth = .05; x.beginPath(); x.moveTo(X, Y); for (let j = 0; j < 4; j++) { d += (h() - .5) * 1.8; X += cos(d) * .4; Y += sin(d) * .4; x.lineTo(X, Y); } x.stroke(); } }
    // ombre douce du chemin et du décor
    x.strokeStyle = x.fillStyle = '#2a1060'; x.beginPath(); for (const [p, q] of segs) { x.moveTo(p[0], p[2]); x.lineTo(q[0], q[2]); } for (const l of [2.5, 2.15, 1.85]) { x.globalAlpha = .05; x.lineWidth = l; x.stroke(); }
    for (const o of pris) if (o.r > .15 && o.h > .2 && Math.abs((sol(o.x, o.z) ?? -99) - o.y) < .3) for (let k = 0; k < 6; k++) { x.globalAlpha = .045; x.beginPath(); x.arc(o.x, o.z, Math.min(o.r, 1.6) * (.7 + k * .13) + .04 + k * .03, 0, TAU); x.fill(); }
    x.restore();
  }
};
/** Le ciel : nébuleuse calculée sur la sphère (aucune couture). Fait en plusieurs fois par `charger`. */
const CIEL = { w: 768, h: 384, y: 0, d: null };
function peindreCiel(lignes) {
  const { w, h } = CIEL, A = [20, 13, 66], B = [54, 28, 128]; CIEL.d ||= new Uint8ClampedArray(w * h * 4);
  for (const fin = Math.min(h, CIEL.y + lignes); CIEL.y < fin; CIEL.y++) for (let i = 0, th = CIEL.y / (h - 1) * PI, st = sin(th), dy = cos(th); i < w; i++) {
    const f = i / (w - 1) * TAU, x = st * cos(f), z = st * sin(f), v = nuages(x * 1.6 + 4, dy * 1.6 + 7, z * 1.6 + 2, 3), a = nuages(x * 2.3 + v * 1.3 + 11, dy * 2.3 + 3, z * 2.3 + 8, 4), b = nuages(x * 2.1 + 21, dy * 2.1 + v * 1.4 + 13, z * 2.1 + 17, 4), c = nuages(x * 3.4 + 31, dy * 3.4 + 5, z * 3.4 + a, 3);
    const m = sst(.5, .74, a), n = sst(.52, .76, b), o = sst(.6, .8, c) * m, s = sst(.5, .3, c) * .35, k = (CIEL.y * w + i) * 4, u = sst(.3, .7, v);
    for (let q = 0; q < 3; q++) CIEL.d[k + q] = (lerp(A[q], B[q], u) + m * [150, 38, 140][q] * .72 + n * [14, 100, 160][q] * .7 + o * [96, 70, 20][q]) * (1 - s); CIEL.d[k + 3] = 255;
  }
}
const ciel = R => R.texture('espace/ciel', CIEL.w, CIEL.h, x => { peindreCiel(CIEL.h); x.putImageData(new ImageData(CIEL.d, CIEL.w, CIEL.h), 0, 0); CIEL.d = null; CIEL.y = 0; });
const flou = R => R.texture('espace/flou', 64, 64, x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.4, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
const SPI = { y: 0, d: null }, SPT = teinte([[.2, '#fffbe0'], [.32, '#ffe07a'], [.46, '#ff9a4a'], [.62, '#ff4fa0'], [.8, '#8a4bff'], [1, '#4a6bff']]);
/** Disque d'accrétion : bras lumineux qui s'enroulent ; peint par bandes, comme le ciel. */
function peindreSpirale(lignes) {
  const w = 512, D = SPI.d ||= new Uint8ClampedArray(w * w * 4);
  for (const fin = Math.min(w, SPI.y + lignes); SPI.y < fin; SPI.y++) for (let i = 0, j = SPI.y; i < w; i++) { const X = (i + .5) / w * 2 - 1, Y = (j + .5) / w * 2 - 1, r = Math.hypot(X, Y); if (r > 1) continue; const f = Math.atan2(Y, X) + 5.2 * Math.log(r + .08), b = .5 + .5 * sin(f * 3), n = nuages(cos(f) * 2.2 + 5, sin(f) * 2.2 + 5, r * 7), a = cl(sst(.17, .25, r) * sst(1, .62, r) * (.35 + .5 * b * n * 1.6 + .5 * sst(.5, .24, r)) + .3 * sst(.5, .75, n) * sst(1, .7, r) * sst(.17, .25, r)), c = SPT(r + (n - .5) * .12), o = (j * w + i) * 4; for (let q = 0; q < 3; q++) D[o + q] = Math.min(255, c[q] * 255 * (.86 + .3 * b * n)); D[o + 3] = a * 255; }
}
const spirale = R => R.texture('espace/spirale', 512, 512, x => { peindreSpirale(512); x.putImageData(new ImageData(SPI.d, 512, 512), 0, 0); SPI.d = null; SPI.y = 0; });
const halo = R => R.texture('espace/halo', 128, 128, x => { const g = x.createRadialGradient(64, 64, 20, 64, 64, 64); for (const [d, a] of [[0, 0], [.28, 0], [.4, .95], [.5, .5], [.72, .14], [1, 0]]) g.addColorStop(d, `rgba(255,255,255,${a})`); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
const eclat = R => R.texture('espace/eclat', 64, 64, x => { x.fillStyle = '#fff'; x.beginPath(); for (let i = 0; i < 8; i++) { const a = i * PI / 4, q = i % 2 ? 4 : 31; x.lineTo(32 + cos(a) * q, 32 + sin(a) * q); } x.fill(); });
const aurore = R => R.texture('espace/aurore', 256, 128, (x, w, hh) => { for (let i = 0; i < w; i++) { const u = i / w, b = .35 + .65 * bruit(u * 26, 3, 1) * (.6 + .8 * bruit(u * 7, 9, 2)), c = mix(mix('#5dffc8', '#5fb8ff', cl(u * 2)), '#ff7ae0', cl(u * 2 - 1)).map(v => v * 255 | 0), bord = sst(0, .12, u) * sst(1, .88, u), g = x.createLinearGradient(0, 0, 0, hh); for (const [d, a] of [[0, 0], [.35, .28], [.78, .95], [.9, .8], [1, 0]]) g.addColorStop(d, `rgba(${c},${a * b * bord})`); x.fillStyle = g; x.fillRect(i, 0, 1, hh); } });
const traine = R => R.texture('espace/traine', 384, 64, (x, w, hh) => { const I = x.createImageData(w, hh); for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) { const u = i / w, v = Math.abs(j / hh * 2 - 1), l = .12 + .8 * u, a = cl(1 - v / l) ** 1.6 * u ** 1.5 * sst(1, .95, u) * (.8 + .3 * sin(j * .9 + u * 5)), o = (j * w + i) * 4; I.data[o] = I.data[o + 1] = I.data[o + 2] = 255; I.data[o + 3] = cl(a) * 255; } x.putImageData(I, 0, 0); });
/** Axes de l'image dans le monde (droite, haut). */
const axes = R => { const f = nrm(moins(vueCam(R).look, vueCam(R).pos)), x = nrm([-f[2], 0, f[0]]); return [x, croix(x, f)]; };
const trait = (x, L, w) => { x.lineWidth = w; x.lineCap = x.lineJoin = 'round'; for (const l of L) { x.beginPath(); l.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.stroke(); } };
const trou = (x, f) => { x.globalCompositeOperation = 'destination-out'; f(); x.globalCompositeOperation = 'source-over'; };
const ICONES = { // mêmes symboles que sur les autres cartes : on ne réapprend rien
  bleu(x) { trait(x, [[[34, 64], [94, 64]], [[64, 34], [64, 94]]], 19); }, rouge(x) { trait(x, [[[34, 64], [94, 64]]], 20); },
  event(x) { x.font = '900 92px -apple-system,"Segoe UI",Roboto,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', 64, 69); },
  chance(x) { for (let i = 0; i < 4; i++) { x.save(); x.translate(64, 60); x.rotate(i * PI / 2 + PI / 4); x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(-34, -20, -20, -46, 0, -32); x.bezierCurveTo(20, -46, 34, -20, 0, 0); x.fill(); x.restore(); } trait(x, [[[64, 62], [76, 104]]], 7); },
  objet(x) { x.fillRect(32, 62, 64, 38); x.fillRect(27, 44, 74, 15); x.beginPath(); x.ellipse(49, 34, 14, 8, .5, 0, 7); x.ellipse(79, 34, 14, 8, -.5, 0, 7); x.fill(); trou(x, () => x.fillRect(59, 44, 10, 60)); },
  baron(x) { x.beginPath(); x.arc(60, 72, 31, 0, 7); x.fill(); trait(x, [[[80, 48], [90, 36], [102, 38]]], 8); trou(x, () => { x.beginPath(); x.arc(49, 68, 6, 0, 7); x.arc(71, 68, 6, 0, 7); x.fill(); x.fillRect(46, 82, 28, 5); }); },
  duel(x) { trait(x, [[[34, 34], [90, 90]], [[94, 34], [38, 90]]], 11); trait(x, [[[72, 96], [96, 72]], [[56, 96], [32, 72]]], 9); },
  depart(x) { x.fillStyle = '#ff5f8f'; x.beginPath(); for (let i = 0; i < 10; i++) { const a = -PI / 2 + i * PI / 5, r = i % 2 ? 22 : 48; x.lineTo(64 + cos(a) * r, 66 + sin(a) * r); } x.fill(); },
  shop(x) { x.fillRect(32, 54, 64, 46); x.lineWidth = 9; x.beginPath(); x.arc(64, 54, 18, PI, 0); x.stroke(); },
  voleur(x) { x.beginPath(); x.ellipse(64, 64, 42, 22, 0, 0, 7); x.fill(); trou(x, () => { x.beginPath(); x.ellipse(46, 64, 10, 8, .3, 0, 7); x.ellipse(82, 64, 10, 8, -.3, 0, 7); x.fill(); }); },
  banque(x) { x.beginPath(); x.moveTo(64, 26); x.lineTo(104, 52); x.lineTo(24, 52); x.fill(); for (const k of [34, 57, 80]) x.fillRect(k, 58, 14, 30); x.fillRect(26, 92, 76, 10); },
};
const icone = (R, k) => R.texture('espace/i' + k, 128, 128, x => { x.shadowColor = 'rgba(30,10,50,.4)'; x.shadowOffsetY = 4; x.shadowBlur = 3; x.fillStyle = x.strokeStyle = ['shop', 'voleur', 'banque'].includes(k) ? '#8a4fd0' : '#ffffff'; ICONES[k](x); });

/* ================================================================ astres lointains, étoiles */
const LOIN = [ // position, rayon, couleurs, anneau
  [[-46, -44, -150], 25, [[0, '#ffb86a'], [.2, '#ffe0a8'], [.36, '#ff8f6a'], [.5, '#ffd08a'], [.66, '#e8648a'], [.82, '#ffb88a'], [1, '#a8478a']], '#ffd9b0'], [[62, -50, -120], 14, [[0, '#8ff0e0'], [.35, '#3fc0d0'], [.6, '#7fe8e0'], [1, '#2a78b8']]], [[8, -30, -168], 7, [[0, '#ffd0f0'], [.5, '#ff9ad5'], [1, '#b85aa8']]],
  [[140, -70, 30], 22, [[0, '#c9a4ff'], [.3, '#8b6cff'], [.55, '#b48cff'], [1, '#5a3fc0']], '#c9f4ff'], [[-140, -60, 40], 17, [[0, '#b6ff9a'], [.4, '#5fd08a'], [.7, '#9be8a0'], [1, '#2f8f7a']]], [[-20, -90, 130], 20, [[0, '#ffe08a'], [.4, '#ff9a5a'], [1, '#c2553a']]],
];
const SOLEIL = [30, -21, -160];
function lointains(X) {
  LOIN.forEach(([c, R, T, an], k) => { const f = teinte(T), g = X.sac(c[0], c[2]), n = 44, m = 30, i0 = [.25, .15, -.1]; const P = []; for (let j = 0; j <= m; j++) { const a = j / m * PI, L = []; for (let i = 0; i <= n; i++) { const b = i / n * TAU, v = [sin(a) * cos(b), cos(a), sin(a) * sin(b)]; L.push([c[0] + v[0] * R, c[1] + v[1] * R, c[2] + v[2] * R]); } P.push(L); } maille(g, P, c, p => { const v = p.map((q, i) => (q - c[i]) / R), h = (v[0] * i0[0] + v[1] + v[2] * i0[1]) * .48 + .5; return f(k % 3 === 0 ? 1 - h + .05 * sin(v[0] * 5 + v[2] * 3 + h * 20) : .15 + .8 * nuages(v[0] * 2 + k * 5, v[1] * 2 + 3, v[2] * 2 + 1)); });
    if (an) { const F = [[1.35, .5], [1.5, 1], [1.62, .72], [1.7, 1], [1.78, .55], [1.95, .92], [2.1, .7]]; X.push(c, [.42, 0, k ? -.35 : .3]); F.forEach(([r, l], i) => i && X.pose(mix('#5a3a8a', an, l), une('lr' + i, () => { const g = vide(), a = F[i - 1][0], b = r; for (let q = 0; q <= 72; q++) { const f = q / 72 * TAU; for (const s of [a, b]) pt(g, [cos(f) * s, 0, sin(f) * s], [0, 1, 0]); if (q) { const e = q * 2; g.idx.push(e - 2, e - 1, e + 1, e - 2, e + 1, e); } } return g; }), V0, 0, R)); X.pop(); } });
}
function etoiles(n0) { // un tiers du ciel étoilé, sur une sphère de rayon 1
  const g = { ...vide(), col: [] }, h = hasard(700 + n0), C = ['#ffffff', '#ffe9b8', '#bfe4ff', '#ffc8ee'].map(rgb);
  for (let i = 0; i < 420; i++) { const y = 1 - 2 * h(), f = h() * TAU, r = Math.sqrt(1 - y * y), d = [r * cos(f), y, r * sin(f)], u = nrm(croix(d, [.1, 1, .2])), v = croix(d, u), gr = i < 26, s = gr ? .008 + h() * .008 : .0013 + h() ** 3 * .0028, k = gr ? 8 : 6, c = C[h() * 4 | 0], i0 = pt(g, d, d, 0, 0, c); for (let q = 0; q < k; q++) { const a = q / k * TAU, l = gr && q % 2 ? s * .16 : s; pt(g, [0, 1, 2].map(j => d[j] + (u[j] * cos(a) + v[j] * sin(a)) * l), d, 0, 0, c); g.idx.push(i0, i0 + 1 + q, i0 + 1 + (q + 1) % k); } }
  return g;
}
const voute = () => { const g = vide(), n = 40, m = 24; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const a = j / m * PI, f = i / n * TAU; pt(g, [sin(a) * cos(f) / 2, cos(a), sin(a) * sin(f)], [0, 1, 0], i / n, j / m); if (i && j) { const q = j * (n + 1) + i; g.idx.push(q - n - 2, q - n - 1, q, q - n - 2, q, q - 1); } } return g; };
const rideau = () => { const g = vide(), n = 40; for (let i = 0; i <= n; i++) { const u = i / n, x = (u - .5) * 60, z = 4 * sin(u * 9) + 2 * sin(u * 21); for (const v of [0, 1]) pt(g, [x / 2, (1 - v) * 20 + 1.6 * sin(u * 13), z], [0, 0, 1], u, v); if (i) { const q = i * 2; g.idx.push(q - 2, q - 1, q + 1, q - 2, q + 1, q); } } return g; };
const tourbillon = une('tourbillon', () => { const g = { ...vide(), col: [] }, h = hasard(66), C = ['#fff3b8', '#ffb86a', '#ff7ad0', '#9df3ff'].map(rgb); for (let i = 0; i < 170; i++) { const r = 1.7 + h() ** .7 * 6.2, f = h() * TAU, s = .03 + h() * .09, y = (h() - .5) * .5 * (1 - r / 9), c = [cos(f) * r, y, sin(f) * r], q = [[s, 0, 0], [0, 0, s * 2.4], [-s, 0, 0], [0, 0, -s * 2.4]].map(v => { const a = -f + .5; return [c[0] + v[0] * cos(a) + v[2] * sin(a), c[1], c[2] - v[0] * sin(a) + v[2] * cos(a)]; }); facette(g, q, [0, 1, 0], C[i % 4]); } return g; });

/* ================================================================ préparation */
let fixe = null, feux = null, voiles = null, loins = null, faites = 0;
const etapes = (() => { let X, L, h, sm; return [
  () => { X = chantier('espace/f', 19); L = chantier('espace/l'); h = hasard(2077); sm = semeur(X, h); for (const k of ['base', 'cristal']) astre(X, k); }, () => { for (const k of ['jungle', 'diner']) astre(X, k); }, () => { for (const k in ASTRES) if (k === 'bague' || ROC(k)) astre(X, k); anneau(X); },
  () => batirBase(X, h, sm), () => batirCristal(X, h, sm), () => batirJungle(X, h, sm), () => { batirBague(X, h, sm); batirDiner(X, h, sm); }, () => { batirRocs(X, h, sm); batirVide(X, h); peupler(); }, () => chemin(X, L),
  () => { fixe = X.finir(); feux = L.finir(); }, () => { const Q = chantier('espace/loin'); lointains(Q); loins = Q.finir(); },
  () => { voiles = PEINT.map(Z => { const g = vide(), uv = p => [(p[0] - Z.cx) / Z.L + .5, (p[2] - Z.cz) / Z.L + .5]; for (const n of Z.as) { const P = n === 'anneau' ? rangsAnneau() : rangs(ASTRES[n], n, ROC(n) ? FRAC.filter(f => f <= .86) : FRAC), k0 = g.pos.length / 3, N = P[0].length; P.forEach((l, j) => l.forEach((p, i) => { pt(g, [p[0], p[1] + .014, p[2]], [0, 1, 0], ...uv(p)); if (i && j) { const q = k0 + j * N + i; g.idx.push(q - N - 1, q - N, q, q - N - 1, q, q - 1); } })); } return g; }); },
]; })();
/** Tout préparer d'un coup (fait au premier dessin si besoin). */
function preparer() { while (faites < etapes.length) etapes[faites++](); }
const textures = R => { for (const Z of PEINT) R.texture('espace/sol' + Z.k, Z.px, Z.px, peindreSol(Z)); };
/** À appeler pendant un écran d'attente : prépare la carte par petits morceaux, sans figer la page. */
const prets = new WeakMap(), charger = R => { if (!prets.has(R)) prets.set(R, prepareTout(R).catch(e => { prets.delete(R); throw e; })); return prets.get(R); };
async function prepareTout(R) {
  const souffle = () => new Promise(f => setTimeout(f, 0));
  while (faites < etapes.length) { etapes[faites++](); await souffle(); }
  while (CIEL.y < CIEL.h) { peindreCiel(24); await souffle(); } ciel(R); await souffle(); while (SPI.y < 512) { peindreSpirale(64); await souffle(); } spirale(R);
  for (const Z of PEINT) { await souffle(); R.texture('espace/sol' + Z.k, Z.px, Z.px, peindreSol(Z)); }
  await souffle(); aurore(R); await souffle(); let k = 0; for (const n in chose) { modele(n, chose[n]); if (++k % 3 === 0) await souffle(); }
}

/* ================================================================ dessin */
const JOUR = { sky: [.62, .6, .9], ground: [.44, .33, .62], sun: [.66, .62, .56], dir: [.5, 1, .55], fog: '#3a2388', near: 900, far: 2400, bg: ['#1a1048', '#3a2388'], shadow: 15 };
const SOIR = { sky: [.5, .5, .95], ground: [.5, .24, .58], sun: [.72, .48, .66], dir: [.75, .9, .5], fog: '#4a1f7a', near: 900, far: 2400, bg: ['#160a3c', '#4a1f7a'], shadow: 15 };
function envSoir(k) { k = cl(k); const o = {}; for (const q in JOUR) o[q] = q === 'bg' ? [0, 1].map(i => mix(JOUR.bg[i], SOIR.bg[i], k)) : typeof JOUR[q] === 'number' ? lerp(JOUR[q], SOIR[q], k) : mix(JOUR[q], SOIR[q], k); return o; }
let souffle = null, loinV = false, voit = () => true; // champ de la caméra, refait à chaque image
function champ(R) {
  const { pos: e, look: l, fov = 50 } = vueCam(R), f = nrm(moins(l, e)), x = nrm([-f[2], 0, f[0]]), y = croix(x, f);
  const tv = Math.tan(fov * PI / 360), th = tv * R.size.w / R.size.h, kv = Math.hypot(1, tv), kh = Math.hypot(1, th);
  voit = (p, r) => { const a = p[0] - e[0], b = p[1] - e[1], c = p[2] - e[2], d = a * f[0] + b * f[1] + c * f[2]; if (d < -r || (r < 1 ? d > (loinV ? 60 : 32) : r < 1.8 && !loinV && d > 42)) return false; /* de très loin, les petits détails ne se voient plus */ return Math.abs(a * x[0] + c * x[2]) < d * th + r * kh && Math.abs(a * y[0] + b * y[1] + c * y[2]) < d * tv + r * kv; };
}
let nuit = 0, T = 0;
const lueur = m => m === 'n' ? lerp(.8, 1, nuit) : m === 'k' ? .42 + .12 * sin(T * 1.8) + .12 * nuit : 0;
/** Pose un modèle ; o = réglages de R.draw en plus (c, a…). */
function met(R, nom, p, r, s, o) { const m = modeles.get(nom) || modele(nom, chose[nom]); R.push({ p, r, s }); for (const q of m) R.draw(R.geo(q.key, () => q.src), q.mat ? { glow: lueur(q.mat), shadow: false, ...o } : o); R.pop(); }
/** Image étendue sur une forme libre : gl3d ne sait habiller que son carré, on le lui remplace le temps d'un appel. */
function tapis(R, key, src, tex, o = {}) { const q = R.quad; R.quad = R.geo(key, src); R.sprite(tex, { s: 1, flat: V0, ...o }); R.quad = q; }
const versD = d => { const [x, y, z] = nrm(d); return [PI / 2 - Math.asin(y), Math.atan2(x, z), 0]; };
/** Comète : tête, chevelure et traîne ; d = direction du vol. */
function comete(R, p, d, s, c = '#9df3ff', c2 = '#fff6d0', a = 1) { const F = flou(R), n = nrm(d), L = s * 9; const [ax, ay] = axes(R), u = n[0] * ax[0] + n[2] * ax[2], w = n[0] * ay[0] + n[1] * ay[1] + n[2] * ay[2], m = Math.hypot(u, w) || 1, dx = [0, 1, 2].map(i => (ax[i] * u + ay[i] * w) / m); R.sprite(traine(R), { p: [0, 1, 2].map(i => p[i] - dx[i] * L * .46), s: L / 6, rot: Math.atan2(w, u), c, a }); R.sprite(F, { p, s: s * 3.2, c, a: .75 * a }); R.draw(R.ball, { p, s: s * .95, c: c2, glow: .9, shadow: false }); }
function zinzin(R, [x, y, z, k, ry, s, assis], i, t, loin) {
  if (!voit([x, y + .45, z], .75)) return; const u = (t * .45 + i * .37) % 1, saute = !assis && u > .8 ? Math.abs(sin((u - .8) * 10 * PI)) * .28 : 0, b = .06 * sin(t * 2.4 + i * 2);
  R.push({ p: [x, y + saute, z], r: [0, ry + .25 * sin(t * .6 + i), b], s: [s * (1 - saute * .2), s * (1 + saute * .35 + .025 * sin(t * 4 + i)), s] }); met(R, 'zin' + k, V0, 0, 1);
  if (!loin) { const h = [.42, .4, .55, .36][k], e = [.27, .3, .2, .36][k], v = sin(t * .5 + i * 1.7) > -.3; met(R, 'bras', [e, h, .04], [0, 0, v ? -.55 + .45 * sin(t * 9 + i) : -2.2], 1, { c: TEINTE[k] }); } R.pop();
}

function draw(R, { t = 0, star = null, near = null, soir = 0 } = {}) {
  loinV = Math.hypot(...moins(vueCam(R).pos, vueCam(R).look)) > 38; preparer(); champ(R); nuit = cl(soir * 1.25); T = t;
  const E = Object.assign(R.env, envSoir(soir)), cam = vueCam(R), loin = loinV, F = flou(R), G = (k, s) => R.geo('espace/' + k, s), D = (g, o) => R.draw(g, o), B = R.ball;
  E.shadow = loin ? 40 : 14; E.at = loin ? [0, 0, -2] : [cam.look[0], cam.look[1], cam.look[2] - 3];
  /* ---- le ciel : nébuleuse, étoiles qui scintillent, astres lointains */
  const S = (cam.far || 260) * .94;
  R.push({ p: cam.pos, r: t * .002, s: S }); tapis(R, 'espace/voute', voute, ciel(R), { bias: -1e9, c: mix('#ffffff', '#ffc6ec', soir) }); for (let k = 0; k < 3; k++) D(G('etoiles' + k, () => etoiles(k)), { s: .97, c: mix('#8f84d8', '#ffffff', .62 + .38 * sin(t * (1.1 + k * .5) + k * 2)), glow: 1, shadow: false }); R.pop();
  for (const q of loins) D(R.geo(q.key, () => q.src), { glow: .12, shadow: false });
  LOIN.forEach(([c, r], i) => voit(c, r * 1.5) && R.sprite(F, { p: c, s: r * 3.3, c: ['#ff9a6a', '#5fe6e0', '#ff9ad5', '#a77bff', '#8ff0a0', '#ffb04d'][i], a: .3, bias: -6e8 }));
  { // le soleil et, aux derniers tours, l'éclipse
    const [x, y, z] = SOLEIL, e = sst(.05, 1, soir), m = [x + 21 * (1 - e), y + 13 * (1 - e), z + 9]; R.sprite(F, { p: SOLEIL, s: 62 + 12 * e + 2 * sin(t), c: mix('#ffc06a', '#ff7ae0', e), a: .55, bias: -5e8 }); D(B, { p: SOLEIL, s: 17, c: mix('#ffe9a0', '#fff6e0', e), glow: 1, shadow: false }); D(B, { p: m, s: 16.4, c: mix('#8f86cc', '#1a0f40', e), glow: .5 * e, shadow: false });
    if (e > .02) { R.sprite(halo(R), { p: [x, y, z + 10], s: 43 + 1.2 * sin(t * 1.3), c: '#fff0d8', a: e, bias: -4e8 }); for (const k of [0, 1]) R.sprite(eclat(R), { p: [x, y, z + 9.5], s: (56 + k * 14) * e, c: k ? '#ff9ae6' : '#ffe6b0', a: .22 * e, rot: t * (k ? -.05 : .07), bias: -4.5e8 }); }
  }
  for (let i = 0; i < (loin ? 4 : 2); i++) { const w = 15 + i * 3, u = ((t + i * 5.3) % w) / w, a = i * 1.9 + Math.floor((t + i * 5.3) / w) * 2.4, d = [cos(a) * .9, -.22, .3 * sin(a)], p = [-20 + 46 * sin(a * 3) + d[0] * (u - .5) * 230, -26 - i * 9 + d[1] * (u - .5) * 60, -95 + 25 * cos(a * 5) + d[2] * u * 60]; if (loin && i > 1) p[2] += 150; comete(R, p, d, 2.4 + i * .4, ['#9df3ff', '#ffd27a', '#ff9ae6', '#b6ff9a'][i], '#ffffff', sst(0, .1, u) * sst(1, .9, u)); }
  if (soir > .03) { // l'aurore cosmique : de grands rideaux derrière la carte, toujours face à la caméra
    const az = Math.atan2(cam.pos[0] - cam.look[0], cam.pos[2] - cam.look[2]); R.push({ p: loin ? [cam.look[0], 0, cam.look[2]] : V0, r: loin ? az : 0 });
    for (const [x, y, z, ry, i, sy, a] of loin ? [[-16, -14, -44, .12, 0, 1.7, 1], [22, -20, -58, -.16, 1, 2.1, .9], [-8, -26, -80, .05, 2, 2.6, .8], [-40, -26, 4, 1.15, 3, 1.2, .55], [42, -26, 4, -1.15, 4, 1.2, .55]] : [[-26, -11, -46, .15, 0, 1.3, .95], [30, -8, -50, -.2, 1, 1.4, .95], [2, -22, -62, 0, 2, 1.8, .8], [-6, -13, -30, .1, 3, .9, .5]]) { R.push({ p: [x + 2 * sin(t * .17 + i), y, z], r: [.06 * sin(t * .3 + i), ry + .05 * sin(t * .23 + i), 0], s: [1, sy * (1 + .14 * sin(t * .6 + i * 2)), 1] }); tapis(R, 'espace/rideau', rideau, aurore(R), { a: a * soir, bias: -3e8 - i * 1e6 }); R.pop(); } R.pop();
  }
  /* ---- le trou noir */
  if (voit(TROUNOIR, 9)) {
    const p = TROUNOIR, tx = spirale(R), b = 1 + .02 * sin(t * 2.1); R.sprite(F, { p: [p[0], p[1] - .6, p[2]], s: 34, c: mix('#b04bff', '#ff4fa0', .5 + .5 * sin(t * .7)), a: .42, bias: -2e8 });
    R.push({ p, r: [.2, 0, .1] }); for (const [s, v, a, y] of [[25, .13, .75, -.14], [18.5, .32, 1, 0]]) R.sprite(tx, { p: [0, y, 0], s: s * b, flat: [-PI / 2, 0, t * v], a, bias: -1e8 + y * 1e6 }); D(G('tourb', () => tourbillon), { r: t * .5, glow: 1, shadow: false }); D(G('tourb', () => tourbillon), { p: [0, .25, 0], r: t * .85 + 2, s: .72, glow: 1, shadow: false }); R.pop();
    D(B, { p, s: 3.5 * b, c: '#07020f', glow: 1, shadow: false }); R.sprite(halo(R), { p, s: 8.6 * b, c: '#ffd9a0', a: .95, bias: 30 }); R.sprite(halo(R), { p, s: 10.4 + .4 * sin(t * 3), c: '#ff7ad0', a: .4, bias: 20 });
    ['chaussette', 'pain', 'tele'].forEach((k, i) => { const u = (t * .045 + i / 3) % 1, r = lerp(8.2, 1.6, u * u), a = i * 2.1 + t * .3 + u * u * 9, s = 1.25 * sst(0, .06, u) * sst(1, .86, u); if (s > .02) met(R, k, [p[0] + cos(a) * r, p[1] + .7 + .2 * sin(t + i) - r * .1 * sin(a) * .4, p[2] + sin(a) * r], [t * .9 + i, t * .7, i], s); });
  }
  /* ---- décor fixe, voiles peints, lumières qui courent */
  for (const q of fixe) if (voit(q.o, q.r)) D(R.geo(q.key, () => q.src), { glow: lueur(q.mat), shadow: !q.mat });
  textures(R); PEINT.forEach((Z, i) => { if (voit([Z.cx, 3, Z.cz], Z.L * .55)) tapis(R, 'espace/voile' + Z.k, () => voiles[i], R.texture('espace/sol' + Z.k, Z.px, Z.px, peindreSol(Z)), { p: V0, bias: -5e6, a: lerp(1, .82, soir) }); });
  for (const q of feux) if (voit(q.o, q.r)) { const u = (t * 1.5 - q.mat[1] / 3) % 1; D(R.geo(q.key, () => q.src), { c: mix(mix('#7d6fd8', '#ff7ae0', nuit), '#fff3a0', sst(.55, 0, u) + sst(.9, 1, u)), glow: 1, shadow: false }); }
  if (loin) for (const [k, c] of [['base', '#b8a8ff'], ['cristal', '#7df0ff'], ['jungle', '#c77bff'], ['bague', '#ffb86a'], ['diner', '#ff8ac8']]) { const a = ASTRES[k]; R.sprite(F, { p: [a.x, a.y - a.b - 2, a.z], s: a.R * 3.5, c, a: .34 + .16 * nuit, bias: -9e7 }); }
  /* ---- symboles des cases */
  const pres = near == null ? [] : [].concat(near);
  for (const c of CASES) { const n = { id: c.id, k: c.k, p: nodes[c.id].p }; if (!voit(n.p, 1.6)) continue;
    const k = rayon(n.id) / .8, i = n.k === 'pass' ? service(n.id) : n.k; if (ICONES[i]) R.sprite(icone(R, i), { p: [n.p[0], n.p[1] + .045, n.p[2]], s: 1.04 * k, flat: [-PI / 2, 0, 0], a: .98 });
    if (pres.includes(n.id)) { const u = (t * .9) % 1; D(R.ring, { p: [n.p[0], n.p[1] + .02, n.p[2]], s: [(1.8 + u * .5) * k, .25, (1.8 + u * .5) * k], c: '#fff2b0', a: .85 * (1 - u), glow: 1, shadow: false }); }
    if (n.id === star) { const q = cote(n.id).p; R.sprite(F, { p: [q[0], q[1] + .06, q[2]], s: 2.8 + .2 * sin(t * 3), flat: [-PI / 2, 0, 0], c: '#ffe27a', a: .85 }); D(G('rai', () => potier([[.75, 4.5], [.4, 0]], 18)), { p: q, c: '#fff0a8', a: .2 + .06 * sin(t * 2.5), glow: 1 }); }
  }
  /* ---- halos des lampes */
  if (!loin || nuit > .1) mob.lampes.forEach((q, i) => { if (voit(q, loin ? 1.1 : .9) && !(loin && i % 2) && (loin || Math.hypot(q[0] - cam.look[0], q[2] - cam.look[2]) < 13)) R.sprite(F, { p: q, s: q[3] * 5.5, c: q[4], a: .3 + .4 * nuit }); });
  vie(R, t, loin, F, D, B);
}

/** Tout ce qui vit : machines, habitants, plantes, visiteurs. */
function vie(R, t, loin, F, D, B) {
  mob.zins.forEach((q, i) => zinzin(R, q, i, t, loin));
  for (const q of mob.pieces) if (voit(q, 1)) D(R.coin, { p: [q[0], q[1] + .1 + .08 * sin(t * 2), q[2]], r: t * 1.4, s: [.95, .95, 1], c: PAL.or, glow: .25 });
  /* base : fusée qui hoquette, parabole, serre, rover, astronaute au bout de son câble */
  { const [x, y, z] = mob.fusee; if (voit([x, y + 3, z], 4)) { const u = (t % 13) / 13, go = u > .62 && u < .9 ? sin((u - .62) / .28 * PI) : 0, pr = u > .5 && u < .92 ? 1 : 0, h = 1.5 * go * go, v = pr ? .025 * sin(t * 47) : 0; met(R, 'fusee', [x + v, y + h, z], [v, .35, v * .6], 1.06); if (pr) { for (let i = 0; i < 4; i++) { const w = (t * 3.4 + i / 4) % 1; D(B, { p: [x + .1 * sin(i * 3 + t * 9), y + h + .35 - w * (.7 + go), z + .1], s: (.72 - w * .5) * (.5 + go * .6), c: mix('#fff0a0', '#ff5a3a', w), glow: 1, shadow: false }); } R.sprite(F, { p: [x, y + h, z + .5], s: 4.4, c: '#ffa04d', a: .5 }); } for (let i = 0; i < 4; i++) { const w = (t * (pr ? .7 : .25) + i / 4) % 1, a = i * 1.05 + .4; R.sprite(F, { p: [x + cos(a) * (.6 + w * (pr ? 2.6 : 1)), y + .15 + w * .7, z + sin(a) * (.6 + w * (pr ? 2.2 : .9))], s: .9 + w * 1.5, c: '#f4f0ff', a: (pr ? .75 : .35) * (1 - w) }); } } }
  if (voit(mob.parabole, 1.4)) met(R, 'parabole', mob.parabole, [0, .8 * sin(t * .4), 0], .95);
  for (const [x, y, z, s] of mob.verres) if (voit([x, y + .8, z], 1.7)) { R.draw(R.geo('espace/verre', () => potier([[0, .5], [.2, .455], [.36, .345], [.46, .19], [.5, 0]], 26)), { p: [x, y, z], s, c: '#c4f6ff', a: .24 + .06 * nuit, glow: .4 }); R.sprite(F, { p: [x - .5, y + 1.1, z + .75], s: 1.1, c: '#ffffff', a: .4 }); }
  { const a = -t * .32, p = [-1.1 + cos(a) * 2, 0, 17.2 + sin(a) * .72]; p[1] = sol(p[0], p[2]) - .02; if (voit(p, .9)) { met(R, 'rover', p, Math.atan2(-sin(a) * -2, -cos(a) * .72) , .78); } }
  { const a = mob.tour, p = [a[0] + 2.5 + .7 * sin(t * .31), a[1] - .9 + .6 * sin(t * .47), a[2] + 2.4 + .6 * cos(t * .37)], d = [a[0] + .5, a[1] + .2, a[2] + .4]; if (voit(p, 3)) { met(R, 'astro', p, [.3 * sin(t * .5), .3 + .7 * sin(t * .23), .5 * sin(t * .41)], 1.05); let q = d; for (let i = 1; i <= 5; i++) { const u = i / 5, r = [lerp(d[0], p[0], u) + .3 * sin(u * 9 + t) * sin(u * PI), lerp(d[1], p[1] + .4, u) + .5 * sin(u * PI) + .14 * sin(t * 1.3 + u * 7) * sin(u * PI), lerp(d[2], p[2] - .3, u)], e = moins(r, q); D(G5(R), { p: [0, 1, 2].map(k => (r[k] + q[k]) / 2), r: versD(e), s: [.07, Math.hypot(...e) + .02, .07], c: PAL.orange }); q = r; } } }
  /* cristaux : cœur qui bat, notes de l'orgue, bulles */
  { const q = mob.coeur; if (voit(q, 3)) { R.sprite(F, { p: q, s: 6.5 + .7 * sin(t * 1.6), c: '#d79aff', a: .28 + .1 * sin(t * 1.6) + .15 * nuit }); for (let i = 0; i < 4; i++) { const u = (t * .22 + i / 4) % 1, a = i * 2.4 + t * .4; R.sprite(eclat(R), { p: [q[0] + cos(a) * (1.2 + .5 * u), q[1] - 1.4 + u * 4, q[2] + sin(a) * 1.2], s: .5 * sin(u * PI), c: '#ffffff', rot: t + i }); } } }
  { const q = mob.orgue; if (voit([q[0], q[1] + 1, q[2]], 2)) { const k = Math.floor(t * 2.5) % 6, u = (t * 2.5) % 1; zinzin(R, [q[0] + 1.75, q[1] - .02, q[2] - .15, 1, -1.1, .85, 0], 3, t, loin); if (!loin) { for (let i = 0; i < 3; i++) { const w = (t * .8 + i / 3) % 1; R.sprite(R.text(i % 2 ? '♪' : '♫', { color: ['#ff9ae6', '#ffe14d', '#7df3ff'][i], stroke: '#3a2388' }), { p: [q[0] - 1 + i * .8 + .2 * sin(t * 3 + i), q[1] + 1.2 + w * 1.3, q[2]], s: .55 * sin(w * PI) + .01 }); } R.sprite(F, { p: [q[0] - 1.05 + k * .42, q[1] + 1.2 - k * .12, q[2] + .1], s: 1.3 * (1 - u) + .1, c: '#ffffff', a: .8 }); } } }
  mob.bulles.forEach(([x, y, z, c], k) => { if (voit([x, y, z], 1.4)) for (let i = 0; i < 4; i++) { const u = (t * .3 + i / 4 + k * .3) % 1, a = i * 2.4; R.draw(B, { p: [x + cos(a) * .6, y + u * u * 1.5, z + sin(a) * .4], s: (.12 + .05 * (i % 3)) * cl((1 - u) * 8), c, a: .75, glow: .7 }); } });
  /* jungle : arbres qui dansent, plantes voraces, spores */
  for (const q of mob.arbres) if (voit([q.p[0], q.p[1] + 1.3 * q.s, q.p[2]], 1.7 * q.s)) { const v = sin(t * 1.4 + q.p[0]) + .4 * sin(t * 3 + q.a); met(R, q.k, q.p, [v * .03, q.a, v * .035], [q.s, q.s * (1 + .02 * sin(t * 2.8 + q.a)), q.s]); }
  mob.gobes.forEach(([x, y, z, a], i) => { if (!voit([x, y + .8, z], 1)) return; const u = (t * .5 + i * .33) % 1, g = u < .7 ? .75 + .1 * sin(t * 3 + i) : Math.abs(cos((u - .7) * 20.9)) * .75, b = .12 * sin(t * 1.3 + i); R.push({ p: [x, y, z], r: [0, a * .15, b], s: .92 }); met(R, 'tige', V0, 0, 1); R.push({ p: [0, 1.02, 0], r: [.25, .2 * sin(t * .7 + i), 0] }); met(R, 'gobe', V0, 0, 1); met(R, 'gobe2', [0, .06, -.3], [-g, 0, 0], 1); R.pop(); R.pop(); });
  { const a = ASTRES.jungle; if (voit([a.x, a.y + 1, a.z], 8) && !loin) for (let i = 0; i < 10; i++) { const p = [a.x + ((i * 5.3) % 15) - 7.5 + .6 * sin(t * .5 + i), a.y + .5 + (t * .16 + i * .23) % 1 * 2.4, a.z + ((i * 7.9) % 15) - 7.5]; if (voit(p, .2)) R.sprite(F, { p, s: .34, c: ['#f4ff8a', '#8affd8', '#ffb0f0'][i % 3], a: .9 * sin(((t * .16 + i * .23) % 1) * PI) }); } }
  for (let i = 0; i < 5; i++) { const p = [[29.8, 5.5, -13], [9.6, 3.6, -14.8], [27.6, 3.4, -1.4], [-29.6, 6, -14.6], [11.2, .4, 8]][i], u = (t * .55 + i * .31) % 1, k = sin(u * PI), q = [p[0] + .8 * sin(t * .2 + i), p[1] + .5 * sin(t * .4 + i) + k * .25, p[2] + .6 * cos(t * .24 + i)], c = ['#ff9ae6', '#8ff2ff', '#c9a4ff', '#ffc98a', '#9dffc8'][i]; if (!voit(q, 1.3)) continue; R.push({ p: q, r: [.1 * sin(t * .5 + i), i, .12 * sin(t * .6 + i)], s: 1.25 }); met(R, 'meduse', V0, 0, [1 - k * .12, 1 + k * .18, 1 - k * .12], { c, glow: .45, shadow: false }); met(R, 'tentac', [0, 0, 0], .1 * sin(t * 2 + i), [1 - k * .2, 1 + k * .25, 1 - k * .2], { c, glow: .5, shadow: false }); R.pop(); R.sprite(F, { p: q, s: 3.2, c, a: .28 + .2 * nuit }); }
  /* le pré : deux vaches regardent la troisième partir */
  if (voit([PRE[0], PRE[1] + 2.5, PRE[2]], 4.5)) {
    const [x, y, z] = PRE, u = (t % 16) / 16, m = u < .45 ? sst(.08, .42, u) : u < .6 ? 1 : 1 - sst(.62, .9, u), S = [x + .25 * sin(t * .8), y + 4.7 + .18 * sin(t * 1.3), z + .2 * cos(t * .7)]; for (const [a, b, r, i] of [[-1, .45, 1.1, 0], [1.05, .5, -.8, 1]]) { met(R, 'vache', [x + a, y - .08, z + b], [-.35 * m * (.7 + .3 * sin(t + i)), r + .15 * sin(t * .7 + i), 0], .72); R.draw(B, { p: [x + a + sin(r) * .34, y + .56, z + b + cos(r) * .34], s: .62, c: '#d8f8ff', a: .26, glow: .5 }); }
    const c = [x + .1 * sin(t * 2), y - .05 + m * 3, z - .35 + .1 * cos(t * 1.7)]; met(R, 'vache', c, [m * .5 * sin(t * 1.4), .6 + m * t * .9 % TAU, m * .4 * sin(t * 1.1)], .72 * (1 - .15 * m)); met(R, 'soucoupe', S, [.07 * sin(t * 1.7), t * .5, .07 * cos(t * 1.4)], 1.15);
    R.draw(R.geo('espace/rayon', () => potier([[.35, 1], [1, 0]], 24)), { p: [S[0], y - .05, S[2]], s: [1.75, S[1] - y - .25, 1.75], c: '#c8ffb0', a: .24 + .05 * sin(t * 9), glow: 1 }); for (let i = 0; i < 2; i++) { const w = (t * .6 + i / 2) % 1; R.draw(R.ring, { p: [S[0], y + w * 4.3, S[2]], s: [3.4 - w * 2.3, .3, 3.4 - w * 2.3], c: '#f0ffd8', a: .55 * sin(w * PI), glow: 1 }); } R.sprite(F, { p: [S[0], y + .1, S[2]], s: 4.4, flat: [-PI / 2, 0, 0], c: '#d8ff9a', a: .5 });
  }
  /* Bague : manège de soucoupes, ballons, robot balayeur */
  if (voit([mob.manege[0], mob.manege[1] + 1.4, mob.manege[2]], 2.6)) { met(R, 'manege', [mob.manege[0], mob.manege[1] - .1 + .07 * sin(t * 2), mob.manege[2]], t * .75); R.sprite(F, { p: [mob.manege[0], mob.manege[1] + 1.2, mob.manege[2] + 1], s: 6.5, c: '#ffb0e0', a: .16 + .25 * nuit }); }
  for (let i = 0; i < 4; i++) { const u = (t * .035 + i / 4) % 1, p = [ANNEAU.x - 5.6 + i * 3.6 + .4 * sin(t * .7 + i), ANNEAU.y + 2 + u * 8, ANNEAU.z - 2 + .4 * cos(t * .5 + i)]; if (voit(p, .7)) { const k = cl(u * 9) * cl((1 - u) * 9); D(B, { p, s: [.72 * k, .88 * k, .72 * k], c: ['#ff5f9e', '#7df3ff', '#ffe14d', '#b6ff5c'][i], glow: .2 }); D(R.cone, { p: [p[0], p[1] - .46 * k, p[2]], s: .13 * k, c: '#ffffff' }); } }
  { const u = t * .12 % 1, s = u < .5 ? u * 4 - 1 : 3 - u * 4, p = [DINER[0] + 1.1 + s * 1.5, 0, DINER[1] + 3.1]; p[1] = sol(p[0], p[2]); if (voit(p, 1)) { const b = sin(t * 5); met(R, 'robot', p, [0, (u < .5 ? .7 : -.7) + .1 * b, .03 * b], .82); R.push({ p, r: (u < .5 ? .7 : -.7) + .1 * b, s: .82 }); met(R, 'balai', [.05 + b * .12, .72, .46], [.32, 0, .3 * b], 1); R.pop(); for (let i = 0; i < 5; i++) { const w = (t * .9 + i / 5) % 1; R.sprite(eclat(R), { p: [p[0] + (u < .5 ? 1 : -1) * (.5 + w * .8) + .1 * sin(i * 3), p[1] + .1 + w * .8, p[2] + .5 + .2 * cos(i * 2)], s: .42 * sin(w * PI), c: '#ffe98a', rot: t * 2 + i }); } } }
  /* diner : enseigne, lait frappé, burger géant, circulation */
  { const q = mob.enseigne, on = Math.floor(t * 1.7) % 7 !== 3 || (t * 13 | 0) % 2; if (voit(q, 2.4)) { R.sprite(R.text('ZINZIN DINER', { color: on ? '#fff6a8' : '#a89a60', stroke: on ? '#ff3f9e' : '#5a2a6a' }), { p: [q[0] - .02, q[1], q[2] + .17], s: .56, flat: [0, .12, 0] }); R.sprite(F, { p: [q[0], q[1], q[2] + .3], s: 5, c: '#ff5fae', a: (.18 + .3 * nuit) * (on ? 1 : .4) }); }
    if (voit([mob.milk[0], mob.milk[1] + 1.3, mob.milk[2]], 1.8)) met(R, 'milk', mob.milk, [.05 * sin(t * 1.4), t * .5, .05 * cos(t * 1.4)], .92); if (voit(mob.burger, 1.2)) met(R, 'burger', [mob.burger[0], mob.burger[1] + .1 * sin(t * 1.6), mob.burger[2]], [.2, t * .8, .1], 1.35); }
  for (let i = 0; i < 4; i++) { const a = -t * .33 + i * 1.57 + .2 * sin(i * 5), p = [DINER[0] + cos(a) * 8.4, 8 + .35 * sin(t * 1.1 + i * 2) + i % 2 * .8, DINER[1] - 1.5 + sin(a) * 6]; if (voit(p, 1.1) && Math.hypot(...moins(p, vueCam(R).pos)) > 11) { met(R, 'auto' + i % 3, p, [0, Math.atan2(sin(a) * 8.4, -cos(a) * 6), .16], .95); R.sprite(F, { p: [p[0], p[1] - .2, p[2]], s: 1.8, c: '#7df3ff', a: .35 }); } }
  /* astéroïdes : cailloux qui flottent, dormeur, satellite, station */
  [[-29.6, 3.5, 5], [-21.4, -1.4, 6], [-12.8, -1.6, 3], [-29, -2, -3.5], [-9, -3, 13], [-23.5, -3.5, 15.5], [27, -4, 2], [12, -5, 13]].forEach((p, i) => { const q = [p[0], p[1] - (i < 1 ? 5 : 0) + .4 * sin(t * .5 + i), p[2]]; if (voit(q, 5)) met(R, 'cailloux' + i % 4, q, [.06 * sin(t * .3 + i), t * .03 * (i % 2 ? 1 : -1) + i, 0], 1); });
  { const p = [DORT[0], DORT[1] + .3 * sin(t * .6), DORT[2]], k = 1 + .025 * sin(t * 1.2); if (voit(p, 3)) { met(R, 'sommeil', p, [.05 * sin(t * .4), .25, .04 * sin(t * .5)], [k, 1 / k, k]); if (!loin) for (let i = 0; i < 3; i++) { const u = (t * .28 + i / 3) % 1; R.sprite(R.text('z', { color: '#ffffff', stroke: '#5b3fd0' }), { p: [p[0] + 1.3 + u * 1.1 + .15 * sin(t * 2 + i), p[1] + 1.4 + u * 2, p[2] + 1], s: (.4 + u * .6) * sin(u * PI) + .01 }); } } }
  { const p = [-13 + 2 * sin(t * .1), 9.4, -27]; if (voit(p, 2)) met(R, 'satellite', p, [.4, t * .2, .5 + .2 * sin(t * .3)], 1); }
  if (voit(STATION, 6.5)) { met(R, 'torestation', STATION, [.42, t * .1, .16], .9); }
  { const a = t * .14, p = [STATION[0] + cos(a) * 9, STATION[1] + 2 + sin(a * 2), STATION[2] + 3 + sin(a) * 4]; if (voit(p, 1.2)) { met(R, 'navette', p, [0, -a, -.3], 1.1); R.sprite(F, { p: [p[0] + sin(a) * 1, p[1], p[2] - cos(a) * 1], s: 1.8, c: '#7df3ff', a: .7 }); } }
  /* au bord des cases événement */
  for (const id in mob.canons) { const p = mob.canons[id]; if (voit([p[0], p[1] + .9, p[2]], 1.3)) { const [ry, rx] = viseur(id, t); met(R, 'affut', p, ry, .9); met(R, 'canon', [p[0], p[1] + .5, p[2]], [rx, ry, 0], .9); R.sprite(F, { p: bouche(id, t), s: 1.3 + .3 * sin(t * 4), c: '#ff9ae6', a: .5 }); } }
  const parti = souffle; souffle = null; for (const id in mob.soleils) { if (id === parti) continue; const p = mob.soleils[id]; if (voit(p, 1.3)) { met(R, 'soleil', [p[0], p[1] + .12 * sin(t * 1.5 + +id), p[2]], [0, cl((nodes[id].p[0] - p[0]) * .25, -.6, .6), .1 * sin(t * 1.1 + +id)], .62 + .015 * sin(t * 3)); R.sprite(F, { p, s: 3.1, c: '#ffc04d', a: .34 }); } }
  for (const id in mob.trous) { const p = mob.trous[id]; if (voit(p, 2.2) && !loin) { R.sprite(spirale(R), { p, s: 4.6 + .2 * sin(t * 2), flat: [-PI / 2 + .12, 0, t * .9], a: .95, bias: -1e6 }); D(B, { p, s: .85, c: '#07020f', glow: 1, shadow: false }); } }
  for (const id in mob.portes) { const p = mob.portes[id]; if (voit(p, 1.5)) { const g = (t * 7 | 0) % 9 === 0 ? .25 : 1; R.sprite(spirale(R), { p, s: 2.1, flat: [0, 0, t * 1.4], c: '#b0fff0', a: .75 * g }); R.sprite(F, { p, s: 2.6, c: '#7df3ff', a: .35 * g }); if (!loin) for (let i = 0; i < 2; i++) { const u = (t * 1.3 + i / 2) % 1; R.sprite(eclat(R), { p: [p[0] + (i ? .85 : -.85) + .2 * sin(t * 23), p[1] + 1.1 - u * .3, p[2] + .2], s: .7 * (1 - u), c: '#fff6a0', rot: t * 9 }); } } }
  { const [x, y, z] = nodes[0].p; if (voit([x, y + 2, z], 3)) { R.sprite(R.text('DÉPART', { color: '#ffffff', stroke: '#ff5f8f' }), { p: [x, y + 2.75, z - 1.14], s: .62, flat: V0 }); for (const k of [0, 1]) met(R, 'fanions' + k, [x, y + 2.2, z - 1.25], [.32 * sin(t * 3 + k * 1.8), 0, 0], 1, { glow: .35 }); } }
  if (nuit > .05 && !loin) { const c = vueCam(R).look; for (let i = 0; i < 14; i++) { const u = (t * (.12 + i % 3 * .03) + i * .137) % 1, p = [c[0] - 5 + (i * 3.7) % 10 + sin(t * .6 + i), c[1] + 5.5 - u * 8, c[2] - 6 + (i * 2.9) % 9]; R.sprite(eclat(R), { p, s: .36 * sin(u * PI), c: ['#ffffff', '#ff9ae6', '#7df3ff'][i % 3], a: .9 * nuit, rot: t + i }); } } // poussière d'étoiles des derniers tours
}
const G5 = R => R.geo('espace/cable', () => tube(.5, .5, 6));
/** Visée du canon posté près de la case id, et sa bouche. */
const viseur = (id, t) => { const p = mob.canons[id], n = nodes[id].p; return [Math.atan2(n[0] - p[0], n[2] - p[2]) + .15 * sin(t * .6), .62 + .06 * sin(t * .9)]; };
const bouche = (id, t) => { const p = mob.canons[id], [ry, rx] = viseur(id, t); return [p[0] + sin(ry) * sin(rx) * 1.45, p[1] + .5 + cos(rx) * 1.45, p[2] + cos(ry) * sin(rx) * 1.45]; };

/* ================================================================ événements */
function gerbe(R, p, u, n = 10, f = 1, c = '#ffffff', g = .8) { if (u <= 0 || u >= 1) return; for (let i = 0; i < n; i++) { const a = i * 2.4, v = (.5 + (i * 37 % 10) / 14) * f; R.draw(i % 3 ? R.ball : R.star, { p: [p[0] + cos(a) * u * v * 1.3, p[1] + .2 + (3.4 * u - 3.6 * u * u) * v * 1.2, p[2] + sin(a) * u * v * 1.3], r: [0, 0, u * 9 + i], s: (i % 3 ? .24 : .4) * f ** .5 * (1 - u), c, glow: g, shadow: false }); } }
const onde = (R, p, u, r, c = '#ffffff') => { if (u > 0 && u < 1) R.draw(R.ring, { p: [p[0], p[1] + .08, p[2]], s: [.4 + u * r, .3 * (1 - u) + .05, .4 + u * r], c, a: .9 * (1 - u), glow: .9 }); };
/** n pièces qui tombent en pluie autour de p ou partent de `de`. */
function pluie(R, p, u, n, de) { for (let i = 0; i < n; i++) { const w = cl(u * 1.5 - i / n * .5), a = i * 2.4, r = .5 + (i * 53 % 10) / 8, q = [p[0] + cos(a) * r, p[1] + .25, p[2] + sin(a) * r * .8]; if (w <= 0 || w >= 1) continue; const k = Math.min(1, w / .7), reb = w > .7 ? Math.abs(sin((w - .7) / .3 * PI)) * .5 : 0, s = .42 * cl((1 - w) * 6), o = de || [q[0] + 2.5, q[1] + 7, q[2] - 2]; R.draw(R.coin, { p: [lerp(o[0], q[0], k), lerp(o[1], q[1], de ? k : k * k) + (de ? sin(k * PI) * 3 : 0) + reb, lerp(o[2], q[2], k)], r: [0, u * 14 + i, 0], s, c: PAL.or, glow: .4 }); } }
const plusPres = (o, p) => { let m = 1e9, r = null; for (const id in o) { const q = nodes[id].p, d = Math.hypot(q[0] - p[0], q[2] - p[2]); if (d < m) { m = d; r = id; } } return m < 5 ? r : null; };

const dureeEvent = { volcan: 3.2, pont: 3.2, vague: 3, tornade: 3.2 };
/** u de 0 à 1 ; info = { p, to, i } : i = 1 mésaventure (la personne part vers `to` de u = .35 à .85), i = 0 bonne surprise. */
function playEvent(R, nom, u, { p = nodes[0].p, to, i = 1, t = T } = {}) {
  preparer(); to ||= p; const v = cl((u - .35) / .5), F = flou(R), S = (a, b) => cl((u - a) / (b - a)), P = [0, 1, 2].map(k => lerp(p[k], to[k], v)), arc = w => [lerp(p[0], to[0], w), lerp(p[1], to[1], w) + sin(w * PI) * 3, lerp(p[2], to[2], w)];
  if (nom === 'volcan') { // canon à comètes
    const id = plusPres(mob.canons, p), b = id ? bouche(id, t) : [p[0] - 1.6, p[1] + 1.6, p[2] - 1.2], ch = S(0, .22), tir = S(.22, .4);
    if (ch < 1) { for (let k = 0; k < 10; k++) { const w = (u * 7 + k / 10) % 1, a = k * 2.4 + u * 9, r = 1.9 * (1 - w); R.sprite(eclat(R), { p: [b[0] + cos(a) * r, b[1] + sin(a * 1.3) * r * .8, b[2] + sin(a) * r], s: .55 * w * ch, c: k % 2 ? '#9df3ff' : '#ffe27a', rot: a }); } R.sprite(F, { p: b, s: .5 + 3 * ch, c: '#9df3ff', a: .9 * ch }); R.draw(R.ball, { p: b, s: (.95 + .12 * sin(u * 120)) * ch, c: '#ffe14d', glow: .8, shadow: false }); R.draw(R.star, { p: [b[0], b[1], b[2] + .5 * ch], r: [0, 0, u * 22], s: 1.1 * ch, c: '#ff7ad0', glow: .7, shadow: false }); for (let k = 0; k < 3; k++) { const w = (u * 9 + k / 3) % 1; R.draw(R.ring, { p: b, r: [.6, 0, 0], s: [3.2 * (1 - w) + .3, .3, 3.2 * (1 - w) + .3], c: k % 2 ? '#7d4bff' : '#ff5fae', a: .85 * w * ch, glow: .9 }); } }
    if (tir > 0 && tir < 1) { R.sprite(F, { p: b, s: 6.5 * (1 - tir), c: '#fff0a0', a: 1 - tir }); R.sprite(eclat(R), { p: b, s: 8 * sin(tir * PI) ** .5, c: '#fff3a0', a: 1 - tir, rot: tir * 2 }); gerbe(R, b, tir, 12, 1.5, '#ffb04d'); for (let k = 0; k < 7; k++) R.sprite(F, { p: [b[0] + cos(k) * tir * 1.6, b[1] + tir * (1 + k % 3 * .4), b[2] + sin(k * 1.7) * tir * 1.4], s: 1.3 + tir, c: '#e6deff', a: .7 * (1 - tir) }); }
    if (i) {
      if (v > 0 && v < 1) { const q = arc(v), a = arc(Math.min(1, v + .03)), d = moins(a, q); comete(R, [q[0], q[1] + .7, q[2]], Math.hypot(...d) > .01 ? d : [0, 1, 0], 1.05, '#ff7ad0', '#ffd84d', .95); for (let k = 1; k < 9; k++) { const w = v - k * .035; if (w > 0) { const e = arc(w); R.draw(R.star, { p: [e[0] + .3 * sin(k * 5), e[1] + .7 + .3 * cos(k * 3), e[2]], r: [0, 0, u * 14 + k], s: .5 - k * .045, c: ['#ffe14d', '#9df3ff', '#ff9ae6'][k % 3], glow: .9, shadow: false }); } } }
      onde(R, p, S(.33, .6), 4, '#9df3ff'); gerbe(R, p, S(.33, .62), 12, 1.4, '#ffe27a'); onde(R, to, S(.84, 1), 4.2, '#ff9ae6'); onde(R, to, S(.88, 1), 2.8, '#ffe27a'); gerbe(R, to, S(.84, 1), 16, 1.5, '#ffe27a');
      for (let k = 0; k < 5; k++) { const w = cl(u * 1.9 - .5 - k * .14); if (w > 0 && w < .6) { const m = w / .6, q = [p[0] + (k - 2) * 1.5, p[1], p[2] - 1.8 - k % 2]; comete(R, [q[0] + 4 * (1 - m), q[1] + 7 * (1 - m), q[2] - 2 * (1 - m)], [-4, -7, 2], .34, ['#9df3ff', '#ffd27a', '#ff9ae6'][k % 3], '#ffffff', .9); } else if (w >= .6) gerbe(R, [p[0] + (k - 2) * 1.5, p[1], p[2] - 1.8 - k % 2], (w - .6) / .4, 5, .8, '#ffe9a0'); }
    } else { for (let k = 0; k < 7; k++) { const w = S(.24 + k * .06, .6 + k * .06); if (w > 0 && w < 1) { const q = [p[0] + (k % 3 - 1) * 1.4, p[1] + .3, p[2] + (k % 2) * .9 - .5], a = [b[0], b[1], b[2]], e = x => [lerp(a[0], q[0], x), lerp(a[1], q[1], x) + sin(x * PI) * 4.6, lerp(a[2], q[2], x)], c = e(w), d = moins(e(Math.min(1, w + .04)), c); comete(R, c, d, .46, '#ffc02e', '#ffe14d', 1); } gerbe(R, [p[0] + (k % 3 - 1) * 1.4, p[1], p[2] + (k % 2) * .9 - .5], S(.6 + k * .06, .8 + k * .06), 5, .9, '#ffe27a'); } pluie(R, p, S(.36, 1), 26); R.sprite(F, { p: [p[0], p[1] + 1, p[2]], s: 5, c: '#ffe27a', a: .5 * sin(S(.3, 1) * PI) }); }
  } else if (nom === 'pont') { // trou noir
    const tx = spirale(R), disque = (q, s, a = 1, inc = 0) => { if (s <= .02) return; R.sprite(F, { p: q, s: s * 1.5, c: '#b04bff', a: .55 * a, bias: -30 }); R.sprite(tx, { p: q, s, flat: [-PI / 2 + inc, 0, u * 16], a, bias: 1 }); R.sprite(tx, { p: [q[0], q[1] + .04, q[2]], s: s * .66, flat: [-PI / 2 + inc, 0, u * 27], a, bias: 2 }); R.draw(R.ball, { p: q, s: [s * .27, s * (inc ? .27 : .05), s * .27], c: '#07020f', glow: 1, shadow: false }); };
    if (i) {
      const o = Math.min(S(0, .26), 1 - S(.6, .74)), o2 = Math.min(S(.62, .8), 1 - S(.93, 1)); disque([p[0], p[1] + .1, p[2]], 6.2 * sst(0, 1, o)); disque([to[0], to[1] + .1, to[2]], 5 * sst(0, 1, o2));
      if (o > 0) for (let k = 0; k < 16; k++) { const w = (u * 3.2 + k / 16) % 1, r = 3.6 * (1 - w) * o, a = k * 2.4 + w * 7 + u * 5; R.draw(k % 4 ? R.star : R.coin, { p: [p[0] + cos(a) * r, p[1] + .3 + 1.5 * (1 - w) * sin(w * PI), p[2] + sin(a) * r], r: [u * 9 + k, a, 0], s: .36 * (1 - w * .7) * o, c: k % 4 ? ['#9df3ff', '#ff9ae6', '#fff3b8'][k % 3] : PAL.or, glow: .7, shadow: false }); }
      for (let k = 0; k < 4; k++) { const w = (u * 4 + k / 4) % 1; if (o > .3) R.draw(R.ring, { p: [p[0], p[1] + .2 + (1 - w) * 1.8, p[2]], s: [3.2 * (1 - w) + .3, .12, 3.2 * (1 - w) + .3], c: '#c9a4ff', a: .7 * sin(w * PI) * o, glow: 1 }); }
      if (v > 0 && v < 1) for (let k = 0; k < 8; k++) { const e = arc(cl(v - k * .025)); R.sprite(F, { p: [e[0] + .3 * sin(k * 2 + u * 20), e[1] + .8, e[2] + .3 * cos(k * 3)], s: 1.7 - k * .15, c: k % 2 ? '#ff7ad0' : '#8a4bff', a: .7 }); }
      onde(R, to, S(.84, 1), 4, '#c9a4ff'); gerbe(R, to, S(.84, 1), 14, 1.4, '#e0c4ff');
    } else {
      const g = S(0, .3), e = S(.4, .5), tr = g >= 1 && e <= 0 ? .1 * sin(u * 190) : 0, q = [p[0] + tr, p[1] + 2.6 + tr, p[2] - 1.8], s = 3.9 * sst(0, 1, g) * (1 + .4 * sin(e * PI)) * (1 - S(.86, 1)); disque(q, s, 1, 1.05);
      for (const k of [-1, 1]) if (s > 1) { R.draw(R.ball, { p: [q[0] + .26 * k, q[1] + .42, q[2] + .55], s: [.36, e > 0 && e < 1 ? .1 : .4, .2], c: '#ffffff', glow: .6, shadow: false }); if (!(e > 0 && e < 1)) R.draw(R.ball, { p: [q[0] + .26 * k, q[1] + .38, q[2] + .67], s: [.17, .2, .1], c: '#2a1060', glow: 1, shadow: false }); }
      if (e > 0) { for (let k = 0; k < 14; k++) { const w = S(.42 + k * .008, .8 + k * .008), a = (k * 53 % 14) / 14 * 5 - 2.5; if (w > 0 && w < 1) R.draw(R.ball, { p: [q[0] + a * w, q[1] - .1 - w * w * 2.6 + w * .8, q[2] + w * (2.2 + k % 3)], s: [.3 * (1 - w * .5), .3 * (1 - w * .3), .42 * (1 - w * .5)], c: ['#a5f27c', '#7fe04f', '#d4ff9a'][k % 3], a: .9, glow: .5 }); } R.sprite(eclat(R), { p: [q[0], q[1], q[2] + .8], s: 5 * sin(S(.4, .62) * PI), c: '#ffffff', a: .8 }); pluie(R, p, S(.42, 1), 14, [q[0], q[1], q[2] + .5]); }
    }
  } else if (nom === 'vague') { // vent solaire
    const id = souffle = plusPres(mob.soleils, p), q0 = id ? mob.soleils[id] : [p[0] - 2.4, p[1] + 1.4, p[2] - .8], g = sst(0, .2, u) * (1 - sst(.88, 1, u)), go = S(.2, .32), sf = go * (1 - S(.82, .94)), q = [q0[0] + (q0[0] - p[0]) * .45 * g, q0[1] + 1.15 * g, q0[2] - 1.1 * g], d = nrm(i && Math.hypot(to[0] - p[0], to[2] - p[2]) > .1 ? [to[0] - p[0], 0, to[2] - p[2]] : [p[0] - q[0], 0, p[2] - q[2]]), l = [-d[2], 0, d[0]];
    R.push({ p: q, r: [0, cl(Math.atan2(p[0] - q[0], p[2] - q[2]), -.9, .9), .08 * sin(u * 60) * sf], s: (.62 + .75 * g) * (1 + .13 * sin(cl(u / .24) * PI) + .03 * sin(u * 70) * sf) }); met(R, 'soleil', V0, 0, 1); R.pop(); R.sprite(F, { p: q, s: 5.5 * g + .1, c: '#ffb03a', a: .7 * g }); for (let k = 0; k < 8; k++) R.draw(R.cone, { p: [q[0] + cos(k * .785 + u * 3) * 1.7 * g, q[1] + sin(k * .785 + u * 3) * 1.7 * g, q[2] - .2], r: [0, 0, k * .785 + u * 3 - PI / 2], s: [.24 * g, .5 * g, .1], c: '#ffe27a', glow: 1, shadow: false, a: .9 });
    if (sf > 0) {
      for (let k = 0; k < 22; k++) { const w = (u * 4.4 + k * .618) % 1, e = ((k * 37) % 22 / 11 - 1) * 2.1, h = .3 + (k * 29 % 22) / 22 * 2.4, m = -4 + w * 9, L = 1.2 + k % 4 * .5; R.draw(R.ball, { p: [P[0] + d[0] * m + l[0] * e, P[1] + h + .2 * sin(w * 9 + k), P[2] + d[2] * m + l[2] * e], r: [0, Math.atan2(d[0], d[2]), 0], s: [.09, .09, L], c: ['#ffe27a', '#ffb04d', '#ff8ac0', '#fff6d0'][k % 4], a: .85 * sin(w * PI) * sf, glow: 1 }); }
      for (let k = 0; k < 8; k++) { const w = (u * 3 + k / 8) % 1, m = -3 + w * 7; R.sprite(F, { p: [P[0] + d[0] * m + l[0] * sin(k * 2.4) * 1.6, P[1] + .8 + .7 * sin(k * 1.7), P[2] + d[2] * m + l[2] * sin(k * 2.4) * 1.6], s: 2.2, c: k % 2 ? '#ffb04d' : '#ff8ac0', a: .42 * sin(w * PI) * sf }); if (k < 6) R.sprite(eclat(R), { p: [P[0] + d[0] * (m + 1) + l[0] * cos(k * 3) * 1.5, P[1] + .5 + k % 4 * .5, P[2] + d[2] * (m + 1) + l[2] * cos(k * 3) * 1.5], s: .7 * sin(w * PI), c: '#ffffff', rot: u * 20 + k }); }
    }
    if (i) { onde(R, to, S(.84, 1), 3.8, '#ffd27a'); gerbe(R, to, S(.84, 1), 12, 1.2, '#ffe27a'); } else { pluie(R, p, S(.32, 1), 16, [q[0], q[1] + .4, q[2] + .5]); R.sprite(F, { p: [p[0], p[1] + 1, p[2]], s: 4, c: '#ffe27a', a: .4 * sin(S(.3, 1) * PI) }); }
  } else if (nom === 'tornade') { // téléporteur en panne
    const col = (q, k, s) => { if (k <= 0) return; const e = (u * 40 | 0) % 5 === 0 ? .4 : 1; R.draw(R.geo('espace/colonne', () => tube(.5, .5, 26)), { p: [q[0], q[1] + 2.4 * k, q[2]], s: [2.1, 4.8 * k, 2.1], c: '#8ffcff', a: .26 * e, glow: 1 }); R.sprite(F, { p: [q[0], q[1] + .1, q[2]], s: 4.6 * k, flat: [-PI / 2, 0, 0], c: '#7df3ff', a: .9 * e }); R.sprite(F, { p: [q[0], q[1] + 1.4, q[2]], s: 5 * k, c: s > 0 ? '#ff7ad0' : '#7df3ff', a: .32 * e });
      for (let n = 0; n < 5; n++) { const w = (u * 3.4 + n / 5) % 1, y = s > 0 ? w : 1 - w; R.draw(R.ring, { p: [q[0] + .12 * sin(u * 90 + n * 2), q[1] + .1 + y * 4.2 * k, q[2]], s: [2.5, .5, 2.5], c: n % 2 ? PAL.rose : PAL.cyan, a: .95 * sin(w * PI) * k, glow: 1 }); }
      for (let n = 0; n < 12; n++) { const w = (u * 2.6 + n * .37) % 1, a = n * 2.4 + u * 6, z = Math.floor(u * 26 + n * 1.7) % 3; R.draw(R.box, { p: [q[0] + cos(a) * (.8 + .35 * z), q[1] + .2 + w * 3.8 * k, q[2] + sin(a) * (.8 + .35 * z)], s: [.34 - z * .08, .14 + z * .08, .16], c: ['#ff5f9e', '#7df3ff', '#ffe14d', '#b6ff5c'][n % 4], glow: .9, shadow: false }); } };
    const k = sst(0, .2, u) * (1 - sst(.8, .97, u)); col(p, k, 1); if (Math.hypot(...moins(to, p)) > .5) col(to, k, -1);
    for (let n = 0; n < 6; n++) { const w = (u * 5 + n / 6) % 1, a = n * 2.1 + Math.floor(u * 5 + n / 6) * 1.3; R.sprite(eclat(R), { p: [p[0] + cos(a) * 1.7, p[1] + .5 + n % 3 * .9, p[2] + sin(a) * 1.2], s: 1.5 * (1 - w) * k, c: n % 2 ? '#fff6a0' : '#ffffff', rot: w * 5 }); }
    const f = S(.46, .6); if (f > 0 && f < 1) for (const q of [p, to]) { R.sprite(F, { p: [q[0], q[1] + 1.2, q[2]], s: 8 * sin(f * PI), c: '#ffffff', a: .85 * (1 - f) }); } onde(R, p, S(.5, .8), 4.4, '#7df3ff'); onde(R, to, S(.82, 1), 4, '#ff9ae6'); gerbe(R, to, S(.82, 1), 12, 1.2, '#9df3ff');
  }
}

/** Places de n personnages sur une case : en quinconce, pour que personne n'en cache un autre. */
const RANGS = [[], [[0, 0]], [[-.45, .05], [.45, .05]], [[-.45, .3], [.45, .3], [0, -.4]], [[-.4, .36], [.4, .36], [-.74, -.34], [.74, -.34]]];
function slots(id, n) { const [x, y, z] = nodes[id].p, k = nodes[id].k === 'depart' ? 1.3 : 1; return RANGS[cl(n | 0, 0, 4)].map(([a, b]) => [x + a * k, y, z + b * k]); }
/** Pour les essais : le décor laisse-t-il le chemin, les places et la vue libres ? */
function controle() {
  const sur = [], vue2 = [], place = [], noms = {};
  for (const o of pris) { const n = o.nom || 'semis', d = auChemin(o.x, o.z); noms[n] = (noms[n] || 0) + 1; if (d < o.r + .5) sur.push(`${n} ${d.toFixed(2)}`); const c = cache(o); if (c != null) vue2.push(`${n}(${o.x.toFixed(1)},${o.z.toFixed(1)}) cache ${c}`); }
  const pris1 = (p, r) => pris.find(o => Math.hypot(o.x - p[0], o.z - p[2]) < o.r + r && o.h > .15);
  for (const n of CASES) for (let k = 1; k <= 4; k++) for (const p of slots(n.id, k).map(p => p.map((v, i) => nodes[n.id].p[i] + (v - nodes[n.id].p[i]) / ECHELLE))) { const o = pris1(p, .33); if (o) place.push(`case ${n.id} : ${o.nom}`); }
  for (const i of CLES) { const c = cote(i), o = pris1(c.p, .33); if (o) place.push(`côté ${i} : ${o.nom}`); if (auChemin(c.p[0], c.p[2]) < 1.1) place.push(`côté ${i} à ${auChemin(c.p[0], c.p[2]).toFixed(2)} du chemin`); }
  return { decor: noms, habitants: mob.zins.length, surChemin: sur, cachent: vue2, places: [...new Set(place)], quais: CLES.filter(i => cote(i).quai), triangles: fixe.reduce((s, q) => s + q.src.idx.length / 3, 0) | 0, formes: fixe.length };
}

export const ILES = [reduit({ id: plan.id, env: { ...JOUR }, envSoir, view, vue, slots, cote, pas, draw, playEvent, dureeEvent, preparer, charger, controle, camera: c => { camD = c; } }, plan, fin)];
