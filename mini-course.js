// mini-course.js — quatre mini-jeux de la Duo Party (contrat : minis.js, duel.js) :
//   grimpe  « Saute-nuages »          : on rebondit tout seul de nuage en nuage, le doigt vise ; score = hauteur maximale (m)
//   luge    « Luge en folie »         : descente enneigée ; score = distance (m), ou la longueur de la piste + 20 par seconde gagnée
//   requin  « Gare aux requins »      : radeau rond, les ailerons annoncent les sauts ; score = points de poissons
//   glace   « Pingouins glissants »   : patinoire à grande inertie, chacun ses glaces et ses étoiles ; score = points
// Nuages, piste, requins, glaces, trous et pingouins viennent de la graine : les mêmes pour tous. Chacun simule son personnage, l'autre est affiché lissé.
// Poisson : chacun ramasse chez soi et le signale ('p') ; si les deux le touchent au même instant, il compte pour les deux. Les robots, eux, n'en privent personne.
// Chaque graine donne une partie différente : une ambiance (heure du jour), une variante de règle annoncée avant le départ, et des réglages tirés dans de larges plages.
// Robots : parcours complet calculé d'avance (graine seule, sans regarder les humains), avec + − × ÷ et √ seulement : mêmes nombres sur Safari et Chrome.
import { rng, r2, clamp, lerp, ease } from './duel.js';
import { drawPerso, mix, TEAM } from './gl3d.js';

const { sin, cos, PI, max, min, abs, floor, sqrt, atan2 } = Math, TAU = PI * 2, r1 = x => Math.round(x * 10) / 10, hyp = (a, b) => sqrt(a * a + b * b);
const back = k => { k = clamp(k, 0, 1) - 1; return 1 + k * k * (2.7 * k + 1.7); }, smooth = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const buzz = p => { try { navigator.vibrate?.(p); } catch { /* pas de vibreur */ } };
const virg = n => n.toFixed(1).replace('.', ','), points = n => `${n} point${abs(n) > 1 ? 's' : ''}`;
const STEP = .05; // pas de calcul des robots

/* ================================================================ outils communs */
/** Ce que la graine change d'une partie à l'autre : ambiance 0..2, variante (la même pour les robots), et un hasard à part pour les réglages. */
const deal = (seed, id, K) => { const r = rng(`${seed}|var|${id}`), amb = floor(r() * 3), k = K[floor(r() * K.length)]; return { amb, k: k[0], says: k[1], r, in: (a, b) => a + (b - a) * r() }; };
/** Particules, anneaux et petits mots ; tout meurt tout seul. */
function effects(R) {
  const P = [], W = [], N = [], rnd = a => (Math.random() - .5) * 2 * a;
  return {
    burst([x, y, z], n, c, { v = 3, up = 4, s = .16, life = .6, g = 13, shape = 'ball', glow = .35, vx = 0, vz = 0 } = {}) {
      for (let i = 0; i < n && P.length < 110; i++) P.push({ x, y, z, vx: vx + rnd(v), vy: up * (.5 + Math.random() * .7), vz: vz + rnd(v), k: 0, life: life * (.7 + Math.random() * .6), g, s: s * (.7 + Math.random() * .6), c: Array.isArray(c) && typeof c[0] === 'string' ? c[i % c.length] : c, shape, glow, r: Math.random() * 6 });
    },
    wave(p, size, c, life = .45, a = .8) { W.push({ p, size, c, life, a, k: 0 }); },
    /** p : un point, ou une fonction qui le suit. */
    say(s, p, color, size = .8) { N.push({ tx: R.text(s, { color }), p, size, k: 0 }); },
    draw(dt) {
      for (let i = P.length; i--;) {
        const q = P[i]; q.k += dt / q.life; if (q.k >= 1) { P.splice(i, 1); continue; }
        q.vy -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
        R.draw(R[q.shape], { p: [q.x, q.y, q.z], r: [q.r + q.k * 5, q.r * 2 + q.k * 7, 0], s: q.s * (1 - q.k * q.k), c: q.c, glow: q.glow, shadow: false });
      }
      for (let i = W.length; i--;) { const q = W[i]; q.k += dt / q.life; if (q.k >= 1) { W.splice(i, 1); continue; } const e = 1 - (1 - q.k) ** 3; R.draw(R.ring, { p: q.p, s: [q.size * e, .5, q.size * e], c: q.c, a: q.a * (1 - q.k), glow: .7 }); }
      for (let i = N.length; i--;) { const q = N[i], p = typeof q.p === 'function' ? q.p() : q.p; q.k += dt / .95; if (q.k >= 1) { N.splice(i, 1); continue; } R.sprite(q.tx, { p: [p[0], p[1] + 1.5 * (1 - (1 - q.k) ** 2), p[2]], s: q.size * back(q.k * 5), a: q.k > .7 ? (1 - q.k) / .3 : 1, bias: 60 }); }
    },
  };
}
/** Bandeau (pastilles et chrono), consigne du bas, jauge facultative avec les têtes de tous (`gauge` : 'v' à droite, 'h' en haut). On ne retire que nos éléments. */
function board(stage, bots, tip, gauge) {
  const el = (css, cls = '') => { const s = document.createElement('div'); s.className = cls; s.style.cssText = css; return s; }, mk = c => el('white-space:nowrap;padding:7px 9px;font-size:15px;gap:4px', 'du-pill ' + c);
  const P = { a: mk('p-a'), b: mk('p-b') }, T = mk(''), was = {}, crew = [stage.other, ...bots.map(b => b.w), stage.me];
  T.style.margin = '0 -4px'; T.style.minWidth = '46px'; T.style.justifyContent = 'center'; stage.hud.replaceChildren(P.a, T, P.b);
  const row = el('position:absolute;left:0;right:0;top:calc(var(--sat,0px) + 60px);display:flex;justify-content:center;gap:8px;font-weight:800');
  for (const { w } of bots) { P[w] = mk(''); P[w].style.cssText = `white-space:nowrap;font-size:14px;padding:5px 11px;box-shadow:inset 0 0 0 2px ${TEAM[w].c}`; row.appendChild(P[w]); }
  const help = el('position:absolute;left:16px;right:16px;bottom:calc(env(safe-area-inset-bottom,0px) + 34px);text-align:center;font-weight:850;color:#fff;transition:opacity .5s'), [says, how] = tip.split('\n'); help.innerHTML = `<span style="display:inline-block;padding:9px 18px 11px;border-radius:20px;background:rgba(12,8,28,.62);font-size:16px;line-height:1.4"><b style="display:block;font-size:20px">${says}</b>${how}</span>`;
  const G = {}, V = gauge === 'v', bar = el(V ? 'position:absolute;right:20px;top:24%;bottom:20%;width:8px;border-radius:9px;background:rgba(12,8,28,.4);border:1px solid rgba(255,255,255,.45)'
    : `position:absolute;left:34px;right:34px;top:calc(var(--sat,0px) + ${bots.length ? 108 : 76}px);height:8px;border-radius:9px;background:rgba(12,8,28,.4);border:1px solid rgba(255,255,255,.45)`);
  if (gauge) for (const w of crew) { const i = el(`position:absolute;width:${w === stage.me ? 32 : 28}px;height:${w === stage.me ? 32 : 28}px;border-radius:50%;box-sizing:border-box;border:2.5px solid ${TEAM[w].c};background:#fff center/86% no-repeat url(${stage.face(w).cv.toDataURL()});transform:translate(-50%,-50%);${V ? 'left:3px' : 'top:3px'}`); G[w] = i; bar.appendChild(i); }
  const mine = [help, ...(bots.length ? [row] : []), ...(gauge ? [bar] : [])]; stage.layer.append(...mine);
  return {
    set(w, txt) { txt = (w === stage.me ? 'Toi ' : bots.some(b => b.w === w) ? (stage.emo(w) || '🤖') + ' ' : '') + txt; if (was[w] === txt) return; P[w].textContent = was[w] = txt; },
    pop(w) { P[w].animate?.([{ transform: 'scale(1.28)' }, { transform: 'none' }], 260); },
    time(left, run) { const s = max(0, Math.ceil(left)); if (was.t === s) return; if (run && s <= 5 && s > 0) stage.sfx('tick'); was.t = s; T.textContent = s; T.style.background = run && s <= 5 ? '#e8384f' : ''; },
    tip(on) { if (was.tip !== on) help.style.opacity = (was.tip = on) ? 1 : 0; },
    at(w, k) { const v = r1(clamp(k, 0, 1) * 100); if (was['g' + w] !== v) G[w].style[V ? 'bottom' : 'left'] = (was['g' + w] = v) + '%'; if (V) G[w].style.marginBottom = '-16px'; },
    remove() { P.a.remove(); P.b.remove(); T.remove(); for (const x of mine) x.remove(); },
  };
}
/** Doigt posé n'importe où, qui glisse : take() rend le chemin horizontal parcouru depuis la dernière image, en largeurs d'écran. Flèches au clavier. */
function swipe(stage) {
  const ctl = new AbortController(), on = (el, t, f) => el.addEventListener(t, f, { signal: ctl.signal }), key = {}; let id = null, px = 0, sum = 0;
  on(stage.root, 'pointerdown', e => { if (e.target.closest('button,.du-panel')) return; id = e.pointerId; px = e.clientX; });
  on(stage.root, 'pointermove', e => { if (e.pointerId !== id) return; sum += (e.clientX - px) / (stage.root.clientWidth || 390); px = e.clientX; });
  for (const t of ['pointerup', 'pointercancel']) on(stage.root, t, e => { if (e.pointerId === id) id = null; });
  on(window, 'keydown', e => { key[e.key] = 1; }); on(window, 'keyup', e => { key[e.key] = 0; });
  return { take(dt) { const v = sum + ((key.ArrowRight || 0) - (key.ArrowLeft || 0)) * dt * 1.4; sum = 0; return v; }, off: () => ctl.abort() };
}
/** L'autre : dernier état reçu, un peu prédit (gravité `g` comprise), puis lissé. */
function peer(o, g = 0) {
  let q = null, at = 0;
  Object.defineProperty(o, 'on', { get: () => !!q });
  return Object.assign(o, {
    sq: 1, sv: 0, ry: 0, run: 0, ph: 0, vx: 0, vy: 0, vz: 0, q: null,
    recv(p, age) { const first = !q; o.q = q = p; at = performance.now() - age * 1000; if (first) { o.x = p.x; o.y = p.y || 0; o.z = p.z ?? o.z; } },
    step(dt) {
      squash(o, dt); if (!q) return;
      const a = clamp((performance.now() - at) / 1000, 0, .22), ox = o.x, oz = o.z; o.vx = q.vx || 0; o.vy = q.vy || 0; o.vz = q.vz || 0;
      o.x = ease(o.x, q.x + o.vx * a, dt, .055); o.y = ease(o.y, (q.y || 0) + (o.vy ? o.vy * a - g * a * a / 2 : 0), dt, .04); if (q.z !== undefined) o.z = ease(o.z, q.z + o.vz * a, dt, .055);
      const sp = dt ? min(8, hyp(o.x - ox, o.z - oz) / dt) : 0; o.run = ease(o.run, clamp(sp / 5, 0, 1), dt, .06); o.ph += sp * dt * 2.4; if (q.r !== undefined) turn(o, q.r, dt, .06);
    },
  });
}
function squash(m, dt) { m.sv += ((1 - m.sq) * 260 - m.sv * 15) * dt; m.sq = clamp(m.sq + m.sv * dt, .55, 1.45); }
function turn(m, to, dt, tau) { m.ry += (to - m.ry - TAU * Math.round((to - m.ry) / TAU)) * (1 - Math.exp(-dt / tau)); }
/** Caméra inclinée qui cadre `half` de part et d'autre, quelle que soit la forme de l'écran. */
function aim(stage, half, tilt, look, minD) {
  const cv = stage.canvas, D = max(half / (.4663 * (cv.clientWidth || 390) / (cv.clientHeight || 844)), minD);
  stage.R.cam = { pos: [look[0] * .6, look[1] + D * sin(tilt), look[2] + D * cos(tilt)], look, fov: 50, near: 1, far: 140 };
}
/** Écran fermé puis rouvert dans la même manche : on reprend son résultat au lieu de repartir de zéro. */
const MEMO = {}, born = (stage, t) => stage.now() - t * 1000;
const keep = (id, stage, seed, t, v) => { MEMO[id] = { v, seed, w: stage.me, at: born(stage, t) }; };
const recall = (id, stage, seed, t) => { const m = MEMO[id]; return m && t > .5 && m.seed === seed && m.w === stage.me && abs(m.at - born(stage, t)) < 1500 ? m.v : null; };
const YOU = (stage, x, y, z, T) => { const R = stage.R, h = sin(T * 6) * .12; R.sprite(R.text('Toi', { color: '#fff', stroke: TEAM[stage.me].d }), { p: [x, y + 2.6 + h, z], s: .62, bias: 50 }); R.draw(R.cone, { p: [x, y + 2.15 + h, z], r: [PI, 0, 0], s: [.26, .24, .26], c: '#ffffff', glow: .6, shadow: false }); };
const best = L => { const top = max(...L.map(q => q[1])), W = L.filter(q => q[1] === top).map(q => q[0]); return { W, king: W.length === 1 && L.length > 1 && top > 0 ? W[0] : null }; };
const crown = (R, x, y, z, T) => R.sprite(R.emoji('👑'), { p: [x, y + 2.08 + sin(T * 4) * .04, z], s: .62, bias: 1.4 });
const dizzy = (R, x, y, z, T) => { for (let i = 0; i < 3; i++) { const a = T * 6 + i * TAU / 3; R.draw(R.star, { p: [x + cos(a) * .6, y + 2.1 + sin(T * 9 + i) * .06, z + sin(a) * .35], r: [0, T * 5, 0], s: .32, c: '#ffe14a', glow: .7, shadow: false }); } };

/* ================================================================ 1. Saute-nuages */
const GD = 30, GG = 30, GV = 13.4, GS = 23.5, GX = 3, high = v => v * v / 2 / GG;
const sway = u => { u -= floor(u); u = u < .5 ? u * 4 - 1 : 3 - u * 4; return u * (1.5 - .5 * u * u); }, cx = (q, t) => (q.m ? q.x + q.m * sway(t * q.f + q.o) : q.x); // va-et-vient sans sinus : exact partout
const SKYWAY = [['', 'Ciel tranquille'], ['ressort', '🌀 Ressorts partout !'], ['barbe', '🍭 Barbe à papa : ça fond !'], ['manege', '🎠 Les nuages dansent !'], ['mini', '🤏 Petits nuages, petits bonds !']];
/** Tous les nuages, du sol à l'espace. k : 'n' solide, 'f' fragile, 'r' ressort. m : amplitude du va-et-vient. */
function heaven(seed) {
  const V = deal(seed, 'grimpe', SKYWAY), r = rng(seed + '|grimpe'), L = [], K = V.k; let y = 0, x = V.in(-2, 2);
  const frag = K === 'barbe' ? V.in(.4, .6) : V.in(.04, .18), fragD = V.in(.1, .4), move = K === 'manege' ? V.in(.6, .9) : V.in(0, .15), moveD = V.in(.1, .4), size = K === 'mini' ? V.in(.7, .78) : V.in(.92, 1.12), gap = K === 'mini' ? V.in(.7, .82) : V.in(.88, 1.08), every = K === 'ressort' ? V.in(5, 8) : V.in(11, 24), side = V.in(.2, .6), leap = V.in(.6, 1.4), beat = V.in(.8, 1.35); let spring = V.in(3, 16);
  const add = (x, y, d, main) => {
    const u = r(), k = main && y > spring ? 'r' : u < frag + fragD * d ? 'f' : 'n', mv = r() < move + moveD * d && k !== 'r'; if (k === 'r') spring = y + every * (.7 + r() * .6) + (K === 'ressort' ? 2 : 6);
    const m = mv ? r2(.6 + r() * 1.1) : 0; L.push({ x: r2(clamp(x, -GX + .4 + m, GX - .4 - m)), y: r2(y), w: r2(k === 'r' ? 1.7 : (lerp(2.05, 1.45, d) + r() * .2) * size), k, m, f: r2(lerp(.18, .36, r()) * beat), o: r2(r()), sq: 1, sv: 0, gone: -9, tw: r() * 6 });
  };
  while (y < 330) {
    const d = min(1, y / 100), up = min(2.6, lerp(1.35, 2.2, d) * gap * (.8 + r() * .4)), px = x, far = 7 * (GV / GG + sqrt(2 * (high(GV) - up) / GG)) - 1; y += up; x = clamp(x + (r() < .5 ? -1 : 1) * (.6 + r() * 2.4) * leap, -GX + .3, GX - .3); if (abs(x) > GX - .4 && r() < .6) x = -x * r(); x = clamp(x, px - far, px + far); // toujours à portée du nuage d'avant
    add(x, y, d, true); if (r() < side) add(x > 0 ? x - 2.5 - r() * 1.4 : x + 2.5 + r() * 1.4, y + (r() - .5) * .7, min(1, d + .25), false);
  }
  return Object.assign(L.sort((a, b) => a.y - b.y), { V });
}
/** Un robot grimpeur : une liste de bonds. aim = vise le plus haut, miss = rebondit sur place, fall = tombe dans le vide. */
const CLIMB = [{ aim: .5, miss: .24, fall: .06 }, { aim: .68, miss: .12, fall: .035 }, { aim: .86, miss: .05, fall: .014 }];
function climbBot(seed, level, w) {
  const S = CLIMB[level] || CLIMB[1], r = rng(`${seed}|grimpe|${w}|${level}`), L = heaven(seed), H = []; let t = r2(r() * .3), x = w === 'c' ? -2.4 : 2.4, y = 0, on = null, top = 0;
  while (t < GD) {
    const v = on?.k === 'r' ? GS : GV, h = high(v), air = dy => v / GG + sqrt(2 * (h - dy) / GG), C = L.filter(q => q.y > y + .3 && q.y < y + h - .1 && abs(cx(q, t + air(q.y - y)) - x) < 7 * air(q.y - y)), u = r(), pick = r(), low = r();
    let T, nx, ny, next = on, cry = false; top = max(top, y + h);
    if (C.length && u < S.fall && y > 8) { T = air(-6); nx = clamp(x + (pick < .5 ? -2 : 2), -GX, GX); ny = y - 6; cry = true; }
    else if (!C.length || (u < S.fall + S.miss && on?.k !== 'f')) { T = 2 * v / GG; nx = on ? cx(on, t + T) : x; ny = y; }
    else { next = C[pick < S.aim ? C.length - 1 : floor(low * C.length)]; T = air(next.y - y); nx = cx(next, t + T); ny = next.y; }
    H.push({ t, T, x, y, nx, v, k: on?.k, i: on ? L.indexOf(on) : -1, cry }); t += T; x = nx; y = ny; on = next;
    if (cry) { const F = L.filter(q => q.k === 'n' && !q.m && q.y < top - 4.2); on = F[F.length - 1] || null; t += 1.5; x = on ? on.x : 0; y = on ? on.y : 0; }
  }
  const at = t => { let m = 0; for (const j of H) { const u = min(t - j.t, j.v / GG); if (u <= 0) break; m = max(m, j.y + j.v * u - GG * u * u / 2); } return r1(m); };
  return { score: at(GD), at, H };
}
const metres = n => virg(n) + ' m';
const SKIES = [ // jour, couchant, nuit : tous finissent dans l'espace
  [[0, '#3fa4ff', '#d3f1ff'], [30, '#4f7df0', '#ffe1c4'], [58, '#5a3fb8', '#ff9d9a'], [88, '#101445', '#6a3fa8'], [125, '#05071f', '#1d2a6e'], [999, '#05071f', '#1d2a6e']],
  [[0, '#ff8f6b', '#ffe3a8'], [30, '#d95f9a', '#ffc08f'], [58, '#6a3a9e', '#ff8fae'], [88, '#2a1248', '#a8447f'], [125, '#0c0620', '#4a1f66'], [999, '#0c0620', '#4a1f66']],
  [[0, '#1a2a6c', '#5f8fd8'], [30, '#14205a', '#4aa39a'], [58, '#0d1744', '#2f8f8a'], [88, '#0a0f30', '#33508f'], [125, '#05071f', '#152a55'], [999, '#05071f', '#152a55']]];
