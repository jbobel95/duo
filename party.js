// party.js — « Duo Party » : jeu de plateau 3D à deux (et jusqu'à deux robots). On lance le dé, on avance sur l'île, on achète des étoiles, un mini-jeu finit chaque tour.
//
// Données (collection `games`). Règle : un enregistrement n'a jamais deux auteurs, et les robots n'écrivent rien.
//   partie { id, kind: 'party', by, to, st: 'invite' | 'play' | 'no', rounds: 5 | 10 | 15 | 20, bots: 0..2, level: 0..2, mj: 'id,id…' (mini-jeux connus à la création), map: 'volcan' | 'espace' | 'maison' (absent ou inconnu : volcan), v: 3 = étoile à 10 pièces (2 : prix qui monte) ; 2 et plus = cartes courtes (absent : les cartes de 95 cases d'avant, voir party-cases.js) }
//   perso  { id: `${partie}|${w}|perso`, kind: 'party-perso', g, w, h: personnage }   le même pour les deux : celui de l'inviteur gagne, l'autre rechoisit
//   jeu    { id: `${partie}|${w}|${tranche}`, kind: 'party-jeu', g, w, t: [...], m: [...] }   une tranche = 5 tours ; la tranche 0 contient aussi le tour 0 (dé de l'ordre)
//            t : mes réponses de chaque tour à la suite, un caractère (0-9a-z) par question : objet, cible, coup de dé, chemin, achat…
//            m : mon score à chaque mini-jeu · [score, 1] = « l'autre a disparu, on compte sans » · 'p' = mini-jeu sauté, l'autre n'étant pas là
//   arrêt  { id: `${partie}|${w}|stop`, kind: 'party-stop', g, w, v, t, r? }   fin anticipée, voir arret()
// Tout le reste (dés, positions, pièces, objets, étoiles, robots, mini-jeu du tour) est recalculé par simulate(), fonction pure de ces
// enregistrements : les deux téléphones obtiennent la même histoire (`log`), que l'écran se contente de rejouer.
import { rng, clamp, lerp, ease, BOTS } from './duel.js';
import { TEAM, skin } from './gl3d.js';
import { MINIS, miniOf } from './minis.js';
import { ILES, fin as ILE1, court as ILE2 } from './party-ile.js';
import { ancienne } from './party-cases.js';
import { plan as ESPACE, fin as ESPACE1 } from './party-espace-plan.js';
import { plan as MAISON, fin as MAISON1 } from './party-maison-plan.js';
import * as A from './party-anim.js';
import { HEROS, drawHeros, poseVictoire, prepareHeros } from './party-heros.js';

export const PARTY = { id: 'party', name: 'Duo Party', d: 'Plateau 3D, étoiles et mini-jeux', c1: '#8b5cf6', c2: '#ec4899' };
const ROUNDS = [5, 10, 15, 20], LEVELS = ['Facile', 'Moyen', 'Difficile'], START = 10, START5 = 15, PRIX = 10, PRIX_SOLDE = 5, REGLES = 3; // une étoile coûte 10 pièces, et on peut en prendre deux d'un coup dans les derniers tours
const AVANT = { prix: 15, hausse: 5, premiere: 5, solde: 10 }; // parties d'avant les règles 3 : 15 pièces, 5 de plus tous les 5 tours, la toute première à 5 en 5 tours
/* ---- cartes : le plan (cases, textes) est toujours là ; le décor n'est chargé qu'à l'ouverture d'une partie sur cette carte */
const CARTES = new Map(), ANCIENNES = new Map();
/** Ajoute une carte. `charge(essai)` → promesse du module de décor ; `ile` si le décor est déjà là ; `fin` = la même carte avant sa version courte. */
export function ajouteCarte(plan, charge, ile = null, fin = null) { if (fin) ANCIENNES.set(plan.id, carte({ ...plan, ...ancienne(fin) }, charge, ile, 1)); const C = carte(plan, charge, ile, 2); CARTES.set(plan.id, C); return C; }
function carte(plan, charge, ile, v) {
  const SP = plan.spots; let dist = null;
  const C = { v, plan, ile, N: plan.nodes, SP, BOUT: [].concat(SP.shop), RATON: [].concat(SP.voleur), BANQUE: [].concat(SP.banque),
    /** DIST[i][j] : nombre de cases à avancer pour aller de i à j ; calculé une seule fois par carte. */
    get DIST() { return dist ||= plan.nodes.map((_, i) => { const d = plan.nodes.map(() => 999); d[i] = 0; for (const q = [i]; q.length;) { const c = q.shift(); for (const x of plan.nodes[c].next) if (d[x] > d[c] + 1) { d[x] = d[c] + 1; q.push(x); } } return d; }); },
    async decor(essai = 0) { if (!C.ile) { const m = await Promise.race([charge(essai), new Promise((_, non) => { setTimeout(() => non(new Error('décor trop long à charger')), 25000); })]); C.ile = m.ILES[0]; } return C.ile; } };
  return C;
}
ajouteCarte({ ...ILE2, e: '🌋', phrase: 'Un volcan grognon et des ponts qui craquent' }, null, ILES[0], ILE1);
// au deuxième essai, une adresse différente : certains navigateurs gardent l'échec d'un import()
ajouteCarte(ESPACE, k => import('./party-espace.js' + (k ? '?essai=' + k : '')), null, ESPACE1);
ajouteCarte(MAISON, k => import('./party-maison.js' + (k ? '?essai=' + k : '')), null, MAISON1);
export const carteDe = g => { const L = g?.v >= 2 ? CARTES : ANCIENNES; return L.get(g?.map) || L.get('volcan'); };
export const cartes = () => [...CARTES.values()].map(c => c.plan);
export const titre = g => `${carteDe(g).plan.e} ${carteDe(g).plan.name}`;
/** Carte et robots, pour la personne invitée. */
export const details = g => { const n = g.bots | 0; return `${titre(g)}${n ? ` · ${n} robot${n > 1 ? 's' : ''} (${LEVELS[g.level | 0].toLowerCase()})` : ''}`; };

const DUREE_P = { 5: [5, 6], 10: [10, 12], 15: [15, 18], 20: [20, 24] }; // minutes à deux, puis avec des robots (mesurées avec 2 robots)

/* ================================================================ règles */
export const OBJ = {
  double: { e: '🎲', n: 'Dé double', d: 'Tu lances deux dés', p: 5 }, triple: { e: '🎰', n: 'Dé triple', d: 'Tu lances trois dés', p: 12 },
  pipe: { e: '🎯', n: 'Dé pipé', d: 'Tu choisis de 1 à 6', p: 8 }, tortue: { e: '🐢', n: 'Dé tortue', d: 'Le prochain dé d\'un adversaire fait 1 à 3', p: 5 },
  piege: { e: '🪤', n: 'Piège', d: 'Stoppe un adversaire et lui prend 8 pièces', p: 6 }, gant: { e: '🧤', n: 'Gant voleur', d: 'Prend un objet, ou 10 pièces', p: 10 },
  sifflet: { e: '📯', n: 'Sifflet', d: 'L\'étoile change de place', p: 8 }, fusee: { e: '🚀', n: 'Fusée', d: 'Te pose juste devant l\'étoile', p: 25 },
};
const DROP = { double: 6, triple: 2, pipe: 4, tortue: 4, piege: 5, gant: 2, sifflet: 3, fusee: 1 };
export const CHANCE = { jackpot: 3, tous: 3, donne: 3, robin: 2, partage: 1, places: 2, objet: 2, etoile: 1 };
export const BARON = { moins: 4, moitie: 2, donne: 3, depart: 2, vide: 2, impot: 2, etoile: 1, rate: 1 };
export const FINALE = { triple: 2, solde: 2, coup: 2, objets: 2, mini: 2 };
const BONUS = ['mini', 'or', 'event', 'poisse', 'pas'];
const GAIN = { 2: [10, 3], 3: [10, 5, 2], 4: [10, 5, 3, 1] };
const hyp = Math.hypot;
const roundsOf = g => (ROUNDS.includes(+g.rounds) ? +g.rounds : 10);
export const lastOf = R => (R === 5 ? 2 : 3);              // nombre de « derniers tours »
export const playersOf = g => ['a', 'b', 'c', 'd'].slice(0, 2 + clamp(g.bots | 0, 0, 2));
const jid = (g, n, w) => `${g}|${w}|${n ? Math.ceil(n / 5) - 1 : 0}`, rang = n => (n > 5 ? (n - 1) % 5 : n);
const lisC = (get, g, n, w) => String(get(jid(g, n, w))?.t?.[rang(n)] || '');
const lisM = (get, g, n, w) => { const x = get(jid(g, n, w))?.m?.[rang(n)]; return x == null ? null : x === 'p' ? { pass: 1 } : Array.isArray(x) ? { sc: +x[0] || 0, abs: 1 } : { sc: +x || 0 }; };
/** Enregistrement à écrire pour répondre (`c`) ou donner son score (`m`) : toujours le sien, jamais celui de l'autre. */
export function ecrit(get, g, n, w, { c, m }) {
  const id = jid(g, n, w), x = get(id), t = [...(x?.t || [])], q = [...(x?.m || [])], k = rang(n);
  if (c !== undefined) { t[k] = c; for (let i = 0; i < k; i++) t[i] ??= ''; } if (m !== undefined) { q[k] = m; for (let i = 0; i < k; i++) q[i] ??= null; }
  return { id, kind: 'party-jeu', g, w, t, m: q };
}
const sid = (g, w) => `${g}|${w}|stop`;
/** Tous les enregistrements possibles d'une partie (mémoire de l'onglet, effacement). */
export const idsOf = g => { const L = [g.id]; for (const w of ['a', 'b']) { L.push(`${g.id}|${w}|perso`, sid(g.id, w)); for (let n = 1; n <= roundsOf(g); n += 5) L.push(jid(g.id, n, w)); } return L; };
const pick = (o, r) => { let k = r * Object.values(o).reduce((a, b) => a + b, 0); for (const id in o) if ((k -= o[id]) < 0) return id; return Object.keys(o)[0]; };
/** Où mettre l'étoile : à tant de cases de `from`, sinon le plus près possible de cette fourchette (partie rapide : plus près). Selon la version des cartes. */
const LOIN = { 1: { p5: [[6, 11], [5, 15]], p: [[12, 22], [9, 28], [6, 40], [0, 998]], un: [12, 17], recul: 4 }, 2: { p5: [[4, 7], [3, 9]], p: [[7, 13], [5, 17], [3, 24], [0, 998]], un: [7, 10], recul: 3 } };
const placeEtoile = ({ SP, DIST }, from, no, r, pres) => { for (const [a, b] of pres) { const L = SP.etoiles.filter(x => !no.includes(x) && DIST[from][x] >= a && DIST[from][x] <= b); if (L.length) return L[Math.floor(r * L.length)]; } return SP.etoiles[0]; };
/**
 * Fin anticipée. Chacun n'écrit que `partie|lui|stop` = { v: 0 propose · 1 oui · -1 non, t: tour en cours chez lui, r: tour de la proposition à laquelle il répond }.
 * → { E: dernier tour joué, tot: fin avancée, de: qui attend une réponse, t: tour de sa proposition, non: qui s'est vu répondre non, pour ce tour-là }
 */
export function arret(g, get) {
  const R = roundsOf(g), X = { a: get(sid(g.id, 'a')), b: get(sid(g.id, 'b')) }, prop = w => X[w] && !X[w].v; let E = 0, de = '', non = '';
  for (const [w, o] of [['a', 'b'], ['b', 'a']]) if (prop(w)) {
    if (X[o] && ((X[o].v === 1 && X[o].r === X[w].t) || (prop(o) && X[o].t === X[w].t))) E = Math.max(1, X[w].t, X[o].t);
    else if (X[o]?.v === -1 && X[o].r === X[w].t) non = w; else if (!de || X[w].t > X[de].t) de = w;
  }
  // un accord arrivé après le début du tour suivant vaut pour ce tour-là
  if (E) while (E < R && ['a', 'b'].some(w => lisC(get, g.id, E + 1, w) || lisM(get, g.id, E + 1, w))) E++;
  return { E: E && E < R ? E : R, tot: !!E && E < R, de: E ? '' : de, t: de ? X[de].t : non ? X[non].t : 0, non };
}
/** Mini-jeu de chaque tour : tous une fois avant d'en revoir un, jamais deux fois de suite le même. */
export function miniSeq(id, ids, R) {
  const r = rng(id + '|mj'), out = []; let bag = [];
  while (out.length < R && ids.length) {
    if (!bag.length) { bag = [...ids]; for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; } }
    out.push(bag.splice(bag.length > 1 && bag[0] === out[out.length - 1] ? 1 : 0, 1)[0]);
  }
  return out;
}
export const miniSeed = (id, n) => `${id}|${n}`;
/** Robots : part de coups joués au hasard sur le plateau, par niveau, avec 1 puis 2 robots. */
const HASARD = [[.5, .6], [.22, .4], [.12, .33]];
/** Robots : niveau moyen aux mini-jeux (0 facile, 1 moyen, 2 difficile ; .4 = 40 % des mini-jeux en moyen, le reste en facile), avec 1 puis 2 robots. */
const ADRESSE = [[.75, .55], [1.1, .8], [1.3, 1.05]];
/** Niveau des robots au mini-jeu du tour n : le même pour le score compté et pour ce qu'on voit à l'écran. */
export const niveauMini = (g, n) => { const x = ADRESSE[clamp(g.level | 0, 0, 2)][g.bots > 1 ? 1 : 0], k = Math.floor(x); return Math.min(2, k + (rng(`${g.id}|${n}|niveau`)() < x - k ? 1 : 0)); };
/** Score d'un robot ; si le mini-jeu ne sait pas le donner, un score proche de ceux des humains selon le niveau. */
function botScore(mj, seed, level, w, humans) {
  try { const s = miniOf(mj)?.bot?.(seed, level, w)?.score; if (Number.isFinite(s)) return s; } catch { /* secours */ }
  const m = (humans[0] + humans[1]) / 2, k = [.45, .7, .9][level] + rng(`${seed}|${w}|secours`)() * .35;
  return Math.round((m + Math.abs(m) * (k - 1)) * 10) / 10;
}
/** Pièces de chacun selon le rang ; les ex æquo se partagent leurs places (arrondi vers le haut, 6 chacun à deux). */
export function gains(sc) {
  const P = Object.keys(sc), T = GAIN[P.length], out = {};
  for (const w of P) { const up = P.filter(x => sc[x] > sc[w]).length, eq = P.filter(x => sc[x] === sc[w]).length; out[w] = P.length === 2 && eq === 2 ? 6 : Math.ceil(T.slice(up, up + eq).reduce((a, b) => a + b, 0) / eq); }
  return out;
}

/** Personnage de chacun : { h: { a, b, c, d }, miss: qui doit encore choisir }. Les robots prennent un personnage libre tiré de la graine. */
export function herosOf(g, get) {
  const h = {}, ok = x => HEROS.some(k => k.id === x); for (const w of ['a', 'b']) { const x = get(`${g.id}|${w}|perso`)?.h; if (ok(x)) h[w] = x; }
  if (h.a && h.a === h.b) delete h[g.to];
  const miss = ['a', 'b'].filter(w => !h[w]), r = rng(g.id + '|heros');
  if (!miss.length) for (const w of playersOf(g).slice(2)) { const L = HEROS.filter(k => !Object.values(h).includes(k.id)); h[w] = L[Math.floor(r() * L.length)].id; }
  return { h, miss };
}

/**
 * Rejoue toute la partie. `get(id)` rend un enregistrement ou rien ; aucun effet de bord, aucun hasard hors de rng(partie…).
 * → { log: [{ t: type, n: tour, w, …, d: { w: pièces gagnées ou perdues }, s: état juste après }], s: état, order, wait, done, rank, winner ('' = égalité), n, R, P }
 *   wait (null si fini) = { k: 'perso', miss: [w…] } | { k: 'ordre', miss: [w…] } | { k: 'choix', n, w, q, opts, i } | { k: 'mini', n, mj, has: { a, b } }
 *   fin = arret(g, get) : dernier tour joué et proposition d'arrêt en cours
 *   q = objet · cible · numero · case · de · route · etoile · boutique · voleur · mise ; opts = les réponses possibles (`no: 1` : pas permise maintenant)
 */
