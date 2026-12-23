// sync.js — données locales + synchronisation via un fichier JSON dans un dépôt GitHub privé.
//
// Principe : chaque téléphone garde une copie complète des données (localStorage).
// Chaque enregistrement porte un `updatedAt` ; à la synchro on fusionne la copie locale
// et celle de GitHub enregistrement par enregistrement (le plus récent gagne), puis on
// renvoie le résultat si GitHub n'est pas à jour. Les suppressions sont des « pierres
// tombales » (deleted: true), effacées pour de bon après 30 jours.

const LS_DATA = 'duo:data';
const LS_CFG = 'duo:cfg';
const LS_DIRTY = 'duo:dirty';
const LS_NOTIF = 'duo:notif';
const TOMBSTONE_TTL = 30 * 24 * 3600 * 1000;
const API = 'https://api.github.com';
// items = articles de la liste « Courses » ; tasks = éléments de toutes les autres listes (champ `list`) ;
// lists = listes créées ou personnalisées ; subs = abonnements aux notifications (un par téléphone)
// pokes, answers, dates : onglet « Nous » (voir nous.js) ; games, msgs : onglet « Jeux » (voir jeux.js)
const COLS = ['items', 'expenses', 'subs', 'lists', 'tasks', 'pokes', 'answers', 'dates', 'games', 'msgs'];
const SILENT = ['subs', 'lists', 'pokes', 'dates', 'games']; // les parties ne préviennent qu'aux moments choisis (invitation, fin…) // ne déclenchent pas de notification chez l'autre

export const LIVE_COLS = ['games', 'msgs']; // envoyés aussi en direct, sans attendre GitHub (voir live.js)
const LIVE_GRACE = 60_000; // reçu en direct : on laisse ce temps à l'autre pour l'enregistrer lui-même sur GitHub

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

export function emptyData() {
  return { version: 1, meta: { names: { a: '', b: '' }, updatedAt: 0 }, items: {}, expenses: {}, subs: {}, lists: {}, tasks: {}, pokes: {}, answers: {}, dates: {}, games: {}, msgs: {} };
}

