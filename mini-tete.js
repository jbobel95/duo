// mini-tete.js — quatre mini-jeux de la Duo Party où tout se passe dans la tête : « Le chef d'orchestre », « Où est le canard ? »,
// « Cherchez l'intrus », « Théâtre d'ombres ». Contrat : voir minis.js.
// Le tirage (suites, mélanges, foules, silhouettes) vient de la graine : le même des deux côtés. Chacun avance à son rythme, sauf les gobelets,
// calés sur `t` (horloge commune). Chacun ne compte que SES points ; l'autre reçoit seulement de quoi les afficher.
// Robots ('c', 'd') : leur partie entière est tirée d'avance par bot(), une liste de { t, n } rejouée à l'écran.
import { rng, clamp, lerp, ease } from './duel.js';
import { drawPerso, mix, TEAM } from './gl3d.js';

const { PI, sin, cos, abs, min, max, floor, round, random, hypot } = Math, TAU = PI * 2;
const back = x => { x = clamp(x, 0, 1) - 1; return 1 + 2.7 * x * x * x + 1.7 * x * x; }; // arrivée avec un petit dépassement
const doux = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const pt = n => `${n} point${n > 1 ? 's' : ''}`;
const melange = (l, r) => { for (let i = l.length; i-- > 1;) { const j = floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
const buzz = p => { try { if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(p); } catch { /* pas de vibreur */ } };
const CONF = ['#ff5c8a', '#ffd23f', '#7c5cff', '#4fd1a5', '#ffffff'];
const horsJeu = e => e.target.closest?.('button,.du-panel,.du-emos');

/* ---- notes de musique : stage.sfx n'a pas de hauteur réglable */
let ac = null;
function audio() { try { if (localStorage.getItem('duo:mute') === '1') return null; ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); return ac; } catch { return null; } }
function note(f, d = .3, g = .13, w = 'triangle', dans = 0, vers = f) {
  const a = audio(); if (!a) return;
  try { const t = a.currentTime + .005 + dans, o = a.createOscillator(), v = a.createGain(); o.type = w; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(vers, t + d); v.gain.setValueAtTime(.0001, t); v.gain.exponentialRampToValueAtTime(g, t + .012); v.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(v).connect(a.destination); o.start(t); o.stop(t + d + .02); } catch { /* tant pis */ }
}
const coin = (g = .12) => { for (const i of [0, .15]) { note(640, .12, g, 'sawtooth', i, 380); note(320, .12, g * .6, 'square', i, 200); } }; // coin coin

const CSS = `
.mt { position: absolute; inset: 0; font-weight: 850; }
.mt [hidden] { display: none !important; }
.mt-bar { position: absolute; left: 12px; right: 12px; top: calc(env(safe-area-inset-top, 0px) + 60px); display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.mt-bar .du-pill { min-width: 76px; justify-content: center; }
.mt-mid { font-style: normal; font-size: 15px; padding: 5px 12px; border-radius: 99px; background: rgba(12, 8, 28, .5); font-variant-numeric: tabular-nums; }
.mt-mid:empty { visibility: hidden; } .mt-mid.fin { background: #d3214a; }
.mt .hop { animation: mt-hop .35s; }
@keyframes mt-hop { 40% { transform: scale(1.28); } }
.mt-bots { position: absolute; left: 0; right: 0; top: calc(env(safe-area-inset-top, 0px) + 103px); display: flex; justify-content: center; gap: 8px; }
.mt-bots .du-pill { font-size: 14px; padding: 4px 11px; }
.mt .p-c { box-shadow: inset 0 0 0 2px #14b8a6; } .mt .p-d { box-shadow: inset 0 0 0 2px #f59e0b; }
.mt-say { position: absolute; left: 10px; right: 10px; text-align: center; font-size: clamp(24px, 8vw, 36px); font-weight: 900; line-height: 1.05; letter-spacing: -.02em; text-shadow: 0 3px 0 rgba(0, 0, 0, .3), 0 0 20px rgba(0, 0, 0, .6); }
.mt-pop { animation: mt-pop .34s cubic-bezier(.34, 1.56, .64, 1); }
@keyframes mt-pop { from { transform: scale(1.6) rotate(-3deg); } }
.mt-dots { position: absolute; left: 20px; right: 20px; display: flex; justify-content: center; gap: 7px; }
.mt-dots i { width: 15px; height: 15px; border-radius: 50%; background: rgba(12, 8, 28, .45); box-shadow: inset 0 0 0 2px rgba(255, 255, 255, .5); }
.mt-dots i.on { background: #ffe27a; box-shadow: 0 0 12px #ffd23f; animation: mt-hop .3s; }
.mt-dots i.no { background: #ff4d6d; box-shadow: 0 0 12px #ff4d6d; }
.mt-stop { position: absolute; inset: 0; box-shadow: inset 0 0 0 9px #ff3b57, inset 0 0 80px rgba(255, 40, 70, .75); }
.mt-stop i { position: absolute; left: 50%; bottom: calc(env(safe-area-inset-bottom, 0px) + 30px); width: 170px; height: 13px; margin-left: -85px; border-radius: 13px; background: rgba(12, 8, 28, .6); overflow: hidden; }
.mt-stop i::after { content: ''; display: block; height: 100%; border-radius: 13px; background: #ff5c74; transform-origin: 0 0; transform: scaleX(var(--k, 1)); }`;

/* ================================================================ outils communs */
/** Forme tournée autour de y : profil [[rayon, y]…] de bas en haut ; un point répété = arête vive. */
const tour = (R, key, prof, n = 22) => R.geo('mt-t' + key, () => {
  const o = { pos: [], nor: [], uv: [], idx: [] }, L = prof.length, eq = (a, b) => a[0] === b[0] && a[1] === b[1];
  prof.forEach((p, i) => {
    const a = i && !eq(prof[i - 1], p) ? prof[i - 1] : p, b = i < L - 1 && !eq(prof[i + 1], p) ? prof[i + 1] : p, dr = b[0] - a[0], dy = b[1] - a[1], l = hypot(dr, dy) || 1;
    for (let j = 0; j <= n; j++) { const f = j / n * TAU, c = cos(f), s = sin(f); o.pos.push(p[0] * c, p[1], p[0] * s); o.nor.push(dy / l * c, -dr / l, dy / l * s); if (i && j) { const q = i * (n + 1) + j; o.idx.push(q - n - 2, q - 1, q, q - n - 2, q, q - n - 1); } }
  });
  return o;
});
/** Anneau debout (axe z), diamètre extérieur 1, épaisseur `e` ; `arc` = part du tour, à partir de la droite. */
const tore = (R, e, arc = 1) => R.geo(`mt-o${e}|${arc}`, () => {
  const o = { pos: [], nor: [], uv: [], idx: [] }, U = 26, V = 8, r = e / 2, G = .5 - r;
  for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) { const f = i / U * TAU * arc, a = j / V * TAU, n = [cos(a) * cos(f), cos(a) * sin(f), sin(a)]; o.pos.push(G * cos(f) + r * n[0], G * sin(f) + r * n[1], r * n[2]); o.nor.push(...n); if (i && j) { const q = i * (V + 1) + j; o.idx.push(q - V - 2, q - 1, q, q - V - 2, q, q - V - 1); } }
  return o;
});
/** Petite bille légère, pour les foules. */
const bille = R => R.geo('mt-bille', () => {
  const o = { pos: [], nor: [], uv: [], idx: [] }, U = 14, V = 9;
  for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) { const a = j / V * PI, f = i / U * TAU, n = [sin(a) * cos(f), cos(a), sin(a) * sin(f)]; o.pos.push(...n.map(x => x / 2)); o.nor.push(...n); if (i && j) { const q = j * (U + 1) + i; o.idx.push(q - U - 2, q - 1, q, q - U - 2, q, q - U - 1); } }
  return o;
});
/** Bâton de a à b, dans un dessin `r` (moteur ou R.bake). */
const baton = (r, a, b, e, c, g = r.cyl) => { const d = b.map((x, i) => x - a[i]), l = hypot(...d) || 1; r.draw(g, { p: a.map((x, i) => (x + b[i]) / 2), r: [Math.acos(clamp(d[1] / l, -1, 1)), Math.atan2(d[0], d[2]), 0], s: [e, l, e], c }); };

/** Le nécessaire de chaque jeu : calque HTML, reprise après un départ, écouteurs, particules, textes qui s'envolent, robots. */
function kit(stage, id, seed, html, bots, sim, fin) {
  const R = stage.R, el = document.createElement('div'), offs = [], bits = [], says = [], shown = new Map(), memo = `${stage.g}|${id}|${seed}`, I = stage.me, O = stage.other;
  el.className = 'mt mt-' + id;
  el.innerHTML = `<style>${CSS}</style><div class="mt-bar"><span class="du-pill p-a mt-a"></span><i class="mt-mid"></i><span class="du-pill p-b mt-b"></span></div>${bots.length ? `<div class="mt-bots">${bots.map(b => `<span class="du-pill p-${b.w} mt-${b.w}"></span>`).join('')}</div>` : ''}<div class="mt-say"></div>${html}`;
  stage.layer.appendChild(el);
  const q = s => el.querySelector(s); let vu = false, dernier = 99;
  const K = {
    R, el, q, I, O, cast: ['a', ...bots.map(b => b.w), 'b'], P: {},
    B: Object.fromEntries(bots.map(b => [b.w, { ...sim(seed, b.level, b.w), next: 0 }])),
    /** Quitté puis revenu pendant le même mini-jeu (même graine, même heure de départ) : rend ce que j'avais gardé. */
    reprise(t) {
      if (vu || t < -5) return null; vu = true;
      try { const s = JSON.parse(sessionStorage.getItem('duo:mt')); if (s?.k === memo && abs(s.s - (stage.now() - t * 1000)) < 4000) return s.v; } catch { /* rien de gardé */ }
      return null;
    },
    garde(t, v) { if (vu) try { sessionStorage.setItem('duo:mt', JSON.stringify({ k: memo, s: round(stage.now() - t * 1000), v })); } catch { /* tant pis */ } },
    on(type, fn) { stage.root.addEventListener(type, fn); offs.push(() => stage.root.removeEventListener(type, fn)); },
    off() { offs.splice(0).forEach(f => f()); el.remove(); },
    /** Où est le doigt, en pixels du dessin. */
    doigt(e) { const b = stage.canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; },
    /** Change un texte seulement s'il est différent ; `cls` = petite animation relancée. */
    put(s, text, cls) { if (shown.get(s) === text) return; shown.set(s, text); const n = q(s); n.textContent = text; if (cls) { n.classList.remove(cls); void n.offsetWidth; n.classList.add(cls); } },
    say(text) { K.put('.mt-say', text, 'mt-pop'); },
    pills(t, mien, sien, mid) {
      for (const w of K.cast) K.put('.mt-' + w, `${stage.emo(w) || stage.name(w)[0]} ${w === I ? mien : w === O ? sien : K.B[w].at(t)}`, 'hop');
      const s = Math.ceil(fin - t); K.put('.mt-mid', mid ?? (t < 0 ? '' : `⏱ ${clamp(s, 0, fin)}`), s < 6 ? 'hop' : '');
      if (mid == null) { q('.mt-mid').classList.toggle('fin', t > 0 && s < 6); if (s < dernier && s < 6 && s > 0 && t > 0) stage.sfx('tick', .8); dernier = s; }
    },
    /** Ce qu'un robot vient de faire depuis la dernière image. */
    robots(t, fn) { for (const w in K.B) { const b = K.B[w]; for (let x; (x = b.hits[b.next]) && x.t <= t; b.next++) if (t - x.t < .4) fn(w, x); } },
    joie(w, d = .7) { K.P[w].joie = d; K.P[w].mal = 0; }, mal(w, d = .9) { K.P[w].mal = d; K.P[w].joie = 0; },
    burst(p, n, { v = 3, up = 4, d = .7, c = CONF, s = .17, g = 10, k = 'ball', glow = 0, sol = .05 } = {}) {
      for (; n-- > 0 && bits.length < 120;) { const a = random() * TAU, f = v * (.4 + random() * .7); bits.push({ p: [...p], v: [cos(a) * f, up * (.5 + random() * .7), sin(a) * f], l: 0, d: d * (.7 + random() * .6), c: c[floor(random() * c.length)], s: s * (.6 + random() * .8), g, k, glow, sol, r: random() * TAU }); }
    },
    /** Texte (ou emoji avec e: 1) qui s'envole d'un point de la scène. */
    vole(p, text, color = '#ffe27a', s = .8, d = 1, e = 0) { says.push({ p, text, color, s, d, e, l: 0 }); if (says.length > 12) says.shift(); },
    fx(dt) {
      for (let i = bits.length; i--;) {
        const b = bits[i]; b.l += dt; if (b.l > b.d) { bits.splice(i, 1); continue; }
        b.v[1] -= b.g * dt; for (let j = 0; j < 3; j++) b.p[j] += b.v[j] * dt;
        if (b.p[1] < b.sol && b.v[1] < 0) { b.p[1] = b.sol; b.v[1] *= -.4; }
        R.draw(R[b.k], { p: b.p, r: [b.r + b.l * 5, b.r + b.l * 7, 0], s: b.s * (1 - (b.l / b.d) ** 2), c: b.c, glow: b.glow, shadow: false });
      }
      for (let i = says.length; i--;) {
        const b = says[i], f = (b.l += dt) / b.d; if (f > 1) { says.splice(i, 1); continue; }
        R.sprite(b.e ? R.emoji(b.text) : R.text(b.text, { color: b.color }), { p: [b.p[0], b.p[1] + f * .8, b.p[2]], s: b.s * back(f * 5), a: min(1, (1 - f) * 3), bias: 60 });
      }
    },
    /** Un personnage avec son humeur ; `o` complète ou remplace. */
    perso(w, p, T, dt, o = {}) {
      const m = K.P[w], j = m.joie > 0, x = m.mal > 0; m.joie = max(0, m.joie - dt); m.mal = max(0, m.mal - dt);
      drawPerso(R, { w, face: stage.face(w), t: T + (w === 'a' ? 0 : 1.3), pose: j ? 'up' : x ? 'fall' : null, tilt: x ? [0, sin(T * 22) * .13] : [0, sin(T * 2 + p[0]) * .03], ...o, p: [p[0], p[1] + (j ? abs(sin(T * 11)) * .4 : 0) + (o.saut || 0), p[2]] });
    },
    /** Champ de vision gardé en largeur sur les téléphones plus étroits que ceux des essais. */
    fov(f) { const a = (stage.canvas.clientWidth || 375) / (stage.canvas.clientHeight || 760); return a < .49 ? Math.atan(Math.tan(f * PI / 360) * .49 / a) * 360 / PI : f; },
    /** Fin : une seule fois, compare les scores affichés et fait danser qui a le plus. */
    verdict(t, mien, sien) {
      if (t < fin) return null; const all = Object.fromEntries(K.cast.map(w => [w, w === I ? mien : w === O ? sien : K.B[w].score])), top = max(...Object.values(all));
      if (!K.fini) { K.fini = 1; stage.sfx(mien === top ? 'win' : 'go'); buzz(20); }
      for (const w of K.cast) if (all[w] === top) K.P[w].joie = max(K.P[w].joie, .1);
      return top;
    },
  };
  for (const w of K.cast) K.P[w] = { joie: 0, mal: 0 };
  return K;
}
/** Robot fait d'une liste de coups { t, n } : score final et score à l'instant t. */
const robot = hits => ({ hits, score: hits.reduce((s, x) => s + x.n, 0), at: t => hits.reduce((s, x) => (x.t <= t ? s + x.n : s), 0) });
const vitesse = (u, plein, zero) => round(5 * clamp((zero - u) / (zero - plein), 0, 1)); // 5 points de rapidité au plus

/* ================================================================ 1. Le chef d'orchestre */
const DFIN = 30, TROP = .55, OUPS = 1.2; // durée ; pause après une suite réussie, après une erreur
const FORMES = ['heart', 'star', 'ring', 'gem', 'tri', 'box'], VIFS = ['#ff4f86', '#ffc21f', '#22c7b4', '#7d6bff', '#ff8a3c', '#4aa8ff'];
const GAMMES = [[0, 4, 7, 12, 9, 16], [0, 3, 7, 12, 10, 15], [0, 2, 5, 9, 12, 7], [0, 5, 7, 12, 3, 10], [0, 4, 8, 12, 6, 14]]; // demi-tons
const SOIRS = [ // ambiances : ciel, brume, soleil, rideau (2), parquet (2), estrade, ce qui tombe
  { bg: ['#120b33', '#5a2a86'], fog: '#2b1a5c', sun: [.72, .56, .5], sky: [.62, .54, .9], r: ['#a3204f', '#c22a5f'], p: ['#3a2a6e', '#463481'], e: '#7a2f63', f: '#fff3b0' },
  { bg: ['#4a1f6b', '#ff8d5c'], fog: '#a34a63', sun: [.95, .58, .36], sky: [.72, .54, .74], r: ['#0f6b74', '#148792'], p: ['#7b3b4e', '#8d485a'], e: '#4c2450', f: '#ffb3c8' },
  { bg: ['#04202f', '#1c9c86'], fog: '#0f4a52', sun: [.5, .68, .66], sky: [.46, .78, .84], r: ['#33308c', '#4340ab'], p: ['#17485a', '#1f586b'], e: '#24306e', f: '#c9fff0' },
  { bg: ['#38aef5', '#e8f8ff'], fog: '#bfe6fb', sun: [.72, .62, .46], sky: [.7, .74, .86], r: ['#d7383f', '#f0514f'], p: ['#c98a57', '#d79a66'], e: '#a1523a', f: '#ffffff' },
];
/** Le bal du jour : règle ('quatre' pads, 'six' pads, 'balade' = les pads changent de place après chaque suite), couleurs, symboles, notes, tempo, longueur de départ, ambiance. */
function bal(seed) {
  const r = rng(seed + '|bal'), regle = ['quatre', 'six', 'balade'][floor(r() * 3)], n = regle === 'six' ? 6 : 4, c = melange([...VIFS], r), g = melange([...FORMES], r), gm = GAMMES[floor(r() * 5)], base = 330 * 2 ** (floor(r() * 8) / 12);
  const lieux = Array.from({ length: n }, (_, i) => ({ x: i % 2 ? 1.12 : -1.12, z: n > 4 ? .7 + floor(i / 2) * 1.6 : 1.05 + floor(i / 2) * 2.2 })), ordres = [[...lieux.keys()]];
  while (ordres.length < 24) { const a = ordres.at(-1); let b; do b = melange([...a], r); while (b.every((x, i) => x === a[i])); ordres.push(regle === 'balade' ? b : a); }
  const L0 = r() < .5 ? 2 : 3, tempo = .42 + r() * .1, amb = floor(r() * 4);
  return { regle, n, L0, amb, tempo, h: n > 4 ? 1.48 : 2.08, pads: lieux.map((_, i) => ({ c: c[i], g: g[i], f: base * 2 ** (gm[i] / 12) })), ou: (i, k) => lieux[ordres[min(k, 23)][i]], pas: k => max(.27, tempo - .025 * k) };
}
/** La suite n° v : la même pour tous. On n'en joue que le début, de plus en plus long. Jamais trois fois de suite le même pad, et au moins deux pads dans les trois premiers. */
function suite(seed, v, n) { const r = rng(`${seed}|danse|${v}`), l = []; while (l.length < 24) { const x = floor(r() * n); if (l.at(-1) !== x || (l.length > 1 && l.at(-2) !== x)) l.push(x); } return l; }

