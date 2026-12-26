// mini-face.js — quatre affrontements de la Duo Party (contrat : minis.js, duel.js) :
//   patate    « Patate chaude »             : on se refile une patate-bombe dans un plat à gratin ; elle explose à une heure tirée de la graine
//   couronne  « Touche pas à ma couronne »  : la couronne compte le temps de qui la porte ; toucher la personne la fait changer de tête
//   peinture  « Peinture partout »          : marcher peint le sol, et recouvre la couleur de l'autre
//   sprint    « Course en sac »             : gauche, droite, gauche… en rythme, et on glisse vers le haut devant les haies
// Rien d'important ne passe par stage.send : tout est répété dans state(), donc une coupure ou un écran rouvert se répare tout seul.
//   Patate, couronne : un journal des changements de main, daté en temps commun. À chaque instant UNE seule personne peut y écrire (qui tient la
//     patate ; qui n'a pas la couronne). Les scores des deux se calculent avec ce journal, le même partout. Premier contact avec la couronne libre :
//     si les deux l'ont crue prise, la plus petite heure l'emporte (à égalité, 'a').
//   Peinture : chaque case garde le nombre 2 × heure + personne ; fusionner deux téléphones = garder le plus grand, dans n'importe quel ordre.
//   Les dernières fractions de seconde sont gelées (plus de passe, plus de peinture) : le temps que le dernier message arrive.
// Chaque partie est différente : arène, obstacles, manches, bonus, ambiance et règle surprise sont tirés de la graine (fuses(), cour(), toile(), course()),
//   toujours symétriques par demi-tour, et les robots sont calculés sur la même variante.
// Robots : ils jouent leur propre objet à côté (poule, corbeau, petite toile, couloir) ; tout vient de bot(), sans regarder les humains.
import { rng, r2, clamp, lerp, ease } from './duel.js';
import { drawPerso, mix, TEAM } from './gl3d.js';

const { sin, cos, PI, max, min, abs, sqrt, atan2, round, floor, ceil } = Math, TAU = PI * 2, hyp = (a, b) => sqrt(a * a + b * b); // sqrt : même calcul sur Safari et Chrome
const r1 = x => round(x * 10) / 10, smooth = x => (x = clamp(x, 0, 1), x * x * (3 - 2 * x)), back = k => { k = clamp(k, 0, 1) - 1; return 1 + k * k * (2.7 * k + 1.7); };
const buzz = x => { try { if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(x); } catch { /* pas de vibreur */ } };
const virg = (n, d = 1) => n.toFixed(d).replace('.', ','), opp = w => (w === 'a' ? 'b' : 'a'), role = w => (w === 'a' || w === 'c' ? 0 : 1);
const PAPER = ['#ffd23f', '#ff5c8a', '#7c5cff', '#4fd6c2', '#ffffff'];
const TIP = 'position:absolute;left:20px;right:20px;bottom:calc(env(safe-area-inset-bottom, 0px) + 34px);text-align:center;font-size:18px;font-weight:850;line-height:1.35;text-shadow:0 2px 8px rgba(0,0,0,.65);transition:opacity .5s';

/* ================================================================ outils communs */
const body = (x, z, ry = 0) => ({ x, y: 0, z, vx: 0, vy: 0, vz: 0, kx: 0, kz: 0, ry, run: 0, ph: 0, sq: 1, sv: 0, stun: 0, bump: 0, dust: 0 });
const turn = (m, to, dt, tau) => { let d = (to - m.ry) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; m.ry += d * (1 - Math.exp(-dt / tau)); };
const spring = (m, dt) => { m.sv += ((1 - m.sq) * 260 - m.sv * 15) * dt; m.sq = clamp(m.sq + m.sv * dt, .55, 1.4); };
/** Un pas pour un personnage que CE téléphone fait vivre. grip : temps de réaction (long = ça glisse). Renvoie vrai à l'atterrissage. */
function move(m, x, y, sp, dt, grip = .06) {
  const l = hyp(x, y), k = l > .08 && m.stun <= 0 ? min(1, l * 1.35) / l : 0, air = m.y > .02, tau = air ? .6 : m.stun > 0 ? .14 : grip;
  m.stun = max(0, m.stun - dt); m.bump -= dt; if (!air || k) { m.vx = ease(m.vx, x * k * sp, dt, tau); m.vz = ease(m.vz, y * k * sp, dt, tau); }
  m.kx = ease(m.kx, 0, dt, .17); m.kz = ease(m.kz, 0, dt, .17); m.x += (m.vx + m.kx) * dt; m.z += (m.vz + m.kz) * dt;
  if (k) turn(m, atan2(x, y), dt, .05);
  const v = hyp(m.vx, m.vz); m.run = air ? 0 : clamp(v / sp, 0, 1); m.ph += v * dt * 2.7;
  if (m.y > 0 || m.vy > 0) { m.vy -= 23 * dt; m.y += m.vy * dt; if (m.y <= 0) { m.y = m.vy = 0; m.sv = -7; return true; } }
  return false;
}
const pen = (m, x, z, f) => { const d = hyp(m.x - x, m.z - z) || 1; m.kx = (m.x - x) / d * f; m.kz = (m.z - z) / d * f; }; // poussé loin d'un point
/** Particules, ondes et mots qui sautent : décor, jamais envoyés à l'autre. */
function effects(R, lim = 3.7, ech = 1) {
  const P = [], W = [], N = [], rnd = a => (Math.random() - .5) * 2 * a;
  return {
    burst([x, y, z], n, c, { v = 3, up = 4, s = .16, life = .6, g = 13, k = 'ball', glow = .35, a = 1 } = {}) {
      for (let i = 0; i < n && P.length < 90; i++) P.push({ x, y, z, vx: rnd(v), vy: up * (.5 + Math.random() * .7), vz: rnd(v), u: 0, life: life * (.7 + Math.random() * .6), g, s: s * (.7 + Math.random() * .6), c: Array.isArray(c) ? c[i % c.length] : c, k, glow, a, r: Math.random() * 6 });
    },
    wave(p, size, c, life = .45, a = .8) { W.push({ p, size, c, life, a, u: 0 }); },
    say(s, p, color = '#ffe27a', size = .85) { const tx = R.text(s, { color }), h = ech * size * min(1, lim * 1.7 / (size * tx.ar)), m = max(0, lim - h * tx.ar / 2); N.push({ tx, p: [clamp(p[0], -m, m), p[1], p[2]], size: h, u: 0 }); },
    draw(dt) {
      for (let i = P.length; i--;) { const q = P[i]; q.u += dt / q.life; if (q.u >= 1) { P.splice(i, 1); continue; } q.vy -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const s = q.g < 0 ? q.s * (.6 + q.u) : q.s * (1 - q.u * q.u); R.draw(R[q.k], { p: [q.x, q.y, q.z], r: [q.r + q.u * 5, q.r * 2 + q.u * 7, 0], s: q.k === 'box' ? [s, s * .25, s] : s, c: q.c, glow: q.glow, a: q.a * (q.g < 0 ? 1 - q.u : 1), shadow: false }); }
      for (let i = W.length; i--;) { const q = W[i]; q.u += dt / q.life; if (q.u >= 1) { W.splice(i, 1); continue; } const e = 1 - (1 - q.u) ** 3; R.draw(R.ring, { p: q.p, s: [q.size * e, .5, q.size * e], c: q.c, a: q.a * (1 - q.u), glow: .7 }); }
      for (let i = N.length; i--;) { const q = N[i]; q.u += dt / 1.05; if (q.u >= 1) { N.splice(i, 1); continue; } R.sprite(q.tx, { p: [q.p[0], q.p[1] + 1.3 * (1 - (1 - q.u) ** 2), q.p[2]], s: q.size * back(q.u * 5), a: q.u > .7 ? (1 - q.u) / .3 : 1, bias: 60 }); }
    },
  };
}
/** Bandeau : score de a, chrono, score de b ; robots en dessous. On ne retire que nos propres éléments. */
function banner(stage, bots, html = '') {
  const was = {}, V = {}, box = document.createElement('div'), row = document.createElement('div'), T = document.createElement('span');
  const mk = (w, small) => {
    const s = document.createElement('span'); s.className = 'du-pill p-' + w; s.style.cssText = `white-space:nowrap;padding:4px 10px 4px 4px;gap:6px;font-size:${small ? 14 : 16}px;box-shadow:inset 0 0 0 2px ${TEAM[w].c}` + (w === stage.me ? ';background:rgba(70,55,120,.8)' : '');
    s.innerHTML = `<img alt="" src="${stage.R ? stage.face(w).cv.toDataURL() : ''}" style="width:24px;height:24px"><span></span>`; V[w] = s.lastChild; return s;
  };
  T.className = 'du-pill'; T.style.cssText = 'min-width:44px;padding:7px 9px;justify-content:center;font-size:16px;margin:0 -4px';
  const mine = [mk('a'), T, mk('b')]; stage.hud.replaceChildren(...mine);
  box.style.cssText = 'position:absolute;inset:0;pointer-events:none'; box.innerHTML = html;
  row.style.cssText = 'position:absolute;left:0;right:0;top:calc(var(--sat, 0px) + 60px);display:flex;justify-content:center;gap:8px'; row.append(...bots.map(b => mk(b.w, true))); box.appendChild(row); stage.layer.appendChild(box);
  return {
    box, q: s => box.querySelector(s), row,
    set(w, txt, pop) { if (was[w] === txt) return; if (was[w] && pop) V[w].parentNode.animate?.([{ transform: 'scale(1.22)' }, { transform: 'none' }], 260); V[w].textContent = was[w] = txt; },
    time(n, hot) { const k = n + (hot ? '!' : ''); if (was.t === k) return; was.t = k; T.textContent = n; T.style.background = hot ? '#e8384f' : ''; },
    off() { for (const e of mine) e.remove(); box.remove(); },
  };
}
/** Caméra inclinée qui cadre `half` de part et d'autre, quelle que soit la forme de l'écran. */
function aim(stage, half, tilt, look, minD = 15) {
  const cv = stage.canvas, D = max(half / (.4663 * (cv.clientWidth || 390) / (cv.clientHeight || 844)), minD);
  stage.R.cam = { pos: [look[0] * .6, look[1] + D * sin(tilt), look[2] + D * cos(tilt)], look, fov: 50, near: 1, far: 130 };
}
/** Ce que les trois jeux d'arène ont en commun : moi, l'autre (affiché lissé), l'horloge, la fin, les personnages. */
function shell(stage, bots, D, spawn, html) {
  const R = stage.R, I = stage.me, O = stage.other, me = body(...spawn(I)), Q = body(...spawn(O)), fx = effects(R), hud = banner(stage, bots, html), joy = stage.joystick();
  let P = null, at = 0, sec = 99;
  const S = {
    R, I, O, me, Q, fx, hud, joy, T: 0, t: -9, run: false, ran: false, solo: false, over: 0, cheer: {},
    of: w => (w === I ? me : Q),
    pos: () => ({ x: r2(me.x), z: r2(me.z), y: r2(me.y), vx: r2(me.vx + me.kx), vz: r2(me.vz + me.kz), vy: r2(me.vy), r: r2(me.ry % TAU), u: me.stun > 0 ? 1 : 0 }),
    recv(p, age) { P = p; at = performance.now() - age * 1000; if (!S.ran) { Q.x = p.x; Q.z = p.z; Q.y = p.y; } },
    tick(dt, t, run) {
      S.T += dt; S.run = run;
      if (run) {
        if (!S.ran) { S.ran = true; S.solo = !P; }                           // personne n'a jamais répondu : partie lancée en solo
        S.t = min(t, D); const n = ceil(D - t); if (n !== sec) { if (n <= 5 && n > 0) stage.sfx('tick'); sec = n; } if (t > 4) { const e = hud.q('.tip'); if (e) e.style.opacity = 0; }
      } else if (!S.ran) S.t = min(t, 0);
      else if (!S.over && t > 0) { S.over = S.T; S.t = min(t, D); stage.sfx('goal'); }
      if (run && t > .5 && !S.told) { S.told = true; if (S.rule && t < 3) stage.flash(S.rule, 1500); }
      hud.time('' + clamp(ceil(D - max(0, S.t)), 0, D), run && D - S.t <= 5);
    },
    /** L'autre : dernière position reçue, un peu prédite, rejointe en douceur. */
    follow(dt) {
      spring(Q, dt); if (!P || S.solo) return;
      const a = clamp((performance.now() - at) / 1000, 0, .22), ox = Q.x, oz = Q.z, tx = P.x + P.vx * a, tz = P.z + P.vz * a, far = hyp(tx - Q.x, tz - Q.z) > 5, y0 = Q.y;
      Q.x = far ? tx : ease(Q.x, tx, dt, .055); Q.z = far ? tz : ease(Q.z, tz, dt, .055); Q.y = max(0, ease(Q.y, P.y > .02 && performance.now() - at < 600 ? P.y + P.vy * a : 0, dt, .035)); // plus de nouvelles : il retombe, on peut le toucher
      if (y0 > .25 && Q.y < .1 && P.y < .1) Q.sv = -6;
      Q.vx = P.vx; Q.vz = P.vz; Q.stun = P.u ? .1 : 0; turn(Q, P.r, dt, .06); const v = dt && !far ? min(6.5, hyp(Q.x - ox, Q.z - oz) / dt) : 0; Q.run = ease(Q.run, Q.y > .1 ? 0 : clamp(v / 4.6, 0, 1), dt, .06); Q.ph += v * dt * 2.7;
    },
    /** On se touche : je m'écarte chez moi, l'autre fait pareil chez lui. */
    shove(m, o, dt, force = .8) {
      const dx = m.x - o.x, dz = m.z - o.z, d = hyp(dx, dz) || .01, L = .88; if (d > L || abs(m.y - o.y) > 1) return false;
      const nx = dx / d, nz = dz / d; m.x += nx * (L - d) * min(1, dt * 14); m.z += nz * (L - d) * min(1, dt * 14); if (m.bump > 0) return false;
      const v = max(0, o.vx * nx + o.vz * nz); m.bump = .32; m.kx += nx * (1.3 + v * force); m.kz += nz * (1.3 + v * force); m.sv -= 3; if (m === me) buzz(10); return true;
    },
    dust(m, c) { m.dust += m.run / 60; if (m.dust > .12 && m.y < .05) { m.dust = 0; fx.burst([m.x, .1, m.z], 1, c, { v: .6, up: 1, s: .24, life: .4, g: 1 }); } },
    /** Personnage : pose et humeur selon ce qui lui arrive. best : en tête à la fin. */
    perso(w, m, { best, pose, mood, tilt, lift = 0 } = {}) {
      const T = S.T, end = S.over > 0, joie = end && best || S.cheer[w] > T, hop = joie ? abs(sin(T * 7.5 + role(w))) * .42 : 0, st = m.stun > 0, inn = (1 - smooth(T * 1.7 - role(w) * .15)) * 8;
      const o = { p: [m.x, m.y + hop + lift + inn, m.z], ry: end ? m.ry * (1 - smooth((T - S.over) * 2.5)) : m.ry, w, face: w === O && S.solo ? R.emoji('🤖') : stage.face(w), run: st ? 0 : m.run, ph: m.ph, t: T + role(w), sq: m.sq + (m.run < .1 ? sin(T * 3 + role(w) * 2) * .012 : 0),
        pose: pose || (joie ? 'up' : st || m.y > .3 || inn > .3 ? 'fall' : null), mood: mood || (joie ? 'joie' : st ? 'peur' : end ? 'triste' : undefined), tilt: tilt || (st ? [sin(T * 11) * .16, sin(T * 9) * .22] : end && !best ? [.28, 0] : [min(.12, m.run * .1), 0]) };
      drawPerso(R, o);
      if (w === O && !S.solo && P && !stage.here()) R.sprite(R.emoji('💤'), { p: [m.x + .5, m.y + 2.5 + sin(T * 2) * .1, m.z], s: .75, bias: 5 });
      if (st) for (let i = 0; i < 3; i++) { const a = T * 6 + i * TAU / 3; R.draw(R.star, { p: [m.x + cos(a) * .6, m.y + 2.05, m.z + sin(a) * .4], r: [0, T * 5, 0], s: .3, c: '#ffe14a', glow: .7, shadow: false }); }
      if (w === I && T > .8 && S.t < 2.2) { const y = m.y + inn + 2.75 + sin(T * 6) * .1; R.sprite(R.text('Toi', { color: '#fff', stroke: TEAM[I].d }), { p: [m.x, y, m.z], s: .7, bias: 50 }); }
    },
    /** Personnes en tête parmi { w: score }. */
    lead(sc) { const t = max(...Object.values(sc)); return Object.keys(sc).filter(w => sc[w] === t); },
    confetti(w) { const m = S.of(w); fx.burst([m.x, 2, m.z], 26, PAPER, { up: 8, v: 4, s: .3, k: 'box', life: 1.6, g: 7 }); },
  };
  return S;
}
/** Combien les obstacles barrent la ligne droite. */
function detour(x, z, X, Z, rocks) { let s = 0; const l = hyp(X - x, Z - z) || .01, a = (X - x) / l, b = (Z - z) / l; for (const o of rocks) { const u = (o.x - x) * a + (o.z - z) * b, e = abs((o.x - x) * b - (o.z - z) * a); if (u > 0 && u < l && e < o.r + .45) s += (o.r + .45 - e) * 1.6; } return s; }
/** Où aller : on essaie seize directions. aller = vrai pour attraper, faux pour fuir. Sert à l'adversaire du mode solo (et aux essais). */
function brain(m, foe, aller, rocks, hx, hz) {
  let best = -1e9, out = [0, 0]; const tx = foe.x + (foe.vx || 0) * .2, tz = foe.z + (foe.vz || 0) * .2;
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * TAU, dx = sin(a), dz = cos(a), x = m.x + dx * 1.3, z = m.z + dz * 1.3, d = hyp(x - tx, z - tz); let v = aller ? -d - detour(x, z, tx, tz, rocks) : min(d, 4.2) - .55 * hyp(x / hx, z / hz) ** 2;
    v -= 4 * (max(0, abs(x) - hx) + max(0, abs(z) - hz)); for (const o of rocks) { const n = min(hyp(x - o.x, z - o.z), hyp(m.x + dx * .7 - o.x, m.z + dz * .7 - o.z)) - o.r - .45; if (n < 0) v += n * 5; }
    v += .12 * (dx * sin(m.ry) + dz * cos(m.ry)); if (v > best) { best = v; out = [dx, dz]; }
  }
  return out;
}
const pick = (r, L) => L[r() * L.length | 0], between = (r, a, b) => a + r() * (b - a), whole = (r, a, b) => a + (r() * (b - a + 1) | 0);
/** n paires d'obstacles ronds, posées au hasard : toujours la place de passer entre deux, le long des murs et autour des points `libres`. */
function scatter(r, n, [r0, r1_], hx, hz, libres = [], kinds = [''], orbit = 0) {
  const L = []; for (let k = 0, q = 0; k < n && q < 500; q++) {
    const o = { x: r2(between(r, -hx, hx)), z: r2(between(r, 0, hz)), r: r2(between(r, r0, r1_)), k: pick(r, kinds) }, R = o.r + orbit, ok = (x, z, d) => hyp(o.x - x, o.z - z) >= d && hyp(o.x + x, o.z + z) >= d;
    if (abs(o.x) > hx - R - .5 || o.z > hz - R - .5 || hyp(o.x, o.z) < R + .55 || !libres.every(p => ok(p.x, p.z, R + (p.r || .75))) || !L.every(p => ok(p.x, p.z, R + p.r + orbit + 1))) continue; L.push(o); k++;
  } return mirror(L);
}
/** Durées tirées très large : n morceaux d'au moins `mini` secondes qui font `total`. */
const slices = (r, n, total, mini) => { const u = Array.from({ length: n }, () => .08 + r() ** 1.6), k = (total - n * mini) / u.reduce((a, b) => a + b); return u.map(x => mini + x * k); };
const mirror = L => L.flatMap(o => [o, { ...o, x: -o.x, z: -o.z }]); // demi-tour : la même arène vue des deux côtés
/** On ne traverse pas les obstacles ronds. */
function block(m, rocks, hit) { for (const o of rocks) { const dx = m.x - o.x, dz = m.z - o.z, d = hyp(dx, dz) || .01, L = o.r + .42; if (d < L && m.y < 1) { m.x = o.x + dx / d * L; m.z = o.z + dz / d * L; hit?.(o, dx / d, dz / d); } } }
/** Un robot et son compagnon tournent l'un autour de l'autre ; ils se touchent pile aux heures `from` et `to`. */
function duo(C, t, from, to, touch, k) {
  const u = clamp((t - from) / max(.1, to - from), 0, 1), s = .95 + 1.25 * (u < .3 ? smooth(u / .3) : 1 - (touch ? 1 : .45) * smooth((u - .3) / .7)), a = t * 1.7 * k + k, dx = sin(a) * s / 2, dz = cos(a) * s / 2;
  return { bot: [C[0] + dx, C[2] + dz], ami: [C[0] - dx, C[2] - dz], ry: a + PI / 2 * k };
}
/** Oiseau de compagnie : poule ou corbeau. */
function bird(R, p, ry, t, kind) {
  const poule = kind === 'poule', c = poule ? '#fff6ea' : '#38366e', fl = sin(t * (poule ? 16 : 11)) * (poule ? .5 : .8);
  R.push({ p, r: [0, ry, sin(t * 9) * .08] });
  R.draw(R.bake('mf-' + kind, b => {
    b.draw(b.ball, { p: [0, .55, 0], s: [.7, .68, .84], c }); b.draw(b.ball, { p: [0, 1.02, .26], s: [.46, .5, .46], c }); b.draw(b.cone, { p: [0, 1, .58], r: [PI / 2, 0, 0], s: [.2, .3, .16], c: '#ffb02e' });
    for (const k of [-1, 1]) { b.draw(b.ball, { p: [.16 * k, 1.1, .42], s: [.13, .16, .1], c: '#ffffff' }); b.draw(b.ball, { p: [.17 * k, 1.1, .47], s: .07, c: '#1f1630' }); b.draw(b.cyl, { p: [.15 * k, .13, .04], s: [.07, .3, .07], c: '#ffb02e' }); b.draw(b.ball, { p: [.15 * k, .03, .12], s: [.2, .07, .28], c: '#ffb02e' }); }
    if (poule) for (let i = 0; i < 3; i++) b.draw(b.ball, { p: [0, 1.3 - abs(i - 1) * .05, .38 - i * .13], s: [.11, .2, .15], c: '#f0364b' });
    for (let i = -1; i < 2; i++) b.draw(b.ball, { p: [i * .14, .74, -.45], r: [-.7, i * .3, 0], s: [.16, .14, .5], c: poule ? '#ffd9b8' : '#5b57a6' });
  }), {});
  for (const k of [-1, 1]) R.draw(R.ball, { p: [.36 * k, .62 + abs(fl) * .1, -.02], r: [0, 0, k * (.5 + fl)], s: [.18, .46, .52], c: poule ? '#ffe4c8' : '#5b57a6' });
  R.pop();
}

