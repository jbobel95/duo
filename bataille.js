// bataille.js — « Bataille navale » : grille 8×8, flotte de 4 bateaux (4, 3, 3, 2), en 2 ou 4 parties.
// Chacun place sa flotte en même temps ; puis on tire chacun son tour (touché = on rejoue, raté = la main passe).
//
// Données (collection `games`). Règle : un enregistrement n'a jamais deux auteurs.
//   partie { id, kind: 'bataille', by, to, st: 'invite' | 'play' | 'done' | 'no', rounds: 2 | 4, sc: { a, b }, win: 'a' | 'b' | '' (égalité), endAt }
//            `by` la crée, `to` la rejoint ou refuse (jeux.js). La clôture 'done' n'est écrite que par celui qui coule le dernier
//            bateau de la dernière partie (au moment du tir, ou au rendu s'il manque : c'est toujours la même personne).
//   flotte { id: `${partie}|${n}|${w}`, kind: 'bataille-flotte', g, n, w, f (bateaux brouillés), ready: 1, at } — écrite une seule fois, par `w`.
//   tirs   { id: `${partie}|${n}|${w}|t`, kind: 'bataille-tirs', g, n, w, s } — écrits seulement par le tireur `w` ;
//            `s` = cases visées à la suite, un caractère par case (0..63 → alphabet B64).
// Le tour, les touchés, les bateaux coulés et le gagnant de chaque partie se déduisent des deux flottes et des deux listes de tirs :
// le premier tireur commence (l'invité aux parties impaires, l'inviteur aux paires), touché = encore lui, raté = l'autre.

export const BATAILLE = { id: 'bataille', name: 'Bataille navale', d: 'Coule la flotte de l’autre', c1: '#0ea5e9', c2: '#1d4ed8' };

const N = 8, ROUNDS = [2, 4];
export const SHIPS = [
  { s: 4, n: 'cuirassé', l: 'Le cuirassé' },
  { s: 3, n: 'croiseur', l: 'Le croiseur' },
  { s: 3, n: 'sous-marin', l: 'Le sous-marin' },
  { s: 2, n: 'torpilleur', l: 'Le torpilleur' },
];
const B64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';
const COLS = 'ABCDEFGH';
export const cellName = c => COLS[c % N] + (Math.floor(c / N) + 1);

// Brouillage (pas un chiffrement) : la flotte de l'autre n'apparaît pas en clair dans le fichier.
const enc = s => btoa(unescape(encodeURIComponent(s))).split('').reverse().join('');
const dec = s => { try { return decodeURIComponent(escape(atob(String(s || '').split('').reverse().join('')))); } catch { return ''; } };

/* ================================================================ flotte */
export const cellsOf = sh => Array.from({ length: SHIPS[sh.i].s }, (_, k) => (sh.y + (sh.v ? k : 0)) * N + sh.x + (sh.v ? 0 : k));
const fits = sh => { const s = SHIPS[sh.i].s; return sh.x >= 0 && sh.y >= 0 && (sh.v ? sh.x < N && sh.y + s <= N : sh.x + s <= N && sh.y < N); };
const near = (a, b) => cellsOf(a).some(p => cellsOf(b).some(q => Math.abs(p % N - q % N) <= 1 && Math.abs(((p / N) | 0) - ((q / N) | 0)) <= 1));
/** Le bateau `sh` tient-il ici (dans la grille, sans toucher les autres, même en diagonale) ? */
export const okAt = (fleet, sh) => fits(sh) && fleet.every(o => o.i === sh.i || !near(o, sh));
export const validFleet = f => Array.isArray(f) && f.length === SHIPS.length && SHIPS.every((_, i) => f.filter(sh => sh.i === i).length === 1) && f.every(sh => okAt(f, sh));
export function randomFleet(rnd = Math.random) {
  for (;;) {
    const f = [];
    for (let i = 0; i < SHIPS.length; i++) {
      const s = SHIPS[i].s;
      for (let k = 0; k < 150; k++) {
        const v = rnd() < .5 ? 1 : 0, sh = { i, v, x: Math.floor(rnd() * (v ? N : N - s + 1)), y: Math.floor(rnd() * (v ? N - s + 1 : N)) };
        if (okAt(f, sh)) { f.push(sh); break; }
      }
    }
    if (f.length === SHIPS.length) return f;
  }
}
export const encodeFleet = f => enc('F' + B64[Math.floor(Math.random() * 64)] + [...f].sort((p, q) => p.i - q.i).map(sh => `${sh.x}${sh.y}${sh.v}`).join(''));
export function decodeFleet(s) {
  const t = dec(s);
  if (!/^F.\d{12}$/.test(t)) return null;
  const f = SHIPS.map((_, i) => ({ i, x: +t[2 + i * 3], y: +t[3 + i * 3], v: +t[4 + i * 3] ? 1 : 0 }));
  return validFleet(f) ? f : null;
}
const zoneOf = sh => {
  const own = new Set(cellsOf(sh)), z = [];
  for (const c of own) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = c % N + dx, y = ((c / N) | 0) + dy, k = y * N + x;
    if (x >= 0 && y >= 0 && x < N && y < N && !own.has(k) && !z.includes(k)) z.push(k);
  }
  return z;
};

/**
 * Rejoue une partie à partir des deux flottes et des deux listes de tirs.
 * Rend { turn, winner, st: { a, b } (par tireur : marks Map case→'hit'|'miss', hits, sunk, zone), log }.
 */
