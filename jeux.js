// jeux.js — l'onglet « Jeux » : on choisit un jeu, l'autre reçoit une invitation et rejoint le match.
// Pendant le match, une bulle s'ouvre pour discuter et s'envoyer des réactions.
//
// Pendu : un match se joue en 2, 4 ou 6 manches ; à chaque manche les rôles s'inversent (l'un choisit un mot, l'autre devine).
// Données synchronisées (collection `games`) :
//   match  { kind: 'pendu', by (invite), to, rounds, st: 'invite' | 'play' | 'no' }
//          → créé par `by` ; `to` le rejoint ('play') ou refuse ('no'). Le match est fini quand toutes ses manches le sont.
//   manche { id: '<match>|<n>', kind: 'pendu-manche', m (match), n, by (choisit le mot), to (devine), w (mot, brouillé),
//            cat, hint, st: 'play' | 'won' | 'lost', g (lettres proposées) }
//          → créée par celui qui choisit le mot (manches impaires : celui qui a invité) ; ensuite seul celui qui devine y écrit.
//   Un point par manche : à celui qui devine s'il trouve, sinon à celui qui a choisi le mot.
// Ainsi les deux n'écrivent jamais en même temps dans le même enregistrement (la fusion garde le plus récent).
// Pays-ville : voir paysville.js (parties `kind: 'paysville'`, manches `paysville-manche`, feuilles `paysville-feuille`, avis `paysville-avis`).
// Blocus : voir blocus.js (parties `kind: 'blocus'`, coups `blocus-coups`).
// Bataille navale : voir bataille.js (parties `kind: 'bataille'`, flottes `bataille-flotte`, tirs `bataille-tirs`).
// Devine mon dessin : voir dessin.js (parties `kind: 'dessin'`, manches `dessin-manche`, feuilles `dessin-feuille`) ; cet onglet l'affiche et le relie à la bulle.
// Jeux en temps réel (duel.js : plein écran, horloge commune, positions en direct) : air hockey (air.js), parcours (course.js), jeu de plateau (party.js + mini-*.js).
// Collection `msgs` : messages et réactions d'un match → { g (match), who, t (texte), e (1 = un emoji seul) }.
import { store, uid } from './sync.js';
import { createDessin, DESSIN } from './dessin.js';
import { createBataille, BATAILLE } from './bataille.js';
import { createBlocus, BLOCUS } from './blocus.js';
import { createPaysville, PAYSVILLE } from './paysville.js';
import { createDuel } from './duel.js';
import { createAir, AIR } from './air.js';
import { createCourse, COURSE } from './course.js';
import { createParty, PARTY, titre, details } from './party.js';

const MAX_ERR = 8;
const KEYS = ['AZERTYUIOP', 'QSDFGHJKLM', 'WXCVBN'];
const CATS = [
  { id: 'bouffe', e: '🍽️', l: 'Bouffe', w: ['PIZZA', 'RACLETTE', 'CROISSANT', 'SUSHI', 'LASAGNES', 'GAUFRE', 'FRITES', 'TIRAMISU', 'CAMEMBERT', 'SPECULOOS', 'CHOUQUETTE', 'FONDUE'] },
  { id: 'animal', e: '🐾', l: 'Animal', w: ['GIRAFE', 'KANGOUROU', 'HIPPOPOTAME', 'PINGOUIN', 'PAPILLON', 'DAUPHIN', 'HERISSON', 'PARESSEUX', 'FLAMANT ROSE', 'CROCODILE'] },
  { id: 'lieu', e: '📍', l: 'Lieu', w: ['BRUXELLES', 'SANTORIN', 'TOUR EIFFEL', 'LAPONIE', 'BARCELONE', 'VENISE', 'ATOMIUM', 'NEW YORK', 'MONTAGNE'] },
  { id: 'film', e: '🎬', l: 'Film', w: ['TITANIC', 'LE ROI LION', 'SHREK', 'HARRY POTTER', 'RATATOUILLE', 'AVATAR', 'LA REINE DES NEIGES', 'INTOUCHABLES'] },
  { id: 'objet', e: '🧸', l: 'Objet', w: ['PARAPLUIE', 'TROTTINETTE', 'TELECOMMANDE', 'CHAUSSETTE', 'ASPIRATEUR', 'BROSSE A DENTS', 'LAMPADAIRE'] },
  { id: 'nous', e: '💜', l: 'Nous', w: ['CALIN', 'BISOU', 'PROUT', 'SIESTE', 'LUNE DE MIEL', 'PLAID', 'NETFLIX', 'DOIGT DANS LE NEZ', 'PETIT DEJ AU LIT'] },
];
const REACTIONS = ['😂', '😱', '🤔', '🔥', '😘', '🙈', '👏', '💀'];
const SAY = {
  guess: ['Un indice ? 🙏', 'Trop dur 😩', "Je l'ai ! 😎", "C'est quoi ce mot 😂"],
  watch: ['Tu chauffes 🔥', 'Tu refroidis 🥶', 'Presque ! 🤏', 'Hahaha 😂', 'Allez ! 💪'],
  dessin: ["C'est quoi ça 😂", 'Joli ! 🎨', 'Un indice ? 🙏', 'Trop fort 😍', 'Picasso 👨‍🎨'],
  bataille: ['Raté ! 😜', 'Aïe 😱', 'Coulé 💥', 'Tu triches 🤨', 'Pitié 🙏'],
  blocus: ['Bien joué 👏', 'Tu me coinces 😤', 'Hop, bloqué 😈', 'Pas sympa 🙃', 'Ça chauffe 🔥'],
  air: ['Trop lent 😜', 'La chance 🙄', 'But !! 🥅', 'Revanche ! 😤', 'Aïe 😱'],
  course: ['Banane ! 🍌', 'Attends-moi 😩', 'Trop facile 😎', 'Tu triches 🤨', 'Revanche ! 😤'],
  party: ['Mon étoile ⭐', 'Voleur 😤', 'La chance 🙄', 'Encore un tour ! 🎲', 'Haha 😂'],
  paysville: ['Ça existe pas ça 😂', 'Je sèche 😩', 'Trop facile 😎', 'Tu triches 🤨', 'Bien trouvé 👏'],
};
const GAMES = [
  { ...PARTY, e: '🎲', live: 1 },
  { ...AIR, e: '🏒', live: 1 },
  { ...COURSE, e: '🏃', live: 1 },
  { id: 'pendu', name: 'Pendu', d: 'Un mot à deviner, lettre par lettre', c1: '#7c5cff', c2: '#ff5c8a' },
  { ...DESSIN, e: '🎨' },
  { ...BATAILLE, e: '🚢' },
  { ...BLOCUS, e: '🧩' },
  { ...PAYSVILLE, e: '🌍' },
];
const KIND_NAME = { pendu: 'au Pendu', dessin: 'à Devine mon dessin', bataille: 'à la bataille navale', blocus: 'à Blocus', paysville: 'à Pays-ville', air: 'à l\'air hockey', course: 'à la course folle', party: 'à la Duo Party' };