/* ================================================================ 1. Patate chaude */
const PD = 31, LOCK = .45, KEEP = .95, REST = 1.7;
/** Toute la partie : 3 à 6 manches de 2,2 à 14 s, qui commence, la taille du plat, les légumes, le beurre, le décor, la surprise. */
function fuses(seed) {
  const r = rng(seed + '|patate'), n = whole(r, 3, 6), t0 = between(r, .6, 1.5), f = slices(r, n, PD - .1 - t0 - n * REST, 2.2), rule = whole(r, 0, 3), th = whole(r, 0, 2), L = []; let t = t0, best = 1e9, W = 0;
  for (let k = 0; k < 12; k++) { const m = r() * 2 ** n | 0; let d = 0, c = 0; for (let i = 0; i < n; i++) { const q = m >> i & 1 ? 1 : -1; d += q * f[i]; c += q; } const e = abs(d) + 3 * max(0, abs(c) - n % 2); if (e < best) { best = e; W = m; } } // chacun commence avec la patate à peu près aussi longtemps
  const or = rule === 3 ? whole(r, 1, n - 1) : -1; f.forEach((d, i) => { L.push({ s: t, b: t + d, w: W >> i & 1, pen: i === or ? 4 : 2 }); t += d + REST; });
  const hx = r2(between(r, 2.8, 3.3)), hz = r2(between(r, 3.5, 4.5)), a = between(r, 0, TAU), d = between(r, 1.7, 2.3), p = { x: r2(sin(a) * d), z: r2(cos(a) * d) };
  const rocks = scatter(r, whole(r, 1, 3), [.38, .72], hx, hz, [p], ['broco', 'tomate', 'carotte', 'oignon']), butter = scatter(r, rule === 1 ? whole(r, 3, 4) : whole(r, 0, 1), [.7, 1.1], hx + .9, hz + .9, rocks.map(o => ({ ...o, r: o.r * .8 })));
  return { L, rule: rule === 1 && !butter.length ? 0 : rule, th, hx, hz, p, rocks, butter };
}
const EPICES = ['', '🧈 Ça glisse !', '🌶️ Patate pimentée !', '✨ Une patate en or : −4 !'];
/** Secondes sans la patate, moins 2 par explosion (4 si elle est en or), sans jamais passer sous zéro : la même addition pour les humains et les robots. */
function cool(L, log, me, t) {
  let s = 0; L.forEach((q, i) => {
    const end = min(t, q.b); let from = q.s, who = q.w;
    for (const at of [...log[i], 1e9]) { if (from >= end) break; const to = min(at / 1000, end); if (who !== me) s += max(0, to - from); from = to; who = 1 - who; }
    if (t >= q.b && (q.w + log[i].length) % 2 === me) s = max(0, s - q.pen);
  });
  return r1(s);
}
function patateBot(seed, level, w) {
  const { L, rule } = fuses(seed), r = rng(`${seed}|patate|${w}|${level}`), me = role(w), v = rule === 2 ? .75 : 1, hold = [2.35, 2, 1.6][level] * v, free = [1.9, 2.1, 2.5][level] * v;
  const log = L.map(q => { const o = []; let who = q.w, t = q.s + .4; while ((t += max(KEEP, (who === me ? hold : free) * (.55 + r() * .9))) < q.b - LOCK) { o.push(round(t * 1000)); who = 1 - who; } return o; });
  return { score: cool(L, log, me, PD), at: t => cool(L, log, me, t), log };
}
const CUISINE = [ // midi, soir d'été, goûter
  { nappe: ['#e4483f', '#f5a08f', '#fff3e6'], plat: '#1f8f8a', bord: '#2bb3aa', fond: '#ffe0a3', croute: '#f7bf62', env: { sky: [.78, .7, .72], ground: [.5, .36, .32], sun: [.62, .52, .38], dir: [.4, 1, .45], fog: '#ffd9a8', near: 30, far: 62, bg: ['#ffc98a', '#ffe9c9'], shadow: 9.5, at: [0, 0, -1] } },
  { nappe: ['#3b4a9c', '#6673c4', '#aab3ea'], plat: '#c2452f', bord: '#ec6a3f', fond: '#ffd9a0', croute: '#ee9f55', env: { sky: [.6, .5, .74], ground: [.42, .26, .34], sun: [.72, .46, .28], dir: [-.7, .8, .3], fog: '#6a4a90', near: 30, far: 62, bg: ['#ff9a6b', '#5a4a9c'], shadow: 9.5, at: [0, 0, -1] } },
  { nappe: ['#f58fb0', '#f8b9cc', '#fde6ea'], plat: '#5f48c0', bord: '#8068dc', fond: '#f6cf9c', croute: '#e59a5f', env: { sky: [.68, .64, .72], ground: [.44, .36, .42], sun: [.54, .5, .42], dir: [.2, 1, .6], fog: '#ffe3ee', near: 30, far: 62, bg: ['#ffd3e2', '#fff6ea'], shadow: 9.5, at: [0, 0, -1] } }];
const dish = (N, X, Z) => b => { // nappe à carreaux, plat à gratin, couverts et condiments
  for (let i = -8; i < 8; i++) for (let j = -13; j < 9; j++) { const k = (i & 1) + (j & 1); b.draw(b.plane, { p: [(i + .5) * 1.5, -1.3, (j + .5) * 1.5], s: 1.5, c: N.nappe[k === 2 ? 0 : k ? 1 : 2] }); }
  const w = X * 2 + 1.2, h = Z * 2 + 1.2; b.draw(b.rbox(w + .8, 1.3, h + .8, .6), { p: [0, -.72, 0], c: N.plat }); b.draw(b.rbox(w, .3, h, .15), { p: [0, -.15, 0], c: N.fond });
  for (const s of [-1, 1]) {
    b.draw(b.rbox(.42, .62, h + .8, .2), { p: [s * (w / 2 + .19), .1, 0], c: N.bord }); b.draw(b.rbox(w + .8, s > 0 ? .4 : .62, .42, .18), { p: [0, s > 0 ? -.05 : .1, s * (h / 2 + .19)], c: N.bord });
    b.draw(b.ring, { p: [0, .05, s * (h / 2 + .55)], s: [2.5, 1.6, 1.5], c: N.plat });
    for (let j = 0; j < 5; j++) b.draw(b.ball, { p: [s * (w / 2 + .42), -.35, (j - 2) * h / 5], s: [.1, .36, .36], c: '#ffd23f' });
  }
  for (const [x, z, s] of [[-.35, .7, 1.5], [.65, .75, 1.1], [-.7, -.07, 1.2], [.18, .05, 1.7], [.75, -.72, 1.3], [-.2, -.8, 1.4], [-.75, .45, .8], [.36, .36, .7]]) { b.draw(b.disc, { p: [x * X, .008, z * Z], s: [s, 1, s * .8], c: N.croute }); b.draw(b.disc, { p: [x * X + .1, .012, z * Z], s: [s * .6, 1, s * .5], c: mix(N.croute, '#b5621e', .35) }); }
  b.push({ p: [-5.4, -1.1, .5], r: [0, .06, 0] }); b.draw(b.rbox(.42, .22, 5, .1), { p: [0, 0, 1.6], c: '#dfe6ee' }); b.draw(b.rbox(1.3, .2, .9, .1), { p: [0, 0, -1.3], c: '#dfe6ee' }); for (let i = 0; i < 4; i++) b.draw(b.rbox(.18, .18, 1.7, .08), { p: [(i - 1.5) * .36, 0, -2.4], c: '#dfe6ee' }); b.pop();
  b.push({ p: [5.4, -1.1, .4], r: [0, -.05, 0] }); b.draw(b.rbox(.5, .24, 2.8, .12), { p: [0, 0, 2.6], c: '#7a3b2a' }); b.draw(b.rbox(.8, .12, 4.4, .06), { p: [.06, 0, -1], c: '#dfe6ee' }); b.pop();
  for (const [x, c, h] of [[-4.1, '#ffffff', '#c9d3df'], [4.1, '#4a3440', '#c9d3df']]) { b.draw(b.cyl, { p: [x, -.1, -8.2], s: [1.5, 2.4, 1.5], c }); b.draw(b.ball, { p: [x, 1.1, -8.2], s: [1.5, 1.2, 1.5], c: h }); for (const [i, j] of [[0, .2], [-.25, -.1], [.25, -.1]]) b.draw(b.ball, { p: [x + i, 1.62, -8.2 + j], s: .14, c: '#3a2c36' }); }
};
const LEGUMES = {
  broco: b => { b.draw(b.cyl, { p: [0, .4, 0], s: [.95, .9, .95], c: '#a9d86e' }); for (const [x, y, z, s] of [[0, 1.3, 0, 1.6], [.62, 1, .15, 1.2], [-.62, 1.02, .2, 1.2], [.05, .98, .65, 1.15], [0, 1, -.62, 1.2]]) b.draw(b.ball, { p: [x, y, z], s: [s, s * .7, s], c: y > 1.1 ? '#46b04f' : '#35983f' }); },
  tomate: b => { b.draw(b.ball, { p: [0, .4, 0], s: [2.1, .95, 2.1], c: '#ef4a37' }); for (let k = 0; k < 5; k++) b.draw(b.ball, { p: [sin(k * TAU / 5) * .36, .87, cos(k * TAU / 5) * .36], r: [0, k * TAU / 5, 0], s: [.24, .08, .85], c: '#3fa34a' }); b.draw(b.cyl, { p: [0, .97, 0], s: [.16, .26, .16], c: '#3fa34a' }); },
  carotte: b => { for (let i = 0; i < 3; i++) { b.draw(b.cyl, { p: [sin(i * 2) * .12, .17 + i * .33, cos(i * 2) * .12], s: [1.96 - i * .12, .3, 1.96 - i * .12], c: i % 2 ? '#ff9d42' : '#ff8526' }); } b.draw(b.disc, { p: [sin(4) * .12, 1, cos(4) * .12], s: 1, c: '#ffc27a' }); },
  oignon: b => { b.draw(b.ball, { p: [0, .5, 0], s: [2, 1.15, 2], c: '#c25a9e' }); b.draw(b.cone, { p: [0, 1.15, 0], s: [.7, .6, .7], c: '#e29ac8' }); for (let k = 0; k < 8; k++) b.draw(b.ball, { p: [sin(k * TAU / 8) * .5, .62, cos(k * TAU / 8) * .5], r: [.35, k * TAU / 8, 0], s: [.1, .9, 1], c: '#d67db4' }); },
};
const veg = (R, o, T, i) => { const w = sin(T * 1.8 + i) * .03; R.draw(R.bake('mf-' + o.k, LEGUMES[o.k]), { p: [o.x, 0, o.z], r: [w, i * 1.7, w], s: [o.r, (.75 + o.r * .55) * (1 + w), o.r] }); };
/** La patate : tête inquiète, mèche, de plus en plus rouge. heat de 0 à 1, gros 0..1 juste avant l'explosion. */
function spud(R, p, T, heat, gros, s = 1, c = '#d99a4e') {
  const f = 4 + heat * 16, k = .5 + .5 * sin(T * f), w = gros * sin(T * 60) * .1; s *= 1 + gros * .7 + k * heat * .08;
  R.push({ p, r: [sin(T * 3) * .1, sin(T * 2.3) * .3, sin(T * f * .5) * .14 + w], s });
  R.draw(R.ball, { s: [1.02, .8, .74], c: gros ? mix('#ff5a2e', '#ffffff', k) : mix(c, '#ff4b2e', heat * (.35 + .5 * k)), glow: heat * k * .5 + gros * .4 });
  R.draw(R.bake('mf-spud', b => { for (const [x, y, z] of [[-.4, .16, .17], [.36, -.2, .2], [.42, .14, -.12], [-.3, -.24, -.2], [.05, .36, -.15]]) b.draw(b.ball, { p: [x, y, z], s: [.13, .09, .1], c: '#a8682c' }); for (const q of [-1, 1]) { b.draw(b.ball, { p: [.17 * q, .1, .33], s: [.2, .24, .12], c: '#ffffff' }); b.draw(b.ball, { p: [.15 * q, .08, .385], s: [.09, .11, .06], c: '#2a1626' }); } b.draw(b.ball, { p: [0, -.13, .35], s: [.17, .13, .08], c: '#5b1f1f' }); b.draw(b.cyl, { p: [.08, .5, 0], r: [0, 0, -.35], s: [.07, .34, .07], c: '#f4e6cf' }); }), {});
  R.draw(R.ball, { p: [.15, .68, 0], s: .17 + k * .14, c: k > .5 ? '#fff2a8' : '#ff9a2e', glow: 1, shadow: false }); R.pop();
}