function botDanse(seed, level, w) {
  const r = rng(`${seed}|danse|${w}${level}`), hits = [], D = bal(seed); let t = .2, L = D.L0, k = 0, v = 0; const forme = .9 + r() * .2;
  while (t < DFIN) {
    const S = suite(seed, v, D.n); t += L * D.pas(k) + [.34, .26, .2][level]; let ok = true;
    for (let i = 0; i < L && ok; i++) {
      t += [.5, .4, .32][level] * forme * (.8 + r() * .4) * (D.regle === 'balade' && k ? 1.22 : D.n > 4 ? 1.1 : 1);
      ok = r() > [.03, .016, .008][level] * (1 + max(0, L - 4) * [1.3, 1, .8][level]) * (D.regle === 'quatre' ? 1 : 1.35); if (t < DFIN) hits.push({ t, n: ok ? 1 : 0, pad: ok ? S[i] : (S[i] + 1 + floor(r() * (D.n - 1))) % D.n });
    }
    if (ok) { L++; k++; t += TROP; } else { v++; t += OUPS; }
  }
  return robot(hits);
}

/** Le maestro : un manchot en queue-de-pie, d'environ 2,1 de haut. */
function maestro(R, { p, move, vers, age, T, fache }) { // vers : place du pad montré
  const e = move == null ? 0 : max(0, 1 - age * 2.6), cote = vers?.x > 0 ? 1 : -1, haut = !vers || vers.z < 1.8, bas = e && !haut ? 1 - e * .2 : 1;
  const corps = R.bake('mt-maestro', r => {
    const B = r.ball; r.draw(B, { p: [0, .82, 0], s: [1.12, 1.5, .98], c: '#2a2550' }); r.draw(B, { p: [0, .74, .16], s: [.8, 1.18, .76], c: '#fffaf0' });
    r.draw(B, { p: [0, 1.56, .02], s: [.82, .74, .76], c: '#2a2550' }); for (const k of [-1, 1]) { r.draw(B, { p: [.17 * k, 1.56, .22], s: [.36, .42, .34], c: '#fffaf0' }); r.draw(B, { p: [.17 * k, 1.62, .37], s: .15, c: '#17122e' }); r.draw(B, { p: [.2 * k, 1.66, .43], s: .05, c: '#ffffff' }); r.draw(B, { p: [.27 * k, .05, .22], s: [.36, .14, .48], c: '#ff9d2b' }); r.draw(r.cone, { p: [.13 * k, 1.17, .46], r: [0, 0, PI / 2 * k], s: [.2, .26, .1], c: '#ff2f5e' }); r.draw(r.box, { p: [.24 * k, .28, -.42], r: [.35, 0, .12 * k], s: [.3, .62, .06], c: '#2a2550' }); }
    r.draw(r.cone, { p: [0, 1.46, .48], r: [PI / 2 + .15, 0, 0], s: [.22, .34, .16], c: '#ff9d2b' }); r.draw(B, { p: [0, 1.17, .5], s: .11, c: '#ff2f5e' });
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; r.draw(B, { p: [cos(a) * .3, 1.86 + sin(i * 5) * .05, sin(a) * .22 - .08], r: [sin(a) * .5, 0, -cos(a) * .7], s: [.2, .42, .2], c: '#e9e4ff' }); } // la tignasse
    for (const y of [.62, .84]) r.draw(B, { p: [0, y, .55], s: .07, c: '#ffc21f' });
  });
  const batt = sin(T * 5) * .12, rz = fache ? sin(T * 30) * .08 : e * -.2 * cote;
  R.push({ p: [p[0], p[1] + (haut ? sin(min(1, age * 3) * PI) * .3 * (e ? 1 : 0) : 0), p[2]], r: [fache ? .12 : 0, sin(T * .9) * .12, rz], s: [1 / Math.sqrt(bas), bas, 1 / Math.sqrt(bas)] });
  R.draw(corps);
  for (const k of [-1, 1]) {
    const vise = e && k === cote, a = fache ? 2.4 + sin(T * 28 + k) * .4 : vise ? (haut ? 2.7 : .55) : .75 + batt * k;
    R.push({ p: [.48 * k, 1.12, .05], r: [-.35, 0, a * k] });
    R.draw(R.ball, { p: [0, -.36, 0], s: [.2, .82, .34], c: '#2a2550' });
    if (k > 0) R.draw(R.cyl, { p: [0, -.92, .1], r: [.3, 0, 0], s: [.05, .7, .05], c: '#fff6d8', glow: .4 });
    R.pop();
  }
  R.pop();
}

function decorDanse(R, a) {
  const A = SOIRS[a];
  return R.bake('mt-kiosque' + a, r => {
    const B = r.box, C = r.cyl;
    r.draw(B, { p: [0, -.3, -4], s: [30, .5, 40], c: A.p[0] });
    for (let i = 0; i < 13; i++) for (let j = 0; j < 9; j++) if ((i + j) % 2) r.draw(B, { p: [-6.6 + i * 1.1, -.045, -3.4 + j * 1.1], s: [1.06, .02, 1.06], c: A.p[1] });
    r.draw(C, { p: [0, .12, -3.9], s: [7.4, .5, 5], c: A.e }); r.draw(C, { p: [0, .38, -3.9], s: [7.1, .06, 4.7], c: '#d8794f' }); // l'estrade
    r.draw(tour(r, 'podium', [[.95, 0], [.85, .12], [.85, .12], [.85, .4], [.85, .4], [0, .4]]), { p: [0, .4, -3.5], c: '#ffd98a' });
    for (const x of [-3.05, 3.05]) { r.draw(C, { p: [x, 3, -4.6], s: [.3, 5.6, .3], c: '#fff0dc' }); r.draw(r.ball, { p: [x, .55, -4.6], s: [.62, .4, .62], c: '#ffd98a' }); r.draw(r.ball, { p: [x, 5.7, -4.6], s: [.62, .4, .62], c: '#ffd98a' }); }
    for (let i = 0; i < 17; i++) { const x = -3.6 + i * .45; r.draw(C, { p: [x, 3, -6.1 + (i % 2) * .14], s: [.5, 5.8, .34], c: A.r[i % 2] }); } // le rideau
    for (let i = 0; i < 7; i++) r.draw(r.ball, { p: [-3 + i, 5.75, -4.7], s: [1.16, .95, .5], c: i % 2 ? '#ffc21f' : A.r[1] });
    r.draw(B, { p: [0, 6.25, -4.75], s: [7.4, .5, .6], c: '#ffd98a' });
  });
}
/** Deux musiciens, seulement quand les robots ne prennent pas la place. */
function musiciens(R, T, vif) {
  const gre = R.bake('mt-grenouille', r => {
    const B = r.ball, V = '#4fc06a'; r.draw(B, { p: [0, .5, 0], s: [.9, .95, .8], c: V }); r.draw(B, { p: [0, .42, .14], s: [.66, .7, .64], c: '#d6f5b0' }); r.draw(B, { p: [0, 1, .05], s: [.86, .6, .74], c: V });
    for (const k of [-1, 1]) { r.draw(B, { p: [.25 * k, 1.27, .12], s: .32, c: V }); r.draw(B, { p: [.25 * k, 1.3, .22], s: .22, c: '#ffffff' }); r.draw(B, { p: [.24 * k, 1.3, .32], s: .1, c: '#14102a' }); r.draw(B, { p: [.3 * k, .06, .25], s: [.4, .14, .5], c: '#37994f' }); }
    baton(r, [0, .95, .35], [.1, .9, 1.05], .09, '#ffc21f'); r.draw(r.cone, { p: [.12, .89, 1.12], r: [-PI / 2, 0, 0], s: [.5, .4, .5], c: '#ffd95e' });
  }), sou = R.bake('mt-souris', r => {
    const B = r.ball, G = '#b9b4d6'; r.draw(B, { p: [0, .5, 0], s: [.8, .95, .74], c: G }); r.draw(B, { p: [0, 1.05, .05], s: [.72, .64, .68], c: G }); r.draw(B, { p: [0, .98, .42], s: .14, c: '#ff7fa3' });
    for (const k of [-1, 1]) { r.draw(B, { p: [.34 * k, 1.38, -.02], s: [.48, .48, .16], c: G }); r.draw(B, { p: [.34 * k, 1.38, .06], s: [.32, .32, .1], c: '#ffb3c8' }); r.draw(B, { p: [.15 * k, 1.12, .33], s: .13, c: '#14102a' }); }
    r.draw(r.cyl, { p: [0, .42, .72], s: [.9, .6, .9], c: '#ff4f86' }); r.draw(r.cyl, { p: [0, .72, .72], s: [.94, .08, .94], c: '#fff6e0' }); r.draw(r.cyl, { p: [0, .13, .72], s: [.94, .08, .94], c: '#ffc21f' });
  });
  const h = abs(sin(T * 5)) * .12 * vif; R.draw(gre, { p: [-2.35, .4 + h, -4.7], r: [sin(T * 5) * .06, .5, 0], s: .95 }); R.draw(sou, { p: [2.35, .4 + .12 * vif - h, -4.7], r: [0, -.5, sin(T * 5) * .05], s: .95 });
  for (const k of [-1, 1]) R.draw(R.cyl, { p: [2.35 - .32 + k * .2, 1.3 + max(0, sin(T * 10) * k) * .35 * vif, -4.05], r: [1, 0, k * .3], s: [.06, .6, .06], c: '#ffe9c0' });
}

function danse(stage, { seed, bots = [] }) {
  const K = kit(stage, 'danse', seed, '<div class="mt-dots" style="top:52.5%"></div>', bots, botDanse, DFIN), { R, I, O, P } = K, D = bal(seed), A = SOIRS[D.amb], { pads } = D;
  K.q('.mt-say').style.top = D.n > 4 ? '43%' : '46%'; K.q('.mt-say').style.fontSize = 'clamp(20px, 7vw, 30px)'; K.q('.mt-dots').style.top = D.n > 4 ? '48.5%' : '52.5%';
  let t = -9, T = 0, lt = -9, L = D.L0, k = 0, v = 0, i = 0, n = 0, ph = '', t0 = 0, S = suite(seed, 0, D.n), vus = -1, his = { s: 0, L: D.L0, i: 0, p: 0 }, chef = { m: null, a: 9 }, dots = '', tomates = [], impatient = 0, record = 0;
  const lum = pads.map(() => 0), faux = pads.map(() => 0), ici = pads.map((_, j) => ({ ...D.ou(j, 0) })); for (const w of K.cast) Object.assign(P[w], { m: null, a: 9 });
  const joue = (w, m) => { P[w].m = m; P[w].a = 0; };
  const montre = () => { ph = 'show'; t0 = t; i = 0; vus = -1; stage.push(); };
  const sauve = () => K.garde(t, { L, k, v, n, record });
  function tap(e) {
    if (!R || !ph || t >= DFIN || horsJeu(e)) return; audio();
    const [x, y] = K.doigt(e), g = R.pick(x, y, .25); if (!g || g[2] < -.35) return;
    let m = 0, bd = 1e9; pads.forEach((_, j) => { const p = D.ou(j, k), d = max(abs(g[0] - p.x), abs(g[2] - p.z)); if (d < bd) { bd = d; m = j; } }); if (bd > 1.6) return;
    if (ph === 'show') { impatient = T; return; }
    if (ph !== 'play') return;
    joue(I, m); lum[m] = 1;
    if (m === S[i]) {
      n++; i++; note(pads[m].f, .34, .16); note(pads[m].f * 2, .2, .04, 'sine'); buzz(9); K.burst([ici[m].x, .5, ici[m].z], 5, { c: [pads[m].c, '#ffffff'], k: ['ring', 'tri'].includes(pads[m].g) ? 'ball' : pads[m].g, s: .24, v: 1.8, up: 4, glow: .5 });
      if (i === L) { record = max(record, L); k++; L++; ph = 'bravo'; t0 = t; [0, 4, 7, 12].forEach((d, j) => note(pads[0].f * 2 ** (d / 12), .22, .1, 'square', .1 + j * .07)); K.joie(I, .6); K.burst([I === 'a' ? -1.9 : 1.9, 2, -1.3], 14, { k: 'box', v: 2, up: 5, d: 1 }); }
      stage.send('p', [m, i === 0 || ph === 'bravo' ? 2 : 1]);
    } else {
      faux[m] = 1; ph = 'oups'; t0 = t; v++; S = suite(seed, v, D.n); stage.sfx('bad', .9); buzz([30, 30, 60]); stage.shake(); K.mal(I, 1.1); tomates.push({ w: I, l: 0 }); stage.send('p', [m, 0]);
    }
    sauve();
  }
  K.on('pointerdown', tap);
  const place = w => (w === 'a' ? [-1.95, 0, -1.35] : w === 'b' ? [1.95, 0, -1.35] : w === 'c' ? [-2.15, .4, -4.5] : [2.15, .4, -4.5]);
  /** Un pas de danse par pad : bras en l'air, tour complet, accroupi, déhanché, et avec six pads : grand saut, tour à l'envers. */
  function danseur(w, dt) {
    const p = P[w], a = p.a += dt, e = max(0, 1 - a * 2.4), b = K.B[w] ? .82 : 1.12, o = { s: b, ry: -place(w)[0] * .16 };
    if (p.joie <= 0 && p.mal <= 0 && p.m != null && e > 0) {
      if (p.m === 0) Object.assign(o, { pose: 'up', saut: sin(min(1, a * 2.6) * PI) * .55, tilt: [0, .22 * e] });
      if (p.m === 1) Object.assign(o, { ry: o.ry + TAU * doux(a * 2.6), saut: sin(min(1, a * 2.6) * PI) * .3 });
      if (p.m === 2) Object.assign(o, { sq: 1 - .42 * sin(min(1, a * 2.6) * PI) });
      if (p.m === 3) Object.assign(o, { run: e, ph: a * 26, tilt: [0, -.34 * e] });
      if (p.m === 4) Object.assign(o, { pose: 'up', saut: sin(min(1, a * 2.6) * PI) * .95 });
      if (p.m === 5) Object.assign(o, { ry: o.ry - TAU * doux(a * 2.6), sq: 1 - .25 * sin(min(1, a * 2.6) * PI) });
    } else if (p.joie <= 0 && p.mal <= 0) o.sq = 1 + sin(T * 6) * .03;
    K.perso(w, place(w), T, dt, o);
  }

  function frame(dt, now, running) {
    T += dt; lt = t; t = running || now < 0 ? min(now, DFIN + 9) : t;
    const g = K.reprise(now); if (g) { ({ L, k, v, n, record } = g); S = suite(seed, v, D.n); }
    if (running && t >= .15 && t < DFIN) {
      if (!ph || t - lt > .7) montre(); // départ, ou retour d'une absence : le maestro remontre
      const u = t - t0;
      if (ph === 'show') {
        const st = D.pas(k), j = floor(u / st); if (j !== vus && j < L) { vus = j; const m = S[j]; lum[m] = 1; chef = { m, a: 0 }; note(pads[m].f, st * .9, .13); }
        if (u >= L * st - .1) { ph = 'play'; t0 = t; stage.push(); }
      } else if ((ph === 'bravo' && u > TROP) || (ph === 'oups' && u > OUPS)) montre();
    }
    K.robots(t, (w, x) => { if (x.n) joue(w, x.pad); else { K.mal(w); tomates.push({ w, l: 0 }); } });
    K.pills(t, n, his.s); const fini = K.verdict(t, n, his.s) != null;
    /* textes et petits ronds */
    const tot = fini || t < 0 ? 0 : L, cle = `${tot}|${ph}|${ph === 'show' ? vus + 1 : i}`;
    if (cle !== dots) { dots = cle; const f = ph === 'show' ? vus + 1 : i; K.q('.mt-dots').innerHTML = Array.from({ length: tot }, (_, j) => `<i class="${j < f ? 'on' : j === i && ph === 'oups' ? 'no' : ''}"></i>`).join(''); }
    K.say(fini ? `Rideau ! ${record > 1 ? `Ta plus longue : ${record}` : ''}` : t < 0 ? { quatre: 'Retiens la danse, puis refais-la !', six: 'Six pads aujourd\'hui !', balade: 'Attention, les pads se baladent !' }[D.regle] : ph === 'show' ? (T - impatient < .7 ? 'Patience !' : 'Regarde…') : ph === 'play' ? (i ? '' : 'À toi !') : ph === 'bravo' ? D.regle === 'balade' && k < 3 ? 'Ça bouge !' : ['Bravo !', 'Quel style !', 'Magnifique !', 'Quelle mémoire !', 'Virtuose !', 'LÉGENDE !'][min(5, k - 1)] : 'Oups !');
    const ht = fini || t < 0 ? '21%' : D.n > 4 ? '43%' : '46%', sy = K.q('.mt-say').style; if (sy.top !== ht) sy.top = ht;
    if (!R) return;

    const doux1 = sin(T * .5) * .15;
    R.cam = { pos: [doux1, 8.9, 9.9], look: [0, .85, -1.15], fov: K.fov(50) };
    R.env = { sky: A.sky, ground: [.38, .28, .46], sun: A.sun, dir: [.35, 1, .6], fog: A.fog, near: 16, far: 46, bg: A.bg, shadow: 8, at: [0, 0, -1] };
    R.begin();
    R.draw(decorDanse(R, D.amb));
    for (let j = 0; j < 16; j++) { const f = (T * (.05 + (j % 5) * .012) + j * .381) % 1; R.draw(R.ball, { p: [sin(j * 7.3) * 3.6 + sin(T * .7 + j) * .4, 7 - f * 7.5, -5.4 + (j % 4) * .6], s: .06 + (j % 3) * .035, c: A.f, glow: .9, shadow: false }); }
    for (let j = 0; j < 9; j++) { const x = -3 + j * .75; R.draw(R.ball, { p: [x, 5.25 - sin(j / 8 * PI) * .35, -4.2], s: .2, c: CONF[j % 5], glow: .6 + .4 * sin(T * 5 + j * 1.7), shadow: false }); }
    if (!bots.length) musiciens(R, T, ph === 'show' || t < 0 || fini ? 1 : .35);
    chef.a += dt; maestro(R, { p: [0, .8, -3.5], move: chef.m, vers: ici[chef.m], age: chef.a, T, fache: ph === 'oups' && t - t0 < .9 });
    for (const k of [-1, 1]) R.draw(R.cone, { p: [k * 2.1 + sin(T * .8) * .3 * k, 3.6, -3], r: [0, 0, k * (.35 + sin(T * .8) * .1)], s: [2.6, 7, 2.6], c: '#fff2c0', a: .07, glow: 1 }); // projecteurs

    pads.forEach((p, j) => {
      const l = lum[j] = max(0, lum[j] - dt * (ph === 'show' ? 1 / (D.pas(k) * .8) : 3.2)), f = faux[j] = max(0, faux[j] - dt * 1.2), vif = ph === 'play' ? 1 : ph === 'show' ? .42 : .8, danger = f > 0 && sin(T * 40) > 0, but = D.ou(j, k), q = ici[j], va = hypot(but.x - q.x, but.z - q.z);
      q.x = ease(q.x, but.x, dt, .09); q.z = ease(q.z, but.z, dt, .09);
      const y = .2 + l * (ph === 'show' ? .22 : -.1) + min(.5, va * .4) * (j % 2 ? 1 : .5), fete = ph === 'bravo' || fini || t < 0 ? max(0, sin(T * 7 - j * 1.6)) * .5 : 0, e = D.h / 2.08, plat = p.g === 'ring';
      R.draw(R.rbox(2.12, .3, D.h, .14), { p: [q.x, y - .1, q.z], c: '#1d1440' });
      R.draw(R.rbox(1.96, .3, D.h - .16, .14), { p: [q.x, y, q.z], c: danger ? '#ff2038' : mix(mix('#241a4c', p.c, max(.8 * vif, min(1, l * 2))), '#ffffff', l * .34), glow: max(min(1, l * 1.6), fete) * .9 + .08 });
      const g = p.g === 'tri' ? R.extrude('mt-tri', [[-.5, -.42], [.5, -.42], [0, .48]], .2, .1) : R[p.g], s = { ring: .98, gem: 1.12, box: .74, tri: 1.05 }[p.g] || 1.02;
      R.draw(g, { p: [q.x, y + .19 + l * .25, q.z], r: plat ? 0 : [-PI / 2, 0, l * .5], s: (p.g === 'box' ? [s, s, .24] : [s, s, s]).map(x => x * e * (1 + l * .22)), c: '#ffffff', glow: .35 + l * .65 });
      if (l > 0) { R.draw(R.cyl, { p: [q.x, 1.6, q.z], s: [1.6 * e, 2.6, 1.6 * e], c: mix(p.c, '#ffffff', .4), a: min(.4, l * .55), glow: 1 }); if (ph === 'show' && l > .93) K.vole([q.x + (random() - .5), 1.2, q.z], '🎵', '', .62, .8, 1); }
    });
    for (const w of K.cast) danseur(w, dt);
    if (t >= 0 && !fini) { const p = place(O), y = 2.6; R.sprite(his.p === 1 ? R.emoji('👀') : R.text(`${his.i}/${his.L}`, { color: TEAM[O].l }), { p: [p[0], y + sin(T * 4) * .05, p[2]], s: .5, bias: 30 }); }
    tomates = tomates.filter(b => { // le maestro n'aime pas les fausses notes
      const f = (b.l += dt) / .42, d = place(b.w); if (f < 1) { R.sprite(R.emoji('🍅'), { p: [lerp(.6, d[0], f), lerp(2, 1.5, f) + sin(f * PI) * 1.1, lerp(-3, d[2] + .3, f)], s: .5, rot: f * 9, bias: 8 }); return true; }
      K.burst([d[0], 1.6, d[2] + .4], 12, { c: ['#e8332c', '#ff6a4a'], v: 2, up: 2.6, s: .2 }); stage.sfx('land', b.w === I ? .8 : .3); return false;
    });
    K.fx(dt); R.end();
  }
  return {
    frame, state: () => ({ s: n, L, i, p: ph === 'show' ? 1 : 0 }), recv(p) { his = p; },
    event(type, d, age) { if (type !== 'p' || age > 1.5) return; if (d[1]) { joue(O, d[0]); if (d[1] === 2) K.joie(O, .6); } else { K.mal(O, 1.1); tomates.push({ w: O, l: 0 }); } },
    dispose() { sauve(); K.off(); }, score: () => n, done: () => t >= DFIN,
  };
}

