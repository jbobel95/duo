// mini-corde.js — trois mini-jeux de la Duo Party : Tir à la corde, Pile au centre, Ballon chatouilleux (contrat : minis.js).
// Tout ce qui compte passe par state(), qui répète à chaque envoi l'effort ou la liste des résultats : une coupure ne fait rien perdre.
// Robots (`bots`) : leur partie est tirée d'avance de la graine par bot(), la même que celle comptée par la Duo Party.
// Le vainqueur affiché vient toujours de la comparaison des deux mêmes nombres entiers que score().
import { r2, clamp, lerp, ease, rng } from './duel.js';
import { drawPerso, TEAM, mix } from './gl3d.js';
import { teinte } from './mini-ciel.js';

const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a); // Math.random : décor et particules seulement
const gauss = r => Math.sqrt(-2 * Math.log(1 - r() * .9999)) * Math.cos(TAU * r()); // hasard « en cloche » à partir d'un rng
const LAB = { corde: n => `${n} kg tirés`, stop: n => `${n} points sur 500`, gonfle: n => `${n} points soufflés` };
const buzz = x => { try { if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(x); } catch { /* pas de vibreur */ } };
const CSS = `
.mc { position: absolute; inset: 0; pointer-events: none; color: #fff; }
.mc-top { position: absolute; left: 14px; right: 14px; top: calc(var(--sat) + 62px); display: flex; align-items: center; gap: 10px; }
.mc-top .du-pill { min-width: 76px; justify-content: center; }
.mc-top .du-pill small { font-size: 11px; opacity: .75; font-weight: 800; max-width: 64px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mc-time { flex: 1; height: 9px; border-radius: 9px; background: rgba(12, 8, 28, .45); overflow: hidden; }
.mc-time i { display: block; height: 100%; border-radius: 9px; background: linear-gradient(90deg, #ffe27a, #ff9d5c); transform-origin: 0 50%; }
.mc-time.end i { background: #ff4d6d; }
.mc-bot { position: absolute; left: 18px; right: 18px; bottom: calc(var(--sab) + 30px); display: grid; gap: 8px; justify-items: center; text-align: center; }
.mc-hint { font-size: 25px; font-weight: 900; letter-spacing: -.02em; line-height: 1.1; text-shadow: 0 3px 0 rgba(0, 0, 0, .3), 0 0 18px rgba(0, 0, 0, .45); animation: mc-hint .5s ease-in-out infinite alternate; }
.mc-hint:empty { display: none; }
@keyframes mc-hint { from { transform: scale(.95); } to { transform: scale(1.05); } }
.mc-g { width: 100%; display: flex; align-items: center; gap: 10px; padding: 9px 13px; border-radius: 20px; background: rgba(12, 8, 28, .6); font-weight: 850; font-size: 14px; }
.mc-g div { flex: 1; height: 14px; border-radius: 14px; background: rgba(255, 255, 255, .16); overflow: hidden; }
.mc-g i { display: block; height: 100%; border-radius: 14px; background: linear-gradient(90deg, #ff9d5c, #ffe27a 45%, #5ee08a); transform-origin: 0 50%; }
.mc-g b { min-width: 44px; font-size: 21px; font-weight: 900; font-variant-numeric: tabular-nums; }
.mc-glow { position: absolute; inset: 0; box-shadow: inset 0 0 70px 14px #ffd23f; opacity: 0; transition: opacity .2s; }
.mc-pop { position: absolute; left: 0; top: 0; font-size: 26px; font-weight: 900; white-space: nowrap; text-shadow: 0 3px 0 rgba(0, 0, 0, .3), 0 0 12px rgba(0, 0, 0, .4); }
.mc-tag { position: absolute; left: 0; top: 0; font-size: 34px; font-weight: 900; font-variant-numeric: tabular-nums; text-shadow: 0 3px 0 rgba(0, 0, 0, .28), 0 0 14px rgba(0, 0, 0, .35); }
.mc-bots { position: absolute; left: 14px; right: 14px; top: calc(var(--sat) + 106px); display: flex; justify-content: center; gap: 8px; }
.mc-bots span, .mc-chip { padding: 3px 10px; border-radius: 99px; font-size: 14px; font-weight: 850; white-space: nowrap; font-variant-numeric: tabular-nums; background: rgba(12, 8, 28, .6); }
.mc-chip { position: absolute; left: 0; top: 0; }
.mc-dots { position: absolute; left: 14px; right: 14px; top: calc(var(--sat) + 104px); display: flex; justify-content: space-between; }
.mc-dots span { display: flex; gap: 4px; }
.mc-dots u { min-width: 25px; height: 21px; padding: 0 4px; border-radius: 9px; display: grid; place-items: center; font-size: 12px; font-weight: 850; text-decoration: none; background: rgba(12, 8, 28, .45); }
.mc-dots u.g { background: #22a854; } .mc-dots u.m { background: #d9822b; } .mc-dots u.r { background: #d63a55; }`;