export function simulate(fleets, shots, first) {
  const occ = {};
  for (const w of ['a', 'b']) { occ[w] = new Array(N * N).fill(-1); for (const sh of fleets[w]) for (const c of cellsOf(sh)) occ[w][c] = sh.i; }
  const mk = () => ({ marks: new Map(), hits: SHIPS.map(() => 0), sunk: [], zone: new Set(), n: 0, hit: 0 });
  const st = { a: mk(), b: mk() }, pos = { a: 0, b: 0 }, log = [];
  let cur = first, winner = null;
  while (!winner) {
    const L = shots[cur] || '';
    if (pos[cur] >= L.length) break;
    const c = B64.indexOf(L[pos[cur]++]), S = st[cur], tgt = cur === 'a' ? 'b' : 'a';
    if (c < 0 || S.marks.has(c)) { cur = tgt; continue; }   // donnée abîmée : la main passe
    const i = occ[tgt][c], ev = { w: cur, c, hit: i >= 0, sunk: -1 };
    S.marks.set(c, i >= 0 ? 'hit' : 'miss'); S.n++;
    log.push(ev);
    if (i < 0) { cur = tgt; continue; }
    S.hit++;
    if (++S.hits[i] === SHIPS[i].s) {
      ev.sunk = i; S.sunk.push(i);
      for (const z of zoneOf(fleets[tgt].find(sh => sh.i === i))) S.zone.add(z);
      if (S.sunk.length === SHIPS.length) winner = cur;
    }
  }
  for (const w of ['a', 'b']) for (const c of st[w].marks.keys()) st[w].zone.delete(c);
  return { turn: winner ? null : cur, winner, st, log };
}

/* ================================================================ dessins (SVG) */
function shipSVG(i, v) {
  const s = SHIPS[i].s, L = s * 100, sub = i === 2;
  const hull = sub
    ? `M18 50 C18 30 40 24 70 24 L${L - 60} 24 C${L - 20} 24 ${L - 8} 38 ${L - 8} 50 C${L - 8} 62 ${L - 20} 76 ${L - 60} 76 L70 76 C40 76 18 70 18 50Z`
    : `M12 32 C26 24 60 22 ${L * .5} 22 L${L - 44} 23 C${L - 20} 27 ${L - 7} 41 ${L - 5} 50 C${L - 7} 59 ${L - 20} 73 ${L - 44} 77 L${L * .5} 78 C60 78 26 76 12 68 C7 60 7 40 12 32Z`;
  const turret = (x, dir) => `<rect x="${dir > 0 ? x : x - 26}" y="46.5" width="26" height="7" rx="3" class="bn-gun"/><circle cx="${x}" cy="50" r="12" class="bn-tur"/><circle cx="${x}" cy="50" r="4.5" class="bn-dot"/>`;
  let top = '';
  if (i === 0) top = `${turret(62, -1)}${turret(L - 92, 1)}<rect x="${L / 2 - 58}" y="34" width="96" height="32" rx="8" class="bn-tow"/><rect x="${L / 2 - 30}" y="40" width="30" height="20" rx="5" class="bn-win"/><ellipse cx="${L / 2 + 22}" cy="50" rx="11" ry="9" class="bn-fun"/><circle cx="${L / 2 - 42}" cy="50" r="4" class="bn-dot"/>`;
  if (i === 1) top = `${turret(L - 78, 1)}<rect x="70" y="36" width="78" height="28" rx="7" class="bn-tow"/><rect x="84" y="42" width="24" height="16" rx="4" class="bn-win"/><ellipse cx="164" cy="50" rx="10" ry="8" class="bn-fun"/><rect x="34" y="45" width="26" height="10" rx="4" class="bn-gun"/>`;
  if (i === 2) top = `<rect x="${L / 2 - 34}" y="38" width="58" height="24" rx="12" class="bn-tow"/><circle cx="${L / 2 + 10}" cy="50" r="5" class="bn-dot"/><path d="M40 50H${L / 2 - 46}M${L / 2 + 36}H${L - 40}" class="bn-seam"/>`;
  if (i === 3) top = `<rect x="58" y="37" width="52" height="26" rx="7" class="bn-tow"/><rect x="68" y="43" width="18" height="14" rx="4" class="bn-win"/>${turret(L - 52, 1)}<rect x="24" y="44" width="22" height="12" rx="4" class="bn-gun"/>`;
  return `<svg viewBox="0 0 ${v ? 100 : L} ${v ? L : 100}" preserveAspectRatio="none" aria-hidden="true"><g${v ? ' transform="translate(100 0) rotate(90)"' : ''}>
    <path d="${hull}" class="bn-hull ${sub ? 'sub' : ''}"/>
    ${sub ? '' : `<path d="M24 40 L${L - 50} 38 Q${L - 26} 44 ${L - 24} 50 Q${L - 26} 56 ${L - 50} 62 L24 60 Q18 50 24 40Z" class="bn-deck"/>`}
    ${top}<path d="${hull}" class="bn-burn"/></g></svg>`;
}
const BOMB = `<svg viewBox="0 0 40 64" aria-hidden="true"><path d="M12 3h16l-3 12H15z" class="bn-fin"/><path d="M20 2v14" class="bn-fin2"/>
  <ellipse cx="20" cy="38" rx="12.5" ry="21" class="bn-bod"/><path d="M8.6 27h22.8" class="bn-band"/><ellipse cx="15.5" cy="34" rx="3.2" ry="9" class="bn-shine"/></svg>`;
const FLAME = `<svg viewBox="0 0 40 48" aria-hidden="true"><path d="M20 2C24 12 34 18 34 31a14 14 0 0 1-28 0c0-7 4-11 7-15 1 5 3 7 5 8 0-8 0-15 2-22z" class="bn-f1"/><path d="M20 20c3 6 8 9 8 15a8 8 0 0 1-16 0c0-4 3-6 4-9 1 3 2 4 3 4 0-4 0-7 1-10z" class="bn-f2"/></svg>`;