/* ================================================================ 2. Où est le canard ? */
const PRES = 1.45, REP = 2.3, VOIR = 1.75; // présentation, temps pour répondre, résultat
const TABLES = { // dispositions possibles : places [x, z] autour du centre de la nappe
  3: [[[-1.6, 0], [0, 0], [1.6, 0]], [[-1.15, .9], [1.15, .9], [0, -1.1]], [[-1.15, -.9], [1.15, -.9], [0, 1.1]], [[-1.4, 1.1], [0, 0], [1.4, -1.1]]],
  4: [[[-1.05, -1.2], [1.05, -1.2], [-1.05, 1.2], [1.05, 1.2]], [[0, -1.6], [-1.5, 0], [1.5, 0], [0, 1.6]], [[-1.6, -.75], [-.55, .75], [.55, -.75], [1.6, .75]]],
  5: [[[-1.45, -1.4], [1.45, -1.4], [0, 0], [-1.45, 1.4], [1.45, 1.4]], [[0, -1.7], [-1.6, -.45], [1.6, -.45], [-1, 1.4], [1, 1.4]], [[-1.6, .75], [-.85, -.95], [0, .75], [.85, -.95], [1.6, .75]]],
};
const CZ = .75, RYTHME = [[.4, .5], [.31, .41], [.28, .36], [.25, .32]]; // centre de la nappe ; secondes par échange selon la manche

/** Trajet d'un échange : [place de a, place de b] à la part f (0..1). */
function trajet(Tb, q, f) {
  const k = q.feinte ? sin(f * PI) ** 2 * .3 : doux(f), [ax, az] = Tb[q.a], [bx, bz] = Tb[q.b], mx = (ax + bx) / 2, mz = (az + bz) / 2, dx = ax - mx, dz = az - mz, c = cos(k * PI), s = sin(k * PI) * q.s * q.g / hypot(dx, dz);
  return [[mx + dx * c - dz * s, mz + dz * c + dx * s], [mx - dx * c + dz * s, mz - dz * c - dx * s]];
}
/** Aucun gobelet n'en traverse un autre pendant ces échanges simultanés. */
function libre(Tb, mv) {
  for (let i = 0; i <= 12; i++) { const l = mv.flatMap(q => trajet(Tb, { ...q, feinte: 0 }, i / 12)).concat(Tb.filter((_, j) => !mv.some(q => q.a === j || q.b === j))); for (let x = 0; x < l.length; x++) for (let y = 0; y < x; y++) if (hypot(l[x][0] - l[y][0], l[x][1] - l[y][1]) < 1.06) return false; }
  return true;
}
/** Les quatre manches : { at, n, T: places, canard: gobelet qui le cache, mv: [{ a, b, t, d, s: sens, g: largeur, feinte }], or: vaut double, tour: demi-tours de la nappe, dur: difficulté 0..1, tR: début des réponses, tV: résultat, fin, bon: sa place à la fin }. */
function melanges(seed) {
  const r = rng(seed + '|gobelets'), trucs = melange(['or', 'tour', r() < .5 ? 'tour' : 'or', ''], r); let at = 0;
  const ns = melange([3, 4, 5, 3 + floor(r() * 3)], r); while (ns[0] === 5) ns.push(ns.shift()); // jamais cinq d'entrée
  const manche = (n, i) => {
    const Tb = TABLES[n][floor(r() * TABLES[n].length)], d = lerp(...RYTHME[i], r()) + (n - 4) * .02, duree = 2.1 + r() * .75, m = { at: 0, n, T: Tb, canard: floor(r() * n), mv: [], or: trucs[i] === 'or', tour: 0 };
    const place = Array.from({ length: n }, (_, x) => x); let bouge = 0; const duos = place.flatMap((_, x) => place.filter(y => x < y).map(y => [x, y])), feintes = r() < .6 ? .2 : 0, double = n > 3 ? r() * .7 : 0; let t = PRES, avant = '', seul = 0;
    while (t - PRES + d < duree) {
      let q = null, c = 0;
      for (let e = 0; e < 60 && !q; e++) {
        const [a, b] = duos[floor(r() * duos.length)], dessus = place[m.canard] === a || place[m.canard] === b; if (`${a}${b}` === avant || (!dessus && seul > 0 && e < 40)) continue; // le canard bouge au moins une fois sur deux
        for (const g of [.58, 1.12]) { const x = { a, b, t, d, s: r() < .5 ? 1 : -1, g }; if (!q && libre(Tb, [x])) q = x; }
      }
      if (!q) break;
      const dessus = place[m.canard] === q.a || place[m.canard] === q.b; seul = dessus ? 0 : seul + 1; bouge += dessus; avant = `${q.a}${q.b}`; const mv = [q];
      if (r() < feintes && m.mv.length) { q.feinte = 1; bouge -= dessus; }
      else if (r() < double) for (; c < 12 && mv.length < 2; c++) { const [a, b] = duos[floor(r() * duos.length)], x = { a, b, t, d, s: r() < .5 ? 1 : -1, g: .58 }; if (![a, b].some(y => y === q.a || y === q.b) && libre(Tb, [q, x])) mv.push(x); }
      for (const x of mv) if (!x.feinte) for (let g = 0; g < n; g++) place[g] = place[g] === x.a ? x.b : place[g] === x.b ? x.a : place[g];
      m.mv.push(...mv); t += d + .05;
    }
    if (bouge < 2) return null; // trop facile : on retire
    if (trucs[i] === 'tour') m.tour = (r() < .5 ? -1 : 1) * [.5, .75, 1][floor(r() * 3)];
    m.d = d; m.dur = clamp((.5 - d) * 2.2 + (n - 3) * .12 + (m.tour ? .15 : 0) + double * .15, 0, 1); m.bon = place[m.canard]; m.tR = t + .1; m.tV = m.tR + REP; m.fin = m.tV + VOIR; return m;
  };
  return ns.map((n, i) => { let m; do m = manche(n, i); while (!m); m.at = at; at += m.fin; return m; });
}
const GFIN = 4 * (PRES + 2.9 + .1 + REP + VOIR); // au plus long ; la vraie fin dépend du tirage
const prix = (u, m) => (100 + round(50 * clamp(1 - u / REP, 0, 1))) * (m.or ? 2 : 1);

function botGobelets(seed, level, w) {
  const r = rng(`${seed}|gobelets|${w}${level}`), choix = [], hits = [];
  for (const m of melanges(seed)) {
    const juste = r() < lerp(...[[.92, .3], [.99, .52], [1, .74]][level], m.dur), u = lerp(...[[1, 2.1], [.7, 1.6], [.4, 1.1]][level], r()), x = floor(r() * (m.n - 1));
    const p = juste ? m.bon : (m.bon + 1 + x) % m.n; choix.push({ p, u }); hits.push({ t: m.at + m.tV, n: juste ? prix(u, m) : 0 });
  }
  return { ...robot(hits), choix };
}

/** La nappe tourne avec les gobelets : place [x, z] → point de la table à la seconde u. */
const angleA = (m, u) => m.tour * PI * doux((u - PRES) / (m.tR - .1 - PRES));
const surTable = (m, u, [x, z]) => { const a = angleA(m, u), c = cos(a), s = sin(a); return [x * c + z * s, CZ + z * c - x * s]; };
/** Place de chaque gobelet dans la manche m à la seconde u : [[x, z]…]. */
function gobeletsA(m, u) {
  const place = Array.from({ length: m.n }, (_, i) => i), pos = [];
  for (const q of m.mv) {
    if (u >= q.t + q.d) { if (!q.feinte) for (let g = 0; g < m.n; g++) place[g] = place[g] === q.a ? q.b : place[g] === q.b ? q.a : place[g]; continue; }
    if (u < q.t) continue;
    const [A, B] = trajet(m.T, q, (u - q.t) / q.d); for (let g = 0; g < m.n; g++) if (place[g] === q.a) pos[g] = A; else if (place[g] === q.b) pos[g] = B;
  }
  return { place, pos: place.map((p, g) => surTable(m, u, pos[g] || m.T[p])) };
}
const FOIRES = [ // heure du jour et couleurs de la fête
  { bg: ['#27b7d6', '#d6f7ee'], fog: '#bfeaf5', sun: [.56, .5, .38], sky: [.58, .62, .72], a: '#ff5a5f', pre: '#6cc05c', dir: [.45, 1, .6] },
  { bg: ['#ff8a5c', '#ffe0a3'], fog: '#ffc79a', sun: [.74, .48, .28], sky: [.6, .5, .56], a: '#7b52d6', pre: '#a9ad4a', dir: [-.8, .8, .5] },
  { bg: ['#101a4d', '#4a4fae'], fog: '#2b3580', sun: [.62, .56, .6], sky: [.54, .56, .86], a: '#e0457b', pre: '#2f6a63', dir: [.3, 1, .7] },
];
const GOBS = [['#12b0b8', '#ffd23f', '#fff6da'], ['#e8434f', '#fff3dc', '#ffd23f'], ['#5a49d8', '#ff9ec4', '#ffffff'], ['#2f9e57', '#fff3dc', '#ffcf3a'], ['#f08a24', '#5b2a86', '#fff6da']], MOTIFS = ['star', 'heart', 'gem', 'ball'], COIFFES = ['marin', 'roi', 'fete', 'haut'];

const canard = (R, coiffe, or) => R.bake(`mt-canard${coiffe}${or}`, r => {
  const B = r.ball, J = or ? '#ffab00' : '#ffd52e'; r.draw(B, { p: [0, .3, -.03], s: [.72, .58, .86], c: J }); r.draw(r.cone, { p: [0, .46, -.44], r: [-.9, 0, 0], s: [.34, .4, .2], c: J }); r.draw(B, { p: [0, .74, .16], s: .54, c: '#ffdf55' });
  r.draw(B, { p: [0, .68, .45], s: [.3, .1, .26], c: '#ff8126' }); r.draw(B, { p: [0, .74, .43], s: [.22, .09, .2], c: '#ff9c3f' });
  for (const k of [-1, 1]) { r.draw(B, { p: [.35 * k, .34, -.06], r: [.2, 0, .3 * k], s: [.15, .34, .5], c: '#f5b91a' }); r.draw(B, { p: [.13 * k, .82, .36], s: [.15, .17, .12], c: '#ffffff' }); r.draw(B, { p: [.125 * k, .82, .41], s: [.08, .1, .06], c: '#1b1030' }); }
  if (or || coiffe === 'roi') { r.draw(r.cyl, { p: [0, 1.03, .1], s: [.4, .13, .4], c: '#ffe14d' }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; r.draw(r.cone, { p: [cos(a) * .17, 1.16, .1 + sin(a) * .17], s: [.13, .2, .13], c: '#ffe14d' }); r.draw(B, { p: [cos(a) * .2, 1.03, .1 + sin(a) * .2], s: .07, c: i % 2 ? '#ff3b5c' : '#3f8cff' }); } }
  else if (coiffe === 'fete') { r.draw(r.cone, { p: [0, 1.2, .09], r: [-.12, 0, 0], s: [.34, .5, .34], c: '#ff4f9a' }); r.draw(B, { p: [0, 1.45, .06], s: .14, c: '#ffffff' }); }
  else if (coiffe === 'haut') { r.draw(r.cyl, { p: [0, .99, .1], s: [.58, .05, .58], c: '#2a2140' }); r.draw(r.cyl, { p: [0, 1.17, .09], s: [.36, .36, .36], c: '#2a2140' }); r.draw(r.cyl, { p: [0, 1.05, .09], s: [.38, .08, .38], c: '#ff3b5c' }); }
  else { r.draw(r.cyl, { p: [0, 1, .1], r: [-.15, 0, 0], s: [.4, .12, .4], c: '#ffffff' }); r.draw(B, { p: [0, 1.06, .08], s: [.36, .14, .36], c: '#ffffff' }); r.draw(r.cyl, { p: [0, .96, .11], r: [-.15, 0, 0], s: [.42, .05, .42], c: '#2f6bff' }); r.draw(B, { p: [0, 1.15, .08], s: .1, c: '#ff3b5c' }); }
});
const gobelet = (R, [c, c2, c3], motif) => R.bake(`mt-gobelet${c}${motif}`, r => {
  r.draw(tour(r, 'gob', [[.6, 0], [.64, .05], [.6, .12], [.6, .12], [.44, 1.2], [.44, 1.2], [.4, 1.27], [0, 1.27]], 26), { c });
  r.draw(tour(r, 'gob2', [[.606, .14], [.578, .36]], 26), { c: c2 }); r.draw(tour(r, 'gob3', [[.492, .92], [.462, 1.12]], 26), { c: c2 });
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + PI / 2; r.draw(r[motif], { p: [cos(a) * .53, .64, sin(a) * .53], r: [-.13, PI / 2 - a, 0], s: [.32, .32, .15], c: c3 }); }
});
const BIDONS = ['🧦', '🧅', '🐟', '🥒', '🍌', '🪱', '🧻', '👟']; // ce qu'on trouve à la place du canard