function patate(stage, { seed, bots = [] }) {
  const { L, rule, th, hx: PX, hz: PZ, p: P0, rocks, butter } = fuses(seed), log = L.map(() => []), N = CUISINE[th], side = w => (w === 'a' ? 1 : -1), vh = rule === 2 ? 6.8 : 6, tint = i => (L[i].pen > 2 ? '#ffd23f' : rule === 2 ? '#ff7a4a' : '#d99a4e');
  const S = shell(stage, bots, PD, w => [P0.x * side(w), P0.z * side(w), atan2(-P0.x * side(w), -P0.z * side(w))], `<div class="tip" style="${TIP}">Glisse le pouce pour courir.<br>Touche l'autre pour lui refiler la patate !</div>`), { R, I, O, me, Q, fx, joy, hud } = S; S.rule = EPICES[rule];
  const RB = bots.map(({ w, level }) => ({ w, B: patateBot(seed, level, w), m: body(0, 0), C: [w === 'c' ? -1.85 : 1.85, -.6, -8.4], n: 0 })), W = ['a', 'b'];
  let seen = '', fly = null, told = L.map(() => false), beat = 0, soot = {}, z0 = 0; const lay_ = rocks.length + L.length;
  const round_ = t => L.findIndex(q => t < q.b), who = (i, G = log, t = 1e9) => (L[i].w + G[i].filter(x => x <= t * 1000).length) % 2;
  const last = i => (log[i].length ? log[i][log[i].length - 1] / 1000 : L[i].s);
  const head = m => [m.x, m.y + 2.35, m.z];

  function boom(i) {
    const w = W[who(i)], m = S.of(w), late = S.t - L[i].b; if (late > .7) return;
    soot[w] = S.T + 2.3; const p = [m.x, 1.8, m.z];
    fx.burst(p, 20, ['#ffb52e', '#ff6a3d', '#fff1c2'], { v: 7, up: 6, s: .4, life: .6 }); fx.burst(p, 12, ['#ffe08a', '#f7c65c', '#ffffff'], { v: 5, up: 7, s: .26, k: 'box', life: 1.1 }); fx.burst(p, 8, '#4a4058', { v: 1.6, up: 2, s: .8, life: 1, g: -1, glow: .05, a: .7 });
    fx.wave([m.x, .15, m.z], 6, '#ffdf8a', .5); fx.say('−' + L[i].pen, [m.x, 2.4, m.z], '#ff6b5d', 1.2); stage.sfx('boom', 1); stage.sfx('prout', .5); stage.shake();
    if (w === I) { me.vy = 9.5; me.y = .05; me.stun = 1.25; buzz([60, 40, 120]); stage.flash(['Purée !', 'Frite trop cuite !', 'Chaud devant !', 'Patatras !', 'Croustillant !', 'Bien grillé !'][(i + lay_) % 6], 1100); stage.push(); }
    else { if (S.solo) { Q.vy = 9.5; Q.y = .05; Q.stun = 1.25; } S.cheer[I] = S.T + 1.2; stage.sfx('coin'); }
  }
  /** Le journal a changé (chez moi ou chez l'autre) : la patate vole d'une tête à l'autre. */
  function passed(i) {
    const w = W[who(i)], a = S.of(opp(w)), b = S.of(w); fly = { p: head(a), at: S.T };
    fx.burst([(a.x + b.x) / 2, 1.5, (a.z + b.z) / 2], 9, ['#ffe27a', '#ff9a4c', '#ffffff'], { k: 'star', s: .26, v: 4 }); stage.sfx('hit', .8); b.sv = -8;
    if (w === I) { me.stun = .5; pen(me, Q.x, Q.z, 4); fx.say('AÏE, CHAUD !', [me.x, 2.8, me.z], '#ff8a5c', .8); stage.sfx('bad', .6); buzz([30, 30, 50]); }
    else { if (S.solo) { Q.stun = .5; pen(Q, me.x, me.z, 4); } fx.say(['Cadeau !', 'Tiens !', 'À toi !', 'Attrape !'][log[i].length % 4], [me.x, 2.6, me.z], '#fff', .8); stage.sfx('whoosh', .6); buzz(20); }
  }
  function sim(dt, t, i, on) {
    const h = on ? W[who(i)] : null, slip = m => butter.some(b => hyp(m.x - b.x, m.z - b.z) < b.r + .1 && m.y < .1);
    for (const m of S.solo ? [me, Q] : [me]) {
      const w = m === me ? I : O, f = m === me ? Q : me, d = m === me ? [joy.x, joy.y] : brain(Q, me, h === O, rocks, PX, PZ).map(x => x * (h === O ? .62 : .68)), land = move(m, d[0], d[1], h === w ? vh + min(3, .55 * max(0, t - last(i) - 1)) : 4.4, dt, slip(m) ? .55 : .06);
      if (land) { stage.sfx('land', .7); fx.burst([m.x, .1, m.z], 6, '#ffe9b0', { v: 2.5, up: 1.5, s: .3, life: .4 }); }
      if (S.shove(m, f, dt)) stage.sfx('hit', .3); block(m, rocks); m.x = clamp(m.x, -PX, PX); m.z = clamp(m.z, -PZ, PZ); S.dust(m, slip(m) ? '#ffe45c' : '#ffe9b0');
      // seule la personne qui tient la patate peut écrire la passe
      if (h === w && t < L[i].b - LOCK && t > last(i) + KEEP && hyp(me.x - Q.x, me.z - Q.z) < 1.28 && abs(me.y - Q.y) < 1.1) { log[i].push(round(t * 1000)); seen = sig(); passed(i); if (m === me) stage.push(); break; }
    }
  }
  const sig = () => log.map(l => l.length).join();

  const G = {
    frame(dt, t, run) {
      S.tick(dt, t, run); t = S.t; const i = round_(t), on = i >= 0 && t >= L[i].s, h = i >= 0 ? W[who(i)] : null;
      if (run) for (let k = ceil(dt / .02), j = 0; j < k; j++) sim(dt / k, t, i, on && round_(t) === i); else if (S.ran) { move(me, 0, 0, 5, dt); if (S.solo) move(Q, 0, 0, 5, dt); }
      spring(me, dt); S.follow(dt);
      if (S.ran) L.forEach((q, j) => { if (!told[j] && t >= q.b) { told[j] = true; boom(j); } });
      const s = sig(); if (s !== seen) { seen = s; if (on && S.ran) passed(i); }
      // la mèche s'accélère sans jamais dire l'heure exacte
      const age = on ? t - L[i].s : 0, heat = on ? clamp(age / 9, .08, 1) : 0, gros = on ? clamp((t - L[i].b + LOCK) / LOCK, 0, 1) : 0;
      if (on && run && (beat -= dt) < 0) { beat = lerp(.62, .13, heat); stage.sfx('tick', gros ? 1 : .35 + heat * .5); if (h === I) buzz(6); }

      const bt = bots.length > 0; z0 = ease(z0, me.z * .06, dt, .4); R.env = N.env; aim(stage, 4.75, 1, [me.x * .08, 0, (bt ? -2 : -.75) + z0]);
      R.begin(); R.draw(R.bake(`mf-plat${th},${PX},${PZ}`, dish(N, PX, PZ)), {}); rocks.forEach((o, k) => veg(R, o, S.T, k));
      for (const b of butter) { R.draw(R.disc, { p: [b.x, .02, b.z], s: [b.r * 2.1, 1, b.r * 1.95], c: '#ffe45c', shadow: false }); R.draw(R.disc, { p: [b.x - .2, .025, b.z - .15], s: [b.r * .8, 1, b.r * .4], c: '#fff6b8', shadow: false }); }
      if (!bt) for (const k of [-1, 1]) if ((S.T * 1.7 | 0) !== (S.T - dt) * 1.7 % 1e6 >> 0) fx.burst([k * 2, .2, -4.6], 1, '#ffffff', { v: .3, up: 1.6, s: .7, life: 1.6, g: -.4, a: .35 }); // un peu de vapeur

      const sc = { a: cool(L, log, 0, t), b: cool(L, log, 1, t) }; for (const o of RB) sc[o.w] = o.B.at(t); const top = S.lead(sc);
      for (const o of RB) robot(o, dt, t, i, on, heat, gros, top);
      for (const w of [O, I]) { const m = S.of(w), hot = on && h === w; S.perso(w, m, { best: top.includes(w), pose: hot && m.stun <= 0 ? 'up' : null, mood: hot ? 'peur' : undefined }); if (soot[w] > S.T && Math.random() < dt * 14) fx.burst([m.x, m.y + 1.9, m.z], 1, '#5a5068', { v: .4, up: 1.6, s: .5, life: .8, g: -1, glow: .05, a: .6 }); }
      if (h) { // sur la tête, en vol, ou en train de tomber du ciel
        const m = S.of(h), q = head(m), wait = L[i].s - t;
        if (on) { const u = fly ? min(1, (S.T - fly.at) / .28) : 1; if (u >= 1) fly = null; const p = u < 1 ? [0, 1, 2].map(k => lerp(fly.p[k], q[k], u) + (k === 1 ? sin(u * PI) * 1.1 : 0)) : q; spud(R, p, S.T, heat, gros, 1.05, tint(i));
          R.draw(R.ring, { p: [m.x, .06, m.z], s: [1.6 + sin(S.T * 9) * .12, .4, 1.6 + sin(S.T * 9) * .12], c: '#ff5a2e', glow: .8, shadow: false }); }
        else if (wait < .85 && S.ran) { const u = 1 - wait / .85; spud(R, [q[0], q[1] + 11 * (1 - u * u), q[2]], S.T, .1, 0, 1.05, tint(i)); }
      }
      if (S.over && !G.fin) { G.fin = true; for (const w of W) if (top.includes(w)) S.confetti(w); }
      fx.draw(dt); R.end(); for (const w in sc) hud.set(w, virg(sc[w]) + ' s');
    },
    state: () => ({ ...S.pos(), l: log }),
    recv(p, age) { S.recv(p, age); p.l?.forEach((l, i) => { if (log[i] && l.length > log[i].length) log[i] = l; }); }, // un seul auteur à la fois : le plus long journal est le bon
    score: () => cool(L, log, role(I), S.t), done: () => false, dispose() { hud.off(); },
  };
  /** Robot dans son assiette, avec sa poule et sa propre patate (mêmes explosions que la nôtre). */
  function robot(o, dt, t, i, on, heat, gros, top) {
    const { B, C, m } = o; R.draw(R.cyl, { p: [C[0], -.95, C[2]], s: [3.3, .55, 3.3], c: '#fffaf2' }); R.draw(R.ring, { p: [C[0], -.7, C[2]], s: [3.4, 1, 3.4], c: TEAM[o.w].c });
    const j = i < 0 ? L.length - 1 : on ? i : max(0, i - 1), l = B.log[j].filter(x => x <= t * 1000), from = l.length ? l[l.length - 1] / 1000 : L[j].s, nx = B.log[j][l.length], h = who(j, B.log, t), k = role(o.w) ? 1 : -1, busy = t > 0 && t < PD, D = duo(C, busy ? t : S.T * .3, from, nx ? nx / 1000 : L[j].b, !!nx, k), y = -.66;
    const dx = D.bot[0] - m.x, dz = D.bot[1] - m.z; m.run = ease(m.run, dt ? clamp(hyp(dx, dz) / dt / 3, 0, 1) : 0, dt, .08); m.ph += hyp(dx, dz) * 2.7; m.x = D.bot[0]; m.z = D.bot[1]; m.ry = D.ry; m.y = y; spring(m, dt); m.stun = 0;
    const b = t - L[j].b, hurt = !on && b > 0 && b < 1.3, mine = h === role(o.w); if (hurt && mine) { m.stun = 1; m.y = y + max(0, 8 * b - 15 * b * b); }
    if (S.ran && b >= 0 && b < .3 && o.b !== j) { o.b = j; const p = mine ? D.bot : D.ami; fx.burst([p[0], 1.2, p[1]], 10, ['#ffb52e', '#ff6a3d', '#fff1c2'], { v: 4, up: 5, s: .3 }); }
    S.perso(o.w, m, { best: top.includes(o.w), pose: on && mine ? 'up' : null, mood: on && mine ? 'peur' : undefined }); const up = hurt && !mine ? max(0, 8 * b - 15 * b * b) : 0; bird(R, [D.ami[0], y + up, D.ami[1]], D.ry + PI, S.T, 'poule');
    if (on) spud(R, mine ? [D.bot[0], 1.55, D.bot[1]] : [D.ami[0], 1.2, D.ami[1]], S.T + 1, heat, gros, .8, tint(i));
  }
  G.dbg = { S, log, L, rocks, go: () => brain(me, Q, W[who(max(0, round_(S.t)))] === I, rocks, PX, PZ) };
  return G;
}

/* ================================================================ 2. Touche pas à ma couronne */
const CD = 30, SAFE = 1.15, STOP = .35;
/** Toute la partie : 1 à 4 règnes (la couronne s'envole et retombe ailleurs), la cour, les coussins, les tremplins, l'heure, la surprise. */
function cour(seed) {
  const r = rng(seed + '|couronne'), n = whole(r, 1, 4), t0 = between(r, 0, .8), rule = whole(r, 0, 3), th = whole(r, 0, 2), hx = r2(between(r, 2.9, 3.4)), hz = r2(between(r, 3.7, 4.7)), a = between(r, 0, TAU), d = between(r, 2.1, 2.7), p = { x: r2(sin(a) * d), z: r2(cos(a) * d) };
  const pads = []; for (let k = 0, w = rule === 3 ? 2 : whole(r, 0, 1), q = 0; k < w && q < 60; q++) { const o = { x: r2(between(r, -1, 1) * (hx - .75)), z: r2(between(r, -.2, .62) * hz), d: -1 }; if (hyp(o.x, o.z) < 1.9 || min(hyp(o.x - p.x, o.z - p.z), hyp(o.x + p.x, o.z + p.z)) < 1.2 || pads.some(u => hyp(u.x - o.x, u.z - o.z) < 2.1)) continue; pads.push(o, { x: -o.x, z: -o.z, d: 1 }); k++; }
  const rocks = scatter(r, whole(r, 1, 3), rule === 1 ? [.36, .52] : [.42, .78], hx, hz, [{ x: 0, z: 0, r: 1 }, { ...p, r: .65 }, ...pads.map(q => ({ ...q, r: 1.2 }))], [''], rule === 1 ? .4 : 0), f1 = r() * TAU, sp = between(r, 1, 1.9) * (r() < .5 ? -1 : 1);
  const L = []; let t = t0; slices(r, n, CD - t0 - (n - 1) * .9, 4).forEach((q, i) => { let x = 0, z = 0; for (let k = 0; i && k < 40; k++) { x = r2(between(r, -1, 1) * (hx - .7)); z = r2(between(r, -1, 1) * (hz - .7)); if ([...rocks, ...pads.map(u => ({ ...u, r: .8 }))].every(o => hyp(o.x - x, o.z - z) > o.r + (rule === 1 ? 1.4 : 1))) break; x = z = 0; } L.push({ s: t, e: i === n - 1 ? CD : t + q, x, z }); t += q + .9; });
  return { L, rule: rule === 1 && !rocks.length || rule === 3 && !pads.length ? 0 : rule, th, hx, hz, p, pads, rocks, f1, sp }; // jamais d'annonce sans l'objet
}
/** Coussins baladeurs : même place au même instant sur les deux téléphones. */
const drift = (C, t) => { if (C.rule === 1) C.rocks.forEach((o, i) => { o.x0 ??= o.x; o.z0 ??= o.z; const q = i % 2 ? -1 : 1, a = C.f1 + (i >> 1) * 2.1 + max(0, t) * C.sp; o.x = o.x0 + q * sin(a) * .4; o.z = o.z0 + q * cos(a) * .4; }); };
const DECRETS = ['', '🌀 Coussins baladeurs !', '🏋️ Couronne de plomb !', '🚀 Tremplins géants !'];
/** Un règne : f = qui a ramassé la couronne, l = heures des changements (ms). Rang pair d'entrées : l'autre la porte. */
const wears = (J, t = 1e9) => { const n = J.l.filter(x => x <= t * 1000).length; return n ? (n % 2 ? J.f : opp(J.f)) : null; };
const reign = (JJ, L, w, t) => { let s = 0; L.forEach((q, k) => { const J = JJ[k], end = min(t, q.e); J.l.forEach((x, i) => { if ((i % 2 ? opp(J.f) : J.f) === w) s += max(0, min(end, (J.l[i + 1] ?? 1e9) / 1000) - x / 1000); }); }); return r1(s); };
/** Fusion de deux journaux d'un même règne : au premier désaccord, la plus petite heure gagne avec toute sa suite. Même réponse des deux côtés. */
function fuse(A, B) {
  if (!B?.l?.length) return A; if (!A.l.length) return B;
  if (A.f !== B.f) return A.l[0] < B.l[0] || A.l[0] === B.l[0] && A.f === 'a' ? A : B;
  for (let i = 0; i < min(A.l.length, B.l.length); i++) if (A.l[i] !== B.l[i]) return A.l[i] < B.l[i] ? A : B;
  return A.l.length >= B.l.length ? A : B;
}
/** 'a' = le robot, 'b' = le corbeau, dans les mêmes règnes que les humains. */
function couronneBot(seed, level, w) {
  const { L, rule } = cour(seed), r = rng(`${seed}|couronne|${w}|${level}`), v = rule === 2 ? .8 : 1, on = [2.6, 3.2, 4][level] * v, off = [3.3, 2.75, 2.3][level];
  const JJ = L.map(q => { const J = { f: r() < [.42, .5, .6][level] ? 'a' : 'b', l: [] }; let t = q.s + between(r, .5, 1.8), me = J.f === 'a'; while (t < q.e - STOP) { J.l.push(round(t * 1000)); t += max(SAFE, (me ? on : off) * between(r, .45, 1.55)); me = !me; } return J; });
  return { score: reign(JJ, L, 'a', CD), at: t => reign(JJ, L, 'a', max(0, t)), JJ };
}
const CIEL = [ // nuit étoilée, aurore, plein hiver
  { mur: ['#8a81d0', '#9d94de', '#6a62b4'], sol: ['#c9c3f2', '#b3abe6'], tapis: '#d8325f', toit: '#e2467a', nue: '#6a5fc0', astre: ['#fff1c4', '#ecd9a0'], env: { sky: [.62, .62, .98], ground: [.36, .28, .52], sun: [.6, .55, .62], dir: [-.45, 1, .4], fog: '#2b2a6b', near: 26, far: 60, bg: ['#141a4c', '#51409c'], shadow: 9.5, at: [0, 0, -1] } },
  { mur: ['#e59a86', '#f2b39c', '#b86d6d'], sol: ['#ffe3c9', '#f9cfb4'], tapis: '#6a3fb5', toit: '#5a3aa8', nue: '#ffc4c9', astre: ['#fff0b0', '#ffe08f'], env: { sky: [.8, .66, .72], ground: [.5, .34, .4], sun: [.68, .5, .36], dir: [-.8, .8, .2], fog: '#ff9f9a', near: 28, far: 62, bg: ['#ff8fa0', '#ffd9a0'], shadow: 9.5, at: [0, 0, -1] } },
  { mur: ['#8fb4d8', '#b5d3ee', '#6b8fb8'], sol: ['#e9f3fc', '#cfe2f4'], tapis: '#1f8f7a', toit: '#2f6fc0', nue: '#ffffff', astre: ['#fffdf0', '#ffffff'], neige: true, env: { sky: [.76, .82, .92], ground: [.46, .48, .58], sun: [.48, .46, .42], dir: [.4, 1, .4], fog: '#cfe6f7', near: 28, far: 62, bg: ['#86bdec', '#e8f5ff'], shadow: 9.5, at: [0, 0, -1] } }];
