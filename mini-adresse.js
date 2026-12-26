// mini-adresse.js — quatre mini-jeux d'adresse de la Duo Party (contrat : minis.js, duel.js) :
//   crepes  « La tour de crêpes »        : on lâche chaque crêpe pile au-dessus de la pile ; ce qui dépasse tombe
//   panier  « Chaussettes au panier »    : on glisse le doigt pour lancer des chaussettes dans un panier qui se sauve
//   tartes  « Tartes à la crème »        : stand de fête foraine, on vise là où la cible SERA (temps de vol)
//   peche   « La pêche miraculeuse »     : l'hameçon se balance, on touche pour le plonger dans cette direction
// Tout est fonction de l'heure commune t : un lancer est jugé d'un coup, au moment où il part (le panier, les cibles et les poissons ne dépendent que
//   de la graine et de t), puis simplement montré. Une coupure ou une image en retard ne change donc jamais un résultat.
// state() répète le score et les derniers gestes : rien à rattraper après une coupure. Robots : parties jouées d'avance par bot(), avec les mêmes règles.
import { rng, clamp, lerp, ease } from './duel.js';
import { drawPerso, mix, TEAM } from './gl3d.js';

const TAU = Math.PI * 2, FIN = 3, rnd = (a, b) => a + Math.random() * (b - a); // Math.random : particules seulement
const dist = (x, z) => Math.sqrt(x * x + z * z), lisse = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const back = k => { k = clamp(k, 0, 1) - 1; return 1 + k * k * (2.7 * k + 1.7); };
const gauss = r => Math.sqrt(-2 * Math.log(1 - r() * .9999)) * Math.cos(TAU * r()); // hasard « en cloche »
const e2 = x => Math.round(x * 100), pts = n => `${n} point${Math.abs(n) > 1 ? 's' : ''}`;
const buzz = x => { try { if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(x); } catch { /* pas de vibreur */ } };
/** Garde les derniers résultats d'une fonction pure (la Duo Party redemande souvent le score d'un robot). */
const memo = f => { const M = new Map(); return (...a) => { const k = a.join('|'); if (!M.has(k)) { if (M.size > 60) M.clear(); M.set(k, f(...a)); } return M.get(k); }; };
/** Score d'un robot à partir de ses gains datés [[t, points]…] ; comme pour une personne, il ne descend jamais sous zéro. */
const plus = (sc, n) => Math.max(0, sc + n);
const robot = (gains, more) => { gains.sort((a, b) => a[0] - b[0]); const at = t => { let s = 0; for (const g of gains) { if (g[0] > t) break; s = plus(s, g[1]); } return s; }; return { score: at(1e9), at, ...more }; };

const CSS = `
.ma { position: absolute; inset: 0; pointer-events: none; color: #fff; }
.ma-p { display: grid; min-width: 74px; padding: 4px 10px 5px; border-radius: 15px; text-align: center; background: rgba(12, 8, 28, .58); box-shadow: inset 0 0 0 2px var(--c); line-height: 1.05; }
.ma-p small { font-size: 11px; font-weight: 800; opacity: .8; max-width: 76px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ma-p b { font-size: 20px; font-weight: 900; font-variant-numeric: tabular-nums; }
.ma-t { min-width: 40px; padding: 8px 4px; border-radius: 15px; text-align: center; font-size: 20px; font-weight: 900; font-variant-numeric: tabular-nums; background: rgba(12, 8, 28, .58); }
.ma-t.hot { background: #e8384f; }
.ma-bots { position: absolute; left: 0; right: 0; top: calc(var(--sat, 0px) + 60px); display: flex; justify-content: center; gap: 8px; }
.ma-bots .ma-p { display: flex; align-items: center; gap: 6px; min-width: 0; padding: 4px 11px; } .ma-bots .ma-p b { font-size: 15px; } .ma-bots .ma-p small { font-size: 15px; opacity: 1; }
.ma-hint { position: absolute; left: 16px; right: 16px; bottom: calc(var(--sab, 0px) + 34px); text-align: center; font-size: 24px; font-weight: 900; letter-spacing: -.02em; line-height: 1.2; white-space: pre-line; text-wrap: balance; text-shadow: 0 3px 0 rgba(0, 0, 0, .32), 0 0 18px rgba(0, 0, 0, .55); animation: ma-h .55s ease-in-out infinite alternate; }
.ma-hint.haut { bottom: auto; top: calc(var(--sat, 0px) + 96px); }
@keyframes ma-h { from { transform: scale(.96); } to { transform: scale(1.04); } }
.ma-pop { position: absolute; left: 0; top: 0; font-weight: 900; white-space: nowrap; letter-spacing: -.02em; text-shadow: 0 3px 0 rgba(0, 0, 0, .34), 0 0 12px rgba(0, 0, 0, .45); }`;
const CONF = ['#ffd23f', '#ff5c8a', '#7c5cff', '#5ee08a', '#66ccff'];

/* ================================================================ outils communs aux quatre jeux */
function kit(stage, id, seed, play, bots, haut) {
  const { R, me, other: ot } = stage, box = document.createElement('div'), offs = [], P = [], W = [], Q = [], clef = `${stage.g}|${id}|${seed}`;
  box.className = 'ma'; box.innerHTML = `<style>${CSS}</style><div class="ma-bots"></div><div class="ma-hint${haut ? ' haut' : ''}"></div>`; stage.layer.appendChild(box);
  const pill = (w, n) => { const s = document.createElement('span'); s.className = 'ma-p'; s.style.setProperty('--c', TEAM[w].c); s.innerHTML = '<small></small><b>0</b>'; s.firstChild.textContent = n; return s; };
  const pills = { [me]: pill(me, 'Toi'), [ot]: pill(ot, stage.name(ot)) }, chrono = document.createElement('span'), was = {}; chrono.className = 'ma-t';
  stage.hud.replaceChildren(pills[me], chrono, pills[ot]);
  for (const { w } of bots) box.querySelector('.ma-bots').appendChild(pills[w] = pill(w, stage.emo(w)));
  const hintEl = box.querySelector('.ma-hint'); let sec = 0, born = 0, loaded = false, saved = 0;
  const K = {
    R, me, ot, T: 0, t: -9, on: false, top: null, topAt: 0,
    listen(type, fn, target = stage.root) { target.addEventListener(type, fn); offs.push(() => target.removeEventListener(type, fn)); },
    isBtn: e => !!e.target.closest?.('button,.du-panel,.du-emos,.pt-hors'),
    hint(s) { if (was.h !== s) hintEl.textContent = was.h = s; },
    score(w, n) { if (was[w] === n) return; if (was[w] !== undefined) pills[w].animate?.([{ transform: 'scale(1.22)' }, { transform: 'none' }], 240); was[w] = n; pills[w].lastChild.textContent = n; },
    /** À appeler au début de chaque image : horloges, compte à rebours, choses prévues pour plus tard. */
    tic(dt, t, run) {
      K.T += dt; K.t = t; K.on = run && t >= 0 && t < play;
      const left = Math.max(0, Math.ceil(play - Math.max(0, t))), s = String(left); if (was.t !== s) { chrono.textContent = was.t = s; chrono.classList.toggle('hot', left <= 5); if (run && left <= 5 && left && left !== sec) stage.sfx('tick'); sec = left; }
      for (let i = 0; i < Q.length;) if (Q[i][0] <= t) Q.splice(i, 1)[0][1](); else i++;
    },
    /** Fait `fn` quand l'heure commune atteint t (tout de suite si elle est passée). */
    quand(t, fn) { Q.push([t, fn]); Q.sort((a, b) => a[0] - b[0]); },
    /** Quitté puis revenu dans la même manche : ce qui était déjà gagné (reconnu à la graine et à l'heure de départ). */
    reprend(t) {
      if (loaded || t < -8) return null;
      born ||= performance.now(); if (performance.now() - born > 3000) loaded = true;
      try { const s = JSON.parse(sessionStorage.getItem('duo:ma')); if (s?.k === clef && Math.abs(s.s - (stage.now() - t * 1000)) < 4000) { loaded = true; return s.v; } } catch { /* rien de gardé */ }
      return null;
    },
    garde(v, now) { if (!now && K.T - saved < .5) return; saved = K.T; loaded = true; try { sessionStorage.setItem('duo:ma', JSON.stringify({ k: clef, s: Math.round(stage.now() - K.t * 1000), v })); } catch { /* tant pis */ } },
    /** Annonce de fin, une seule fois : list = [[qui, score]…]. K.top = les premiers. */
    verdict(list) {
      const best = Math.max(...list.map(x => x[1])), top = list.filter(x => x[1] === best).map(x => x[0]), mine = top.includes(me); K.top = top; K.topAt = K.T;
      stage.flash(top.length > 1 ? (mine ? 'Égalité !' : 'Égalité en tête !') : mine ? 'Gagné !' : `${stage.name(top[0])} gagne !`, 1500); stage.sfx(mine ? 'win' : 'lose'); buzz(mine ? [20, 60, 20, 60, 60] : 40);
    },
    /** Faut-il annoncer ? Dès que l'autre a rendu son score final, ou un peu plus tard s'il n'est plus là. */
    pret: (t, final) => !K.top && t >= play + (final ? .9 : 1.9) && t < play + 9,
    pop(text, p, color = '#ffffff', size = 26) {
      const at = R?.project(p); if (!at?.ok || box.childElementCount > 16) return;
      const s = document.createElement('span'); s.className = 'ma-pop'; s.textContent = text; s.style.color = color; s.style.fontSize = size + 'px'; box.appendChild(s);
      const x = clamp(at.x, 46 + text.length * 3, R.size.w - 46 - text.length * 3), y = clamp(at.y, bots.length ? 132 : 110, R.size.h - 90), f = (d, k) => `translate(${x}px,${y + d}px) translate(-50%,-50%) scale(${k})`;
      s.animate([{ transform: f(0, .3), opacity: 0 }, { transform: f(-22, 1.25), opacity: 1, offset: .2 }, { transform: f(-32, 1), opacity: 1, offset: .7 }, { transform: f(-60, .9), opacity: 0 }], { duration: 950, easing: 'ease-out' }).onfinish = () => s.remove();
    },
    burst([x, y, z], n, c, { v = 3, up = 4, s = .16, life = .6, g = 13, f = 'ball', glow = .3 } = {}) {
      for (let i = 0; i < n && P.length < 90; i++) P.push({ x, y, z, vx: rnd(-v, v), vy: up * rnd(.5, 1.2), vz: rnd(-v, v) * .7, k: 0, life: life * rnd(.7, 1.3), g, s: s * rnd(.7, 1.3), c: Array.isArray(c) ? c[i % c.length] : c, f: Array.isArray(f) ? f[i % f.length] : f, glow, r: rnd(0, 6) });
    },
    fete([x, y, z], n = 6) { K.burst([x, y, z], n, CONF, { v: 2.6, up: 6, s: .2, life: 1.4, g: 9, f: ['box', 'star', 'heart'] }); },
    wave(p, size, c, life = .45, r = 0) { W.push({ p, size, c, life, r, k: 0 }); },
    fx(dt) {
      for (let i = P.length; i--;) {
        const q = P[i]; q.k += dt / q.life; if (q.k >= 1) { P.splice(i, 1); continue; }
        q.vy -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const s = q.s * (1 - q.k * q.k);
        R.draw(R[q.f], { p: [q.x, q.y, q.z], r: q.f === 'ball' ? 0 : [q.r + q.k * 6, q.r * 2 + q.k * 8, 0], s: q.f === 'box' ? [s, s * .25, s] : s, c: q.c, glow: q.glow, shadow: false });
      }
      for (let i = W.length; i--;) { const q = W[i]; q.k += dt / q.life; if (q.k >= 1) { W.splice(i, 1); continue; } const e = 1 - (1 - q.k) ** 3; R.draw(R.ring, { p: q.p, r: [q.r, 0, 0], s: [q.size * e, .5, q.size * e], c: q.c, a: .85 * (1 - q.k), glow: .8 }); }
    },
    /** Personnage : saute de joie s'il est premier à la fin, s'affaisse sinon. */
    perso(w, o) {
      const gagne = K.top?.includes(w), a = K.T - K.topAt;
      if (gagne) { const h = Math.abs(Math.sin(a * 6.5)) * .55; o = { ...o, p: [o.p[0], o.p[1] + h, o.p[2]], ry: Math.sin(a * 3) * .5, pose: 'up', sq: 1 + (h - .25) * .3, tilt: [0, 0], mood: 'joie' }; }
      else if (K.top) o = { ...o, pose: undefined, ry: 0, tilt: [.12, Math.sin(a * 2) * .05], sq: .93, mood: 'triste' };
      drawPerso(R, { w, face: stage.face(w), t: K.T, ...o });
    },
    /** Distance de caméra qui montre `half` de part et d'autre, quelle que soit la forme de l'écran. */
    recul: (half, fov = 50) => half / (Math.tan(fov * Math.PI / 360) * (stage.canvas.clientWidth || 390) / (stage.canvas.clientHeight || 844)),
    dispose() { for (const f of offs) f(); box.remove(); for (const k in pills) pills[k].remove(); chrono.remove(); },
  };
  return K;
}
const rond = (r, p, s, c, more) => r.draw(r.ball, { p, s, c, ...more });
const yeux = (r, x, y, z, s, c = '#1b1030') => { for (const k of [-1, 1]) { rond(r, [x * k, y, z], [s, s * 1.15, s * .6], '#ffffff'); rond(r, [x * k * .9, y, z + s * .24], [s * .52, s * .66, s * .3], c); } };

/* ================================================================ 1. La tour de crêpes
   Chacun avance à son rythme dans la même suite de crêpes. Une crêpe ronde posée avec un écart e garde un rayon r − e/2 (le plus grand rond commun). */
const CR = { play: 28, vol: .15, pile: .1 };
/** La partie du jour : règle (0 classique, 1 pluie d'or, 2 pancakes épais, 3 plateau roulant), heure (0 matin, 1 goûter, 2 nuit) et toute la suite de crêpes. */
const pates = memo(seed => {
  const r = rng(seed + '|crepes'), V = { regle: Math.floor(r() * 4), heure: Math.floor(r() * 3), A: 1.02 + r() * .33, t0: .1 + r() * .8, roule: .5 + r() * .6, fr: r() * TAU, P0: lerp(2.55, 3.35, r()), P1: lerp(1.75, 2.25, r()), vifs: r() * .6, jeu: .04 + r() * .14 }, L = [];
  V.h = V.regle === 2 ? .3 : .2; V.R0 = V.regle === 2 ? .8 + r() * .06 : .84 + r() * .13; const pas = V.regle === 1 ? [2, 2] : [4, 5]; let or = Math.floor(r() * (pas[0] + pas[1])), sd = r() < .5 ? -1 : 1;
  for (let i = 0; i < 80; i++) {
    const o = i === or, per = lerp(V.P0, V.P1, Math.min(1, i / 28)) * (1 - V.jeu + r() * V.jeu * 2); if (o) or += pas[0] + Math.floor(r() * (pas[1] + 1)); if (r() < .55) sd = -sd;
    const vif = r() < V.vifs; L.push({ or: o, per: Math.max(vif ? 2.5 : 1.75, per * (o ? .88 : 1) * (vif ? 1.15 : 1)), vif, k: o ? 4 : Math.floor(r() * 4), an: (r() - .5) * 1.7, sd, A: V.A });
  }
  L.V = V; return L;
});
const REG_C = ['', '✨ Pluie d\'or', '🥞 Pancakes géants', '🛒 Plateau roulant'], HEU_C = ['☀️ Petit déj', '🫖 Goûter', '🌙 Fringale de nuit'];
/** Écart de la crêpe avec le centre de la pile, s secondes après son arrivée. */
const glisse = (o, s) => { const f = TAU * Math.max(0, s) / o.per; return o.sd * o.A * (o.vif ? 1.15 * Math.cos(f) - .15 * Math.cos(3 * f) : Math.cos(f)); };
/** Pose une crêpe sur la tour H = { x, z, r, co } ; renvoie { n: points, ok, pile, e }. */
function poser(H, o, d) {
  const e = Math.abs(d); let n = 0, pile = false, ok = true;
  if (e <= CR.pile) { pile = true; H.co++; H.r = Math.min(H.R0, H.r + .05); n = 18 + Math.min(12, H.co * 2); }
  else if (e < 1.2 * H.r && H.r - e / 2 > .15) { H.co = 0; n = 8 + Math.round(9 * (1 - e / (1.2 * H.r))); H.x = clamp(H.x + Math.cos(o.an) * d / 2, -.38, .38); H.z = clamp(H.z + Math.sin(o.an) * d / 2, -.38, .38); H.r -= e / 2; }
  else { ok = false; H.co = 0; H.r = Math.min(H.R0, Math.max(H.r + .12, .45)); }
  return { n: o.or ? n * 2 : n, ok, pile, e };
}
const RATE = .85; // attente après une crêpe ratée
const crepesBot = memo((seed, level, w) => {
  const r = rng(`${seed}|crepes|${w}|${level}`), L = pates(seed), H = { x: 0, z: 0, r: L.V.R0, R0: L.V.R0, co: 0 }, gains = [], pile = []; let t = L.V.t0;
  for (let i = 0; i < 80; i++) {
    const o = L[i], tour = r() < [.36, .24, .16][level] ? .75 : .25, tap = t + o.per * tour + clamp(gauss(r), -2.4, 2.4) * [.067, .056, .046][level]; if (tap >= CR.play) break;
    const x = poser(H, o, glisse(o, tap - t)); if (x.ok) pile.push({ t: tap + CR.vol, k: o.k, x: H.x, z: H.z, r: H.r }); gains.push([tap + CR.vol, x.n]); t = tap + CR.vol + (x.ok ? .1 : RATE);
  }
  return robot(gains, { pile });
});
const GARN = [['#f3c26b', '#c9853a', '#fbd98e'], ['#efbc66', '#6b3a1c', '#7d4524'], ['#f3c26b', '#e0405c', '#f0607a'], ['#f6cb7c', '#fff1d6', '#fff8ea'], ['#ffd23f', '#ff9d1f', '#fff0a0']];