function decorForain(R, i0) {
  const { a: rouge, pre } = FOIRES[i0];
  return R.bake('mt-forain' + i0, r => {
    const B = r.box, C = r.cyl;
    for (let i = 0; i < 9; i++) r.draw(B, { p: [-4 + i, -.12, .9], s: [.985, .24, 6.6], c: i % 2 ? '#d98e4f' : '#e29b5b' }); // le comptoir
    r.draw(B, { p: [0, -.02, 4.25], s: [9.2, .36, .3], c: '#b2643a' }); r.draw(B, { p: [0, -1.6, 4.3], s: [9.2, 3, .2], c: rouge });
    for (let i = 0; i < 10; i++) r.draw(B, { p: [-4.05 + i * .9, -1.6, 4.42], s: [.45, 3, .06], c: '#fff3dc' });
    r.draw(B, { p: [0, -1.4, -9], s: [60, .2, 26], c: pre });
    for (let i = 0; i < 15; i++) { const x = -4.9 + i * .7, c = i % 2 ? '#fff3dc' : rouge; r.draw(B, { p: [x, 5.55, -2.6], r: [.55, 0, 0], s: [.7, .1, 2.6], c }); r.draw(C, { p: [x, 4.72, -1.5], r: [PI / 2, 0, 0], s: [.7, .14, .7], c }); } // l'auvent
    for (const x of [-3.35, 3.35]) { r.draw(C, { p: [x, 2, -1.9], s: [.2, 6, .2], c: '#ffffff' }); for (let y = 0; y < 5; y++) r.draw(C, { p: [x, .3 + y, -1.9], s: [.22, .4, .22], c: rouge }); }
    // au loin : la grande roue, un chapiteau, des arbres ronds
    r.draw(tour(r, 'allee', [[0, 0], [1, 0]], 30), { p: [.2, -1.28, -8.4], s: [5.4, 1, 1.5], c: '#e9d3a0' }); // l'allée, puis un petit manège
    r.draw(C, { p: [-2.6, -1.1, -10.6], s: [3.7, .4, 3.7], c: '#fff3dc' }); r.draw(C, { p: [-2.6, .1, -10.6], s: [.5, 2.4, .5], c: '#ffd23f' }); r.draw(tour(r, 'manege', [[2.05, 0], [2.05, .3], [2.05, .3], [.9, 1], [0, 1.5]], 16), { p: [-2.6, 1.1, -10.6], c: rouge }); r.draw(r.ball, { p: [-2.6, 2.7, -10.6], s: .5, c: '#ffd23f' });
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, x = -2.6 + cos(a) * 1.45, z = -10.6 + sin(a) * 1.45; r.draw(C, { p: [x, .1, z], s: [.09, 2.3, .09], c: '#ffffff' }); r.draw(r.ball, { p: [x, -.25 + (i % 2) * .35, z], r: [0, -a, 0], s: [.4, .5, .85], c: CONF[i % 4] }); r.draw(r.ball, { p: [-2.6 + cos(a) * 2.07, 1.12, -10.6 + sin(a) * 2.07], s: .3, c: i % 2 ? '#ffd23f' : '#fff3dc' }); }
    for (let i = 0; i < 13; i++) { r.draw(B, { p: [-5.4 + i * .9, -.9, -6.7], s: [.16, .9, .12], c: '#ffffff' }); } r.draw(B, { p: [0, -.75, -6.7], s: [11, .12, .08], c: '#ffffff' });
    for (const [x, z, s] of [[.5, -11.8, 1.5], [1, -10.8, .9], [-5.2, -8.4, 1.3], [5.3, -8.8, 1.2], [.1, -14.5, 2.2]]) r.draw(r.ball, { p: [x, -1.1, z], s: [s, s, s], c: '#3f9a50' });
    r.draw(tour(r, 'chapi', [[2.2, 0], [2.2, 1.6], [2.4, 1.6], [.9, 2.7], [0, 3.9]], 14), { p: [3.4, -1.3, -13], c: '#7c5cff' }); r.draw(r.ball, { p: [3.4, 2.7, -13], s: .4, c: '#ffd23f' });
  });
}

/** La nappe ronde, qui peut tourner. Dorée quand la manche compte double. */
const nappe = (R, or) => R.bake('mt-nappe' + or, r => {
  r.draw(tour(r, 'nap', [[0, 0], [2.75, 0], [2.75, .03], [0, .03]], 40), { c: or ? '#e59f0c' : '#cfe0dc' }); r.draw(tour(r, 'nap2', [[2.4, 0], [2.52, 0], [2.52, .04], [2.4, .04]], 40), { c: or ? '#ffe48a' : '#e0605f' });
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; r.draw(r.cyl, { p: [cos(a) * 2.18, .02, sin(a) * 2.18], s: [.2, .035, .2], c: or ? '#ffe48a' : i % 3 ? '#f0a39a' : '#e0605f' }); }
});

function gobelets(stage, { seed, bots = [] }) {
  const K = kit(stage, 'gobelets', seed, '', bots, botGobelets, GFIN), { R, I, O, P } = K, plan = melanges(seed), rg = rng(seed + '|foire'), FO = floor(rg() * 3), GO = GOBS[floor(rg() * 5)], MO = MOTIFS[floor(rg() * 4)], CO = COIFFES[floor(rg() * 4)], lieux = m => m.T.map(p => surTable(m, m.tR, p)), fin = plan[3].at + plan[3].fin;
  K.q('.mt-say').style.top = '22%';
  const mes = [0, 0, 0, 0]; let ses = [0, 0, 0, 0]; // [place choisie, secondes] ; 0 = rien
  const vu = [0, 0, 0, 0], ouvert = [0, 0, 0, 0]; // seconde de la manche où le résultat est montré ; résultat déjà fêté
  let t = -9, T = 0, live = false, k = 0, u = 0, etape = '', mvN = 0, leve = [0, 0, 0, 0, 0];
  const r = rng(seed + '|bidons'), bidons = plan.map(() => melange([...BIDONS], r));
  const gain = (c, i) => (c && c[0] === plan[i].bon ? prix(c[1], plan[i]) : 0), cumul = l => plan.reduce((s, m, i) => s + (vu[i] ? gain(l[i], i) : 0), 0);
  const total = () => mes.reduce((s, c, i) => s + gain(c, i), 0);
  function tap(e) {
    if (!R || !live || t < 0 || horsJeu(e)) return; audio();
    const m = plan[k]; if (u < m.tR || vu[k] || mes[k] || u > m.tV) return;
    const [x, y] = K.doigt(e); let b = -1, bd = 1e9;
    const L = lieux(m); L.forEach(([gx, gz], i) => { const a = R.project([gx, .6, gz]), w = abs(R.project([gx + 1, .6, gz]).x - a.x), d = hypot(x - a.x, (y - a.y) * .8) / w; if (d < bd) { bd = d; b = i; } });
    if (bd > 1.15) return;
    mes[k] = [b, round((u - m.tR) * 100) / 100]; stage.sfx('hit', .5); buzz(14); K.burst([L[b][0], .1, L[b][1]], 7, { c: [TEAM[I].c, TEAM[I].l], v: 2, up: 2, k: 'star', s: .24 }); stage.push(); K.garde(t, mes);
  }
  K.on('pointerdown', tap);
  const home = w => { const l = K.cast.length > 2 ? 2.35 : 1.75; return [-l + K.cast.indexOf(w) * 2 * l / (K.cast.length - 1), -.75, -3.1]; };
  const choixDe = w => (w === I ? mes[k] : w === O ? ses[k] : u >= plan[k].tR + K.B[w].choix[k].u ? [K.B[w].choix[k].p, K.B[w].choix[k].u] : 0);

  function frame(dt, now, running) {
    T += dt; live = running; if (running || now < 0) t = now;
    const g = K.reprise(now); if (g) g.forEach((x, i) => { if (x) mes[i] = x; });
    let i = plan.findIndex(m => t < m.at + m.fin); if (i < 0) i = 3; if (i !== k) { k = i; mvN = 0; leve = leve.map(() => 0); }
    const m = plan[k]; u = t - m.at; const fini = t >= fin;
    for (let j = 0; j < 4; j++) if (!vu[j] && (j < k || (j === k && (u >= m.tV || (u >= m.tR && K.cast.every(choixDe)))))) vu[j] = j < k ? 99 : max(m.tR, u); // tout le monde a répondu, ou temps écoulé
    const ph = t < 0 ? 'intro' : fini ? 'fin' : vu[k] ? 'vu' : u < PRES ? 'pres' : u < m.tR ? 'mix' : 'choix', d = vu[k] ? u - vu[k] : 0;
    if (ph + k !== etape) { etape = ph + k; if (ph === 'pres') stage.sfx('jump', .6); if (ph === 'choix') { stage.sfx('beep'); buzz(10); } if (ph === 'vu') { stage.sfx('whoosh', .6); stage.push(); } }
    if (ph === 'vu' && !ouvert[k] && d > .28) { // le verdict de la manche
      ouvert[k] = 1; const [x, z] = lieux(m)[m.bon]; coin(.13); K.burst([x, .6, z], 16, { c: ['#ffd52e', '#fff3b0', '#ffffff'], k: 'star', s: .26, v: 2.4, up: 5, glow: .4 });
      for (const w of K.cast) { const c = choixDe(w), n = gain(c, k), h = home(w); if (n) { K.joie(w, 1.3); K.vole([h[0], 1.75, h[2]], `+${n}`, '#ffe27a', .66, 1.4); } else K.mal(w, 1.1); }
      if (gain(mes[k], k)) { stage.sfx('star'); buzz([15, 30, 15]); } else { stage.sfx('prout', .5); buzz(40); }
    }
    for (; ph === 'mix' && m.mv[mvN]?.t <= u; mvN++) stage.sfx('whoosh', .22);
    K.pills(t, cumul(mes), cumul(ses), t < 0 ? '' : `Manche ${k + 1}/4`); if (fini) K.verdict(GFIN, total(), cumul(ses));
    const n = gain(mes[k], k), top = plan.filter((_, j) => gain(mes[j], j)).length;
    K.say(fini ? (top === 4 ? 'Quatre sur quatre !' : `${top} canard${top > 1 ? 's' : ''} trouvé${top > 1 ? 's' : ''} sur 4`) : ph === 'intro' ? 'Ne quitte pas le canard des yeux !' : ph === 'pres' ? (m.or ? 'Canard en or : points ×2 !' : m.tour ? 'La table va tourner !' : `${m.n} gobelets${k === 3 ? ', dernière manche !' : '. Il est là !'}`) : ph === 'mix' ? '' : ph === 'choix' ? (mes[k] ? `${stage.name(O)} réfléchit encore…` : 'Où est le canard ?') : d < .28 ? '' : n ? 'COIN COIN !' : mes[k] ? 'Raté… il était là !' : 'Trop tard !');
    if (!R) return;

    R.cam = { pos: [sin(T * .35) * .15, 7.9, 9.7], look: [0, .75, -.75], fov: K.fov(50) };
    const E = FOIRES[FO], an = angleA(m, t < 0 ? 0 : u);
    R.env = { sky: E.sky, ground: [.5, .42, .4], sun: E.sun, dir: E.dir, fog: E.fog, near: 18, far: 60, bg: E.bg, shadow: 7, at: [0, 0, 0] };
    R.begin(); R.draw(decorForain(R, FO)); R.draw(nappe(R, m.or ? 1 : 0), { p: [0, .005, CZ], r: an });
    for (let j = 0; j < 8; j++) R.draw(R.ball, { p: [-3.15 + j * .9, 4.38, -1.35], s: .24, c: j % 2 ? '#ffd23f' : '#ffffff', glow: sin(T * 6 + j * PI) > 0 ? 1 : .45, shadow: false });
    for (const w of K.cast) {
      const h = home(w), c = ph === 'choix' && choixDe(w);
      K.perso(w, h, T, dt, { s: K.cast.length > 2 ? 1.12 : 1.4, ry: -h[0] * .14 + (ph === 'mix' ? sin(T * 7 + h[0]) * .28 : 0) });
      if (ph === 'choix') R.sprite(R.emoji(c ? '✅' : '🤔'), { p: [h[0] + .62, 1.5 + (c ? 0 : sin(T * 5) * .06), h[2] + .3], s: .52, bias: 20 });
    }
    /* gobelets et canard */
    const { pos, place: places } = gobeletsA(m, t < 0 ? 0 : min(u, m.tR)), C = canard(R, CO, m.or ? 1 : 0), G = gobelet(R, GO, MO), bas = u < 1.02 ? 1 : doux(1 - (u - 1.02) / .22), choc = abs(u - 1.27) < .16 ? 1 - abs(u - 1.27) / .16 : 0;
    if (ph === 'pres' && u >= 1.22 && mvN === 0 && etape === 'pres' + k) { etape += '.'; stage.sfx('land', .7); }
    pos.forEach(([x, z], j) => {
      const cache = j === m.canard, place = places[j]; let h = 0, inc = 0, penche = 0;
      if (t < 0 || ph === 'pres') { h = (cache || t < 0 ? 1 : .0) * (t < 0 ? 1 : back(u * 4) * bas) * 1.35; inc = h * .22; }
      else if (ph === 'mix') { const q = m.mv.find(q => u >= q.t && u < q.t + q.d); penche = q ? sin((u - q.t) / q.d * PI) * .06 : 0; }
      else if (ph === 'choix') { const mien = mes[k] && mes[k][0] === place; h = mien ? .06 + abs(sin(T * 8)) * .06 : max(0, sin(T * 3 - j * 1.3) - .9) * .5; }
      else { leve[j] = min(1, leve[j] + dt * 3.6); h = back(leve[j]) * (cache ? 1.75 : 1.4); inc = -.35 * leve[j]; }
      const s = 1 + choc * .12 * (cache ? 1 : 0);
      if (cache && (h > .15 || t < 0)) { const saute = ph === 'vu' || fini ? abs(sin(T * 9)) * .5 : t < 0 ? abs(sin(T * 5)) * .25 : u < .5 ? abs(sin(u * TAU)) * .7 : 0; R.draw(C, { p: [x, .03 + saute, z], r: [0, ph === 'vu' || fini ? sin(T * 6) * .6 : sin(T * 2) * .3, 0], s: .86 }); }
      if (!cache && leve[j] > .1 && (ph === 'vu' || fini) && ['a', 'b', 'c', 'd'].some(w => K.P[w] && choixDe(w)?.[0] === place)) R.sprite(R.emoji(bidons[k][j]), { p: [x, .42, z], s: .8, rot: sin(T * 5) * .15 });
      const f = ph === 'vu' || fini ? max(0, 1 - leve[j] ** 4) : 1; // au résultat, les gobelets s'envolent
      if (f > .02) R.draw(G, { p: [x, .03 + h, z - inc * .5], r: [inc, 0, penche], s: [s * f * .84, f / s * .92, s * f * .84] });
      R.draw(R.disc, { p: [x, .045, z], s: 1.12, c: '#5a3a28', a: .28, glow: 1 });
    });
    /* qui a choisi quoi : le mien tout de suite, les autres seulement au résultat */
    if (t >= 0 && (ph === 'choix' || ph === 'vu' || fini)) lieux(m).forEach(([x, z], p) => {
      const l = K.cast.filter(w => (w === I || ph !== 'choix') && choixDe(w)?.[0] === p);
      if (ph === 'choix' && l.length) R.draw(R.ring, { p: [x, .08, z], s: [1.75 + sin(T * 8) * .08, 1, 1.75 + sin(T * 8) * .08], c: TEAM[I].c, glow: .7, shadow: false });
      l.forEach((w, j) => R.sprite(stage.face(w), { p: [x + (j - (l.length - 1) / 2) * .62, ph === 'choix' ? 1.75 + abs(sin(T * 5)) * .12 : .3, z + (ph === 'choix' ? 0 : .95)], s: .62, bias: 25 }));
      if (ph === 'choix' && !mes[k]) R.draw(R.cone, { p: [x, 1.85 + abs(sin(T * 6)) * .2, z], r: [PI, 0, 0], s: [.3, .34, .3], c: '#ffffff', glow: .6, shadow: false });
    });
    K.fx(dt); R.end();
  }
  return { frame, state: () => ({ c: mes }), recv(p) { ses = p.c; }, dispose() { K.garde(t, mes); K.off(); }, score: total, done: () => t >= fin };
}

