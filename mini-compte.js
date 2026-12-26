// mini-compte.js — trois mini-jeux de la Duo Party : « Compte les moutons », « Duel de réflexes », « Tape-taupes ». Contrat : voir minis.js.
// Tout est calé sur `t` (horloge commune) et tiré de la graine : les deux téléphones voient la même chose au même instant.
// Chacun ne calcule que SES points, avec ses propres gestes ; l'autre reçoit seulement de quoi les afficher.
// Les robots ('c', 'd') sont calculés d'avance à partir de la graine : ils jouent à côté, sans rien prendre aux humains.
import { rng, clamp, lerp, ease } from './duel.js';
import { drawPerso, mix, skin, TEAM } from './gl3d.js';
import { teinte } from './mini-ciel.js';

const TAU = Math.PI * 2, { sin, cos, abs, min, max, floor, round, random } = Math;
const sum = a => a.reduce((x, y) => x + y, 0);
const back = x => { x = clamp(x, 0, 1) - 1; return 1 + 2.7 * x * x * x + 1.7 * x * x; }; // arrivée avec un petit dépassement
const pt = n => `${n} point${abs(n) > 1 ? 's' : ''}`;

const CSS = `
.mc { position: absolute; inset: 0; font-weight: 850; }
.mc [hidden] { display: none !important; }
.mc-bar { position: absolute; left: 12px; right: 12px; top: calc(env(safe-area-inset-top, 0px) + 60px); display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.mc-bar i { font-style: normal; font-size: 14px; padding: 5px 12px; border-radius: 99px; background: rgba(12, 8, 28, .5); }
.mc-bar i:empty { visibility: hidden; }
.mc-bar .du-pill { min-width: 76px; justify-content: center; }
.mc-bar .du-pill.hop { animation: mc-hop .35s; }
@keyframes mc-hop { 40% { transform: scale(1.28); } }
.mc-bots { position: absolute; left: 0; right: 0; top: calc(env(safe-area-inset-top, 0px) + 103px); display: flex; justify-content: center; gap: 8px; }
.mc-bots .du-pill { font-size: 14px; padding: 4px 11px; }
.mc .p-c { box-shadow: inset 0 0 0 2px #14b8a6; } .mc .p-d { box-shadow: inset 0 0 0 2px #f59e0b; }
.mc-say { position: absolute; left: 10px; right: 10px; top: 21%; text-align: center; font-size: clamp(26px, 8.6vw, 38px); font-weight: 900; line-height: 1.05; letter-spacing: -.02em; text-shadow: 0 3px 0 rgba(0, 0, 0, .28), 0 0 22px rgba(0, 0, 0, .5); }
.mc-say.big { font-size: clamp(40px, 14vw, 60px); }
.mc-pop { animation: mc-pop .34s cubic-bezier(.34, 1.56, .64, 1); }
@keyframes mc-pop { from { transform: scale(1.7) rotate(-4deg); } }
.mc-ask { position: absolute; left: 14px; right: 14px; bottom: 34px; max-width: 420px; margin: 0 auto; display: grid; gap: 12px; padding: 16px; border-radius: 30px; background: rgba(20, 14, 44, .72); border: 1px solid rgba(255, 255, 255, .18); pointer-events: auto; animation: mc-up .35s cubic-bezier(.34, 1.56, .64, 1); }
@keyframes mc-up { from { transform: translateY(120%); } }
.mc-row { display: grid; grid-template-columns: 92px 1fr 92px; align-items: center; }
.mc-row b { text-align: center; font-size: 84px; line-height: 1; font-weight: 900; font-variant-numeric: tabular-nums; }
.mc-ask button { height: 84px; border-radius: 26px; font-size: 54px; font-weight: 900; line-height: 1; color: #fff; background: #7c5cff; box-shadow: 0 7px 0 #4a2fd0; }
.mc-ask button:active { transform: translateY(5px); box-shadow: 0 2px 0 #4a2fd0; }
.mc-ask .mc-ok { height: 58px; font-size: 21px; background: #22b573; box-shadow: 0 6px 0 #12834f; }
.mc-ask.done button { opacity: .35; pointer-events: none; }
.mc-ask.done .mc-ok { opacity: 1; background: #3d3560; box-shadow: none; }
.mc-time { height: 7px; border-radius: 9px; background: rgba(255, 255, 255, .16); overflow: hidden; }
.mc-time i { display: block; height: 100%; border-radius: 9px; background: #ffd23f; transform-origin: 0 0; }
.mc-sig { position: absolute; left: 0; right: 0; top: 21%; display: grid; justify-items: center; font-size: clamp(44px, 16vw, 68px); font-weight: 900; line-height: 1; letter-spacing: -.03em; color: #fff3d6; text-shadow: 0 5px 0 rgba(70, 25, 0, .55), 0 0 24px rgba(70, 25, 0, .6); }
.mc-sig span { font-size: 62px; text-shadow: none; }
.mc-sig.feu { color: #fff; font-size: clamp(80px, 29vw, 124px); text-shadow: 0 7px 0 #a30f1c, 0 0 40px #ff2a1f, 0 0 80px #ff2a1f; }
.mc-red { position: absolute; inset: 0; background: rgba(255, 40, 20, .3); box-shadow: inset 0 0 0 12px #ff2d20, inset 0 0 90px #ff2d20; }
.mc-res { position: absolute; left: 12px; right: 12px; bottom: 34px; max-width: 420px; margin: 0 auto; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; animation: mc-up .3s cubic-bezier(.34, 1.56, .64, 1); }
.mc-res > div { padding: 11px 8px 13px; border-radius: 24px; text-align: center; background: rgba(20, 12, 36, .8); display: grid; gap: 3px; border: 3px solid transparent; }
.mc-res small { font-size: 14px; opacity: .8; }
.mc-res b { font-size: 30px; font-weight: 900; line-height: 1.1; font-variant-numeric: tabular-nums; white-space: nowrap; }
.mc-res u { text-decoration: none; font-size: 17px; color: #ffe27a; min-height: 22px; }
.mc-res .p-a { box-shadow: inset 0 0 0 2px #7c5cff; } .mc-res .p-b { box-shadow: inset 0 0 0 2px #ff5c8a; }
.mc-res .best { border-color: #ffd23f; }
.mc-res .bot { padding: 7px 6px; border-radius: 18px; grid-template-columns: auto 1fr auto; align-items: center; } .mc-res .bot b { font-size: 17px; } .mc-res .bot u { font-size: 14px; min-height: 0; }
.mc-leg { position: absolute; left: 12px; right: 12px; bottom: 40px; display: flex; flex-wrap: wrap; justify-content: center; gap: 7px; }
.mc-leg span { padding: 8px 13px; border-radius: 99px; font-size: 16px; background: rgba(20, 12, 36, .78); }
.mc-leg .no { background: #d3214a; }`;

/* ================================================================ outils communs aux trois jeux */
/** Soude des formes [[forme, p, s, r]…] en une seule : un décor entier d'une couleur = un seul dessin. */
function weld(R, key, parts) {
  return R.geo('mc-' + key, () => {
    const o = { pos: [], nor: [], uv: [], idx: [] };
    for (const [g, p, s = 1, r = [0, 0, 0]] of parts()) {
      const q = g.src ||= g.make(), S = typeof s === 'number' ? [s, s, s] : s, at = o.pos.length / 3;
      const [sx, cx, sy, cy, sz, cz] = [sin(r[0]), cos(r[0]), sin(r[1]), cos(r[1]), sin(r[2]), cos(r[2])];
      const turn = (x, y, z) => { [x, y] = [x * cz - y * sz, x * sz + y * cz]; [y, z] = [y * cx - z * sx, y * sx + z * cx]; return [x * cy + z * sy, y, z * cy - x * sy]; };
      for (let i = 0; i < q.pos.length; i += 3) {
        const v = turn(q.pos[i] * S[0], q.pos[i + 1] * S[1], q.pos[i + 2] * S[2]), n = turn(q.nor[i] / S[0], q.nor[i + 1] / S[1], q.nor[i + 2] / S[2]), l = Math.hypot(...n) || 1;
        o.pos.push(v[0] + p[0], v[1] + p[1], v[2] + p[2]); o.nor.push(n[0] / l, n[1] / l, n[2] / l); o.uv.push(0, 0);
      }
      for (const i of q.idx) o.idx.push(i + at);
    }
    return o;
  });
}

