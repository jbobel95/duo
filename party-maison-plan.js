// party-maison-plan.js — « La Maison des Géants » : les cases de la carte, sans aucun dessin (chargé dès l'ouverture de l'app).
// Le décor est dans party-maison.js. `meubles` : hauteur de ce qui porte le chemin, partagée avec le décor.
import { allege } from './party-cases.js';

/** Meubles vus du ciel : [nom, x0, x1, z0, z1, hauteur du dessus]. Le plus haut gagne. */
export const meubles = [
  ['tapis', -13, 13, 6.9, 14, .22], ['mousse', 18.2, 35.4, -3, 13.2, .22],
  ['table', -6, 7.4, 0, 6, 2.6], ['assise', -7.1, 8.1, -13, -5.4, 4], ['bras', -9.5, -7.1, -13, -5.1, 5.4], ['bras', 8.1, 10.7, -13, -5.1, 5.4], ['dossier', -9.4, 10.6, -14.6, -13, 6.1],
  ['rebord', 0, 17.6, -18, -13.6, 6.1], ['bureau', 13, 34.6, -18, -5.2, 5], ['chevet', -14.5, -9.6, -13.4, -6, 4.5], ['lit', -31, -16.6, -17.2, -.4, 3.4], ['oreillers', -30, -19, -17, -12.2, 4.6],
];
const cl = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;
export const solPlan = (x, z) => { let y = 0; for (const m of meubles) if (m[5] > y && x > m[1] && x < m[2] && z > m[3] && z < m[4]) y = m[5]; return y; };

/** Courbe lisse passant par les points [[x,z]…]. */
function courbe(pts, ferme, n = 8) {
  const o = [], L = pts.length, at = i => ferme ? pts[(i + L) % L] : pts[cl(i, 0, L - 1)], f = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < (ferme ? L : L - 1); i++) { const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2); for (let k = 0; k < n; k++) o.push([f(a[0], b[0], c[0], d[0], k / n), f(a[1], b[1], c[1], d[1], k / n)]); }
  if (!ferme) o.push(pts[L - 1]);
  return o;
}
/** n intervalles égaux le long d'une courbe → n points (fermée) ou n + 1. */
function egal(c, n, ferme) {
  const q = ferme ? [...c, c[0]] : c, d = [0], o = [];
  for (let i = 1; i < q.length; i++) d.push(d[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]));
  for (let k = 0, i = 1; k < (ferme ? n : n + 1); k++) {
    const s = d[d.length - 1] * k / n; while (i < d.length - 1 && d[i] < s) i++;
    const t = (s - d[i - 1]) / (d[i] - d[i - 1] || 1); o.push([lerp(q[i - 1][0], q[i][0], t), lerp(q[i - 1][1], q[i][1], t)]);
  }
  return o;
}

