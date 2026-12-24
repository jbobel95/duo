// party-espace-plan.js — « Station Zinzin », la carte spatiale de Duo Party : les cases, les planètes et les textes. Aucun dessin ici (voir party-espace.js).
//   plan { id, name, e, phrase, nodes, spots, event, textes }   ·   ASTRES, surface(x, z) et ZONE servent au décor
import { allege } from './party-cases.js';
const TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t;

/** Les planètes : centre (x, z), rayon R, hauteur du sommet y, creux b entre le sommet et l'équateur ; e = rondeur (grand = sommet plat). */
export const ASTRES = {
  base: { x: 0, z: 18.6, R: 9.2, y: 1.2, b: 3.2, e: 2.5 },
  cristal: { x: 19.6, z: 9.8, R: 8.2, y: 2.3, b: 3, e: 2.5 },
  jungle: { x: 19, z: -11.4, R: 9.6, y: 4.3, b: 3.6, e: 2.4 },
  bague: { x: -1, z: -22.6, R: 6.4, y: 7, b: 3.4, e: 2.3 },
  diner: { x: -19.6, z: -12, R: 8.6, y: 4.6, b: 3.2, e: 2.6 },
  roc1: { x: -25.4, z: .6, R: 2.9, y: 3.7, b: 1.3, e: 3.4 },
  roc2: { x: -24.6, z: 7.4, R: 3.3, y: 3, b: 1.4, e: 3.4 },
  roc3: { x: -17.2, z: 12.4, R: 3.4, y: 2.2, b: 1.4, e: 3.4 },
  roc4: { x: -18, z: 3.4, R: 2.8, y: 3.1, b: 1.2, e: 3.4 },
};
/** L'anneau de la planète Bague : on marche dessus. */
export const ANNEAU = { x: -1, z: -22.6, r0: 7.5, r1: 11.2, y: 5.5 };
/** Hauteur du sol en (x, z), ou null au-dessus du vide ; `marge` = part du rayon où l'on peut marcher. */
export function surface(x, z, marge = 1) {
  for (const k in ASTRES) { const a = ASTRES[k], r = Math.hypot(x - a.x, z - a.z) / a.R; if (r < marge) return a.y - a.b * (1 - Math.pow(1 - Math.pow(r, a.e), 1 / a.e)); }
  const r = Math.hypot(x - ANNEAU.x, z - ANNEAU.z); return r > ANNEAU.r0 + (1 - marge) && r < ANNEAU.r1 - (1 - marge) ? ANNEAU.y : null;
}