const keepScene = (N, X, Z) => b => { // cour du château : dallage, tapis, créneaux, tours
  const w = X * 2 + 1, h = Z * 2 + 1, bx = X + .75, bz = Z + .75, na = 6, nb = round(h / 1.24), nj = round(h / 1.17) | 1;
  b.draw(b.rbox(w + 1, 1.6, h + 1, .3), { p: [0, -.85, 0], c: N.mur[2] });
  for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) b.draw(b.rbox(w / na - .04, .14, h / nb - .04, .06), { p: [(i + .5) * w / na - w / 2, -.06, (j + .5) * h / nb - h / 2], c: N.sol[(i + j) % 2] });
  b.draw(b.box, { p: [0, .02, 0], s: [1.7, .03, h], c: '#f2c14e' }); b.draw(b.box, { p: [0, .03, 0], s: [1.42, .03, h], c: N.tapis }); b.draw(b.disc, { p: [0, .055, 0], s: 2.7, c: '#f2c14e' }); b.draw(b.disc, { p: [0, .065, 0], s: 2.4, c: N.tapis });
  for (let i = 0; i < 8; i++) b.draw(b.ball, { p: [sin(i * TAU / 8) * .95, .06, cos(i * TAU / 8) * .95], s: [.16, .05, .16], c: '#ffe08a' });
  const neige = (x, y, z, s) => N.neige && b.draw(b.ball, { p: [x, y, z], s, c: '#ffffff' });
  for (const s of [-1, 1]) {
    for (let j = 0; j < nj; j++) { const k = j % 2; b.draw(b.rbox(.5, k ? .5 : .85, h / nj, .1), { p: [s * bx, .12 + (k ? 0 : .17), (j - (nj - 1) / 2) * h / nj], c: N.mur[1 - k] }); if (!k) neige(s * bx, .72, (j - (nj - 1) / 2) * h / nj, [.56, .2, h / nj]); }
    for (let i = 0; i < 7; i++) { b.draw(b.rbox(w / 7, i % 2 ? .4 : .7, .5, .1), { p: [(i - 3) * w / 7, .1 + (i % 2 ? 0 : .15), s * bz], c: N.mur[1 - i % 2] }); if (i % 2 < 1) neige((i - 3) * w / 7, .6, s * bz, [w / 7, .18, .56]); }
    for (const k of [-1, 1]) { const H = k < 0 ? 2.5 : 1.1, x = s * bx, z = k * bz; b.draw(b.cyl, { p: [x, H / 2 - .9, z], s: [1.35, H + 1.8, 1.35], c: N.mur[0] }); b.draw(b.cyl, { p: [x, H + .02, z], s: [1.6, .3, 1.6], c: N.mur[1] }); if (k < 0) { b.draw(b.cone, { p: [x, H + 1, z], s: [1.65, 1.8, 1.65], c: N.toit }); neige(x, H + 1.75, z, [.55, .5, .55]); b.draw(b.cyl, { p: [x, H + 2.2, z], s: [.07, .9, .07], c: '#f2c14e' }); } else neige(x, H + .2, z, [1.5, .3, 1.5]); }
  }
};
const crownGeo = b => { b.draw(b.cyl, { p: [0, .1, 0], s: [.86, .24, .86], c: '#ffc52e' }); b.draw(b.ring, { p: [0, .02, 0], s: [.98, .9, .98], c: '#ffe07a' }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, x = sin(a) * .37, z = cos(a) * .37; b.draw(b.cone, { p: [x, .4, z], s: [.32, .46, .2], c: '#ffc52e' }); b.draw(b.ball, { p: [x, .64, z], s: .13, c: '#fff0a8' }); b.draw(b.ball, { p: [sin(a) * .44, .12, cos(a) * .44], s: [.13, .15, .13], c: i % 2 ? '#ff3f78' : '#4fd6f2' }); } b.draw(b.ball, { p: [0, .24, 0], s: [.66, .34, .66], c: '#c22a58' }); };
const crown = (R, p, T, s = 1, tilt = 0) => R.draw(R.bake('mf-couronne', crownGeo), { p, r: [tilt, T, tilt * .6], s, glow: .16 });

function couronne(stage, { seed, bots = [] }) {
  const C0 = cour(seed), { L, rule, th, hx: CX, hz: CZ, p: P0, pads, rocks } = C0, N = CIEL[th], side = w => (w === 'a' ? 1 : -1), gros = rule === 2 ? 1.7 : 1;
  const S = shell(stage, bots, CD, w => [P0.x * side(w), P0.z * side(w), atan2(-P0.x * side(w), -P0.z * side(w))], `<div class="tip" style="${TIP}">Attrape la couronne et cours !<br>Touche l'autre pour la lui voler.</div>`), { R, I, O, me, Q, fx, joy, hud } = S; S.rule = DECRETS[rule];
  const RB = bots.map(({ w, level }) => ({ w, B: couronneBot(seed, level, w), m: body(0, 0), C: [w === 'c' ? -1.9 : 1.9, 0, -8.6] }));
  const JJ = L.map(() => ({ f: 'a', l: [] })); let J = JJ[0], ks = 0, envol = null, seen = '', fly = null, z0 = 0; const boing = rocks.map(() => 9);
  const head = m => [m.x, m.y + 1.88, m.z];
  function took() { // la couronne vient de changer de tête, ici ou chez l'autre
    const w = wears(J), m = S.of(w), v = S.of(opp(w)), first = J.l.length === 1; fly = { p: first ? [L[ks].x, .9, L[ks].z] : head(v), at: S.T }; m.sv = 6; S.cheer[w] = S.T + .5;
    fx.burst([m.x, 2, m.z], 12, ['#ffd23f', '#fff0a8', '#ff7aa8'], { k: 'star', s: .28, v: 4 }); fx.wave([m.x, .12, m.z], 3.4, '#ffe27a'); stage.sfx('star');
    if (w === I) { fx.say(first ? 'Majesté !' : ['À moi !', 'Volée !', 'Merci !', 'Pardon !'][J.l.length % 4], [m.x, 2.6, m.z], '#ffe27a', .85); buzz([15, 30, 25]); }
    else if (!first) { me.stun = .4; pen(me, Q.x, Q.z, 6); fx.say('Hé, ma couronne !', [me.x, 2.4, me.z], '#ffb0c4', .7); stage.sfx('bad', .6); buzz([40, 30, 40]); }
    if (S.solo && w === I && !first) { Q.stun = .4; pen(Q, me.x, me.z, 6); }
  }
  function sim(dt, t) {
    const q0 = L[ks], libre = { x: q0.x, z: q0.z }, ici = t >= q0.s && t < q0.e - (ks < L.length - 1 ? STOP : 0), h = t < q0.e ? wears(J) : null; drift(C0, t);
    for (const m of S.solo ? [me, Q] : [me]) {
      const w = m === me ? I : O, f = m === me ? Q : me, d = m === me ? [joy.x, joy.y] : (h ? brain(Q, me, h !== O, rocks, CX, CZ) : brain(Q, libre, true, rocks, CX, CZ)).map(x => x * .6);
      if (move(m, d[0], d[1], h === w ? (rule === 2 ? 4.1 : 4.7) : 5.3, dt)) { stage.sfx('land', .6); fx.burst([m.x, .1, m.z], 6, '#d9d4ff', { v: 2.5, up: 1.4, s: .3, life: .4 }); }
      if (S.shove(m, f, dt)) stage.sfx('hit', .3);
      block(m, rocks, (o, nx, nz) => { boing[rocks.indexOf(o)] = 0; m.kx = nx * 9; m.kz = nz * 9; m.vx = m.vz = 0; m.sv = -5; fx.burst([m.x, .8, m.z], 5, ['#ffe27a', '#ffffff'], { s: .2 }); stage.sfx('jump', .7); if (m === me) buzz(18); });
      if (m.y <= 0 && m.stun <= 0) for (const q of pads) if (abs(m.x - q.x) < .72 && abs(m.z - q.z) < .85 && m.vz * q.d > 1) { m.y = .05; m.vy = rule === 3 ? 10.5 : 8.4; m.vz = 7.2 * q.d; m.vx *= .4; stage.sfx('whoosh', .9); stage.sfx('jump'); fx.burst([m.x, .3, m.z], 8, ['#7ff0ff', '#ffffff'], { up: 3, s: .2 }); if (m === me) buzz(20); }
      if (abs(m.x) > CX) { m.x = clamp(m.x, -CX, CX); m.vx = 0; } if (abs(m.z) > CZ) { m.z = clamp(m.z, -CZ, CZ); m.vz = 0; } S.dust(m, '#d9d4ff');
      // couronne libre : on la ramasse ; portée par l'autre : moi seul peux écrire le vol
      const grab = !ici ? false : !h ? hyp(m.x - q0.x, m.z - q0.z) < 1 && m.y < 1 : h !== w && t > J.l[J.l.length - 1] / 1000 + SAFE && t < CD - STOP && hyp(me.x - Q.x, me.z - Q.z) < 1.1 && abs(me.y - Q.y) < .9;
      if (grab) { J = JJ[ks] = h ? { f: J.f, l: [...J.l, round(t * 1000)] } : { f: w, l: [round(t * 1000)] }; seen = key(); took(); if (m === me) stage.push(); break; }
    }
  }
  const key = () => ks + J.f + J.l.length;

  const G = {
    frame(dt, t, run) {
      S.tick(dt, t, run); t = S.t; let k0 = ks; while (k0 < L.length - 1 && t >= L[k0 + 1].s - .9) k0++;
      if (k0 !== ks) { const w = wears(J), m = w ? S.of(w) : L[ks]; ks = k0; J = JJ[ks]; seen = key(); if (t < L[ks].s) { fly = null; stage.sfx('whoosh'); fx.say('Elle s\'envole !', [m.x, 2.3, m.z], '#ffe27a', .7); envol = { p: [m.x, (m.y || 0) + 1.9, m.z], at: S.T }; } }
      if (run) for (let k = ceil(dt / .02), j = 0; j < k; j++) sim(dt / k, t); else { drift(C0, t); if (S.ran) { move(me, 0, 0, 5, dt); if (S.solo) move(Q, 0, 0, 5, dt); } }
      spring(me, dt); S.follow(dt); if (J.l.length && key() !== seen) { seen = key(); if (S.ran && t < L[ks].e) took(); }
      const bt = bots.length > 0, T = S.T, h = t < L[ks].e || S.over ? wears(J) : null, sc = { a: reign(JJ, L, 'a', t), b: reign(JJ, L, 'b', t) }; for (const o of RB) sc[o.w] = o.B.at(t); const top = S.lead(sc);
      z0 = ease(z0, me.z * .06, dt, .4); R.env = N.env; aim(stage, 4.75, 1, [me.x * .08, 0, (bt ? -2 : -.7) + z0]);
      R.begin(); R.draw(R.bake(`mf-cour${th},${CX},${CZ}`, keepScene(N, CX, CZ)), {});
      for (let i = 0; i < 16; i++) { const a = i * 2.4, x = sin(a) * (6 + i % 5), z = -13 + (i * 7 % 19); if (N.neige) { const u = (T * .12 + i * .37) % 1; R.draw(R.ball, { p: [sin(a) * 4.5 + sin(T + i) * .4, 7 * (1 - u), (i * 7 % 19) - 11], s: .15, c: '#ffffff', glow: .8, shadow: false }); } else if (!th) R.draw(R.ball, { p: [x * 1.1, -7 + (i % 3), z], s: .1 + .07 * abs(sin(T * 1.5 + i)), c: '#fff6cf', glow: 1, shadow: false }); }
      R.draw(R.ball, { p: [-3.4, -4, -15.5], s: 4.6, c: N.astre[0], glow: .95, shadow: false }); for (const [x, y, s] of [[-2.7, -2.9, .9], [-4.4, -3.6, .6]]) R.draw(R.ball, { p: [x, y, -13.6], s: [s, s, .3], c: N.astre[1], glow: .9, shadow: false });
      for (const [i, x, y, z, s] of [[0, -5.2, -5, 5, 2.6], [1, 5.4, -5.5, 2, 2.8], [2, -5.6, -6, -4, 2.4], [3, 5.2, -5, -8, 2.6]]) for (const k of [-1, 0, 1]) R.draw(R.ball, { p: [x + k * s * .6 + sin(T * .3 + i) * .4, y - abs(k) * .2, z], s: [s * 1.1, s * .55, s * .8], c: N.nue, glow: .35, shadow: false });
      for (const s of [-1, 1]) { // torches et drapeaux
        for (const z of [-2.6, 2.6]) { const f = 1 + sin(T * 17 + z + s) * .16; R.draw(R.cyl, { p: [s * (CX + .75), .9, z], s: [.16, .7, .16], c: '#5b3a4a' }); R.draw(R.ball, { p: [s * (CX + .75), 1.42, z], s: [.34, .52 * f, .34], c: '#ff8a2e', glow: 1, shadow: false }); R.draw(R.ball, { p: [s * (CX + .75), 1.36, z], s: [.2, .3 * f, .2], c: '#fff0a0', glow: 1, shadow: false }); }
        R.draw(R.box, { p: [s * (CX + .75) + .42, 4.95, -CZ - .75], r: [0, sin(T * 3 + s) * .35, 0], s: [.8, .46, .05], c: s < 0 ? TEAM.a.c : TEAM.b.c });
      }
      rocks.forEach((o, i) => { // coussins royaux qui rebondissent
        boing[i] += dt; const k = Math.exp(-boing[i] * 6) * cos(boing[i] * 26), q = 1 + k * .28; R.push({ p: [o.x, 0, o.z], s: [o.r * 2 * q, 1 - k * .3, o.r * 2 * q] });
        R.draw(R.bake('mf-pouf', b => { b.draw(b.cyl, { p: [0, .14, 0], s: [.92, .28, .92], c: '#4b3a9c' }); b.draw(b.ball, { p: [0, .48, 0], s: [1.08, .72, 1.08], c: '#ff5c8a' }); b.draw(b.ring, { p: [0, .3, 0], s: [1.12, 1.2, 1.12], c: '#ffd23f' }); for (let j = 0; j < 6; j++) b.draw(b.ball, { p: [sin(j * TAU / 6) * .3, .78, cos(j * TAU / 6) * .3], s: [.12, .08, .12], c: '#ffb0c8' }); b.draw(b.ball, { p: [0, .85, 0], s: [.2, .12, .2], c: '#ffd23f' }); }), { glow: max(0, k) * .4 }); R.pop();
      });
      for (const q of pads) { // tremplins
        R.push({ p: [q.x, 0, q.z], r: q.d > 0 ? 0 : PI }); R.draw(R.bake('mf-tremplin', b => { b.draw(b.rbox(1.5, .22, 1.75, .1), { p: [0, .14, 0], r: [-.13, 0, 0], c: '#2f8fd8' }); b.draw(b.rbox(1.2, .1, 1.5, .05), { p: [0, .24, 0], r: [-.13, 0, 0], c: '#5cc8ff' }); b.draw(b.box, { p: [0, .16, .78], s: [1.4, .3, .1], c: '#1f5fa8' }); }), {});
        for (let i = 0; i < 3; i++) { const u = (T * 1.6 + i / 3) % 1; for (const k of [-1, 1]) R.draw(R.box, { p: [.2 * k, .26 + u * .13, -.55 + u * 1.1], r: [-.13, k * .75, 0], s: [.52, .05, .14], c: '#ffffff', glow: .9, a: .95 * sin(u * PI), shadow: false }); } R.pop();
      }
      for (const o of RB) robot(o, dt, t, top);
      for (const w of [O, I]) S.perso(w, S.of(w), { best: top.includes(w), mood: h === w ? 'fier' : undefined });
      if (envol && T - envol.at < .5) { const u = (T - envol.at) * 2; crown(R, [envol.p[0], envol.p[1] + u * u * 11, envol.p[2]], T * 14, gros); }
      if (!h) { const q = L[ks], u = clamp((q.s - t) / .6, 0, 1), y = .75 + sin(T * 3) * .12 + (S.ran ? u * u * 11 : 0); crown(R, [q.x, y, q.z], T * 1.5, 1.25 * gros, .15); R.push({ p: [q.x, 0, q.z] }); R.draw(R.ring, { p: [0, .1, 0], s: [1.8 + sin(T * 5) * .2, .4, 1.8 + sin(T * 5) * .2], c: '#ffe27a', glow: .9, shadow: false }); R.draw(R.cyl, { p: [0, 2.4, 0], s: [.9, 4.8, .9], c: '#fff0a8', a: .16, glow: 1 }); R.pop(); }
      else {
        const m = S.of(h), q = head(m), u = fly ? min(1, (S.T - fly.at) / .3) : 1; if (u >= 1) fly = null; crown(R, u < 1 ? [0, 1, 2].map(k => lerp(fly.p[k], q[k], u) + (k === 1 ? sin(u * PI) * 1.2 : 0)) : q, m.ry + (u < 1 ? u * 9 : 0), .95 * gros, sin(m.ph) * m.run * .1);
        R.draw(R.ring, { p: [m.x, .1, m.z], s: [1.6, .4, 1.6], c: '#ffd23f', glow: .9, shadow: false }); if (run && t < J.l[J.l.length - 1] / 1000 + SAFE) R.draw(R.ball, { p: [m.x, m.y + 1, m.z], s: 2.5, c: '#fff0a8', a: .2, glow: .8 }); // à l'abri un instant
        if (run && Math.random() < dt * 9) fx.burst([m.x, m.y + 2.3, m.z], 1, '#ffe27a', { v: .8, up: 1.4, s: .16, g: 2, k: 'star', glow: .8 });
      }
      if (S.over && !G.fin) { G.fin = true; for (const w of ['a', 'b']) if (top.includes(w)) S.confetti(w); }
      fx.draw(dt); R.end(); for (const w in sc) hud.set(w, virg(sc[w]) + ' s');
    },
    state: () => ({ ...S.pos(), l: JJ.map(q => (q.l.length ? [q.f, ...q.l] : 0)) }),
    recv(p, age) { S.recv(p, age); p.l?.forEach((q, k) => { if (q && JJ[k]) JJ[k] = fuse(JJ[k], { f: q[0], l: q.slice(1) }); }); J = JJ[ks]; },
    score: () => reign(JJ, L, I, S.t), done: () => false, dispose() { hud.off(); },
  };
  /** Robot sur son donjon : il court après le corbeau qui lui chipe sa petite couronne. */
  function robot(o, dt, t, top) {
    const { B, C, m } = o, T = S.T; R.draw(R.bake('mf-donjon', b => { b.draw(b.cyl, { p: [0, -1.5, 0], s: [3.2, 3, 3.2], c: '#7a71c4' }); b.draw(b.disc, { p: [0, .01, 0], s: 3.1, c: '#c9c3f2' }); for (let i = 0; i < 12; i++) b.draw(b.rbox(.46, .36, .26, .06), { p: [sin(i * TAU / 12) * 1.55, .1, cos(i * TAU / 12) * 1.55], r: [0, i * TAU / 12, 0], c: '#9d94de' }); }), { p: C });
    const bj = B.JJ[ks], q0 = L[ks], x = bj.l, n = t < q0.e ? x.filter(v => v <= t * 1000).length : 0, from = n ? x[n - 1] / 1000 : q0.s - .9, to = x[n] ? x[n] / 1000 : q0.e + 1.5, D = duo(C, t > 0 && t < CD ? t : T * .3, from, to, n < x.length, role(o.w) ? 1 : -1), mine = n > 0 && (n % 2 === 1) === (bj.f === 'a');
    const dx = D.bot[0] - m.x, dz = D.bot[1] - m.z; m.run = ease(m.run, dt ? clamp(hyp(dx, dz) / dt / 3, 0, 1) : 0, dt, .08); m.ph += hyp(dx, dz) * 2.7; m.x = D.bot[0]; m.z = D.bot[1]; m.ry = D.ry; spring(m, dt); if (o.n !== n) { o.n = n; m.sv = 5; }
    S.perso(o.w, m, { best: top.includes(o.w), mood: mine ? 'fier' : undefined }); const by = .55 + sin(T * 5) * .12; bird(R, [D.ami[0], by, D.ami[1]], D.ry + PI, T, 'corbeau');
    crown(R, mine ? [D.bot[0], 1.9, D.bot[1]] : n ? [D.ami[0], by + 1.25, D.ami[1]] : [C[0], .6 + sin(T * 3) * .1, C[2]], T, mine ? .8 : .6);
  }
  G.dbg = { S, JJ, C0, rocks, pads, go: () => { const h = wears(J); return h ? brain(me, Q, h !== I, rocks, CX, CZ) : brain(me, L[ks], true, rocks, CX, CZ); } };
  return G;
}