function crepes(stage, { seed, bots = [] }) {
  const K = kit(stage, 'crepes', seed, CR.play, bots), { R, me, ot } = K, L = pates(seed);
  const tour = (w, x) => ({ w, X: x, pile: [], n: 0, co: 0, imp: 0, peur: 0, haut: 0 });
  const M = tour(me, -1.32), O = tour(ot, 1.32), V = L.V, H = { x: 0, z: 0, r: V.R0, R0: V.R0, co: 0 }, crew = bots.map(({ w, level }, i) => ({ ...tour(w, i ? 1.5 : bots.length > 1 ? -1.5 : 0), B: crepesBot(seed, level, w) })), bouts = [];
  let cur = null, sc = 0, rat = 0, chunk = 0, P = null, cy = 2, zoom = 1, plateau = 0, fini = false, d3 = 0, vuRat = 0;
  const sommet = o => o.pile.length * V.h + .16;
  const next = (i, s) => { cur = { i, s }; };
  function lache() {
    const t = K.t, o = L[cur.i], d = glisse(o, t - cur.s), av = { x: H.x + Math.cos(o.an) * d, z: H.z + Math.sin(o.an) * d, r: H.r }, x = poser(H, o, d), y = sommet(M), at = t + CR.vol, X = M.X;
    if (x.ok) M.pile.push({ i: cur.i, k: o.k, x: H.x, z: H.z, r: H.r, at: t, av }); else { rat++; bouts.push({ p: [X + av.x, y + .7, av.z], v: [Math.sign(d) * Math.cos(o.an) * 1.6, 0, .9], r: av.r, k: o.k, a: 0, w: Math.sign(d) * -2.2, l: 2.2 }); }
    sc += x.n; next(cur.i + 1, at + (x.ok ? .1 : RATE)); buzz(6); stage.push(); K.garde([sc, cur.i, H, M.pile.map(q => [q.i, e2(q.x), e2(q.z), e2(q.r)])], true);
    K.quand(at, () => {
      const p = [X + H.x, y + .25, H.z + .5]; M.imp = 1;
      if (!x.ok) { M.peur = 1; K.pop('Raté !', p, '#ff8f9f', 32); stage.sfx('slip'); buzz([30, 40, 30]); return; }
      if (x.pile) {
        K.pop(H.co > 1 ? `PARFAIT ×${H.co}` : 'PARFAIT !', [X, y + .5, .6], o.or ? '#ffe14a' : '#8dffb0', 27 + Math.min(8, H.co * 1.5)); K.wave([X + H.x, y + .06, H.z], 2 * H.r + 1.3, o.or ? '#ffd23f' : '#fff3c4'); K.burst([X + H.x, y + .2, H.z], 9, ['#ffe27a', '#ffffff', '#ffb3c8'], { f: 'star', s: .2, up: 4.5, v: 2.4 });
        stage.sfx(H.co > 2 ? 'star' : 'coin', .7); buzz(18);
      } else {
        K.pop('+' + x.n, p, x.e < .3 ? '#ffe27a' : '#ffffff', o.or ? 30 : 23); stage.sfx('land', .7); K.burst([X + H.x, y + .1, H.z], 3, '#fff3df', { s: .1, up: 2 });
        const s = Math.sign(d); bouts.push({ p: [X + av.x + Math.cos(o.an) * s * av.r * .75, y, av.z + Math.sin(o.an) * s * av.r * .75], v: [Math.cos(o.an) * s * 1.5, 1, Math.sin(o.an) * s + .8], r: Math.max(.16, x.e * .55), k: o.k, a: 0, w: s * -4, l: 1.5, bout: 1 });
      }
    });
  }
  K.listen('pointerdown', e => { if (!K.isBtn(e) && K.on && cur && K.t >= cur.s + .12) lache(); });

  const crepe = k => R.bake('ma-crepe' + k, r => { // rayon 0,5, épaisseur 0,2
    const [c, bord, haut] = GARN[k]; r.draw(r.ring, { p: [0, 0, 0], s: [1, 1.05, 1], c: k === 3 ? '#eeb45c' : mix(c, '#b4702c', .22) }); r.draw(r.cyl, { p: [0, .005, 0], s: [.86, .185, .86], c });
    r.draw(r.disc, { p: [0, .1, 0], s: .8, c: haut }); for (const [x, z, s] of [[.16, .1, .16], [-.2, .06, .12], [.02, -.22, .18], [-.08, .25, .1], [.27, -.12, .09]]) r.draw(r.disc, { p: [x, .102, z], s, c: mix(haut, bord, .55) });
    if (k) for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + k, h = .1 + .09 * ((i * 7 + k * 3) % 4) / 3; r.draw(r.ball, { p: [Math.cos(a) * .47, .05 - h * .4, Math.sin(a) * .47], s: [.13, h + .08, .13], c: bord }); }
  });
  const decor = () => R.bake('ma-cuisine', r => {
    r.draw(r.box, { p: [0, 6, -5.2], s: [16, 16, .3], c: '#ffdcb8' });
    for (let j = 0; j < 7; j++) for (let i = 0; i < 12; i++) r.draw(r.box, { p: [(i - 5.5) * .84 + (j % 2) * .42, .35 + j * .5, -5.02], s: [.79, .45, .06], c: (i * 5 + j * 3) % 7 ? '#8fd0c8' : '#6fbdb5' }); // carrelage
    r.draw(r.box, { p: [0, 3.86, -4.95], s: [12, .14, .24], c: '#fff6e8' });
    r.draw(r.rbox(14, .5, 9.6, .16), { p: [0, -.27, -.6], c: '#c98352' }); r.draw(r.box, { p: [0, -1.6, 3.7], s: [14, 2.3, .3], c: '#f7efe2' });
    for (let i = 0; i < 4; i++) { r.draw(r.rbox(2.3, 1.7, .16, .08), { p: [-3.75 + i * 2.5, -1.6, 3.9], c: '#7fc4bd' }); r.draw(r.ball, { p: [-3.75 + i * 2.5 + .8, -1.2, 4.05], s: .2, c: '#ffd76a' }); }
    
    // fenêtre sur le matin
    r.draw(r.rbox(3.5, 3.7, .3, .1), { p: [0, 6.3, -4.98], c: '#ffffff' }); r.draw(r.box, { p: [0, 6.3, -4.76], s: [.12, 3.3, .1], c: '#ffffff' }); r.draw(r.box, { p: [0, 6.3, -4.76], s: [3.1, .12, .1], c: '#ffffff' });
    for (const k of [-1, 1]) for (let i = 0; i < 4; i++) r.draw(r.rbox(.34, 3.9, .16, .08), { p: [k * (1.75 + i * .27), 6.2, -4.62 + (i % 2) * .08], c: i % 2 ? '#ff8f9f' : '#ffb0bb' });
    r.draw(r.cyl, { p: [0, 8.3, -4.5], r: [0, 0, Math.PI / 2], s: [.12, 6, .12], c: '#a5663b' });
    // étagères : bocaux, livres, casseroles pendues
    for (const [x, y] of [[-3.7, 5.2], [3.7, 5.2], [-3.4, 9.6], [3.4, 9.6]]) {
      r.draw(r.box, { p: [x, y, -4.6], s: [2.6, .14, .9], c: '#a5663b' }); const k = x + y;
      for (let i = 0; i < 4; i++) { const X = x - .9 + i * .58; if ((i + Math.round(y)) % 3) { r.draw(r.cyl, { p: [X, y + .38, -4.5], s: [.46, .62, .46], c: ['#ff9d5c', '#e0405c', '#9b7bff', '#ffd76a'][(i + Math.round(k + 9)) % 4] }); r.draw(r.cyl, { p: [X, y + .74, -4.5], s: [.4, .12, .4], c: '#fff6e8' }); } else for (let j = 0; j < 3; j++) r.draw(r.box, { p: [X - .15 + j * .16, y + .42, -4.5], s: [.13, .68 - j * .06, .5], c: ['#4f9dde', '#ff7aa0', '#5bbf7a'][j] }); }
    }
    r.draw(r.cyl, { p: [0, 10.4, -4.4], r: [0, 0, Math.PI / 2], s: [.09, 3.6, .09], c: '#7a6a90' });
    for (let i = 0; i < 3; i++) { r.draw(r.cyl, { p: [-1.1 + i * 1.1, 10, -4.4], s: [.07, .8, .07], c: '#7a6a90' }); r.draw(r.cyl, { p: [-1.1 + i * 1.1, 9.35, -4.4], r: [Math.PI / 2, 0, 0], s: [.85 - i * .12, .22, .85 - i * .12], c: ['#e0604c', '#4b4660', '#5bbf7a'][i] }); }
    for (const x of [-1.32, 1.32]) { r.draw(r.rbox(2.5, .04, 3, .02), { p: [x, -.005, .55], c: '#fff4e2' }); for (let i = 0; i < 5; i++) r.draw(r.box, { p: [x - 1 + i * .5, .018, .55], s: [.2, .012, 2.96], c: x < 0 ? '#ffb3c4' : '#a9d3f5' }); } // sets de table
    r.draw(r.cyl, { p: [0, .3, 2.5], s: [.66, .6, .66], c: '#d9304f' }); r.draw(r.cyl, { p: [0, .64, 2.5], s: [.72, .14, .72], c: '#ffffff' }); r.draw(r.rbox(.5, .3, .04, .02), { p: [0, .3, 2.83], c: '#fff4e2' }); for (const [k, x] of [[0, -2.1], [1, 2.1]]) { r.draw(r.rbox(.1, .05, 1.1, .02), { p: [x, .04, 2.75], r: k ? -.2 : .2, c: '#dfe6f2' }); r.draw(r.ball, { p: [x + (k ? .1 : -.1), .05, 2.2], s: [.3, .07, .42], c: '#dfe6f2' }); }
    // sur le plan de travail : cafetière, lait, fouet
    r.draw(r.cyl, { p: [-3.2, .55, -2.6], s: [.9, 1.1, .9], c: '#e0604c' }); r.draw(r.cone, { p: [-3.2, 1.3, -2.6], s: [.8, .5, .8], c: '#c94b3a' }); r.draw(r.ball, { p: [-3.2, 1.62, -2.6], s: .2, c: '#2b2440' });
    r.draw(r.rbox(.8, 1.3, .8, .08), { p: [3.2, .64, -2.7], c: '#ffffff' }); r.draw(r.rbox(.82, .5, .82, .08), { p: [3.2, .55, -2.7], c: '#5aa9f0' }); r.draw(r.cyl, { p: [0, .3, -3.1], s: [1.3, .6, 1.3], c: '#ffe9c9' }); r.draw(r.disc, { p: [0, .605, -3.1], s: 1.1, c: '#f8d684' });
  });
  const ciel = () => R.bake('ma-ciel' + V.heure, r => { // ce qu'on voit par la fenêtre
    const [fond, herbe] = [['#9fdcff', '#7cc96f'], ['#ffb27a', '#a88a4a'], ['#232a5c', '#2f4a4f']][V.heure]; r.draw(r.box, { p: [0, 6.3, -4.86], s: [3.1, 3.3, .1], c: fond });
    for (const [x, s] of [[-1, 1.1], [.2, 1.4], [1, 1]]) r.draw(r.ball, { p: [x, 4.9, -4.82], s: [s, s * .5, .1], c: herbe }); if (V.heure === 2) for (let i = 0; i < 9; i++) r.draw(r.box, { p: [-1.3 + (i * .77) % 2.4, 5.8 + (i * .53) % 1.9, -4.79], r: [0, 0, .7], s: [.07, .07, .02], c: '#ffffff' });
  });
  const assiette = () => R.bake('ma-assiette' + (V.regle === 3), r => {
    r.draw(r.cyl, { p: [0, .05, 0], s: [2.5, .1, 2.5], c: '#ffffff' }); r.draw(r.ring, { p: [0, .1, 0], s: [2.6, .7, 2.6], c: '#ffffff' }); r.draw(r.cyl, { p: [0, .1, -1.75], s: [1.5, .2, 1.1], c: '#a5663b' });
    if (V.regle === 3) for (const x of [-.9, .9]) for (const z of [-1.9, .9]) r.draw(r.cyl, { p: [x, .08, z], r: [0, 0, Math.PI / 2], s: [.34, .2, .34], c: '#4b4660' });
  });
  function pile(o) {
    const N = o.pile.length, T = K.T; o.imp = ease(o.imp, 0, d3, .12);
    for (let i = 0; i < N; i++) {
      const q = o.pile[i], a = q.at === undefined ? 9 : (K.t - q.at) / CR.vol, up = i / Math.max(8, N), sw = Math.sin(T * 1.7 + i * .05) * .05 * up * up + (o.perd ? Math.sin(T * 7 + i * .12) * .12 * up : 0), y = .1 + V.h / 2 + i * V.h - (N - i < 7 ? o.imp * .05 * (1 - (N - i) / 7) : 0);
      if (a < 1) R.draw(crepe(q.k), { p: [q.av ? q.av.x : q.x, y + .72 * (1 - a * a), q.av ? q.av.z : q.z], s: [2 * (q.av?.r ?? q.r), V.h / .2, 2 * (q.av?.r ?? q.r)], glow: q.k === 4 ? .25 : 0 });
      else R.draw(crepe(q.k), { p: [q.x + sw, y, q.z], r: q.k * 1.7 + i, s: [2 * q.r, V.h / .2, 2 * q.r], glow: q.k === 4 ? .22 : 0 });
    }
    o.haut = ease(o.haut, sommet(o), d3, .16);
    if (K.top?.includes(o.w) && N) { // chantilly et cerise pour les premiers
      const q = o.pile[N - 1], a = K.T - K.topAt, y = .1 + N * V.h + Math.max(0, 5 * (1 - a * 2.4)), sq = a < .42 ? 1 : 1 + Math.exp(-(a - .42) * 6) * Math.sin((a - .42) * 24) * .3, r = Math.max(.45, q.r);
      for (let i = 0; i < 3; i++) R.draw(R.ball, { p: [q.x, y + (.14 + i * .2) * sq, q.z], s: [r * (1.35 - i * .4), .34 * sq, r * (1.35 - i * .4)], c: '#ffffff', glow: .25 }); R.draw(R.ball, { p: [q.x, y + .8 * sq, q.z], s: .34, c: '#ff2e4a', glow: .2 }); R.draw(R.cyl, { p: [q.x + .05, y + 1.03 * sq, q.z], r: [0, 0, -.3], s: [.035, .3, .035], c: '#4b8f3a' });
    }
  }
  function vole(o, c) { // la crêpe qui va et vient
    if (!c || !L[c.i] || K.t < c.s || K.t >= CR.play) return;
    const q = L[c.i], n = o.pile.at(-1) || { x: 0, z: 0, r: V.R0 }, r = o === M ? H.r : c.r || n.r, a = back((K.t - c.s) / .16), d = glisse(q, K.t - c.s), y = sommet(o) + .78, x = n.x + Math.cos(q.an) * d, z = n.z + Math.sin(q.an) * d;
    R.draw(crepe(q.k), { p: [x, y + Math.sin(K.T * 9) * .02, z], r: [Math.sin(K.T * 5) * .04, 0, Math.sin(K.T * 6) * .05], s: [2 * r * a, V.h / .2, 2 * r * a], glow: q.or ? .3 + Math.sin(K.T * 12) * .12 : .04 });
    if (o === M) R.draw(R.disc, { p: [x, sommet(o) + .02 - (o.pile.length ? 0 : .02), z], s: [2 * r, 1, 2 * r], c: '#4a2408', a: .26 });
    if (q.or) for (let i = 0; i < 3; i++) { const f = K.T * 4 + i * 2.1; R.draw(R.star, { p: [x + Math.cos(f) * (r + .15), y + .15 * Math.sin(f * 2), z + Math.sin(f) * (r + .15)], r: [0, f, 0], s: .16, c: '#fff0a0', glow: .9, shadow: false }); }
  }
  function chef(o) {
    const y = o.haut + .05, peur = o.peur > .05, x = o.pile.at(-1); o.peur = ease(o.peur, 0, d3, .5);
    R.draw(R.cyl, { p: [0, y / 2, -1.75], s: [.2, y, .2], c: '#c9c2d8' }); R.draw(R.cyl, { p: [0, y - .06, -1.75], s: [1.3, .12, .95], c: TEAM[o.w].l }); // monte-charge
    K.perso(o.w, { p: [0, y, -1.75], ry: o.X < 0 ? .25 : -.25, s: .95, pose: peur ? 'fall' : o.co > 2 ? 'up' : undefined, sq: 1 - o.imp * .1, tilt: [0, (x?.x || 0) * .3] });
    if (peur) R.sprite(R.emoji('😱'), { p: [.62, y + 1.95, -1.4], s: .5, bias: 2 }); else if (o.co > 2 && !K.top) R.sprite(R.emoji('🔥'), { p: [.62, y + 1.95 + Math.sin(K.T * 10) * .05, -1.4], s: .5, bias: 2 });
  }
  return {
    frame(dt, t, run) {
      d3 = dt; K.tic(dt, t, run);
      const v = K.reprend(t); if (v && !M.pile.length) { [sc] = v; Object.assign(H, v[2]); M.pile = v[3].map(([i, x, z, r]) => ({ i, k: L[i].k, x: x / 100, z: z / 100, r: r / 100 })); cur = { i: v[1], s: Math.max(V.t0, t + .2) }; }
      if (!cur || t < 0) cur ||= { i: 0, s: V.t0 };
      if (K.on && t - cur.s > 9) cur.s = t; // de retour après une coupure
      if (t >= CR.play + .3) fini = true;
      M.co = H.co;
      if (P) { O.co = P.co; if (P.r > vuRat) { vuRat = P.r; O.peur = 1; } }
      for (const o of crew) { while (o.pile.length < o.B.pile.length && o.B.pile[o.pile.length].t <= t) { const q = o.B.pile[o.pile.length]; o.pile.push(q); o.imp = 1; } }
      const S = [[me, sc], [ot, P?.sc ?? 0], ...crew.map(o => [o.w, o.B.at(t)])]; for (const [w, n] of S) K.score(w, n);
      if (K.pret(t, P?.f)) { K.verdict(S.map(([w, n]) => [w, BOTN(crew, w) ?? n])); for (const o of [M, O, ...crew]) o.perd = !K.top.includes(o.w); }
      K.hint(K.top || t >= CR.play ? '' : t < 2 && !M.pile.length && !rat ? (t < 0 ? [HEU_C[V.heure], REG_C[V.regle]].filter(Boolean).join('\n') : 'Touche pour lâcher la crêpe !') : M.pile.length < 2 && !rat ? 'Touche pour lâcher la crêpe !' : cur && L[cur.i]?.or && t >= cur.s ? 'Crêpe dorée : points doubles !' : '');
      if (!R) return;
      const top = sommet(M), fin = !!K.top, grand = Math.max(top, sommet(O)), half = 2.62;
      zoom = ease(zoom, !fin ? 1 : crew.length ? Math.max(1, (grand + 5.6) / 10.4) : 1 + Math.max(0, grand - 4) * .07, dt, .5); cy = ease(cy, fin ? (crew.length ? (grand + 3) / 2 : Math.max(2.1, grand * .55 + .6)) : Math.max(crew.length ? 2.5 : 2.1, top + (crew.length ? 1.35 : .95)), dt, fin ? .5 : .3);
      const D = K.recul(half, 44) * zoom; R.cam = { pos: [Math.sin(K.T * .4) * .12 - .15, cy + D * .3, D * .955], look: [0, cy, 0], fov: 44, near: 1, far: 60 };
      Object.assign(R.env, { sky: [.7, .7, .8], ground: [.5, .4, .38], sun: [.66, .56, .42], dir: [-.55, 1, .75], fog: '#ffe6c8', near: 30, far: 70, bg: ['#ffe6c8', '#ffd3a8'], shadow: 5.2, at: [0, cy - .8, -.6], ...[{}, { sky: [.76, .64, .68], ground: [.5, .36, .38], sun: [.66, .48, .34], dir: [.8, .8, .7] }, { sky: [.42, .42, .72], ground: [.24, .2, .36], sun: [.72, .56, .36], dir: [.1, 1, .6] }][V.heure] });
      R.begin(); R.draw(decor()); R.draw(ciel());
      R.draw(R.ball, { p: [.8, V.heure === 1 ? 5.9 : 7.1, -4.86], s: [.8, .8, .1], c: ['#fff0a0', '#ff6f4f', '#fff3cf'][V.heure], glow: .95, shadow: false });
      const roule = V.regle === 3 && !fin ? Math.sin(Math.max(0, t) * V.roule * 2 + V.fr) * .26 * clamp(t, 0, 1) : 0; for (const x of [-1.32, 1.32]) R.draw(assiette(), { p: [x + roule, 0, 0], c: x < 0 ? '#ffd9e2' : '#d8ebff' });
      for (const o of [M, O]) { R.push({ p: [o.X + roule, 0, 0] }); pile(o); if (o === M) vole(M, run || t < 0 ? cur : null); else if (P && !fini && !P.f && stage.here()) vole(O, { i: P.i, s: P.s, r: P.rr }); chef(o); R.pop(); }
      plateau = fin ? ease(plateau || cy + 2.35, grand + 2.3, dt, .4) : 0;
      crew.forEach((o, i) => { // plateaux suspendus des robots
        const y = Math.max(cy + 2.35, plateau) + Math.sin(K.T * 1.3 + i * 2) * .05, plat = Math.min(1, 3.3 / Math.max(.1, o.pile.length * V.h)), x = o.X; R.push({ p: [x, y, -1.2], r: [0, 0, Math.sin(K.T * 1.1 + i) * .02], s: .5 });
        for (const k of [-1, 1]) R.draw(R.cyl, { p: [k * 1.7, 4, -.6], s: [.05, 8, .05], c: '#a5663b' }); R.draw(R.rbox(4, .16, 2.2, .07), { p: [0, 0, -.2], c: TEAM[o.w].l }); R.push({ p: [-.75, 0, 0], s: [1, plat, 1] }); pile(o); R.pop(); R.pop();
        K.perso(o.w, { p: [x + .5, y + .04, -1.3], s: .72, ry: -.3, pose: o.imp > .4 ? 'up' : undefined, sq: 1 - o.imp * .1 });
      });
      for (let i = bouts.length; i--;) {
        const b = bouts[i]; b.l -= dt; if (b.l <= 0) { bouts.splice(i, 1); continue; }
        b.v[1] -= 11 * dt; for (let k = 0; k < 3; k++) b.p[k] += b.v[k] * dt; b.a += b.w * dt; if (b.p[1] < .12) { if (b.v[1] < -3 && !b.pose) stage.sfx('land', .4); b.p[1] = .12; b.v = [0, 0, 0]; b.w = 0; b.a = 0; b.pose = 1; }
        const k = Math.min(1, b.l * 3); R.draw(crepe(b.k), { p: b.p, r: [b.a * .6, 0, b.a], s: b.bout ? [b.r * 1.2 * k, .8, b.r * 2.6 * k] : [2 * b.r * k, 1, 2 * b.r * k] });
      }
      if (K.top) for (const o of [M, O]) if (K.top.includes(o.w) && Math.random() < dt * 14) K.fete([o.X + rnd(-1, 1), sommet(o) + 1.6, rnd(-.5, .5)], 2);
      K.fx(dt); R.end();
    },
    state() { // les 3 dernières crêpes, plus un morceau de la tour qui tourne : l'autre la reconstruit seul en moins d'une seconde
      const N = M.pile.length, E = (a, b) => M.pile.slice(a, b).map((q, j) => [a + j, q.i, e2(q.x), e2(q.z), e2(q.r)]); chunk = N > 3 ? (chunk + 4) % N : 0;
      return { sc, n: N, r: rat, co: H.co, i: cur?.i ?? 0, s: Math.round((cur?.s ?? 0) * 1000) / 1000, rr: e2(H.r) / 100, L: [...E(Math.max(0, N - 3), N), ...E(chunk, Math.min(N, chunk + 4))], f: fini ? 1 : 0 };
    },
    recv(p) {
      P = p; for (const [j, i, x, z, r] of p.L) if (!O.pile[j]) { O.pile[j] = { i, k: L[i]?.k ?? 0, x: x / 100, z: z / 100, r: r / 100, at: j === p.n - 1 ? K.t : undefined }; if (j === p.n - 1) O.imp = 1; }
      for (let j = 0; j < O.pile.length; j++) O.pile[j] ||= { k: 0, x: 0, z: 0, r: .5, trou: 1 }; for (const [j, i, x, z, r] of p.L) if (O.pile[j].trou) O.pile[j] = { i, k: L[i]?.k ?? 0, x: x / 100, z: z / 100, r: r / 100 };
    },
    event() {}, dispose: K.dispose, score: () => sc, done: () => K.t >= CR.play + FIN, label: pts,
  };
}
/** Score final d'un robot, celui que compte la Duo Party (ou undefined pour une personne). */
const BOTN = (crew, w) => crew.find(o => o.w === w)?.B.score;