const kept = new Map(); // ma progression, pour la retrouver si je quitte (✕) et reviens pendant le même mini-jeu
/** Le nécessaire de chaque jeu : calque HTML, écouteurs retirés à la fin, particules, textes qui s'envolent. */
function kit(stage, html, bots = []) {
  const R = stage.R, el = document.createElement('div'), offs = [], bits = [], says = [];
  el.className = 'mc'; el.innerHTML = `<style>${CSS}</style>${html}${bots.length ? `<div class="mc-bots">${bots.map(b => `<span class="du-pill p-${b.w} mc-${b.w}"></span>`).join('')}</div>` : ''}`; stage.layer.appendChild(el);
  const q = s => el.querySelector(s), shown = new Map(); let begun = false;
  return {
    R, el, q,
    /** Première image : un décompte = partie neuve ; déjà lancé = je reviens, je reprends mes points. */
    resume(key, now, running, load) { if (begun) return; if (now > -5 && now < 0) { begun = true; kept.delete(key); } else if (running) { begun = true; const s = kept.get(key); if (s) load(s); } },
    save(key, data) { if (begun) { kept.clear(); kept.set(key, data); } },
    on(type, fn, target = stage.root) { target.addEventListener(type, fn); offs.push(() => target.removeEventListener(type, fn)); },
    off() { offs.splice(0).forEach(f => f()); el.remove(); },
    /** Change un texte seulement s'il est différent ; `cls` = petite animation relancée. */
    put(s, text, cls) { if (shown.get(s) === text) return; shown.set(s, text); const n = q(s); n.textContent = text; if (cls) { n.classList.remove(cls); void n.offsetWidth; n.classList.add(cls); } },
    burst(p, n, { v = 3, up = 4, d = .7, c = ['#ffffff'], s = .17, g = 10, k = 'ball', glow = 0 } = {}) {
      for (; n-- > 0 && bits.length < 130;) { const a = random() * TAU, f = v * (.4 + random() * .7); bits.push({ p: [...p], v: [cos(a) * f, up * (.5 + random() * .7), sin(a) * f], l: 0, d: d * (.7 + random() * .6), c: c[floor(random() * c.length)], s: s * (.6 + random() * .8), g, k, glow, r: random() * TAU }); }
    },
    say(p, text, color = '#fff', s = .8, d = 1) { says.push({ p, text, color, s, d, l: 0 }); if (says.length > 12) says.shift(); },
    fx(dt) {
      for (let i = bits.length; i--;) {
        const b = bits[i]; b.l += dt; if (b.l > b.d) { bits.splice(i, 1); continue; }
        b.v[1] -= b.g * dt; for (let j = 0; j < 3; j++) b.p[j] += b.v[j] * dt;
        if (b.p[1] < .05 && b.v[1] < 0) { b.p[1] = .05; b.v[1] *= -.4; }
        R.draw(R[b.k], { p: b.p, r: [b.r + b.l * 5, b.r + b.l * 7, 0], s: b.s * (1 - (b.l / b.d) ** 2), c: b.c, glow: b.glow, shadow: false });
      }
      for (let i = says.length; i--;) {
        const b = says[i], f = (b.l += dt) / b.d; if (f > 1) { says.splice(i, 1); continue; }
        R.sprite(R.text(b.text, { color: b.color }), { p: [b.p[0], b.p[1] + f * .9, b.p[2]], s: b.s * back(f * 5), a: min(1, (1 - f) * 3), bias: 60 });
      }
    },
  };
}
const BAR = `<div class="mc-bar"><span class="du-pill p-a mc-a"></span><i class="mc-mid"></i><span class="du-pill p-b mc-b"></span></div>`;
const CONF = ['#ff5c8a', '#ffd23f', '#7c5cff', '#4fd1a5', '#ffffff'];
const label = (stage, w) => `${stage.emo(w) || stage.name(w)[0]} `;
/** Rangée de personnages : Jakub à gauche, Piline à droite, les robots entre les deux. */
const line = bots => ['a', ...bots.map(b => b.w), 'b'];
const buzz = p => { try { navigator.vibrate?.(p); } catch { /* pas de vibreur */ } };

/* ================================================================ 1. Compte les moutons */
const SHOW = 6.7, ASK = 3.7, SEE = 2.85, LAP = SHOW + ASK + SEE;
/** Qui l'on compte : [un, plusieurs, emoji]. */
const QUI = { s: ['mouton', 'moutons', '🐑'], l: ['loup', 'loups', '🐺'], c: ['cochon', 'cochons', '🐷'] };
/** Par passage : combien à compter et combien d'autres, selon que l'on compte les moutons ou un déguisement. */
const HERD = [{ s: [3, 8], x: [1, 5], d: [2, 5], m: [3, 7] }, { s: [5, 12], x: [2, 7], d: [3, 8], m: [4, 9] }, { s: [8, 16], x: [3, 7], d: [4, 10], m: [5, 11] }];