export function simulate(g, get, score = botScore) {
  const C = carteDe(g), { N, SP, BOUT, RATON, BANQUE, DIST } = C, id = g.id, R = roundsOf(g), P = playersOf(g), LV = clamp(g.level | 0, 0, 2), ids = String(g.mj || '').split(',').filter(Boolean), seq = miniSeq(id, ids, R), V3 = g.v >= 3;
  const all = v => Object.fromEntries(P.map(w => [w, typeof v === 'function' ? v(w) : v])), R_ = (...k) => rng([id, ...k].join('|'));
  const S = { pos: all(SP.depart), coins: all(R === 5 ? START5 : START), stars: all(0), items: all(() => []), star: 0, bank: 0, traps: {}, slow: all(0), prix: V3 ? PRIX : R === 5 ? AVANT.premiere : AVANT.prix, mult: 1, mini: 1 };
  const FIN = arret(g, get), st = Object.fromEntries(BONUS.map(k => [k, all(0)])), trail = all(() => []), log = [], used = all(0);
  let doux = !V3 && R === 5, plein = V3 ? PRIX : AVANT.prix, n = 0, wait = null, order = [...P], duels = [], nbStar = 0, brain = 0, prev = null, rank = [], winner = '', stop = false;
  const others = w => P.filter(x => x !== w), left = w => R - n;
  const snap = () => ({ pos: { ...S.pos }, coins: { ...S.coins }, stars: { ...S.stars }, items: all(w => [...S.items[w]]), star: S.star, bank: S.bank, traps: { ...S.traps }, slow: { ...S.slow }, prix: S.prix, mult: S.mult, mini: S.mini });
  function put(t, o = {}) {
    const s = snap(), d = {}; for (const w of P) if (prev && s.coins[w] !== prev.coins[w]) d[w] = s.coins[w] - prev.coins[w];
    log.push({ t, n, ...o, d, s }); prev = s;
  }
  const pay = (w, v) => { v = Math.max(-S.coins[w], Math.round(v)); S.coins[w] += v; if (v > 0) st.or[w] += v; return v; };
  const give = (from, to, v) => { v = -pay(from, -v); pay(to, v); return v; };
  const rankOf = () => [...P].sort((x, y) => S.stars[y] - S.stars[x] || S.coins[y] - S.coins[x]);
  const same = (x, y) => S.stars[x] === S.stars[y] && S.coins[x] === S.coins[y];

  /** Pose une question à `w` et rend l'indice de sa réponse. Un humain répond par son enregistrement, un robot par pense(). */
  function ask(w, q, opts) {
    const ok = i => i >= 0 && i < opts.length && !opts[i].no, def = Math.max(0, opts.findIndex(o => !o.no));
    if (BOTS[w]) { const i = pense(w, q, opts, R_('robot', n, w, brain++)); return ok(i) ? i : def; }
    const i = used[w]++, c = lisC(get, id, n, w)[i];
    if (c === undefined) throw { k: 'choix', n, w, q, opts, i };
    const v = parseInt(c, 36); return ok(v) ? v : def;
  }
  const target = (w, L, q) => L[L.length > 1 ? ask(w, 'cible', L.map(x => ({ w: x, pour: q }))) : 0];
  const PR = LOIN[C.v], pres = R === 5 ? [...PR.p5, ...PR.p] : PR.p; // partie rapide : étoile plus proche
  const moveStar = from => { S.star = placeEtoile(C, from, [S.star, ...P.map(w => S.pos[w])], R_('etoile', nbStar++)(), pres); };

  /* ---- robots : la difficulté change la qualité des choix, jamais les dés */
  function pense(w, q, opts, r) {
    const can = opts.map((o, i) => i).filter(i => !opts[i].no), any = () => can[Math.floor(r() * can.length)], rich = S.coins[w] >= S.prix, D = DIST[S.pos[w]][S.star];
    if (q === 'de') return 0;
    if (r() < HASARD[LV][g.bots > 1 ? 1 : 0]) return any();
    const best = f => can.reduce((x, y) => (f(opts[y]) > f(opts[x]) ? y : x)), power = x => S.stars[x] * 25 + S.coins[x], find = id => can.find(i => opts[i].id === id) ?? -1;
    const cell = { bleu: 1, depart: 1, rouge: -1, event: .2, chance: .4, objet: 1.2, baron: -2.5, duel: .4, pass: .3 };
    if (q === 'route') return best(o => {
      let v = 0; for (let c = o.to, k = 0; k < 7; k++) { v += cell[N[c].k] / 4; if (BOUT.includes(c) && S.coins[w] > 25) v += 1; if (RATON.includes(c) && S.coins[w] > 5) v += 1.5; c = N[c].next[0]; }
      return v + (rich || S.coins[w] + 10 >= S.prix ? 40 : 6) / (o.dist + 2);
    });
    if (q === 'etoile') return can[can.length - 1];
    if (q === 'cible') return best(o => (o.pour === 'objet' ? S.items[o.w].length * 30 + S.coins[o.w] : o.pour === 'etoile' ? S.stars[o.w] : o.pour === 'tortue' ? (S.coins[o.w] >= S.prix ? 60 : 0) - DIST[S.pos[o.w]][S.star] : o.pour === 'duel' ? S.coins[o.w] : power(o.w)) + r());
    if (q === 'mise') return LV === 2 ? can[can.length - 1] : can[Math.min(1, can.length - 1)];
    if (q === 'numero') return best(o => { let c = S.pos[w], hit = 0; for (let k = 0; k < o.v; k++) { c = N[c].next.reduce((x, y) => (DIST[y][S.star] < DIST[x][S.star] ? y : x)); if (c === S.star) hit = 1; } return (rich && hit ? 50 : 0) + (BANQUE.includes(c) ? S.bank : 0) + 2 * cell[N[c].k] + o.v / 5; });
    if (q === 'case') return best(o => -Math.abs(4 - Math.min(...others(w).map(x => DIST[S.pos[x]][o.c]))) + r());
    if (q === 'voleur') return opts[2] && !opts[2].no ? 2 : opts[1].no || Math.max(...others(w).map(x => S.coins[x])) < 8 ? 0 : 1;
    if (q === 'boutique') {
      const keep = LV === 2 && D < 14 ? S.prix : 6, after = o => S.coins[w] - o.p;
      if (find('fusee') > 0 && after(OBJ.fusee) >= S.prix) return find('fusee');
      return best(o => (!o.id ? 0 : after(o) < keep ? -1 : { triple: 5, double: 4, gant: 3.5, pipe: 3, tortue: 1.5, piege: 2, sifflet: 1, fusee: -1 }[o.id]));
    }
    if (q === 'objet') return best(o => {
      if (!o.id) return 0; const foe = Math.min(...others(w).filter(x => S.coins[x] >= S.prix).map(x => DIST[S.pos[x]][S.star]), 99);
      return { fusee: rich && D > 4 ? 60 : -1, pipe: rich && D <= 6 ? 50 : D > 8 && LV < 2 ? 1 : -1, triple: rich && D > 6 ? 30 : D > 12 ? 4 : -1, double: rich && D > 4 ? 25 : 3, gant: others(w).some(x => S.items[x].length || S.coins[x] >= 8) ? 10 : -1,
        tortue: foe < 10 ? 12 : S.items[w].length > 2 ? 1 : -1, piege: 6, sifflet: foe < 9 && D > foe ? 20 : -1 }[o.id];
    });
    return any();
  }

  /* ---- déplacements */
  /** Avance case par case ; tout ce qui se passe « en passant » est ici. Rend faux si un piège arrête la personne. */
  function walk(w, k) {
    for (let i = 0; i < k; i++) {
      const c = S.pos[w], x = N[c].next, o = x.length > 1 ? ask(w, 'route', x.map(to => ({ to, dist: 1 + DIST[to][S.star], left: k - i }))) : 0, to = x[o];
      trail[w].push(c); if (trail[w].length > 20) trail[w].shift(); S.pos[w] = to; st.pas[w]++; put('pas', { w, from: c, to, left: k - i - 1 });
      if (S.traps[to] && S.traps[to] !== w) { const by = S.traps[to]; delete S.traps[to]; const v = give(w, by, 8); put('piege', { w, by, v, at: to }); return false; }
      if (to === S.star) star(w);
      if (BOUT.includes(to)) shop(w, to);
      if (RATON.includes(to)) thief(w, to);
      if (BANQUE.includes(to)) { if (i === k - 1) { const v = pay(w, S.bank); S.bank = 0; put('banque', { w, v, all: 1 }); } else { const v = -pay(w, -5); S.bank += v; put('banque', { w, v }); } }
    }
    return true;
  }
  function star(w) {
    const at = S.star; if (S.coins[w] < S.prix) return put('etoile', { w, at, ok: -1 });
    const k = ask(w, 'etoile', [{}, { p: S.prix }, ...((V3 ? n > R - lastOf(R) : !doux) && S.coins[w] >= 2 * S.prix ? [{ p: 2 * S.prix }] : [])]); if (!k) return put('etoile', { w, at, ok: 0 }); // deux d'un coup : dans les derniers tours
    pay(w, -S.prix * k); S.stars[w] += k; put('etoile', { w, at, ok: k }); moveStar(at); const up = doux ? { up: plein } : {}; if (doux) { doux = false; S.prix = plein; } put('deplace', { from: at, to: S.star, ...up });
  }
  function shop(w, c) {
    const r = R_('stock', n, w, c), stock = [], o = { ...DROP }; while (stock.length < 4) { const x = pick(o, r()); stock.push(x); delete o[x]; }
    if (S.items[w].length > 2) return put('boutique', { w, stock, full: 1 });
    if (Math.min(...stock.map(x => OBJ[x].p)) > S.coins[w]) return put('boutique', { w, stock, poor: 1 });
    const i = ask(w, 'boutique', [{}, ...stock.map(x => ({ id: x, p: OBJ[x].p, no: OBJ[x].p > S.coins[w] ? 1 : 0 }))]), it = stock[i - 1];
    if (it) { pay(w, -OBJ[it].p); S.items[w].push(it); }
    put('boutique', { w, stock, it: it || null });
  }
  function thief(w, c) {
    const O = others(w), rich = O.filter(x => S.coins[x] > 0), has = O.filter(x => S.stars[x] > 0), a = S.coins[w] >= 5 && rich.length, b = S.coins[w] >= 50 && has.length;
    if (!a && !b) return put('voleur', { w, q: 0, poor: 1 });
    const q = ask(w, 'voleur', [{}, { p: 5, no: a ? 0 : 1 }, { p: 50, no: b ? 0 : 1 }]); if (!q) return put('voleur', { w, q });
    const o = target(w, q === 2 ? has : rich, q === 2 ? 'etoile' : 'pieces'); pay(w, q === 2 ? -50 : -5); let v = 1;
    if (q === 2) { S.stars[o]--; S.stars[w]++; } else v = give(o, w, 6 + Math.floor(R_('voleur', n, w, c)() * 11));
    put('voleur', { w, q, o, v });
  }
  const back = (w, k) => { const from = S.pos[w]; while (k-- && trail[w].length) S.pos[w] = trail[w].pop(); return { [w]: [from, S.pos[w]] }; };
  const jump = (w, to) => { const from = S.pos[w]; S.pos[w] = to; trail[w] = []; return { [w]: [from, to] }; };
  const gift = (w, r) => { if (S.items[w].length > 2) { pay(w, 5); return null; } const it = pick(DROP, r()); S.items[w].push(it); return it; };

  /* ---- un tour de jeu : objet, dé, marche, case d'arrivée */
  function useItem(w) {
    if (!S.items[w].length) return null;
    const i = ask(w, 'objet', [{}, ...S.items[w].map(x => ({ id: x }))]); if (!i) return null;
    const it = S.items[w].splice(i - 1, 1)[0], O = others(w), x = { w, it };
    if (it === 'pipe') x.v = 1 + ask(w, 'numero', [1, 2, 3, 4, 5, 6].map(v => ({ v })));
    if (it === 'tortue') { x.o = target(w, O, 'tortue'); S.slow[x.o] = 1; }
    if (it === 'piege') {
      const L = []; for (let q = [S.pos[w]], k = 0; k < 6; k++) { q = [...new Set(q.flatMap(c => N[c].next))]; L.push(...q); }
      const F = [...new Set([S.pos[w], ...L])].filter(c => N[c].k !== 'pass' && N[c].k !== 'depart' && !S.traps[c]); x.at = F[ask(w, 'case', F.map(c => ({ c })))]; S.traps[x.at] = w;
    }
    if (it === 'gant') {
      x.o = target(w, O, 'objet'); const L = S.items[x.o];
      if (L.length) { x.got = L.splice(Math.floor(R_('gant', n, w)() * L.length), 1)[0]; S.items[w].push(x.got); } else x.v = give(x.o, w, 10);
    }
    if (it === 'sifflet') { x.from = S.star; moveStar(S.pos[w]); x.to = S.star; }
    if (it === 'fusee') { x.from = S.pos[w]; x.to = N.find(c => c.next.includes(S.star)).id; jump(w, x.to); }
    put('objet', x); return x;
  }
  function turn(w) {
    put('joueur', { w });
    const it = useItem(w), kind = S.slow[w] ? 'tortue' : it?.it === 'double' || it?.it === 'triple' || it?.it === 'pipe' ? it.it : 'normal', nb = kind === 'double' ? 2 : kind === 'triple' ? 3 : 1, r = R_('de', n, w), v = [];
    for (let j = 0; j < nb; j++) { ask(w, 'de', [{ kind, j, nb, v: [...v] }]); v.push(kind === 'pipe' ? it.v : 1 + Math.floor(r() * (kind === 'tortue' ? 3 : 10))); put('de', { w, kind, j, nb, v: [...v] }); }
    S.slow[w] = 0;
    if (nb > 1 && v.every(x => x === v[0])) { pay(w, nb === 3 ? 30 : 10); put('paire', { w, nb }); }
    if (walk(w, v.reduce((a, b) => a + b))) land(w);
  }
  function land(w) {
    const at = S.pos[w], k = N[at].k, r = R_('case', n, w), O = others(w), m = S.mult;
    if (k === 'bleu' || k === 'depart') { pay(w, 3 * m); put('case', { w, k: 'bleu', at }); }
    if (k === 'rouge') { st.poisse[w]++; pay(w, -3 * m); put('case', { w, k, at }); }
    if (k === 'objet') { const i = gift(w, r); put('cadeau', { w, at, it: i }); }
    if (k === 'event') { st.event[w]++; event(w, C.plan.event[at], r, at); }
    if (k === 'chance') chance(w, r);
    if (k === 'baron') { st.poisse[w]++; baron(w, r); }
    if (k === 'duel') {
      const L = O.filter(x => S.coins[x] > 0); if (!L.length || !S.coins[w]) { pay(w, 3); return put('duel', { w, no: 1 }); }
      const o = target(w, L, 'duel'), max = Math.min(S.coins[w], S.coins[o]), M = [...new Set([5, 10, 20, max].map(x => Math.min(x, max)))], v = M[ask(w, 'mise', M.map(x => ({ v: x, o })))];
      duels.push({ w, o, v }); put('duel', { w, o, v });
    }
    if ((k === 'bleu' || k === 'rouge') && r() < .05) { const s = r() < .2; if (s) S.stars[w]++; else pay(w, 10); put('cache', { w, at, star: s ? 1 : 0 }); }
    if ((w === 'a' || w === 'b') && S.pos.a === S.pos.b && S.pos.a !== SP.depart && S.pos[w] === at) { pay('a', 2); pay('b', 2); put('bisou', { w }); }
  }
  /** Cases événement : `mv` = qui est déplacé, de quelle case à quelle case. */
  function event(w, e, r, at) {
    let i = r() < .5 ? 1 : 0, mv = {};
    if (e === 'volcan') { if (i) { const L = N.filter(c => c.k !== 'pass' && c.k !== 'depart' && c.id !== at && c.id !== S.star); mv = jump(w, L[Math.floor(r() * L.length)].id); } else for (const x of P) pay(x, x === w ? 10 : 4); }
    if (e === 'pont') { if (i) { pay(w, -5); mv = jump(w, SP.depart); } else pay(w, 8); }
    if (e === 'vague') { if (i) mv = back(w, PR.recul); else pay(w, 8); }
    if (e === 'tornade') { i = 1; const old = { ...S.pos }; P.forEach((x, j) => Object.assign(mv, jump(x, old[P[(j + 1) % P.length]]))); }
    put('event', { w, e, i, at, mv });
  }
  function chance(w, r) {
    const O = others(w), top = [...P].sort((x, y) => S.coins[y] - S.coins[x]), lead = rankOf().find(x => x !== w && S.stars[x] > 0), x = { w, i: pick({ ...CHANCE, etoile: lead ? 1 : 0 }, r()) }, o = O[Math.floor(r() * O.length)];
    if (x.i === 'jackpot') pay(w, 10);
    if (x.i === 'tous') for (const y of O) give(y, w, 5);
    if (x.i === 'donne') for (const y of O) give(w, y, 5);
    if (x.i === 'robin') { x.from = top[0]; x.to = top[P.length - 1]; give(x.from, x.to, 10); }
    if (x.i === 'partage') { const m = Math.ceil(P.reduce((a, y) => a + S.coins[y], 0) / P.length); for (const y of P) S.coins[y] = m; }
    if (x.i === 'places') { x.o = o; const p = S.pos[w], q = S.pos[o]; x.mv = { ...jump(w, q), ...jump(o, p) }; }
    if (x.i === 'objet') x.it = gift(w, r);
    if (x.i === 'etoile') { x.o = lead; S.stars[lead]--; S.stars[w]++; }
    put('chance', x);
  }
  function baron(w, r) {
    const O = others(w), x = { w, i: pick({ ...BARON, etoile: S.stars[w] ? 1 : 0, vide: S.items[w].length ? 2 : 0 }, r()) };
    if (x.i === 'moins') pay(w, -10);
    if (x.i === 'moitie') pay(w, -Math.ceil(S.coins[w] / 2));
    if (x.i === 'donne') for (const y of O) give(w, y, Math.ceil(10 / O.length));
    if (x.i === 'depart') x.mv = jump(w, SP.depart);
    if (x.i === 'vide') S.items[w] = [];
    if (x.i === 'impot') for (const y of P) S.bank -= pay(y, -5);
    if (x.i === 'etoile') S.stars[w]--;
    if (x.i === 'rate') pay(w, 5);
    put('baron', x);
  }
  /** Annonce des derniers tours : la personne la plus en retard tire un bonus à la roue. */
  function finale() {
    const r = R_('finale'), L = rankOf(), z = L[L.length - 1], tie = L.filter(x => same(x, z)), w = tie[Math.floor(r() * tie.length)], i = pick(FINALE, r()), x = { w, i, left: R - n + 1 };
    S.mult = 2;
    if (i === 'triple') S.mult = 3;
    if (i === 'solde') { plein = V3 ? PRIX_SOLDE : AVANT.solde; S.prix = Math.min(S.prix, plein); }
    if (i === 'coup') pay(w, 15);
    if (i === 'objets') x.it = Object.fromEntries(P.map(y => [y, gift(y, r)]));
    if (i === 'mini') S.mini = 2;
    put('finale', x);
  }
  function mini() {
    const mj = seq[n - 1], D = duels; duels = [];
    const settle = sc => D.map(({ w, o, v }) => { const win = sc[w] > sc[o] ? w : sc[o] > sc[w] ? o : ''; return { w, o, win, v: win ? give(win === w ? o : w, win, v) : 0 }; });
    if (!mj) { if (D.length) { const sc = all(w => R_('duel', n, w)()); put('duels', { L: settle(sc) }); } return; }
    const X = { a: lisM(get, id, n, 'a'), b: lisM(get, id, n, 'b') }, num = r => (Number.isFinite(+r?.sc) ? +r.sc : 0);
    if (X.a?.pass || X.b?.pass) { for (const w of P) pay(w, 3); return put('mini', { mj, pass: 1, gain: all(3) }); }
    const abs = X.a?.abs && !X.b?.abs ? 'b' : X.b?.abs && !X.a?.abs ? 'a' : '';
    if (!abs && !(X.a && X.b)) throw { k: 'mini', n, mj, has: { a: !!X.a, b: !!X.b } };
    const hum = ['a', 'b'].map(w => num(X[abs === w ? (w === 'a' ? 'b' : 'a') : w])), sc = all(w => (BOTS[w] ? score(mj, miniSeed(id, n), niveauMini(g, n), w, hum) : num(X[w]))), cmp = { ...sc };
    if (abs) { sc[abs] = null; cmp[abs] = -Infinity; }
    const gain = gains(cmp), top = P.filter(w => cmp[w] === Math.max(...Object.values(cmp)));
    for (const w of P) pay(w, gain[w] *= S.mini);
    if (top.length < P.length) for (const w of top) st.mini[w]++;
    put('mini', { mj, sc, gain, abs, win: top.length < P.length ? top : [] });
    if (D.length) put('duels', { L: settle(cmp) });
  }

  try {
    const choix = herosOf(g, get).miss; if (choix.length) throw { k: 'perso', n: 0, miss: choix };
    S.star = placeEtoile(C, SP.depart, [], R_('etoile0')(), R === 5 ? pres : [PR.un, ...PR.p]); put('debut');
    const miss = ['a', 'b'].filter(w => !lisC(get, id, 0, w)); if (miss.length) throw { k: 'ordre', n: 0, miss };
    const r0 = R_('ordre'), v = {}; for (const w of P) do v[w] = 1 + Math.floor(r0() * 10); while (P.some(x => x !== w && v[x] === v[w]));
    order = [...P].sort((x, y) => v[y] - v[x]); put('ordre', { v, order });
    for (n = 1; n <= FIN.E; n++) {
      for (const w of P) { used[w] = 0; }
      const up = !V3 && n > 1 && n % 5 === 1; if (up) S.prix += AVANT.hausse; put('tour', up ? { up: S.prix } : {}); if (n === R - lastOf(R) + 1) finale();
      for (const w of order) turn(w);
      mini();
    }
    n = FIN.E;
    // deux étoiles bonus tirées par la graine ; à égalité, tout le monde la reçoit
    const r = R_('bonus'), pool = BONUS.filter(k => Math.max(...Object.values(st[k])) > 0);
    for (let j = 0; j < 2 && pool.length; j++) { const k = pool.splice(Math.floor(r() * pool.length), 1)[0], v = Math.max(...Object.values(st[k])), L = P.filter(w => st[k][w] === v); for (const w of L) S.stars[w]++; put('bonus', { k, L, v }); }
    rank = rankOf(); winner = same(rank[0], rank[1]) ? '' : rank[0];
    put('fin', { tot: FIN.tot ? 1 : 0, rank, win: P.filter(w => same(w, rank[0])) });
  } catch (x) { if (!x?.k) throw x; wait = x; }
  return { log, s: S, order, wait, done: !wait, rank, winner, win: P.filter(w => rank.length && same(w, rank[0])), n, R, P, seq, fin: FIN };
}