/* ================================================================ 2. Chaussettes au panier
   Le glissé donne le point de chute (direction et longueur). Le panier suit une liste d'étapes tirée de la graine : on sait donc dès le lancer si ça rentre. */
const PA = { play: 30, haut: .92, g: 15, dep: 2.7 };
/** La partie du jour : règle (0 classique, 1 pluie d'or, 2 petit panier dès le début, 3 panier puce qui bondit et s'arrête net), ambiance, tailles, trajet complet du panier. */
const balade = memo(seed => {
  const r = rng(seed + '|panier'), regle = Math.floor(r() * 4), V = { regle, amb: Math.floor(r() * 3), gros: regle === 3 ? .78 + r() * .1 : .64 + r() * .18, petit: .48 + r() * .14, petitT: regle === 2 ? 0 : 5 + r() * 13, om: (.75 + r() * .6) * (r() < .5 ? -1 : 1), f: r() * TAU, zP: -4.4 - r() * 1.1, aP: 1.4 + r() * .6 };
  const lent = lerp(1.5, 2.3, r()), vite = lerp(.75, 1.2, r()), pose = regle === 3 ? [1.3, .95] : [.15 + r() * .5, .1 + r() * .25], ruse = regle === 3 ? 0 : r() * .5, alt = .5 + r() * .5, W = []; let cote = r() < .5 ? -1 : 1, t = r() * 1.2;
  const but = k => { const z = -.9 - r() * (1.4 + 2 * k), max = 1.4 + .2 * (-1 - z); if (r() < alt) cote = -cote; return { x: cote * max * (.2 + .8 * r()), z }; };
  W.push({ t: -20, ...but(0) }); W.push({ ...W[0], t });
  while (t < 34) {
    const k = clamp(t / 30, 0, 1), q = but(k); if (r() < ruse * k * 1.4) { const p = W.at(-1); t += .3; W.push({ t, x: clamp(p.x - Math.sign(q.x - p.x) * .45, -1.7, 1.7), z: p.z }); }
    t += regle === 3 ? .42 + r() * .16 : lerp(lent, vite, k) * (.8 + r() * .4); W.push({ t, ...q }); t += lerp(pose[0], pose[1], k) * (regle === 3 ? .8 + r() * .4 : .6 + r() * .8); W.push({ t, ...q });
  }
  const pas = regle === 1 ? [1, 3] : [3, 5], or = []; let n = Math.floor(r() * (pas[0] + pas[1])); for (let i = 0; i < 110; i++) { or.push(i === n); if (i === n) n += pas[0] + Math.floor(r() * pas[1]); }
  return { ...V, W, or };
});
const REG_P = ['', '✨ Pluie d\'or', '🤖 Deux paniers', '🦘 Panier puce'], AMB_P = ['🧺 Jour de lessive', '🌇 Lessive du soir', '🪩 Lessive disco'];
function panierA(B, t) { const { W } = B; let i = 1; while (i < W.length - 1 && W[i].t < t) i++; const a = W[i - 1], b = W[i], k = lisse((t - a.t) / (b.t - a.t)), d = dist(b.x - a.x, b.z - a.z), u = clamp((t - a.t) / (b.t - a.t), 0, 1); return { x: lerp(a.x, b.x, k), z: lerp(a.z, b.z, k), y: d > .1 ? Math.abs(Math.sin(u * Math.PI * Math.max(1, Math.round(d / (B.regle === 3 ? 4 : .9))))) * (B.regle === 3 ? .8 : .16) : 0, v: d > .1 ? (b.x - a.x) * u * (1 - u) * 6 / (b.t - a.t) : 0, r: B.gros }; }
const petitA = (B, t) => (t < B.petitT ? null : { x: B.aP * Math.sin((t - B.petitT) * B.om + B.f), z: B.zP, y: .12, v: B.aP * B.om * Math.cos((t - B.petitT) * B.om + B.f), r: B.petit });
/** Un lancer : départ (x0, 1.5, dep) à l'heure t, chute en (x, z) à hauteur du bord. → { tf, bon: 0 raté | 1 gros | 2 petit, bord, n } */
function lancer(B, t, x0, x, z, or) {
  const tf = .5 + .05 * dist(x - x0, z - PA.dep), G = panierA(B, t + tf), P = petitA(B, t + tf); let bon = 0, bord = false, n = 0;
  for (const [i, b] of [[1, G], [2, P]]) if (b && !bon) { const d = dist(x - b.x, z - b.z); if (d < b.r) { bon = i; bord = d > b.r * .74; n = 10 + Math.round(6 * (1 - d / b.r)); } else if (d < b.r + .16) bord = true; }
  return { tf, bon, bord, n: n * (bon === 2 ? 2 : 1) * (or ? 3 : 1) };
}
const COIN = { a: -.82, b: .82, c: -1.75, d: 1.75 }, PZ = { a: PA.dep, b: PA.dep, c: .7, d: .7 };
const panierBot = memo((seed, level, w) => {
  const r = rng(`${seed}|panier|${w}|${level}`), B = balade(seed), gains = [], tirs = []; let t = .7 + r() * .6;
  for (let i = 0; t < PA.play; i++) {
    const v2 = t > B.petitT && r() < .3, f = v2 ? petitA : panierA, p0 = f(B, t), p1 = f(B, t - .1) || p0, but = { x: clamp(p0.x + (p0.x - p1.x) * 5, -2.2, 2.2), z: clamp(p0.z + (p0.z - p1.z) * 5, -5.6, -.8) }, s = [.5, .37, .26][level], g = () => clamp(gauss(r), -2.2, 2.2) * s, x = but.x + g(), z = but.z + g() * 1.15, L = lancer(B, t, COIN[w], x, z, B.or[i]);
    tirs.push({ i, t, x, z, ...L }); if (L.n) gains.push([t + L.tf, L.n]); t += [1.35, 1.15, .98][level] * (.8 + r() * .45);
  }
  return robot(gains, { tirs });
});

