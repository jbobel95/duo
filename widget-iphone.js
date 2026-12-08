// Duo — widget pour l'écran d'accueil de l'iPhone.
// À coller dans l'app gratuite « Scriptable » (App Store), puis à ajouter comme widget.
// Le code de connexion « DUO-… » est gardé dans le trousseau de l'iPhone, jamais dans ce script.

const APP_URL = 'https://jbobel95.github.io/duo/';
const KEY = 'duo-widget';
const fm = FileManager.local();
const CACHE = fm.joinPath(fm.cacheDirectory(), 'duo-widget-cache.json');
const PURPLE = new Color('#7c5cff'), PINK = new Color('#ff5c8a'), PEACH = new Color('#ffaa6e');
const WHITE = Color.white(), SOFT = new Color('#ffffff', 0.78);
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

function summary(data, me) {
  const live = o => Object.values(o || {}).filter(r => !r.deleted);
  const names = (data.meta && data.meta.names) || { a: '?', b: '?' };
  const other = me === 'a' ? 'b' : 'a';
  const todo = live(data.items).filter(i => !i.done).sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0));
  const owed = x => (x.split === 'half' ? Math.round(x.amount / 2) : x.amount);
  const open = live(data.expenses).filter(x => x.split !== 'settle' && !x.settled)
    .sort((x, y) => (y.date || '').localeCompare(x.date || '') || (y.createdAt || 0) - (x.createdAt || 0));
  const iOwe = open.filter(x => x.payer === other).reduce((s, x) => s + owed(x), 0); // payer = à qui on doit
  const owesMe = open.filter(x => x.payer === me).reduce((s, x) => s + owed(x), 0);
  const recent = open.slice(0, 3).map(x => ({ title: x.title || 'Dépense', amount: owed(x), mine: x.payer === other }));
  return { todo, iOwe, owesMe, recent, otherName: names[other] };
}

