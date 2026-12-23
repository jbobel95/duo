// paysville.js — « Pays-ville » (le petit bac) : à chaque manche, l'un de vous deux choisit une lettre et des thèmes (à tour
// de rôle) ; vous remplissez votre feuille en même temps, 2 minutes chacun ; puis chacun vérifie les réponses de l'autre.
//
// Données (collection `games`). Règle : un enregistrement n'a jamais deux auteurs pendant la même phase.
//   partie  { id, kind: 'paysville', by, to, st: 'invite' | 'play' | 'done' | 'no', rounds: 2 | 4 | 6, sc: { a, b }, win: 'a' | 'b' | '' (égalité), endAt }
//            `by` la crée (invite) ; `to` la rejoint ou refuse (jeux.js) ; la clôture 'done' est écrite par une seule personne :
//            celle dont le dernier avis porte `f` (elle a validé en dernier), sinon — validations simultanées — `by`.
//   manche  { id: `${partie}|${n}`, kind: 'paysville-manche', g, n, ch (choisit : `by` aux manches impaires, `to` aux paires),
//            l (lettre), th: [libellés des thèmes] } — écrite une seule fois, par `ch`.
//   feuille { id: `${partie}|${n}|${w}`, kind: 'paysville-feuille', g, n, w, st: 'fill' | 'sent', t0 (départ du chrono),
//            r (réponses brouillées, vide avant l'envoi), o (1 = l'autre feuille était déjà envoyée), sentAt, auto } — écrite seulement par `w`.
//   avis    { id: `${partie}|${n}|${w}|v`, kind: 'paysville-avis', g, n, w (qui juge), x: [indices refusés chez l'autre],
//            f (1 = l'autre avis était déjà là), nx (qui choisit la lettre suivante, '' après la dernière manche) } — écrit une fois, par `w`.
// Points et score se recalculent à partir de ces enregistrements.

export const PAYSVILLE = { id: 'paysville', name: 'Pays-ville', d: 'Une lettre, des thèmes, 2 minutes', c1: '#f2720d', c2: '#c7261b' };

const ROUNDS = [2, 4, 6];
const MIN_TH = 3, MAX_TH = 8, MAX_LEN = 40;
const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
const HARD = 'KQWXYZ';

export const THEMES = [
  { e: '🌍', l: 'Pays' }, { e: '🏙️', l: 'Ville' }, { e: '👶', l: 'Prénom' }, { e: '🐾', l: 'Animal' }, { e: '👷', l: 'Métier' },
  { e: '🍎', l: 'Fruit ou légume' }, { e: '🍝', l: 'Plat' }, { e: '🥤', l: 'Boisson' }, { e: '🧸', l: 'Objet' }, { e: '🏷️', l: 'Marque' },
  { e: '🎬', l: 'Film ou série' }, { e: '⭐', l: 'Célébrité' }, { e: '🎵', l: 'Chanson ou groupe' }, { e: '⚽', l: 'Sport' }, { e: '🎨', l: 'Couleur' },
  { e: '👕', l: 'Vêtement' }, { e: '🌳', l: 'Fleur ou arbre' }, { e: '🦵', l: 'Partie du corps' }, { e: '🧳', l: 'À emporter en vacances' },
  { e: '🛏️', l: 'Chose qu’on trouve dans la chambre' }, { e: '⏰', l: 'Excuse pour être en retard' }, { e: '💜', l: 'Surnom pour ta moitié' },
  { e: '🎁', l: 'Idée de cadeau' }, { e: '🤢', l: 'Chose qui sent mauvais' },
];
const CLASSICS = THEMES.slice(0, 5).map(t => t.l);
const emoOf = l => THEMES.find(t => t.l === l)?.e || '✍️';

/* ================================================================ réponses */
// Les réponses ne sont pas écrites en clair dans le fichier partagé (même brouillage que le Pendu).
const enc = s => btoa(unescape(encodeURIComponent(s))).split('').reverse().join('');
const dec = s => { try { return decodeURIComponent(escape(atob(String(s || '').split('').reverse().join('')))); } catch { return ''; } };
/** Texte saisi, prêt à être gardé : 40 caractères au plus, sans demi-emoji (il ferait échouer l'encodage). */
export const clean = s => [...String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()]
  .filter(c => !/^[\ud800-\udfff]$/.test(c)).slice(0, MAX_LEN).join('').trim();