function panier(stage, { seed, bots = [] }) {
  const K = kit(stage, 'panier', seed, PA.play, bots), { R, me, ot } = K, B = balade(seed), vols = [], sol = [], dedans = [[], []], M = { w: me, x: COIN[me], z: PZ[me], go: 0, joie: 0 }, O = { w: ot, x: COIN[ot], z: PZ[ot], go: 0, joie: 0 };
  const crew = bots.map(({ w, level }) => ({ w, x: COIN[w], z: PZ[w], go: 0, joie: 0, B: panierBot(seed, level, w), i: 0 }));
  let sc = 0, n = 0, serie = 0, ready = 0, drag = null, P = null, lui = 0, fini = false, tremble = [0, 0], chat = 0, last = [];
  const visee = (dx, dy) => { const h = R?.size.h || 760, k = 8.6 / (h * .46); return dy < h * .035 ? null : { x: clamp(M.x + dx * k * .8, -3.2, 3.2), z: Math.max(-6, PA.dep - dy * k) }; };
  const coul = (w, or) => (or ? '#ffd23f' : TEAM[w].c);
  function part(o, q, or, L) { // la chaussette s'envole (o = qui, q = { t, x, z })
    o.go = 1; vols.push({ w: o.w, or, x0: o.x, z0: o.z, t: q.t, x: q.x, z: q.z, ...L }); const moi = o === M; if (moi) stage.sfx('whoosh', .5);
    K.quand(q.t + L.tf, () => {
      const pt = [q.x, PA.haut + .2, q.z];
      if (L.bon) {
        const i = L.bon - 1; dedans[i].push([coul(o.w, or), rnd(0, 6), rnd(.1, .55)]); if (dedans[i].length > 9) dedans[i].shift(); tremble[i] = 1; o.joie = .7;
        if (moi) { serie++; sc += L.n; K.pop(`${L.bord ? 'Ouf ! ' : L.n / (or ? 3 : 1) / L.bon > 14 ? 'Pile dedans ! ' : ''}+${L.n}`, [q.x, 2, q.z], or ? '#ffe14a' : L.bon > 1 ? '#ffb3f0' : '#8dffb0', or || L.bon > 1 ? 34 : 27); stage.sfx(or || L.bon > 1 ? 'star' : 'coin', .7); buzz(or ? [15, 40, 25] : 14); K.garde([sc, n], true); if (serie === 4) { stage.flash('Quelle série !', 900); K.fete([M.x, 2.4, M.z], 8); } }
        else K.pop('+' + L.n, [q.x + (o.x > 0 ? .7 : -.7), 1.7, q.z], TEAM[o.w].l, 19);
        K.burst(pt, moi ? 9 : 4, or ? ['#ffd23f', '#fff0a0'] : ['#ffffff', TEAM[o.w].l], { f: or ? 'star' : 'ball', s: or ? .24 : .13, up: 4 }); K.wave(pt, 2, or ? '#ffd23f' : '#ffffff');
      } else {
        const a = Math.atan2(q.x - o.x, q.z - o.z), v = L.bord ? 1.6 : 1.9; sol.push({ p: [q.x, PA.haut, q.z], v: [Math.sin(a) * v + (L.bord ? rnd(-1, 1) : 0), L.bord ? 3.4 : -3, Math.cos(a) * v], c: coul(o.w, or), l: 5, r: rnd(0, 6), moi }); if (sol.length > 16) sol.shift();
        if (moi) { serie = 0; if (L.bord) { K.pop('Sur le bord !', [q.x, 1.9, q.z], '#ffb48a', 22); stage.sfx('wall', .8); } }
      }
    });
  }
  function lance(v) {
    if (!K.on) return; if (K.t < ready) return K.quand(ready, () => lance(v)); // trop vite : part dès que la suivante est en main
    const t = K.t, L = lancer(B, t, M.x, v.x, v.z, B.or[n]); part(M, { t, ...v }, B.or[n], L); last = [...last.slice(-3), [n, Math.round(t * 1000) / 1000, e2(v.x), e2(v.z)]]; n++; ready = t + .36; buzz(6); stage.push();
  }
  K.listen('pointerdown', e => { if (!K.isBtn(e) && !drag) drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; });
  K.listen('pointermove', e => { if (drag?.id === e.pointerId) { drag.dx = e.clientX - drag.x; drag.dy = drag.y - e.clientY; } });
  K.listen('pointerup', e => { if (drag?.id !== e.pointerId) return; const v = visee(e.clientX - drag.x, drag.y - e.clientY); drag = null; if (v) lance(v); });
  K.listen('pointercancel', e => { if (drag?.id === e.pointerId) drag = null; });

  const boule = () => R.bake('ma-boule', r => { // chaussettes roulées, blanches (teintées au dessin), diamètre ≈ 1
    rond(r, [0, 0, 0], [1, .86, .9], '#ffffff'); r.draw(r.ring, { p: [0, 0, 0], r: [0, 0, .5], s: [1.06, 1.3, .98], c: '#f3ecff' }); r.draw(r.ring, { p: [.03, .02, 0], r: [1.2, .4, .3], s: [.98, 1.1, .98], c: '#e9dfff' });
    r.draw(r.rbox(.42, .62, .3, .13), { p: [.38, .28, 0], r: [0, 0, -.7], c: '#ffffff' }); r.draw(r.rbox(.46, .16, .34, .07), { p: [.58, .5, 0], r: [0, 0, -.7], c: '#ffd9e6' });
  });
  const osier = () => R.bake('ma-panier', r => { // rayon intérieur ≈ 1, hauteur ≈ 1
    for (let j = 0; j < 5; j++) { const s = 1.62 + j * .13; r.draw(r.ring, { p: [0, .1 + j * .2, 0], s: [s * 1.13, 1.25, s * 1.13], c: j % 2 ? '#e2a865' : '#cf8f4c' }); }
    r.draw(r.cyl, { p: [0, .08, 0], s: [1.6, .14, 1.6], c: '#8a5629' }); for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; r.draw(r.cyl, { p: [Math.cos(a) * .92, .5, Math.sin(a) * .92], r: [Math.sin(a) * .14, 0, -Math.cos(a) * .14], s: [.12, 1, .12], c: i % 2 ? '#f0bd7d' : '#d99a55' }); }
    r.draw(r.ring, { p: [0, 1.02, 0], s: [2.34, 1.5, 2.34], c: '#fff4e2' }); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; rond(r, [Math.cos(a) * 1.13, .93, Math.sin(a) * 1.13], [.36, .3, .2], '#ffffff'); }
    for (const k of [-1, 1]) r.draw(r.ring, { p: [k * 1.12, .72, 0], r: [0, 0, Math.PI / 2], s: [.55, .9, .55], c: '#a86a32' });
  });
  const decor = () => R.bake('ma-buanderie', r => {
    for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) r.draw(r.box, { p: [(i - 5.5) * 1.1, -.06, 4 - j * 1.1], s: [1.07, .12, 1.07], c: (i + j) % 2 ? '#f4f0ff' : '#b9a7ec' });
    r.draw(r.box, { p: [0, 4, -7.2], s: [16, 9, .3], c: '#8edfd6' }); for (let i = 0; i < 9; i++) r.draw(r.box, { p: [(i - 4) * 1.3, 4.4, -7.02], s: [.62, 8, .04], c: '#a4e9df' }); r.draw(r.box, { p: [0, .3, -7], s: [16, .6, .2], c: '#ffffff' });
    for (const x of [-2.75, -.95]) { // machines à laver
      r.draw(r.rbox(1.68, 1.95, 1.2, .14), { p: [x, .98, -6.35], c: '#ffffff' }); r.draw(r.box, { p: [x, 1.72, -5.74], s: [1.4, .28, .04], c: '#d9e6ff' }); rond(r, [x - .5, 1.72, -5.7], .16, '#ff6b8f'); rond(r, [x + .5, 1.72, -5.7], .16, '#5bbf7a');
      r.draw(r.ring, { p: [x, .85, -5.72], r: [Math.PI / 2, 0, 0], s: [1.28, 1, 1.28], c: '#a9b6d6' }); r.draw(r.cyl, { p: [x, .85, -5.76], r: [Math.PI / 2, 0, 0], s: [1.05, .08, 1.05], c: '#3b5c9e' });
    }
    r.draw(r.rbox(2.3, .16, 1, .06), { p: [2.3, 1.7, -6.5], c: '#c98352' }); r.draw(r.rbox(2.3, .16, 1, .06), { p: [2.3, 3.1, -6.5], c: '#c98352' }); for (const k of [1.3, 3.3]) r.draw(r.box, { p: [k, .85, -6.5], s: [.12, 1.7, .8], c: '#a5663b' });
    for (let i = 0; i < 4; i++) r.draw(r.rbox(.85 - i * .04, .2, .7, .08), { p: [1.75, 1.88 + i * .2, -6.4], c: ['#ff9dbb', '#ffe08a', '#9fd6ff', '#c5b3ff'][i] }); r.draw(r.rbox(.62, .86, .4, .08), { p: [2.85, 2.2, -6.4], c: '#ff8a3d' }); r.draw(r.box, { p: [2.85, 2.24, -6.18], s: [.44, .34, .03], c: '#ffffff' });
    for (let i = 0; i < 3; i++) { r.draw(r.cyl, { p: [1.65 + i * .62, 3.5, -6.4], s: [.36, .62, .36], c: ['#7c5cff', '#5bbf7a', '#ff5c8a'][i] }); r.draw(r.cyl, { p: [1.65 + i * .62, 3.88, -6.4], s: [.2, .18, .2], c: '#ffffff' }); }
    r.draw(r.rbox(2.2, 2.1, .2, .1), { p: [-1.85, 4.3, -7], c: '#ffffff' }); r.draw(r.box, { p: [-1.85, 4.3, -6.9], s: [1.86, 1.76, .06], c: '#bfeaff' }); r.draw(r.box, { p: [-1.85, 4.3, -6.86], s: [.1, 1.76, .06], c: '#ffffff' }); rond(r, [-1.4, 3.75, -6.88], [1, .5, .06], '#ffffff');
    r.draw(r.rbox(5, .06, 3.4, .03), { p: [0, .02, 2.6], c: '#ff9dbb' }); r.draw(r.rbox(4.5, .06, 2.9, .03), { p: [0, .035, 2.6], c: '#ffc6d6' }); for (const x of [-.82, .82]) { r.draw(r.disc, { p: [x, .07, 2.7], s: 1.35, c: '#ff9dbb' }); r.draw(r.disc, { p: [x, .075, 2.7], s: 1.1, c: '#fff0f5' }); } // tapis des lanceurs
    for (let i = 0; i < 24; i++) r.draw(r.box, { p: [-2.4 + i * .209, .03, 4.42], s: [.07, .04, .3], c: '#fff4e2' });
  });
  const linge = () => R.bake('ma-chat', r => { // chat couché sur la machine
    rond(r, [0, .3, 0], [1.1, .62, .7], '#ff9d4a'); rond(r, [.5, .5, .16], [.56, .5, .5], '#ffb066'); for (const k of [-1, 1]) r.draw(r.cone, { p: [.5 + k * .17, .77, .12], r: [0, 0, -k * .25], s: [.2, .26, .14], c: '#ff9d4a' }); rond(r, [.5, .42, .4], [.2, .14, .1], '#fff4e6'); rond(r, [.5, .47, .44], [.07, .05, .05], '#e0405c'); for (let i = 0; i < 3; i++) rond(r, [-.25 + i * .2, .56, 0], [.09, .16, .5], '#e67c25');
  });
  function pan(b, i) {
    const T = K.T, k = tremble[i] = ease(tremble[i], 0, last.dt || .016, .16), s = b.r / 1.02, sq = 1 + Math.sin(k * 14) * k * .16; if (i) { const a = back((K.t - B.petitT) / .5); if (a <= 0) return; b = { ...b, x: b.x }; }
    R.push({ p: [b.x, b.y, b.z], r: [0, clamp(b.v * .06, -.25, .25), clamp(-b.v * .05, -.16, .16) + Math.sin(T * 30) * k * .04], s: [s / Math.sqrt(sq), .93 * sq, s / Math.sqrt(sq)] });
    if (i) { R.draw(R.cyl, { p: [0, -.02, 0], s: [2.5, .2, 2.5], c: '#4b4660' }); R.draw(R.ring, { p: [0, .06, 0], s: [2.56, .8, 2.56], c: '#ff5cf0', glow: .6 }); R.draw(R.ball, { p: [0, .04, 1.2], s: .16, c: '#8dffb0', glow: 1 }); } // sur un aspirateur robot
    else for (const q of [-1, 1]) { const f = Math.sin(T * 16) * Math.min(1, Math.abs(b.v)) * .22; R.draw(R.ball, { p: [q * .42, -.02 + Math.max(0, f * q) * .4, .2 + f * q], s: [.44, .26, .62], c: '#8a5629' }); }
    R.draw(osier(), i ? { c: '#ffc9f5' } : {}); dedans[i].forEach(([c, a, d], j) => R.draw(boule(), { p: [Math.cos(a) * d, .52 + j * .035, Math.sin(a) * d], r: [a, a * 2, 0], s: .56, c }));
    const cligne = Math.sin(T * 1.7 + i * 2) > .97 ? .1 : 1, ou = k > .25 ? 1.35 : 1; for (const q of [-1, 1]) { R.draw(R.ball, { p: [q * .34, .62, 1.06], s: [.36 * ou, .42 * cligne * ou, .2], c: '#ffffff' }); R.draw(R.ball, { p: [q * .33 + clamp(b.v * .05, -.07, .07), .62, 1.15], s: [.19, .24 * cligne, .12], c: '#2b1830' }); }
    R.draw(R.ball, { p: [0, .32, 1.05], s: k > .25 ? [.3, .3, .14] : [.36, .08, .12], c: '#8c2f4a' }); R.pop();
  }
  const route = (o, x, z, k, tf) => { const y0 = 1.55, vy = (PA.haut - y0 + PA.g * tf * tf / 2) / tf, s = k * tf; return [lerp(o.x + .3 * Math.sign(-o.x), x, k), y0 + vy * s - PA.g * s * s / 2, lerp(o.z - .35, z, k)]; };
  function joueur(o, vise) {
    const S = o === M || o === O ? .8 : .72, or = o === M ? B.or[n] : o === O ? B.or[P?.n || 0] : false, pret = o === M ? K.t >= ready : o.go < .25; o.go = ease(o.go, 0, last.dt || .016, .13); o.joie -= last.dt || 0;
    const an = vise ? clamp((vise.x - o.x) * .12, -.3, .3) : 0, h = o.joie > 0 ? Math.abs(Math.sin(o.joie * 9)) * .22 : 0;
    K.perso(o.w, { p: [o.x, h, o.z], ry: Math.PI + Math.sign(o.x) * .55 - an * 2, s: S, pose: o.joie > 0 || o.go > .3 ? 'up' : undefined, tilt: [vise ? -.12 : o.go * .3, an], sq: vise ? .93 : 1 + o.go * .08 });
    if (pret && !K.top && K.t < PA.play) R.draw(boule(), { p: [o.x + .34 * Math.sign(-o.x), 1.22 * S / .8 + (vise ? .12 : Math.sin(K.T * 4) * .03), o.z - .2], r: [K.T * (vise ? 5 : 1), K.T, 0], s: or ? .42 : .36, c: coul(o.w, or), glow: or ? .35 : .05 });
  }
  return {
    frame(dt, t, run) {
      last.dt = dt; K.tic(dt, t, run); const v = K.reprend(t); if (v && !n) { [sc, n] = v; }
      if (K.on && sc) K.garde([sc, n]);
      if (P) for (const [i, at, x, z] of P.l) if (i >= lui) { lui = i + 1; if (t - at < 1.2) { const q = { t: at, x: x / 100, z: z / 100 }; part(O, q, B.or[i], lancer(B, at, O.x, q.x, q.z, B.or[i])); } }
      for (const o of crew) while (o.i < o.B.tirs.length && o.B.tirs[o.i].t <= t) { const q = o.B.tirs[o.i++]; if (t - q.t < 1) part(o, q, false, q); }
      if (t >= PA.play + 1.2) fini = true; if (!K.on && t >= PA.play) drag = null;
      const S = [[me, sc], [ot, P?.sc ?? 0], ...crew.map(o => [o.w, o.B.at(t)])]; for (const [w, k] of S) K.score(w, k);
      if (K.pret(t, P?.f && fini)) K.verdict(S);
      K.hint(K.top || t >= PA.play ? '' : t < 0 ? [AMB_P[B.amb], REG_P[B.regle]].filter(Boolean).join('\n') : !n ? 'Glisse vers le haut pour lancer !' : t > B.petitT && t < B.petitT + 3 ? 'Petit panier : points doubles !' : B.or[n] ? 'Dorée : points triples !' : '');
      if (!R) return;
      const D = K.recul(1.6) + 1, vise = drag && visee(drag.dx, drag.dy), fin = !!K.top;
      R.cam = { pos: [M.x * .18, 5.1, PA.dep + D * .86], look: [M.x * .1, 1.62, -1.6], fov: 50, near: .5, far: 60 };
      Object.assign(R.env, { sky: [.72, .72, .88], ground: [.46, .42, .54], sun: [.56, .52, .44], dir: [-.4, 1, .6], fog: '#b8f0e8', near: 26, far: 60, bg: ['#8edfd6', '#c9f5ee'], shadow: 7, at: [0, 0, -1.5], ...[{}, { sky: [.84, .68, .74], ground: [.52, .38, .46], sun: [.66, .44, .3], dir: [.7, .9, .6] }, { sky: [.5, .46, .74], ground: [.3, .22, .44], sun: [.56 + .16 * Math.sin(K.T * 2), .46, .56 + .16 * Math.cos(K.T * 2.6)], dir: [Math.sin(K.T) * .5, 1, .5] }][B.amb] });
      R.begin(); R.draw(decor());
      for (const [i, x] of [-2.75, -.95].entries()) { R.push({ p: [x, .85, -5.7], r: [0, 0, K.T * (i ? 3 : -4.5)] }); for (let j = 0; j < 3; j++) { const a = j * 2.1; R.draw(R.ball, { p: [Math.cos(a) * .24, Math.sin(a) * .24, 0], s: [.42, .3, .08], c: CONF[j + i], shadow: false }); } R.pop(); }
      if (B.amb === 2) { R.draw(R.ball, { p: [0, 4.9, -3.4], s: .95, c: '#e9e4ff', glow: .35, shadow: false }); for (let i = 0; i < 12; i++) { const a = K.T * .7 + i * .52, z = -4 + 3.6 * Math.sin(a * 1.7 + i); R.draw(R.disc, { p: [2.6 * Math.cos(a + i), .07 + i * .002, z], s: .7, c: CONF[i % 5], a: .55, glow: .9 }); } for (let i = 0; i < 10; i++) { const a = K.T * 1.5 + i * .63; if (Math.cos(a) > 0) R.draw(R.box, { p: [.46 * Math.sin(a), 4.9 + ((i * 7) % 5 - 2) * .14, -3.4 + .46 * Math.cos(a)], r: a, s: [.12, .12, .03], c: CONF[i % 5], glow: .9, shadow: false }); } }
      chat = ease(chat, tremble[1] > .5 || serie > 3 ? 1 : 0, dt, .15); R.draw(linge(), { p: [-2.75, 1.95 + chat * Math.abs(Math.sin(K.T * 9)) * .2, -6.3], s: [1, 1 + Math.sin(K.T * 2) * .03, 1] }); for (const k of [-1, 1]) R.draw(R.ball, { p: [-2.25 + k * .13, 2.5 + chat * Math.abs(Math.sin(K.T * 9)) * .2, -5.88], s: [.1, .02 + chat * .13, .05], c: '#2b1830', shadow: false });
      for (let i = 0; i < 9; i++) { const x = -4 + i, y = 5.5 - Math.sin((i + .5) / 9 * Math.PI) * .5, w = Math.sin(K.T * 1.6 + i) * .12; R.push({ p: [x, y, -5.6], r: [0, 0, w] }); R.draw(R.rbox(.3, .74, .12, .06), { p: [0, -.4, 0], c: CONF[i % 5] }); R.draw(R.rbox(.52, .28, .12, .06), { p: [.11, -.78, 0], c: CONF[i % 5] }); R.draw(R.box, { p: [0, -.02, 0], s: [.1, .18, .14], c: '#fff4e2' }); R.pop(); if (i < 8) { const y2 = 5.5 - Math.sin((i + 1.5) / 9 * Math.PI) * .5; R.draw(R.cyl, { p: [x + .5, (y + y2) / 2, -5.6], r: [0, 0, Math.PI / 2 + Math.atan2(y2 - y, 1)], s: [.035, 1.02, .035], c: '#7a6a90' }); } }
      const G = panierA(B, t), Q = petitA(B, t); pan(G, 0); if (Q) pan(Q, 1);
      if (!fin) { R.draw(R.disc, { p: [G.x, .09, G.z], s: 2.1, c: '#3a2a66', a: .2 }); }
      joueur(O, P?.d ? { x: P.d[0] / 100 } : null); for (const o of crew) joueur(o); joueur(M, vise);
      if (vise && (t < PA.play)) { // trajectoire prévue
        const tf = .5 + .05 * dist(vise.x - M.x, vise.z - PA.dep); for (let i = 1; i < 15; i++) { const k = (i + (K.T * 3) % 1) / 15; R.draw(R.ball, { p: route(M, vise.x, vise.z, k, tf), s: .2 - k * .07, c: '#ffffff', glow: .9, a: 1 - k * .55, shadow: false }); }
        R.draw(R.ring, { p: [vise.x, .1, vise.z], s: [.8, .3, .8], c: '#ffffff', a: .55, glow: .8 });
      } else if (!n && t < 5 && !drag) { const k = (K.T * .8) % 1; R.sprite(R.emoji('👆'), { p: [M.x + .1, .6 + k * 2.6, PA.dep + .6 - k], s: .9, a: Math.sin(k * Math.PI), bias: 60 }); }
      for (let i = vols.length; i--;) {
        const q = vols[i], k = (t - q.t) / q.tf; if (k >= 1 || k < 0) { if (k >= 1) vols.splice(i, 1); continue; }
        const p = route({ x: q.x0, z: q.z0 }, q.x, q.z, k, q.tf); R.draw(boule(), { p, r: [t * 13, 0, t * 9], s: q.or ? .48 : .42, c: coul(q.w, q.or), glow: q.or ? .4 : .05 }); R.draw(R.disc, { p: [p[0], .1, p[2]], s: .5, c: '#3a2a66', a: .25 });
        if (q.or && Math.random() < dt * 30) K.burst(p, 1, '#ffe27a', { f: 'star', v: .5, up: .5, g: 2, s: .16, life: .4 });
      }
      for (let i = sol.length; i--;) {
        const q = sol[i]; q.l -= dt; if (q.l <= 0) { sol.splice(i, 1); continue; } q.v[1] -= PA.g * dt; for (let k = 0; k < 3; k++) q.p[k] += q.v[k] * dt;
        if (q.p[2] < -6.7) { q.p[2] = -6.7; q.v[2] = Math.abs(q.v[2]) * .3; } if (q.p[1] < .24) { if (q.v[1] < -2 && q.moi) stage.sfx('land', .3); q.p[1] = .24; q.v[1] *= -.35; q.v[0] *= .6; q.v[2] *= .6; } q.r += dist(q.v[0], q.v[2]) * dt * 3;
        R.draw(boule(), { p: q.p, r: [q.r, q.r * .4, 0], s: .42 * Math.min(1, q.l * 3), c: q.c });
      }
      if (fin && Math.random() < dt * 14) for (const o of [M, O, ...crew]) if (K.top.includes(o.w)) K.fete([o.x + rnd(-.7, .7), 3, o.z], 2);
      K.fx(dt); R.end();
    },
    state: () => ({ sc, n, l: last.map(x => x), d: drag && visee(drag.dx, drag.dy) ? [e2(visee(drag.dx, drag.dy).x)] : 0, f: fini ? 1 : 0 }),
    recv(p) { P = p; }, event() {}, dispose: K.dispose, score: () => sc, done: () => K.t >= PA.play + FIN, label: pts,
  };
}

