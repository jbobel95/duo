// duel.js — jouer à deux en même temps, en plein écran : horloge commune, départ synchronisé, positions 30 fois par seconde.
// Rien de ce qui passe ici n'est enregistré ; seuls les résultats le sont, par chaque jeu, dans `games`.
//
//   const stage = duel.open({ g: id de la partie, title, e })        ouvre l'écran de jeu (un seul à la fois)
//   stage.begin(game, { key, pause, solo })   attend l'autre (même `key`), puis 3-2-1 pour les deux au même instant
//        key   : manche en cours, par ex. 'm1' ; les deux téléphones doivent donner la même
//        pause : true = le jeu s'arrête si l'autre disparaît, et repart avec un 3-2-1 à son retour (air hockey)
//        solo  : true = on n'attend personne
//   stage.end()                               manche finie : `running` devient faux, l'image continue ; puis begin() suivant ou close()
//
//   game = {
//     frame(dt, t, running)      à chaque image. t = secondes depuis le départ, même valeur des deux côtés (négatif avant). Dessine toujours, ne simule que si running
//     state()                    → petit objet (nombres arrondis avec r2) envoyé à l'autre ~30 fois/s
//     recv(p, age)               l'état de l'autre vient d'arriver ; age = secondes depuis son envoi (déjà corrigé de l'horloge)
//     event(type, data, age)     événement ponctuel de l'autre (voir stage.send)
//     dispose()                  facultatif
//   }
//   stage.send(type, data)       événement sûr : arrive une seule fois, dans l'ordre, même après une microcoupure
//   stage.push()                 envoie l'état tout de suite (choc, but…) sans attendre le prochain envoi
//   stage.me, stage.other ('a'|'b') · stage.host (vrai pour un seul des deux) · stage.now() ms, horloge commune · stage.here() l'autre est là · stage.rtt ms
//   stage.root (plein écran, reçoit les doigts) · stage.hud (bandeau du haut) · stage.layer (au-dessus du jeu, sans bloquer les doigts)
//   stage.canvas · stage.R (moteur 3D, créé au premier usage, partagé ; null sans WebGL 2) · stage.ctx2d (ou dessin 2D : l'un OU l'autre)
//   stage.panel(html | null)     carte au centre (fin de manche…) ; les clics se lisent avec stage.on('click', e => …)
//   stage.flash(texte, ms)       gros texte qui claque · stage.sfx(nom, force) sons · stage.shake() · stage.face(w) texture 3D de l'avatar · stage.emo(w) son emoji, stage.name(w) son nom (robots 'c' et 'd' compris)
//   stage.on(type, fn)           écoute retirée à la fermeture : évènements du DOM sur root, ou 'close'
//   stage.joystick()             → { x, y } de -1 à 1 (y vers le bas), pouce n'importe où dans la moitié basse ; flèches au clavier
//   rng(graine) → fonction aléatoire identique sur les deux téléphones
import { createRenderer } from './gl3d.js';