/* ================================================================ 3. Peinture partout */
const TD = 30, DRY = .8, K = .94;
/** Toute la partie : taille et forme de la toile (cases bouchées), bonus, averses, taches de départ, décor, surprise. Demi-tour = même toile. */
function toile(seed) {
  const r = rng(seed + '|peinture'), NX = whole(r, 6, 8), NZ = whole(r, 9, 11), NC = NX * NZ, rule = whole(r, 0, 3), th = whole(r, 0, 2), forme = whole(r, 0, 4), mir = i => NC - 1 - i;
  const cx = i => (i % NX - (NX - 1) / 2) * K, cz = i => (floor(i / NX) - (NZ - 1) / 2) * K, off = new Set(), put = (x, z) => { if (x >= 0 && z >= 0 && x < NX && z < NZ) { off.add(x + z * NX); off.add(mir(x + z * NX)); } };
  if (forme === 1) { const w = NX % 2 ? 1 : 2, h = whole(r, 1, 3); for (let i = 0; i < NC; i++) if (abs(cx(i)) < w * K / 2 && abs(cz(i)) < h * K / 2 + .1) off.add(i); }            // un trou au milieu
  else if (forme === 2) { const n = whole(r, 1, 2), m = whole(r, 1, 3); for (let x = 0; x < n; x++) for (let z = 0; z < m; z++) { put(x, z); put(NX - 1 - x, z); } }                       // coins coupés
  else if (forme === 3) for (let k = whole(r, 2, 5); k--;) put(whole(r, 1, NX - 2), whole(r, 1, (NZ >> 1) - 1));                                                                         // pots éparpillés
  else if (forme === 4) { const z = whole(r, 2, (NZ >> 1) - 1), n = whole(r, 2, NX - 3); for (let x = 0; x < n; x++) put(x, z); }                                                        // deux barrières
  const voisins = i => [i % NX ? i - 1 : -1, i % NX < NX - 1 ? i + 1 : -1, i - NX, i + NX].filter(j => j >= 0 && j < NC && !off.has(j));
  const libre = () => { const s0 = [...Array(NC).keys()].find(i => !off.has(i)), vu = new Set([s0]), F = [s0]; while (F.length) for (const j of voisins(F.pop())) if (!vu.has(j)) { vu.add(j); F.push(j); } return vu.size === NC - off.size; };
  if (!libre()) off.clear(); // toujours d'un seul tenant
  const cells = [...Array(NC).keys()].filter(i => !off.has(i)), loin = cells.filter(i => { const d = hyp(cx(i), cz(i)); return d > 2 && d < 4.2; }), p = pick(r, loin), rocks = [...off].map(i => ({ x: cx(i), z: cz(i), r: .44 }));
  const G = []; { const dens = between(r, .55, 1.8); let t = between(r, 1.5, 5); while (t < 24.5) { const i = pick(r, cells.filter(i => hyp(cx(i), cz(i)) > 1.1)), k = pick(r, ['r', 's', 't']); G.push({ t: r2(t), x: cx(i), z: cz(i), k }, { t: r2(t), x: -cx(i), z: -cz(i), k }); t += between(r, 2.2, 6) * dens; } }
  const pluie = []; if (rule === 3) for (let t = between(r, 7, 12); t < 25; t += between(r, 5.5, 9)) { const i = pick(r, cells), d = between(r, 1.5, 2.5); pluie.push({ t: r2(t), x: cx(i), z: cz(i), d }); }
  const taches = {}; if (rule === 1) for (let n = whole(r, 8, 15); n--;) { const i = pick(r, cells); if (mir(i) !== i && !(i in taches)) { const w = r() < .5 ? 'a' : 'b'; taches[i] = w; taches[mir(i)] = opp(w); } }
  return { NX, NZ, NC, rule, th, forme, cx, cz, off, cells, rocks, voisins, G, pluie, taches, p, mir, mouille: (q, i) => min(hyp(cx(i) - q.x, cz(i) - q.z), hyp(cx(i) + q.x, cz(i) + q.z)) < q.d };
}
const CAPRICES = ['', '🫟 Déjà des taches !', '🦶 Gros pieds !', '🌧️ Gare aux averses !'];
/** Le robot peint sa copie réduite de la même toile ; un escargot-gomme passe derrière. steps : [heure, case, 1 peinte | 0 effacée]. */
function peintureBot(seed, level, w) {
  const C = toile(seed), r = rng(`${seed}|peinture|${w}|${level}`), { cells, voisins, cx, cz } = C, on = new Set(), steps = [], path = [], snail = [], pace = [.36, .29, .24][level], nose = [.5, .65, .78][level], but = cells.length * ([.36, .44, .52][level] + (r() + r() - 1) * .09);
  const put = (i, t, p) => { if (on.has(i) === !!p) return; p ? on.add(i) : on.delete(i); steps.push([t, i, p]); }, go = (i, want) => { const O = voisins(i), G = O.filter(j => on.has(j) === want); return pick(r, G.length && r() < nose ? G : O.length ? O : [i]); };
  let x = pick(r, cells), s = pick(r, cells), gt = 3 + r() * 2, roll = 0, g = 0, a = 0; for (const i in C.taches) if (role(C.taches[i]) === role(w)) put(+i, 0, 1);
  for (let t = .25; t < TD - DRY; t += pace * between(r, .8, 1.2)) {
    for (; a < C.pluie.length && C.pluie[a].t <= t; a++) for (const i of cells) if (C.mouille(C.pluie[a], i)) put(i, C.pluie[a].t, 0);
    while (gt < t) { s = go(s, true); snail.push([gt, s]); put(s, gt, 0); gt += on.size > but ? .2 : 1.1; }
    for (; g < C.G.length && C.G[g].t + 1 <= t; g += 2) if (r() < [.3, .5, .7][level]) { if (C.G[g].k === 's') for (const i of cells) { if (hyp(cx(i) - cx(x), cz(i) - cz(x)) < 1.9) put(i, t, 1); } else roll = t + 3; }
    path.push([t, x]); for (const i of roll > t || C.rule === 2 ? [x, ...voisins(x)] : [x]) put(i, t, 1); x = go(x, false);
  }
  steps.sort((p, q) => p[0] - q[0]); const at = t => { let n = 0; for (const q of steps) { if (q[0] > max(0, t)) break; n += q[2] ? 1 : -1; } return n; };
  return { score: at(TD), at, steps, path, snail };
}
const ATELIER = [ // atelier, plage, nuit de fête
  { sol: ['#e8bd8b', '#e0b17c', '#efc899'], cadre: '#f5a94b', env: { sky: [.8, .8, .84], ground: [.56, .5, .48], sun: [.5, .47, .42], dir: [.45, 1, .5], fog: '#c8f0e2', near: 32, far: 70, bg: ['#a9ead6', '#fff2cf'], shadow: 9.8, at: [0, 0, -1] } },
  { sol: ['#5cc4e8', '#6fd0ef', '#52b8e0'], cadre: '#ffd76a', env: { sky: [.82, .8, .8], ground: [.5, .52, .56], sun: [.56, .5, .38], dir: [-.5, 1, .3], fog: '#bfeaf8', near: 32, far: 70, bg: ['#7fd4f2', '#ffeec2'], shadow: 9.8, at: [0, 0, -1] } },
  { sol: ['#37306e', '#3f3780', '#302a62'], cadre: '#2ec4b6', env: { sky: [.74, .72, .96], ground: [.46, .4, .56], sun: [.48, .44, .5], dir: [.3, 1, .6], fog: '#2a2358', near: 32, far: 70, bg: ['#1f1a4a', '#5a3a94'], shadow: 9.8, at: [0, 0, -1] } }];
const studio = (C, N) => b => { // sol, toile blanche, pots, éclaboussures
  const { NX, NZ, cx, cz } = C; for (let i = -7; i < 7; i++) for (let j = -4; j < 4; j++) b.draw(b.box, { p: [(i + .5) * 1.7, -1.05, (j + .5) * 4.6 - 3 + (i & 1) * 2.1], s: [1.64, .1, 4.54], c: N.sol[(i * 5 + j * 3 + 90) % 3] });
  b.draw(b.rbox(NX * K + .75, .85, NZ * K + .75, .28), { p: [0, -.5, 0], c: N.cadre }); b.draw(b.rbox(NX * K + .3, .3, NZ * K + .3, .08), { p: [0, -.2, 0], c: '#d9d3e6' });
  for (const i of C.cells) b.draw(b.rbox(K - .06, .12, K - .06, .05), { p: [cx(i), -.06, cz(i)], c: (i % NX + floor(i / NX)) % 2 ? '#ffffff' : '#f0ecf9' });
  let k = 0; for (const i of C.off) { const c = ['#ffd23f', '#35c9b5', '#ff8a4c', '#56a8ff'][k++ % 4]; b.push({ p: [cx(i), 0, cz(i)] }); b.draw(b.cyl, { p: [0, .3, 0], s: [.86, .72, .86], c: '#eef1f6' }); b.draw(b.cyl, { p: [0, .32, 0], s: [.89, .34, .89], c }); b.draw(b.cyl, { p: [0, .67, 0], s: [.74, .04, .74], c }); b.draw(b.ring, { p: [0, .66, 0], s: [.92, .4, .92], c: '#c5ccd8' }); b.pop(); }
  for (const [s, c, l] of [[-1, TEAM.a.c, TEAM.a.l], [1, TEAM.b.c, TEAM.b.l]]) { // les deux grands pots et leurs coulures
    b.push({ p: [s * 5.2, -1, 4.2] }); b.draw(b.cyl, { p: [0, .8, 0], s: [1.9, 1.6, 1.9], c: '#e9edf4' }); b.draw(b.cyl, { p: [0, 1.62, 0], s: [1.72, .1, 1.72], c }); b.draw(b.ring, { p: [0, 1.6, 0], s: [2, .7, 2], c: '#c5ccd8' }); for (let i = 0; i < 4; i++) b.draw(b.rbox(.26, .5 + i % 2 * .5, .16, .08), { p: [-s * cos(i * .5 - .6) * .93, 1.35 - i % 2 * .2, sin(i * .5 - .6) * .93], c }); b.pop();
    for (const [x, z, q] of [[4.8, .6, 1.5], [5.4, -.2, .7], [4.6, 1.7, .6], [5, -3.4, 1.1], [4.7, -4.2, .5]]) { b.draw(b.disc, { p: [s * x, -.985 + q * .004, z], s: [q, 1, q * .8], c }); b.draw(b.disc, { p: [s * x - .1, -.97, z - .08], s: q * .4, c: l }); }
  }
};
const pots = b => { for (const [x, c, h] of [[-3.6, '#ffd23f', 0], [-1.3, '#35c9b5', .3], [1.1, '#ff8a4c', 0], [3.5, '#56a8ff', .3]]) { b.draw(b.cyl, { p: [x, -.2 + h / 2, -8.2], s: [1.7, 1.7 + h, 1.7], c: '#eef1f6' }); b.draw(b.cyl, { p: [x, -.2 + h / 2, -8.2], s: [1.74, .8, 1.74], c }); b.draw(b.cyl, { p: [x, .68 + h, -8.2], s: [1.5, .08, 1.5], c }); }
  for (const [x, a, c] of [[-1.7, .22, '#e8384f'], [-1, -.16, '#7c5cff'], [3.2, .2, '#2f9e5a'], [3.8, -.2, '#ffb02e']]) { b.push({ p: [x, 1.6, -8.2], r: [0, 0, a] }); b.draw(b.cyl, { p: [0, 0, 0], s: [.26, 2.4, .26], c }); b.draw(b.cone, { p: [0, 1.4, 0], s: [.26, .45, .26], c: '#f6d9ae' }); b.pop(); } };