/* ================================================================ 3. Cherchez l'intrus */
const IFIN = 30, TROUVE = .62, BLOC = 1.5;
const NB = [[8, 12], [9, 15], [12, 18], [14, 21], [16, 24], [18, 28], [20, 30], [24, 35]], RONDES = [[8, 3], [9, 4], [11, 5], [12, 7], [13, 8], [14, 9, 3], [14, 9, 4]]; // taille des foules ; bestioles par cercle
const ESP = ['pompon', 'champi', 'gelee', 'chat', 'oeuf'], TEINTES = ['#ff7fa8', '#7ec8ff', '#ffc94a', '#8fd98a', '#b79bff', '#ff9d6b'];
/** Ce qui change chez l'intrus : toujours une forme, un accessoire ou un mouvement, jamais une simple couleur. '-' = toute la foule l'a, sauf l'intrus. */
const DIFF = [['chapeau', 'lunettes', 'dos', 'rayures', 'envers', 'grand', 'ailes', 'corne', 'fleur'], ['moustache', 'cyclope', 'langue', 'noeud', '-chapeau', '-lunettes', '-rayures', '-ailes', '-corne', '-fleur'], ['dort', 'sens', 'fige', '-moustache', '-noeud', '-langue', '-cyclope', '-dort']];
const CIELS = [ // ambiances : ciel, brume, soleil, sol (2), estrade
  { bg: ['#ffb3cf', '#ffe9cf'], fog: '#ffd9e6', sun: [.5, .45, .38], sky: [.74, .7, .84], s: ['#e8c9bf', '#dab0ad'], e: '#ff9ec4' },
  { bg: ['#2fb4ff', '#dff6ff'], fog: '#c4ecff', sun: [.5, .47, .4], sky: [.72, .74, .86], s: ['#b9d8ea', '#a1c6de'], e: '#4aa8ff' },
  { bg: ['#ff9a4d', '#fff0b8'], fog: '#ffd9a0', sun: [.62, .46, .3], sky: [.76, .68, .72], s: ['#e6c795', '#d8b27c'], e: '#ff8a5c' },
  { bg: ['#1b1a5e', '#8a5fd0'], fog: '#5c46a8', sun: [.46, .42, .5], sky: [.72, .7, .96], s: ['#8d83cc', '#7c71bd'], e: '#7c5cff' },
];
/** La fête du jour : règle ('or' = des foules valent double, 'valse' = tout le monde tourne en rond, 'disco' = la lumière s'éteint par moments), ambiance, et les foules :
 *  { n, qui: rang de l'intrus, esp, dif, inv, teintes, col: couleur de chacun, lieu: place de chacun, s: taille, rond, v: vitesse de ronde, mv: façon de bouger, or, vite }. */
function foules(seed) {
  const r = rng(seed + '|intrus'), sacs = [], regle = ['or', 'valse', 'disco'][floor(r() * 3)], amb = floor(r() * 4), noir = 2 + r() * 1.1, de = (a, b) => a + floor(r() * (b - a + 1)); let esp = [], avant = '';
  const tire = j => { if (!sacs[j]?.length) sacs[j] = melange([...DIFF[j]], r); return sacs[j].pop(); };
  const l = Array.from({ length: 24 }, (_, i) => {
    if (!esp.length) esp = melange([...ESP], r); if (esp.at(-1) === avant) esp.unshift(esp.pop());
    const f = { esp: avant = esp.pop(), or: regle === 'or' && i > 0 && r() < .34, mv: i < 1 ? 0 : [0, .11, .17][de(0, 2)], glisse: i > 1 && r() < .3 ? .2 : 0, vite: 3.8 + r() * 1.2 + min(i, 8) * .2 }, x = r();
    let d = tire(i < 2 ? 0 : i < 5 ? (x < .35 ? 0 : x < .9 ? 1 : 2) : x < .1 ? 0 : x < .5 ? 1 : 2); if (f.inv = d[0] === '-') d = d.slice(1); f.dif = d;
    f.rond = regle === 'valse' || r() < .22; const m = min(i, 7);
    if (f.rond) {
      const C = RONDES[clamp(m + de(-1, 0), 0, 6)], tr = C.length, ray = [[1.95, 3.05], [1.12, 1.95], [.42, .85]]; f.v = (r() < .5 ? -1 : 1) * (.16 + r() * .16 + m * .012); f.s = tr > 2 ? .88 : m < 2 ? 1.12 : .95; f.mv = f.glisse = 0;
      f.lieu = C.flatMap((n, j) => { const p = r() * TAU; return Array.from({ length: n }, (_, k) => [...ray[tr === 2 && j ? 1 : j], p + k / n * TAU, j % 2 ? -1 : 1]); });
    } else {
      const [lo, hi] = NB[m], cols = de(lo > 21 ? 5 : lo > 13 ? 4 : 3, lo < 12 ? 3 : lo < 16 ? 4 : 5), rows = clamp(round(lerp(lo, hi, r()) / cols), 3, 7), quin = r() < .4, px = 4.45 / cols, pz = 7 / rows; f.s = min(px, pz * 1.12, 1.28) * .95; f.px = px; f.pz = pz;
      f.lieu = Array.from({ length: rows }, (_, y) => Array.from({ length: cols - (quin && y % 2 ? 1 : 0) }, (_, x, a) => [(x - (cols - (quin && y % 2 ? 2 : 1)) / 2) * px + (r() - .5) * .16 * px, (y - (rows - 1) / 2) * pz + (r() - .5) * .14 * pz, r() * TAU, y % 2 ? 1 : -1])).flat();
    }
    const n = f.n = f.lieu.length, nc = n < 10 ? 1 : i < 2 ? de(1, 2) : i < 5 ? de(1, 3) : de(2, 3), t = melange([...TEINTES], r); f.teintes = t.slice(0, nc); f.col = melange(Array.from({ length: n }, (_, k) => k % nc), r); f.qui = floor(r() * n); return f;
  });
  return { regle, amb, noir, l };
}
/** Points d'un intrus trouvé en u secondes. */
const vaut = (f, u) => (10 + vitesse(u, .8, 5)) * (f.or ? 2 : 1);
function botIntrus(seed, level, w) {
  const r = rng(`${seed}|intrus|${w}${level}`), hits = []; let t = .3; const { l: F, regle } = foules(seed);
  for (let i = 0; t < IFIN && i < F.length; i++) {
    let u = [2.1, 1.5, 1.1][level] * (.55 + F[i].n / 26) * (.55 + r() * r() * 2.1) * (F[i].rond ? 1.12 : 1) * (regle === 'disco' ? 1.12 : 1); if (r() < [.16, .08, .04][level]) u += BLOC + .4;
    t += u; if (t < IFIN) hits.push({ t, n: vaut(F[i], u) }); t += TROUVE;
  }
  return robot(hits);
}

/** Une bestiole d'environ 1 de haut, pieds à y = 0, tournée vers +z ; `f` = ce qu'elle porte. Une seule forme par tenue et par couleur. */
function bestiole(R, esp, c, f) {
  return R.bake(`mt-b-${esp}${c}${f}`, r => {
    const B = bille(r), a = f.split(','), a_ = x => a.includes(x), N = '#231736', cl = mix(c, '#ffffff', .55), fo = mix(c, '#3a1d5c', .35);
    // corps, puis repères du visage : hauteur des yeux, avancée, sommet du crâne
    let y = .56, z = .4, h = .98, l = .17;
    const raies = (yy, w, e = .15) => { if (a_('rayures')) for (const k of [-e, 0, e]) r.draw(tour(r, 'raie', [[.46, -.045], [.5, 0], [.46, .045]], 16), { p: [0, yy + k, 0], s: [w * (1 - abs(k) * .55), 1, w * (1 - abs(k) * .55)], c: N }); };
    for (const k of [-1, 1]) r.draw(B, { p: [.2 * k, .07, .12], s: [.26, .16, .36], c: fo });
    if (esp === 'pompon') { r.draw(B, { p: [0, .52, 0], s: [.92, .9, .84], c }); for (let i = 0; i < 10; i++) { const q = i / 10 * TAU; r.draw(B, { p: [cos(q) * .36, .52 + sin(q) * .35, -.1], s: .3, c }); } r.draw(B, { p: [0, .4, .22], s: [.52, .46, .5], c: cl }); raies(.36, .98); }
    if (esp === 'champi') { r.draw(B, { p: [0, .42, 0], s: [.74, .8, .68], c: '#fff3e0' }); r.draw(tour(r, 'chap', [[0, 0], [.55, 0], [.58, .08], [.47, .3], [.25, .43], [0, .47]], 16), { p: [0, .67, -.07], s: [.94, 1, .94], c }); for (const [x, yy, zz] of [[0, 1, .24], [-.3, .89, .2], [.31, .89, .18]]) r.draw(B, { p: [x, yy, zz], s: [.17, .15, .1], c: '#ffffff' }); y = .5; z = .31; h = 1.1; l = .14; raies(.17, .68, .085); }
    if (esp === 'gelee') { r.draw(r.rbox(.86, .86, .74, .2), { p: [0, .5, 0], c }); r.draw(B, { p: [-.26, .78, .3], r: [0, 0, .5], s: [.22, .1, .1], c: '#ffffff' }); r.draw(B, { p: [0, .3, .34], s: [.5, .26, .14], c: cl }); y = .56; z = .36; h = .93; raies(.28, 1.02); }
    if (esp === 'chat') { r.draw(B, { p: [0, .46, 0], s: [.84, .84, .76], c }); r.draw(B, { p: [0, .32, .2], s: [.5, .44, .44], c: cl }); for (const k of [-1, 1]) { r.draw(r.cone, { p: [.26 * k, .88, 0], r: [0, 0, -.25 * k], s: [.3, .34, .18], c }); r.draw(r.cone, { p: [.26 * k, .87, .05], r: [0, 0, -.25 * k], s: [.17, .22, .13], c: '#ffd0dc' }); } baton(r, [.2, .2, -.34], [.55, .62, -.4], .13, c); r.draw(B, { p: [.55, .64, -.4], s: .2, c: fo }); y = .53; z = .36; h = .86; raies(.28, .9); }
    if (esp === 'oeuf') { r.draw(tour(r, 'oeuf', [[0, .02], [.26, .06], [.41, .24], [.43, .44], [.36, .7], [.22, .92], [.1, 1.01], [0, 1.03]], 16), { c }); r.draw(B, { p: [0, .32, .25], s: [.54, .46, .42], c: cl }); for (const k of [-1, 1]) r.draw(B, { p: [.44 * k, .42, .02], r: [0, 0, .5 * k], s: [.13, .32, .22], c: fo }); y = .62; z = .33; h = 1.02; l = .14; raies(.34, .9); }
    /* visage */
    const oeil = (x, s) => { if (a_('dort')) return r.draw(r.box, { p: [x, y, z + .05], s: [s * .84, .055, .04], c: N }); r.draw(B, { p: [x, y, z], s: [s, s * 1.12, .12], c: '#ffffff' }); r.draw(B, { p: [x * .9, y, z + .055], s: [s * .55, s * .66, .06], c: N }); };
    if (a_('cyclope')) oeil(0, .36); else for (const k of [-1, 1]) oeil(l * k, .23);
    const by = y - .19; if (a_('langue')) { r.draw(B, { p: [0, by, z + .07], s: [.22, .12, .06], c: N }); r.draw(B, { p: [.02, by - .09, z + .1], s: [.14, .2, .07], c: '#ff3b6b' }); } else r.draw(B, { p: [0, by, z + .07], s: [.17, .05, .05], c: N });
    for (const k of [-1, 1]) r.draw(B, { p: [(l + .14) * k, by + .03, z - .02], s: [.13, .08, .08], c: '#ff8fa8' });
    if (a_('moustache')) for (const k of [-1, 1]) { r.draw(B, { p: [.11 * k, by + .05, z + .1], r: [0, 0, -.35 * k], s: [.25, .11, .09], c: '#4a2412' }); r.draw(B, { p: [.24 * k, by + .07, z + .07], r: [0, 0, .7 * k], s: [.15, .07, .07], c: '#4a2412' }); }
    if (a_('lunettes')) { for (const k of [-1, 1]) r.draw(B, { p: [.17 * k, y, z + .1], s: [.31, .27, .09], c: '#15101f' }); r.draw(r.box, { p: [0, y + .03, z + .11], s: [.2, .05, .05], c: '#15101f' }); for (const k of [-1, 1]) r.draw(B, { p: [.17 * k - .06, y + .06, z + .145], r: [0, 0, .6], s: [.1, .035, .02], c: '#ffffff' }); }
    if (a_('chapeau')) { r.draw(r.cone, { p: [0, h + .2, 0], s: [.42, .52, .42], c: '#3b2bd1' }); r.draw(B, { p: [0, h + .48, 0], s: .17, c: '#ffffff' }); r.draw(B, { p: [0, h - .01, 0], s: [.48, .09, .48], c: '#ffffff' }); }
    if (a_('corne')) { r.draw(r.cone, { p: [0, h + .2, .12], r: [.25, 0, 0], s: [.17, .58, .17], c: '#fffdf2' }); for (const k of [.06, .19, .31]) r.draw(tore(r, .16), { p: [0, h + k, .1 + k * .25], r: [PI / 2 + .25, 0, 0], s: .19 - k * .3, c: '#e0457b' }); }
    if (a_('fleur')) { for (let i = 0; i < 6; i++) { const q = i / 6 * TAU; r.draw(B, { p: [cos(q) * .17, h + .3 + sin(q) * .17, .08], s: [.18, .18, .09], c: '#ffffff' }); } r.draw(B, { p: [0, h + .3, .12], s: [.18, .18, .12], c: '#ff9d1f' }); baton(r, [0, h - .1, .02], [0, h + .3, .05], .05, '#2f8f46'); }
    if (a_('ailes')) for (const k of [-1, 1]) { r.draw(B, { p: [.6 * k, .74, -.12], r: [0, 0, -.6 * k], s: [.3, .62, .08], c: '#ffffff' }); r.draw(B, { p: [.55 * k, .38, -.12], r: [0, 0, -1.2 * k], s: [.22, .42, .08], c: '#ffffff' }); r.draw(B, { p: [.6 * k, .76, -.08], r: [0, 0, -.6 * k], s: [.15, .34, .06], c: N }); }
    if (a_('noeud')) { for (const k of [-1, 1]) r.draw(r.cone, { p: [.13 * k, .19, z + .12], r: [0, 0, PI / 2 * k], s: [.24, .26, .1], c: '#e01e3c' }); r.draw(B, { p: [0, .19, z + .14], s: .11, c: '#ffffff' }); }
  });
}

function decorNuage(R, a) {
  const A = CIELS[a];
  return R.bake('mt-nuage' + a, r => {
    const g = rng('nuages'), B = bille(r);
    r.draw(r.rbox(6.3, .6, 9.2, .28), { p: [0, -.31, .75], c: A.s[0] });
    for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) if ((i + j) % 2) r.draw(r.box, { p: [-2.24 + i * 1.12, -.004, -2.4 + j * 1.12], s: [1.1, .02, 1.1], c: A.s[1] });
    for (let i = 0; i < 46; i++) { const a = i / 46 * TAU, x = cos(a) * 3.35, z = .75 + sin(a) * 4.9, s = 1.1 + g() * .8; r.draw(B, { p: [clamp(x * 1.25, -3.3, 3.3), -.65 - g() * .2, clamp(z * 1.05, -3.9, 5.5)], s: [s, s * .72, s], c: '#ffffff' }); }
    r.draw(r.rbox(5.6, .5, 1.5, .2), { p: [0, .2, -4], c: A.e }); r.draw(r.rbox(5.3, .1, 1.3, .05), { p: [0, .47, -4], c: A.s[0] }); // l'estrade
    ['#ff6b81', '#ffb14a', '#ffe45c', '#6fd98b', '#5cb8ff', '#a98bff'].forEach((c, i) => r.draw(tore(r, .06, .5), { p: [0, -1, -8.5 - i * .02], s: 13.4 - i * 1.15, c }));
    for (const [x, y, z, s] of [[-5.6, -.6, -8, 2.6], [5.6, -.6, -8, 2.6], [-4.2, -1, -7.6, 2], [4.2, -1, -7.6, 2]]) r.draw(B, { p: [x, y, z], s: [s * 1.3, s * .8, s], c: '#ffffff' });
  });
}