export let duel = null; // l'instance de l'app
/** Joueurs en plus de la Duo Party, joués par le téléphone. */
export const BOTS = { c: { n: 'Boulon', e: '🤖' }, d: { n: 'Zorg', e: '👾' } };
const LOST = 2000, COUNT = 3400;
export const r2 = x => Math.round(x * 100) / 100;
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
/** Rapproche `a` de `b` en douceur, quel que soit le nombre d'images par seconde (tau = temps de réaction en s). */
export const ease = (a, b, dt, tau) => a + (b - a) * (1 - Math.exp(-dt / tau));
export function rng(seed) {
  let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

/* ================================================================ sons (fabriqués par le téléphone) */
let ac = null;
const muted = () => localStorage.getItem('duo:mute') === '1';
function audio() { if (muted()) return null; try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); return ac; } catch { return null; } }
function tone(a, t, f, d, g, w = 'sine') {
  const o = a.createOscillator(), v = a.createGain(); o.type = w; o.frequency.setValueAtTime(f[0], t);
  f.slice(1).forEach((x, i) => o.frequency.exponentialRampToValueAtTime(x, t + d * (i + 1) / (f.length - 1)));
  v.gain.setValueAtTime(.0001, t); v.gain.exponentialRampToValueAtTime(Math.max(.0002, g), t + .008); v.gain.exponentialRampToValueAtTime(.0001, t + d);
  o.connect(v).connect(a.destination); o.start(t); o.stop(t + d + .02);
}
function noise(a, t, d, g, freq, type = 'lowpass') {
  const n = Math.ceil(a.sampleRate * d), b = a.createBuffer(1, n, a.sampleRate), x = b.getChannelData(0); for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const s = a.createBufferSource(), f = a.createBiquadFilter(), v = a.createGain(); s.buffer = b; f.type = type; f.frequency.value = freq; v.gain.value = g; s.connect(f).connect(v).connect(a.destination); s.start(t);
}
const SFX = {
  tick: (a, t, v) => tone(a, t, [900, 700], .05, .08 * v, 'triangle'),
  hit: (a, t, v) => { tone(a, t, [320 + 500 * v, 180], .09, .1 + .2 * v, 'triangle'); noise(a, t, .04, .25 * v, 3000); },
  wall: (a, t, v) => tone(a, t, [240, 150], .07, .05 + .12 * v, 'square'),
  coin: (a, t, v) => { tone(a, t, [988], .07, .1 * v, 'square'); tone(a, t + .07, [1319], .22, .1 * v, 'square'); },
  star: (a, t) => [784, 988, 1175, 1568].forEach((f, i) => tone(a, t + i * .09, [f], .28, .13, 'triangle')),
  jump: (a, t, v) => tone(a, t, [300, 720], .16, .12 * v, 'triangle'),
  land: (a, t, v) => noise(a, t, .09, .3 * v, 500),
  bad: (a, t, v) => tone(a, t, [330, 110], .32, .16 * v, 'sawtooth'),
  boom: (a, t, v) => { noise(a, t, .5, .8 * v, 420); tone(a, t, [140, 38], .4, .35 * v); },
  slip: (a, t) => tone(a, t, [500, 1300, 240], .4, .13, 'triangle'),
  whoosh: (a, t, v) => noise(a, t, .3, .35 * v, 1400, 'bandpass'),
  beep: (a, t) => tone(a, t, [520], .14, .14, 'triangle'),
  go: (a, t) => tone(a, t, [1040], .4, .16, 'triangle'),
  goal: (a, t) => { [523, 659, 784, 1047].forEach((f, i) => tone(a, t + i * .08, [f], .3, .16, 'square')); noise(a, t, .5, .25, 2500, 'highpass'); },
  win: (a, t) => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(a, t + i * .13, [f], .3, .15, 'triangle')),
  lose: (a, t) => [392, 370, 349, 330].forEach((f, i) => tone(a, t + i * .2, [f, f * .97], .28, .13, 'triangle')),
  dice: (a, t) => { for (let i = 0; i < 6; i++) noise(a, t + i * .06 + Math.random() * .02, .04, .4, 1800, 'bandpass'); },
  prout: (a, t, v) => { const o = a.createOscillator(), g = a.createGain(), l = a.createBiquadFilter(), d = .35 + Math.random() * .3; o.type = 'sawtooth'; l.type = 'lowpass'; l.frequency.value = 600; l.Q.value = 5; for (let i = 0, f = 95; i < 12; i++) { f = clamp(f + (Math.random() - .52) * 34, 48, 150); o.frequency.linearRampToValueAtTime(f, t + d * (i + 1) / 12); } for (let i = 0; i < d * 26; i++) g.gain.setValueAtTime(i % 2 ? .12 * v : .5 * v, t + i / 26); g.gain.linearRampToValueAtTime(.0001, t + d); o.connect(l).connect(g).connect(a.destination); o.start(t); o.stop(t + d); },
};
export function sfx(name, v = 1) { const a = audio(); if (a && SFX[name]) try { SFX[name](a, a.currentTime + .005, clamp(v, .05, 1)); } catch { /* son impossible : tant pis */ } }