function cloudShape(R, k) {
  const c = { n: ['#ffffff', '#e3f0ff'], f: ['#ffc4dd', '#ffa3c8'], r: ['#fff3c9', '#ffe49a'], m: ['#cfe6ff', '#a9cdfb'] }[k];
  return R.bake('course-nuage-' + k, r => { // largeur 2, dessus à y = 0
    for (const [x, y, z, s] of [[-.72, -.3, 0, .72], [.72, -.3, 0, .72], [-.25, -.27, .12, .92], [.32, -.28, .1, .88], [0, -.3, -.3, .9]]) r.draw(R.ball, { p: [x, y, z], s: [s, s * .62, s * .85], c: c[0] });
    for (const x of [-.45, .05, .5]) r.draw(R.ball, { p: [x, -.5, 0], s: [.7, .34, .6], c: c[1] });
    for (const s of [-1, 1]) { r.draw(R.ball, { p: [s * .2, -.26, .55], s: k === 'f' ? [.1, .13, .06] : [.09, .11, .06], c: '#3b3560' }); r.draw(R.ball, { p: [s * .37, -.36, .5], s: [.15, .08, .06], c: '#ff9dbb' }); }
    r.draw(R.ball, { p: [0, -.37, .56], s: k === 'f' ? [.1, .1, .05] : [.16, .05, .05], c: '#3b3560' });
  });
}
function grimpe(stage, { seed, bots = [] }) {
  const R = stage.R, I = stage.me, O = stage.other, L = heaven(seed), { amb, says } = L.V, SKY = SKIES[amb], hud = board(stage, bots, says + '\n👈  Glisse le doigt pour viser  👉', 'v'), fx = effects(R), finger = swipe(stage);
  const side = w => (w === 'a' ? -.9 : .9), me = { x: side(I), y: 0, z: .55, vx: 0, vy: 0, sq: 1, sv: 0, ry: 0 }, P = peer({ x: side(O), y: 0, z: .1 }, GG);
  let T = 0, last = 0, over = false, peak = 0, tx = me.x, cam = 1.6, dead = 0, bubble = 0, headAt = 9, headCd = 0, his = 0, zoom = 0, seen = false, mile = 10, spin = 0, ouch = 0;
  const crew = bots.map(({ w, level }) => ({ w, B: climbBot(seed, level, w), x: 0, y: 0, sq: 1, sv: 0, i: -1, n: 0, vis: true, cry: false }));
  const env = { sky: [.7, .74, .9], ground: [.5, .48, .62], sun: [[.56, .52, .42], [.66, .46, .3], [.36, .42, .6]][amb], dir: [[.3, 1, .55], [-.7, .8, .4], [.4, 1, .3]][amb], fog: '#d3f1ff', near: 34, far: 95, bg: ['#3fa4ff', '#d3f1ff'], shadow: 10, at: [0, 0, 0] };
  const rd = rng(seed + '|decor'), props = Array.from({ length: 34 }, (_, i) => ({ y: 6 + i * 6.5 + rd() * 3, x: (i % 2 ? 1 : -1) * (2.6 + rd() * 2.6), z: -6 - rd() * 7, r: rd() * 6, c: floor(rd() * 3) })), stars = Array.from({ length: 46 }, () => [(rd() - .5) * 17, rd() * 20, -15 - rd() * 6, .06 + rd() * .1, rd() * 6]);

  /* ---- décor */
  const land = R.bake('course-jardin', r => {
    r.draw(R.cyl, { p: [0, -1.5, -2], s: [26, 3, 14], c: '#6fcf6d' }); r.draw(R.cyl, { p: [0, -.04, .3], s: [7.4, .1, 3], c: '#8fe08a' });
    r.push({ p: [-3.1, 0, -5], r: [0, .35, 0] }); r.draw(R.rbox(2.6, 2, 2.2, .1), { p: [0, 1, 0], c: '#fff1dc' }); for (const s of [-1, 1]) r.draw(R.rbox(1.9, .16, 2.7, .05), { p: [s * .74, 2.45, 0], r: [0, 0, -s * .72], c: '#e8604c' }); r.draw(R.box, { p: [0, 2.2, 0], s: [1.5, .7, 2.1], c: '#fff1dc' }); r.draw(R.rbox(.6, 1.1, .1, .04), { p: [0, .55, 1.12], c: '#8a5a3c' }); for (const s of [-1, 1]) r.draw(R.rbox(.5, .5, .1, .04), { p: [s * .82, 1.2, 1.12], c: '#8fd8ff' }); r.pop();
    for (const [x, z, s] of [[3.4, -4.6, 1.3], [4.6, -6.6, 1.7], [-5.6, -6.5, 1.5], [1.4, -7, 1.2]]) { r.draw(R.cyl, { p: [x, .6 * s, z], s: [.3 * s, 1.2 * s, .3 * s], c: '#8a5a3c' }); r.draw(R.ball, { p: [x, 1.8 * s, z], s: 1.9 * s, c: '#3fae62' }); r.draw(R.ball, { p: [x + .5 * s, 1.4 * s, z + .4], s: 1.1 * s, c: '#59c675' }); }
    for (let i = 0; i < 16; i++) { const x = (i - 7.5) * .62; r.draw(R.rbox(.16, .75, .08, .03), { p: [x, .35, -2.4], c: '#ffffff' }); } r.draw(R.box, { p: [0, .42, -2.45], s: [9.6, .1, .05], c: '#f3eef8' });
    for (let i = 0; i < 18; i++) { const x = (i * 1.7) % 8 - 4, z = -1.9 + i * .37 % 3.6; r.draw(R.ball, { p: [x, .08, z], s: .18, c: ['#ffd23f', '#ff7ab0', '#ffffff'][i % 3] }); }
  });
  const balloon = c => R.bake('course-montgolfiere' + c, r => { const C = [['#ff6b6b', '#ffe066'], ['#7c5cff', '#ffb3d1'], ['#19b5a5', '#fff1c2']][c]; r.draw(R.ball, { p: [0, 1.6, 0], s: [2.4, 2.7, 2.4], c: C[0] }); r.draw(R.ball, { p: [0, 1.6, 0], s: [1.5, 2.73, 2.44], c: C[1] }); r.draw(R.ball, { p: [0, 1.6, 0], s: [.6, 2.76, 2.48], c: C[0] }); r.draw(R.cyl, { p: [0, .3, 0], s: [.8, .3, .8], c: C[1] }); for (const s of [-1, 1]) r.draw(R.cyl, { p: [s * .28, 0, 0], s: [.04, .6, .04], c: '#6b4a35' }); r.draw(R.rbox(.7, .5, .6, .1), { p: [0, -.45, 0], c: '#b9794a' }); });
  const bird = R.bake('course-oiseau', r => { r.draw(R.ball, { s: [.9, .55, .5], c: '#ffffff' }); r.draw(R.ball, { p: [.45, .2, 0], s: .42, c: '#ffffff' }); r.draw(R.cone, { p: [.76, .17, 0], r: [0, 0, -PI / 2], s: [.16, .3, .16], c: '#ff9d1f' }); r.draw(R.ball, { p: [.56, .28, .17], s: .08, c: '#2b1830' }); });
  const planet = c => R.bake('course-planete' + c, r => { const C = [['#ffb14a', '#ffe0a0'], ['#ff7ab0', '#ffd0e4'], ['#4fd0c8', '#c9fff4']][c]; r.draw(R.ball, { s: 2, c: C[0] }); r.draw(R.ball, { p: [-.35, .35, .55], s: [.7, .5, .7], c: C[1] }); r.draw(R.ring, { r: [.35, 0, .3], s: [3.7, .3, 3.7], c: C[1] }); });
  const ufo = R.bake('course-soucoupe', r => { r.draw(R.ball, { s: [2.2, .6, 2.2], c: '#a9b4d8' }); r.draw(R.ball, { p: [0, .3, 0], s: [1.1, 1, 1.1], c: '#9ff5e0' }); for (let i = 0; i < 8; i++) r.draw(R.ball, { p: [cos(i / 8 * TAU) * .95, -.08, sin(i / 8 * TAU) * .95], s: .2, c: i % 2 ? '#ffe14a' : '#ff5c8a' }); });
  const spring = R.bake('course-ressort', r => { for (let i = 0; i < 4; i++) r.draw(R.ring, { p: [0, .08 + i * .11, 0], s: [.62, .7, .62], c: i % 2 ? '#c9d2ea' : '#93a0c4' }); r.draw(R.cyl, { p: [0, .5, 0], s: [.86, .12, .86], c: '#ff4d5e' }); r.draw(R.cyl, { p: [0, .565, 0], s: [.5, .02, .5], c: '#ffffff' }); });
  function tint(h) { let i = 0; while (h >= SKY[i + 1][0]) i++; const k = (h - SKY[i][0]) / (SKY[i + 1][0] - SKY[i][0]); env.bg = [mix(SKY[i][1], SKY[i + 1][1], k), mix(SKY[i][2], SKY[i + 1][2], k)]; env.fog = env.bg[1]; const n = amb === 2 ? 1 : clamp((h - 60) / 45, 0, 1); env.sky = [lerp(.7, .6, n), lerp(.74, .6, n), lerp(.9, .95, n)]; }
  function scenery() {
    if (cam < 16) R.draw(land);
    for (const q of props) {
      if (abs(q.y - cam) > 13) continue; const b = sin(T * .8 + q.r) * .3;
      if (q.y < 26 || (q.y < 60 && q.c)) R.draw(balloon(q.c), { p: [q.x + sin(T * .3 + q.r) * .4, q.y + b, q.z], r: [0, q.r + T * .15, sin(T + q.r) * .05] });
      else if (q.y < 72) { const x = ((q.x + T * 1.6 + q.r * 3 + 9) % 18) - 9; for (const [i, j] of [[0, 0], [-1.3, .5], [-1.4, -.6]]) { R.push({ p: [x + i, q.y + j + b, q.z] }); R.draw(bird, { shadow: false }); for (const s of [-1, 1]) R.draw(R.ball, { p: [-.05, .12, s * .35], r: [s * -(.3 + sin(T * 11 + i) * .7), 0, 0], s: [.42, .08, .9], c: '#dfe8ff', shadow: false }); R.pop(); } }
      else if (q.c === 2 && q.y < 150) R.draw(ufo, { p: [q.x + sin(T * .9 + q.r) * 1.6, q.y + b, q.z], r: [sin(T * 2) * .1, T * 2, sin(T * 1.3) * .2], glow: .25, shadow: false });
      else R.draw(planet(q.c), { p: [q.x, q.y + b * .4, q.z - 3], r: [.2, T * .1 + q.r, .2], s: 1.1 + (q.r % 1) * .7, glow: .22, shadow: false });
    }
    const n = amb === 2 ? 1 : clamp((cam - 52) / 35, 0, 1); if (n) for (const [x, y, z, s, o] of stars) R.draw(R.ball, { p: [x, cam - 10 + (y - cam * .3 % 20 + 20) % 20, z], s: s * n * (1 + sin(T * 3 + o) * .35), c: '#fff6d8', glow: 1, shadow: false });
    for (let h = max(10, Math.ceil((cam - 9) / 10) * 10); h < cam + 9; h += 10) { R.draw(R.box, { p: [0, h, -1.6], s: [9, .05, .02], c: '#ffffff', a: .4, glow: 1 }); R.sprite(R.text(h + ' m', { color: '#ffffff', stroke: '#3a3f86' }), { p: [-2.75, h + .32, -1.55], s: .55, a: .85 }); }
  }
  const shapes = {}; for (const k of 'nfrm') shapes[k] = cloudShape(R, k);
  function drawClouds(c, dt) {
    for (let i = 0; i < L.length; i++) {
      const q = L[i]; if (q.y < cam - 10) continue; if (q.y > cam + 10.5) break;
      squash(q, dt); const off = c < q.gone, k = off ? 0 : clamp((c - q.gone) * 4, 0, 1); if (!k) continue;
      const x = cx(q, c), y = q.y + sin(T * 1.7 + q.tw) * .04 - (1 - q.sq) * .5, s = q.w / 2 * back(k), shake = q.k === 'f' ? sin(T * 23 + q.tw) * .02 : 0;
      R.draw(shapes[q.k !== 'n' ? q.k : q.m ? 'm' : 'n'], { p: [x, y, 0], r: [0, 0, shake], s: [s * (2 - q.sq), .95 * q.sq * k, k], glow: .12 });
      if (q.k === 'r') R.draw(spring, { p: [x, y - .12, .02], s: [1, q.sq * q.sq, 1] });
    }
  }
  /* ---- moi */
  function bounce(v, q, t) {
    me.vy = v; me.sv = -10; const y = q ? q.y : 0; if (q) { q.sv = -9; q.sq = .8; }
    if (v > GV * 1.4) { stage.sfx('star'); buzz(35); spin = 1; fx.wave([me.x, y + .1, me.z], 3, '#ffe27a'); fx.burst([me.x, y + .3, me.z], 12, ['#ffe14a', '#ffffff', '#ff7ab0'], { shape: 'star', s: .3, up: 7, v: 4, life: .9 }); fx.say('Boing !', [me.x, y + 1.6, me.z], '#ffe14a', 1); }
    else { stage.sfx('jump', .55); buzz(7); fx.burst([me.x, y + .05, me.z], 4, '#ffffff', { v: 2.4, up: 1.6, s: .22, life: .4, g: 4 }); }
    if (q?.k === 'f') { q.gone = t + 2.6; stage.sfx('land', .5); fx.burst([cx(q, t), q.y - .2, 0], 12, ['#ffc4dd', '#ffffff', '#ffa3c8'], { v: 2.6, up: 2.5, s: .42, life: .6, g: 3 }); }
  }
  function play(dt, t) {
    tx = clamp(tx + finger.take(dt) * 8.4, -GX - .1, GX + .1);
    if (dead > 0) { // rattrapé par une bulle, qui le repose un peu plus bas
      dead -= dt; if (dead > .55) { me.vy -= GG * dt; me.y += me.vy * dt; return; }
      if (!bubble) { const F = L.filter(q => q.k === 'n' && !q.m && q.y < peak - 3.8), q = F[F.length - 1]; bubble = 1; me.x = tx = q ? q.x : 0; me.home = q ? q.y : 0; me.vy = 0; stage.sfx('whoosh', .5); }
      me.y = me.home + max(0, dead) * 4.5; if (dead <= 0) { bubble = 0; me.y = me.home; me.vy = GV; me.sv = -8; fx.burst([me.x, me.y + .9, me.z], 10, '#d9f6ff', { v: 3, up: 3, s: .16 }); stage.sfx('jump', .6); } return;
    }
    const ox = me.x; me.x += clamp((tx - me.x) * (1 - Math.exp(-dt / .05)), -9.5 * dt, 9.5 * dt); me.vx = ease(me.vx, dt ? (me.x - ox) / dt : 0, dt, .05);
    const y0 = me.y; me.vy = max(-19, me.vy - GG * dt); me.y += me.vy * dt; if (me.y > peak) peak = me.y; headCd -= dt;
    if (me.vy < 0) {
      if (me.y <= 0) { me.y = 0; bounce(GV, null, t); }
      else for (const q of L) { if (q.y > y0 + .1) break; if (q.y < me.y || t < q.gone || y0 < q.y - .05 || abs(me.x - cx(q, t)) > q.w / 2 + .2) continue; me.y = q.y; bounce(q.k === 'r' ? GS : GV, q, t); break; }
      const h = me.y - P.y - 1.65; if (P.on && stage.here() && me.vy < 0 && headCd <= 0 && headAt > 0 && h <= 0 && h > -.7 && abs(me.x - P.x) < .62) { headCd = .5; bounce(GV * 1.22, null, t); P.sv = -14; fx.say('Merci !', [me.x, me.y + 1.4, 1], TEAM[I].l, .9); stage.sfx('hit', .6); stage.send('h', 1); }
      headAt = h;
    } else headAt = 9;
    if (me.y < peak - 7.4) { dead = 1.35; stage.sfx('slip'); buzz([30, 30, 60]); fx.say('Oups !', [me.x, peak - 5.6, 1], '#ffffff', 1.1); }
    if (peak >= mile) { fx.burst([me.x, me.y + 1, .5], 14, ['#ffd23f', '#ff7ab0', '#7fd8ff'], { up: 6, v: 4, s: .22, shape: 'box', life: .9 }); stage.sfx('coin', .7); mile = floor(peak / 10) * 10 + 10; }
  }
  function robots(c, dt) {
    for (const o of crew) {
      const H = o.B.H; squash(o, dt); let i = max(0, o.i); while (i < H.length - 1 && H[i + 1].t <= c) i++;
      if (i !== o.i && c > 0) { o.i = i; o.sv = -9; const q = L[H[i].i]; if (q) { q.sv = -7; if (H[i].k === 'f' && abs(q.y - cam) < 9) fx.burst([cx(q, c), q.y - .1, -.4], 4, '#ffc4dd', { s: .25, g: 3 }); } }
      const j = H[i], u = clamp(c - j.t, 0, 9), k = min(1, u / j.T); o.n = o.B.at(c); o.vis = u < j.T + .25; o.cry = j.cry && u > j.v / GG; o.vy = j.v - GG * u;
      o.x = lerp(j.x, j.nx, smooth(k)); o.y = c <= j.t ? j.y : j.y + j.v * min(u, j.T + .3) - GG * min(u, j.T + .3) ** 2 / 2;
      if (over) { o.vis = true; o.y = o.B.score; }
    }
  }
  return {
    frame(dt, t, run) {
      T += dt; spin = max(0, spin - dt * 1.5); ouch -= dt;
      if (run && !seen) { seen = true; const m = recall('grimpe', stage, seed, t); if (m) { peak = m; const F = L.filter(q => q.k === 'n' && !q.m && q.y < peak - 1.5), q = F[F.length - 1]; me.y = q ? q.y : 0; me.x = tx = q ? q.x : 0; me.vy = GV; cam = peak; mile = floor(peak / 10) * 10 + 10; } }
      if (run && t >= 0) { last = t; play(dt, t); keep('grimpe', stage, seed, t, peak); } else finger.take(dt);
      if (!run && last > GD - .6 && !over) { over = true; dead = bubble = 0; me.y = peak; me.vy = 0; fx.burst([me.x, me.y + 2, 1], 18, ['#ffd23f', '#ffffff', TEAM[I].l], { up: 7, v: 4, s: .26, shape: 'star', life: 1 }); }
      const c = t < 0 ? t : last; squash(me, dt); P.step(dt); robots(c, dt); zoom = ease(zoom, over ? 1 : 0, dt, .4);
      cam = ease(cam, over ? me.y + .6 : max(1.6, peak + .9), dt, .16); tint(cam); env.at = [0, cam, 0]; R.env = env;
      const D = max(3.55 / (.4663 * (stage.canvas.clientWidth || 390) / (stage.canvas.clientHeight || 844)), 14) * (1 - zoom * .3); R.cam = { pos: [me.x * .12, cam + 2.6, D], look: [me.x * .06, cam, 0], fov: 50, near: 1, far: 140 };
      R.begin(); scenery(); drawClouds(max(0, c), dt);
      const all = [[I, r1(peak)], ...(P.on ? [[O, his]] : []), ...crew.map(o => [o.w, o.n])], { W, king } = best(all);
      if (P.on && his > 6 && !over && abs(his - cam) < 9) { R.draw(R.box, { p: [0, his, -1.2], s: [9, .07, .02], c: TEAM[O].c, a: .75, glow: 1 }); R.sprite(R.text(stage.name(O), { color: '#ffffff', stroke: TEAM[O].d }), { p: [2, his + .3, -1.1], s: .46, a: .9 }); }
      for (const [w, m, vy] of [...crew.map(o => [o.w, { ...o, z: o.w === 'c' ? -.9 : -1.1 }, o.vy]), [O, P, P.vy], [I, me, me.vy]]) {
        if ((w === O && !P.on) || m.vis === false) continue;
        const mine = w === I, sad = mine ? dead > 0 : w === O ? P.q.d : m.cry, party = over && W.includes(w), ground = m.y < .02, wait = c < 0, x = m.x, y = m.y + (over && party ? abs(sin(T * 7)) * .35 : 0);
        if (over) R.draw(shapes.n, { p: [x, m.y, m.z], s: [1.1, 1, 1], glow: .12 });
        const sp = mine ? spin * spin * TAU * 2 : 0;
        drawPerso(R, { p: [x, y, m.z], ry: clamp((m.vx || 0) * .12, -.9, .9) + sp, w, face: stage.face(w), ring: false, t: T, sq: m.sq * (wait ? 1 - .08 * abs(sin(T * 4)) : over ? 1 : 1 + clamp(abs(vy) - 6, 0, 12) * .012), pose: sad ? 'fall' : party || (!wait && !over && vy > 3) ? 'up' : null, tilt: sad ? [0, sin(T * 9) * .5] : [0, clamp(-(m.vx || 0) * .045, -.4, .4)], jump: ground || over ? 0 : .5, vy });
        if ((mine && bubble) || (w === O && P.q.d === 2)) R.draw(R.ball, { p: [x, y + .95, m.z], s: 2.5 + sin(T * 8) * .08, c: '#c9f3ff', a: .38, glow: .3 });
        if (ouch > 0 && mine) dizzy(R, x, y, m.z, T);
        if (w === king && last > 2) crown(R, x, y, m.z, T);
      }
      if (t < 1.6) YOU(stage, me.x, me.y, me.z + .2, T);
      fx.draw(dt); R.end();
      const top = max(30, ...all.map(q => q[1])) * 1.06; for (const [w, n] of all) { hud.set(w, floor(n) + ' m'); hud.at(w, n / top); } if (!P.on) { hud.set(O, '0 m'); hud.at(O, 0); }
      hud.time(GD - last, run); hud.tip(t < 2.6);
    },
    state: () => ({ x: r2(me.x), y: r2(me.y), vx: r2(me.vx), vy: r2(over || dead > 0 || last <= 0 ? 0 : me.vy), h: r1(peak), d: bubble ? 2 : dead > 0 ? 1 : 0 }),
    recv(p, age) { P.recv(p, age); his = p.h; },
    event(type) { if (type === 'h') { me.sv = -14; ouch = .7; if (me.vy > 0 && !dead) me.vy *= .8; stage.sfx('hit', .7); buzz(25); fx.say('Ma tête !', [me.x, me.y + 1.7, 1], '#ffffff', .85); } },
    dispose() { finger.off(); hud.remove(); },
    score: () => r1(peak), done: () => false, label: metres,
    me, clouds: L, cx, get dead() { return dead; }, robots: crew,
  };
}