/* ================================================================ le chemin */
function courbe(pts, ferme, n = 20) { // courbe lisse par les points [[x, z]…]
  const o = [], L = pts.length, at = i => ferme ? pts[(i + L) % L] : pts[Math.max(0, Math.min(L - 1, i))];
  for (let i = 0; i < (ferme ? L : L - 1); i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), f = (j, t) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
    for (let k = 0; k < n; k++) o.push([f(0, k / n), f(1, k / n)]);
  }
  o.push(ferme ? pts[0] : pts[L - 1]); return o;
}
function egal(q, n) { // n intervalles égaux → n + 1 points
  const d = [0]; for (let i = 1; i < q.length; i++) d.push(d[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]));
  const o = []; for (let k = 0, i = 1; k <= n; k++) { const s = d[d.length - 1] * k / n; while (i < d.length - 1 && d[i] < s) i++; const t = (s - d[i - 1]) / (d[i] - d[i - 1] || 1); o.push([lerp(q[i - 1][0], q[i][0], t), lerp(q[i - 1][1], q[i][1], t)]); }
  return o;
}
const TYPES = { D: 'depart', b: 'bleu', r: 'rouge', c: 'chance', o: 'objet', n: 'baron', u: 'duel', p: 'pass' }, EV = { 1: 'volcan', 2: 'pont', 3: 'vague', 4: 'tornade' };
const nodes = [], event = {};
const pose = (p, k) => { const id = nodes.length; nodes.push({ id, p: [+p[0].toFixed(3), 0, +p[1].toFixed(3)], next: [], k: EV[k] ? 'event' : TYPES[k] }); if (EV[k]) event[id] = EV[k]; return id; };
/** Hauteurs : posées sur le sol des planètes, en pente douce au-dessus du vide. */
function hauteurs(ids, y0, y1) {
  const h = ids.map(i => surface(nodes[i].p[0], nodes[i].p[2], .82)), L = ids.length;
  for (let i = 0; i < L; i++) if (h[i] == null) { let a = i - 1, b = i; while (b < L && h[b] == null) b++; const ha = a < 0 ? y0 : h[a], hb = b < L ? h[b] : y1; for (let j = i; j < b; j++) { const u = (j - a) / (b - a); h[j] = lerp(ha, hb, u) + .45 * Math.sin(u * Math.PI); } i = b; }
  ids.forEach((i, k) => { nodes[i].p[1] = +(h[k] + .12).toFixed(3); });
}
const TOUR = 'Dbcpb3bobr1bbpubbbbopr' + 'b3bnpb4bbrobcb1bb2brbb' + 'ubpbcrbb3bobpbnrb4pbb';
{
  const q = egal(courbe([[0, 22.6], [4, 22.2], [7, 19.6], [10, 17.2], [13.4, 15.6], [17, 15], [21, 14.8], [24.4, 12], [24.6, 8.2], [21.8, 4.9], [19.4, 2.2], [19.2, -1.4], [21.4, -4.6], [24.4, -7], [25.6, -10], [24.4, -14.4], [20.6, -17.2], [16, -17.6], [12, -19.4], [8.2, -20.6], [7, -17.6], [4, -14.8], [-1, -13.4], [-6, -14.8], [-9.4, -18], [-12.2, -20], [-14.6, -17], [-14.6, -12.6], [-16.4, -8.8], [-20, -7], [-23.6, -8], [-26.4, -7.2], [-26.8, -3.8], [-25.4, 0], [-26.4, 4], [-24.4, 7.6], [-20.6, 9.2], [-17.6, 11.8], [-15.4, 15.2], [-11.4, 17], [-7.6, 18.8], [-4.4, 21.8]], true), TOUR.length);
  q.pop(); const tour = q.map((p, i) => pose(p, TOUR[i])); tour.forEach((id, i) => nodes[id].next.push(tour[(i + 1) % tour.length])); hauteurs(tour);
}
const pres = (x, z) => { let m = 1e9, o = 0; for (const n of nodes) { const d = Math.hypot(n.p[0] - x, n.p[2] - z); if (d < m) { m = d; o = n.id; } } return o; };
function branche(de, vers, pts, ks) { // un autre chemin, de la case la plus proche de `de` à celle de `vers`
  const a = pres(...de), b = pres(...vers), xz = i => [nodes[i].p[0], nodes[i].p[2]], ids = egal(courbe([xz(a), ...pts, xz(b)], false), ks.length + 1).slice(1, -1).map((p, i) => pose(p, ks[i]));
  nodes[a].next.push(ids[0]); ids.forEach((id, i) => nodes[id].next.push(ids[i + 1] ?? b)); hauteurs(ids, nodes[a].p[1] - .12, nodes[b].p[1] - .12); return ids;
}
export const TROU = branche([19.4, 2.2], [-14.6, -10.6], [[15.4, 1.6], [10.6, .4], [5.4, -1.2], [0, -2], [-5.4, -3.2], [-10.4, -6.2]], 'rb2br4b2rbu2b');
export const SERRE = branche([19.2, -2.8], [16, -17.6], [[16.4, -5], [13.2, -8], [12.8, -12.6]], 'obcobc');
export const COUPOLE = branche([8.2, -20.6], [-9.4, -18], [[3.4, -21.4], [-1, -20.4], [-5.2, -21.2]], 'cbobub');
export const FAILLE = branche([-25.4, 0], [-19, 10.6], [[-21.6, 1.8], [-18, 3.4], [-16.2, 7]], 'rb1bu');

const spots = { depart: 0, shop: [3, 26, 46], voleur: [13, 56], banque: [20, 62], etoiles: [1, 8, 12, 17, 22, 30, 35, 42, 45, 47, 53, 63, TROU[1], TROU[6], SERRE[1], SERRE[4], COUPOLE[3], FAILLE[3]] };
const textes = { // [émoji, bonne issue, mauvaise issue]
  volcan: ['☄️', ['Canon à comètes !', 'Pluie d\'or : 10 pièces ici, 4 pour les autres'], ['Canon à comètes !', 'Boum ! Atterrissage au pif']],
  pont: ['🕳️', ['Le trou noir éternue', 'Il recrache 8 pièces pleines de bave'], ['Le trou noir a un petit creux', '5 pièces avalées, retour au départ']],
  vague: ['🌬️', ['Vent solaire !', 'Il apporte 8 pièces toutes chaudes'], ['Vent solaire !', 'Brushing raté et 3 cases en arrière']],
  tornade: ['🌀', ['Téléporteur en panne', 'Tout le monde change de place'], ['Téléporteur en panne', 'Tout le monde change de place']],
};
/** Carte d'origine : 95 points. */
export const fin = { id: 'espace', name: 'Station Zinzin', e: '🚀', phrase: 'Ici, même les vaches prennent la soucoupe.', nodes, spots, event, textes };
/** La carte jouée : 54 cases. */
export const plan = allege(fin, `0:depart 1:bleu* 3:pass 5:event.vague 7:objet 9:rouge 11:bleu* 13:pass 15:bleu 17:bleu* 18:bleu* 20:pass 22:bleu* 24:event.vague 26:pass 27:bleu* 29:bleu 31:rouge 33:chance 35:bleu* 36:event.volcan 38:bleu
  40:baron 41:rouge 43:bleu* 44:duel 46:pass 48:chance 49:rouge 51:bleu* 53:bleu* 54:objet 56:pass 58:baron 60:event.tornade 62:pass 64:bleu*
  66:rouge 68:event.pont 70:event.tornade 72:bleu* 74:event.pont 76:bleu* 78:objet 80:chance 82:bleu* 83:objet 84:chance 86:objet 87:bleu* 89:duel 90:rouge 92:event.volcan 94:bleu*`);