function intrus(stage, { seed, bots = [] }) {
  const K = kit(stage, 'intrus', seed, '<div class="mt-stop" hidden><i></i></div>', bots, botIntrus, IFIN), { R, I, O } = K, { l: F, regle, amb, noir } = foules(seed), A = CIELS[amb];
  Object.assign(K.q('.mt-say').style, { top: '89%', color: '#5a2478', textShadow: '0 0 3px #fff, 0 0 9px #fff, 0 0 18px #fff' });
  let t = -9, T = 0, live = false, k = 0, n = 0, t0 = 0, gagne = -9, bloc = -9, rate = -1, his = { s: 0, k: 0 }, dit = '', ditT = 0, onde = 0;
  const sauve = () => K.garde(t, { k, n }), fixe = ['sens', 'fige', 'dos', 'envers', 'grand']; let pret = 0, file = []; // les tenues de la foule suivante se fabriquent d'avance, une par image
  const tenues = f => { const b = fixe.includes(f.dif) ? ['', ''] : f.inv ? [f.dif, ''] : ['', f.dif]; return [...f.teintes.map(c => [f.esp, c, b[0]]), [f.esp, f.teintes[f.col[f.qui]], b[1]]]; };
  const cellule = (f, i) => { // où est une bestiole : sur son cercle, ou à sa place avec un petit tour et parfois un glissement de toute la rangée
    const [a, b, c, d] = f.lieu[i], w = t * 1.5 + c; if (f.rond) { const q = c + d * f.v * t; return [a * cos(q), .85 + b * sin(q), f.s]; }
    return [a + (cos(w) * f.mv * .8 + sin(t * 1.1) * f.glisse * d) * f.px, .85 + b + sin(w * 1.2) * f.mv * .8 * f.pz, f.s];
  };
  function tap(e) {
    if (!R || !live || t < 0 || t >= IFIN || horsJeu(e)) return; audio();
    if (t - gagne < TROUVE || t - bloc < BLOC || t - t0 < .12) return;
    const f = F[k], [x, y] = K.doigt(e); let b = -1, bd = 1e9;
    for (let i = 0; i < f.n; i++) { const [px, pz, s] = cellule(f, i), a = R.project([px, s * .45, pz]), w = abs(R.project([px + s, s * .45, pz]).x - a.x), d = hypot(x - a.x, y - a.y) / w; if (d < bd) { bd = d; b = i; } }
    if (bd > .8) return;
    const [px, pz, s] = cellule(f, b);
    if (b === f.qui) {
      const u = t - t0, g = vaut(f, u); n += g; gagne = t; rate = -1; stage.sfx('star'); buzz([12, 25, 12]); K.joie(I, .8); K.vole([px, 2.5, pz + 1.7], `+${g}`, '#ffffff', .95, .9);
      K.burst([px, .8, pz], 22, { k: 'star', s: .28, v: 3, up: 5, glow: .4 }); stage.send('t', [k, g]); dit = f.or ? `En or : +${g} !` : u < 1.8 ? ['Œil de lynx !', 'Démasqué !', 'Express !'][k % 3] : 'Trouvé !'; ditT = .6;
    } else { bloc = t; rate = b; stage.sfx('bad', .9); buzz([40, 30, 40]); stage.shake(); K.mal(I, 1.4); K.vole([px, s * 1.35, pz], 'C\'est pas moi !', '#ff6a7a', .52, 1.3); stage.send('x'); }
    sauve();
  }
  K.on('pointerdown', tap);
  const home = w => { const l = K.cast.length > 2 ? 2.05 : 1.5; return [-l + K.cast.indexOf(w) * 2 * l / (K.cast.length - 1), .52, -4]; };

  function frame(dt, now, running) {
    T += dt; live = running; if (running || now < 0) t = min(now, IFIN + 9);
    const s = K.reprise(now); if (s) { ({ k, n } = s); t0 = t; }
    if (gagne > -9 && t - gagne >= TROUVE && t < IFIN) { k = min(k + 1, F.length - 1); gagne = -9; t0 = t; stage.sfx('jump', .35); stage.push(); sauve(); }
    K.robots(t, (w, x) => { K.joie(w, .6); const h = home(w); K.vole([h[0], 2.5, h[2]], `+${x.n}`, TEAM[w].l, .5, .8); });
    K.pills(t, n, his.s); const fini = K.verdict(t, n, his.s) != null, f = F[k], u = t < 0 ? 9 : t - t0, reste = BLOC - (t - bloc), bl = reste > 0 && !fini && t >= 0;
    ditT -= dt; K.say(fini ? `${k} intrus démasqué${k > 1 ? 's' : ''} !` : t < 0 ? { or: 'Un intrus par foule. En or : ×2 !', valse: 'Un seul intrus dans la ronde…', disco: 'Un intrus… et la lumière qui saute !' }[regle] : bl ? 'Raté !' : ditT > 0 ? dit : u < .9 ? (f.or ? 'Foule en or : ×2 !' : `Foule n° ${k + 1}`) : u > 8 ? 'Psst… il se trahit !' : '');
    const st = K.q('.mt-stop'); if (st.hidden === bl) st.hidden = !bl; if (bl) st.style.setProperty('--k', (reste / BLOC).toFixed(3));
    if (!R) return;

    R.cam = { pos: [sin(T * .3) * .12, 12, 8.6], look: [0, 0, .18], fov: K.fov(50) };
    const cy = (u % noir) / noir, nuit = regle === 'disco' && t >= 0 && !fini && gagne < 0 && u > 1 ? clamp((cy - .76) * 18, 0, 1) * clamp((1 - cy) * 18, 0, 1) : 0, L = 1 - nuit * .86; // la lumière saute
    R.env = { sky: A.sky.map(x => x * L), ground: [.6 * L, .48 * L, .54 * L], sun: A.sun.map(x => x * L), dir: [-.4, 1, .45], fog: mix(A.fog, '#0c0828', nuit * .9), near: 20, far: 60, bg: A.bg.map(c => mix(c, '#0c0828', nuit * .9)), shadow: 7.5, at: [0, 0, .5] };
    if (pret <= k + 1 && !file.length && F[pret]) file = tenues(F[pret++]); if (file.length) { const g = bestiole(R, ...file.shift()); g.src ||= g.make(); }
    R.begin(); R.draw(decorNuage(R, amb));
    if (f.or && !fini && t >= 0) R.draw(R.rbox(5.7, .1, 8.4, .05), { p: [0, -.035, .85], c: '#ffcb3d', glow: .15 + .1 * sin(T * 6) });
    if (regle === 'disco') { R.draw(R.ball, { p: [0, 1.25, -5], s: 1, c: '#dfe6ff' }); for (let j = 0; j < 14; j++) { const q = j * 2.4 + T * 1.4, v = sin(j * 1.7) * .42; R.draw(R.box, { p: [cos(q) * .5 * Math.sqrt(1 - v * v * 3.4), 1.25 + v, -5 + sin(q) * .5 * Math.sqrt(1 - v * v * 3.4)], r: [0, -q, 0], s: .12, c: CONF[j % 5], glow: .7, shadow: false }); } }
    for (const [x, y, z, c, a] of [[-2.7, 3.1, -5.6, '#ff5c8a', 0], [2.7, 3.3, -5.6, '#5cb8ff', 2], [-3.1, 2.4, -5.4, '#ffd23f', 4]]) { const yy = y + sin(T * 1.3 + a) * .15; R.draw(R.ball, { p: [x, yy, z], s: [.75, .9, .75], c }); R.draw(R.cyl, { p: [x, yy - 1, z], s: [.03, 1.2, .03], c: '#ffffff', shadow: false }); }
    for (const w of K.cast) {
      const h = home(w), lv = w === I ? k : w === O ? his.k : null; K.perso(w, h, T, dt, { s: K.cast.length > 2 ? 1.05 : 1.2 });
      if (lv != null && t >= 0) R.sprite(R.text(`n° ${lv + 1}`, { color: TEAM[w].l }), { p: [h[0], .3, h[2] + 1.2], s: .46, bias: 300 });
    }
    /* la foule */
    const sort = gagne > -9 && t < IFIN ? t - gagne : -1, base = f.inv ? f.dif : '', autre = f.inv ? '' : f.dif, rit = bl ? 1 : 0;
    for (let i = 0; i < f.n; i++) {
      const moi = i === f.qui && t >= 0, tenue = fixe.includes(f.dif) ? '' : moi ? autre : base, d = moi ? f.dif : '';
      let [x, z, s] = cellule(f, i); s *= .93; const entre = back((u - .02 * (i % 9)) * 4.5), w = T * f.vite + (d === 'sens' ? PI : 0); if (entre <= .01) continue;
      let rz = sin(w) * .24, y = abs(cos(w)) * .1, ry = sin(w * .5) * .14, ex = 1; // tout le monde danse ensemble
      if (d === 'fige') { rz = y = ry = 0; }
      if (d === 'dos') ry += PI; if (d === 'grand') ex = 1.5;
      if (moi && u > 8 && !fini) { y += abs(sin(T * 13)) * .3; }
      if (rit && !moi) { y += abs(sin(T * 17 + i)) * .16; } if (i === rate && bl) { rz = sin(T * 34) * .25; ry = 0; }
      if (sort >= 0) { if (moi) { const q = min(1, sort / .4); y += sin(q * PI) * 1.4 + .2; ry += q * TAU; s *= 1 + q * .35; rz = 0; } else s *= max(0, 1 - max(0, sort - .12) * 3.4); }
      if (fini && moi) { y += abs(sin(T * 8)) * .5; s *= 1.25; }
      if (s <= .02) continue;
      R.push({ p: [x, y * s, z], r: [-.5, 0, 0], s: s * max(.01, entre) }); R.push({ r: [0, ry, rz] });
      R.draw(bestiole(R, f.esp, f.teintes[f.col[i]], tenue), d === 'envers' ? { p: [0, 1.02, 0], r: [0, 0, PI] } : { s: [1 / Math.sqrt(ex), ex, 1 / Math.sqrt(ex)] });
      R.pop(); R.pop();
    }
    if (sort >= 0 || fini) { const [x, z, s] = cellule(f, f.qui); onde = sort >= 0 ? sort : .3 + sin(T * 5) * .05; R.draw(R.ring, { p: [x, .1, z], s: [1 + onde * 4 * s, 1, 1 + onde * 4 * s], c: '#ffffff', a: fini ? .9 : max(0, 1 - onde * 1.5), glow: 1 }); }
    K.fx(dt); R.end();
  }
  return {
    frame, state: () => ({ s: n, k }), recv(p) { his = p; },
    event(type, d, age) { if (age > 1.5) return; const h = home(O); if (type === 't') { K.joie(O, .7); K.vole([h[0], 2.6, h[2]], `+${d[1]}`, TEAM[O].l, .62, 1); stage.sfx('tick', .4); } if (type === 'x') { K.mal(O, 1.4); K.vole([h[0], 2.6, h[2]], 'Raté !', '#ff8a96', .5, 1); } },
    dispose() { if (gagne > -9) { k++; gagne = -9; } sauve(); K.off(); }, score: () => n, done: () => t >= IFIN,
  };
}