/* ================================================================ 2. Luge en folie */
const LD = 32, LL = 640, LX = 3.5, V0 = 21, V1 = 33, LANES = [-2.8, -1.4, 0, 1.4, 2.8], LG = 17, START = { c: -2.7, a: -.85, b: .85, d: 2.7 };
const PISTES = [['', 'Piste classique'], ['neige', '⛄ Le défilé des bonshommes !'], ['foret', '🌲 Forêt serrée !'], ['saut', '🛫 Tremplins en folie !'], ['turbo', '⚡ Piste turbo !']];
/** Tout ce qu'il y a sur la piste. 's' sapin, 'b' bonhomme de neige, 'v' flèches d'élan, 't' tremplin. Il reste toujours un passage. */
function slope(seed) {
  const V = deal(seed, 'luge', PISTES), K = V.k, r = rng(seed + '|luge'), L = [], add = (k, s, i, j = 0) => L.push({ k, s: r2(s), x: r2(LANES[i] + j), hit: 0, tw: r() * 6 });
  const jumps = K === 'saut' ? V.in(34, 48) : V.in(85, 190), boosts = K === 'turbo' ? V.in(16, 24) : V.in(36, 75), firs = K === 'neige' ? V.in(0, .12) : K === 'foret' ? V.in(.88, 1) : V.in(.35, .75), dense = K === 'foret' ? V.in(.48, .58) : V.in(.26, .44), pace = K === 'foret' ? V.in(.98, 1.08) : V.in(.88, 1.2), zig = V.in(.45, 1);
  let free = floor(r() * 5), jump = 24 + r() * jumps, boost = 22 + r() * boosts;
  for (let s = 28 + r() * 16; s < LL - 22;) {
    const d = s / LL; if (r() < zig) free += r() < .5 ? -1 : 1; if (free < 0) free = 1; if (free > 4) free = 3;
    if (s > jump) { // tremplin, puis un mur à survoler (contournable par un bord)
      add('t', s, free); const gap = free > 2 ? 4 : 0; if (r() < .8) for (let i = 0; i < 5; i++) if (i !== gap && abs(i - free) < 3) add('b', s + 9.5, i, (r() - .5) * .3); jump = s + jumps * (.75 + r() * .5); free = r() < .5 ? free : gap; s += 30; continue;
    }
    for (let i = 0; i < 5; i++) if (i !== free && r() < dense + .16 * d) add(r() < firs ? 's' : 'b', s + (r() - .5) * 2.4, i, (r() - .5) * .5);
    if (s > boost) { add('v', s + 5.5, clamp(free + (r() < .5 ? -1 : 1) * floor(r() * 3), 0, 4)); boost = s + boosts * (.7 + r() * .6); }
    s += lerp(14, 11.4, d) * pace * (.9 + r() * .25);
  }
  return Object.assign(L.sort((a, b) => a.s - b.s), { V });
}
const sled = () => ({ s: 0, x: 0, v: 0, up: 0, vy: 0, ko: 0, safe: 0, end: 0 });
/** Un pas de luge : la même physique pour nous et pour les robots. Rend ce qui vient d'arriver. `to` = x visé. */
function slide(m, L, i, to, dt, t, draft = 1) {
  const s0 = m.s, ev = []; m.ko -= dt; m.safe -= dt;
  const cap = m.ko > 0 ? 6 : V0 * draft; m.v += (cap - m.v) * min(1, dt / (m.v > cap ? 1.5 : .95)); m.s += m.v * dt;
  const lim = (m.ko > 0 ? 3 : m.up > 0 ? 5 : 9) * dt; m.x = clamp(m.x + clamp((to - m.x) * min(1, dt / .07), -lim, lim), -LX, LX);
  if (m.up > 0 || m.vy > 0) { m.vy -= LG * dt; m.up += m.vy * dt; if (m.up <= 0) { m.up = m.vy = 0; m.v = min(V1, m.v + 4); ev.push(['land']); } }
  for (let j = i; j < L.length && L[j].s < m.s + 1; j++) {
    const q = L[j], w = q.k === 'v' || q.k === 't' ? 1 : q.k === 's' ? .72 : .86; if (q.s < s0 - .5 || q === m.last || abs(q.x - m.x) > w) continue;
    if (q.k === 'v' || q.k === 't') { if (m.up > .25 || q.s > m.s) continue; m.last = q; if (q.k === 'v') m.v = V1; else { m.v = max(m.v, V0 + 3); m.vy = 8.6; m.up = .01; } ev.push([q.k, q]); }
    else if (m.up < 1.15 && m.safe <= 0 && q.s < m.s + .55) { m.last = q; m.v *= q.k === 's' ? .16 : .34; m.ko = q.k === 's' ? .85 : .5; m.safe = 1.7; ev.push([q.k, q]); }
  }
  if (m.s >= LL && !m.end) { m.end = t - (m.s - LL) / max(1, m.v); ev.push(['fin']); }
  return ev;
}
const lugeScore = m => r1(m.end ? LL + (LD - m.end) * 20 : min(LL, m.s)), LEDGE = n => (n > LL ? `arrivée en ${virg(LD - (n - LL) / 20)} s` : metres(n));
/** Un robot en luge. see = distance de réaction (s), dull = rate un obstacle, want = va chercher l'élan. */
const PILOT = [{ dull: .34, want: .14, wob: .5, v: .96 }, { dull: .17, want: .48, wob: .3, v: .99 }, { dull: .06, want: .8, wob: .15, v: 1 }];
function lugeBot(seed, level, w) {
  const S = PILOT[level] || PILOT[1], r = rng(`${seed}|luge|${w}|${level}`), L = slope(seed), blind = L.map(q => r() < (q.k === 's' || q.k === 'b' ? S.dull : 1 - S.want)), m = sled(), path = [], hits = [], line = []; m.x = START[w]; let to = m.x, i = 0, think = 0;
  for (let n = 0; n * STEP <= LD; n++) {
    const t = n * STEP; path.push(m.s, m.x, m.up); line.push(lugeScore(m)); if (m.end) { m.v *= .93; m.s = min(LL + 14, m.s + m.v * STEP); continue; }
    while (i < L.length && L[i].s < m.s - 3) i++;
    if ((think -= STEP) <= 0) {
      think = .16; let top = -1e9; const wob = (r() - .5) * S.wob;
      for (const x of LANES) { let g = -abs(x - m.x) * .5; for (let j = i; j < L.length && L[j].s < m.s + m.v * 1.15 + 3; j++) { const q = L[j], far = (q.s - m.s) / max(6, m.v); if (blind[j] || far < 0) continue; const o = abs(q.x - x); if (q.k === 'v' || q.k === 't') { if (o < .8) g += q.k === 'v' ? 5 : 2.5; } else if (o < 1.15) g -= 12 / (.35 + far); } if (g > top) { top = g; to = x + wob; } }
    }
    for (const e of slide(m, L, i, to, STEP, t + STEP, S.v)) hits.push([t + STEP, e[0], e[1] ? L.indexOf(e[1]) : -1]);
  }
  return { score: line[line.length - 1], at: t => (t <= 0 ? 0 : line[min(line.length - 1, floor(t / STEP))]), path, hits };
}
function luge(stage, { seed, bots = [] }) {
  const R = stage.R, I = stage.me, O = stage.other, L = slope(seed), { amb, says } = L.V, night = amb === 1, hud = board(stage, bots, says + '\n👈  Glisse le doigt pour diriger  👉', 'h'), fx = effects(R), finger = swipe(stage), rd = rng(seed + '|virages');
  const a1 = rd() * 6, a2 = rd() * 6, a3 = rd() * 6, w1 = 3 + rd() * 4, w2 = 1 + rd() * 2.6, hill = .6 + rd() * 1.2, on = s => smooth(s / 45) * (1 - smooth((s - LL + 60) / 50)); // la piste est droite au départ et à l'arrivée
  const C = s => (w1 * sin(s / 37 + a1) + w2 * sin(s / 17 + a2)) * on(s), H = s => -s * .17 + hill * sin(s / 19 + a3) * on(s), bowl = x => { x = max(0, abs(x) - 3.7); return .5 * x - .1 * x * x / (1 + x * .35); }, put = (s, x, h = 0) => [C(s) + x, H(s) + bowl(x) + h, -s];
  const me = Object.assign(sled(), { x: START[I], sq: 1, sv: 0, lean: 0 }), P = peer({ x: START[O], y: 0, z: 0 });
  let T = 0, last = 0, over = false, tx = me.x, idx = 0, seen = false, his = 0, hisEnd = false, camX = 0, camS = 0, fov = 60, spin = 0, gust = 0, told = 0, bumpCd = 0, turnCam = 0;
  const crew = bots.map(({ w, level }) => ({ w, B: lugeBot(seed, level, w), s: 0, x: START[w], up: 0, h: 0, ko: 0, n: 0, lean: 0, spin: 0 }));
  const env = { shadow: 17, at: [0, 0, 0], ...[ // matin rose, nuit aux lanternes, grand bleu
    { sky: [.62, .58, .84], ground: [.52, .44, .66], sun: [.46, .36, .24], dir: [.55, .8, .25], fog: '#ffd9cf', near: 42, far: 105, bg: ['#7f8df2', '#ffd9cf'] },
    { sky: [.42, .46, .78], ground: [.3, .28, .55], sun: [.3, .34, .5], dir: [-.4, .9, .3], fog: '#2f2f78', near: 34, far: 98, bg: ['#0c1038', '#3d3a8c'] },
    { sky: [.52, .62, .84], ground: [.4, .5, .74], sun: [.4, .37, .29], dir: [.35, 1, .3], fog: '#d4efff', near: 46, far: 110, bg: ['#2f8bf0', '#d4efff'] }][amb] };

  /* ---- décor */
  const piste = R.geo('course-piste' + seed, () => { // tout le relief en une forme : piste claire à rayures, talus bleutés
    const X = [-19, -12, -8, -5.8, -4.6, -3.9, -3.7, -1.8, 0, 1.8, 3.7, 3.9, 4.6, 5.8, 8, 12, 19], pos = [], nor = [], col = [], idx = [], N = Math.ceil((LL + 150) / 2), W = X.length;
    for (let j = 0; j <= N; j++) for (let i = 0; i < W; i++) {
      const s = j * 2 - 40, x = X[i], p = put(s, x), dx = (bowl(x + .1) - bowl(x - .1)) / .2, dz = -(H(s + .5) - H(s - .5)) - 0, l = sqrt(dx * dx + 1 + dz * dz), k = floor((s + 400) / 8) % 2;
      pos.push(...p); nor.push(-dx / l, 1 / l, -dz / l); col.push(...(abs(x) < 3.8 ? (k ? [.9, .95, 1] : [.76, .85, 1]) : abs(x) < 4 ? [.55, .66, .98] : abs(x) < 6 ? [.93, .93, 1] : [1, .97, .98]));
      if (i && j) { const q = j * W + i; idx.push(q - W - 1, q - 1, q, q - W - 1, q, q - W); }
    }
    return { pos, nor, idx: idx.flatMap((_, i) => (i % 3 ? [] : [idx[i], idx[i + 2], idx[i + 1]])), col };
  });
  const tree = c => R.bake('course-sapin' + c, r => { const G = ['#2f8f6b', '#3aa27a', '#287a68'][c]; r.draw(R.cyl, { p: [0, .3, 0], s: [.32, .7, .32], c: '#7a4a35' }); for (let i = 0; i < 3; i++) { r.draw(R.cone, { p: [0, 1.05 + i * .72, 0], s: [1.75 - i * .42, 1.25, 1.75 - i * .42], c: G }); r.draw(R.cone, { p: [0, 1.32 + i * .72, 0], s: [1.08 - i * .26, .76, 1.08 - i * .26], c: '#ffffff' }); } });
  const trees = [0, 1, 2].map(tree);
  const snowman = R.bake('course-bonhomme', r => {
    r.draw(R.ball, { p: [0, .5, 0], s: [1.25, 1.1, 1.2], c: '#ffffff' }); r.draw(R.ball, { p: [0, 1.25, 0], s: .85, c: '#ffffff' }); r.draw(R.ball, { p: [0, 1.83, 0], s: .64, c: '#ffffff' });
    r.draw(R.cone, { p: [0, 1.82, .45], r: [PI / 2, 0, 0], s: [.15, .5, .15], c: '#ff8a1f' }); for (const s of [-1, 1]) { r.draw(R.ball, { p: [s * .13, 1.95, .28], s: .1, c: '#2b1830' }); r.draw(R.cyl, { p: [s * .6, 1.4, 0], r: [0, 0, -s * 1], s: [.07, .75, .07], c: '#7a4a35' }); }
    r.draw(R.cyl, { p: [0, 1.56, 0], s: [.66, .16, .66], c: '#e8384f' }); r.draw(R.rbox(.18, .5, .1, .04), { p: [.2, 1.32, .4], c: '#e8384f' }); r.draw(R.cyl, { p: [0, 2.12, 0], s: [.74, .07, .74], c: '#3b3560' }); r.draw(R.cyl, { p: [0, 2.34, 0], s: [.48, .42, .48], c: '#3b3560' }); r.draw(R.cyl, { p: [0, 2.2, 0], s: [.5, .1, .5], c: '#ffd23f' });
  });
  const ramp = R.bake('course-tremplin', r => { r.draw(R.rbox(2.1, .16, 2.5, .05), { p: [0, .34, .1], r: [.32, 0, 0], c: '#ff5c8a' }); for (const z of [-.7, 0, .7]) r.draw(R.rbox(1.5, .05, .28, .02), { p: [0, .45 - z * .33, .1 + z], r: [.32, 0, 0], c: '#ffffff' }); for (const s of [-1, 1]) r.draw(R.rbox(.16, .75, .16, .04), { p: [s * .92, .34, -.95], c: '#8a3f6a' }); });
  const cabin = R.bake('course-chalet', r => { r.draw(R.rbox(3.4, 2, 2.8, .1), { p: [0, 1, 0], c: '#a8663f' }); r.draw(R.box, { p: [0, 2.3, 0], s: [2, .9, 2.7], c: '#a8663f' }); for (const s of [-1, 1]) { r.draw(R.rbox(2.6, .34, 3.5, .14), { p: [s * .98, 2.6, 0], r: [0, 0, -s * .72], c: '#ffffff' }); r.draw(R.rbox(.7, .7, .1, .04), { p: [s * .95, 1.15, 1.42], c: '#ffdf7a' }); r.draw(R.rbox(.1, .7, .7, .04), { p: [s * 1.72, 1.15, 0], c: '#ffdf7a' }); } r.draw(R.rbox(.7, 1.3, .1, .04), { p: [0, .65, 1.42], c: '#6b3d2a' }); r.draw(R.rbox(.5, 1.3, .5, .06), { p: [1, 3.1, -.5], c: '#b9a3b8' }); });
  const gate = c => R.bake('course-porte' + c, r => { const A = c ? '#ffd23f' : '#7c5cff', B = c ? '#e8384f' : '#ff5c8a'; for (const s of [-1, 1]) for (let i = 0; i < 9; i++) r.draw(R.cyl, { p: [s * 4.3, .4 + i * .8, 0], s: [.5, .8, .5], c: i % 2 ? '#ffffff' : B }); r.draw(R.rbox(9.6, 1.3, .4, .2), { p: [0, 7.2, 0], c: A }); for (let i = 0; i < 12; i++) r.draw(R.ball, { p: [(i - 5.5) * .82, 7.95, 0], s: .28, c: i % 2 ? '#ffffff' : B }); if (c) for (let i = 0; i < 14; i++) for (let j = 0; j < 2; j++) r.draw(R.box, { p: [(i - 6.5) * .53, .03, j * .53], s: [.53, .03, .53], c: (i + j) % 2 ? '#ffffff' : '#2b1830' }); });
  const hull = w => R.bake('course-luge' + w, r => { const Q = TEAM[w]; r.draw(R.rbox(1.02, .42, 1.7, .2), { p: [0, .34, 0], c: Q.c }); r.draw(R.rbox(1.1, .1, 1.5, .05), { p: [0, .5, -.02], c: Q.l }); r.draw(R.ball, { p: [0, .4, .82], s: [.98, .5, .7], c: Q.c }); for (const s of [-1, 1]) { r.draw(R.rbox(.1, .1, 2.1, .04), { p: [s * .4, .06, .05], c: '#fff3d6' }); r.draw(R.cyl, { p: [s * .4, .2, .95], r: [.7, 0, 0], s: [.09, .4, .09], c: '#fff3d6' }); r.draw(R.cyl, { p: [s * .4, .15, -.5], s: [.08, .25, .08], c: '#fff3d6' }); } r.draw(R.star, { p: [0, .56, .95], r: [-.9, 0, 0], s: [.34, .34, .3], c: '#ffffff' }); });
  const hulls = {}; for (const w of ['a', 'b', ...bots.map(b => b.w)]) hulls[w] = hull(w);
  const woods = Array.from({ length: 300 }, (_, i) => { const s = i * 2.7 - 34, side = i % 2 ? 1 : -1; return { s, x: side * (5.6 + rd() * rd() * 9), k: i % 46 === 20 ? 'c' : floor(rd() * 3), z: .95 + rd() * .75, r: rd() * 6 }; });
  const lamps = Array.from({ length: Math.ceil(LL / 24) }, (_, i) => ({ s: i * 24 + 10, c: ['#ffd23f', '#ff7ab0', '#7fe0ff', '#9dff8f'][i % 4] }));
  const flakes = Array.from({ length: 34 }, () => [rd(), rd(), rd()]);
  function scenery(s0) {
    const near = s0 - 9, far = s0 + 88; R.draw(piste);
    for (const q of woods) { if (q.s < near || q.s > far) continue; if (q.k === 'c') R.draw(cabin, { p: put(q.s, (q.x < 0 ? -1 : 1) * 9.5, -.3), r: [0, q.x < 0 ? .7 : -.7, 0] }); else R.draw(trees[q.k], { p: put(q.s, q.x, -.15), r: [0, q.r, sin(T * 1.4 + q.r) * .03], s: q.z * 1.25 }); }
    for (const q of lamps) { if (q.s < near || q.s > far) continue; for (const s of [-1, 1]) { R.draw(R.cyl, { p: put(q.s, s * 4.25, .6), s: [.09, 1.4, .09], c: '#6b5a8c' }); R.draw(R.ball, { p: put(q.s, s * 4.25, 1.4), s: night ? .44 : .36, c: q.c, glow: night ? 1 : .85, shadow: false }); if (night) R.draw(R.disc, { p: put(q.s, s * 3.9, .05), s: 3.4, c: q.c, a: .22, glow: 1 }); } }
    if (near < 4) R.draw(gate(0), { p: put(-3, 0) }); if (far > LL) R.draw(gate(1), { p: put(LL, 0) });
    for (const [a, b, c] of flakes) { const y = 1 - (T * .16 * (.7 + c * .6) + b) % 1, z = ((c * 40 + camS * .9) % 22 + 22) % 22; R.draw(R.ball, { p: [camX + (a - .5) * 12 + sin(T + b * 9) * .5, H(s0) + y * 9 - .5, -(s0 - 3 + z)], s: .08 + c * .06, c: '#ffffff', glow: .9, shadow: false }); }
  }
  function things(s0, dt) {
    for (const q of L) {
      if (q.s < s0 - 7) continue; if (q.s > s0 + 84) break; const g = q.k === 'v' || q.k === 't' ? 0 : q.hit, sz = turnCam > .3 ? 1 : clamp((q.s - s0 + 4.2) / 2.2, 0, 1); if (!sz) continue; // ce qu'on vient de passer rétrécit pour ne pas cacher la luge q.shake = ease(q.shake || 0, 0, dt, .2);
      if (q.k === 's') R.draw(trees[1], { p: put(q.s, q.x), r: [q.shake * sin(T * 30) * .25, q.tw, q.shake * .3], s: [.86 * sz, sz, .86 * sz] });
      else if (q.k === 'b') { if (!g) R.draw(snowman, { p: put(q.s, q.x), r: [0, sin(T * 1.5 + q.tw) * .25, sin(T * 3 + q.tw) * .06 + q.shake * sin(T * 34) * .3], s: .86 * sz }); else { R.draw(R.ball, { p: put(q.s, q.x, .1), s: [1.4, .5, 1.2], c: '#ffffff' }); R.draw(R.cone, { p: put(q.s, q.x, .5), r: [.4, 0, .3], s: [.15, .5, .15], c: '#ff8a1f' }); } }
      else if (q.k === 't') R.draw(ramp, { p: put(q.s, q.x) });
      else for (let i = 0; i < 3; i++) { const k = (T * 2.4 - i * .33) % 1, tilt = [-PI / 2 - atan2(H(q.s + .5) - H(q.s - .5), 1) * -1, 0, 0]; R.sprite(chevron, { p: put(q.s - 1.1 + i * 1.05, q.x, .1), s: 1.7, flat: tilt, a: .55 + .45 * max(0, sin(k * TAU)) }); }
    }
  }
  const chevron = R.texture('course-chevron', 150, 130, x => { x.lineWidth = 30; x.lineJoin = 'round'; x.lineCap = 'round'; for (const [w, c] of [[34, '#ffffff'], [22, '#ff7a1f']]) { x.lineWidth = w; x.strokeStyle = c; x.beginPath(); x.moveTo(24, 106); x.lineTo(75, 26); x.lineTo(126, 106); x.stroke(); } });
  const smash = (q, n = 14, mine) => { if (mine) q.hit = 1; else q.shake = 1; fx.burst(put(q.s, q.x, 1), n, ['#ffffff', '#e3efff'], { v: 4, up: 5, s: .42, life: .8, vz: -5 }); };

  function play(dt, t) {
    tx = clamp(tx + finger.take(dt) * 9.2, -LX - .2, LX + .2); bumpCd -= dt; const gap = P.y - me.s, wind = P.on && stage.here() && !hisEnd && gap > 2.5 && gap < 26 && !me.end; gust = ease(gust, wind ? 1 : 0, dt, .3);
    if (me.end) { me.v = ease(me.v, 0, dt, .55); me.s = min(LL + 13, me.s + me.v * dt); me.x = ease(me.x, START[I] * 1.2, dt, .5); return; }
    while (idx < L.length && L[idx].s < me.s - 3) idx++;
    const x0 = me.x;
    for (const [k, q] of slide(me, L, idx, tx, dt, t, 1 + gust * .07)) {
      if (k === 'v') { stage.sfx('whoosh', 1); stage.sfx('go'); buzz(20); fx.say('Turbo !', () => put(me.s + .5, me.x, 1.5 + me.up), '#ffb03a', 1); me.sv = 5; }
      if (k === 't') { stage.sfx('jump', 1); buzz(15); me.sv = 8; fx.burst(put(me.s, me.x, .2), 8, '#ffffff', { v: 3, up: 4, s: .3, vz: -8 }); }
      if (k === 'land') { stage.sfx('land', 1); me.sv = -10; buzz(20); fx.burst(put(me.s + .6, me.x, .1), 10, '#ffffff', { v: 4, up: 3, s: .32, vz: -me.v * .8 }); fx.say('Youhou !', () => put(me.s + .5, me.x, 1.4 + me.up), '#ffffff', .9); }
      if (k === 's') { q.shake = 1; spin = 1; tx = me.x = clamp(q.x + (x0 < q.x ? -1.25 : 1.25), -LX, LX); stage.sfx('bad'); stage.sfx('land', 1); stage.shake(); buzz([50, 40, 80]); me.sv = -11; fx.burst(put(q.s, q.x, 2), 16, ['#ffffff', '#3aa27a'], { v: 3, up: 3, s: .32, life: .9 }); fx.say('Aïe !', () => put(me.s + .5, me.x, 1.8 + me.up), '#ff6b7d', 1.1); }
      if (k === 'b') { smash(q, 14, true); stage.sfx('hit', 1); stage.sfx('land', 1); buzz([30, 30, 40]); me.sv = -8; fx.say('Splotch !', () => put(me.s + .5, me.x, 1.8 + me.up), '#bfe0ff', 1); }
      if (k === 's' || k === 'b') stage.send('x', L.indexOf(q));
      if (k === 'fin') { stage.sfx('win'); stage.flash(`${virg(LD - (lugeScore(me) - LL) / 20)} s !`, 1500); buzz([30, 40, 90]); fx.burst(put(LL, me.x, 2), 30, ['#ffd23f', '#ff5c8a', '#7fd8ff', '#ffffff'], { v: 5, up: 8, s: .26, shape: 'box', life: 1.3, vz: -8 }); stage.push(); }
    }
    const ds = me.s - P.y, dx = me.x - P.x; if (P.on && stage.here() && abs(ds) < 1.5 && abs(dx) < 1.05 && bumpCd <= 0 && abs(me.up - P.up) < .8) { bumpCd = .45; tx = clamp(me.x + (dx < 0 || (dx === 0 && I === 'a') ? -1 : 1) * 1.3, -LX, LX); me.sv -= 5; P.sv -= 5; stage.sfx('hit', .6); buzz(18); fx.burst(put(me.s, (me.x + P.x) / 2, .6), 6, '#ffffff', { s: .2 }); }
    if (me.up <= 0 && me.v > 8) { if (Math.random() < dt * me.v * 1.6) fx.burst(put(me.s - .8, me.x + (Math.random() - .5) * .8, .05), 1, me.v > V0 + 3 ? ['#ffd9a0', '#ffffff'] : '#ffffff', { v: .8, up: 2, s: .26, life: .45, vz: -me.v * .55 }); }
  }
  function robots(c) {
    for (const o of crew) {
      const B = o.B, f = clamp(c / STEP, 0, B.path.length / 3 - 1.001), i = floor(f) * 3, k = f - floor(f), x = lerp(B.path[i + 1], B.path[i + 4], k); o.lean = ease(o.lean, (x - o.x) * 9, .016, .08); o.s = lerp(B.path[i], B.path[i + 3], k); o.x = x; o.up = lerp(B.path[i + 2], B.path[i + 5], k); o.n = B.at(c); o.ko -= .016; o.spin = max(0, o.spin - .02);
      for (; o.h < B.hits.length && B.hits[o.h][0] <= c; o.h++) { const [at, e, j] = B.hits[o.h]; if (c - at > .4) continue; if (e === 's') { L[j].shake = 1; o.ko = .85; o.spin = 1; } if (e === 'b') { o.ko = .5; if (abs(o.s - me.s) < 40) smash(L[j], 7); } }
    }
  }
  function rider(w, s, x, up, lean, ko, sp, m, win) {
    const pitch = up > 0 ? .25 * clamp((m.vy || 0) / 7, -1, 1) : atan2(H(s + .6) - H(s - .6), 1.2), yaw = PI - atan2(C(s + .6) - C(s - .6), 1.2) - lean * .06 + sp * sp * TAU * 1.5, p = put(s, x, up);
    if (up > .1) R.draw(R.disc, { p: put(s, x, .06), s: 1.3, c: '#3a3f86', a: .3 });
    const hop = win ? abs(sin(T * 7)) * .3 : 0; R.push({ p, r: [pitch, yaw, clamp(lean * .05, -.35, .35)] }); R.draw(hulls[w]); R.pop();
    drawPerso(R, { p: [p[0], p[1] + .16 + hop, p[2]], ry: yaw, w, face: stage.face(w), ring: false, t: T, sq: m.sq || 1, run: 0, pose: ko > 0 ? 'fall' : win || up > .15 ? 'up' : null, tilt: [clamp(pitch * .5, -.3, .3), clamp(lean * .07, -.45, .45)], jump: .3 }); return p;
  }
  return {
    frame(dt, t, run) {
      T += dt; spin = max(0, spin - dt * 1.2);
      if (run && !seen) { seen = true; const m = recall('luge', stage, seed, t); if (m) { Object.assign(me, m, { up: 0, vy: 0, last: null }); tx = me.x; } }
      if (run && t >= 0) { last = min(t, LD); play(dt, t); keep('luge', stage, seed, t, { s: me.s, x: me.x, v: me.v, end: me.end }); } else finger.take(dt);
      if (!run && last > LD - .6 && !over) { over = true; if (me.up > 0) me.up = 0; }
      if (over && !me.end) me.v = 0;
      const c = t < 0 ? 0 : last, x1 = me.x; squash(me, dt); P.step(dt); P.up = ease(P.up || 0, P.q?.u || 0, dt, .04); robots(c); me.lean = ease(me.lean, clamp((x1 - (me.px ?? x1)) / max(dt, .004), -9, 9), dt, .06); me.px = x1; P.lean = ease(P.lean || 0, clamp((P.x - (P.px ?? P.x)) / max(dt, .004), -9, 9), dt, .09); P.px = P.x;
      if (c - told > 7 && run) told = c;
      const intro = smooth((2.6 + max(-2.6, t)) / 1.9) * (t < -8 ? 0 : 1); turnCam = ease(turnCam, me.end ? 1 : 0, dt, .5); // caméra : devant avant le départ, derrière pendant la course, puis vers l'arrivée
      camS = me.end ? ease(camS, LL + 13, dt, .3) : me.s; camX = ease(camX, me.x * .72, dt, .1); fov = ease(fov, 60 + clamp(me.v - 18, 0, 14) * .9, dt, .25);
      const s0 = camS, A = (1 - intro) * (1 - .0) + turnCam, ang = PI * clamp(A, 0, 1), rad = 8.2 + (1 - intro) * .8 + turnCam * 1.5, cs = s0 - cos(ang) * rad, ex = C(cs) * (1 - turnCam) + camX * intro * (1 - turnCam) + sin(ang) * 2 * (A < 1 ? 1 : 0), look = s0 + cos(ang) * 6.5 * (1 - turnCam * .2), hy = max(H(cs) + 2.3, H(s0) + 4.6 + turnCam * .6);
      R.cam = { pos: [ex, hy + me.up * .35, -cs], look: [C(look) * (1 - turnCam) + camX * intro * .8 * (1 - turnCam), H(s0 + cos(ang) * 4) + 1 + me.up * .5, -look], fov, near: .5, far: 170 };
      env.at = [C(s0 + 7), H(s0 + 7), -(s0 + 7 * cos(ang))]; R.env = env; R.begin(); scenery(turnCam > .5 ? s0 - 62 : s0 - 2); things(turnCam > .5 ? s0 - 62 : s0, dt);
      const all = [[I, lugeScore(me)], ...(P.on ? [[O, his]] : []), ...crew.map(o => [o.w, o.n])], { W, king } = best(all), won = w => (over && W.includes(w)) || (w === I ? me.end : w === O ? hisEnd : all.find(q => q[0] === w)[1] > LL);
      for (const o of crew) if (o.s > s0 - 4 - turnCam * 60) { const p = rider(o.w, o.s, o.x, o.up, o.lean, o.ko, o.spin, o, won(o.w)); if (o.w === king && c > 2) crown(R, p[0], p[1] + .2, p[2], T); }
      if (P.on && P.y > s0 - 4 - turnCam * 60) { const p = rider(O, P.y, P.x, P.up, P.lean, P.q.k ? 1 : 0, 0, P, won(O)); if (O === king && c > 2) crown(R, p[0], p[1] + .2, p[2], T); if (P.y > s0 + 14) R.sprite(R.text(stage.name(O), { color: '#ffffff', stroke: TEAM[O].d }), { p: [p[0], p[1] + 3, p[2]], s: .5 + (P.y - s0) * .022, bias: 80 }); }
      { const blink = me.safe > 0 && me.ko <= 0 && sin(T * 40) > .4; if (!blink) { const p = rider(I, me.s, me.x, me.up, me.lean, me.ko, spin, me, won(I)); if (I === king && c > 2) crown(R, p[0], p[1] + .2, p[2], T); if (me.ko > 0) dizzy(R, ...p, T); if (t < 1.6 && intro > .5) YOU(stage, p[0], p[1] + .2, p[2], T); } }
      if ((gust > .2 || me.v > V0 + 4) && !me.end) for (let i = 0; i < 7; i++) { const k = (T * 2.2 + i * .37) % 1, a = i * 2.4; R.draw(R.box, { p: put(me.s + 9 - k * 15, me.x + cos(a) * 1.9, 1.2 + sin(a) * 1), s: [.035, .035, 2.4], c: gust > .2 && me.v < V0 + 4 ? TEAM[O].l : '#ffffff', a: .5 * sin(k * PI), glow: 1 }); }
      fx.draw(dt); R.end();
      for (const [w, n] of all) { hud.set(w, n > LL ? '🏁 ' + virg(LD - (n - LL) / 20) : floor(n) + ' m'); hud.at(w, n / LL); } if (!P.on) { hud.set(O, '0 m'); hud.at(O, 0); }
      hud.time(LD - last, run); hud.tip(t < 2.6);
    },
    state: () => ({ x: r2(me.x), y: r2(me.s), vy: r2(over ? 0 : me.v), u: r2(me.up), k: me.ko > 0 ? 1 : 0, n: lugeScore(me), e: me.end ? 1 : 0 }),
    recv(p, age) { P.recv(p, age); his = p.n; hisEnd = !!p.e; },
    event(type, i) { if (type === 'x' && L[i]) { const q = L[i]; P.sv = -9; if (q.k === 'b') smash(q, 8); else q.shake = 1; if (abs(P.y - me.s) < 30) stage.sfx('land', .5); } },
    dispose() { finger.off(); hud.remove(); },
    score: () => lugeScore(me), done: () => !!me.end, label: LEDGE,
    me, L, peer: P,
  };
}

