// live.js — les jeux en direct : les coups et les messages passent par un petit serveur relais (dépôt duo-relais).
//
// GitHub reste la sauvegarde : sync.js continue d'y envoyer tout. Le relais ne fait qu'apporter plus vite, à l'autre
// téléphone, les enregistrements de `games` et `msgs` ; la règle est la même (le plus récent gagne).
// Sans relais (panne, pas de réseau, réglage absent), Duo marche comme avant.
//
// Réglage : `meta.live = { u: adresse du relais, k: clé secrète }`, dans les données privées. Les messages sont chiffrés
// avec cette clé (AES-GCM) et le salon porte son empreinte : le serveur ne voit ni la clé, ni le contenu.
//
// Messages (déchiffrés), `w` = qui parle :
//   { t: 'v', w, v: { 'col:id': updatedAt } }   voici ce que j'ai → l'autre répond avec ce qui me manque
//   { t: 'r', w, i, r: [[col, enregistrement]] } nouveautés
//   { t: 'f', w, … }                             positions des jeux en temps réel (duel.js) : ni gardées, ni confirmées
//   { t: 'k', w, i }                              bien reçu (l'autre a Duo sous les yeux : pas besoin de notification)
import { LIVE_COLS } from './sync.js';

const RECENT = 2 * 24 * 3600 * 1000; // on ne se met d'accord que sur les deux derniers jours, GitHub s'occupe du reste
const BATCH = 60_000;                // caractères par message
const MAX = 100_000;                 // un enregistrement plus gros passe par GitHub : le serveur le refuserait
const PING = 25_000, PONG = 8_000;