function peinture(stage, { seed, bots = [] }) {
  const C0 = toile(seed), { NX, NZ, NC, cx, cz, cells, rocks, rule, th, G: G0, pluie } = C0, N = ATELIER[th], TX = NX * K / 2 - .3, TZ = NZ * K / 2 - .3, cellOf = (x, z) => clamp(floor(x / K + NX / 2), 0, NX - 1) + NX * clamp(floor(z / K + NZ / 2), 0, NZ - 1), side = w => (w === 'a' ? 1 : -1);
  const S = shell(stage, bots, TD, w => [cx(C0.p) * side(w), cz(C0.p) * side(w), atan2(-cx(C0.p) * side(w), -cz(C0.p) * side(w))], `<div class="jauge" style="position:absolute;left:18px;right:18px;top:calc(var(--sat, 0px) + ${bots.length ? 100 : 62}px);height:13px;border-radius:13px;background:rgba(255,255,255,.75);overflow:hidden;box-shadow:0 2px 8px rgba(40,20,60,.35)"><i style="position:absolute;left:0;top:0;bottom:0;width:0;background:${TEAM.a.c}"></i><i style="position:absolute;right:0;top:0;bottom:0;width:0;background:${TEAM.b.c}"></i></div>
    <div class="tip" style="${TIP}">Cours partout : tu peins le sol !<br>Rouleau : large. Ballon : splash. Éclair : vite !</div>`), { R, I, O, me, Q, fx, joy, hud } = S; S.rule = CAPRICES[rule];
  const v = new Array(NC).fill(0), pop = new Array(NC).fill(-9), bit = { a: 2, b: 1 }, [ja, jb] = hud.box.querySelectorAll('.jauge i');
  const RB = bots.map(({ w, level }) => { const B = peintureBot(seed, level, w); return { w, B, m: body(0, 0), n: 0, on: new Array(NC).fill(-1), C: [w === 'c' ? -1.95 : 1.95, -NZ * K / 2 - 2.9] }; });
  for (const i in C0.taches) v[i] = 3 + bit[C0.taches[i]];
  let fresh = [], slot = 0, mask = 0, his = 0, roll = 0, hisRoll = 0, vite = 0, qvite = 0, hisVite = 0, cell = -1, dry = false, z0 = 0, goal = null, qcell = -1, qroll = 0, wet = 0;
  const owner = i => [null, 'b', 'a'][v[i] % 3], count = () => { let a = 0, b = 0; for (const x of v) if (x % 3 === 2) a++; else if (x % 3) b++; return { a, b }; }; // v = 3 × heure (ms) + 0 personne, 1 b, 2 a
  /** Je peins une case, à l'heure commune ; toujours après ce que je vois déjà dessus. */
  function paint(i, w, t, wait = 0) {
    const was = owner(i); v[i] = max(round(t * 1000), floor(v[i] / 3) + 1) * 3 + bit[w]; if (w === I) fresh.push([i, S.T]); if (was === w) return false; pop[i] = S.T + wait; return true;
  }
  function near(x, z, d) { const L = []; for (const i of cells) if (hyp(cx(i) - x, cz(i) - z) < d) L.push(i); return L; }
  function splash(m, w, t) {
    for (const i of near(m.x, m.z, 2.15)) paint(i, w, t, hyp(cx(i) - m.x, cz(i) - m.z) * .07); splat(m, w);
  }
  const splat = (m, w) => { fx.burst([m.x, .8, m.z], 20, [TEAM[w].c, TEAM[w].l], { v: 6, up: 6, s: .34, life: .7 }); fx.wave([m.x, .15, m.z], 5, TEAM[w].c, .4); fx.say('SPLASH !', [m.x, 2, m.z], TEAM[w].l, .9); stage.sfx('boom', .5); stage.sfx('slip'); };
  const taken = i => mask >> i & 1 || his >> i & 1;
  function sim(dt, t) {
    for (const m of S.solo ? [me, Q] : [me]) {
      const w = m === me ? I : O, mine = m === me, d = mine ? [joy.x, joy.y] : wander().map(x => x * .58); move(m, d[0], d[1], (mine ? vite : qvite) > 0 ? 7.6 : 5, dt); block(m, rocks); if (S.shove(m, mine ? Q : me, dt, 1.1)) { stage.sfx('hit', .4); fx.burst([(me.x + Q.x) / 2, .8, (me.z + Q.z) / 2], 6, [TEAM.a.c, TEAM.b.c], { s: .2 }); }
      m.x = clamp(m.x, -TX, TX); m.z = clamp(m.z, -TZ, TZ); if (t > TD - DRY) continue;
      G0.forEach((g, i) => { if (t < g.t || t > g.t + 7 || taken(i) || hyp(m.x - g.x, m.z - g.z) > .85) return; if (mine) mask |= 1 << i; else his |= 1 << i; m.sv = 6; if (g.k === 's') splash(m, w, t); else { if (g.k === 'r') mine ? roll = 4.5 : qroll = 4.5; else mine ? vite = 4.5 : qvite = 4.5; fx.say(g.k === 'r' ? 'ROULEAU !' : 'TURBO !', [m.x, 2, m.z], TEAM[w].l, .85); stage.sfx('star'); } if (mine) { buzz([20, 30, 40]); stage.push(); } });
      const c = cellOf(m.x, m.z), big = (mine ? roll : qroll) > 0, L = big ? near(m.x, m.z, 1.28) : rule === 2 ? [c, ...near(m.x, m.z, .84)] : [c]; let n = 0; for (const i of L) if (owner(i) !== w || i === c && c !== (mine ? cell : qcell)) n += paint(i, w, t) ? 1 : 0;
      if (mine) { cell = c; if (n) { stage.sfx('tick', .22); buzz(4); } } else qcell = c; if (n) fx.burst([m.x, .1, m.z], 2, TEAM[w].c, { v: 1.6, up: 2.4, s: .17, life: .4 });
    }
    roll -= dt; qroll -= dt; vite -= dt; qvite -= dt;
  }
  function wander(m = Q, w = O) { // adversaire du mode solo : la case la plus proche qui n'est pas à lui, ou un bonus
    if (!goal || goal.w !== w || goal.at < S.T || hyp(goal.x - m.x, goal.z - m.z) < .3) { let best = 1e9; goal = { x: 0, z: 0 }; for (const i of cells) if (owner(i) !== w) { const d = hyp(cx(i) - m.x, cz(i) - m.z) + Math.random() * 1.6 - (owner(i) ? .5 : 0); if (d < best) { best = d; goal = { x: cx(i), z: cz(i) }; } } G0.forEach((g, i) => { if (S.t > g.t && S.t < g.t + 7 && !taken(i) && hyp(g.x - m.x, g.z - m.z) < 3.4) goal = { x: g.x, z: g.z }; }); goal.w = w; goal.at = S.T + .8; }
    const dx = goal.x - m.x, dz = goal.z - m.z, d = hyp(dx, dz) || 1; return [dx / d, dz / d];
  }
  /** Ce qui arrive de l'autre : le plus grand nombre gagne, case par case. */
  function learn(i, x) { if (!(x > v[i]) || i >= NC) return; const was = owner(i); v[i] = x; if (owner(i) !== was) { pop[i] = S.T; if (S.run && was === I && Math.random() < .3) stage.sfx('wall', .12); } }

  const G = {
    frame(dt, t, run) {
      S.tick(dt, t, run); t = S.t; const T = S.T; if (run) for (let k = ceil(dt / .02), j = 0; j < k; j++) sim(dt / k, t); else if (S.ran) move(me, 0, 0, 5, dt);
      spring(me, dt); S.follow(dt); fresh = fresh.filter(q => T - q[1] < .45);
      for (; wet < pluie.length && t >= pluie[wet].t; wet++) { const q = pluie[wet]; for (const i of cells) if (C0.mouille(q, i)) learn(i, round(q.t * 1000) * 3); if (t - q.t < .5) { for (const k of [-1, 1]) fx.burst([q.x * k, .3, q.z * k], 12, ['#7fd4ff', '#ffffff'], { v: q.d * 1.8, up: 3, s: .2 }); stage.sfx('whoosh', .8); } } // l'averse lave les mêmes cases des deux côtés
      if (run && !dry && t > TD - DRY) { dry = true; roll = qroll = vite = qvite = 0; stage.flash('Pinceaux en l\'air !', 1100); stage.sfx('star'); }
      const n = count(), sc = { a: n.a, b: n.b }, bt = bots.length > 0; for (const o of RB) sc[o.w] = o.B.at(t); const top = S.lead(sc);
      z0 = ease(z0, me.z * .06, dt, .4); R.env = N.env; aim(stage, 4.6, 1.02, [me.x * .08, 0, (bt ? -2.1 : -.6) + z0]);
      R.begin(); R.draw(R.bake('mf-atelier' + seed, studio(C0, N)), {}); if (!bt) R.draw(R.bake('mf-pots', pots), {});
      const wave = S.over ? (T - S.over) * 9 : -9;
      for (const i of cells) { const w = owner(i); if (!w) continue; const e = T - pop[i]; if (e < 0 && !S.over) continue; const u = min(1, e * 4), far = hyp(cx(i), cz(i)), hop = S.over && top.includes(w) ? max(0, sin(wave - far * 1.1)) * .3 * (wave > far ? 1 : 0) : 0, s = .4 + .6 * back(u); R.draw(R.rbox(K - .05, .16, K - .05, .07), { p: [cx(i), -.02 + sin(u * PI) * .25 + hop, cz(i)], s: [s, 1, s], c: (i % NX + floor(i / NX)) % 2 ? TEAM[w].c : mix(TEAM[w].c, TEAM[w].l, .28), glow: .12 + (1 - u) * .5 }); }
      for (const q of pluie) { const e = t - q.t; if (e > -1.6 && e < .5) for (const k of [-1, 1]) { // nuage, ombre et gouttes préviennent avant l'averse
        const a = smooth((e + 1.6) * 2) * (e > 0 ? 1 - e * 2 : 1); R.draw(R.disc, { p: [q.x * k, .13, q.z * k], s: q.d * 2, c: '#2a6fd0', a: .3 * a, glow: .4 }); for (const j of [-1, 0, 1]) R.draw(R.ball, { p: [q.x * k + j * .8, 3.6 - abs(j) * .15, q.z * k], s: [1.5 * a, .8 * a, 1.1 * a], c: '#dfe9f7', glow: .3 }); if (e > -.5 && Math.random() < .6) fx.burst([q.x * k + (Math.random() - .5) * q.d * 1.6, 3.2, q.z * k + (Math.random() - .5) * q.d * 1.6], 1, '#6fc4ff', { v: 0, up: -3, s: .16, life: .45 }); } }
      G0.forEach((g, i) => { // bonus : ils tombent, attendent, clignotent
        const e = t - g.t; if (e < -.6 || e > 7 || taken(i) || t > TD - DRY || e > 5.8 && sin(T * 24) > .3) return; const y = .75 + (e < 0 ? e * e * 26 : abs(sin(min(e * 5, PI))) * .5) + sin(T * 3 + i) * .08;
        R.draw(R.ring, { p: [g.x, .14, g.z], s: [1.5 + sin(T * 6) * .14, .4, 1.5 + sin(T * 6) * .14], c: '#ffd23f', glow: .9, shadow: false });
        if (g.k === 's') { R.draw(R.ball, { p: [g.x, y + .1, g.z], s: [.8, .92, .8], c: '#35c9b5', glow: .2 }); R.draw(R.ball, { p: [g.x - .16, y + .32, g.z + .26], s: [.2, .26, .1], c: '#ffffff', glow: .7, shadow: false }); R.draw(R.cone, { p: [g.x, y + .6, g.z], r: [PI, 0, 0], s: [.24, .22, .24], c: '#1f9c8b' }); }
        else if (g.k === 'r') roller(R, [g.x, y, g.z], T * 2, .9, '#ffb02e');
        else { R.push({ p: [g.x, y + .25, g.z], r: [-.85, sin(T * 3) * .5, 0], s: 1.5 }); R.draw(R.extrude('mf-eclair', [[.12, .55], [-.3, -.08], [-.02, -.06], [-.14, -.55], [.3, .12], [.03, .1]], .2, .03), { c: '#ffe14a', glow: .55 }); R.pop(); }
      });
      for (const o of RB) robot(o, dt, t, top);
      for (const w of [O, I]) { const m = S.of(w); S.perso(w, m, { best: top.includes(w) }); const big = w === I ? roll > 0 : S.solo ? qroll > 0 : hisRoll; if (big && !S.over) { roller(R, [m.x + sin(m.ry) * .95, m.y + .34, m.z + cos(m.ry) * .95], m.ry, 1.5, TEAM[w].c, m.ph * 2); } const zip = w === I ? vite > 0 : S.solo ? qvite > 0 : hisVite; if (zip && m.run > .3 && Math.random() < dt * 25) fx.burst([m.x, .5, m.z], 1, '#ffe14a', { v: .5, up: 1, s: .22, k: 'star', glow: .9 }); }
      if (S.over && !G.fin) { G.fin = true; for (const w of ['a', 'b']) if (top.includes(w)) S.confetti(w); }
      fx.draw(dt); R.end(); for (const w in sc) hud.set(w, '' + sc[w]); ja.style.width = n.a / cells.length * 100 + '%'; jb.style.width = n.b / cells.length * 100 + '%';
    },
    /** Mes derniers coups de pinceau tout de suite, plus un morceau tournant de toute la toile : ce qui s'est perdu revient en un tiers de seconde. */
    state() { const g = [slot]; for (let i = 0; i < 11 && slot + i < NC; i++) g.push(v[slot + i]); slot = slot + 11 >= NC ? 0 : slot + 11; return { ...S.pos(), g, f: [...new Set(fresh.slice(-24).map(q => q[0]))].flatMap(i => [i, v[i]]), k: mask, w: (roll > 0 ? 1 : 0) + (vite > 0 ? 2 : 0) }; },
    recv(p, age) {
      S.recv(p, age); if (p.g) for (let i = 1; i < p.g.length; i++) learn(p.g[0] + i - 1, p.g[i]); if (p.f) for (let i = 0; i < p.f.length; i += 2) learn(p.f[i], p.f[i + 1]);
      const neuf = p.k & ~his; his |= p.k; hisRoll = p.w & 1; hisVite = p.w & 2; if (neuf && S.run) G0.forEach((g, i) => { if (neuf >> i & 1 && S.t - g.t < 8) { if (g.k === 's') splat(Q, O); else fx.say(g.k === 'r' ? 'ROULEAU !' : 'TURBO !', [Q.x, 2, Q.z], TEAM[O].l, .7); } });
    },
    score: () => count()[I], done: () => false, dispose() { hud.off(); },
  };
  function roller(R, p, ry, s, c, spin = 0) { R.push({ p, r: [0, ry, 0], s }); R.draw(R.cyl, { r: [spin, 0, PI / 2], s: [.44, 1.1, .44], c }); for (const k of [-1, 1]) R.draw(R.cyl, { p: [.58 * k, 0, 0], r: [0, 0, PI / 2], s: [.2, .08, .2], c: '#dfe6ee' }); R.draw(R.rbox(.1, .5, .1, .04), { p: [.62, .2, -.1], r: [-.6, 0, 0], c: '#8b95a8' }); R.draw(R.rbox(.16, .5, .16, .07), { p: [.3, .5, -.3], r: [-.6, 0, .4], c: '#e8384f' }); R.pop(); }
  /** Robot sur sa petite toile, avec l'escargot-gomme qui efface derrière lui. */
  function robot(o, dt, t, top) {
    const { B, C, m } = o, k = 3.1 / max(NX, NZ * .9), e = k * .92, X = i => C[0] + cx(i) / K * k, Z = i => C[1] + cz(i) / K * k; R.draw(R.bake('mf-toile' + seed, b => { b.draw(b.rbox(NX * k + .3, .7, NZ * k + .3, .15), { p: [0, -.5, 0], c: N.cadre }); for (const i of cells) b.draw(b.box, { p: [cx(i) / K * k, -.14, cz(i) / K * k], s: [e, .06, e], c: '#ffffff' }); }), { p: [C[0], 0, C[1]] });
    for (; o.n < B.steps.length && B.steps[o.n][0] <= t; o.n++) { const [, i, p] = B.steps[o.n]; o.on[i] = p ? S.T : -1; }
    o.on.forEach((at, i) => { if (at < 0) return; const u = min(1, (S.T - at) * 5); R.draw(R.box, { p: [X(i), -.1 + sin(u * PI) * .14, Z(i)], s: [e * u, .1, e * u], c: (i % NX + floor(i / NX)) % 2 ? TEAM[o.w].c : mix(TEAM[o.w].c, TEAM[o.w].l, .35), glow: .12 }); });
    const walk = (L, d) => { let j = L.findIndex(q => q[0] > t); if (j < 0) j = L.length; const a = L[max(0, j - 1)] || d, b = L[min(L.length - 1, j)] || a, u = b[0] > a[0] ? clamp((t - a[0]) / (b[0] - a[0]), 0, 1) : 0; return [lerp(X(a[1]), X(b[1]), u), lerp(Z(a[1]), Z(b[1]), u), atan2(X(b[1]) - X(a[1]), Z(b[1]) - Z(a[1]))]; };
    const [x, z] = walk(B.path, [0, cells[0]]), dx = x - m.x, dz = z - m.z, d = hyp(dx, dz); if (d > .002 && d < 1) turn(m, atan2(dx, dz), dt, .08); m.run = ease(m.run, dt ? clamp(d / dt / 1.6, 0, 1) : 0, dt, .08); m.ph += min(d, .3) * 5; m.x = x; m.z = z; m.y = -.08; spring(m, dt);
    S.perso(o.w, m, { best: top.includes(o.w) });
    const [ex, ez, er] = walk(B.snail, [0, cells[cells.length - 1]]); R.push({ p: [ex, -.06, ez], r: [0, er, 0], s: .8 }); R.draw(R.bake('mf-escargot', q => { q.draw(q.ball, { p: [0, .12, .08], s: [.3, .22, .8], c: '#ffe0a8' }); q.draw(q.ball, { p: [0, .36, -.08], s: [.34, .56, .56], c: '#ff9fc0' }); q.draw(q.ball, { p: [0, .38, -.06], s: [.4, .3, .3], c: '#ff7aa8' }); for (const s of [-1, 1]) { q.draw(q.cyl, { p: [.08 * s, .32, .42], s: [.04, .3, .04], c: '#ffe0a8' }); q.draw(q.ball, { p: [.08 * s, .48, .42], s: .1, c: '#2a1626' }); } }), {}); R.pop();
  }
  G.dbg = { S, v, count, G0, C0, go: () => wander(me, I) };
  return G;
}