/* ================================================================ 3. Gare aux requins */
const RD = 30, RR = 4.15, STAYF = 4.2, FALLF = .75, PASS = 1.15, WARN = 1.75, REACH = 8.2, FISH = { p: 1, m: 2, g: 5 };
const shark = (q, c) => { const k = (c - q.t) / PASS; return { k, u: lerp(-REACH, REACH, k), y: 6.4 * k * (1 - k) - .75 }; }; // le bond : k de 0 à 1 le long de la corde
const inJaws = (q, c, x, z) => { const s = shark(q, c); if (s.k < .12 || s.k > .88) return false; return abs(x * q.ux + z * q.uz - s.u) < 1.05 && abs(x * q.uz - z * q.ux - q.o) < q.w; };
const MERS = [['', 'Mer agitée'], ['petits', '🐟 Des petits requins, plein !'], ['gros', '🦈 Rien que des gros !'], ['banc', '🌊 Les poissons arrivent en bancs !'], ['or', '✨ Marée dorée !']];
/** Requins et poissons, tirés de la graine. Un requin : direction (ux, uz), décalage o, demi-largeur w, instant t du bond. Poissons : k, t, x, z. */
function tide(seed) {
  const V = deal(seed, 'requin', MERS), K = V.k, r = rng(seed + '|requin'), S = [], F = [], W = K === 'petits' ? .6 : .82;
  const bite = (t, a, o, big = false) => { if (t > RD - 1.4) return; const x = r2(cos(a)), z = r2(sin(a)), l = hyp(x, z); S.push({ t: r2(t), ux: x / l, uz: z / l, o: r2(o), w: big ? 1.5 : W, big }); }, off = m => (r() * 2 - 1) * m;
  const wait = K === 'petits' ? V.in(1.25, 1.6) : K === 'gros' ? V.in(2.2, 2.7) : V.in(1.7, 2.5), rush = V.in(.6, .85), combo = V.in(.15, .55), giants = K === 'gros' ? 1 : V.in(.06, .26);
  for (let t = V.in(1.9, 5); t < RD - 1.4; t += lerp(wait, wait * rush, t / RD) * (.75 + r() * .5)) { // seul, croisés, en râteau, ou un géant
    const a = r() * TAU, u = r(), mix = t > 6 && r() < combo + t / 90; if (r() < giants && t > 4) { bite(t, a, off(2.2), true); t += .5; continue; }
    if (!mix) bite(t, a, off(2.6)); else if (u < .45) { bite(t, a, off(2.4)); bite(t + r() * .3, a + PI / 2 + off(.4), off(2.4)); } else if (u < .75) { const s = r() < .5 ? 1 : -1, n = K === 'petits' ? 4 : 3; for (let i = 0; i < n; i++) bite(t + i * .5, a, s * (i - (n - 1) / 2) * (6 / n)); t += .8; } else { const o = 1.3 + r() * 1.3; bite(t, a, o); bite(t, a + PI, o); }
  }
  const drop = (k, t, X, Z) => { let x, z; for (let i = 0; i < 16; i++) { do { x = X === undefined ? off(RR) : X + off(1.5); z = Z === undefined ? off(RR) : Z + off(1.5); } while (hyp(x, z) > RR - .55); if (F.every(o => abs(o.t - t) > 3 || hyp(o.x - x, o.z - z) > (X === undefined ? 1.2 : .7))) break; } F.push({ k, t: r2(t), x: r2(x), z: r2(z), tw: r() * 6 }); };
  const kind = () => { const u = r(); return u < gold ? 'g' : u < gold + mid ? 'm' : 'p'; }, gold = K === 'or' ? V.in(.2, .28) : V.in(.05, .13), mid = V.in(.16, .4), pace = V.in(.5, .72) * (K === 'or' ? 1.45 : 1);
  if (K === 'banc') for (let t = V.in(.3, 1.4); t < RD - 2.2; t += V.in(2.6, 4)) { const a = r() * TAU, d = sqrt(r()) * (RR - 1.5), n = 4 + floor(r() * 4); for (let i = 0; i < n; i++) drop(kind(), t + i * .09, cos(a) * d, sin(a) * d); }
  else for (let t = V.in(.2, 1.4); t < RD - 2; t += pace * (.6 + r() * .8)) drop(kind(), t);
  if (K !== 'banc') { const n = 1 + floor(r() * 3); for (let j = 0; j < n; j++) { const t = 4 + r() * 21, a = r() * TAU, m = 3 + floor(r() * 3); for (let i = 0; i < m; i++) drop(i ? 'p' : kind(), t + i * .1, cos(a) * 2, sin(a) * 2); } }
  return { S: S.sort((a, b) => a.t - b.t), F: F.sort((a, b) => a.t - b.t), V };
}
/** Un robot sur le radeau : va au poisson le plus rentable, s'écarte des couloirs annoncés (s'il les a vus). */
const SWIM = [{ v: 2.5, skip: .42, care: .72, rest: .9, see: .85 }, { v: 3.1, skip: .3, care: .86, rest: .55, see: 1.05 }, { v: 3.8, skip: .18, care: .95, rest: .3, see: 1.35 }];
const WAYS = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]];
function sharkBot(seed, level, w) {
  const Q = SWIM[level] || SWIM[1], r = rng(`${seed}|requin|${w}|${level}`), { S, F } = tide(seed), jaws = S.map(q => ({ ...q, seen: r() < Q.care })), food = F.map(q => ({ ...q, no: r() < Q.skip })), path = [], picks = [], hits = [], line = [];
  let x = w === 'c' ? -1.6 : 1.6, z = -1.8, n = 0, out = -1, by = null, rest = r() * .5;
  for (let i = 0; i * STEP <= RD; i++) {
    const t = i * STEP; let mx = 0, mz = 0;
    if (t < out) { path.push(x, z, 1); line.push(n); continue; }
    if (by) { by = null; x = z = 0; }
    const near = jaws.filter(q => q.seen && q.t - t < Q.see && t < q.t + PASS), risk = (x, z) => { let m = 0; for (const q of near) m += max(0, q.w + .4 - abs(x * q.uz - z * q.ux - q.o)) * (q.t - t < .5 ? 2 : 1); return m; };
    if (near.length && risk(x, z)) { let low = 1e9; for (const [a, b] of WAYS) { const X = x + a * Q.v * .4, Z = z + b * Q.v * .4, l = hyp(X, Z), g = l > RR - .35 ? (RR - .35) / l : 1, k = risk(X * g, Z * g) + risk(x + a * Q.v * .15, z + b * Q.v * .15) * .3 + (a || b ? 0 : .05); if (k < low) { low = k; mx = a; mz = b; } } } // la direction qui sort de tous les couloirs vus
    else if (t > rest) {
      let top = 0, goal = null;
      for (const q of food) { if (q.done || q.no || t < q.t - .1) continue; const d = hyp(q.x - x, q.z - z), at = max(q.t, t + d / Q.v); if (at > q.t + STAYF - .1 || near.some(j => abs(q.x * j.uz - q.z * j.ux - j.o) < j.w + .3)) continue; const g = FISH[q.k] / (at - t + .4); if (g > top) { top = g; goal = q; } }
      if (goal) { const d = hyp(goal.x - x, goal.z - z); if (d > .1) { mx = (goal.x - x) / d; mz = (goal.z - z) / d; } }
    }
    x += mx * Q.v * STEP; z += mz * Q.v * STEP; const l = hyp(x, z); if (l > RR - .35) { x *= (RR - .35) / l; z *= (RR - .35) / l; }
    for (let k = 0; k < food.length; k++) { const q = food[k]; if (!q.done && t >= q.t && t < q.t + STAYF && hyp(q.x - x, q.z - z) < .62) { q.done = true; n += FISH[q.k]; picks.push([k, t]); rest = t + r() * Q.rest; } }
    for (let k = 0; k < jaws.length; k++) if (inJaws(jaws[k], t, x, z)) { const lost = min(4, n); n -= lost; out = t + 2.2; by = jaws[k]; hits.push([t, lost, k]); break; }
    path.push(x, z, 0); line.push(n);
  }
  return { score: n, at: t => (t <= 0 ? 0 : line[min(line.length - 1, floor(t / STEP))]), path, picks, hits };
}
const walker = (x, z) => ({ x, y: 0, z, vx: 0, vy: 0, vz: 0, kx: 0, kz: 0, ry: 0, run: 0, ph: 0, sq: 1, sv: 0, bump: 0 });
function requin(stage, { seed, bots = [] }) {
  const R = stage.R, I = stage.me, O = stage.other, joy = stage.joystick(), { S, F, V: { amb, says } } = tide(seed), hud = board(stage, bots, says + '\nLe pouce pour courir : évite le rouge'), fx = effects(R), SEA = ['#1b9c9f', '#19b4e0', '#23408f'][amb], FISHY = S.length > 2 ? S[S.length - 3].t - WARN : 99;
  const side = w => (w === 'a' ? -1.3 : 1.3), me = walker(side(I), 1.2), P = peer(walker(side(O), 1.2));
  let T = 0, last = 0, over = false, score = 0, his = 0, out = 0, by = null, safe = 0, joyT = 0, hisJoy = 0, seen = false, tiltX = 0, tiltZ = 0, told = 0, from = [0, 0];
  const crew = bots.map(({ w, level }) => { const B = sharkBot(seed, level, w); return { w, B, m: walker(B.path[0], B.path[1]), p: 0, h: 0, n: 0, joy: 0, by: null, at: -9 }; });
  const env = { near: 24, far: 62, shadow: 10, at: [0, 0, 0], ...[ // couchant, lagon de midi, pleine lune
    { sky: [.86, .7, .68], ground: [.36, .3, .5], sun: [.78, .52, .3], dir: [-.6, .8, -.35], fog: '#ff9f7a', bg: ['#ff7f6b', '#ffb37a'] },
    { sky: [.74, .82, .94], ground: [.4, .46, .5], sun: [.62, .57, .44], dir: [.35, 1, .3], fog: '#a8ecff', bg: ['#5fd0ff', '#c9f6ff'] },
    { sky: [.5, .56, .9], ground: [.26, .24, .5], sun: [.42, .46, .62], dir: [.4, .9, -.4], fog: '#1c2560', bg: ['#0d1238', '#2d3b86'] }][amb] };

  /* ---- formes */
  const raft = R.bake('course-radeau', r => {
    for (let i = 0; i < 11; i++) { const x = (i - 5) * .8, l = 2 * sqrt(max(.5, 4.5 * 4.5 - x * x)); r.draw(R.cyl, { p: [x, -.42, 0], r: [PI / 2, 0, 0], s: [.84, l, .84], c: ['#c98a4f', '#d99b5c', '#bd7d45'][i % 3] }); for (const s of [-1, 1]) r.draw(R.cyl, { p: [x, -.42, s * l / 2], r: [PI / 2, 0, 0], s: [.62, .03, .62], c: '#f0cf98' }); }
    r.draw(R.cyl, { p: [0, -.09, 0], s: [8.5, .16, 8.5], c: '#e2ac6c' }); for (let i = -5; i < 5; i++) { const x = i * .8 + .4, l = 2 * sqrt(4.2 * 4.2 - x * x); r.draw(R.box, { p: [x, -.005, 0], s: [.05, .02, l], c: '#a96a3a' }); }
    for (let i = 0; i < 40; i++) { const a = i / 40 * TAU; r.draw(R.ball, { p: [cos(a) * 4.3, .05, sin(a) * 4.3], s: [.5, .3, .5], c: i % 4 < 2 ? '#ffffff' : '#ff5f57' }); }
  });
  const flag = R.bake('course-mat', r => { r.draw(R.cyl, { p: [0, 1.5, 0], s: [.16, 3.2, .16], c: '#8a5a3c' }); r.draw(R.ball, { p: [0, 3.15, 0], s: .3, c: '#ffd23f' }); });
  const cloth = R.texture('course-pavillon', 200, 130, x => { x.fillStyle = '#2b2350'; x.beginPath(); x.moveTo(4, 6); x.lineTo(196, 22); x.lineTo(170, 65); x.lineTo(196, 108); x.lineTo(4, 124); x.fill(); x.font = '78px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🐟', 88, 70); });
  const body = R.bake('course-requin', r => { // nez vers +z, environ 3 de long
    const A = '#7ba6d8', B = '#f6faff'; r.draw(R.ball, { p: [0, 0, 0], s: [1.15, 1.1, 3], c: A }); r.draw(R.ball, { p: [0, -.16, .12], s: [.98, .9, 2.7], c: B }); r.draw(R.ball, { p: [0, .16, 1.05], s: [.82, .6, 1.3], c: A });
    r.draw(R.cone, { p: [0, .85, -.1], r: [-.45, 0, 0], s: [.2, 1, .95], c: A }); for (const s of [-1, 1]) { r.draw(R.cone, { p: [s * .8, -.12, .25], r: [-.5, 0, -s * 1.95], s: [.6, 1.05, .16], c: A }); r.draw(R.ball, { p: [s * .36, .26, 1.12], s: .3, c: '#ffffff' }); r.draw(R.ball, { p: [s * .42, .27, 1.23], s: .15, c: '#1d1535' }); r.draw(R.rbox(.36, .08, .1, .03), { p: [s * .36, .45, 1.17], r: [0, 0, s * .45], c: '#4d739f' }); }
    r.draw(R.ball, { p: [0, -.2, 1.12], s: [.74, .5, .72], c: '#b3283f' }); for (let i = 0; i < 9; i++) { const a = (i / 8 - .5) * 2.5; r.draw(R.cone, { p: [sin(a) * .35, -.02, 1.1 + cos(a) * .36], r: [PI, 0, 0], s: [.13, .2, .13], c: '#ffffff' }); r.draw(R.cone, { p: [sin(a) * .32, -.38, 1.08 + cos(a) * .33], s: [.12, .18, .12], c: '#ffffff' }); }
  });
  const tail = R.bake('course-queue', r => { r.draw(R.ball, { p: [0, 0, -.3], s: [.42, .5, 1], c: '#7ba6d8' }); r.draw(R.cone, { p: [0, .5, -.75], r: [-.7, 0, 0], s: [.16, 1.1, .5], c: '#7ba6d8' }); r.draw(R.cone, { p: [0, -.35, -.7], r: [-2.4, 0, 0], s: [.14, .8, .42], c: '#7ba6d8' }); });
  const fin = R.extrude('course-aileron', [[-.55, 0], [.55, 0], [.38, .5], [.42, 1.05], [.05, .85], [-.3, .45]], .16, .05);
  const fish = {}; for (const [k, a, b] of [['p', '#7fd4ff', '#e6f8ff'], ['m', '#ff7d6b', '#ffe1c9'], ['g', '#ffc61f', '#fff0a0']]) fish[k] = R.bake('course-poisson-' + k, r => { r.draw(R.ball, { s: [1, .62, .34], c: a }); r.draw(R.ball, { p: [.05, -.09, 0], s: [.8, .42, .36], c: b }); r.draw(R.cone, { p: [-.6, 0, 0], r: [0, 0, -PI / 2], s: [.62, .42, .12], c: a }); r.draw(R.cone, { p: [0, .34, 0], r: [0, 0, .5], s: [.4, .3, .08], c: a }); for (const s of [-1, 1]) { r.draw(R.ball, { p: [.3, .09, s * .14], s: .17, c: '#ffffff' }); r.draw(R.ball, { p: [.33, .09, s * .2], s: .09, c: '#1d1535' }); } });
  const rock = R.bake('course-ilot', r => { r.draw(R.ball, { p: [0, -.4, 0], s: [4.4, 1.8, 3], c: '#8b6a86' }); r.draw(R.ball, { p: [.3, .1, 0], s: [3.4, 1.2, 2.2], c: '#f7d59b' }); r.draw(R.cyl, { p: [.2, 1.5, 0], r: [0, 0, .15], s: [.28, 2.6, .28], c: '#a86d45' }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; r.draw(R.ball, { p: [cos(a) * .85, 2.75, sin(a) * .85], r: [0, -a, -.45], s: [1.8, .2, .6], c: i % 2 ? '#2f9f7f' : '#4cc08f' }); } });
  const crate = R.bake('course-caisse', r => { r.draw(R.rbox(1.1, 1, 1.1, .08), { c: '#c98a4f' }); for (const s of [-1, 1]) { r.draw(R.box, { p: [0, .3 * s, 0], s: [1.16, .12, 1.16], c: '#a96a3a' }); } });
  const ring = R.bake('course-bouee', r => { for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; r.draw(R.ball, { p: [cos(a) * .55, 0, sin(a) * .55], s: [.42, .36, .42], c: i % 4 < 2 ? '#ffffff' : '#ff5f57' }); } });

  function scenery() {
    R.draw(R.grid(90, 90, 60), { p: [0, -.75, -8], c: SEA, water: 1, shadow: false });
    for (let i = 0; i < 3; i++) { const k = (T * .25 + i / 3) % 1; R.draw(R.ring, { p: [0, -.66, 0], s: [9.6 + k * 3.4, .1, 9.6 + k * 3.4], c: '#d8fff2', a: .4 * (1 - k), glow: .6 }); }
    for (const [x, z, s, r] of [[-5.4, -9.6, 1, .3], [5.9, -8.2, .8, 2], [6.6, 7.6, .7, 4]]) R.draw(rock, { p: [x, -.6, z], s, r });
    for (const [x, z, o] of [[-5.4, 6.8, 0], [5.2, -5.6, 2]]) R.draw(crate, { p: [x + sin(T * .4 + o) * .3, -.75 + sin(T * 1.4 + o) * .12, z], r: [sin(T + o) * .15, o + T * .1, cos(T * 1.2 + o) * .15] });
    R.push({ p: [-5.6 + sin(T * .3) * .3, -.45 + sin(T * 1.7) * .1, -1.6], r: [0, T * .3, sin(T * 1.3) * .1] }); R.draw(ring); R.pop();
    for (let i = 0; i < 3; i++) { const a = T * .42 + i * TAU / 3, r = 5.9 + sin(T * .6 + i) * .35; fins([cos(a) * r, -.72 + sin(T * 1.6 + i) * .1, sin(a) * r], -a - PI, .85); }
  }
  function fins(p, ry, s, c = '#41628c') { R.draw(fin, { p, r: [0, ry - PI / 2, 0], s, c }); R.draw(R.disc, { p: [p[0], -.62, p[2]], s: s * 1.5, c: '#eafffb', a: .35, glow: .6 }); }
  function hunt(c, run) {
    for (const q of S) {
      const e = c - q.t; if (e < -WARN) break; if (e > PASS + .1 || over) continue; const ry = atan2(q.ux, q.uz), px = q.uz * q.o, pz = -q.ux * q.o, big = q.big ? 1.75 : 1;
      if (e < 0) { // couloir annoncé, aileron qui fonce
        const k = 1 + e / WARN, half = sqrt(max(.2, RR * RR - q.o * q.o)), pulse = .5 + .5 * sin(T * (8 + k * 22)), d = REACH + 5 * (1 - k); if (!q.w1) { q.w1 = 1; stage.sfx('wall', q.big ? .8 : .4); } if (q.w1 === 1 && k > .5) { q.w1 = 2; stage.sfx('wall', q.big ? 1 : .6); if (q.big) stage.flash('Le gros !', 700); }
        R.push({ p: [px, .035, pz], r: [0, ry, 0] }); R.draw(R.rbox(1, .02, 1, .01), { p: [0, 0, 0], s: [q.w * 2, 1, half * 2], c: '#ff1f45', a: .2 + .2 * pulse * k, glow: .85, shadow: false }); R.draw(R.rbox(1, .02, 1, .01), { p: [0, .01, -half + half * k], s: [q.w * 2, 1, half * 2 * k], c: '#ff1f45', a: .3, glow: .85, shadow: false });
        for (let i = 0; i < 3; i++) R.sprite(arrow, { p: [0, .05, half * (((i / 3 + T * .8) % 1) * 1.6 - .8)], s: 1.1 * big, flat: [-PI / 2, 0, 0], a: .85 }); R.pop();
        fins([px - q.ux * d, -.55 + .25 * k, pz - q.uz * d], ry, 1.25 * big, '#ff4d5e'); continue;
      }
      const s = shark(q, c), p = [px + q.ux * s.u, s.y * (q.big ? 1.15 : 1), pz + q.uz * s.u]; if (!q.up) { q.up = 1; if (e < .4) { splash(p[0], p[2], big); stage.sfx('whoosh', .9); } } if (s.k > .93 && q.up === 1) { q.up = 2; splash(p[0], p[2], big); stage.sfx('land', .9); }
      if (s.k > 1) continue; const pitch = -(1 - 2 * s.k) * .95, chew = sin(T * 26); R.push({ p, r: [pitch, ry, 0], s: big * .92 }); R.draw(body, { s: [1, 1 + chew * .03, 1] }); R.push({ p: [0, 0, -1.25], r: [0, sin(T * 17) * .55, 0] }); R.draw(tail); R.pop(); R.pop();
      if (run && !by && safe <= 0 && inJaws(q, c, me.x, me.z)) eaten(q);
    }
  }
  const arrow = R.texture('course-fleche', 120, 120, x => { x.fillStyle = '#ffffff'; x.beginPath(); x.moveTo(60, 108); x.lineTo(108, 54); x.lineTo(76, 54); x.lineTo(76, 12); x.lineTo(44, 12); x.lineTo(44, 54); x.lineTo(12, 54); x.fill(); });
  const splash = (x, z, big = 1) => { fx.burst([x, -.5, z], 14, ['#ffffff', '#bff5ee', '#6fd8d2'], { v: 3 * big, up: 7 * big, s: .3 * big, life: .8, g: 15 }); fx.wave([x, -.6, z], 4 * big, '#ffffff', .7); };
  function eaten(q) { const lost = min(4, score); score -= lost; out = 2; by = q; joyT = 0; stage.sfx('bad'); stage.sfx('hit', 1); stage.shake(); buzz([60, 40, 90]); stage.send('b', lost); fx.say(lost ? '−' + lost : 'Croc !', [me.x, 2.2, me.z], '#ff6b7d', 1.15); if (lost) fx.burst([me.x, 1.2, me.z], lost, ['#7fd4ff', '#ff7d6b'], { v: 4, up: 7, s: .4, life: .9 }); }
  function take(q, i) {
    const v = FISH[q.k]; q.m = true; score += v; me.sv = 5; if (v > 2) joyT = .8; hud.pop(I); fx.burst([q.x, .6, q.z], v > 2 ? 14 : 5, q.k === 'g' ? ['#ffc61f', '#fff0a0'] : ['#7fd4ff', '#ffffff'], { shape: v > 2 ? 'star' : 'ball', s: v > 2 ? .3 : .16, up: 5 }); fx.say('+' + v, [me.x, 1.9, me.z], v > 2 ? '#ffdc4a' : '#ffffff', v > 2 ? 1.15 : .8); stage.sfx(v > 2 ? 'star' : 'coin', .7); buzz(v > 2 ? 30 : 8); stage.send('p', i);
  }
  function food(c, run) {
    F.forEach((q, i) => {
      const a = c - q.t + FALLF; if (a < 0 || q.m || q.o || over || a > STAYF + FALLF) return; const k = min(1, a / FALLF), late = a - FALLF, g = q.k === 'g', s = g ? 1.05 : q.k === 'm' ? .95 : .68; if (k >= 1 && late > STAYF - 1 && sin(T * 26) > .25) return;
      const l = hyp(q.x, q.z) || 1, ex = q.x / l * 6.2, ez = q.z / l * 6.2, x = lerp(ex, q.x, k), z = lerp(ez, q.z, k), flop = k < 1 ? 0 : abs(sin(late * 7 + q.tw)) * .32 * (sin(late * 2.1 + q.tw) > -.2 ? 1 : .15), y = k < 1 ? lerp(-.7, .3, k) + 9 * k * (1 - k) : .28 + flop; // ils sautent de l'eau jusque sur le radeau, puis frétillent
      R.draw(R.disc, { p: [q.x, .02 + i % 9 * .001, q.z], s: s * (.5 + .5 * k), c: '#5a2f16', a: .3 * k }); if (g) R.draw(R.ring, { p: [q.x, .06, q.z], s: [1.4 + sin(T * 7) * .12, .3, 1.4 + sin(T * 7) * .12], c: '#fff0a0', a: .8 * k, glow: 1 });
      R.draw(fish[q.k], { p: [x, y, z], r: [-.7 + sin(late * 13) * .2, q.tw + (k < 1 ? k * 5 : sin(late * 3) * .4), sin(late * 19 + q.tw) * .45], s, glow: g ? .3 : .1 });
      if (run && !by && k > .85 && hyp(me.x - q.x, me.z - q.z) < (g ? .9 : .8)) take(q, i);
    });
  }
  /** Trajet d'une victime : dans la gueule jusqu'au bout du bond, puis à l'eau avec la bouée, puis retour d'un saut. e = temps restant sur 2 s. */
  function victim(q, c, left, m, home) {
    const s = shark(q, c), px = q.uz * q.o, pz = -q.ux * q.o, end = REACH - 1.6;
    if (s.k < .86) { const u = min(s.u + 1.3, end); m.x = px + q.ux * u; m.z = pz + q.uz * u; m.y = max(-.6, s.y + .1); m.wet = 0; }
    else if (left > .5) { const x = px + q.ux * end, z = pz + q.uz * end; if (!m.wet) { m.wet = 1; m.wx = x; m.wz = z; splash(x, z); } const l = hyp(m.wx, m.wz) || 1, r = clamp(l, 5.3, 6); m.x = ease(m.x, m.wx / l * r, .016, .2); m.z = ease(m.z, m.wz / l * r, .016, .2); m.y = -1.25 + sin(T * 4) * .1; m.fx = m.x; m.fz = m.z; }
    else { const k = 1 - max(0, left) / .5; m.wet = 0; m.x = lerp(m.fx ?? m.x, home[0], k); m.z = lerp(m.fz ?? m.z, home[1], k); m.y = lerp(-1.2, 0, k) + 9 * k * (1 - k); }
  }
  function play(dt, t) {
    safe -= dt; joyT -= dt;
    if (by) { out -= dt; victim(by, t, out, me, [me.x > 0 ? 1.2 : -1.2, me.z > 0 ? 1 : -1].map(x => x * .8)); me.vx = me.vz = 0; if (out <= 0) { by = null; me.y = 0; me.wet = 0; me.sv = -9; safe = 1.3; stage.sfx('land', .7); fx.wave([me.x, .06, me.z], 2, '#ffffff'); } return; }
    let x = joy.x, y = joy.y; const l = hyp(x, y), k = l > .08 ? min(1, l * 1.35) / l : 0; x *= k; y *= k; me.vx = ease(me.vx, x * 5, dt, .07); me.vz = ease(me.vz, y * 5, dt, .07); me.kx = ease(me.kx, 0, dt, .16); me.kz = ease(me.kz, 0, dt, .16); me.x += (me.vx + me.kx) * dt; me.z += (me.vz + me.kz) * dt; if (k) turn(me, atan2(x, y), dt, .05); const sp = hyp(me.vx, me.vz); me.run = clamp(sp / 5, 0, 1); me.ph += sp * dt * 2.7; me.bump -= dt;
    const dx = me.x - P.x, dz = me.z - P.z, d = hyp(dx, dz) || .01; if (P.on && stage.here() && P.y > -.3 && d < .88) { const nx = dx / d, nz = dz / d; me.x += nx * (.88 - d) * .5; me.z += nz * (.88 - d) * .5; if (me.bump <= 0) { const v = max(0, P.vx * nx + P.vz * nz); me.bump = .3; me.kx += nx * (1.4 + v * 1.3); me.kz += nz * (1.4 + v * 1.3); me.sv -= 3; P.sv -= 3; stage.sfx('hit', .45); buzz(14); fx.burst([(me.x + P.x) / 2, .8, (me.z + P.z) / 2], 5, '#ffffff', { s: .15 }); } }
    const e = hyp(me.x, me.z); if (e > RR - .35) { me.x *= (RR - .35) / e; me.z *= (RR - .35) / e; }
    if (t > FISHY && t > 18 && !told) { told = 1; stage.flash('Ils ont faim !', 1100); stage.sfx('go'); }
  }
  function robots(c, dt) {
    for (const o of crew) {
      const { B, m } = o, f = clamp(c / STEP, 0, B.path.length / 3 - 1.001), i = floor(f), k = f - i; squash(m, dt); o.n = B.at(c); o.joy -= dt;
      for (; o.p < B.picks.length && B.picks[o.p][1] <= c; o.p++) { const [j, at] = B.picks[o.p], q = F[j]; if (c - at > .4) continue; m.sv = 5; if (q.k === 'g') { o.joy = .8; fx.say('+5', [m.x, 1.9, m.z], TEAM[o.w].l, .8); } fx.burst([q.x, .6, q.z], 3, '#ffffff', { s: .15 }); }
      for (; o.h < B.hits.length && B.hits[o.h][0] <= c; o.h++) { const [at, lost, j] = B.hits[o.h]; o.by = S[j]; o.at = at; if (c - at < .4 && lost) fx.say('−' + lost, [m.x, 2, m.z], '#ff9aa6', .8); }
      const left = o.at + 2.2 - c; if (o.by && left > 0) { victim(o.by, c, left, m, [0, 0]); m.run = 0; continue; } o.by = null; m.wet = 0; m.y = 0;
      const x = lerp(B.path[i * 3], B.path[i * 3 + 3], k), z = lerp(B.path[i * 3 + 1], B.path[i * 3 + 4], k), dx = x - m.x, dz = z - m.z, d = hyp(dx, dz); if (dt > 0) m.run = ease(m.run, clamp(d / dt / 4.5, 0, 1), dt, .07); m.ph += min(d, .4) * 2.7; if (d > .01) turn(m, atan2(dx, dz), dt, .08); m.x = x; m.z = z;
    }
  }
  return {
    frame(dt, t, run) {
      T += dt; hisJoy -= dt; if (run && !seen) { seen = true; const m = recall('requin', stage, seed, t); if (m) { score = m.s; for (const i of m.got) F[i].m = true; } }
      if (run && t >= 0) { last = t; play(dt, t); keep('requin', stage, seed, t, { s: score, got: F.flatMap((q, i) => (q.m ? [i] : [])) }); } else { me.vx = me.vz = 0; me.run = ease(me.run, 0, dt, .08); }
      if (!run && last > RD - .6 && !over) { over = true; if (by) { by = null; me.x = side(I); me.z = 1.2; } me.y = 0; me.wet = 0; fx.burst([me.x, 2, me.z], 16, ['#ffd23f', '#ffffff', TEAM[I].l], { up: 7, v: 4, s: .24, shape: 'star', life: 1 }); }
      const c = t < 0 ? t : last; squash(me, dt); P.step(dt); robots(over ? 99 : c, dt);
      tiltX = ease(tiltX, me.z * .008 + sin(T * 1.1) * .014, dt, .3); tiltZ = ease(tiltZ, -me.x * .008 + sin(T * .8 + 1) * .014, dt, .3);
      R.env = env; aim(stage, over ? 4.4 : 5.25, .88, [me.x * .1, -.2, -.3 + me.z * .07], over ? 14 : 16.5);
      R.begin(); scenery(); R.push({ p: [0, sin(T * 1.2) * .05, 0], r: [tiltX, 0, tiltZ] }); R.draw(raft); R.draw(flag, { p: [0, 0, -4.35] }); R.sprite(cloth, { p: [.95 + sin(T * 3) * .03, 2.5, -4.35], s: 1.15, flat: [0, sin(T * 3.4) * .22, sin(T * 4) * .05] }); food(c, run); hunt(c, run);
      const all = [[I, score], ...(P.on ? [[O, his]] : []), ...crew.map(o => [o.w, o.n])], { W, king } = best(all), drop = k => (1 - clamp(T * 1.6 - k, 0, 1) ** 2) * 9;
      for (const [w, m, bad, jo, wet] of [...crew.map(o => [o.w, o.m, !!o.by, o.joy, o.m.wet]), [O, P, P.q?.o, hisJoy, P.q?.o === 2], [I, me, !!by, joyT, me.wet]]) {
        if (w === O && !P.on) continue; const party = over && W.includes(w), y = m.y + (party ? abs(sin(T * 7)) * .45 : 0) + drop(w === I ? .5 : .65);
        if (!(w === I && safe > 0 && !over && sin(T * 40) > .3)) drawPerso(R, { p: [m.x, y, m.z], ry: over ? 0 : m.ry + (bad && !wet ? T * 9 : 0), w, face: stage.face(w), run: bad ? 0 : m.run, ph: m.ph, t: T, sq: m.sq, ring: !bad, pose: bad ? 'fall' : party || jo > 0 ? 'up' : null, tilt: bad && !wet ? [.6, .5] : over && !party ? [.3, 0] : null });
        if (wet) { R.draw(ring, { p: [m.x, -.62 + sin(T * 4) * .08, m.z], r: [sin(T * 3) * .1, T, 0], s: .95 }); if (w === I) dizzy(R, m.x, m.y + .1, m.z, T); }
        if (w === king && !bad && last > 2) crown(R, m.x, y, m.z, T);
      }
      if (t < 1.6 && T > 1.2) YOU(stage, me.x, me.y, me.z, T); fx.draw(dt); R.pop(); R.end();
      for (const [w, n] of all) hud.set(w, '' + n); if (!P.on) hud.set(O, '0'); hud.time(RD - last, run); hud.tip(t < 2.6);
    },
    state: () => ({ x: r2(me.x), y: r2(me.y), z: r2(me.z), vx: r2(me.vx + me.kx), vz: r2(me.vz + me.kz), r: r2(me.ry), s: score, o: by ? (me.wet ? 2 : 1) : 0 }),
    recv(p, age) { P.recv(p, age); his = p.s; },
    event(type, d) {
      if (type === 'p') { const q = F[d]; if (!q) return; q.o = true; if (q.m) return; P.sv = 5; if (q.k === 'g') { hisJoy = .8; fx.say('+5', [P.x, 1.9, P.z], TEAM[O].l, .8); } fx.burst([q.x, .6, q.z], 4, '#ffffff', { s: .15 }); stage.sfx('tick', .4); }
      if (type === 'b') { P.sv = -9; stage.sfx('hit', .5); fx.say(d ? '−' + d : 'Croc !', [P.x, 2, P.z], '#ff9aa6', .85); }
    },
    dispose() { hud.remove(); },
    score: () => score, done: () => false, label: points,
    me, S, F, inJaws, joy,
  };
}

