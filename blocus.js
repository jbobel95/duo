// blocus.js — « Blocus » : les règles de Blokus Duo, à deux, chacun sur son téléphone.
// Plateau 14×14, 21 pièces chacun (tous les polyominos de 1 à 5 cases). La première pièce couvre sa case de départ,
// ensuite chaque pièce touche les siennes par un coin et jamais par un côté. Qui ne peut plus poser passe (automatiquement).
// Décompte d'une partie : −1 par case restante, +15 si tout est posé, +5 de plus si la dernière pièce posée est le carré seul.
// La partie gagnée rapporte 1 point de match ; le match se joue en 2 ou 4 parties ; une égalité reste une égalité.
//
// Données (collection `games`). Règle : un enregistrement n'a jamais deux auteurs pendant la même phase.
//   partie { id, kind: 'blocus', by, to, st: 'invite' | 'play' | 'done' | 'no', rounds: 2 | 4,
//            sc: { a, b } (points de match), win: 'a' | 'b' | '' (égalité), ps: [{ a, b }…] (décompte de chaque partie), endAt }
//            `by` la crée (invite) ; `to` la rejoint ou refuse (jeux.js) ; la clôture 'done' est écrite par celui qui a posé
//            la dernière pièce du match (aussitôt, sinon en réparation au rendu : toujours la même personne).
//   coups  { id: `${partie}|${n}|${w}`, kind: 'blocus-coups', g, n (partie 1…rounds), w, c, nx, fin }
//            écrits seulement par `w`. `c` = ses coups de la partie n, à la suite : 'k044.c3a9…' (4 caractères par pièce :
//            pièce, orientation, x, y en base 36). `nx` = qui joue après ce coup ('' si le match est fini),
//            `fin` = 1 si ce coup a terminé la partie n (pour les notifications du serveur).
// Le plateau, le tour et les passages se déduisent des deux listes (premier joueur : `to` aux parties impaires,
// `by` aux paires ; puis chacun son tour). Un coup invalide est ignoré. Un passage n'est pas écrit : quand c'est à
// quelqu'un qui ne peut plus rien poser, le tour passe tout seul (personne n'attend un téléphone fermé).

export const BLOCUS = { id: 'blocus', name: 'Blocus', d: 'Pose tes pièces, coince l’autre', c1: '#2f6bff', c2: '#00c2a8' };

/* ================================================================ moteur */
export const N = 14;
export const START = { a: [4, 4], b: [9, 9] };
const SI = { a: 4 * N + 4, b: 9 * N + 9 };
const VAL = { a: 1, b: 2 };
const ROUNDS = [2, 4];
const other2 = w => (w === 'a' ? 'b' : 'a');

/** Les 21 pièces (cases [x, y]) : 1, 2, 3, 3, puis les 5 tétrominos et les 12 pentominos. */
export const PIECES = [
  [[0, 0]],                                    // 0  carré seul
  [[0, 0], [1, 0]],                            // 1  domino
  [[0, 0], [1, 0], [2, 0]],                    // 2  I3
  [[0, 0], [0, 1], [1, 1]],                    // 3  V3
  [[0, 0], [1, 0], [2, 0], [3, 0]],            // 4  I4
  [[0, 0], [1, 0], [0, 1], [1, 1]],            // 5  O
  [[0, 0], [1, 0], [2, 0], [1, 1]],            // 6  T4
  [[0, 0], [0, 1], [0, 2], [1, 2]],            // 7  L4
  [[1, 0], [2, 0], [0, 1], [1, 1]],            // 8  S4
  [[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]],    // 9  F
  [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]],    // 10 I5
  [[0, 0], [0, 1], [0, 2], [0, 3], [1, 3]],    // 11 L5
  [[1, 0], [1, 1], [0, 2], [1, 2], [0, 3]],    // 12 N
  [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]],    // 13 P
  [[0, 0], [1, 0], [2, 0], [1, 1], [1, 2]],    // 14 T5
  [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1]],    // 15 U
  [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]],    // 16 V5
  [[0, 0], [0, 1], [1, 1], [1, 2], [2, 2]],    // 17 W
  [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]],    // 18 X
  [[1, 0], [0, 1], [1, 1], [1, 2], [1, 3]],    // 19 Y
  [[0, 0], [1, 0], [1, 1], [1, 2], [2, 2]],    // 20 Z
];
export const SIZES = PIECES.map(p => p.length);
export const TOTAL = SIZES.reduce((a, b) => a + b, 0);   // 89
const ORDER = PIECES.map((_, i) => i).sort((x, y) => SIZES[y] - SIZES[x] || x - y);

/**
 * Orientation o (0…7) : retournement (miroir gauche-droite) si o ≥ 4, puis o % 4 quarts de tour dans le sens des
 * aiguilles d'une montre. Les cases sont recalées en haut à gauche et triées.
 */
function transform(cells, o) {
  let pts = cells.map(([x, y]) => [o >= 4 ? -x : x, y]);
  for (let r = 0; r < o % 4; r++) pts = pts.map(([x, y]) => [-y, x]);
  const mx = Math.min(...pts.map(p => p[0])), my = Math.min(...pts.map(p => p[1]));
  return pts.map(([x, y]) => [x - mx, y - my]).sort((p, q) => p[1] - q[1] || p[0] - q[0]);
}
const SHAPES = PIECES.map(c => Array.from({ length: 8 }, (_, o) => {
  const cells = transform(c, o);
  return { cells, w: Math.max(...cells.map(p => p[0])) + 1, h: Math.max(...cells.map(p => p[1])) + 1, key: cells.join(';') };
}));
/** Orientations vraiment différentes de chaque pièce (91 en tout). */
export const ORIENTS = SHAPES.map(list => list.map((_, o) => o).filter(o => list.findIndex(s => s.key === list[o].key) === o));
export const shapeOf = (p, o) => SHAPES[p][o];
/** ↻ : un quart de tour ; ⇋ : retourner (miroir gauche-droite). */
export const rotO = o => ((o % 4) + 1) % 4 + (o >= 4 ? 4 : 0);
export const flipO = o => (4 - (o % 4)) % 4 + (o >= 4 ? 0 : 4);