/** Forme de comparaison : majuscules, sans accents, espaces en trop ni article de début. */
export function norm(s) {
  return String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
    .replace(/Œ/g, 'OE').replace(/Æ/g, 'AE').replace(/[’‘`´ʼ]/g, "'")
    .replace(/[^\p{L}\p{N}']+/gu, ' ').replace(/^[' ]+/, '').trim()
    .replace(/^(?:(?:LES|LE|LA|UNE|UN|DES) +|L ?' ?)(?=[\p{L}\p{N}])/u, '')
    .replace(/'/g, ' ').replace(/ +/g, ' ').trim();
}
export const starts = (ans, l) => !!l && norm(ans).startsWith(l);
/**
 * Points d'une manche, thème par thème. `r` = { a: [réponses], b: [réponses] }, `no` = { a: [indices refusés chez a], b: [...] }.
 * Refusée, vide ou mauvaise lettre : 0 ; même réponse : 5 ; réponses différentes : 10 ; une seule réponse valable : 15.
 */
export function scoreRound(l, count, r, no) {
  return Array.from({ length: count }, (_, i) => {
    const ok = w => starts(r[w][i], l) && !no[w].includes(i), a = ok('a'), b = ok('b');
    const same = a && b && norm(r.a[i]) === norm(r.b[i]), both = same ? 5 : 10;
    return { a: a ? (b ? both : 15) : 0, b: b ? (a ? both : 15) : 0, same };
  });
}

/* ================================================================ le jeu */
export function createPaysville(api) {
  const { $, $$, esc, ic, av, me, other, nameOf, openSheet, toast, haptic, shake, confetti, reducedMotion, store, uid } = api;
  const LIMIT_MS = Math.max(2, +api.fillSeconds || 120) * 1000;   // 2 minutes ; la page de test l'accélère

  let root = null, gid = null, lastKey = '', lastType = '', clock = null, tickT = 0;
  let pick = null, spin = false, fillL = '', askSend = 0, endReveal = null;
  const drafts = new Map();            // feuille → réponses en cours de frappe
  const asked = {}, warned = {}, revealed = new Set(), timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };

  // Préférences et brouillons locaux, propres à chaque personne (la page de test fait jouer les deux dans le même navigateur).
  const LS = k => `duo:pv:${me()}:${k}`;
  const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(LS(k))) ?? d; } catch { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(LS(k), JSON.stringify(v)); } catch { /* plein ou privé */ } };
  /** Petit dictionnaire local (brouillons, avis en cours, manches vues) : on n'y garde que les dernières entrées. */
  function lsPut(k, id, v, max = 12) {
    const o = lsGet(k, {});
    delete o[id];
    if (v !== undefined) o[id] = v;
    const ids = Object.keys(o);
    for (const x of ids.slice(0, Math.max(0, ids.length - max))) delete o[x];
    lsSet(k, o);
  }

  /* ---------------------------------------------------------------- état */
  const live = r => (r && !r.deleted ? r : null);
  const fresh = id => live(store.get('games', id));
  const midOf = (g, n) => `${g.id}|${n}`;
  const fidOf = (g, n, w) => `${g.id}|${n}|${w}`;
  const roundsOf = g => (ROUNDS.includes(+g.rounds) ? +g.rounds : 2);
  const chooserOf = (g, n) => (n % 2 ? g.by : g.to);
  const sent = f => f?.st === 'sent';
  const letterOf = m => (/^[A-Z]$/.test(m?.l) ? m.l : '?');
  const themesOf = m => (Array.isArray(m?.th) ? m.th.slice(0, MAX_TH).map(String) : []);
  const remaining = t0 => (t0 ? Math.min(LIMIT_MS, Math.max(0, LIMIT_MS - (Date.now() - t0))) : LIMIT_MS);
  const fmt = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const plural = (n, s, p = s + 's') => `${n} ${n > 1 ? p : s}`;
  function answersOf(m, f) {
    let r = [];
    if (sent(f)) try { r = JSON.parse(dec(f.r)); } catch { /* feuille abîmée : comptée vide */ }
    return themesOf(m).map((_, i) => clean(Array.isArray(r) ? r[i] : ''));
  }
  function stateOf(g) {
    const R = roundsOf(g), rs = [], score = { a: 0, b: 0 };
    let cur = 0;
    for (let n = 1; n <= R; n++) {
      const get = w => fresh(fidOf(g, n, w)), avis = w => fresh(`${fidOf(g, n, w)}|v`);
      const r = { n, m: fresh(midOf(g, n)), f: { a: get('a'), b: get('b') }, v: { a: avis('a'), b: avis('b') }, sum: { a: 0, b: 0 } };
      r.done = !!r.m && sent(r.f.a) && sent(r.f.b) && !!r.v.a && !!r.v.b;
      if (r.done) {
        r.ans = { a: answersOf(r.m, r.f.a), b: answersOf(r.m, r.f.b) };
        r.no = { a: r.v.b.x || [], b: r.v.a.x || [] };
        r.pts = scoreRound(letterOf(r.m), themesOf(r.m).length, r.ans, r.no);
        for (const w of ['a', 'b']) { r.sum[w] = r.pts.reduce((t, p) => t + p[w], 0); score[w] += r.sum[w]; }
      } else if (!cur) cur = n;
      rs.push(r);
    }
    const n = cur || R, over = g.st === 'done' || !cur;
    // d'ordinaire tout se déduit des manches ; la clôture écrite sert si ce téléphone n'a pas encore tout reçu
    if (g.st === 'done' && cur && g.sc) { score.a = +g.sc.a || 0; score.b = +g.sc.b || 0; }
    return {
      R, rs, cur, n, r: rs[n - 1], ch: chooserOf(g, n), score, over, lastDone: (cur || R + 1) - 1,
      winner: over ? (score.a > score.b ? 'a' : score.b > score.a ? 'b' : null) : null,
    };
  }
  /** Ce que la personne `M` a à faire dans la manche en cours. */
  function stepOf(s, M) {
    const r = s.r, O = other(M);
    if (!r.m) return s.ch === M ? 'pick' : 'wait-pick';
    if (!sent(r.f[M])) return r.f[M]?.t0 ? 'fill' : 'ready';
    if (!sent(r.f[O])) return 'wait-fill';
    return r.v[M] ? 'wait-check' : 'check';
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
    if (g.st === 'invite' && g.to === M) return { ...out, line: `${nameOf(g.by)} t'invite à Pays-ville`, mine: true };
    const step = stepOf(s, M);
    if (g.st === 'invite' && !['pick', 'ready', 'fill'].includes(step)) return { ...out, line: `En attente de ${nameOf(g.to)}…` };
    const L = {
      pick: ['À toi de choisir la lettre', true], ready: ['La lettre est choisie : à toi de jouer', true],
      fill: [remaining(s.r.f[M]?.t0) ? 'Tu remplis ta feuille…' : 'Temps écoulé : ouvre pour envoyer ta feuille', true],
      check: [`À toi de vérifier les réponses de ${nameOf(O)}`, true],
      'wait-pick': [`${nameOf(O)} choisit la lettre…`, false], 'wait-fill': [`${nameOf(O)} remplit encore…`, false],
      'wait-check': [`${nameOf(O)} vérifie tes réponses…`, false],
    }[step];
    return { ...out, line: L[0], mine: L[1] };
  }

  /* ---------------------------------------------------------------- morceaux d'écran */
  /** Bandeau du score (jeux.js y accroche ses bulles : garder .ds-sc.p-a / .p-b, .r à droite) ; `at` = manche dont on montre le résultat. */
  function topHTML(g, s, at = 0, sc = s.score) {
    const M = me(), O = other(M);
    const dots = s.rs.map(({ n }) => `<i class="${n <= s.lastDone ? 'done' : n === s.cur && !at ? 'cur' : ''}"></i>`).join('');
    return `<div class="pv-top">
      <div class="pv-sc ds-sc p-${M}"><small>${esc(nameOf(M))}</small><b data-pts="${M}">${sc[M]}</b></div>
      <div class="pv-round"><small>Manche ${at || s.n}/${s.R}</small><span class="pv-dots">${dots}</span></div>
      <div class="pv-sc ds-sc r p-${O}"><small>${esc(nameOf(O))}</small><b data-pts="${O}">${sc[O]}</b></div>
    </div>`;
  }
  const DOTS = '<span class="pv-wdots"><i></i><i></i><i></i></span>';
  function inviteHTML(g, waiting) {
    if (g.st !== 'invite') return '';
    return `<div class="pv-inv">${DOTS}
      <span class="pv-inv-t"><b>Invitation envoyée à ${esc(nameOf(g.to))}</b><small>${waiting ? 'Ta feuille l’attend 📨' : 'Commence déjà : tout l’attendra'}</small></span>
      <button type="button" class="pv-x" data-cancel>Annuler</button></div>`;
  }
  const slot = name => `<div data-live="${name}"></div>`;
  const tile = (l, cls = '') => `<span class="pv-tile ${cls}"><b>${esc(l)}</b></span>`;
  const timerHTML = t0 => `<div class="pv-timer" data-clock><i><b style="width:${remaining(t0) / LIMIT_MS * 100}%"></b></i><span data-time>${fmt(remaining(t0))}</span></div>`;

  /**
   * Les réponses côte à côte. mode : 'check' (je touche celles de l'autre), 'sent' (mon avis est parti), 'res' (points affichés).
   */
  function tableHTML(r, mode, { no, pts } = {}) {
    const M = me(), O = other(M), l = letterOf(r.m), ans = r.ans || { a: answersOf(r.m, r.f.a), b: answersOf(r.m, r.f.b) };
    const cell = (w, i) => {
      const t = ans[w][i], good = starts(t, l), ko = good && !!no?.[w]?.includes(i);
      const note = !t ? '' : !good ? `pas en ${l}` : ko ? 'refusé' : '';
      const inner = `<span class="pv-a-t">${t ? esc(t) : '—'}</span>${note || mode === 'check' ? `<small>${note}</small>` : ''}
        ${pts ? `<em class="pv-p p${pts[i][w]}">${pts[i][w] ? '+' : ''}${pts[i][w]}</em>` : ''}`;
      const cls = `pv-a ${w === M ? 'mine' : 'his'} ${!good ? 'nul' : ''} ${ko ? 'ko' : ''}`;
      return mode === 'check' && w === O && good
        ? `<button type="button" class="${cls} tap" data-no="${i}" aria-pressed="${ko}">${inner}<i class="pv-tick" aria-hidden="true"></i></button>`
        : `<div class="${cls}">${inner}</div>`;
    };
    return `<div class="pv-table m-${mode}">
      <div class="pv-heads"><span>${av(M, '')}Toi</span><span>${av(O, '')}${esc(nameOf(O))}</span></div>
      ${themesOf(r.m).map((t, i) => {
        const same = norm(ans.a[i]) && norm(ans.a[i]) === norm(ans.b[i]) && starts(ans.a[i], l);
        return `<div class="pv-row" data-row="${i}" style="--i:${i}"><div class="pv-row-h"><i>${emoOf(t)}</i><b>${esc(t)}</b>${same ? '<span>même réponse</span>' : ''}</div>${cell(M, i)}${cell(O, i)}</div>`;
      }).join('')}
    </div>`;
  }

  /* ---------------------------------------------------------------- écrans */
  // Chaque écran a une clé : tant qu'elle ne change pas, le DOM n'est jamais reconstruit (focus, curseur et frappe intacts) ;
  // ce qui bouge avec les données de l'autre passe par les emplacements `live`.
  function view(g) {
    const s = stateOf(g), M = me();
    if (g.st === 'no') return msgView('no', '🙈', `${nameOf(g.to)} ne peut pas jouer maintenant`, 'Réessaie un peu plus tard.');
    if (g.st === 'invite' && g.to === M) return msgView('inv', '🌍', `${nameOf(g.by)} t'invite à Pays-ville`, `${s.R} manches, 2 minutes pour remplir ta feuille.`);
    const ack = lsGet('ack', {})[g.id] || 0;
    if (s.lastDone >= 1 && s.lastDone > ack) return resultView(g, s, s.lastDone);
    if (s.over) return finalView(g, s);
    return { pick: pickView, ready: readyView, fill: fillView, check: checkView, 'wait-pick': waitPickView, 'wait-fill': waitFillView, 'wait-check': waitCheckView }[stepOf(s, M)](g, s);
  }

  function msgView(k, e, title, sub) {
    return {
      key: `msg|${k}|${title}`,
      html: `<div class="pv-wait"><span class="pv-big">${e}</span><b>${esc(title)}</b><small>${esc(sub)}</small></div>
        <button type="button" class="btn ghost block" data-back>Retour aux jeux</button>`,
    };
  }

  /* ---- choisir la lettre et les thèmes */
  const usedLetters = s => s.rs.filter(r => r.m && r.n !== s.n).map(r => letterOf(r.m));
  function loadPick(id) {
    if (pick?.id === id) return;
    const p = lsGet('pick', null), perso = lsGet('perso', []);
    pick = p?.id === id ? { ...p, perso } : { id, l: '', th: [...CLASSICS], perso };
  }
  const savePick = () => { lsSet('pick', { id: pick.id, l: pick.l, th: pick.th }); lsSet('perso', pick.perso.slice(-6)); };
  const themeChip = t => `<button type="button" class="pv-th" data-th="${esc(t)}" aria-pressed="false"><i>${emoOf(t)}</i>${esc(t)}</button>`;
  function pickView(g, s) {
    const O = esc(nameOf(other(me()))), used = usedLetters(s);
    loadPick(midOf(g, s.n));
    if (used.includes(pick.l)) pick.l = '';
    return {
      key: `pick|${g.id}|${s.n}`,
      live: { inv: inviteHTML(g, false) },
      html: `${topHTML(g, s)}${slot('inv')}
        <div class="pv-hero"><h2>À toi de choisir !</h2><p>Une lettre et des thèmes pour vous deux, ${O} les découvrira en lançant son chrono.</p></div>
        <section class="pv-card" data-letters>
          <div class="pv-choice">${tile('?', 'xl')}<div class="pv-choice-t"><b data-lt></b><small data-ls></small></div></div>
          <div class="pv-letters">${LETTERS.map(l => `<button type="button" data-l="${l}" class="${HARD.includes(l) ? 'hard' : ''}" ${used.includes(l) ? 'disabled' : ''}
            aria-label="${l}${used.includes(l) ? ', déjà jouée' : HARD.includes(l) ? ', très difficile' : ''}">${l}</button>`).join('')}
            <button type="button" class="pv-dice" data-spin aria-label="Une lettre au hasard">🎲</button></div>
          <p class="pv-legend"><span class="hard">très difficile</span>${used.length ? '<span class="used">déjà jouée</span>' : ''}<span>🎲 au hasard</span></p>
        </section>
        <div class="pv-zone"><section class="pv-card" data-themes>
          <div class="pv-card-h"><b>Thèmes</b><span data-count></span><button type="button" class="pv-mini" data-shuffle>🎲 Mélanger</button></div>
          <div class="pv-ths" data-list>${[...THEMES.map(t => t.l), ...pick.perso].map(themeChip).join('')}</div>
          <form class="pv-add" data-add autocomplete="off">
            <input class="field pv-in" data-perso maxlength="${MAX_LEN}" placeholder="Ton propre thème…" autocomplete="off" enterkeyhint="done" aria-label="Ton propre thème">
            <button aria-label="Ajouter ce thème">${ic('plus') || '+'}<span>Ajouter</span></button>
          </form>
        </section>
        <button type="button" class="pv-go" data-choose></button></div>
        ${recapHTML(g, s)}`,
      mount: paintPick,
    };
  }
  function paintPick() {
    if (!root || !pick || !$('[data-letters]', root)) return;
    const n = pick.th.length;
    $$('[data-l]', root).forEach(b => { b.classList.toggle('on', !spin && b.dataset.l === pick.l); });
    $$('[data-th]', root).forEach(b => { const on = pick.th.includes(b.dataset.th); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    if (!spin) {
      const t = $('.pv-tile.xl', root);
      t.querySelector('b').textContent = pick.l || '?';
      t.classList.toggle('blank', !pick.l);
      $('[data-lt]', root).textContent = pick.l ? (HARD.includes(pick.l) ? 'Lettre très difficile 😈' : `Lettre ${pick.l}`) : 'Quelle lettre ?';
      $('[data-ls]', root).textContent = pick.l ? (HARD.includes(pick.l) ? 'Peu de mots commencent ainsi, à toi de voir' : 'Change d’avis tant que tu veux') : 'Touche une lettre ou lance le dé 🎲';
    }
    $('[data-count]', root).textContent = `${n}/${MAX_TH}`;
    $('[data-count]', root).classList.toggle('low', n < MIN_TH);
    const go = $('[data-choose]', root);
    go.classList.toggle('ready', !spin && !!pick.l && n >= MIN_TH);
    go.textContent = spin ? 'La roue tourne…' : !pick.l ? 'Choisis une lettre' : n < MIN_TH ? `Choisis au moins ${MIN_TH} thèmes` : `C’est choisi : ${pick.l} et ${n} thèmes`;
  }
  /** Tirage au hasard : la roulette ralentit puis s'arrête (les lettres très difficiles ne sortent que s'il ne reste qu'elles). */
  function spinLetter() {
    const g = fresh(gid); if (!g || spin) return;
    const used = usedLetters(stateOf(g)), left = LETTERS.filter(l => !used.includes(l)), easy = left.filter(l => !HARD.includes(l));
    const pool = (easy.length ? easy : left).filter(l => l !== pick.l), end = pool[Math.floor(Math.random() * pool.length)];
    const stop = () => {
      spin = false; pick.l = end; savePick(); paintPick(); haptic([10, 40, 16]);
      const t = root && $('.pv-tile.xl', root); if (t) { t.classList.remove('spin', 'land'); void t.offsetWidth; t.classList.add('land'); }
    };
    if (reducedMotion()) return stop();
    spin = true; paintPick();
    const box = $('.pv-tile.xl', root);
    box.classList.remove('blank', 'land'); box.classList.add('spin');
    $('[data-lt]', root).textContent = 'Et la lettre est…'; $('[data-ls]', root).textContent = 'Suspense 🥁';
    const STEPS = 17;
    let k = 0;
    const next = () => {
      if (!root || !box.isConnected) { spin = false; return; }
      if (k === STEPS) return stop();
      const l = left[Math.floor(Math.random() * left.length)];
      box.innerHTML = `<b>${k === STEPS - 1 ? end : l}</b>`;
      box.style.setProperty('--d', `${40 + k * k * 1.1}ms`);
      haptic(3); k++;
      later(next, 45 + k * k * 1.1);
    };
    next();
  }
  function toggleTheme(b) {
    const t = b.dataset.th, i = pick.th.indexOf(t);
    if (i >= 0) pick.th.splice(i, 1);
    else if (pick.th.length >= MAX_TH) { shake(b); return toast(`${MAX_TH} thèmes au maximum`); }
    else pick.th.push(t);
    haptic(4); savePick(); paintPick();
  }
  function shuffleThemes() {
    const n = Math.max(5, Math.min(MAX_TH, pick.th.length)), pool = [...THEMES.map(t => t.l), ...pick.perso];
    pick.th = [];
    while (pick.th.length < n) pick.th.push(...pool.splice(Math.floor(Math.random() * pool.length), 1));
    haptic([6, 30, 6]); savePick(); paintPick();
    $$('.pv-th.on', root).forEach((b, i) => { b.style.setProperty('--i', i); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); });
  }
  function addTheme() {
    const input = $('[data-perso]', root), raw = clean(input.value), key = norm(raw);
    if (!key) { shake(input); return input.focus(); }
    const t = [...THEMES.map(x => x.l), ...pick.perso].find(x => norm(x) === key) || raw[0].toUpperCase() + raw.slice(1);
    if (!pick.th.includes(t) && pick.th.length >= MAX_TH) { shake(input); return toast(`${MAX_TH} thèmes au maximum : décoches-en un`); }
    if (!THEMES.some(x => x.l === t) && !pick.perso.includes(t)) { pick.perso.push(t); $('[data-list]', root).insertAdjacentHTML('beforeend', themeChip(t)); }
    if (!pick.th.includes(t)) pick.th.push(t);
    input.value = '';
    haptic(6); savePick(); paintPick();
    $$('.pv-th', root).find(b => b.dataset.th === t)?.classList.add('pop');
  }
  function choose() {
    const g = fresh(gid); if (!g || spin) return;
    const s = stateOf(g), M = me();
    if (s.over || s.r.m || s.ch !== M) return;
    const bad = sel => { const c = $(sel, root); c.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' }); shake(c); };
    if (!pick.l || usedLetters(s).includes(pick.l)) { bad('[data-letters]'); return toast('Choisis d’abord une lettre'); }
    if (pick.th.length < MIN_TH) { bad('[data-themes]'); return toast(`Il faut au moins ${MIN_TH} thèmes`); }
    // Les thèmes gardent l'ordre de la liste (les tiens à la fin).
    const order = [...THEMES.map(t => t.l), ...pick.perso], th = [...pick.th].sort((x, y) => order.indexOf(x) - order.indexOf(y));
    store.upsert('games', { id: midOf(g, s.n), kind: 'paysville-manche', g: g.id, n: s.n, ch: M, l: pick.l, th }, { notify: g.st === 'play' });
    pick = null; lsSet('pick', null);
    haptic([8, 40, 8]); rerender();
  }

  /* ---- remplir */
  function otherHTML(g, s) {
    const O = other(me()), fo = s.r.f[O], who = esc(nameOf(O));
    const t = g.st === 'invite' ? `${who} n’a pas encore rejoint` : sent(fo) ? `<b>${who} a déjà fini</b> ✓` : fo?.t0 ? `<b>${who} remplit aussi</b> en ce moment` : `${who} n’a pas encore lancé son chrono`;
    return `<p class="pv-other ${sent(fo) ? 'ok' : ''}">${av(O, '')}<span>${t}</span></p>`;
  }
  function readyView(g, s) {
    const M = me(), r = s.r, O = esc(nameOf(other(M))), mine = r.m.ch === M, n = themesOf(r.m).length;
    return {
      key: `ready|${g.id}|${s.n}`,
      live: { inv: inviteHTML(g, false), other: otherHTML(g, s) },
      html: `${topHTML(g, s)}${slot('inv')}
        <div class="pv-ready">
          <div class="pv-env" aria-hidden="true">${tile('?', 'xl')}<i>🌍</i><i>🏙️</i><i>🐾</i><i>👷</i></div>
          <h2>${mine ? 'C’est choisi !' : `${O} a choisi la lettre`}</h2>
          <p>La lettre et ${plural(n, 'thème')} s’affichent quand tu lances le chrono : <b>${LIMIT_MS === 120000 ? '2 minutes' : fmt(LIMIT_MS)}</b> pour tout remplir. Chacun joue quand il veut, le temps ne s’arrête pas.</p>
          <button type="button" class="pv-go ready" data-start>C’est parti 🚀</button>
        </div>
        ${slot('other')}`,
    };
  }
  function draftOf(fid) {
    if (!drafts.has(fid)) drafts.set(fid, [].concat(lsGet('draft', {})[fid] || []));
    return drafts.get(fid);
  }
  function fillView(g, s) {
    const M = me(), r = s.r, fid = fidOf(g, s.n, M), t0 = r.f[M].t0, l = letterOf(r.m), th = themesOf(r.m), d = draftOf(fid);
    return {
      key: `fill|${fid}`,
      clock: { mine: true, fid, t0 },
      live: { other: otherHTML(g, s) },
      html: `${topHTML(g, s)}
        <div class="pv-bar" data-clock>${tile(l, 'land')}
          <div class="pv-bar-m"><small><span data-cap>Tout en <b>${l}</b></span><em data-filled></em></small><i><b style="width:${remaining(t0) / LIMIT_MS * 100}%"></b></i></div>
          <span class="pv-time" data-time>${fmt(remaining(t0))}</span></div>
        <form class="pv-form" data-fill autocomplete="off">
          ${th.map((t, i) => `<label class="pv-f" style="--i:${i}"><span><i>${emoOf(t)}</i><b>${esc(t)}</b><em>ça doit commencer par ${l}</em></span>
            <input class="field pv-in" data-i="${i}" maxlength="${MAX_LEN}" value="${esc(d[i] || '')}" placeholder="${l}…" autocomplete="off" autocorrect="off" autocapitalize="words" spellcheck="false" enterkeyhint="${i === th.length - 1 ? 'done' : 'next'}"></label>`).join('')}
        </form>
        <button type="button" class="pv-go" data-send>J’ai fini</button>
        ${slot('other')}`,
      mount() {
        askSend = 0; fillL = l;
        $$('[data-i]', root).forEach(markField); paintFill();
        if (remaining(t0) <= 0) later(() => send(true), 0);   // chrono fini pendant que Duo était fermé
      },
    };
  }
  const fields = () => (root ? $$('[data-fill] [data-i]', root) : []);
  function markField(i) {
    const good = starts(i.value, fillL), f = i.closest('.pv-f');
    f.classList.toggle('ok', good);
    f.classList.toggle('bad', !!norm(i.value) && !good && i !== document.activeElement);   // l'avertissement attend qu'on quitte le champ
  }
  function paintFill() {
    const all = fields(), n = all.filter(i => norm(i.value)).length, em = $('[data-filled]', root), go = $('[data-send]', root);
    if (em) em.textContent = `${n}/${all.length}`;
    if (!go) return;
    go.classList.toggle('ready', n === all.length);
    go.classList.toggle('ask', !!askSend);
    go.textContent = askSend ? `${plural(all.length - n, 'case vide', 'cases vides')} : envoyer quand même ?` : 'J’ai fini ✓';
  }
  function onType(input) {
    const g = fresh(gid); if (!g) return;
    const fid = fidOf(g, stateOf(g).n, me()), d = draftOf(fid);
    d[+input.dataset.i] = input.value;
    lsPut('draft', fid, Array.from(d, x => x || ''));
    askSend = 0;
    markField(input); paintFill();
  }
  function startClock() {
    const g = fresh(gid); if (!g) return;
    const s = stateOf(g), M = me();
    if (!s.r.m || s.r.f[M]?.t0) return;
    store.upsert('games', { id: fidOf(g, s.n, M), kind: 'paysville-feuille', g: g.id, n: s.n, w: M, st: 'fill', t0: Date.now(), r: '', o: 0 });
    haptic([8, 40, 8]); rerender();
    fields()[0]?.focus({ preventScroll: true });   // dans le geste : le clavier s'ouvre tout seul, même sur iPhone
  }
  /** Touche Entrée : champ suivant ; au dernier, le clavier se ferme. */
  function nextField(from) {
    const all = fields(), i = all.indexOf(from);
    if (i < 0) return;
    if (all[i + 1]) all[i + 1].focus({ preventScroll: true }); else from.blur();
    haptic(3);
  }
  /** Envoi de la feuille ; `auto` = le chrono est à zéro (elle part telle quelle, même vide). */
  function send(auto = false) {
    const g = fresh(gid); if (!g) return;
    const s = stateOf(g), M = me(), O = other(M), f = s.r.f[M];
    if (!s.r.m || !f?.t0 || sent(f)) return;
    const d = draftOf(f.id);
    fields().forEach((i, k) => { d[k] = i.value; });   // un mot encore en cours de composition au clavier compte aussi
    const r = themesOf(s.r.m).map((_, i) => clean(d[i])), empty = r.filter(x => !x).length;
    if (!auto && empty && Date.now() - askSend > 4000) {
      const at = askSend = Date.now();
      haptic([10, 40, 10]); paintFill();
      later(() => { if (askSend === at) { askSend = 0; if (root) paintFill(); } }, 4000);
      return;
    }
    askSend = 0;
    const o = sent(s.r.f[O]) ? 1 : 0;
    store.upsert('games', { id: f.id, st: 'sent', r: enc(JSON.stringify(r)), o, sentAt: Date.now(), ...(auto ? { auto: 1 } : {}) }, { notify: !!o && g.st === 'play' });
    drafts.delete(f.id); lsPut('draft', f.id);
    haptic([8, 40, 8]);
    toast(auto ? '⏱️ Temps écoulé ! Ta feuille est envoyée' : 'Feuille envoyée ✓');
    rerender();
  }

  /* ---- attendre */
  const LOOP = `<div class="pv-loop" aria-hidden="true">${['P', 'A', 'Y', 'S'].map((l, i) => `<span class="pv-tile" style="--i:${i}"><b>${l}</b></span>`).join('')}</div>`;
  function waitPickView(g, s) {
    const who = esc(nameOf(other(me())));
    return {
      key: `waitp|${g.id}|${s.n}`,
      html: `${topHTML(g, s)}
        <div class="pv-wait">${LOOP}<b>${who} choisit la lettre…</b><small>Et les thèmes. Vous remplirez ensuite votre feuille en même temps, 2 minutes chacun.</small></div>
        ${recapHTML(g, s)}`,
    };
  }
  function waitFillView(g, s) {
    const M = me(), O = other(M), who = esc(nameOf(O)), r = s.r, t0 = r.f[O]?.t0, inv = g.st === 'invite', l = letterOf(r.m), mine = answersOf(r.m, r.f[M]);
    return {
      key: `waitf|${g.id}|${s.n}|${t0 || 0}|${g.st}`,
      clock: t0 ? { mine: false, fid: r.f[O].id, t0 } : null,
      html: `${topHTML(g, s)}${inviteHTML(g, true)}
        <div class="pv-wait">${LOOP}<b>${inv ? `${who} n’a pas encore rejoint` : t0 ? `${who} remplit encore…` : `${who} n’a pas encore commencé`}</b>
          <small>Ta feuille est envoyée ✓</small>
          ${t0 ? timerHTML(t0) : ''}<small class="pv-late">Sa feuille arrive dès que ${who} rouvre Duo.</small></div>
        <div class="pv-card pv-mine"><div class="pv-card-h">${tile(l, 'sm')}<b>Tes réponses</b></div>
          ${themesOf(r.m).map((t, i) => `<div><small>${emoOf(t)} ${esc(t)}</small><b class="${starts(mine[i], l) ? '' : 'nul'}">${esc(mine[i]) || '—'}</b></div>`).join('')}</div>`,
    };
  }

  /* ---- vérifier */
  const jidOf = (g, n) => fidOf(g, n, me());
  const refusedOf = id => lsGet('rej', {})[id] || [];
  function checkView(g, s) {
    const M = me(), O = other(M), who = esc(nameOf(O)), r = s.r, l = letterOf(r.m), id = jidOf(g, s.n);
    const some = answersOf(r.m, r.f[O]).some(t => starts(t, l));
    return {
      key: `check|${id}`,
      live: { st: r.v[O] ? `<p class="pv-other ok">${av(O, '')}<span><b>${who} a déjà validé</b> ✓</span></p>` : '' },
      html: `${topHTML(g, s)}
        <div class="pv-judge">${tile(l, 'land')}<div><h2>Vérifie les réponses</h2>
          <p>${some ? `Tout est accepté. <b>Touche une réponse de ${who}</b> pour la refuser.` : `${who} n’a aucune réponse en ${l} : rien à refuser.`}</p></div></div>
        ${tableHTML(r, 'check', { no: { [O]: refusedOf(id) } })}
        <button type="button" class="pv-go ready" data-valid></button>${slot('st')}`,
      mount: paintCheck,
    };
  }
  function paintCheck() {
    const b = $('[data-valid]', root), n = $$('.pv-a.tap.ko', root).length;
    if (b) b.textContent = n ? `Valider · ${plural(n, 'refus', 'refus')}` : 'Tout valider ✓';
  }
  function toggleNo(b) {
    const g = fresh(gid); if (!g) return;
    const id = jidOf(g, stateOf(g).n), i = +b.dataset.no, cur = refusedOf(id), ko = !cur.includes(i);
    lsPut('rej', id, ko ? [...cur, i].sort((x, y) => x - y) : cur.filter(x => x !== i));
    b.classList.toggle('ko', ko); b.setAttribute('aria-pressed', ko);
    b.querySelector('small').textContent = ko ? 'refusé' : '';
    haptic(ko ? [10, 30, 10] : 5); paintCheck();
  }
  function validate() {
    const g = fresh(gid); if (!g) return;
    const s = stateOf(g), M = me(), O = other(M), id = jidOf(g, s.n);
    if (s.over || stepOf(s, M) !== 'check') return;
    const ans = answersOf(s.r.m, s.r.f[O]), l = letterOf(s.r.m);
    const x = refusedOf(id).filter(i => i < ans.length && starts(ans[i], l)), f = s.r.v[O] ? 1 : 0, nx = s.n < s.R ? chooserOf(g, s.n + 1) : '';
    store.upsert('games', { id: `${id}|v`, kind: 'paysville-avis', g: g.id, n: s.n, w: M, x, f, nx }, { notify: !!f && nx === O });
    finishIfOver(g.id);
    lsPut('rej', id);
    haptic([8, 40, 8]); rerender();
  }
  function waitCheckView(g, s) {
    const M = me(), O = other(M), who = esc(nameOf(O)), r = s.r;
    return {
      key: `waitc|${g.id}|${s.n}`,
      html: `${topHTML(g, s)}
        <div class="pv-wait line"><span class="pv-think">🧐</span><span class="pv-inv-t"><b>${who} vérifie tes réponses…</b><small>Les points tombent juste après</small></span>${DOTS}</div>
        ${tableHTML(r, 'sent', { no: { [O]: r.v[M].x || [] } })}`,
    };
  }
  /** La personne qui clôt la partie : celle qui a validé en dernier en voyant l'autre avis, sinon `by`. Toujours une seule. */
  const closerOf = (g, s) => ['a', 'b'].find(w => s.rs[s.R - 1].v[w]?.f) || g.by;
  function finishIfOver(id) {
    const g = fresh(id); if (!g || g.st !== 'play') return;
    const s = stateOf(g);
    if (s.cur || closerOf(g, s) !== me()) return;
    store.upsert('games', { id: g.id, st: 'done', sc: s.score, win: s.winner || '', endAt: Date.now() }, { notify: true });
  }

  /* ---- résultat d'une manche */
  const roundWinner = r => (r.sum.a > r.sum.b ? 'a' : r.sum.b > r.sum.a ? 'b' : null);
  function recapHTML(g, s) {
    if (!s.lastDone) return '';
    const r = s.rs[s.lastDone - 1], M = me(), O = other(M);
    return `<div class="pv-recap">${tile(letterOf(r.m), 'sm')}<span class="pv-inv-t"><b>Manche ${r.n}</b><small>${plural(themesOf(r.m).length, 'thème')}</small></span>
      ${[M, O].map(w => `<em class="av-${w}">${esc(nameOf(w))} +${r.sum[w]}</em>`).join('')}</div>`;
  }
  function resultView(g, s, n) {
    const M = me(), O = other(M), r = s.rs[n - 1], w = roundWinner(r), last = n === s.R, key = `res|${g.id}|${n}`;
    const before = { a: s.score.a - r.sum.a, b: s.score.b - r.sum.b };
    const title = w === M ? '🎉 Tu gagnes la manche !' : w ? `${esc(nameOf(w))} gagne la manche` : '🤝 Manche à égalité';
    const next = last ? 'Voir le résultat final 🏆' : chooserOf(g, n + 1) === M ? 'À toi de choisir la lettre' : `Continuer · ${esc(nameOf(O))} choisit la lettre`;
    return {
      key,
      html: `${topHTML(g, s, n)}
        <div class="pv-res" data-skip>
          <div class="pv-duel"><span class="p-${M}"><small>Toi</small><b data-sum="${M}">${r.sum[M]}</b></span>${tile(letterOf(r.m), 'lg')}<span class="p-${O}"><small>${esc(nameOf(O))}</small><b data-sum="${O}">${r.sum[O]}</b></span></div>
          <h2><span class="t">${title}</span><span class="c">On compte les points…</span></h2>
          ${tableHTML(r, 'res', { no: r.no, pts: r.pts })}
        </div>
        <button type="button" class="pv-go ready" data-ack="${n}">${next}</button>`,
      mount() {
        if (revealed.has(key)) return;
        revealed.add(key);
        if (!reducedMotion()) revealPoints(r, before, s.score);
        else if (w === M) haptic([10, 40, 10, 40, 24]);
      },
    };
  }
  /** Les thèmes se dévoilent un par un et les compteurs montent ; un toucher passe à la fin. */
  function revealPoints(r, from, to) {
    const box = $('.pv-res', root), rows = $$('.pv-row', box), shown = { a: 0, b: 0 };
    const put = (w, v) => {
      const x = $(`[data-sum="${w}"]`, box), t = root && $(`.pv-sc [data-pts="${w}"]`, root);
      x.textContent = v; if (t) t.textContent = from[w] + v;
    };
    const wrap = box.closest('.pv');
    let over = false;
    const end = () => {
      if (over) return;
      over = true; endReveal = null;
      if (!box.isConnected) return;
      rows.forEach(x => x.classList.add('on'));
      for (const w of ['a', 'b']) { put(w, r.sum[w]); const t = $(`.pv-sc [data-pts="${w}"]`, root); if (t) t.textContent = to[w]; }
      wrap.classList.remove('playing');
      haptic(roundWinner(r) === me() ? [10, 40, 10, 40, 24] : 8);
    };
    endReveal = end;
    wrap.classList.add('playing');
    put('a', 0); put('b', 0);
    const climb = (w, a, b) => {
      if (a === b) return;
      const K = 7;
      for (let k = 1; k <= K; k++) later(() => { if (!over && box.isConnected) put(w, Math.round(a + (b - a) * k / K)); }, 260 + k * 38);
      later(() => { const x = !over && $(`[data-sum="${w}"]`, box); if (x) { x.classList.remove('bump'); void x.offsetWidth; x.classList.add('bump'); } }, 260);
    };
    rows.forEach((row, i) => later(() => {
      if (over || !box.isConnected) return;
      row.classList.add('on'); haptic(4);
      for (const w of ['a', 'b']) { climb(w, shown[w], shown[w] + r.pts[i][w]); shown[w] += r.pts[i][w]; }
      const low = row.getBoundingClientRect().bottom - (innerHeight - 110);   // la ligne reste au-dessus de la barre d'onglets
      if (low > 0) window.scrollBy({ top: low, behavior: 'smooth' });
    }, 450 + i * 720));
    later(end, 450 + rows.length * 720 + 250);
  }

  /* ---- fin du match */
  function finalView(g, s) {
    const M = me(), O = other(M), win = s.winner, sc = s.score, rs = s.rs.filter(r => r.done);
    return {
      key: `final|${g.id}|${rs.length}`,
      html: `<div class="pv-final ${win === M ? 'win' : win ? 'lose' : 'tie'}">
          <div class="pv-trophy">${win === M ? '🏆' : win ? '🥈' : '🤝'}</div>
          <h2>${win === M ? 'Tu as gagné !' : win ? `${esc(nameOf(win))} a gagné !` : 'Égalité parfaite !'}</h2>
          <p>${win ? `${sc[win]} points à ${sc[other(win)]}${win === M ? ' · quel vocabulaire 📚' : ' · la revanche t’attend 😏'}` : `${sc.a} partout : vous pensez pareil 💜`}</p>
          <div class="pv-podium">${[M, O].map((w, i) => `<div class="pv-pod ds-sc ${i ? 'r ' : ''}p-${w} ${w === win ? 'top' : ''}">${w === win ? '<i>👑</i>' : ''}${av(w, 'big')}<b>${sc[w]}</b><small>${esc(nameOf(w))}</small></div>`).join('<span class="pv-vs">VS</span>')}</div>
        </div>
        <div class="pv-h">Vos manches</div>
        <div class="pv-rounds">${rs.map(r => {
          const w = roundWinner(r);
          return `<details><summary>${tile(letterOf(r.m), 'sm')}<span class="pv-inv-t"><b>Manche ${r.n}</b><small>${w ? (w === M ? 'pour toi' : `pour ${esc(nameOf(w))}`) : 'égalité'}</small></span>
            <span class="pv-rs"><b class="p-${M}">${r.sum[M]}</b>–<b class="p-${O}">${r.sum[O]}</b></span>${ic('chev')}</summary>${tableHTML(r, 'res', { no: r.no, pts: r.pts })}</details>`;
        }).join('')}</div>
        <button type="button" class="pv-go ready" data-again>🔁 Revanche</button>
        <button type="button" class="btn ghost block" data-back>Retour aux jeux</button>`,
      mount() {
        const cel = lsGet('cel', []);
        if (cel.includes(g.id)) return;
        lsSet('cel', [...cel, g.id].slice(-30));
        if (win === M) { confetti(); haptic([10, 50, 10, 50, 30]); }
      },
    };
  }

  /* ---------------------------------------------------------------- chrono */
  function tick() {
    if (!root || !clock) return;
    const rem = remaining(clock.t0), el = $('[data-clock]', root), sec = Math.ceil(rem / 1000);
    if (el) {
      $('[data-time]', el).textContent = rem > 0 ? fmt(rem) : clock.mine ? '0:00' : 'Temps écoulé';
      $('i > b', el).style.width = `${rem / LIMIT_MS * 100}%`;
      el.classList.toggle('hot', rem > 0 && rem <= 10000);
      el.classList.toggle('over', rem <= 0);
    }
    if (!clock.mine) return;
    if (sec > 0 && sec <= 10 && warned[clock.fid] !== sec) {
      if (warned[clock.fid] === undefined) { const c = $('[data-cap]', root); if (c) c.textContent = 'Plus que 10 secondes !'; haptic([14, 50, 14]); }
      else if (sec <= 3) haptic(8);
      warned[clock.fid] = sec;
    }
    if (rem <= 0) send(true);
  }
  function setClock(c) {
    clock = c || null;
    if (clock && !tickT) tickT = setInterval(tick, 250);
    if (!clock && tickT) { clearInterval(tickT); tickT = 0; }
  }

  /* ---------------------------------------------------------------- actions communes */
  const rerender = () => { if (!root || !gid) return; const g = fresh(gid); if (g) render(root, g); };
  function ackRound(n) { lsPut('ack', gid, Math.max(lsGet('ack', {})[gid] || 0, n), 40); haptic(6); rerender(); }
  function cancelGame() {
    const g = fresh(gid); if (!g || g.st !== 'invite' || g.by !== me()) return;
    if (Date.now() - (asked.cancel || 0) > 3000) { asked.cancel = Date.now(); haptic(6); return toast('Touche encore pour annuler la partie'); }
    asked.cancel = 0;
    for (const id of [midOf(g, 1), fidOf(g, 1, g.by)]) if (fresh(id)) store.remove('games', id);   // rien d'autre n'existe avant l'arrivée de l'autre
    lsPut('draft', fidOf(g, 1, g.by)); drafts.clear();
    store.remove('games', g.id);
    toast('Partie annulée');
    api.back();
  }

  function onClick(e) {
    const hit = s => e.target.closest(s);
    let x;
    if ((x = hit('[data-l]'))) { if (spin) return; pick.l = x.dataset.l; haptic(5); savePick(); return paintPick(); }
    if (hit('[data-spin]')) return spinLetter();
    if ((x = hit('[data-th]'))) return toggleTheme(x);
    if (hit('[data-shuffle]')) return shuffleThemes();
    if (hit('[data-choose]')) return choose();
    if (hit('[data-start]')) return startClock();
    if (hit('[data-send]')) return send(false);
    if ((x = hit('[data-no]'))) return toggleNo(x);
    if (hit('[data-valid]')) return validate();
    if ((x = hit('[data-ack]'))) return ackRound(+x.dataset.ack);
    if (hit('[data-again]')) { haptic(6); return openNew(roundsOf(fresh(gid) || {})); }
    if (hit('[data-cancel]')) return cancelGame();
    if (hit('[data-back]')) { haptic(5); return api.back(); }
    if (hit('[data-skip]')) return endReveal?.();
  }
  function onSubmit(e) {
    e.preventDefault();
    if (e.target.closest('[data-add]')) addTheme();
    else if (document.activeElement?.matches?.('[data-i]')) nextField(document.activeElement);
  }
  function onKey(e) {
    const i = e.target.closest?.('[data-i]');
    if (e.key !== 'Enter' || !i || e.isComposing) return;
    e.preventDefault(); nextField(i);
  }
  const onInput = e => { const i = e.target.closest?.('[data-i]'); if (i) onType(i); };
  const onFocus = e => { if (e.target.closest?.('.pv-in')) { if (e.target.dataset.i) markField(e.target); show(e.target); } };
  const onBlur = e => { if (e.target.dataset?.i) later(() => { if (e.target.isConnected) markField(e.target); }, 0); };

  /** Garde le champ actif entre l'en-tête collant et le clavier. */
  function show(input) {
    const vv = window.visualViewport, top = vv ? vv.offsetTop : 0, h = vv ? vv.height : innerHeight, bar = $('.pv-bar', root);
    const box = (input.closest('.pv-f') || input).getBoundingClientRect(), hi = top + (bar ? bar.offsetHeight + 22 : 12), lo = top + h - 16;
    const by = box.top < hi ? box.top - hi : box.bottom > lo ? Math.min(box.bottom - lo, box.top - hi) : 0;
    if (Math.abs(by) > 2) window.scrollBy({ top: by, behavior: reducedMotion() ? 'auto' : 'smooth' });
  }
  function onViewport(e) {
    if (!root) return;
    // iPhone : clavier ouvert, la page visible glisse dans la page réelle ; l'en-tête collant suit ce décalage.
    root.style.setProperty('--pv-vt', `${Math.round(window.visualViewport.offsetTop)}px`);
    const a = document.activeElement;
    if (e?.type === 'resize' && a?.classList?.contains('pv-in') && root.contains(a)) show(a);
  }

  /* ---------------------------------------------------------------- rendu */
  const EVENTS = [['click', onClick], ['submit', onSubmit], ['keydown', onKey], ['input', onInput], ['focusin', onFocus], ['focusout', onBlur]];
  function unbind() {
    if (!root) return;
    for (const [t, fn] of EVENTS) root.removeEventListener(t, fn);
    for (const t of ['resize', 'scroll']) window.visualViewport?.removeEventListener(t, onViewport);
    root = null;
  }
  function bind(el) {
    unbind();
    root = el; lastKey = ''; lastType = '';
    for (const [t, fn] of EVENTS) el.addEventListener(t, fn);
    for (const t of ['resize', 'scroll']) window.visualViewport?.addEventListener(t, onViewport);
  }

  function render(el, game) {
    if (el !== root) bind(el);
    if (gid !== game.id) { gid = game.id; lastKey = ''; lastType = ''; }
    const g = fresh(game.id) || game, v = view(g);
    if (v.key !== lastKey || !el.firstElementChild) {
      const type = v.key.split('|')[0], turn = type !== lastType;
      endReveal = null;
      el.innerHTML = `<div class="pv ${turn ? 'in' : ''}" data-v="${type}">${v.html}</div>`;
      if (turn && lastType) window.scrollTo({ top: 0 });
      lastKey = v.key; lastType = type;
      setClock(v.clock);
      v.mount?.();
    }
    for (const [k, html] of Object.entries(v.live || {})) {
      const n = $(`[data-live="${k}"]`, el);
      if (n && n.pvHTML !== html) { n.pvHTML = html; n.innerHTML = html; }
    }
    // Réparation : tout est validé mais la partie n'est pas close (validations simultanées, ou appli fermée trop tôt).
    if (g.st === 'play') later(() => finishIfOver(g.id), 0);
  }

  function cleanup() {
    setClock(null);
    for (const t of timers) clearTimeout(t);
    timers.clear();
    unbind();
    drafts.clear();   // relu depuis le brouillon local à la réouverture
    gid = null; lastKey = ''; lastType = ''; pick = null; spin = false; askSend = 0; endReveal = null;
  }

  /* ---------------------------------------------------------------- invitation */
  function openNew(n) {
    const to = other(me()), who = esc(nameOf(to));
    openSheet(`<div class="sheet-head"><h3>Pays-ville</h3><button class="icon-btn sm" data-close aria-label="Fermer">${ic('close')}</button></div>
      <p class="pv-lead">${av(to, 'mid')}<span>Une lettre, des thèmes, et <b>2 minutes</b> pour trouver. Tu choisis la première lettre, <b>${who}</b> la suivante.</span></p>
      <div class="field-label">Nombre de manches</div>
      <div class="pv-nb">${ROUNDS.map(k => `<button type="button" data-n="${k}" class="${k === n ? 'on' : ''}"><b>${k}</b><small>${plural(k / 2, 'lettre')}<br>chacun</small></button>`).join('')}</div>
      <ul class="pv-rules">
        <li><i>✏️</i><span>Vous remplissez votre feuille <b>en même temps</b>, puis chacun vérifie les réponses de l’autre</span></li>
        <li><i>15</i><span>quand l’autre n’a rien de valable</span></li>
        <li><i>10</i><span>quand vos réponses sont différentes</span></li>
        <li><i>5</i><span>quand vous avez écrit la même chose</span></li>
      </ul>
      <div class="sheet-actions"><button class="btn primary pv-invite" data-go>🌍 Inviter ${who}</button></div>`, {
      onMount(sheet, close) {
        sheet.addEventListener('click', e => {
          const b = e.target.closest('[data-n]');
          if (b) { n = +b.dataset.n; $$('[data-n]', sheet).forEach(x => x.classList.toggle('on', x === b)); haptic(5); return; }
          if (!e.target.closest('[data-go]')) return;
          const id = uid();
          store.upsert('games', { id, kind: 'paysville', by: me(), to, st: 'invite', rounds: n }, { notify: true });
          haptic([8, 40, 8]); close();
          api.open(id);
          toast(`Invitation envoyée à ${nameOf(to)} 🌍`);
        });
      },
    });
  }
  const newGame = () => openNew(2);

  return { newGame, render, summary, cleanup };
}