/* ================================================================ le jeu */
export function createBataille(api) {
  const { $, $$, esc, me, other, nameOf, openSheet, toast, haptic, shake, confetti, reducedMotion, store, uid } = api;
  const ic = api.ic || (() => ''), av = api.av || (() => '');
  const K = Math.max(.05, +api.animScale || 1);          // vitesse des animations (la page de test les accélère)
  const FALL = 680, IMPACT = 760, SINK = 950, PAUSE = 650;

  let root = null, gid = null, lastKey = '', lastType = '', busy = false;
  let place = null;                    // placement en cours { fid, f }
  const mineShown = {};                // liste de tirs → nombre de mes tirs affichés (pendant l'animation de mon tir)
  const asked = {}, timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
  const wait = ms => new Promise(r => later(r, ms));

  const LS = k => `duo:bn:${me()}:${k}`;
  const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(LS(k))) ?? d; } catch { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(LS(k), JSON.stringify(v)); } catch { /* plein ou privé */ } };

  /* ---------------------------------------------------------------- état */
  const fresh = id => { const r = store.get('games', id); return r && !r.deleted ? r : null; };
  const roundsOf = g => (ROUNDS.includes(+g.rounds) ? +g.rounds : 2);
  const fidOf = (g, n, w) => `${g.id}|${n}|${w}`;
  const tidOf = (g, n, w) => `${g.id}|${n}|${w}|t`;
  const firstOf = (g, n) => (n % 2 ? g.to : g.by);
  // Tirs de l'autre déjà vus (rejoués) sur ce téléphone ; on ne rejoue jamais plus que les 6 derniers.
  const seenOf = (tid, len) => Math.min(len, Math.max(lsGet('seen', {})[tid] ?? 0, len - 6));
  const setSeen = (tid, n) => { const m = lsGet('seen', {}); m[tid] = n; const k = Object.keys(m); if (k.length > 60) delete m[k[0]]; lsSet('seen', m); };
  const ackOf = g => lsGet('ack', {})[g.id] || 0;

  /** Une partie ; `disp` = telle qu'affichée ici (tirs de l'autre pas encore rejoués retirés). */
  function roundOf(g, n, disp = false) {
    const M = me(), O = other(M);
    const fl = { a: fresh(fidOf(g, n, 'a')), b: fresh(fidOf(g, n, 'b')) };
    const r = { n, first: firstOf(g, n), ready: { a: !!fl.a?.ready, b: !!fl.b?.ready } };
    r.fleets = { a: r.ready.a ? decodeFleet(fl.a.f) : null, b: r.ready.b ? decodeFleet(fl.b.f) : null };
    r.both = !!(r.fleets.a && r.fleets.b);
    r.shots = { a: fresh(tidOf(g, n, 'a'))?.s || '', b: fresh(tidOf(g, n, 'b'))?.s || '' };
    if (disp) {
      r.shots[O] = r.shots[O].slice(0, seenOf(tidOf(g, n, O), r.shots[O].length));
      const k = mineShown[tidOf(g, n, M)];
      if (k != null) r.shots[M] = r.shots[M].slice(0, k);
    }
    if (r.both) { r.sim = simulate(r.fleets, r.shots, r.first); r.winner = r.sim.winner; }
    return r;
  }
  function stateOf(g) {
    const R = roundsOf(g), rs = [], score = { a: 0, b: 0 };
    let cur = 0;
    for (let n = 1; n <= R; n++) {
      const r = n === 1 || rs[n - 2].winner ? roundOf(g, n) : { n, ready: {}, shots: {} };
      if (r.winner) score[r.winner]++; else if (!cur) cur = n;
      rs.push(r);
    }
    const over = g.st === 'done' || !cur;
    return { R, rs, cur, score, over, n: cur || R, winner: over ? (score.a > score.b ? 'a' : score.b > score.a ? 'b' : null) : null };
  }

  /* ---------------------------------------------------------------- résumé pour l'accueil des jeux */
  function summary(game) {
    const g = fresh(game.id) || game, s = stateOf(g), M = me(), O = other(M);
    const out = { line: '', mine: false, done: false, winner: null, score: s.score, round: { n: s.n, of: s.R } };
    if (g.st === 'no') return { ...out, line: `${nameOf(g.to)} ne peut pas jouer` };
    if (s.over) {
      const w = s.winner, a = s.score[M], b = s.score[O];
      return { ...out, done: true, winner: w, line: w === M ? `Tu as gagné ${a}–${b} 🏆` : w ? `${nameOf(w)} a gagné ${b}–${a}` : `Égalité ${a}–${b}` };
    }
    if (g.st === 'invite' && g.to === M) return { ...out, line: `${nameOf(g.by)} t'invite à la bataille navale`, mine: true };
    const r = s.rs[s.cur - 1];
    if (!r.ready[M]) return { ...out, line: 'Place ta flotte ⚓', mine: true };
    if (!r.ready[O]) return { ...out, line: g.st === 'invite' ? `En attente de ${nameOf(O)}…` : `${nameOf(O)} place sa flotte…` };
    return r.sim.turn === M ? { ...out, line: 'À toi de tirer 🎯', mine: true } : { ...out, line: `${nameOf(O)} vise…` };
  }

  /* ---------------------------------------------------------------- morceaux d'écran */
  const DEFS = `<svg class="bn-defs" aria-hidden="true"><defs>
    <linearGradient id="bn-g-hull" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a9ab0"/><stop offset=".55" stop-color="#5b6b82"/><stop offset="1" stop-color="#3b475a"/></linearGradient>
    <linearGradient id="bn-g-sub" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#55657d"/><stop offset="1" stop-color="#232c3b"/></linearGradient>
    <radialGradient id="bn-g-burn" cx=".5" cy=".5" r=".6"><stop offset="0" stop-color="#1a0f08" stop-opacity=".85"/><stop offset=".6" stop-color="#3a1d0b" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></radialGradient>
  </defs></svg>`;
  function topHTML(g, s, d, sc) {
    const M = me(), O = other(M);
    const dots = Array.from({ length: s.R }, (_, i) => {
      const r = s.rs[i], w = i + 1 < d || (i + 1 === d && sc.cur) ? r.winner : null;
      return `<i class="${w ? `w-${w}` : i + 1 === d ? 'cur' : ''}"></i>`;
    }).join('');
    return `<div class="bn-top">
      <div class="bn-sc p-${M}"><small>${esc(nameOf(M))}</small><b>${sc[M]}</b></div>
      <div class="bn-round"><small>${d > s.R ? 'Terminé' : `Partie ${d}/${s.R}`}</small><span class="bn-dots">${dots}</span></div>
      <div class="bn-sc r p-${O}"><small>${esc(nameOf(O))}</small><b>${sc[O]}</b></div>
    </div>`;
  }
  /** Score tel qu'affiché : parties déjà vues + celle à l'écran si elle est finie. */
  function scoreAt(s, d, r) {
    const sc = { a: 0, b: 0, cur: !!r?.winner };
    for (let n = 1; n < d && n <= s.R; n++) if (s.rs[n - 1].winner) sc[s.rs[n - 1].winner]++;
    if (r?.winner) sc[r.winner]++;
    return sc;
  }
  function inviteHTML(g, waiting) {
    if (g.st !== 'invite') return '';
    return `<div class="bn-inv"><span class="bn-wdots"><i></i><i></i><i></i></span>
      <span class="bn-inv-t"><b>Invitation envoyée à ${esc(nameOf(g.to))}</b><small>${waiting ? 'Ta flotte est prête, elle l’attend ⚓' : 'Place déjà ta flotte : tout l’attendra'}</small></span>
      <button type="button" class="bn-x" data-cancel>Annuler</button></div>`;
  }
  const wave = () => `--wd:${(-(Date.now() % 9000) / 1000).toFixed(2)}s`;
  const shipHTML = (sh, cls = '') => `<div class="bn-ship ${cls}" data-i="${sh.i}" data-v="${sh.v}" style="--x:${sh.x};--y:${sh.y};--s:${SHIPS[sh.i].s}">${shipSVG(sh.i, sh.v)}</div>`;
  /**
   * Une grille. `marks` : Map case → 'hit' | 'miss' ; `zone` : cases vides déduites ; `ships` : [{ sh, cls }] ;
   * `tap` : cases touchables (grille où l'on vise) ; `last` : dernière case visée.
   */
  function boardHTML({ id, size = 'big', marks = new Map(), zone = new Set(), ships = [], tap = null, last = -1 }) {
    const labels = size === 'big';
    const cells = Array.from({ length: N * N }, (_, c) => {
      const m = marks.get(c) || (zone.has(c) ? 'zone' : '');
      return `<i class="bn-m ${m} ${c === last ? 'last' : ''}">${m === 'hit' ? FLAME : ''}</i>`;
    }).join('');
    return `<div class="bn-board ${size}" data-board="${id}">
      ${labels ? `<div class="bn-cols">${[...COLS].map(l => `<i>${l}</i>`).join('')}</div><div class="bn-rows">${Array.from({ length: N }, (_, k) => `<i>${k + 1}</i>`).join('')}</div>` : ''}
      <div class="bn-grid">
        <div class="bn-water" style="${wave()}"><i></i></div>
        <div class="bn-ships">${ships.map(x => shipHTML(x.sh, x.cls)).join('')}</div>
        <div class="bn-marks">${cells}</div>
        ${tap ? `<div class="bn-taps">${Array.from({ length: N * N }, (_, c) => tap(c)
          ? `<button type="button" class="bn-t" data-fire="${c}" aria-label="Tirer en ${cellName(c)}"></button>`
          : `<i class="bn-t off"></i>`).join('')}</div>` : ''}
        <div class="bn-fxl"></div>
      </div></div>`;
  }
  /** Petits bateaux : ce qu'il reste de la flotte. */
  const fleetLeft = (sunk, label) => `<div class="bn-left"><small>${label}</small><span>${SHIPS.map((sh, i) =>
    `<i class="${sunk.includes(i) ? 'gone' : ''}" style="--s:${sh.s}" title="${esc(sh.l)}"></i>`).join('')}</span></div>`;
  /** Texte du dernier évènement visible. */
  function lastLine(r) {
    const M = me(), O = other(M), ev = r.sim.log.at(-1);
    if (!ev) return r.first === M ? 'Tu ouvres le feu !' : `${esc(nameOf(O))} ouvre le feu`;
    const where = cellName(ev.c), who = ev.w === M;
    if (ev.sunk >= 0) return who ? `${where} : coulé ! ${esc(SHIPS[ev.sunk].l)} 💥 Tu rejoues` : `${esc(nameOf(O))} a coulé ton ${SHIPS[ev.sunk].n} en ${where} 💥`;
    if (ev.hit) return who ? `${where} : touché ! Tu rejoues 🔥` : `${esc(nameOf(O))} t’a touché en ${where} 🔥`;
    return who ? `${where} : à l’eau 💦` : `${esc(nameOf(O))} a tiré en ${where} : à l’eau 💦`;
  }

  /* ---------------------------------------------------------------- écrans */
  function view(g) {
    const M = me(), O = other(M);
    if (g.st === 'no') return msgView('no', '🙈', `${nameOf(g.to)} ne peut pas jouer maintenant`, 'Réessaie un peu plus tard.');
    if (g.st === 'invite' && g.to === M) return msgView('inv', '🚢', `${nameOf(g.by)} t'invite à la bataille navale`, `${roundsOf(g)} parties, grille 8×8.`);
    const s = stateOf(g), d = ackOf(g) + 1;
    if (d > s.R || (s.over && !s.rs[d - 1].winner)) return finalView(g, s);
    const r = roundOf(g, d, true), sc = scoreAt(s, d, r);
    if (!r.ready[M]) return placeView(g, s, d, sc);
    if (!r.both) return waitFleetView(g, s, d, sc, r);
    if (r.winner) return endView(g, s, d, sc, r);
    return r.sim.turn === M ? fireView(g, s, d, sc, r) : aimView(g, s, d, sc, r, O);
  }

  function msgView(k, e, title, sub) {
    return {
      key: `msg|${k}|${title}`,
      html: `<div class="bn-wait"><span class="bn-big">${e}</span><b>${esc(title)}</b><small>${esc(sub)}</small></div>
        <button type="button" class="btn ghost block" data-back>Retour aux jeux</button>`,
    };
  }

  function placeDraft(fid) {
    if (place?.fid !== fid) {
      const d = lsGet('draft', null);
      place = { fid, f: d?.fid === fid && validFleet(d.f) ? d.f : randomFleet() };
      lsSet('draft', place);
    }
    return place.f;
  }
  function placeView(g, s, d, sc) {
    const M = me(), O = other(M), fid = fidOf(g, d, M), f = placeDraft(fid), fo = fresh(fidOf(g, d, O));
    const note = g.st === 'invite' ? `${esc(nameOf(O))} n’a pas encore rejoint` : fo?.ready ? `<b>${esc(nameOf(O))} est déjà prêt·e</b> ✓` : `${esc(nameOf(O))} place sa flotte en même temps`;
    return {
      key: `place|${fid}|${g.st}|${fo?.ready ? 1 : 0}`,
      html: `${DEFS}${topHTML(g, s, d, sc)}${inviteHTML(g, false)}
        <div class="bn-hero"><h2>Place ta flotte ⚓</h2><p>Glisse un bateau pour le déplacer, touche-le pour le tourner. Ils ne doivent pas se toucher.</p></div>
        ${boardHTML({ id: 'place', ships: f.map(sh => ({ sh })) })}
        <div class="bn-roster">${SHIPS.map(sh => `<span><i style="--s:${sh.s}"></i>${esc(sh.n)}</span>`).join('')}</div>
        <div class="bn-row"><button type="button" class="bn-btn" data-random>🎲 Au hasard</button><button type="button" class="bn-go" data-ready>Prêt ⚓</button></div>
        <p class="bn-other">${av(O, '')}<span>${note}</span></p>`,
      mount() { bindPlace($('[data-board="place"] .bn-grid', root)); },
    };
  }

  function waitFleetView(g, s, d, sc, r) {
    const M = me(), O = other(M), who = esc(nameOf(O));
    return {
      key: `waitf|${g.id}|${d}|${g.st}`,
      html: `${DEFS}${topHTML(g, s, d, sc)}${inviteHTML(g, true)}
        ${g.st === 'invite' ? '' : `<div class="bn-status wait"><span class="bn-st-e">🔭</span><span class="bn-st-t"><b>En attente de la flotte de ${who}…</b><small>La partie commence dès que ${who} est prêt·e</small></span><span class="bn-wdots"><i></i><i></i><i></i></span></div>`}
        <div class="bn-h">Ma flotte</div>
        ${boardHTML({ id: 'mine', ships: r.fleets[M].map(sh => ({ sh })) })}
        <p class="bn-note">${r.first === M ? '🎯 Tu tireras le premier coup' : `🎯 ${who} tirera le premier coup`}</p>`,
    };
  }

  function fireView(g, s, d, sc, r) {
    const M = me(), O = other(M), S = r.sim.st[M], T = r.sim.st[O];
    const last = r.sim.log.filter(e => e.w === M).at(-1);
    const ev = r.sim.log.at(-1);
    return {
      key: `fire|${g.id}|${d}|${r.shots.a.length}|${r.shots.b.length}`,
      html: `${DEFS}${topHTML(g, s, d, sc)}
        <div class="bn-status go ${ev?.w === M && ev.hit ? 'hot' : ''}"><span class="bn-st-e">🎯</span><span class="bn-st-t"><b>À toi de tirer</b><small>${lastLine(r)}</small></span></div>
        <div class="bn-h">Chez ${esc(nameOf(O))}</div>
        ${boardHTML({
          id: 'target', marks: S.marks, zone: S.zone, last: last?.c ?? -1,
          ships: S.sunk.map(i => ({ sh: r.fleets[O].find(x => x.i === i), cls: 'sunk' })),
          tap: c => !S.marks.has(c) && !S.zone.has(c),
        })}
        ${fleetLeft(S.sunk, `Flotte de ${esc(nameOf(O))}`)}
        <div class="bn-mini">
          ${boardHTML({ id: 'mine', size: 'small', marks: T.marks, ships: r.fleets[M].map(sh => ({ sh, cls: T.sunk.includes(sh.i) ? 'sunk' : '' })) })}
          <div class="bn-side"><b>Ma flotte</b><small>${SHIPS.length - T.sunk.length} bateau${SHIPS.length - T.sunk.length > 1 ? 'x' : ''} à flot · ${T.hit} touché${T.hit > 1 ? 's' : ''}</small>${fleetLeft(T.sunk, '')}</div>
        </div>`,
    };
  }

  function aimView(g, s, d, sc, r, O) {
    const M = me(), S = r.sim.st[M], T = r.sim.st[O], who = esc(nameOf(O));
    const last = r.sim.log.filter(e => e.w === O).at(-1);
    return {
      key: `aim|${g.id}|${d}|${r.shots.a.length}|${r.shots.b.length}`,
      html: `${DEFS}${topHTML(g, s, d, sc)}
        <div class="bn-status wait"><span class="bn-st-e bn-scope">🔭</span><span class="bn-st-t"><b>${who} vise…</b><small>${lastLine(r)}</small></span><span class="bn-wdots"><i></i><i></i><i></i></span></div>
        <div class="bn-h">Ma flotte</div>
        ${boardHTML({ id: 'mine', marks: T.marks, last: last?.c ?? -1, ships: r.fleets[M].map(sh => ({ sh, cls: T.sunk.includes(sh.i) ? 'sunk' : '' })) })}
        ${fleetLeft(T.sunk, 'Mes bateaux')}
        <div class="bn-mini">
          ${boardHTML({ id: 'target', size: 'small', marks: S.marks, zone: S.zone, ships: S.sunk.map(i => ({ sh: r.fleets[O].find(x => x.i === i), cls: 'sunk' })) })}
          <div class="bn-side"><b>Chez ${who}</b><small>${S.n} tir${S.n > 1 ? 's' : ''} · ${S.hit} touché${S.hit > 1 ? 's' : ''}</small>${fleetLeft(S.sunk, '')}</div>
        </div>`,
    };
  }

  function endView(g, s, d, sc, r) {
    const M = me(), O = other(M), win = r.winner === M, S = r.sim.st[M], T = r.sim.st[O], last = d === s.R;
    const pct = st => (st.n ? Math.round(st.hit / st.n * 100) : 0);
    const next = last ? 'Voir le résultat final 🏆' : `Partie suivante ⚓ · ${d + 1}/${s.R}`;
    return {
      key: `end|${g.id}|${d}`,
      html: `${DEFS}${topHTML(g, s, d, sc)}
        <div class="bn-res ${win ? 'win' : 'lose'}">
          <span class="bn-res-e">${win ? '🏆' : '💥'}</span>
          <b>${win ? 'Tu remportes la partie !' : `${esc(nameOf(O))} a coulé ta flotte`}</b>
          <small>${win ? `Toute la flotte de ${esc(nameOf(O))} est au fond · +1 point` : `+1 point pour ${esc(nameOf(O))}`}</small>
        </div>
        <div class="bn-duo">
          <figure>${boardHTML({ id: 'target', size: 'mid', marks: S.marks, zone: S.zone, ships: r.fleets[O].map(sh => ({ sh, cls: S.sunk.includes(sh.i) ? 'sunk' : 'ghost' })) })}
            <figcaption><b>Chez ${esc(nameOf(O))}</b><small>${S.n} tirs · ${pct(S)} % au but</small></figcaption></figure>
          <figure>${boardHTML({ id: 'mine', size: 'mid', marks: T.marks, zone: T.zone, ships: r.fleets[M].map(sh => ({ sh, cls: T.sunk.includes(sh.i) ? 'sunk' : '' })) })}
            <figcaption><b>Ma flotte</b><small>${T.n} tirs de ${esc(nameOf(O))} · ${pct(T)} %</small></figcaption></figure>
        </div>
        <button type="button" class="bn-go" data-ack="${d}">${next}</button>`,
      mount() { if (win && !reducedMotion()) haptic([10, 40, 10, 40, 24]); },
    };
  }

  function finalView(g, s) {
    const M = me(), O = other(M), win = s.winner, sc = s.score;
    const rows = s.rs.filter(r => r.winner).map(r => {
      const st = r.sim.st[r.winner];
      return `<li><span>Partie ${r.n}</span><b class="bn-hw p-${r.winner}">${r.winner === M ? 'Toi' : esc(nameOf(r.winner))}</b><small>${st.n} tirs · ${Math.round(st.hit / st.n * 100)} % au but</small></li>`;
    }).join('');
    return {
      key: `final|${g.id}`,
      html: `${DEFS}<div class="bn-final ${win === M ? 'win' : win ? 'lose' : 'tie'}">
          <div class="bn-trophy">${win === M ? '🏆' : win ? '⚓' : '🤝'}</div>
          <h2>${win === M ? 'Tu as gagné !' : win ? `${esc(nameOf(win))} a gagné !` : 'Égalité parfaite !'}</h2>
          <p>${win ? `${sc[win]} partie${sc[win] > 1 ? 's' : ''} à ${sc[other(win)]}${win === M ? ' · amiral·e de la flotte 🎖️' : ' · la revanche t’attend 😏'}` : `${sc.a} partout : faits l’un pour l’autre 💜`}</p>
          <div class="bn-podium">${[M, O].map(w => `<div class="bn-pod ${w === win ? 'top' : ''}">${w === win ? '<i>👑</i>' : ''}${av(w, 'big')}<b>${sc[w]}</b><small>${esc(nameOf(w))}</small></div>`).join('<span class="bn-vs">VS</span>')}</div>
        </div>
        <div class="bn-h">Les parties</div>
        <ul class="bn-hist">${rows}</ul>
        <button type="button" class="bn-go" data-again>🔁 Revanche</button>
        <button type="button" class="btn ghost block" data-back>Retour aux jeux</button>`,
      mount() {
        const cel = lsGet('cel', []);
        if (!cel.includes(g.id)) {
          lsSet('cel', [...cel, g.id].slice(-30));
          if (win === M) { confetti(); haptic([10, 50, 10, 50, 30]); }
        }
      },
    };
  }

  /* ---------------------------------------------------------------- placement à la main */
  function setShipEl(el, sh) {
    el.style.setProperty('--x', sh.x); el.style.setProperty('--y', sh.y);
    if (+el.dataset.v !== sh.v) { el.dataset.v = sh.v; el.innerHTML = shipSVG(sh.i, sh.v); }
  }
  function commitShip(sh) {
    place.f = place.f.map(x => (x.i === sh.i ? { ...sh } : x));
    lsSet('draft', place);
  }
  function bindPlace(grid) {
    if (!grid) return;
    let drag = null;
    grid.addEventListener('pointerdown', e => {
      const el = e.target.closest('.bn-ship');
      if (!el || drag || (e.pointerType === 'mouse' && e.button !== 0) || !place) return;
      e.preventDefault();
      const r = grid.getBoundingClientRect(), cell = r.width / N, sh = place.f.find(x => x.i === +el.dataset.i);
      drag = { el, sh: { ...sh }, cand: null, pid: e.pointerId, x0: e.clientX, y0: e.clientY, r, cell,
        ox: (e.clientX - r.left) / cell - sh.x, oy: (e.clientY - r.top) / cell - sh.y, moved: false };
      try { grid.setPointerCapture(e.pointerId); } catch { /* évènement simulé */ }
      el.classList.add('lift');
    });
    grid.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.pid) return;
      e.preventDefault();
      if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 7) return;
      if (!drag.moved) { drag.moved = true; haptic(4); }
      const s = SHIPS[drag.sh.i].s, v = drag.sh.v;
      const x = Math.max(0, Math.min(v ? N - 1 : N - s, Math.round((e.clientX - drag.r.left) / drag.cell - drag.ox)));
      const y = Math.max(0, Math.min(v ? N - s : N - 1, Math.round((e.clientY - drag.r.top) / drag.cell - drag.oy)));
      if (drag.cand && drag.cand.x === x && drag.cand.y === y) return;
      drag.cand = { ...drag.sh, x, y };
      setShipEl(drag.el, drag.cand);
      drag.el.classList.toggle('bad', !okAt(place.f, drag.cand));
    });
    const end = e => {
      if (!drag || e.pointerId !== drag.pid) return;
      const D = drag; drag = null;
      D.el.classList.remove('lift', 'bad');
      if (!D.moved) return rotateShip(D.sh, D.el);
      if (D.cand && okAt(place.f, D.cand)) { commitShip(D.cand); haptic(6); return; }
      setShipEl(D.el, D.sh); shake(D.el); haptic([10, 30, 10]);
      toast('Les bateaux ne doivent pas se toucher');
    };
    grid.addEventListener('pointerup', end);
    grid.addEventListener('pointercancel', end);
    grid.addEventListener('contextmenu', e => e.preventDefault());
  }
  function rotateShip(sh, el) {
    const s = SHIPS[sh.i].s, v = sh.v ? 0 : 1;
    // On tourne autour de la case de départ ; s'il n'y a pas la place, on essaie de glisser un peu.
    const tries = [];
    for (let k = 0; k < s; k++) tries.push([0, -k], [-k, 0], [0, k], [k, 0]);
    for (const [dx, dy] of tries) {
      const c = { ...sh, v, x: Math.max(0, Math.min(v ? N - 1 : N - s, sh.x + dx)), y: Math.max(0, Math.min(v ? N - s : N - 1, sh.y + dy)) };
      if (okAt(place.f, c)) { commitShip(c); setShipEl(el, c); el.classList.remove('spin'); void el.offsetWidth; el.classList.add('spin'); haptic(6); return; }
    }
    shake(el); haptic([10, 30, 10]);
    toast('Pas la place de le tourner ici');
  }

  /* ---------------------------------------------------------------- bombes */
  const SPLASH = `<i class="bn-col"></i><i class="bn-rip"></i><i class="bn-rip r2"></i><i class="bn-rip r3"></i>${Array.from({ length: 8 }, (_, k) => `<i class="bn-drop" style="--a:${k * 45 + 12}deg;--d:${k % 2 ? 1.25 : .9}"></i>`).join('')}`;
  const BOOM = `<i class="bn-flash"></i><i class="bn-burst"></i><i class="bn-ring"></i>${Array.from({ length: 10 }, (_, k) => `<i class="bn-spark" style="--a:${k * 36 + 8}deg;--d:${k % 3 ? 1 : 1.4}"></i>`).join('')}${[0, 1, 2].map(k => `<i class="bn-smoke" style="--j:${k}"></i>`).join('')}<i class="bn-fire">${FLAME}</i>`;
  /** Une bombe tombe sur la case `ev.c` de la grille `board`, puis éclaboussure ou explosion (et naufrage si coulé). */
  async function bomb(board, ev, ship, mine) {
    const layer = $('.bn-fxl', board);
    if (!layer) return;
    const rm = reducedMotion(), fx = document.createElement('div');
    fx.className = 'bn-fx';
    fx.style.cssText = `--cx:${ev.c % N};--cy:${(ev.c / N) | 0}`;
    layer.appendChild(fx);
    if (!rm) {
      fx.classList.add('fall');
      fx.innerHTML = `<i class="bn-shadow"></i><i class="bn-bomb"><i class="bn-whis"></i>${BOMB}</i>`;
      haptic(4);
      await wait(FALL * K);
    }
    fx.className = `bn-fx ${ev.hit ? 'hit' : 'miss'}${rm ? ' rm' : ''}`;
    fx.innerHTML = ev.hit ? BOOM : SPLASH;
    if (ev.hit) { if (!rm) shake(board); haptic(ev.sunk >= 0 ? [20, 40, 30, 40, 40] : [14, 30, 22]); } else haptic(6);
    await wait((rm ? 260 : IMPACT) * K);
    if (ev.sunk >= 0 && ship) {
      const ships = $('.bn-ships', board);
      let el = $(`.bn-ship[data-i="${ship.i}"]`, ships);
      if (!el) { ships.insertAdjacentHTML('beforeend', shipHTML(ship, '')); el = ships.lastElementChild; }
      el.classList.add('sunk', 'sinking');
      toast(mine ? `Coulé ! ${SHIPS[ship.i].l} 💥` : `${nameOf(ev.w)} a coulé ton ${SHIPS[ship.i].n} 💥`);
      await wait((rm ? 300 : SINK) * K);
    }
    fx.remove();
  }

  /* ---------------------------------------------------------------- actions */
  const rerender = () => { if (!root || !gid) return; const g = fresh(gid); if (g) render(root, g); };
  const twice = (k, msg) => {
    if (Date.now() - (asked[k] || 0) < 3000) { asked[k] = 0; return true; }
    asked[k] = Date.now(); toast(msg); haptic(6); return false;
  };

  function shuffle() {
    if (!place) return;
    place.f = randomFleet(); lsSet('draft', place);
    for (const el of $$('[data-board="place"] .bn-ship', root)) setShipEl(el, place.f.find(x => x.i === +el.dataset.i));
    haptic([6, 30, 6]);
  }
  function setReady() {
    const g = fresh(gid); if (!g || !place) return;
    const M = me(), O = other(M), d = ackOf(g) + 1, fid = fidOf(g, d, M);
    if (place.fid !== fid || fresh(fid)?.ready || !validFleet(place.f)) return;
    const second = !!fresh(fidOf(g, d, O))?.ready;
    store.upsert('games', { id: fid, kind: 'bataille-flotte', g: g.id, n: d, w: M, f: encodeFleet(place.f), ready: 1, at: Date.now() },
      { notify: second && g.st === 'play' });
    lsSet('draft', null); place = null;
    haptic([8, 40, 8]);
    toast(second ? 'Les deux flottes sont prêtes : à l’abordage ! ⚓' : 'Flotte prête ⚓');
    rerender();
  }
  /** Clôture du match : seulement par celui qui a coulé le dernier bateau de la dernière partie. */
  function finishIfOver(id) {
    const g = fresh(id); if (!g || g.st !== 'play') return;
    const s = stateOf(g);
    if (s.cur || s.rs[s.R - 1].winner !== me()) return;
    store.upsert('games', { id: g.id, st: 'done', sc: { a: s.score.a, b: s.score.b }, win: s.winner || '', endAt: Date.now() }, { notify: true });
  }
  async function fire(c) {
    if (busy) return;
    const g = fresh(gid); if (!g) return;
    const M = me(), O = other(M), d = ackOf(g) + 1;
    const r = roundOf(g, d, true), full = roundOf(g, d);
    if (!r.both || r.winner || r.sim.turn !== M || full.sim.turn !== M) return;
    if (r.sim.st[M].marks.has(c) || r.sim.st[M].zone.has(c)) { haptic(6); return; }
    const tid = tidOf(g, d, M), s = full.shots[M] + B64[c];
    const after = simulate(full.fleets, { ...full.shots, [M]: s }, full.first), ev = after.log.at(-1);
    mineShown[tid] = full.shots[M].length;
    busy = true;
    // miss : la main passe à l'autre ; sank : sa flotte est coulée (il doit replacer la sienne). Lus par notify.mjs.
    store.upsert('games', { id: tid, kind: 'bataille-tirs', g: g.id, n: d, w: M, s, miss: ev.hit ? 0 : 1, sank: after.winner ? 1 : 0 }, { notify: !ev.hit || !!after.winner });
    if (after.winner) finishIfOver(g.id);
    try { await bomb($('[data-board="target"]', root), ev, ev.sunk >= 0 ? full.fleets[O].find(x => x.i === ev.sunk) : null, true); }
    finally { delete mineShown[tid]; busy = false; }
    rerender();
  }
  /** Les tirs de l'autre pas encore vus retombent un par un sur ma flotte. */
  function pump() {
    if (busy || !root || !gid) return;
    const g = fresh(gid); if (!g) return;
    const M = me(), O = other(M), d = ackOf(g) + 1;
    if (d > roundsOf(g)) return;
    const r = roundOf(g, d, true), tid = tidOf(g, d, O), all = fresh(tid)?.s || '';
    if (!r.both || r.winner || r.sim.turn !== O || r.shots[O].length >= all.length) return;
    busy = true;
    later(async () => {
      const gg = fresh(gid), k = r.shots[O].length;
      const ok = gg && root && gid === g.id && (fresh(tid)?.s || '').length > k;
      if (ok) {
        const full = roundOf(gg, d), sim = simulate(full.fleets, { ...full.shots, [O]: full.shots[O].slice(0, k + 1) }, full.first);
        const ev = sim.log.at(-1);
        try { if (ev?.w === O) await bomb($('[data-board="mine"]', root), ev, ev.sunk >= 0 ? full.fleets[M].find(x => x.i === ev.sunk) : null, false); }
        finally { setSeen(tid, k + 1); }
      }
      busy = false;
      rerender();
    }, PAUSE * K);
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
    for (let n = 1; n <= roundsOf(g); n++) for (const w of ['a', 'b']) for (const id of [fidOf(g, n, w), tidOf(g, n, w)]) if (fresh(id)) store.remove('games', id);
    store.remove('games', g.id);
    if (lsGet('draft', null)?.fid?.startsWith(g.id + '|')) lsSet('draft', null);
    place = null;
    toast('Partie annulée');
    api.back();
  }

  function onClick(e) {
    const hit = s => e.target.closest(s);
    let x;
    if ((x = hit('[data-fire]'))) return fire(+x.dataset.fire);
    if (hit('[data-random]')) return shuffle();
    if (hit('[data-ready]')) return setReady();
    if ((x = hit('[data-ack]'))) return ackRound(+x.dataset.ack);
    if (hit('[data-again]')) { haptic(6); return newGame(); }
    if (hit('[data-cancel]')) return cancelGame();
    if (hit('[data-back]')) { haptic(5); return api.back(); }
  }

  /* ---------------------------------------------------------------- rendu */
  function render(el, game) {
    if (el !== root) {
      root?.removeEventListener('click', onClick);
      root = el; lastKey = ''; lastType = '';
      el.addEventListener('click', onClick);
    }
    if (gid !== game.id) {
      for (const t of timers) clearTimeout(t);
      timers.clear();
      gid = game.id; lastKey = ''; place = null; busy = false;
    }
    const g = fresh(game.id) || game;
    // Pendant une bombe, on ne reconstruit pas l'écran : il sera redessiné à la fin de l'animation.
    if (busy && lastKey) return;
    const v = view(g);
    if (v.key !== lastKey) {
      const type = v.key.split('|')[0];
      el.innerHTML = `<div class="bn ${type !== lastType ? 'in' : ''} ${reducedMotion() ? 'rm' : ''}" data-v="${type}" style="--k:${K}">${v.html}</div>`;
      lastKey = v.key; lastType = type;
      v.mount?.();
    }
    later(pump, 0);
    if (g.st === 'play') later(() => finishIfOver(g.id), 0);   // réparation (même personne que le tireur final)
  }

  function cleanup() {
    root?.removeEventListener('click', onClick);
    for (const t of timers) clearTimeout(t);
    timers.clear();
    for (const k of Object.keys(mineShown)) delete mineShown[k];
    root = null; gid = null; lastKey = ''; lastType = ''; busy = false; place = null;
  }

  /* ---------------------------------------------------------------- invitation */
  function newGame() {
    const to = other(me());
    let n = 2;
    openSheet(`<div class="sheet-head"><h3>Bataille navale</h3><button class="icon-btn sm" data-close aria-label="Fermer">${ic('close')}</button></div>
      <p class="bn-lead">${av(to, 'mid')}<span>Chacun place sa flotte, puis vous tirez <b>chacun votre tour</b>. Coule toute la flotte de <b>${esc(nameOf(to))}</b> pour gagner la partie.</span></p>
      <div class="field-label">Nombre de parties</div>
      <div class="bn-nb">${ROUNDS.map(k => `<button type="button" data-n="${k}" class="${k === n ? 'on' : ''}"><b>${k}</b><small>parties</small></button>`).join('')}</div>
      <ul class="bn-rules">
        <li><i>⚓</i><span>Grille 8×8, <b>4 bateaux</b> (4, 3, 3 et 2 cases) qui ne se touchent pas</span></li>
        <li><i>🔥</i><span><b>Touché, tu rejoues</b> ; à l’eau, la main passe</span></li>
        <li><i>🏆</i><span>1 point par flotte coulée, ${esc(nameOf(to))} tire en premier</span></li>
      </ul>
      <div class="sheet-actions"><button class="btn primary bn-invite" data-go>🚢 Inviter ${esc(nameOf(to))}</button></div>`, {
      onMount(sheet, close) {
        sheet.addEventListener('click', e => {
          const b = e.target.closest('[data-n]');
          if (b) { n = +b.dataset.n; $$('[data-n]', sheet).forEach(x => x.classList.toggle('on', x === b)); haptic(5); return; }
          if (!e.target.closest('[data-go]')) return;
          const id = uid();
          store.upsert('games', { id, kind: 'bataille', by: me(), to, st: 'invite', rounds: n }, { notify: true });
          haptic([8, 40, 8]); close();
          api.open(id);
          toast(`Invitation envoyée à ${nameOf(to)} 🚢`);
        });
      },
    });
  }

  return { newGame, render, summary, cleanup };
}
