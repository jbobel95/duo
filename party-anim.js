// party-anim.js — Duo Party : tout ce qui bouge et n'est pas le décor (personnages, dé, étoile, pièces, roue, cérémonie…).
// Fonctions SANS état : on leur donne le temps, elles dessinent. À appeler entre R.begin() et R.end(), hors de tout R.push.
// t = secondes qui avancent sans cesse · u = 0..1 (avancement de la scène, durée conseillée dans DUREE) · p = [x,y,z] au sol · ry = direction (0 = vers +z)
//
//   w = 'a'|'b' ou robots 'c'|'d'. Si un personnage est choisi (skin[w] de gl3d.js), c'est lui qui est dessiné partout.
//   drawHero(R, { …mêmes paramètres que drawPerso, mood, jump, act, land, vy })
//        mood 'joie'|'triste'|'peur'|'fier'|'colere'|'amour'|null · jump hauteur des pieds au-dessus de p · land secondes depuis l'atterrissage (écrasement + poussière) · vy vitesse verticale (étirement)
//        act 'bravo' (applaudit) | 'pleure' | 'tourne' | 'salut' | 'porte' (bras levés, porte quelque chose) | 'frappe' (saute les poings en l'air, vers le dé) | 'pense'
//   saut(u, h = .7) → { k, jump, sq, vy }     un pas de case à case : k = avancement horizontal 0..1 ; donner jump, sq, vy à drawHero
//   drawDe(R, { p, t, n, kind, hit, max })    p = centre du dé (≈ 2,9 au-dessus du sol) ; kind 'normal'|'double'|'triple'|'pipe'|'tortue' ; double et triple dessinent 2 et 3 dés côte à côte
//        n : null (tourne) | nombre | [n1, n2…] (null dans le tableau = ce dé tourne encore) · hit : null | s depuis la frappe | [h1, h2…]
//   drawEtoile(R, { p, t, got, s, a })        p = sol sous l'étoile ; got = s depuis qu'elle est prise (elle part en vrille) ou null
//   sceneEtoile(R, { u, p, w, face, ry })     achat : dessine AUSSI la personne ; DUREE.etoile
//   sceneDeplace(R, { u, from, to })          l'étoile s'envole et se repose ; posDeplace({ u, from, to }) → où elle est (pour la caméra)
//   drawPieces(R, { p, t0, t, n, to, label }) n > 0 jaillissent puis rentrent dans la personne ; n < 0 s'éparpillent ; to = [x,y,z] : volent vers quelqu'un ; label false = sans « +3 »
//   drawFleche(R, { p, dir, t, on, l, e })    dir = angle (0 = vers +z) ; on = choisie ; l = petit texte (« 12 »), e = emoji devant (« ⭐ »)
//   drawBaron(R, { p, ry, t, mood, talk, s })     mood 'rire'|'colere'|'triste'|'surpris'|'prout'|null ; talk = il parle
//   drawVoleur(R, { p, ry, t, mood, talk, s })    mood 'vole'|'content'|'triste'|null
//   drawMarchand(R, { p, ry, t, mood, talk, s })  mood 'content'|'triste'|'salut'|null
//   camBoutique({ v, n, h, m, t, bas }) → caméra · drawBoutique(R, { t, t0, tc, sel, items: [{ id, p, no }], h, m })  la boutique, sur le plateau : objets en éventail, prix, achat
//   prepare(R, i) → fabrique la i-ème grosse forme (une par image pendant l'accueil : i = 0, 1, 2… tant qu'elle renvoie vrai) ; évite un à-coup à la première apparition
//   camEtoile({ u, p, ry }) → caméra conseillée pour sceneEtoile (à placer dans la direction ry, dégagée)
//   drawPiege(R, { p, t, w, snap })           w = qui l'a posé ; snap = s depuis qu'il s'est refermé
//   drawObjet(R, { id, p, t, s })             p = centre ; id 'double'|'triple'|'pipe'|'tortue'|'piege'|'gant'|'sifflet'|'fusee'|'piece'|'etoile'
//   sceneRoue(R, { u, items:[{ e, l, c }], i, p, ry, s, t })  s'arrête sur i ; p = pied de la roue ; camRoue({ p, ry, s }) → caméra
//   scenePodium(R, { t, players: [{ w, face, stars, coins, rank, dance }], step, ts, w, l, e, win })   2 à 4 personnes ; R.env = ENV_PODIUM et R.cam = camPodium({ mêmes paramètres }) avant R.begin()
//        stars = étoiles AVANT le bonus en cours (la scène ajoute la nouvelle) · ts = s depuis le début du step · win = lettres de qui gagne ('a', 'bc'…), sinon rank === 1 · dance(R, o) facultatif (poseVictoire)
//        step 'entree' | 'suspense' (roulement de tambour) | 'bonus' (une étoile tombe vers w = 'a', 'ab', 'acd'… ; e, l = emoji et titre du bonus) | 'compte' (rank absent) | 'final'
//   particules : poussiere(R,{p,k,s,n}) eclats(R,{p,k,c,n,s}) etincelles(R,{p,t,n,s}) onde(R,{p,k,s,c}) confettis(R,{p,t,n,s}) artifice(R,{p,k,c,s}) rayons(R,{p,t,s,c,a}) avec k = 0..1 avancement
import { TEAM, mix, rgb, skin } from './gl3d.js';

export const DUREE = { boutique: 1.9, de: 1.1, etoile: 4, deplace: 3.4, pieces: 1.5, piege: .9, roue: 4.6, entree: 2.6, suspense: 1.8, bonus: 3, compte: 2.4, final: 6 };
export const OBJETS = ['double', 'triple', 'pipe', 'tortue', 'piege', 'gant', 'sifflet', 'fusee'];

/* ================================================================ petits calculs */
const PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, exp = Math.exp;
const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), seg = (u, a, b) => cl((u - a) / (b - a)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = x => x * x * (3 - 2 * x), bell = x => sin(PI * cl(x)), outC = x => 1 - (1 - x) ** 3, inC = x => x * x * x;
const back = (x, k = 1.9) => x <= 0 ? 0 : 1 + (k + 1) * (x - 1) ** 3 + k * (x - 1) ** 2; // arrive en dépassant un peu
const boing = x => x <= 0 ? 0 : x >= 1 ? 1 : 1 - exp(-6.5 * x) * cos(x * 17); // élastique
const H = (i, k = 0) => { const x = sin(i * 127.1 + k * 311.7 + 7.3) * 43758.5453; return x - Math.floor(x); }; // hasard fixe
const V = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], add = (p, x, y = 0, z = 0) => [p[0] + x, p[1] + y, p[2] + z];
const wrap = a => { a = (a + PI) % TAU; return (a < 0 ? a + TAU : a) - PI; };
const nrm = v => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
/** Tourne v comme le ferait R.push({ r }) (Ry · Rx · Rz). */
function turn([x, y, z], [a, b, c]) {
  [x, y] = [x * cos(c) - y * sin(c), x * sin(c) + y * cos(c)]; [y, z] = [y * cos(a) - z * sin(a), y * sin(a) + z * cos(a)];
  return [x * cos(b) + z * sin(b), y, z * cos(b) - x * sin(b)];
}
/** Direction de p vers la caméra : [inclinaison, angle]. */
const toCam = (R, p) => { const c = R.cam.pos, x = c[0] - p[0], y = c[1] - p[1], z = c[2] - p[2]; return [-Math.atan2(y, Math.hypot(x, z)), Math.atan2(x, z)]; };

/* ================================================================ formes */
const GOLD = '#ffc52e', GOLD2 = '#ffe58a', WHITE = '#fffaf0', DARK = '#2a1c3a';
/** Normales douces calculées à partir des faces. */
function soft(pos, idx) {
  const nor = new Array(pos.length).fill(0);
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], u = [0, 1, 2].map(k => pos[b + k] - pos[a + k]), v = [0, 1, 2].map(k => pos[c + k] - pos[a + k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const q of [a, b, c]) for (let k = 0; k < 3; k++) nor[q + k] += n[k];
  }
  for (let i = 0; i < nor.length; i += 3) { const n = nrm([nor[i], nor[i + 1], nor[i + 2]]); nor[i] = n[0]; nor[i + 1] = n[1]; nor[i + 2] = n[2]; }
  return { pos, nor, idx };
}
/** Forme de révolution autour de y : profil [[rayon, y, couleur?]…] de bas en haut ; un point répété fait une arête vive ; couleurs = dégradé. */
const lathe = (R, key, prof, U = 26) => R.geo('L' + key, () => {
  const pos = [], nor = [], idx = [], col = [], N = prof.length, same = (a, b) => a[0] === b[0] && a[1] === b[1];
  const sn = prof.slice(1).map((q, i) => { const d = [q[0] - prof[i][0], q[1] - prof[i][1]], l = Math.hypot(...d) || 1; return [d[1] / l, -d[0] / l]; });
  prof.forEach((p, j) => {
    const A = j && !same(p, prof[j - 1]) ? sn[j - 1] : null, B = j < N - 1 && !same(p, prof[j + 1]) ? sn[j] : null, n = A && B ? [A[0] + B[0], A[1] + B[1]] : A || B || [1, 0], l = Math.hypot(...n) || 1;
    for (let i = 0; i <= U; i++) { const f = i / U * TAU; pos.push(p[0] * cos(f), p[1], p[0] * sin(f)); nor.push(n[0] / l * cos(f), n[1] / l, n[0] / l * sin(f)); if (p[2]) col.push(...rgb(p[2])); }
  });
  for (let j = 0; j < N - 1; j++) if (!same(prof[j], prof[j + 1])) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i, b = a + U + 1; idx.push(a, b, b + 1, a, b + 1, a + 1); }
  return { pos, nor, idx, col };
});
/** Arrondit les coins d'un contour (f = part du côté mangée par l'arrondi). */
function round(pts, f = .35, n = 5) {
  const o = [], N = pts.length;
  pts.forEach((p, i) => {
    const a = pts[(i + N - 1) % N], b = pts[(i + 1) % N], A = [p[0] + (a[0] - p[0]) * f, p[1] + (a[1] - p[1]) * f], B = [p[0] + (b[0] - p[0]) * f, p[1] + (b[1] - p[1]) * f];
    for (let k = 0; k <= n; k++) { const t = k / n, q = 1 - t; o.push([A[0] * q * q + 2 * p[0] * q * t + B[0] * t * t, A[1] * q * q + 2 * p[1] * q * t + B[1] * t * t]); }
  });
  return o;
}
/** Forme gonflée (coussin) à partir d'un contour vu depuis son centre ; e < 1 = faces plus plates. */
const puffy = (R, key, pts, d, e = 1) => R.geo('P' + key, () => {
  const pos = [], idx = [], N = 12, U = pts.length, P = typeof pts === 'function' ? pts() : pts;
  let ar = 0; P.forEach((p, i) => { const q = P[(i + 1) % U]; ar += p[0] * q[1] - q[0] * p[1]; });
  const Q = ar < 0 ? [...P].reverse() : P;
  for (let j = 0; j <= N; j++) { const a = j / N * PI, r = sin(a) ** e, z = Math.sign(cos(a)) * abs(cos(a)) ** e * d / 2; for (const p of Q) pos.push(p[0] * r, p[1] * r, z); }
  for (let j = 0; j < N; j++) for (let i = 0; i < U; i++) { const a = j * U + i, b = j * U + (i + 1) % U; idx.push(a, a + U, b + U, a, b + U, b); }
  const g = soft(pos, idx); for (let i = 0; i < U; i++) { const k = (N * U + i) * 3; g.nor.splice(i * 3, 3, 0, 0, 1); g.nor.splice(k, 3, 0, 0, -1); }
  return g;
});
/** Tuyau le long de points [x, y, z, rayon] (courbe surtout dans le plan xy), bouts arrondis. */
const pipe = (R, key, pts, V8 = 10) => R.geo('T' + key, () => {
  const pos = [], idx = [], N = pts.length;
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N - 1, i + 1)], t = nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), n = nrm([-t[1], t[0], 0]), m = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]];
    for (let j = 0; j < V8; j++) { const f = j / V8 * TAU; for (let k = 0; k < 3; k++) pos.push(p[k] + (n[k] * cos(f) + m[k] * sin(f)) * p[3]); }
  });
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < V8; j++) { const a = i * V8 + j, b = i * V8 + (j + 1) % V8; idx.push(a, b, b + V8, a, b + V8, a + V8); }
  return soft(pos, idx);
});
const arc = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const starPts = round(arc(9, k => { const i = Math.round(k * 9), a = PI / 2 + i * PI / 5, r = i % 2 ? .3 : .56; return [cos(a) * r, sin(a) * r]; }), .42, 5);
const heartPts = arc(39, k => { const t = -k * 39 / 40 * TAU, s = sin(t); return [s * s * s * .5, (13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t)) / 32 + .05]; });
const arrowPts = round([[0, .62], [.52, .06], [.22, .06], [.22, -.5], [-.22, -.5], [-.22, .06], [-.52, .06]], .22, 4);
const G = {
  star: R => puffy(R, 'star', starPts, .36), heart: R => puffy(R, 'heart', heartPts, .38, .8), arrow: R => puffy(R, 'arrow', arrowPts, .3, .5),
  coin: R => lathe(R, 'coin', [[0, -.05], [.36, -.05], [.36, -.05], [.4, -.09], [.47, -.09], [.5, -.05], [.5, .05], [.47, .09], [.4, .09], [.36, .05], [.36, .05], [0, .05]], 24),
  cap: R => lathe(R, 'cap', [...arc(5, k => [.5 * sin(k * PI / 2), -.5 - .5 * cos(k * PI / 2)]), ...arc(5, k => [.5 * cos(k * PI / 2), .5 + .5 * sin(k * PI / 2)])], 14), // gélule : largeur 1, hauteur 2
  body: R => lathe(R, 'body', [[0, .2], [.2, .2], [.31, .26], [.35, .36], [.34, .5], [.29, .66], [.22, .8], [.14, .88], [0, .9]]),
  hood: R => lathe(R, 'hood', [...arc(11, k => { const a = k * 2.17; return [.56 * sin(a), -.56 * cos(a)]; }), [.485, .37], [.475, .41], [.44, .425], [.415, .4], [.41, .34]], 30),
};