/* ================================================================ outils communs aux trois jeux */
function kit(stage, id, seed, end) {
  const me = stage.me, ot = stage.other, R = stage.R, box = document.createElement('div'), offs = [], parts = [], memo = `${stage.g}|${id}|${seed}`;
  box.className = 'mc';
  box.innerHTML = `<style>${CSS}</style><div class="mc-glow"></div><div class="mc-top"><span class="du-pill p-${me}"><small>Toi</small><span data-k="me">0</span></span><div class="mc-time"><i></i></div><span class="du-pill p-${ot}"><small></small><span data-k="ot">0</span></span></div><div class="mc-dots"><span data-k="dme"></span><span data-k="dot"></span></div><div class="mc-bot"><div class="mc-hint"></div></div>`;
  stage.layer.appendChild(box);
  const q = s => box.querySelector(s), time = q('.mc-time'), hintEl = q('.mc-hint');
  q(`.p-${ot} small`).textContent = stage.name(ot);
  const set = (el, s) => { s = String(s); if (el.textContent !== s) el.textContent = s; };
  const listen = (t, fn, target = stage.root) => { target.addEventListener(t, fn); offs.push(() => target.removeEventListener(t, fn)); };
  const isBtn = e => e.target.closest?.('button,.du-panel,.du-emos');
  let born = 0, loaded = false;
  return {
    me, ot, R, box, q, set, listen, isBtn, parts,
    hint: s => set(hintEl, s),
    /** Quitté puis revenu dans la même manche : reprend ce que j'avais déjà fait (reconnu à la graine et à l'heure de départ). */
    load(t) {
      if (loaded || t < -8) return null;
      born ||= performance.now(); if (performance.now() - born > 3000) loaded = true;
      try { const s = JSON.parse(sessionStorage.getItem('duo:mc')); if (s?.k === memo && Math.abs(s.s - (stage.now() - t * 1000)) < 4000) { loaded = true; return s.v; } } catch { /* rien de gardé */ }
      return null;
    },
    save(t, v) { loaded = true; try { sessionStorage.setItem('duo:mc', JSON.stringify({ k: memo, s: Math.round(stage.now() - t * 1000), v })); } catch { /* tant pis */ } },
    top(a, b, t) {
      set(q('[data-k=me]'), a); set(q('[data-k=ot]'), b);
      time.firstChild.style.transform = `scaleX(${clamp(1 - t / end, 0, 1).toFixed(3)})`; time.classList.toggle('end', end - t < 3);
    },
    /** Rangée de petites cases : une par manche. */
    dots(k, list) { const h = list.map(([s, c]) => `<u class="${c}">${s}</u>`).join(''), el = q(`[data-k=${k}]`); if (el._h !== h) { el._h = h; el.innerHTML = h; } },
    /** Étiquette d'un robot (visage + score), accrochée à un point de la scène. */
    chip(o, n, p) { if (!o.chip) { o.chip = document.createElement('div'); o.chip.className = 'mc-chip'; o.chip.style.boxShadow = `inset 0 0 0 2px ${TEAM[o.w].c}`; box.appendChild(o.chip); } set(o.chip, `${stage.emo(o.w)} ${n}`); const a = R.project(p); o.chip.style.transform = `translate(${a.x.toFixed(1)}px,${a.y.toFixed(1)}px) translate(-50%,-50%)`; },
    /** Annonce de fin : list = [[qui, score]…] ; renvoie le meilleur score. */
    verdict(list) {
      const best = Math.max(...list.map(x => x[1])), top = list.filter(x => x[1] === best).map(x => x[0]), mine = top.includes(me);
      stage.flash(top.length > 1 ? (mine ? 'Égalité !' : 'Égalité en tête !') : mine ? 'Gagné !' : `${stage.name(top[0])} gagne !`, 1300); stage.sfx(mine ? 'win' : 'lose'); return best;
    },
    /** Texte qui saute au-dessus d'un point de la scène. */
    pop(text, p, color = '#ffffff', size = 26) {
      if (!R) return;
      const at = R.project(p), s = document.createElement('span'); if (!at.ok) return;
      s.className = 'mc-pop'; s.textContent = text; s.style.color = color; s.style.fontSize = size + 'px'; box.appendChild(s);
      const x = clamp(at.x, 60, R.size.w - 60), f = (y, k) => `translate(${x}px,${at.y + y}px) translate(-50%,-50%) scale(${k})`;
      s.animate([{ transform: f(0, .3), opacity: 0 }, { transform: f(-24, 1.25), opacity: 1, offset: .2 }, { transform: f(-34, 1), opacity: 1, offset: .7 }, { transform: f(-66, .9), opacity: 0 }], { duration: 1000, easing: 'ease-out' }).onfinish = () => s.remove();
    },
    spawn(n, make) { for (let i = 0; i < n && parts.length < 130; i++) parts.push({ v: [0, 0, 0], g: 9, l: 1, s: .15, c: '#ffffff', f: 'ball', y: 0, a: rnd(0, TAU), ...make(i) }); },
    confetti(p, n = 26) { this.spawn(n, i => ({ p: [...p], v: [rnd(-2.4, 2.4), rnd(3, 7), rnd(-1.5, 1.5)], l: rnd(1, 1.8), s: rnd(.12, .22), f: ['box', 'star', 'heart'][i % 3], c: ['#ffd23f', '#ff5c8a', '#7c5cff', '#5ee08a', '#66ccff'][i % 5] })); },
    drawParts(dt) {
      for (let i = parts.length; i--;) {
        const o = parts[i]; o.l -= dt; if (o.l <= 0) { parts.splice(i, 1); continue; }
        o.v[1] -= o.g * dt; for (let k = 0; k < 3; k++) o.p[k] += o.v[k] * dt;
        if (o.p[1] < o.y && o.v[1] < 0) { o.p[1] = o.y; o.v[1] *= -.3; o.v[0] *= .5; o.v[2] *= .5; }
        o.a += dt * 7; const s = o.s * Math.min(1, o.l * 3);
        if (o.e) R.sprite(R.emoji(o.e), { p: o.p, s, rot: o.e === '💨' ? 0 : Math.sin(o.a) * .4 });
        else R.draw(R[o.f], { p: o.p, r: o.f === 'ball' ? 0 : [o.a, o.a * .7, 0], s: o.f === 'box' ? [s, s * .2, s] : s, c: o.c, glow: o.f === 'ball' ? 0 : .25, shadow: false });
      }
    },
    dispose() { for (const f of offs) f(); box.remove(); },
  };
}
const eyes = (R, x, y, z, s, big = 1) => { for (const k of [-1, 1]) { R.draw(R.ball, { p: [x * k, y, z], s: s * big, c: '#ffffff', shadow: false }); R.draw(R.ball, { p: [x * k * .92, y, z + s * .33 * big], s: s * .55, c: '#1b1030', shadow: false }); } };
/** Petites bêtes (et un flan) d'environ 1 de haut, pieds à y = 0, tournées vers +z. wow = yeux écarquillés. */
const CRIT = {
  canard(R, w) {
    R.draw(R.ball, { p: [0, .36, 0], s: [.92, .7, 1], c: '#ffd23f' }); R.draw(R.ball, { p: [0, .86, .12], s: .58, c: '#ffdc5e' });
    R.draw(R.ball, { p: [0, .8, .44], s: [.34, .13, .3], c: '#ff8a2b' }); for (const k of [-1, 1]) R.draw(R.ball, { p: [.42 * k, .42, -.05], r: [0, 0, .3 * k], s: [.2, .42, .6], c: '#f5bd1f' });
    eyes(R, .14, .95, .36, .15, w);
  },
  cochon(R, w) {
    R.draw(R.ball, { p: [0, .46, 0], s: [1, .9, .95], c: '#ff9fbf' }); R.draw(R.cyl, { p: [0, .46, .5], r: [Math.PI / 2, 0, 0], s: [.36, .16, .3], c: '#ff7ba6' });
    for (const k of [-1, 1]) { R.draw(R.ball, { p: [.08 * k, .46, .58], s: .08, c: '#a83a62', shadow: false }); R.draw(R.cone, { p: [.3 * k, .92, .08], r: [.3, 0, -.5 * k], s: [.26, .3, .14], c: '#ff7ba6' }); R.draw(R.ball, { p: [.26 * k, .06, .15], s: [.22, .16, .3], c: '#e8688f' }); }
    eyes(R, .22, .68, .38, .17, w);
  },
  flan(R, w) {
    for (let i = 0; i < 4; i++) R.draw(R.cyl, { p: [0, .12 + i * .2, 0], s: [1.04 - i * .12, .21, 1.04 - i * .12], c: '#ffe08a' });
    R.draw(R.cyl, { p: [0, .87, 0], s: [.74, .12, .74], c: '#a8511a' }); for (const [x, h] of [[-.3, .26], [.02, .36], [.32, .2]]) R.draw(R.ball, { p: [x, .84 - h / 2, .36 - Math.abs(x) * .4], s: [.15, h, .13], c: '#a8511a' });
    R.draw(R.ball, { p: [0, 1.02, 0], s: .24, c: '#ff3b5c' }); eyes(R, .17, .44, .46, .17, w); R.draw(R.ball, { p: [0, .26, .5], s: [.16, .07, .06], c: '#7a3412', shadow: false });
  },
  grenouille(R, w) {
    R.draw(R.ball, { p: [0, .38, 0], s: [1.04, .76, .9], c: '#58c95e' }); R.draw(R.ball, { p: [0, .3, .14], s: [.8, .52, .72], c: '#c9f2a5' });
    for (const k of [-1, 1]) { R.draw(R.ball, { p: [.27 * k, .76, .14], s: .36, c: '#58c95e' }); R.draw(R.ball, { p: [.42 * k, .07, .3], s: [.36, .14, .42], c: '#3da548' }); }
    eyes(R, .27, .8, .28, .22, w); R.draw(R.ball, { p: [0, .46, .47], s: [.46, .05, .06], c: '#2b6b34', shadow: false });
  },
  pingouin(R, w) {
    R.draw(R.ball, { p: [0, .54, 0], s: [.8, 1.06, .72], c: '#2f3a63' }); R.draw(R.ball, { p: [0, .46, .12], s: [.6, .8, .56], c: '#ffffff' });
    for (const k of [-1, 1]) { R.draw(R.ball, { p: [.42 * k, .5, 0], r: [0, 0, .35 * k], s: [.13, .54, .3], c: '#232c50' }); R.draw(R.ball, { p: [.18 * k, .05, .18], s: [.26, .12, .36], c: '#ff9d2b' }); }
    R.draw(R.cone, { p: [0, .72, .42], r: [Math.PI / 2, 0, 0], s: [.18, .24, .13], c: '#ff9d2b' }); eyes(R, .14, .84, .3, .15, w);
  },
};
function critter(R, kind, { p, s = 1, ry = 0, sq = 1, tilt = 0, wow = 1 }) { R.push({ p, r: [0, ry, tilt], s: [s / Math.sqrt(sq), s * sq, s / Math.sqrt(sq)] }); CRIT[kind](R, wow); R.pop(); }
const cloud = (R, x, y, z, s) => { for (const [a, b, c] of [[0, 0, 1], [-.6, -.1, .7], [.65, -.12, .75]]) R.draw(R.ball, { p: [x + a * s, y + b * s, z], s: [c * s * 1.2, c * s * .8, c * s], c: '#ffffff', glow: .75, shadow: false }); };
const PIECES = ['#ff5c8a', '#ffd23f', '#66ccff', '#5ee08a', '#b18bff'];
/** Guirlande de fanions entre deux points. */
function bunting(R, a, b, n, sag, T) {
  for (let i = 0; i < n; i++) { const k = (i + .5) / n, p = a.map((x, j) => lerp(x, b[j], k)); p[1] -= Math.sin(k * Math.PI) * sag; R.draw(R.cone, { p, r: [Math.PI + Math.sin(T * 2 + i) * .12, 0, 0], s: [.42, .5, .06], c: PIECES[i % 5], glow: .2, shadow: false }); }
}

/* ================================================================ 1. Tir à la corde
   On tape. Chaque coup vaut 5 à 10 selon la régularité, le double pendant « Ho hisse » (deux moments tirés de la graine).
   Avec des robots : chacun pour soi, toutes les cordes tiennent au même anneau, et on s'éloigne de la boue selon son effort. */