/** Les trois passages : [{ q: qui compter, n: combien, all: [{ k genre, z, dir, v, t0, X, who }], from: départ du compteur, sky, cloud }]. Un couloir = un sens et une vitesse : personne ne se cache derrière un autre. */
function herds(seed) {
  const r = rng(seed + '|moutons'), int = ([a, b]) => a + floor(r() * (b - a + 1)), mixUp = l => { for (let i = l.length; i-- > 1;) { const j = floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  const who = mixUp(['s', r() < .6 ? 's' : 'l', r() < .5 ? 'l' : 'c']), skies = mixUp([0, 1, 2, 3, 4, 5]); // toujours au moins un passage à moutons et un piège
  return HERD.map((H, k) => {
    const q = who[k], sheep = q === 's', n = int(sheep ? H.s : H.d), kinds = [...q.repeat(n)], bag = sheep ? 'llcch' : q === 'l' ? 'sssssch' : 'ssssslh';
    for (let i = int(sheep ? H.x : H.m); i--;) kinds.push(bag[floor(r() * bag.length)]);
    const N = kinds.length, nl = clamp(round(N / 3.2 + r()), 3, 6), v0 = 2.6 + N * .055 + r() * .4;
    const lanes = Array.from({ length: nl }, (_, i) => { const z = 3 - i * 9.3 / (nl - 1); return { z, dir: r() < .5 ? 1 : -1, v: v0 * (.94 + r() * .3), X: .28 * (13 - z) + .9, at: [] }; });
    mixUp(kinds);
    const all = kinds.map(kd => {
      let best = null; // la place la plus dégagée parmi des essais au hasard
      for (let i = 0; i < 60; i++) { const L = lanes[floor(r() * nl)], t0 = .6 + r() * (SHOW - .7 - 2 * L.X / L.v), gap = min(9, ...L.at.map(x => abs(x - t0) * L.v)); if (!best || gap > best.gap) best = { L, t0, gap }; if (gap > 1.9) break; }
      const { L, t0, gap } = best; L.at.push(t0); return { k: kd, z: L.z, dir: L.dir, v: L.v, X: L.X, t0, gap, hop: 7 + r() * 3, who: r() < .5 ? 'a' : 'b' };
    });
    const mid = sheep ? H.s : H.d; return { q, n, all, from: clamp(round((mid[0] + mid[1]) / 2 + r() * 4 - 2), 1, 14), sky: skies[k], cloud: r() < .35 ? { s: r() < .5 ? 1 : -1, v: 2.2 + r(), z: r() * 3 - 1.5 } : null };
  });
}
const nomDe = (q, n) => QUI[q][n > 1 ? 1 : 0];

const award = (d, when) => ([10, 6, 3, 1][d] || 0) + (when && d < 2 ? round(3 * (1 - when / ASK)) : 0); // écart, secondes pour valider
const verdictAt = n => .5 + n * .085; // le compte à voix haute est fini

/** Un robot aux moutons : { v réponses, w secondes, p points, score, at }. */
function botMoutons(seed, level, w) {
  const r = rng(`${seed}|moutons|${w}${level}`), plan = herds(seed), v = [], when = [], p = [];
  plan.forEach((H, i) => {
    const x = r() + [.06, 0, -.08][i], cut = [[.68, .33, .1], [.45, .12, .02], [.28, .03, 0]][level], d = x > cut[0] ? 0 : x > cut[1] ? 1 : x > cut[2] ? 2 : 3;
    v.push(max(0, H.n + (r() < .6 ? -d : d))); when.push(lerp(...[[1.9, 3.5], [1.6, 2.8], [1.2, 2.4]][level], r())); p.push(award(d, when[i]));
  });
  return { v, w: when, p, score: sum(p), at: t => sum(p.filter((_, i) => t >= i * LAP + SHOW + ASK + verdictAt(plan[i].n))) };
}

/** Un animal en costume de laine, pattes à y = 0, tourné vers +z. k : s mouton, l loup, c cochon, h quelqu'un que tu connais. */
function drawBeast(R, stage, { k, who }, { p, ry = 0, ph = 0, look = 0, s = 1, sq = 1, t = 0 }) {
  const B = R.ball, wool = weld(R, 'laine', () => [[B, [0, .74, 0], [.8, .72, 1.05]], ...[[.27, .92, .3], [-.27, .92, .3], [.3, .92, -.12], [-.3, .92, -.12], [.22, .94, -.42], [-.22, .94, -.42], [0, 1.06, .1], [0, 1.05, -.28], [.34, .66, .18], [-.34, .66, .18], [.34, .64, -.26], [-.34, .64, -.26], [0, .7, -.5], [0, .74, .42]].map(q => [B, q, .46])]);
  const C = { s: '#2d2742', l: '#8d97ad', c: '#ff9db8', h: TEAM[who].c }[k];
  R.push({ p, r: ry, s: [s / Math.sqrt(sq), s * sq, s / Math.sqrt(sq)] });
  R.draw(wool, { c: k === 's' ? '#fffaf0' : k === 'h' ? '#fff3f8' : '#f6f0e4' });
  for (const [x, z, o] of [[.22, .3, 0], [-.22, .3, Math.PI], [.22, -.32, Math.PI], [-.22, -.32, 0]]) R.draw(R.cyl, { p: [x, .22, z + sin(ph + o) * .13], r: [-sin(ph + o) * .5, 0, 0], s: [.13, .46, .13], c: C });
  if (k === 'l') R.draw(weld(R, 'queue', () => [[B, [0, .72, -.92], [.26, .26, .72], [.5, 0, 0]]]), { r: [0, sin(t * 11) * .18, 0], c: '#6f7a92' });
  if (k === 'c') R.draw(R.ring, { p: [0, .85, -.8], r: [1.2, 0, sin(t * 9) * .4], s: .28, c: C });
  if (k === 'h') { R.pop(); R.sprite(stage.face(who), { p: [p[0] + sin(ry) * .62 * s, p[1] + 1.08 * s * sq, p[2] + cos(ry) * .62 * s + .25], s: .86 * s, rot: sin(ph) * .1, bias: .5 }); return; }
  R.push({ p: [0, .98, .58], r: [sin(ph) * .08, look, 0] });
  if (k === 's') {
    R.draw(weld(R, 'tete-s', () => [[B, [0, 0, .12], [.42, .5, .5]], [B, [.29, .06, .02], [.3, .12, .17], [0, 0, -.35]], [B, [-.29, .06, .02], [.3, .12, .17], [0, 0, .35]]]), { c: C });
    R.draw(weld(R, 'houppe', () => [[B, [0, .27, .06], .3], [B, [.12, .22, .02], .24], [B, [-.12, .22, .02], .24]]), { c: '#fffaf0' });
  } else if (k === 'l') {
    R.draw(weld(R, 'tete-l', () => [[B, [0, .02, .1], [.52, .5, .5]], [B, [0, -.08, .42], [.25, .22, .46]], [R.cone, [.17, .33, .04], [.2, .36, .14], [0, 0, -.2]], [R.cone, [-.17, .33, .04], [.2, .36, .14], [0, 0, .2]]]), { c: C });
    R.draw(B, { p: [0, -.04, .65], s: .11, c: '#1d1930' }); R.draw(B, { p: [.07, -.22, .5], r: [.5, 0, 0], s: [.11, .05, .24], c: '#ff4d6d' });
  } else {
    R.draw(weld(R, 'tete-c', () => [[B, [0, 0, .1], [.54, .52, .48]], [R.cyl, [0, -.04, .37], [.24, .14, .2], [Math.PI / 2, 0, 0]], [R.cone, [.2, .25, .1], [.2, .2, .1], [.6, 0, -.5]], [R.cone, [-.2, .25, .1], [.2, .2, .1], [.6, 0, .5]]]), { c: C });
    R.draw(weld(R, 'groin', () => [[B, [.055, -.04, .44], .06], [B, [-.055, -.04, .44], .06]]), { c: '#b8436b' });
  }
  R.draw(weld(R, 'yeux', () => [[B, [.13, .08, .32], .15], [B, [-.13, .08, .32], .15]]), { c: k === 'l' ? '#ffe04a' : '#ffffff', glow: .35 });
  R.draw(weld(R, 'pupilles', () => [[B, [.125, .08, .385], .075], [B, [-.125, .08, .385], .075]]), { c: '#0d0a1c' });
  R.pop(); R.pop();
}

function moutons(stage, { seed, bots = [] }) {
  const K = kit(stage, `${BAR}<div class="mc-say"></div><div class="mc-ask" hidden><div class="mc-time"><i></i></div><div class="mc-row"><button type="button" data-m="-1" aria-label="Un de moins">−</button><b></b><button type="button" data-m="1" aria-label="Un de plus">+</button></div><button type="button" class="mc-ok" data-m="0"></button></div>`, bots), { R, q } = K, { name } = stage, B = Object.fromEntries(bots.map(b => [b.w, botMoutons(seed, b.level, b.w)])), cast = line(bots);
  const plan = herds(seed), I = stage.me, O = stage.other;
  const val = plan.map(h => h.from), when = [0, 0, 0], pts = [-1, -1, -1], seen = [0, 0, 0]; // when = secondes pour valider (0 = pas validé), pts = -1 tant que ce n'est pas compté
  let t = -9, T = 0, step = '', his = null, told = -1, cheer = '';
  const lock = i => { if (pts[i] >= 0) return; pts[i] = seen[i] ? award(abs(val[i] - plan[i].n), when[i]) : 0; };
  const mine = () => sum(pts.map(x => max(0, x)));
  const at = () => { const k = clamp(floor(t / LAP), 0, 2), u = t - k * LAP; return { k, u, ph: t < 0 ? 'intro' : t >= 3 * LAP ? 'fin' : u < SHOW ? 'run' : u < SHOW + ASK ? 'ask' : 'see' }; };
  K.on('pointerdown', e => {
    const m = e.target.closest?.('[data-m]')?.dataset.m, { k, u, ph } = at(); if (m == null || ph !== 'ask' || when[k]) return;
    if (+m) { val[k] = clamp(val[k] + +m, 0, 30); stage.sfx('tick', 1); buzz(6); K.put('.mc-row b', String(val[k]), 'mc-pop'); }
    else { when[k] = max(.01, u - SHOW); stage.sfx('coin', .6); buzz(15); q('.mc-ask').classList.add('done'); stage.push(); }
  });

  function scene(sky) {
    const E = [{ bg: ['#4fb4ff', '#e4f6ff'], sun: [.66, .6, .46], fog: '#cdeeff', grass: '#6cc74e', path: '#7dd45c', dir: [.5, 1, .5] }, { bg: ['#ffb35c', '#ffe9b8'], sun: [.78, .56, .36], fog: '#ffe0ab', grass: '#a5cf4b', path: '#b9dc62', dir: [-.7, .8, .4] }, { bg: ['#2c2566', '#9b6fd0'], sun: [.5, .48, .7], fog: '#7f63b8', grass: '#4d9a78', path: '#5dac88', dir: [.4, 1, .6] }, { bg: ['#ff9fb0', '#ffe3d6'], sun: [.74, .56, .5], fog: '#ffd2cb', grass: '#8fcf74', path: '#a4dd86', dir: [.8, .7, .3] }, { bg: ['#9fd4f2', '#f3fbff'], sun: [.58, .6, .62], fog: '#e6f5ff', grass: '#cfe6ee', path: '#b7d5e2', dir: [-.4, 1, .5] }, { bg: ['#6f9ad6', '#ffd9a0'], sun: [.74, .58, .4], fog: '#f1c893', grass: '#d59a45', path: '#e4b35c', dir: [-.5, .9, .6] }][sky];
    R.cam = { pos: [sin(T * .3) * .25, 7.1, 12.4], look: [0, .75, -1.6], fov: 50 };
    R.env = { sky: [.64, .68, .84], ground: [.36, .34, .4], sun: E.sun, dir: E.dir, fog: E.fog, near: 20, far: 60, bg: E.bg, shadow: 11, at: [0, 0, -1.5] };
    R.begin();
    const r = rng('pré'), B = R.ball;
    R.draw(R.box, { p: [0, -.5, -20], s: [90, 1, 70], c: E.grass, shadow: false });
    R.draw(weld(R, 'allees', () => [2.1, -2.1, -6.3].map(z => [R.box, [0, .005, z + 1], [60, .02, 1.7]])), { c: E.path, shadow: false });
    R.draw(weld(R, 'collines', () => [[B, [-9, -2, -22], [22, 13, 12]], [B, [8, -2, -25], [26, 17, 12]], [B, [0, -3, -32], [30, 20, 10]]]), { c: mix(E.grass, E.fog, .25), shadow: false });
    R.draw(weld(R, 'herbe', () => Array.from({ length: 70 }, () => [R.cone, [(r() - .5) * 13, .12, 4.5 - r() * 13], [.09, .26 + r() * .16, .09], [(r() - .5) * .5, 0, (r() - .5) * .5]])), { c: mix(E.grass, '#1d6b3a', .35), shadow: false });
    R.draw(weld(R, 'fleurs1', () => Array.from({ length: 22 }, () => [B, [(r() - .5) * 12, .14, 4 - r() * 12], [.17, .1, .17]])), { c: '#ffffff', shadow: false });
    R.draw(weld(R, 'fleurs2', () => Array.from({ length: 16 }, () => [B, [(r() - .5) * 12, .15, 4 - r() * 12], [.19, .12, .19]])), { c: '#ff7aa8', shadow: false });
    R.draw(weld(R, 'barriere', () => [...Array.from({ length: 13 }, (_, i) => [R.box, [-9 + i * 1.5, .55, -8.2], [.2, 1.2, .16]]), [R.box, [0, .82, -8.1], [18.4, .16, .1]], [R.box, [0, .42, -8.1], [18.4, .16, .1]]]), { c: '#fff4df' });
    R.draw(weld(R, 'troncs', () => [[R.cyl, [-4.6, .8, -10.5], [.5, 2, .5]], [R.cyl, [3.1, .8, -12.5], [.5, 2, .5]]]), { c: '#8a5a3b' });
    R.draw(weld(R, 'feuilles', () => [[B, [-4.6, 2.9, -10.5], 2.7], [B, [-3.7, 2.4, -10.2], 1.8], [B, [3.1, 2.9, -12.5], 2.6], [B, [4.2, 2.5, -12.2], 1.9]]), { c: mix('#3fae5a', E.fog, .12) });
    R.draw(R.box, { p: [.1, 1.2, -13.5], s: [3, 2.6, 2.4], c: '#e2553f' }); // la grange
    R.draw(R.extrude('mc-toit', [[-1.8, 0], [1.8, 0], [1.1, 1], [0, 1.45], [-1.1, 1]], 2.7), { p: [.1, 2.45, -13.5], c: '#6b3a4a' });
    R.draw(R.box, { p: [.1, .85, -12.25], s: [1.2, 1.7, .1], c: '#fff4df' });
    if (sky === 2) { R.draw(B, { p: [2.6, 8.2, -34], s: 2.8, c: '#fff6cf', glow: 1, shadow: false }); }
  }

  function frame(dt, now, running) {
    K.resume('m' + seed, now, running, s => { Object.assign(val, s.val); Object.assign(when, s.when); Object.assign(pts, s.pts); Object.assign(seen, s.seen); });
    T += dt; if (running || now < 0) t = now;
    const { k, u, ph } = at(), H = plan[k];
    if (ph === 'ask') seen[k] = 1;
    for (let i = 0; i < 3; i++) if (i < k || ph === 'see' || ph === 'fin') if (i <= k) lock(i);
    if (step !== ph + k) { // changement d'étape
      step = ph + k; told = -1; cheer = ''; q('.mc-ask').hidden = ph !== 'ask'; q('.mc-ask').classList.remove('done');
      if (ph === 'run') stage.sfx('whoosh', .8);
      if (ph === 'ask') { stage.sfx('beep'); buzz(12); K.put('.mc-row b', String(val[k])); }
    }
    /* textes */
    for (const w of 'ab') { const s = w === I ? mine() : his ? sum(his.p.map(x => max(0, x))) : 0; if (ph !== 'see' || told > H.n) K.put('.mc-' + w, label(stage, w) + s, 'hop'); }
    for (const w in B) K.put('.mc-' + w, label(stage, w) + B[w].at(t), 'hop');
    K.put('.mc-mid', t < 0 ? '' : `${k + 1}/3 · ${QUI[H.q][2]}`);
    q('.mc-say').classList.toggle('big', ph === 'see');
    if (ph === 'intro') K.put('.mc-say', `D'abord, compte les ${QUI[H.q][1]} !`);
    if (ph === 'run') K.put('.mc-say', u < 1.9 ? `Compte les ${QUI[H.q][1]} ${QUI[H.q][2]}` : '', u < 1.9 ? 'mc-pop' : '');
    if (ph === 'ask') {
      K.put('.mc-say', his?.w[k] ? `${name(O)} a répondu !` : `Combien de ${QUI[H.q][1]} ?`, 'mc-pop');
      K.put('.mc-ok', when[k] ? '🔒 C\'est noté' : 'C\'est ça !'); q('.mc-time i').style.transform = `scaleX(${clamp(1 - (u - SHOW) / ASK, 0, 1)})`;
    }
    if (!R) return;
    /* pré et animaux */
    scene(H.sky);
    if (ph === 'intro') {
      const f = t < -5 ? 1 : back((t + 3.4) * 2);
      [[H.q, 0, 1.7, '✅'], ...['s', 'l', 'c', 'h'].filter(x => x !== H.q).map((x, i) => [x, i * 1.6 - 1.6, i === 1 ? 4.3 : 3.9, '❌'])].forEach(([b, x, z, e], i) => {
        const y = abs(sin(T * 4 + i)) * .16;
        drawBeast(R, stage, { k: b, who: O }, { p: [x, y, z], ry: sin(T * 1.3 + i) * .5, s: (i ? .92 : 1.45) * max(.01, f), t: T });
        R.sprite(R.emoji(e), { p: [x + (i ? .45 : .85), y + (i ? 1.6 : 2.2), z], s: .62 * f, bias: 5 });
      });
    }
    if (ph === 'run') {
      for (const b of H.all) {
        const d = (u - b.t0) * b.v; if (d < 0 || d > 2 * b.X) continue;
        const h = abs(sin(u * b.hop)); drawBeast(R, stage, b, { p: [b.dir * (d - b.X), h * .34, b.z], ry: b.dir * Math.PI / 2, look: -b.dir * .75, ph: u * b.hop * 2, sq: .9 + h * .16, t: T });
      }
      if (H.cloud) for (const [x, y, s] of [[0, 0, 2.6], [1.3, -.2, 2], [-1.3, -.2, 1.9], [.4, .6, 1.8]]) R.draw(R.ball, { p: [H.cloud.s * (8 - u * H.cloud.v) + x, 2.5 + y * .7, 1 + H.cloud.z + y], s: [s, s * .62, s], c: '#ffffff', a: .82 }); // un nuage gênant
    }
    if (ph === 'ask') { // les retardataires… personne ! une fleur qui danse et de la poussière
      for (let i = 0; i < 5; i++) R.sprite(R.emoji('🦋'), { p: [sin(T * .9 + i * 2) * 2.4, 1.3 + sin(T * 3 + i) * .4, -1 - i * 1.2 + cos(T + i)], s: .42, rot: sin(T * 9 + i) * .3 });
    }
    if (ph === 'see' || ph === 'fin') {
      const wide = [1.05, 1.22, 1.36][bots.length], size = [.9, .76, .64][bots.length], v = ph === 'fin' ? 99 : u - SHOW - ASK, n = min(H.n, floor((v - .15) / .085) + 1), cols = H.n > 9 ? 5 : H.n > 4 ? 4 : 3, rows = Math.ceil(H.n / cols);
      for (let i = 0; i < n; i++) {
        const row = floor(i / cols), inRow = min(cols, H.n - row * cols), f = back((v - .15 - i * .085) * 5), hop = v > .4 + H.n * .085 ? abs(sin(T * 7 + i * .7)) * .3 : 0;
        drawBeast(R, stage, { k: H.q, who: 'a' }, { p: [(i % cols - (inRow - 1) / 2) * 1.22, hop, 1.6 - (rows - 1 - row) * 1.75], ry: sin(T * 2 + i) * .25, s: max(.01, f) * .92, t: T });
      }
      H.all.filter(b => b.k !== H.q).forEach((b, i, l) => { const m = l.length > 6 ? Math.ceil(l.length / 2) : l.length, row = floor(i / m), w = min(m, l.length - row * m); drawBeast(R, stage, b, { p: [(i % m - (w - 1) / 2) * 1.35, 0, -5.4 - row * 1.5], ry: sin(T * 9 + i * 2) * .22, s: .95, t: T }); }); // les intrus, penauds, au fond
      if (n > told && n <= H.n && ph === 'see') { if (n > 0) stage.sfx('tick', .7); told = max(0, n); }
      K.put('.mc-say', n > 0 ? `${n} ${nomDe(H.q, n)}` : '…', n === H.n ? 'mc-pop' : '');
      const end = verdictAt(H.n);
      if (v > end && told === H.n) { // verdict
        told = 99; const good = val[k] === H.n; stage.sfx(good ? 'star' : pts[k] ? 'coin' : 'bad'); buzz(good ? [20, 40, 20] : 20);
        if (good) K.burst([I === 'a' ? -wide : wide, 2.4, 5.2], 26, { c: CONF, k: 'box', v: 2.4, up: 6, d: 1.2 });
      }
      cast.forEach((w, i) => {
        const me = w === I, x = -wide + i * 2 * wide / (cast.length - 1), y = -2.6 * (1 - back(v * 3)), a = me ? val[k] : (B[w] || his)?.v[k], p = me ? pts[k] : (B[w] || his)?.p[k], ok = a === H.n, open = v > end && p >= 0;
        const hop = open && ok ? abs(sin(T * 9)) * .35 : 0;
        drawPerso(R, { p: [x, y + hop, 5.3], w, face: stage.face(w), t: T, s: size, pose: open ? ok ? 'up' : p ? null : 'fall' : null, tilt: open && !p ? [0, sin(T * 14) * .1] : null, ry: -x * .2 });
        if (a != null) R.sprite(R.text(String(a), { color: !open ? '#ffffff' : ok ? '#7dffb0' : '#ffb27a' }), { p: [x, 2.45 * size + y + hop, 5.3], s: size, bias: 40 });
        if (open) R.sprite(R.text(`+${p}`, { color: '#ffe27a' }), { p: [x, .65 * size + y + hop, 5.9], s: .76 * size * back((v - end) * 4), bias: 50 });
      });
    }
    K.fx(dt); R.end();
  }
  return { frame, state: () => ({ v: val, w: when.map(x => (x ? 1 : 0)), p: pts }), recv(p) { his = p; }, dispose() { K.save('m' + seed, { val, when, pts, seen }); K.off(); }, score: mine, done: () => t >= 3 * LAP, label: pt };
}

/* ================================================================ 2. Duel de réflexes */
const FAUX = [['FEUILLE !', '🍁'], ['FEUTRE !', '🖍️'], ['JEU !', '🎲'], ['BLEU !', '🔵'], ['NŒUD !', '🎀'], ['PNEU !', '🚗'], ['CHEVEU !', '💇'], ['BŒUF !', '🐮'], ['ŒUFS !', '🥚'], ['QUEUE LEU LEU !', '🐥'], ['MONSIEUR !', '🎩'], ['CREUX !', '🕳️'], ['DEUX !', '✌️'], ['YEUX !', '👀'], ['FLEUR !', '🌸'], ['PEUR !', '👻'], ['FÊTE !', '🎉'], ['FENÊTRE !', '🪟'], ['FESSES !', '🍑'], ['FROMAGE !', '🧀']];
const WAIT = 1200, TAIL = 3; // délai pour réagir (ms) · secondes entre le signal et la manche suivante
const worth = ms => (ms > 0 ? clamp(round((WAIT - ms) / 10), 0, 100) : 0); // 200 ms ou moins = 100, 1,2 s = 0

/** Cinq manches : { at: début, sig: signal (s depuis le début de la manche), faux: [[quand, mot, emoji]…], roll }. 34 s au plus. */
function standoffs(seed) {
  const r = rng(seed + '|duel'), mixUp = l => { for (let i = l.length; i-- > 1;) { const j = floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  const words = mixUp([...FAUX]), LONG = 34.4; let out;
  do { // de 0 à 3 faux mots par manche, 4 à 8 en tout, jamais prévisible ; on retire si c'est trop long
    const n = [0, 0, 0, 0, 0], w = [...words]; for (let k = 4 + floor(r() * 5); k > 0;) { const i = floor(r() * 5); if (n[i] < 3) { n[i]++; k--; } }
    let at = 0; out = n.map(f => {
      const m = { at, faux: [], roll: r() < .6 }; let c = .8 + r() * .5;
      for (; f--;) { const d = c + r() * .7; m.faux.push([d, ...w.pop()]); c = d + .85; }
      m.sig = c + (m.faux.length ? r() * 1.1 : .4 + r() * 2.2); at += m.sig + TAIL; m.end = at; return m;
    });
  } while (out[4].end > LONG);
  return out;
}

/** Un robot au duel : { r: [ms ou -1], when: [secondes dans la manche], score, at }. Environ 420, 300 et 230 ms, et parfois un départ trop tôt. */
function botDuel(seed, level, w) {
  const r = rng(`${seed}|duel|${w}${level}`), plan = standoffs(seed), res = [], when = [];
  for (const m of plan) {
    const early = r() < [.13, .1, .08][level] * (m.faux.length ? 1.15 : .5), x = (r() + r() + r()) / 1.5 - 1, f = r();
    res.push(early ? -1 : round([420, 300, 230][level] + x * [130, 75, 50][level])); when.push(early ? (m.faux[0]?.[0] ?? 1) + .15 + f * .25 : m.sig + res.at(-1) / 1000);
  }
  return { r: res, when, score: sum(res.map(worth)), at: t => sum(res.map((x, i) => (t >= plan[i].at + when[i] ? worth(x) : 0))) };
}

function reflexes(stage, { seed, bots = [] }) {
  let lum = null;
  const K = kit(stage, `${BAR}<div class="mc-red" hidden></div><div class="mc-sig"></div><div class="mc-say"></div><div class="mc-res" hidden>${[stage.me, stage.other, ...bots.map(b => b.w)].map(w => `<div class="p-${w} mc-r${w}${'cd'.includes(w) ? ' bot' : ''}"><small></small><b></b><u></u></div>`).join('')}</div>`, bots), { R, q } = K, { name } = stage, B = Object.fromEntries(bots.map(b => [b.w, botDuel(seed, b.level, b.w)])), cast = [stage.me, stage.other, ...bots.map(b => b.w)];
  const plan = standoffs(seed), I = stage.me, O = stage.other, last = plan[4].end;
  const res = [0, 0, 0, 0, 0]; let his = [0, 0, 0, 0, 0]; // 0 = rien encore · ms de réaction · -1 trop tôt · -2 pas tiré
  let t = -9, T = 0, k = -1, u = 0, live = false, lit = 0, sign = '', done = null, zoom = 0;
  const P = { [I]: { x: -.68, z: 1.6, ry: 2.55 }, [O]: { x: .92, z: -2.1, ry: -.42 }, c: { x: -.72, z: -4.6, ry: .2 }, d: { x: .22, z: -6.4, ry: -.1 } };
  const got = w => (w === I ? res[k] : w === O ? his[k] : P[w].shot ? B[w].r[k] : 0);
  const ready = () => { for (const w of cast) Object.assign(P[w], { arm: 0, shot: 0, fire: 9, oops: 0, mood: '', hat: null, spin: 0 }); }; ready();
  const total = l => sum(l.map(worth));

  /** Quelqu'un vient de tirer (ou de se rater) : l'animation, tout de suite. */
  function shoot(w, ms) {
    const p = P[w]; if (p.shot) return; p.shot = 1; p.fire = 0;
    if (ms === -1) { p.oops = 1; stage.sfx('prout', 1); K.burst([p.x, .3, p.z], 12, { c: ['#e8d3a8', '#ffffff'], v: 1.8, up: 2.4 }); K.say([p.x, 2.3, p.z], 'OUPS !', '#ffb27a', .55, 1.4); }
    else if (ms > 0) { stage.sfx('boom', w === I ? .8 : w === O ? .5 : .2); const d = [sin(p.ry), cos(p.ry)]; K.burst([p.x + d[0] * .9, 1.02, p.z + d[1] * .9], 10, { c: ['#ffffff', '#ffe9b8'], v: 1.2, up: 1.4, g: -1, s: .24 }); }
  }
  function tap(e) {
    if (!live || k < 0 || res[k] || e.target.closest?.('button,.du-panel,.du-emos')) return;
    const m = plan[k], now = performance.now();
    if (!lit) { if (u < .7) return; res[k] = -1; buzz([30, 30, 60]); stage.shake(); }
    else { const at = abs(now - e.timeStamp) < 400 ? e.timeStamp : now; res[k] = max(1, round(at - lit)); if (res[k] > WAIT) res[k] = -2; else buzz(25); } // mesuré ici, depuis l'image où le signal est apparu ici
    if (m) shoot(I, res[k]); stage.push();
  }
  K.on('pointerdown', tap);
  function verdict() {
    const all = cast.map(got), top = min(...all.filter(x => x > 0)), first = cast.filter((_, i) => all[i] === top), best = first.length > 1 ? '=' : first[0] || ''; done = { best, at: u };
    for (const w of cast) { const p = P[w]; p.mood = first.includes(w) ? 'win' : 'lose'; if (p.mood === 'lose' || best === '=') p.hat = { p: null, v: [(random() - .5) * 2, 5.5, w === I ? 1.4 : -1.4], r: 0 }; }
    if (best) { const w = best === '=' ? I : best; stage.sfx(best === I || best === '=' ? 'star' : 'slip'); if (best === I) K.burst([P[I].x, 2.2, P[I].z], 20, { c: CONF, k: 'box', v: 2, up: 5, d: 1.1 }); for (const l of cast.filter(x => x !== w).map(x => P[x])) K.burst([l.x, 1.9, l.z], 7, { c: ['#ffd23f'], k: 'star', v: 2, up: 3, s: .3, glow: .6 }); }
    else stage.sfx('lose');
  }
  const says = () => { const b = done.best, a = res[k], c = his[k]; return b === '=' ? 'Pile en même temps !' : b ? !bots.length && (a === -1 || c === -1) ? `Trop tôt… ${name(b)} en profite !` : `${name(b)} dégaine en premier !` : a === -1 && c === -1 ? 'Deux excités de la gâchette…' : 'Personne n\'a tiré ?!'; };
  const text = ms => (ms > 0 ? `${ms} ms` : ms === -1 ? 'Trop tôt !' : ms === -2 ? 'Pas tiré' : '…');

  function scene() {
    zoom = ease(zoom, done ? 1 : lit && !done ? .5 : 0, .016, .25);
    R.cam = { pos: [sin(T * .25) * .18 - .1, 2.75 - zoom * .25, 8.1 - zoom * .9], look: [.1, 1.2, -2], fov: 50 };
    R.env = lum ||= teinte({ sky: [.72, .6, .62], ground: [.5, .34, .3], sun: [.8, .56, .34], dir: [-.75, .85, .35], fog: '#ffb877', near: 14, far: 105, bg: ['#f0587a', '#ffc879'], shadow: 8, at: [0, 0, -1] }, seed);
    R.begin();
    const B = R.box, r = rng('ville');
    R.draw(R.ball, { p: [.8, 5.5, -70], s: 17, c: '#fff0b0', glow: 1, shadow: false }); // le soleil couchant
    R.draw(B, { p: [0, -.5, -30], s: [120, 1, 90], c: '#e9b872', shadow: false });
    R.draw(weld(R, 'mesas', () => [[B, [-15, 3, -52], [16, 9, 6]], [B, [-11, 5, -54], [8, 12, 6]], [B, [15, 2.6, -50], [18, 7, 6]], [B, [18, 5, -52], [7, 11, 6]]]), { c: '#d9704a', shadow: false });
    R.draw(weld(R, 'cailloux', () => Array.from({ length: 46 }, () => [R.ball, [(r() - .5) * 7, .02, 4 - r() * 18], [.1 + r() * .16, .08, .1 + r() * .12]])), { c: '#c98f55', shadow: false });
    const H = [[-1, -3.4, 2.6, 3.1, '#c8573f'], [-1, -7.4, 3.4, 4, '#4f9fa8'], [-1, -11.6, 3, 3.3, '#e0a040'], [1, -4.6, 3, 3.6, '#e0a040'], [1, -8.6, 3.2, 3.2, '#b0567e'], [1, -12.6, 3, 4.2, '#5f9a5c']]; // côté, z, longueur, hauteur, couleur
    H.forEach(([d, z, l, h, c], i) => { R.draw(B, { p: [d * 4.15, h / 2, z], s: [2.6, h, l], c }); });
    R.draw(weld(R, 'corniches', () => H.flatMap(([d, z, l, h]) => [[B, [d * 4.1, h + .08, z], [2.9, .2, l + .25]], [B, [d * 2.6, 1.95, z], [1.1, .1, l], [0, 0, -d * .18]], [B, [d * 2.55, .1, z], [1.1, .2, l]]])), { c: '#7a4630' });
    R.draw(weld(R, 'poteaux', () => H.flatMap(([d, z, l]) => [-1, 1].map(s => [R.cyl, [d * 2.15, .95, z + s * (l / 2 - .15)], [.13, 1.9, .13]]))), { c: '#fff1d8' });
    R.draw(weld(R, 'fenetres', () => H.flatMap(([d, z, l, h]) => [-1, 1].map(s => [B, [d * 2.84, h - .75, z + s * l * .24], [.06, .7, .55]]))), { c: '#ffe9a0', glow: .55, shadow: false });
    R.draw(weld(R, 'portes', () => H.map(([d, z]) => [B, [d * 2.84, .85, z], [.08, 1.4, .8]])), { c: '#5a2f24' });
    R.sprite(R.text('SALOON', { color: '#fff1d8', stroke: '#5a2f24' }), { p: [-2.75, 3.5, -7.4], s: .8, flat: [0, Math.PI / 2, 0] });
    R.sprite(R.text('BISOUS', { color: '#fff1d8', stroke: '#5a2f24' }), { p: [2.75, 3.05, -4.6], s: .66, flat: [0, -Math.PI / 2, 0] });
    R.draw(weld(R, 'cactus', () => [[-1.9, -15.5, 1.2], [2.3, 1.2, .62]].flatMap(([x, z, s]) => [[R.cyl, [x, s, z], [.5 * s, 2 * s, .5 * s]], [R.ball, [x, 2 * s, z], .5 * s], ...[-1, 1].flatMap(d => [[R.cyl, [x + d * .42 * s, (1 + d * .15) * s, z], [.24 * s, .6 * s, .24 * s], [0, 0, 1.57]], [R.cyl, [x + d * .68 * s, (1.3 + d * .15) * s, z], [.26 * s, .7 * s, .26 * s]], [R.ball, [x + d * .68 * s, (1.65 + d * .15) * s, z], .26 * s]])])), { c: '#3f9a5a' });
    R.draw(weld(R, 'tonneau', () => [[R.cyl, [-1.95, .42, -1.2], [.62, .84, .62]], [R.ball, [-1.95, .42, -1.2], [.74, .7, .74]], [R.cyl, [1.98, .42, -5.6], [.62, .84, .62]], [R.ball, [1.98, .42, -5.6], [.74, .7, .74]]]), { c: '#9a5b34' });
  }
  function cowboy(w, dt) {
    const p = P[w], T2 = T + (w === 'a' ? 0 : 1.7), L = TEAM[w], win = p.mood === 'win', lose = p.mood === 'lose'; p.fire += dt;
    p.arm = ease(p.arm, p.oops ? .28 : p.shot ? (B[w] || (win && u - done.at > .7) ? 1.75 : 1) : lit ? .5 : .06 + sin(T2 * 9) * .03, dt, p.shot ? .025 : .1);
    const hop = win ? abs(sin(T * 8)) * .16 : p.oops ? abs(sin(T * 12)) * .22 : 0; p.spin = lose && !p.oops ? min(TAU * 2, (u - done.at) * 9) : 0;
    const kick = p.shot && !p.oops ? max(0, 1 - p.fire * 5) * -.22 : 0, tilt = [kick, lose ? sin(T * 13) * .13 : p.oops ? sin(T * 24) * .1 : sin(T2 * 1.6) * .03], pos = [p.x, hop, p.z], ry = p.ry + p.spin;
    drawPerso(R, { p: pos, ry, w, face: stage.face(w), t: T2, tilt, pose: lose || p.oops ? 'fall' : null, sq: 1 + sin(T2 * 3) * .012 });
    R.push({ p: pos, r: [tilt[0], ry, tilt[1]] });
    if (!skin[w]) { // poncho et foulard, seulement sur le bonhomme ordinaire
      R.draw(R.cone, { p: [0, .68, 0], s: [1.14, .6, 1], c: L.d }); // poncho
      R.draw(weld(R, 'franges', () => [[R.ring, [0, .48, 0], [1.04, .8, .92]], [R.ring, [0, .64, 0], [.82, .7, .72]]]), { c: '#ffd98a' });
      R.draw(R.ball, { p: [0, .9, .06], s: [.52, .17, .5], c: '#ffd23f' }); // foulard
    }
    R.push({ p: [-.4, .84, .06], r: [-p.arm * Math.PI / 2, 0, -.12] });
    R.draw(R.cyl, { p: [0, -.18, 0], s: [.15, .38, .15], c: L.c }); R.draw(R.ball, { p: [0, -.4, 0], s: .22, c: '#fff4e6' });
    R.draw(weld(R, 'pistolet', () => [[R.cyl, [0, -.68, .06], [.13, .46, .13]], [R.ball, [0, -.48, .04], [.2, .24, .22]], [R.box, [0, -.42, -.1], [.1, .15, .26]]]), { c: '#ffb020' });
    if (p.shot && p.fire > .1 && !p.oops) { R.draw(R.cyl, { p: [0, -1.02, .06], s: [.03, .3, .03], c: '#ffffff' }); }
    else R.draw(R.cyl, { p: [0, -.94, .06], s: [.12, .1, .12], c: '#c68a5a' }); // le bouchon
    R.pop(); R.pop();
    if (p.shot && !p.oops && p.fire > .1 && !B[w]) R.sprite(R.text('PAN !', { color: '#e0263c', stroke: '#fff' }), { p: [p.x + sin(ry) * 1.15 - cos(ry) * .4, 1.32 + hop, p.z + cos(ry) * 1.15 + sin(ry) * .4], s: .36 * back((p.fire - .1) * 6), rot: sin(T * 7) * .12, bias: 3 });
    if (p.shot && !p.oops && p.fire < .16 && !B[w]) { const e = P[w === 'a' ? 'b' : 'a'], f = p.fire / .16; R.draw(R.cyl, { p: [lerp(p.x, e.x, f), lerp(1.05, 1.7, f), lerp(p.z, e.z, f)], r: [1.4, p.ry, 0], s: [.16, .24, .16], c: '#c68a5a' }); }
    /* le chapeau, sur la tête ou en vol */
    let hp = [p.x - tilt[1] * 1.6, 1.62 + hop, p.z], hr = [-.1, p.ry, tilt[1] * 1.2 + (win ? sin(T * 8) * .12 : 0)];
    const h = p.hat; if (h) { h.p ||= hp; h.v[1] -= 11 * dt; for (let i = 0; i < 3; i++) h.p[i] += h.v[i] * dt; h.r += dt * 9; if (h.p[1] < .1) { h.p[1] = .1; h.v = [0, 0, 0]; h.r = round(h.r / Math.PI) * Math.PI; } hp = h.p; hr = [0, h.r, h.p[1] > .1 ? h.r : 0]; }
    R.push({ p: hp, r: hr });
    R.draw(weld(R, 'chapeau', () => [[R.cyl, [0, 0, 0], [1.12, .06, .92]], [R.ball, [0, .16, 0], [.62, .62, .56]], [R.ball, [.5, .05, 0], [.22, .14, .7]], [R.ball, [-.5, .05, 0], [.22, .14, .7]]]), { c: { a: '#6b4a8f', b: '#b8435f', c: '#2b7d74', d: '#a8691a' }[w] });
    R.draw(R.cyl, { p: [0, .1, 0], s: [.66, .1, .6], c: '#ffe2a0' });
    R.pop();
    if (lose || p.oops) for (let i = 0; i < 4; i++) { const a = T * 5 + i * TAU / 4; R.draw(R.star, { p: [p.x + cos(a) * .55, 1.95 + sin(a * 2) * .06, p.z + sin(a) * .55], r: [0, T * 6, 0], s: .2, c: '#ffd23f', glow: .6, shadow: false }); }
  }

  function frame(dt, now, running) {
    K.resume('d' + seed, now, running, s => Object.assign(res, s));
    T += dt; live = running; if (running || now < 0) t = now;
    let i = t < 0 ? -1 : plan.findIndex(m => t < m.end); if (t >= last) i = 4;
    for (let j = 0; j < i; j++) if (!res[j]) res[j] = -2; // manches passées pendant une absence
    if (i !== k) { k = i; lit = 0; sign = ''; done = null; ready(); q('.mc-res').hidden = true; q('.mc-red').hidden = true; K.put('.mc-sig', ''); if (k >= 0) stage.sfx('whoosh', .4); }
    const m = plan[max(0, k)]; u = t - m.at;
    if (k >= 0 && t < last) {
      const f = m.faux.find(([d]) => u >= d && u < d + .62), s = u >= m.sig ? 'FEU !' : f ? f[1] : '';
      if (s !== sign) {
        sign = s; const n = q('.mc-sig'); n.className = 'mc-sig' + (s === 'FEU !' ? ' feu' : ''); n.innerHTML = s ? `${s}${f && s !== 'FEU !' ? `<span>${f[2]}</span>` : ''}` : ''; void n.offsetWidth; if (s) n.classList.add('mc-pop');
        if (s === 'FEU !') { lit = performance.now(); if (u - m.sig > .5 && !res[k]) res[k] = -2; q('.mc-red').hidden = false; stage.sfx('go'); stage.sfx('hit', 1); } // vu trop tard (retour d'absence) : manche perdue
        else if (s) stage.sfx(['slip', 'jump', 'coin'][round(f[0] * 10) % 3], .8);
      }
      if (lit) { const n = performance.now() - lit; if (n > 260) q('.mc-red').hidden = true; if (n > WAIT && !res[k]) { res[k] = -2; stage.push(); } if (n > 700 || done) q('.mc-sig').innerHTML = ''; }
      if (his[k] && !P[O].shot) shoot(O, his[k]);
      for (const w in B) if (u >= B[w].when[k] && !P[w].shot) shoot(w, B[w].r[k]);
      if (!done && lit && ((res[k] && his[k] && cast.every(w => !B[w] || P[w].shot)) || u > m.sig + 1.75)) verdict();
    }
    /* textes */
    K.put('.mc-mid', k < 0 ? '' : `Manche ${k + 1}/5`);
    K.put('.mc-' + I, label(stage, I) + total(res), 'hop'); K.put('.mc-' + O, label(stage, O) + total(his), 'hop');
    for (const w in B) K.put('.mc-' + w, label(stage, w) + B[w].at(t), 'hop');
    const early = !done && k >= 0 && res[k] === -1;
    K.put('.mc-say', t < 0 ? 'Touche dès que tu lis « FEU ! »' : done && u - done.at > .15 ? says() : early && !sign ? 'Trop tôt !' : '', 'mc-pop');
    if (done && u - done.at > .15) {
      if (q('.mc-res').hidden) q('.mc-res').hidden = false;
      for (const w of cast) { const x = got(w), s = `.mc-r${w} `; K.put(s + 'small', B[w] ? stage.emo(w) : name(w)); K.put(s + 'b', text(x)); K.put(s + 'u', x ? `+${worth(x)}` : ''); q(s).classList.toggle('best', P[w].mood === 'win'); }
    }
    if (!R) return;
    scene();
    const roll = m.roll && k >= 0 ? u * 2.4 - 3.4 : (T * 1.6) % 16 - 5; // la boule de paille qui passe
    if (abs(roll) < 5) { const y = .34 + abs(sin(roll * 2.2)) * .5; for (let j = 0; j < 3; j++) R.draw(R.ring, { p: [roll, y, -4.2], r: [j * 1.05, j * .8, -roll * 2.4], s: [.75, 1.4, .75], c: '#b98545' }); }
    if (k >= 0 && !lit && !done) { const f = m.faux.find(([d]) => u >= d && u < d + 1.1); if (f) R.sprite(R.emoji(f[2]), { p: [lerp(-2.2, 2.2, (u - f[0]) / 1.1), .5 + abs(sin((u - f[0]) * 9)) * .6, -.4], s: .8, rot: sin(T * 9) * .3, bias: 2 }); }
    for (const w in B) cowboy(w, dt); cowboy(O, dt); cowboy(I, dt);
    K.fx(dt); R.end();
  }
  return { frame, state: () => ({ r: res }), recv(p) { his = p.r; }, dispose() { K.save('d' + seed, res); K.off(); }, score: () => total(res), done: () => t >= last, label: pt };
}

/* ================================================================ 3. Tape-taupes */
const HX = [-1.95, 0, 1.95], HZ = [-3.3, -1.1, 1.1, 3.3], holes = HZ.flatMap(z => HX.map(x => [x, z]));
const MOLE = { taupe: 1, casque: 3, coeur: 2, or: 5, amour: -3 };
const PLAY = 25;

/** Toutes les sorties : [{ h: trou, k: genre, t0, d: durée }]. */
function digs(seed) {
  const r = rng(seed + '|taupes'), busy = holes.map(() => 0), list = [], G = [['amour', .09 + r() * .09], ['coeur', .06 + r() * .12], ['casque', .1 + r() * .18], ['or', .03 + r() * .07]], beat = .88 + r() * .24, twin = .08 + r() * .2, ph = r() * TAU; let at = .4 + r() * .5, love = -9; // chaque jardin a ses habitués, son rythme et ses coups de feu
  while (at < 23.9) {
    const f = at / PLAY, x = r(); let k = 'taupe', c = 0; for (const [g, p] of G) if (x < (c += p)) { k = g; break; }
    if (k === 'amour') { if (at - love < 2.2) k = 'taupe'; else love = at; } // jamais deux à la fois
    const d = min(PLAY - .2 - at, lerp(1.65, .95, f) * ({ casque: 1.35, or: .72, amour: 1.2 }[k] || 1)), free = holes.map((_, i) => i).filter(i => busy[i] < at), h = free[floor(r() * free.length)];
    if (h != null) { list.push({ h, k, t0: at, d }); busy[h] = at + d + .4; }
    at += lerp(.7, .34, f) * beat * (1 + .28 * sin(at * .75 + ph)) * (.7 + r() * .6) * (r() < twin ? .15 : 1); // parfois deux d'un coup
  }
  return list;
}

/** Un robot aux taupes : { hits: [{ t, h: trou, n: points }], score, at }. Mêmes règles que nous : un coup à la fois, série de 5 = +2. */
function botTaupes(seed, level, w) {
  const r = rng(`${seed}|taupes|${w}${level}`), hits = []; let free = 0, row = 0, score = 0;
  for (const m of digs(seed)) {
    const luck = r(), when = r(), slip = r(), wait = lerp(...[[.62, 1], [.48, .8], [.34, .6]][level], when), t = max(m.t0 + wait, free);
    if (luck > (m.k === 'amour' ? [.3, .12, .05] : [.52, .7, .84])[level]) { if (m.k !== 'amour' && slip < [.35, .2, .3][level]) { row = 0; hits.push({ t, h: m.h, n: 0, s: score }); } continue; }
    const two = m.k === 'casque' ? [.5, .38, .28][level] : 0; if (t + two > m.t0 + m.d) continue; // trop lent
    if (two) hits.push({ t, h: m.h, n: 0, s: score });
    let n = MOLE[m.k]; if (n < 0) row = 0; else if (++row % 5 === 0) n += 2;
    score = max(0, score + n); hits.push({ t: t + two, h: m.h, n, s: score }); free = t + two + [.5, .36, .25][level];
  }
  return { hits, score, at: t => hits.reduce((s, x) => (x.t <= t ? x.s : s), 0) };
}

function taupes(stage, { seed, bots = [] }) {
  let lum = null;
  const K = kit(stage, `${BAR}<div class="mc-say"></div><div class="mc-leg"><span>Taupe +1</span><span>⛑️ 2 coups +3</span><span>❤️ +2</span><span class="no"></span></div>`, bots), { R, q } = K, { name } = stage, B = Object.fromEntries(bots.map(b => [b.w, { ...botTaupes(seed, b.level, b.w), next: 0 }])), cast = line(bots);
  const plan = digs(seed).map(m => ({ ...m, hits: 0, out: 0 })), I = stage.me, O = stage.other, face = { a: 0, b: 0, c: 0, d: 0 }; // out = moment où je l'ai eue
  q('.no').textContent = `Surtout pas ${name(O)} ! −3`;
  let t = -9, T = 0, live = false, pts = 0, row = 0, his = 0, blows = [], bump = holes.map(() => 0), said = '', sayT = 0;
  const wide = bots.length ? 2.5 : 1.75, home = w => [-wide + cast.indexOf(w) * 2 * wide / (cast.length - 1), 0, -6.1];
  const height = m => { const u = t - m.t0; if (u < 0 || u > m.d + .2) return 0; if (m.out) { const o = max(0, t - m.out); return clamp(1 - (o - .22) * 6, 0, 1) * (1 - .35 * max(0, 1 - o * 5)); } return u < m.d ? back(u / .17) : 1 - (u - m.d) / .2; };
  const shout = (s, d = .8) => { said = s; sayT = d; };

  function tap(e) {
    if (!R || !live || t >= PLAY || e.target.closest?.('button,.du-panel,.du-emos')) return;
    const b = stage.root.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = null, bd = 1e9, bm = null;
    holes.forEach(([hx, hz], i) => {
      const m = plan.find(m => m.h === i && !m.out && t >= m.t0 - .02 && t < m.t0 + m.d + .14), a = R.project([hx, m ? .65 : .1, hz]), w = R.project([hx + 1, m ? .65 : .1, hz]).x - a.x;
      const d = Math.hypot(x - a.x, (y - a.y) * .9) / w - (m ? .3 : 0); if (d < bd) { bd = d; best = i; bm = m; }
    });
    if (bd > 1.05) return; // à côté du terrain
    const [hx, hz] = holes[best], at = [hx, .9, hz]; let win = 0;
    bump[best] = 1; blows.push({ h: best, w: I, l: 0 });
    if (!bm) { row = 0; stage.sfx('wall', .8); K.burst([hx, .2, hz], 6, { c: ['#8a5a36', '#a87445'], v: 1.6, up: 3 }); }
    else {
      bm.hits++; buzz(12);
      if (bm.k === 'casque' && bm.hits < 2) { stage.sfx('wall', 1); stage.sfx('hit', .5); K.burst(at, 5, { c: ['#ffd23f'], k: 'star', s: .22, glow: .5 }); K.say([hx, 1.6, hz], 'TOC !', '#ffe27a', .6, .6); }
      else {
        bm.out = t; win = MOLE[bm.k];
        if (bm.k === 'amour') { row = 0; stage.sfx('bad', 1); stage.sfx('prout', .5); stage.shake(); buzz([40, 40, 80]); K.burst(at, 14, { c: ['#ff5c8a', '#ff9db8'], k: 'heart', s: .3 }); shout(`Pas ${name(O)} !!`, 1); face[I] = -1; }
        else {
          if (++row % 5 === 0) { win += 2; shout(`Série de ${row} ! +2`); stage.sfx('star'); }
          stage.sfx(bm.k === 'coeur' || bm.k === 'or' ? 'coin' : 'hit', 1); face[I] = .6;
          K.burst(at, bm.k === 'or' ? 16 : 9, bm.k === 'coeur' ? { c: ['#ff3f6e', '#ff9db8'], k: 'heart', s: .3 } : { c: bm.k === 'or' ? ['#ffd23f', '#fff3b0'] : ['#ffd23f', '#ffffff'], k: 'star', s: .26, glow: .5 });
        }
        const old = pts; pts = max(0, pts + win); win = pts - old || win;
        K.say([hx, 1.7, hz], win > 0 ? `+${win}` : `−${abs(win)}`, win > 0 ? '#ffe27a' : '#ff6a7a', .95, .9);
      }
    }
    stage.send('h', [best, win]);
  }
  K.on('pointerdown', tap);

  function mole(m) {
    const h = height(m); if (h <= .01) return; const [x, z] = holes[m.h], dead = m.out > 0, B = R.ball, u = t - m.t0, love = m.k === 'amour', sq = dead ? .62 + min(.38, (t - m.out) * 1.2) : 1 + sin(u * 11) * .03;
    if (m.k === 'coeur') { const s = 1.05 * h * (1 + sin(T * 9) * .07); R.draw(R.heart, { p: [x, .2 + h * .75, z], r: [-.45, sin(T * 3) * .5, 0], s, c: '#ff3f6e', glow: .3 }); return; }
    const c = { or: '#ffc727', amour: TEAM[O].c }[m.k] || '#8d5f45', c2 = { or: '#fff0a8', amour: TEAM[O].l }[m.k] || '#d9ab84';
    R.push({ p: [x, -1.45 + h * 1.4, z], r: [-.42, sin(u * 5) * .16, dead ? sin(T * 26) * .1 : 0], s: [1.16 / Math.sqrt(sq), 1.16 * sq, 1.16 / Math.sqrt(sq)] });
    R.draw(B, { p: [0, .55, 0], s: [1.02, 1.5, .92], c, glow: m.k === 'or' ? .25 : 0 }); R.draw(B, { p: [0, .38, .16], s: [.72, 1, .7], c: c2 });
    R.draw(weld(R, 'pattes', () => [[B, [.47, .62, .24], [.3, .22, .3]], [B, [-.47, .62, .24], [.3, .22, .3]]]), { c: love ? '#fff4e6' : '#ffb59c' });
    if (!love) {
      R.draw(weld(R, 'museau', () => [[B, [0, .92, .5], [.24, .19, .2]]]), { c: '#ff6f91' });
      R.draw(weld(R, 'joues', () => [[B, [.1, .79, .4], .25], [B, [-.1, .79, .4], .25]]), { c: c2 });
      R.draw(weld(R, 'dents', () => [[R.box, [.05, .67, .5], [.085, .14, .04]], [R.box, [-.05, .67, .5], [.085, .14, .04]]]), { c: '#ffffff' });
      if (dead) for (const d of [-1, 1]) for (const a of [.8, -.8]) R.draw(R.box, { p: [d * .2, 1.05, .44], r: [0, 0, a], s: [.22, .05, .04], c: '#241226' });
      else { R.draw(weld(R, 'yeux-t', () => [[B, [.19, 1.05, .34], [.23, .27, .2]], [B, [-.19, 1.05, .34], [.23, .27, .2]]]), { c: '#ffffff', glow: .3 }); R.draw(weld(R, 'pup-t', () => [[B, [.18, 1.06, .42], .12], [B, [-.18, 1.06, .42], .12]]), { p: [sin(u * 4) * .03, 0, 0], c: '#160c1c' }); }
      if (m.k === 'casque' && !m.hits) R.draw(weld(R, 'casque', () => [[B, [0, 1.17, 0], [1, .66, .94]], [R.cyl, [0, 1.13, .05], [1.16, .07, 1.12]], [R.box, [0, 1.47, 0], [.16, .1, .7]]]), { c: '#ffd21f' });
      if (m.k === 'casque' && m.hits) R.draw(weld(R, 'bosse', () => [[B, [.12, 1.38, .08], .3]]), { c: '#ff6b6b' });
    }
    R.pop();
    if (love) { R.sprite(stage.face(O), { p: [x, .1 + h * 1.35, z + .6], s: 1.35 * (dead ? .9 : 1), rot: sin(u * 6) * .12, a: clamp(h * 3 - 1, 0, 1), bias: 2 }); if (!dead) for (let i = 0; i < 3; i++) { const f = (T * .8 + i / 3) % 1; R.sprite(R.emoji('💗'), { p: [x + sin(i * 2.4 + T) * .6, 1.1 + f * .9, z], s: .36 * h, a: (1 - f) * h, bias: 3 }); } }
    if (dead) for (let i = 0; i < 3; i++) { const a = T * 7 + i * TAU / 3; R.draw(R.star, { p: [x + cos(a) * .6, h * 1.35, z + sin(a) * .5], r: [-.6, T * 5, 0], s: .26 * h, c: '#ffd23f', glow: .6, shadow: false }); }
  }
  function hammer(b, dt) {
    b.l += dt; const [x, z] = holes[b.h], me = b.w === I, f = min(1, b.l / .07), up = max(0, b.l - .16), a = clamp(1 - up * 5, 0, 1) * (me ? 1 : B[b.w] ? .42 : .6); if (a <= 0) return false;
    const d = me ? 1 : -1; R.push({ p: [x + d * 1.25, .75 + up * 2, z + .5], r: [0, 0, -d * lerp(1.15, -.1, f) - d * up * 3], s: me ? 1 : B[b.w] ? .68 : .85 });
    R.draw(R.cyl, { p: [-d * .55, 0, 0], r: [0, 0, 1.57], s: [.13, 1.3, .13], c: '#ffe2b0', a }); R.draw(R.cyl, { p: [-d * 1.2, 0, 0], s: [.66, .86, .66], c: TEAM[b.w].c, a }); R.draw(R.cyl, { p: [-d * 1.2, 0, 0], s: [.7, .2, .7], c: '#ffffff', a });
    R.pop(); return true;
  }
  function scene() {
    R.cam = { pos: [0, 12.6, 9.6], look: [0, 0, -1.05], fov: 50 };
    R.env = lum ||= teinte({ sky: [.66, .7, .8], ground: [.38, .34, .36], sun: [.66, .58, .42], dir: [-.55, 1, .35], fog: '#bfe8ff', near: 26, far: 60, bg: ['#5bb8ff', '#d9f1ff'], shadow: 9, at: [0, 0, -1.4] }, seed);
    R.begin(); const r = rng('jardin'), B = R.ball;
    R.draw(R.box, { p: [0, -.5, -10], s: [60, 1, 60], c: '#62c24d', shadow: false });
    R.draw(weld(R, 'tonte', () => [-4.4, 0, 4.4].map(z => [R.box, [0, .004, z], [60, .02, 2.2]])), { c: '#70d058', shadow: false });
    R.draw(weld(R, 'gazon', () => Array.from({ length: 80 }, () => { const z = 7 - floor(r() * 7) * 2.2 + (r() - .5) * .3 - .5; return [R.cone, [(r() - .5) * 11, .1, z], [.09, .24 + r() * .14, .09], [(r() - .5) * .5, 0, (r() - .5) * .5]]; })), { c: '#43a446', shadow: false });
    R.draw(weld(R, 'paquerettes', () => Array.from({ length: 30 }, () => [B, [(r() < .5 ? -1 : 1) * (2.7 + r() * 1.6), .1, 5.5 - r() * 11], [.2, .1, .2]])), { c: '#ffffff', shadow: false });
    holes.forEach(([x, z], i) => { const b = bump[i] = max(0, bump[i] - .06); R.draw(R.ring, { p: [x, .02, z], s: [1.92 + b * .14, 2.3 - b * .9, 1.72 + b * .14], c: '#8a5a36' }); });
    R.draw(weld(R, 'trous', () => holes.map(([x, z]) => [R.disc, [x, .035, z], [1.42, 1, 1.26]])), { c: '#2c1721', glow: .7, shadow: false });
    R.draw(weld(R, 'mottes', () => holes.flatMap(([x, z]) => Array.from({ length: 5 }, () => { const a = r() * TAU; return [B, [x + cos(a) * .98, .07, z + sin(a) * .88], .14 + r() * .16]; }))), { c: '#a87445' });
    R.draw(weld(R, 'cloture', () => [...Array.from({ length: 21 }, (_, i) => [R.box, [-7 + i * .7, .6, -7.6], [.44, 1.2, .12]]), ...Array.from({ length: 21 }, (_, i) => [R.box, [-7 + i * .7, 1.2, -7.6], [.31, .31, .12], [0, 0, Math.PI / 4]]), [R.box, [0, .5, -7.7], [15, .16, .1]]]), { c: '#fff7ea' });
    R.draw(weld(R, 'potager', () => Array.from({ length: 5 }, (_, i) => [B, [-3.4 + i * 1.7, .05, -9.4], [1.4, .5, 1.1]])), { c: '#9a6640' });
    R.draw(weld(R, 'salades', () => Array.from({ length: 5 }, (_, i) => [B, [-3.4 + i * 1.7, .45, -9.4], [.95, .7, .9]])), { c: '#4fbf4a' });
    if (!bots.length) for (const x of [-.55, .1, .7]) { const s = sin(T * 1.6 + x * 3) * .08; R.draw(R.cyl, { p: [x, .7, -6.9], r: [0, 0, s], s: [.09, 1.4, .09], c: '#3d9443' }); R.draw(R.coin, { p: [x - s * 1.4, 1.45, -6.75], r: [-.6, 0, T * .3], s: .8, c: '#ffcc2e' }); R.draw(B, { p: [x - s * 1.4, 1.5, -6.68], s: [.38, .38, .2], c: '#7a4a26' }); }
  }

  function frame(dt, now, running) {
    K.resume('t' + seed, now, running, s => { pts = s.pts; row = s.row; s.plan.forEach((m, i) => Object.assign(plan[i], { hits: m.hits, out: m.out })); });
    T += dt; live = running; if (running || now < 0) t = min(now, PLAY + 5);
    K.put('.mc-' + I, label(stage, I) + pts, 'hop'); K.put('.mc-' + O, label(stage, O) + his, 'hop');
    for (const w in B) {
      const b = B[w]; K.put('.mc-' + w, label(stage, w) + b.at(t), 'hop');
      for (let x; (x = b.hits[b.next]) && x.t <= t; b.next++) if (t - x.t < .3) { blows.push({ h: x.h, w, l: 0 }); if (x.n) { K.say([holes[x.h][0] - .5, 1.4, holes[x.h][1]], x.n > 0 ? `+${x.n}` : `−${-x.n}`, TEAM[w].l, .45, .6); face[w] = x.n > 0 ? .5 : -1; } }
    }
    const left = Math.ceil(PLAY - t); K.put('.mc-mid', t < 0 ? '' : `⏱ ${max(0, left)}`, left <= 5 ? 'hop' : '');
    q('.mc-leg').hidden = t > 1.6; sayT -= dt;
    K.put('.mc-say', sayT > 0 ? said : t >= PLAY ? 'Terminé !' : t < 0 ? 'Tape tout ce qui sort… ou presque !' : t > 17.5 && t < 18.6 ? 'Plus vite !!' : '', 'mc-pop');
    if (!R) return;
    scene();
    for (const m of plan) if (t >= m.t0 && t < m.t0 + m.d + .2) mole(m);
    if (t < 0) mole({ h: 4, k: 'taupe', t0: t - .4 - max(0, sin(T * 2)) * .2, d: 9, hits: 0, out: 0 }); // une curieuse pendant le décompte
    blows = blows.filter(b => hammer(b, dt));
    const top = max(pts, his, ...Object.values(B).map(b => b.score));
    for (const w of cast) {
      const f = face[w]; face[w] = f > 0 ? max(0, f - dt) : min(0, f + dt); const p = home(w), fin = t >= PLAY && (w === I ? pts : w === O ? his : B[w].score) === top;
      drawPerso(R, { p: [p[0], f > 0 || fin ? abs(sin(T * 11)) * .4 : 0, p[2]], w, face: stage.face(w), t: T, s: bots.length ? 1.05 : 1.25, pose: f > 0 || fin ? 'up' : f < 0 ? 'fall' : null, tilt: f < 0 ? [0, sin(T * 24) * .14] : null, ry: -p[0] * .17 });
    }
    K.fx(dt); R.end();
  }
  return {
    frame, state: () => ({ s: pts }), recv(p) { his = p.s; },
    event(type, d, age) { // un coup de l'autre : son marteau, et sa récolte en petit
      if (type !== 'h' || age > 1.5 || !R) return; const [h, n] = d, [x, z] = holes[h]; blows.push({ h, w: O, l: 0 }); bump[h] = 1; stage.sfx('tick', .3);
      if (n) { K.say([x + .5, 1.5, z], n > 0 ? `+${n}` : `−${-n}`, TEAM[O].l, .55, .7); face[O] = n > 0 ? .6 : -1; }
      if (n < 0) { K.say([home(I)[0], 2.6, home(I)[2]], 'Aïe !', '#ff6a7a', .9, 1.4); face[I] = -.9; }
    },
    dispose() { K.save('t' + seed, { pts, row, plan }); K.off(); }, score: () => pts, done: () => t >= PLAY, label: pt,
  };
}

export const MINIS = [
  { id: 'moutons', name: 'Compte les moutons', e: '🐑', rule: 'Compte ceux qu\'on te demande, pas les autres !', d: 40, create: moutons, bot: botMoutons },
  { id: 'duel', name: 'Duel de réflexes', e: '🤠', rule: 'Touche dès que tu lis « FEU ! »… et surtout pas avant.', d: 35, create: reflexes, bot: botDuel },
  { id: 'taupes', name: 'Tape-taupes', e: '🔨', rule: 'Tape les taupes et les cœurs, jamais ton amour !', d: 26, create: taupes, bot: botTaupes },
];
