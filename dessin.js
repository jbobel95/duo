// dessin.js — « Devine mon dessin » : chacun à son tour choisit un thème, dessine le mot que Duo lui donne, l'autre devine.
//
// Données (collection `games`). Règle : un enregistrement n'a jamais deux auteurs en même temps.
//   partie { id, kind: 'dessin', by (invite et dessine en premier), to, st: 'invite' | 'play' | 'done' | 'no', rounds: 2 | 4 | 6,
//            sc: { a, b }, win: 'a' | 'b' | '' (égalité), endAt }
//            `by` la crée (invite) ; `to` la rejoint ou refuse (jeux.js) ; le devineur de la dernière manche la termine (done).
//   manche { id: `${partie}|${n}` (n = 1…rounds), kind: 'dessin-manche', g (partie), n, dr (dessine), gu (devine),
//            th (thème), w (mot brouillé), rr (1 = mot déjà changé), st: 'draw' | 'guess' | 'ok' | 'ko',
//            d (dessin encodé), sentAt, v (vu par le devineur), t (essais), near (petite faute pardonnée), gaveUp, endAt }
//            `dr` est seul à l'écrire tant qu'elle est en 'draw' (thème, mot, envoi → 'guess') ;
//            ensuite seul `gu` l'écrit (vu, essais, fin 'ok' | 'ko').
// Les manches impaires sont dessinées par `by`, les paires par `to`. Le score se recalcule à partir des manches.

export const DESSIN = { id: 'dessin', name: 'Devine mon dessin', d: 'Dessine, l’autre devine', c1: '#5f9e1c', c2: '#d9b310' };

const ROUNDS = [2, 4, 6];
const TRIES = 3;
const LIMIT = 15000;                 // taille maximale d'un dessin encodé (caractères ASCII = octets)
const PAPER = '#fffdf7';             // la feuille reste claire, même en mode sombre (la gomme peint cette couleur)
const COLORS = ['#1d1b26', '#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#8b5cf6', '#92400e'];
const COLOR_NAMES = ['Noir', 'Rouge', 'Orange', 'Jaune', 'Vert', 'Bleu', 'Violet', 'Marron'];
const ERASER = 8;                    // « couleur » de la gomme
const WIDTHS = [7, 16, 34];          // épaisseurs, en millièmes de la largeur de la feuille
const ERASER_K = 2.4;

export const THEMES = [
  { id: 'objets', e: '🧸', l: 'Objets', c1: '#f59e0b', c2: '#ef4444', w: ['PARAPLUIE', 'LUNETTES', 'CLE', 'CHAISE', 'LAMPE', 'CISEAUX', 'TELEPHONE', 'CHAUSSURE', 'BOUGIE', 'TASSE', 'HORLOGE', 'VALISE', 'GUITARE', 'ARROSOIR', 'BALLON', 'CADEAU', 'VELO', 'FOURCHETTE', 'ECHELLE', 'BROSSE A DENTS', 'MARTEAU', 'TELEVISION'] },
  { id: 'animaux', e: '🐾', l: 'Animaux', c1: '#16a34a', c2: '#0ea5e9', w: ['CHAT', 'CHIEN', 'GIRAFE', 'ESCARGOT', 'SERPENT', 'POISSON', 'ELEPHANT', 'LAPIN', 'PAPILLON', 'ARAIGNEE', 'TORTUE', 'PINGOUIN', 'BALEINE', 'HIBOU', 'COCHON', 'CRABE', 'MOUTON', 'MEDUSE', 'SOURIS', 'KANGOUROU', 'REQUIN', 'ABEILLE'] },
  { id: 'bouffe', e: '🍕', l: 'Bouffe', c1: '#f97316', c2: '#ec4899', w: ['PIZZA', 'BANANE', 'GLACE', 'HAMBURGER', 'FRITES', 'CROISSANT', 'GATEAU', 'CAROTTE', 'POMME', 'OEUF', 'FROMAGE', 'SUSHI', 'POPCORN', 'BAGUETTE', 'CERISE', 'DONUT', 'ANANAS', 'SPAGHETTIS', 'CHAMPIGNON', 'HOT DOG', 'PASTEQUE', 'CREPE'] },
  { id: 'metiers', e: '👷', l: 'Métiers', c1: '#6366f1', c2: '#06b6d4', w: ['POMPIER', 'MEDECIN', 'CUISINIER', 'POLICIER', 'PILOTE', 'PEINTRE', 'PLONGEUR', 'ASTRONAUTE', 'MAGICIEN', 'PECHEUR', 'FACTEUR', 'COIFFEUR', 'JARDINIER', 'PIRATE', 'CLOWN', 'DENTISTE', 'CHANTEUR', 'BOULANGER', 'INFIRMIERE', 'AGRICULTEUR'] },
  { id: 'lieux', e: '🏰', l: 'Lieux', c1: '#0ea5e9', c2: '#8b5cf6', w: ['PLAGE', 'MONTAGNE', 'CHATEAU', 'PHARE', 'ILE DESERTE', 'PISCINE', 'HOPITAL', 'CINEMA', 'TOUR EIFFEL', 'ATOMIUM', 'PYRAMIDE', 'CAMPING', 'CIRQUE', 'ECOLE', 'GARE', 'IGLOO', 'SUPERMARCHE', 'AEROPORT', 'ZOO'] },
  { id: 'films', e: '🎬', l: 'Films & persos', c1: '#e11d48', c2: '#7c3aed', w: ['SHREK', 'NEMO', 'PIKACHU', 'MICKEY', 'BATMAN', 'SPIDERMAN', 'HARRY POTTER', 'OLAF', 'LE ROI LION', 'TITANIC', 'MARIO', 'DARK VADOR', 'TINTIN', 'SCHTROUMPF', 'DRACULA', "BOB L'EPONGE", 'MINION', 'CENDRILLON', 'PINOCCHIO', 'SUPERMAN', 'STITCH'] },
  { id: 'nature', e: '🌈', l: 'Nature', c1: '#10b981', c2: '#84cc16', w: ['SOLEIL', 'ARC EN CIEL', 'NUAGE', 'ECLAIR', 'FLOCON', 'VOLCAN', 'CACTUS', 'ARBRE', 'FLEUR', 'LUNE', 'ETOILE', 'CASCADE', 'TORNADE', 'PALMIER', 'SAPIN', 'FEUILLE', 'BONHOMME DE NEIGE', 'VAGUE', 'PLUIE', 'TOURNESOL'] },
  { id: 'nous', e: '💜', l: 'Nous', c1: '#7c5cff', c2: '#ff5c8a', w: ['CALIN', 'BISOU', 'PROUT', 'SIESTE', 'PLAID', 'NETFLIX', 'PETIT DEJ AU LIT', 'BAGUE', 'BAIN MOUSSANT', 'CANAPE', 'BOUQUET DE FLEURS', 'SELFIE', 'PYJAMA', 'COUETTE', 'CHOCOLAT CHAUD', "LETTRE D'AMOUR", 'PIQUE-NIQUE', 'DOUDOU', 'RESTO', 'VOYAGE', 'COEUR', 'MARIAGE'] },
];
const themeOf = id => THEMES.find(t => t.id === id) || { id, e: '🎨', l: 'Thème', w: [] };

