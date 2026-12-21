// Duo — widget pour l'écran d'accueil de l'iPhone.
// À coller dans l'app gratuite « Scriptable » (App Store), puis à ajouter comme widget.
// Le code de connexion « DUO-… » est gardé dans le trousseau de l'iPhone, jamais dans ce script.

const APP_URL = 'https://jbobel95.github.io/duo/';
const KEY = 'duo-widget';
const fm = FileManager.local();
const CACHE = fm.joinPath(fm.cacheDirectory(), 'duo-widget-cache.json');
// Thèmes : à choisir dans Duo → Réglages → Widget (mêmes couleurs dans app.js et dans l'app Android)
const THEMES = {
  duo: ['#7c5cff', '#ff5c8a', '#ffaa6e'],
  ocean: ['#1b3fa0', '#1a78c2', '#1a9e9a'],
  foret: ['#0f4d33', '#1f7d55', '#5b9440'],
  coucher: ['#6d1b5c', '#d63f5c', '#e8803a'],
  rose: ['#b3175a', '#e2447f', '#ee6c9c'],
  nuit: ['#0c0a18', '#1f1a3a', '#3d3178'],
  ardoise: ['#1f2937', '#3a475a', '#5f6f86'],
  clair: ['#ffffff', '#f8f4ff', '#ece4ff'],
  // à motifs : l'image vient du site de Duo, ces couleurs servent tant qu'elle n'est pas là
  coeurs: ['#b3175a', '#e2447f', '#ff8a7a'],
  chats: ['#4b2fae', '#7a4fe0', '#b06ad9'],
  canards: ['#0f5fa8', '#1583c4', '#22a6b8'],
  dinos: ['#0d4a3a', '#18735a', '#3a9468'],
  pizza: ['#7c1420', '#b52a2a', '#d9582f'],
  fantomes: ['#0c0a18', '#231c46', '#4a3587'],
  peches: ['#a8285e', '#d94f6b', '#ef7f63'],
  crottes: ['#3b2216', '#5e3823', '#8a5a35'],
};
const MOTIFS = ['coeurs', 'chats', 'canards', 'dinos', 'pizza', 'fantomes', 'peches', 'crottes'];
let picture = null;
let colors = THEMES.duo, ink = '#ffffff', WHITE = new Color(ink), SOFT = new Color(ink, 0.78);
function useTheme(id) {
  const light = id === 'clair';
  colors = THEMES[id] || THEMES.duo;
  ink = light ? '#1b1530' : '#ffffff';
  WHITE = new Color(ink);
  SOFT = new Color(ink, light ? 0.62 : 0.78);
}
/** Image du thème à motifs, téléchargée une seule fois puis gardée sur l'iPhone. */
async function loadPicture(id, family) {
  picture = null;
  if (!MOTIFS.includes(id)) return;
  try {
    const name = family === 'small' ? `${id}-petit.jpg` : `${id}.jpg`, file = fm.joinPath(fm.cacheDirectory(), `duo-motif-1-${name}`);
    if (!fm.fileExists(file)) {
      const r = new Request(`${APP_URL}motifs/${name}`);
      r.timeoutInterval = 8;
      const img = await r.loadImage();
      if (r.response.statusCode !== 200) return;
      fm.writeImage(file, img);
    }
    picture = fm.readImage(file);
  } catch (e) { /* hors ligne : seulement les couleurs */ }
}
/** Fond léger des encadrés */
const tint = a => new Color(ink, ink === '#ffffff' ? a : a / 3);
const eur = new Intl.NumberFormat('fr-BE', { style: 'currency', currency: 'EUR' });
const money = c => eur.format((c || 0) / 100);

// ---------- réglages ----------
const readCfg = () => (Keychain.contains(KEY) ? JSON.parse(Keychain.get(KEY)) : null);