function readJSON(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function mergeMaps(x = {}, y = {}) {
  const out = { ...x };
  for (const [id, r] of Object.entries(y)) {
    const l = out[id];
    if (!l || (r.updatedAt || 0) > (l.updatedAt || 0)) out[id] = r;
  }
  return out;
}

export function merge(local, remote) {
  const out = {
    version: 1,
    meta: (remote.meta?.updatedAt || 0) > (local.meta?.updatedAt || 0) ? remote.meta : local.meta,
  };
  for (const c of COLS) out[c] = mergeMaps(local[c], remote[c]);
  // Collections ajoutées par une version plus récente de Duo : on les garde telles quelles au lieu de les perdre.
  for (const k of Object.keys(remote)) if (!(k in out) && remote[k] && typeof remote[k] === 'object') out[k] = mergeMaps(local[k], remote[k]);
  return out;
}

// Empreinte stable (indépendante de l'ordre des clés) pour savoir si deux versions diffèrent.
function signature(d) {
  const parts = [`m:${d.meta?.updatedAt || 0}`];
  for (const c of COLS) for (const [id, r] of Object.entries(d[c] || {})) parts.push(`${c}:${id}:${r.updatedAt || 0}`);
  return parts.sort().join('|');
}

function prune(d) {
  const now = Date.now();
  for (const c of COLS) for (const [id, r] of Object.entries(d[c])) {
    if (r.deleted && now - (r.updatedAt || 0) > TOMBSTONE_TTL) delete d[c][id];
  }
  return d;
}

// Base64 <-> UTF-8 (l'API GitHub transporte le contenu des fichiers en base64)
export function toB64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
export function fromB64(b64) {
  const bin = atob(b64.replace(/\s/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

const ghHeaders = token => ({
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
});

function offlineError() {
  return Object.assign(new Error('Pas de connexion internet.'), { offline: true });
}

async function apiError(res) {
  let msg = '';
  try { msg = (await res.json()).message || ''; } catch {}
  if (res.status === 401) return new Error('Jeton GitHub invalide ou expiré. Mets-le à jour dans Réglages.');
  if (res.status === 403 && /rate limit/i.test(msg)) return new Error('Trop de requêtes vers GitHub, réessaie dans quelques minutes.');
  if (res.status === 403) return new Error("Le jeton n'a pas le droit d'écrire dans ce dépôt (permission « Contents : Read and write »).");
  if (res.status === 404) return new Error('Dépôt introuvable avec ce jeton.');
  return new Error(`GitHub a répondu ${res.status}${msg ? ' : ' + msg : ''}.`);
}

export function normalizeRepo(input) {
  let s = String(input || '').trim().replace(/\.git$/, '').replace(/\/+$/, '');
  const m = s.match(/github\.com[/:]([^/\s]+\/[^/\s]+)/i);
  if (m) s = m[1];
  return /^[\w.-]+\/[\w.-]+$/.test(s) ? s : null;
}

export async function testRepo(repo, token) {
  let res;
  try { res = await fetch(`${API}/repos/${repo}`, { headers: ghHeaders(token), cache: 'no-store' }); }
  catch { throw offlineError(); }
  if (res.status === 401) throw new Error('Jeton invalide ou expiré.');
  if (res.status === 403 || res.status === 404)
    throw new Error("Dépôt introuvable avec ce jeton. Vérifie le nom du dépôt et que le jeton a bien accès à ce dépôt.");
  if (!res.ok) throw await apiError(res);
  const j = await res.json();
  if (!j.private)
    throw new Error('Ce dépôt est public : tout le monde pourrait lire vos données. Rends-le privé ou utilise un autre dépôt.');
  return j;
}

// Code de configuration à transmettre à sa moitié (contient le dépôt et le jeton).
export const encodeCfg = c => 'DUO-' + toB64(JSON.stringify({ r: c.repo, t: c.token, p: c.path || 'data.json' }));
export function decodeCfg(s) {
  s = String(s || '').trim().replace(/\s/g, '');
  if (!s.startsWith('DUO-')) throw new Error('Ce code ne ressemble pas à un code Duo (il commence par « DUO- »).');
  try {
    const o = JSON.parse(fromB64(s.slice(4)));
    if (!o.r || !o.t) throw 0;
    return { repo: o.r, token: o.t, path: o.p || 'data.json' };
  } catch { throw new Error('Code incomplet ou abîmé. Recopie-le en entier.'); }
}

class Store {
  constructor() {
    this.data = readJSON(LS_DATA) || emptyData();
    for (const c of COLS) this.data[c] ||= {};
    this.data.meta ||= emptyData().meta;
    this.cfg = readJSON(LS_CFG); // { mode: 'github'|'local', repo, token, path, me: 'a'|'b' }
    this.dirty = localStorage.getItem(LS_DIRTY) === '1';
    this.sha = null;
    this.etag = null;
    this.status = 'idle';
    this.error = null;
    this.lastSync = null;
    this.listeners = new Set();
    this.queue = Promise.resolve();
    this.pushTimer = null;
    this.notifyPending = localStorage.getItem(LS_NOTIF) === '1'; // un ajout mérite une notification chez l'autre
    this.notifyLive = new Map(); // pareil pour les jeux : « col:id » → updatedAt, retiré si l'autre l'a déjà vu en direct
    this.viaLive = new Map(); // reçu en direct : « col:id » → { u: updatedAt, at: heure d'arrivée }
    this.rev = 0; // +1 à chaque changement local : repère ce qui est modifié pendant un envoi
    this.lastActivity = Date.now(); // dernier changement (ici ou chez l'autre) : règle le rythme des vérifications
    this.rate = null; // { remaining, limit, reset } d'après les en-têtes GitHub
    this.pausedUntil = 0; // limite GitHub atteinte : on attend la remise à zéro
  }

  get synced() { return this.cfg?.mode === 'github' && !!this.cfg.token; }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(reason, payload) { for (const fn of this.listeners) fn(reason, payload); }
  setStatus(s, err = null) { this.status = s; this.error = err; this.emit('status'); }

  persist() {
    localStorage.setItem(LS_DATA, JSON.stringify(this.data));
    localStorage.setItem(LS_DIRTY, this.dirty ? '1' : '0');
    localStorage.setItem(LS_NOTIF, this.notifyPending || this.notifyLive.size ? '1' : '0');
  }
  saveCfg(cfg) {
    this.cfg = cfg;
    if (cfg) localStorage.setItem(LS_CFG, JSON.stringify(cfg));
    else localStorage.removeItem(LS_CFG);
    this.sha = null; this.etag = null;
    this.emit('status');
  }
  reset() {
    localStorage.removeItem(LS_DATA); localStorage.removeItem(LS_DIRTY); localStorage.removeItem(LS_CFG);
    this.data = emptyData(); this.cfg = null; this.dirty = false; this.sha = null; this.etag = null;
  }

  // ---- lecture / écriture locales ----
  list(col) { return Object.values(this.data[col]).filter(r => !r.deleted); }
  get(col, id) { return this.data[col][id]; }
  // `eb` = « edited by » : qui a fait la dernière modification (pour prévenir l'autre).
  upsert(col, rec, { notify = false } = {}) {
    const now = Date.now();
    const prev = this.data[col][rec.id];
    if (notify || (!SILENT.includes(col) && (!prev || prev.deleted))) {
      if (LIVE_COLS.includes(col)) this.notifyLive.set(`${col}:${rec.id}`, now); else this.notifyPending = true;
    }
    this.data[col][rec.id] = { ...prev, ...rec, deleted: false, createdAt: prev?.createdAt ?? rec.createdAt ?? now, updatedAt: now, eb: this.cfg?.me };
    this.changed();
  }
  remove(col, id) {
    const r = this.data[col][id];
    if (!r) return;
    this.data[col][id] = { ...r, deleted: true, updatedAt: Date.now(), eb: this.cfg?.me };
    this.changed();
  }
  removeMany(col, ids) {
    const now = Date.now();
    for (const id of ids) if (this.data[col][id]) this.data[col][id] = { ...this.data[col][id], deleted: true, updatedAt: now, eb: this.cfg?.me };
    this.changed();
  }
  patchMany(col, patches) {
    const now = Date.now();
    for (const p of patches) if (this.data[col][p.id]) this.data[col][p.id] = { ...this.data[col][p.id], ...p, updatedAt: now, eb: this.cfg?.me };
    this.changed();
  }
  restore(col, recs) {
    const now = Date.now();
    if (!SILENT.includes(col)) this.notifyPending = true;
    for (const r of [].concat(recs)) this.data[col][r.id] = { ...r, deleted: false, updatedAt: now, eb: this.cfg?.me };
    this.changed();
  }
  /** Enregistrements arrivés en direct : le plus récent gagne, comme à la synchro. */
  receive(recs) {
    let any = false;
    for (const [col, r] of recs) {
      if (!LIVE_COLS.includes(col) || !r?.id) continue;
      const l = this.data[col][r.id];
      if (l && (r.updatedAt || 0) <= (l.updatedAt || 0)) continue;
      this.data[col][r.id] = r;
      this.viaLive.set(`${col}:${r.id}`, { u: r.updatedAt || 0, at: Date.now() });
      any = true;
    }
    if (!any) return;
    this.lastActivity = Date.now();
    this.persist();
    this.emit('data');
  }
  /** L'autre a reçu ces enregistrements avec Duo ouvert à l'écran : la notification est inutile. */
  seen(list) {
    for (const [key, u] of list) if ((this.notifyLive.get(key) || Infinity) <= u) this.notifyLive.delete(key);
    this.persist();
  }
  /** Reste-t-il quelque chose à envoyer à GitHub ? Ce qui vient d'arriver en direct, c'est l'autre qui l'envoie. */
  differs(merged, remote) {
    if ((merged.meta?.updatedAt || 0) !== (remote.meta?.updatedAt || 0)) return true;
    for (const c of COLS) for (const [id, r] of Object.entries(merged[c] || {})) {
      const o = remote[c]?.[id], u = r.updatedAt || 0;
      if (o && (o.updatedAt || 0) === u) continue;
      const v = this.viaLive.get(`${c}:${id}`);
      if (v && v.u === u && Date.now() - v.at < LIVE_GRACE) continue;
      return true;
    }
    return false;
  }
  setMeta(patch) {
    this.data.meta = { ...this.data.meta, ...patch, updatedAt: Date.now() };
    this.changed();
  }
  changed() {
    this.dirty = true;
    this.rev++;
    this.lastActivity = Date.now();
    this.persist();
    this.emit('data');
    this.schedulePush();
  }
  schedulePush() {
    if (!this.synced) return;
    clearTimeout(this.pushTimer);
    this.pushTimer = setTimeout(() => this.sync(), 2500); // regroupe les changements rapprochés en un seul envoi
  }

  // ---- GitHub ----
  readRate(res) {
    const rem = res.headers.get('X-RateLimit-Remaining');
    if (rem == null) return;
    this.rate = { remaining: +rem, limit: +(res.headers.get('X-RateLimit-Limit') || 5000), reset: +(res.headers.get('X-RateLimit-Reset') || 0) * 1000 };
    if (this.rate.remaining <= 0 && this.rate.reset) this.pausedUntil = this.rate.reset;
  }
  rateLimited(res) {
    if (res.status !== 403 && res.status !== 429) return false;
    if (res.headers.get('X-RateLimit-Remaining') !== '0' && !res.headers.get('Retry-After')) return false;
    const retry = +res.headers.get('Retry-After') || 0;
    this.pausedUntil = retry ? Date.now() + retry * 1000 : (this.rate?.reset || Date.now() + 60_000);
    return true;
  }
  url() {
    const path = (this.cfg.path || 'data.json').split('/').map(encodeURIComponent).join('/');
    return `${API}/repos/${this.cfg.repo}/contents/${path}`;
  }

  /** Une seule synchro à la fois. */
  sync() {
    if (!this.synced) return Promise.resolve();
    this.queue = this.queue.then(() => this._sync());
    return this.queue;
  }
  async _sync() {
    if (!navigator.onLine) { this.setStatus('offline'); return; }
    if (Date.now() < this.pausedUntil) {
      const at = new Date(this.pausedUntil).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' });
      this.setStatus('error', `Limite GitHub atteinte : reprise automatique à ${at}. Tes changements sont gardés sur le téléphone.`);
      return;
    }
    this.setStatus('syncing');
    try {
      await this.pull();
      if (this.dirty) await this.push();
      this.lastSync = Date.now();
      this.setStatus('ok');
    } catch (e) {
      console.warn('[duo] synchro :', e);
      this.setStatus(e.offline ? 'offline' : 'error', e.message);
    }
  }

  /** @returns {'notfound'|'unchanged'|'updated'} */
  async pull(force = false) {
    const h = ghHeaders(this.cfg.token);
    if (this.etag && !force) h['If-None-Match'] = this.etag;
    let res;
    try { res = await fetch(this.url(), { headers: h, cache: 'no-store' }); }
    catch { throw offlineError(); }
    this.readRate(res);
    if (res.status === 304) return 'unchanged'; // ne compte pas dans la limite GitHub
    if (this.rateLimited(res)) throw new Error('Limite GitHub atteinte, nouvel essai plus tard.');
    if (res.status === 404) {
      // Le fichier n'existe pas encore : on le créera au prochain envoi.
      this.sha = null; this.etag = null; this.dirty = true;
      return 'notfound';
    }
    if (!res.ok) throw await apiError(res);
    const json = await res.json();
    this.etag = res.headers.get('ETag');
    this.sha = json.sha;
    let remote;
    try { remote = JSON.parse(fromB64(json.content)); }
    catch { throw new Error('Le fichier de données sur GitHub est illisible.'); }
    for (const c of COLS) remote[c] ||= {};
    // Ce qui arrive de l'autre téléphone (pour afficher « Lucie a ajouté … »)
    const incoming = [];
    for (const c of COLS) for (const [id, r] of Object.entries(remote[c])) {
      const l = this.data[c][id];
      if ((!l || (r.updatedAt || 0) > (l.updatedAt || 0)) && r.eb && r.eb !== this.cfg.me) incoming.push({ col: c, rec: r, prev: l });
    }
    const before = signature(this.data);
    const merged = merge(this.data, remote);
    this.data = merged;
    this.dirty = this.differs(merged, remote);
    this.persist();
    if (signature(merged) !== before) { this.lastActivity = Date.now(); this.emit('data'); }
    if (incoming.length) this.emit('incoming', incoming);
    return 'updated';
  }

  async push() {
    for (let attempt = 0; attempt < 4; attempt++) {
      prune(this.data);
      const who = this.data.meta.names?.[this.cfg.me] || 'Duo';
      // Un article ajouté pendant l'envoi doit rester « à envoyer » et garder sa notification
      const rev = this.rev, notif = this.notifyPending || this.notifyLive.size > 0;
      this.notifyPending = false; this.notifyLive.clear();
      const failed = () => { this.notifyPending ||= notif; };
      const body = {
        // « [notif] » : la tâche GitHub ne se lance que pour ces commits (économise les minutes gratuites)
        message: `Duo : mise à jour (${who})${notif ? ' [notif]' : ''}`,
        content: toB64(JSON.stringify(this.data, null, 1)),
      };
      if (this.sha) body.sha = this.sha;
      let res;
      try {
        res = await fetch(this.url(), {
          method: 'PUT',
          headers: { ...ghHeaders(this.cfg.token), 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
      } catch { failed(); throw offlineError(); }
      this.readRate(res);
      if (!res.ok) failed();
      if (this.rateLimited(res)) throw new Error('Limite GitHub atteinte, nouvel essai plus tard.');
      if (res.ok) {
        const j = await res.json();
        this.sha = j.content.sha;
        this.etag = null;
        this.dirty = this.rev !== rev;
        this.persist();
        return;
      }
      if (res.status === 409 || res.status === 422) {
        // Quelqu'un a écrit entre-temps : on relit, on fusionne, on réessaie.
        await this.pull(true);
        if (!this.dirty) return;
        continue;
      }
      throw await apiError(res);
    }
    throw new Error('Conflit de synchronisation, réessaie dans un instant.');
  }
}

export const store = new Store();