/* ================================================================ 4. Pingouins glissants */
const ID = 30, IX = 3.85, IZ = 6.1, IC = 1.5, KEEP = 4.6, ACC = 11, FAST = 7, ROW = 7.5, SPAN = 9, COLD = 1.7;
const RINKS = [['', 'Patinoire du soir'], ['etoiles', '🌟 Pluie d\'étoiles !'], ['trous', '🕳️ La glace craque de partout !'], ['foule', '🐧 Ruée de pingouins !'], ['savon', '🧼 Glace savonnée : ça file !']];
/** Glaces à ramasser, trous et passages de pingouins, tirés de la graine. Q : k 'c' cornet 1 | 'e' étoile 4 ; H : trou qui s'ouvre à t ; W : rang de pingouins, axe et sens. */
function rink(seed) {
  const V = deal(seed, 'glace', RINKS), K = V.k, r = rng(seed + '|glace'), Q = [], H = [], W = [], off = m => (r() * 2 - 1) * m, slick = K === 'savon' ? V.in(.1, .16) : V.in(.4, .7);
  const holes = K === 'trous' ? 6 + floor(V.r() * 3) : 2 + floor(V.r() * 4); // trous d'abord : rien n'apparaît jamais dedans
  for (let i = 0, n = 0; i < 90 && n < holes; i++) { const w = r2(.62 + r() * .4), x = off(IX - .75 - w), z = off(IZ - .75 - w); // on passe toujours entre le trou et le bord
    if (hyp(x, z - .8) < 1.7 + w || hyp(abs(x) - 2.4, z + 1.2) < .5 + w || H.some(h => hyp(h.x - x, h.z - z) < h.r + w + 1.35)) continue; H.push({ x: r2(x), z: r2(z), r: w, t: r2(n ? 2.5 + r() * (K === 'trous' ? 15 : 21) : 1 + r() * 6) }); n++; }
  const put = (k, t, x, z) => { if (t > ID - 2.4 || H.some(h => hyp(h.x - x, h.z - z) < h.r + .55)) return; Q.push({ k, t: r2(t), x: r2(clamp(x, .45 - IX, IX - .45)), z: r2(clamp(z, .45 - IZ, IZ - .45)), tw: r() * 6 }); };
  const beat = V.in(1.2, 1.85), rich = K === 'etoiles' ? V.in(.4, .55) : V.in(.12, .28), lone = V.in(.1, .35);
  for (let t = V.in(.2, 1.3); t < ID - 2.6; t += beat * (.7 + r() * .6)) { // figures : isolée, ligne, arc, cercle, zigzag
    const u = r(), x = off(IX - .8), z = off(IZ - .8), star = r() < rich, a = r() * TAU, n = 3 + floor(r() * 4);
    if (u < lone) { put(star ? 'e' : 'c', t, x, z); put('c', t + .2, -x, -z); continue; }
    const f = floor(r() * 4), g = 1.05, c = cos(a), s = sin(a), px = x * .55, pz = z * .7;
    for (let i = 0; i < n; i++) { const e = (i - (n - 1) / 2) * g, k = star && i === n - 1 ? 'e' : 'c', b = a + i * (f === 1 ? .55 : TAU / n); if (f === 0) put(k, t + i * .1, px + c * e, pz + s * e); else if (f === 3) put(k, t + i * .1, px + c * e - s * (i % 2 ? .5 : -.5), pz + s * e + c * (i % 2 ? .5 : -.5)); else put(k, t + i * .1, px + cos(b) * (f === 1 ? 1.9 : 1.35), pz + sin(b) * (f === 1 ? 1.9 : 1.35)); }
  }
  const every = K === 'foule' ? V.in(3, 4.2) : V.in(6, 13);
  for (let t = K === 'foule' ? V.in(2.5, 5) : V.in(4, 13); t < ID - 2.5; t += every * (.75 + r() * .5)) { const ax = r() < .62 ? 0 : 1, lim = (ax ? IX : IZ) - 1.4, n = 2 + floor(r() * (ax ? 2 : 3)); W.push({ t: r2(t), ax, d: r() < .5 ? -1 : 1, o: r2(off(lim - (n - 1) * .3)), n }); }
  return { Q: Q.sort((a, b) => a.t - b.t), H, W, V, slick };
}
const birdAt = (w, i, c) => { const u = w.d * ((c - w.t) * ROW - SPAN - (i % 2) * .7), o = w.o + (i - (w.n - 1) / 2) * 1.15; return w.ax ? [o, u] : [u, o]; };
const onIce = (w, c) => c > w.t && c < w.t + (SPAN * 2 + 1) / ROW;
/** Un pas de glisse, le même pour nous et pour les robots : élan, frottement, rebond sur le bourrelet (coins ronds). Rend la force du rebond. */
function skate(m, ax, az, dt, slick) {
  m.vx += ax * ACC * dt; m.vz += az * ACC * dt; const f = max(0, 1 - slick * dt); m.vx *= f; m.vz *= f; const v = hyp(m.vx, m.vz), top = FAST + (m.push > 0 ? 4 : 0); m.push = max(0, (m.push || 0) - dt); if (v > top) { m.vx *= top / v; m.vz *= top / v; }
  m.x += m.vx * dt; m.z += m.vz * dt;
  const ex = clamp(m.x, IC - IX, IX - IC), ez = clamp(m.z, IC - IZ, IZ - IC), dx = m.x - ex, dz = m.z - ez, d = hyp(dx, dz); if (d <= IC) return 0;
  const nx = dx / d, nz = dz / d, h = m.vx * nx + m.vz * nz; m.x = ex + nx * IC; m.z = ez + nz * IC; if (h > 0) { m.vx -= nx * h * 1.72; m.vz -= nz * h * 1.72; } return max(0, h);
}
/** Série : chaque trouvaille à moins de 1,5 s de la précédente vaut un point de plus (jusqu'à +2). */
const chain = (m, t, k) => { m.combo = t - (m.when ?? -9) < 1.5 ? min(2, (m.combo || 0) + 1) : 0; m.when = t; return (k === 'e' ? 4 : 1) + m.combo; };
const GLIDE = [{ v: 2.4, skip: .44, care: .6, rest: .8, lag: .38 }, { v: 3.1, skip: .32, care: .82, rest: .42, lag: .26 }, { v: 3.9, skip: .2, care: .93, rest: .12, lag: .12 }];
function iceBot(seed, level, w) {
  const S = GLIDE[level] || GLIDE[1], r = rng(`${seed}|glace|${w}|${level}`), { Q, H, W, slick } = rink(seed), items = Q.map(q => ({ ...q, no: r() < S.skip })), holes = H.map(h => ({ ...h, seen: r() < S.care })), m = { x: w === 'c' ? -2.4 : 2.4, z: -1.2, vx: 0, vz: 0 }, path = [], picks = [], hits = [], line = [];
  let n = 0, out = -1, safe = -1, rest = r() * .6, goal = null, think = 0, ax = 0, az = 0;
  for (let i = 0; i * STEP <= ID; i++) {
    const t = i * STEP; if (t < out) { path.push(m.x, m.z, 1); line.push(n); if (t + STEP >= out) { m.x = m.nx; m.z = m.nz; } continue; }
    if ((think -= STEP) <= 0) {
      think = S.lag * (.6 + r() * .8); ax = az = 0;
      if (t > rest) {
        if (goal && (goal.done || t > goal.t + KEEP)) goal = null;
        if (!goal) { let top = 0; for (const q of items) { if (q.done || q.no || t < q.t) continue; const d = hyp(q.x - m.x - m.vx * .3, q.z - m.z - m.vz * .3); if (t + d / S.v > q.t + KEEP) continue; const g = (q.k === 'e' ? 4 : 1.3) / (d / S.v + .5); if (g > top) { top = g; goal = q; } } }
        let gx = 0, gz = 0; if (goal) { const dx = goal.x - m.x, dz = goal.z - m.z, d = hyp(dx, dz) || 1, v = min(S.v, 1 + d * 2.2); gx = dx / d * v; gz = dz / d * v; }
        for (const h of holes) { if (!h.seen || t < h.t - 1.2) continue; const dx = m.x + m.vx * .25 - h.x, dz = m.z + m.vz * .25 - h.z, d = hyp(dx, dz) || 1; if (d < h.r + 1) { const k = (h.r + 1 - d) * 6, side = dx * m.vz - dz * m.vx > 0 ? -1 : 1; gx += dx / d * k - dz / d * side * k * .5; gz += dz / d * k + dx / d * side * k * .5; } }
        ax = (gx - m.vx) * .8; az = (gz - m.vz) * .8; const l = hyp(ax, az); if (l > 1) { ax /= l; az /= l; }
      } else { ax = -m.vx * .2; az = -m.vz * .2; }
    }
    skate(m, ax, az, STEP, slick);
    for (const q of W) if (onIce(q, t) && !(m.bump > t)) for (let k = 0; k < q.n; k++) { const [bx, bz] = birdAt(q, k, t), dx = m.x - bx, dz = m.z - bz, d = hyp(dx, dz) || .01; if (d < .95) { m.bump = t + .6; m.push = .5; m.vx = dx / d * 4 + (q.ax ? 0 : q.d * 5); m.vz = dz / d * 4 + (q.ax ? q.d * 5 : 0); goal = null; rest = t + .5; hits.push([t, 0, -1]); break; } }
    for (let k = 0; k < items.length; k++) { const q = items[k]; if (!q.done && t >= q.t && t < q.t + KEEP && hyp(q.x - m.x, q.z - m.z) < .7) { q.done = true; const v = chain(m, t, q.k); n += v; picks.push([k, t, v]); rest = max(rest, t + r() * S.rest * (r() < .4 ? 1 : 0)); } }
    if (t > safe) for (const h of H) if (t > h.t && hyp(m.x - h.x, m.z - h.z) < h.r - .12) { const lost = min(3, n), l = hyp(h.x, h.z) || 1, e = h.r + 1; n -= lost; out = t + COLD; safe = out + 1.5; m.nx = h.x - h.x / l * e; m.nz = h.z - h.z / l * e; m.x = h.x; m.z = h.z; m.vx = m.vz = 0; goal = null; hits.push([t, lost, H.indexOf(h)]); break; }
    path.push(m.x, m.z, 0); line.push(n);
  }
  return { score: n, at: t => (t <= 0 ? 0 : line[min(line.length - 1, floor(t / STEP))]), path, picks, hits };
}
function glace(stage, { seed, bots = [] }) {
  const R = stage.R, I = stage.me, O = stage.other, joy = stage.joystick(), { Q, H, W, V: { amb, says }, slick } = rink(seed), hud = board(stage, bots, says + '\nPousse avec le pouce, freine à temps !'), fx = effects(R);
  const side = w => (w === 'a' ? -1.1 : 1.1), me = Object.assign(walker(side(I), 1.3), { push: 0 }), P = peer(walker(side(O), 1.3));
  let T = 0, last = 0, over = false, score = 0, his = 0, cold = 0, hole = null, to = [0, 0], cube = 0, safe = 0, joyT = 0, hisJoy = 0, seen = false, spin = 0, bumpCd = 0, cheer = 0, sprayD = 0;
  const crew = bots.map(({ w, level }) => { const B = iceBot(seed, level, w); return { w, B, m: walker(B.path[0], B.path[1]), p: 0, h: 0, n: 0, joy: 0, cold: 0, cube: 0, hole: null, spin: 0 }; });
  const LOOK = [{ ice: '#a9e4f2', ice2: '#c6f2f7', rim: '#e9f6ff', sea: '#0f3a6b', glow: ['#5dffb0', '#7be8ff', '#b58cff'] }, { ice: '#c99be0', ice2: '#dcb4e6', rim: '#f3d9e6', sea: '#3f86cc', glow: ['#ffb27a', '#ff8fb8', '#ffe08a'] }, { ice: '#8fb4f5', ice2: '#aac8ff', rim: '#dfe6ff', sea: '#1a1c5e', glow: ['#ff6fd0', '#8f7bff', '#5fd8ff'] }][amb];
  const env = { near: 26, far: 60, shadow: 10, at: [0, 0, -.5], ...[ // aurore verte, aube rose, nuit violette
    { sky: [.52, .66, .82], ground: [.3, .4, .58], sun: [.42, .46, .5], dir: [.4, 1, .35], fog: '#123c66', bg: ['#07183a', '#1c5b80'] },
    { sky: [.7, .6, .76], ground: [.5, .4, .58], sun: [.52, .38, .26], dir: [-.6, .8, .3], fog: '#c9a2d8', bg: ['#8f7fd8', '#ffc4b8'] },
    { sky: [.56, .52, .9], ground: [.34, .26, .56], sun: [.42, .4, .56], dir: [.3, 1, -.35], fog: '#2a1f66', bg: ['#120a3a', '#46308f'] }][amb] };

  /* ---- formes */
  const penguin = R.bake('course-pingouin', r => { r.draw(R.ball, { p: [0, .55, 0], s: [.82, 1.1, .74], c: '#28304e' }); r.draw(R.ball, { p: [0, .5, .12], s: [.62, .9, .6], c: '#ffffff' }); r.draw(R.ball, { p: [0, 1.08, .02], s: .6, c: '#28304e' }); for (const s of [-1, 1]) { r.draw(R.ball, { p: [s * .12, 1.08, .18], s: [.24, .3, .2], c: '#ffffff' }); r.draw(R.ball, { p: [s * .12, 1.12, .28], s: .08, c: '#10142a' }); r.draw(R.ball, { p: [s * .44, .6, 0], r: [0, 0, s * .5], s: [.14, .64, .34], c: '#28304e' }); r.draw(R.ball, { p: [s * .18, .05, .16], s: [.26, .12, .36], c: '#ff9d1f' }); } r.draw(R.cone, { p: [0, 1, .36], r: [PI / 2, 0, 0], s: [.16, .24, .12], c: '#ff9d1f' }); });
  const bonnet = R.bake('course-bonnet', r => { r.draw(R.cone, { p: [0, .2, 0], s: [.56, .5, .56], c: '#ffffff' }); r.draw(R.ball, { p: [0, .46, 0], s: .18, c: '#ffffff' }); });
  const cone = R.bake('course-cornet', r => { r.draw(R.cone, { p: [0, -.28, 0], r: [PI, 0, 0], s: [.46, .8, .46], c: '#e0a050' }); r.draw(R.ball, { p: [0, .2, 0], s: .6, c: '#ff8fb8' }); r.draw(R.ball, { p: [0, .52, 0], s: .46, c: '#fff4dc' }); r.draw(R.ball, { p: [.05, .78, 0], s: .18, c: '#e8384f' }); });
  const floe = R.bake('course-banquise', r => {
    r.draw(R.rbox(9.7, 1.5, 14.2, .7), { p: [0, -.92, 0], c: LOOK.rim }); r.draw(R.rbox(IX * 2 + .7, .5, IZ * 2 + .7, .24), { p: [0, -.25, 0], c: LOOK.ice });
    const n = 58, a = IX + .32, b = IZ + .32; for (let i = 0; i < n; i++) { let u = i / n * 4, k = floor(u); u -= k; const q = [[-a + 2 * a * u, -b], [a, -b + 2 * b * u], [a - 2 * a * u, b], [-a, b - 2 * b * u]][k], ex = clamp(q[0], IC - IX, IX - IC), ez = clamp(q[1], IC - IZ, IZ - IC), d = hyp(q[0] - ex, q[1] - ez) || 1, m = IC + .32; r.draw(R.ball, { p: [ex + (q[0] - ex) / d * m, .06, ez + (q[1] - ez) / d * m], s: [.74, .56, .74], c: i % 4 ? '#ffffff' : LOOK.glow[1] }); }
    r.draw(R.cyl, { p: [0, .005, 0], s: [3, .01, 3], c: '#ffffff' }); r.draw(R.cyl, { p: [0, .008, 0], s: [2.8, .012, 2.8], c: LOOK.ice2 }); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) r.draw(R.box, { p: [s * (.6 + i * .5) * (i % 2 ? 1 : .8), .006, (i - 2) * 2.3 + s * .6], r: [0, i * 1.7 + s, 0], s: [1.8, .008, .035], c: '#ffffff' });
  });
  const igloo = R.bake('course-igloo', r => { r.draw(R.ball, { p: [0, 0, 0], s: [3.4, 3, 3.2], c: '#f4faff' }); for (let i = 0; i < 3; i++) r.draw(R.cyl, { p: [0, .35 + i * .42, 0], s: [3.42 - i * i * .22, .04, 3.24 - i * i * .22], c: '#b9d3ec' }); r.draw(R.cyl, { p: [0, .3, 1.55], r: [PI / 2, 0, 0], s: [1.5, .9, 1.6], c: '#e2f0fb' }); r.draw(R.cyl, { p: [0, .25, 2], r: [PI / 2, 0, 0], s: [1.05, .04, 1.15], c: '#ffcf6a' }); });
  const berg = R.bake('course-iceberg', r => { r.draw(R.gem, { p: [0, .4, 0], r: [.2, .4, .3], s: [2.6, 3, 6], c: '#cdeaff' }); r.draw(R.gem, { p: [1, 0, .6], r: [-.2, 1, -.4], s: [1.8, 2, 4], c: '#eef9ff' }); });
  const iceCube = R.rbox(1.35, 1.95, 1.35, .16), fans = Array.from({ length: 17 }, (_, i) => { const s = i % 2 ? 1 : -1, back = i < 5; return { x: back ? (i - 2) * 1.05 + (i === 2 ? 2.9 : 0) : s * 5.05, z: back ? -7.3 : -5.4 + floor((i - 5) / 2) * 2.05 + (s > 0 ? .5 : 0), c: ['#ff5c8a', '#ffd23f', '#5fd8ff', '#9dff8f'][i % 4], r: i * 1.7 }; });
  function scenery() {
    R.draw(R.grid(90, 90, 50), { p: [0, -1.35, -6], c: LOOK.sea, water: 1, shadow: false }); R.draw(floe);
    for (let i = 0; i < 4; i++) { const z = ((T * .5 + i * 3.6) % 14.4) - 7.2, k = 1 - abs(z) / 7.2; R.draw(R.disc, { p: [sin(T * .3 + i * 2) * 1.6, .016 + i * .002, z * .72], r: [0, sin(T * .2 + i) * .5, 0], s: [6.2, 1, 1.5], c: LOOK.glow[i % 3], a: .2 * k, glow: 1 }); } // l'aurore se reflète dans la glace
    R.draw(igloo, { p: [0, -.25, -8.3], s: .85 }); for (const [x, z, s, o] of [[-6.6, -8.4, 1.1, 0], [6.9, -6.4, .9, 2], [-6.9, 3.4, .6, 4], [6.8, 5.8, .7, 1]]) R.draw(berg, { p: [x, -1.2 + sin(T * .7 + o) * .12, z], r: [0, o, sin(T * .5 + o) * .04], s });
    for (const [x, z] of [[-4.5, -6.7], [4.5, -6.7], [-4.5, 6.7], [4.5, 6.7]]) { R.draw(R.cyl, { p: [x, .8, z], s: [.12, 1.7, .12], c: '#5b5488' }); R.draw(R.ball, { p: [x, 1.75, z], s: .46, c: '#ffe2a0', glow: 1, shadow: false }); R.draw(R.disc, { p: [x * .84, .03, z * .86], s: 3, c: '#ffdf9a', a: .18, glow: 1 }); }
    for (const q of fans) { const j = abs(sin(T * (cheer > 0 ? 9 : 2.2) + q.r)) * (cheer > 0 ? .5 : .07), ry = atan2(me.x - q.x, me.z - q.z); R.draw(penguin, { p: [q.x, -.15 + j, q.z], r: [0, ry, sin(T * 3 + q.r) * .07], s: .74 }); R.draw(bonnet, { p: [q.x, .76 + j, q.z], r: [0, 0, sin(T * 3 + q.r) * .07], s: .74, c: q.c }); }
  }
  function pits(c) {
    for (const h of H) {
      const e = c - h.t; if (e < -1.4) continue; if (e < 0) { const k = 1 + e / 1.4; if (!h.w) { h.w = 1; stage.sfx('tick', .8); } R.sprite(cracks, { p: [h.x, .03, h.z], s: h.r * 2.6 * smooth(k * 1.4), flat: [-PI / 2, 0, h.x], a: .9 }); R.draw(R.ring, { p: [h.x, .04, h.z], s: [h.r * 2, .2, h.r * 2], c: '#ff3d5a', a: .45 + .4 * sin(T * 18), glow: 1 }); continue; }
      const k = back(min(1, e * 4)); if (h.w === 1) { h.w = 2; if (e < .4) { stage.sfx('land', 1); fx.burst([h.x, 0, h.z], 9, ['#ffffff', '#c6f2f7'], { v: 3, up: 5, s: .3, shape: 'box' }); } }
      R.draw(R.disc, { p: [h.x, .02, h.z], s: (h.r * 2 + .34) * k, c: '#ffffff', shadow: false }); R.draw(R.disc, { p: [h.x, .028, h.z], s: h.r * 2 * k, c: '#061838', shadow: false }); R.draw(R.disc, { p: [h.x + .06, .034, h.z + .1], s: h.r * 1.6 * k, c: '#0f3f7a', shadow: false }); const q = (T * .5 + h.x) % 1; R.draw(R.ring, { p: [h.x, .05, h.z], s: [h.r * 1.7 * q, .1, h.r * 1.7 * q], c: '#bfe9ff', a: .7 * (1 - q), glow: .6 });
    }
  }
  const cracks = R.texture('course-fissure', 128, 128, x => { x.strokeStyle = '#ffffff'; x.lineCap = 'round'; const r = rng('fissure'); for (let i = 0; i < 8; i++) { let a = i / 8 * TAU + r() * .5, X = 64, Y = 64; x.lineWidth = 5; x.beginPath(); x.moveTo(X, Y); for (let k = 0; k < 4; k++) { a += (r() - .5) * 1.2; X += cos(a) * 14; Y += sin(a) * 14; x.lineTo(X, Y); } x.stroke(); } });
  const arrow = R.texture('course-fleche', 120, 120, x => { x.fillStyle = '#ffffff'; x.beginPath(); x.moveTo(60, 108); x.lineTo(108, 54); x.lineTo(76, 54); x.lineTo(76, 12); x.lineTo(44, 12); x.lineTo(44, 54); x.lineTo(12, 54); x.fill(); });
  function parade(c) {
    for (const w of W) {
      const e = c - w.t; if (e < -1.3 || over) continue; const ry = w.ax ? (w.d > 0 ? 0 : PI) : w.d * PI / 2;
      if (e < .5) { if (!w.w) { w.w = 1; stage.sfx('beep'); } const k = clamp(1 + e / 1.3, 0, 1), L = w.ax ? IZ * 2 : IX * 2; R.push({ p: w.ax ? [w.o, .04, 0] : [0, .04, w.o], r: [0, ry, 0] }); R.draw(R.rbox(1, .02, 1, .01), { s: [w.n * 1.15 + .4, 1, L], c: '#ff9d1f', a: (.16 + .14 * sin(T * 12)) * (e > 0 ? 1 - e * 2 : 1), glow: 1, shadow: false }); for (let i = 0; i < 3; i++) R.sprite(arrow, { p: [0, .03, ((i / 3 + T * .9) % 1 - .5) * L * .85], s: 1.1, flat: [-PI / 2, 0, 0], a: .8 * k }); R.pop(); }
      if (!onIce(w, c)) continue; if (w.w === 1) { w.w = 2; stage.sfx('whoosh', .9); }
      for (let i = 0; i < w.n; i++) { const [x, z] = birdAt(w, i, c), u = w.ax ? z : x, lim = w.ax ? IZ + 1.2 : IX + 1.2, y = .3 + max(0, abs(u) - lim + .8) * -.5 + (abs(abs(u) - lim) < .8 ? .45 : 0); R.push({ p: [x, y, z], r: [PI / 2 - .12 + sin(T * 13 + i) * .06, ry, 0], s: .92 }); R.draw(penguin, { p: [0, -.55, 0] }); R.draw(bonnet, { p: [0, .68, 0], c: ['#ff5c8a', '#ffd23f', '#5fd8ff', '#9dff8f'][i] }); R.pop(); if (abs(u) < lim && Math.random() < .25) fx.burst([x, .1, z], 1, '#ffffff', { v: 1, up: 1.4, s: .2, life: .35 }); }
    }
  }
  function sweets(c, run) {
    Q.forEach((q, i) => {
      const e = c - q.t; if (e < 0 || e > KEEP || q.m || over || (e > KEEP - 1.1 && sin(T * 26) > .25)) return; const g = q.k === 'e', s = back(e * 4), y = .72 + sin(T * 3 + q.tw) * .08;
      R.draw(R.disc, { p: [q.x, .024, q.z], s: .8 * s, c: '#1c3f78', a: .3 }); if (g) { R.draw(R.ring, { p: [q.x, .06, q.z], s: [1.3 + sin(T * 7) * .12, .3, 1.3 + sin(T * 7) * .12], c: '#fff0a0', a: .85, glow: 1 }); R.draw(R.star, { p: [q.x, y + .1, q.z], r: [-.4, sin(T * 2 + q.tw) * .7, 0], s: 1.12 * s, c: '#ffd02a', glow: .4 }); } else R.draw(cone, { p: [q.x, y, q.z], r: [-.35, T * 2 + q.tw, .2], s: .92 * s, glow: .12 });
      if (run && !hole && hyp(me.x - q.x, me.z - q.z) < .82) take(q, i);
    });
  }
  function take(q, i) {
    const v = chain(me, last, q.k), g = q.k === 'e'; q.m = true; score += v; me.sv = 5; hud.pop(I); if (g) joyT = .8; if (g || me.combo) cheer = .7;
    fx.burst([q.x, .8, q.z], g ? 14 : 6, g ? ['#ffd02a', '#ffffff'] : ['#ff8fb8', '#fff4dc'], { shape: g ? 'star' : 'ball', s: g ? .3 : .17, up: 5 }); fx.say('+' + v + (me.combo ? ' !' : ''), [me.x, 1.9, me.z], g ? '#ffdc4a' : me.combo ? '#ffa6cc' : '#ffffff', .75 + me.combo * .14 + (g ? .3 : 0)); stage.sfx(g ? 'star' : 'coin', .5 + me.combo * .2); buzz(g ? 30 : 8 + me.combo * 5); stage.send('p', [i, v]);
  }
  function plunge(h) {
    const lost = min(3, score), l = hyp(h.x, h.z) || 1; score -= lost; hole = h; cold = COLD; to = [h.x - h.x / l * (h.r + 1), h.z - h.z / l * (h.r + 1)]; me.vx = me.vz = 0; stage.sfx('slip'); stage.sfx('land', 1); stage.shake(); buzz([50, 40, 80]); stage.send('b', lost);
    fx.burst([h.x, .1, h.z], 18, ['#ffffff', '#9fdcff', '#5fb4f0'], { v: 3, up: 8, s: .3, life: .8 }); fx.wave([h.x, .1, h.z], 3.4, '#ffffff', .6); fx.say(lost ? '−' + lost : 'Plouf !', [h.x, 1.6, h.z], '#ff6b7d', 1.15);
  }
  /** Tombé dans un trou : sous l'eau, puis recraché en glaçon jusqu'à `to`. left = temps restant. */
  function dip(m, h, to, left) { const k = 1 - clamp(left / .6, 0, 1); if (left > .6) { m.x = ease(m.x, h.x, .016, .05); m.z = ease(m.z, h.z, .016, .05); m.y = -2.6 * smooth((COLD - left) * 5) + (left < 1 ? sin(T * 20) * .05 : 0); } else { m.x = lerp(h.x, to[0], k); m.z = lerp(h.z, to[1], k); m.y = lerp(-2.2, 0, k) + 11 * k * (1 - k); } }
  function play(dt, t) {
    safe -= dt; joyT -= dt; cube -= dt; bumpCd -= dt;
    if (hole) { const w = cold; cold -= dt; if (w > .6 && cold <= .6) { stage.sfx('jump', 1); fx.burst([hole.x, .1, hole.z], 12, ['#ffffff', '#9fdcff'], { v: 2, up: 7, s: .26 }); } dip(me, hole, to, cold); if (cold <= 0) { hole = null; me.y = 0; me.sv = -8; safe = 1.5; cube = .9; stage.sfx('wall', 1); fx.burst([me.x, .1, me.z], 6, '#dff6ff', { shape: 'box', s: .2 }); } return; }
    const w = cube, l = hyp(joy.x, joy.y), k = l > .08 && cube <= 0 ? min(1, l * 1.35) / l : 0, ax = joy.x * k, az = joy.y * k; if (w > -dt && cube <= 0 && w > cube && cube > -dt) { stage.sfx('hit', 1); fx.burst([me.x, 1, me.z], 14, ['#dff6ff', '#ffffff', '#9fdcff'], { shape: 'box', v: 4, up: 5, s: .28 }); }
    const hit = skate(me, ax, az, dt, slick); if (hit > 1.5) { stage.sfx('wall', clamp(hit / 8, .2, 1)); me.sv -= hit; if (hit > 4) { buzz(15); fx.burst([me.x * 1.05, .3, me.z * 1.03], 7, '#ffffff', { v: 2.5, up: 3, s: .24 }); } }
    const v = hyp(me.vx, me.vz), drift = k ? 1 - (me.vx * ax + me.vz * az) / (v * hyp(ax, az) + .01) : 0; if (k) turn(me, atan2(ax, az), dt, .07); me.run = ease(me.run, k ? .85 : 0, dt, .1); me.ph += (k ? 9 : 2) * dt;
    sprayD += dt * v * (.3 + drift); if (sprayD > .5 && v > 1.5) { sprayD = 0; fx.burst([me.x, .08, me.z], drift > .8 ? 3 : 1, '#ffffff', { v: .9, up: 1.8, s: .2, life: .4, vx: me.vx * .4, vz: me.vz * .4 }); if (drift > 1.3 && v > 4) stage.sfx('whoosh', .15); }
    const shove = (o, force) => { const dx = me.x - o.x, dz = me.z - o.z, d = hyp(dx, dz) || .01; if (d > .95 || o.y < -.3 || o.y > 1) return; const nx = dx / d, nz = dz / d; me.x += nx * (.95 - d) * .6; me.z += nz * (.95 - d) * .6; if (bumpCd > 0) return; const c = (o.vx - me.vx) * nx + (o.vz - me.vz) * nz; if (c < .3) return; bumpCd = .3; me.push = .4; me.vx += nx * (c * force + 1.6); me.vz += nz * (c * force + 1.6); me.sv -= 5; o.sv -= 5; spin = max(spin, c > 5 ? 1 : 0); stage.sfx('hit', clamp(c / 8, .3, 1)); buzz(c > 5 ? 35 : 15); fx.burst([(me.x + o.x) / 2, .8, (me.z + o.z) / 2], 7, ['#ffffff', '#ffe27a'], { s: .2, shape: 'star' }); if (c > 5) { cheer = .7; fx.say('Boum !', [(me.x + o.x) / 2, 1.8, (me.z + o.z) / 2], '#ffffff', .85); } };
    if (P.on && stage.here()) shove(P, 1); for (const o of crew) if (!o.hole) shove(o.m, .8);
    for (const w of W) if (onIce(w, t) && bumpCd <= 0) for (let i = 0; i < w.n; i++) { const [x, z] = birdAt(w, i, t), dx = me.x - x, dz = me.z - z, d = hyp(dx, dz) || .01; if (d > 1) continue; bumpCd = .6; me.push = .6; me.vx = dx / d * 4 + (w.ax ? 0 : w.d * 6); me.vz = dz / d * 4 + (w.ax ? w.d * 6 : 0); spin = 1; me.sv = -9; cheer = 1; stage.sfx('hit', 1); stage.shake(); buzz([30, 30, 30]); fx.say('Pardon !', [x, 1.6, z], '#ffe27a', .9); fx.burst([me.x, .8, me.z], 9, ['#ffffff', '#ffe27a'], { shape: 'star', s: .25 }); break; }
    if (safe <= 0) for (const h of H) if (t > h.t && hyp(me.x - h.x, me.z - h.z) < h.r - .12) { plunge(h); break; }
  }
  function robots(c, dt) {
    for (const o of crew) {
      const { B, m } = o, f = clamp(c / STEP, 0, B.path.length / 3 - 1.001), i = floor(f), k = f - i, x = lerp(B.path[i * 3], B.path[i * 3 + 3], k), z = lerp(B.path[i * 3 + 1], B.path[i * 3 + 4], k); squash(m, dt); o.n = B.at(c); o.joy -= dt; o.cube -= dt; o.spin = max(0, o.spin - dt * 1.3);
      for (; o.p < B.picks.length && B.picks[o.p][1] <= c; o.p++) { const [j, at, v] = B.picks[o.p], q = Q[j]; if (c - at > .4) continue; m.sv = 5; if (q.k === 'e') { o.joy = .8; fx.say('+' + v, [m.x, 1.9, m.z], TEAM[o.w].l, .8); } fx.burst([m.x, .8, m.z], 3, TEAM[o.w].l, { s: .14 }); }
      for (; o.h < B.hits.length && B.hits[o.h][0] <= c; o.h++) { const [at, lost, j] = B.hits[o.h]; if (c - at > .4) continue; if (j < 0) { o.spin = 1; continue; } o.hole = H[j]; o.at = at; const h = H[j]; fx.burst([h.x, .1, h.z], 12, ['#ffffff', '#9fdcff'], { v: 3, up: 7, s: .28 }); if (lost) fx.say('−' + lost, [h.x, 1.6, h.z], '#ff9aa6', .8); }
      if (o.hole) { const left = o.at + COLD - c, l = hyp(o.hole.x, o.hole.z) || 1, e = o.hole.r + 1; if (left > 0) { dip(m, o.hole, [o.hole.x - o.hole.x / l * e, o.hole.z - o.hole.z / l * e], left); continue; } o.hole = null; m.y = 0; o.cube = .5; }
      const dx = x - m.x, dz = z - m.z, d = hyp(dx, dz); if (dt > 0 && d < 1) { m.vx = ease(m.vx, dx / dt, dt, .05); m.vz = ease(m.vz, dz / dt, dt, .05); } m.run = ease(m.run, clamp(hyp(m.vx, m.vz) / 5, 0, .8), dt, .1); m.ph += 8 * dt * m.run; if (d > .008) turn(m, atan2(dx, dz), dt, .12); m.x = x; m.z = z;
    }
  }
  return {
    frame(dt, t, run) {
      T += dt; hisJoy -= dt; cheer -= dt; spin = max(0, spin - dt * 1.3); if (run && !seen) { seen = true; const m = recall('glace', stage, seed, t); if (m) { score = m.s; for (const i of m.got) Q[i].m = true; } }
      if (run && t >= 0) { last = t; play(dt, t); keep('glace', stage, seed, t, { s: score, got: Q.flatMap((q, i) => (q.m ? [i] : [])) }); } else { me.vx = me.vz = 0; me.run = ease(me.run, 0, dt, .08); }
      if (!run && last > ID - .6 && !over) { over = true; cheer = 9; if (hole) { me.x = to[0]; me.z = to[1]; } hole = null; me.y = 0; fx.burst([me.x, 2, me.z], 16, ['#ffd23f', '#ffffff', TEAM[I].l], { up: 7, v: 4, s: .24, shape: 'star', life: 1 }); }
      const c = t < 0 ? t : last; squash(me, dt); P.step(dt); if (P.q?.o === 1) P.y = min(P.y, .4); robots(c, dt);
      R.env = env; aim(stage, over ? 4.4 : 4.95, .92, [me.x * .12, -.2, -.35 + me.z * .09], over ? 14 : 16);
      R.begin(); scenery(); pits(c); sweets(c, run); parade(c);
      const all = [[I, score], ...(P.on ? [[O, his]] : []), ...crew.map(o => [o.w, o.n])], { W: win, king } = best(all), drop = k => (1 - clamp(T * 1.6 - k, 0, 1) ** 2) * 9;
      for (const [w, m, bad, jo, ice, sp] of [...crew.map(o => [o.w, o.m, !!o.hole, o.joy, o.cube > 0, o.spin]), [O, P, P.q?.o === 1, hisJoy, P.q?.o === 2, P.q?.k ? .6 : 0], [I, me, !!hole, joyT, cube > 0, spin]]) {
        if ((w === O && !P.on) || m.y < -2) continue; const party = over && win.includes(w), y = m.y + (party ? abs(sin(T * 7)) * .45 : 0) + drop(w === I ? .5 : .65), sl = clamp(hyp(m.vx, m.vz) / 8, 0, 1), cy = cos(m.ry), sy = sin(m.ry), fwd = (m.vx * sy + m.vz * cy) / 8, lat = (m.vx * cy - m.vz * sy) / 8;
        drawPerso(R, { p: [m.x, y, m.z], ry: over ? 0 : m.ry + sp * sp * TAU * 2, w, face: stage.face(w), run: bad || ice ? 0 : m.run, ph: m.ph, t: T, sq: m.sq, ring: !bad, pose: bad || sp > .35 ? 'fall' : party || jo > 0 ? 'up' : null, tilt: over ? (party ? null : [.3, 0]) : [clamp(-fwd * .45, -.3, .3), clamp(lat * .5, -.4, .4) + sin(T * 7) * .05 * sl] });
        if (ice && !over) R.draw(iceCube, { p: [m.x, y + .98, m.z], r: [0, m.ry, 0], c: '#bfeaff', a: .5, glow: .15 });
        if (w === king && !bad && last > 2) crown(R, m.x, y, m.z, T);
      }
      if (t < 1.6 && T > 1.2) YOU(stage, me.x, me.y, me.z, T); fx.draw(dt); R.end();
      for (const [w, n] of all) hud.set(w, '' + n); if (!P.on) hud.set(O, '0'); hud.time(ID - last, run); hud.tip(t < 2.6);
    },
    state: () => ({ x: r2(me.x), y: r2(me.y), z: r2(me.z), vx: r2(me.vx), vz: r2(me.vz), r: r2(me.ry), s: score, o: hole ? 1 : cube > 0 ? 2 : 0, k: spin > .4 ? 1 : 0 }),
    recv(p, age) { P.recv(p, age); his = p.s; },
    event(type, d) {
      if (type === 'p') { const q = Q[d[0]]; if (!q) return; P.sv = 5; if (q.k === 'e') hisJoy = .8; fx.say('+' + d[1], [P.x, 1.9, P.z], TEAM[O].l, .7); fx.burst([P.x, .8, P.z], 4, TEAM[O].l, { s: .15 }); stage.sfx('tick', .3); }
      if (type === 'b') { stage.sfx('land', .6); fx.burst([P.x, .1, P.z], 14, ['#ffffff', '#9fdcff'], { v: 3, up: 7, s: .28 }); fx.say(d ? '−' + d : 'Plouf !', [P.x, 1.6, P.z], '#ff9aa6', .85); }
    },
    dispose() { hud.remove(); },
    score: () => score, done: () => false, label: points,
    me, Q, H, W, slick, joy, onIce, birdAt,
  };
}

const pure = f => (seed, level, w) => { const { score, at } = f(seed, level, w); return { score, at }; };
export const MINIS = [
  { id: 'grimpe', name: 'Saute-nuages', e: '☁️', rule: 'Glisse le doigt pour viser les nuages : plus haut !', d: GD, create: grimpe, bot: pure(climbBot), label: metres },
  { id: 'luge', name: 'Luge en folie', e: '🛷', rule: 'Glisse le doigt : évite tout, prends les flèches !', d: LD, create: luge, bot: pure(lugeBot), label: LEDGE },
  { id: 'requin', name: 'Gare aux requins', e: '🦈', rule: 'Attrape les poissons, fuis les couloirs rouges !', d: RD, create: requin, bot: pure(sharkBot), label: points },
  { id: 'glace', name: 'Pingouins glissants', e: '🐧', rule: 'Ramasse glaces et étoiles, évite les trous d\'eau !', d: ID, create: glace, bot: pure(iceBot), label: points },
];
export const essai = { heaven, climbBot, slope, lugeBot, slide, sled, tide, sharkBot, inJaws, shark, rink, iceBot, skate, birdAt, onIce, cx, high, RR, LL, LD, LX, LANES, IX, IZ }; // pour les essais hors écran