async function setup() {
  const a = new Alert();
  a.title = 'Connecter Duo';
  a.message = "Dans Duo : Réglages → « Code pour … » → Copier le code. Puis colle-le ici.";
  a.addTextField('DUO-…', (Pasteboard.paste() || '').trim().startsWith('DUO-') ? Pasteboard.paste().trim() : '');
  a.addAction('Continuer');
  a.addCancelAction('Annuler');
  if ((await a.present()) === -1) return null;
  let o;
  try { o = JSON.parse(Data.fromBase64String(a.textFieldValue(0).trim().replace(/^DUO-/, '')).toRawString()); }
  catch (e) { await info('Code invalide', 'Copie à nouveau le code « DUO-… » depuis Duo.'); return null; }
  const cfg = { repo: o.r, token: o.t, path: o.p || 'data.json' };
  let data;
  try { data = await load(cfg, true); }
  catch (e) { await info('Connexion impossible', String(e.message || e)); return null; }
  const names = (data.meta && data.meta.names) || { a: 'Personne 1', b: 'Personne 2' };
  const w = new Alert();
  w.title = 'Qui utilise cet iPhone ?';
  w.addAction(names.a);
  w.addAction(names.b);
  cfg.me = (await w.presentSheet()) === 0 ? 'a' : 'b';
  Keychain.set(KEY, JSON.stringify(cfg));
  return cfg;
}

async function info(title, msg) {
  const a = new Alert(); a.title = title; a.message = msg; a.addAction('OK'); await a.present();
}

// ---------- données (une vérification sans nouveauté ne compte pas dans la limite GitHub) ----------
async function load(cfg, force) {
  const cache = fm.fileExists(CACHE) ? JSON.parse(fm.readString(CACHE)) : null;
  const r = new Request(`https://api.github.com/repos/${cfg.repo}/contents/${cfg.path}`);
  r.headers = {
    Authorization: `Bearer ${cfg.token}`,
    Accept: 'application/vnd.github.raw+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'Cache-Control': 'no-cache', // l'iPhone garderait sinon la réponse 1 minute en mémoire
  };
  if (cache && cache.etag && !force) r.headers['If-None-Match'] = cache.etag;
  try {
    const body = await r.loadString();
    const st = r.response.statusCode;
    if (st === 304 && cache) return cache.data;
    if (st === 401) throw new Error('Jeton refusé par GitHub (expiré ?). Reconfigure le widget.');
    if (st !== 200) throw new Error(`GitHub a répondu ${st}.`);
    const data = JSON.parse(body);
    const h = r.response.headers || {};
    fm.writeString(CACHE, JSON.stringify({ etag: h.ETag || h.Etag || h.etag || null, data, at: Date.now() }));
    return data;
  } catch (e) {
    if (cache && !force) return cache.data; // hors ligne : on montre la dernière version connue
    throw e;
  }
}

// ---------- envoyer un cœur (ou un autre envoi de l'onglet Nous) ----------
// Pas de bouton dans le widget : un raccourci Apple lance ce script avec un mot (« coeur », « fesses »…), sans rien ouvrir.
// Mêmes envois que POKES dans nous.js ; les mots acceptés sont en minuscules, sans accents.
const SENDS = [
  { id: 'coeur', words: ['coeur', 'cœur'], done: '💜 Cœur envoyé', fail: "Le cœur n'est pas parti" },
  { id: 'nez', words: ['nez'], done: '👃 Doigt dans le nez envoyé', fail: "Le doigt dans le nez n'est pas parti" },
  { id: 'fesses', words: ['fesses', 'fesse'], done: '🍑 Doigt dans les fesses envoyé', fail: "Le doigt dans les fesses n'est pas parti" },
  { id: 'bruyant', words: ['prout', 'bruyant'], done: '💨 Prout bruyant envoyé', fail: "Le prout n'est pas parti" },
  { id: 'silencieux', words: ['discret', 'silencieux'], done: '🤫 Prout silencieux envoyé', fail: "Le prout n'est pas parti" },
];