const nodes = [], event = {}, etoiles = [];
/** k : genre de la case ; « event:pont » = événement ; « * » = une étoile peut s'y poser. */
const add = ([x, z], k, next) => { const id = nodes.length; if (k.endsWith('*')) { etoiles.push(id); k = k.slice(0, -1); } const [a, e] = k.split(':'); nodes.push({ id, p: [+x.toFixed(3), 0, +z.toFixed(3)], next, k: a }); if (e) event[id] = e; return id; };
{
  // le grand tour : tapis, coin des jouets, bureau, canapé, lit, toboggan de couverture, parquet
  const K = ['depart', 'bleu*', 'pass', 'bleu*', 'bleu', 'event:vague', 'bleu', 'rouge', 'bleu', 'bleu*', 'pass', 'event:volcan', 'pass', 'rouge', 'bleu', 'objet', 'rouge', 'bleu', 'event:tornade', 'bleu',
    'bleu*', 'pass', 'bleu*', 'chance', 'baron', 'bleu', 'bleu*', 'event:pont', 'rouge', 'bleu', 'event:pont', 'bleu*', 'objet', 'bleu', 'pass', 'bleu*', 'duel', 'bleu', 'bleu', 'pass',
    'bleu', 'rouge', 'event:tornade', 'bleu*', 'bleu', 'bleu', 'event:volcan', 'bleu', 'chance', 'bleu*', 'pass', 'event:vague', 'bleu', 'bleu', 'duel', 'bleu*', 'rouge', 'objet', 'bleu'], T = K.length;
  egal(courbe([[0, 11.2], [4, 11.7], [8, 10.7], [12, 10.4], [16, 11.6], [20, 10.8], [24, 10.7], [28, 10.4], [31, 8], [31.3, 4], [31.1, -1], [31, -4.6], [29.4, -7.2], [26, -8.3], [22, -7.2], [18, -7.9], [15, -7.3], [11, -6.9], [7.4, -7.1], [3.4, -6.7], [-1, -7.2], [-5, -6.8], [-9, -6.8], [-13, -7.4], [-18, -7.3], [-22, -8.5], [-25.6, -7.4], [-27.3, -4.6], [-27, -1], [-26.6, 3], [-25.2, 6.4], [-22.2, 8.6], [-18.6, 9.6], [-14.4, 11], [-10, 11.2], [-5.6, 10.4]], true), T, true)
    .forEach((p, i) => add(p, K[i], [(i + 1) % T]));
}
/** Un embranchement de la case a à la case b. */
function branche(a, b, pts, K) {
  const n = K.length, xz = i => [nodes[i].p[0], nodes[i].p[2]], d = nodes.length; nodes[a].next.push(d);
  egal(courbe([xz(a), ...pts, xz(b)], false), n + 1, false).slice(1, -1).forEach((p, i) => add(p, K[i], [i < n - 1 ? d + i + 1 : b]));
}
branche(4, 34, [[9.3, 8], [8.6, 5.6], [6, 4.2], [3, 3.9], [0, 3.8], [-2.8, 2.6], [-4, 0], [-4.5, -3]], ['bleu', 'rouge', 'event:pont', 'bleu*', 'baron', 'bleu*', 'rouge', 'event:tornade', 'bleu']); // raccourci risqué : la table basse
branche(8, 14, [[20.6, 8], [21.8, 5.3], [24, 4], [26.8, 4.2]], ['chance', 'objet', 'bleu*', 'duel', 'objet', 'event:volcan']); // détour payant : les jouets
branche(25, 33, [[16.2, -10.2], [14.8, -12.8], [12.4, -14.9], [9.5, -15], [6.5, -15], [3.5, -14.9], [1.3, -14.7], [-.4, -11.3], [-1.8, -9.3]], ['bleu', 'chance', 'bleu*', 'event:tornade', 'bleu', 'objet', 'bleu*', 'rouge', 'event:pont']); // le rebord de la fenêtre
branche(40, 43, [[-20.6, -11], [-22.4, -13.4], [-25, -14], [-27.2, -13.4], [-28.8, -10.9], [-28.8, -7.6]], ['objet', 'bleu*', 'chance', 'bleu', 'objet', 'duel']); // les oreillers
branche(37, 53, [[-13, -4.6], [-12.6, -2], [-12.8, .6], [-13.2, 3.2], [-13.6, 5.8], [-14, 8.2]], ['rouge', 'bleu', 'event:volcan', 'rouge', 'bleu*', 'event:vague', 'bleu']); // raccourci : la descente du chevet
{ // hauteurs : posée sur son meuble, ou en marche d'escalier de 0,9 au plus avant le suivant
  const y = nodes.map(n => solPlan(n.p[0], n.p[2]) + .1), M = .9;
  for (let bouge = true; bouge;) { bouge = false; for (const n of nodes) for (const q of n.next) { const a = y[n.id], b = y[q]; if (b - a > M + 1e-6) { y[n.id] = b - M; bouge = true; } else if (a - b > M + 1e-6) { y[q] = a - M; bouge = true; } } }
  nodes.forEach((n, i) => { n.p[1] = +y[i].toFixed(2); }); nodes[27].p[1] = 5.3; // au milieu de la règle
}
/** Carte d'origine : 96 points. */
export const fin = {
  id: 'maison', name: 'La Maison des Géants', e: '🏠', phrase: 'Tout petits, sous le nez d\'un chat qui dort (pour l\'instant).', nodes, event,
  spots: { depart: 0, shop: [10, 21, 50], voleur: [12, 34], banque: [2, 39], etoiles },
  textes: {
    volcan: ['🎁', ['Boîte à surprise !', '10 pièces pour qui l\'a ouverte, 4 pour les autres'], ['Boîte à ressort !', 'Boïng… atterrissage au hasard']],
    pont: ['🐈', ['Le chat fait un cadeau', 'Il pousse 8 pièces du bout de la patte'], ['Le chat se réveille !', '5 pièces perdues, retour au départ']],
    vague: ['🤖', ['L\'aspirateur éternue', 'Il recrache 8 pièces avalées sous le canapé'], ['Aspirateur en patrouille !', 'Poussé 3 cases en arrière']],
    tornade: ['💨', ['', ''], ['Ventilateur à fond !', 'Tout le monde change de place']],
  },
};
/** La carte jouée : 54 cases. */
export const plan = allege(fin, `0:depart 1:bleu* 2:pass 4:bleu* 6:event.vague 8:bleu 10:pass 12:pass 14:bleu* 16:rouge 18:event.tornade 20:bleu* 21:pass 23:chance 25:bleu* 27:event.pont 29:baron 31:bleu* 33:objet 34:pass 35:bleu* 37:bleu 39:pass 40:bleu
  41:rouge 43:bleu* 45:duel 46:event.volcan 48:chance 50:pass 51:event.vague 53:bleu* 55:bleu* 57:objet 58:duel 60:rouge 62:bleu* 64:baron 66:event.pont 68:chance 70:bleu* 71:objet 73:event.volcan
  75:objet 77:event.tornade 79:bleu* 81:rouge 84:bleu* 86:objet 88:chance 90:rouge 92:event.vague 93:bleu* 95:bleu*`);