/* ================================================================ 4. Théâtre d'ombres */
const OFIN = 30, JUSTE = .6, FAUX = 1.35; // pause après une bonne réponse, après une mauvaise
const LISSE = [[0, -.5], [.35, -.42], [.5, 0], [.35, .42], [0, .5]];
/** Les objets, faits avec les formes du moteur : n = nom, s = sosies (silhouettes proches, gardées pour la suite de la partie), f = dessin libre, remis ensuite à la taille 1. */
const OBJETS = {
  theiere: { n: 'une théière', s: ['arrosoir', 'canard', 'escargot', 'elephant'], f(r, B, c = '#2bb3b1') {
    r.draw(tour(r, 'the', [[0, 0], [.4, 0], [.44, .06], [.66, .28], [.72, .52], [.6, .8], [.36, .96], [.36, .96], [.34, 1.02], [0, 1.1]]), { c }); r.draw(B, { p: [0, 1.17, 0], s: .2, c: '#ffd23f' }); r.draw(tore(r, .16), { p: [-.76, .56, 0], s: [.7, .74, .8], c: '#ffd23f' });
    baton(r, [.55, .32, 0], [.92, .56, 0], .26, c); baton(r, [.9, .54, 0], [1.16, .98, 0], .18, c); r.draw(B, { p: [.91, .55, 0], s: .24, c }); r.draw(tore(r, .1), { p: [0, .96, 0], r: [PI / 2, 0, 0], s: .76, c: '#ffd23f' }); } },
  avion: { n: 'un avion', s: ['helico', 'voilier', 'fusee', 'moulin'], f(r, B, c = '#f4f7ff') {
    r.draw(r.ball, { s: [2.7, .5, .5], c }); r.draw(B, { p: [1.02, .1, 0], s: [.4, .24, .36], c: '#2f6bff' }); for (const k of [-1, 1]) { r.draw(r.box, { p: [-.12, -.04, .72 * k], r: [0, .32 * k, 0], s: [.56, .07, 1.3], c: '#e8434f' }); r.draw(r.box, { p: [-1.16, .1, .28 * k], r: [0, .3 * k, 0], s: [.28, .05, .56], c: '#e8434f' }); r.draw(r.cyl, { p: [.12, -.18, .6 * k], r: [0, 0, PI / 2], s: [.2, .46, .2], c: '#8a93ad' }); }
    r.draw(r.box, { p: [-1.2, .38, 0], r: [0, 0, .45], s: [.32, .66, .07], c: '#e8434f' }); for (let i = 0; i < 6; i++) for (const k of [-1, 1]) r.draw(B, { p: [-.5 + i * .24, .08, .22 * k], s: .1, c: '#2f6bff' }); } },
  cactus: { n: 'un cactus', s: ['champignon', 'lampe', 'guitare', 'lapin'], f(r, B, c = '#3fae5c') {
    r.draw(tour(r, 'pot', [[.32, 0], [.46, .44], [.46, .44], [.54, .44], [.54, .6], [.54, .6], [0, .6]]), { c: '#e0733f' }); r.draw(r.cyl, { p: [0, 1.15, 0], s: [.56, 1.2, .56], c }); r.draw(r.ball, { p: [0, 1.75, 0], s: .56, c });
    for (const [k, y] of [[-1, 1.05], [1, 1.3]]) { baton(r, [0, y, 0], [.62 * k, y, 0], .28, c); r.draw(B, { p: [.62 * k, y, 0], s: .28, c }); baton(r, [.62 * k, y, 0], [.62 * k, y + .46, 0], .28, c); r.draw(B, { p: [.62 * k, y + .46, 0], s: .28, c }); } for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; r.draw(B, { p: [cos(a) * .13, 2.06, sin(a) * .13], s: .19, c: '#ff5c9a' }); } } },
  velo: { n: 'un vélo', s: ['ciseaux', 'trompette', 'chaise', 'helico'], f(r, B, c = '#ff4f6d') {
    for (const k of [-1, 1]) { r.draw(tore(r, .09), { p: [.82 * k, .55, 0], s: 1.1, c: '#2b2540' }); for (let i = 0; i < 4; i++) { const a = i * PI / 4; baton(r, [.82 * k - cos(a) * .5, .55 - sin(a) * .5, 0], [.82 * k + cos(a) * .5, .55 + sin(a) * .5, 0], .025, '#c9cfe0'); } }
    for (const [a, b] of [[[-.82, .55], [-.08, .5]], [[-.08, .5], [-.28, 1.25]], [[-.82, .55], [-.24, 1.15]], [[-.24, 1.12], [.58, 1.18]], [[-.08, .5], [.58, 1.18]], [[.82, .55], [.52, 1.42]]]) baton(r, [...a, 0], [...b, 0], .085, c);
    r.draw(B, { p: [-.32, 1.3, 0], s: [.52, .14, .26], c: '#2b2540' }); baton(r, [.52, 1.42, -.3], [.52, 1.42, .3], .07, '#2b2540'); for (const k of [-1, 1]) baton(r, [.52, 1.42, .3 * k], [.32, 1.4, .34 * k], .08, '#2b2540'); r.draw(r.cyl, { p: [-.08, .5, 0], r: [PI / 2, 0, 0], s: [.26, .1, .26], c: '#ffd23f' }); } },
  guitare: { n: 'une guitare', s: ['cle', 'marteau', 'parapluie', 'sablier'], f(r, B, c = '#e2873a') {
    r.draw(r.cyl, { p: [0, .5, 0], r: [PI / 2, 0, 0], s: [1.1, .26, 1], c }); r.draw(r.cyl, { p: [0, 1.12, 0], r: [PI / 2, 0, 0], s: [.82, .26, .74], c }); r.draw(r.box, { p: [0, .85, 0], s: [.62, .3, .25], c }); r.draw(r.cyl, { p: [0, .98, .12], r: [PI / 2, 0, 0], s: [.34, .05, .34], c: '#3a1d10' }); r.draw(r.box, { p: [0, .42, .15], s: [.42, .09, .06], c: '#3a1d10' });
    r.draw(r.box, { p: [0, 1.95, .06], s: [.17, 1.4, .12], c: '#6b3a1e' }); r.draw(r.box, { p: [0, 2.8, .02], s: [.28, .42, .1], c: '#3a1d10' }); for (const k of [-1, 1]) for (const y of [2.7, 2.82, 2.94]) r.draw(B, { p: [.2 * k, y, .02], s: .1, c: '#ffd23f' }); } },
  fusee: { n: 'une fusée', s: ['sablier', 'parapluie', 'cactus', 'guitare'], f(r, B, c = '#f2f5ff') {
    r.draw(tour(r, 'fus', [[.26, 0], [.42, .3], [.48, .8], [.42, 1.35], [.42, 1.35], [.28, 1.75], [0, 2.15]]), { c }); r.draw(tour(r, 'fus2', [[.43, 1.33], [.3, 1.75], [0, 2.2]]), { c: '#e8434f' }); r.draw(B, { p: [0, 1.02, .42], s: [.36, .36, .16], c: '#2f6bff' });
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; r.push({ r: [0, a, 0] }); r.draw(r.extrude('mt-ail', [[0, .75], [.5, .1], [.5, -.35], [0, .1]], .09), { p: [.36, .05, 0], c: '#e8434f' }); r.pop(); } r.draw(r.cone, { p: [0, -.24, 0], r: [PI, 0, 0], s: [.42, .52, .42], c: '#ffb020' }); } },
  parapluie: { n: 'un parapluie', s: ['champignon', 'marteau', 'lampe', 'guitare'], f(r, B, c = '#8b5cf6') {
    r.draw(tour(r, 'para', [[1.05, 0], [.98, .22], [.76, .46], [.42, .63], [0, .7]], 8), { p: [0, 1.25, 0], c }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; r.draw(B, { p: [cos(a) * 1.04, 1.25, sin(a) * 1.04], s: .09, c: '#ffd23f' }); } r.draw(r.cone, { p: [0, 2.06, 0], s: [.1, .28, .1], c: '#ffd23f' }); r.draw(r.cyl, { p: [0, .98, 0], s: [.08, 1.9, .08], c: '#5a3a28' }); r.draw(tore(r, .26, .5), { p: [.16, .05, 0], r: [0, 0, PI], s: .4, c: '#ffd23f' }); } },
  escargot: { n: 'un escargot', s: ['canard', 'dino', 'theiere', 'velo'], f(r, B, c = '#e2873a') {
    r.draw(r.ball, { p: [-.12, .74, 0], s: [1.15, 1.15, .62], c }); r.draw(tore(r, .14), { p: [-.12, .74, .2], s: .86, c: '#b85c1e' }); r.draw(tore(r, .2), { p: [-.08, .74, .28], s: .44, c: '#b85c1e' }); r.draw(r.ball, { p: [.05, .13, 0], s: [2, .28, .5], c: '#f3d29a' });
    baton(r, [.78, .16, 0], [1, .72, 0], .3, '#f3d29a'); r.draw(B, { p: [1.02, .78, 0], s: .38, c: '#f3d29a' }); for (const k of [-1, 1]) { baton(r, [1.06, .88, .08 * k], [1.24, 1.28, .16 * k], .06, '#f3d29a'); r.draw(B, { p: [1.25, 1.3, .16 * k], s: .15, c: '#2b2540' }); } } },
  chaise: { n: 'une chaise', s: ['girafe', 'elephant', 'velo', 'lampe'], f(r, B, c = '#3f8cff') {
    r.draw(r.rbox(1, .14, 1, .06), { p: [0, .9, 0], c: '#ffd23f' }); for (const x of [-1, 1]) for (const z of [-1, 1]) baton(r, [.4 * x, .9, .4 * z], [.47 * x, 0, .47 * z], .12, c); for (const z of [-1, 1]) baton(r, [-.42, .9, .4 * z], [-.56, 2, .4 * z], .12, c); for (const y of [1.3, 1.6, 1.9]) r.draw(r.box, { p: [-.42 - (y - .9) * .127, y, 0], s: [.08, .17, .84], c }); } },
  voilier: { n: 'un voilier', s: ['fusee', 'moulin', 'avion', 'canard'], f(r, B, c = '#e8434f') {
    r.draw(r.extrude('mt-coq', [[-.95, .32], [1.15, .36], [.8, -.12], [-.72, -.12]], .5, .06), { c }); r.draw(r.box, { p: [.08, .33, 0], s: [1.9, .06, .46], c: '#e9c08a' }); r.draw(r.cyl, { p: [.05, 1.3, 0], s: [.07, 2, .07], c: '#8a5a36' }); r.draw(r.extrude('mt-vo1', [[-.02, 2.2], [-.02, .5], [-.9, .5]], .05), { c: '#ffffff' }); r.draw(r.extrude('mt-vo2', [[.14, 2.05], [.98, .5], [.14, .5]], .05), { c: '#ffe27a' }); r.draw(r.box, { p: [-.12, 2.24, 0], s: [.3, .16, .03], c: '#2f6bff' }); } },
  champignon: { n: 'un champignon', s: ['parapluie', 'cactus', 'lampe', 'sablier'], f(r, B, c = '#e8333f') {
    r.draw(tour(r, 'pied', [[0, 0], [.36, 0], [.42, .16], [.27, .5], [.3, .95]]), { c: '#fff1dc' }); r.draw(tour(r, 'chapo', [[.2, .82], [.82, .8], [.86, .92], [.74, 1.26], [.44, 1.52], [0, 1.62]]), { c }); for (const [a, y, d] of [[.4, 1.2, .74], [1.9, 1.3, .66], [3.2, 1.14, .78], [4.6, 1.32, .64], [5.6, 1.08, .8]]) r.draw(B, { p: [cos(a) * d, y, sin(a) * d], s: .24, c: '#ffffff' }); r.draw(B, { p: [0, 1.6, 0], s: [.32, .12, .32], c: '#ffffff' }); } },
  cle: { n: 'une clé', s: ['guitare', 'marteau', 'ciseaux', 'trompette'], f(r, B, c = '#ffc933') {
    r.draw(tore(r, .2), { p: [0, 2, 0], s: [.95, .85, .9], c }); r.draw(r.cyl, { p: [0, .85, 0], s: [.18, 1.6, .18], c }); r.draw(r.cyl, { p: [0, 1.5, 0], s: [.32, .12, .32], c }); r.draw(r.box, { p: [.26, .2, 0], s: [.42, .17, .15], c }); r.draw(r.box, { p: [.22, .52, 0], s: [.32, .17, .15], c }); } },
  girafe: { n: 'une girafe', s: ['dino', 'lampe', 'chaise', 'elephant'], f(r, B, c = '#ffc04a') {
    r.draw(r.ball, { p: [0, 1.05, 0], s: [1.15, .62, .5], c }); for (const x of [-.36, .36]) for (const z of [-.14, .14]) { baton(r, [x, .95, z], [x * 1.05, 0, z], .13, c); r.draw(B, { p: [x * 1.05, .05, z], s: .17, c: '#7a4a26' }); } baton(r, [.4, 1.1, 0], [.78, 2.35, 0], .24, c); r.draw(B, { p: [.92, 2.42, 0], r: [0, 0, -.35], s: [.56, .28, .28], c }); for (const k of [-1, 1]) { baton(r, [.76, 2.5, .07 * k], [.72, 2.72, .08 * k], .045, '#7a4a26'); r.draw(B, { p: [.72, 2.74, .08 * k], s: .1, c: '#7a4a26' }); r.draw(B, { p: [.68, 2.47, .18 * k], s: [.1, .1, .24], c }); }
    baton(r, [-.54, 1.15, 0], [-.72, .62, 0], .05, c); r.draw(B, { p: [-.73, .58, 0], s: .13, c: '#7a4a26' }); for (const [x, y] of [[-.3, 1.12], [0, 1.2], [.26, 1.04], [-.08, .94], [.52, 1.55], [.62, 1.9]]) for (const k of [-1, 1]) r.draw(B, { p: [x, y, (y > 1.4 ? .1 : .21) * k], s: [.18, .18, .1], c: '#c9762c' }); } },
  canard: { n: 'un canard', s: ['lapin', 'escargot', 'theiere', 'dino'], f(r, B, c = '#ffd52e') {
    r.draw(r.ball, { p: [0, .48, 0], s: [1.6, .9, .9], c }); r.draw(r.cone, { p: [-.78, .74, 0], r: [0, 0, .85], s: [.42, .6, .4], c }); baton(r, [.45, .6, 0], [.58, 1.1, 0], .4, c); r.draw(r.ball, { p: [.62, 1.26, 0], s: .66, c }); r.draw(B, { p: [1.02, 1.18, 0], s: [.46, .15, .34], c: '#ff8126' }); for (const k of [-1, 1]) { r.draw(B, { p: [-.05, .56, .4 * k], r: [0, 0, .2], s: [.85, .46, .16], c: '#f5b91a' }); r.draw(B, { p: [.78, 1.36, .24 * k], s: .12, c: '#1b1030' }); } } },
  moulin: { n: 'un moulin', s: ['voilier', 'helico', 'fusee', 'sablier'], f(r, B, c = '#fff1dc') {
    r.draw(tour(r, 'moul', [[.56, 0], [.38, 1.35], [.38, 1.35], [0, 1.35]]), { c }); r.draw(r.cone, { p: [0, 1.6, 0], s: [.96, .55, .96], c: '#d9484f' }); r.draw(r.box, { p: [0, .26, .5], s: [.26, .5, .12], c: '#7a4a26' }); baton(r, [0, 1.4, 0], [0, 1.4, .55], .12, '#7a4a26'); for (let i = 0; i < 4; i++) { r.push({ p: [0, 1.4, .52], r: [0, 0, i * PI / 2 + .5] }); r.draw(r.box, { p: [0, .6, 0], s: [.06, 1.15, .06], c: '#7a4a26' }); r.draw(r.box, { p: [.14, .68, 0], s: [.26, .92, .03], c: '#4aa8ff' }); r.pop(); } } },
  helico: { n: 'un hélicoptère', s: ['avion', 'moulin', 'velo', 'escargot'], f(r, B, c = '#ff8a2b') {
    r.draw(r.ball, { p: [.2, .7, 0], s: [1.3, .9, .82], c }); r.draw(r.ball, { p: [.5, .76, 0], s: [.82, .66, .72], c: '#a9e1ff' }); baton(r, [-.2, .8, 0], [-1.45, .98, 0], .18, c); r.draw(r.box, { p: [-1.48, 1.12, 0], r: [0, 0, .3], s: [.2, .52, .06], c: '#e8434f' }); r.draw(tore(r, .1), { p: [-1.45, 1, .1], s: .46, c: '#2b2540' }); r.draw(r.cyl, { p: [.15, 1.22, 0], s: [.1, .3, .1], c: '#2b2540' }); r.draw(r.box, { p: [.15, 1.38, 0], s: [2.7, .05, .16], c: '#2b2540' }); r.draw(r.box, { p: [.15, 1.38, 0], s: [.16, .05, 2.7], c: '#2b2540' });
    for (const k of [-1, 1]) { baton(r, [-.4, .06, .38 * k], [.95, .06, .38 * k], .08, '#2b2540'); for (const x of [-.1, .55]) baton(r, [x, .06, .38 * k], [x, .4, .24 * k], .06, '#2b2540'); } } },
  arrosoir: { n: 'un arrosoir', s: ['theiere', 'trompette', 'elephant', 'canard'], f(r, B, c = '#3fae5c') {
    r.draw(tour(r, 'arr', [[0, 0], [.55, 0], [.55, 0], [.48, .9], [.48, .9], [.4, .9], [.4, .8], [0, .8]]), { c }); baton(r, [.42, .22, 0], [1.3, 1.14, 0], .16, c); r.draw(tour(r, 'rose', [[.08, -.16], [.3, .1], [.3, .1], [0, .16]]), { p: [1.36, 1.2, 0], r: [0, 0, -.76], c: '#ffd23f' }); r.draw(tore(r, .1, .56), { p: [-.4, .72, 0], r: [0, 0, 1.15], s: [1.05, 1.05, 1], c: '#ffd23f' }); } },
  marteau: { n: 'un marteau', s: ['cle', 'parapluie', 'ciseaux', 'trompette'], f(r, B, c = '#8f9ab5') {
    r.draw(r.cyl, { p: [0, .85, 0], s: [.2, 1.8, .2], c: '#e2873a' }); r.draw(r.cyl, { p: [0, .3, 0], s: [.27, .65, .27], c: '#e8434f' }); r.draw(r.rbox(.5, .36, .34, .05), { p: [0, 1.85, 0], c }); baton(r, [.2, 1.85, 0], [.62, 1.85, 0], .28, c); r.draw(r.cyl, { p: [.66, 1.85, 0], r: [0, 0, PI / 2], s: [.46, .22, .46], c }); r.draw(r.extrude('mt-pan', [[0, .17], [-.5, .06], [-.78, -.26], [-.42, -.12], [0, -.17]], .26), { p: [-.2, 1.85, 0], c }); } },
  sablier: { n: 'un sablier', s: ['fusee', 'moulin', 'champignon', 'guitare'], f(r, B, c = '#a9e1ff') {
    r.draw(tour(r, 'sab', [[.42, .14], [.46, .34], [.34, .68], [.08, .95], [.34, 1.22], [.46, 1.56], [.42, 1.76]]), { c }); for (const y of [.07, 1.83]) r.draw(r.cyl, { p: [0, y, 0], s: [1.2, .15, 1.2], c: '#8a5a36' }); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .5; r.draw(r.cyl, { p: [cos(a) * .5, .95, sin(a) * .5], s: [.08, 1.7, .08], c: '#c98a57' }); } } },
  lapin: { n: 'un lapin', s: ['canard', 'cactus', 'elephant', 'dino'], f(r, B, c = '#f3ecff') {
    r.draw(r.ball, { p: [-.12, .55, 0], s: [1.1, 1, .8], c }); r.draw(r.ball, { p: [.42, 1.12, 0], s: [.68, .62, .58], c }); for (const k of [-1, 1]) { r.draw(B, { p: [.22, 1.72, .15 * k], r: [.14 * k, 0, .22], s: [.2, .92, .15], c }); r.draw(B, { p: [.26, 1.72, .16 * k], r: [.14 * k, 0, .22], s: [.14, .66, .13], c: '#ff9db8' }); r.draw(B, { p: [.62, 1.2, .2 * k], s: .11, c: '#2b2540' }); r.draw(B, { p: [.2, .1, .26 * k], s: [.62, .2, .24], c }); } r.draw(B, { p: [.76, 1.08, 0], s: .11, c: '#ff5c8a' }); r.draw(B, { p: [-.7, .5, 0], s: .36, c: '#ffffff' }); } },
  elephant: { n: 'un éléphant', s: ['arrosoir', 'dino', 'girafe', 'theiere'], f(r, B, c = '#8fa3c8') {
    r.draw(r.ball, { p: [-.12, .98, 0], s: [1.6, 1.15, 1], c }); for (const x of [-.55, .3]) for (const z of [-.27, .27]) r.draw(r.cyl, { p: [x, .35, z], s: [.32, .75, .32], c }); r.draw(r.ball, { p: [.82, 1.32, 0], s: [.8, .8, .72], c }); for (const k of [-1, 1]) { r.draw(B, { p: [.6, 1.35, .48 * k], r: [0, .5 * k, 0], s: [.68, .85, .12], c: '#a9bbdc' }); r.draw(B, { p: [1.1, 1.45, .22 * k], s: .1, c: '#1b1030' }); baton(r, [1.08, 1.08, .18 * k], [1.4, .96, .2 * k], .08, '#fff6e0'); }
    [[1.12, 1.2], [1.36, .9], [1.42, .55], [1.56, .3], [1.78, .34]].reduce((a, b, i) => { baton(r, [...a, 0], [...b, 0], .28 - i * .035, c); r.draw(B, { p: [...b, 0], s: .28 - i * .035, c }); return b; }); baton(r, [-.88, 1.1, 0], [-1.08, .66, 0], .06, c); } },
  dino: { n: 'un dinosaure', s: ['elephant', 'escargot', 'girafe', 'lapin'], f(r, B, c = '#6cc24a') {
    r.draw(r.ball, { p: [0, .85, 0], s: [1.5, .95, .72], c }); for (const x of [-.38, .38]) for (const z of [-.2, .2]) r.draw(r.cyl, { p: [x, .3, z], s: [.24, .65, .24], c }); baton(r, [-.5, .85, 0], [-1.2, .55, 0], .34, c, r.cyl); r.draw(r.cone, { p: [-1.4, .47, 0], r: [0, 0, PI / 2 + .35], s: [.34, .7, .34], c }); baton(r, [.55, .85, 0], [.98, .8, 0], .3, c); r.draw(B, { p: [1.12, .78, 0], s: [.58, .36, .36], c }); for (const k of [-1, 1]) r.draw(B, { p: [1.2, .88, .14 * k], s: .09, c: '#1b1030' });
    for (let i = 0; i < 6; i++) { const x = -.95 + i * .32, h = [.3, .46, .6, .6, .46, .3][i]; r.draw(r.cone, { p: [x, .78 + sin((i + .5) / 6 * PI) * .56 + h * .3, 0], r: [0, 0, .25 - i * .1], s: [.38, h, .12], c: '#ff8a2b' }); } } },
  lampe: { n: 'une lampe', s: ['girafe', 'parapluie', 'champignon', 'cactus'], f(r, B, c = '#e8434f') {
    r.draw(r.cyl, { p: [0, .06, 0], s: [.95, .13, .95], c }); baton(r, [0, .1, 0], [-.42, .92, 0], .09, '#c9cfe0'); r.draw(B, { p: [-.42, .92, 0], s: .19, c }); baton(r, [-.42, .92, 0], [.28, 1.68, 0], .09, '#c9cfe0'); r.draw(B, { p: [.28, 1.68, 0], s: .19, c }); r.draw(tour(r, 'abat', [[.5, -.36], [.18, .2], [.18, .2], [.14, .32], [0, .32]]), { p: [.48, 1.56, 0], r: [0, 0, .75], c }); r.draw(B, { p: [.64, 1.38, 0], s: .34, c: '#fff3b0' }); } },
  ciseaux: { n: 'des ciseaux', s: ['velo', 'cle', 'marteau', 'trompette'], f(r, B, c = '#d5dcec') {
    for (const k of [-1, 1]) { r.push({ p: [0, .95, .04 * k], r: [0, 0, .24 * k] }); r.draw(r.extrude('mt-lame', [[-.1, 0], [.1, 0], [.08, .9], [0, 1.35], [-.08, .9]], .06), { c }); r.draw(r.box, { p: [0, -.2, 0], s: [.15, .5, .08], c: '#ff5c8a' }); r.draw(tore(r, .2), { p: [-.08 * k, -.68, 0], s: [.56, .66, .6], c: '#ff5c8a' }); r.pop(); } r.draw(B, { p: [0, .95, 0], s: [.16, .16, .2], c: '#6b7694' }); } },
  trompette: { n: 'une trompette', s: ['arrosoir', 'ciseaux', 'cle', 'marteau'], f(r, B, c = '#ffc933') {
    baton(r, [-1.2, .5, 0], [.8, .5, 0], .11, c); r.draw(tour(r, 'pav', [[.06, 0], [.1, .3], [.22, .5], [.46, .66], [.48, .68]]), { p: [.62, .5, 0], r: [0, 0, -PI / 2], c }); r.draw(r.cone, { p: [-1.24, .5, 0], r: [0, 0, -PI / 2], s: [.24, .24, .24], c: '#e9edf7' }); r.draw(tore(r, .1), { p: [-.05, .3, 0], s: [1.25, .5, .9], c }); for (const x of [-.25, 0, .25]) { r.draw(r.cyl, { p: [x, .5, 0], s: [.16, .62, .16], c: '#f0a81e' }); r.draw(r.cyl, { p: [x, .9, 0], s: [.05, .2, .05], c: '#e9edf7' }); r.draw(r.cyl, { p: [x, 1, 0], s: [.16, .05, .16], c: '#e9edf7' }); } } },
};
const NOMS = Object.keys(OBJETS);
/** L'objet, ramené à une taille de 1 quel que soit l'angle ; noir = la même forme sans ses couleurs. */
const objet = (R, id, noir = 0) => R.geo('mt-obj' + id + noir, () => {
  if (noir) { const g = objet(R, id), q = g.src ||= g.make(); return { pos: q.pos, nor: q.nor, idx: q.idx }; }
  const { src: q } = (() => { const g = R.bake('mt-o' + id, r => OBJETS[id].f(r, bille(r))); g.src ||= g.make(); return g; })(), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let ray = 0;
  q.pos.forEach((x, i) => { lo[i % 3] = min(lo[i % 3], x); hi[i % 3] = max(hi[i % 3], x); }); const m = lo.map((x, i) => (x + hi[i]) / 2);
  for (let i = 0; i < q.pos.length; i += 3) ray = max(ray, hypot(q.pos[i] - m[0], q.pos[i + 2] - m[2])); const k = 1 / max(hi[1] - lo[1], ray * 1.8);
  return { pos: q.pos.map((x, i) => (x - m[i % 3]) * k), nor: q.nor, idx: q.idx, col: q.col };
});