/* ================================================================ mots */
// Le mot n'est pas écrit en clair dans le fichier partagé (même brouillage que le Pendu).
const enc = s => btoa(unescape(encodeURIComponent(s))).split('').reverse().join('');
const dec = s => { try { return decodeURIComponent(escape(atob(String(s || '').split('').reverse().join('')))); } catch { return ''; } };
const base = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
  .replace(/Œ/g, 'OE').replace(/Æ/g, 'AE').replace(/[’`´]/g, "'");
/** Une proposition telle qu'on l'affiche : majuscules sans accents. */
export const shown = s => base(s).replace(/[^A-Z0-9 '-]/g, '').replace(/\s+/g, ' ').trim();
/** Clé de comparaison tolérante : sans accents ni espaces/tirets/apostrophes, sans article au début, « s » ou « x » final pardonné. */
export function keyOf(s) {
  let t = base(s).replace(/[^A-Z0-9']+/g, ' ').trim();
  t = t.replace(/^(?:(?:LE|LA|LES|UN|UNE|DES|DU)\s+|L'\s*)/, '');
  t = t.replace(/[^A-Z0-9]/g, '');
  if (t.length > 3 && /[SX]$/.test(t)) t = t.slice(0, -1);
  return t;
}
function lev(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 2;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
/** 'ok' (trouvé), 'near' (une lettre de travers sur un mot d'au moins 6 lettres : on le compte) ou '' (raté). */
export function judge(guess, word) {
  const a = keyOf(guess), b = keyOf(word);
  if (!a || !b) return '';
  if (a === b) return 'ok';
  return b.length >= 6 && lev(a, b) <= 1 ? 'near' : '';
}
const lettersIn = w => w.replace(/[^A-Z0-9]/g, '').length;
const ord = n => (n === 1 ? '1er' : `${n}e`);

/* ================================================================ dessin : codage compact */
// Coordonnées sur 0…999 (la feuille est carrée). Format : '1' + traits séparés par '.'.
// Un trait = 1 caractère (couleur × 3 + épaisseur) + premier point (2 + 2 caractères)
//            + écarts suivants en entiers variables (5 bits par caractère, zigzag pour le signe).
const B64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';
const B64I = Object.fromEntries([...B64].map((c, i) => [c, i]));
const clampQ = v => Math.max(0, Math.min(999, Math.round(v)));
function varint(d) {
  let z = d >= 0 ? d * 2 : -d * 2 - 1, out = '';
  do { const c = z & 31; z = Math.floor(z / 32); out += B64[c | (z ? 32 : 0)]; } while (z);
  return out;
}
export function encodeDrawing(strokes) {
  return '1' + strokes.map(st => {
    const [x0, y0] = st.pts[0];
    let s = B64[st.c * 3 + st.w] + B64[x0 >> 6] + B64[x0 & 63] + B64[y0 >> 6] + B64[y0 & 63];
    for (let i = 1; i < st.pts.length; i++) s += varint(st.pts[i][0] - st.pts[i - 1][0]) + varint(st.pts[i][1] - st.pts[i - 1][1]);
    return s;
  }).join('.');
}
export function decodeDrawing(s) {
  const out = [];
  if (typeof s !== 'string' || s[0] !== '1') return out;
  for (const part of s.slice(1).split('.')) {
    try {
      if (part.length < 5) continue;
      const h = B64I[part[0]], c = Math.floor(h / 3), w = h % 3;
      if (h === undefined || c > ERASER) continue;
      let x = B64I[part[1]] * 64 + B64I[part[2]], y = B64I[part[3]] * 64 + B64I[part[4]], i = 5;
      if (Number.isNaN(x + y)) continue;
      const pts = [[clampQ(x), clampQ(y)]];
      const read = () => {
        let z = 0, mul = 1, v;
        do { v = B64I[part[i++]]; if (v === undefined) throw 0; z += (v & 31) * mul; mul *= 32; } while (v & 32);
        return z & 1 ? -(z + 1) / 2 : z / 2;
      };
      while (i < part.length) { x += read(); y += read(); pts.push([clampQ(x), clampQ(y)]); }
      out.push({ c, w, pts });
    } catch { /* trait abîmé : ignoré */ }
  }
  return out;
}
function segDist([px, py], [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
/** Ramer–Douglas–Peucker (itératif) : retire les points qui ne changent presque rien au trait. */
export function simplify(pts, eps) {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length), stack = [[0, pts.length - 1]];
  keep[0] = keep[pts.length - 1] = 1;
  while (stack.length) {
    const [a, b] = stack.pop();
    let md = 0, mi = -1;
    for (let i = a + 1; i < b; i++) { const d = segDist(pts[i], pts[a], pts[b]); if (d > md) { md = d; mi = i; } }
    if (md > eps) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
/** Encode en restant sous la limite (simplifie davantage si besoin) ; null si c'est vraiment trop. */
export function fitLimit(strokes) {
  let s = encodeDrawing(strokes);
  for (const eps of [3, 5, 8]) {
    if (s.length <= LIMIT) return s;
    for (const st of strokes) st.pts = simplify(st.pts, eps);
    s = encodeDrawing(strokes);
  }
  return s.length <= LIMIT ? s : null;
}

/* ================================================================ dessin : peinture */
const colorOf = c => (c === ERASER ? PAPER : COLORS[c] || COLORS[0]);
const lineOf = (st, k) => WIDTHS[st.w] * (st.c === ERASER ? ERASER_K : 1) * k;
function drawStroke(ctx, st, k, pts = st.pts) {
  if (!pts.length) return;
  ctx.strokeStyle = ctx.fillStyle = colorOf(st.c);
  const lw = lineOf(st, k);
  const [x0, y0] = pts[0];
  if (pts.length === 1 || pts.every(p => p[0] === x0 && p[1] === y0)) {
    ctx.beginPath(); ctx.arc(x0 * k, y0 * k, lw / 2, 0, Math.PI * 2); ctx.fill(); return;
  }
  ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(x0 * k, y0 * k);
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i], [x2, y2] = pts[i + 1];
    ctx.quadraticCurveTo(x * k, y * k, (x + x2) / 2 * k, (y + y2) / 2 * k);
  }
  const [xl, yl] = pts[pts.length - 1];
  ctx.lineTo(xl * k, yl * k);
  ctx.stroke();
}
function paintAll(ctx, strokes, px, upto = strokes.length) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, px, px);
  const k = px / 1000;
  for (let i = 0; i < upto; i++) drawStroke(ctx, strokes[i], k);
}

/* ================================================================ petits dessins de l'interface */
const SVG = {
  undo: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
  eraser: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 20H9.5l-4.9-4.9a2 2 0 0 1 0-2.8l8.5-8.5a2 2 0 0 1 2.8 0l4.3 4.3a2 2 0 0 1 0 2.8L12 19.6"/><path d="M8.3 9.3l6.4 6.4"/></svg>',
  play: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
  easel: `<svg viewBox="0 0 140 100" aria-hidden="true"><rect class="pp" x="8" y="6" width="124" height="88" rx="14"/>
    <path class="doodle" pathLength="1" d="M70 78C34 56 32 26 54 25c8-.4 13 5 16 13 3-8 8-13.4 16-13 22 1 20 31-16 53z"/></svg><i class="ds-pencil">✏️</i>`,
};

/* ================================================================ le jeu */
export function createDessin(api) {
  const { $, $$, esc, ic, av, me, other, nameOf, openSheet, toast, haptic, shake, confetti, reducedMotion, store, uid } = api;

  let root = null, gid = null, lastKey = '', lastType = '', ro = null;
  let hideWord = false, pendingWrong = false;
  const boards = new Map();            // clé → feuille (canvas) gardée d'un rendu à l'autre
  const byEl = new WeakMap();
  const drafts = new Map();            // manche → traits du dessin en cours
  const tool = { color: 0, size: 1, eraser: false };
  const triesSeen = {};                // manche → essais déjà vus (le dessinateur voit arriver les nouveaux)
  const asked = {};                    // confirmations en deux temps (effacer, abandonner, annuler)
  const vSent = new Set();
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };

  // Préférences locales, propres à chaque personne (la page de test fait jouer les deux dans le même navigateur).
  const LS = k => `duo:ds:${me()}:${k}`;
  const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(LS(k))) ?? d; } catch { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(LS(k), JSON.stringify(v)); } catch { /* plein ou privé */ } };

  /* ---------------------------------------------------------------- état */
  const live = r => (r && !r.deleted ? r : null);
  const fresh = id => live(store.get('games', id));
  const midOf = (g, n) => `${g.id}|${n}`;
  const roundsOf = g => (ROUNDS.includes(+g.rounds) ? +g.rounds : 2);
  const drawerOf = (g, n) => (n % 2 ? g.by : g.to);
  const isEnd = m => !!m && (m.st === 'ok' || m.st === 'ko');
  function pointsOf(m) {
    const p = { a: 0, b: 0 };
    if (m?.st === 'ok') { p[m.gu] += Math.max(1, TRIES + 1 - (m.t?.length || 1)); p[m.dr] += 1; }
    return p;
  }
  function stateOf(g) {
    const R = roundsOf(g), ms = [], score = { a: 0, b: 0 };
    let cur = 0;
    for (let n = 1; n <= R; n++) {
      const m = fresh(midOf(g, n));
      ms.push(m);
      if (isEnd(m)) { const p = pointsOf(m); score.a += p.a; score.b += p.b; }
      else if (!cur) cur = n;
    }
    const n = cur || R, dr = drawerOf(g, n);
    const over = g.st === 'done' || !cur;
    return {
      R, ms, cur, n, m: ms[n - 1], dr, gu: other(dr), score, over, lastDone: (cur || R + 1) - 1,
      winner: over ? (score.a > score.b ? 'a' : score.b > score.a ? 'b' : null) : null,
    };
  }

  /* ---------------------------------------------------------------- résumé pour l'accueil des jeux */
  function summary(game) {
    const g = fresh(game.id) || game, s = stateOf(g), M = me();
    const out = { line: '', mine: false, done: false, winner: null, score: s.score, round: { n: s.n, of: s.R } };
    if (g.st === 'no') return { ...out, line: `${nameOf(g.to)} ne peut pas jouer` };
    if (s.over) {
      const w = s.winner, a = s.score[M], b = s.score[other(M)];
      return { ...out, done: true, winner: w, line: w === M ? `Tu as gagné ${a}–${b} 🏆` : w ? `${nameOf(w)} a gagné ${b}–${a}` : `Égalité ${a}–${b}` };
    }
    if (g.st === 'invite') {
      if (g.to === M) return { ...out, line: `${nameOf(g.by)} t'invite à dessiner`, mine: true };
      const sent = s.ms[0]?.st === 'guess';
      return { ...out, line: sent ? `En attente de ${nameOf(g.to)}…` : 'À toi de dessiner', mine: !sent };
    }
    const m = s.m;
    if (!m || m.st === 'draw') return { ...out, line: s.dr === M ? 'À toi de dessiner' : `${nameOf(s.dr)} dessine…`, mine: s.dr === M };
    return { ...out, line: s.gu === M ? 'À toi de deviner' : `${nameOf(s.gu)} devine…`, mine: s.gu === M };
  }

  /* ---------------------------------------------------------------- morceaux d'écran */
  /** Bandeau du score ; `at` = manche dont on montre le résultat (sinon la manche en cours). */
  function topHTML(g, s, at = 0) {
    const M = me(), O = other(M), label = at ? `Manche ${at}/${s.R}` : s.over ? 'Terminé' : `Manche ${s.n}/${s.R}`;
    const dots = Array.from({ length: s.R }, (_, i) => {
      const n = i + 1, cls = n <= s.lastDone ? 'done' : n === s.cur && !at ? 'cur' : '';
      return `<i class="${cls} ${drawerOf(g, n) === M ? 'me' : ''}"></i>`;
    }).join('');
    return `<div class="ds-top">
      <div class="ds-sc p-${M}"><small>${esc(nameOf(M))}</small><b>${s.score[M]}</b></div>
      <div class="ds-round"><small>${label}</small><span class="ds-dots">${dots}</span></div>
      <div class="ds-sc r p-${O}"><small>${esc(nameOf(O))}</small><b>${s.score[O]}</b></div>
    </div>`;
  }
  function inviteHTML(g, sent) {
    if (g.st !== 'invite') return '';
    return `<div class="ds-inv"><span class="ds-wdots"><i></i><i></i><i></i></span>
      <span class="ds-inv-t"><b>Invitation envoyée à ${esc(nameOf(g.to))}</b><small>${sent ? 'Ton dessin l’attend bien au chaud 📨' : 'Commence déjà : ton dessin l’attendra'}</small></span>
      <button type="button" class="ds-x" data-cancel>Annuler</button></div>`;
  }
  function casesHTML(word, { show = false, hint = false, flip = false } = {}) {
    const parts = word.split(' ');
    let k = 0;
    return `<div class="ds-cases" style="--n:${Math.max(...parts.map(p => p.length))}">${parts.map(p => `<span class="ds-cw">${[...p].map(L => {
      if (!/[A-Z0-9]/.test(L)) return `<span class="ds-c sym">${esc(L)}</span>`;
      const i = k++, vis = show || (hint && i === 0);
      return `<span class="ds-c ${vis ? 'on' : ''} ${hint && i === 0 && !show ? 'hint' : ''} ${flip ? 'flip' : ''}" style="--k:${i}">${vis ? L : ''}</span>`;
    }).join('')}</span>`).join('')}</div>`;
  }
  const slot = key => `<div data-slot="${esc(key)}"></div>`;
  const usedWords = (g, s) => s.ms.filter(Boolean).map(m => dec(m.w));
  function pickWord(th, avoid) {
    const hist = lsGet('used', []);
    const pools = [th.w.filter(w => !avoid.includes(w) && !hist.includes(w)), th.w.filter(w => !avoid.includes(w)), th.w];
    const pool = pools.find(p => p.length);
    return pool[Math.floor(Math.random() * pool.length)];
  }
  const remember = w => lsSet('used', [...lsGet('used', []).filter(x => x !== w), w].slice(-60));

  /* ---------------------------------------------------------------- écrans */
  function view(g) {
    const s = stateOf(g), M = me();
    if (g.st === 'no') return msgView('no', '🙈', `${nameOf(g.to)} ne peut pas jouer maintenant`, 'Réessaie un peu plus tard.');
    if (g.st === 'invite' && g.to === M) return msgView('inv', '🎨', `${nameOf(g.by)} t'invite à « Devine mon dessin »`, `${s.R} manches, chacun dessine à son tour.`);
    const ack = lsGet('ack', {})[g.id] || 0;
    if (s.lastDone >= 1 && s.lastDone > ack) return resultView(g, s, s.lastDone);
    if (s.over) return finalView(g, s);
    const m = s.m;
    if (!m || m.st === 'draw') return s.dr === M ? (m ? drawView(g, s, m) : pickView(g, s)) : waitDrawView(g, s, m);
    return s.gu === M ? guessView(g, s, m) : waitGuessView(g, s, m);
  }

  function msgView(k, e, title, sub) {
    return {
      key: `msg|${k}|${title}`,
      html: `<div class="ds-wait"><span class="ds-big">${e}</span><b>${esc(title)}</b><small>${esc(sub)}</small></div>
        <button type="button" class="btn ghost block" data-back>Retour aux jeux</button>`,
    };
  }

  function pickView(g, s) {
    const first = s.n === 1;
    return {
      key: `pick|${g.id}|${s.n}|${g.st}`,
      html: `${topHTML(g, s)}${inviteHTML(g, false)}
        <div class="ds-hero"><span class="ds-hero-e">🎨</span><h2>À toi de dessiner !</h2>
          <p>${first ? 'Choisis un thème : Duo te donne un mot secret à faire deviner.' : `Choisis un thème pour ${esc(nameOf(s.gu))}.`}</p></div>
        <div class="ds-themes">${THEMES.map((t, i) => `<button type="button" class="ds-th" data-pick="${t.id}" style="--t1:${t.c1};--t2:${t.c2};--i:${i}">
          <i>${t.e}</i><b>${esc(t.l)}</b><small>${t.w.length} mots</small></button>`).join('')}</div>`,
    };
  }

  function drawView(g, s, m) {
    const th = themeOf(m.th), word = dec(m.w), key = `pad:${m.id}`;
    return {
      key: `draw|${m.id}|${m.w}|${m.rr ? 1 : 0}|${g.st}`,
      boards: { [key]: { kind: 'pad', mid: m.id } },
      html: `${topHTML(g, s)}${inviteHTML(g, false)}
        <div class="ds-word ${hideWord ? 'hide' : ''}">
          <button type="button" class="ds-word-t" data-peek aria-label="Cacher ou montrer le mot">
            <small>${th.e} ${esc(th.l)} · ton mot secret <span class="ds-eye">${hideWord ? '🙈' : '👁️'}</span></small><b>${esc(word)}</b></button>
          <button type="button" class="ds-reroll" data-reroll ${m.rr ? 'disabled' : ''}><i>🎲</i><small>${m.rr ? 'Changé' : 'Changer'}</small></button>
        </div>
        ${slot(key)}
        <div class="ds-tools">
          <div class="ds-colors">${COLORS.map((c, i) => `<button type="button" class="ds-sw" data-color="${i}" style="--c:${c}" aria-label="${COLOR_NAMES[i]}"></button>`).join('')}</div>
          <div class="ds-row2">
            <div class="ds-sizes">${WIDTHS.map((_, i) => `<button type="button" data-size="${i}" aria-label="${['Fin', 'Moyen', 'Épais'][i]}"><i style="--d:${[5, 10, 17][i]}px"></i></button>`).join('')}</div>
            <button type="button" class="ds-tool" data-eraser aria-label="Gomme">${SVG.eraser}</button>
            <button type="button" class="ds-tool" data-undo aria-label="Annuler le dernier trait">${SVG.undo}</button>
            <button type="button" class="ds-tool" data-clear aria-label="Tout effacer">${ic('trash')}</button>
          </div>
          <div class="ds-ink"><span>Encre</span><i><b></b></i></div>
        </div>
        <button type="button" class="ds-go" data-send>Envoyer à ${esc(nameOf(s.gu))} ${ic('arrow')}</button>`,
      mount() { paintTools(); padUI(); },
    };
  }

  function waitDrawView(g, s, m) {
    const th = m && themeOf(m.th), who = esc(nameOf(s.dr));
    return {
      key: `waitd|${g.id}|${s.n}|${m?.th || ''}|${g.st}`,
      html: `${topHTML(g, s)}
        <div class="ds-wait">
          <div class="ds-easel">${SVG.easel}</div>
          <b>${m ? `${who} dessine…` : `${who} choisit un thème…`}</b>
          <small>${m ? `<span class="ds-chip">${th.e} ${esc(th.l)}</span> Prépare-toi à deviner !` : 'Tu devineras son dessin juste après.'}</small>
        </div>
        ${recapHTML(g, s)}`,
    };
  }
  function recapHTML(g, s) {
    if (!s.lastDone) return '';
    const m = s.ms[s.lastDone - 1], p = pointsOf(m), th = themeOf(m.th);
    return `<div class="ds-recap"><span>${th.e}</span><span class="ds-recap-t"><b>${esc(dec(m.w))}</b>
      <small>Manche ${m.n} · ${m.st === 'ok' ? `trouvé au ${ord(m.t?.length || 1)} essai par ${esc(nameOf(m.gu))}` : `pas trouvé par ${esc(nameOf(m.gu))}`}</small></span>
      ${[m.gu, m.dr].filter(w => p[w]).map(w => `<em class="av-${w}">+${p[w]}</em>`).join('')}</div>`;
  }

  function waitGuessView(g, s, m) {
    const t = m.t || [], key = `view:${m.id}`, O = esc(nameOf(m.gu)), inv = g.st === 'invite';
    const seen = triesSeen[m.id] ?? t.length;
    return {
      key: `waitg|${m.id}|${t.length}|${m.v ? 1 : 0}|${g.st}`,
      boards: { [key]: { kind: 'view', d: m.d } },
      html: `${topHTML(g, s)}${inviteHTML(g, true)}
        ${inv ? '' : `<div class="ds-wait row"><span class="ds-think">🤔</span><span class="ds-inv-t"><b>${O} devine…</b>
          <small>${m.v ? `${O} regarde ton dessin 👀` : `${O} a reçu une notification`}</small></span><span class="ds-wdots"><i></i><i></i><i></i></span></div>`}
        ${slot(key)}
        <div class="ds-secret"><small>Ton mot</small><b>${esc(dec(m.w))}</b></div>
        <div class="ds-feed">${Array.from({ length: TRIES }, (_, i) => t[i]
          ? `<span class="ds-miss ${i >= seen ? 'new' : ''}">✗ ${esc(t[i])}</span>`
          : `<span class="ds-slot-try">Essai ${i + 1}</span>`).join('')}</div>`,
      mount() { boards.get(key)?.show(); },
      after() {
        if (t.length > (triesSeen[m.id] ?? t.length)) haptic([6, 30, 6]);
        triesSeen[m.id] = t.length;
      },
    };
  }

  function guessView(g, s, m) {
    const t = m.t || [], word = dec(m.w), th = themeOf(m.th), key = `view:${m.id}`, left = TRIES - t.length;
    return {
      key: `guess|${m.id}|${t.length}`,
      boards: { [key]: { kind: 'view', d: m.d } },
      html: `${topHTML(g, s)}
        <div class="ds-ask"><span class="ds-chip th" style="--t1:${th.c1};--t2:${th.c2}">${th.e} ${esc(th.l)}</span><span class="ds-chip">${lettersIn(word)} lettres</span></div>
        ${slot(key)}
        ${casesHTML(word, { hint: t.length >= 2 })}
        ${t.length >= 2 ? '<p class="ds-note">💡 Indice : la première lettre</p>' : ''}
        <div class="ds-feed">${t.map(x => `<span class="ds-miss">✗ ${esc(x)}</span>`).join('')}
          ${Array.from({ length: left }, (_, i) => `<span class="ds-left ${i === 0 ? 'cur' : ''}">✏️</span>`).join('')}</div>
        <form class="ds-form" data-guess autocomplete="off">
          <input class="field ds-in" data-keep="guess" maxlength="40" placeholder="${t.length ? 'Une autre idée ?' : 'Ta réponse…'}" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" enterkeyhint="send" aria-label="Ta réponse">
          <button class="ds-ok" aria-label="Valider">${ic('check')}</button>
        </form>
        <p class="ds-note">Trouvé maintenant : <b>+${TRIES - t.length}</b> pour toi, <b>+1</b> pour ${esc(nameOf(m.dr))}</p>
        <button type="button" class="ds-giveup" data-giveup>Je donne ma langue au chat 🐱</button>`,
      mount() {
        const b = boards.get(key);
        if (b && !b.played && !b.anim) b.play();
        if (pendingWrong) { pendingWrong = false; const c = $('.ds-cases', root); if (c) shake(c); }
      },
      after() {
        if (!m.v && !vSent.has(m.id)) {
          vSent.add(m.id);
          later(() => { const r = fresh(m.id); if (r && r.st === 'guess' && r.gu === me() && !r.v) store.upsert('games', { id: r.id, v: Date.now() }); }, 700);
        }
      },
    };
  }

  function resultView(g, s, n) {
    const m = s.ms[n - 1], ok = m.st === 'ok', iG = m.gu === me(), p = pointsOf(m), t = m.t || [], key = `view:${m.id}`;
    const G = esc(nameOf(m.gu)), word = dec(m.w), last = n === s.R;
    const title = ok ? (iG ? '🎉 Bien vu !' : `🎉 ${G} a trouvé !`)
      : m.gaveUp ? (iG ? '🐱 Langue au chat' : `🐱 ${G} donne sa langue au chat`) : (iG ? '😶 Raté…' : `😶 ${G} n’a pas trouvé`);
    const sub = ok ? `Au ${ord(t.length)} essai${m.near ? ' · petite faute pardonnée 😉' : ''}` : 'Le mot était :';
    const nextDr = !last && drawerOf(g, n + 1);
    const next = last ? 'Voir le résultat final 🏆' : nextDr === me() ? `🎨 À toi de dessiner · manche ${n + 1}/${s.R}` : `Continuer · ${esc(nameOf(nextDr))} dessine`;
    const pts = [m.gu, m.dr].filter(w => p[w]);
    return {
      key: `res|${m.id}|${m.st}`,
      boards: { [key]: { kind: 'view', d: m.d } },
      html: `${topHTML(g, s, n)}
        <div class="ds-res ${ok ? 'win' : 'lose'}">
          <div class="ds-res-h"><b>${title}</b><small>${sub}</small></div>
          ${casesHTML(word, { show: true, flip: true })}
          ${slot(key)}
          ${t.length ? `<div class="ds-feed">${t.map((x, i) => `<span class="${ok && i === t.length - 1 ? 'ds-hit' : 'ds-miss'}">${ok && i === t.length - 1 ? '✓' : '✗'} ${esc(x)}</span>`).join('')}</div>` : ''}
          <div class="ds-pts">${pts.length ? pts.map((w, i) => `<span class="ds-pt av-${w}" style="--k:${i}">+${p[w]} ${esc(nameOf(w))}</span>`).join('') : '<span class="ds-pt none">Aucun point cette fois</span>'}</div>
        </div>
        <button type="button" class="ds-go" data-ack="${n}">${next}</button>`,
      mount() {
        boards.get(key)?.show();
        if (ok && !reducedMotion()) haptic(iG ? [10, 40, 10, 40, 24] : [8, 30, 8]);
      },
    };
  }

  function finalView(g, s) {
    const M = me(), win = s.winner, sc = s.score;
    const boardsSpec = {};
    const figs = s.ms.filter(Boolean).map((m, i) => {
      const key = `thumb:${m.id}`, p = pointsOf(m), th = themeOf(m.th);
      boardsSpec[key] = { kind: 'thumb', d: m.d };
      return `<figure style="--i:${i}">${slot(key)}<figcaption><b>${th.e} ${esc(dec(m.w))}</b>
        <small>✏️ ${esc(nameOf(m.dr))} · ${m.st === 'ok' ? `<span class="ok">trouvé +${p[m.gu]}</span>` : '<span class="ko">pas trouvé</span>'}</small></figcaption></figure>`;
    }).join('');
    return {
      key: `final|${g.id}`,
      boards: boardsSpec,
      html: `<div class="ds-final ${win === M ? 'win' : win ? 'lose' : 'tie'}">
          <div class="ds-trophy">${win === M ? '🏆' : win ? '🥈' : '🤝'}</div>
          <h2>${win === M ? 'Tu as gagné !' : win ? `${esc(nameOf(win))} a gagné !` : 'Égalité parfaite !'}</h2>
          <p>${win ? `${sc[win]} points à ${sc[other(win)]}${win === M ? ' · bravo l’artiste 🎨' : ' · la revanche t’attend 😏'}` : `${sc.a} partout : faits l’un pour l’autre 💜`}</p>
          <div class="ds-podium">${[M, other(M)].map(w => `<div class="ds-pod ${w === win ? 'top' : ''}">${w === win ? '<i>👑</i>' : ''}${av(w, 'big')}<b>${sc[w]}</b><small>${esc(nameOf(w))}</small></div>`).join('<span class="ds-vs">VS</span>')}</div>
        </div>
        <div class="ds-h">Vos chefs-d’œuvre</div>
        <div class="ds-gallery">${figs}</div>
        <button type="button" class="ds-go" data-again>🔁 Revanche</button>
        <button type="button" class="btn ghost block" data-back>Retour aux jeux</button>`,
      mount() {
        for (const k of Object.keys(boardsSpec)) boards.get(k)?.show();
        const cel = lsGet('cel', []);
        if (!cel.includes(g.id)) {
          lsSet('cel', [...cel, g.id].slice(-30));
          if (win === M) { confetti(); haptic([10, 50, 10, 50, 30]); }
        }
      },
    };
  }

  /* ---------------------------------------------------------------- feuilles à dessin */
  function draftOf(mid) {
    if (!drafts.has(mid)) {
      const d = lsGet('draft', null);
      drafts.set(mid, d && d.mid === mid ? decodeDrawing(d.d) : []);
    }
    return drafts.get(mid);
  }
  const saveDraft = (mid, strokes) => lsSet('draft', { mid, d: encodeDrawing(strokes) });

  function makeBoard(key, spec) {
    const el = document.createElement('div');
    el.className = `ds-paper ${spec.kind}`;
    el.innerHTML = '<canvas></canvas>' + (spec.kind === 'view'
      ? `<i class="ds-pen" hidden>✏️</i><button type="button" class="ds-replay" data-replay hidden>${SVG.play}Revoir</button>` : '');
    const cv = el.querySelector('canvas');
    const b = {
      key, kind: spec.kind, mid: spec.mid, el, cv, ctx: cv.getContext('2d'), px: 0, anim: 0, off: null, idx: 0,
      strokes: spec.kind === 'pad' ? draftOf(spec.mid) : decodeDrawing(spec.d),
      played: spec.kind !== 'view',
    };
    b.fit = () => {
      const w = el.clientWidth;
      if (!w) return;
      const px = Math.round(w * Math.min(3, window.devicePixelRatio || 1));
      if (px === b.px) return;
      b.px = cv.width = cv.height = px;
      b.off = null;
      if (!b.anim) paintAll(b.ctx, b.played ? b.strokes : [], px);
    };
    b.show = () => { if (!b.anim) { b.played = true; b.fit(); if (b.px) paintAll(b.ctx, b.strokes, b.px); toggleReplay(b, true); } };
    b.play = () => play(b);
    if (spec.kind === 'pad') bindPad(b);
    byEl.set(el, b);
    boards.set(key, b);
    ro?.observe(el);
    return b;
  }
  const stopAnim = b => { if (b.anim) b.anim(); b.anim = 0; };
  /** Prochaine image : requestAnimationFrame, avec un relais par minuterie si le navigateur le bride. Rend une fonction d'arrêt. */
  function nextFrame(fn) {
    let done = false, r = 0, t = 0;
    const stop = () => { done = true; cancelAnimationFrame(r); clearTimeout(t); };
    const go = () => { if (done) return; stop(); fn(); };
    r = requestAnimationFrame(go); t = setTimeout(go, 50);
    return stop;
  }
  function toggleReplay(b, on) {
    const r = b.el.querySelector('.ds-replay');
    if (r) r.hidden = !on || b.strokes.length === 0;
  }

  /** Le dessin se rejoue trait par trait, avec un crayon qui suit la pointe. */
  function play(b) {
    stopAnim(b);
    const S = b.strokes, pen = b.el.querySelector('.ds-pen');
    b.fit();
    if (reducedMotion() || !S.length || !b.px) { b.show(); return; }
    b.played = false;
    toggleReplay(b, false);
    const lens = S.map(st => { const acc = [0]; for (let i = 1; i < st.pts.length; i++) acc.push(acc[i - 1] + Math.hypot(st.pts[i][0] - st.pts[i - 1][0], st.pts[i][1] - st.pts[i - 1][1])); return acc; });
    const total = lens.reduce((a, acc) => a + acc[acc.length - 1], 0) || 1;
    const T = Math.max(1600, Math.min(6500, total * 1.5)), k = T / total, gap = Math.min(140, 2600 / S.length);
    let at = 350;
    const plan = S.map((_, i) => { const d = Math.max(80, lens[i][lens[i].length - 1] * k); const o = { t: at, d }; at += d + gap; return o; });
    b.idx = 0; b.off = null;
    const t0 = performance.now();
    const frame = () => {
      const now = performance.now();
      if (!b.el.isConnected) { b.anim = 0; return; }
      if (!b.px) b.fit();
      const px = b.px, K = px / 1000;
      if (!b.off || b.off.width !== px) {
        b.off = document.createElement('canvas'); b.off.width = b.off.height = px;
        paintAll(b.off.getContext('2d'), S, px, b.idx);
      }
      const el = now - t0, octx = b.off.getContext('2d');
      while (b.idx < S.length && el >= plan[b.idx].t + plan[b.idx].d) drawStroke(octx, S[b.idx], K), b.idx++;
      b.ctx.setTransform(1, 0, 0, 1, 0, 0);
      b.ctx.drawImage(b.off, 0, 0);
      if (b.idx >= S.length) {
        b.anim = 0; b.played = true; b.off = null;
        if (pen) pen.hidden = true;
        toggleReplay(b, true);
        return;
      }
      const st = S[b.idx], P = plan[b.idx];
      if (el >= P.t) {
        const acc = lens[b.idx], want = Math.min(1, (el - P.t) / P.d) * acc[acc.length - 1];
        let i = 1;
        while (i < acc.length && acc[i] < want) i++;
        const part = st.pts.slice(0, i);
        if (i < st.pts.length) {
          const [ax, ay] = st.pts[i - 1], [bx, by] = st.pts[i], f = (want - acc[i - 1]) / ((acc[i] - acc[i - 1]) || 1);
          part.push([ax + (bx - ax) * f, ay + (by - ay) * f]);
        }
        drawStroke(b.ctx, st, K, part);
        if (pen) {
          const [x, y] = part[part.length - 1], w = b.el.clientWidth / 1000;
          pen.hidden = false;
          pen.style.transform = `translate(${x * w - 2}px, ${y * w - 26}px)`;
        }
      }
      b.anim = nextFrame(frame);
    };
    b.anim = nextFrame(frame);
  }

  function bindPad(b) {
    const cv = b.cv;
    let cur = null, pid = null;
    const q = e => { const r = cv.getBoundingClientRect(); return [clampQ((e.clientX - r.left) / r.width * 1000), clampQ((e.clientY - r.top) / r.height * 1000)]; };
    cv.addEventListener('pointerdown', e => {
      if (pid !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      pid = e.pointerId;
      try { cv.setPointerCapture(pid); } catch { /* évènement simulé */ }
      cur = { c: tool.eraser ? ERASER : tool.color, w: tool.size, pts: [q(e)] };
      drawStroke(b.ctx, cur, b.px / 1000);
    });
    cv.addEventListener('pointermove', e => {
      if (e.pointerId !== pid || !cur) return;
      e.preventDefault();
      const co = e.getCoalescedEvents?.();
      for (const ev of co && co.length ? co : [e]) {
        const p = q(ev), l = cur.pts[cur.pts.length - 1];
        if (Math.hypot(p[0] - l[0], p[1] - l[1]) < 2.5) continue;
        cur.pts.push(p);
        drawStroke(b.ctx, cur, b.px / 1000, [l, p]);
      }
    });
    const end = e => {
      if (e.pointerId !== pid) return;
      pid = null;
      const st = cur; cur = null;
      if (st) endStroke(b, st);
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    cv.addEventListener('contextmenu', e => e.preventDefault());
  }
  function endStroke(b, st) {
    st.pts = simplify(st.pts, 1.6);
    b.strokes.push(st);
    if (fitLimit(b.strokes) === null) {
      b.strokes.pop();
      toast('Ta feuille est pleine 😅 Envoie ton chef-d’œuvre !');
      haptic([10, 40, 10]);
    }
    paintAll(b.ctx, b.strokes, b.px);
    saveDraft(b.mid, b.strokes);
    padUI();
  }
  const padBoard = () => [...boards.values()].find(b => b.kind === 'pad' && b.el.isConnected);
  function padUI() {
    const b = padBoard();
    if (!b || !root) return;
    const used = encodeDrawing(b.strokes).length / LIMIT;
    const ink = $('.ds-ink b', root);
    if (ink) { ink.style.width = `${Math.min(100, Math.max(0, used * 100)).toFixed(1)}%`; ink.parentElement.parentElement.classList.toggle('low', used > .8); }
    const u = $('[data-undo]', root); if (u) u.disabled = !b.strokes.length;
    const c = $('[data-clear]', root); if (c) c.disabled = !b.strokes.length;
    const go = $('[data-send]', root); if (go) go.classList.toggle('ready', b.strokes.some(st => st.c !== ERASER));
  }
  function paintTools() {
    if (!root) return;
    $$('[data-color]', root).forEach(x => x.classList.toggle('on', !tool.eraser && +x.dataset.color === tool.color));
    $$('[data-size]', root).forEach(x => x.classList.toggle('on', +x.dataset.size === tool.size));
    $('[data-eraser]', root)?.classList.toggle('on', tool.eraser);
    $('.ds-tools', root)?.style.setProperty('--cur', tool.eraser ? 'var(--muted)' : tool.color ? COLORS[tool.color] : 'var(--text)');
  }

  /* ---------------------------------------------------------------- actions */
  const rerender = () => { if (!root || !gid) return; const g = fresh(gid); if (g) render(root, g); };
  const twice = (k, msg) => {
    if (Date.now() - (asked[k] || 0) < 3000) { asked[k] = 0; return true; }
    asked[k] = Date.now(); toast(msg); haptic(6); return false;
  };

  function chooseTheme(id) {
    const g = fresh(gid); if (!g) return;
    const s = stateOf(g), th = themeOf(id);
    if (s.over || s.m || s.dr !== me() || !th.w.length) return;
    const word = pickWord(th, usedWords(g, s));
    store.upsert('games', { id: midOf(g, s.n), kind: 'dessin-manche', g: g.id, n: s.n, dr: me(), gu: other(me()), th: id, w: enc(word), rr: 0, st: 'draw' });
    remember(word); haptic(8); rerender();
  }
  function reroll() {
    const g = fresh(gid); if (!g) return;
    const s = stateOf(g), m = s.m;
    if (!m || m.st !== 'draw' || m.dr !== me()) return;
    if (m.rr) return toast('Tu as déjà changé de mot pour cette manche');
    if (draftOf(m.id).length) { const p = $('.ds-paper.pad', root); if (p) shake(p); return toast('Efface ton dessin pour changer de mot'); }
    const word = pickWord(themeOf(m.th), [...usedWords(g, s), dec(m.w)]);
    store.upsert('games', { id: m.id, w: enc(word), rr: 1 });
    remember(word); haptic([6, 30, 6]); rerender();
  }
  function send() {
    const g = fresh(gid); if (!g) return;
    const s = stateOf(g), m = s.m;
    if (!m || m.st !== 'draw' || m.dr !== me()) return;
    const strokes = draftOf(m.id);
    if (!strokes.some(st => st.c !== ERASER)) { const p = $('.ds-paper.pad', root); if (p) shake(p); return toast('Dessine d’abord quelque chose ✏️'); }
    const d = fitLimit(strokes);
    if (d === null) return toast('Ton dessin est trop chargé, retire quelques traits');
    store.upsert('games', { id: m.id, d, st: 'guess', sentAt: Date.now() }, { notify: true });
    drafts.delete(m.id); lsSet('draft', null);
    haptic([8, 40, 8]);
    toast(g.st === 'invite' ? `Dessin prêt ! ${nameOf(s.gu)} le verra en rejoignant 🎨` : `Envoyé à ${nameOf(s.gu)} 🎨`);
    rerender();
  }
  /** Le devineur de la dernière manche termine la partie (lui seul écrit alors la partie). */
  function finishIfOver(id) {
    const g = fresh(id); if (!g || g.st === 'done' || g.st === 'no') return;
    const s = stateOf(g);
    if (s.cur || s.ms[s.R - 1]?.gu !== me()) return;
    store.upsert('games', { id: g.id, st: 'done', sc: s.score, win: s.winner || '', endAt: Date.now() }, { notify: true });
  }
  function submitGuess(raw) {
    const g = fresh(gid); if (!g) return;
    const s = stateOf(g), m = s.m, input = $('[data-keep="guess"]', root);
    if (!m || m.st !== 'guess' || m.gu !== me()) return;
    const k = keyOf(raw), t = m.t || [];
    if (!k) { if (input) { shake(input); input.focus(); } return; }
    if (t.some(x => keyOf(x) === k)) { if (input) shake(input); return toast('Tu as déjà proposé ça 😉'); }
    const verdict = judge(raw, dec(m.w)), nt = [...t, shown(raw).slice(0, 32) || '?'];
    const st = verdict ? 'ok' : nt.length >= TRIES ? 'ko' : 'guess';
    if (input) input.value = '';
    const rec = { id: m.id, t: nt, st };
    if (st !== 'guess') { rec.endAt = Date.now(); if (verdict === 'near') rec.near = 1; }
    store.upsert('games', rec);
    if (st !== 'guess') finishIfOver(g.id);
    if (verdict) haptic([10, 40, 10, 40, 24]); else { haptic([14, 40, 14]); pendingWrong = st === 'guess'; }
    rerender();
  }
  function giveUp() {
    const g = fresh(gid); if (!g) return;
    const s = stateOf(g), m = s.m;
    if (!m || m.st !== 'guess' || m.gu !== me()) return;
    if (!twice('giveup', 'Touche encore pour abandonner cette manche')) return;
    store.upsert('games', { id: m.id, st: 'ko', gaveUp: 1, endAt: Date.now() });
    finishIfOver(g.id);
    haptic([14, 40, 14]); rerender();
  }
  function ackRound(n) {
    const a = lsGet('ack', {});
    a[gid] = Math.max(a[gid] || 0, n);
    const keys = Object.keys(a);
    if (keys.length > 40) for (const k of keys.slice(0, keys.length - 40)) delete a[k];
    lsSet('ack', a); haptic(6); rerender();
  }
  function cancelGame() {
    const g = fresh(gid); if (!g || g.st !== 'invite' || g.by !== me()) return;
    if (!twice('cancel', 'Touche encore pour annuler la partie')) return;
    for (let n = 1; n <= roundsOf(g); n++) if (fresh(midOf(g, n))) store.remove('games', midOf(g, n));
    store.remove('games', g.id);
    const d = lsGet('draft', null); if (d && d.mid.startsWith(g.id + '|')) lsSet('draft', null);
    toast('Partie annulée');
    api.back();
  }

  function onClick(e) {
    const t = e.target, hit = s => t.closest(s);
    let x;
    if ((x = hit('[data-pick]'))) return chooseTheme(x.dataset.pick);
    if ((x = hit('[data-color]'))) { tool.color = +x.dataset.color; tool.eraser = false; haptic(4); return paintTools(); }
    if ((x = hit('[data-size]'))) { tool.size = +x.dataset.size; haptic(4); return paintTools(); }
    if (hit('[data-eraser]')) { tool.eraser = !tool.eraser; haptic(4); return paintTools(); }
    if (hit('[data-undo]')) {
      const b = padBoard(); if (!b || !b.strokes.length) return;
      b.strokes.pop(); paintAll(b.ctx, b.strokes, b.px); saveDraft(b.mid, b.strokes); haptic(5); return padUI();
    }
    if (hit('[data-clear]')) {
      const b = padBoard(); if (!b || !b.strokes.length) return;
      if (!twice('clear', 'Touche encore pour tout effacer')) return;
      b.strokes.length = 0; paintAll(b.ctx, b.strokes, b.px); saveDraft(b.mid, b.strokes); haptic([8, 30, 8]); return padUI();
    }
    if (hit('[data-peek]')) {
      hideWord = !hideWord; haptic(4);
      $('.ds-word', root)?.classList.toggle('hide', hideWord);
      const eye = $('.ds-eye', root); if (eye) eye.textContent = hideWord ? '🙈' : '👁️';
      return;
    }
    if (hit('[data-reroll]')) return reroll();
    if (hit('[data-send]')) return send();
    if ((x = hit('[data-replay]'))) { haptic(5); return byEl.get(x.closest('.ds-paper'))?.play(); }
    if (hit('[data-giveup]')) return giveUp();
    if ((x = hit('[data-ack]'))) return ackRound(+x.dataset.ack);
    if (hit('[data-again]')) { haptic(6); return newGame(); }
    if (hit('[data-cancel]')) return cancelGame();
    if (hit('[data-back]')) { haptic(5); return api.back(); }
  }
  function onSubmit(e) {
    const f = e.target.closest('[data-guess]');
    if (!f) return;
    e.preventDefault();
    submitGuess($('[data-keep="guess"]', f)?.value || '');
  }

  /* ---------------------------------------------------------------- rendu */
  function bind(el) {
    if (root) { root.removeEventListener('click', onClick); root.removeEventListener('submit', onSubmit); }
    root = el; lastKey = ''; lastType = '';
    el.addEventListener('click', onClick);
    el.addEventListener('submit', onSubmit);
    if (!ro && 'ResizeObserver' in window) ro = new ResizeObserver(es => { for (const en of es) byEl.get(en.target)?.fit(); });
  }

  function render(el, game) {
    if (el !== root) bind(el);
    if (gid !== game.id) { gid = game.id; lastKey = ''; }
    const g = fresh(game.id) || game, v = view(g);
    if (v.key !== lastKey) {
      // On garde le texte tapé et le focus d'un rendu à l'autre.
      const kept = $$('[data-keep]', el).map(i => ({ k: i.dataset.keep, v: i.value, f: i === document.activeElement, s: i.selectionStart, e: i.selectionEnd }));
      const type = v.key.split('|')[0];
      el.innerHTML = `<div class="ds ${type !== lastType ? 'in' : ''}" data-v="${type}">${v.html}</div>`;
      lastKey = v.key; lastType = type;
      // Les feuilles (canvas) ne sont jamais reconstruites : on remet la même à sa place.
      const used = new Set();
      for (const sl of $$('[data-slot]', el)) {
        const k = sl.dataset.slot, spec = v.boards?.[k];
        if (!spec) { sl.remove(); continue; }
        const b = boards.get(k) || makeBoard(k, spec);
        sl.replaceWith(b.el);
        used.add(k);
        b.fit();
      }
      for (const [k, b] of boards) if (!used.has(k)) { stopAnim(b); ro?.unobserve(b.el); boards.delete(k); }
      for (const x of kept) {
        const i = $(`[data-keep="${x.k}"]`, el);
        if (!i) continue;
        i.value = x.v;
        if (x.f) { i.focus({ preventScroll: true }); try { i.setSelectionRange(x.s, x.e); } catch { /* type sans sélection */ } }
      }
      v.mount?.();
    }
    v.after?.();
    // Réparation : la dernière manche est finie mais la partie n'a pas été close (appli fermée entre-temps).
    if (g.st === 'play') later(() => finishIfOver(g.id), 0);
  }

  function cleanup() {
    for (const b of boards.values()) stopAnim(b);
    boards.clear();
    ro?.disconnect(); ro = null;
    if (root) { root.removeEventListener('click', onClick); root.removeEventListener('submit', onSubmit); }
    for (const t of timers) clearTimeout(t);
    timers.clear();
    root = null; gid = null; lastKey = ''; lastType = '';
  }

  /* ---------------------------------------------------------------- invitation */
  function newGame() {
    const to = other(me());
    let n = 4;
    openSheet(`<div class="sheet-head"><h3>Devine mon dessin</h3><button class="icon-btn sm" data-close aria-label="Fermer">${ic('close')}</button></div>
      <p class="ds-lead">${av(to, 'mid')}<span>Chacun dessine à son tour, l’autre devine. Tu commences à dessiner, <b>${esc(nameOf(to))}</b> à deviner.</span></p>
      <div class="field-label">Nombre de manches</div>
      <div class="ds-nb">${ROUNDS.map(k => `<button type="button" data-n="${k}" class="${k === n ? 'on' : ''}"><b>${k}</b><small>${k / 2} dessin${k > 2 ? 's' : ''}<br>chacun</small></button>`).join('')}</div>
      <ul class="ds-rules">
        <li><i>🎨</i><span>Choisis un thème, Duo te donne un mot à dessiner</span></li>
        <li><i>✏️</i><span>${TRIES} essais pour deviner : <b>3</b>, <b>2</b> ou <b>1</b> point selon l’essai</span></li>
        <li><i>🤝</i><span><b>+1</b> pour le dessinateur si son dessin est trouvé</span></li>
      </ul>
      <div class="sheet-actions"><button class="btn primary ds-invite" data-go>🎨 Inviter ${esc(nameOf(to))}</button></div>`, {
      onMount(sheet, close) {
        sheet.addEventListener('click', e => {
          const b = e.target.closest('[data-n]');
          if (b) { n = +b.dataset.n; $$('[data-n]', sheet).forEach(x => x.classList.toggle('on', x === b)); haptic(5); return; }
          if (!e.target.closest('[data-go]')) return;
          const id = uid();
          store.upsert('games', { id, kind: 'dessin', by: me(), to, st: 'invite', rounds: n }, { notify: true });
          haptic([8, 40, 8]); close();
          api.open(id);
          toast(`Invitation envoyée à ${nameOf(to)} 🎨`);
        });
      },
    });
  }

  return { newGame, render, summary, cleanup };
}