/* ================================================================ 3. Tartes à la crème
   Trois tapis roulants à trois profondeurs. Tout avance selon une seule fonction du temps par tapis : on sait donc ce qu'il y aura là où la tarte arrivera. */
const TA = { play: 30, rails: [{ z: -1.2, y: 1.45, X: 2.5, tf: .52 }, { z: -3.9, y: 3.1, X: 3.05, tf: .68 }, { z: -6.6, y: 4.8, X: 3.6, tf: .85 }] };
const CIB = { cible: [10, .5], clown: [15, .5], monstre: [20, .48], canard: [25, .48], etoile: [40, .4], mamie: [-20, .42], chat: [-15, .36] }, gentil = k => k === 'mamie' || k === 'chat';
/** Le stand du jour : règle (0 classique, 1 bal des mamies, 2 mare aux canards, 3 nuit des étoiles, 4 tapis fous qui repartent en arrière), heure, vitesses et contenu des trois tapis. */
const stand = memo(seed => {
  const r = rng(seed + '|tartes'), V = { regle: Math.floor(r() * 5), heure: Math.floor(r() * 3), rails: [] }, vif = .8 + r() * .45, fous = V.regle === 4;
  for (let l = 0; l < 3; l++) {
    const v0 = Math.min(2.1, vif * (.95 + l * .3) * (.65 + r() * .75)) * (fous ? .62 : 1), v1 = Math.min(2.7, v0 * (1.05 + r() * .5)), w = .7 + r() * 1.3, amp = fous ? (1.4 + r() * .5) * v1 / w : r() * .6 * v0 / w, f = r() * TAU, dir = r() < .5 ? -1 : 1, serre = 1.35 + r() * .6, L = [];
    const S = t => { t = Math.max(-3, t); return v0 * t + (v1 - v0) * t * t / 60 + amp * (Math.sin(w * t + f) - Math.sin(f)); }, X = TA.rails[l].X, G = { S, dir, L, X };
    const P = { cible: .5 + r(), clown: .3 + r(), monstre: .3 + r(), canard: V.regle === 2 ? 4 : r() * (.3 + l * .5), etoile: V.regle === 3 ? 1.1 : .1 + r() * .2, mamie: V.regle === 1 ? 1.5 : .2 + r() * .4, chat: V.regle === 1 ? .8 : .1 + r() * .4 }, tot = Object.values(P).reduce((a, b) => a + b, 0); let d = -X - 1 - amp * 2 + r() * serre, fin = S(34) + X + 1 + amp * 2, mal = 0;
    while (d < fin) { // jamais plus de deux gentils à la suite
      let q = r() * tot, k = 'cible'; for (const n in P) { q -= P[n]; if (q <= 0) { k = n; break; } } if (gentil(k) && ++mal > 2) k = ['cible', 'clown', 'monstre'][Math.floor(r() * 3)]; if (!gentil(k)) mal = 0;
      L.push({ d, k, ph: r() * TAU, n: CIB[k][0] + (gentil(k) ? 0 : l * 5) }); d += serre * (.92 + r() * .6);
    }
    V.rails.push(G);
  }
  return V;
});
const REG_T = ['', '👵 Bal des mamies', '🦆 Mare aux canards', '⭐ Pluie d\'étoiles', '🔁 Tapis fous'], HEU_T = ['🎡 Fête de nuit', '🌇 Fête au crépuscule', '🎈 Fête en plein jour'];
const ou = (G, q, t) => G.dir * (G.S(t) - q.d);
/** Ce que touche une tarte qui arrive en x sur le tapis l à l'heure t : { i, q, d } ou null. libre(l, i) dit si la cible est encore debout. */
function touche(V, l, x, t, libre) { const G = V.rails[l]; let b = null; G.L.forEach((q, i) => { const X = ou(G, q, t), d = Math.abs(X - x); if (d < CIB[q.k][1] + (gentil(q.k) ? -.04 : .12) && Math.abs(X) < G.X && (!b || d < b.d) && libre(l, i)) b = { i, q, d }; }); return b; }
const gainT = b => (b.q.n < 0 ? b.q.n : b.q.n + Math.round(5 * clamp(1 - b.d / .5, 0, 1)));
const tartesBot = memo((seed, level, w) => {
  const r = rng(`${seed}|tartes|${w}|${level}`), V = stand(seed), pris = new Set(), libre = (l, i) => !pris.has(l * 1000 + i), gains = [], tirs = []; let t = .5 + r() * .7;
  for (let i = 0; t < TA.play; i++) {
    let best = null; V.rails.forEach((G, l) => { const tf = TA.rails[l].tf, v = G.dir * (G.S(t) - G.S(t - .1)) / .1; G.L.forEach((q, j) => { const x = ou(G, q, t) + v * tf; if (gentil(q.k) || !libre(l, j) || Math.abs(ou(G, q, t)) > G.X || Math.abs(x) > G.X - .3) return; const s = q.n * (.35 + r() * [1.2, 1, .8][level]); if (!best || s > best.s) best = { s, l, x }; }); });
    if (!best) { t += .2; continue; }
    const { l } = best, x = best.x + clamp(gauss(r), -2.3, 2.3) * [.5, .4, .32][level], at = t + TA.rails[l].tf, b = touche(V, l, x, at, libre); tirs.push({ i, t, l, x, b });
    if (b) { if (b.q.n > 0) pris.add(l * 1000 + b.i); gains.push([at, gainT(b)]); } t += [1.3, 1.12, 1][level] * (.75 + r() * .5);
  }
  return robot(gains, { tirs });
});