/* ================================================================ 4. Course en sac */
const SD = 30, LEN = 100, BEAT = .34, VMAX = 5.5, RUN0 = { a: -.8, b: .8, c: -2.4, d: 2.4 };
/** Tout le parcours, le même dans tous les couloirs : 3 à 9 haies très irrégulières, boue, tapis roulants, heure du jour, surprise. */
function course(seed) {
  const r = rng(seed + '|sprint'), rule = whole(r, 0, 3), th = rule === 1 ? 2 : whole(r, 0, 2), lune = rule === 1, g0 = between(r, lune ? 11 : 9, 16), gap = rule === 2 ? [8.5, 11] : [g0, g0 + between(r, 2, 15)], H = [], Z = []; let x = between(r, 8, 22);
  while (x < 95 && H.length < 9) { H.push(r1(x)); x += between(r, ...gap); }
  for (let k = 0, q = 0, n = rule === 3 ? whole(r, 4, 5) : whole(r, 0, 3); k < n && q < 80; q++) { const l = between(r, 4, rule === 3 ? 10 : 7), a = between(r, 5, 96 - l), t = { a: r1(a), b: r1(a + l), k: r() < (rule === 3 ? .75 : .35) ? 'boue' : 'tapis' }; if (Z.some(o => t.a < o.b + 1.5 && t.b > o.a - 1.5) || t.k === 'boue' && H.some(h => h > t.a - .5 && h < t.b + 1)) continue; Z.push(t); k++; }
  return { H, Z, rule, th, g: lune ? 8 : 14.5, vj: lune ? 4.7 : 5.3 };
}
const zone = (C, s) => C.Z.find(z => s >= z.a && s < z.b)?.k, FARCES = ['', '🌙 Course sur la Lune !', '🚧 Forêt de haies !', '🐷 Gadoue partout !'];
/** Arrivée à l'heure e : 100 + les secondes qui restaient. Sinon, la distance. */
const sprintScore = (s, e) => (e ? r2(LEN + SD - e) : min(LEN - .1, r1(s)));
function sprintBot(seed, level, w) {
  const C = course(seed), H = C.H, r = rng(`${seed}|sprint|${w}|${level}`), cr = [4.12, 4.55, 5.1][level] + (r() + r() - 1) * .35, miss = [.42, .25, .12][level], hits = H.map(() => r() < miss), slips = []; let s = 0, v = 0, stun = 0, e = 0; const line = [0];
  for (let x = 10 + r() * 20; x < 95; x += 18 + r() * 30) if (r() < [.7, .45, .2][level]) slips.push(x);
  for (let i = 1; i <= SD * 20; i++) {
    const t = i / 20, s0 = s; stun -= .05; v = ease(v, stun > 0 ? .9 : cr * ({ boue: .66, tapis: 1.35 }[zone(C, s)] || 1) * (1 + .06 * sin(t * 1.7 + cr * 9)), .05, stun > 0 ? .12 : .9); if (!e) s += v * .05;
    for (const x of [...H.filter((_, k) => hits[k]), ...slips]) if (s0 < x && s >= x) stun = .85;
    if (!e && s >= LEN) { e = r2(t - (s - LEN) / v); s = LEN; } line.push(s);
  }
  const x = t => { const f = clamp(t * 20, 0, line.length - 1.001), k = floor(f); return lerp(line[k], line[k + 1], f - k); };
  return { score: sprintScore(line[line.length - 1], e), at: t => (t <= 0 ? 0 : e && t >= e ? sprintScore(LEN, e) : sprintScore(x(t), 0)), x, hits, slips, e };
}
const CHAMP = [ // plein midi, coucher de soleil, nuit étoilée
  { teinte: '#ffffff', env: { sky: [.7, .76, .9], ground: [.46, .42, .3], sun: [.66, .58, .42], dir: [.5, 1, .35], fog: '#cfeeff', near: 34, far: 78, bg: ['#4fb4f5', '#dff5ff'], shadow: 12 } },
  { teinte: '#ffe2cc', env: { sky: [.78, .6, .7], ground: [.5, .34, .3], sun: [.72, .5, .3], dir: [-.8, .7, .1], fog: '#ffb48f', near: 34, far: 78, bg: ['#7a5cc0', '#ffb27a'], shadow: 12 } },
  { teinte: '#b9c4ff', env: { sky: [.6, .64, 1], ground: [.34, .34, .52], sun: [.54, .56, .68], dir: [-.4, 1, .3], fog: '#2b3270', near: 32, far: 74, bg: ['#0f1440', '#3f4796'], shadow: 12 } }];
const SEG = 20;
function field(b) { // vingt mètres de piste : terre, herbe, blé, clôtures, tournesols, bottes de paille
  const Z = z => -z; b.draw(b.box, { p: [0, -.3, Z(SEG / 2)], s: [90, .5, SEG], c: '#8fce5a' }); b.draw(b.box, { p: [0, -.05, Z(SEG / 2)], s: [6.9, .1, SEG], c: '#d9a066' });
  for (let j = 0; j < 10; j++) b.draw(b.box, { p: [0, .003, Z(j * 2 + .5)], s: [6.9, .01, 1], c: '#e0ab72' });
  for (const x of [-3.3, -1.6, 0, 1.6, 3.3]) b.draw(b.box, { p: [x, .012, Z(SEG / 2)], s: [.1, .02, SEG], c: '#fff6e2' });
  for (const s of [-1, 1]) {
    for (let j = 0; j < 5; j++) { b.draw(b.rbox(.16, 1, .16, .05), { p: [s * 4.1, .4, Z(j * 4 + 2)], c: '#ffffff' }); } for (const y of [.45, .75]) b.draw(b.box, { p: [s * 4.1, y, Z(SEG / 2)], s: [.07, .12, SEG], c: '#fbf3e6' });
    b.draw(b.box, { p: [s * 13.4, .25, Z(SEG / 2)], s: [9, .9, SEG], c: '#eebb45' }); for (let i = 0; i < 5; i++) for (let j = 0; j < 14; j++) b.draw(b.cone, { p: [s * (9.2 + i * .9), .85, Z((j + .5 + i % 2 * .5) * SEG / 14)], s: [.5, .7, .5], c: (i + j) % 2 ? '#ffd866' : '#f6c545' });
    for (let j = 0; j < 4; j++) { const z = j * 5 + 1.4 + (s > 0 ? 1.8 : 0), x = s * (6.4 + j % 2); b.draw(b.cyl, { p: [x, .8, Z(z)], s: [.12, 1.6, .12], c: '#4c9a3c' }); b.draw(b.ball, { p: [x, 1.75, Z(z)], r: [.5, 0, 0], s: [1.05, 1.05, .2], c: '#ffc928' }); b.draw(b.ball, { p: [x, 1.78, Z(z) + .1], r: [.5, 0, 0], s: [.5, .5, .2], c: '#7a4526' }); }
  }
  b.draw(b.cyl, { p: [-7.6, .6, Z(12)], r: [0, .5, PI / 2], s: [1.5, 1.5, 1.5], c: '#e6bd5c' }); b.draw(b.cyl, { p: [7.4, .6, Z(6)], r: [0, -.4, PI / 2], s: [1.5, 1.5, 1.5], c: '#e6bd5c' });
}
const barn = b => { b.draw(b.box, { p: [0, 1.6, 0], s: [4.6, 3.6, 4], c: '#d9483b' }); for (const s of [-1, 1]) b.draw(b.box, { p: [s * 1.25, 4.1, 0], r: [0, 0, -s * .72], s: [3.5, .3, 4.5], c: '#7a4a44' }); b.draw(b.box, { p: [0, 3.8, 0], r: [0, 0, PI / 4], s: [2.6, 2.6, 3.9], c: '#d9483b' }); b.draw(b.box, { p: [0, 1.1, 2.02], s: [1.9, 2.5, .1], c: '#fff3e2' }); b.draw(b.box, { p: [0, 1.1, 2.08], s: [1.6, 2.2, .1], c: '#8f2f28' }); for (const s of [-1, 1]) b.draw(b.box, { p: [0, 1.1, 2.15], r: [0, 0, s * .94], s: [2.6, .16, .08], c: '#fff3e2' }); };
const hedgeGeo = b => { for (const s of [-1, 1]) b.draw(b.rbox(.12, .7, .12, .04), { p: [s * .62, .33, 0], c: '#ffffff' }); b.draw(b.rbox(1.42, .24, .12, .05), { p: [0, .56, 0], c: '#ffffff' }); for (let i = 0; i < 4; i++) b.draw(b.rbox(.2, .26, .14, .04), { p: [(i - 1.5) * .36, .56, 0], c: '#f0364b' }); };
const FOULE = ['🐄', '🐷', '🐑', '🐔', '🐴', '🦆', '🐐', '🐰'];