/* ================================================================ textes */
const BONUS_T = { mini: ['🎮', 'Étoile des mini-jeux', v => `${v} mini-jeu${v > 1 ? 'x' : ''} gagné${v > 1 ? 's' : ''}`], or: ['🪙', 'Étoile du magot', v => `${v} pièces ramassées`], event: ['❓', 'Étoile des surprises', v => `${v} case${v > 1 ? 's' : ''} événement`], poisse: ['🥴', 'Étoile de la poisse', v => `${v} case${v > 1 ? 's' : ''} pourrie${v > 1 ? 's' : ''}`], pas: ['👟', 'Étoile des grands pas', v => `${v} cases parcourues`] };
const CHANCE_T = { jackpot: ['🪙', '+10'], tous: ['🤑', 'Péage'], donne: ['😇', 'Tournée'], robin: ['🏹', 'Robin'], partage: ['⚖️', 'Partage'], places: ['🔄', 'Échange'], objet: ['🎁', 'Objet'], etoile: ['⭐', 'Étoile'] };
const BARON_T = { moins: ['💸', '−10'], moitie: ['✂️', 'Moitié'], donne: ['🎈', 'Cadeaux'], depart: ['💨', 'Prout !'], vide: ['🕳️', 'Sac vidé'], impot: ['🏦', 'Impôt'], etoile: ['⭐', '−1 étoile'], rate: ['🧨', 'Raté !'] };
const FINALE_T = { triple: ['✨', 'Cases ×3', 'Les cases bleues et rouges comptent triple'], solde: ['⭐', 'Soldes', 'Les étoiles sont en solde'], coup: ['🪙', '+15', '15 pièces de coup de pouce'], objets: ['🎁', 'Objets', 'Un objet pour tout le monde'], mini: ['🎮', 'Jeux ×2', 'Les mini-jeux rapportent le double'] };
const EVENT_T = {
  volcan: ['🌋', ['Pluie d\'or !', '10 pièces pour qui l\'a déclenchée, 4 pour les autres'], ['Le volcan éternue !', 'Atterrissage surprise…']], pont: ['🌉', ['Un poisson généreux', 'Il rend 8 pièces perdues'], ['Le pont lâche !', '5 pièces à l\'eau, retour au départ']],
  vague: ['🌊', ['Trésor de la marée', 'La vague apporte 8 pièces'], ['Grosse vague !', '3 cases en arrière']], tornade: ['🌪️', ['', ''], ['Tornade !', 'Tout le monde change de place']],
};
const fmt = x => String(Math.round(x * 10) / 10).replace('.', ',').replace('-', '−');
const pl = (n, s) => `${n} ${s}${n > 1 ? 's' : ''}`;
const coin = '<i class="pt-c"></i>';