const b64 = buf => { let s = ''; for (const x of new Uint8Array(buf)) s += String.fromCharCode(x); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const b64u = buf => b64(buf).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function createLive(store) {
  let ws = null, conf = null, keys = null, peer = false, tries = 0, seq = 0;
  let retry = null, retryAt = 0, ping = null, pong = null, flushT = null, bornAt = 0;
  let out = Promise.resolve(), inn = Promise.resolve(); // un message à la fois, dans l'ordre
  let onFast = null;         // qui reçoit les positions (duel.js)
  const waiting = new Map(); // n° d'envoi → [[clé, updatedAt]] pas encore confirmés
  const known = new Map();   // clé → updatedAt déjà envoyé ou reçu
  const me = () => store.cfg?.me;
  const all = () => LIVE_COLS.flatMap(c => Object.values(store.data[c] || {}).map(r => [c, r]));
  const keyOf = (c, r) => `${c}:${r.id}`;
  for (const [c, r] of all()) known.set(keyOf(c, r), r.updatedAt || 0);

  function wanted() {
    const l = store.data.meta?.live;
    if (!l?.u || !l.k || !me() || !navigator.onLine || document.visibilityState !== 'visible') return null;
    return /^wss:\/\/|^ws:\/\/(localhost|127\.0\.0\.1):/.test(l.u) ? l : null; // ws:// : essais sur le PC
  }
  async function derive(k) {
    const raw = unb64(k);
    const room = b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('duo-salon:' + k)));
    return { room, aes: await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']) };
  }
  function setPeer(on) { if (peer !== on) { peer = on; store.emit('live'); } }

  /** Ouvre ou ferme la connexion selon la situation ; appelable à tout moment. */
  async function check() {
    const want = wanted(), id = want && want.u + want.k;
    if (ws && (!want || conf !== id)) close();
    if (!want || ws) return;
    clearTimeout(retry);
    conf = id;
    let mine;
    try {
      const k = await derive(want.k);
      if (conf !== id || ws || !wanted()) return;
      keys = k;
      bornAt = Date.now(); mine = ws = new WebSocket(`${want.u.replace(/\/+$/, '')}/salon/${k.room}`);
    } catch (e) { console.warn('[duo] direct :', e); return; }
    mine.onopen = () => { if (mine === ws) { ping = setInterval(() => { if (!pong) beat(); }, PING); } };
    mine.onmessage = e => { if (mine === ws) receive(mine, e.data); };
    mine.onclose = () => { if (mine === ws) { close(); again(); } };
  }
  function close() {
    const old = ws; ws = null;
    clearInterval(ping); clearTimeout(pong); clearTimeout(retry); pong = null;
    waiting.clear();
    try { old?.close(); } catch { /* déjà fermée */ }
    setPeer(false);
  }
  function again() { const ms = Math.min(30_000, 1000 * 2 ** tries++); clearTimeout(retry); retryAt = Date.now() + ms; retry = setTimeout(check, ms); }
  function beat(wait = PONG) {
    if (ws?.readyState !== 1) return;
    ws.send('ping');
    clearTimeout(pong);
    pong = setTimeout(() => { pong = null; close(); again(); }, wait); // connexion morte (changement de réseau…)
  }
  /** Un jeu en temps réel n'entend plus l'autre : vérifier la connexion tout de suite au lieu d'attendre le prochain ping. */
  function presse() {
    if (!wanted()) return;
    if (ws?.readyState === 1) { if (!pong) beat(3000); }
    else if (ws) { if (Date.now() - bornAt > 6000) { tries = 0; close(); check(); } } // ouverture qui n'aboutit pas
    else if (retryAt - Date.now() > 2000) { tries = 0; again(); }
  }

  function send(msg) {
    const to = ws, k = keys;
    out = out.then(async () => {
      if (to !== ws || to?.readyState !== 1) return;
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k.aes, new TextEncoder().encode(JSON.stringify({ ...msg, w: me() })));
      if (to === ws && to.readyState === 1) to.send(`${b64(iv)}.${b64(ct)}`);
    }).catch(e => console.warn('[duo] direct :', e));
  }
  function sendRecs(recs) {
    let lot = [], size = 0;
    const go = () => {
      if (!lot.length) return;
      waiting.set(++seq, lot.map(([c, r]) => [keyOf(c, r), r.updatedAt || 0]));
      send({ t: 'r', i: seq, r: lot });
      lot = []; size = 0;
    };
    for (const [c, r] of recs) {
      const n = JSON.stringify(r).length;
      if (n > MAX) { known.set(keyOf(c, r), r.updatedAt || 0); continue; }
      if (size + n > BATCH) go();
      lot.push([c, r]); size += n;
      known.set(keyOf(c, r), r.updatedAt || 0);
    }
    go();
  }
  const hello = () => send({ t: 'v', v: Object.fromEntries(all().filter(([, r]) => Date.now() - (r.updatedAt || 0) < RECENT).map(([c, r]) => [keyOf(c, r), r.updatedAt])) });

  /** Ce que je viens de changer part tout de suite ; si l'autre n'est pas là, il le demandera en arrivant. */
  function flush() {
    if (!peer) return;
    sendRecs(all().filter(([c, r]) => r.eb === me() && (r.updatedAt || 0) > (known.get(keyOf(c, r)) || 0)));
  }

  function receive(from, data) {
    tries = 0;
    if (data === 'pong') { clearTimeout(pong); pong = null; return; }
    if (typeof data !== 'string') return;
    if (data[0] === '{') { // compteur envoyé par le serveur
      if (JSON.parse(data).n > 1) hello(); else setPeer(false);
      return;
    }
    const k = keys;
    inn = inn.then(async () => {
      const [iv, ct] = data.split('.');
      const m = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, k.aes, unb64(ct))));
      if (from !== ws || m.w === me()) return; // mon autre appareil
      if (m.t === 'v') {
        sendRecs(all().filter(([c, r]) => Date.now() - (r.updatedAt || 0) < RECENT && (r.updatedAt || 0) > (m.v[keyOf(c, r)] || 0)));
        setPeer(true);
      } else if (m.t === 'r') {
        for (const [c, r] of m.r) known.set(keyOf(c, r), Math.max(known.get(keyOf(c, r)) || 0, r.updatedAt || 0));
        store.receive(m.r);
        send({ t: 'k', i: m.i });
        setPeer(true);
      } else if (m.t === 'f') {
        setPeer(true);
        onFast?.(m);
      } else if (m.t === 'k') {
        store.seen(waiting.get(m.i) || []);
        waiting.delete(m.i);
      }
    }).catch(e => console.warn('[duo] direct, message ignoré :', e));
  }

  store.on(reason => {
    if (reason !== 'data' && reason !== 'status') return;
    check();
    if (reason === 'data' && peer) { clearTimeout(flushT); flushT = setTimeout(flush, 20); }
  });
  document.addEventListener('visibilitychange', () => { tries = 0; check(); });
  window.addEventListener('online', () => { tries = 0; check(); });
  window.addEventListener('offline', check);
  check();
  /** Envoi sans garantie, 30 fois par seconde : si le réseau prend du retard, on saute des images plutôt que de les empiler. */
  let queued = 0; // positions en cours de chiffrement
  function fast(msg) {
    if (!peer || ws?.readyState !== 1 || ws.bufferedAmount > 16_000 || queued > 2) return;
    queued++; send({ ...msg, t: 'f' }); out.then(() => queued--);
  }
  return { peer: () => peer, presse, fast, onFast: fn => { onFast = fn; }, get state() { return ws ? ws.readyState : -1; } };
}