// ---------- affichage ----------
function base() {
  const w = new ListWidget();
  const g = new LinearGradient();
  g.colors = [PURPLE, PINK, PEACH];
  g.locations = [0, 0.62, 1];
  g.startPoint = new Point(0, 0);
  g.endPoint = new Point(1, 1);
  w.backgroundGradient = g;
  w.setPadding(14, 14, 14, 14);
  w.url = APP_URL + '#courses';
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

function header(stack, label, symbol, size = 12) {
  const h = stack.addStack();
  h.centerAlignContent();
  const img = h.addImage(SFSymbol.named(symbol).image);
  img.imageSize = new Size(size + 1, size + 1);
  img.tintColor = SOFT;
  h.addSpacer(5);
  text(h, label, size, { color: SOFT });
  return h;
}

const countLabel = n => (n === 0 ? 'Tout est pris ✓' : `${n} article${n > 1 ? 's' : ''}`);

function itemsList(stack, todo, max, size = 13) {
  for (const it of todo.slice(0, max)) text(stack, `• ${it.name}`, size, { color: SOFT });
}

function more(stack, n, shown) {
  if (n > shown) text(stack, `+ ${n - shown} autre${n - shown > 1 ? 's' : ''}`, 12, { color: SOFT });
}

// Ce que je dois à l'autre en priorité, sinon ce qu'on me doit
function debtLine(stack, s, size = 12) {
  if (s.iOwe) return text(stack, `Tu dois ${money(s.iOwe)} à ${s.otherName}`, size, { bold: true, lines: 2, min: 0.8 });
  if (s.owesMe) return text(stack, `${s.otherName} te doit ${money(s.owesMe)}`, size, { bold: true, lines: 2, min: 0.8 });
  return text(stack, 'Comptes à zéro ✓', size, { bold: true });
}

function amountBox(stack, label, amount) {
  const b = stack.addStack();
  b.layoutVertically();
  b.backgroundColor = new Color('#ffffff', 0.16);
  b.cornerRadius = 12;
  b.setPadding(8, 10, 8, 10);
  text(b, label, 11, { color: SOFT, min: 0.7 });
  text(b, money(amount), 18, { bold: true, min: 0.6 });
  return b;
}

// PETIT : nombre d'articles, les 2 premiers, et ce que je dois
function small(s) {
  const w = base();
  header(w, 'Courses', 'cart.fill');
  w.addSpacer(2);
  text(w, countLabel(s.todo.length), s.todo.length ? 20 : 16, { bold: true, min: 0.7 });
  w.addSpacer(3);
  itemsList(w, s.todo, 2, 12);
  w.addSpacer();
  debtLine(w, s, 12);
  return w;
}

// MOYEN : 4 courses à gauche, les deux montants à droite
function medium(s) {
  const w = base();
  const row = w.addStack();
  const left = row.addStack();
  left.layoutVertically();
  header(left, 'Courses', 'cart.fill');
  left.addSpacer(2);
  text(left, countLabel(s.todo.length), s.todo.length ? 20 : 16, { bold: true, min: 0.7 });
  left.addSpacer(3);
  itemsList(left, s.todo, 4, 12);
  more(left, s.todo.length, 4);
  left.addSpacer();
  row.addSpacer(12);
  const right = row.addStack();
  right.layoutVertically();
  right.url = APP_URL + '#depenses';
  header(right, 'Dépenses', 'eurosign.circle.fill');
  right.addSpacer(6);
  amountBox(right, `Tu dois à ${s.otherName}`, s.iOwe);
  right.addSpacer(6);
  amountBox(right, `${s.otherName} te doit`, s.owesMe);
  right.addSpacer();
  return w;
}

// GRAND : jusqu'à 12 courses sur deux colonnes, les deux montants et les 3 dernières dettes
function large(s) {
  const w = base();
  w.setPadding(16, 16, 16, 16);
  const top = w.addStack();
  top.centerAlignContent();
  header(top, 'Duo', 'heart.fill', 13);
  top.addSpacer();
  const df = new DateFormatter(); df.dateFormat = 'HH:mm';
  text(top, `à jour à ${df.string(new Date())}`, 11, { color: SOFT });
  w.addSpacer(10);

  header(w, 'Courses', 'cart.fill');
  w.addSpacer(2);
  text(w, countLabel(s.todo.length), 22, { bold: true, min: 0.7 });
  w.addSpacer(4);
  const cols = w.addStack();
  const c1 = cols.addStack(); c1.layoutVertically();
  cols.addSpacer(10);
  const c2 = cols.addStack(); c2.layoutVertically();
  cols.addSpacer();
  itemsList(c1, s.todo.slice(0, 6), 6, 13);
  itemsList(c2, s.todo.slice(6, 12), 6, 13);
  more(w, s.todo.length, 12);

  w.addSpacer();
  const deb = w.addStack();
  deb.layoutVertically();
  deb.url = APP_URL + '#depenses';
  header(deb, 'Dépenses', 'eurosign.circle.fill');
  deb.addSpacer(6);
  const boxes = deb.addStack();
  amountBox(boxes, `Tu dois à ${s.otherName}`, s.iOwe);
  boxes.addSpacer(8);
  amountBox(boxes, `${s.otherName} te doit`, s.owesMe);
  boxes.addSpacer();
  if (s.recent.length) {
    deb.addSpacer(6);
    for (const r of s.recent) {
      const line = deb.addStack();
      text(line, `• ${r.title}`, 12, { color: SOFT, min: 0.8 });
      line.addSpacer();
      text(line, `${r.mine ? 'tu dois' : 'on te doit'} ${money(r.amount)}`, 12, { color: SOFT });
    }
  }
  return w;
}

function build(s, family) {
  if (family === 'small') return small(s);
  if (family === 'large' || family === 'extraLarge') return large(s);
  return medium(s);
}

function message(msg) {
  const w = base();
  header(w, 'Duo', 'heart.fill');
  w.addSpacer(6);
  text(w, msg, 13, { lines: 4, min: 0.8 });
  w.url = undefined;
  return w;
}

// ---------- lancement ----------
async function main() {
  let cfg = readCfg();
  if (!config.runsInWidget) {
    if (cfg) {
      const a = new Alert();
      a.title = 'Widget Duo';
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
    try { widget = build(summary(await load(cfg, false), cfg.me), config.widgetFamily || 'medium'); }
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
    if (k === 0) await small(s).presentSmall();
    else if (k === 2) await large(s).presentLarge();
    else await medium(s).presentMedium();
  } else await widget.presentMedium();
}

await main();
Script.complete();