/* ================================================================ l'écran de jeu */
/** Ouvre la partie en plein écran et la mène : rejoue l'histoire, pose les questions, lance les mini-jeux. */
function openBoard(api, gid, closed) {
  const { esc, haptic, store, uid, nameOf } = api, get = id => { const r = store.get('games', id); return r && !r.deleted ? r : null; }, G = () => get(gid);
  if (!G()) return null;
  const C = carteDe(G()), { N, BOUT, RATON, DIST } = C; let ILE = null, echec = false, essai = 0; // ILE : le décor, null tant qu'il n'est pas prêt
  const stage = api.duel.open({ g: gid, title: 'Duo Party', e: '🎲' }), R = stage.R, me = stage.me, oth = stage.other, P = playersOf(G()), sfx = stage.sfx;
  const LS = (k, v) => { const id = `duo:pt:${me}:${k}`; try { if (v === undefined) return JSON.parse(localStorage.getItem(id)); localStorage.setItem(id, JSON.stringify(v)); } catch { /* plein ou privé */ } return null; };
  const nm = w => stage.name(w), V = (w, tu, il) => (w === me ? `Tu ${tu}` : `${nm(w)} ${il}`), bot = w => !!BOTS[w], list = L => L.map(w => (w === me ? 'toi' : nm(w))).join(' et ');
  const put = (id, r) => { store.upsert('games', { id, g: gid, w: me, ...r }); dirty = true; }, joue = (n, x) => { const { id, ...r } = ecrit(get, gid, n, me, x); put(id, r); };
  if (!R) { stage.begin({ frame() {} }, { key: 'plateau' }); stage.end(); stage.panel('<b>Ce téléphone ne sait pas afficher la 3D</b><small>Essaie de fermer d\'autres onglets, puis de rouvrir.</small>'); return stage; }

  const ui = document.createElement('div'); ui.className = 'pt-ui'; stage.root.appendChild(ui);
  ui.innerHTML = '<div class="pt-tour"></div><div class="pt-say"></div><div class="pt-bas"></div><div class="pt-carte"></div><button type="button" class="pt-pass" data-passer hidden>Passer ⏩</button><div class="pt-temps" hidden><i></i></div><button type="button" class="pt-map" data-map aria-label="Voir toute la carte" hidden>🗺️</button><div class="pt-menu"></div>';
  const $ = s => ui.querySelector(s), box = { bas: '', carte: '', say: '', tour: '', menu: '' };
  const html = (k, h) => { if (box[k] === h) return; box[k] = h; const el = $('.pt-' + k); el.innerHTML = h; el.classList.toggle('on', !!h); };
  const say = (e, t, s = '') => html('say', e ? `<span>${e}</span><div><b>${esc(t)}</b>${s ? `<small>${esc(s)}</small>` : ''}</div>` : '');
  const EH = Object.fromEntries(HEROS.map(h => [h.id, h.e])), face = w => (D.roi[w] ? `<span class="avatar pt-roi" style="--c:${TEAM[w].c}">${EH[D.roi[w]]}</span>` : bot(w) ? `<span class="avatar pt-bot">${BOTS[w].e}</span>` : api.av(w, '')); // le personnage choisi, sur la couleur de la personne

  let ready = false, sim = null, dirty = true, idx = 0, mode = 'plateau', mini = null, T = 0, over = false;
  let co = null, pause = 0, step = 0, speed = 1, rush = false, cur = null, phase = '', active = null, soir = 0, scene = null, away = 0, tapT = -9;
  const D = { carte: false, lieu: null, s: null, de: null, nb: null, star: null, roi: {} }, fx = [], at = {};
  for (const w of P) at[w] = { p: [0, 0, 0], ry: 0, goal: null, ph: 0, run: 0, jump: 0, sq: 1, vy: 0, land: -9, mood: null, moodT: 0, act: null, actT: 0, busy: false, hide: false, next: 2 + Math.random() * 4 };
  const memeE = (x, y) => !!x && !!y && x.t === y.t && x.n === y.n && x.w === y.w && JSON.stringify(x.s) === JSON.stringify(y.s);
  /** Un accord ou un coup joué hors ligne peut réécrire la fin de l'histoire : on repart de la dernière scène commune. */
  function recale(old) {
    const L = sim.log, k = idx + (co ? 1 : 0); if (!k || memeE(old[k - 1], L[k - 1])) return;
    let i = 0; while (i < idx && memeE(old[i], L[i])) i++;
    co = null; pause = 0; phase = ''; fx.length = 0; scene = null; over = false; D.podium = D.de = D.nb = D.star = D.fl = D.ordre = D.lieu = D.shop = D.march = null; for (const w of P) Object.assign(at[w], { busy: false, hide: false, jump: 0, goal: null }); say(); html('bas', ''); html('carte', ''); if (L.length) start(i);
  }
  const refresh = () => { dirty = false; const g = G(); if (!g) return stage.close(); const old = sim?.log; sim = simulate(g, get); if (old && ready) recale(old); const { h } = herosOf(g, get); for (const w of P) if (h[w]) { if (D.roi[w] !== h[w]) { D.roi[w] = h[w]; skin[w] = (R, o) => drawHeros(R, h[w], o); } } };
  const cell = w => D.s.pos[w], mood = (w, m, s = 1.6) => { at[w].mood = m; at[w].moodT = T + s; }, act = (w, a, s = 1.4) => { at[w].act = a; at[w].actT = T + s; };
  const add = (d, f) => fx.push({ t0: T, d, f }), over_ = (w, y = 0) => [at[w].p[0], at[w].p[1] + (at[w].jump || 0) + y, at[w].p[2]];
  const rest = w => { const c = cell(w), L = P.filter(x => cell(x) === c && !at[x].fly); return L.includes(w) ? ILE.slots(c, L.length)[L.indexOf(w)] : N[c].p; };

  /* ---- caméra : un plan = une fonction qui rend { pos, look, fov, near } ; on s'en rapproche en douceur */
  const cam = { pos: [0, 30, 40], look: [0, 0, 0], fov: 50, near: 1 }; let shot = () => ILE.vue(T * .02), tau = .4, cut = true;
  const plan = (f, t = .4, c = false) => { shot = f; tau = t; cut ||= c; };
  const suivre = (w, z = 1, y = 0) => { active = w; plan(() => { const v = ILE.view(cell(w)), n = N[cell(w)].p, p = at[w].p; return { pos: [0, 1, 2].map(i => p[i] + (v.pos[i] - n[i]) * z), look: [p[0] + v.look[0] - n[0], p[1] + v.look[1] - n[1] + y, p[2] + v.look[2] - n[2]], fov: v.fov, near: v.near }; }, .32); };
  const lieu = (c, z = 1) => plan(() => { const v = ILE.view(c), n = N[c].p; return { ...v, pos: v.pos.map((x, i) => n[i] + (x - n[i]) * z) }; }, .45);
  const vue = () => plan(() => ILE.vue(T * .02 + .02), .7);
  /** Vue de la carte entière : l'orientation et la distance qui font tenir toutes les cases dans l'écran du téléphone. */
  let plein = null;
  function vueCarte() {
    const W = R.canvas?.clientWidth || stage.root.clientWidth || 375, H = R.canvas?.clientHeight || stage.root.clientHeight || 760, key = W + 'x' + H; if (plein?.key === key) return plein;
    const fov = 46, ty = Math.tan(fov * Math.PI / 360), tx = ty * W / H, xs = N.map(c => c.p[0]), zs = N.map(c => c.p[2]), look = [(Math.min(...xs) + Math.max(...xs)) / 2, 3, (Math.min(...zs) + Math.max(...zs)) / 2]; let best = null;
    for (let a = 0; a < 6.28; a += .13) {
      const e = 1.02, f = [-Math.sin(a) * Math.cos(e), -Math.sin(e), -Math.cos(a) * Math.cos(e)], x = [Math.cos(a), 0, -Math.sin(a)], y = [-Math.sin(a) * Math.sin(e), Math.cos(e), -Math.cos(a) * Math.sin(e)]; let d = 0;
      for (const c of N) { const v = c.p.map((q, i) => q - look[i]), dot = b => v[0] * b[0] + v[1] * b[1] + v[2] * b[2], z = dot(f); d = Math.max(d, Math.abs(dot(x)) / (tx * .9) - z, Math.abs(dot(y)) / (ty * .72) - z); }
      if (!best || d < best.d - .01) best = { d, pos: look.map((q, i) => q - f[i] * d) };
    }
    return plein = { key, pos: best.pos, look, fov, near: 4, far: best.d * 2 + 160 };
  }
  function moveCam(dt) {
    const v = D.carte ? vueCarte() : shot(), k = cut ? 1 : 1 - Math.exp(-dt * Math.max(1, speed * .6) / tau); cut = false;
    for (let i = 0; i < 3; i++) { cam.pos[i] = lerp(cam.pos[i], v.pos[i], k); cam.look[i] = lerp(cam.look[i], v.look[i], k); }
    cam.fov = lerp(cam.fov, v.fov || 50, k); cam.near = v.near || .5; R.cam = { ...cam, far: v.far || 260 };
  }

  /* ---- petites animations réutilisées par toutes les scènes */
  function* anim(d, f) { for (let t = 0; t < d; t += step) { f(t / d); yield 0; } f(1); }
  const pieces = e => { for (const w of P) if (e.d[w]) { const n = e.d[w], p = [...at[w].p]; if (D.nb?.w === w) D.nbT = T + 1.1; add(A.DUREE.pieces, (u, t, t0) => A.drawPieces(R, { p, t0, t, n })); if (w === active || w === me) sfx(n > 0 ? 'coin' : 'bad', .7); mood(w, n > 0 ? 'joie' : 'triste', 1.3); } };
  const voir = e => { D.s = e.s; };
  /** Vol d'une ou plusieurs personnes vers une autre case ({ w: [de, à] }). */
  function* voler(mv, d = 1.1, h = 5) {
    const L = Object.entries(mv).filter(([, [a, b]]) => a !== b).map(([w, [, b]]) => ({ w, a: [...at[w].p], b })); if (!L.length) return;
    sfx('whoosh'); for (const x of L) { at[x.w].busy = true; mood(x.w, 'peur', d); }
    D.s = { ...D.s, pos: { ...D.s.pos, ...Object.fromEntries(L.map(x => [x.w, x.b])) } };
    yield* anim(d, u => { for (const x of L) { const o = at[x.w], b = rest(x.w), k = u * u * (3 - 2 * u); o.p = [0, 1, 2].map(i => lerp(x.a[i], b[i], k)); o.jump = 4 * u * (1 - u) * h; o.goal = u * 12.566; } });
    for (const x of L) { const o = at[x.w]; o.busy = false; o.jump = 0; o.land = T; o.goal = null; } sfx('land');
  }
  const ROUE_P = [0, 60, 0];
  /** La roue, dans son propre décor. */
  function* roue(T_, keys, i, c, d = 3.3) {
    const items = keys.map(k => ({ e: T_[k][0], l: T_[k][1] })), n = keys.indexOf(i), was = scene; let u = 0, cran = -1;
    scene = () => { R.cam = { ...A.camRoue({ p: ROUE_P, u }), near: .5, far: 120 }; R.env = { ...ILE.env, bg: c, fog: c[1], near: 60, far: 120, shadow: 6, at: [0, 62, 0] }; R.begin(); A.sceneRoue(R, { u, items, i: n, p: ROUE_P, t: T }); R.end(); };
    yield* anim(d, x => { u = x; const k = A.cranRoue ? A.cranRoue(u, items.length, n) : 0; if (k !== cran) { cran = k; sfx('tick', .6); } });
    sfx('star'); haptic(12); yield .9; scene = was; cut = true;
  }
  const de = (w, kind, v, nb, hit) => { D.de = { w, kind, n: Array.from({ length: nb }, (_, i) => v[i] ?? null), hit: Array.from({ length: nb }, (_, i) => (v[i] == null ? null : hit === i ? T : T - 9)) }; };

  /* ================================================================ l'histoire, scène par scène */
  const JEU = {
    * debut() { vue(); cut = true; say(C.plan.e, C.plan.name, 'Le plus d\'étoiles gagne la partie !'); sfx('win'); yield 2.6; say(); },
    * ordre(e) {
      suivre(me, 1.05, .9); D.ordre = { v: {}, t: {} };
      for (const w of P) { D.ordre.v[w] = e.v[w]; D.ordre.t[w] = T; act(w, 'frappe', .5); sfx('dice'); yield .3; }
      yield .8; say('🎲', `${e.order[0] === me ? 'Tu commences' : nm(e.order[0]) + ' commence'} !`, 'Ordre : ' + e.order.map(w => (w === me ? 'toi' : nm(w))).join(', ')); mood(e.order[0], 'joie', 2); yield 2.2; D.ordre = null; say();
    },
    * tour(e) { active = null; vue(); if (e.n > 1) { stage.flash(`Tour ${e.n}/${sim.R}`, 1200); sfx('go'); yield 1.25; } if (e.up) { say('⭐', `Une étoile coûte maintenant ${e.up} pièces`); yield 1.6; say(); } },
    * finale(e) {
      vue(); stage.flash(e.left > 1 ? `${e.left} derniers tours !` : 'Dernier tour !', 1700); sfx('boom', .6); say('🌅', 'Ça se corse', 'Les cases bleues et rouges comptent double'); yield 2; if (G().v >= 3) { say('⭐⭐', 'Deux étoiles d\'un coup', `Avec ${2 * PRIX} pièces, tu peux en acheter deux à la fois`); yield 2.4; }
      say('🎡', `${e.w === me ? 'Tu es' : nm(e.w) + ' est'} à la traîne`, 'La roue du coup de pouce !'); suivre(e.w); yield 1.2; say();
      yield* roue(FINALE_T, Object.keys(FINALE), e.i, ['#ff8a5c', '#ffd9a0']); voir(e); const x = FINALE_T[e.i]; say(x[0], x[1], e.i === 'solde' ? `Une étoile ne coûte plus que ${e.s.prix} pièces` : x[2]); pieces(e); mood(e.w, 'joie', 2); yield 2; say();
    },
    * joueur(e) { rush = rush && bot(e.w); suivre(e.w, .86, .5); if (e.w === me) { stage.flash('À toi !', 900); haptic([8, 40, 8]); sfx('go'); } yield bot(e.w) ? .45 : .6; },
    * objet(e) {
      const w = e.w, o = OBJ[e.it]; suivre(w, .86, .5); say(o.e, `${V(w, 'sors', 'sort')} : ${o.n}`, e.it === 'pipe' ? `Le dé fera ${e.v}` : e.it === 'tortue' ? `Pour ${e.o === me ? 'toi' : nm(e.o)} !` : e.it === 'gant' ? (e.got ? `${OBJ[e.got].n} pris à ${e.o === me ? 'toi' : nm(e.o)}` : `${e.v} pièces prises à ${e.o === me ? 'toi' : nm(e.o)}`) : o.d);
      act(w, 'porte', 1.3); sfx('jump'); add(1.3, u => A.drawObjet(R, { id: e.it, p: over_(w, 2.5 + Math.sin(u * 3) * .2), t: T, s: Math.min(1, u * 8) })); yield 1.3;
      if (e.it === 'piege') { lieu(e.at); voir(e); yield 1; }
      if (e.it === 'tortue') { suivre(e.o); mood(e.o, 'triste', 2); add(1, u => A.drawObjet(R, { id: 'tortue', p: over_(e.o, 3.4 - u), t: T })); sfx('slip'); yield 1; }
      if (e.it === 'gant') { voir(e); suivre(e.o); mood(e.o, 'triste', 2); pieces(e); add(1, u => A.drawObjet(R, { id: 'gant', p: over_(e.o, 1 + u * 2), t: T })); sfx('whoosh'); yield 1.1; }
      if (e.it === 'sifflet') yield* JEU.deplace(e);
      if (e.it === 'fusee') { sfx('boom'); const p = at[w]; add(1.5, u => { A.drawObjet(R, { id: 'fusee', p: over_(w, -.5), t: T, s: 1.4, spin: false }); }); yield* voler({ [w]: [e.from, e.to] }, 1.5, 9); p.land = T; }
      voir(e); say(); suivre(w, .86, .5); yield .3;
    },
    * de(e) {
      const w = e.w, a = at[w]; suivre(w, .86, .5); if (!D.de || D.de.w !== w) de(w, e.kind, e.v.slice(0, e.j), e.nb);
      a.busy = true; act(w, 'frappe', .5); sfx('jump', .7); let ok = false;
      yield* anim(.42, u => { a.jump = 4 * u * (1 - u) * .85; if (u > .48 && !ok) { ok = true; de(w, e.kind, e.v, e.nb, e.j); sfx('hit', .9); sfx('dice'); if (w === me) haptic(18); } });
      a.busy = false; a.jump = 0; a.land = T; yield e.j === e.nb - 1 ? .75 : .25;
    },
    * paire(e) { voir(e); say('🎉', e.nb === 3 ? 'Triplé !' : 'Doublé !', V(e.w, `gagnes ${e.d[e.w]} pièces`, `gagne ${e.d[e.w]} pièces`)); pieces(e); sfx('star'); yield 1.2; say(); },
    * pas(e) {
      const w = e.w, a = at[w]; if (D.de || active !== w) { suivre(w); D.de = null; }
      const p0 = [...a.p], A0 = ILE.pas(e.from, e.to, 0), A1 = ILE.pas(e.from, e.to, 1), dist = hyp(A1[0] - A0[0], A1[2] - A0[2]); D.s = { ...D.s, pos: { ...D.s.pos, [w]: e.to } }; D.nb = { w, n: e.left, t: T };
      const fin = e.left ? A1 : rest(w); a.busy = true; a.run = 1; let k0 = 0;
      yield* anim((bot(w) ? .25 : .34) * clamp(dist / 2.5, .9, 1.3) * Math.max(.55, 1 - Math.max(0, e.left - 3) * .09), u => { // les longs trajets filent, les dernières cases se savourent
        const z = A.saut(u, .42), k = lerp(u, z.k, .5), q = ILE.pas(e.from, e.to, k), np = [0, 1, 2].map(i => q[i] + (p0[i] - A0[i]) * (1 - k) + (fin[i] - A1[i]) * k);
        if (k > k0) a.goal = Math.atan2(fin[0] - p0[0], fin[2] - p0[2]); a.p = np; a.jump = z.jump; a.sq = z.sq; a.vy = z.vy; a.ph += (k - k0) * dist * 3.4; k0 = k;
      });
      a.busy = false; a.jump = 0; a.sq = 1; a.vy = 0; a.land = T; if (!e.left) { a.run = 0; a.goal = null; D.nb = null; } sfx('tick', w === me ? .9 : .5); if (w === me) haptic(4); voir(e);
    },
    * piege(e) { voir(e); D.nb = null; at[e.w].run = 0; at[e.w].goal = null; const p = [...at[e.w].p]; add(A.DUREE.piege + .8, (u, t, t0) => A.drawPiege(R, { p, t, w: e.by, snap: t - t0 })); sfx('hit'); stage.shake(); mood(e.w, 'triste', 2); say('🪤', 'Clac !', `${e.v} pièces pour ${e.by === me ? 'toi' : nm(e.by)}`); yield .5; pieces(e); yield 1.2; say(); },
    * etoile(e) {
      const w = e.w, a = at[w]; a.run = 0; D.nb = null;
      if (e.ok < 0) { const c = e.s.coins[w]; suivre(w, .86, .3); say('⭐', w === me ? 'Pas assez de pièces !' : `${nm(w)} n'a pas assez de pièces`, `Une étoile coûte ${e.s.prix} pièces, ${w === me ? 'tu en as' : 'il y en a'} ${c || 'zéro'}`); mood(w, 'triste', bot(w) ? 1 : 2.4); sfx('bad', .5); yield bot(w) ? .9 : 2.4; return say(); }
      if (!e.ok) { say('⭐', V(w, 'laisses l\'étoile', 'laisse l\'étoile')); yield .7; return say(); }
      a.hide = true; D.star = 'non'; const p = [...a.p], k = bot(w) ? .75 : 1; sfx('star'); stage.flash(e.ok > 1 ? '⭐⭐ Deux étoiles !' : '⭐ Étoile !', 1700); if (w === me) haptic([10, 50, 10, 50, 30]); voir(e);
      let u = 0; plan(() => A.camEtoile({ u, p, ry: 0 }), .25); const f = { t0: T, d: 99, f: () => A.sceneEtoile(R, { u, p, w, face: stage.face(w), ry: 0 }) }; fx.push(f); yield* anim(A.DUREE.etoile * k * .85, x => { u = x; }); fx.splice(fx.indexOf(f), 1); a.hide = false; mood(w, 'joie', 1);
    },
    * deplace(e) {
      let u = 0; const from = ILE.cote(e.from).p, to = ILE.cote(e.to).p; D.star = 'non'; say('⭐', 'L\'étoile change de place', e.up ? `Elle coûte maintenant ${e.up} pièces` : ''); sfx('whoosh');
      const f = { t0: T, d: 99, f: () => A.sceneDeplace(R, { u, from, to }) }; fx.push(f);
      plan(() => { const p = A.posDeplace({ u, from, to }), v = ILE.view(e.to), n = N[e.to].p, z = 1 + .5 * Math.sin(u * Math.PI); return { ...v, pos: v.pos.map((x, i) => p[i] + (x - n[i]) * z), look: p }; }, .3);
      yield* anim(A.DUREE.deplace * .8, x => { u = x; }); fx.splice(fx.indexOf(f), 1); D.star = null; voir(e); sfx('star'); yield .5; say();
    },
    * boutique(e) {
      const w = e.w, a = at[w], vite = bot(w); a.run = 0; D.nb = null;
      if (!D.shop && e.it) { ouvre(w, e.stock.map(id => ({ id, p: OBJ[id].p }))); yield vite ? 1.25 : 1.6; } // le choix était déjà fait : on montre quand même l'étal
      const S = D.shop; if (S) { S.sel = e.it ? S.items.findIndex(o => o.id === e.it) : -1; S.tc = T; }
      D.march = e.it ? 'content' : 'triste';
      if (e.it) {
        sfx('coin'); say(OBJ[e.it].e, V(w, 'achètes', 'achète') + ` : ${OBJ[e.it].n}`); if (w === me) haptic(12); yield .9; voir(e); sfx('star'); act(w, 'porte', .8); mood(w, 'joie', 1.6); a.hop = T; if (w === me) haptic(18); yield A.DUREE.boutique - .85;
      } else { say('🏪', e.full ? 'Sac plein : 3 objets au plus' : e.poor ? 'Pas assez de pièces pour la boutique' : V(w, 'ne prends rien', 'ne prend rien')); voir(e); yield .75; }
      D.shop = null; D.march = null; a.goal = null; suivre(w); say();
    },
    * voleur(e) {
      at[e.w].run = 0; D.nb = null; if (!e.q) { say('🦝', e.poor ? 'Le raton n\'a rien à voler' : V(e.w, 'laisses dormir le raton', 'laisse dormir le raton')); yield .7; return say(); }
      D.lieu = cell(e.w); D.raton = 'vole'; sfx('whoosh'); say('🦝', `Le raton file chez ${e.o === me ? 'toi' : nm(e.o)}…`); yield .7; suivre(e.o); mood(e.o, 'peur', 1); const p = at[e.o].p; add(1.2, () => A.drawVoleur(R, { p: [p[0] + .9, p[1], p[2] + .3], ry: -1, t: T, mood: 'vole', s: .8 })); yield .8;
      voir(e); mood(e.o, 'triste', 2); say(e.q === 2 ? '⭐' : '🪙', e.q === 2 ? `Une étoile volée !` : `${e.v} pièces volées !`, V(e.w, 'ris bien', 'rit bien')); if (e.q === 1) pieces(e); sfx(e.q === 2 ? 'star' : 'coin'); yield 1.2; suivre(e.w); mood(e.w, 'joie', 1.2); D.raton = 'content'; yield .5; D.raton = D.lieu = null; say();
    },
    * banque(e) { voir(e); say('🏦', e.all ? (e.v ? 'Jackpot de la banque !' : 'La banque est vide…') : `La banque prend ${pl(e.v, 'pièce')}`, e.all ? `${pl(e.v, 'pièce')} pour ${e.w === me ? 'toi' : nm(e.w)}` : `Cagnotte : ${pl(e.s.bank, 'pièce')}`); pieces(e); if (e.all && e.v) sfx('star'); yield e.all ? 1.7 : .7; say(); },
    * case(e) { voir(e); suivre(e.w, .8); pieces(e); yield .95; },
    * cache(e) { voir(e); say('📦', e.star ? 'Une étoile cachée !!' : 'Un trésor caché !', e.star ? '' : '10 pièces'); sfx(e.star ? 'win' : 'star'); act(e.w, 'porte', 1.5); add(1.6, u => { A.drawObjet(R, { id: e.star ? 'etoile' : 'piece', p: over_(e.w, 2.3 + u * .4), t: T, s: 1.2 }); A.eclats(R, { p: over_(e.w, 2.3), k: Math.min(.99, u * 1.6) }); }); pieces(e); yield 1.7; say(); },
    * cadeau(e) { voir(e); if (e.it) { act(e.w, 'porte', 1.3); add(1.3, u => A.drawObjet(R, { id: e.it, p: over_(e.w, 2.5), t: T, s: Math.min(1.1, u * 7) })); say(OBJ[e.it].e, `${OBJ[e.it].n} !`, OBJ[e.it].d); sfx('star'); } else { say('🎁', 'Sac plein', '5 pièces à la place'); pieces(e); } yield 1.4; say(); },
    * event(e) {
      const x = C.plan.textes?.[e.e] || EVENT_T[e.e], m = e.mv[e.w], d = ILE.dureeEvent?.[e.e] || 2.6; let u = 0; say(x[0], ...x[1 + e.i].map(s => (C.v === 1 ? s.replace('3 cases en', '4 cases en') : s))); suivre(e.w, 1.15); sfx(e.e === 'volcan' ? 'boom' : 'whoosh');
      const p = [...at[e.w].p], f = { t0: T, d: 99, f: () => ILE.playEvent(R, e.e, u, { p, to: m && N[m[1]].p, i: e.i, w: e.w, t: T }) }; fx.push(f);
      if (e.i) { yield* anim(d * .35, k => { u = k * .35; }); stage.shake(); let k0 = u; const g = voler(e.mv, d * .5, 6); for (let r = g.next(); !r.done; r = g.next()) { k0 += step / d; u = Math.min(.85, k0); yield r.value; } voir(e); pieces(e); yield* anim(d * .15, k => { u = .85 + k * .15; }); }
      else { yield* anim(d * .6, k => { u = k * .6; }); voir(e); pieces(e); yield* anim(d * .4, k => { u = .6 + k * .4; }); }
      fx.splice(fx.indexOf(f), 1); yield .3; say();
    },
    * chance(e) {
      say('🎰', 'Case chance !', V(e.w, 'tournes la roue', 'tourne la roue')); mood(e.w, 'peur', 1); yield .8; say(); yield* roue(CHANCE_T, Object.keys(CHANCE), e.i, ['#7a4be0', '#ffb3d9']);
      const w = e.w, q = x => (x === me ? 'toi' : nm(x)), S = { jackpot: '10 pièces, comme ça !', tous: `Chacun donne 5 pièces à ${q(w)}`, donne: V(w, 'donnes 5 pièces à chacun', 'donne 5 pièces à chacun'), robin: e.from && `10 pièces de ${q(e.from)} vers ${q(e.to)}`, partage: 'Toutes les pièces sont partagées en parts égales', places: e.o && `${q(w)} et ${q(e.o)} échangent leurs places`, objet: e.it ? `Un objet : ${OBJ[e.it].n}` : 'Sac plein : 5 pièces', etoile: e.o && `${q(e.o)} donne une étoile à ${q(w)} !` }[e.i];
      say(CHANCE_T[e.i][0], S[0].toUpperCase() + S.slice(1)); if (e.mv) yield* voler(e.mv); voir(e); pieces(e); sfx('coin'); yield 1.6; say();
    },
    * baron(e) {
      const p = at[e.w].p, f = { t0: T, d: 99, f: (u, t, t0) => A.drawBaron(R, { p: [p[0] + 1.7, p[1] + Math.max(0, .5 - (t - t0)) * 9, p[2] - .3], ry: -.5, t, mood: D.baron, talk: true }) }; fx.push(f); D.baron = 'rire';
      say('💣', 'Baron Pétard !', '« Une petite crasse, très cher ? »'); sfx('prout'); mood(e.w, 'peur', 2); suivre(e.w, .95); yield 1.4; say(); yield* roue(BARON_T, Object.keys(BARON), e.i, ['#2b1748', '#8a3d6b'], 3);
      const w = e.w, S = { moins: '10 pièces parties en fumée', moitie: 'La moitié des pièces s\'envole', donne: V(w, 'offres tes pièces aux autres', 'offre ses pièces aux autres'), depart: 'Un prout géant… retour au départ !', vide: 'Tous les objets confisqués', impot: '5 pièces de chacun pour la banque', etoile: 'Il confisque une étoile !', rate: 'Pétard mouillé : il lâche 5 pièces' }[e.i];
      D.baron = e.i === 'rate' ? 'colere' : 'prout'; say(BARON_T[e.i][0], S); sfx('prout'); stage.shake(); if (e.mv) yield* voler(e.mv, 1.3, 7); voir(e); pieces(e); yield 1.7; fx.splice(fx.indexOf(f), 1); say();
    },
    * duel(e) { voir(e); if (e.no) { say('⚔️', 'Personne à défier', '3 pièces de consolation'); pieces(e); } else { say('⚔️', `Duel : ${nm(e.w)} contre ${nm(e.o)}`, `${pl(e.v, 'pièce')} en jeu au prochain mini-jeu`); sfx('goal'); mood(e.w, 'fier', 2); mood(e.o, 'fier', 2); } yield 1.7; say(); },
    * bisou(e) { voir(e); say('💋', 'Bisou !', 'Sur la même case : 2 pièces chacun'); for (const w of ['a', 'b']) mood(w, 'amour', 1.6); pieces(e); sfx('star'); yield 1.4; say(); },
    * mini(e) {
      active = null; vue(); const M = miniOf(e.mj); voir(e); const lab = n => { try { return M?.label ? M.label(n) : fmt(n); } catch { return fmt(n); } }, S = e.sc || {}, L = [...P].sort((x, y) => (S[y] ?? -1e9) - (S[x] ?? -1e9));
      html('carte', `<div class="pt-card res"><small>${M ? `${M.e} ${esc(M.name)}` : 'Mini-jeu'}</small><b>${e.pass ? 'Mini-jeu sauté' : !e.win.length ? 'Égalité !' : e.win.includes(me) ? (e.win.length > 1 ? 'Ex æquo en tête !' : 'Gagné ! 🎉') : `${esc(e.win.map(nm).join(' et '))} l'emporte${e.win.length > 1 ? 'nt' : ''}`}</b>
        ${L.map((w, i) => `<div class="pt-rang ${e.win?.includes(w) ? 'top' : ''}" style="--i:${i}">${face(w)}<span>${esc(nm(w))}</span><em>${e.pass ? '' : S[w] == null ? 'absence' : esc(lab(S[w]))}</em><strong>+${e.gain[w]}${coin}</strong></div>`).join('')}</div>`);
      sfx(e.win?.includes(me) ? 'win' : e.pass || !e.win?.length ? 'coin' : 'lose'); if (e.win?.includes(me)) haptic([10, 40, 10]); for (const w of e.win || []) mood(w, 'joie', 3); yield 3.4; html('carte', '');
    },
    * duels(e) { voir(e); for (const x of e.L) { say('⚔️', x.win ? `${nm(x.win)} remporte le duel` : 'Duel nul', x.win ? `${pl(x.v, 'pièce')} de ${nm(x.win === x.w ? x.o : x.w)}` : 'Chacun garde ses pièces'); sfx(x.win ? 'goal' : 'coin'); yield 1.6; } say(); },
    * bonus(e) {
      if (!D.podium) { D.podium = { step: 'entree', t0: T, s: D.s }; scene = podium; sfx('goal'); stage.flash('Cérémonie !', 1500); yield A.DUREE.entree; }
      const x = BONUS_T[e.k], Q = D.podium; Object.assign(Q, { step: 'suspense', t0: T }); sfx('dice'); yield A.DUREE.suspense; Object.assign(Q, { step: 'bonus', t0: T, w: e.L.join(''), e: x[0], l: x[1] }); say(); yield 1.2; say(x[0], `Pour ${list(e.L)} !`, x[2](e.v)); sfx('star'); haptic(15); yield A.DUREE.bonus - 1.2; voir(e); Q.s = e.s; say();
    },
    * fin(e) {
      if (!D.podium) { D.podium = { step: 'entree', t0: T, s: e.s }; scene = podium; sfx('goal'); yield A.DUREE.entree; }
      const Q = D.podium; Object.assign(Q, { step: 'compte', t0: T, s: e.s, w: '' }); say('🧮', 'On compte…', 'Les étoiles d\'abord, puis les pièces'); for (let i = 0; i < 8; i++) { sfx('coin', .5); yield A.DUREE.compte / 8; }
      Object.assign(Q, { step: 'final', t0: T, win: e.win.join(''), rank: Object.fromEntries(P.map(w => [w, 1 + P.filter(x => e.s.stars[x] > e.s.stars[w] || (e.s.stars[x] === e.s.stars[w] && e.s.coins[x] > e.s.coins[w])).length])) }); say(); yield .9;
      stage.flash(e.win.length > 1 ? 'Égalité !' : e.win[0] === me ? 'Victoire !' : `${nm(e.win[0])} gagne !`, 2200); sfx(e.win.includes(me) ? 'win' : 'lose'); if (e.win.includes(me)) haptic([10, 50, 10, 50, 30]); yield 3;
    },
  };
  function podium() {
    const Q = D.podium, ts = T - Q.t0, o = { t: T, ts, step: Q.step, w: Q.w, e: Q.e, l: Q.l, win: Q.win, players: P.map(w => ({ w, face: stage.face(w), stars: Q.s.stars[w], coins: Q.s.coins[w], rank: Q.rank?.[w], dance: D.roi[w] ? (R, x) => poseVictoire(R, D.roi[w], x) : undefined })) };
    R.env = { ...A.ENV_PODIUM }; R.cam = { near: .5, far: 120, ...A.camPodium(o) };
    Q.bas = ease(Q.bas || 0, over ? 1 : 0, step, .4); if (Q.bas) { const c = R.cam, d = hyp(c.pos[0] - c.look[0], c.pos[2] - c.look[2]), k = Q.bas * d * .26; R.cam = { ...c, pos: [c.pos[0], c.pos[1] - k * .35, c.pos[2]], look: [c.look[0], c.look[1] - k, c.look[2]] }; } // le tableau final occupe le bas : la scène remonte
    stage.root.classList.add('pt-scene'); R.begin(); A.scenePodium(R, o); R.end();
  }

  /* ================================================================ ce qu'on attend : questions, personnages, mini-jeu */
  const DEPUIS = { objet: 'prépare son tour', de: 'va frapper le dé', route: 'choisit son chemin', etoile: 'hésite devant l\'étoile', boutique: 'fait du shopping', voleur: 'parle au raton', cible: 'choisit une cible', numero: 'règle son dé', case: 'cache un piège', mise: 'choisit la mise' };
  const jeton = w => `${face(w)}<b>${esc(nm(w))}</b><small>⭐ ${D.s.stars[w]} · ${D.s.coins[w]}${coin}</small>`;
  function repond(i, more = '') {
    const W = sim.wait; if (!W || W.k !== 'choix' || W.w !== me || co || W.opts[i]?.no) return;
    const c = lisC(get, gid, W.n, me); if (c.length !== W.i) return;
    haptic(8); sfx('tick'); joue(W.n, { c: c + i.toString(36) + more }); html('bas', ''); html('carte', ''); D.fl = null; phase = '';
  }
  /** Affiche la question en cours (une fois) ; rappelée quand la situation change. */
  /** La boutique s'ouvre sur le plateau : la caméra glisse vers le marchand, qui sort ses objets un à un. */
  function ouvre(w, items, bas = 0) {
    const c = cell(w), m = ILE.cote(c).p, S = D.shop = { w, c, m, items, t0: T, tc: null, sel: -1, sons: 0 }; D.march = 'salut'; at[w].goal = clamp(Math.atan2(m[0] - at[w].p[0], m[2] - at[w].p[2]), -1.15, 1.15);
    active = w; plan(() => A.camBoutique({ v: ILE.view(c), n: N[c].p, h: at[w].p, m, t: T - S.t0, bas: bas && S.tc == null }), .5);
  }
  function question(W) {
    const w = W.w, mine = w === me, q = W.q, O = W.opts; D.nb = null; at[w].run = 0; if (q !== 'route') at[w].goal = null;
    suivre(w, q === 'route' ? 1.15 : .86, q === 'de' || q === 'objet' ? .5 : 0); D.fl = null;
    if (q === 'de') de(w, O[0].kind, O[0].v, O[0].nb);
    if (q === 'objet') de(w, D.s.slow[w] ? 'tortue' : 'normal', [], 1);
    if (q === 'numero') de(w, 'pipe', [], 1);
    if (q === 'route') { const a = N[cell(w)].p; D.fl = O.map(o => { const b = N[o.to].p; return { p: [lerp(a[0], b[0], .62), lerp(a[1], b[1], .62), lerp(a[2], b[2], .62)], dir: Math.atan2(b[0] - a[0], b[2] - a[2]), o }; }); }
    if (q === 'case') { D.fl = O.map(o => ({ p: N[o.c].p, c: o.c, o })); if (mine) { const c = O[Math.min(4, O.length - 1)].c; plan(() => { const v = ILE.view(c), n = N[c].p; return { ...v, pos: v.pos.map((x, i) => n[i] + (x - n[i]) * 1.55) }; }, .4); } }
    if (q === 'boutique') ouvre(w, O.slice(1), mine); if (q === 'voleur') D.raton = 'content';
    if (!mine) return html('bas', `<div class="pt-att">${face(w)}<span>${esc(nm(w))} ${DEPUIS[q]}<i class="pt-pts"></i></span></div>`);
    const btn = (i, h, c = '') => `<button type="button" class="pt-b ${c}" data-rep="${i}" ${O[i].no ? 'disabled' : ''}>${h}</button>`, titre = (t, s = '') => `<div class="pt-t"><b>${t}</b>${s ? `<small>${s}</small>` : ''}</div>`;
    const it = (i, x, p) => btn(i, `<i>${OBJ[x].e}</i><b>${OBJ[x].n}</b><small>${esc(OBJ[x].d)}</small>${p ? `<em>${p}${coin}</em>` : ''}`, 'obj');
    haptic(10);
    html('bas', q === 'de' ? `<div class="pt-hint">Touche pour frapper le dé !</div>`
      : q === 'objet' ? `<div class="pt-hint">Touche pour frapper le dé !</div><div class="pt-ou">ou utilise un objet</div><div class="pt-g n${O.length - 1}">${O.slice(1).map((o, i) => it(i + 1, o.id)).join('')}</div>`
      : q === 'route' ? titre('Par où passer ?') + `<div class="pt-g n2">${O.map((o, i) => btn(i, `<i class="fl" data-fl="${i}">➜</i><b>⭐ à ${pl(o.dist, 'case')}</b>`, 'rte')).join('')}</div>`
      : q === 'etoile' ? titre('⭐ Une étoile !', `Elle coûte ${O[1].p} pièces, tu en as ${D.s.coins[me]}`) + `<div class="pt-g n${O.length}">${btn(1, `<b>Acheter</b><em>${O[1].p}${coin}</em>`, 'or')}${O[2] ? btn(2, `<b>2 étoiles</b><em>${O[2].p}${coin}</em>`, 'or') : ''}${btn(0, '<b>Non merci</b>', 'non')}</div>`
      : q === 'boutique' ? titre('🏪 La boutique', `Tu as ${D.s.coins[me]} pièces, un seul objet par passage`) + `<div class="pt-g n2">${O.slice(1).map((o, i) => it(i + 1, o.id, o.p)).join('')}</div>${btn(0, '<b>Rien, merci</b>', 'non')}`
      : q === 'voleur' ? titre('🦝 Raton voleur', '« Je vole pour toi, contre un petit billet »') + `<div class="pt-g n2">${btn(1, `<i>🪙</i><b>Voler des pièces</b><em>5${coin}</em>`, 'obj')}${btn(2, `<i>⭐</i><b>Voler une étoile</b><em>50${coin}</em>`, 'obj')}</div>${btn(0, '<b>Non merci</b>', 'non')}`
      : q === 'cible' ? titre('Qui vises-tu ?') + `<div class="pt-g n${O.length}">${O.map((o, i) => btn(i, jeton(o.w), 'cib')).join('')}</div>`
      : q === 'mise' ? titre(`⚔️ Duel contre ${esc(nm(O[0].o))}`, 'Au prochain mini-jeu, le meilleur prend la mise') + `<div class="pt-g n${Math.min(4, O.length)}">${O.map((o, i) => btn(i, `<b>${o.v}</b>${coin}`, 'num')).join('')}</div>`
      : q === 'numero' ? titre('🎯 Combien veux-tu faire ?') + `<div class="pt-g n6">${O.map((o, i) => btn(i, `<b>${o.v}</b>`, 'num')).join('')}</div>`
      : titre('🪤 Touche une case', 'Le premier adversaire qui y passe s\'arrête net'));
  }
  const kMini = n => 'm' + n;
  function carteMini(W) {
    const M = miniOf(W.mj), n = W.n, saved = LS('mj'), mine = saved?.id === `${gid}|${n}` ? saved : null; active = null; vue(); D.de = null;
    if (W.has[me]) return html('carte', `<div class="pt-card"><i class="pt-big">⏳</i><b>On attend le score de ${esc(nm(oth))}</b><small>Ton score est enregistré.</small><div class="pt-sans"></div></div>`);
    if (mine && W.has[oth]) return envoieScore(n, W.mj, mine.sc); // parti en plein mini-jeu, l'autre a fini : on garde le score du moment ; si personne n'a rendu de score, on le rejoue
    if (!M) return html('carte', `<div class="pt-card"><i class="pt-big">🧩</i><b>Mini-jeu inconnu</b><small>Ferme puis rouvre Duo pour avoir la dernière version.</small><button type="button" class="btn ghost sm" data-saute>Passer ce mini-jeu</button></div>`);
    const L = [...new Set(sim.seq)].map(miniOf).filter(Boolean), roll = L.length > 1 ? Array.from({ length: 14 }, (_, i) => L[(i * 3 + n) % L.length]) : [], jeu = x => `<div><i>${x.e}</i><b>${esc(x.name)}</b></div>`;
    html('carte', `<div class="pt-card mj ${mine ? 'vite' : ''}"><small>Mini-jeu du tour ${n}</small><div class="pt-roue"><div class="pt-rl" style="--n:${mine ? 0 : roll.length}">${mine ? '' : roll.map(jeu).join('')}${jeu(M)}</div></div><p>${esc(M.rule)}</p>
      <div class="pt-gains">${(GAIN[P.length]).map((x, i) => `<span>${i ? i + 1 + 'e' : '1er'} <b>${x * D.s.mini}${coin}</b></span>`).join('')}</div><button type="button" class="pt-go" data-pret>${mine && stage.peerKey === kMini(n) ? 'Reprendre' : 'C\'est parti !'}</button><small class="pt-lui"></small></div>`);
    if (!mine) for (let i = 0; i < 12; i++) later(() => sfx('tick', .5), 100 + i * i * 11);
  }
  const timers = new Set(), later = (f, ms) => { const t = setTimeout(() => { timers.delete(t); f(); }, ms); timers.add(t); };
  function attend(dt) {
    const W = sim.wait, k = !W ? 'fini' : W.k === 'choix' ? `c|${W.n}|${W.w}|${W.i}` : W.k === 'mini' ? `m|${W.n}|${W.has[me]}` : `${W.k}|${W.miss.includes(me)}`;
    away = stage.here() ? 0 : away + dt;
    if (k !== phase) {
      phase = k; html('bas', ''); html('carte', ''); rush = false;
      if (!W) fini(); else if (W.k === 'choix') question(W); else if (W.k === 'mini') carteMini(W);
      else if (W.k === 'ordre') { suivre(me, 1.05, .9); D.ordre = { v: {}, t: {} }; html('bas', W.miss.includes(me) ? '<div class="pt-hint">Qui commence ? Frappe le dé !</div>' : `<div class="pt-att">${face(oth)}<span>${esc(nm(oth))} va frapper le dé<i class="pt-pts"></i></span></div>`); }
      else entrePerso();
    }
    if (!W) return;
    if (W.k === 'perso') tickPerso(W);
    if (W.k === 'mini') {
      const el = $('.pt-lui'), t = stage.peerKey === kMini(W.n) ? `${nm(oth)} t'attend !` : stage.here() ? '' : `${nm(oth)} n'est pas là`; if (el && el.textContent !== t) el.textContent = t;
      if (W.has[me]) absent('.pt-sans', away > 8 && !stage.here());
    }
    // l'autre n'est pas là et c'est à lui : la partie l'attend
    const lui = (W.k === 'choix' && W.w === oth) || (W.k !== 'choix' && W.k !== 'mini' && !W.miss.includes(me));
    say(...(lui && away > 3 ? ['💤', `${nm(oth)} n'est pas là`, 'Ta partie est gardée : ferme et reprends quand tu veux'] : ['']));
  }
  /** Bouton « compter sans » quand l'autre a disparu pendant un mini-jeu. */
  function absent(sel, on) { const el = $(sel); if (!el || !!el.firstChild === on) return; el.innerHTML = on ? `<small>${esc(nm(oth))} a disparu.</small><button type="button" class="btn ghost sm" data-du="ping">🔔 Prévenir</button><button type="button" class="btn ghost sm" data-sans>Compter 0 pour ce mini-jeu</button>` : ''; }
  /* ---- ✕ : continuer, faire une pause, ou proposer d'arrêter après ce tour */
  const tourA = () => Math.max(1, sim.n), peutFinir = () => !sim.done && !sim.fin.tot && tourA() < sim.R && sim.wait?.k !== 'perso';
  let menu = '';
  function stop(v, t) { put(sid(gid, me), { kind: 'party-stop', v, t: tourA(), ...(v ? { r: t } : {}) }); haptic(v < 0 ? 6 : [8, 40, 8]); menu = ''; }
  function tickMenu() {
    const F = sim.fin, t = tourA(), eux = F.de === oth;
    if (menu === 'q' && !eux) menu = ''; if (eux && !menu && mode === 'plateau' && !over) { menu = 'q'; sfx('pop'); haptic([8, 40, 8]); }
    if (D.fde === me && F.de !== me) { if (F.tot) { stage.flash(`Fin après le tour ${F.E}`, 1900); sfx('star'); } else if (F.non === me) { stage.flash('On continue !', 1700); sfx('pop'); } } D.fde = F.de;
    const jeu = mode === 'mini' ? '<small>Le mini-jeu continue pendant ce temps.</small>' : '';
    html('menu', menu === 'q' ? `<div class="pt-card"><i class="pt-big">🏁</i><b>On s'arrête après ce tour ?</b><small>${esc(nm(oth))} propose de finir après le tour ${t}, puis étoiles bonus et podium.</small><div class="pt-g n2"><button type="button" class="pt-b or" data-stop="1"><b>Oui</b></button><button type="button" class="pt-b non" data-stop="-1"><b>Non</b></button></div></div>`
      : menu ? `<div class="pt-card"><b>${sim.n ? `Tour ${Math.min(t, sim.R)} sur ${sim.R}` : 'Duo Party'}</b>${jeu}<button type="button" class="pt-go" data-suite>Continuer</button><button type="button" class="pt-b mn" data-pause><b>⏸️ Pause, on reprend plus tard</b><small>Étoiles, pièces, objets et places sont gardés</small></button>${
        F.tot ? `<small>La partie finit après le tour ${F.E}.</small>` : F.de === me ? `<small>Proposition envoyée à ${esc(nm(oth))}…</small>` : F.non === me && F.t === t ? '<small>On continue ce tour-ci. Tu pourras reproposer au prochain.</small>' : peutFinir() ? `<button type="button" class="pt-b mn" data-finir><b>🏁 Terminer à la fin de ce tour</b><small>Si ${esc(nm(oth))} est d'accord</small></button>` : ''}</div>` : '');
  }
  function fini() {
    const L = sim.rank, s = sim.s, med = ['🥇', '🥈', '🥉', '🍫']; D.podium ||= { step: 'final', t0: T, s, win: sim.win.join(''), rank: Object.fromEntries(L.map((w, i) => [w, i + 1])) }; scene = podium; over = true; LS('vu', { ...(LS('vu') || {}), [gid]: 1 });
    html('bas', `<div class="pt-fin"><b>${sim.win.length > 1 ? `Égalité : ${esc(list(sim.win))}` : sim.winner === me ? 'Tu gagnes la partie !' : `${esc(nm(sim.winner))} gagne la partie !`}</b>${L.map(w => `<div>${med[P.filter(x => s.stars[x] > s.stars[w] || (s.stars[x] === s.stars[w] && s.coins[x] > s.coins[w])).length]} ${face(w)}<span>${esc(nm(w))}</span><em>⭐ ${s.stars[w]}</em><em>${s.coins[w]}${coin}</em></div>`).join('')}
      <div class="pt-g n2"><button type="button" class="pt-b or" data-revanche><b>🔁 Revanche</b></button><button type="button" class="pt-b non" data-du="close"><b>Fermer</b></button></div></div>`);
  }

  /* ---- choix du personnage */
  const per = { i: 0, x: 0, lui: null, t: 0 };
  function entrePerso() {
    const last = LS('heros'), i = HEROS.findIndex(h => h.id === last); per.i = per.x = i < 0 ? Math.floor(Math.random() * HEROS.length) : i; scene = scenePerso; cut = true;
    if (get(`${gid}|${me}|perso`) && sim.wait.miss.includes(me)) stage.flash('Déjà pris !', 1300); per.sig = '';
  }
  const prisPar = h => { const r = get(`${gid}|${oth}|perso`)?.h; return r === h && !(G().by === me); };
  function tickPerso(W) {
    const mine = !W.miss.includes(me), H = HEROS[per.i], pris = prisPar(H.id), lui = HEROS[per.lui], luiOk = !W.miss.includes(oth), sig = [per.i, mine, pris, per.lui, luiOk, stage.here()].join(); if (sig === per.sig) return; per.sig = sig;
    html('bas', `<div class="pt-perso"><small class="pt-lui2">${luiOk ? `${esc(nm(oth))} a choisi ${esc(HEROS.find(h => h.id === get(`${gid}|${oth}|perso`)?.h)?.n || '')}` : lui && stage.here() ? `${esc(nm(oth))} regarde ${lui.e} ${esc(lui.n)}` : ''}&nbsp;</small><b>${H.e} ${esc(H.n)}</b><p>${esc(H.d)}</p>
      ${mine ? `<div class="pt-att"><span>C'est noté ! On attend ${esc(nm(oth))}<i class="pt-pts"></i></span></div>` : `<div class="pt-fl"><button type="button" class="pt-b non" data-per="-1" aria-label="Précédent">◀</button><button type="button" class="pt-go" data-prends ${pris ? 'disabled' : ''}>${pris ? 'Déjà pris' : 'Je prends !'}</button><button type="button" class="pt-b non" data-per="1" aria-label="Suivant">▶</button></div>`}</div>`);
  }
  function tourne(d) { if (!sim.wait?.miss?.includes(me)) return; per.i = (per.i + d + HEROS.length) % HEROS.length; per.t = T; sfx('tick'); haptic(4); }
  let nPrep = 0, base = null, marque = null; const prets = new Set(), prep = () => { if (nPrep >= 0) nPrep = A.prepare(R, nPrep) ? nPrep + 1 : -1; else for (const w of P) if (D.roi[w] && !prets.has(D.roi[w])) { prets.add(D.roi[w]); try { prepareHeros(R, D.roi[w]); } catch { /* fait au premier dessin */ } return; } if (nPrep < 0 && ILE && sim.log.length) base ??= R.marque?.() ?? null; }; // une grosse forme par image, hors champ
  function scenePerso() {
    const n = HEROS.length; let d = per.i - per.x; d -= Math.round(d / n) * n; per.x += d * Math.min(1, step * 9); const H = HEROS[per.i], mine = !sim.wait?.miss?.includes(me);
    R.cam = { pos: [0, 2.5, 8.6], look: [0, .72, 0], fov: 44, near: .5, far: 60 }; R.env = { ...ILES[0].env, bg: ['#5b3bd1', H.c], fog: H.c, near: 14, far: 50, shadow: 5, at: [0, 1, 0] }; R.begin();
    R.draw(R.disc, { p: [0, -.02, 0], s: [40, 1, 40], c: '#6f4ae0', shadow: false }); R.draw(R.disc, { p: [0, 0, 0], s: [5.4, 1, 5.4], c: '#8a68f0', shadow: false });
    R.draw(R.cyl, { p: [0, .14, 0], s: [2.5, .28, 2.5], c: TEAM[me].c }); R.draw(R.cyl, { p: [0, .3, 0], s: [2.2, .1, 2.2], c: '#fff6e4' });
    for (let k = -2; k <= 2; k++) { const i = ((Math.round(per.x) + k) % n + n) % n; let o = i - per.x; o -= Math.round(o / n) * n; const f = Math.abs(o), c = f < .5; if (f > 2) continue;
      const x = { p: [o * 2.15 - Math.sign(o) * Math.min(f, 1) * -.35, c ? .36 : 0, -Math.min(f, 1) * 1.9 - f * .4], w: me, t: T + i, s: lerp(1.45, .95, Math.min(1, f)), ry: c ? Math.sin((T - per.t) * .9 + .2) * .75 : -o * .25 }; if (c && mine) poseVictoire(R, HEROS[i].id, { ...x, ry: 0 }); else drawHeros(R, HEROS[i].id, { ...x, jump: c ? Math.max(0, .35 - (T - per.t)) * 1.2 : 0 }); }
    if (mine) A.confettis(R, { p: [0, 0, 0], t: T % 4, n: 40, h: 6, w: 5 }); prep(); R.end();
  }

  /* ---- mini-jeu */
  function envoieScore(n, mj, sc, more = {}) { joue(n, { m: more.pass ? 'p' : Math.round((Number.isFinite(sc) ? sc : 0) * 1000) / 1000 }); LS('mj', null); phase = ''; }
  function lanceMini(solo) {
    const W = sim.wait, M = miniOf(W?.mj); if (W?.k !== 'mini' || !M || mode === 'mini') return;
    const n = W.n; let game; mode = 'mini'; marque = stage.R?.marque?.() ?? null; stage.root.classList.remove('pt-on', 'pt-scene'); stage.hud.innerHTML = stage.layer.innerHTML = ''; stage.layer.removeAttribute('style'); html('bas', ''); html('carte', ''); html('tour', ''); say(); $('.pt-pass').hidden = true;
    try { game = M.create(stage, { seed: miniSeed(gid, n), bots: P.filter(bot).map(w => ({ w, level: niveauMini(G(), n) })) }); } catch (x) { console.warn('[duo] mini-jeu :', x); mode = 'plateau'; retour(); return envoieScore(n, M.id, 0); }
    const m = mini = { n, M, game, fini: false, sc: 0, t: 0, vu: false, save: 0, wait: 0, fin: 0, last: performance.now() }, f = game.frame.bind(game);
    game.frame = (dt, t, running) => {
      try { f(dt, t, running); } catch (x) { if (!m.err) { m.err = 1; console.warn('[duo] mini-jeu :', x); } }
      if (mini === m) try { tickMini(m, dt, t, running); } catch (x) { if (!m.err2) { m.err2 = 1; console.warn('[duo] party :', x); } }
    };
    stage.begin(game, { key: solo ? kMini(n) + 's' : kMini(n), pause: false, solo });
  }
  function tickMini(m, dt, t, running) {
    if (dirty) refresh(); if (stage.closed) return; tickMenu();
    const W = sim.wait, now = performance.now(), gap = now - m.last; m.last = now; away = stage.here() ? 0 : away + dt;
    if (W?.k !== 'mini' || W.n !== m.n) { // les deux scores sont là (ou l'autre a tranché) : résultat sur le plateau
      m.fin += dt; if (m.fin === dt) { stage.end(); html('carte', ''); if (!m.fini) LS('mj', null); stage.flash('Terminé !', 900); sfx('goal'); } if (m.fin > 1) retour(); return;
    }
    if (!running && !m.vu) { if (away > 8) html('bas', `<div class="pt-hors"><button type="button" class="btn ghost sm" data-saute>Passer ce mini-jeu</button></div>`); else html('bas', ''); return; }
    if (running && !m.vu && t >= 0) { m.vu = true; html('bas', ''); if (t > m.M.d) { const s = LS('mj'); m.sc = s?.id === `${gid}|${m.n}` ? s.sc : 0; m.fini = true; envoieScore(m.n, m.M.id, m.sc); } }
    if (!m.fini && running && t > 0) {
      const late = gap > 3000 && t >= m.M.d; let done = t >= m.M.d; if (!late) try { m.sc = m.game.score(); done ||= m.game.done(); } catch (x) { if (!m.err) { m.err = 1; console.warn('[duo] mini-jeu :', x); } }
      if (now - m.save > 1000) { m.save = now; LS('mj', { id: `${gid}|${m.n}`, sc: m.sc }); }
      if (done) { m.fini = true; envoieScore(m.n, m.M.id, m.sc); sfx('go'); haptic(14); }
    }
    if (m.fini) {
      if (t >= m.M.d && !m.end) { m.end = true; stage.end(); }
      m.wait = t >= m.M.d || away ? m.wait + dt : 0;
      html('bas', `<div class="pt-hors"><div class="pt-att"><span>${m.M.label ? esc(m.M.label(m.sc)) : fmt(m.sc)} ! On attend ${esc(nm(oth))}<i class="pt-pts"></i></span></div><div class="pt-sans"></div></div>`); absent('.pt-sans', m.wait > 8);
    }
  }
  /** Retour au plateau : l'écran, la barre du haut et le calque sont remis à neuf. */
  function retour() {
    if (marque != null) R.libere?.(base ?? marque); marque = null; // rend la mémoire graphique du mini-jeu, et ce que le plateau a accumulé depuis sa préparation
    mini = null; mode = 'plateau'; stage.hud.innerHTML = ''; stage.layer.innerHTML = ''; stage.layer.removeAttribute('style'); hudSig = ''; box.bas = '·'; html('bas', ''); html('carte', ''); phase = ''; cut = true;
    stage.root.classList.add('pt-on'); stage.begin(plateau, { key: 'plateau' }); stage.end(); // end() tout de suite : pas de carte d'attente ni de 3-2-1 sur le plateau
  }

  /* ================================================================ image par image */
  let hudSig = '';
  function hud() {
    if (!D.s) return; const s = D.s, sig = JSON.stringify([s.stars, s.coins, s.items, active, s.slow, sim.n, cur?.n]); if (sig === hudSig) return;
    const old = hudSig && JSON.parse(hudSig); hudSig = sig;
    stage.hud.innerHTML = `<div class="pt-hud n${P.length}">${[me, oth, ...P.slice(2)].map(w => `<div class="pt-j p-${w} ${active === w ? 'on' : ''}">${face(w)}<span class="${old && old[0][w] !== s.stars[w] ? 'pop' : ''}">⭐${s.stars[w]}</span><span class="${old && old[1][w] !== s.coins[w] ? 'pop' : ''}">${coin}${s.coins[w]}</span>${s.items[w].length || s.slow[w] ? `<u>${s.items[w].map(x => OBJ[x].e).join('')}${s.slow[w] ? '🐌' : ''}</u>` : ''}</div>`).join('')}</div>`;
  }
  function start(i) { idx = i; D.s = i ? sim.log[i - 1].s : null; if (i > 0) { for (const w of P) { at[w].p = [...rest(w)]; } } else if (sim.log[0]) { D.s = sim.log[0].s; for (const w of P) at[w].p = [...rest(w)]; } cut = true; }
  function histoire(dt) {
    step = dt * speed; pause -= step;
    if (!co) {
      if (!ready) { // première image : reprendre où j'en étais, ou sauter à maintenant si j'ai raté plus d'un tour
        if (!sim.log.length) return attend(dt);
        ready = true; const s = (LS('lu') || {})[gid] | 0, e = sim.log[s]; scene = null; start(sim.done ? (LS('vu')?.[gid] ? sim.log.length : Math.max(1, sim.log.findIndex(x => x.t === 'bonus' || x.t === 'fin'))) : !e || e.n >= sim.n - 1 ? Math.min(s, sim.log.length) : sim.log.length);
      }
      if (idx >= sim.log.length) { speed = 1; $('.pt-pass').hidden = true; return attend(dt); }
      if (sim.log.length - idx > 260) start(sim.log.length - 1);
      cur = sim.log[idx]; if (phase) { phase = ''; html('bas', ''); html('carte', ''); say(); D.fl = null; if (scene === scenePerso) { scene = null; cut = true; } }
      if (cur.t !== 'pas' && cur.t !== 'de' && cur.t !== 'joueur' && cur.t !== 'objet' && D.de && cur.t !== 'paire') D.de = null;
      if (cur.t === 'joueur') { D.march = D.raton = D.lieu = D.shop = null; } if (['tour', 'mini', 'bonus', 'fin'].includes(cur.t) || (cur.t === 'joueur' && !bot(cur.w))) rush = false;
      co = JEU[cur.t] ? JEU[cur.t](cur) : null; pause = 0;
    }
    const robot = cur.w && bot(cur.w) && cur.t !== 'finale'; speed = robot ? (rush ? 7 : 1.35) : 1; $('.pt-pass').hidden = !robot || rush;
    if (pause > 0) return;
    let r; try { r = co ? co.next() : { done: true }; } catch (x) { console.warn('[duo] party :', x); r = { done: true }; for (const w of P) Object.assign(at[w], { busy: false, hide: false, jump: 0 }); if (scene !== podium) scene = null; }
    if (r.done) { co = null; D.s = cur.s; idx++; const L = LS('lu') || {}; L[gid] = idx; const k = Object.keys(L); if (k.length > 12) delete L[k[0]]; LS('lu', L); } else pause = r.value || 0;
  }
  function vivre(dt) { // les personnages : place, direction, humeur, petits gestes d'attente
    P.forEach((w, i) => {
      const a = at[w]; if (T > a.moodT) a.mood = null; if (T > a.actT) a.act = null;
      if (!a.busy) { const r = rest(w), k = 1 - Math.exp(-dt / .12); for (let j = 0; j < 3; j++) a.p[j] = lerp(a.p[j], r[j], k); }
      if (!co || pause > 0) a.run = a.run > .02 && a.busy ? a.run : ease(a.run, 0, dt, .08);
      if (!a.busy && !a.act && T > a.next) { a.next = T + 2.5 + Math.random() * 5; const g = Math.random(); if (g < .4) a.hop = T; else if (w !== active) act(w, g < .6 ? 'bravo' : g < .8 ? 'salut' : 'pense', 1.3); }
      if (!a.busy) a.jump = a.hop && T - a.hop < .34 ? Math.sin((T - a.hop) / .34 * Math.PI) * .4 : 0; if (a.hop && T - a.hop >= .34) { a.hop = 0; a.land = T; }
      let to = a.goal; if (to == null) { const v = active && active !== w ? at[active].p : null, near = v && hyp(v[0] - a.p[0], v[2] - a.p[2]); to = near > 1.6 && near < 9 ? clamp(Math.atan2(v[0] - a.p[0], v[2] - a.p[2]), -1.1, 1.1) : Math.sin(T * .6 + i * 2) * .3; }
      let d = to - a.ry; d -= Math.round(d / 6.2832) * 6.2832; a.ry += d * (1 - Math.exp(-dt * Math.max(1, speed) / .09));
    });
  }
  const loin = c => { const p = N[c].p; return D.carte || hyp(p[0] - R.cam.look[0], p[2] - R.cam.look[2]) < 34; }; // inutile de dessiner les marchands hors champ
  function dessine(dt) {
    const s = D.s, last = cur && cur.n > sim.R - lastOf(sim.R); soir = ease(soir, last ? 1 : 0, dt, 1.2);
    moveCam(dt); R.env = { ...ILE.env, ...(ILE.envSoir ? ILE.envSoir(soir) : {}) }; R.begin();
    const near = sim.wait?.w === me && sim.wait.k === 'choix' && !co && D.fl ? D.fl.map(f => f.c ?? f.o.to) : undefined;
    ILE.draw(R, { t: T, dt, cam: R.cam, star: D.star ? null : s.star, traps: s.traps, near, soir });
    if (!D.star) A.drawEtoile(R, { p: ILE.cote(s.star).p, t: T });
    for (const c in s.traps) A.drawPiege(R, { p: N[c].p, t: T, w: s.traps[c] });
    const ici = D.lieu ?? (active && cell(active));
    for (const c of BOUT) if (loin(c)) A.drawMarchand(R, { ...ILE.cote(c), t: T + c, mood: c === ici ? D.march : null, talk: c === ici && !!D.march });
    for (const c of RATON) if (loin(c) && !(c === ici && D.raton === 'vole')) A.drawVoleur(R, { ...ILE.cote(c), t: T + c, mood: c === ici ? D.raton : null, talk: c === ici && !!D.raton });
    if (D.carte) { R.sprite(R.text('⭐'), { p: [N[s.star].p[0], N[s.star].p[1] + 5, N[s.star].p[2]], s: 6 + Math.sin(T * 5) * .7, bias: 60 }); P.forEach(w => D.roi[w] && R.sprite(R.text(EH[D.roi[w]], { stroke: TEAM[w].c }), { p: over_(w, 3.4), s: 3.6, bias: 50 })); }
    P.forEach((w, i) => {
      const a = at[w]; if (a.hide) return; const o = D.ordre;
      A.drawHero(R, { p: a.p, ry: a.ry, run: a.run, ph: a.ph, t: T + i * 1.7, w, face: stage.face(w), jump: a.jump, sq: a.sq, vy: a.vy, land: T - a.land, mood: a.mood, act: a.act });
      if (o) A.drawDe(R, { p: over_(w, 2.75 - a.jump), t: T + i, n: o.v[w] ?? null, hit: o.t[w] ? T - o.t[w] : null, max: 10 });
    });
    const d = D.de; if (d) { const one = d.n.length === 1; A.drawDe(R, { p: [at[d.w].p[0], at[d.w].p[1] + 2.9, at[d.w].p[2]], t: T, kind: d.kind, n: one ? d.n[0] : d.n, hit: one ? (d.hit[0] == null ? null : T - d.hit[0]) : d.hit.map(h => (h == null ? null : T - h)), max: d.kind === 'tortue' ? 3 : 10 }); }
    const S = D.shop; if (S) { const k = clamp(Math.floor((T - S.t0 - .35) / .16) + 1, 0, S.items.length); if (k > S.sons) { S.sons = k; sfx('jump', .45); } if (D.march === 'salut' && T - S.t0 > 1.7) D.march = 'parle'; A.drawBoutique(R, { t: T, t0: S.t0, tc: S.tc, sel: S.sel, items: S.items, h: at[S.w].p, m: S.m }); }
    if (D.nb && D.nb.n && T > (D.nbT || 0)) R.sprite(R.text(String(D.nb.n), { color: '#fff', stroke: TEAM[D.nb.w].d }), { p: over_(D.nb.w, 2.55), s: 1.15 + Math.max(0, .25 - (T - D.nb.t)) * 2, bias: 6 });
    if (D.fl) D.fl.forEach((f, i) => { if (f.c != null) { if (sim.wait?.w === me) A.onde(R, { p: f.p, k: (T * .8 + i * .1) % 1, s: 2.2, c: '#ffe27a' }); } else A.drawFleche(R, { p: f.p, dir: f.dir, t: T, on: false, e: '⭐', l: String(f.o.dist) }); });
    for (let i = fx.length; i--;) { const f = fx[i], u = (T - f.t0) / f.d; if (u >= 1) fx.splice(i, 1); else f.f(u, T, f.t0); }
    prep(); R.end();
    for (const el of ui.querySelectorAll('[data-fl]')) { const f = D.fl?.[+el.dataset.fl]; if (f) { const a = R.project(at[sim.wait?.w || me].p), b = R.project(f.p); el.style.transform = `rotate(${Math.atan2(b.y - a.y, b.x - a.x)}rad)`; } }
  }
  /** Le décor n'est pas encore là : écran d'attente, ou message avec « Réessayer ». */
  let attente = false;
  function arrive() {
    attente = true; phase = ''; html('bas', ''); say(); tickMenu(); R.cam = { pos: [0, 2, 9], look: [0, 1, 0], fov: 45, near: .5, far: 60 }; R.env = { ...ILES[0].env, bg: ['#5b3bd1', '#ff9d6b'], fog: '#ff9d6b', near: 20, far: 60, shadow: 0 }; R.begin(); prep(); R.end();
    html('carte', echec ? `<div class="pt-card"><i class="pt-big">${C.plan.e}</i><b>La carte n'a pas pu être chargée</b><small>Vérifie ta connexion. La partie est gardée telle quelle.</small><button type="button" class="pt-go" data-recharge>Réessayer</button></div>` : `<div class="pt-card"><i class="pt-big">${C.plan.e}</i><b>${esc(C.plan.name)}</b><small>On déplie la carte<i class="pt-pts"></i></small></div>`);
  }
  async function deplie() {
    echec = false; box.carte = '·';
    try { const i = await C.decor(essai++); if (stage.closed) return; await Promise.race([Promise.resolve(i.charger?.(R)).catch(x => console.warn('[duo] carte :', x)), new Promise(ok => { setTimeout(ok, 8000); })]); if (!stage.closed) ILE = i; }
    catch (x) { console.warn('[duo] carte :', x); echec = true; }
  }
  let souffle = false, vuA = performance.now(); // un téléphone chargé ne doit jamais priver le réseau de son tour : pas d'image tant que la page n'a pas respiré
  const plateau = {
    frame() {
      if (souffle) return; souffle = true; setTimeout(() => { souffle = false; });
      const n0 = performance.now(), dt = Math.min(.12, (n0 - vuA) / 1000); vuA = n0; T += dt; if (dirty) refresh(); if (stage.closed) return;
      if (!ILE && sim.log.length) return arrive(); if (attente) { attente = false; html('carte', ''); cut = true; }
      histoire(dt); if (mode !== 'plateau' || stage.closed) return;
      if (D.s) { vivre(dt); hud(); const W = sim.wait, n = cur?.n || 0; const q = active && cur?.t !== 'mini' && !D.star ? DIST[cell(active)][D.s.star] : 0; tickMenu();
        html('tour', over || !n || scene ? '' : `${sim.fin.tot && n === sim.fin.E ? 'Dernier tour' : `Tour ${Math.min(n, sim.R)}/${sim.R}`}${q ? ` · ⭐ ${D.s.prix}${coin} à ${pl(q, 'case')}` : ''}${D.s.bank ? ` · 🏦 ${D.s.bank}` : ''}`);
        if (D.carte && T - D.carteT > 12) D.carte = false; $('.pt-map').hidden = over || !!scene || !n || !!box.carte; $('.pt-map').classList.toggle('on', D.carte); }
      if (scene) scene(); else if (D.s) dessine(dt);
    },
    state: () => ({ v: per.i, t: Math.round(T) }), recv(p) { per.lui = p.v; },
    event(t, d) { if (t === 'hop' && at[d]) at[d].hop = T; },
  };

  /* ---- doigts */
  let x0 = 0;
  stage.on('pointerdown', e => {
    x0 = e.clientX; if (mode !== 'plateau' || e.target.closest('button,.pt-card,.du-emos,.pt-fin,.pt-menu.on') || performance.now() - tapT < 250) return; tapT = performance.now();
    if (D.carte) { D.carte = false; return; }
    const W = sim?.wait;
    if (!co && phase && W) {
      if (W.k === 'ordre' && W.miss.includes(me)) { at[me].hop = T; sfx('jump'); haptic(12); joue(0, { c: '1' }); return; }
      if (W.k === 'choix' && W.w === me) {
        if (W.q === 'de') return repond(0);
        if (W.q === 'objet') return repond(0, '0');
        if (D.fl) { const b = stage.root.getBoundingClientRect(); let k = -1, m = 70; D.fl.forEach((f, i) => { const q = R.project(f.p), d = hyp(q.x - e.clientX + b.left, q.y - e.clientY + b.top); if (q.ok && d < m) { m = d; k = i; } }); if (k >= 0) return repond(k); }
        return;
      }
      if (W.k === 'perso') return;
    }
    if (D.s && at[me] && !at[me].busy) { at[me].hop = T; stage.send('hop', me); sfx('jump', .4); }
  });
  stage.on('pointerup', e => { if (mode === 'plateau' && scene === scenePerso && Math.abs(e.clientX - x0) > 40) tourne(e.clientX < x0 ? 1 : -1); });
  stage.root.addEventListener('click', e => { // le ✕ ouvre le menu ; il ne ferme directement qu'une partie finie
    if (!e.target.closest('.du-top [data-du="close"]') || over || !sim) return; e.stopImmediatePropagation(); e.preventDefault(); haptic(5); menu = menu ? '' : 'x'; tickMenu();
  }, true);
  stage.on('click', e => {
    const h = s => e.target.closest(s); let x;
    if (h('[data-suite]')) { menu = ''; haptic(5); return tickMenu(); }
    if (h('[data-pause]')) { haptic(8); return stage.close(); }
    if (h('[data-finir]')) { if (sim.fin.de === oth) stop(1, sim.fin.t); else if (peutFinir()) stop(0); return; }
    if ((x = h('[data-stop]'))) { if (sim.fin.de === oth) stop(+x.dataset.stop, sim.fin.t); return; }
    if (h('[data-recharge]')) { haptic(8); return deplie(); }
    if (h('[data-map]')) { D.carte = !D.carte; D.carteT = T; tau = .5; return haptic(5); }
    if ((x = h('[data-rep]'))) return repond(+x.dataset.rep);
    if ((x = h('[data-per]'))) return tourne(+x.dataset.per);
    if (h('[data-prends]')) { const H = HEROS[per.i]; if (prisPar(H.id)) return; haptic([8, 40, 8]); sfx('star'); LS('heros', H.id); say(H.e, H.n, H.cri); setTimeout(() => { if (box.say?.includes(esc(H.cri))) say(); }, 2600); per.t = T; put(`${gid}|${me}|perso`, { kind: 'party-perso', h: H.id }); return; }
    if (h('[data-passer]')) { rush = true; return haptic(5); }
    if (h('[data-pret]')) { haptic(12); const W = sim.wait; return lanceMini(W.has[oth] && stage.peerKey !== kMini(W.n)); }
    if (h('[data-sans]')) { const W = sim.wait, r = W?.k === 'mini' && lisM(get, gid, W.n, me); if (r && !r.pass) joue(W.n, { m: [r.sc, 1] }); return; }
    if (h('[data-saute]')) { const W = sim.wait; if (W?.k === 'mini' && !W.has[me]) envoieScore(W.n, W.mj, 0, { pass: 1 }); return; }
    if (h('[data-revanche]')) { const g = G(), [id, ok] = revanche(api, g); stage.close(); api.open(id); api.toast(ok ? 'C\'est reparti ! 🎲' : `Revanche proposée à ${nameOf(oth)} 🎲`); return; }
  });
  const off = store.on(() => { dirty = true; });
  stage.on('close', () => { off(); for (const t of timers) clearTimeout(t); for (const w in skin) delete skin[w]; R.libere?.(0); closed?.(); });
  deplie(); // le décor se prépare pendant le choix des personnages
  for (const t of document.querySelectorAll('#toasts .toast')) t.remove(); // « … t'attend pour jouer » : on y est
  refresh(); retour();
  stage.lab = { D, at, get sim() { return sim; }, get co() { return co; }, get cur() { return cur; }, get idx() { return idx; }, get mini() { return mini; }, get mode() { return mode; }, plateau, repond, lanceMini, cam }; // pour les essais
  return stage;
}

/** Revanche avec les mêmes réglages. Si l'autre vient déjà d'en proposer une, on l'accepte au lieu d'en créer une deuxième. → [id, acceptée] */
function revanche({ store, uid, me, other, haptic }, g) {
  const M = me(), O = other(M), venue = store.list('games').filter(r => r.kind === 'party' && r.st === 'invite' && r.by === O).sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0))[0]; haptic([8, 40, 8]);
  if (venue) { store.upsert('games', { id: venue.id, st: 'play' }, { notify: true }); return [venue.id, true]; }
  const id = uid(); store.upsert('games', { id, kind: 'party', by: M, to: O, st: 'invite', v: REGLES, rounds: roundsOf(g), bots: g.bots | 0, level: g.level | 0, mj: MINIS.map(m => m.id).join(','), map: carteDe(g).plan.id, rev: g.id }, { notify: true }); return [id, false];
}

/* ================================================================ l'onglet « Jeux » */
export function createParty(api) {
  const { $$, esc, me, other, nameOf, openSheet, toast, haptic, store, uid } = api, av = api.av, ic = api.ic;
  let root = null, gid = null, last = '', timer = null, asked = 0; const cache = new Map();
  const fresh = id => { const r = store.get('games', id); return r && !r.deleted ? r : null; };
  const who = w => BOTS[w]?.n || nameOf(w), lu = (k, id) => { try { return (JSON.parse(localStorage.getItem(`duo:pt:${me()}:${k}`)) || {})[id]; } catch { return 0; } };
  /** Partie recalculée, gardée en mémoire tant qu'aucun de ses enregistrements n'a changé. */
  function etat(g) {
    const ids = idsOf(g);
    const sig = ids.map(i => store.get('games', i)?.updatedAt || 0).join(), c = cache.get(g.id); if (c?.sig === sig) return c.s;
    const s = simulate(g, fresh); cache.set(g.id, { sig, s }); return s;
  }
  const tropNeuf = g => (g.v | 0) > REGLES; // partie créée par une version de Duo plus récente que celle-ci
  function summary(game) {
    const g = fresh(game.id) || game, M = me(), O = other(M), out = { line: '', mine: false, done: false, winner: null, score: { a: 0, b: 0 }, round: { n: 1, of: roundsOf(g) } };
    if (g.st === 'no') return { ...out, line: `${nameOf(g.to)} ne peut pas jouer` };
    if (g.st === 'invite') return g.to === M ? { ...out, mine: true, line: `${nameOf(g.by)} t'invite · ${titre(g)}` } : { ...out, line: `En attente de ${nameOf(g.to)}…` };
    if (tropNeuf(g)) return { ...out, mine: true, line: 'Mets Duo à jour pour jouer' };
    const s = etat(g), W = s.wait; out.score = { a: s.s.stars.a, b: s.s.stars.b }; out.round.n = Math.max(1, s.n);
    if (s.done) return { ...out, done: true, winner: s.winner || null, line: s.win.length > 1 ? `Égalité entre ${s.win.map(who).join(' et ')}` : s.winner === M ? `Tu as gagné avec ${pl(s.s.stars[M], 'étoile')} 🏆` : `${who(s.winner)} a gagné avec ${pl(s.s.stars[s.winner], 'étoile')}` };
    const T = `${carteDe(g).plan.e} Tour ${out.round.n}/${s.R} · `;
    if (W.k === 'perso') return { ...out, mine: W.miss.includes(M), line: W.miss.includes(M) ? 'Choisis ton personnage' : `${nameOf(O)} choisit son personnage…` };
    if (W.k === 'ordre') return { ...out, mine: W.miss.includes(M), line: 'Qui commence ? Lancez le dé' };
    if (W.k === 'mini') return { ...out, mine: !W.has[M], line: T + 'Reprendre', quoi: W.has[M] ? `On attend le score de ${nameOf(O)}` : 'Mini-jeu à jouer' };
    return { ...out, mine: W.w === M, line: T + 'Reprendre', quoi: W.w === M ? 'À toi de jouer 🎲' : `Au tour de ${nameOf(W.w)}…` };
  }

  const ligne = (s, w, win) => `<div class="pt-l p-${w} ${win ? 'top' : ''}">${BOTS[w] ? `<span class="avatar pt-bot">${BOTS[w].e}</span>` : av(w, '')}<b>${esc(who(w))}</b><span>⭐ ${s.s.stars[w]}</span><span>${coin}${s.s.coins[w]}</span></div>`;
  function view(g) {
    const M = me(), O = other(M), nb = g.bots | 0, regle = `${titre(g)} · ${roundsOf(g)} tours${nb ? ` · ${nb} robot${nb > 1 ? 's' : ''} (${LEVELS[g.level | 0].toLowerCase()})` : ''}`;
    const hero = (h, p, cls = '') => `<div class="pt-hero ${cls}"><div class="pt-ile"><i>${carteDe(g).plan.e}</i><i>⭐</i><i>🎲</i></div><h2>${h}</h2><p>${p}</p></div>`;
    if (g.st === 'invite') return { key: `inv|${g.id}`, html: hero('Duo Party', regle) + `<div class="pt-inv"><i class="pt-pts big"></i><span><b>Invitation envoyée à ${esc(nameOf(g.to))}</b><small>La partie s'ouvre dès sa réponse</small></span><button type="button" class="pt-x" data-cancel>Annuler</button></div>` };
    if (tropNeuf(g)) return { key: `neuf|${g.id}`, html: hero('Mets Duo à jour', 'Cette partie utilise les nouvelles règles. Ferme Duo, rouvre-le, puis reviens ici.') + '<button type="button" class="btn ghost block" data-back>Retour aux jeux</button>' };
    const s = etat(g), W = s.wait, vu = lu('vu', g.id);
    if (s.done && !vu) return { key: `cer|${g.id}`, html: hero('La partie est finie !', 'Qui a gagné ? Rendez-vous sur le podium.') + `<button type="button" class="pt-go" data-open-pt>🏆 Voir la cérémonie</button>` };
    if (s.done) return { key: `fin|${g.id}`, html: hero(s.win.length > 1 ? 'Égalité !' : s.winner === M ? 'Tu as gagné !' : `${esc(who(s.winner))} a gagné !`, s.win.length > 1 ? `${esc(s.win.map(who).join(' et '))}, à égalité parfaite` : regle, s.win.includes(M) ? 'win' : 'lose')
      + `<div class="pt-tab">${s.rank.map(w => ligne(s, w, s.win.includes(w))).join('')}</div><button type="button" class="pt-go" data-again>🔁 Revanche</button><button type="button" class="btn ghost block" data-open-pt>Revoir le podium</button><button type="button" class="btn ghost block" data-back>Retour aux jeux</button>` };
    const started = W.k !== 'perso' && W.k !== 'ordre', here = api.duel.waiting(g.id), sum = summary(g);
    return { key: `play|${g.id}|${here}|${started}|${sum.line}${sum.quoi || ''}|${JSON.stringify([s.s.stars, s.s.coins])}`, html: hero(started ? `Tour ${Math.max(1, s.n)} sur ${s.R}` : 'Tout est prêt !', started ? `${esc(titre(g))}<br>${esc(sum.quoi || '')}` : regle)
      + (here ? `<div class="pt-la"><i></i>${esc(nameOf(O))} t'attend dans la partie</div>` : '') + `<div class="pt-tab">${s.P.map(w => ligne(s, w)).join('')}</div>
      <button type="button" class="pt-go ${here ? 'pulse' : ''}" data-open-pt>🎲 ${started ? 'Reprendre la partie' : 'Entrer dans la partie'}</button><p class="pt-note">Jouez ensemble, chacun sur son téléphone. Vous pouvez fermer et reprendre plus tard.</p>` };
  }
  /** Revanche demandée par les deux au même moment : l'invitation au plus petit identifiant est gardée ; qui a créé l'autre la retire et rejoint. */
  function croise(g) {
    if (g.st !== 'invite' || g.by !== me() || !g.rev) return false;
    const x = store.list('games').find(r => r.kind === 'party' && !r.deleted && r.st === 'invite' && r.by === g.to && r.rev === g.rev); if (!x || x.id > g.id) return false;
    store.upsert('games', { id: x.id, st: 'play' }); store.remove('games', g.id); api.open(x.id); toast('C\'est reparti ! 🎲'); return true;
  }
  const redraw = () => { if (!root || !gid) return; const g = fresh(gid); if (g && g.st !== 'no' && !croise(g)) render(root, g); }; // refusée : l'onglet affiche lui-même le message
  function invite(rounds, bots, level, map) { const id = uid(), to = other(me()); store.upsert('games', { id, kind: 'party', by: me(), to, st: 'invite', v: REGLES, rounds, bots, level, mj: MINIS.map(m => m.id).join(','), map }, { notify: true }); haptic([8, 40, 8]); return id; }
  function onClick(e) {
    const h = s => e.target.closest(s);
    if (h('[data-open-pt]')) { haptic(8); return openBoard(api, gid, () => { last = ''; redraw(); }); }
    if (h('[data-again]')) { const [id, ok] = revanche(api, fresh(gid)); api.open(id); // si l'autre l'a demandée au même instant : voir croise()
      return toast(ok ? 'C\'est reparti ! 🎲' : `Revanche proposée à ${nameOf(other(me()))} 🎲`); }
    if (h('[data-cancel]')) {
      if (Date.now() - asked > 3000) { asked = Date.now(); haptic(6); return toast('Touche encore pour annuler la partie'); }
      const g = fresh(gid); if (g?.st === 'invite' && g.by === me()) { for (const id of idsOf(g)) if (fresh(id)) store.remove('games', id); toast('Partie annulée'); api.back(); } return;
    }
    if (h('[data-back]')) { haptic(5); api.back(); }
  }
  function render(el, game) {
    if (el !== root) { root?.removeEventListener('click', onClick); root = el; last = ''; el.addEventListener('click', onClick); timer ||= setInterval(redraw, 1500); }
    if (gid !== game.id) { gid = game.id; last = ''; }
    const v = view(fresh(game.id) || game); if (v.key !== last || !el.firstChild) { const t = k => k.split('|')[0]; el.innerHTML = `<div class="pt ${t(v.key) !== t(last) ? 'in' : ''}">${v.html}</div>`; last = v.key; }
  }
  function cleanup() { root?.removeEventListener('click', onClick); clearInterval(timer); timer = null; root = null; gid = null; last = ''; }

  function newGame() {
    const to = other(me()), L = cartes(), v = { r: 10, b: 0, l: 1, m: L[0].id }, duree = () => `${DUREE_P[v.r][v.b ? 1 : 0] ? `Environ ${DUREE_P[v.r][v.b ? 1 : 0]} minutes. ` : ''}Vous pouvez faire une pause ou finir plus tôt.`, ch = (k, L) => `<div class="pt-ch" data-k="${k}">${L.map(([x, t, s]) => `<button type="button" data-v="${x}" class="${v[k] === x ? 'on' : ''}"><b>${t}</b>${s ? `<small>${s}</small>` : ''}</button>`).join('')}</div>`;
    openSheet(`<div class="sheet-head"><h3>Duo Party</h3><button class="icon-btn sm" data-close aria-label="Fermer">${ic('close')}</button></div>
      <p class="pt-lead">${av(to, 'mid')}<span>Lancez le dé, visez les <b>étoiles</b>, et finissez chaque tour par un <b>mini-jeu</b>. Vous jouez en même temps, chacun sur son téléphone.</span></p>
      ${L.length > 1 ? `<div class="field-label">Carte</div><div class="pt-ch pt-cartes" data-k="m">${[...L, { id: '?', e: '🎁', name: 'Surprise', phrase: 'Tirée au sort à l\'envoi' }].map(c => `<button type="button" data-v="${c.id}" class="${v.m === c.id ? 'on' : ''}"><i>${c.e}</i><b>${esc(c.name)}</b><small>${esc(c.phrase)}</small></button>`).join('')}</div>` : ''}
      <div class="field-label">Nombre de tours</div>${ch('r', [[5, '5', 'Rapide'], [10, '10'], [15, '15'], [20, '20']])}<p class="pt-duree">${duree()}</p>
      <div class="field-label">Joueurs en plus</div>${ch('b', [[0, '0', 'juste nous'], [1, '🤖', '1 robot'], [2, '🤖👾', '2 robots']])}
      <div class="pt-niv" hidden><div class="field-label">Difficulté des robots</div>${ch('l', LEVELS.map((x, i) => [i, x]))}</div>
      <div class="sheet-actions"><button class="btn primary pt-invite" data-go>🎲 Inviter ${esc(nameOf(to))}</button></div>`, {
      onMount(sheet, close) {
        sheet.addEventListener('click', e => {
          const b = e.target.closest('[data-v]'); if (b) { const k = b.parentNode.dataset.k; v[k] = k === 'm' ? b.dataset.v : +b.dataset.v; $$('[data-v]', b.parentNode).forEach(x => x.classList.toggle('on', x === b)); sheet.querySelector('.pt-niv').hidden = !v.b; sheet.querySelector('.pt-duree').textContent = duree(); return haptic(5); }
          if (e.target.closest('[data-go]')) { const id = invite(v.r, v.b, v.l, v.m === '?' ? L[Math.floor(Math.random() * L.length)].id : v.m); close(); api.open(id); toast(`Invitation envoyée à ${nameOf(to)} 🎲`); }
        });
      },
    });
  }
  return { newGame, render, summary, cleanup };
}