/* ================================================================ */
export function createDuel(api) {
  const { esc, ic, av, me, other, nameOf, haptic, toast, reducedMotion, store } = api;
  let S = null;                   // l'écran ouvert
  const waits = {};               // partie → dernière fois que l'autre nous y attendait
  const clock0 = Date.now() - performance.now(), raw = () => clock0 + performance.now();

  api.onFast(m => {
    if (S && m.g === S.g) return S.receive(m);
    if (!m.k || m.o) return;      // manche finie, ou écran fermé
    // l'autre attend dans une partie que je n'ai pas ouverte
    const last = waits[m.g] || 0; waits[m.g] = Date.now();
    if (Date.now() - last > 20_000) api.onWait(m.g);
  });
  /** L'autre est-il en train de m'attendre dans cette partie ? */
  const waiting = g => Date.now() - (waits[g] || 0) < 3000;

  function open({ g, title = '', e = '🎮' }) {
    S?.close();
    const m = store.get('games', g), I = me(), O = other(I), host = (m?.by || 'a') === I;
    const root = document.createElement('div');
    root.className = 'du'; root.dataset.g = g;
    root.innerHTML = `<canvas class="du-cv"></canvas><div class="du-layer"></div>
      <div class="du-top"><button type="button" class="du-btn" data-du="close" aria-label="Quitter">${ic('close')}</button><div class="du-hud"></div><button type="button" class="du-btn" data-du="emo" aria-label="Réagir">😜</button></div>
      <div class="du-emos" hidden>${['😂', '😱', '😘', '🔥', '😈', '💨'].map(x => `<button type="button" data-emo="${x}">${x}</button>`).join('')}</div>
      <div class="du-big"></div><div class="du-panel" hidden></div><div class="du-fx"></div>`;
    document.body.appendChild(root);
    document.documentElement.classList.add('du-on');
    const q = s => root.querySelector(s), offs = [], closers = [];
    const canvas = q('.du-cv'), big = q('.du-big'), panel = q('.du-panel');
    let R, ctx, joy = null, joyAsk = false, joyOn = false,  game = null, key = null, opt = {}, over = false, raf = 0, last = performance.now(), sentAt = 0, dead = false, wakeLock = null;
    let start = null;             // { k, s: heure du départ, h: heure de la (re)prise, v: version }
    let pausedAt = 0, shown = '', userPanel = null;
    /* ---- réseau */
    const mine = Math.random().toString(36).slice(2, 8);
    let off = 0, best = Infinity, samples = [], synced = false, rtt = 0, heard = 0, peerKey = null, peerIn = null, peerRaw = 0, peerRawAt = 0;
    let outN = 0, outQ = [], inN = 0, inbox = []; const past = new Set();
    const now = () => raw() + (host ? 0 : off);
    const here = () => performance.now() - heard < LOST && api.peer();

    function packet() {
      return { g, c: Math.round(raw()), e: peerRaw ? [peerRaw, Math.round(performance.now() - peerRawAt)] : 0, i: mine, k: key, o: over ? 1 : 0,
        s: start ? [start.k, start.s, start.h, start.v] : 0, q: outQ, a: [peerIn, inN], v: game && !opt.solo ? game.state?.() : 0 };
    }
    function transmit() { sentAt = performance.now(); api.fast(packet()); }
    function receive(p) {
      heard = performance.now(); peerRaw = p.c; peerRawAt = heard;
      if (p.i !== peerIn) { if (peerIn && start && host && opt.pause && !over) pausedAt ||= now(); peerIn = p.i; // l'autre a rouvert son écran : nouveau 3-2-1
        inN = 0; inbox = []; samples = []; best = Infinity; }
      if (p.e) {
        const r = Math.max(0, raw() - p.e[0] - p.e[1]), o = p.c + r / 2 - raw();
        if (r < 3000) { samples.push([r, o]); if (samples.length > 40) samples.shift(); const b = samples.reduce((x, y) => (y[0] < x[0] ? y : x)); rtt = b[0]; best = b[0]; off = b[1]; synced = true; }
      }
      const age = clamp((raw() + off - p.c) / 1000, 0, 1);
      peerKey = p.k;
      if (p.a[0] === mine) outQ = outQ.filter(x => x[0] > p.a[1]);
      if (p.s && p.s[0] === key && (!start || p.s[3] > start.v)) { if (!start && host && opt.pause && !over) pausedAt = now(); start = { k: p.s[0], s: p.s[1], h: p.s[2], v: p.s[3] }; }
      for (const x of p.q || []) if (x[0] > inN) { inN = x[0]; inbox.push(x); } // jamais « === inN + 1 » : un écran rouvert repart de zéro alors que les numéros continuent
      if (game && p.k === key && p.v) game.recv?.(p.v, age);
      drain();
    }
    function drain() {
      inbox = inbox.filter(([, k, type, data, at]) => {
        if (type === '·emo') { burst(data); return false; }
        if (k !== key) return !past.has(k);
        game?.event?.(type, data, clamp((now() - at) / 1000, 0, 5)); return false;
      });
    }
    function send(type, data = null) { outQ.push([++outN, key, type, data, Math.round(now())]); if (outQ.length > 60) outQ.shift(); transmit(); }

    /* ---- départ, pause */
    function begin(gm, o = {}) {
      if (key !== null && key !== o.key) past.add(key);
      if (game && game !== gm) { try { game.dispose?.(); } catch (x) { console.warn('[duo] jeu :', x); } }
      if (gm !== game) { joyOn = joyAsk; joyAsk = false; } // le joystick ne sert qu'au jeu qui l'a demandé
      game = gm; opt = o; key = o.key; over = false; start = null; pausedAt = 0; setPanel(null);
      if (o.solo) start = { k: key, s: now() + COUNT, h: now() + COUNT, v: 1 };
      drain(); transmit();
    }
    function referee() {
      if (!key || over || opt.solo) return;
      const both = here() && synced && peerKey === key;
      if (!start) { if (host && both) { const s = Math.round(now() + COUNT); start = { k: key, s, h: s, v: 1 }; transmit(); } return; }
      if (!opt.pause || !host) return;
      if (!here()) { if (!pausedAt && now() > start.h) pausedAt = now(); }
      else if (pausedAt && both) { const h = Math.round(now() + COUNT); start = { k: key, s: Math.round(start.s + h - pausedAt), h, v: start.v + 1 }; pausedAt = 0; transmit(); }
    }
    function overlay(running) {
      let s = '';
      if (key && !over) {
        if (!start) s = 'wait';
        else if (now() < start.h) s = 'c' + Math.min(3, Math.ceil((start.h - now()) / 1000));
        else if (!running) s = 'pause';
        else if (now() - start.h < 700) s = 'go';
      }
      if (s === shown) return;
      const was = shown; shown = s;
      big.className = 'du-big ' + (s[0] === 'c' ? 'count' : s);
      if (s === 'wait' || s === 'pause') {
        big.innerHTML = `<div class="du-card"><div class="du-duo">${av(I, 'mid')}<i></i>${av(O, 'mid')}</div><b>${s === 'wait' ? `En attente de ${esc(nameOf(O))}…` : `${esc(nameOf(O))} n'est plus là, on attend…`}</b>
          <small>${s === 'wait' ? 'Le jeu démarre dès que vous êtes là tous les deux.' : 'Ça reprend tout seul.'}</small><button type="button" class="btn ghost sm" data-du="ping">🔔 Prévenir ${esc(nameOf(O))}</button></div>`;
      } else if (s) { big.innerHTML = `<span class="du-n">${s === 'go' ? 'GO !' : s[1]}</span>`; sfx(s === 'go' ? 'go' : 'beep'); if (s === 'go') haptic(20); }
      else big.innerHTML = '';
      if (was === 'wait' && s) haptic([8, 40, 8]);
    }
    function loop() {
      if (dead) return;
      raf = requestAnimationFrame(loop);
      const n = performance.now(), dt = Math.min(.05, (n - last) / 1000); last = n;
      referee();
      const running = !!start && !over && now() >= start.h && !(opt.pause && !opt.solo && !here());
      overlay(running);
      try { game?.frame(dt, start ? (now() - start.s) / 1000 : -9, running); } catch (x) { if (!loop.err) { loop.err = 1; console.warn('[duo] jeu :', x); } }
      if (n - sentAt > (running ? 32 : start && key ? 120 : 250)) transmit();
    }

    /* ---- affichage */
    function setPanel(html) { userPanel = html; panel.hidden = !html; panel.innerHTML = html ? `<div class="du-card">${html}</div>` : ''; return panel.firstElementChild; }
    function flash(text, ms = 1100) { const d = document.createElement('div'); d.className = 'du-flash'; d.textContent = text; q('.du-fx').appendChild(d); d.style.setProperty('--ms', ms + 'ms'); setTimeout(() => d.remove(), ms); }
    function shakeIt() { if (!reducedMotion()) canvas.animate([{ transform: 'translate(7px,-5px)' }, { transform: 'translate(-6px,4px)' }, { transform: 'translate(4px,3px)' }, { transform: 'none' }], { duration: 260 }); }
    function burst(x) {
      if (x === '💨') sfx('prout', .8);
      for (let i = 0; i < 8; i++) {
        const s = document.createElement('span'); s.textContent = x; s.className = 'du-e'; s.style.left = 15 + Math.random() * 70 + '%'; q('.du-fx').appendChild(s);
        s.animate([{ transform: 'translateY(0) scale(.4)', opacity: 0 }, { opacity: 1, offset: .15 }, { transform: `translate(${(Math.random() - .5) * 90}px,-60vh) scale(${.9 + Math.random()}) rotate(${(Math.random() - .5) * 60}deg)`, opacity: 0 }], { duration: 1500 + Math.random() * 700, delay: i * 60, easing: 'ease-out', fill: 'backwards' }).onfinish = () => s.remove();
      }
    }
    const listen = (t, fn, target = root, o) => { target.addEventListener(t, fn, o); offs.push(() => target.removeEventListener(t, fn, o)); };
    listen('pointerdown', e => { if (!e.target.closest('.du-emos,[data-du="emo"]')) q('.du-emos').hidden = true; }, root, true); // toucher ailleurs referme les réactions
    function on(type, fn) { if (type === 'close') closers.push(fn); else listen(type, fn); }
    listen('touchmove', e => { if (!e.target.closest('.du-scroll')) e.preventDefault(); }, root, { passive: false });
    listen('contextmenu', e => e.preventDefault());
    { const t0 = performance.now(); let last = 0; // plus de nouvelles de l'autre : on vérifie notre connexion, souvent au début puis de temps en temps
      const t = setInterval(() => { const n = performance.now(), mute = n - Math.max(heard, t0); if (mute > LOST && n - last > (mute < 60_000 ? 1900 : 15_000)) { last = n; api.presse?.(); } }, 1000); offs.push(() => clearInterval(t)); }
    listen('pointerdown', () => audio());
    listen('click', e => {
      const d = e.target.closest('[data-du]')?.dataset.du, x = e.target.closest('[data-emo]')?.dataset.emo;
      if (x) { q('.du-emos').hidden = true; outQ.push([++outN, key, '·emo', x, Math.round(now())]); transmit(); burst(x); haptic(6); }
      else if (d === 'close') { haptic(5); close(); }
      else if (d === 'emo') { q('.du-emos').hidden = !q('.du-emos').hidden; haptic(5); }
      else if (d === 'ping') { store.upsert('games', { id: `${g}|ping|${I}`, kind: 'duel-ping', g, w: I, at: Date.now() }, { notify: true }); haptic(8); toast(`🔔 Notification envoyée à ${nameOf(O)}`); }
    });
    const wake = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then(w => { if (dead) w.release(); else wakeLock = w; }).catch(() => {}); };
    wake(); listen('visibilitychange', wake, document);

    function joystick() {
      joyAsk = true;
      if (joy) { root.querySelector('.du-joy').style.display = ''; return joy; }
      joy = { x: 0, y: 0, on: false };
      const el = document.createElement('div'); el.className = 'du-joy'; el.innerHTML = '<i></i>'; el.hidden = true; root.insertBefore(el, q('.du-top'));
      let id = null, cx = 0, cy = 0; const L = 46, keys = {};
      const set = (dx, dy) => { const d = Math.hypot(dx, dy), k = d > L ? L / d : 1; if (d > L) { cx += dx - dx * k; cy += dy - dy * k; el.style.left = cx + 'px'; el.style.top = cy + 'px'; } const v = d < 5 ? 0 : 1; joy.x = dx * k / L * v; joy.y = dy * k / L * v; el.firstChild.style.transform = `translate(${dx * k}px,${dy * k}px)`; };
      const up = e => { if (e.pointerId !== id) return; id = null; joy.x = joy.y = 0; joy.on = false; el.hidden = true; };
      listen('pointerdown', e => { if (!joyOn || id !== null || e.target.closest('button,.du-panel') || e.clientY < innerHeight * .3) return; id = e.pointerId; const b = root.getBoundingClientRect(); cx = e.clientX - b.left; cy = e.clientY - b.top; el.style.left = cx + 'px'; el.style.top = cy + 'px'; el.hidden = false; joy.on = true; set(0, 0); });
      listen('pointermove', e => { if (e.pointerId === id) { const b = root.getBoundingClientRect(); set(e.clientX - b.left - cx, e.clientY - b.top - cy); } });
      listen('pointerup', up); listen('pointercancel', up);
      const kb = d => e => { const k = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd' }[e.key]; if (!k) return; keys[k] = d; const x = (keys.r || 0) - (keys.l || 0), y = (keys.d || 0) - (keys.u || 0), n = Math.hypot(x, y) || 1; joy.x = x / n; joy.y = y / n; };
      listen('keydown', kb(1), window); listen('keyup', kb(0), window);
      return joy;
    }

    function close() {
      if (dead) return;
      key = null; transmit(); // dit à l'autre que je quitte
      dead = true; cancelAnimationFrame(raf);
      try { game?.dispose?.(); } catch (x) { console.warn('[duo] jeu :', x); }
      for (const f of offs) f();
      R?.dispose(); wakeLock?.release().catch(() => {});
      root.remove(); document.documentElement.classList.remove('du-on');
      if (S === stage) S = null;
      for (const f of closers) f();
    }

    const stage = {
      g, me: I, other: O, host, root, canvas, hud: q('.du-hud'), layer: q('.du-layer'), begin, close, send, push: transmit, receive, now, here, on, flash, sfx, joystick,
      end() { over = true; transmit(); }, panel: setPanel, shake: shakeIt, burst,
      get key() { return key; }, get rtt() { return rtt; }, get closed() { return dead; }, get peerKey() { return here() ? peerKey : null; },
      get R() { if (R === undefined) R = createRenderer(canvas); return R; },
      get ctx2d() { return ctx ||= canvas.getContext('2d'); },
      emo: w => BOTS[w]?.e || api.emoOf(w), name: w => BOTS[w]?.n || nameOf(w),
      face(w) {
        const x = BOTS[w]?.e || api.emoOf(w); if (x) return stage.R.emoji(x);
        return stage.R.texture('face' + w, 160, 160, c => { const gr = c.createLinearGradient(0, 0, 160, 160); gr.addColorStop(0, w === 'a' ? '#8f74ff' : '#ff7aa0'); gr.addColorStop(1, w === 'a' ? '#c3b3ff' : '#ffc08f'); c.fillStyle = gr; c.beginPath(); c.arc(80, 80, 70, 0, 7); c.fill(); c.lineWidth = 8; c.strokeStyle = '#fff'; c.stroke(); c.fillStyle = '#fff'; c.font = '900 84px -apple-system,"Segoe UI",Roboto,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText((nameOf(w)[0] || '?').toUpperCase(), 80, 86); });
      },
    };
    S = stage; loop();
    return stage;
  }
  return duel = { open, waiting, sfx, get stage() { return S; }, close: () => S?.close() };
}