function sprint(stage, { seed, bots = [] }) {
  const R = stage.R, I = stage.me, O = stage.other, C0 = course(seed), { H, Z, rule, th } = C0, N = CHAMP[th], fx = effects(R, bots.length ? 2 : 1.35, bots.length ? 1 : .7), ctl = new AbortController(), RB = bots.map(({ w, level }) => ({ w, B: sprintBot(seed, level, w) }));
  const pied = (k, e) => `<div class="pied" data-k="${k}" style="position:absolute;${k ? 'right' : 'left'}:26px;bottom:calc(env(safe-area-inset-bottom, 0px) + 34px);width:104px;height:104px;border-radius:50%;display:grid;place-items:center;background:rgba(30,20,50,.5);border:4px solid rgba(255,255,255,.35);transition:background .08s, transform .08s"><u style="position:absolute;inset:-4px;border-radius:50%;border:5px solid #ffe27a;opacity:0"></u><span style="text-align:center;text-decoration:none;font-size:15px;font-weight:900;line-height:1.1;text-shadow:0 2px 4px rgba(0,0,0,.5)"><span style="display:block;font-size:40px;transform:scaleX(${k ? 1 : -1})">🦶</span>${e}</span></div>`;
  const hud = banner(stage, bots, `<div class="piste" style="position:absolute;left:26px;right:26px;top:calc(var(--sat, 0px) + ${bots.length ? 112 : 76}px);height:8px;border-radius:8px;background:rgba(30,20,50,.45)">${H.map(x => `<i style="position:absolute;left:${x}%;top:-3px;width:3px;height:14px;border-radius:3px;background:#ffffffb0"></i>`).join('')}${Z.map(z => `<i style="position:absolute;left:${z.a}%;width:${z.b - z.a}%;top:0;height:8px;background:${z.k === 'boue' ? '#8a5a34' : '#4fe0ff'}"></i>`).join('')}<b style="position:absolute;right:-12px;top:-14px;font-size:22px">🏁</b>
    ${['c', 'd', O, I].filter(w => w === I || w === O || bots.some(b => b.w === w)).map(w => `<img alt="" data-w="${w}" src="${R ? stage.face(w).cv.toDataURL() : ''}" style="position:absolute;top:-10px;left:0;width:28px;height:28px;margin-left:-14px;border-radius:50%;box-shadow:0 0 0 2px ${TEAM[w].c}">`).join('')}</div>${pied(0, 'GAUCHE')}${pied(1, 'DROITE')}
    <div class="saute" style="position:absolute;left:0;right:0;bottom:calc(env(safe-area-inset-bottom, 0px) + 168px);text-align:center;font-size:32px;font-weight:900;color:#ffe27a;text-shadow:0 3px 0 rgba(0,0,0,.35),0 0 16px rgba(0,0,0,.5);opacity:0">⬆ SAUTE !</div>
    <div class="tip" style="${TIP};left:136px;right:136px;font-size:16px;bottom:calc(env(safe-area-inset-bottom, 0px) + 44px)">L'un puis l'autre, en rythme</div>`);
  const pieds = [...hud.box.querySelectorAll('.pied')], jump_ = hud.q('.saute'), mark = Object.fromEntries([...hud.box.querySelectorAll('.piste img')].map(e => [e.dataset.w, e]));
  const runner = w => ({ w, s: 0, v: 0, y: 0, vy: 0, hop: 9, n: 0, stun: 0, end: 0, hits: 0, sq: 1, sv: 0, side: 0, fell: 0 }), M = runner(I), Q = runner(O);
  let P = null, at = 0, T = 0, t0 = -9, run = false, ran = false, solo = null, over = 0, foot = -1, beat = -9, streak = 0, pend = null, touch = null, camB = 0, sec = 99, crash = {}, fin = false;

  /* ---- les pieds */
  function good() { // rythme : trop vite on s'emmêle, trop lent on s'arrête
    const x = t0 - beat, q = x < .15 ? .22 : x < .24 ? lerp(.45, 1, (x - .15) / .09) : x <= .46 ? 1 : x < .9 ? lerp(1, .6, (x - .46) / .44) : .6; beat = t0; streak = q > .97 ? streak + 1 : 0;
    M.v = lerp(M.v, VMAX * ({ boue: .62, tapis: 1.3 }[zone(C0, M.s)] || 1) * q * (.92 + .02 * min(streak, 8)), .36); M.hop = 0; M.n++; stage.sfx('land', q > .97 ? .35 : .15); buzz(q > .97 ? 9 : 4);
    if (x < .19 && M.s > 2 && Math.random() < .3) fx.say('Trop vite !', [RUN0[I], 2.3, -M.s], '#ffb0a0', .5); if (streak === 8) { fx.say('EN RYTHME !', [RUN0[I], 2.4, -M.s], '#8affb0', .62); stage.sfx('coin'); }
  }
  function fall(k) { M.stun = .8; M.v *= .3; foot = -1; streak = 0; pend = null; M.fell = T; M.sv = -7; stage.sfx('slip'); buzz([40, 30, 60]); fx.say(k ? 'BADABOUM !' : 'Même pied !', [RUN0[I], 2.3, -M.s], '#ff8a7a', .6); fx.burst([RUN0[I], .2, -M.s - .3], 9, '#e9c79a', { v: 2.4, up: 2.4, s: .3, life: .5 }); stage.push(); }
  function press(k) {
    if (!run || M.end || M.y > 0 || M.stun > 0) return; pieds[k].style.transform = 'scale(.88)'; setTimeout(() => pieds[k].style.transform = '', 90);
    if (k === foot) { pend = T; return; } foot = k; pend = null; good();   // même pied : on laisse 0,12 s, c'est peut-être le début d'un saut
  }
  function leap() { if (!run || M.end || M.y > 0 || M.stun > 0) return; pend = null; M.vy = C0.vj; M.y = .02; M.hop = 9; foot = -1; stage.sfx('jump'); buzz(14); stage.push(); }
  const on = (type, fn, el = stage.root) => el.addEventListener(type, fn, { signal: ctl.signal });
  on('pointerdown', e => { if (e.target.closest('button,.du-panel') || e.clientY < innerHeight * .2) return; const b = stage.root.getBoundingClientRect(); touch = { id: e.pointerId, y: e.clientY }; press(e.clientX - b.left > b.width / 2 ? 1 : 0); });
  on('pointermove', e => { if (touch?.id === e.pointerId && touch.y - e.clientY > 26) { touch = null; leap(); } });
  for (const x of ['pointerup', 'pointercancel']) on(x, e => { if (touch?.id === e.pointerId) touch = null; });
  on('keydown', e => { const k = { ArrowLeft: 0, ArrowRight: 1 }[e.key]; if (e.repeat) return; if (k != null) press(k); else if (e.key === 'ArrowUp' || e.key === ' ') leap(); }, window);

  function sim(dt, t) {
    M.stun = max(0, M.stun - dt); if (pend != null && T - pend > .12) fall(0);
    if (M.y > 0) { M.vy -= C0.g * dt; M.y += M.vy * dt; if (M.y <= 0) { M.y = M.vy = 0; M.sv = -6; beat = t - .12; stage.sfx('land', .7); fx.burst([RUN0[I], .1, -M.s], 6, '#e9c79a', { v: 2, up: 1.6, s: .26, life: .4 }); } }
    else M.v = ease(M.v, 0, dt, M.stun > 0 ? .35 : t - beat > .55 ? .55 : 3);
    { const z = zone(C0, M.s); if (z !== M.zone) { M.zone = z; if (z) { stage.sfx(z === 'boue' ? 'prout' : 'whoosh', .5); fx.say(z === 'boue' ? 'SPLOTCH !' : 'ZOOM !', [RUN0[I], 2.3, -M.s], z === 'boue' ? '#e0a874' : '#7ff0ff', .6); } } if (z === 'boue' && M.y <= 0) M.v = min(M.v, ease(M.v, VMAX * .62, dt, .25)); if (z === 'tapis') M.v = max(M.v, ease(M.v, VMAX * 1.2, dt, .5)); if (z && Math.random() < dt * M.v * 2) fx.burst([RUN0[I], .15, -M.s], 1, z === 'boue' ? '#7a4a2a' : '#7ff0ff', { v: 1.6, up: 2.4, s: .2, life: .4 }); }
    if (M.end) return; const s0 = M.s; M.s += M.v * dt;
    H.forEach((x, i) => {
      if (s0 < x - .28 && M.s >= x - .28 && M.y < .4) { M.hits |= 1 << i; crash[I + i] = T; fall(1); stage.sfx('hit', .9); stage.shake(); M.s = x - .1; }
      else if (s0 < x + .3 && M.s >= x + .3 && !(M.hits >> i & 1)) { M.v = min(VMAX * 1.08, M.v + .7); fx.say('HOP !', [RUN0[I], 2.3, -M.s], '#8affb0', .6); fx.burst([RUN0[I], .6, -x], 6, PAPER, { k: 'star', s: .22 }); stage.sfx('coin', .7); }
    });
    if (M.s >= LEN) { M.end = r2(min(SD, t - (M.s - LEN) / max(1, M.v))); M.s = LEN; stage.sfx('goal'); stage.flash('Arrivée !', 1100); buzz([30, 40, 90]); fx.burst([RUN0[I], 2, -LEN], 30, PAPER, { up: 8, v: 4, s: .3, k: 'box', life: 1.6, g: 7 }); stage.push(); }
  }
  function follow(dt, t) {
    if (solo) { const b = { x: solo.x(max(0, t)) }; Q.v = dt ? (b.x - Q.s) / dt : 0; Q.s = b.x; if (solo.e && t >= solo.e) Q.end = solo.e; autoJump(Q, solo); return; }
    if (!P) return; const a = clamp((performance.now() - at) / 1000, 0, .25), x = min(LEN, P.s + P.v * a); Q.s = abs(x - Q.s) > 8 ? x : ease(Q.s, x, dt, .08); Q.v = P.v; Q.y = max(0, ease(Q.y, P.y > .02 && performance.now() - at < 600 ? P.y + P.h * a : 0, dt, .03)); if (P.n !== Q.n) { Q.n = P.n; if (!P.y) Q.hop = 0; } if (P.u && !Q.stun) { Q.fell = T; Q.sv = -7; if (run) stage.sfx('slip', .3); } Q.stun = P.u ? .1 : 0; if (P.e && !Q.end) { if (run) { stage.sfx('star'); fx.burst([RUN0[O], 2, -LEN], 20, PAPER, { up: 8, v: 4, s: .3, k: 'box', life: 1.6, g: 7 }); } } Q.end = P.e;
    H.forEach((_, i) => { if (P.k >> i & 1 && !(Q.hits >> i & 1)) crash[O + i] = T; }); Q.hits = P.k;
  }
  /** Robot (ou adversaire du mode solo) : saute les haies qu'il ne rate pas, tombe aux endroits prévus. */
  function autoJump(q, B) { q.y = 0; q.hits = 0; q.stun = 0; H.forEach((x, i) => { const d = q.s - x; if (!B.hits[i]) { const l = rule === 1 ? 2.8 : 1.7; if (abs(d) < l) q.y = (rule === 1 ? 1.35 : .95) * (1 - (d / l) ** 2); } else if (d >= 0) { q.hits |= 1 << i; crash[q.w + i] ??= T; if (d < .9) q.stun = .1; } }); for (const x of B.slips) if (q.s >= x && q.s < x + .9) q.stun = .1; if (q.hop > .32 && q.v > .8 && !q.stun && !q.y) q.hop = 0; }

  function draw(q, best, t) {
    const x = RUN0[q.w], u = min(1, q.hop / .3), hop = q.y > 0 ? q.y : sin(u * PI) * .3 * min(1, q.v / 2.5), lie = q.stun > 0 || T - q.fell < .25, joie = q.end || over && best, up = joie ? abs(sin(T * 7 + role(q.w))) * .4 : 0, z = -q.s - (q.end ? 1.6 + min(1, T - (q.enT ||= T)) * 1.2 : 0), inn = (1 - smooth(T * 1.7 - role(q.w) * .15)) * 7;
    const y = hop + up + inn, tx = lie ? .95 : (over && !joie ? .25 : .1 + hop * .2), sq = q.sq * (q.y > 0 || lie ? 1 : 1 + .1 * sin(u * PI)), rz = lie ? .25 * sin(T * 20) : q.v > .5 ? (q.n % 2 ? 1 : -1) * .09 * sin(u * PI) : sin(T * 2.4 + role(q.w)) * .03, ry = q.end || over ? 0 : PI;
    drawPerso(R, { p: [x, y + .1, z], ry, w: q.w, face: q === Q && solo ? R.emoji('🤖') : stage.face(q.w), run: 0, ph: 0, t: T + role(q.w), sq, tilt: [tx, rz], pose: joie ? 'up' : lie || q.y > .3 ? 'fall' : null, mood: joie ? 'joie' : lie ? 'peur' : over ? 'triste' : undefined });
    R.push({ p: [x, y, z], r: [tx, ry, rz], s: [1 / sqrt(sq), sq, 1 / sqrt(sq)] }); R.draw(R.bake('mf-sac' + q.w, b => { b.draw(b.geo('mf-sacg', () => sac()), { c: '#d8ab6c' }); b.draw(b.ring, { p: [0, .84, 0], s: [1.08, .8, 1], c: '#b98346' }); for (const k of [-1, 1]) { b.draw(b.rbox(.4, .36, .06, .03), { p: [0, .46, k * .47], r: [0, 0, .12], c: TEAM[q.w].c }); b.draw(b.ball, { p: [.3 * k, .06, .1], s: [.4, .22, .6], c: '#c4934f' }); b.draw(b.ring, { p: [.52 * k, .84, 0], r: [0, 0, PI / 2], s: [.3, .4, .3], c: '#b98346' }); } }), {}); R.pop();
    if (lie) for (let i = 0; i < 3; i++) { const a = T * 6 + i * TAU / 3; R.draw(R.star, { p: [x + cos(a) * .5, y + 1.9, z - .8 + sin(a) * .4], s: .26, c: '#ffe14a', glow: .7, shadow: false }); }
    if (q === Q && !solo && P && !stage.here()) R.sprite(R.emoji('💤'), { p: [x + .4, y + 2.4, z], s: .7, bias: 5 });
    if (q === M && T > .8 && t < 2.2) R.sprite(R.text('Toi', { color: '#fff', stroke: TEAM[I].d }), { p: [x, y + 2.45 + sin(T * 6) * .08, z], s: .55, bias: 50 });
  }
  const val = (q, B, t) => (B ? B.at(t) : sprintScore(q.s, q.end)), show = n => (n > LEN ? virg(LEN + SD - n) + ' s' : floor(n) + ' m');

  const G = {
    frame(dt, t, running) {
      T += dt; run = running; if (run) { if (!ran) { ran = true; if (!P) solo = sprintBot(seed + '|solo', 1, O); if (beat < 0) beat = 0; } t0 = min(t, SD); if (t > .5 && !G.told) { G.told = true; if (rule && t < 3) stage.flash(FARCES[rule], 1500); } } else if (!ran) t0 = min(0, t); else if (!over && t > 0) { over = T; t0 = min(SD, t); }
      if (run && !G.back && t > 2 && P?.m?.s > 1 && M.s < .1) { M.s = P.m.s; M.end = P.m.e; M.hits = P.m.k; } G.back ||= run; // écran rouvert en pleine course : l'autre se souvient d'où j'en étais
      if (run) for (let k = ceil(dt / .02), j = 0; j < k; j++) sim(dt / k, t0); else if (ran) { M.v = ease(M.v, 0, dt, .2); M.stun = max(0, M.stun - dt); if (M.y > 0) { M.vy -= C0.g * dt; M.y = max(0, M.y + M.vy * dt); } }
      follow(dt, t0); for (const o of RB) { const q = o.q ||= runner(o.w), x = o.B.x(max(0, t0)); q.v = dt ? clamp((x - q.s) / dt, 0, 6) : 0; q.s = x; q.end = o.B.e && t0 >= o.B.e ? o.B.e : 0; autoJump(q, o.B); }
      const all = [...RB.map(o => o.q), Q, M]; for (const q of all) { q.hop += dt; spring(q, dt); }
      const sc = { [I]: val(M, null, t0), [O]: val(Q, solo, t0) }; for (const o of RB) sc[o.w] = o.B.at(t0); const best = max(...Object.values(sc)), sN = ceil(SD - t0); if (run && sN !== sec) { if (sN <= 5 && sN > 0) stage.sfx('tick'); sec = sN; }

      // caméra derrière moi, qui recule si l'autre est distancé
      const many = RB.length > 0, cv = stage.canvas, half = many ? 3.15 : 2.15, D0 = max(half / (.4663 * (cv.clientWidth || 390) / (cv.clientHeight || 844)), 8), gap = clamp(M.s - Q.s, 0, 7); camB = ease(camB, gap, dt, .5); const D = D0 + camB * .8, z = -M.s, mx = many ? 0 : RUN0[I] * .15;
      R.env = N.env; N.env.at = [0, 0, z - 4]; R.cam = { pos: [mx, 1.2 + D * .5, z + D * .8 + camB * .3], look: [mx, .8, z - 2.6], fov: 50, near: .5, far: 160 };
      R.begin(); const g = R.bake('mf-champ', field); for (let k = max(-1, floor((M.s - D) / SEG)); k <= 6 && k * SEG < M.s + 62; k++) R.draw(g, { p: [0, 0, -k * SEG], c: N.teinte });
      for (const [i, x, s] of [[0, -14, 32], [1, 13.5, 66], [2, -13, 104]]) if (s > M.s - 14 && s < M.s + 80) R.draw(R.bake('mf-grange', barn), { p: [x, .4, -s], r: [0, i === 1 ? -.35 : .35, 0], s: 1.25 });
      for (let k = max(0, floor((M.s - 8) / 5)); k * 5 < min(LEN + 8, M.s + 42); k++) for (const s of [-1, 1]) { const i = k * 2 + (s > 0 ? 1 : 0), w = Q.end || M.end ? .5 : .22; R.sprite(R.emoji(FOULE[i * 3 % 8]), { p: [s * (4.9 + i % 3 * .3), .75 + abs(sin(T * (4 + i % 3) + i)) * w, -k * 5 - (s > 0 ? 2.2 : 0)], s: 1.15, rot: sin(T * 4 + i) * .12 }); }
      for (let k = max(0, floor(M.s / 10)); k < 10 && k * 10 < M.s + 45; k++) { const zz = -(k * 10 + 9); for (const s of [-1, 1]) R.draw(R.cyl, { p: [s * 4.1, 1.7, zz], s: [.12, 3.4, .12], c: '#ffffff' }); for (let i = 0; i < 9; i++) { const u = i / 8, x = (u - .5) * 8.1; R.draw(R.cone, { p: [x, 3.25 - sin(u * PI) * .55, zz], r: [PI + sin(T * 3 + i) * .2, 0, 0], s: [.42, .5, .06], c: PAPER[(i + k) % 4], shadow: false }); } }
      for (let i = 0; i < 3; i++) { const x = [-9, 10, -3][i], y = 11 + i * 2 + sin(T * .5 + i) * .5, zz = -M.s * .85 - 38 - i * 8; R.draw(R.ball, { p: [x, y, zz], s: [4.2, 4.8, 4.2], c: ['#ff7a5c', '#7c5cff', '#ffc928'][i], shadow: false }); R.draw(R.ball, { p: [x, y, zz], s: [2, 4.86, 4.5], c: '#ffffff', shadow: false }); R.draw(R.rbox(.9, .7, .9, .1), { p: [x, y - 3.5, zz], c: '#a8743c', shadow: false }); }
      for (const q of Z) { if (q.b < M.s - 9 || q.a > M.s + 45) continue; const l = q.b - q.a, m = -(q.a + q.b) / 2; // boue et tapis roulants, sur toute la largeur
        if (q.k === 'boue') { R.draw(R.rbox(6.8, .06, 1, .03), { p: [0, .02, m], s: [1, 1, l], c: '#6b4226' }); for (let i = 0; i < 8; i++) R.draw(R.disc, { p: [(i * 2.7 % 6) - 3, .06, -q.a - (i + .5) * l / 8], s: [1.1 + i % 3 * .3, 1, .7], c: i % 2 ? '#8a5a34' : '#543019', shadow: false }); }
        else { R.draw(R.rbox(6.8, .06, 1, .03), { p: [0, .02, m], s: [1, 1, l], c: '#2f6fd8' }); for (const x of [-2.4, -.8, .8, 2.4]) for (let i = 0; i < 4; i++) { const u = (T * .9 + i / 4) % 1; for (const k of [-1, 1]) R.draw(R.box, { p: [x + .22 * k, .07, -q.a - u * l], r: [0, k * .75, 0], s: [.62, .04, .16], c: '#9ff4ff', glow: .9, shadow: false }); } }
      }
      if (th) { // astre et étoiles, loin devant
        const zz = z - 46; R.draw(R.ball, { p: [th === 1 ? 4.5 : -4.2, th === 1 ? 3.6 : 4.6, zz], s: th === 1 ? 9 : 5.5, c: th === 1 ? '#fff0a8' : '#fffbe0', glow: 1, shadow: false }); if (th === 2) for (let i = 0; i < 18; i++) R.draw(R.ball, { p: [(i * 7.3 % 30) - 15, 5 + (i * 5.1 % 15), zz + 2], s: .12 + .1 * abs(sin(T * 1.7 + i)), c: '#ffffff', glow: 1, shadow: false }); }
      H.forEach((x, i) => { if (x < M.s - 9 || x > M.s + 45) return; for (const q of all) { const c = crash[q.w + i], hit = q.hits >> i & 1, u = hit ? min(1, (T - (c ?? -9)) * 4) : 0; R.draw(R.bake('mf-haie', hedgeGeo), { p: [RUN0[q.w], u * .05, -x - u * .3], r: [-u * 1.5, 0, 0] }); } });
      if (M.s > 45) { // l'arche d'arrivée
        for (let i = 0; i < 14; i++) for (let j = 0; j < 2; j++) R.draw(R.box, { p: [(i - 6.5) * .5, .02, -LEN - .25 - j * .5], s: [.5, .03, .5], c: (i + j) % 2 ? '#2b2140' : '#ffffff', shadow: false });
        R.draw(R.bake('mf-arche', b => { for (const s of [-1, 1]) { b.draw(b.cyl, { p: [s * 3.75, 1.9, 0], s: [.6, 3.8, .6], c: '#ff5c8a' }); for (let i = 0; i < 4; i++) b.draw(b.cyl, { p: [s * 3.75, .5 + i, 0], s: [.63, .4, .63], c: '#ffffff' }); b.draw(b.ball, { p: [s * 3.75, 4, 0], s: .9, c: '#ffd23f' }); } b.draw(b.rbox(8, 1.1, .5, .24), { p: [0, 4.1, 0], c: '#7c5cff' }); }), { p: [0, 0, -LEN - .6] }); R.sprite(R.text('ARRIVÉE', { color: '#ffe27a' }), { p: [0, 4.1, -LEN - .3], s: .95, flat: [0, 0, 0] });
      }
      all.sort((a, b) => b.s - a.s).forEach(q => draw(q, sc[q.w] === best, t0)); if (run && streak >= 8 && Math.random() < dt * 20) fx.burst([RUN0[I], .3, -M.s + .3], 1, ['#8affb0', '#ffe27a'], { v: .8, up: 2, s: .18, k: 'star', glow: .8 });
      if (over && !fin) { fin = true; stage.sfx('goal'); if (sc[I] === best && !M.end) fx.burst([RUN0[I], 2, -M.s], 24, PAPER, { up: 8, v: 4, s: .3, k: 'box', life: 1.6, g: 7 }); }
      fx.draw(dt); R.end();

      // pastilles, piste miniature, prochain pied et cercle de rythme
      for (const w in sc) { hud.set(w, show(sc[w])); if (mark[w]) mark[w].style.left = min(100, w === I ? M.s : w === O ? Q.s : all.find(q => q.w === w).s) + '%'; } hud.time('' + clamp(sN, 0, SD), run && sN <= 5);
      if (t0 > 3.5) hud.q('.tip').style.opacity = 0; const nx = H.find((x, i) => x > M.s + .1), d = nx ? nx - M.s : 99, free = run && !M.end && M.y <= 0 && M.stun <= 0, go = free && d < max(1.4, M.v * .62) && d > .5; jump_.style.opacity = go ? 1 : free && d < 7 ? .45 : 0; jump_.style.transform = `scale(${go ? 1.25 + sin(T * 25) * .08 : .8})`;
      const x = (t0 - beat) / BEAT; pieds.forEach((e, k) => { const me = free && (foot < 0 ? true : foot !== k), ok = x > .7 && x < 1.36; e.style.opacity = over || M.end ? 0 : 1; e.style.background = me ? (ok ? 'rgba(46,190,100,.9)' : 'rgba(255,150,60,.75)') : 'rgba(30,20,50,.45)'; const u = e.firstChild; u.style.opacity = me && foot >= 0 ? 1 : 0; u.style.transform = `scale(${clamp(1.7 - .7 * x, 1, 1.7)})`; });
    },
    state: () => ({ s: r2(M.s), v: r2(M.v), y: r2(M.y), h: r2(M.vy), n: M.n, u: M.stun > 0 ? 1 : 0, e: M.end, k: M.hits, m: { s: r2(Q.s), e: Q.end, k: Q.hits } }),
    recv(p, age) { P = p; at = performance.now() - age * 1000; },
    score: () => sprintScore(M.s, M.end), done: () => M.end > 0 && t0 > M.end + 1.2, dispose() { ctl.abort(); hud.off(); },
  };
  G.dbg = { M, Q, H, press, leap, get streak() { return streak; }, get foot() { return foot; }, get beat() { return beat; }, get t() { return t0; } };
  return G;
}
/** Un sac de jute évasé, un peu froissé. */
function sac() {
  const pos = [], nor = [], idx = [], N = 20, L = [[0, .36], [.12, .5], [.45, .52], [.86, .47]];
  L.forEach(([y, r], j) => { for (let i = 0; i <= N; i++) { const a = i / N * TAU, q = r * (1 + .05 * sin(a * 5 + j * 1.7)); pos.push(sin(a) * q, y, cos(a) * q * .92); nor.push(sin(a), j ? 0 : -.6, cos(a)); if (i && j) { const p = j * (N + 1) + i, b = p - N - 1; idx.push(b - 1, b, p, b - 1, p, p - 1); } } });
  return { pos, nor, idx };
}

/** Les tirages, pour les essais. */
export const PLANS = { patate: fuses, couronne: cour, peinture: toile, sprint: course };

export const MINIS = [
  { id: 'patate', name: 'Patate chaude', e: '🥔', rule: 'Touche l\'autre pour lui refiler la patate !', d: PD, create: patate, bot: patateBot, label: n => virg(n) + ' s sans patate' },
  { id: 'couronne', name: 'Touche pas à ma couronne', e: '👑', rule: 'Garde la couronne. Touche l\'autre pour la voler !', d: CD, create: couronne, bot: couronneBot, label: n => virg(n) + ' s de règne' },
  { id: 'peinture', name: 'Peinture partout', e: '🎨', rule: 'Cours pour peindre le sol à ta couleur !', d: TD, create: peinture, bot: peintureBot, label: n => `${n} case${n > 1 ? 's' : ''}` },
  { id: 'sprint', name: 'Course en sac', e: '🏃', rule: 'Gauche, droite, en rythme. Glisse en haut : saute !', d: SD, create: sprint, bot: sprintBot, label: n => (n > LEN ? `arrivée en ${virg(LEN + SD - n, 2)} s` : virg(n) + ' m') },
];