const PULL = 15, LEN = 2.2;
const hisseOf = seed => { const r = rng('corde' + seed); const a = 2.6 + r() * 4.6; return [a, a + 4.2 + r() * (8.2 - a)]; };
function cordeBot(seed, level, w) {
  const r = rng(`cordebot${seed}${w}${level}`), H = hisseOf(seed), k = .35, f = r() * TAU;
  const F = t => { t = clamp(t, 0, PULL); return t + H.reduce((s, h) => s + clamp(t - h, 0, LEN), 0) + k * (Math.sin(t * 1.7 + f) - Math.sin(f)); };
  const score = Math.round([620, 960, 1330][level] * (1 + clamp(gauss(r), -2, 2) * [.13, .09, .05][level]));
  return { score, at: t => Math.round(score * F(t) / F(PULL)) };
}
function corde(stage, { seed, bots = [] }) {
  let lum = null;
  const K = kit(stage, 'corde', seed, PULL), { R, me, ot } = K, hisse = hisseOf(seed), crowd = bots.length > 0;
  const g = document.createElement('div'); g.className = 'mc-g'; g.innerHTML = 'Rythme<div><i></i></div><b>×1</b>'; K.q('.mc-bot').appendChild(g);
  const bar = g.querySelector('i'), mult = g.querySelector('b'), glow = K.q('.mc-glow'), Z = 3.3;
  const who = (w, x, z, S, b) => ({ w, dir: [x, z], S, b, e: 0, n: 0, r: Z, kick: 0, mud: 0 });
  const M = who(me, 0, 1, 1.2), O = who(ot, 0, -1, 1.2), all = [M, O, ...bots.map((b, i) => who(b.w, i ? .64 : -.64, -.5, .92, cordeBot(seed, b.level, b.w)))];
  let row = null; if (crowd) { row = document.createElement('div'); row.className = 'mc-bots'; row.innerHTML = bots.map(b => `<span style="box-shadow:inset 0 0 0 2px ${TEAM[b.w].c}"></span>`).join(''); K.box.appendChild(row); }
  let E = 0, n = 0, combo = 0, gap0 = 0, lastTap = 0, clock = 0, on = false, T = 0, P = null, u = 0, fin = false, over = false, resAt = 0, his = false, saved = 0;
  const hot = t => hisse.some(h => t >= h && t < h + LEN), at = (o, r) => [o.dir[0] * r, o.dir[1] * r];
  K.listen('pointerdown', e => {
    if (K.isBtn(e) || !on || clock >= PULL) return;
    const now = e.timeStamp || performance.now(), gap = now - lastTap; if (gap < 60) return; // deux doigts posés ensemble : un seul coup
    const steady = gap < 520 && gap0 && Math.abs(gap - gap0) < gap0 * .22;
    combo = clamp(combo + (steady ? .08 : gap0 ? -.15 : 0), 0, 1); gap0 = gap > 520 ? 0 : gap0 ? lerp(gap0, gap, .4) : gap; lastTap = now;
    const w = Math.round(5 * (1 + combo)) * (hot(clock) ? 2 : 1); E += w; n++; M.kick = 1;
    stage.sfx(his ? 'hit' : 'tick', .35 + combo * .5); buzz(his ? 14 : 6);
    if (n % 8 === 0) K.pop('+' + w, [1.1, 2.1, M.r], combo > .8 ? '#8dffb0' : '#ffe27a', 20 + combo * 12);
  });
  const finish = t => { fin = true; on = false; K.save(t, E); stage.push(); stage.sfx('whoosh'); };
  function verdict() { // tout le monde plonge, sauf le meilleur score (égalité générale : tout le monde)
    O.e = P.e; for (const o of all) if (o.b) o.e = o.b.score;
    const best = Math.max(...all.map(o => o.e)), top = all.filter(o => o.e === best), flat = top.length === all.length; over = true; resAt = T;
    for (const o of all) o.lost = flat || o.e < best;
    const lost = all.filter(o => o.lost); for (const o of lost) o.end = lost.length > 2 ? 1.05 : lost.length > 1 ? .75 : 0;
    stage.flash(flat ? 'Égalité : tout le monde au bain !' : crowd ? (top.length > 1 ? 'Égalité en tête !' : top[0] === M ? 'Gagné !' : `${stage.name(top[0].w)} gagne !`) : M.lost ? 'Plouf ! Au bain !' : `${stage.name(ot)} au bain !`, 1900);
    stage.sfx('slip'); buzz(M.lost ? 120 : [20, 60, 20, 60, 60]);
  }
  function splash(p) {
    K.spawn(crowd ? 22 : 34, () => ({ p: [p[0] + rnd(-.6, .6), .2, p[1] + rnd(-.5, .5)], v: [rnd(-3, 3), rnd(3, 8), rnd(-3, 3)], l: rnd(.7, 1.4), s: rnd(.12, .34), c: Math.random() < .5 ? '#6b4226' : '#8a5a34', g: 13, y: .02 }));
    stage.sfx('land'); stage.sfx('boom', .4); stage.shake();
  }
  const LEAN = Math.PI / 44; // l'instant où les moulinets de drawPerso donnent deux bras tendus devant
  function puller(o, t) { // renvoie le point d'attache de la corde, ou null
    const { w, S, kick: k } = o, [x, z] = at(o, o.r), age = T - resAt, base = { w, face: stage.face(w), t: T, s: S };
    if (over && !o.lost) { const h = Math.abs(Math.sin(age * 6)) * .7; drawPerso(R, { ...base, p: [x, h, z], ry: .3, pose: 'up', sq: 1 + (h - .35) * .25 }); return null; }
    if (over && age > .35) {
      const d = o.mud;
      drawPerso(R, { ...base, p: [x, -.55 * d + Math.sin(T * 5) * .05, z], ry: .35, pose: 'fall', tilt: [0, Math.sin(T * 7) * .12] });
      for (let i = 0; i < 5 && d > .5; i++) R.draw(R.ball, { p: [x + Math.sin(i * 2.4) * .33 * S, (.5 + i * .16 + Math.sin(T * 2 + i) * .02) * S / 1.2, z + .28 + Math.cos(i * 3) * .1], s: [.3, .2, .2], c: '#6b4226' });
      return null;
    }
    const tl = -(.28 + k * .22 + (!over && t > 0 ? .08 : 0)), A = 1.975, y = .74 - .338 * Math.cos(A), f = .338 * Math.sin(A), c = Math.cos(tl), s = Math.sin(tl);
    const p = [x + (his ? .03 : .012) * Math.sin(T * 47 + x + z), 0, z], ry = Math.atan2(-o.dir[0], -o.dir[1]), F = (y * s + f * c) * S;
    drawPerso(R, { ...base, p, ry, t: LEAN * 3, pose: 'fall', tilt: [tl, 0], sq: 1 - k * .08 });
    const h = [p[0] - o.dir[0] * F, (y * c - f * s) * S, z - o.dir[1] * F];
    R.draw(R.cyl, { p: h, r: [0, ry, Math.PI / 2], s: [.11, 1.05 * S, .11], c: '#c98a4b' });
    const mood = over ? '' : o.r < 2.2 ? '😱' : t > 0 && k > .25 ? (his ? '🔥' : '💦') : '';
    if (mood) R.sprite(R.emoji(mood), { p: [x + .62 * S, 1.96 * S + Math.sin(T * 12) * .06, z], s: .46 * S, bias: 2 });
    return h;
  }
  function rope(a, b, N, slack, flag) { // segment par segment, avec un peu de mou
    const q = k => [lerp(a[0], b[0], k) + Math.sin(T * 40 + k * 9) * .012, Math.max(.06, lerp(a[1], b[1], k) - Math.sin(k * Math.PI) * slack), lerp(a[2], b[2], k)];
    for (let i = 0; i < N; i++) {
      const A = q(i / N), B = q((i + 1) / N), d = B.map((x, j) => x - A[j]), h = Math.hypot(d[0], d[2]);
      R.draw(R.cyl, { p: A.map((x, j) => (x + B[j]) / 2), r: [Math.atan2(h, d[1]), Math.atan2(d[0], d[2]), 0], s: [.13, Math.hypot(h, d[1]) * 1.05, .13], c: i % 2 ? '#e8c48a' : '#d1a565' });
      if (flag && i === N / 2) { R.draw(R.box, { p: [A[0], A[1] - .3, A[2]], r: [Math.sin(T * 6) * .2, 0, 0], s: [.34, .5, .04], c: '#ff3b5c', glow: .2 }); R.draw(R.ball, { p: A, s: .24, c: '#ff3b5c' }); }
    }
  }
  function decor() {
    R.draw(R.rbox(26, 1, 40, .4), { p: [0, -.5, -6], c: '#7ed36f' });
    for (let i = 0; i < 6; i++) R.draw(R.plane, { p: [0, .006, 9 - i * 3.6], s: [26, 1, 1.8], c: '#8bdc78', shadow: false });
    R.draw(R.disc, { p: [0, .012, 0], s: [4.5, 1, 3.5], c: '#a9804f', shadow: false }); R.draw(R.disc, { p: [0, .02, 0], s: [4, 1, 3], c: '#5a3720', shadow: false }); R.draw(R.disc, { p: [.2, .026, .1], s: [3.3, 1, 2.3], c: '#6f4629', shadow: false });
    for (let i = 0; i < 5; i++) { const k = (T * .5 + i * .37) % 1; R.draw(R.ball, { p: [Math.sin(i * 2.1) * 1.35, .02, Math.cos(i * 1.7) * .9], s: [.42 * k, .32 * k, .42 * k], c: '#83552f', shadow: false }); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; R.draw(R.ball, { p: [Math.cos(a) * 2.2, .04, Math.sin(a) * 1.72], s: [.42, .3, .36], c: i % 2 ? '#b9b3c4' : '#d3cfdc' }); }
    const joy = his || over ? 1 : .35, kinds = ['canard', 'cochon', 'grenouille', 'pingouin'];
    for (let i = 0; i < 6; i++) { const left = i % 2, h = Math.abs(Math.sin(T * (5 + joy * 4) + i * 1.3)) * .5 * joy, out = crowd ? 1.6 : 1; critter(R, kinds[i % 4], { p: [(left ? -2.9 - (i > 3) * .2 : 2.75) * out, h, -4.6 + i * 1.15 - left * .4], s: .85, ry: left ? 1 : -.9, sq: 1 + h * .2, wow: joy === 1 ? 1.3 : 1 }); }
    for (const [x, z, s] of [[-4.6, -8, 1.6], [4.2, -10, 1.9], [-1.6, -13, 1.7], [1.4, -11.5, 1.2], [-5.4, -3, 1.3], [6, -4.5, 1.4]]) { R.draw(R.cyl, { p: [x, .6 * s, z], s: [.35 * s, 1.2 * s, .35 * s], c: '#8a5a34' }); R.draw(R.ball, { p: [x, 1.9 * s, z], s: [1.8 * s, 1.9 * s, 1.8 * s], c: '#3fae5a' }); R.draw(R.ball, { p: [x + .3 * s, 2.5 * s, z + .2], s: 1.1 * s, c: '#58c46c' }); }
    for (let i = 0; i < 9; i++) R.draw(R.rbox(.16, 1, .1, .05), { p: [-6 + i * 1.5, .5, -6.6], c: '#fff3df' });
    for (const y of [.4, .75]) R.draw(R.box, { p: [0, y, -6.62], s: [13, .12, .06], c: '#fff3df' });
    bunting(R, [-4.4, 4.3, -6], [4.4, 4.6, -6], 11, .7, T);
    cloud(R, -4 + Math.sin(T * .1), 6.5, -20, 2.2); cloud(R, 4.5, 8.6, -22, 2.6);
  }
  function frame(dt, t, running) {
    T += dt; clock = t; const back = K.load(t); if (back) E = Math.max(E, back);
    if (running && t >= PULL && !fin) finish(t);
    on = running && t >= 0 && !fin;
    if (on && T - saved > .5 && E) { saved = T; K.save(t, E); }
    if (performance.now() - lastTap > 480) { combo = Math.max(0, combo - dt * .6); if (gap0 && performance.now() - lastTap > 700) gap0 = 0; }
    const h = on && hot(t); if (h && !his) { stage.flash('HO HISSE ! ×2', 1200); stage.sfx('go'); buzz(30); } his = h;
    M.e = E;
    if (!over) {
      if (P) { O.e = ease(O.e, P.e, dt, .07); if (P.n > O.n) { O.n = P.n; O.kick = 1; } }
      for (const o of all) if (o.b) { o.e = o.b.at(t); const c = Math.floor(Math.max(0, t) * (4 + o.b.score / 330)); if (c > o.n && t < PULL) { o.n = c; o.kick = 1; } }
      if (fin && P?.f) verdict();
    }
    const N = all.length, sum = all.reduce((s, o) => s + o.e, 0);
    for (const o of all) {
      o.kick = ease(o.kick, 0, dt, .13);
      if (!over) o.r = ease(o.r, Z + (crowd ? 1.3 : 1.75) * Math.tanh(2 * (o.e - sum / N) / (150 + .24 * sum / N)), dt, .22);
      else if (!o.lost) { if (crowd) o.r = ease(o.r, 2.9, dt, .35); } else { const m = clamp((T - resAt) / .55, 0, 1); if (!o.mud) o.r = lerp(o.r, o.end, m * m); if (m >= 1 && !o.mud) { o.mud = .01; o.r = o.end; splash(at(o, o.r)); } if (o.mud) o.mud = ease(o.mud, 1, dt, .12); }
    }
    u = ease(u, clamp(M.r - Z, -1.7, 1.7), dt, .2);
    if (over && T - resAt > .6 && T - resAt < 2.4 && K.parts.length < 60) for (const o of all) if (!o.lost) { const [x, z] = at(o, o.r); K.confetti([x + rnd(-1, 1), 3, z - .5], 2); }
    if (on && Math.random() < dt * 14) for (const o of all) if (o.kick > .3) { const [x, z] = at(o, o.r - .3); K.spawn(1, () => ({ p: [x + rnd(-.3, .3), .1, z], v: [rnd(-.8, .8) - o.dir[0] * .6, rnd(.6, 1.6), rnd(-.3, .3) - o.dir[1] * .6], l: .5, s: rnd(.15, .3), c: '#d9c08a', g: 2 })); }
    K.top(E, Math.round(O.e), t); glow.style.opacity = his ? .9 : 0;
    if (row) bots.forEach((b, i) => K.set(row.children[i], `${stage.emo(b.w)} ${all[i + 2].e}`));
    bar.style.transform = `scaleX(${combo.toFixed(2)})`; K.set(mult, '×' + (1 + combo).toFixed(1).replace('.', ',')); g.style.visibility = fin ? 'hidden' : '';
    K.hint(fin ? (over ? '' : 'Qui va plonger ?') : his ? 'TOUT COMPTE DOUBLE !' : t < 3 ? 'Tape vite, à un rythme régulier !' : combo < .3 ? 'Garde le même rythme !' : '');
    if (!R) return;
    const sway = Math.sin(T * .5) * .15;
    R.cam = crowd ? { pos: [.5 + sway, 8.2, 11.6 + u * .3], look: [0, .4, -.1 + u * .3], fov: his ? 47 : 49 } : { pos: [3.7 + sway, 6.1, 9.9 + u * .35], look: [-.35, .55, .25 + u * .4], fov: his ? 48 : 50 };
    Object.assign(R.env, lum ||= teinte({ sky: [.62, .68, .85], ground: [.36, .34, .34], sun: [.68, .62, .48], dir: [.6, 1, .35], fog: '#bfe8ff', near: 22, far: 60, bg: ['#4fb4ff', '#d8f3ff'], shadow: 8.5, at: [0, 0, 0] }, seed));
    R.begin(); decor();
    const ends = all.map(o => { const h = puller(o, t), [x, z] = at(o, clamp(o.r - 1, 0, 2)); return h || [x, .1, z]; });
    if (!over || T - resAt < .4) {
      const slack = o => .2 * (1 - o.kick * .5);
      if (!crowd) rope(ends[1], ends[0], 12, .22 * (1 - Math.max(M.kick, O.kick) * .5), true);
      else {
        const c = [0, 1].map(i => all.reduce((s, o) => s + o.dir[i] * (o.r - Z), 0) * .4), ring = [c[0], .8 + Math.sin(T * 9) * .02, c[1]];
        R.draw(R.ring, { p: ring, s: [.95, 1.3, .95], c: '#ffd23f', glow: .15 });
        all.forEach((o, i) => rope([ring[0] + o.dir[0] * .42, ring[1], ring[2] + o.dir[1] * .42], ends[i], 6, slack(o) * .6));
      }
    }
    K.drawParts(dt); R.end();
  }
  return {
    frame, state: () => ({ e: E, n, f: fin ? 1 : 0 }), recv(p) { P = p; }, event() {}, dispose: K.dispose,
    score: () => E, done: () => over && T - resAt > 2.8, label: LAB.corde,
  };
}