function tartes(stage, { seed, bots = [] }) {
  const K = kit(stage, 'tartes', seed, TA.play, bots, true), { R, me, ot } = K, V = stand(seed), serre = bots.length > 0, qui = (w, x, z = 1.2, S = .8) => ({ w, x, z, S, go: 0, joie: 0, honte: 0 });
  const M = qui(me, serre ? -.5 : -.8, 1.1, serre ? .7 : .8), O = qui(ot, serre ? .5 : .8, 1.1, serre ? .7 : .8), crew = bots.map(({ w, level }, i) => ({ ...qui(w, i ? 1.42 : -1.42, .95, .6), B: tartesBot(seed, level, w), i: 0 }));
  const mort = new Map(), creme = new Map(), fache = new Map(), vols = [], taches = [], cle = (l, i) => l * 1000 + i, libre = (l, i) => !mort.has(cle(l, i)); let sc = 0, n = 0, ready = 0, P = null, lui = 0, fini = false, last = [], bons = 0, viseur = null, dt0 = .016;
  function part(o, t, l, x, fn) { o.go = 1; o.dir = x; vols.push({ w: o.w, x0: o.x + .3 * o.S, z0: o.z - .3, y0: 1.5 * o.S, t, l, x }); K.quand(t + TA.rails[l].tf, fn); }
  function splash(o, l, x, gros) { const g = TA.rails[l], p = [x, g.y, g.z + .3]; K.burst(p, gros ? 11 : 5, ['#ffffff', '#fff6e2', TEAM[o.w].l], { v: 2.6, up: 3.4, s: .24, glow: .4 }); K.wave(p, 1.7, '#ffffff', .35, Math.PI / 2); }
  function tire(l, x) {
    if (!K.on) return; if (K.t < ready) return K.quand(ready, () => tire(l, x));
    const t = K.t, at = t + TA.rails[l].tf; ready = t + .34; stage.sfx('whoosh', .5); buzz(6); viseur = { l, x, a: K.T };
    last = [...last.slice(-3), [n++, Math.round(t * 1000) / 1000, l, e2(x)]]; stage.push();
    part(M, t, l, x, () => {
      const b = touche(V, l, x, at, libre), g = TA.rails[l], p = [x, g.y + .7, g.z + .4]; splash(M, l, x, b);
      if (!b) { taches.push({ p: [x, g.y + rnd(-.1, .1), g.z - .55], k: 1, w: me }); if (taches.length > 14) taches.shift(); stage.sfx('land', .35); bons = 0; return; }
      const v = gainT(b); sc = plus(sc, v); K.garde([sc, n], true); creme.set(cle(l, b.i), me);
      if (v < 0) { fache.set(cle(l, b.i), K.T); K.pop(`${b.q.k === 'chat' ? 'Miaou !!' : 'Malpoli !'} −${-v}`, p, '#ff7d90', 30); stage.sfx('bad'); stage.shake(); buzz([40, 40, 80]); bons = 0; M.honte = 1.2; }
      else { mort.set(cle(l, b.i), K.T); stage.send('h', [l, b.i]); bons++; const top = b.q.k === 'etoile', plein = b.d < .13; K.pop(`${plein ? 'En plein dans le mille ! ' : ''}+${v}`, p, top ? '#ffe14a' : plein ? '#8dffb0' : '#ffffff', top ? 36 : plein ? 22 : 27); stage.sfx(top ? 'star' : 'hit', .9); if (!top) stage.sfx('coin', .35); buzz(top ? [15, 40, 25] : 14); if (top) K.fete(p, 12); if (bons % 5 === 0) { M.joie = 1; stage.flash(`${bons} d'affilée !`, 800); } }
    });
  }
  K.listen('pointerdown', e => {
    if (K.isBtn(e) || !K.on || !R) return; const b = stage.root.getBoundingClientRect(), X = e.clientX - b.left, Y = e.clientY - b.top; let l = 0, d = 1e9;
    TA.rails.forEach((g, i) => { const a = Math.abs(R.project([0, g.y, g.z]).y - Y); if (a < d) { d = a; l = i; } }); const g = TA.rails[l], a = R.project([0, g.y, g.z]).x, c = R.project([1, g.y, g.z]).x; tire(l, clamp((X - a) / (c - a), -g.X, g.X));
  });

  const TETE = { // dessins d'environ 1 de haut, centrés, tournés vers nous
    cible(r) { [['#ffffff', 1.02], ['#ff3b5c', .92], ['#ffffff', .68], ['#ff3b5c', .44], ['#ffd23f', .2]].forEach(([c, s], i) => r.draw(r.cyl, { p: [0, 0, i * .025], r: [Math.PI / 2, 0, 0], s: [s, .12, s], c })); },
    clown(r) { rond(r, [0, 0, 0], [.82, .9, .7], '#ffe3cf'); for (const k of [-1, 1]) { for (let i = 0; i < 3; i++) rond(r, [k * (.42 + i * .03), .2 - i * .18, -.05], .32, i % 2 ? '#ff8a2b' : '#ff6a1f'); rond(r, [k * .19, .02, .3], [.16, .1, .1], '#ff9dbb'); } yeux(r, .16, .15, .3, .2); rond(r, [0, .02, .38], .21, '#ff2e4a'); rond(r, [0, -.2, .27], [.46, .2, .14], '#e0304c'); rond(r, [0, -.18, .32], [.34, .08, .1], '#ffffff'); r.draw(r.cone, { p: [.05, .58, 0], r: [0, 0, -.15], s: [.36, .46, .36], c: '#7c5cff' }); rond(r, [.09, .8, 0], .14, '#ffd23f'); },
    monstre(r) { rond(r, [0, -.02, 0], [.92, .9, .72], '#5ed06a'); for (const k of [-1, 1]) r.draw(r.cone, { p: [k * .3, .48, 0], r: [0, 0, -k * .4], s: [.18, .34, .18], c: '#fff0c4' }); rond(r, [0, .14, .28], [.42, .44, .22], '#ffffff'); rond(r, [.02, .13, .37], [.2, .24, .1], '#8a2be2'); rond(r, [.03, .14, .41], .09, '#1b1030'); rond(r, [0, -.23, .28], [.5, .17, .14], '#1f5a2c'); for (const x of [-.15, 0, .15]) r.draw(r.cone, { p: [x, -.19, .35], r: [Math.PI, 0, 0], s: [.1, .12, .06], c: '#ffffff' }); for (const [x, y] of [[-.33, -.1], [.36, .02], [.3, -.28]]) rond(r, [x, y, .2], .12, '#3fae50'); },
    canard(r) { rond(r, [-.04, -.14, 0], [.95, .56, .6], '#ffd23f'); rond(r, [.24, .2, .04], .5, '#ffdc5e'); rond(r, [.52, .14, .08], [.3, .12, .24], '#ff8a2b'); rond(r, [-.46, .02, 0], [.3, .2, .24], '#ffd23f'); rond(r, [-.1, -.1, .27], [.46, .3, .14], '#f2b41d'); rond(r, [.32, .27, .25], [.13, .15, .08], '#1b1030'); rond(r, [.34, .3, .28], .05, '#ffffff'); },
    etoile(r) { r.draw(r.star, { s: [1.05, 1.05, 1.1], c: '#ffd23f' }); yeux(r, .11, .06, .2, .12); rond(r, [0, -.09, .22], [.14, .05, .05], '#b45f06'); },
    mamie(r) { rond(r, [0, -.42, -.05], [.86, .5, .5], '#b18bff'); rond(r, [0, .04, 0], [.72, .76, .64], '#ffdcc2'); rond(r, [0, .3, -.06], [.82, .5, .66], '#e8e6f2'); rond(r, [0, .62, -.06], [.36, .34, .34], '#d8d5e8'); for (const k of [-1, 1]) { r.draw(r.ring, { p: [k * .16, .06, .33], r: [Math.PI / 2, 0, 0], s: [.29, .5, .29], c: '#e0405c' }); rond(r, [k * .16, .06, .31], [.1, .1, .06], '#1b1030'); rond(r, [k * .24, -.1, .26], [.16, .1, .08], '#ff9dbb'); } rond(r, [0, -.02, .34], .1, '#ffc9a8'); rond(r, [0, -.17, .29], [.24, .06, .06], '#c2405c'); for (let i = 0; i < 5; i++) rond(r, [-.2 + i * .1, -.33 - (i % 4 ? .04 : 0), .24], .09, '#ffffff'); },
    chat(r) { rond(r, [0, -.36, -.05], [.6, .5, .46], '#ff9d4a'); rond(r, [0, .06, 0], [.76, .66, .6], '#ffb066'); for (const k of [-1, 1]) { r.draw(r.cone, { p: [k * .25, .4, 0], r: [0, 0, -k * .2], s: [.26, .34, .16], c: '#ff9d4a' }); r.draw(r.cone, { p: [k * .25, .37, .05], r: [0, 0, -k * .2], s: [.14, .2, .1], c: '#ffb3c8' }); for (const y of [-.05, .02]) r.draw(r.box, { p: [k * .34, y, .24], r: [0, 0, k * (y * 4)], s: [.3, .018, .018], c: '#ffffff' }); } yeux(r, .15, .12, .26, .18, '#1f6b3a'); rond(r, [0, -.04, .3], [.24, .17, .12], '#fff4e6'); rond(r, [0, .02, .35], [.08, .06, .05], '#e0405c'); },
  };
  const tete = k => R.bake('ma-t-' + k, TETE[k]);
  const pate = () => R.bake('ma-tarte', r => { r.draw(r.cyl, { p: [0, 0, 0], s: [.92, .16, .92], c: '#d99a55' }); r.draw(r.ring, { p: [0, .06, 0], s: [1.04, .9, 1.04], c: '#c07a38' }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; rond(r, [Math.cos(a) * .24, .14, Math.sin(a) * .24], [.42, .3, .42], '#fffaf0'); } rond(r, [0, .3, 0], [.4, .32, .4], '#ffffff'); rond(r, [0, .5, 0], .2, '#ff2e4a'); });
  const baraque = () => R.bake('ma-stand', r => {
    r.draw(r.box, { p: [0, -.1, -2], s: [26, .2, 22], c: '#7a5a48' }); for (let i = 0; i < 12; i++) r.draw(r.box, { p: [0, .005, 2.8 - i * 1.1], s: [26, .02, .06], c: '#5f4437' });
    TA.rails.forEach((g, l) => { const [a, b] = [['#ff4d6d', '#fff4e2'], ['#2fb8c9', '#fff4e2'], ['#8b5cf6', '#ffe9a8']][l], N = 14, W = g.X * 2 + 3, h = g.y - .62 - (l ? TA.rails[l - 1].y - .9 : 0), y = g.y - .62 - h / 2;
      for (let i = 0; i < N; i++) { const x = (i - (N - 1) / 2) * W / N; r.draw(r.box, { p: [x, y, g.z + .32], s: [W / N, h, .14], c: i % 2 ? a : b }); rond(r, [x, g.y - .74, g.z + .38], [W / N, .34, .14], i % 2 ? b : a); }
      r.draw(r.box, { p: [0, g.y - .58, g.z + .1], s: [W, .1, .7], c: '#8a4b2a' }); r.draw(r.box, { p: [0, g.y + .1, g.z - .66], s: [W, 1.75, .1], c: ['#8a3a86', '#5a44a8', '#4456b8'][l] });
      for (const k of [-1, 1]) for (let i = 0; i < 4; i++) r.draw(r.cyl, { p: [k * (g.X + .12 + i * .3), g.y + .2, g.z + .34 + (i % 2) * .1], s: [.34, 1.9, .3], c: i % 2 ? '#c9254b' : '#e8384f' }); }); // rideaux des coulisses
    for (const k of [-1, 1]) { r.draw(r.cyl, { p: [k * 3.9, 4, -2], s: [.3, 8.4, .3], c: '#fff4e2' }); for (let i = 0; i < 7; i++) r.draw(r.cyl, { p: [k * 3.9, .5 + i * 1.2, -2], r: [.35, 0, 0], s: [.33, .3, .33], c: '#ff4d6d' }); }
    r.draw(r.rbox(5.4, .3, 1, .1), { p: [0, .62, .1], c: '#c98352' }); r.draw(r.box, { p: [0, .3, .3], s: [5.2, .6, .5], c: '#ffd23f' }); for (let i = 0; i < 9; i++) r.draw(r.box, { p: [-2.4 + i * .6, .3, .56], s: [.3, .6, .02], c: '#ff9d1f' });
  });
  const roue = () => R.bake('ma-roue', r => { for (let i = 0; i < 36; i++) for (const q of [5, 4.3]) { const a = i / 36 * TAU; r.draw(r.box, { p: [Math.cos(a) * q, Math.sin(a) * q, 0], r: [0, 0, a], s: [.13, q * TAU / 35, .13], c: i % 2 ? '#ff5cb0' : '#ffd23f' }); } for (let i = 0; i < 6; i++) r.draw(r.box, { r: [0, 0, i / 6 * Math.PI], s: [10, .09, .09], c: '#c9b6ff' }); r.draw(r.ball, { s: [1.1, 1.1, .5], c: '#ffd23f' }); });
  const toile = () => R.bake('ma-toile', r => { for (let i = 0; i < 16; i++) { const x = (i - 7.5) * .62, c = i % 2 ? '#fff4e2' : '#ff4d6d'; r.draw(r.box, { p: [x, 7.95, -3.4], r: [.3, 0, 0], s: [.62, .12, 3.6], c }); rond(r, [x, 7.32, -1.75], [.62, .72, .12], c); } });
  return {
    frame(dt, t, run) {
      dt0 = dt; K.tic(dt, t, run); const v = K.reprend(t); if (v && !n) [sc, n] = v; if (K.on && n) K.garde([sc, n]);
      if (P) for (const [i, at, l, x] of P.l) if (i >= lui) { lui = i + 1; if (t - at < 1.2) part(O, at, l, x / 100, () => splash(O, l, x / 100)); }
      for (const o of crew) while (o.i < o.B.tirs.length && o.B.tirs[o.i].t <= t) { const q = o.B.tirs[o.i++]; if (t - q.t < 1) part(o, q.t, q.l, q.x, () => { splash(o, q.l, q.x); if (q.b) { const g = TA.rails[q.l], n = gainT(q.b); creme.set(cle(q.l, q.b.i), o.w); K.pop(n < 0 ? '−' + -n : '+' + n, [q.x, g.y + .6, g.z], TEAM[o.w].l, 17); } }); }
      if (t >= TA.play + 1.1) fini = true;
      const S = [[me, sc], [ot, P?.sc ?? 0], ...crew.map(o => [o.w, o.B.at(t)])]; for (const [w, k] of S) K.score(w, k); if (K.pret(t, P?.f && fini)) K.verdict(S);
      K.hint(K.top || t >= TA.play ? '' : t < 0 ? [HEU_T[V.heure], REG_T[V.regle]].filter(Boolean).join('\n') : n < 2 ? 'Touche un peu devant la cible !' : t < 9 && t > 5 ? 'Pas les mamies ni les chats !' : '');
      if (!R) return;
      const T = K.T, D = K.recul(2.3), cz = -1.2 + D; R.cam = { pos: [Math.sin(T * .3) * .1, 3.9, cz], look: [0, 3.2, -2.5], fov: 50, near: 1, far: 90 };
      Object.assign(R.env, [{ sky: [.6, .54, .86], ground: [.42, .3, .46], sun: [.7, .58, .44], fog: '#1d1748', bg: ['#0d0b2e', '#4a2a7a'] }, { sky: [.78, .6, .7], ground: [.5, .34, .4], sun: [.72, .5, .32], fog: '#ff9d7a', bg: ['#5a3a9a', '#ffa06a'] }, { sky: [.72, .76, .88], ground: [.5, .44, .44], sun: [.62, .58, .48], fog: '#bfe8ff', bg: ['#4fb4ff', '#d8f3ff'] }][V.heure], { dir: [.35, .8, 1], near: 30, far: 90, shadow: 7.5, at: [0, 3, -3] });
      R.begin(); const nuit = V.heure !== 2;
      R.push({ p: [1.6, 10.6, -24], r: [0, 0, T * .16] }); R.draw(roue(), { glow: nuit ? .75 : .1, shadow: false }); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; R.push({ p: [Math.cos(a) * 5, Math.sin(a) * 5, .3], r: [0, 0, -T * .16 + Math.sin(T * 1.4 + i) * .12] }); R.draw(R.rbox(.9, .75, .7, .2), { p: [0, -.5, 0], c: CONF[i % 5], glow: nuit ? .6 : .1, shadow: false }); R.draw(R.ball, { p: [0, -.02, .2], s: .24, c: '#fff6c2', glow: 1, shadow: false }); R.pop(); } R.pop();
      if (V.heure === 2) for (let i = 0; i < 4; i++) R.draw(R.ball, { p: [-3.2 + i * 2.1, 9.6 + Math.sin(T * .8 + i) * .3 + (i % 2) * 1.1, -9], s: [.8, 1, .8], c: CONF[i], shadow: false }); else for (let i = 0; i < 14; i++) R.draw(R.ball, { p: [-9 + (i * 4.7) % 18, 9 + (i * 3.1) % 9, -30], s: .09 + .05 * Math.sin(T * 3 + i), c: '#ffffff', glow: 1, shadow: false });
      R.draw(baraque()); R.draw(toile(), { shadow: false }); R.sprite(R.text('TARTES !', { color: '#ffe14a', stroke: '#c9254b' }), { p: [0, 6.45, -6.9], s: 1.15, rot: Math.sin(T * 1.5) * .03 });
      for (let i = 0; i < 15; i++) R.draw(R.ball, { p: [(i - 7) * .62, 7.02, -1.6], s: .2, c: (i + Math.floor(T * 4)) % 3 ? '#ffb52e' : '#fff6c2', glow: (i + Math.floor(T * 4)) % 3 ? .45 : 1, shadow: false });
      for (const q of taches) { q.k -= dt * .22; if (q.k > 0) { R.draw(R.ball, { p: q.p, s: [.7 * Math.min(1, q.k * 3), .6 * Math.min(1, q.k * 3), .08], c: '#fffaf0', shadow: false }); } }
      V.rails.forEach((G, l) => {
        const g = TA.rails[l]; G.L.forEach((q, i) => {
          const x = ou(G, q, t); if (Math.abs(x) > G.X + .5) return; const c = cle(l, i), m = mort.get(c), a = m === undefined ? 0 : (T - m) / .45; if (a >= 1) return;
          const f = fache.has(c) ? Math.max(0, 1 - (T - fache.get(c)) / 1.4) : 0, y = g.y + Math.abs(Math.sin(T * 5 + q.ph)) * (q.k === 'cible' ? 0 : .07) + f * Math.abs(Math.sin(T * 16)) * .2, sens = Math.sign(G.dir * (G.S(t + .05) - G.S(t))) || 1;
          R.push({ p: [x, y - .6, g.z], r: [-a * a * 1.7, 0, Math.sin(T * 3.4 + q.ph) * .08 + f * Math.sin(T * 40) * .12] }); R.draw(R.cyl, { p: [0, .1, -.05], s: [.09, .5, .09], c: '#fff4e2' });
          R.draw(tete(q.k), { p: [0, .6, 0], r: q.k === 'canard' ? [0, sens < 0 ? Math.PI : 0, 0] : q.k === 'etoile' ? [0, Math.sin(T * 3 + q.ph) * .6, 0] : 0, s: 1 - a * .3, glow: q.k === 'etoile' ? .35 : 0, c: f > 0 ? mix('#ffffff', '#ff6b6b', f * .8) : '#ffffff' });
          if (gentil(q.k)) R.draw(R.ring, { p: [0, 1.22, 0], r: [.5, 0, 0], s: [.5, .5, .5], c: '#ffe27a', glow: .7, shadow: false }); // auréole : à épargner
          const w = creme.get(c); if (w) { rond(R, [0, .62, .42], [.72, .6, .2], '#ffffff', { glow: .2 }); rond(R, [.16, .4, .42], [.24, .42, .16], '#ffffff', { glow: .2 }); rond(R, [-.18, .78, .46], .2, TEAM[w].l); } R.pop();
        });
      });
      if (viseur && T - viseur.a < .8) { const g = TA.rails[viseur.l], k = (T - viseur.a) / .8, s = 1.25 - k * .35; R.draw(R.ring, { p: [viseur.x, g.y, g.z + .7], r: [Math.PI / 2, 0, 0], s: [s, .4, s], c: '#ffffff', a: 1 - k * k, glow: 1 }); }
      for (let i = 0; i < 4; i++) R.draw(pate(), { p: [-2.1 + i * 1.4, .86, .02], s: .5 });
      for (const o of [...crew, O, M]) { o.go = ease(o.go, 0, dt, .14); o.joie -= dt; o.honte -= dt; const h = o.joie > 0 ? Math.abs(Math.sin(o.joie * 9)) * .2 : 0, a = clamp((o.dir || 0) * .12, -.35, .35); K.perso(o.w, { p: [o.x, h, o.z], ry: Math.PI - a - Math.sign(o.x) * .3, s: o.S, pose: o.go > .3 || o.joie > 0 ? 'up' : undefined, tilt: [o.go * .3, 0], sq: 1 + o.go * .08 - (o.honte > 0 ? .1 : 0) }); if (o.go < .3 && !K.top && t < TA.play) R.draw(pate(), { p: [o.x + .4 * o.S, 1.28 * o.S + Math.sin(T * 5) * .02, o.z - .15], r: [.3, 0, -.1], s: .44 * o.S }); if (o.honte > 0) R.sprite(R.emoji('🙈'), { p: [o.x + .45, 1.8 * o.S + .2, o.z], s: .42, bias: 3 }); }
      for (let i = vols.length; i--;) { const q = vols[i], g = TA.rails[q.l], k = (t - q.t) / g.tf; if (k >= 1 || k < 0) { if (k >= 1) vols.splice(i, 1); continue; } R.draw(pate(), { p: [lerp(q.x0, q.x, k), lerp(q.y0, g.y, k) + Math.sin(k * Math.PI) * (.7 + q.l * .3), lerp(q.z0, g.z + .3, k)], r: [k * 1.45, t * 9, 0], s: .58, c: mix('#ffffff', TEAM[q.w].l, q.w === me ? 0 : .5) }); }
      if (K.top && Math.random() < dt * 14) for (const o of [M, O, ...crew]) if (K.top.includes(o.w)) K.fete([o.x + rnd(-.6, .6), 2.4, o.z], 2);
      K.fx(dt); R.end();
    },
    state: () => ({ sc, l: last, f: fini ? 1 : 0 }), recv(p) { P = p; },
    event(type, d) { if (type !== 'h' || !V.rails[d[0]]?.L[d[1]]) return; const c = cle(d[0], d[1]); creme.set(c, ot); if (!mort.has(c)) mort.set(c, K.T); const G = V.rails[d[0]], g = TA.rails[d[0]], q = G.L[d[1]]; K.pop('+' + q.n, [ou(G, q, K.t), g.y + .6, g.z], TEAM[ot].l, 19); },
    dispose: K.dispose, score: () => sc, done: () => K.t >= TA.play + FIN, label: pts,
  };
}

/* ================================================================ 4. La pêche miraculeuse
   L'hameçon plonge tout droit dans la direction où il pendait et remonte avec la première chose touchée. Chacun a ses poissons (les mêmes, tirés de la graine). */