/* ---- images peintes une fois */
const T = {
  glow: R => R.texture('pa-glow', 128, 128, x => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(.35, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }),
  rays: R => R.texture('pa-rays', 256, 256, x => {
    x.translate(128, 128); for (let i = 0; i < 14; i++) { x.rotate(TAU / 14); const w = i % 2 ? .1 : .16; x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, 0); x.lineTo(128 * cos(-w), 128 * sin(-w)); x.lineTo(128 * cos(w), 128 * sin(w)); x.fill(); }
    x.globalCompositeOperation = 'destination-in'; const g = x.createRadialGradient(0, 0, 10, 0, 0, 126); g.addColorStop(0, 'rgba(0,0,0,.95)'); g.addColorStop(.5, 'rgba(0,0,0,.45)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 128, 0, 7); x.fill(); }),
  spark: R => R.texture('pa-spark', 64, 64, x => { x.translate(32, 32); x.fillStyle = '#fff'; x.beginPath(); for (let i = 0; i < 4; i++) { const a = i * PI / 2; x.lineTo(cos(a) * 31, sin(a) * 31); x.quadraticCurveTo(0, 0, cos(a + PI / 2) * 31, sin(a + PI / 2) * 31); } x.fill(); }),
  num: (R, n, ink, bg) => R.texture(`pa-n${n}${ink}${bg}`, 128, 128, x => {
    x.fillStyle = bg; x.beginPath(); x.roundRect ? x.roundRect(6, 6, 116, 116, 30) : x.rect(8, 8, 112, 112); x.fill();
    x.font = `900 ${String(n).length > 1 ? 78 : 92}px -apple-system,"Segoe UI",Roboto,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.fillStyle = ink; x.fillText(n, 64, 70); }),
};

/* ================================================================ outils de dessin */
/** Barreau du point a au point b. */
function bar(R, a, b, d, c, g = R.cyl, o) {
  const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...v) || .001;
  R.draw(g, { p: V(a, b, .5), r: [Math.acos(cl(v[1] / l, -1, 1)), Math.atan2(v[0], v[2]), 0], s: [d, l, d], c, ...o });
}
/** Bras souple : courbe de a à b qui passe du côté de m. */
function limb(R, a, m, b, d, c, a1 = 1) {
  const q = t => { const k = 1 - t; return [0, 1, 2].map(i => a[i] * k * k + 2 * m[i] * k * t + b[i] * t * t); };
  let p = a; for (let i = 1; i <= 3; i++) { const n = q(i / 3); bar(R, p, n, d, c, R.cyl, { a: a1 }); if (i < 3) R.draw(R.ball, { p: n, s: d, c, a: a1 }); p = n; }
}
function hand(R, p, s, k, c = WHITE, a = 1) { R.draw(R.ball, { p, s: [s, s * 1.05, s * .95], c, a }); R.draw(R.ball, { p: add(p, -k * s * .42, s * .3, s * .22), s: s * .46, c, a }); }
const blink = (t, k = 0) => { const x = (t + k * 1.7) % 3.4; return x < .16 ? bell(x / .16) * .69 : 0; };
const mouthy = t => .25 + .75 * abs(sin(t * 9.5) * cos(t * 5.3 + .6));
/** Œil : blanc, pupille, reflet et paupière (lid 0 ouvert … 1 fermé). */
function eye(R, p, s, look, lid, skin, ink = '#241630') {
  if (lid > .7) return R.draw(pipe(R, 'rit', arc(8, k => [(k - .5) * .95, sin(k * PI) * .5 - .15, .22 - (k - .5) ** 2 * .5, .085]), 8), { p, s, c: ink }); // yeux plissés qui rient
  R.push({ p, s });
  R.draw(R.ball, { s: [1, 1.18, .7], c: '#ffffff', glow: .25 });
  R.draw(R.ball, { p: [look[0] * .2, look[1] * .25, .2], s: [.56, .72, .4], c: ink });
  R.draw(R.ball, { p: [look[0] * .2 + .12, look[1] * .25 + .2, .39], s: .19, c: '#ffffff', glow: 1, shadow: false });
  if (lid > .03) R.draw(R.ball, { p: [0, .62 - lid * .6, .02], s: [1.1, 1.3 * lid, .92], c: skin });
  R.pop();
}

/* ================================================================ particules */
export function poussiere(R, { p, k, s = 1, n = 11, c = '#f7e6c4' }) {
  if (k <= 0 || k >= 1) return;
  for (let i = 0; i < n; i++) { const a = i / n * TAU + H(i) * .7, r = (.25 + outC(k) * (.55 + H(i, 1) * .4)) * s; R.draw(R.ball, { p: add(p, cos(a) * r, (.08 + k * (.15 + H(i, 2) * .3)) * s, sin(a) * r), s: [1, .8, 1].map(x => x * (.1 + H(i, 3) * .16) * s * bell(k * .75 + .25) * 1.3), c, glow: .45, shadow: false }); }
}
export function onde(R, { p, k, s = 2, c = '#ffffff', a = .8 }) { if (k > 0 && k < 1) for (const [z, f] of [[1, 1], [.72, .55]]) R.draw(lathe(R, 'onde', [[.5, 0], [.47, .03], [.43, 0]], 40), { p: add(p, 0, .05), s: [s * outC(k) * z + .1, 1, s * outC(k) * z + .1], c, a: a * f * (1 - k) * .999, glow: .9 }); }
export function eclats(R, { p, k, c = [GOLD, '#ff7aa8', '#7fd8ff', '#ffffff'], n = 12, s = 1, g = 1 }) {
  if (k <= 0 || k >= 1) return; const cs = Array.isArray(c) ? c : [c];
  for (let i = 0; i < n; i++) { const a = i / n * TAU + H(i, 5), v = (.9 + H(i, 6) * .9) * s, y = (.6 + H(i, 7) * 1.5) * s, q = outC(k); R.draw(i % 3 ? R.rbox(1, 1, 1, .25) : G.star(R), { p: add(p, cos(a) * v * q, y * q - 2.2 * g * s * k * k, sin(a) * v * q), r: [k * 9 * H(i, 8), k * 7, i], s: (i % 3 ? .13 : .26) * s * (1 - inC(k)), c: cs[i % cs.length], glow: .35, shadow: false }); }
}
export function etincelles(R, { p, t, n = 6, s = 1, c = '#fff6c2' }) {
  for (let i = 0; i < n; i++) { const q = t * (.8 + H(i) * .5) + H(i, 1), m = Math.floor(q), k = q - m, a = H(i + m * 13, 2) * TAU, e = H(i + m * 13, 3) * 2 - 1, r = (.7 + H(i + m, 4) * .5) * s; R.sprite(T.spark(R), { p: add(p, cos(a) * r, e * r * .9 + k * .2, sin(a) * r), s: .34 * s * bell(k), rot: k * 1.5, c }); }
}
export function rayons(R, { p, t, s = 4, c = '#fff1a8', a = .8, d = .9 }) { // d = recul derrière p, pour ne pas voiler ce qui est devant
  if (a > .01 && s > .02) { if (d) { const [x, y] = toCam(R, p); p = add(p, -sin(y) * cos(x) * d, sin(x) * d, -cos(y) * cos(x) * d); } R.sprite(T.rays(R), { p, s, rot: t * .5, c, a, bias: -3 }); R.sprite(T.glow(R), { p, s: s * .7, c, a: a * .8, bias: -3 }); } }
const CONF = ['#ff5c8a', '#ffc52e', '#7c5cff', '#4fd1a5', '#5cc8ff', '#ffffff'];
export function confettis(R, { p = [0, 0, 0], t, n = 60, s = 1, h = 8, w = 7 }) {
  for (let i = 0; i < n; i++) { const v = .9 + H(i) * .9, y = h - (t * v + H(i, 1) * h) % h; if (t * v + H(i, 1) * h < h * .5 && t < 2 && y < h - t * v * 1.6) continue; const f = t * (2 + H(i, 5) * 3) + i; R.draw(R.box, { p: add(p, ((H(i, 2) - .5) * w + sin(f * .7) * .3) * s, y * s, ((H(i, 3) - .5) * w * .6 + cos(f * .6) * .25) * s), r: [f, i, f * .6], s: [.17 * s, .012, .11 * s], c: CONF[i % 6], glow: .25, shadow: false }); }
}
/** Fusée d'artifice : p = endroit de l'explosion ; monte jusqu'à k = .25, puis éclate. */
export function artifice(R, { p, k, c = GOLD, s = 1, n = 20 }) {
  if (k <= 0 || k >= 1) return;
  if (k < .25) { const q = k / .25; for (let i = 0; i < 4; i++) R.draw(R.ball, { p: add(p, sin(q * 9 - i) * .05, -4 * s * (1 - outC(cl(q - i * .05))), 0), s: (.16 - i * .035) * s, c: i ? c : '#ffffff', glow: 1, shadow: false }); return; }
  const q = (k - .25) / .75, e = outC(q);
  if (q < .25) R.sprite(T.glow(R), { p, s: 4 * s * (1 - q * 3), c, a: 1 - q * 4 });
  for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996, d = nrm([cos(a) * r, y, sin(a) * r]), tw = q > .6 && (i + Math.floor(q * 40)) % 3 === 0 ? .4 : 1;
    for (const l of [0, .1]) { const f = cl(e - l * (1 - q)) * 1.7 * s; R.draw(R.ball, { p: add(p, d[0] * f, d[1] * f - q * q * .9 * s, d[2] * f), s: (l ? .13 : .21) * s * (1 - q * q) * tw, c: i % 2 ? c : mix(c, '#ffffff', .55), glow: 1, shadow: false }); } }
}

/* ================================================================ le personnage */
/** Un pas de case à case : élan, étirement, retombée. */
export function saut(u, h = .7) {
  const v = cl(u), a = .14, b = .86, q = seg(v, a, b); // élan 0..a · vol · réception b..1
  const sq = v < a ? 1 - .2 * smooth(v / a) : v > b ? 1 - .24 * bell((v - b) / (1 - b)) : 1 + .14 * abs(1 - 2 * q) - .04;
  return { k: smooth(q) * .35 + q * .65, jump: 4 * q * (1 - q) * h, sq, vy: v > a && v < b ? (1 - 2 * q) * 5 : 0 };
}
/** Larmes, sueur, colère, cœurs : dans le repère de la tête, face à nous. */
function signs(R, { t, mood, act }) {
  if (act === 'pleure') for (let i = 0; i < 10; i++) { const k = i % 2 ? 1 : -1, q = (t * 1.7 + i / 10) % 1; R.draw(R.ball, { p: [k * (.24 + q * .62), .05 + q * .75 - q * q * 1.75, .46], s: [.09, .12, .09].map(x => x * (1.15 - q * .5)), c: '#67c8ff', glow: .4, shadow: false }); }
  if (mood === 'triste' && act !== 'pleure') { const q = (t * .55) % 1; R.draw(R.ball, { p: [.2, -.02 - q * q * .6, .47], s: [.1, .14, .08].map(x => x * bell(q * .85 + .12)), c: '#67c8ff', glow: .4, shadow: false }); }
  if (mood === 'peur') for (let i = 0; i < 5; i++) { const q = (t * 1.5 + i / 5) % 1, g = (i - 2) * .5; R.draw(R.ball, { p: [sin(g) * (.6 + q * .35), .3 + cos(g) * (.3 + q * .35), .2], s: [.07, .13, .07].map(x => x * bell(q)), r: [0, 0, -g], c: '#8fd9ff', glow: .4, shadow: false }); }
  if (mood === 'colere') { const q = 1 + sin(t * 12) * .12; R.sprite(R.emoji('💢'), { p: [.42, .4, .5], flat: [0, 0, 0], s: .34 * q, bias: 1 }); for (const k of [-1, 1]) for (let i = 0; i < 2; i++) { const f = (t * 1.4 + i * .5) % 1; R.draw(R.ball, { p: [k * (.56 + f * .45), .12 + f * .2, .1], s: .2 * bell(f), c: '#ffffff', glow: .5, shadow: false }); } }
  if (mood === 'amour') for (let i = 0; i < 4; i++) { const q = (t * .6 + i / 4) % 1; R.draw(G.heart(R), { p: [(i % 2 ? 1 : -1) * (.45 + H(i) * .25) + sin(q * 7 + i) * .1, .1 + q * 1.1, .25], r: [0, sin(q * 6) * .5, 0], s: .3 * bell(q * .9 + .08), c: '#ff4f81', glow: .3, shadow: false }); }
}
export function drawHero(R, o) {
  if (skin[o.w]) { // personnage choisi : on traduit nos poses dans les siennes
    const { act, mood } = o, t = o.t || 0, l = o.land ?? 9, p = o.p, y = o.jump || 0, S = o.s || 1, up = ['hourra', 'porte', 'frappe', 'salut'].includes(act), m = act === 'pleure' ? 'triste' : act === 'bravo' || mood === 'amour' ? 'joie' : mood === 'colere' ? 'fier' : mood;
    if (l < .5) poussiere(R, { p, k: l / .5, s: S * .9 });
    skin[o.w](R, { ...o, mood: m, jump: y, pose: o.pose || (up ? 'up' : undefined), ry: (o.ry || 0) + (act === 'tourne' ? t * 11 : 0), sq: (o.sq || 1) * (l < 1 ? 1 - .3 * exp(-l * 7) * cos(l * 20) : 1) });
    if (mood || act === 'pleure') { const h = add(p, 0, (1.3 + y) * S); R.push({ p: h, r: [0, toCam(R, h)[1], 0], s: S }); signs(R, { t, mood, act }); R.pop(); }
    return;
  }
  const M = TEAM[o.w] || TEAM.a, bot = o.w === 'c' || o.w === 'd', cran = x => bot ? Math.round(x / .4) * .4 : x, t = o.t || 0, run = o.run || 0, ph = cran(o.ph || 0), S = o.s || 1, a = o.a ?? 1, mood = o.mood || null, act = o.act || (o.pose === 'up' ? 'hourra' : null), vy = o.vy || 0, jump = o.jump || 0;
  const air = jump > .06 || o.pose === 'fall', land = o.land ?? 9, tl = o.tilt || [0, 0], slide = o.pose === 'slide', sad = mood === 'triste' || act === 'pleure', joy = mood === 'joie' && !air && !run && !act;
  // rebond de joie, respiration, écrasement à l'atterrissage (la tête suit avec un peu de retard)
  const hop = joy ? abs(sin(t * 6)) : 0, breathe = sin(t * (mood === 'peur' ? 9 : sad ? 1.8 : 2.6)), spring = x => x < 0 || x > 1 ? 1 : 1 - .34 * exp(-x * 7) * cos(x * 20);
  const sq = (o.sq || 1) * spring(land) * (1 + cl(abs(vy) * .02, 0, .12)) * (joy ? .94 + hop * .1 : 1 + breathe * .014), y0 = jump + hop * .22;
  const ry = (o.ry || 0) + (act === 'tourne' ? t * 11 : 0), shake = mood === 'peur' ? sin(t * 47) * .022 : 0, sw = sin(ph) * run, bob = abs(cos(ph)) * .09 * run;
  const lean = (slide ? -1.15 : tl[0]) + run * .2 + (sad ? .16 : mood === 'fier' ? -.12 : mood === 'colere' ? .14 : mood === 'peur' ? -.1 : 0), roll = tl[1] + (joy ? sin(t * 6) * .07 : act === 'salut' ? -.08 : 0) - sin(ph) * run * .04;
  const root = [o.p[0] + shake * S, o.p[1] + y0 * S, o.p[2]], w = 1 / Math.sqrt(sq), rot = [lean, ry, roll];
  if (land < .5) poussiere(R, { p: o.p, k: land / .5, s: S * .9 });

  R.push({ p: root, r: rot, s: [S * w, S * sq, S * w] });
  for (const k of [-1, 1]) { // jambes et chaussures
    const g = sin(ph) * k * run, up = Math.max(0, cos(ph) * k) * run, dang = air ? .06 + cl(vy * .02, -.08, .08) : 0;
    let f = [.17 * k, .09 + up * .24 - dang, .04 + g * .36], pit = -g * .5 + up * .5;
    if (air) { f[2] += (k > 0 ? .16 : -.14) * cl(.6 + vy * .08, 0, 1); pit = .35 * k; }
    if (sad) f[0] = .12 * k; if (mood === 'fier' || mood === 'colere') f[0] = .23 * k;
    if (mood === 'colere' && k > 0) f[1] += Math.max(0, sin(t * 14)) * .1;
    bar(R, [.14 * k, .34 + bob, 0], [f[0], f[1] + .02, f[2] - .03], .17, M.d, R.cyl, { a });
    R.push({ p: f, r: [pit, k * .18, 0] });
    R.draw(R.ball, { p: [0, .02, .05], s: [.25, .21, .39], c: WHITE, a }); R.draw(R.rbox(.24, .07, .38, .035), { p: [0, -.06, .05], c: M.d, a });
    R.pop();
  }
  R.push({ p: [0, bob, 0], r: [0, -sw * .18, 0] });
  R.draw(G.body(R), { c: M.c, a });
  R.draw(R.ball, { p: [0, .45, .15], s: [.5, .48, .47], c: M.l, a });
  R.draw(G.heart(R), { p: [0, .52, .37], r: [-.22, 0, 0], s: .19 * (1 + (mood === 'amour' ? abs(sin(t * 7)) * .35 : 0)), c: GOLD, a });
  R.draw(R.ring, { p: [0, .8, 0], s: [.56, .95, .54], c: M.d, a }); R.draw(R.ball, { p: [0, .77, .25], s: .11, c: GOLD, a }); // col et agrafe
  // mains : chaque pose donne un but, le bras suit en courbe
  const hands = {}; for (const k of [-1, 1]) {
    let h = [.43 * k, .4 + breathe * .015, .1], m = [.46 * k, .62, -.02];
    if (run > .05) { const g = -sin(ph) * k * run; h = [.4 * k, .48 + abs(g) * .14, .06 + g * .42]; m = [.5 * k, .5, -.08]; }
    if (air) { h = [(.62 - vy * .015) * k, .82 - vy * .05, .1]; m = [.45 * k, .72, .05]; }
    if (joy || act === 'hourra' || o.pose === 'up') { h = [(.68 + sin(t * 12 + k) * .05) * k, 1.42 + hop * .16, .12]; m = [.72 * k, .8, .05]; }
    if (act === 'porte') { h = [.5 * k, 1.78 + sin(t * 5) * .02, .06]; m = [.86 * k, 1.1, .05]; }
    if (act === 'frappe') { h = k > 0 ? [.3, 1.98, .1] : [-.5, .5, -.18]; m = [.7 * k, 1.05, .05]; }
    if (mood === 'triste') { h = [.3 * k, .3, .2]; m = [.42 * k, .5, .1]; }
    if (mood === 'peur') { h = [.44 * k, .98 + sin(t * 31 + k) * .015, .42]; m = [.62 * k, .62, .3]; }
    if (mood === 'fier' && act !== 'porte') { h = [.33 * k, .42, .12]; m = [.82 * k, .62, -.06]; }
    if (mood === 'colere') { h = [.5 * k, .82 + sin(t * 26 + k * 1.6) * .07, .34]; m = [.6 * k, .45, .1]; }
    if (mood === 'amour') { h = [.12 * k, .62, .46]; m = [.6 * k, .5, .2]; }
    if (act === 'bravo') { const c = abs(sin(t * 11)); h = [(.07 + c * .26) * k, .78 + c * .05, .5]; m = [.62 * k, .55, .2]; }
    if (act === 'pleure') { h = [.3 * k, 1.0 + sin(t * 9 + k) * .03, .46]; m = [.6 * k, .6, .25]; }
    if (act === 'salut' && k > 0) { h = [.72 + sin(t * 10) * .14, 1.4, .16]; m = [.72, .75, .05]; }
    if (act === 'pense' && k > 0) { h = [.12, .84, .5]; m = [.55, .4, .3]; }
    if (act === 'pense' && k < 0) { h = [.14, .52, .42]; m = [-.6, .4, .25]; }
    if (o.pose === 'fall') { h = [.7 * k, 1 + sin(t * 22 + k * 2) * .4, cos(t * 22 + k * 2) * .35]; m = [.5 * k, .8, 0]; }
    if (slide) { h = [.5 * k, 1.1, .1]; m = [.5 * k, .8, 0]; }
    hands[k] = h; limb(R, [.23 * k, .7, 0], m, h, .135, M.c, a); hand(R, h, .22, k, WHITE, a);
  }
  if (o.cape !== false) { // cape : quatre pans articulés qui traînent derrière le mouvement
    const wind = .16 + run * .75 - cl(vy * .13, -1.5, .1) + (land < .6 ? exp(-land * 6) * .7 : 0) + hop * .3 + (act === 'tourne' ? .9 : 0);
    let n = 0; R.push({ p: [0, .83, -.17], r: [wind, 0, 0] });
    for (; n < 4; n++) { R.draw(R.rbox(1, 1, 1, .12), { p: [0, -.09, 0], s: [.42 + n * .09, .22, .05], c: n === 3 ? GOLD : M.d, a }); R.push({ p: [0, -.17, 0], r: [-wind * .16 + sin(t * (5 + run * 7) - n * 1.1) * (.07 + run * .12), 0, 0] }); }
    for (; n >= 0; n--) R.pop();
  }
  R.pop(); R.pop();

  // la tête : capuche à oreilles, ouverte sur l'avatar, toujours tournée vers nous (avec un regard vers où l'on va)
  const nod = land < .7 ? -exp(-land * 6) * sin(land * 19) * .13 : 0, hq = 1 + (spring(land - .05) - 1) * .7, hy = 1.27 + bob * .8 + nod;
  const L = turn([0, hy * sq * S, (sad ? .1 : .02) * S], rot), hp = [root[0] + L[0], root[1] + L[1], root[2] + L[2]], cam = toCam(R, hp), d = wrap(ry - cam[1]);
  const yaw = cam[1] + sin(d) * .42, pitch = cl(cam[0], -.75, .3) * .8 + (sad ? .2 : mood === 'fier' ? -.1 : act === 'frappe' || act === 'porte' ? -.12 : 0);
  const hr = roll * cos(d) + (act === 'pense' ? .16 : 0) + (run ? sw * .07 : sin(t * 1.7) * .02) + (sad ? sin(t * 1.5) * .06 : 0);
  R.push({ p: hp, r: [pitch, yaw, hr], s: [S / Math.sqrt(hq), S * hq, S / Math.sqrt(hq)] });
  R.draw(G.hood(R), { r: [PI / 2, 0, 0], c: M.c, a });
  R.draw(R.disc, { p: [0, 0, .35], r: [PI / 2, 0, 0], s: .86, c: '#fff1df', a, glow: .35, shadow: false });
  for (const k of [-1, 1]) { // oreilles molles : elles retombent avec un temps de retard
    const flop = k * (-.32 - cl(vy * .05, -.4, .4) - (sad ? .7 : 0) - nod * 3 - hop * .12 + run * .1 * sin(ph * 2 + k));
    if (bot) { // robots : boulons et antenne à la place des oreilles
      R.draw(R.cyl, { p: [.55 * k, .02, -.02], r: [0, 0, PI / 2], s: [.3, .12, .3], c: '#dfe6f2', a }); R.draw(R.cyl, { p: [.62 * k, .02, -.02], r: [0, 0, PI / 2], s: [.16, .08, .16], c: M.d, a });
      if (k > 0) { const q = sin(t * 9) * .1 + nod * 3 + sw * .2, on = sin(t * 6 + (o.w === 'd' ? 2 : 0)) > 0; R.push({ p: [0, .53, -.06], r: [0, 0, q] }); R.draw(R.cyl, { p: [0, .02, 0], s: [.2, .08, .2], c: '#dfe6f2', a }); R.draw(R.cyl, { p: [0, .16, 0], s: [.05, .3, .05], c: '#dfe6f2', a }); R.draw(R.ball, { p: [0, .34, 0], s: .17, c: on ? '#ff5470' : M.l, glow: on ? .9 : .2, a }); R.pop(); }
      continue;
    }
    R.push({ p: [.33 * k, .4, -.06], r: [0, 0, flop] });
    if (o.w === 'b') { R.draw(R.ball, { p: [0, .12, 0], s: [.32, .36, .2], c: M.c, a }); R.draw(R.ball, { p: [0, .12, .07], s: [.18, .22, .1], c: M.l, a }); }
    else { R.draw(G.cap(R), { p: [0, .16, 0], s: [.22, .24, .18], c: M.c, a }); R.draw(G.cap(R), { p: [0, .17, .06], s: [.12, .17, .08], c: M.l, a }); }
    R.pop();
  }
  if (o.face) R.sprite(o.face, { p: [0, 0, .37], flat: [0, 0, 0], s: .93, a, bias: .5 });
  signs(R, { t, mood, act });
  R.pop();
}

/* ================================================================ le dé */
const DE = { normal: { c: '#fff7ea', i: '#6a43e8', b: '#efe4ff', x: '#7c5cff' }, double: { c: '#46b6ff', i: '#ffffff', b: '#1f8fe0', x: '#46b6ff' }, triple: { c: '#ff6f9f', i: '#ffffff', b: '#e8457d', x: '#ff6f9f' }, pipe: { c: '#ffc83a', i: '#7a4100', b: '#ffe69a', x: '#ffb300' }, tortue: { c: '#5cc46a', i: '#ffffff', b: '#37a04c', x: '#46b45a' } };
const SIDES = [[[0, 0, .506], [0, 0, 0]], [[0, 0, -.506], [0, PI, 0]], [[.506, 0, 0], [0, PI / 2, 0]], [[-.506, 0, 0], [0, -PI / 2, 0]], [[0, .506, 0], [-PI / 2, 0, 0]], [[0, -.506, 0], [PI / 2, 0, 0]]];
function cube(R, K, nums, o = {}) {
  R.draw(R.rbox(1, 1, 1, .2), { c: K.c, glow: o.glow || 0 });
  SIDES.forEach(([p, r], i) => R.sprite(T.num(R, nums[i], K.i, K.b), { p, flat: r, s: .74, bias: .2 }));
}
function turtleBits(R, t, c = '#ffd98a') { // tête, pattes et queue autour d'un dé
  R.draw(R.ball, { p: [0, -.4 + sin(t * 3) * .03, .68], s: [.36, .34, .42], c }); for (const k of [-1, 1]) { R.draw(R.ball, { p: [.1 * k, -.32 + sin(t * 3) * .03, .86], s: [.07, .1, .05], c: DARK }); for (const z of [-1, 1]) R.draw(R.ball, { p: [.42 * k, -.5, .32 * z + sin(t * 5 + k * z) * .06], s: [.3, .22, .36], c }); }
}
function oneDe(R, p, t, n, K, kind, hit, max, seed, S = 1) {
  const h = hit ?? -1, spin = n == null && h < 0;
  if (n == null || h >= 0 && h < .1) { // il tourne (ou encaisse le coup)
    const f = Math.floor(t * 13) + seed * 5, nums = SIDES.map((_, i) => n ?? 1 + Math.floor(H(f + i * 3, seed) * max)), b = h >= 0 ? smooth(cl(h / .1)) : 0, pul = spin ? 1 + .035 * sin(t * 13) : 1;
    R.sprite(T.glow(R), { p, s: 2.3 * S, c: K.x, a: .5, bias: -1 });
    R.push({ p: add(p, 0, sin(t * 3 + seed) * .07 + b * .3), r: kind === 'tortue' ? [sin(t * 2) * .1, sin(t * 1.5) * .5, sin(t * 2.4) * .08] : [.35 + sin(t * 2.3 + seed) * .3, t * 5.2 + seed, sin(t * 1.9 + seed) * .25], s: [pul * (1 + b * .3) * S, pul * (1 - b * .45) * S, pul * (1 + b * .3) * S] });
    cube(R, K, nums, { glow: b * .9 }); if (kind === 'tortue') turtleBits(R, t); R.pop();
    if (kind === 'pipe') etincelles(R, { p, t, n: 5 });
    return;
  }
  const k = h < 0 ? 9 : h - .1; // éclaté : le chiffre saute hors du dé
  if (k < .6) {
    const q = k / .6, e = outC(q);
    for (let i = 0; i < 8; i++) { const d = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]; R.draw(R.rbox(1, 1, 1, .2), { p: add(p, S * d[0] * (.25 + e * 1.1), S * (.3 + d[1] * .25 + e * (.9 + d[1] * .5) - q * q * 2.6), S * d[2] * (.25 + e * .8)), r: [q * 7 * d[0], q * 5, q * 6 * d[1]], s: .42 * S * (1 - q * q), c: i % 3 ? K.c : K.x, glow: .4 }); }
    if (q < .5) R.sprite(T.glow(R), { p, s: (1.5 + e * 3) * S, c: '#fffbe0', a: 1 - q * 2 });
    eclats(R, { p, k: q, n: 9, s: .9 * S, c: [K.x, '#ffffff', GOLD] });
  }
  if (n == null) return;
  const z = k > 1 ? 1 : boing(k / .8), q = add(p, 0, sin(t * 3) * .05 * cl(k), 0);
  rayons(R, { p: q, t, s: 3 * z * S, c: K.x, a: .75 * cl(1.6 - k * .7, .35, 1) });
  R.sprite(R.text(String(n), { color: '#ffffff', stroke: K.x === '#ffb300' ? '#9a5200' : kind === 'normal' ? '#4a2fd0' : '#23244f' }), { p: q, s: 1.45 * S * Math.max(.05, z), rot: k < .8 ? sin(k * 18) * .2 * exp(-k * 5) : 0, bias: 1 });
}
export function drawDe(R, { p, t, n = null, kind = 'normal', hit = null, max }) {
  const K = DE[kind] || DE.normal, c = kind === 'double' ? 2 : kind === 'triple' ? 3 : 1, at = (x, i) => Array.isArray(x) ? x[i] ?? null : x; max ||= kind === 'pipe' ? 6 : kind === 'tortue' ? 3 : 10;
  if (c === 1) return oneDe(R, p, t, at(n, 0), K, kind, at(hit, 0), max, 0);
  const cam = toCam(R, p)[1], w = c === 2 ? 1.3 : 1.24, s = c === 2 ? .86 : .74; // côte à côte, face à nous
  for (let i = 0; i < c; i++) { const x = (i - (c - 1) / 2) * w * s; oneDe(R, add(p, cos(cam) * x, c === 3 && i === 1 ? .2 : 0, -sin(cam) * x), t, at(n, i), K, kind, at(hit, i), max, i + 1, s); }
}

/* ================================================================ l'étoile (dorée, un cœur rose au milieu) et les pièces */
function star(R, p, r, s, t, o = {}) {
  R.push({ p, r, s: Array.isArray(s) ? s : [s, s, s] });
  R.draw(R.bake('pa-etoile', r => { r.draw(G.star(r), { c: '#ffbe1a' }); for (const k of [-1, 1]) r.draw(G.star(r), { p: [0, 0, .065 * k], s: [.7, .7, .82], c: '#ffe37a' }); }), { c: o.c || '#ffffff', glow: .34 + (o.glow || 0), a: o.a ?? 1 });
  for (const k of [-1, 1]) { R.draw(G.heart(R), { p: [0, -.01, .175 * k], r: k < 0 ? [0, PI, 0] : 0, s: [.3, .3, .3].map(x => x * (1 + .1 * sin(t * 5))), c: '#ff4f86', glow: .25, a: o.a ?? 1 }); }
  R.pop();
}
/** Rotation qui s'attarde de face et passe vite par la tranche. */
const face2 = a => a - .42 * sin(2 * a);
export function drawEtoile(R, { p, t, got = null, s = 1, a = 1 }) {
  if (got != null) { // prise : elle s'écrase, file en vrille et disparaît dans un éclat
    const k = got / .9; if (k >= 1) return; const q = inC(cl(k * 1.1)), c = add(p, 0, (1.35 + back(k, 3) * .9) * s);
    star(R, c, [0, t * 2 + got * got * 30, 0], 1.5 * s * (1 - q), t, { glow: k * .5 }); eclats(R, { p: c, k: seg(k, .55, 1), n: 14, s }); return;
  }
  const b = sin(t * 2.2), c = add(p, 0, (1.35 + b * .12) * s);
  rayons(R, { p: c, t, s: 3.4 * s, a: .7 * a });
  star(R, c, [.08 * sin(t * 1.3), toCam(R, c)[1] + face2(t * 1.9), .06 * sin(t * 1.9)], 1.5 * s, t, { a });
  for (let i = 0; i < 3; i++) { const f = t * 1.9 + i * TAU / 3; R.draw(R.ball, { p: add(c, cos(f) * 1.02 * s, sin(f * 1.3) * .3 * s, sin(f) * 1.02 * s), s: .12 * s, c: ['#ff7aa8', '#8fe3ff', '#ffffff'][i], glow: .8, shadow: false }); }
  onde(R, { p, k: (t * .6) % 1, s: 2.4 * s, c: '#ffe27a', a: .6 }); etincelles(R, { p: c, t, n: 6, s });
}
export function sceneEtoile(R, { u, p, w, face, ry }) {
  const D = DUREE.etoile, t = u * D, front = ry ?? toCam(R, add(p, 0, 1))[1], fwd = [sin(front), 0, cos(front)];
  const J = 1.3, L = 2.05, jq = seg(t, J, L), jump = 4 * jq * (1 - jq) * 1.7, crouch = t > .9 && t < J ? bell((t - .9) / (J - .9) * .5) : 0, catchT = J + (L - J) * .5; // la personne prend l'étoile au sommet du saut
  const spin = t > J && t < L ? smooth(jq) * TAU * 2 : 0, held = t >= catchT, end = seg(t, D - .45, D);
  drawHero(R, { p, w, face, t, ry: front + spin, jump, vy: jq > 0 && jq < 1 ? (1 - 2 * jq) * 6 : 0, sq: 1 - crouch * .28, land: t > L ? t - L : undefined, mood: t < .9 ? 'amour' : end > .3 ? 'fier' : null, act: t > J - .05 && end <= .3 ? 'porte' : null });
  const top = add(p, 0, 2.55 + jump), A0 = front + 1, wait = add(p, sin(A0) * 1.3, 2.1, cos(A0) * 1.3);
  if (!held) { // elle tourne autour de la personne en montant, puis se laisse attraper
    const q = seg(t, .5, catchT), a = A0 + smooth(q) * TAU * 1.5, r = 1.3 * (1 - inC(q)), c = add(p, sin(a) * r, lerp(2.1 + sin(t * 4) * .08, 2.55 + 1.7, smooth(q)), cos(a) * r);
    rayons(R, { p: c, t, s: 3, a: .6 }); star(R, t < .5 ? add(wait, 0, sin(t * 4) * .08) : c, [0, front + t * 1.2 + q * q * 16, 0], 1.25 * back(cl(t / .35)), t);
    for (let i = 1; i < 9 && t > .5; i++) { const z = seg(t - i * .035, .5, catchT), b = A0 + smooth(z) * TAU * 1.5, rr = 1.3 * (1 - inC(z)); R.draw(R.ball, { p: add(p, sin(b) * rr, lerp(2.1, 4.25, smooth(z)), cos(b) * rr), s: .2 - i * .02, c: i % 2 ? '#fff3b0' : '#ff9cc0', glow: 1, shadow: false }); }
  } else {
    const g = t - catchT, s = 1.35 * (1 + .5 * exp(-g * 5) * cos(g * 16)) * (1 - back(end, 1.2)), c = add(top, 0, sin(t * 5) * .03 - end * 1.2);
    rayons(R, { p: c, t: t * 1.6, s: 6.5 * back(cl(g / .4)) * (1 - end), a: .85 });
    if (s > .02) star(R, c, [0, front + (g < 1 ? (1 - outC(g)) * 12 : sin(t * 3) * .25), sin(t * 5) * .06], s, t, { glow: exp(-g * 4) * .7 });
    if (g < .3) R.sprite(T.glow(R), { p: c, s: 3 + g * 16, c: '#fffbe0', a: 1 - g / .3, bias: 2 });
    eclats(R, { p: c, k: g / .9, n: 18, s: 1.4 }); eclats(R, { p: add(p, 0, 1.2), k: end, n: 12, s: .8, c: [GOLD, '#ffffff'] }); etincelles(R, { p: c, t, n: 8, s: 1.2 });
    onde(R, { p, k: (t - L) / .7, s: 5, c: '#ffe27a' });
    const side = [cos(front), 0, -sin(front)]; [[-1.7, 4.1, 0, '#ff6f9f'], [1.7, 4.6, .4, '#7fd8ff'], [-.9, 5.6, .85, GOLD], [1.5, 3.4, 1.25, '#b79bff']].forEach(([x, y, d, c1]) => artifice(R, { p: add(p, side[0] * x - fwd[0] * 1.6, y, side[2] * x - fwd[2] * 1.6), k: (t - 1.75 - d) / 1.2, c: c1, s: .9 }));
  }
}
/** Caméra conseillée pour l'achat : s'approche, accompagne le saut puis recule pour le feu d'artifice. */
export function camEtoile({ u, p, ry = 0 }) {
  const t = u * DUREE.etoile, a = ry + lerp(.5, 0, smooth(seg(t, 0, 1.6))) + sin(t * .8) * .05, d = lerp(8.4, 7.2, smooth(seg(t, 0, 1.2))) + 2 * smooth(seg(t, 1.5, 2.4)), up = bell(seg(t, 1.3, 2.05)) * .7;
  return { pos: add(p, sin(a) * d, 2.6 + up * .5, cos(a) * d), look: add(p, 0, lerp(1.7, 2.6, smooth(seg(t, .9, 1.7))) + up * .4), fov: 50 };
}
/** Position de l'étoile pendant son voyage (pour la caméra). */
export function posDeplace({ u, from, to }) {
  const d = Math.hypot(to[0] - from[0], to[2] - from[2]), h = 4 + d * .22, k = smooth(seg(u, .26, .76)), y = u < .16 ? -.3 * bell(u / .16) * .6 : u < .8 ? h * outC(seg(u, .16, .42)) * (1 - inC(seg(u, .5, .8))) : .5 * bell(seg(u, .8, .92)) + .12 * bell(seg(u, .92, 1));
  const q = V(from, to, k), sd = bell(k) * d * .14, l = d || 1; return [q[0] + (to[2] - from[2]) / l * sd, lerp(from[1], to[1], k) + y, q[2] - (to[0] - from[0]) / l * sd];
}
export function sceneDeplace(R, { u, from, to }) {
  const t = u * DUREE.deplace, P = posDeplace({ u, from, to }), c = add(P, 0, 1.35), ant = bell(seg(u, 0, .16)), hit = seg(u, .8, .9), fly = seg(u, .16, .3) * (1 - seg(u, .74, .8));
  const sq = 1 - ant * .3 + fly * .22 * bell(seg(u, .16, .36)) - bell(hit) * .32, turnA = t * 1.7 + 26 * smooth(seg(u, .12, .82)), s = 1.5;
  rayons(R, { p: c, t: t * 2, s: 3.4 + fly, a: .75 }); star(R, c, [0, turnA, fly * .3 * sin(t * 8)], [s / Math.sqrt(sq), s * sq, s / Math.sqrt(sq)], t, { glow: fly * .3 });
  if (u > .16) for (let i = 1; i < 16; i++) { // traînée
    const v = u - i * .011; if (v < .16 || v > .82) continue; const q = add(posDeplace({ u: v, from, to }), (H(i) - .5) * .35, 1.35 + (H(i, 1) - .5) * .35, (H(i, 2) - .5) * .35);
    R.draw(i % 3 ? R.ball : G.star(R), { p: q, r: [0, t * 5 + i, i], s: (i % 3 ? .2 : .42) * (1 - i / 16), c: ['#fff3b0', '#ff9cc0', '#9fe6ff'][i % 3], glow: .9, shadow: false });
  }
  onde(R, { p: from, k: seg(u, .16, .34), s: 3.4, c: '#ffe27a' }); poussiere(R, { p: from, k: seg(u, .16, .36), s: 1.4 });
  onde(R, { p: to, k: seg(u, .8, 1), s: 5, c: '#ffe27a' }); eclats(R, { p: add(to, 0, .5), k: seg(u, .8, 1), n: 18, s: 1.5 }); poussiere(R, { p: to, k: seg(u, .8, .98), s: 1.8 });
  if (u > .85) etincelles(R, { p: c, t, n: 7 });
}
/** Une pièce debout qui tourne (un cœur en relief). */
export function drawPiece(R, { p, r = 0, s = .5, a = 1 }) {
  R.draw(R.bake('pa-piece', b => { b.draw(G.coin(b), { r: [PI / 2, 0, 0], c: '#ffbe24' }); b.draw(G.heart(b), { s: [.5, .5, .52], c: '#fff0a8' }); }), { p, r: typeof r === 'number' ? [0, r, 0] : r, s, glow: .2, a });
}
export function drawPieces(R, { p, t0 = 0, t, n, to = null, label = true }) {
  const e = t - t0, D = DUREE.pieces, c = Math.min(18, abs(n)); if (e < 0 || e > D) return;
  const gap = Math.min(.05, .5 / c);
  for (let i = 0; i < c; i++) {
    const k = seg(e, i * gap, i * gap + (to ? .75 : .85)), a = i * 2.39996 + 1, r = .55 + H(i) * .5; if (k <= 0 || k >= 1) continue; let q, s = .5;
    if (to) { const m = smooth(k); q = V(add(p, 0, 1), add(to, 0, 1), m); q[1] += bell(k) * (1.6 + H(i, 1)); q[0] += cos(a) * .4 * bell(k); q[2] += sin(a) * .4 * bell(k); s *= back(cl(k * 5)) * (1 - seg(k, .88, 1) * .7); }
    else if (n > 0) { const o = outC(seg(k, 0, .5)), z = inC(seg(k, .45, 1)); q = add(p, cos(a) * r * o * (1 - z), lerp(.2 + bell(seg(k, 0, .9)) * (1.7 + H(i, 1) * .7), 1, z), sin(a) * r * o * (1 - z)); s *= back(cl(k * 6)) * (1 - seg(k, .85, 1) * .8); }
    else { const v = 1.2 + H(i) * 1.1, y = k < .6 ? lerp(1, .22, k / .6) + bell(k / .6) * 1.5 : .22 + bell((k - .6) / .28) * .4 * (k < .88 ? 1 : 0); q = add(p, cos(a) * v * k * 1.2, y, sin(a) * v * k * 1.2); s *= 1 - inC(seg(k, .75, 1)); }
    drawPiece(R, { p: q, r: [k * 3 * H(i, 4), e * 13 + i, 0], s });
  }
  if (n > 0 && !to) { const g = seg(e, .8, 1.3); if (g > 0 && g < 1) etincelles(R, { p: add(p, 0, 1), t: e * 2, n: 6, s: .9 }); }
  if (label) { const x = e / D, z = boing(cl(e / .6)) * (1 - inC(seg(x, .82, 1))); if (z > .02) { const q = add(p, 0, (n > 0 ? 2.5 : 2.6) + (n > 0 ? 1 : -1) * outC(x) * .45); R.sprite(R.text((n > 0 ? '+' : '−') + abs(n), n > 0 ? { color: '#ffe45c', stroke: '#8a4b00' } : { color: '#ff8a96', stroke: '#6d0f2a' }), { p: q, s: .95 * z, bias: 2, rot: n < 0 ? sin(e * 30) * .1 * exp(-e * 5) : 0 }); } }
}

/* ================================================================ flèche d'embranchement et piège */
export function drawFleche(R, { p, dir, t, on = false, l, e, c = '#ffc52e' }) {
  const b = abs(sin(t * 4.2)), f = [sin(dir), 0, cos(dir)], k = on ? 1.25 : 1 + b * .04, m = .12 + b * .22, q = add(p, f[0] * m, .5 + b * .07, f[2] * m);
  R.push({ p: q, r: [PI / 2 - .3, dir, 0], s: 1.45 * k });
  R.draw(G.arrow(R), { s: [1.16, 1.14, .8], p: [0, 0, .06], c: '#ffffff', glow: .5 }); R.draw(G.arrow(R), { p: [0, -.01, -.06], c: on ? '#4fd17a' : c, glow: on ? .45 : .2 + b * .15 });
  R.pop();
  onde(R, { p, k: (t * .8) % 1, s: 2.2, c: on ? '#7df0a0' : '#fff2b0', a: .7 });
  if (on) etincelles(R, { p: q, t, n: 5 });
  if (l != null || e) { // étiquette : emoji puis distance
    const y = 1.45 + b * .05, cam = toCam(R, p)[1], tx = l != null && l !== '' ? R.text(String(l), { color: '#ffffff', stroke: '#3a1f6b' }) : null, w = (tx ? tx.ar * .56 : 0), x = e ? w / 2 : 0;
    if (tx) R.sprite(tx, { p: add(q, cos(cam) * (e ? .26 : 0), y - .3, -sin(cam) * (e ? .26 : 0)), s: .62, bias: 2 }); if (e) R.sprite(R.emoji(e), { p: add(q, cos(cam) * (tx ? -x - .02 : 0), y - .28, -sin(cam) * (tx ? -x - .02 : 0)), s: .6, bias: 2 });
  }
}
const jaw = R => pipe(R, 'jaw', arc(14, k => [cos(k * PI) * .5, sin(k * PI) * .5, 0, .055]));
export function drawPiege(R, { p, t, w, snap = null, s = 1 }) {
  const M = TEAM[w] || { c: '#8a90a8', l: '#c9cede', d: '#555b70' }, z = snap ?? -1, k = z < 0 ? 0 : cl(z / .07), open = z < 0 ? 1.32 + sin(t * 2.5) * .05 : lerp(1.32, .12, inC(k)) + (z > .07 ? abs(sin(z * 26)) * .35 * exp(-z * 7) : 0), hop = z > .05 ? abs(sin(seg(z, .05, .6) * TAU)) * .35 * exp(-z * 4) : 0;
  R.push({ p: add(p, 0, .07 * s + hop), r: [0, .5 + (z > 0 ? sin(z * 30) * .15 * exp(-z * 5) : 0), 0], s });
  R.draw(R.cyl, { s: [.62, .08, .62], c: M.d }); R.draw(R.cyl, { p: [0, .06, 0], s: [.4, .07, .4], c: M.c, glow: .2 + .25 * abs(sin(t * 3)) }); R.draw(G.heart(R), { p: [0, .1, 0], r: [-PI / 2, 0, 0], s: [.24, .24, .16], c: GOLD2 });
  for (const q of [-1, 1]) { R.push({ p: [0, .06, .05 * q], r: [q * open, 0, 0], s: 1.05 }); R.draw(jaw(R), { c: '#aab2c8' }); for (let i = 0; i < 6; i++) { const f = (i + .7) / 6.4 * PI; R.draw(R.cone, { p: [cos(f) * .44, sin(f) * .44, 0], r: [0, 0, f + PI / 2], s: [.1, .17, .1], c: WHITE }); } R.pop(); }
  for (const q of [-1, 1]) R.draw(R.ball, { p: [.52 * q, .06, 0], s: .17, c: '#79819a' });
  R.pop();
  if (z >= .07) { eclats(R, { p: add(p, 0, .5), k: (z - .07) / .7, n: 10, s: .9 * s }); onde(R, { p, k: (z - .07) / .5, s: 2.6 * s }); }
}

/* ================================================================ Baron Pétard : un gros pétard moustachu, chapeau haut de forme, mèche allumée… et ventre fragile */
const curl = (R, k) => pipe(R, 'curl' + k, arc(16, q => { const a = q * 4.6; return q < .45 ? [k * q * 1.05, -.1 * sin(q / .45 * PI / 2), 0, .05 + .075 * bell(q / .6 + .12)] : [k * (.4725 + .17 * sin((q - .45) * 6.4)), .07 - .17 * cos((q - .45) * 6.4), 0, Math.max(.012, .085 * (1.12 - q))]; }));
const puff = (R, p, d, t, s = 1, c = '#b5d64a') => { const n = 16; for (let i = 0; i < n; i++) { const k = (t * 1.05 + i / n) % 1, o = outC(k), a = (H(i) * 2 - 1) * 1.1, z = (H(i, 2) - .5) * 1.6; R.draw(R.ball, { p: add(p, (d[0] * (.2 + o * 1.7) + d[2] * a * o) * s, ((H(i, 1) - .25) * 1.5 * o + k * .5) * s, (d[2] * (.2 + o * 1.7) - d[0] * a * o + z * o * .3) * s), s: s * (.18 + o * (.45 + H(i, 4) * .4)) * (1 - k ** 3), c: mix(c, '#eff8b8', H(i, 3) * .8), glow: .4, a: .92, shadow: false }); } };
export function drawBaron(R, { p, ry = 0, t, mood = null, talk = false, s = 1 }) {
  const lol = mood === 'rire', mad = mood === 'colere', sad = mood === 'triste', wow = mood === 'surpris', fart = mood === 'prout', c = '#e8434a', mt = talk ? mouthy(t) : lol ? .8 + .2 * sin(t * 18) : wow ? 1 : fart ? .35 : 0;
  const b = lol ? abs(sin(t * 9)) : sin(t * 2.4) * .5 + .5, sq = 1 + (lol ? (b - .5) * .12 : wow ? .06 : sad ? -.06 : (b - .5) * .035) + (talk ? (mt - .5) * .04 : 0) + (fart ? sin(t * 34) * .035 : 0);
  const lean = [lol ? -.18 : mad ? .16 + sin(t * 30) * .01 : sad ? .16 : fart ? .3 : wow ? -.12 : sin(t * 1.3) * .03, sin(t * (lol ? 9 : 1.7)) * (lol ? .07 : .04)], hop = lol ? b * .12 : wow ? .1 * abs(sin(t * 5)) : 0;
  R.push({ p, r: [0, ry, 0], s });
  for (const k of [-1, 1]) { // jambes et bottes vernies
    const ft = [.3 * k, (mad && k > 0 ? Math.max(0, sin(t * 13)) * .22 : 0) + (fart && k > 0 ? .25 + sin(t * 30) * .03 : 0), fart && k > 0 ? -.1 : .05];
    bar(R, [.27 * k, .5, 0], [ft[0], ft[1] + .16, ft[2] - .05], .2, '#3a2350'); R.push({ p: ft }); R.draw(R.bake('pa-botte', b => { b.draw(b.ball, { p: [0, .13, .1], s: [.36, .28, .56], c: '#33214a' }); b.draw(b.rbox(.34, .07, .54, .03), { p: [0, .035, .09], c: '#1b1028' }); b.draw(b.cyl, { p: [0, .26, -.05], s: [.3, .12, .3], c: GOLD }); b.draw(b.ball, { p: [0, .2, .3], s: [.12, .08, .1], c: '#8d6cc0' }); })); R.pop();
  }
  R.push({ p: [0, hop + .4, 0], r: [lean[0], 0, lean[1]], s: [1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq)] });
  R.draw(R.bake('pa-baron', b => { // tout ce qui ne bouge pas sur lui : fût rayé, plastron, ceinture, épaulettes, médailles, queue-de-pie
    b.draw(lathe(b, 'baron', [[0, 0, '#a81f33'], [.46, 0, '#a81f33'], [.58, .04, '#b92438'], [.64, .13, '#c92c3d'], [.66, .5, '#e23a45'], [.66, 1.2, '#f2524f'], [.63, 1.5, '#ff6a58'], [.57, 1.6, '#ff7a5e'], [.46, 1.64, '#ff8a66'], [0, 1.66, '#ff8a66']], 32));
    const band = lathe(b, 'bande', [[.655, 0], [.69, .025], [.69, .105], [.655, .13]], 32); b.draw(band, { p: [0, .08, 0], c: '#ffe9c2' }); b.draw(band, { p: [0, 1.42, 0], s: [.985, 1, .985], c: '#ffe9c2' });
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; b.draw(b.ball, { p: [sin(a) * .68, 1.485, cos(a) * .68], s: .06, c: GOLD }); }
    for (let i = 0; i < 9; i++) { const a = PI / 2 + .35 + i / 8 * (PI - .7); b.draw(b.rbox(.1, .8, .03, .015), { p: [sin(a) * .655, .9, cos(a) * .655], r: [0, a, .35], c: '#ffd9a8' }); } // rayures dans le dos
    b.draw(b.ball, { p: [0, .56, .46], s: [.6, .62, .46], c: '#fff4e2' }); for (const y of [.5, .62]) b.draw(b.ball, { p: [0, y - .02, .685], s: .055, c: '#3a2350' });
    b.draw(lathe(b, 'ceint', [[.66, 0], [.71, .03], [.71, .17], [.66, .2]], 32), { p: [0, .2, 0], c: '#3a2350' }); b.draw(b.rbox(.36, .28, .08, .04), { p: [0, .3, .7], c: GOLD }); b.draw(G.star(b), { p: [0, .3, .76], s: .24, c: '#ff4d5e' });
    for (const k of [-1, 1]) {
      b.draw(b.ball, { p: [.62 * k, 1.05, 0], r: [0, 0, -k * .35], s: [.42, .16, .42], c: GOLD }); for (let i = 0; i < 7; i++) { const a = (i / 6 - .5) * 2.6; b.draw(b.ball, { p: [k * (.62 + cos(a) * .2), .95, sin(a) * .2], s: [.055, .16, .055], c: '#ffe08a' }); }
      b.draw(b.rbox(.3, .62, .06, .03), { p: [.17 * k, .02, -.6], r: [.2, 0, k * .12], c: '#3a2350' }); b.draw(b.ball, { p: [.42 * k, .92, .5], r: [0, k * .7, 0], s: [.22, .16, .1], c: '#ff9c8c' });
    }
    b.draw(b.rbox(.1, .14, .03, .01), { p: [-.4, .62, .545], r: [0, -.65, 0], c: '#7c4dff' }); b.draw(b.cyl, { p: [-.4, .5, .56], r: [PI / 2, 0, -.65], s: [.13, .04, .13], c: GOLD });
    b.push({ p: [0, .73, .66], r: [.1, 0, 0] }); for (const k of [-1, 1]) { b.draw(b.cone, { p: [.13 * k, 0, 0], r: [0, 0, k * PI / 2], s: [.22, .26, .1], c: '#7c4dff' }); b.draw(b.ball, { p: [.24 * k, 0, 0], s: [.05, .2, .1], c: '#9a74ff' }); } b.draw(b.ball, { p: [0, 0, .03], s: .1, c: '#c3aaff' }); b.pop();
  }));
  // visage
  const lk = [sin(t * .9) * .5, wow ? .2 : sad ? -.6 : 0], lid = lol ? .85 : mad ? .3 : sad ? .45 : fart ? .75 : wow ? 0 : Math.max(.18, blink(t));
  for (const k of [-1, 1]) {
    eye(R, [.2 * k, 1.13, .56], wow ? .36 : .31, lk, lid, '#c9303c');
    R.draw(G.cap(R), { p: [.21 * k, 1.38 + (wow ? .1 : 0) + (lol ? .04 : 0) - (mad ? .06 : 0), .62], r: [0, 0, PI / 2 + k * (mad ? .45 : sad ? -.45 : -.12)], s: [.1, .14, .1], c: '#2b1b3d' });
  }
  R.draw(R.ring, { p: [.2, 1.13, .7], r: [PI / 2, 0, 0], s: [.46, .4, .5], c: GOLD }); R.draw(R.ball, { p: [.2, 1.13, .7], s: [.38, .42, .06], c: '#dff6ff', a: .28, glow: .6 }); // monocle
  R.draw(R.ball, { p: [0, .97, .72], s: [.25, .22, .24], c: '#ff9a8f' });
  if (mt > .05) { R.draw(R.ball, { p: [0, .76 - mt * .03, .66], s: [.34 - (wow ? .1 : 0), .1 + mt * .22, .14], c: '#4a0f22' }); if (!wow) R.draw(R.ball, { p: [0, .71 - mt * .06, .7], s: [.2, .04 + mt * .07, .08], c: '#ff6f86' }); }
  for (const k of [-1, 1]) R.draw(curl(R, k), { p: [0, .88 + mt * .035, .73], r: [0, k * .42, k * (sad ? -.4 : mad ? .2 : sin(t * 3) * .04 + mt * .1)], s: 1.02, c: '#2b1b3d' });
  // bras et gants
  for (const k of [-1, 1]) {
    let h = [.86 * k, .42 + b * .04, .2], m = [1.05 * k, .75, 0];
    if (talk) { h = [.95 * k, .85 + sin(t * 6 + k * 1.3) * .22, .42]; m = [1.1 * k, .55, .1]; } if (lol) { h = [.42 * k, .4 + b * .07, .8]; m = [1.15 * k, .5, .4]; }
    if (mad) { h = [.9 * k, 1.35 + sin(t * 24 + k) * .12, .35]; m = [1.2 * k, .8, .1]; } if (sad) { h = [.74 * k, .18, .3]; m = [.95 * k, .6, .1]; } if (wow) { h = [.74 * k, 1.1, .55]; m = [1.2 * k, .7, .3]; }
    if (fart) { h = k > 0 ? [.35, 1.05, .85] : [-.75, .3, -.35]; m = [1.2 * k, .5, .2]; }
    limb(R, [.62 * k, .92, 0], m, h, .17, '#3a2350'); hand(R, h, .32, k);
  }
  // chapeau, mèche et étincelle
  const jp = lol ? b * .12 : wow || fart ? .12 + abs(sin(t * 11)) * .14 : 0;
  R.push({ p: [.05, 1.63 + jp, 0], r: [-.08, 0, -.13 + sin(t * 2.4) * .02] });
  R.draw(R.bake('pa-chapeau', b => {
    b.draw(lathe(b, 'hat', [[0, 0, '#241638'], [.6, 0, '#241638'], [.65, .035, '#4a3468'], [.62, .075, '#4a3468'], [.4, .08, '#33214a'], [.4, .08, '#33214a'], [.385, .3, '#3c2857'], [.43, .62, '#523a74'], [.41, .665, '#5d4384'], [0, .67, '#5d4384']], 30)); b.draw(lathe(b, 'hatb', [[.4, 0], [.42, .015], [.415, .15], [.39, .165]], 30), { p: [0, .09, 0], c: '#8d5bff' });
    b.draw(b.cyl, { p: [-.12, .2, .4], r: [PI / 2, 0, 0], s: [.2, .05, .2], c: GOLD }); b.draw(G.star(b), { p: [-.12, .2, .44], s: .15, c: '#ff4d5e' });
    for (let i = 0; i < 5; i++) b.draw(b.ball, { p: [.4 + i * .035, .22 + i * .085, -.05 - i * .03], r: [0, 0, -.35 - i * .06], s: [.13 - i * .012, .22, .05], c: i % 2 ? '#ff8fb3' : '#ff5c8a' }); // plume
  }));
  R.draw(pipe(R, 'fuse', arc(8, k => [sin(k * 4) * .09, k * .42, 0, .035]), 8), { p: [.05, .64, 0], c: '#f2dcae' });
  const f = [.05 + sin(4) * .09, 1.08, 0], fl = 1 + sin(t * 37) * .2 + (mad ? .7 : 0); R.sprite(T.glow(R), { p: f, s: 1 * fl, c: '#ffb347', a: .8 }); R.draw(G.star(R), { p: f, r: [0, t * 7, t * 5], s: .3 * fl, c: '#fff2b0', glow: 1, shadow: false });
  for (let i = 0; i < 7; i++) { const k = (t * 2.3 + i / 7) % 1, a = i * 2.4 + Math.floor(t * 2.3 + i / 7); R.draw(R.ball, { p: add(f, cos(a) * k * .4, k * .5 - k * k * .6, sin(a) * k * .4), s: .07 * (1 - k) * fl, c: i % 2 ? '#ffd23f' : '#ff7a3c', glow: 1, shadow: false }); }
  R.pop(); R.pop();
  if (sad) for (const k of [-1, 1]) { const q = (t * .8 + (k > 0 ? .5 : 0)) % 1; R.draw(R.ball, { p: [.24 * k, 1.4 - q * .9, .76], s: [.1, .15, .1].map(x => x * bell(q)), c: '#67c8ff', glow: .4, shadow: false }); }
  if (mad) for (const k of [-1, 1]) for (let i = 0; i < 3; i++) { const q = (t * 1.6 + i / 3) % 1; R.draw(R.ball, { p: [k * (.72 + q * .7), 1.75 + q * .5, 0], s: .34 * bell(q), c: '#ffffff', glow: .5, shadow: false }); }
  R.pop();
  if (fart || lol && (t % 2.6) < .9) { const d = [-sin(ry), 0, -cos(ry)]; puff(R, add(p, d[0] * .7 * s, .6 * s, d[2] * .7 * s), d, t, s * (fart ? 1 : .6)); }
}

/* ================================================================ le raton voleur */
export function drawVoleur(R, { p, ry = 0, t, mood = null, talk = false, s = 1 }) {
  const steal = mood === 'vole', ok = mood === 'content', sad = mood === 'triste', fur = '#8b8799', dk = '#3d3549', lt = '#f3eee8', mt = talk ? mouthy(t) : ok ? .7 : 0, b = ok ? abs(sin(t * 7)) : sin(t * 2.7) * .5 + .5, sq = 1 + (b - .5) * (ok ? .1 : .035), sneak = steal ? sin(t * 13) : 0;
  R.push({ p: add(p, 0, ok ? b * .16 : 0), r: [0, ry, 0], s });
  for (const k of [-1, 1]) { const g = sneak * k; R.draw(R.ball, { p: [.2 * k, .1 + Math.max(0, g) * .18, .08 + g * .25], s: [.26, .2, .4], c: dk }); }
  R.push({ p: [0, 0, 0], r: [steal ? .32 : sad ? .12 : .04, 0, sin(t * 1.6) * .03], s: [1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq)] });
  // queue annelée
  R.push({ p: [0, .3, -.32], r: [-.9, 0, 0] }); for (let i = 0; i < 7; i++) { const w = [.2, .29, .34, .36, .35, .29, .19][i]; R.draw(R.ball, { p: [0, .08, 0], s: [w, .26, w], c: i % 2 ? dk : fur }); R.push({ p: [0, .145, 0], r: [.17 + (sad ? -.25 : 0), 0, sin(t * (ok ? 8 : 3) - i * .6) * .16] }); } for (let i = 0; i < 8; i++) R.pop();
  // corps en marinière
  R.draw(R.bake('pa-raton', b => { // corps en marinière, bretelle du sac, foulard
    b.draw(lathe(b, 'raton', [[0, .12, '#6b6579'], [.24, .12, '#6b6579'], [.37, .2, '#7a7489'], [.42, .28, '#8b8799'], [.42, .28, '#ffffff'], [.42, .38, '#ffffff'], [.4, .54, '#ffffff'], [.33, .74, '#ffffff'], [.24, .9, '#ffffff'], [0, .96, '#ffffff']], 30));
    [[.3, .418], [.45, .41], [.6, .383], [.75, .325]].forEach(([y, r], i) => b.draw(lathe(b, 'raie' + i, [[r - .01, 0], [r + .018, .012], [r + .008, .066], [r - .03, .078]], 30), { p: [0, y, 0], c: '#3458c4' }));
    b.draw(b.ring, { p: [0, .88, .02], s: [.66, 1.2, .62], c: '#ff5c6c' }); for (const k of [-1, 1]) b.draw(b.ball, { p: [.06 * k + .16, .78, .33], r: [-.3, 0, k * .4], s: [.1, .24, .05], c: '#ff5c6c' }); b.draw(b.ball, { p: [.16, .87, .33], s: .1, c: '#ff8a94' });
  }));
  const look = [steal ? sin(t * 9) : sin(t * 1.4), sad ? -.5 : 0], lid = ok ? .82 : sad ? .4 : steal ? .1 : Math.max(.22, blink(t, 1));
  R.push({ p: [0, 1.12 + b * .02, .05], r: [sad ? .25 : steal ? -.25 : 0, sin(t * 1.4) * .16, sin(t * 2.1) * .05] });
  R.draw(R.bake('pa-raton-tete', b => {
    b.draw(b.ball, { s: [.86, .72, .7], c: fur }); b.draw(b.ball, { p: [0, .16, .14], s: [.16, .42, .46], c: '#6b6579' });
    for (const k of [-1, 1]) {
      b.draw(b.ball, { p: [.3 * k, -.11, .13], s: [.36, .28, .36], c: lt }); for (let i = 0; i < 3; i++) b.draw(b.cone, { p: [k * (.45 - i * .035), -.06 - i * .09, .06], r: [0, 0, -k * (1.75 + i * .25)], s: [.13, .17, .13], c: lt }); // joues ébouriffées
      b.draw(b.ball, { p: [.19 * k, .03, .245], r: [0, 0, k * -.45], s: [.35, .25, .17], c: dk }); b.draw(b.ball, { p: [.18 * k, .2, .245], r: [0, 0, k * .28], s: [.27, .085, .12], c: lt }); b.draw(b.ball, { p: [.27 * k, -.11, .29], s: [.12, .08, .05], c: '#ffb0b8' });
      for (let i = 0; i < 2; i++) bar(b, [.12 * k, -.12 - i * .035, .44], [.42 * k, -.1 - i * .09, .38], .012, '#5b5269');
    }
    b.draw(b.ball, { p: [0, -.12, .33], s: [.32, .24, .3], c: lt }); b.draw(b.ball, { p: [0, -.05, .475], s: [.13, .095, .09], c: '#1e1628' }); b.draw(b.ball, { p: [.025, -.03, .515], s: [.035, .022, .02], c: '#ffffff' });
    b.draw(lathe(b, 'beret', [[0, 0, '#b02c3a'], [.3, 0, '#b02c3a'], [.4, .06, '#cf3c49'], [.38, .13, '#e04a55'], [.22, .19, '#ec5b63'], [0, .2, '#ec5b63']]), { p: [.04, .28, -.02], r: [-.08, 0, -.2] }); b.draw(b.cyl, { p: [.08, .5, -.03], r: [0, 0, -.2], s: [.05, .1, .05], c: '#b02c3a' });
  }));
  for (const k of [-1, 1]) {
    R.push({ p: [.3 * k, .3, -.03], r: [0, 0, -k * (.35 + (sad ? .5 : 0) + sin(t * 3 + k) * .04)] }); R.draw(R.ball, { p: [0, .08, 0], s: [.28, .32, .15], c: dk }); R.draw(R.ball, { p: [0, .08, .05], s: [.16, .2, .09], c: '#f0a9b4' }); R.pop();
    eye(R, [.165 * k, .045, .3], .165, look, lid, '#574c66');
  }
  if (mt) { R.draw(R.ball, { p: [0, -.2, .43], s: [.17, .03 + mt * .1, .08], c: '#6b1d34' }); }
  R.pop();
  // sac de butin sur l'épaule, mains qui se frottent
  R.push({ p: [-.42, .72, -.34], r: [.2, .3, -.1 + sin(t * (steal ? 13 : 2.7)) * .06] }); R.draw(R.bake('pa-sac', b => {
    b.draw(lathe(b, 'sac', [[0, -.42, '#a87a45'], [.2, -.41, '#a87a45'], [.36, -.28, '#bf9056'], [.4, -.08, '#d6aa70'], [.32, .14, '#e3bb84'], [.14, .3, '#d6aa70'], [.1, .34, '#c79a60'], [.2, .46, '#efcb96'], [.14, .44, '#8a5a2e'], [0, .38, '#8a5a2e']])); b.draw(b.ring, { p: [0, .32, 0], s: [.28, .6, .28], c: '#8a3a4e' });
    b.draw(b.rbox(.2, .18, .04, .015), { p: [.28, -.2, .22], r: [.25, .9, .2], c: '#7aa6d8' }); for (const [x, z, a] of [[.05, .05, .4], [-.06, -.02, 1.6], [.02, -.08, 2.6]]) b.draw(G.coin(b), { p: [x, .47, z], r: [1.3, a, .3], s: .22, c: GOLD }); b.draw(G.heart(b), { p: [-.3, -.1, .26], r: [0, -.85, 0], s: [.26, .26, .1], c: '#8a5a2e' });
  }), { s: 1.12 }); R.pop();
  for (const k of [-1, 1]) {
    let h = [.1 * k, .58 + sin(t * 13) * .03 * k, .5], m = [.5 * k, .45, .25];
    if (steal) { h = [.24 * k, 1.02 + sin(t * 17 + k * 1.5) * .1, .78]; m = [.6 * k, .62, .4]; } if (ok && k > 0) { h = [.62, 1.35, .15]; m = [.65, .7, .1]; } if (ok && k < 0) { h = [-.3, .85, -.1]; m = [-.6, .6, .1]; } if (talk && k > 0) h = [.48, .72 + sin(t * 7) * .14, .42]; if (sad) { h = [.3 * k, .3, .25]; }
    limb(R, [.3 * k, .72, .04], m, h, .13, fur); hand(R, h, .19, k, dk);
  }
  R.pop();
  if (ok) drawPiece(R, { p: [.62, 1.75 + abs(sin(t * 3.5)) * .55, .15], r: t * 9, s: .42 });
  R.pop();
}

/* ================================================================ le marchand : un capybara très calme, une mandarine sur la tête */
export function drawMarchand(R, { p, ry = 0, t, mood = null, talk = false, s = 1 }) {
  const ok = mood === 'content', sad = mood === 'triste', hi = mood === 'salut', fur = '#b67a4b', dk = '#7d4f2f', mt = talk ? mouthy(t) : ok ? .5 : 0, b = sin(t * 1.9) * .5 + .5, sq = 1 + (b - .5) * .03 + (ok ? sin(t * 8) * .03 : 0);
  R.push({ p: add(p, 0, ok ? abs(sin(t * 4)) * .08 : 0), r: [0, ry, ok ? sin(t * 4) * .05 : 0], s });
  for (const k of [-1, 1]) R.draw(R.ball, { p: [.25 * k, .09, .12], s: [.32, .2, .44], c: dk });
  R.push({ p: [0, 0, 0], s: [1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq)] });
  R.draw(R.bake('pa-capy', b => { // corps, tablier brodé, écharpe, sacoche
    b.draw(lathe(b, 'capy', [[0, .08, '#8a5833'], [.34, .09, '#8a5833'], [.5, .2, '#9c6439'], [.55, .42, '#ad7144'], [.52, .68, '#b97c4d'], [.42, .92, '#c08553'], [.3, 1.08, '#c08553'], [0, 1.16, '#c08553']], 30));
    b.draw(b.ball, { p: [0, .47, .14], s: [.88, .86, .92], c: '#239a8c' }); for (let i = 0; i < 9; i++) { const a = (i / 8 - .5) * 2.1; b.draw(b.ball, { p: [sin(a) * .44, .15, .12 + cos(a) * .4], s: [.13, .11, .1], c: '#fff3d6' }); } // volant du bas
    b.draw(b.rbox(.42, .22, .06, .03), { p: [0, .4, .59], r: [.06, 0, 0], c: '#fff3d6' }); b.draw(b.rbox(.42, .04, .07, .015), { p: [0, .5, .585], c: '#ffcf5c' }); b.draw(G.heart(b), { p: [0, .39, .625], s: .15, c: '#ff6f91' }); b.draw(b.cyl, { p: [.14, .56, .575], r: [0, 0, -.2], s: [.035, .18, .035], c: '#ffb52e' }); b.draw(b.cyl, { p: [-.13, .55, .575], r: [0, 0, .15], s: [.035, .16, .035], c: '#ff7aa0' });
    for (const k of [-1, 1]) bar(b, [.26 * k, .8, .4], [.3 * k, 1.0, .1], .07, '#239a8c');
    b.draw(b.ring, { p: [0, .98, .02], s: [.86, 1.4, .8], c: '#ffcf5c' }); b.draw(b.ring, { p: [0, 1.04, .02], s: [.78, 1, .74], c: '#ff9a5c' }); b.draw(b.rbox(.17, .34, .07, .03), { p: [.24, .84, .42], r: [-.2, .2, .1], c: '#ffcf5c' }); b.draw(b.rbox(.18, .06, .08, .02), { p: [.255, .72, .445], r: [-.2, .2, .1], c: '#ff9a5c' });
  }));
  for (const k of [-1, 1]) {
    let h = [.3 * k, .66, .6], m = [.72 * k, .55, .3]; if (talk) h = [(.42 + sin(t * 4 + k) * .06) * k, .72 + sin(t * 5 + k * 1.2) * .09, .6]; if (ok) h = [.1 * k + abs(sin(t * 9)) * .14 * k, .82, .66]; if (hi && k > 0) { h = [.82 + sin(t * 9) * .12, 1.42, .2]; m = [.85, .8, .1]; } if (sad) h = [.42 * k, .34, .5];
    limb(R, [.42 * k, .84, .05], m, h, .18, fur); hand(R, h, .24, k, dk);
  }
  R.push({ p: [0, 1.36 + b * .02 - (sad ? .06 : 0), .08], r: [(sad ? .2 : 0) + (talk ? sin(t * 9) * .03 : 0), sin(t * .8) * .14, hi ? -.1 : sin(t * 1.1) * .03] });
  R.draw(R.bake('pa-capy-tete', b => {
    b.draw(b.rbox(.72, .62, .66, .27), { c: '#bd8250' }); b.draw(b.rbox(.54, .42, .46, .19), { p: [0, -.08, .36], c: '#cf9763' }); b.draw(b.rbox(.36, .17, .08, .04), { p: [0, .05, .57], c: dk }); // museau carré
    for (const k of [-1, 1]) { b.draw(b.ball, { p: [.09 * k, .06, .615], s: [.07, .06, .03], c: '#3b2114' }); b.draw(b.ball, { p: [.3 * k, .3, -.12], r: [0, 0, -k * .4], s: [.19, .21, .13], c: dk }); b.draw(b.ball, { p: [.3 * k, .3, -.07], r: [0, 0, -k * .4], s: [.1, .12, .08], c: '#e0a07f' }); b.draw(b.ball, { p: [.31 * k, -.08, .32], s: [.15, .1, .08], c: '#f59a86' }); for (let i = 0; i < 3; i++) b.draw(b.ball, { p: [(.13 + (i % 2) * .05) * k, -.07 - i * .035, .585], s: .02, c: dk }); }
    for (let i = 0; i < 4; i++) b.draw(b.cone, { p: [(i - 1.5) * .09, .32, .1 - abs(i - 1.5) * .04], r: [.5, 0, (1.5 - i) * .25], s: [.09, .13, .08], c: dk });
  }));
  for (const k of [-1, 1]) {
    eye(R, [.29 * k, .12, .3], .17, [0, 0], ok ? .85 : Math.max(sad ? .5 : .42, blink(t, 2)), '#a56c40');
  }
  R.draw(R.ball, { p: [0, -.17 - mt * .02, .54], s: [.2, .03 + mt * .13, .12], c: '#5b1d25' }); if (mt > .2) R.draw(R.rbox(.12, .07, .04, .015), { p: [0, -.13, .595], c: WHITE });
  R.push({ p: [0, .42 + (ok ? abs(sin(t * 4 - .5)) * .1 : 0), 0], r: [0, 0, sin(t * 1.9) * .07] }); R.draw(R.bake('pa-mandarine', b => { b.draw(b.ball, { s: [.36, .3, .36], c: '#ff9a2e' }); b.draw(b.ball, { p: [-.08, .07, .1], s: [.12, .08, .1], c: '#ffc27a' }); b.draw(b.cyl, { p: [0, .16, 0], s: [.035, .08, .035], c: '#6b4a22' }); for (const k of [-1, 1]) b.draw(b.ball, { p: [.1 * k, .18, 0], r: [0, 0, .3 * k], s: [.2, .035, .11], c: k > 0 ? '#4fae4c' : '#6cc65c' }); })); R.pop();
  R.pop(); R.pop(); R.pop();
}

/** La boutique, sur le plateau : la caméra se pose à côté du personnage et du marchand. v = vue de la case, n = la case, h et m = les pieds des deux, bas = 1 si des boutons couvrent le bas de l'écran. */
export function camBoutique({ v, n, h, m, t = 0, bas = 0 }) {
  const c = [0, 1, 2].map(i => (h[i] + m[i]) / 2), d = [0, 1, 2].map(i => (v.pos[i] - n[i]) * (bas ? .86 : .72)), a = sin(t * .45) * .07, q = [d[0] * cos(a) + d[2] * sin(a), d[1], d[2] * cos(a) - d[0] * sin(a)], l = Math.hypot(...q), y = 1.75 - l * (bas ? .155 : .03);
  return { pos: [c[0] + q[0], c[1] + q[1] + y * .5, c[2] + q[2]], look: [c[0], c[1] + y, c[2]], fov: v.fov, near: v.near };
}
/** Les objets sortent un à un de la sacoche du marchand et flottent en éventail ; t0 = arrivée, tc = instant du choix, sel = rang choisi (-1 : rien). */
export function drawBoutique(R, { t, t0, tc = null, sel = -1, items, h, m }) {
  const { pos, look, fov = 50 } = R.cam, f = nrm([look[0] - pos[0], look[1] - pos[1], look[2] - pos[2]]), x = nrm([-f[2], 0, f[0]]), y = [x[1] * f[2] - x[2] * f[1], x[2] * f[0] - x[0] * f[2], x[0] * f[1] - x[1] * f[0]];
  const loin = Math.hypot(look[0] - pos[0], look[1] - pos[1], look[2] - pos[2]), demi = Math.tan(fov * PI / 360) * loin * Math.min(1, R.size.w / R.size.h), n = items.length, pas = Math.min(1.2, demi * 1.76 / n), g = pas * .98, e = tc == null ? -1 : t - tc;
  const c = [0, 1, 2].map(i => (h[i] + m[i]) / 2), sac = add(m, 0, .9), ou = (a, b) => [0, 1, 2].map(i => c[i] + x[i] * a + y[i] * b - f[i] * .7);
  if (e < .5) { const k = back(seg(t - t0, .2, .9)) * (e > 0 ? 1 - seg(e, 0, .5) : 1); if (k > .02) R.sprite(T.glow(R), { p: ou(0, 3.05), s: pas * n * 1.25 * k, c: '#fff0b8', a: .5, bias: -4 }); }
  items.forEach((o, i) => {
    const j = i - (n - 1) / 2, but = ou(j * pas, 3.05 + (i % 2 ? .2 : -.12) * pas - j * j * pas * .05 + sin(t * 2 + i * 1.3) * .06), u = seg(t - t0, .35 + i * .16, .95 + i * .16), pris = i === sel && e >= 0; let p = [0, 1, 2].map(k => lerp(sac[k], but[k], smooth(u))), s = back(u), bulle = 1; if (u <= 0) return; p[1] += bell(u) * .7;
    if (e >= 0 && !pris) { const w = inC(seg(e, i * .05, .4 + i * .05)); if (w >= 1) return; p = [0, 1, 2].map(k => lerp(p[k], sac[k], w)); p[1] += bell(w) * .5; s *= 1 - w * .85; bulle = 1 - w; }
    if (pris) { const tete = add(h, 0, 2.75), w = smooth(seg(e, .35, .95)), z = inC(seg(e, 1.5, 1.8)); if (z >= 1) return; p = [0, 1, 2].map(k => lerp(lerp(p[k], tete[k], w), h[k] + (k === 1 ? 1 : 0), z)); p[1] += bell(w) * .9; s *= (1 + .45 * back(seg(e, 0, .35))) * (1 - z * .9); bulle = 1 - seg(e, 0, .2); rayons(R, { p, t, s: 3.2 * back(seg(e, 0, .4)) * (1 - z), a: .8 }); }
    drawObjet(R, { id: o.id, p, t: t + i * .6, s: s * g * .72 * (o.no ? .85 : 1) });
    if (bulle > .02) {
      R.draw(R.ball, { p, s: g * 1.18 * s, c: o.no ? '#b9b4cc' : ['#ffd36e', '#8fe3ff', '#ffa8cf', '#b9f08a'][i % 4], a: .26 * bulle, glow: .7, shadow: false }); R.sprite(T.glow(R), { p: [0, 1, 2].map(k => p[k] - x[k] * g * .3 + y[k] * g * .34 - f[k] * .5), s: g * .4 * s, a: .9 * bulle, bias: 4 });
      if (o.p && u >= 1) { const q = [0, 1, 2].map(k => p[k] - y[k] * g * .82 - f[k] * .5), z = back(seg(t - t0, .95 + i * .16, 1.25 + i * .16)) * bulle; R.sprite(R.text(String(o.p), { color: o.no ? '#ff9aa6' : '#ffffff', stroke: o.no ? '#6d0f2a' : '#5a2d00' }), { p: [0, 1, 2].map(k => q[k] + x[k] * g * .2), s: g * .52 * z, bias: 6 }); drawPiece(R, { p: [0, 1, 2].map(k => q[k] - x[k] * g * .24), r: t * 2 + i, s: g * .36 * z }); }
    }
    if (u > .02 && u < 1) etincelles(R, { p, t: t * 1.6 + i, n: 4, s: .5 });
  });
  if (sel >= 0 && e >= 0) {
    const v = items[sel].p; if (v) { drawPieces(R, { p: h, to: m, t0: tc, t, n: -v, label: false }); const k = seg(e, .05, 1.3); if (k > 0 && k < 1) R.sprite(R.text('−' + v, { color: '#ff8a96', stroke: '#6d0f2a' }), { p: [0, 1, 2].map(q => h[q] - x[q] * .1 + y[q] * (1.2 + outC(k) * .5) - f[q] * 1.7), s: .62 * back(cl(k * 5)) * (1 - inC(seg(k, .75, 1))), bias: 8 }); }
    eclats(R, { p: add(h, 0, 2.75), k: seg(e, .9, 1.7), n: 16, s: 1.1 }); onde(R, { p: h, k: seg(e, .95, 1.5), s: 2.6, c: '#ffe27a' });
  }
}

/* ================================================================ les objets */
const finger = (R, a, b, d, c) => { bar(R, a, b, d, c); R.draw(R.ball, { p: b, s: d, c }); };
export function drawObjet(R, { id, p, t = 0, s = 1, spin = true }) {
  const y = sin(t * 2.4) * .05, r = spin ? sin(t * 1.3) * .5 : 0, mini = (k, n, q, z) => { R.push({ p: q, r: [.35, t * 1.2 + n, .1], s: z }); cube(R, DE[k], [n, n + 2, n + 1, n + 4, n + 3, n + 5]); R.pop(); };
  if (id === 'etoile') return star(R, add(p, 0, y * s), [0, face2(t * 1.9), 0], .95 * s, t); if (id === 'piece') return drawPiece(R, { p: add(p, 0, y * s), r: t * 2.4, s: .9 * s });
  R.push({ p: add(p, 0, y * s), s });
  if (id === 'double') { mini('double', 4, [-.26, -.1, 0], .52); mini('double', 1, [.28, .14, -.05], .52); }
  else if (id === 'triple') { mini('triple', 2, [-.3, -.18, .05], .44); mini('triple', 5, [.3, -.16, .05], .44); mini('triple', 3, [0, .26, -.05], .44); }
  else if (id === 'pipe') { mini('pipe', 1, [0, 0, 0], .66); for (let i = 0; i < 3; i++) { const a = t * 2 + i * TAU / 3; R.draw(G.star(R), { p: [cos(a) * .62, sin(t * 3 + i) * .14, sin(a) * .62], r: [0, t * 4, 0], s: .22, c: GOLD2, glow: .5, shadow: false }); } }
  else if (id === 'tortue') { R.push({ r: [.12, r + .5, 0], s: .62 }); R.draw(lathe(R, 'carap', [[.56, -.36], [.66, -.3], [.64, -.12], [.5, .22], [.28, .42], [0, .48]]), { c: '#4fb45e' }); R.draw(R.ring, { p: [0, -.31, 0], s: [1.4, 1.4, 1.4], c: '#ffe7a8' }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; R.draw(R.ball, { p: [cos(a) * .43, .12, sin(a) * .43], s: [.24, .16, .24], c: '#2f8f49' }); } R.draw(R.ball, { p: [0, .42, 0], s: [.34, .16, .34], c: '#2f8f49' }); R.push({ p: [0, .1, 0], s: 1.12 }); turtleBits(R, t); R.pop(); R.pop(); }
  else if (id === 'piege') { R.pop(); R.push({ p: add(p, 0, (y - .1) * s), r: [.75, 0, 0] }); drawPiege(R, { p: [0, 0, 0], t, w: null, s: .85 * s }); return R.pop(); }
  else if (id === 'gant') { // gant de velours qui attrape
    const g = .5 + .5 * sin(t * 4), c = '#8b5cf6'; R.push({ p: [0, -.05, 0], r: [-.1, r, -.12] });
    R.draw(R.rbox(.5, .5, .26, .12), { c }); for (let i = 0; i < 4; i++) { const x = -.18 + i * .12, z = .05 + g * .16, h = i === 0 || i === 3 ? .36 : .43; finger(R, [x, .2, 0], [x * 1.1, h, z * .5], .125, c); finger(R, [x * 1.1, h, z * .5], [x * 1.12, h + .14 * (1 - g * .8), z * 1.5], .12, c); }
    finger(R, [.2, -.05, .04], [.36, .1, .1 + g * .08], .14, c); R.draw(R.rbox(.56, .16, .32, .07), { p: [0, -.3, 0], c: WHITE }); R.draw(G.star(R), { p: [0, -.01, .14], s: .24, c: GOLD }); R.pop();
  } else if (id === 'sifflet') {
    const w = Math.max(0, sin(t * 5)); R.push({ p: [0, 0, 0], r: [.15, r - .5, .12 + w * .06] });
    R.draw(R.bake('pa-sifflet', b => {
      b.draw(puffy(b, 'siff', [...arc(26, k => { const a = PI / 2 + k * (TAU - PI / 2 + .12); return [cos(a) * .3, sin(a) * .3]; }), [.42, .05], [.6, .06], [.62, .09], [.62, .27], [.6, .3], [.3, .3], [.1, .3]], .4, .3), { p: [-.12, -.08, 0], c: '#ff4f73' });
      b.draw(b.rbox(.13, .3, .46, .05), { p: [.36, .1, 0], c: GOLD }); b.draw(b.rbox(.17, .06, .26, .02), { p: [.09, .22, 0], c: '#5e0f2b' }); b.draw(b.ball, { p: [.05, .2, 0], s: .13, c: '#ffe9c2' });
      b.draw(b.ring, { p: [-.45, .1, 0], r: [PI / 2, 0, .4], s: [.24, .34, .24], c: GOLD }); b.draw(pipe(b, 'cordon', arc(14, k => [-.52 - .16 * sin(k * PI), .06 - k * .5, .1 * sin(k * 5), .022]), 6), { c: '#7c5cff' });
    }));
    R.pop(); for (let i = 0; i < 3; i++) { const k = (t * .8 + i / 3) % 1; R.sprite(R.text(i % 2 ? '♪' : '♫', { color: ['#ffe45c', '#8fe3ff', '#ff9cc0'][i], stroke: '#3a1f6b' }), { p: [-.05 + sin(k * 6 + i) * .15 + (i - 1) * .25, .3 + k * .5, .1], s: .4 * bell(k) }); }
  } else if (id === 'fusee') {
    R.push({ p: [0, .08 + abs(sin(t * 21)) * .012, 0], r: [.1, r, -.3], s: .9 });
    R.draw(lathe(R, 'fus', [[0, -.36], [.16, -.36], [.23, -.24], [.26, -.02], [.23, .2], [.17, .36]]), { c: '#fff7ea' }); R.draw(lathe(R, 'nez', [[.172, .355], [.185, .36], [.12, .5], [.05, .6], [0, .63]]), { c: '#ff4f6d' }); R.draw(lathe(R, 'tuy', [[.09, 0], [.17, -.1], [.13, -.1], [0, -.05]]), { p: [0, -.34, 0], c: '#59607a' });
    for (let i = 0; i < 3; i++) { R.push({ r: [0, i * TAU / 3 + .5, 0] }); R.draw(R.extrude('aile', [[.14, -.02], [.4, -.26], [.42, -.46], [.2, -.34]], .07, .02), { c: '#ff4f6d' }); R.pop(); }
    R.draw(R.ring, { p: [0, .08, .235], r: [PI / 2 - .08, 0, 0], s: [.24, .4, .24], c: GOLD }); R.draw(R.ball, { p: [0, .08, .225], s: [.18, .18, .09], c: '#59c2ff', glow: .3 });
    const f = 1 + sin(t * 31) * .2; R.draw(R.cone, { p: [0, -.6 - f * .05, 0], r: [PI, 0, 0], s: [.22, .36 * f, .22], c: '#ff8a2e', glow: .9, shadow: false }); R.draw(R.cone, { p: [0, -.54, .02], r: [PI, 0, 0], s: [.13, .24 * f, .13], c: '#fff0a0', glow: 1, shadow: false });
    R.pop();
  } else R.sprite(R.emoji('🎁'), { s: .9 });
  R.pop();
}

/* ================================================================ la grande roue */
const RC = ['#ff6f9f', '#ffc52e', '#46b6ff', '#8b5cf6', '#4fd1a5', '#ff9a4d', '#5b8dff', '#f472d0'];
const SPIN = (() => { const v = []; let s = 0; for (let i = 0; i <= 200; i++) { const x = i / 200; v.push(s); s += (1 - exp(-x / .05)) * (1 - x) ** 2.1; } return v.map(x => x / v[200]); })(); // part vite, ralentit longtemps
const wheelAt = (u, n, i) => { const x = seg(u, .07, .84), j = x * 200, k = Math.floor(j), q = k >= 200 ? 1 : lerp(SPIN[k], SPIN[k + 1], j - k), st = TAU / n, end = i * st - TAU * (n > 6 ? 5 : 6), w = seg(u, .84, .93); return .3 * bell(u / .07 * .5) * (u < .07 ? 1 : 0) + (u >= .07 ? .3 + (end - .3 - st * .3) * q : 0) + (u >= .84 ? st * .3 * boing(w) : 0); };
/** Numéro du cran passé sous l'aiguille : un « tic » quand il change. */
export const cranRoue = (u, n, i) => Math.floor(-wheelAt(u, n, i) / (TAU / n) + .5);
export const camRoue = ({ p = [0, 0, 0], ry = 0, s = 1, u = 0 } = {}) => { const d = lerp(12.4, 11, smooth(seg(u, .4, .85))) * s; return { pos: [p[0] + sin(ry) * d, p[1] + 3.5 * s, p[2] + cos(ry) * d], look: add(p, 0, 2.75 * s), fov: 48 }; };
export function sceneRoue(R, { u, items, i, p = [0, 0, 0], ry = 0, s = 1, t = u * DUREE.roue }) {
  const n = items.length, st = TAU / n, A = wheelAt(u, n, i), win = seg(u, .9, 1), inn = back(cl(u / .05 + .4), 1.2), bz = 2.95;
  const wedge = R.geo('wedge' + n, () => { const pos = [], idx = [], m = 10, z = .16; for (const sg of [1, -1]) { const o = pos.length / 3; pos.push(0, 0, sg * z); for (let k = 0; k <= m; k++) { const a = PI / 2 + (k / m - .5) * st; pos.push(cos(a) * 2, sin(a) * 2, sg * z); if (k) sg > 0 ? idx.push(o, o + k, o + k + 1) : idx.push(o, o + k + 1, o + k); } } return { pos, nor: pos.map((_, k) => k % 3 === 2 ? Math.sign(pos[k]) : 0), idx }; });
  R.push({ p, r: [0, ry, 0], s: s * inn });
  // pied
  R.draw(R.bake('pa-roue', b => {
    b.draw(lathe(b, 'socle', [[0, 0, '#4a2a9c'], [1.35, 0, '#4a2a9c'], [1.42, .06, '#6a43c9'], [1.35, .18, '#7c55dd'], [1.12, .24, '#7c55dd'], [1.12, .24, '#8a63e8'], [1.02, .4, '#9a76f2'], [.6, .5, '#9a76f2'], [0, .52, '#9a76f2']], 40)); b.draw(lathe(b, 'filet', [[1.1, 0], [1.2, .02], [1.2, .08], [1.08, .1]], 40), { p: [0, .2, 0], c: GOLD });
    for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; b.draw(b.ball, { p: [sin(a) * 1.4, .1, cos(a) * 1.4], s: .11, c: '#ffe58a' }); }
    for (const k of [-1, 1]) { bar(b, [.95 * k, .35, -.42], [.12 * k, bz, -.42], .28, '#8a63e8'); bar(b, [.7 * k, .95, -.3], [.52 * k, 1.35, -.3], .14, GOLD); b.draw(b.ball, { p: [.95 * k, .42, -.42], s: .42, c: GOLD }); } b.draw(b.rbox(1.3, .16, .2, .06), { p: [0, 1, -.42], c: '#6a43c9' });
    b.draw(lathe(b, 'jante', [[2.02, -.2, '#3d2487'], [2.32, -.2, '#3d2487'], [2.4, -.1, '#5a34b8'], [2.4, .12, '#6d45cf'], [2.3, .24, '#7d55e0'], [2.04, .24, '#5a34b8'], [2.02, .2, '#3d2487'], [2.02, -.2, '#3d2487']], 56), { p: [0, bz, 0], r: [PI / 2, 0, 0] });
    for (const r of [2.04, 2.33]) b.draw(lathe(b, 'liseré' + r, [[r + .04, .2], [r, .275], [r - .03, .2]], 56), { p: [0, bz, 0], r: [PI / 2, 0, 0], c: GOLD });
    b.draw(b.cyl, { p: [0, bz, -.35], r: [PI / 2, 0, 0], s: [.7, .3, .7], c: GOLD });
  }));
  for (let k = 0; k < 24; k++) { const a = k / 24 * TAU, on = win > 0 ? (Math.floor(t * 8) + k) % 2 : (k + Math.floor(t * 12)) % 4 === 0; R.draw(R.ball, { p: [cos(a) * 2.18, bz + sin(a) * 2.18, .25], s: .17, c: on ? '#fff6c0' : '#d99a2e', glow: on ? 1 : .15, shadow: false }); }
  R.push({ p: [0, bz, 0], r: [0, 0, A] });
  R.draw(R.cyl, { r: [PI / 2, 0, 0], p: [0, 0, -.2], s: [4.05, .2, 4.05], c: '#3d2487' });
  items.forEach((it, k) => {
    const a = -k * st, w = win > 0 && k === i, z = w ? .1 + .05 * sin(t * 10) : 0, pop = w ? 1 + .25 * boing(win) : 1, col = it.c || RC[(k + (k === n - 1 && n % RC.length === 1 ? 1 : 0)) % RC.length], ch = 2 * Math.tan(Math.min(1.2, st / 2));
    R.push({ r: [0, 0, a], p: [0, 0, z] }); R.draw(wedge, { c: win > 0 && !w ? mix(col, '#2a1850', .45 * win) : col, glow: w ? .4 + .2 * sin(t * 10) : .3 });
    R.draw(R.box, { p: [cos(PI / 2 + st / 2), sin(PI / 2 + st / 2), .17], r: [0, 0, st / 2], s: [.05, 2, .05], c: '#fff4d8', shadow: false });
    const es = Math.min(.8, ch * 1.02) * pop, tx = it.l ? R.text(it.l) : null; if (it.e) R.sprite(R.emoji(it.e), { p: [0, tx ? 1.18 : 1.4, .2], flat: [0, 0, 0], s: es, bias: .1 }); if (tx) R.sprite(tx, { p: [0, 1.74, .21], flat: [0, 0, 0], s: Math.min(.4, ch * 1.62 / tx.ar) * (w ? 1.08 : 1), bias: .2 });
    R.draw(R.ball, { p: [cos(PI / 2 + st / 2) * 1.93, sin(PI / 2 + st / 2) * 1.93, .24], s: .14, c: WHITE, shadow: false }); R.pop();
  });
  R.draw(lathe(R, 'moyeu', [[.52, 0], [.5, .12], [.34, .24], [0, .28]]), { p: [0, 0, .14], r: [PI / 2, 0, 0], c: GOLD }); R.draw(G.heart(R), { p: [0, 0, .42], r: [0, 0, -A], s: .42 * (1 + .12 * abs(sin(t * 4))), c: '#ff4f86' });
  R.pop();
  // aiguille : chaque plot la soulève
  const f = -A / st + .5, fr = f - Math.floor(f), sp = u > .07 && u < .84 ? 1 : 0, fl = sp * Math.max(0, 1 - fr * 2.6) * .55 + (u >= .84 ? .2 * exp(-(u - .84) * 60) : 0);
  R.push({ p: [0, bz + 2.42, .34], r: [0, 0, fl] }); R.draw(puffy(R, 'aig', round([[0, -.62], [.26, .12], [.16, .32], [-.16, .32], [-.26, .12]], .3, 4), .26, .7), { c: '#ff3f62', glow: .12 }); R.draw(R.ball, { p: [0, .1, .13], s: .2, c: GOLD }); R.pop();
  if (win > 0) { const c = [0, bz + 1.35, .6]; rayons(R, { p: add(c, 0, 0, -.2), t: t * 2, s: 3.4 * back(win), a: .55, d: 0 }); eclats(R, { p: [0, bz + 1.6, .6], k: win * .98, n: 20, s: 1.7 }); }
  R.pop();
  if (win > 0) confettis(R, { p: add(p, 0, 0, 0), t: win * 1.6 + 1.4, n: 50, s, h: 7, w: 5 });
}

/* ================================================================ cérémonie finale */
export const ENV_PODIUM = { sky: [.52, .46, .82], ground: [.34, .2, .42], sun: [.85, .74, .62], dir: [.35, 1, .85], fog: '#2a1055', near: 26, far: 70, bg: ['#160830', '#4a2080'], shadow: 8, at: [0, 1.5, 0] };
const DZ = .3, GAP = [0, 0, 2.6, 1.85, 1.36], LAR = [0, 0, 1.9, 1.56, 1.24]; // écart et largeur des socles à 2, 3 ou 4
const plyr = o => o.players || ['a', 'b'].map(w => ({ w, face: o.faces?.[w], stars: o[w]?.st, coins: o[w]?.co }));
const wins = (o, P) => o.win ?? P.filter(x => x.rank === 1).map(x => x.w).join('');
/** Milieu des personnes nommées dans ws ('a', 'bd'…). */
const midX = (P, ws) => { const l = P.map((x, i) => [x.w, (i - (P.length - 1) / 2) * GAP[P.length]]).filter(x => ws && ws.includes(x[0])); return l.length ? l.reduce((n, x) => n + x[1], 0) / l.length : 0; };
export function camPodium(o = {}) {
  const { t = 0, step = 'entree', ts = 0, w } = o, P = plyr(o), W = [0, 0, .3, 1.5, 2][P.length], sway = sin(t * .4) * (P.length > 2 ? .2 : .4), far = { pos: [sway, 4.2, 14.2 + W], look: [0, 2.75, 0], fov: 46 }, mid = { pos: [sway, 3.6, 13 + W], look: [0, 2.8, 0], fov: 46 };
  const blend = (A, B, k) => ({ pos: V(A.pos, B.pos, k), look: V(A.look, B.look, k), fov: lerp(A.fov, B.fov, k) });
  if (step === 'entree') return blend({ pos: [0, 9, 21], look: [0, 4.6, 0], fov: 46 }, far, smooth(cl(ts / 2.2)));
  if (step === 'suspense') return blend(far, mid, smooth(cl(ts / DUREE.suspense)));
  if (step === 'bonus') { const x = midX(P, w); return blend(mid, { pos: [x * .25 + sway, 3.9, 12.6 + W], look: [x * .06, 2.95, 0], fov: 46 }, smooth(seg(ts, .7, 1.6)) * (1 - smooth(seg(ts, 2.5, 3)))); }
  if (step === 'final') { const x = midX(P, wins(o, P)); return blend(far, { pos: [x * .3 + sway, 4.4, 13 + W], look: [x * .08, 3.3, 0], fov: 46 }, smooth(seg(ts, .8, 2.2))); }
  return far;
}
const crown = R => R.geo('crown', () => { const pos = [], idx = [], n = 40; for (let i = 0; i <= n; i++) { const a = i / n * TAU, k = i / n * 5 % 1, h = .16 + .24 * (1 - abs(k * 2 - 1) ** .8); for (const [r, y] of [[.3, 0], [.36, h], [.33, h], [.27, 0]]) pos.push(cos(a) * r, y, sin(a) * r); } for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const a = i * 4 + j, b = a + 4; idx.push(a, a + 1, b + 1, a, b + 1, b); } return soft(pos, idx); });
export function scenePodium(R, o0) {
  const { t, step = 'entree', ts = 0, w, l, e } = o0, P = plyr(o0), N = P.length, win = wins(o0, P), has = (x, k) => !!x && x.includes(k), fin = step === 'final', cnt = step === 'compte', big = [0, 0, 1, .95, .84][N], PX = (N - 1) / 2 * GAP[N];
  // salle : plancher, rideau, guirlandes
  R.draw(R.bake('pa-salle', b => {
    b.draw(lathe(b, 'scene', [[0, -2.2, '#2f1470'], [5.9, -2.2, '#2f1470'], [5.6, -.5, '#4a22a0'], [5.6, -.1, '#6a3ac8'], [5.5, 0, '#7a4bd8'], [4.3, 0, '#6a3fc6'], [0, 0, '#6a3fc6']], 56), { p: [0, 0, -.6] });
    b.draw(lathe(b, 'scene2', [[4.5, 0], [4.42, .05], [3.9, .05], [0, .05]], 56), { p: [0, 0, -.6], c: '#a87af2' }); b.draw(lathe(b, 'scene3', [[4.05, 0], [4.05, .06], [3.95, .06], [3.95, 0]], 56), { p: [0, .005, -.6], c: GOLD2 });
    b.draw(lathe(b, 'scene4', [[5.58, -.18], [5.68, -.18], [5.76, -.07], [5.68, .02], [5.5, 0]], 56), { p: [0, .02, -.6], c: '#ffd76a' });
    for (let i = 0; i < 22; i++) { const f = .25 + i / 21 * (PI - .5); b.draw(G.star(b), { p: [cos(f) * 5.74, -.95, -.6 + sin(f) * 5.74], r: [0, PI / 2 - f, 0], s: [.42, .42, .2], c: i % 2 ? '#8f5bff' : '#ffcf4d' }); } // frise du bord
    const drap = (key, n, f) => b.geo(key, () => { const pos = [], idx = [], col = []; for (let i = 0; i <= n; i++) f(i / n).forEach(([x, y, z, c]) => { pos.push(x, y, z); col.push(...rgb(c)); }); const m = pos.length / 3 / (n + 1); for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, q = a + m; idx.push(a, q, q + 1, a, q + 1, a + 1); } return { ...soft(pos, idx), col }; });
    b.draw(drap('rideau', 150, k => { const x = (k - .5) * 14, w = sin(k * 118), z = w * .2 - cos(x * .22) * 1.6, c = mix('#6e1445', '#d8336a', .5 + w * .5); return [[x, 0, z, mix(c, '#3a0b3c', .35)], [x, 3, z * .97, c], [x, 7, z * .94, mix(c, '#3a0b3c', .3)], [x, 14, z * .9, '#3a0b3c']]; }), { p: [0, -.2, -3.2] });
    b.draw(drap('lambrequin', 120, k => { const x = (k - .5) * 14, w = sin(k * 150), z = .14 * w - cos(x * .22) * 1.3, y = 6.95 - .8 * abs(sin(x * .72 + PI / 2)), c = mix('#7a1250', '#c02a68', .5 + w * .5); return [[x, y - .14, z + .24, '#ffd76a'], [x, y, z + .24, '#ffd76a'], [x, y + .01, z + .22, c], [x, 8.5, z + .05, mix(c, '#3a0b3c', .3)], [x, 14, z, '#3a0b3c']]; }), { p: [0, 0, -2.6] });
    for (const q of [-1, 1]) { b.draw(drap('pan' + q, 40, j => { const k = q < 0 ? 1 - j : j, w = sin(k * 34), g = y => q * (3.1 + k * 1.6 - (y > 2.6 ? (y - 2.6) * .17 * (1 - k * .6) : (2.6 - y) * .1 * (1 - k))), z = .16 * w, c = mix('#8a1a58', '#f04a80', .5 + w * .5); return [0, 1.2, 2.5, 2.8, 4.4, 6.6, 9, 13].map(y => [g(y), y, z, mix(c, '#4a0f45', y > 6 ? .45 : 0)]); }), { p: [0, 0, -1.9] }); b.draw(b.rbox(1.6, .16, .4, .07), { p: [q * 3.85, 2.65, -1.8], r: [0, 0, q * .12], c: '#ffd76a' }); b.draw(b.ball, { p: [q * 3.15, 2.5, -1.6], s: .3, c: '#ffd76a' }); }
  }), { shadow: false });
  for (let i = 0; i < 26; i++) { const f = i / 26 * TAU; if (sin(f) < -.15) continue; R.draw(R.ball, { p: [cos(f) * 5.62, -.3, -.6 + sin(f) * 5.62], s: .2, c: (i + Math.floor(t * 4)) % 2 ? '#fff3b0' : '#ff9a4d', glow: 1, shadow: false }); }
  for (let i = 0; i < 17; i++) { const x = (i - 8) * .5, y = 6.45 - .55 * abs(cos(x * .9)); R.draw(i % 2 ? R.ball : G.star(R), { p: [x, y + sin(t * 2 + i) * .04, -2.2], r: [0, sin(t + i) * .6, 0], s: i % 2 ? .18 : .42, c: i % 2 ? '#fff0b8' : GOLD, glow: i % 2 ? .6 + .4 * sin(t * 5 + i) : .3, shadow: false }); }
  // compteurs et hauteur des podiums
  const got = k => step === 'bonus' && has(w, k) && ts > 1.75 ? 1 : 0, up = {}, best = Math.max(1, ...P.map(x => x.stars || 0)), X = {};
  P.forEach((x, i) => { X[x.w] = i * GAP[N] - PX; const q = cnt ? smooth(seg(ts, .3, 1.9)) : fin ? 1 : 0, rk = has(win, x.w) ? 1 : x.rank || 2; up[x.w] = (N > 2 ? 1.2 : .9) + q * .45 * ((x.stars || 0) / best) + (fin ? back(seg(ts, .9, 1.7), 1.4) * [0, 1, .5, .22, 0][Math.min(4, rk)] * (rk === 1 ? 1 : N > 2 ? 1 : 0) : 0); });
  // projecteurs : ils cherchent, puis se fixent
  for (const k of [-1, 1]) {
    let tx = sin(t * 1.5 + k) * 2.4, on = .5; const tg = step === 'bonus' && ts > .75 ? w : fin && ts > .9 ? win : step === 'entree' && ts > 1.3 || cnt ? '*' : null;
    if (step === 'suspense') { tx = sin(t * 4.6 + k * 1.4) * 2.2; on = .75; } if (tg) { const li = P.filter(x => tg === '*' || has(tg, x.w)), g = X[(k < 0 ? li[0] : li[li.length - 1])?.w] ?? 0, z = smooth(cl((ts - (step === 'bonus' ? .75 : .9)) / .35)); tx = lerp(tx, g, z); on = .5 + .4 * z; }
    const s0 = [k * 3.4, 8.2, 1.2], g = [tx, 0, DZ], v = [g[0] - s0[0], g[1] - s0[1], g[2] - s0[2]], L = Math.hypot(...v);
    R.draw(lathe(R, 'faisceau', [[.13, -.5], [.02, .5]], 24), { p: V(s0, g, .5), r: [Math.acos(-v[1] / L), Math.atan2(-v[0], -v[2]), 0], s: [L, L, L], c: '#fff2c4', a: on * .2, glow: 1 }); R.draw(R.disc, { p: [tx, .05, DZ], s: [2.5, 1, 2], c: '#fff2c4', a: on * .4, glow: 1, bias: -4 });
    R.push({ p: s0, r: [Math.acos(-v[1] / L), Math.atan2(-v[0], -v[2]), 0] }); R.draw(R.cyl, { p: [0, .15, 0], s: [.55, .6, .55], c: '#2b1b3d' }); R.pop();
  }
  // les deux personnes, chacune sur son socle
  P.forEach((pl, i) => {
    const k = pl.w, x = X[k], M = TEAM[k], sg = i < N / 2 ? -1 : 1, late = (N / 2 - .5 - abs(i - (N - 1) / 2)) * -.32 + (N > 2 ? .32 : 0) + (i % 2) * .1, st = (pl.stars || 0) + got(k), co = pl.coins || 0, h = up[k], top = [x, h, DZ], lw = LAR[N];
    R.draw(R.bake(`pa-podium${k}${N}`, b => { // socle : colonnes d'angle, moulures, coussin
      b.draw(b.rbox(lw, 2.8, 1.7, .14), { p: [0, -1.4, 0], c: M.c }); b.draw(b.rbox(lw + .14, .16, 1.86, .07), { p: [0, -.09, 0], c: GOLD }); b.draw(b.rbox(lw - .08, .08, 1.6, .04), { p: [0, 0, 0], c: M.l }); b.draw(b.rbox(lw + .07, .06, 1.78, .03), { p: [0, -.24, 0], c: M.d });
      for (const q of [-1, 1]) { b.draw(b.cyl, { p: [q * (lw / 2 - .06), -1.5, .8], s: [.17, 2.5, .17], c: M.l }); b.draw(b.ball, { p: [q * (lw / 2 - .06), -.2, .84], s: .16, c: GOLD }); }
      for (let y = 0; y < 3; y++) for (const q of [-1, 0, 1]) b.draw(G.star(b), { p: [q * lw * .27, -1.5 - y * .42 - (q ? 0 : .2), .85], s: [.2, .2, .08], c: M.l });
    }), { p: [x, h, DZ] });
    let o = { p: top, w: k, face: pl.face, s: big, t: t + i * .37, ry: -Math.sign(x) * .15 };
    if (step === 'entree') { // arrivent en courant des coulisses, sautent sur leur socle et saluent
      const q = seg(ts, .25 + late, 1.15 + late), j = seg(ts, 1.15 + late, 1.65 + late), z = saut(j, 1); if (!q) return;
      o = { ...o, p: [lerp(sg * 5.4, x, q), lerp(0, h, smooth(z.k)), DZ + 1.75 * (1 - z.k)], ry: -sg * PI / 2 * (1 - smooth(seg(q, .85, 1))), run: j ? 0 : 1 - .6 * seg(q, .85, 1), ph: q * 5.4 * (1 - abs(x) / 5.4) * 5.5, jump: z.jump, sq: j && j < 1 ? z.sq : 1, vy: z.vy, land: j >= 1 ? ts - 1.65 - late : undefined, act: j >= 1 ? 'salut' : null };
    } else if (step === 'suspense') o = { ...o, mood: 'peur' };
    else if (step === 'bonus') { const g = has(w, k), j = seg(ts, 1.5, 2.1); if (ts < .75) o.mood = 'peur'; else if (g) o = { ...o, act: ts > 1.2 && ts < 2.7 ? 'porte' : null, mood: ts >= 2.7 ? 'joie' : null, jump: bell(j) * .5, vy: j && j < 1 ? (1 - 2 * j) * 4 : 0, land: j >= 1 ? ts - 2.1 : undefined }; else o = { ...o, act: ts > 1.9 ? 'bravo' : null, mood: ts > 1.9 ? null : 'triste' }; }
    else if (cnt) o = { ...o, act: 'pense' };
    else if (fin) o = ts < .9 ? { ...o, mood: 'peur' } : has(win, k) ? { ...o, mood: ts % 5 > 3.6 ? null : 'joie', act: ts % 5 > 3.6 ? 'tourne' : null } : ts < 2 ? { ...o, mood: 'triste' } : { ...o, act: 'bravo' };
    if (fin && ts > 1.7 && has(win, k) && pl.dance) pl.dance(R, { ...o, act: null }); else drawHero(R, o);
    // plaque : étoiles et pièces
    const vis = back(cl(step === 'entree' ? (ts - 1.8) / .4 : 1)); if (vis > .02) {
      const roll2 = v => cnt ? Math.round(v * smooth(seg(ts, .3, 1.9))) : v, bump = got(k) ? 1 + .5 * exp(-(ts - 1.75) * 5) : 1, z = DZ + .88, two = N > 2; // à 3 ou 4 : deux lignes
      const y = h - (two ? .62 : .5), pw = two ? lw - .3 : 1.6, sx = two ? -pw * .24 : -.52, cx = two ? -pw * .24 : .22, sy = two ? y + .2 : y, cy = two ? y - .21 : y, tw = two ? pw * .46 : .42;
      const tS = R.text(String(roll2(st)), { color: M.d, stroke: null }), tC = R.text(String(roll2(co)), { color: '#8a5200', stroke: null });
      R.draw(R.rbox(1, 1, 1, .08), { p: [x, y, z - .02], c: '#fff6e4', s: [pw * vis, (two ? .92 : .62) * vis, .12] });
      star(R, [x + sx, sy, z + .14], [0, sin(t * 2) * .4, 0], (two ? .38 : .42) * vis * bump, t); R.sprite(tS, { p: [x + sx + tw * .5 + .16, sy - .01, z + .16], s: (two ? .44 : .52) * vis * bump, flat: [0, 0, 0] });
      drawPiece(R, { p: [x + cx, cy, z + .12], r: sin(t * 2 + 1) * .4, s: (two ? .28 : .32) * vis }); R.sprite(tC, { p: [x + cx + tw * .5 + .16, cy - .01, z + .16], s: Math.min(two ? .4 : .42, .5 / tC.ar) * vis, flat: [0, 0, 0] });
    }
    // étoile bonus qui tombe du ciel dans ses mains
    if (step === 'bonus' && has(w, k)) { const q = seg(ts, 1, 1.75), y = lerp(8.4, h + 2.5 * big, inC(q)), g = ts - 1.75; if (q > 0) { const c = [x, (g > 0 ? h + 2.5 * big + bell(seg(ts, 1.5, 2.1)) * .5 : y) + (g > 0 ? sin(t * 5) * .03 : 0), DZ + .1]; rayons(R, { p: c, t, s: (g > 0 ? 4.6 : 2.6) * big, a: .8 }); star(R, c, [0, g > 0 ? sin(t * 3) * .3 : ts * 13, 0], 1.2 * big * (g > 0 ? 1 + .4 * exp(-g * 5) * cos(g * 15) : 1), t); if (g < 0) for (let i = 1; i < 8; i++) R.draw(R.ball, { p: [x + sin(i * 2 + t * 9) * .12, y + i * .28, DZ], s: .24 - i * .027, c: i % 2 ? '#fff3b0' : '#ff9cc0', glow: 1, shadow: false }); else { eclats(R, { p: c, k: g / .9, n: 18, s: 1.4 }); onde(R, { p: [x, h, DZ], k: g / .6, s: 4, c: '#ffe27a' }); } } }
    // couronne
    if (fin && has(win, k)) { const q = seg(ts, 1.5, 2.2), hy = h + (skin[k] ? 1.95 * big + sin(t * 3) * .05 : 2.05 * big + abs(sin(o.t * 6)) * .24 * (ts % 5 > 3.6 ? 0 : 1)); if (q > 0) { R.push({ p: [x + .02, lerp(h + 6, hy, q < .7 ? inC(q / .7) : 1) + (q >= .7 ? bell((q - .7) / .3) * .35 : 0), DZ + .02], r: [0, t * .6, -.1], s: 1.15 * big }); R.draw(crown(R), { c: GOLD, glow: .2 }); for (let i = 0; i < 5; i++) { const f = (i + .5) / 5 * TAU; R.draw(R.ball, { p: [cos(f) * .345, .43, sin(f) * .345], s: .11, c: i % 2 ? '#ff4f86' : '#7fd8ff', glow: .4 }); } R.pop(); } rayons(R, { p: [x, h + 1.2, -1], t, s: 6.5 * back(seg(ts, .9, 1.5)), a: .5 }); }
  });
  // au milieu : suspense, titre du bonus
  if (step === 'suspense') { const c = [sin(t * 3.2) * 1.3, 4.6 + abs(sin(t * 6.4)) * .3, .4], z = back(cl(ts / .4)); star(R, c, [0, t * 9, 0], 1.3 * z, t); R.sprite(R.text('?', { color: '#ffffff', stroke: '#5b2fc0' }), { p: add(c, 0, 0, .5), s: .95 * z, bias: 1 }); etincelles(R, { p: c, t, n: 7 }); }
  if (step === 'bonus' && (l || e)) { const z = back(cl(ts / .35)) * (1 - inC(seg(ts, 2.75, 3))); if (z > .02) { if (e) R.sprite(R.emoji(e), { p: [0, 6.75, .6], s: 1.15 * z, rot: sin(t * 4) * .08, bias: 2 }); if (l) { const tx = R.text(l, { color: '#ffe45c', stroke: '#3a1460' }); const h = Math.min(.72, 3.7 / tx.ar), wd = h * tx.ar + .35; R.sprite(tx, { p: [0, 5.75, .75], s: h * z, bias: 2 });
    R.push({ p: [0, 5.75, .55], r: [0, 0, sin(t * 2) * .012], s: z }); R.draw(R.rbox(1, 1, 1, .3), { s: [wd + .14, .98, .12], p: [0, 0, -.05], c: GOLD, glow: .2 }); R.draw(R.rbox(1, 1, 1, .3), { s: [wd, .84, .16], c: '#5a2aa8', glow: .25 }); for (const k of [-1, 1]) star(R, [k * (wd / 2 + .08), 0, .14], [0, sin(t * 3) * .5, k * .2], .5, t); R.pop(); } } }
  if (fin && ts > .9) {
    const q = ts - .9; confettis(R, { p: [0, 0, .5], t: q + .4, n: 72, h: 8.5, w: 7.5 }); if (q < .9) for (const k of [-1, 1]) eclats(R, { p: [k * 2.6, .6, 1.6], k: q / .9, n: 14, s: 2.4 });
    for (let i = 0; i < 4; i++) { const c = q * .55 + i * .27 - .2, m = Math.floor(c); if (c > 0) artifice(R, { p: [(H(i + m * 7) - .5) * 5, 5.2 + H(i + m * 7, 1) * 1.8, -1.9], k: c - m, c: CONF[(i + m) % 5], s: .85, n: 16 }); }
    if (win.length > 1) for (let i = 0; i < 5; i++) { const k = (t * .5 + i / 5) % 1; R.draw(G.heart(R), { p: [sin(k * 6 + i) * .3, 2 + k * 2.6, .8], r: [0, sin(t * 2 + i) * .5, 0], s: .5 * bell(k), c: '#ff4f86', glow: .3, shadow: false }); }
  }
}

/* ================================================================ préparation */
const LOURD = [
  (R, p) => drawBaron(R, { p, t: 1 }), (R, p) => drawVoleur(R, { p, t: 1 }), (R, p) => drawMarchand(R, { p, t: 1 }), (R, p) => sceneRoue(R, { u: .5, items: [{ l: 'a' }, { l: 'b' }], i: 0, p }),
  ...OBJETS.map(id => (R, p) => drawObjet(R, { id, p, t: 1 })), (R, p) => { drawEtoile(R, { p, t: 1 }); drawPieces(R, { p, t: .3, n: 1 }); drawFleche(R, { p, dir: 0, t: 1 }); }, ...['normal', 'double', 'triple', 'pipe', 'tortue'].map(kind => (R, p) => drawDe(R, { p, t: 1, kind })),
];
/** À appeler entre begin et end, une valeur de i par image : dessine hors de vue pour fabriquer les formes et les images. */
export function prepare(R, i) { if (i >= LOURD.length) return false; LOURD[i](R, [0, -400, 0]); return true; }