// Le mot n'est pas écrit en clair dans le fichier partagé (un simple coup d'œil ne le dévoile pas).
const enc = s => btoa(unescape(encodeURIComponent(s))).split('').reverse().join('');
const dec = s => { try { return decodeURIComponent(escape(atob(String(s || '').split('').reverse().join('')))); } catch { return ''; } };
// Majuscules sans accents ; on garde les lettres, les espaces, les tirets et les apostrophes.
export const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
  .replace(/Œ/g, 'OE').replace(/Æ/g, 'AE').replace(/[’`]/g, "'").replace(/[^A-Z '-]/g, '').replace(/\s+/g, ' ').trim();
const lettersOf = w => new Set(w.replace(/[^A-Z]/g, ''));
const catOf = id => CATS.find(c => c.id === id);
const plural = (n, s, p = s + 's') => `${n} ${n > 1 ? p : s}`;

export function stateOf(r) {
  const w = dec(r.w), g = r.g || '', need = lettersOf(w);
  const errs = [...g].filter(c => !need.has(c)).length;
  return { w, g, need, errs, left: Math.max(0, MAX_ERR - errs), found: need.size > 0 && [...need].every(c => g.includes(c)) };
}

// Le dessin : potence (4 traits) puis bonhomme (4 traits) ; 8 erreurs = perdu.
const PARTS = [
  '<path d="M14 158 Q70 148 126 158"/>',
  '<path d="M44 156 V16"/>',
  '<path d="M36 16 H136 M44 44 L72 16"/>',
  '<path d="M132 16 V38"/>',
  '<circle cx="132" cy="53" r="15"/>',
  '<path d="M132 68 V110"/>',
  '<path d="M132 80 L112 99 M132 80 L152 99"/>',
  '<path d="M132 110 L116 139 M132 110 L148 139"/>',
].map(p => p.replace(/^<(\w+) /, '<$1 pathLength="1" '));

function hangman(errs, fresh, st) {
  const face = errs < 5 ? '' : st === 'lost'
    ? '<path class="face" d="M124 47 l5 5 m0 -5 l-5 5 M135 47 l5 5 m0 -5 l-5 5 M126 61 H138"/>'
    : `<g class="face"><circle cx="127" cy="50" r="1.8"/><circle cx="137" cy="50" r="1.8"/><path d="${st === 'won' ? 'M124 56 Q132 65 140 56' : errs >= 7 ? 'M126 61 Q132 56 138 61' : 'M126 58 Q132 62 138 58'}"/></g>`;
  return `<svg class="jx-hang ${st}" viewBox="0 0 170 168" aria-hidden="true">
    <defs><linearGradient id="jxGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c5cff"/><stop offset="1" stop-color="#ff5c8a"/></linearGradient></defs>
    <g class="ghost">${PARTS.join('')}</g>
    ${PARTS.slice(0, errs).map((p, i) => `<g class="part ${i < 4 ? 'gal' : 'fig'} ${i === errs - 1 && fresh ? 'new' : ''}">${p}</g>`).join('')}
    ${face}${st === 'won' ? '<text x="150" y="40" class="yay">🎉</text>' : ''}
  </svg>`;
}
const MINI = `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M8 58 H40 M16 58 V8 H44 V16 M16 20 L26 8"/><circle cx="44" cy="22" r="6"/><path d="M44 28 V42 M44 32 L37 38 M44 32 L51 38 M44 42 L38 52 M44 42 L50 52"/></svg>`;

export function createJeux(ui) {
  const { $, $$, esc, ic, av, me, other, nameOf, openSheet, toast, haptic, shake, confetti, reducedMotion } = ui;
  let built = false, open = null, chatOpen = false, lastSig = '';
  let known = null, knownMsgs = null;
  const lastG = {}, lastSt = {}, lastDone = {}, lastLen = {};
  let shakeNext = false, dsOpen = null;
  const alerts = []; // alertes « Rejoindre », « Jouer »… : elles s'effacent dès qu'on ouvre un match
  const api = { ...ui, store, uid, open: id => { ui.goJeux(); openGame(id); }, back: () => goHome() };
  api.onWait = g => { // l'autre a ouvert l'écran de jeu et m'attend
    const m = store.get('games', g);
    if (!m || m.deleted || !EXT[m.kind] || (onTab() && open === g)) return;
    haptic([10, 50, 10]); alerts.push(toast(`${EXT[m.kind].e} ${nameOf(other(me()))} t'attend pour jouer !`, { action: 'Rejoindre', onAction: () => { ui.goJeux(); openGame(g); }, ms: 9000 }));
  };
  api.duel = createDuel(api);
  const dessin = createDessin(api);
  /** Jeux qui dessinent eux-mêmes leur écran : cet onglet gère l'invitation, la barre du haut et la bulle. */
  const EXT = {
    dessin: { mod: dessin, e: '🎨', short: 'Dessin', unit: 'manches',
      rules: 'Chacun choisit le thème à son tour, vous dessinez en même temps (1 minute chacun), puis chacun devine le dessin de l\'autre.' },
    bataille: { mod: createBataille(api), e: '🚢', short: 'Bataille', unit: 'parties',
      rules: 'Chacun place sa flotte en secret, puis vous tirez chacun votre tour : touché, on rejoue. Le premier qui coule toute la flotte de l\'autre gagne la partie.' },
    blocus: { mod: createBlocus(api), e: '🧩', short: 'Blocus', unit: 'parties',
      rules: 'Chacun pose ses 21 pièces à son tour : elles doivent toucher les tiennes par un coin, jamais par un côté. Celui qui garde le moins de cases gagne la partie.' },
    paysville: { mod: createPaysville(api), e: '🌍', short: 'Pays-ville', unit: 'manches',
      rules: 'Chacun choisit la lettre et les thèmes à son tour. Vous remplissez votre feuille en même temps (2 minutes chacun), puis chacun vérifie les réponses de l\'autre.' },
  };
  Object.assign(EXT, {
    air: { mod: createAir(api), e: '🏒', short: 'Air hockey', unit: 'buts',
      rules: 'Vous jouez en même temps, chacun de son côté de la table. Fais glisser ta palette avec le doigt et marque dans le but d\'en face.' },
    course: { mod: createCourse(api), e: '🏃', short: 'Course', unit: 'courses',
      rules: 'Vous courez en même temps sur la même piste. Évite les obstacles, ramasse les cadeaux et fais des crasses à l\'autre.' },
    party: { mod: createParty(api), e: '🎲', short: 'Duo Party', unit: 'tours', plus: m => `<p><b>${details(m)}</b></p>`,
      rules: 'Lancez le dé, avancez sur le plateau, gagnez des pièces aux mini-jeux et récupérez le plus d\'étoiles.' },
  });
  const seen = JSON.parse(localStorage.getItem('duo:jx-seen') || '{}');
  const markSeen = id => { seen[id] = Date.now(); localStorage.setItem('duo:jx-seen', JSON.stringify(seen)); };

  const unitOf = m => { const n = m.rounds || 2, u = EXT[m.kind]?.unit || 'manches'; return `${n} ${n > 1 ? u : u.replace(/s$/, '')}`; };
  const involved = r => r.by === me() || r.to === me() || r.dr === me() || r.gu === me();
  const matches = () => store.list('games').filter(r => (r.kind === 'pendu' || EXT[r.kind]) && involved(r)).sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0));
  const roundsOf = id => store.list('games').filter(r => r.kind === 'pendu-manche' && r.m === id).sort((x, y) => x.n - y.n);
  const msgsOf = id => store.list('msgs').filter(m => m.g === id).sort((x, y) => (x.createdAt || 0) - (y.createdAt || 0));
  const unread = id => msgsOf(id).filter(m => m.who !== me() && (m.createdAt || 0) > (seen[id] || 0)).length;
  const onTab = () => ui.tab() === 'jeux';
  const ended = r => r.st === 'won' || r.st === 'lost';

  /** Où en est un match : manches jouées, points, à qui de jouer. Aux manches impaires, c'est celui qui a invité qui choisit le mot. */
  function sum(m) {
    const rs = roundsOf(m.id), N = m.rounds || 2, score = { a: 0, b: 0 };
    let finished = 0;
    for (const r of rs) if (ended(r)) { finished++; score[r.st === 'won' ? r.to : r.by]++; }
    const done = m.st === 'play' && finished >= N;
    const cur = rs.find(r => r.st === 'play') || null, last = rs[rs.length - 1] || null;
    const n = cur ? cur.n : Math.min(N, finished + 1);
    const setter = done || cur ? null : (n % 2 ? m.by : m.to);
    const winner = done && score.a !== score.b ? (score.a > score.b ? 'a' : 'b') : null; // à égalité de points : égalité
    let line, mine = false;
    if (m.st === 'invite') { mine = m.to === me(); line = mine ? `${nameOf(m.by)} t'invite · ${N} manches` : `En attente de ${nameOf(m.to)}…`; }
    else if (m.st === 'no') line = 'Refusé';
    else if (done) line = winner ? `${nameOf(winner)} gagne ${score[winner]} à ${score[other(winner)]}` : `Égalité ${score.a} à ${score.b}`;
    else if (cur) { mine = cur.to === me(); line = `Manche ${n}/${N} · ${mine ? 'À toi de deviner' : `${nameOf(cur.to)} devine…`}`; }
    else { mine = setter === me(); line = `Manche ${n}/${N} · ${mine ? 'À toi de choisir un mot' : `${nameOf(setter)} choisit un mot…`}`; }
    return { rs, N, n, cur, last, score, finished, done, winner, setter, line, mine };
  }

  /* ================================================================ accueil */
  /** Résumé commun aux jeux : { line, mine (à moi d'agir), done, score }. */
  const info = m => (EXT[m.kind] ? EXT[m.kind].mod.summary(m) : sum(m));
  function homeHTML() {
    const all = matches();
    const invites = all.filter(m => m.st === 'invite' && m.to === me());
    const live = all.filter(m => !invites.includes(m) && m.st !== 'no' && !info(m).done);
    return `
      ${invites.map(m => {
        const r1 = m.kind === 'pendu' && roundsOf(m.id)[0], c = r1 && catOf(r1.cat);
        return `<button type="button" class="jx-inv" data-open="${esc(m.id)}">${av(m.by, 'mid')}<span class="jx-inv-t"><b>${esc(nameOf(m.by))} t'invite ${KIND_NAME[m.kind]}</b><small>${unitOf(m)}${m.kind === 'party' ? ` · ${titre(m)}` : ''}${c ? ` · 1er mot : ${c.e} ${c.l}` : ''}</small></span><span class="jx-go">Rejoindre</span></button>`;
      }).join('')}
      ${live.map(m => {
        const s = info(m), u = unread(m.id), x = EXT[m.kind];
        return `<button type="button" class="jx-live ${s.mine ? 'mine' : ''}" data-open="${esc(m.id)}"><span class="jx-live-art ${x ? 'ds' : ''}">${x ? x.e : MINI}</span><span class="jx-inv-t"><b>${x ? x.short : 'Pendu'} · Toi ${s.score[me()]} – ${s.score[other(me())]} ${esc(nameOf(other(me())))}</b><small>${esc(s.line)}</small></span>${u ? `<span class="jx-u">${u}</span>` : ''}${ic('chev')}</button>`;
      }).join('')}
      ${ui.peer() ? `<div class="jx-here"><i></i>${esc(nameOf(other(me())))} est là : vous jouez en direct</div>` : ''}
      <div class="jx-h">Choisis un jeu</div>
      <div class="jx-grid">${GAMES.map(G => `<button type="button" class="jx-game" data-game="${G.id}" style="--k1:${G.c1};--k2:${G.c2}">${G.live ? '<em class="jx-rt">En direct</em>' : ''}
        <span class="jx-art">${G.e ? `<i>${G.e}</i>` : MINI}</span><b>${G.name}</b><small>${G.d}</small></button>`).join('')}</div>`;
  }

  /* ================================================================ jeux dessinés par leur module (dessin.js, …) */
  function dsBar(m) {
    const s = EXT[m.kind].mod.summary(m);
    const st = m.st === 'invite' ? 'Invitation' : m.st === 'no' ? 'Refusé' : s.done ? 'Terminé' : 'En cours'; // la manche est affichée par le jeu
    return `<div class="jx-bar"><button type="button" class="jx-back" data-back>${ic('back')}Jeux</button><span class="jx-bar-r"><span class="jx-badge ${ui.peer() ? 'peer' : ''}">${m.st === 'play' && !s.done ? '<i></i>' : ''}${ui.peer() && st === 'En cours' ? 'En direct' : st}</span>${m.st === 'no' ? '' : `<button type="button" class="jx-fab" data-chat aria-label="Discuter">💬<b class="jx-unread"></b></button>`}</span></div>`;
  }
  function paintDessin(m) {
    const x = EXT[m.kind];
    if (dsOpen?.id !== m.id) {
      if (dsOpen) dsOpen.mod.cleanup();
      dsOpen = { id: m.id, mod: x.mod };
      $('#jxMain').innerHTML = '<div id="jxHead"></div><div id="jxBody"></div>';
    }
    $('#jxHead').innerHTML = dsBar(m);
    const body = $('#jxBody');
    if (m.st === 'invite' && m.to === me()) {
      body.dataset.own = '1';
      body.innerHTML = `<div class="jx-cta jx-join"><span class="jx-inv-art">${x.e}</span><p><b>${esc(nameOf(m.by))}</b> te défie ${KIND_NAME[m.kind]} en ${unitOf(m)}. ${x.rules}</p>${x.plus?.(m) || ''}
        <button type="button" class="btn primary block" data-join>${x.e} Rejoindre le match</button><button type="button" class="btn ghost block" data-decline>Pas maintenant</button></div>`;
    } else if (m.st === 'no') {
      body.dataset.own = '1';
      body.innerHTML = `<div class="jx-end lose"><b>${esc(nameOf(m.to))} ne peut pas jouer maintenant</b><small>Réessaie un peu plus tard.</small><button type="button" class="btn ghost block" data-back>Retour aux jeux</button></div>`;
    } else {
      if (body.dataset.own) { delete body.dataset.own; body.innerHTML = ''; }
      x.mod.render(body, m);
    }
  }
  function goHome() { open = null; chatOpen = false; lastSig = ''; paint(); }

  /* ================================================================ match */
  function headHTML(m, s) {
    const r = s.cur || s.last;
    const role = w => m.st === 'invite' ? (w === m.by ? 'a choisi le mot' : 'invité') : s.done ? (s.winner === w ? 'gagne 👑' : s.winner ? '' : 'égalité')
      : !s.cur ? (s.setter === w ? 'choisit un mot' : 'attend') : r.by === w ? 'a choisi le mot' : 'devine';
    const st = m.st === 'invite' ? 'Invitation' : m.st === 'no' ? 'Refusé' : s.done ? 'Terminé' : `Manche ${s.n}/${s.N}`;
    const live = !!s.cur && m.st === 'play';
    return `<div class="jx-bar"><button type="button" class="jx-back" data-back>${ic('back')}Jeux</button><span class="jx-bar-r"><span class="jx-badge ${ui.peer() ? 'peer' : ''}">${live ? '<i></i>' : ''}${st}</span>${m.st === 'no' ? '' : `<button type="button" class="jx-fab" data-chat aria-label="Discuter">💬<b class="jx-unread"></b></button>`}</span></div>
      <div class="jx-players">
        ${[m.by, m.to].map((w, i) => `<div class="jx-pl ${i ? 'right' : ''}" data-pl="${w}">${av(w, 'mid')}<span><b>${esc(nameOf(w))}</b><small>${role(w)}</small></span>${m.st === 'play' ? `<em class="jx-pts">${s.score[w]}</em>` : ''}</div>`).join('')}
      </div>
      ${m.st === 'play' ? `<div class="jx-steps" aria-hidden="true">${Array.from({ length: s.N }, (_, i) => { const x = s.rs[i]; return `<i class="${x && ended(x) ? `av-${x.st === 'won' ? x.to : x.by}` : i + 1 === s.n && !s.done ? 'now' : ''}"></i>`; }).join('')}</div>` : ''}`;
  }

  function boardHTML(r, iGuess) {
    const s = stateOf(r), c = catOf(r.cat), end = ended(r);
    const prev = lastG[r.id], fresh = prev !== undefined ? [...s.g.slice(prev.length)] : [];
    const freshErr = fresh.some(L => !s.need.has(L));
    const tiles = s.w.split(' ').map(word => `<span class="jx-w">${[...word].map(L => {
      if (!/[A-Z]/.test(L)) return `<span class="jx-t sym">${esc(L)}</span>`;
      const got = s.g.includes(L), show = got || !iGuess || end;
      return `<span class="jx-t ${got ? 'on' : end ? 'miss' : !iGuess ? 'ghost' : ''} ${got && fresh.includes(L) ? 'flip' : ''}">${show ? L : ''}</span>`;
    }).join('')}</span>`).join('');
    const board = `<div class="ncard jx-board ${freshErr ? 'hurt' : ''}">
        ${c || r.hint ? `<div class="jx-hint">${c ? `<span>${c.e} ${c.l}</span>` : ''}${r.hint ? `<em>« ${esc(r.hint)} »</em>` : ''}</div>` : ''}
        ${hangman(s.errs, freshErr, r.st)}
        <div class="jx-lives">${Array.from({ length: MAX_ERR }, (_, i) => `<i class="${i < s.left ? 'on' : ''} ${freshErr && i === s.left ? 'lost' : ''}">${ic('heart')}</i>`).join('')}<small>${plural(s.left, 'vie')}</small></div>
        <div class="jx-word" style="--n:${Math.max(...s.w.split(' ').map(x => x.length))}">${tiles}</div>
      </div>`;
    const keys = KEYS.map(row => `<div class="jx-row">${[...row].map(L => {
      const used = s.g.includes(L);
      return `<button type="button" class="jx-key ${used ? (s.need.has(L) ? 'ok' : 'ko') : ''} ${fresh.includes(L) ? 'pop' : ''}" data-key="${L}" ${used || !iGuess || r.st !== 'play' ? 'disabled' : ''}>${L}</button>`;
    }).join('')}</div>`).join('');
    return { board, keys, s };
  }

  function bodyHTML(m, s) {
    if (m.st === 'no') return `<div class="jx-end lose"><b>${esc(nameOf(m.to))} ne peut pas jouer maintenant</b><small>Réessaie un peu plus tard.</small><button type="button" class="btn ghost block" data-back>Retour aux jeux</button></div>`;
    const r = s.cur || s.last;
    if (!r) return '';
    const iGuess = r.to === me(), { board, keys, s: rs } = boardHTML(r, iGuess);
    if (m.st === 'invite') return board + (m.to === me()
      ? `<div class="jx-cta"><p><b>${esc(nameOf(m.by))}</b> te défie en <b>${s.N} manches</b> et a déjà choisi le premier mot. À chaque manche, vous échangez les rôles.</p>
        <button type="button" class="btn primary block" data-join>🎮 Rejoindre le match</button><button type="button" class="btn ghost block" data-decline>Pas maintenant</button></div>`
      : `<div class="jx-cta wait"><p><span class="jx-dots"><i></i><i></i><i></i></span>En attente de <b>${esc(nameOf(m.to))}</b>… ${ui.peer() ? "L'invitation est déjà à son écran." : 'Une notification lui est partie.'}</p>
        <div class="jx-two"><button type="button" class="btn ghost sm" data-ping>🔔 Relancer</button><button type="button" class="btn ghost sm danger" data-cancel>Annuler le match</button></div></div>`);
    if (r.st === 'play') return board + `<div class="jx-kb ${iGuess ? '' : 'watch'}">${keys}</div>${iGuess ? '' : `<p class="jx-note">👀 Tu regardes ${esc(nameOf(r.to))} jouer en direct</p>`}`;
    // manche terminée
    const pt = r.st === 'won' ? r.to : r.by;
    const head = r.st === 'won' ? (iGuess ? '🎉 Trouvé !' : `😤 ${esc(nameOf(r.to))} a trouvé ton mot`) : (iGuess ? `💀 Raté, c'était ${esc(rs.w)}` : `😈 ${esc(nameOf(r.to))} n'a pas trouvé`);
    const point = `${r.st === 'won' ? plural(rs.errs, 'erreur') + ' · ' : ''}+1 point pour ${pt === me() ? 'toi' : esc(nameOf(pt))}`;
    if (s.done) {
      const how = s.winner && `${s.score[s.winner]} à ${s.score[other(s.winner)]}`;
      const t = s.winner ? (s.winner === me() ? `🏆 Tu gagnes ${how} !` : `${esc(nameOf(s.winner))} gagne ${how}`) : `🤝 Égalité ${s.score.a} à ${s.score.b}`;
      const why = `Match en ${s.N} manches terminé`;
      return board + `<p class="jx-note">${head} · ${point}</p><div class="jx-end ${s.winner === me() ? 'win' : 'lose'}"><b>${t}</b><small>${why}</small>
        <button type="button" class="btn primary block" data-again>🔁 Revanche</button><button type="button" class="btn ghost block" data-back>Retour aux jeux</button></div>`;
    }
    return board + `<div class="jx-end ${pt === me() ? 'win' : 'lose'}"><b>${head}</b><small>${point}</small>${s.setter === me()
      ? `<button type="button" class="btn primary block" data-word>✏️ Manche ${s.n} : à toi de choisir un mot</button>`
      : `<p class="jx-note"><span class="jx-dots"><i></i><i></i><i></i></span>${esc(nameOf(s.setter))} choisit un mot pour la manche ${s.n}…</p>`}</div>`;
  }

  /* ================================================================ bulle de discussion */
  function paintChat() {
    const fab = $('#jxMain .jx-fab'), panel = $('#jxChat');
    const m = open && store.get('games', open);
    if (!fab || !m) { panel.hidden = true; chatOpen = false; return paintBadge(); }
    if (chatOpen) markSeen(open);
    const u = chatOpen ? 0 : unread(open);
    $('.jx-unread', fab).textContent = u || '';
    fab.classList.toggle('on', chatOpen);
    panel.hidden = !chatOpen;
    const list = msgsOf(open).slice(-40);
    $('#jxThread').innerHTML = list.length ? list.map(x => `<div class="jx-msg ${x.who === me() ? 'me' : ''} ${x.e ? 'emo' : ''}">${esc(x.t)}</div>`).join('')
      : `<p class="jx-empty">Chambrez-vous ici pendant le match 😏</p>`;
    $('#jxThread').scrollTop = 1e6;
    const r = m.kind === 'pendu' && sum(m).cur;
    $('#jxSays').innerHTML = SAY[EXT[m.kind] ? m.kind : r && r.to === me() ? 'guess' : 'watch'].map(t => `<button type="button" data-say="${esc(t)}">${esc(t)}</button>`).join('');
    paintBadge();
  }
  function send(t, e = 0) {
    if (!open || !t) return;
    store.upsert('msgs', { id: uid(), g: open, who: me(), t, e });
    haptic(6);
    if (e) burst(t); else bubble(me(), t);
  }
  /** Une réaction s'envole sur tout l'écran. */
  function burst(e) {
    if (reducedMotion()) return;
    const fx = $('#jxFx');
    for (let i = 0; i < 9; i++) {
      const s = document.createElement('span');
      s.textContent = e;
      fx.appendChild(s);
      const x = 20 + Math.random() * 60, dx = (Math.random() - .5) * 120, rot = (Math.random() - .5) * 70, sc = .8 + Math.random() * .9;
      s.style.left = x + '%';
      s.animate([
        { transform: `translate(-50%, 0) scale(${sc * .4}) rotate(0deg)`, opacity: 0 },
        { opacity: 1, offset: .15 },
        { transform: `translate(calc(-50% + ${dx}px), -62vh) scale(${sc}) rotate(${rot}deg)`, opacity: 0 },
      ], { duration: 1700 + Math.random() * 900, delay: i * 70, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'backwards' }).onfinish = () => s.remove();
    }
  }
  /** Un message apparaît dans une bulle sous la personne qui l'envoie. */
  function bubble(who, t) {
    const pl = $(`.jx-pl[data-pl="${who}"]`) || $(`#jxBody .ds-sc.p-${who}, #jxBody .bn-sc.p-${who}`);
    if (!pl) return;
    pl.classList.add('jx-anchor');
    pl.querySelector('.jx-say')?.remove();
    const b = document.createElement('span');
    b.className = 'jx-say';
    b.textContent = t;
    pl.appendChild(b);
    setTimeout(() => { b.classList.add('out'); setTimeout(() => b.remove(), 300); }, 3600);
  }

  /* ================================================================ actions */
  function openGame(id) { while (alerts.length) alerts.pop()(); open = id; chatOpen = false; lastSig = ''; paint(); window.scrollTo({ top: 0 }); }
  function guess(L) {
    const m = store.get('games', open), r = m && sum(m).cur;
    if (!r || m.st !== 'play' || r.to !== me() || (r.g || '').includes(L)) return;
    const g = (r.g || '') + L, s = stateOf({ ...r, g });
    const st = s.found ? 'won' : s.errs >= MAX_ERR ? 'lost' : 'play';
    const ok = s.need.has(L);
    haptic(ok ? 8 : [14, 40, 14]);
    if (!ok) shakeNext = true;
    store.upsert('games', { id: r.id, g, st, ...(st !== 'play' ? { endAt: Date.now() } : {}) }, { notify: st !== 'play' });
  }

  /** Feuille « choisis un mot » : pour un nouveau match (avec le nombre de manches) ou pour la manche suivante. */
  function wordSheet(m = null, rounds = 4) {
    const to = other(me());
    const s = m && sum(m);
    let cat = '', hidden = true;
    openSheet(`<div class="sheet-head"><h3>${m ? `Manche ${s.n} sur ${s.N}` : 'Nouveau match'}</h3><button class="icon-btn sm" data-close aria-label="Fermer">${ic('close')}</button></div>
      ${m ? '' : `<div class="field-label">Nombre de manches</div><div class="jx-cats jx-rounds">${[2, 4, 6].map(n => `<button type="button" data-rounds="${n}" class="${n === rounds ? 'on' : ''}">${n} manches</button>`).join('')}</div>
      <p class="jx-sub">Chacun choisit un mot à son tour : les rôles s'inversent à chaque manche.</p>`}
      <p class="jx-lead">${av(to, 'mid')}<span>Choisis un mot que <b>${esc(nameOf(to))}</b> devra deviner.</span></p>
      <div class="jx-secret"><input class="field hide" id="jxWord" maxlength="24" placeholder="Ton mot secret" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" aria-label="Mot secret">
        <button type="button" class="icon-btn sm" id="jxEye" aria-label="Afficher le mot">👁️</button></div>
      <div class="jx-prev" id="jxPrev"></div>
      <button type="button" class="jx-dice" id="jxDice">🎲 Un mot au hasard</button>
      <div class="field-label">Indice</div>
      <div class="jx-cats">${CATS.map(c => `<button type="button" data-cat="${c.id}">${c.e} ${c.l}</button>`).join('')}</div>
      <input class="field" id="jxHint" maxlength="40" placeholder="Un petit indice en plus (facultatif)" aria-label="Indice">
      <div class="sheet-actions"><button class="btn primary" data-go>${m ? `✏️ Envoyer à ${esc(nameOf(to))}` : `🎮 Inviter ${esc(nameOf(to))}`}</button></div>`, {
      onMount(sheet, close) {
        const word = $('#jxWord', sheet);
        const paintPrev = () => {
          const w = norm(word.value), n = w.replace(/[^A-Z]/g, '').length;
          $('#jxPrev', sheet).innerHTML = n ? `<span class="jx-word mini">${w.split(' ').map(x => `<span class="jx-w">${[...x].map(L => `<span class="jx-t ${/[A-Z]/.test(L) ? '' : 'sym'}">${/[A-Z]/.test(L) ? '' : esc(L)}</span>`).join('')}</span>`).join('')}</span><small>${esc(nameOf(to))} verra ${plural(n, 'case')}</small>` : '';
        };
        const setCat = id => { cat = id; $$('[data-cat]', sheet).forEach(b => b.classList.toggle('on', b.dataset.cat === id)); };
        word.addEventListener('input', paintPrev);
        $('#jxEye', sheet).addEventListener('click', () => { hidden = !hidden; word.classList.toggle('hide', hidden); haptic(5); });
        $('#jxDice', sheet).addEventListener('click', () => {
          const pool = cat ? [catOf(cat)] : CATS, c = pool[Math.floor(Math.random() * pool.length)];
          word.value = c.w[Math.floor(Math.random() * c.w.length)];
          setCat(c.id); hidden = false; word.classList.remove('hide'); paintPrev(); haptic(8);
        });
        sheet.addEventListener('click', e => {
          const b = e.target.closest('[data-cat]');
          if (b) { haptic(5); setCat(cat === b.dataset.cat ? '' : b.dataset.cat); }
          const n = e.target.closest('[data-rounds]');
          if (n) { haptic(5); rounds = +n.dataset.rounds; $$('[data-rounds]', sheet).forEach(x => x.classList.toggle('on', x === n)); }
        });
        $('[data-go]', sheet).addEventListener('click', () => {
          const w = norm(word.value);
          if (lettersOf(w).size < 2 || w.replace(/[^A-Z]/g, '').length < 3) { shake(word); toast('Un mot d’au moins 3 lettres'); word.focus(); return; }
          const round = { kind: 'pendu-manche', by: me(), to, w: enc(w), cat, hint: $('#jxHint', sheet).value.trim(), st: 'play', g: '' };
          let id = m?.id;
          if (m) {
            const cur = store.get('games', m.id);
            if (!cur || sum(cur).setter !== me()) { close(); return toast('Cette manche a déjà commencé'); }
            store.upsert('games', { ...round, id: `${m.id}|${s.n}`, m: m.id, n: s.n }, { notify: true });
            toast(`✏️ Mot envoyé à ${nameOf(to)}`);
          } else {
            id = uid();
            store.upsert('games', { id, kind: 'pendu', by: me(), to, rounds, st: 'invite' }, { notify: true });
            store.upsert('games', { ...round, id: `${id}|1`, m: id, n: 1 });
            toast(`Invitation envoyée à ${nameOf(to)} 🎮`);
          }
          haptic([8, 40, 8]); close();
          ui.goJeux(); openGame(id);
        });
        setTimeout(() => word.focus(), 350);
      },
    });
  }

  /* ================================================================ construction */
  function build() {
    built = true;
    const v = $('#view-jeux');
    v.innerHTML = `<div id="jxMain"></div>
      <div class="jx-chat" id="jxChat" hidden>
        <div class="jx-chat-head"><b>💬 Pendant le match</b><button type="button" class="icon-btn sm" data-chat aria-label="Fermer">${ic('close')}</button></div>
        <div class="jx-thread" id="jxThread"></div>
        <div class="jx-reacts">${REACTIONS.map(e => `<button type="button" data-react="${e}">${e}</button>`).join('')}</div>
        <div class="jx-says" id="jxSays"></div>
        <form class="jx-send" id="jxSend" autocomplete="off"><input id="jxText" maxlength="80" placeholder="Écris un message…" enterkeyhint="send" aria-label="Message"><button aria-label="Envoyer">${ic('arrow')}</button></form>
      </div>
      <div class="jx-fx" id="jxFx" aria-hidden="true"></div>`;
    v.addEventListener('click', e => {
      const t = e.target;
      const body = t.closest('#jxBody');
      if (body && !body.dataset.own) return; // écran du jeu : son module s'en occupe
      const k = t.closest('[data-key]'); if (k) return guess(k.dataset.key);
      const o = t.closest('[data-open]'); if (o) { haptic(5); return openGame(o.dataset.open); }
      const gm = t.closest('[data-game]');
      if (gm) { haptic(6); return gm.dataset.game === 'pendu' ? wordSheet() : EXT[gm.dataset.game]?.mod.newGame(); }
      if (t.closest('[data-back]')) { haptic(5); return goHome(); }
      if (t.closest('[data-join]')) { haptic([8, 40, 8]); return store.upsert('games', { id: open, st: 'play' }, { notify: true }); }
      if (t.closest('[data-decline]')) { store.upsert('games', { id: open, st: 'no' }, { notify: true }); open = null; lastSig = ''; return paint(); }
      if (t.closest('[data-ping]')) { store.upsert('games', { id: open, ping: Date.now() }, { notify: true }); haptic(8); return toast(`🔔 Relance envoyée à ${nameOf(other(me()))}`); }
      if (t.closest('[data-cancel]')) { store.removeMany('games', [open, ...roundsOf(open).map(r => r.id)]); open = null; lastSig = ''; paint(); return toast('Match annulé'); }
      if (t.closest('[data-word]')) { haptic(6); return wordSheet(store.get('games', open)); }
      if (t.closest('[data-again]')) { haptic(6); return wordSheet(null, store.get('games', open)?.rounds || 4); }
      if (t.closest('[data-chat]')) { haptic(5); chatOpen = !chatOpen; paintChat(); if (chatOpen) setTimeout(() => $('#jxText').focus({ preventScroll: true }), 50); return; }
      const re = t.closest('[data-react]'); if (re) return send(re.dataset.react, 1);
      const sa = t.closest('[data-say]'); if (sa) return send(sa.dataset.say);
    });
    $('#jxSend').addEventListener('submit', e => {
      e.preventDefault();
      const i = $('#jxText'), t = i.value.trim();
      if (!t) return;
      i.value = ''; send(t);
    });
  }

  function paint() {
    const m = open && store.get('games', open);
    if (open && (!m || m.deleted)) open = null;
    if (open && EXT[m.kind]) { paintDessin(m); return paintChat(); }
    if (dsOpen) { dsOpen.mod.cleanup(); dsOpen = null; }
    if (open) {
      const s = sum(m);
      $('#jxMain').innerHTML = headHTML(m, s) + bodyHTML(m, s);
      for (const r of s.rs) lastG[r.id] = r.g || '';
    } else $('#jxMain').innerHTML = homeHTML();
    if (shakeNext) { shakeNext = false; const b = $('.jx-board'); if (b) shake(b); }
    paintChat();
  }

  /* ================================================================ arrivées de l'autre */
  function incoming() {
    const toast = (msg, o) => { const kill = ui.toast(msg, o); if (o?.action) alerts.push(kill); };
    const recs = store.list('games'), msgs = store.list('msgs'); // les données ne concernent que vous deux
    if (!known) {
      known = new Set(recs.map(r => r.id)); knownMsgs = new Set(msgs.map(x => x.id));
      for (const r of recs) { lastSt[r.id] = r.st; lastLen[r.id] = (r.s || r.c || '').length; }
      for (const m of matches()) if (m.kind === 'pendu') lastDone[m.id] = sum(m).done;
      return;
    }
    for (const r of recs) {
      const was = lastSt[r.id]; lastSt[r.id] = r.st;
      const wasLen = lastLen[r.id] || 0; lastLen[r.id] = (r.s || r.c || '').length;
      const isNew = !known.has(r.id); known.add(r.id);
      const mid = r.kind === 'pendu' || EXT[r.kind] ? r.id : r.m || r.g, viewing = onTab() && open === mid, go = () => { ui.goJeux(); openGame(mid); };
      // manche que je viens de gagner (en devinant, ou parce que l'autre n'a pas trouvé mon mot)
      if (r.kind === 'pendu-manche' && was === 'play' && ended(r) && viewing && (r.st === 'won' ? r.to : r.by) === me()) confetti();
      if (r.eb === me()) continue;
      if (EXT[r.kind]) {
        const e = EXT[r.kind].e;
        if (isNew && r.st === 'invite') { haptic([10, 50, 10]); if (!viewing) toast(`${e} ${nameOf(r.by)} te défie ${KIND_NAME[r.kind]}`, { action: 'Rejoindre', onAction: go, ms: 9000 }); }
        else if (was === 'invite' && r.st === 'play' && !viewing) toast(`${e} ${nameOf(r.to)} a rejoint le match`, { action: 'Voir', onAction: go, ms: 7000 });
        else if (was === 'invite' && r.st === 'no' && !viewing) toast(`${nameOf(r.to)} ne peut pas jouer maintenant`);
        else if (was === 'play' && r.st === 'done' && !viewing) toast(`🏁 Match terminé : ${EXT[r.kind].short}`, { action: 'Voir', onAction: go });
      } else if (r.kind === 'dessin-manche') {
        if (isNew && r.ch && r.ch !== me()) { haptic([10, 50, 10]); if (!viewing) toast(`🎨 ${nameOf(r.ch)} a choisi le thème : à toi de dessiner !`, { action: 'Dessiner', onAction: go, ms: 9000 }); }
      } else if (r.kind === 'dessin-feuille') {
        if (was !== 'guess' && r.st === 'guess' && r.gu === me()) { haptic([10, 50, 10]); if (!viewing) toast(`🎨 ${nameOf(r.dr)} t'a envoyé son dessin`, { action: 'Deviner', onAction: go, ms: 9000 }); }
      } else if (r.kind === 'pendu') {
        if (isNew && r.st === 'invite') { haptic([10, 50, 10]); if (!viewing) toast(`🎮 ${nameOf(r.by)} te défie au Pendu`, { action: 'Rejoindre', onAction: go, ms: 9000 }); }
        else if (was === 'invite' && r.st === 'play' && !viewing) toast(`🎮 ${nameOf(r.to)} a rejoint le match`, { action: 'Regarder', onAction: go, ms: 7000 });
        else if (was === 'invite' && r.st === 'no' && !viewing) toast(`${nameOf(r.to)} ne peut pas jouer maintenant`);
      } else if (r.kind === 'bataille-flotte') {
        const mine = store.get('games', `${r.g}|${r.n}|${me()}`);
        if (isNew && r.ready && r.w !== me() && !viewing) toast(mine?.ready ? `⚓ ${nameOf(r.w)} a placé sa flotte : la bataille commence !` : `⚓ ${nameOf(r.w)} a placé sa flotte`, { action: 'Jouer', onAction: go, ms: 9000 });
      } else if (r.kind === 'bataille-tirs') {
        if ((r.s || '').length > wasLen && r.w !== me() && !viewing) {
          if (r.sank) toast(`💥 ${nameOf(r.w)} a coulé toute ta flotte`, { action: 'Voir', onAction: go, ms: 9000 });
          else if (r.miss) { haptic([10, 50, 10]); toast(`🎯 ${nameOf(r.w)} a raté : à toi de tirer !`, { action: 'Tirer', onAction: go, ms: 9000 }); }
        }
      } else if (r.kind === 'blocus-coups') {
        if ((r.c || '').length > wasLen && r.nx === me() && !viewing) { haptic([10, 50, 10]); toast(r.fin ? `🧩 Partie ${r.n} terminée : à toi de commencer la suivante !` : `🧩 ${nameOf(r.w)} a joué : à toi !`, { action: 'Jouer', onAction: go, ms: 9000 }); }
      } else if (r.kind?.startsWith('paysville-')) {
        const g = store.get('games', r.g), x = g?.st === 'play' && !g.deleted && EXT.paysville.mod.summary(g);
        if (!x?.mine || viewing) continue; // seulement si c'est encore à moi de jouer
        const say = (n, msg, action) => { if (x.round.n === n) { haptic([10, 50, 10]); toast(msg, { action, onAction: go, ms: 9000 }); } };
        if (r.kind === 'paysville-manche') { if (isNew && r.ch !== me()) say(r.n, `🌍 ${nameOf(r.ch)} a choisi la lettre : à toi de jouer !`, 'Jouer'); }
        else if (r.kind === 'paysville-feuille') { if (was !== 'sent' && r.st === 'sent' && r.o && r.w !== me()) say(r.n, `📝 ${nameOf(r.w)} a rendu sa feuille : vérifie ses réponses !`, 'Vérifier'); }
        else if (isNew && r.f && r.nx === me()) say(r.n + 1, `✅ ${nameOf(r.w)} a vérifié tes réponses : à toi de choisir la lettre !`, 'Jouer');
      } else if (r.kind !== 'pendu-manche') continue;
      else if (isNew && r.n > 1 && r.to === me()) { haptic([10, 50, 10]); if (!viewing) toast(`✏️ ${nameOf(r.by)} a choisi un mot : à toi de deviner !`, { action: 'Jouer', onAction: go, ms: 9000 }); }
      else if (was === 'play' && ended(r) && !viewing) toast(r.st === 'won' ? `😤 ${nameOf(r.to)} a trouvé ton mot` : `😈 ${nameOf(r.to)} n'a pas trouvé ton mot`, { action: 'Voir', onAction: go });
    }
    for (const m of matches()) {
      if (m.kind !== 'pendu') continue;
      const s = sum(m), was = lastDone[m.id]; lastDone[m.id] = s.done;
      if (was === false && s.done && s.winner === me() && onTab() && open === m.id) setTimeout(confetti, 700);
    }
    for (const x of msgs) {
      if (knownMsgs.has(x.id)) continue;
      knownMsgs.add(x.id);
      if (x.who === me()) continue;
      if (onTab() && open === x.g) { if (x.e) burst(x.t); else if (!chatOpen) bubble(x.who, x.t); haptic(6); }
      else toast(`💬 ${nameOf(x.who)} : ${x.t}`, { action: 'Répondre', ms: 7000, onAction: () => { ui.goJeux(); openGame(x.g); chatOpen = true; paintChat(); } });
    }
  }

  function render() {
    if (!built) build();
    const sig = JSON.stringify([open, ui.peer(), store.list('games').map(r => [r.id, r.updatedAt]), store.list('msgs').length, store.data.meta.updatedAt]);
    if (sig !== lastSig) { lastSig = sig; paint(); }
    incoming();
    paintBadge();
  }
  function paintBadge() {
    $('#badgeJeux').hidden = !matches().some(m => { const s = info(m); return !s.done && m.st !== 'no' && (s.mine || unread(m.id)); });
  }
  return { render };
}