const PE = { play: 31, px: 0, py: 1.15, fond: -8.7, bord: 3, L: 9.6 };
//            points, demi-longueur, demi-hauteur, vitesse de remontée, vitesse de nage
const ESP = { sardine: [10, .36, .19, 8.5, 1.5], clown: [18, .42, .27, 7.4, 1.15], globe: [28, .46, .44, 5.8, .75], thon: [46, .78, .4, 4.2, .95], dore: [90, .42, .27, 8, 2], botte: [-12, .36, .42, 5.2, .3], boite: [-7, .28, .32, 8, .4], requin: [-15, 1.15, .42, 12, 1.5] }, NOM = { sardine: 'Sardine', clown: 'Poisson-clown', globe: 'Poisson-globe', thon: 'Gros thon', dore: 'POISSON D\'OR', botte: 'Une botte…', boite: 'Une conserve…', requin: 'CROC ! Un requin' };
/** L'étang du jour : règle (0 classique, 1 banc de sardines, 2 décharge et trésors, 3 un requin rôde), heure, balancement de l'hameçon, et tous les poissons. */
const etang = memo(seed => {
  const r = rng(seed + '|peche'), V = { regle: Math.floor(r() * 4), heure: Math.floor(r() * 3), am: .78 + r() * .3, w: 1.5 + r() * .9, vit: 7.5 + r() * 2.5, dir: r() < .5 ? -1 : 1, F: [] }, N = 11 + Math.floor(r() * 6), nerf = .75 + r() * .6;
  const add = (k, y, v, L = PE.L, ph = r() * L, dir = r() < .5 ? -1 : 1, A = r() * .35) => V.F.push({ k, y, v, L, ph, dir, A, w: .8 + r() * 1.6, f: r() * TAU, n: Math.round(ESP[k][0] * (k === 'dore' ? 1 : .85 + r() * .3)), J: Array.from({ length: 9 }, () => (r() - .5) * 1.1) });
  const P = { sardine: .7 + r() * .9, clown: .5 + r() * .8, globe: .3 + r() * .6, thon: .25 + r() * .5 }, tot = P.sardine + P.clown + P.globe + P.thon, bas = { sardine: [-1, -5], clown: [-1.4, -6.5], globe: [-2.6, -7.6], thon: [-4, -8] };
  for (let i = 0; i < N; i++) { let q = r() * tot, k = 'sardine'; for (const n in P) { q -= P[n]; if (q <= 0) { k = n; break; } } add(k, lerp(...bas[k], r()), ESP[k][4] * nerf * (.7 + r() * .6)); }
  if (V.regle === 1) { const y = -2 - r() * 4, v = 1.1 + r() * .8, d = r() < .5 ? -1 : 1, ph = r() * PE.L; for (let i = 0; i < 9; i++) { add('sardine', y + (r() - .5) * 1.5, v, PE.L, (ph + (i % 5) * .62 + r() * .3) % PE.L, d, .1); V.F.at(-1).J.fill(0); } }
  const junk = V.regle === 2 ? 6 + Math.floor(r() * 3) : 2 + Math.floor(r() * 3); for (let i = 0; i < junk; i++) { const k = r() < .5 ? 'botte' : 'boite'; add(k, -1.6 - r() * 5.6, ESP[k][4] * (.6 + r())); }
  let t = 2 + r() * 9; for (let i = 0; i < (V.regle === 2 ? 3 : 2) && t < 27; i++) { const v = ESP.dore[4] * (.8 + r() * .5), L = 200; add('dore', -2.5 - r() * 5, v, L, L - t * v); t += 6 + r() * 9; } // chaque poisson d'or passe une fois
  if (V.regle === 3) add('requin', -2.4 - r() * 3.2, 1.1 + r() * .8, 14, r() * 6);
  return V;
});
const REG_E = ['', '🐟 Banc de sardines', '🥾 Décharge et trésors', '🦈 Un requin rôde'], HEU_E = ['🌅 Pêche à l\'aube', '☀️ Pêche de midi', '🌙 Pêche de nuit'];
/** Où est le poisson q à l'heure t : { x, y, tour } (tour = numéro de passage : attrapé, il ne manque qu'à ce passage-là). */
const nage = (q, t) => { const u = q.v * Math.max(-1, t) + q.ph, tour = Math.floor(u / q.L), x = q.dir * (u - tour * q.L - PE.L / 2); return { x, y: clamp(q.y + (q.J[((tour % 9) + 9) % 9] || 0) + Math.sin(t * q.w + q.f) * q.A, -8.1, -.8), tour }; };
const pendule = (V, s0, dir, t) => dir * V.am * Math.sin(V.w * Math.max(0, t - s0));
/** Plongée lancée à t sous l'angle a : { t0, a, L, tc: contact, tr: retour, i, tour, k, n }. */
function plonge(V, t, a, pris, pas = .1) {
  const sx = Math.sin(a), cy = Math.cos(a), H = .13; let l = .9, i = -1, tour = 0;
  for (;; l += pas) {
    const s = t + (l - .9) / V.vit, x = PE.px + sx * l, y = PE.py - cy * l; if (y < PE.fond || Math.abs(x) > PE.bord) break;
    if (y < -.2) { for (let j = 0; j < V.F.length; j++) { const q = V.F[j], e = ESP[q.k], p = nage(q, s), dx = (p.x - x) / (e[1] + H), dy = (p.y - y) / (e[2] + H); if (dx * dx + dy * dy < 1 && !pris.has(j * 100 + p.tour)) { i = j; tour = p.tour; break; } } if (i >= 0) break; }
  }
  const q = V.F[i], tc = t + (l - .9) / V.vit, tr = tc + (l - .9) / (q ? ESP[q.k][3] : 12) + (q?.k === 'requin' ? 1 : 0); return { t0: t, a, L: l, tc, tr, i, tour, k: q?.k || '', n: q?.n || 0 };
}
const pecheBot = memo((seed, level, w) => {
  const r = rng(`${seed}|peche|${w}|${level}`), V = etang(seed), pris = new Set(), gains = [], coups = []; let s0 = 0, dir = V.dir, t;
  for (let n = 0; n < 40; n++) {
    const G = []; for (let s = s0 + .25 + r() * .1; s < s0 + [2.6, 2.4, 2.2][level]; s += .13) { const c = plonge(V, s, pendule(V, s0, dir, s), pris, .25); G.push([(c.n > 0 ? c.n : c.n - 2) / (c.tr - s0 + .5) * (.5 + r() * [1.1, .75, .45][level]), s]); }
    G.sort((a, b) => b[0] - a[0]); t = Math.max(s0 + .15, G[0][1] + clamp(gauss(r), -2.3, 2.3) * [.24, .145, .075][level]); if (t >= PE.play) break;
    const c = plonge(V, t, pendule(V, s0, dir, t), pris); coups.push({ ...c, s0, dir }); if (c.i >= 0) { if (c.k !== 'requin') pris.add(c.i * 100 + c.tour); if (c.tc <= PE.play) gains.push([Math.min(c.tr, PE.play + .8), c.n]); } s0 = c.tr + .1; dir = -dir; if (s0 >= PE.play) break;
  }
  return robot(gains, { coups, s0, dir });
});