/* ================================================================ 2. Pile au centre
   Cinq essais aux mêmes instants pour les deux ; la position de l'objet est une fonction du temps, donc identique sur les deux téléphones. */
const SLOT = 4.6, GO = .6, LIM = 3.5, MISS = 9;
const PTS = x => { const e = Math.abs(x); return e >= 1.01 ? 0 : e <= .03 ? 100 : Math.round(100 * (1 - (e - .03) / .98) ** 1.7); };
const sum5 = r => r.reduce((s, x) => s + PTS(x), 0);
/** Les cinq trajectoires de la graine : position (-1 à 1) de l'objet i, s secondes après le début de l'essai. */
function tracks(rand) {
  const jerk = Math.floor(rand() * 5), TRY = [2.3, 1.95, 1.75, 1.45, 1.1].map(per => [rand(), per * (.9 + rand() * .22)]).sort((a, b) => a[0] - b[0]).map(([, per], i) => ({ w: TAU / (i === jerk ? Math.max(1.7, per) : per), side: rand() < .5 ? -1 : 1 })); // vitesses dans le désordre
  return (i, s) => { const o = TRY[i], a = Math.max(0, s - GO), f = Math.PI / 2 + o.w * (a + .06 * a * a); return o.side * (i === jerk ? .72 * Math.sin(f) - .28 * Math.sin(3 * f) : Math.sin(f)); }; // l'un d'eux avance par à-coups
}
/** Un robot vise un passage au centre et se trompe de quelques centièmes de seconde. */
function stopPlay(seed, level, w) {
  const pos = tracks(rng('stop' + seed)), r = rng(`stopbot${seed}${w}${level}`), plan = [];
  for (let i = 0; i < 5; i++) {
    const hits = []; for (let s = GO + .3; s < LIM - .3; s += .01) if (pos(i, s) * pos(i, s + .01) <= 0) hits.push(s + .005);
    const h = hits[Math.min(hits.length - 1, Math.floor(r() * 3))], late = r() < [.1, .02, 0][level], e = clamp(gauss(r), -2.2, 2.2) * [.1, .06, .034][level], s = clamp(h + e, GO + .15, LIM - .02);
    plan.push(late ? { s: LIM, x: MISS } : { s, x: Math.round(pos(i, s) * 1000) / 1000 });
  }
  return plan;
}
function stopBot(seed, level, w) { const p = stopPlay(seed, level, w); return { score: sum5(p.map(x => x.x)), at: t => sum5(p.filter((x, i) => t >= i * SLOT + x.s).map(x => x.x)) }; }
function stop(stage, { seed, bots = [] }) {
  let lum = null;
  const K = kit(stage, 'stop', seed, SLOT * 5), { R, me, ot } = K, pos = tracks(rng('stop' + seed)), rand = rng('objets' + seed), kinds = Object.keys(CRIT).map(k => [rand(), k]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const mine = { r: [], x: 0, x0: 0, at: 0 }, his = { r: [], x: 0, x0: 0, at: 0 }, crowd = bots.length > 0;
  const robots = bots.map((b, i) => ({ w: b.w, r: [], x: 0, x0: 0, at: 0, plan: stopPlay(seed, b.level, b.w), L: { x: bots.length > 1 ? (i ? 1.08 : -1.08) : 0, y: 5.95, z: -.5, s: .46 } })), all = [mine, his, ...robots];
  mine.w = me; his.w = ot; mine.L = { x: 0, y: 0, z: 1.6, s: 1 }; his.L = { x: 0, y: 3.35, z: -.6, s: .95 };
  let T = 0, cur = -1, tau = 0, step = .016, on = false, clock = 0, doneAt = 0, seen = 0, best = 0;
  const total = o => sum5(o.r), word = p => p === 100 ? 'PILE !!!' : p >= 90 ? 'Au poil !' : p >= 75 ? 'Joli !' : p >= 50 ? 'Bof…' : p > 0 ? 'Aïe !' : 'Raté !';
  const laneOf = o => o.L, A = 1.45;
  const color = p => (p >= 90 ? '#8dffb0' : p >= 50 ? '#ffe27a' : '#ff8f9f');
  function land(o, x, quiet) { // un objet s'arrête
    const p = PTS(x), L = laneOf(o), X = L.x + clamp(x, -1, 1) * A * L.s; o.at = T;
    if (quiet) return;
    K.pop(o.plan ? String(p) : `${word(p)} ${p}`, [L.x + (X - L.x) * .6, L.y + 2.3 * L.s, L.z], color(p), o === mine ? 34 : o.plan ? 18 : 24); if (o.plan) return;
    if (o === mine) { stage.sfx(p === 100 ? 'star' : p >= 75 ? 'coin' : p >= 50 ? 'hit' : 'bad'); buzz(p >= 90 ? [15, 40, 25] : 15); if (p === 100) stage.shake(); } else stage.sfx('wall', .4);
    if (p >= 90) K.confetti([X, L.y + 1, L.z + .3], p === 100 ? 34 : 14); else K.spawn(8, () => ({ p: [X, L.y + .15, L.z + .4], v: [rnd(-1.5, 1.5), rnd(.5, 2), rnd(0, 1)], l: .5, s: rnd(.12, .28), c: '#ffffff', g: 2, y: L.y }));
  }
  function put(x) { mine.r.push(x); K.save(clock, mine.r); land(mine, x); stage.push(); }
  K.listen('pointerdown', e => { if (K.isBtn(e) || !on || cur < 0 || cur > 4 || mine.r.length !== cur || tau < GO + .12 || tau >= LIM) return; put(Math.round(pos(cur, tau) * 1000) / 1000); });
  function lane(o, i, t) {
    const w = o.w, L = laneOf(o), stopped = o.r.length > i, a = T - o.at, X = v => v * A * L.s;
    R.push({ p: [L.x, L.y, L.z], s: L.s });
    // comptoir et cible : plus c'est vert, mieux c'est
    R.draw(R.rbox(4.3, .5, 1.5, .12), { p: [0, -.26, 0], c: TEAM[w].d }); R.draw(R.plane, { p: [0, .003, 0], s: [4.1, 1, 1.3], c: '#fff3df', shadow: false });
    for (const [k, c] of [[1, '#ff7b7b'], [.62, '#ffb45c'], [.34, '#ffe27a'], [.13, '#4fd67a']]) { R.draw(R.plane, { p: [0, .02 - k * .012, 0], s: [A * 2 * k, 1, 1.26], c, shadow: false }); R.draw(R.box, { p: [0, -.27, .76 - k * .01], s: [A * 2 * k, .3, .03], c, glow: .25, shadow: false }); }
    R.draw(R.box, { p: [0, -.24, .78], s: [.05, .5, .03], c: '#1b1030', shadow: false }); R.draw(R.plane, { p: [0, .024, 0], s: [.05, 1, 1.26], c: '#1b1030', shadow: false });
    // la personne derrière le comptoir réagit au dernier arrêt
    const lastP = o.r.length ? PTS(o.r[o.r.length - 1]) : -1, hot = stopped && a < 1.5, win = doneAt && total(o) === best;
    const good = win || (hot && lastP >= 75), sad = !win && hot && lastP < 50, h = good ? Math.abs(Math.sin(T * 8)) * .35 : 0;
    drawPerso(R, { p: [good || doneAt ? 0 : clamp(o.x * .5, -.6, .6), -.15 + h, -1.35], w, face: stage.face(w), t: T, pose: good ? 'up' : sad ? 'fall' : '', s: 1.12, tilt: [0, sad ? Math.sin(T * 9) * .15 : o.x * -.08] });
    if (sad) R.sprite(R.emoji('😵'), { p: [.85, 1.9, -1], s: .55 });
    // l'objet
    if (i >= 0 && i < 5 && t > 0 && !doneAt) {
      const drop = clamp(tau / .4, 0, 1), y = (1 - drop * drop) * 4 * (tau < .4 ? 1 : 0), late = stopped && o.r[i] >= MISS, dx = (o.x - o.x0) * .016 / Math.max(.004, step); o.x0 = o.x;
      o.lean = ease(o.lean || 0, stopped ? 0 : clamp(dx * 5, -.45, .45), step, .05);
      const boing = stopped ? 1 + Math.sin(a * 26) * .28 * Math.exp(-a * 5) : 1 + Math.sin(T * 14) * .04, x = X(clamp(o.x, -1, 1)) / L.s;
      if (!late || a < 1) critter(R, kinds[i], { p: [x, y + (late ? a * a * -4 : 0), late ? a * 2.4 : 0], s: .82, sq: tau < .7 && tau > .4 ? .8 + (tau - .4) * .67 : boing, tilt: -o.lean, wow: stopped ? (PTS(o.r[i]) >= 75 ? 1 : 1.5) : 1.15 });
      R.draw(R.cone, { p: [x, -.02, .86], r: [Math.PI, 0, 0], s: [.26, .28, .1], c: stopped ? '#ffffff' : '#1b1030', glow: .5, shadow: false });
      if (!stopped && Math.abs(dx) > .03) for (const k of [1, 2]) R.draw(R.ball, { p: [x - Math.sign(dx) * (.35 + k * .22), .12, .1], s: [.3 / k, .16 / k, .3 / k], c: '#ffffff', a: .5 / k });
    }
    R.pop();
  }
  function decor() {
    R.draw(R.box, { p: [0, -3, 0], s: [12, 5, 5.4], c: '#40246e' }); R.draw(R.box, { p: [0, 1, -3.4], s: [12, 18, .4], c: '#33206a' });
    for (let i = -4; i <= 4; i++) R.draw(R.box, { p: [i * .95, 3.4, -3.16], s: [.47, 14, .06], c: '#452c86', shadow: false });
    R.draw(R.rbox(4.6, .34, 2.6, .1), { p: [0, 2.72, -1.4], c: '#ffb23f' }); // l'étage
    for (const k of [-1, 1]) for (let i = 0; i < 4; i++) R.draw(R.cyl, { p: [2.12 * k, .28 + i * .68, -.35], s: [.2, .68, .2], c: i % 2 ? '#ffffff' : '#ff5c8a' });
    for (let i = 0; i < 9; i++) { const lit = (Math.floor(T * 5) + i) % 3 === 0; R.draw(R.ball, { p: [-2.1 + i * .525, 2.72, -.08], s: .17, c: lit ? '#fff6c9' : '#d98a1f', glow: lit ? 1 : .3, shadow: false }); }
    if (crowd) { R.draw(R.rbox(4.6, .24, 1.6, .1), { p: [0, 5.58, -.9], c: '#ffb23f' }); for (const k of [-1, 1]) for (let i = 0; i < 4; i++) R.draw(R.cyl, { p: [2.12 * k, 3.2 + i * .62, -1.2], s: [.18, .62, .18], c: i % 2 ? '#ffffff' : '#ff5c8a' }); return; }
    for (let i = 0; i < 9; i++) R.draw(R.rbox(.56, .9, .2, .1), { p: [-2.24 + i * .56, 6.75, .1], r: [.35, 0, 0], c: i % 2 ? '#ffffff' : '#ff5c8a' }); // le store
    for (let i = 0; i < 9; i++) { const lit = (Math.floor(T * 5) + i) % 3 === 1; R.draw(R.ball, { p: [-2.1 + i * .525, 7.35, .2], s: .19, c: lit ? '#fff6c9' : '#d98a1f', glow: lit ? 1 : .3, shadow: false }); }
  }
  function frame(dt, t, running) {
    T += dt; step = dt; clock = t; const back = K.load(t); if (back && back.length > mine.r.length) mine.r = back;
    const i = t < 0 ? -1 : Math.floor(t / SLOT); tau = t - i * SLOT; on = running && t >= 0;
    if (i !== cur) { cur = i; if (i >= 0 && i < 5 && on) stage.sfx('whoosh', .6); }
    if (on) while (mine.r.length < 5 && (mine.r.length < cur || (mine.r.length === cur && tau >= LIM))) { const now = mine.r.length === cur; mine.r.push(MISS); land(mine, MISS, !now); if (now) K.pop('Trop tard !', [0, 1.6, 2], '#ff8f9f', 32); K.save(t, mine.r); stage.push(); }
    while (seen < his.r.length) { land(his, his.r[seen], seen < cur); seen++; }
    if (cur >= 0 && cur < 5) for (const o of all) { const r = o.r[cur]; o.x = r === undefined ? pos(cur, tau) : r >= MISS ? o.x : o === mine ? r : ease(o.x, r, dt, .04); }
    for (const o of robots) while (o.r.length < 5 && t >= o.r.length * SLOT + o.plan[o.r.length].s) { const k = o.r.length; o.r.push(o.plan[k].x); land(o, o.plan[k].x, k < cur); }
    if (!doneAt && cur >= 5 && mine.r.length > 4 && his.r.length > 4) { doneAt = T; best = K.verdict(all.map(o => [o.w, total(o)])); for (const o of [mine, his]) if (total(o) === best) K.confetti([0, o.L.y + 1.5, o.L.z + .2], 34); }
    K.top(total(mine), total(his), t);
    for (const [k, o] of [['dme', mine], ['dot', his]]) K.dots(k, [0, 1, 2, 3, 4].map(j => { const r = o.r[j], p = r === undefined ? 0 : PTS(r); return [r === undefined ? '·' : p, r === undefined ? '' : p >= 75 ? 'g' : p >= 50 ? 'm' : 'r']; }));
    K.hint(cur > 4 ? '' : mine.r.length > cur ? '' : t < 0 ? 'Touche pour arrêter, pile au milieu !' : tau < GO ? ['Doucement…', 'Plus vite !', 'Encore plus vite !', 'Ça tremble !', 'À FOND !'][cur] : 'STOP ?');
    if (!R) return;
    R.cam = { pos: [Math.sin(T * .4) * .15, 4.7, 13], look: [0, 3, 0], fov: 46 };
    Object.assign(R.env, lum ||= teinte({ sky: [.66, .6, .9], ground: [.4, .3, .5], sun: [.62, .56, .5], dir: [.35, .9, .8], fog: '#2a1758', near: 30, far: 80, bg: ['#1c1042', '#4a2a8c'], shadow: 6.5, at: [0, 2.6, 0] }, seed));
    R.begin(); decor(); for (const o of [...robots, his, mine]) lane(o, cur, t); for (const o of robots) K.chip(o, total(o), [o.L.x, o.L.y - .34, o.L.z + .5]); K.drawParts(dt); R.end();
  }
  return {
    frame, state: () => ({ r: mine.r }), recv(p) { if (p.r.length > his.r.length) his.r = p.r; }, event() {}, dispose: K.dispose,
    score: () => total(mine), done: () => mine.r.length > 4 && clock > SLOT * 5 + 1.6, label: LAB.stop,
  };
}

/* ================================================================ 3. Ballon chatouilleux
   Le ballon grossit avec l'horloge commune : attendre de voir éclater celui de l'autre n'apprend rien.
   r = liste des manches : points encaissés, 0 = éclaté, -1 = jamais gonflé. */
const G0 = .6, GROW = 4.2, AFTER = 2, LATE = 1.5;
/** Les tailles cachées (0 à 1) des quatre ballons et l'heure de chaque manche. */
function balloons(seed) {
  const rand = rng('gonfle' + seed); let cap; do cap = [0, 1, 2, 3].map(() => .22 + rand() * .78); while (cap.reduce((a, b) => a + b) < 1.9 || cap.reduce((a, b) => a + b) > 3.2);
  const len = cap.map(c => G0 + c * GROW + AFTER); return { cap, len, t0: len.map((_, i) => len.slice(0, i).reduce((a, b) => a + b, 0)) };
}
/** Un robot choisit d'avance quand lâcher ; le difficile a du flair deux fois sur cinq. */
function gonflePlay(seed, level, w) {
  const { cap, t0 } = balloons(seed), r = rng(`gonflebot${seed}${w}${level}`);
  return cap.map((c, i) => {
    const a = r(), b = gauss(r), f = r(), g = r(), aim = level === 0 ? .1 + a * .85 : level === 2 && f < .4 ? c * (.7 + g * .22) : clamp(.48 + b * .13, .15, .9), v = aim >= c ? 0 : Math.round(aim * 100);
    return { v, s: t0[i] + G0 + Math.min(aim, c) * GROW };
  });
}
function gonfleBot(seed, level, w) { const p = gonflePlay(seed, level, w); return { score: p.reduce((s, x) => s + x.v, 0), at: t => p.reduce((s, x) => s + (t >= x.s ? x.v : 0), 0) }; }
function gonfle(stage, { seed, bots = [] }) {
  let lum = null;
  const { cap, len, t0 } = balloons(seed), END = t0[3] + len[3];
  const K = kit(stage, 'gonfle', seed, END), { R, me, ot } = K, mine = { w: me, r: [], s: 0, x: -1.12 }, his = { w: ot, r: [], s: 0, x: 1.12 };
  const robots = bots.map((b, i) => ({ w: b.w, r: [], s: 0, x: bots.length > 1 ? (i ? .95 : -.95) : 0, plan: gonflePlay(seed, b.level, b.w) })), all = [mine, his, ...robots], LOW = -1.3, Z2 = 3.3, SM = .5; // robots : plus petits, sur l'assiette de devant
  const tags = [mine, his].map(() => { const e = document.createElement('div'); e.className = 'mc-tag'; K.box.appendChild(e); return e; });
  let T = 0, clock = 0, cur = -1, tau = 0, finger = null, armed = false, on = false, P = null, seen = 0, giggle = 0, bang = -1, doneAt = 0, best = 0;
  const total = o => o.r.reduce((s, x) => s + Math.max(0, x), 0), size = () => clamp((tau - G0) / GROW, 0, 1), rad = s => .26 + .84 * s, HEAD = 2.12, open = () => on && cur >= 0 && cur < 4 && mine.r.length === cur;
  const mouth = o => (o.plan ? [o.x, LOW + (HEAD + rad(o.s) * 1.1) * SM, Z2] : [o.x, HEAD + rad(o.s) * 1.1, 0]);
  function burst(o) {
    const p = mouth(o), c = TEAM[o.w]; if (o.plan) { K.spawn(9, i => ({ p: [...p], v: [rnd(-2, 2), rnd(0, 3), rnd(-1, 1)], l: .6, s: .13, f: 'box', c: i % 2 ? c.c : c.l, y: LOW })); K.pop('Boum', p, '#ff8f9f', 17); stage.sfx('boom', .2); return; } K.spawn(26, i => ({ p: [...p], v: [rnd(-5, 5), rnd(-1, 6), rnd(-2, 4)], l: rnd(.6, 1.2), s: rnd(.15, .34), f: 'box', c: i % 2 ? c.c : c.l })); K.spawn(5, () => ({ p: [p[0] + rnd(-.4, .4), p[1] + rnd(-.4, .4), .5], v: [rnd(-1, 1), rnd(.3, 1.4), 0], g: 0, l: .7, s: rnd(.6, 1), e: '💨' }));
    K.pop('BOUM !', p, '#ff8f9f', o === mine ? 40 : 28); stage.sfx('boom', o === mine ? 1 : .55); if (o === mine) { stage.shake(); buzz([60, 30, 90]); }
  }
  function settle(o, k, v, quiet) { // manche k réglée pour o
    o.at = T; o.was = v > 0 ? v / 100 : cap[k]; if (quiet) return;
    if (v > 0 && o.plan) K.pop('+' + v, mouth(o), '#ffe27a', 19);
    else if (v > 0) { K.pop('+' + v, mouth(o), '#ffe27a', o === mine ? 40 : 28); K.spawn(6, () => ({ p: mouth(o), v: [rnd(-2, 2), rnd(2, 5), rnd(0, 2)], l: 1, s: .26, f: 'coin', c: '#ffd23f' })); stage.sfx('coin', o === mine ? 1 : .4); if (o === mine) buzz(18); }
    else if (!v) burst(o); else K.pop('Oublié… 😴', mouth(o), '#cfc8ff', 26);
  }
  function put(v, quiet) { const k = mine.r.length; mine.r.push(v); settle(mine, k, v, quiet); K.save(clock, mine.r); stage.push(); mine.s = 0; armed = false; }
  const release = () => { if (armed && open() && (mine.s >= .05 || tau > LATE)) put(Math.max(1, Math.round(mine.s * 100))); armed = false; };
  K.listen('pointerdown', e => { if (K.isBtn(e) || finger !== null) return; finger = e.pointerId; armed = true; });
  for (const n of ['pointerup', 'pointercancel']) K.listen(n, e => { if (e.pointerId !== finger) return; finger = null; release(); });
  K.listen('visibilitychange', () => { if (document.visibilityState !== 'visible') { finger = null; release(); } }, document); // appel reçu : on encaisse
  /** Visage du ballon, de plus en plus hilare. */
  const mug = m => R.texture('mc-mug' + m, 200, 200, c => {
    c.lineCap = 'round'; c.lineWidth = 11; c.strokeStyle = c.fillStyle = '#2a1238';
    const eye = (x, f) => { c.beginPath(); f(x); }; for (const x of [58, 142]) eye(x, x => {
      if (m === 0) { c.arc(x, 78, 13, 0, 7); c.fill(); } else if (m === 1) { c.arc(x, 84, 20, Math.PI, 0); c.stroke(); }
      else if (m === 2) { const k = x < 100 ? 1 : -1; c.moveTo(x - 17 * k, 62); c.lineTo(x + 15 * k, 78); c.lineTo(x - 17 * k, 94); c.stroke(); }
      else { c.fillStyle = '#ffffff'; c.arc(x, 76, 27, 0, 7); c.fill(); c.lineWidth = 6; c.stroke(); c.fillStyle = '#2a1238'; c.beginPath(); c.arc(x + (x < 100 ? 7 : -7), 78, 8, 0, 7); c.fill(); c.lineWidth = 11; }
    });
    c.fillStyle = 'rgba(255,255,255,.4)'; for (const x of [32, 168]) { c.beginPath(); c.ellipse(x, 112, 17, 11, 0, 0, 7); c.fill(); }
    c.beginPath(); c.fillStyle = '#7a1638'; if (m === 0) { c.arc(100, 108, 24, .3, Math.PI - .3); c.stroke(); } else { const h = [0, 34, 50, 40][m]; c.moveTo(64, 112); c.quadraticCurveTo(100, 104, 136, 112); c.quadraticCurveTo(132, 112 + h * 1.5, 100, 114 + h * 1.5); c.quadraticCurveTo(68, 112 + h * 1.5, 64, 112); c.fill(); c.stroke(); c.fillStyle = '#ff7ba6'; c.beginPath(); c.ellipse(100, 106 + h * 1.15, 17, h * .28, 0, 0, 7); c.fill(); }
  });
  function balloon(p, s, w, { shake = 0, a = 1, face = true, k = 1 } = {}) {
    const r = rad(s) * k, x = p[0] + Math.sin(T * 61) * shake, y = p[1] + Math.cos(T * 53) * shake, q = 1 + Math.sin(T * 17) * shake * 1.2, c = TEAM[w];
    R.draw(R.ball, { p: [x, y, p[2]], s: [r * 2 * q, r * 2.2 / q, r * 2 * q], c: mix(c.c, '#ffffff', s * .22), a, shadow: a === 1 }); if (a < 1) return;
    R.draw(R.cone, { p: [x, y - r * 1.12, p[2]], s: [.2 * k, .18 * k, .2 * k], c: c.d }); R.draw(R.ball, { p: [x - r * .42, y + r * .55, p[2] + r * .66], r: [0, 0, .7], s: [r * .38, r * .2, r * .1], c: '#ffffff', glow: 1, shadow: false });
    if (face) R.sprite(mug(s < .12 ? 0 : s < .4 ? 1 : s < .68 ? 2 : 3), { p: [x, y - r * .05, p[2] + r * 1.02], s: r * 1.35, rot: Math.sin(T * 13) * shake * 2, bias: 1 });
  }
  function feather(p, rot) { R.push({ p, r: [0, 0, rot], s: 1 }); R.draw(R.ball, { p: [0, .45, 0], s: [.34, .95, .08], c: '#ffffff', glow: .15 }); R.draw(R.ball, { p: [.05, .6, .02], s: [.2, .55, .08], c: '#66ccff' }); R.draw(R.cyl, { p: [0, .1, .03], s: [.04, 1.1, .04], c: '#c98a4b' }); R.pop(); }
  function side(o, tag) {
    const k = cur, v = o.r[k], live = k >= 0 && k < 4 && v === undefined && clock >= 0, a = T - (o.at || 0), hold = o === mine ? armed && live : live && !!P?.h, popped = v === 0, w = o.w;
    const win = doneAt && total(o) === best, hop = win ? Math.abs(Math.sin(T * 7)) * .4 : 0, boomed = popped && !doneAt && a < 2.4;
    drawPerso(R, { p: [o.x, hop, 0], w, face: stage.face(w), t: T, s: 1.12, pose: boomed ? (a < .5 ? 'fall' : 'slide') : win || (live && clock > 0) || v > 0 ? 'up' : '', sq: hold ? 1 + Math.sin(T * 20) * .03 : 1 });
    if (boomed) for (let i = 0; i < 3; i++) R.sprite(R.emoji('⭐'), { p: [o.x + Math.cos(T * 5 + i * 2.1) * .55, 1.6, .3 + Math.sin(T * 5 + i * 2.1) * .4], s: .32, bias: 2 });
    if (live || clock < 0) {
      const p = mouth(o); balloon(p, o.s, w, { shake: hold ? .012 + o.s * .05 : 0 });
      const sw = hold ? Math.sin(T * 24) * .35 : 0; feather([o.x + (o === mine ? -1 : 1) * (rad(o.s) * .8 + .12), HEAD - .35 + rad(o.s) * .3, .75], (o === mine ? -.5 : .5) + sw);
    }
    // les ballons encaissés s'envolent vers le haut et y restent
    o.r.forEach((x, i) => {
      const m = i === k ? clamp(a / .8, 0, 1) : 1, e = m * m * (3 - 2 * m), to = [o.x + (i % 2 ? .5 : -.5), (robots.length ? 5.6 : 6.75) - (i > 1) * 1.02 + Math.sin(T * 1.6 + i) * .06, -.6], s = Math.max(0, x) / 100;
      if (x <= 0) { if (m >= 1) R.sprite(R.emoji(x ? '😴' : '💥'), { p: to, s: .55 }); return; }
      balloon([lerp(o.x, to[0], e), lerp(HEAD + rad(s) * 1.1, to[1], e), lerp(0, to[2], e)], s, w, { k: lerp(1, .42 / rad(s) * (.75 + s * .35), e), face: m < 1 });
      if (m >= 1) R.sprite(R.text(String(x)), { p: [to[0], to[1], .1], s: .42, bias: 3 });
    });
    const show = live && o.s > .02 && !doneAt; tag.style.opacity = show ? 1 : 0;
    if (show) { const q = R.project([o.x, HEAD + rad(o.s) * 2.2 + .32, 0]); K.set(tag, Math.round(o.s * 100)); tag.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) translate(-50%,-50%) scale(${(.8 + o.s * .7).toFixed(2)})`; }
  }
  function small(o) { // un robot et son petit ballon
    const v = o.r[cur], live = cur < 4 && v === undefined, a = T - (o.at || 0), win = doneAt && total(o) === best, off = v > 0 && !doneAt ? clamp(a / .9, 0, 1) : 0;
    R.push({ p: [o.x, LOW, Z2], s: SM });
    drawPerso(R, { p: [0, win ? Math.abs(Math.sin(T * 7)) * .5 : 0, 0], w: o.w, t: T, s: 1.12, pose: v === 0 && a < 2 && !doneAt ? 'fall' : win || live || v > 0 ? 'up' : '' });
    R.sprite(stage.face(o.w), { p: [0, 1.46, .1], s: 1.03, bias: .4 });
    if (live) balloon([0, HEAD + rad(o.s) * 1.1, 0], o.s, o.w, { shake: clock > 0 && o.s ? .02 + o.s * .05 : 0 });
    else if (off && off < 1) balloon([0, HEAD + rad(v / 100) * 1.1 + off * off * 5, 0], v / 100, o.w, { k: 1 - off * .9 });
    R.pop(); K.chip(o, total(o), [o.x, LOW - .16, Z2 + .45]);
  }
  function decor() {
    if (robots.length) { R.draw(R.cyl, { p: [0, LOW - .12, Z2], s: [4.4, .24, 2], c: '#ffffff' }); R.draw(R.cyl, { p: [0, LOW - .3, Z2], s: [4, .2, 1.7], c: '#7cc4ff' }); }
    R.draw(R.cyl, { p: [0, -.5, 0], s: [7.6, 1, 5.4], c: '#ffd9ec' }); R.draw(R.cyl, { p: [0, -1.1, 0], s: [8, .5, 5.8], c: '#ff9ec7' }); R.draw(R.cyl, { p: [0, -2.6, 0], s: [7.8, 2.8, 5.6], c: '#fff3df' }); // un énorme gâteau
    for (let i = 0; i < 13; i++) { const f = i / 12 * Math.PI; R.draw(R.ball, { p: [Math.cos(f) * 3.8, -.12, Math.sin(f) * 2.7], s: [.62, .46, .5], c: '#ffffff' }); R.draw(R.ball, { p: [Math.cos(f) * 3.88, -1.35 - (i % 3) * .16, Math.sin(f) * 2.78], s: [.5, .7 + (i % 3) * .3, .3], c: '#ff9ec7' }); }
    for (const [x, z, s, c, d] of [[-2.3, -1.5, .8, '#66ccff', '#ffffff'], [2.35, -1.6, .95, '#ffd23f', '#ff5c8a'], [0, -1.9, .7, '#5ee08a', '#ffffff']]) { R.draw(R.rbox(1, 1, 1, .08), { p: [x, s / 2, z], s, r: .4, c }); R.draw(R.box, { p: [x, s / 2, z], s: [s * 1.02, s * 1.02, s * .2], r: .4, c: d }); R.draw(R.ball, { p: [x, s * 1.1, z], s: s * .35, c: d }); }
    for (const x of robots.length ? [-2.3, 2.3] : [-1.9, 0, 1.9]) { R.draw(R.cyl, { p: [x, -.0 + .45, 1.75], s: [.13, .9, .13], c: x ? '#ff5c8a' : '#7c5cff' }); R.draw(R.ball, { p: [x, 1.02 + Math.sin(T * 13 + x) * .02, 1.75], s: [.14, .26, .14], c: '#ffb23f', glow: 1, shadow: false }); }
    cloud(R, -3 + Math.sin(T * .15) * .5, 4.2, -9, 2); cloud(R, 3.4, 6.2, -11, 2.4); cloud(R, -2.6, 9, -12, 2.2); cloud(R, 2.8, .6, -9, 2);
    if (!robots.length) bunting(R, [-3.2, 5.15, -1.6], [3.2, 5.15, -1.6], 9, .55, T);
  }
  function frame(dt, t, running) {
    T += dt; clock = t; const back = K.load(t); if (back && back.length > mine.r.length) mine.r = back;
    on = running && t >= 0;
    let k = -1; if (t >= 0) { k = 0; while (k < 4 && t >= t0[k] + len[k]) k++; } tau = k >= 0 && k < 4 ? t - t0[k] : 0;
    if (k !== cur) { cur = k; for (const o of all) o.s = 0; if (k >= 0 && k < 4) { stage.sfx('beep'); if (k) stage.flash(k === 3 ? 'Dernier ballon !' : `Ballon ${k + 1}`, 700); } }
    if (on) while (mine.r.length < Math.min(cur, 4)) put(-1, true); // manches passées pendant une absence
    if (cur >= 0 && cur < 4) {
      const C = size(), step = dt * 2.5, live = open();
      if (live && armed) { mine.s = Math.min(C, mine.s + step); if (mine.s >= cap[cur] || (mine.s > 0 && C >= cap[cur])) { mine.s = cap[cur]; put(0); } else if (T - giggle > .34 - mine.s * .2) { giggle = T; stage.sfx('jump', .25 + mine.s * .5); buzz(5 + Math.round(mine.s * 12)); } }
      else if (live && (tau > LATE || C >= cap[cur])) put(-1);
      if (his.r[cur] === undefined) his.s = P?.h ? Math.min(C, cap[cur], his.s + step) : his.s; // au bord d'éclater : on attend sa vraie réponse
      if (C >= cap[cur] && bang !== cur) { bang = cur; if (on && mine.r[cur] !== 0) { stage.sfx('hit', .7); K.pop(`Il éclatait à ${Math.round(cap[cur] * 100)}`, [0, 3.4, 1], '#ffffff', 25); } }
    }
    while (seen < his.r.length) { if (his.r[seen] > 0) his.s = his.r[seen] / 100; settle(his, seen, his.r[seen], seen < cur); his.s = 0; seen++; }
    for (const o of robots) { const k = o.r.length; if (k < 4 && k <= cur) { o.s = k === cur ? Math.min(size(), cap[k]) : 0; if (t >= o.plan[k].s) { o.r.push(o.plan[k].v); if (o.plan[k].v) o.s = o.plan[k].v / 100; settle(o, k, o.plan[k].v, k < cur); } } }
    if (!doneAt && cur > 3 && mine.r.length > 3 && his.r.length > 3) { doneAt = T; best = K.verdict(all.map(o => [o.w, total(o)])); for (const o of [mine, his]) if (total(o) === best) K.confetti([o.x, 2.5, .5], 34); }
    K.top(total(mine), total(his), t);
    const live = cur >= 0 && cur < 4 && mine.r.length === cur;
    K.hint(cur > 3 ? '' : t < 0 ? 'Garde le doigt appuyé pour gonfler' : live ? (!armed ? 'APPUIE !' : tau < G0 ? 'Prêt à chatouiller…' : mine.s < .2 ? 'Lâche avant que ça éclate !' : mine.s < .55 ? 'Hi hi hi !' : 'HA HA HA HA !!!') : size() < cap[cur] ? 'Et jusqu\'où il serait allé ?' : '');
    if (!R) return;
    const tense = cur < 4 ? Math.max(mine.s, his.s) : 0;
    R.cam = robots.length ? { pos: [Math.sin(T * .4) * .2, 3.7, 13.6 - tense * .7], look: [0, 1.9, 0], fov: 49 } : { pos: [Math.sin(T * .4) * .2, 4.1, 12.6 - tense * .7], look: [0, 3.05, 0], fov: 49 };
    Object.assign(R.env, lum ||= teinte({ sky: [.78, .7, .88], ground: [.5, .38, .46], sun: [.56, .5, .42], dir: [.4, 1, .75], fog: '#ffd9ec', near: 24, far: 60, bg: ['#7cc4ff', '#ffd3e6'], shadow: 7, at: [0, 2, 0] }, seed));
    R.begin(); decor(); side(his, tags[1]); side(mine, tags[0]); for (const o of robots) small(o);
    // tout le monde a encaissé : un ballon fantôme montre la suite
    if (cur >= 0 && cur < 4 && all.every(o => o.r[cur] !== undefined) && size() < cap[cur]) { const s = size(); R.sprite(R.text('?'), { p: [0, HEAD + rad(s) * 1.1, 1.2], s: .8 + s, bias: 5 }); R.draw(R.ball, { p: [0, HEAD + rad(s) * 1.1, .6], s: [rad(s) * 2, rad(s) * 2.2, rad(s) * 2], c: '#ffffff', a: .35 }); }
    K.drawParts(dt); R.end();
  }
  return {
    frame, state: () => ({ r: mine.r, h: armed && open() ? 1 : 0 }), recv(p) { P = p; if (p.r.length > his.r.length) his.r = p.r; }, event() {}, dispose: K.dispose,
    score: () => total(mine), done: () => mine.r.length > 3 && clock > END + 1.4, label: LAB.gonfle,
  };
}

export const MINIS = [
  { id: 'corde', name: 'Tir à la corde', e: '🪢', rule: 'Tape vite et bien en rythme pour tirer la corde', d: 19, create: corde, bot: cordeBot, label: LAB.corde },
  { id: 'stop', name: 'Pile au centre', e: '🎯', rule: 'Touche l’écran quand l’objet passe pile au milieu', d: 25, create: stop, bot: stopBot, label: LAB.stop },
  { id: 'gonfle', name: 'Ballon chatouilleux', e: '🎈', rule: 'Appuie pour gonfler, lâche avant que ça éclate', d: 26, create: gonfle, bot: gonfleBot, label: LAB.gonfle },
];