const SALLES = [ // ambiances : fond, drap, rideau, bois, velours des vitrines
  { bg: ['#1a1030', '#4a2440'], drap: '#ffdf9e', bord: '#e39a4c', r: ['#8e2038', '#ad2c47'], b: '#7a4a2c', v: '#4a3566', om: '#2b1236' },
  { bg: ['#071433', '#1f3f78'], drap: '#e2f1ff', bord: '#7fa6dc', r: ['#23398a', '#2f4bab'], b: '#4d5a86', v: '#25447c', om: '#0c1a44' },
  { bg: ['#062b25', '#1c6a4c'], drap: '#efffd0', bord: '#8cc26a', r: ['#c07a1c', '#dc9328'], b: '#5c4a2a', v: '#1c5a4b', om: '#0b2f22' },
  { bg: ['#3a0d3d', '#a63a78'], drap: '#ffe0ef', bord: '#e98ab8', r: ['#17767c', '#1f9398'], b: '#7b3566', v: '#6a2b66', om: '#3a0c3c' },
];
/** Le spectacle du jour : règle ('ombre', 'inverse' = l'objet est montré et on cherche son ombre, 'folle' = l'ombre se promène, gonfle et culbute), ambiance, et les tableaux
 *  { id, opts: les quatre propositions, ok: rang du bon, a0: angle de départ, v: vitesse de rotation, tx, tz: penché, e: phase }. */
function spectacle(seed) {
  const r = rng(seed + '|ombres'), regle = ['ombre', 'inverse', 'folle'][floor(r() * 3)], amb = floor(r() * 4), sens = r() < .5 ? 1 : -1; let sac = [], l = [];
  while (l.length < 44) {
    if (!sac.length) { sac = melange([...NOMS], r); while (l.slice(-6).some(x => sac.slice(-6).includes(x.id))) melange(sac, r); }
    const id = sac.pop(), i = l.length, pres = melange([...OBJETS[id].s], r).slice(0, i < 3 ? floor(r() * 2) : i < 8 ? 1 + floor(r() * 2) : 2 + floor(r() * 2)), loin = melange(NOMS.filter(x => x !== id && !OBJETS[id].s.includes(x)), r), opts = melange([id, ...pres, ...loin].slice(0, 4), r), p = min(1, .25 + i * .07);
    l.push({ id, opts, ok: opts.indexOf(id), a0: i < 3 ? (r() - .5) * 1.4 + (r() < .5 ? PI : 0) : r() * TAU, v: (r() < .75 ? sens : -sens) * (.9 + r() * .8), tx: (r() - .5) * .6 * p, tz: (r() - .5) * 1.1 * p, e: r() * TAU });
  }
  return { regle, amb, l };
}
const gagneO = u => 10 + vitesse(u, .7, 4);
function botOmbres(seed, level, w) {
  const r = rng(`${seed}|ombres|${w}${level}`), hits = [], { l, regle } = spectacle(seed); let t = .3;
  for (let i = 0; t < OFIN; i++) {
    const X = l[i % l.length], pres = X.opts.filter(o => OBJETS[X.id].s.includes(o)).length, u = [2.1, 1.55, 1.2][level] * (.62 + r() * .6 + pres * .07) * (regle === 'ombre' ? 1 : 1.1), ok = r() > [.17, .09, .04][level] * (1 + pres * .3);
    t += u; if (t < OFIN) hits.push({ t, n: ok ? gagneO(u) : 0 }); t += ok ? JUSTE : FAUX;
  }
  return robot(hits);
}

const halo = R => R.texture('mt-halo', 128, 128, c => { const g = c.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, '#fff'); g.addColorStop(.55, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
const CASES = [[-1.42, -1.62], [1.42, -1.62], [-1.42, -3.82], [1.42, -3.82]];
function decorTheatre(R, a) {
  const A = SALLES[a];
  return R.bake('mt-theatre' + a, r => {
    const B = r.box, or = '#ffcf5a';
    r.draw(B, { p: [0, -.32, -.4], s: [9, .36, 4.4], c: A.b }); for (let i = 0; i < 9; i++) r.draw(B, { p: [-4 + i, -.13, -.4], s: [.96, .03, 4.4], c: mix(A.b, '#ffffff', i % 2 ? .12 : .2) }); // la scène
    for (const y of [1.2, 5.02]) r.draw(r.rbox(5.5, .22, .3, .08), { p: [0, y, -2], c: or }); for (const x of [-2.72, 2.72]) r.draw(r.rbox(.22, 3.9, .3, .08), { p: [x, 3.1, -2], c: or });
    for (const k of [-1, 1]) for (let i = 0; i < 5; i++) r.draw(r.cyl, { p: [k * (2.95 + i * .32), 2.5, -1.75 + (i % 2) * .14], s: [.42, 5.6, .34], c: A.r[i % 2] });
    for (let i = 0; i < 9; i++) { r.draw(r.ball, { p: [-3.2 + i * .8, 5.45, -1.6], s: [.95, 1.05, .45], c: A.r[i % 2] }); r.draw(r.ball, { p: [-3.2 + i * .8, 4.93, -1.55], s: .13, c: or }); } r.draw(B, { p: [0, 5.95, -1.65], s: [7.6, .55, .6], c: A.r[0] }); r.draw(B, { p: [0, 5.66, -1.33], s: [7.6, .08, .06], c: or });
    // la boîte à accessoires
    r.draw(B, { p: [0, -2.75, .55], s: [6.4, 4.7, .3], c: mix(A.b, '#000000', .35) }); for (const x of [-2.9, 0, 2.9]) r.draw(r.rbox(.17, 4.6, .8, .06), { p: [x, -2.72, .95], c: A.b }); for (const y of [-.5, -2.72, -4.94]) r.draw(r.rbox(5.97, .17, .8, .06), { p: [0, y, .95], c: mix(A.b, '#ffffff', .12) });
    for (const x of [-2.9, 0, 2.9]) for (const y of [-.5, -2.72, -4.94]) r.draw(r.ball, { p: [x, y, 1.36], s: [.24, .24, .12], c: or });
  });
}

function ombres(stage, { seed, bots = [] }) {
  const K = kit(stage, 'ombres', seed, '<div class="mt-stop" hidden><i></i></div>', bots, botOmbres, OFIN), { R, I, O } = K, { regle, amb, l } = spectacle(seed), A = SALLES[amb];
  K.q('.mt-say').style.top = bots.length ? '17.5%' : '14.5%'; K.q('.mt-say').style.fontSize = 'clamp(20px, 6.6vw, 30px)';
  let t = -9, T = 0, live = false, k = 0, n = 0, bons = 0, t0 = 0, rep = null, his = { s: 0, k: 0 }, chaud = 0, prep = 0; // rep : { c: case touchée, ok, t }
  const sauve = () => K.garde(t, { k: rep ? k + 1 : k, n, bons });
  function tap(e) {
    if (!R || !live || t < 0 || t >= OFIN || rep || t - t0 < .12 || horsJeu(e)) return; audio();
    const [x, y] = K.doigt(e), c = CASES.findIndex(([cx, cy]) => { const a = R.project([cx - 1.42, cy + 1.1, 1.6]), b = R.project([cx + 1.42, cy - 1.1, 1.6]); return x >= a.x && x <= b.x && y >= a.y && y <= b.y; }); if (c < 0) return;
    const X = l[k % l.length], ok = c === X.ok, u = t - t0, [cx, cy] = CASES[c]; rep = { c, ok, t };
    if (ok) { const g = gagneO(u); n += g; bons++; chaud = 1; stage.sfx('coin'); buzz(14); K.joie(I, .7); K.vole([cx, cy + .3, 2.2], `+${g}`, '#ffe27a', .9, .7); K.burst([cx, cy, 1.9], 12, { k: 'star', s: .24, v: 2.4, up: 4, glow: .6, sol: -9 }); K.burst([0, 3.1, -1.2], 12, { k: 'star', s: .24, v: 3, up: 3.5, glow: .6 }); stage.send('t', g); }
    else { stage.sfx('bad', .8); buzz([40, 30, 40]); stage.shake(); K.mal(I, 1.2); stage.send('x'); }
    sauve();
  }
  K.on('pointerdown', tap);
  const home = w => { const L = K.cast.length > 2 ? 2.35 : 2.05; return [-L + K.cast.indexOf(w) * 2 * L / (K.cast.length - 1), -.1, .75]; };

  function frame(dt, now, running) {
    T += dt; live = running; if (running || now < 0) t = min(now, OFIN + 9);
    const s = K.reprise(now); if (s) { ({ k, n, bons } = s); t0 = max(0, t); }
    if (rep && t - rep.t > (rep.ok ? JUSTE : FAUX) && t < OFIN) { rep = null; k++; t0 = t; stage.sfx('whoosh', .3); stage.push(); }
    K.robots(t, (w, x) => { const h = home(w); if (x.n) { K.joie(w, .6); K.vole([h[0], 2, h[2]], `+${x.n}`, TEAM[w].l, .5, .8); } else K.mal(w, .9); });
    K.pills(t, n, his.s); const fini = K.verdict(t, n, his.s) != null, X = l[k % l.length], u = t < 0 ? 9 : t - t0, bl = !!rep && !rep.ok && !fini;
    K.say(fini ? `${bons} bonne${bons > 1 ? 's' : ''} réponse${bons > 1 ? 's' : ''} !` : t < 0 ? { ombre: 'À qui est cette ombre ?', inverse: 'À l\'envers : trouve son ombre !', folle: 'L\'ombre est folle, attrape-la !' }[regle] : rep ? (rep.ok ? `${OBJETS[X.id].n[0].toUpperCase()}${OBJETS[X.id].n.slice(1)} !` : `Non, c'était ${OBJETS[X.id].n} !`) : '');
    const st = K.q('.mt-stop'); if (st.hidden === bl) st.hidden = !bl; if (bl) st.style.setProperty('--k', (1 - (t - rep.t) / FAUX).toFixed(3));
    if (!R) return;
    if (prep < NOMS.length) { const id = l[prep % l.length].id; for (const x of [0, 1]) { const g = objet(R, id, x); g.src ||= g.make(); } prep++; } // une forme par image pendant l'attente

    chaud = max(0, chaud - dt * 2); const inv = regle === 'inverse', flamme = 1 + sin(T * 13) * .012 + sin(T * 7.3) * .015;
    R.cam = { pos: [sin(T * .4) * .18, 1.9, 13.6], look: [0, .85, 0], fov: K.fov(50) };
    R.env = { sky: [.62, .56, .72], ground: [.42, .32, .4], sun: [.68, .58, .46], dir: [-.35, .75, 1], fog: A.bg[1], near: 22, far: 60, bg: A.bg, shadow: 7, at: [0, 0, 0] };
    R.begin(); R.draw(decorTheatre(R, amb));
    R.draw(R.box, { p: [0, 3.1, -2.1], s: [5.4, 3.8, .06], c: mix(A.bord, A.drap, chaud * .6), glow: 1, shadow: false });
    R.push({ p: [0, 3.1, -2.05], s: [5.3 * flamme, 3.75 * flamme, 1] }); R.sprite(halo(R), { flat: [0, 0, 0], c: A.drap }); R.pop();
    const vu = fini ? null : rep; // la dernière réponse s'efface au salut final
    /* ce qu'on montre : une ombre plate sur le drap, ou l'objet lui-même (règle inverse, et réponse) */
    const entre = back(u * 4.5), an = X.a0 + X.v * (t < 0 ? T : u), folle = regle === 'folle' ? 1 : 0, fx = folle * sin(u * 1.5 + X.e) * 1.05, fy = folle * sin(u * 2.3 + X.e * 2) * .28, fk = 1 + folle * (sin(u * 2 + X.e) * .24 - .12), rot = [X.tx, an, X.tz + folle * sin(u * .9 + X.e) * .9];
    const plat = (g, k) => { R.push({ p: [fx, 3.1 + fy, -1.98], s: [k, k, .004] }); R.draw(g, { r: rot, c: A.om, glow: 1, shadow: false }); R.pop(); };
    if (vu) { const q = back((t - vu.t) * 5); R.draw(objet(R, X.id), { p: [fx * (1 - q), 3.1 + fy * (1 - q) + (vu.ok ? abs(sin(T * 10)) * .12 : 0), -1.2 + q * .6], r: vu.ok ? [0, X.a0 + X.v * (vu.t - t0) + (t - vu.t) * 5, 0] : [0, .5 + sin(T * 2) * .4, 0], s: 2.35 + q * .35 }); }
    else if (t < 0) for (let j = 0; j < 3; j++) { const f = (T * .22 + j / 3) % 1; R.push({ p: [-2.9 + f * 5.8, 3 + abs(sin(T * 4 + j)) * .25, -1.98], s: [1.15, 1.15, .004].map((x, i) => (i < 2 ? x * min(1, 5 * min(f, 1 - f)) : x)) }); R.draw(objet(R, l[30 + j].id, 1), { r: [0, T * 1.4 + j, 0], c: A.om, glow: 1, shadow: false }); R.pop(); } // un petit défilé pour patienter
    else if (inv) R.draw(objet(R, X.id), { p: [0, 3.1 + sin(T * 2) * .06, -.9], r: rot, s: 2.5 * max(.01, entre) });
    else if (!fini) plat(objet(R, X.id, 1), 2.95 * fk * max(.01, entre));
    if (fini) for (let j = 0; j < 3; j++) { R.push({ p: [(j - 1) * 1.6, 2.7 + abs(sin(T * 5 + j)) * .5, -1.98], s: [1.4, 1.4, .004] }); R.draw(objet(R, l[(k + j) % l.length].id, 1), { r: [0, T * 1.5 + j, 0], c: A.om, glow: 1, shadow: false }); R.pop(); } // le salut final
    for (const w of K.cast) K.perso(w, home(w), T, dt, { s: K.cast.length > 2 ? .82 : .95, ry: -home(w)[0] * .1 });
    /* les vitrines */
    CASES.forEach(([x, y], j) => {
      const id = X.opts[j], bon = j === X.ok, mien = vu?.c === j, c0 = inv ? mix(A.bord, A.drap, .6) : A.v, q = back(u * 5 - j * .25), c = vu ? bon ? '#2fbf6b' : mien ? '#e0304a' : mix(c0, '#0d0820', .55) : c0;
      R.draw(R.rbox(2.68, 2.02, .1, .04), { p: [x, y, .74], c, glow: inv ? .75 : vu && (bon || mien) ? .5 : .22, shadow: false });
      if (t < 0) return R.sprite(R.text('?', { color: '#ffe27a' }), { p: [x, y + sin(T * 4 + j) * .08, 1.4], s: 1.3 });
      const rr = vu && mien && !vu.ok ? sin(T * 40) * .14 : 0, saut = vu && bon ? abs(sin(T * 11)) * .16 : 0, a = .55 + sin(T * 1.1 + j * 1.7) * .75;
      if (inv && !(vu && bon)) { R.push({ p: [x, y, 1.4], s: [1.66, 1.66, .004] }); R.draw(objet(R, id, 1), { r: [0, a, rr], c: A.om, glow: 1, shadow: false, s: max(.01, q) }); R.pop(); }
      else R.draw(objet(R, id), { p: [x, y + saut, 1.45], r: [.12, a, rr], s: 1.66 * max(.01, q) * (vu && !bon ? .8 : 1) });
    });
    if (vu && !vu.ok) { const [x, y] = CASES[vu.c]; R.sprite(R.emoji('❌'), { p: [x + .85, y + .55, 2.3], s: .7 * back((t - vu.t) * 6), bias: 30 }); }
    K.fx(dt); R.end();
  }
  return {
    frame, state: () => ({ s: n, k }), recv(p) { his = p; },
    event(type, d, age) { if (age > 1.5) return; const h = home(O); if (type === 't') { K.joie(O, .6); K.vole([h[0], 2.1, h[2]], `+${d}`, TEAM[O].l, .6, .9); stage.sfx('tick', .4); } if (type === 'x') { K.mal(O, 1); K.vole([h[0], 2.1, h[2]], 'Oups !', '#ff8a96', .5, .9); } },
    dispose() { sauve(); K.off(); }, score: () => n, done: () => t >= OFIN,
  };
}

const pasDe = n => `${n} pas réussi${n > 1 ? 's' : ''}`;
export const MINIS = [
  { id: 'danse', name: 'Le chef d\'orchestre', e: '🎶', rule: 'Regarde la danse du maestro, puis refais-la !', d: DFIN + 1, create: danse, bot: botDanse, label: pasDe },
  { id: 'gobelets', name: 'Où est le canard ?', e: '🦆', rule: 'Suis le canard des yeux, puis touche son gobelet !', d: 35, create: gobelets, bot: botGobelets, label: pt },
  { id: 'intrus', name: 'Cherchez l\'intrus', e: '🔍', rule: 'Une seule bestiole est différente : touche-la !', d: IFIN + 1, create: intrus, bot: botIntrus, label: pt },
  { id: 'ombres', name: 'Théâtre d\'ombres', e: '🌗', rule: 'Trouve quel objet va avec quelle ombre, et vite !', d: OFIN + 1, create: ombres, bot: botOmbres, label: pt },
];
/** Tirages et formes, pour les essais. */
export const TIRAGES = { bal, suite, melanges, gobeletsA, foules, spectacle, OBJETS, objet, bestiole, DIFF, ESP };