/** Ajoute un envoi au compteur de ce widget (« a|coeur|w… »), que Duo additionne à ceux des téléphones. */
async function sendHeart(cfg, type = 'coeur') {
  const DEV = KEY + '-id';
  if (!Keychain.contains(DEV)) Keychain.set(DEV, 'w' + UUID.string().slice(0, 8).toLowerCase());
  const dev = Keychain.get(DEV), id = `${cfg.me}|${type}|${dev}`;
  // Lecture toujours fraîche : GitHub autorise l'iPhone à garder la réponse 1 minute, et une version périmée
  // ferait refuser l'envoi (le fichier a changé entre-temps, par exemple pendant un jeu).
  const call = async body => {
    const r = new Request(`https://api.github.com/repos/${cfg.repo}/contents/${cfg.path}` + (body ? '' : `?t=${Date.now()}`));
    r.timeoutInterval = 12;
    r.headers = { Authorization: `Bearer ${cfg.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' };
    if (body) { r.method = 'PUT'; r.body = JSON.stringify(body); }
    const t = await r.loadString();
    return { st: r.response.statusCode, t };
  };
  for (let attempt = 0; attempt < 6; attempt++) {
    if (attempt) await new Promise(ok => Timer.schedule(400 + 500 * attempt, false, ok)); // l'autre écrit : on laisse passer
    const got = await call();
    if (got.st !== 200) throw new Error(`GitHub a répondu ${got.st}.`);
    const file = JSON.parse(got.t);
    const data = JSON.parse(Data.fromBase64String(file.content.replace(/\s/g, '')).toRawString());
    if (!data.meta || !data.items) throw new Error('Données inattendues.'); // on n'écrit jamais sur un fichier douteux
    const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // lundi
    const wk = iso(d), old = (data.pokes || {})[id] || {}, now = Date.now();
    data.pokes = data.pokes || {};
    data.pokes[id] = {
      ...old, id, who: cfg.me, type, dev, total: (old.total || 0) + 1, wk, wn: (old.wk === wk ? old.wn || 0 : 0) + 1,
      deleted: false, createdAt: old.createdAt || now, updatedAt: Math.max(now, (old.updatedAt || 0) + 1), eb: cfg.me,
    };
    const name = ((data.meta.names || {})[cfg.me]) || 'Duo';
    const put = await call({
      message: `Duo : mise à jour (${name}) [notif]`,
      content: Data.fromString(JSON.stringify(data, null, 1)).toBase64String(),
      sha: file.sha,
    });
    if (put.st === 409 || put.st === 422) continue; // l'autre a écrit entre-temps : on relit
    if (put.st !== 200 && put.st !== 201) throw new Error(`GitHub a répondu ${put.st}.`);
    fm.writeString(CACHE, JSON.stringify({ etag: null, data, at: now }));
    return data;
  }
  throw new Error('Envoi impossible pour le moment, réessaie.');
}

/** Depuis l'app Raccourcis (action « Exécuter le script », texte « coeur », « fesses »…) : tout se passe sans rien ouvrir. */
async function shortcutHeart(cfg, send = SENDS[0]) {
  if (!cfg) return 'Lance d’abord le script Duo dans Scriptable pour le connecter.';
  try {
    const data = await sendHeart(cfg, send.id);
    return `${send.done} à ${((data.meta.names || {})[cfg.me === 'a' ? 'b' : 'a']) || 'ta moitié'}`;
  } catch (e) {
    return `${send.fail} : ${e.message || e}`;
  }
}

function today() {
  return iso(new Date());
}
function iso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Mêmes listes et même ordre que dans Duo ; seulement celles où il reste quelque chose
const BASE_LISTS = [
  { id: 'courses', name: 'Courses', emoji: '🛒', kind: 'shop' },
  { id: 'todo', name: 'À faire', emoji: '✅', kind: 'todo' },
];
const KINDS = ['shop', 'todo', 'free'];
function openLists(data, live) {
  const rank = l => (KINDS.includes(l.kind) ? KINDS.indexOf(l.kind) : 2);
  const base = BASE_LISTS.map(b => ({ ...b, ...((data.lists || {})[b.id] || {}), id: b.id, kind: b.kind }));
  const mine = live(data.lists).filter(l => !BASE_LISTS.some(b => b.id === l.id)).sort((x, y) => (x.createdAt || 0) - (y.createdAt || 0));
  const items = live(data.items), tasks = live(data.tasks);
  return [...base, ...mine].filter(l => !l.hidden).sort((x, y) => rank(x) - rank(y)).map(l => ({
    title: `${l.emoji || '📝'} ${l.name}`,
    url: APP_URL + (l.id === 'courses' ? '#courses' : '#liste-' + encodeURIComponent(l.id)),
    items: (l.id === 'courses' ? items : tasks.filter(t => t.list === l.id)).filter(t => !t.done)
      .sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0)).map(t => t.name + (t.qty > 1 ? ` ×${t.qty}` : '')),
  })).filter(l => l.items.length);
}

/** « 💜 1 234 jours ensemble », comme dans l'onglet Nous ; rien tant que la date n'est pas choisie. */
function together(data) {
  const c = (data.dates || {}).couple;
  if (!c || c.deleted || !c.date) return null;
  const num = iso => { const [y, m, d] = iso.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
  const n = Math.max(0, num(today()) - num(c.date));
  const [y1, m1, d1] = c.date.split('-').map(Number), [y2, m2, d2] = today().split('-').map(Number);
  const months = Math.max(0, (y2 - y1) * 12 + m2 - m1 - (d2 < d1 ? 1 : 0)), y = Math.floor(months / 12), m = months % 12;
  const short = `💜 ${new Intl.NumberFormat('fr-BE').format(n)} jour${n > 1 ? 's' : ''}`;
  return { short, long: `${short} ensemble`, since: [y && `${y} an${y > 1 ? 's' : ''}`, m && `${m} mois`].filter(Boolean).join(' et ') };
}

/** Les trois prochaines dates de l'onglet Nous (le nombre de jours d'abord, le nom peut être coupé). */
function nextDates(data, live) {
  const num = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / 864e5);
  const [ty, tm, td] = today().split('-').map(Number), t = num(ty, tm, td);
  return live(data.dates).filter(d => d.date).map(d => {
    const couple = d.id === 'couple', [y, m, j] = d.date.split('-').map(Number);
    let year = y;
    if ((couple || d.yearly) && num(y, m, j) < t) year = num(ty, m, j) >= t ? ty : ty + 1;
    const n = num(year, m, j) - t, years = year - y;
    const title = couple ? `${years} an${years > 1 ? 's' : ''} ensemble` : d.title;
    return { n, ok: n >= 0 && (!couple || years > 0), s: `${couple ? '🎉' : d.emoji || '📅'} ${n === 0 ? "Aujourd'hui" : n === 1 ? 'Demain' : `${n} j`} · ${title}` };
  }).filter(d => d.ok).sort((a, b) => a.n - b.n).slice(0, 3).map(d => d.s);
}

/** Cœurs reçus et envoyés depuis lundi, tous téléphones confondus. */
function weekHearts(data, live, me) {
  const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const wk = iso(d), sum = mine => live(data.pokes).filter(p => p.type === 'coeur' && p.wk === wk && (p.who === me) === mine).reduce((s, p) => s + (p.wn || 0), 0);
  const i = sum(false), o = sum(true);
  return i + o ? `💌 ${i} reçu${i > 1 ? 's' : ''}, ${o} envoyé${o > 1 ? 's' : ''}` : '';
}

function summary(data, me) {
  const live = o => Object.values(o || {}).filter(r => !r.deleted);
  const names = (data.meta && data.meta.names) || { a: '?', b: '?' };
  const other = me === 'a' ? 'b' : 'a', o = names[other];
  const owed = x => (x.split === 'half' ? Math.round(x.amount / 2) : x.amount);
  const open = live(data.expenses).filter(x => x.split !== 'settle' && !x.settled);
  const iOwe = open.filter(x => x.payer === other).reduce((s, x) => s + owed(x), 0); // payer = à qui on doit
  const owesMe = open.filter(x => x.payer === me).reduce((s, x) => s + owed(x), 0);
  const ans = who => { const r = (data.answers || {})[`${today()}|${who}`]; return r && !r.deleted ? r : null; };
  const mine = ans(me), theirs = ans(other);
  const quiz = theirs && !mine ? { short: `👀 ${o} a répondu !`, long: `👀 ${o} a répondu à la question du jour`, sub: 'Réponds pour voir sa réponse' }
    : theirs ? null // vous avez répondu tous les deux : plus rien à signaler aujourd'hui
    : mine ? { short: `⏳ ${o} doit répondre`, long: `⏳ ${o} n'a pas encore répondu`, sub: mine.q }
    : { short: '❓ Question du jour', long: "❓ La question du jour t'attend", sub: 'Réponds en premier' };
  // Duo → Réglages → Widget : tout est affiché tant qu'on n'a rien décoché
  const show = ((data.meta || {}).widgetShow || {})[me] || {}, on = k => show[k] !== false;
  const extras = on('dates') ? nextDates(data, live) : [], hearts = on('coeurs') ? weekHearts(data, live, me) : '';
  if (hearts) extras.splice(1, 0, hearts); // juste après la date la plus proche
  const phrase = String(((data.meta || {}).widgetText || {})[me] || '').trim();
  if (phrase) extras.unshift(phrase);
  return {
    lists: on('listes') ? openLists(data, live) : [], together: on('jours') ? together(data) : null, quiz: on('question') ? quiz : null,
    extras, accounts: on('comptes') && iOwe + owesMe > 0, theme: ((data.meta || {}).widget || {})[me], iOwe, owesMe, otherName: o,
  };
}

/** Répartit la place : d'abord toutes les listes avec leur nombre, puis leur contenu tant qu'il reste des lignes. */
function plan(lists, room) {
  if (lists.length > room) {
    const n = Math.max(0, room - 1), rest = lists.length - n;
    return { shown: lists.slice(0, n).map(l => ({ ...l, take: 0 })), rest };
  }
  const shown = lists.map(l => ({ ...l, take: 0 }));
  for (let left = room - lists.length, moved = true; left > 0 && moved;) {
    moved = false;
    for (const l of shown) if (left > 0 && l.take < l.items.length) { l.take++; left--; moved = true; }
  }
  return { shown, rest: 0 };
}

// ---------- affichage ----------
function base() {
  const w = new ListWidget();
  const g = new LinearGradient();
  g.colors = colors.map(c => new Color(c));
  g.locations = [0, 0.62, 1];
  g.startPoint = new Point(0, 0);
  g.endPoint = new Point(1, 1);
  if (picture) w.backgroundImage = picture;
  else w.backgroundGradient = g;
  w.setPadding(14, 14, 14, 14);
  w.url = APP_URL + '#nous';
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  return w;
}

function text(stack, str, size, opts = {}) {
  const t = stack.addText(str);
  t.font = opts.bold ? Font.boldRoundedSystemFont(size) : Font.mediumRoundedSystemFont(size);
  t.textColor = opts.color || WHITE;
  t.lineLimit = opts.lines || 1;
  if (opts.min) t.minimumScaleFactor = opts.min;
  return t;
}

const countLists = n => (n > 1 ? `${n} listes en cours` : '1 liste en cours');

function listLines(stack, s, room, size = 13, gap = 0, fill = true) {
  const { shown, rest } = plan(s.lists, room);
  shown.forEach((l, i) => {
    if (i && gap) stack.addSpacer(gap);
    const h = stack.addStack();
    h.url = l.url;
    h.centerAlignContent();
    text(h, l.title, size, { bold: true });
    h.addSpacer(6);
    text(h, String(l.items.length), size, { bold: true, color: SOFT });
    if (fill) h.addSpacer(); // sans cet espace, l'iPhone centre le contenu
    for (const it of l.items.slice(0, l.take)) text(stack, `• ${it}`, size - 1, { color: SOFT });
  });
  // La place qui reste sert à la phrase, aux prochaines dates et aux cœurs de la semaine
  const left = rest ? 0 : room - shown.reduce((n, l) => n + 1 + l.take, 0);
  s.extras.slice(0, Math.max(0, left)).forEach((x, i) => { if (gap && (i || shown.length)) stack.addSpacer(gap); text(stack, !fill && s.accounts && [...x].length > 24 ? `${[...x].slice(0, 23).join('').trim()}…` : x, size, { bold: true, min: 0.8 }); });
  if (!s.lists.length && !s.extras.length && !s.together && !s.quiz && !s.accounts) text(stack, 'Duo 💜', size, { bold: true }); // jamais tout à fait vide
  if (rest) text(stack, `+ ${rest} autre${rest > 1 ? 's' : ''} liste${rest > 1 ? 's' : ''}`, size - 1, { color: SOFT });
}

function amountBox(stack, label, amount, big) {
  const b = stack.addStack();
  b.layoutVertically();
  b.backgroundColor = tint(big ? 0.24 : 0.14);
  b.cornerRadius = 12;
  b.setPadding(6, 10, 6, 10);
  b.url = APP_URL + '#depenses';
  text(b, label, 11, { color: big ? WHITE : SOFT, min: 0.7 });
  text(b, money(amount), big ? 20 : 15, { bold: true, min: 0.6 });
  return b;
}

/** Ce qu'on doit me rembourser d'abord ; ce que je dois seulement s'il y a quelque chose. */
function amounts(stack, s, gap) {
  if (s.owesMe) amountBox(stack, `${s.otherName} te doit`, s.owesMe, true);
  if (s.owesMe && s.iOwe) stack.addSpacer(gap);
  if (s.iOwe) amountBox(stack, `Tu dois à ${s.otherName}`, s.iOwe, !s.owesMe);
}

// PETIT : les jours ensemble, la question du jour, les listes avec leur nombre, et le montant
function small(s) {
  const w = base();
  if (s.together) { text(w, s.together.short, 13, { bold: true, min: 0.7 }); w.addSpacer(2); }
  if (s.quiz) text(w, s.quiz.short, 13, { bold: true, min: 0.65 });
  if (s.together || s.quiz) w.addSpacer(s.together && s.quiz ? 5 : 7);
  listLines(w, s, 3 + (s.together ? 0 : 1) + (s.quiz ? 0 : 1) + (s.accounts ? 0 : 2), 13);
  w.addSpacer();
  if (!s.accounts) return w;
  text(w, s.owesMe ? `${s.otherName} te doit` : `Tu dois à ${s.otherName}`, 11, { min: 0.7 });
  text(w, money(s.owesMe || s.iOwe), 20, { bold: true, min: 0.6 });
  return w;
}

// MOYEN : les jours ensemble et la question en haut, les listes à gauche, les montants à droite
function medium(s) {
  const w = base();
  const q = s.together || s.quiz ? w.addStack() : null;
  if (q) q.url = APP_URL + '#nous';
  if (s.together && !s.quiz) {
    q.centerAlignContent();
    text(q, s.together.long, 14, { bold: true, min: 0.75 });
    q.addSpacer();
    if (s.together.since) text(q, s.together.since, 11, { color: SOFT, min: 0.7 });
  } else if (s.together) {
    q.centerAlignContent();
    text(q, s.together.short, 14, { bold: true, min: 0.75 });
    q.addSpacer();
    text(q, s.quiz.short, 12, { bold: true, min: 0.65 });
  } else if (s.quiz) {
    text(q, s.quiz.long, 14, { bold: true, min: 0.75 });
    q.addSpacer();
  }
  if (q) w.addSpacer(6);
  const row = w.addStack();
  const left = row.addStack();
  left.layoutVertically();
  listLines(left, s, q ? 5 : 6, 13, 3, false);
  row.addSpacer();
  if (!s.accounts) { w.addSpacer(); return w; }
  const right = row.addStack();
  right.layoutVertically();
  amounts(right, s, 5);
  w.addSpacer();
  return w;
}

// GRAND : les jours ensemble, la question avec son texte, toutes les listes et leur contenu, les montants
function large(s) {
  const w = base();
  w.setPadding(16, 16, 16, 16);
  if (s.together) {
    const t = w.addStack();
    t.url = APP_URL + '#nous';
    t.centerAlignContent();
    text(t, s.together.long, 16, { bold: true, min: 0.7 });
    t.addSpacer();
    if (s.together.since) text(t, s.together.since, 11, { color: SOFT, min: 0.7 });
    w.addSpacer(5);
  }
  if (s.quiz) {
    const q = w.addStack();
    q.layoutVertically();
    q.url = APP_URL + '#nous';
    q.backgroundColor = tint(0.18);
    q.cornerRadius = 14;
    q.setPadding(9, 12, 9, 12);
    const line = q.addStack();
    text(line, s.quiz.long, 14, { bold: true, min: 0.7 });
    line.addSpacer();
    text(q, s.quiz.sub || '', 12, { color: SOFT, lines: 2 });
    w.addSpacer(s.together ? 6 : 12);
  }
  if (s.lists.length) { text(w, countLists(s.lists.length), 12, { color: SOFT }); w.addSpacer(4); }
  listLines(w, s, 7 + (s.together ? 0 : 1) + (s.quiz ? 0 : 3) + (s.accounts ? 0 : 1), 15, 3);
  w.addSpacer();
  const boxes = w.addStack();
  boxes.bottomAlignContent();
  if (s.accounts) amounts(boxes, s, 8);
  boxes.addSpacer();
  const df = new DateFormatter(); df.dateFormat = 'HH:mm';
  text(boxes, df.string(new Date()), 11, { color: SOFT });
  return w;
}

async function build(s, family) {
  await loadPicture(s.theme, family);
  useTheme(s.theme);
  if (family === 'small') return small(s);
  if (family === 'large' || family === 'extraLarge') return large(s);
  return medium(s);
}

function message(msg) {
  const w = base();
  text(w, 'Duo 💜', 15, { bold: true });
  w.addSpacer(6);
  text(w, msg, 13, { lines: 4, min: 0.8 });
  w.url = undefined;
  return w;
}

// ---------- mise à jour du script ----------
// Toutes les heures, le script se remplace par la version publiée avec Duo (même site que l'app, rien d'autre).
async function selfUpdate() {
  try {
    const stamp = fm.joinPath(fm.cacheDirectory(), 'duo-widget-maj.txt');
    if (fm.fileExists(stamp) && Date.now() - Number(fm.readString(stamp)) < 3600 * 1000) return;
    const r = new Request(APP_URL + 'widget-iphone.js');
    r.timeoutInterval = 6;
    const code = await r.loadString();
    // on n'accepte qu'un script Duo complet
    if (r.response.statusCode !== 200 || !code.startsWith('// Duo — widget') || !code.trimEnd().endsWith('Script.complete();')) return;
    const file = module.filename, files = file.includes('Mobile Documents') ? FileManager.iCloud() : fm;
    const old = files.readString(file), at = old.indexOf('// Duo — widget');
    if (at < 0) return;
    const next = old.slice(0, at) + code; // garde l'icône et la couleur choisies dans Scriptable
    if (next !== old) files.writeString(file, next);
    fm.writeString(stamp, String(Date.now()));
  } catch (e) { /* hors ligne : on réessaiera */ }
}

// ---------- lancement ----------
const word = String(args.shortcutParameter || (args.plainTexts || [])[0] || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const fromShortcut = SENDS.find(s => s.words.includes(word) || s.id === word) || null;
async function main() {
  let cfg = readCfg();
  if (fromShortcut) { Script.setShortcutOutput(await shortcutHeart(cfg, fromShortcut)); await selfUpdate(); return; } // les raccourcis aussi gardent le script à jour
  if (word && !config.runsInWidget) { Script.setShortcutOutput(`« ${word} » inconnu : écris coeur, nez, fesses, prout ou discret.`); return; }
  if (!config.runsInWidget) {
    if (cfg) {
      const a = new Alert();
      a.title = 'Widget Duo · version 7';
      a.addAction('Aperçu');
      a.addAction('Reconfigurer (autre code ou autre personne)');
      a.addCancelAction('Fermer');
      const c = await a.presentSheet();
      if (c === -1) return;
      if (c === 1) { Keychain.remove(KEY); cfg = await setup(); }
    } else {
      cfg = await setup();
    }
  }
  let widget;
  if (!cfg) widget = message('Ouvre l’app Scriptable et lance le script Duo pour le connecter.');
  else {
    try { widget = await build(summary(await load(cfg, false), cfg.me), config.widgetFamily || 'medium'); }
    catch (e) { widget = message(String(e.message || e)); }
  }
  if (config.runsInWidget) Script.setWidget(widget);
  else if (cfg) {
    // aperçu dans Scriptable : on choisit la taille
    const t = new Alert();
    t.title = 'Quelle taille ?';
    t.addAction('Petit'); t.addAction('Moyen'); t.addAction('Grand');
    const k = await t.presentSheet();
    const s = summary(await load(cfg, false), cfg.me);
    if (k === 0) await (await build(s, 'small')).presentSmall();
    else if (k === 2) await (await build(s, 'large')).presentLarge();
    else await (await build(s, 'medium')).presentMedium();
  } else await widget.presentMedium();
}

await main();
if (!fromShortcut && !word) await selfUpdate();
Script.complete();