function peche(stage, { seed, bots = [] }) {
  const K = kit(stage, 'peche', seed, PE.play, bots), { R, me, ot } = K, V = etang(seed), pris = new Set(), qui = (w, x, z, S) => ({ w, x, z, S, c: null, s0: 0, dir: V.dir, vu: 0, tir: 0, joie: 0, beurk: 0, seau: [] });
  const M = qui(me, 0, 0, 1), O = qui(ot, 2.35, -3.2, .95), crew = bots.map(({ w, level }, i) => ({ ...qui(w, i ? .95 : -2.35, i ? -7.5 : -3.2, .95), B: pecheBot(seed, level, w), j: 0 }));
  let sc = 0, n = 0, P = null, fini = false, bulle = 0, secoue = 0;
  const arrive = c => Math.min(c.tr, Math.max(c.tc + .15, PE.play + .8)); // à la fin du temps, ce qui est accroché remonte d'un coup
  function lance() {
    const t = K.t, c = plonge(V, t, pendule(V, M.s0, M.dir, t), pris); M.c = c; n++; if (c.i >= 0 && c.k !== 'requin') pris.add(c.i * 100 + c.tour); stage.sfx('whoosh', .4); buzz(6); stage.push();
    K.quand(t + .3, () => stage.sfx('slip', .3)); const p = [Math.sin(c.a) * c.L, PE.py - Math.cos(c.a) * c.L, .4];
    K.quand(c.tc, () => { if (c.i < 0) return; K.wave(p, 1.3, '#ffffff', .4, Math.PI / 2); K.burst(p, 6, '#d6f6ff', { g: -3, up: 1, v: 1, s: .13, life: .8 }); if (c.k === 'requin') { secoue = 1; stage.sfx('boom', .6); stage.shake(); buzz([50, 40, 90]); } else { stage.sfx('hit', .6); buzz(12); if (c.k === 'dore') stage.flash('Poisson d\'or !', 900); } });
    if (c.tc <= PE.play) K.quand(arrive(c), () => {
      if (!c.k) return; sc = plus(sc, c.n); K.garde([sc, n], true); const q = [0, 2.5, .6], bon = c.n > 0; if (bon) { M.joie = .9; M.seau.push(c.k); if (M.seau.length > 7) M.seau.shift(); } else M.beurk = 1.1;
      K.pop(`${NOM[c.k]} ${bon ? '+' + c.n : '−' + -c.n}`, q, c.k === 'dore' ? '#ffe14a' : bon ? '#8dffb0' : '#ff9aa6', c.k === 'dore' ? 32 : 24); K.burst([0, .1, .4], c.n > 40 ? 16 : 7, '#d6f6ff', { up: 5, s: .16 }); stage.sfx(!bon ? 'bad' : c.n > 40 ? 'star' : 'coin', .7); buzz(c.n > 40 ? [15, 40, 25] : 12); if (c.k === 'dore') K.fete([0, 2.6, .5], 16);
    });
    const s = c.tr + .1, d = -M.dir; K.quand(s, () => { M.c = null; M.s0 = s; M.dir = d; });
  }
  K.listen('pointerdown', e => { if (!K.isBtn(e) && K.on && !M.c && K.t > M.s0 + .1) lance(); });

  const FISH = { // tournés vers +x, taille réelle
    sardine(r) { rond(r, [0, 0, 0], [.72, .3, .2], '#9fb8d9'); rond(r, [0, -.05, 0], [.62, .2, .18], '#eef5ff'); r.draw(r.cone, { p: [-.4, 0, 0], r: [0, 0, -Math.PI / 2], s: [.32, .24, .06], c: '#6f8fc2' }); rond(r, [.22, .04, .08], .09, '#1b1030'); rond(r, [.22, .05, .1], [.05, .05, .05], '#ffffff'); },
    clown(r) { rond(r, [0, 0, 0], [.8, .5, .32], '#ff7a2b'); for (const x of [-.14, .14]) rond(r, [x, 0, 0], [.13, .5, .35], '#ffffff'); r.draw(r.cone, { p: [-.46, 0, 0], r: [0, 0, -Math.PI / 2], s: [.4, .28, .08], c: '#ff9d4a' }); r.draw(r.cone, { p: [-.02, .28, 0], s: [.34, .2, .06], c: '#ff9d4a' }); rond(r, [.27, .07, .13], .13, '#ffffff'); rond(r, [.29, .07, .17], .08, '#1b1030'); },
    globe(r) { rond(r, [0, 0, 0], [.88, .84, .8], '#ffd76a'); rond(r, [.03, -.14, .02], [.76, .58, .74], '#fff4d6'); for (let i = 0; i < 14; i++) { const a = i * 2.4, y = 1 - i / 6.5, q = Math.sqrt(1 - y * y); r.draw(r.cone, { p: [Math.cos(a) * q * .43, y * .43, Math.sin(a) * q * .4], r: [Math.acos(clamp(y, -1, 1)) * Math.sin(a), 0, -Math.acos(clamp(y, -1, 1)) * Math.cos(a)], s: [.09, .16, .09], c: '#e0962b' }); } r.draw(r.cone, { p: [-.5, .02, 0], r: [0, 0, -Math.PI / 2], s: [.3, .22, .08], c: '#ffb52e' }); rond(r, [.24, .13, .28], .2, '#ffffff'); rond(r, [.27, .13, .36], .1, '#1b1030'); rond(r, [.41, -.08, .14], [.08, .12, .14], '#ff8a6b'); },
    thon(r) { rond(r, [0, 0, 0], [1.5, .74, .56], '#3f6fd0'); rond(r, [.03, -.1, 0], [1.38, .54, .54], '#cfe0ff'); r.draw(r.cone, { p: [-.84, .02, 0], r: [0, 0, -Math.PI / 2], s: [.78, .4, .1], c: '#2f55a8' }); r.draw(r.cone, { p: [.05, .42, 0], r: [0, 0, .3], s: [.4, .36, .08], c: '#2f55a8' }); rond(r, [.05, -.08, .28], [.36, .14, .08], '#2f55a8'); rond(r, [.5, .08, .2], .17, '#ffffff'); rond(r, [.53, .08, .26], .1, '#1b1030'); rond(r, [.66, -.1, .1], [.16, .05, .2], '#2f55a8'); },
    dore(r) { rond(r, [0, 0, 0], [.78, .5, .32], '#ffc91f'); r.draw(r.cone, { p: [-.48, 0, 0], r: [0, 0, -Math.PI / 2], s: [.56, .36, .08], c: '#fff0a0' }); r.draw(r.cone, { p: [0, .29, 0], s: [.42, .26, .06], c: '#fff0a0' }); rond(r, [-.05, -.04, .13], [.3, .14, .1], '#fff0a0'); rond(r, [.25, .07, .13], .14, '#ffffff'); rond(r, [.27, .07, .18], .08, '#1b1030'); },
    botte(r) { r.draw(r.rbox(.34, .62, .32, .08), { p: [-.08, .12, 0], c: '#7a4a2a' }); r.draw(r.rbox(.62, .26, .34, .1), { p: [.06, -.24, 0], c: '#8a5630' }); r.draw(r.box, { p: [.05, -.37, 0], s: [.62, .07, .34], c: '#3a2416' }); r.draw(r.rbox(.4, .12, .38, .05), { p: [-.08, .4, 0], c: '#c98a4b' }); rond(r, [.2, -.16, .14], [.16, .06, .1], '#5bbf7a'); },
    boite(r) { r.draw(r.cyl, { p: [0, 0, 0], s: [.42, .56, .42], c: '#e8384f' }); for (const y of [-.28, .28]) r.draw(r.cyl, { p: [0, y, 0], s: [.46, .05, .46], c: '#c9d2e4' }); r.draw(r.cyl, { p: [0, 0, 0], s: [.43, .2, .43], c: '#fff4e2' }); r.draw(r.cyl, { p: [.17, .36, 0], r: [0, 0, -.9], s: [.42, .03, .42], c: '#dfe6f2' }); },
    requin(r) { rond(r, [0, 0, 0], [2.3, .8, .66], '#6b7a94'); rond(r, [.1, -.14, 0], [2, .54, .6], '#e6edf7'); r.draw(r.cone, { p: [.02, .52, 0], r: [0, 0, .35], s: [.62, .62, .1], c: '#56647d' }); r.draw(r.cone, { p: [-1.25, .1, 0], r: [0, 0, -Math.PI / 2], s: [1.1, .5, .12], c: '#56647d' }); rond(r, [.7, -.16, .2], [.6, .24, .3], '#8c2f4a'); for (let i = 0; i < 5; i++) r.draw(r.cone, { p: [.5 + i * .1, -.09, .33], r: [Math.PI, 0, 0], s: [.09, .13, .05], c: '#ffffff' }); rond(r, [.72, .12, .24], .17, '#ffffff'); rond(r, [.76, .11, .31], .1, '#1b1030'); r.draw(r.box, { p: [.72, .22, .3], r: [0, 0, -.35], s: [.24, .05, .06], c: '#46536b' }); },
  };
  const poisson = k => R.bake('ma-p-' + k, FISH[k]);
  const C0 = [['#ffb38a', '#4fa3b8', '#123a5c'], ['#8fe3ff', '#2f9fd0', '#0d3f78'], ['#2f4a8f', '#1c3a78', '#070f2c']][V.heure];
  const fondeau = () => R.geo('ma-eau' + V.heure, () => { const pos = [], nor = [], idx = [], col = [], a = mix(C0[1], '#a8f0ff', V.heure === 2 ? .06 : .3), b = C0[2]; for (let i = 0; i <= 8; i++) { const k = i / 8, c = mix(a, b, k ** .75); for (const x of [-14, 14]) { pos.push(x, .02 - k * 13, -11); nor.push(0, 0, 1); col.push(...c); } if (i) { const p = i * 2; idx.push(p - 2, p, p + 1, p - 2, p + 1, p - 1); } } return { pos, nor, idx, col }; });
  const bateau = () => R.bake('ma-barque', r => { const c = '#ffffff'; r.draw(r.extrude('ma-coque', [[-1.05, .42], [1.15, .5], [.72, -.18], [-.78, -.18]], .95), { c }); r.draw(r.extrude('ma-coque2', [[-1.12, .5], [1.24, .58], [1.18, .42], [-1.06, .34]], 1.05), { c: '#c98352' }); r.draw(r.box, { p: [0, .1, .49], s: [1.6, .1, .03], c: '#fff4e2' }); r.draw(r.cyl, { p: [-.72, .68, .2], s: [.42, .42, .42], c: '#8fa3c8' }); r.draw(r.ring, { p: [-.72, .88, .2], s: [.5, .6, .5], c: '#dfe6f2' }); });
  const lac = () => R.bake('ma-lac', r => {
    r.draw(r.box, { p: [0, -10.9, -3], s: [26, 3.4, 15], c: '#c4b48c' }); for (let i = 0; i < 16; i++) rond(r, [-7 + (i * 3.7) % 14, -9.2, -8 + (i * 2.3) % 9], [2.6, .5, 1.6], i % 2 ? '#d2c194' : '#b5a57c');
    for (const [x, z, s, c] of [[-2.6, -.6, 1, '#ff6b8f'], [2.7, -1, 1.15, '#ff9d4a'], [-1.2, -3, .9, '#b18bff'], [1.1, -3.6, 1, '#5ee0c0']]) for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; r.draw(r.cyl, { p: [x + Math.cos(a) * .22 * s, -8.75 + .2 * (i % 3) * s, z + Math.sin(a) * .2], r: [Math.sin(a) * .5, 0, -Math.cos(a) * .5], s: [.16 * s, (.8 + (i % 3) * .3) * s, .16 * s], c }); rond(r, [x + Math.cos(a) * .42 * s, -8.35 + .33 * (i % 3) * s, z + Math.sin(a) * .36], .27 * s, mix(c, '#ffffff', .25)); }
    r.draw(r.rbox(1.1, .6, .7, .1), { p: [.9, -8.85, -1.3], r: [0, -.3, .1], c: '#8a5630' }); r.draw(r.rbox(1.14, .34, .74, .14), { p: [.94, -8.38, -1.45], r: [-.5, -.3, .1], c: '#a86a32' }); for (let i = 0; i < 7; i++) rond(r, [.6 + i * .1, -8.52 + (i % 2) * .06, -1.05], [.2, .1, .2], '#ffd23f');
    for (const [x, y, z, s] of [[-3.6, -8.4, -3, 1.6], [3.9, -8.3, -4, 2], [-5, -7.6, -8, 3], [5.6, -7.4, -9, 3.4]]) rond(r, [x, y, z], [s * 1.3, s, s], '#5d6f8f');
  });
  const rive = () => R.bake('ma-rive' + V.heure, r => { const c = ['#8a6a9a', '#5fb46f', '#1d2a55'][V.heure], d = ['#6d5488', '#4a9a5e', '#162046'][V.heure]; for (const [x, s, k] of [[-9, 7, 0], [-3, 5, 1], [3.5, 6.4, 0], [9, 8, 1]]) rond(r, [x, -.4, -30 - k * 3], [s * 1.6, s * .75, 4], k ? d : c); for (let i = 0; i < 12; i++) { const x = -11 + i * 1.95, h = 1.5 + (i * 7 % 5) * .28; r.draw(r.cone, { p: [x, h * .55, -24], s: [1.1, h, 1.1], c: d }); } });
  /** Barque, pêcheur, canne, ligne et ce qu'il y a au bout. */
  function pecheur(o, t, moi) {
    const T = K.T, y = Math.sin(T * 1.5 + o.x) * .05, roll = Math.sin(T * 1.2 + o.x * 2) * .035, c = o.c, k = c ? (t < c.tc ? 0 : 1) : 0, fin = c ? arrive(c) : 0; o.joie -= dt0; o.beurk -= dt0;
    let a, l, k0 = 0; if (c && t < c.tr + .1) { a = c.a; const vite = fin < c.tr && t > PE.play ? 0 : 1; l = t < c.tc ? .9 + Math.max(0, t - c.t0) * V.vit : lerp(c.L, .9, clamp(vite ? (t - c.tc) / Math.max(.05, c.tr - (c.k === 'requin' ? 1 : 0) - c.tc) : Math.max((t - c.tc) / (c.tr - c.tc), (t - PE.play) / .8), 0, 1)); l = Math.min(l, c.L); k0 = k; } else { a = t < 0 ? Math.sin(T * 1.2) * .15 : pendule(V, o.s0, o.dir, t); l = .9; }
    o.tir = ease(o.tir, k0 && c.k ? (['thon', 'botte', 'requin'].includes(c.k) ? 1 : .5) : 0, dt0, .1);
    R.push({ p: [o.x, 0, o.z] }); R.push({ p: [0, y - o.tir * .1, -.75], r: [0, 0, roll], s: 1.12 }); R.draw(bateau(), { c: mix(TEAM[o.w].c, '#ffffff', .35) }); o.seau.slice(-4).forEach((q, i) => R.draw(poisson(q), { p: [-.84 + i * .09, 1 + (i % 2) * .08, .2], r: [0, 0, 1.3 + i * .3], s: .42 })); R.pop(); R.pop();
    K.perso(o.w, { p: [o.x - .3, y + .1 + (o.joie > 0 ? Math.abs(Math.sin(o.joie * 8)) * .25 : 0), o.z - .8], ry: .3, s: .95 * o.S, pose: o.joie > 0 ? 'up' : o.beurk > 0 ? 'fall' : undefined, tilt: [-o.tir * .3, roll], sq: 1 + o.tir * .05 });
    if (o.beurk > 0) R.sprite(R.emoji('🤢'), { p: [o.x + .45, 2, o.z - .4], s: .55, bias: 3 }); else if (o.tir > .7) R.sprite(R.emoji('💦'), { p: [o.x + .35, 2, o.z - .4], s: .45, bias: 3 });
    const X = o.x, Z = o.z, py = PE.py - o.tir * .1, A = [X - .62, .8, Z - .35], Bt = [X, py + .06, Z + .06], dx = Bt[0] - A[0], dy = Bt[1] - A[1], dz = Bt[2] - A[2], h = dist(dx, dz); R.draw(R.cyl, { p: [(A[0] + Bt[0]) / 2, (A[1] + Bt[1]) / 2, (A[2] + Bt[2]) / 2], r: [Math.atan2(h, dy), Math.atan2(dx, dz), 0], s: [.07, dist(h, dy) * 1.05, .07], c: '#ffd76a' });
    const ex = X + Math.sin(a) * l, ey = py - Math.cos(a) * l, tend = k0 && c.k ? Math.sin(T * 40) * .02 : 0; R.draw(R.cyl, { p: [(X + ex) / 2 + tend, (py + ey) / 2, Z + .06], r: [0, 0, a], s: [moi ? .03 : .035, l, .03], c: '#ffffff', glow: .5, shadow: false });
    if (moi && !(c && t < c.tr + .1) && t < PE.play && !K.top) for (let i = 1; i < 9; i++) { const q = .9 + i * .42 + (T * .9 % .42); R.draw(R.ball, { p: [X + Math.sin(a) * q, py - Math.cos(a) * q, .1], s: .09, c: '#ffffff', glow: 1, a: .75 * (1 - i / 10), shadow: false }); }
    const gros = moi ? 1 : .9; R.draw(R.ring, { p: [ex + .07 * gros, ey - .1, Z + .06], r: [Math.PI / 2, 0, 0], s: [.27 * gros, .7, .27 * gros], c: '#dfe6f2', glow: .3 }); R.draw(R.ball, { p: [ex, ey + .06, Z + .06], s: .13, c: '#ff3b5c', glow: .3 });
    if (k0 && c.k && c.k !== 'requin') R.draw(poisson(c.k), { p: [ex, ey - .28, Z + .1], r: [0, 0, c.k === 'botte' || c.k === 'boite' ? Math.sin(T * 9) * .3 : 1.45 + Math.sin(T * 26) * .22], s: gros, glow: c.k === 'dore' ? .4 : .06 });
  }
  let dt0 = .016;
  return {
    frame(dt, t, run) {
      dt0 = dt; K.tic(dt, t, run); const T = K.T, v = K.reprend(t); if (v && !n) { [sc, n] = v; M.s0 = Math.max(0, t); } if (K.on && n) K.garde([sc, n]);
      if (P) { O.s0 = P.s; O.dir = P.d; if (P.c && P.c[0] > O.vu) { const [i, t0, a, L, tc, tr, k, pt] = P.c; O.vu = i; O.c = { t0, a, L, tc, tr, k, n: pt }; if (k && t < tr + 1) { const c = O.c; K.quand(arrive(c), () => { if (c.tc > PE.play) return; if (c.n > 0) { O.joie = .9; O.seau.push(k); } else O.beurk = 1; K.pop((c.n > 0 ? '+' : '−') + Math.abs(c.n), [O.x, 2.3, O.z], TEAM[ot].l, 19); }); } } }
      for (const o of crew) { while (o.j < o.B.coups.length && o.B.coups[o.j].t0 <= t) { const c = o.B.coups[o.j++]; o.c = c; o.s0 = c.s0; o.dir = c.dir; if (c.k && c.tc <= PE.play) K.quand(arrive(c), () => { if (c.n > 0) { o.joie = .9; o.seau.push(c.k); } else o.beurk = 1; }); } if (o.c && t > o.c.tr + .1) { const q = o.B.coups[o.j]; o.s0 = o.c.tr + .1; o.dir = q ? q.dir : -o.c.dir; o.c = null; } }
      if (t >= PE.play + .9) fini = true;
      const S = [[me, sc], [ot, P?.sc ?? 0], ...crew.map(o => [o.w, o.B.at(t)])]; for (const [w, k] of S) K.score(w, k); if (K.pret(t, P?.f && fini)) K.verdict(S);
      K.hint(K.top || t >= PE.play ? '' : t < 0 ? [HEU_E[V.heure], REG_E[V.regle]].filter(Boolean).join('\n') : !n ? 'Touche pour plonger l\'hameçon !' : '');
      if (!R) return;
      const D = K.recul(3.15); secoue = ease(secoue, 0, dt, .3); R.cam = { pos: [0, 1.6, D], look: [0, -2.75, 0], fov: 50, near: 1, far: 90 };
      Object.assign(R.env, [{ sky: [.78, .66, .76], ground: [.4, .4, .5], sun: [.7, .52, .38], fog: '#ff9d7a', bg: ['#6a5ac0', '#ffb38a'] }, { sky: [.7, .76, .9], ground: [.4, .48, .56], sun: [.6, .56, .46], fog: '#a8e0ff', bg: ['#4fb4ff', '#d8f3ff'] }, { sky: [.5, .54, .86], ground: [.3, .32, .56], sun: [.42, .44, .56], fog: '#1a2454', bg: ['#0a0f2e', '#33437f'] }][V.heure], { dir: [.3, 1, .7], near: 26, far: 70, shadow: 8, at: [0, -3, -1] });
      R.begin(); const nuit = V.heure === 2;
      R.draw(R.ball, { p: [V.heure ? -4.6 : 2.8, V.heure ? 4.1 : 2.6, -34], s: V.heure ? 2 : 3.4, c: ['#ffe08a', '#fff3b0', '#fff6dc'][V.heure], glow: 1, shadow: false }); if (nuit) for (let i = 0; i < 16; i++) R.draw(R.ball, { p: [-8 + (i * 4.7) % 16, 2.4 + (i * 1.9) % 7, -36], s: .1 + .05 * Math.sin(T * 3 + i), c: '#ffffff', glow: 1, shadow: false }); else for (let i = 0; i < 3; i++) { const x = ((i * 5.2 + T * .25) % 16) - 8; for (const [q, u] of [[0, 1], [-.7, .7], [.7, .75]]) R.draw(R.ball, { p: [x + q * 1.4, 4.4 + i * 1.3, -32], s: [2.2 * u, 1 * u, 1], c: V.heure ? '#ffffff' : '#ffd9c8', glow: .7, shadow: false }); }
      R.draw(rive(), { shadow: false }); R.draw(fondeau(), { glow: 1, shadow: false }); R.draw(lac());
      R.draw(R.grid(28, 14, 18), { p: [0, 0, -6.2], c: mix(C0[1], '#5ad0f0', nuit ? .1 : .3), water: 1, shadow: false });
      for (let i = 0; i < 26; i++) { const x = -5 + i * .4; R.draw(R.ball, { p: [x, Math.sin(T * 2.2 + i * .7) * .04 - .02, .85], s: [.46, .11, .16], c: '#e9fbff', glow: nuit ? .35 : .75, shadow: false }); }
      if (!nuit) for (let i = 0; i < 4; i++) R.draw(R.box, { p: [-3 + i * 2 + Math.sin(T * .4 + i) * .3, -5.6, -9.5], r: [0, 0, .22], s: [.7 + .3 * Math.sin(T * .7 + i * 2), 9.5, .02], c: '#ffffff', a: .09, glow: 1, shadow: false }); // rayons
      for (let i = 0; i < 9; i++) { const x = -3.7 + i * .93 + (i % 2) * .2, z = -1.4 - (i % 3) * 1.6; for (let j = 0; j < 4; j++) R.draw(R.ball, { p: [x + Math.sin(T * 1.3 + i + j * .6) * .06 * j, -8.9 + j * .42, z], r: [0, 0, Math.sin(T * 1.3 + i + j * .6) * .25], s: [.17, .56, .1], c: i % 2 ? '#3fae6a' : '#2f8f6a', shadow: false }); }
      bulle -= dt; if (bulle < 0) { bulle = .35; K.burst([rnd(-3, 3), -8.4, rnd(-2, .4)], 1, '#d6f6ff', { g: -1.4, up: .8, v: .15, s: .16, life: 2.6 }); }
      for (const o of [...crew, O]) pecheur(o, t, false);
      V.F.forEach((q, i) => { const p = nage(q, t); if (Math.abs(p.x) > 4.7 || pris.has(i * 100 + p.tour)) return; const mort = q.k === 'botte' || q.k === 'boite', w = Math.sin(T * (5 + q.v * 4) + q.f); R.draw(poisson(q.k), { p: [p.x, p.y, 0], r: mort ? [0, T * .5 + q.f, Math.sin(T + q.f) * .3] : [0, (q.dir < 0 ? Math.PI : 0) + w * .24, Math.cos(t * q.w + q.f) * q.A * .25 * q.dir * q.dir], s: 1, glow: q.k === 'dore' ? .6 : nuit ? .42 : .08 }); if (q.k === 'dore') { for (let j = 0; j < 3; j++) { const a = T * 4 + j * 2.1; R.draw(R.star, { p: [p.x + Math.cos(a) * .62, p.y + Math.sin(a) * .42, .1], r: [0, a, 0], s: .16, c: '#fff0a0', glow: 1, shadow: false }); } } });
      pecheur(M, t, true); R.draw(R.box, { p: [0, -7, 1.1], s: [20, 14, .02], c: C0[1], a: nuit ? .2 : .15, glow: 1, shadow: false });
      if (K.top && Math.random() < dt * 14) for (const o of [M, O, ...crew]) if (K.top.includes(o.w)) K.fete([o.x + rnd(-.8, .8), 3, o.z], 2);
      K.fx(dt); R.end();
    },
    state() { const c = M.c, a = x => Math.round(x * 1000) / 1000; return { sc, s: a(M.s0), d: M.dir, c: c ? [n, a(c.t0), a(c.a), a(c.L), a(c.tc), a(c.tr), c.k, c.n] : 0, f: fini ? 1 : 0 }; },
    recv(p) { P = p; }, event() {}, dispose: K.dispose, score: () => sc, done: () => K.t >= PE.play + FIN, label: pts,
  };
}

/* ================================================================ */
export const MINIS = [
  { id: 'crepes', name: 'La tour de crêpes', e: '🥞', rule: 'Touche pour lâcher la crêpe pile au-dessus de la pile', d: CR.play + FIN, create: crepes, bot: crepesBot, variante: s => { const { V } = pates(s); return [HEU_C[V.heure], REG_C[V.regle]]; }, label: pts },
  { id: 'panier', name: 'Chaussettes au panier', e: '🧦', rule: 'Glisse le doigt pour lancer dans le panier qui bouge', d: PA.play + FIN, create: panier, bot: panierBot, variante: s => { const V = balade(s); return [AMB_P[V.amb], REG_P[V.regle]]; }, label: pts },
  { id: 'tartes', name: 'Tartes à la crème', e: '🥧', rule: 'Vise devant les cibles, épargne les mamies et les chats', d: TA.play + FIN, create: tartes, bot: tartesBot, variante: s => { const V = stand(s); return [HEU_T[V.heure], REG_T[V.regle]]; }, label: pts },
  { id: 'peche', name: 'La pêche miraculeuse', e: '🎣', rule: 'Touche pour plonger l\'hameçon sur un beau poisson', d: PE.play + FIN, create: peche, bot: pecheBot, variante: s => { const V = etang(s); return [HEU_E[V.heure], REG_E[V.regle]]; }, label: pts },
];
/** Règles pures, pour les essais. */
export const ESSAI = { CR, pates, glisse, poser, PA, balade, panierA, petitA, lancer, TA, CIB, stand, ou, touche, PE, ESP, etang, nage, plonge, pendule };