/* ---------------------------------------------------------------- coups : codage compact */
const B36 = '0123456789abcdefghijklmnopqrstuvwxyz';
export const tokOf = m => B36[m.p] + m.o + B36[m.x] + B36[m.y];
export function parseTok(t) {
  if (typeof t !== 'string' || t.length !== 4) return null;
  const p = B36.indexOf(t[0]), o = '01234567'.indexOf(t[1]), x = B36.indexOf(t[2]), y = B36.indexOf(t[3]);
  if (p < 0 || p >= PIECES.length || o < 0 || x < 0 || x >= N || y < 0 || y >= N) return null;
  return { p, o, x, y };
}
export const listOf = c => (typeof c === 'string' && c ? c.split('.') : []);

/* ---------------------------------------------------------------- règles */
/** '' si la pose est permise, sinon la raison : used, out, taken, side, start, corner. */
export function checkMove(P, w, m) {
  if (!m || !SHAPES[m.p] || !SHAPES[m.p][m.o]) return 'bad';
  if (P.own[w].has(m.p)) return 'used';
  const s = SHAPES[m.p][m.o];
  if (m.x < 0 || m.y < 0 || m.x + s.w > N || m.y + s.h > N) return 'out';
  const v = VAL[w], B = P.board;
  let corner = false, start = false, side = false;
  for (const [cx, cy] of s.cells) {
    const X = m.x + cx, Y = m.y + cy, i = Y * N + X;
    if (B[i]) return 'taken';
    if (i === SI[w]) start = true;
    if ((X > 0 && B[i - 1] === v) || (X < N - 1 && B[i + 1] === v) || (Y > 0 && B[i - N] === v) || (Y < N - 1 && B[i + N] === v)) side = true;
    if ((X > 0 && Y > 0 && B[i - N - 1] === v) || (X < N - 1 && Y > 0 && B[i - N + 1] === v)
      || (X > 0 && Y < N - 1 && B[i + N - 1] === v) || (X < N - 1 && Y < N - 1 && B[i + N + 1] === v)) corner = true;
  }
  if (!P.cnt[w]) return start ? '' : 'start';
  if (side) return 'side';
  return corner ? '' : 'corner';
}
const cellsOf = m => SHAPES[m.p][m.o].cells.map(([cx, cy]) => (m.y + cy) * N + m.x + cx);
function apply(P, w, m) {
  const cells = cellsOf(m);
  for (const i of cells) P.board[i] = VAL[w];
  P.own[w].add(m.p); P.cnt[w]++; P.last[w] = m.p; P.used[w] += SIZES[m.p];
  P.moves.push({ w, p: m.p, o: m.o, x: m.x, y: m.y, cells });
}
/** Cases libres où une nouvelle pièce peut prendre appui (coin d'une de mes pièces, aucun côté). */
export function anchorsOf(P, w) {
  const B = P.board, v = VAL[w], out = [];
  if (!P.cnt[w]) return B[SI[w]] ? [] : [SI[w]];
  for (let i = 0; i < N * N; i++) {
    if (B[i]) continue;
    const X = i % N, Y = (i / N) | 0;
    if ((X > 0 && B[i - 1] === v) || (X < N - 1 && B[i + 1] === v) || (Y > 0 && B[i - N] === v) || (Y < N - 1 && B[i + N] === v)) continue;
    if ((X > 0 && Y > 0 && B[i - N - 1] === v) || (X < N - 1 && Y > 0 && B[i - N + 1] === v)
      || (X > 0 && Y < N - 1 && B[i + N - 1] === v) || (X < N - 1 && Y < N - 1 && B[i + N + 1] === v)) out.push(i);
  }
  return out;
}
/** Une pose permise qui couvre la case i (ou null). */
function fitAt(P, w, i, each) {
  const X = i % N, Y = (i / N) | 0;
  for (const p of ORDER) {
    if (P.own[w].has(p)) continue;
    for (const o of ORIENTS[p]) for (const [cx, cy] of SHAPES[p][o].cells) {
      const m = { p, o, x: X - cx, y: Y - cy };
      if (!checkMove(P, w, m)) { if (!each) return m; each(m); }
    }
  }
  return null;
}
export const hasMove = (P, w) => P.own[w].size < PIECES.length && anchorsOf(P, w).some(i => fitAt(P, w, i));
/** Coins où au moins une de mes pièces restantes rentre (mis en évidence sur le plateau). */
export const hotCorners = (P, w) => (P.own[w].size < PIECES.length ? anchorsOf(P, w).filter(i => fitAt(P, w, i)) : []);
/** Toutes les poses permises (sans doublons de forme), pour les tests. */
export function legalMoves(P, w) {
  const seen = new Set(), out = [];
  for (const i of anchorsOf(P, w)) fitAt(P, w, i, m => { const k = m.p + ':' + cellsOf(m).join(','); if (!seen.has(k)) { seen.add(k); out.push(m); } });
  return out;
}
/** Décompte d'un joueur. */
export function tally(P, w) {
  const left = TOTAL - P.used[w], all = P.own[w].size === PIECES.length, mono = all && P.last[w] === 0;
  return { left, all, mono, total: -left + (all ? 15 : 0) + (mono ? 5 : 0) };
}

/**
 * Rejoue une partie à partir des deux listes de coups. Chacun son tour en commençant par `first` ; un coup invalide est
 * ignoré ; quand c'est à quelqu'un qui ne peut plus rien poser, il passe ; la partie s'arrête quand personne ne peut jouer.
 * Résultat (à ne pas modifier, il est gardé en mémoire) : plateau, coups, passages, tour, fin, décompte.
 */
const memo = new Map();
export function derive(first, ca = '', cb = '') {
  const key = `${first}|${ca}|${cb}`;
  if (memo.has(key)) return memo.get(key);
  const P = {
    first, board: new Int8Array(N * N), own: { a: new Set(), b: new Set() }, cnt: { a: 0, b: 0 }, last: { a: -1, b: -1 },
    used: { a: 0, b: 0 }, moves: [], passes: [], blocked: { a: false, b: false }, turn: first, over: false, ignored: 0,
  };
  const L = { a: listOf(ca), b: listOf(cb) }, idx = { a: 0, b: 0 };
  let turn = first;
  for (;;) {
    const w = turn, o = other2(w);
    if (!P.blocked[w]) {
      let played = false;
      while (idx[w] < L[w].length) {
        const m = parseTok(L[w][idx[w]++]);
        if (m && !checkMove(P, w, m)) { apply(P, w, m); played = true; break; }
        P.ignored++;
      }
      if (played) { turn = o; continue; }
      if (hasMove(P, w)) { P.turn = w; break; }
      P.blocked[w] = true; P.passes.push({ w, at: P.moves.length });
    }
    if (P.blocked[o]) { P.over = true; P.turn = null; break; }
    turn = o;
  }
  P.tally = { a: tally(P, 'a'), b: tally(P, 'b') };
  P.score = { a: P.tally.a.total, b: P.tally.b.total };
  P.winner = P.over ? (P.score.a > P.score.b ? 'a' : P.score.b > P.score.a ? 'b' : null) : null;
  if (memo.size > 80) memo.delete(memo.keys().next().value);
  memo.set(key, P);
  return P;
}
export const firstOf = (g, n) => (n % 2 ? g.to : g.by);

/* ================================================================ le jeu */
export function createBlocus(api) {
  const { $, $$, esc, me, other, nameOf, openSheet, toast, haptic, shake, confetti, reducedMotion, store, uid } = api;
  const ic = api.ic || (n => (n === 'close' ? '✕' : ''));
  const av = api.av || ((w, cls = '') => `<span class="avatar av-${w} ${cls}"></span>`);

  let root = null, gid = null, lastKey = '', lastType = '';
  let ctx = null;             // partie affichée : { g, n, P, key, plan (on peut préparer sa pièce), my (on peut poser) }
  let sel = null;             // pièce en main : { k (partie), p, o, x, y } ; x = null tant que le plateau n'a pas été touché
  let drag = null;            // doigt posé sur le plateau : { id, gx, gy }
  let anim = 0, busy = false; // rejeu en cours (jeton pour l'arrêter)
  const shownMem = {};        // partie → nombre de pièces déjà affichées
  const asked = {}, timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };

  // Préférences locales, propres à chaque personne (la page de test fait jouer les deux dans le même navigateur).
  const LS = k => `duo:bl:${me()}:${k}`;
  const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(LS(k))) ?? d; } catch { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(LS(k), JSON.stringify(v)); } catch { /* plein ou privé */ } };
  const lsMap = (k, key, v, keep = 60) => { const o = lsGet(k, {}); o[key] = v; const ks = Object.keys(o); for (const x of ks.slice(0, Math.max(0, ks.length - keep))) delete o[x]; lsSet(k, o); };
  const once = (k, key) => { const l = lsGet(k, []); if (l.includes(key)) return false; lsSet(k, [...l, key].slice(-60)); return true; };

  /* ---------------------------------------------------------------- état */
  const live = r => (r && !r.deleted ? r : null);
  const fresh = id => live(store.get('games', id));
  const cid = (g, n, w) => `${g.id}|${n}|${w}`;
  const roundsOf = g => (ROUNDS.includes(+g.rounds) ? +g.rounds : 2);
  const plural = (n, s, p = s + 's') => `${n} ${Math.abs(n) > 1 ? p : s}`;
  const signed = n => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
  /** Le match : chaque partie rejouée, les points, la partie en cours. `extra` = { id: c } pour essayer un coup. */
  function stateOf(g, extra = null) {
    const R = roundsOf(g), parts = [], points = { a: 0, b: 0 };
    let cur = 0, lastMover = null;
    for (let n = 1; n <= R; n++) {
      if (cur) { parts.push(null); continue; }       // pas encore commencée
      const c = w => { const id = cid(g, n, w); return (extra && id in extra ? extra[id] : fresh(id)?.c) || ''; };
      const P = derive(firstOf(g, n), c('a'), c('b'));
      parts.push(P);
      if (P.moves.length) lastMover = P.moves[P.moves.length - 1].w;
      if (!P.over) cur = n;
      else if (P.winner) points[P.winner]++;
    }
    const over = !cur, n = cur || R;
    return {
      R, parts, points, cur, n, P: parts[n - 1], over, lastMover, turn: over ? null : parts[n - 1].turn,
      winner: over ? (points.a > points.b ? 'a' : points.b > points.a ? 'b' : null) : null,
    };
  }
  const leftAt = (P, k) => {
    const l = { a: TOTAL, b: TOTAL };
    for (let i = 0; i < k; i++) l[P.moves[i].w] -= SIZES[P.moves[i].p];
    return l;
  };

  /* ---------------------------------------------------------------- résumé pour l'accueil des jeux */
  function summary(game) {
    const g = fresh(game.id) || game, s = stateOf(g), M = me(), O = other(M);
    const out = { line: '', mine: false, done: false, winner: null, score: s.points, round: { n: s.n, of: s.R } };
    if (g.st === 'no') return { ...out, line: `${nameOf(g.to)} ne peut pas jouer` };
    if (s.over || (g.st === 'done' && g.sc)) {
      // d'ordinaire tout se déduit des coups ; la clôture écrite sert si ce téléphone n'a pas encore toutes les listes
      const sc = s.over ? s.points : { a: +g.sc.a || 0, b: +g.sc.b || 0 }, w = s.over ? s.winner : g.win || null, a = sc[M], b = sc[O];
      return { ...out, score: sc, done: true, winner: w, line: w === M ? `Tu as gagné ${a}–${b} 🏆` : w ? `${nameOf(w)} a gagné ${b}–${a}` : `Égalité ${a}–${b}` };
    }
    if (g.st === 'invite') return g.to === M ? { ...out, line: `${nameOf(g.by)} t'invite à Blocus`, mine: true } : { ...out, line: `En attente de ${nameOf(g.to)}…` };
    if (s.turn === M) return { ...out, line: 'À toi de jouer', mine: true };
    if (!s.P.blocked[M]) return { ...out, line: `${nameOf(O)} réfléchit…` };
    return { ...out, line: `${s.P.own[M].size === PIECES.length ? 'Tout est posé' : 'Tu passes'}, ${nameOf(O)} continue` };
  }

  /* ---------------------------------------------------------------- petits morceaux */
  const REASON = {
    start: 'Ta première pièce doit couvrir ta case de départ ★',
    corner: 'Elle doit toucher une de tes pièces par un coin',
    side: 'Elle ne doit jamais toucher tes pièces par un côté',
    taken: 'Une de ces cases est déjà prise',
    out: 'Elle dépasse du plateau',
    used: 'Tu as déjà posé cette pièce',
    bad: 'Pose impossible',
  };
  function pieceSVG(p, o, cell, cls = '') {
    const s = shapeOf(p, o);
    return `<svg class="bl-svg ${cls}" viewBox="0 0 ${s.w} ${s.h}" width="${s.w * cell}" height="${s.h * cell}" aria-hidden="true">${s.cells
      .map(([x, y]) => `<rect x="${x + 0.07}" y="${y + 0.07}" width=".86" height=".86" rx=".22"/>`).join('')}</svg>`;
  }
  /** Les 196 cases, avec les `k` premières pièces de la partie. */
  function gridHTML(P, k, hot = null) {
    const B = new Int8Array(N * N), lm = new Set();
    for (let i = 0; i < k; i++) for (const c of P.moves[i].cells) B[c] = VAL[P.moves[i].w];
    if (k) for (const c of P.moves[k - 1].cells) lm.add(c);
    let h = '';
    for (let i = 0; i < N * N; i++) {
      const c = B[i] === 1 ? 'pa' : B[i] === 2 ? 'pb' : i === SI.a ? 'sa' : i === SI.b ? 'sb' : '';
      h += `<i class="${c}${hot?.has(i) ? ' hot' : ''}${lm.has(i) ? ' lm' : ''}"></i>`;
    }
    return h;
  }
  const boardHTML = (inner, cls = '') => `<div class="bl-board ${cls}" data-board><div class="bl-grid" data-grid>${inner}</div><div class="bl-ov" data-ov></div></div>`;
  /** Une pièce en surimpression (aperçu, chute), placée en pourcentages du plateau. */
  function pieceEl(cells, cls) {
    const xs = cells.map(c => c[0]), ys = cells.map(c => c[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0 + 1, h = Math.max(...ys) - y0 + 1;
    const el = document.createElement('div');
    el.className = cls;
    el.style.cssText = `left:${x0 / N * 100}%;top:${y0 / N * 100}%;width:${w / N * 100}%;height:${h / N * 100}%`;
    el.innerHTML = cells.map(([X, Y]) => `<i style="left:${(X - x0) / w * 100}%;top:${(Y - y0) / h * 100}%;width:${100 / w}%;height:${100 / h}%"></i>`).join('');
    return el;
  }

  /** Bandeau du score (jeux.js y accroche ses bulles : garder .ds-sc.p-a / .p-b, .r à droite). */
  function topHTML(g, s, { pts, left, label, n }) {
    const M = me(), O = other(M);
    const dots = Array.from({ length: s.R }, (_, i) => {
      const P = s.parts[i], shown = i + 1 < n || (i + 1 === n && pts.rev);
      const cls = P?.over && shown ? (P.winner ? `w-${P.winner}` : 'tie') : i + 1 === n && !P?.over ? 'cur' : '';
      return `<i class="${cls}"></i>`;
    }).join('');
    const side = (w, r) => `<div class="bl-sc ds-sc ${r ? 'r ' : ''}p-${w}"><small>${esc(nameOf(w))}</small><b data-pts="${w}">${pts[w]}</b>
      ${left ? `<span class="bl-cnt"><i class="bl-sw p${w}"></i><span data-left="${w}">${left[w]}</span>&nbsp;cases</span>` : '<span class="bl-cnt">point' + (pts[w] > 1 ? 's' : '') + '</span>'}</div>`;
    return `<div class="bl-top">${side(M, false)}<div class="bl-round"><small>${label}</small><span class="bl-dots">${dots}</span></div>${side(O, true)}</div>`;
  }
  function statusHTML(kind, title, sub = '') {
    const e = { me: '👉', wait: '🤔', pass: '🙅', end: '🏁', inv: '📨', solo: '💪' }[kind] || '🧩';
    return `<div class="bl-status ${kind}"><span class="bl-st-e">${e}</span><span class="bl-st-t"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span>${kind === 'wait' || kind === 'inv' ? '<span class="bl-wdots"><i></i><i></i><i></i></span>' : ''}</div>`;
  }

  /* ---------------------------------------------------------------- écrans */
  function view(g) {
    const s = stateOf(g), M = me();
    if (g.st === 'no') return msgView('no', '🙈', `${nameOf(g.to)} ne peut pas jouer maintenant`, 'Réessaie un peu plus tard.');
    if (g.st === 'invite' && g.to === M) return msgView('inv', '🧩', `${nameOf(g.by)} t'invite à Blocus`, `${s.R} parties, chacun ses 21 pièces.`);
    const ack = lsGet('ack', {})[g.id] || 0, n = ack + 1;
    if (n <= s.R && s.parts[n - 1] && (s.parts[n - 1].over || n === s.cur)) return playView(g, s, n);
    if (s.over) return finalView(g, s);
    return playView(g, s, s.cur);
  }

  function msgView(k, e, title, sub) {
    return {
      key: `msg|${k}|${title}`,
      html: `<div class="bl-msg"><span class="bl-big">${e}</span><b>${esc(title)}</b><small>${esc(sub)}</small></div>
        <button type="button" class="btn ghost block" data-back>Retour aux jeux</button>`,
    };
  }

  function playView(g, s, n) {
    const M = me(), O = other(M), P = s.parts[n - 1], key = `${g.id}|${n}`, total = P.moves.length;
    const isCur = n === s.cur && !P.over, plan = isCur && !P.blocked[M], my = plan && g.st === 'play' && P.turn === M;
    if (sel && sel.k !== key) sel = null;
    // Les pièces pas encore vues se rejouent (au plus les 8 dernières) ; animations réduites : tout de suite.
    let from = shownMem[key];
    if (from === undefined) from = lsGet('seen', {})[key] ?? 0;
    from = reducedMotion() ? total : Math.max(Math.min(from, total), total - 8);
    shownMem[key] = from;
    const revealed = P.over && from >= total;
    const ptsBefore = { a: 0, b: 0 };
    for (let i = 0; i < n - 1; i++) if (s.parts[i].winner) ptsBefore[s.parts[i].winner]++;
    const pts = { ...ptsBefore, rev: revealed };
    if (revealed && P.winner) pts[P.winner]++;
    const hot = my ? new Set(hotCorners(P, M)) : null;
    const first = firstOf(g, n);

    let status;
    if (g.st === 'invite') status = statusHTML('inv', `Invitation envoyée à ${esc(nameOf(g.to))}`, `${esc(nameOf(first))} commence la partie 1 · prépare déjà ta pièce`);
    else if (P.over) status = statusHTML('end', `Partie ${n} terminée`, 'Plus personne ne peut poser de pièce');
    else if (my) status = statusHTML(P.blocked[O] ? 'solo' : 'me', 'À toi de jouer',
      P.blocked[O] ? `${esc(nameOf(O))} ${P.own[O].size === PIECES.length ? 'a posé toutes ses pièces' : 'ne peut plus jouer'} : continue tant que tu peux`
        : !P.cnt[M] ? `${total ? `${esc(nameOf(O))} a joué · ` : ''}ta première pièce couvre ta case ★`
          : `${P.moves.at(-1)?.w === O ? `${esc(nameOf(O))} a joué · ` : ''}touche tes pièces par un coin`);
    else if (P.blocked[M]) status = P.own[M].size === PIECES.length
      ? statusHTML('solo', 'Toutes tes pièces sont posées 🎉', `${esc(nameOf(O))} continue de poser les siennes`)
      : statusHTML('pass', 'Tu ne peux plus jouer : tu passes', `${esc(nameOf(O))} continue de poser ses pièces`);
    else status = statusHTML('wait', `${esc(nameOf(O))} réfléchit…`, 'Prépare ta prochaine pièce en attendant');

    const showHand = plan && !P.over;
    const hand = showHand ? `<div class="bl-hand">
        <div class="bl-cur" data-cur></div>
        <button type="button" class="bl-tool" data-rot aria-label="Tourner la pièce">↻</button>
        <button type="button" class="bl-tool" data-flip aria-label="Retourner la pièce">⇋</button>
        <button type="button" class="bl-go" data-place disabled>Poser ✓</button>
      </div><p class="bl-why" data-why></p>` : '';
    const tray = !P.over ? `<div class="bl-h">${P.blocked[M] ? 'Tes pièces restantes' : 'Tes pièces'} · ${PIECES.length - P.own[M].size}/${PIECES.length}</div>
      <div class="bl-tray ${showHand ? '' : 'off'}">${ORDER.map(p => {
        const used = P.own[M].has(p);
        return `<button type="button" class="bl-pc ${used ? 'used' : ''}" data-piece="${p}" ${used || !showHand ? 'disabled' : ''} aria-label="Pièce de ${plural(SIZES[p], 'case')}">${pieceSVG(p, 0, 9)}</button>`;
      }).join('')}</div>` : '';

    let res = '';
    if (P.over) {
      const w = P.winner, last = n === s.R;
      const head = w === M ? '🎉 Tu gagnes la partie !' : w ? `${esc(nameOf(w))} gagne la partie` : '🤝 Égalité : personne ne marque';
      const row = x => {
        const t = P.tally[x];
        return `<div class="bl-tl ${x === w ? 'top' : ''}"><div class="bl-tl-h">${av(x, '')}<b>${x === M ? 'Toi' : esc(nameOf(x))}</b><em>${signed(t.total)}</em></div>
          <ul><li><span>${t.left ? `${plural(t.left, 'case restante', 'cases restantes')}` : 'Aucune case restante'}</span><b>${signed(-t.left)}</b></li>
          ${t.all ? '<li class="bonus"><span>Toutes les pièces posées</span><b>+15</b></li>' : ''}
          ${t.mono ? '<li class="bonus"><span>Le carré seul en dernier</span><b>+5</b></li>' : ''}</ul></div>`;
      };
      const nf = !last && firstOf(g, n + 1);
      const next = last ? 'Voir le résultat du match 🏆' : `Partie ${n + 1}/${s.R} · ${nf === M ? 'tu commences' : `${esc(nameOf(O))} commence`}`;
      res = `<div class="bl-res ${w === M ? 'win' : w ? 'lose' : 'tie'}" data-res ${revealed ? '' : 'hidden'}>
          <div class="bl-res-h"><b>${head}</b><small>${w ? `+1 point pour ${w === M ? 'toi' : esc(nameOf(w))}` : 'Le score du match ne bouge pas'}</small></div>
          <div class="bl-tls">${row(M)}${row(O)}</div>
        </div>
        <button type="button" class="bl-go wide" data-ack="${n}" ${revealed ? '' : 'hidden'}>${next}</button>`;
    }

    return {
      key: `play|${key}|${total}|${P.turn}|${P.over ? 1 : 0}|${g.st}|${my ? 1 : 0}`,
      ctx: { g, n, P, key, plan: showHand, my },
      html: `${topHTML(g, s, { pts, left: leftAt(P, from), label: `Partie ${n}/${s.R}`, n })}
        ${g.st === 'invite' ? `<div class="bl-inv"><span>${esc(nameOf(g.to))} n’a pas encore rejoint</span><button type="button" class="bl-x" data-cancel>Annuler</button></div>` : ''}
        ${status}
        ${boardHTML(gridHTML(P, from, hot), `me-${M} ${showHand ? 'placing' : ''}`)}
        ${hand}${tray}${res}`,
      mount() {
        replay(key, P, from, total, () => {
          if (!P.over) {
            for (const w of [M, O]) if (P.blocked[w] && once('pass', `${key}|${w}`)) {
              if (w === M && P.own[M].size === PIECES.length) { toast('Toutes tes pièces sont posées 🎉'); haptic([8, 40, 8]); }
              else if (w === M) { toast('Tu ne peux plus poser de pièce : tu passes 🙅'); haptic([14, 40, 14]); }
              else toast(`${nameOf(O)} ${P.own[O].size === PIECES.length ? 'a posé toutes ses pièces' : 'ne peut plus jouer'} : continue tant que tu peux 💪`);
            }
            return;
          }
          revealResult(P, ptsBefore);
        });
        paintHand();
      },
    };
  }

  function revealResult(P, ptsBefore) {
    const r = $('[data-res]', root), b = $('[data-ack]', root);
    if (!r) return;
    const wasHidden = r.hidden;
    r.hidden = false; if (b) b.hidden = false;
    if (wasHidden) { r.classList.add('pop'); b?.classList.add('pop'); }
    if (P.winner) {
      const el = $(`[data-pts="${P.winner}"]`, root);
      if (el && +el.textContent === ptsBefore[P.winner]) { el.textContent = ptsBefore[P.winner] + 1; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
    }
    $$('.bl-dots i.cur', root).forEach(i => i.classList.remove('cur'));
    if (once('cel', ctx?.key || '')) {
      if (P.winner === me()) { confetti(); haptic([10, 50, 10, 50, 30]); }
      else haptic([8, 40, 8]);
    }
  }

  function finalView(g, s) {
    const M = me(), O = other(M), win = s.winner, sc = s.points;
    const figs = s.parts.map((P, i) => `<figure style="--i:${i}">${boardHTML(gridHTML(P, P.moves.length), 'mini')}
      <figcaption><b>Partie ${i + 1}${P.winner ? ` · ${P.winner === M ? 'gagnée 👑' : `${esc(nameOf(P.winner))} 👑`}` : ' · égalité'}</b>
      <small><span class="pa-t">${esc(nameOf('a'))} ${signed(P.score.a)}</span> · <span class="pb-t">${esc(nameOf('b'))} ${signed(P.score.b)}</span></small></figcaption></figure>`).join('');
    return {
      key: `final|${g.id}`,
      html: `${topHTML(g, s, { pts: { ...sc, rev: true }, left: null, label: 'Terminé', n: s.R + 1 })}
        <div class="bl-final ${win === M ? 'win' : win ? 'lose' : 'tie'}">
          <div class="bl-trophy">${win === M ? '🏆' : win ? '🥈' : '🤝'}</div>
          <h2>${win === M ? 'Tu as gagné le match !' : win ? `${esc(nameOf(win))} a gagné le match !` : 'Égalité parfaite !'}</h2>
          <p>${win ? `${plural(sc[win], 'point')} à ${sc[other(win)]}${win === M ? ' · quel blocus 🧩' : ' · la revanche t’attend 😏'}` : `${sc.a} partout : le duo parfait 💜`}</p>
          <div class="bl-podium">${[M, O].map(w => `<div class="bl-pod ${w === win ? 'top' : ''}">${w === win ? '<i>👑</i>' : ''}${av(w, 'big')}<b>${sc[w]}</b><small>${esc(nameOf(w))}</small></div>`).join('<span class="bl-vs">VS</span>')}</div>
        </div>
        <div class="bl-h">Vos plateaux</div>
        <div class="bl-gallery">${figs}</div>
        <button type="button" class="bl-go wide" data-again>🔁 Revanche</button>
        <button type="button" class="btn ghost block" data-back>Retour aux jeux</button>`,
      mount() {
        if (once('cel', `${g.id}|match`) && win === M) { confetti(); haptic([10, 50, 10, 50, 30]); }
      },
    };
  }

  /* ---------------------------------------------------------------- rejeu des pièces */
  /** Les pièces from…to tombent l'une après l'autre ; `after` quand tout est posé. */
  function replay(key, P, from, to, after) {
    const tok = ++anim;
    if (from >= to) { busy = false; after(); return; }
    busy = true;
    $('[data-board]', root)?.classList.add('busy');
    const many = to - from > 2, DUR = many ? 420 : 560, GAP = many ? 90 : 170;
    let k = from;
    const step = () => {
      if (tok !== anim || !root) return;
      const grid = $('[data-grid]', root), ov = $('[data-ov]', root);
      if (k >= to || !grid) {
        busy = false; $('[data-board]', root)?.classList.remove('busy');
        lsMap('seen', key, k); paintHand(); after(); return;
      }
      const mv = P.moves[k];
      const drop = pieceEl(mv.cells.map(i => [i % N, (i / N) | 0]), `bl-drop p${mv.w}`);
      drop.style.setProperty('--d', `${DUR}ms`);
      ov.appendChild(drop);
      later(() => {
        if (tok !== anim) return;
        drop.remove();
        $$('.lm', grid).forEach(c => c.classList.remove('lm'));
        for (const i of mv.cells) { const c = grid.children[i]; c.className = `p${mv.w} lm land`; }
        const b = $('[data-board]', root); b.classList.remove('thud'); void b.offsetWidth; b.classList.add('thud');
        haptic(mv.w === me() ? [10, 30, 6] : 7);
        k++; shownMem[key] = k; lsMap('seen', key, k);
        bumpLeft(mv.w, leftAt(P, k)[mv.w], SIZES[mv.p]);
        later(step, GAP);
      }, DUR);
    };
    later(step, 140);
  }
  function bumpLeft(w, to, d) {
    const el = $(`[data-left="${w}"]`, root);
    if (!el) return;
    const a = +el.textContent || 0, t0 = Date.now(), ms = 480;
    const f = () => {
      if (!el.isConnected) return;
      const t = Math.min(1, (Date.now() - t0) / ms);
      el.textContent = Math.round(a + (to - a) * (1 - (1 - t) ** 3));
      if (t < 1) later(f, 32);
    };
    f();
    const box = el.closest('.bl-cnt');
    box.classList.remove('tick'); void box.offsetWidth; box.classList.add('tick');
    const chip = document.createElement('em');
    chip.className = 'bl-minus'; chip.textContent = `−${d}`;
    box.appendChild(chip);
    later(() => chip.remove(), 950);
  }

  /* ---------------------------------------------------------------- pièce en main */
  function clampSel() {
    const s = shapeOf(sel.p, sel.o);
    sel.x = Math.max(0, Math.min(N - s.w, sel.x));
    sel.y = Math.max(0, Math.min(N - s.h, sel.y));
  }
  function paintHand() {
    if (!root || !ctx) return;
    const M = me(), P = ctx.P;
    $$('[data-piece]', root).forEach(b => b.classList.toggle('on', !!sel && +b.dataset.piece === sel.p));
    $('[data-board]', root)?.classList.toggle('placing', !!sel && ctx.plan);
    const curEl = $('[data-cur]', root), go = $('[data-place]', root), why = $('[data-why]', root);
    const sig = sel ? `${sel.p}:${sel.o}` : '';
    if (curEl && curEl.dataset.sig !== sig) { curEl.dataset.sig = sig; curEl.innerHTML = sel ? pieceSVG(sel.p, sel.o, 13, 'spin') : '<small>Choisis une pièce 👇</small>'; }
    $$('[data-rot], [data-flip]', root).forEach(b => { b.disabled = !sel; });
    // aperçu : le même élément suit le doigt (il n'est recréé que si la pièce ou son orientation change)
    const ov = $('[data-ov]', root), old = ov?.querySelector('.bl-pv');
    let reason = null;
    if (sel && sel.x != null && ov && ctx.plan) {
      reason = checkMove(P, M, sel);
      const s = shapeOf(sel.p, sel.o), cls = `bl-pv ${reason ? 'ko' : 'ok'}`;
      if (old && old.dataset.sig === sig) {
        old.className = cls;
        old.style.left = `${sel.x / N * 100}%`; old.style.top = `${sel.y / N * 100}%`;
      } else {
        old?.remove();
        const el = pieceEl(s.cells.map(([cx, cy]) => [sel.x + cx, sel.y + cy]), cls);
        el.dataset.sig = sig;
        ov.appendChild(el);
        if (!reducedMotion()) el.animate([{ transform: 'scale(1.18)', opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'cubic-bezier(.34,1.56,.64,1)' });
      }
    } else old?.remove();
    if (go) go.disabled = !(ctx.my && sel && sel.x != null && !reason && !busy);
    if (why) {
      const O = other(M);
      const t = !sel ? (ctx.my ? 'Touche une pièce, puis le plateau' : '')
        : sel.x == null ? 'Touche le plateau pour la placer, glisse pour la déplacer'
          : reason ? `✗ ${REASON[reason] || REASON.bad}`
            : ctx.my ? '✓ Bien placée : touche « Poser »' : `✓ Bien placée · attends ton tour, ${nameOf(O)} réfléchit`;
      why.textContent = t;
      why.className = `bl-why ${sel && sel.x != null ? (reason ? 'ko' : 'ok') : ''}`;
    }
  }
  function choose(p) {
    if (!ctx?.plan || ctx.P.own[me()].has(p)) return;
    sel = sel?.p === p ? null : { k: ctx.key, p, o: 0, x: null, y: null };   // toucher la pièce choisie la repose
    haptic(5); paintHand();
  }
  function turnSel(fn) {
    if (!sel) return;
    const a = shapeOf(sel.p, sel.o);
    sel.o = fn(sel.o);
    const b = shapeOf(sel.p, sel.o);
    if (sel.x != null) { sel.x += Math.floor((a.w - b.w) / 2); sel.y += Math.floor((a.h - b.h) / 2); clampSel(); }
    haptic(4); paintHand();
  }

  /* ---------------------------------------------------------------- doigt sur le plateau */
  function cellAt(e) {
    const r = $('[data-grid]', root).getBoundingClientRect();
    const c = v => Math.max(0, Math.min(N - 1, Math.floor(v)));
    return [c((e.clientX - r.left) / r.width * N), c((e.clientY - r.top) / r.height * N)];
  }
  function onDown(e) {
    const b = e.target.closest('[data-board]');
    if (!b || b.classList.contains('mini') || !ctx?.plan || drag) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!sel) {
      if (ctx.my) { toast('Choisis d’abord une pièce en bas 👇'); const t = $('.bl-tray', root); if (t) shake(t); }
      return;
    }
    if (busy) return;
    e.preventDefault();
    const [cx, cy] = cellAt(e), s = shapeOf(sel.p, sel.o);
    const inside = sel.x != null && cx >= sel.x && cx < sel.x + s.w && cy >= sel.y && cy < sel.y + s.h;
    if (!inside) { sel.x = cx - Math.floor((s.w - 1) / 2); sel.y = cy - Math.floor((s.h - 1) / 2); clampSel(); }
    drag = { id: e.pointerId, gx: cx - sel.x, gy: cy - sel.y };
    try { root.setPointerCapture(e.pointerId); } catch { /* évènement simulé */ }
    haptic(4); paintHand();
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.id || !sel || !$('[data-grid]', root)) return;
    e.preventDefault();
    const [cx, cy] = cellAt(e), x0 = sel.x, y0 = sel.y;
    sel.x = cx - drag.gx; sel.y = cy - drag.gy; clampSel();
    if (sel.x !== x0 || sel.y !== y0) paintHand();
  }
  function onUp(e) { if (drag && e.pointerId === drag.id) drag = null; }

  /* ---------------------------------------------------------------- actions */
  const rerender = () => { if (!root || !gid) return; const g = fresh(gid); if (g) render(root, g); };
  const twice = (k, msg) => {
    if (Date.now() - (asked[k] || 0) < 3000) { asked[k] = 0; return true; }
    asked[k] = Date.now(); toast(msg); haptic(6); return false;
  };

  /** Poser la pièce en main : seul le joueur `w` écrit dans sa liste de coups. */
  function place() {
    const g = fresh(gid); if (!g || g.st !== 'play' || !sel || sel.x == null || busy) return;
    const s = stateOf(g), M = me(), O = other(M);
    if (s.over || s.turn !== M || `${g.id}|${s.n}` !== sel.k) return;
    const m = { p: sel.p, o: sel.o, x: sel.x, y: sel.y }, why = checkMove(s.P, M, m);
    if (why) { const b = $('[data-board]', root); if (b) shake(b); haptic([14, 40, 14]); return toast(REASON[why] || REASON.bad); }
    const id = cid(g, s.n, M), prev = fresh(id)?.c || '', c = prev ? `${prev}.${tokOf(m)}` : tokOf(m);
    const s2 = stateOf(g, { [id]: c }), fin = s2.parts[s.n - 1].over, nx = s2.over ? '' : s2.turn;
    store.upsert('games', { id, kind: 'blocus-coups', g: g.id, n: s.n, w: M, c, nx, ...(fin ? { fin: 1 } : {}) }, { notify: nx === O });
    sel = null; drag = null;
    haptic([8, 40, 8]);
    if (s2.over) finishIfOver(g.id);
    rerender();
  }
  /**
   * Clôture du match, écrite une seule fois et toujours par la même personne : celle qui a posé la dernière pièce
   * (aussitôt ; sinon au rendu, en réparation, si l'appli s'est fermée entre les deux).
   */
  function finishIfOver(id) {
    const g = fresh(id); if (!g || g.st !== 'play') return;
    const s = stateOf(g);
    if (!s.over || s.lastMover !== me()) return;
    store.upsert('games', { id: g.id, st: 'done', sc: s.points, win: s.winner || '', ps: s.parts.map(P => P.score), endAt: Date.now() }, { notify: true });
  }
  function ackPartie(n) {
    const a = lsGet('ack', {});
    lsMap('ack', gid, Math.max(a[gid] || 0, n), 40);
    sel = null; haptic(6); rerender();
  }
  function cancelGame() {
    const g = fresh(gid); if (!g || g.st !== 'invite' || g.by !== me()) return;
    if (!twice('cancel', 'Touche encore pour annuler la partie')) return;
    store.remove('games', g.id);
    toast('Partie annulée');
    api.back();
  }

  function onClick(e) {
    const t = e.target, hit = s => t.closest(s);
    let x;
    if ((x = hit('[data-piece]'))) return choose(+x.dataset.piece);
    if (hit('[data-rot]')) return turnSel(rotO);
    if (hit('[data-flip]')) return turnSel(flipO);
    if (hit('[data-place]')) return place();
    if ((x = hit('[data-ack]'))) return ackPartie(+x.dataset.ack);
    if (hit('[data-again]')) { haptic(6); return newGame(); }
    if (hit('[data-cancel]')) return cancelGame();
    if (hit('[data-back]')) { haptic(5); return api.back(); }
  }

  /* ---------------------------------------------------------------- rendu */
  function bind(el) {
    unbind();
    root = el; lastKey = ''; lastType = '';
    el.addEventListener('click', onClick);
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
  }
  function unbind() {
    if (!root) return;
    root.removeEventListener('click', onClick);
    root.removeEventListener('pointerdown', onDown);
    root.removeEventListener('pointermove', onMove);
    root.removeEventListener('pointerup', onUp);
    root.removeEventListener('pointercancel', onUp);
  }

  function render(el, game) {
    if (el !== root) bind(el);
    if (gid !== game.id) { gid = game.id; lastKey = ''; sel = null; }
    const g = fresh(game.id) || game, v = view(g);
    ctx = v.ctx || null;
    if (v.key !== lastKey) {
      const tray = $('.bl-tray', el), sl = tray ? tray.scrollLeft : 0;
      anim++; busy = false; drag = null;
      const type = v.key.split('|')[0];
      el.innerHTML = `<div class="bl me-${me()} ${type !== lastType ? 'in' : ''} ${reducedMotion() ? 'rm' : ''}" data-v="${type}">${v.html}</div>`;
      lastKey = v.key; lastType = type;
      const t2 = $('.bl-tray', el);
      if (t2) t2.scrollLeft = sl;
      v.mount?.();
    }
    // Réparation : tout est fini mais le match n'est pas clos (appli fermée juste après le dernier coup) → le dernier à avoir joué le clôt.
    if (g.st === 'play') later(() => finishIfOver(g.id), 0);
  }

  function cleanup() {
    anim++; busy = false;
    unbind();
    for (const t of timers) clearTimeout(t);
    timers.clear();
    root = null; gid = null; lastKey = ''; lastType = ''; ctx = null; sel = null; drag = null;
  }

  /* ---------------------------------------------------------------- invitation */
  function newGame() {
    const to = other(me());
    let n = 2;
    openSheet(`<div class="sheet-head"><h3>Blocus</h3><button class="icon-btn sm" data-close aria-label="Fermer">${ic('close')}</button></div>
      <p class="bl-lead">${av(to, 'mid')}<span>Chacun ses 21 pièces : pose-les coin contre coin et coupe la route à <b>${esc(nameOf(to))}</b>. ${esc(nameOf(to))} commence la 1re partie, puis vous alternez.</span></p>
      <div class="field-label">Nombre de parties</div>
      <div class="bl-nb">${ROUNDS.map(k => `<button type="button" data-n="${k}" class="${k === n ? 'on' : ''}"><b>${k}</b><small>chacun commence<br>${k / 2} fois</small></button>`).join('')}</div>
      <ul class="bl-rules">
        <li><i>★</i><span>Ta première pièce couvre ta case de départ</span></li>
        <li><i>↘️</i><span>Ensuite, chaque pièce touche les tiennes <b>par un coin</b>, jamais par un côté</span></li>
        <li><i>🙅</i><span>Plus de place ? Tu passes, l’autre continue</span></li>
        <li><i>🏆</i><span><b>−1</b> par case restante, <b>+15</b> si tout est posé, <b>+5</b> si le carré seul finit. Chaque partie gagnée : <b>1 point</b></span></li>
      </ul>
      <div class="sheet-actions"><button class="btn primary bl-invite" data-go>🧩 Inviter ${esc(nameOf(to))}</button></div>`, {
      onMount(sheet, close) {
        sheet.addEventListener('click', e => {
          const b = e.target.closest('[data-n]');
          if (b) { n = +b.dataset.n; $$('[data-n]', sheet).forEach(x => x.classList.toggle('on', x === b)); haptic(5); return; }
          if (!e.target.closest('[data-go]')) return;
          const id = uid();
          store.upsert('games', { id, kind: 'blocus', by: me(), to, st: 'invite', rounds: n }, { notify: true });
          haptic([8, 40, 8]); close();
          api.open(id);
          toast(`Invitation envoyée à ${nameOf(to)} 🧩`);
        });
      },
    });
  }

  return { newGame, render, summary, cleanup };
}
