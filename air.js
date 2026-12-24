// air.js — « Air hockey » : une table, deux palettes, un palet, en même temps sur les deux téléphones (duel.js).
//
// Données (collection `games`). Règle : un enregistrement n'a jamais deux auteurs.
//   partie { id, kind: 'air', by, to, st: 'invite' | 'play' | 'no', rounds: buts pour gagner (5 | 7 | 10) }  → `by` la crée, `to` la rejoint ou refuse (jeux.js)
//   buts   { id: `${partie}|${w}`, kind: 'air-buts', g, w, n: buts encaissés par w }  → écrit seulement par `w`, à chaque but ; ne fait que monter.
// Le score, la fin et qui gagne se déduisent des deux compteurs (celui de l'autre = mes buts).
//
// En direct : le palet est simulé par la personne dans le camp de qui il se trouve (elle le frappe donc sans retard).
// Il porte un numéro d'époque `n`, et la personne propriétaire se déduit de sa parité : il ne peut jamais y en avoir deux.
// Quand le centre du palet passe la ligne médiane, sa propriétaire — et elle seule — passe à n + 1, donc cède la main.
// L'autre téléphone extrapole : tout de suite près de la ligne, avec un peu de retard au fond du camp adverse
// (sinon le palet traverserait la palette de l'autre avant de rebondir).
// Repère local : x vers la droite, y vers MOI (mon camp : y > 0) ; la vue de l'autre est donc le même monde tourné de 180° (signes inversés à la réception).
import { clamp, ease } from './duel.js';
import { TEAM, mix } from './gl3d.js';

export const AIR = { id: 'air', name: 'Air hockey', d: 'Palet, palette, but !', c1: '#06b6d4', c2: '#3b82f6' };

/* ================================================================ la table */
const HX = 1, HZ = 2, CR = .34;            // demi-largeur, demi-longueur, rayon des coins
const PR = .13, MR = .2, S = PR + MR;      // rayons : palet, palette
const GW = .37, GD = .3;                   // but : demi-largeur, profondeur
const H = 1 / 240, VMAX = 6.6, MMAX = 9.5; // pas de calcul, vitesses maximales (palet, palette)
const E = .75, EW = .9, DRAG = .2;         // rebond sur la palette, sur la bande ; frottement
const AHEAD = .2, FINGER = 44;             // extrapolation (au plus ~280 ms), décalage palette / doigt en px
const ROUNDS = [5, 7, 10], SERVE = 1.2, STALL = 10;
const r3 = x => Math.round(x * 1000) / 1000;

const cap = p => { const v = Math.hypot(p.vx, p.vy); if (v > VMAX) { p.vx *= VMAX / v; p.vy *= VMAX / v; } };
const bounce = (p, nx, ny) => { const v = p.vx * nx + p.vy * ny; if (v <= 0) return 0; p.vx -= (1 + EW) * v * nx; p.vy -= (1 + EW) * v * ny; return v; };

/** Bandes, coins arrondis et poteaux ; rend la force du choc. */
function walls(p) {
  const sx = p.x < 0 ? -1 : 1, sy = p.y < 0 ? -1 : 1, ax = Math.abs(p.x), ay = Math.abs(p.y);
  let f = 0;
  if (ax < GW && ay > HZ - PR) { // dans l'ouverture du but
    if (ay >= HZ) { if (ax > GW - PR) { p.x = sx * (GW - PR); f = bounce(p, sx, 0); } return f; }
    const dx = GW - ax, dy = HZ - ay, d = Math.hypot(dx, dy);
    if (d < PR && d > 0) { const nx = sx * dx / d, ny = sy * dy / d; p.x = sx * GW - nx * PR; p.y = sy * HZ - ny * PR; f = bounce(p, nx, ny); }
    return f;
  }
  const cx = ax - (HX - CR), cy = ay - (HZ - CR);
  if (cx > 0 && cy > 0) {
    const d = Math.hypot(cx, cy), r = CR - PR;
    if (d > r) { const nx = sx * cx / d, ny = sy * cy / d; p.x = sx * (HX - CR) + nx * r; p.y = sy * (HZ - CR) + ny * r; f = bounce(p, nx, ny); }
    return f;
  }
  if (ax > HX - PR) { p.x = sx * (HX - PR); f = bounce(p, sx, 0); }
  if (ay > HZ - PR) { p.y = sy * (HZ - PR); f = Math.max(f, bounce(p, 0, sy)); }
  return f;
}
/** Choc balayé palet / palette. ox, oy : palet avant le pas ; a, b : palette avant et après [x, y, vx, vy]. Rend la vitesse du choc (0 = aucun). */
function strike(p, ox, oy, a, b) {
  const x0 = ox - a[0], y0 = oy - a[1], x1 = p.x - b[0], y1 = p.y - b[1], c = x0 * x0 + y0 * y0 - S * S;
  let nx, ny;
  if (c >= 0) {
    const dx = x1 - x0, dy = y1 - y0, A = dx * dx + dy * dy, B = x0 * dx + y0 * dy, D = B * B - A * c;
    if (B >= 0 || D < 0) return 0;
    const t = (-B - Math.sqrt(D)) / A;
    if (t > 1) return 0;
    nx = (x0 + dx * t) / S; ny = (y0 + dy * t) / S;
  } else {
    const d = Math.hypot(x1, y1);
    if (d >= S) return 0;
    nx = d > 1e-4 ? x1 / d : 0; ny = d > 1e-4 ? y1 / d : -1;
  }
  p.x = b[0] + nx * S; p.y = b[1] + ny * S;
  const v = (p.vx - b[2]) * nx + (p.vy - b[3]) * ny;
  if (v < 0) { p.vx -= (1 + E) * v * nx; p.vy -= (1 + E) * v * ny; cap(p); }
  return Math.max(1e-6, -v);
}
/** Garde une palette dans son camp (toujours y > 0 : le mien). */
function keepIn(m) {
  m.x = clamp(m.x, -HX + MR, HX - MR); m.y = clamp(m.y, MR, HZ - MR);
  const cx = Math.abs(m.x) - (HX - CR), cy = m.y - (HZ - CR), r = CR - MR, d = Math.hypot(cx, cy);
  if (cx > 0 && cy > 0 && d > r) { m.x = Math.sign(m.x) * (HX - CR + cx / d * r); m.y = HZ - CR + cy / d * r; }
}
const inGoal = p => Math.abs(p.y) > HZ + PR * .4;

/* ================================================================ la partie en direct */
/** o = { rounds, conceded: { a, b }, starts (qui a le premier palet), concede(n), lost() (compteur enregistré de l'autre), over(winner) } */
export function createGame(stage, api, o) {
  const { haptic, reducedMotion, esc, nameOf } = api, R = stage.R, I = stage.me, O = stage.other;
  const T1 = TEAM[I], T2 = TEAM[O], calm = reducedMotion();
  const first = o.starts === I ? 0 : 1, own = () => n % 2 === first;
  let C = 0, wall = performance.now();       // mon horloge de jeu (s) ; heure réelle de la dernière image
  let n = 0, w = 0, met = false, fini = false, was = false, hold = 0, played = false;
  let conceded = o.conceded[I], scored = o.conceded[O];
  // Le palet : simulé jusqu'à l'heure `t` si je le possède, sinon dernier état reçu (`still` : figé chez l'autre)
  let pk = { x: 0, y: own() ? .9 : -.9, vx: 0, vy: 0, t: 0, still: true };
  let prev = null, ex = 0, ey = 0, lag = .08, serve = 0, stay = 0, ghost = 0;
  const shown = { x: pk.x, y: pk.y };
  const g = { x: 0, y: 1.35, vx: 0, vy: 0 }, m = { x: 0, y: 1.35 }, goal = { x: 0, y: 1.35 }; // palette filtrée, affichée ; but du doigt
  let past = [[0, 1.35, 0, 0, 0]];            // ma palette ces dernières 500 ms : [x, y, vx, vy, t]
  const foe = { x: 0, y: -1.35, tx: 0, ty: -1.35, vx: 0, vy: 0, at: 0, ox: 0, oy: -1.35 };
  let bang = [0, 0, 0, 0], heardBang = 0, wantPush = false, lastPush = 0, lastHit = null, lookedAt = 0;

  /* ---------------------------------------------------------------- calcul */
  function mineAt(t) {
    let i = past.length - 1;
    while (i > 0 && past[i][4] > t) i--;
    const a = past[i], b = past[i + 1];
    if (!b || t <= a[4]) return a;
    const k = Math.min(1, (t - a[4]) / (b[4] - a[4] || 1));
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, b[2], b[3]];
  }
  /** Un pas de `h` s. `live` : c'est mon palet (chocs sonores, palette de l'autre près de la ligne). */
  function step(p, h, live) {
    const ox = p.x, oy = p.y, k = Math.exp(-DRAG * h);
    p.vx *= k; p.vy *= k; p.x += p.vx * h; p.y += p.vy * h;
    let a = null, b = null, f = 0;
    if (p.y > -PR - .05 && p.t >= ghost) { a = mineAt(p.t); b = mineAt(p.t + h); f = strike(p, ox, oy, a, b); }
    if (live && f > .25) impact('hit', p.x, p.y, f, I);
    if (live && p.y < PR + .05) {
      const q = [foe.x, foe.y, foe.vx, foe.vy], v = strike(p, ox, oy, q, q);
      if (v > .25) impact('hit', p.x, p.y, v, O);
    }
    const v = walls(p);
    if (live && v > .25) impact('wall', p.x, p.y, v);
    // Coincé entre la palette et la bande : il perd son élan au lieu de vibrer (la palette affichée recule, voir plus bas)
    if (f && Math.hypot(p.x - b[0], p.y - b[1]) < S - .004) { p.vx *= .25; p.vy *= .25; }
    const mx = p.x - ox, my = p.y - oy, l = Math.hypot(mx, my), most = MMAX * 1.05 * h; // pressé dans un angle, il ne « saute » pas
    if (l > most) { p.x = ox + mx * most / l; p.y = oy + my * most / l; }
    p.t += h;
  }
  /** Avance MON palet jusqu'à l'heure C ; s'arrête à la ligne médiane ou dans le but. */
  function run() {
    while (pk.t < C - 1e-6) {
      step(pk, Math.min(H, C - pk.t), true);
      if (pk.y < 0) { // je cède la main, dans l'image même
        n++; stay = 0; pk.still = false; wantPush = true;
        return;
      }
      if (inGoal(pk)) return concede();
    }
  }
  const soft = h => (h <= 0 ? 0 : h < AHEAD ? h : AHEAD + .08 * (1 - Math.exp(-(h - AHEAD) / .08)));
  /** Retard d'affichage voulu selon la profondeur chez l'autre ; borné pour que le palet n'accélère jamais trop à l'écran. */
  const delay = p => clamp((-p.y - .1) / 1.7, 0, 1) * Math.min(lag * .92, .45 / (Math.hypot(p.vx, p.vy) + .01));
  /** Où afficher un palet que je ne possède pas : j'avance l'état reçu jusqu'à « maintenant moins le retard voulu ». */
  function look(s) {
    const q = { ...s };
    if (s.still) return q;
    const age = C - s.t;
    let u = 0, d0 = soft(age - delay(q));
    for (let i = 0; i < 90 && d0 > 0; i++) {
      const x = q.x, y = q.y;
      step(q, H, false);
      const d1 = soft(age - delay(q)) - (u += H);
      if (d1 <= 0) { const k = d0 / (d0 - d1 || 1); q.x = x + (q.x - x) * k; q.y = y + (q.y - y) * k; break; }
      if (inGoal(q)) break;
      d0 = d1;
    }
    return q;
  }
  /** Je reçois la main : je reprends le palet là où je le voyais sur sa trajectoire, sans rattraper tout le retard du réseau (sinon il me sauterait dessus). */
  function take() {
    pk.t = Math.max(pk.t, C - AHEAD - .05);
    const q = { ...pk }; let best = Math.hypot(pk.x - shown.x, pk.y - shown.y), hit = 0, bestHit = 0;
    while (q.t < C - 1e-6) {
      const vx = q.vx, vy = q.vy;
      step(q, Math.min(H, C - q.t), false);
      if (q.y < 0 || inGoal(q)) break;
      if (vy > 0 && q.vy < 0 && q.y < HZ - PR - .05) hit = Math.hypot(q.vx - vx, q.vy - vy) / (1 + E);
      const d = Math.hypot(q.x - shown.x, q.y - shown.y);
      if (d < best) { best = d; bestHit = hit; Object.assign(pk, q); }
    }
    if (bestHit > .25) impact('hit', pk.x, pk.y, bestHit, I); // ma palette l'attendait déjà
  }
  function concede() {
    conceded = Math.min(o.rounds, conceded + 1); w = 1; serve = SERVE; stay = 0; pk.vx = pk.vy = 0; wantPush = true;
    o.concede(conceded);
    goalFx(false);
  }
  function serveNow() { // à côté de ma palette si elle occupe déjà la place
    const x = Math.hypot(g.x, g.y - .9) < S + .03 ? g.x + (g.x > 0 ? -1 : 1) * (S + .06) : 0;
    w = 0; Object.assign(pk, { x, y: .9, vx: 0, vy: 0, t: C, still: true }); ghost = 0; stay = 0; wantPush = true; pop = 0; lastHit = null; }

  /* ---------------------------------------------------------------- effets */
  let sparks = [], rings = [], trail = [], kick = 0, kx = 0, ky = 0, pop = 9, sq = 0, sqF = 0, fall = null, glow = { [I]: 0, [O]: 0 }, T = 0, endAt = 0;
  const heardAt = {};
  function burst(x, z, y, k, color, v = 1) {
    if (calm) k = Math.min(k, 4);
    for (let i = 0; i < k && sparks.length < 90; i++) {
      const a = Math.random() * 6.283, r = (.5 + Math.random() * 1.8) * v, l = .25 + Math.random() * .35;
      sparks.push({ x, y, z, vx: Math.cos(a) * r, vz: Math.sin(a) * r, vy: (.6 + Math.random() * 1.6) * v, l, L: l, c: i % 3 ? color : '#ffffff', s: .025 + Math.random() * .03 });
    }
  }
  function boom(kind, x, y, f, who) { // choc vu et entendu
    const k = clamp(f / 8, .06, 1);
    if (T - (heardAt[kind] ?? -1) < .06) return;
    heardAt[kind] = T;
    stage.sfx(kind, k);
    if (who) lastHit = who;
    if (f > 1) {
      const d = kind === 'hit' ? 0 : PR, bx = x + (Math.abs(x) > HX - PR - .02 ? Math.sign(x) * d : 0), by = y + (Math.abs(y) > HZ - PR - .02 ? Math.sign(y) * d : 0);
      burst(bx, by, .07, Math.round(3 + k * 12), who ? TEAM[who].l : '#9be7ff', .6 + k);
      rings.push({ x: bx, z: by, t: 0, k: .3 + k * .7, c: who ? TEAM[who].c : '#38bdf8' });
    }
    if (who === I) { sqF = k; sq = .18; if (T - (heardAt.vib ?? -1) > .09) { heardAt.vib = T; haptic(Math.round(4 + k * 16)); } }
    if (!calm && f > 3) { kick = k; kx = pk.vx; ky = pk.vy; }
  }
  /** Un choc de mon côté : je l'affiche, et l'autre l'apprend avec le prochain paquet. */
  function impact(kind, x, y, f, who) {
    boom(kind, x, y, f, who);
    if (f < .6) return;
    bang = [bang[0] + 1, kind === 'hit' ? (who === I ? 1 : 2) : 0, r3(x), r3(y), Math.round(f * 10) / 10];
    if (kind === 'hit') wantPush = true;
  }
  function goalFx(mine) {
    const side = mine ? -1 : 1, W = mine ? I : O;
    fall = { x: clamp(shown.x, -GW + PR, GW - PR), z: side * HZ, d: side, t: 0 };
    trail = []; glow[mine ? O : I] = 1.4;
    burst(fall.x, side * (HZ - .05), .1, 46, TEAM[W].c, 1.7);
    for (const k of [.8, 1.5]) rings.push({ x: 0, z: side * HZ, t: 0, k: k * 1.6, c: TEAM[W].c });
    stage.shake(); stage.sfx(mine ? 'goal' : 'boom', .9); haptic(mine ? [20, 40, 20, 40, 60] : [60, 40, 30]);
    flashEl.style.setProperty('--c', TEAM[W].c); flashEl.classList.remove('on'); void flashEl.offsetWidth; flashEl.classList.add('on');
    const left = o.rounds - Math.max(conceded, scored);
    stage.flash(mine ? 'BUT ! 🥅' : `But de ${nameOf(O)} !`, 1100);
    if (left === 1) ball = 1;
    hud();
  }

  /* ---------------------------------------------------------------- affichage : bandeau, aide */
  let ball = Math.max(conceded, scored) === o.rounds - 1 ? 1 : 0, hudS = '';
  const flashEl = document.createElement('div'); flashEl.className = 'ah-flash';
  const hint = document.createElement('div'); hint.className = 'ah-hint'; hint.innerHTML = '<i>👆</i><b>Glisse le doigt pour bouger ta palette</b>';
  stage.layer.append(flashEl, hint);
  stage.hud.innerHTML = `<span class="du-pill p-${I} ah-p"><small>Toi</small><b data-s="${I}">0</b></span><span class="ah-to">à ${o.rounds}</span><span class="du-pill p-${O} ah-p"><b data-s="${O}">0</b><small>${esc(nameOf(O))}</small></span>`;
  function hud() {
    const s = `${scored}|${conceded}`;
    if (s === hudS) return;
    for (const [who, v] of [[I, scored], [O, conceded]]) {
      const el = stage.hud.querySelector(`[data-s="${who}"]`);
      if (el.textContent !== String(v)) { el.textContent = v; if (hudS) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); } }
    }
    hudS = s;
  }
  hud();

  /* ---------------------------------------------------------------- doigt */
  let finger = null;
  const aim = e => {
    const b = stage.canvas.getBoundingClientRect(), q = R.pick(e.clientX - b.left, e.clientY - b.top - (e.pointerType === 'mouse' ? 0 : FINGER), .05);
    if (q) { goal.x = q[0]; goal.y = q[2]; keepIn(goal); }
  };
  stage.on('pointerdown', e => { if (e.target.closest('button,.du-panel,.du-emos')) return; finger = e.pointerId; hint.classList.add('off'); aim(e); });
  stage.on('pointermove', e => { if (e.pointerId === finger) aim(e); });
  for (const t of ['pointerup', 'pointercancel']) stage.on(t, e => { if (e.pointerId === finger) finger = null; });

  /* ---------------------------------------------------------------- dessin */
  const quarter = (key, prof) => R.geo(key, () => { // un quart de bande, du poteau à la ligne médiane ; prof = [[vers l'extérieur, hauteur]…]
    const pos = [], nor = [], idx = [], way = [[GW, HZ, 0, 1], [HX - CR, HZ, 0, 1]];
    for (let i = 1; i < 12; i++) { const a = i / 12 * Math.PI / 2; way.push([HX - CR + Math.sin(a) * CR, HZ - CR + Math.cos(a) * CR, Math.sin(a), Math.cos(a)]); }
    way.push([HX, HZ - CR, 1, 0], [HX, 0, 1, 0]);
    for (let j = 0; j < prof.length - 1; j++) {
      const [o0, y0] = prof[j], [o1, y1] = prof[j + 1], l = Math.hypot(o1 - o0, y1 - y0), no = -(y1 - y0) / l, ny = (o1 - o0) / l, base = pos.length / 3;
      for (const [x, z, nx, nz] of way) for (const [u, y] of [[o0, y0], [o1, y1]]) { pos.push(x + nx * u, y, z + nz * u); nor.push(nx * no, ny, nz * no); }
      for (let i = 0; i < way.length - 1; i++) { const q = base + i * 2; idx.push(q, q + 1, q + 3, q, q + 3, q + 2); }
    }
    return { pos, nor, idx };
  });
  const rail = quarter('ah-rail', [[0, -.05], [0, .085], [.03, .115], [.13, .115], [.16, .085], [.16, -.75]]);
  const neon = quarter('ah-neon', [[-.004, .025], [-.004, .06]]), neon2 = quarter('ah-neon2', [[.06, .119], [.098, .119]]);
  const ice = R.texture('ah-ice', 768, 1536, (c, W, L) => {
    const u = W / 2, circle = (x, y, r) => { c.beginPath(); c.arc(x, y, r * u, 0, 7); };
    c.fillStyle = 'rgba(40,90,190,.16)'; for (let y = 24; y < L; y += 32) for (let x = 24; x < W; x += 32) { c.beginPath(); c.arc(x, y, 2.6, 0, 7); c.fill(); }
    for (const [T0, y0, s] of [[T2, 0, 1], [T1, L, -1]]) {
      let gr = c.createLinearGradient(0, y0, 0, y0 + s * L * .42); gr.addColorStop(0, T0.c + '66'); gr.addColorStop(1, T0.c + '00'); c.fillStyle = gr; c.fillRect(0, Math.min(y0, y0 + s * L / 2), W, L / 2);
      circle(W / 2, y0, GW + .16); c.fillStyle = T0.c + '55'; c.fill(); c.lineWidth = 9; c.strokeStyle = T0.c; c.stroke();
      for (const x of [.27, .73]) { circle(W * x, y0 + s * L * .27, .17); c.lineWidth = 5; c.strokeStyle = T0.c + '88'; c.stroke(); circle(W * x, y0 + s * L * .27, .03); c.fillStyle = T0.c + 'aa'; c.fill(); }
    }
    c.fillStyle = '#2f6bff'; c.fillRect(0, L / 2 - 6, W, 12);
    circle(W / 2, L / 2, .4); c.fillStyle = 'rgba(235,245,255,.9)'; c.fill(); c.lineWidth = 11; c.strokeStyle = '#2f6bff'; c.stroke();
    c.font = '900 118px -apple-system,"Segoe UI",Roboto,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const gr = c.createLinearGradient(W * .35, 0, W * .65, 0); gr.addColorStop(0, '#7c5cff'); gr.addColorStop(1, '#ff5c8a'); c.fillStyle = gr; c.fillText('DUO', W / 2, L / 2 + 6);
    c.save(); c.translate(W * .1, 0); c.rotate(.42); // reflets
    for (const [x, l, a] of [[W * .25, 90, .34], [W * .44, 30, .28], [W * .95, 130, .26], [W * 1.18, 34, .22]]) { const s = c.createLinearGradient(x, 0, x + l, 0); s.addColorStop(0, 'rgba(255,255,255,0)'); s.addColorStop(.5, `rgba(255,255,255,${a})`); s.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = s; c.fillRect(x, -L, l, L * 3); }
    c.restore();
  });
  const halo = R.texture('ah-halo', 128, 128, c => { const q = c.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.35, 'rgba(255,255,255,.42)'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(0, 0, 128, 128); });
  const FLAT = [-Math.PI / 2, 0, 0], cam = { d: 9, z: 0, w: 0, h: 0 };
  R.env = { sky: [.62, .66, .85], ground: [.3, .26, .44], sun: [.6, .55, .48], dir: [.42, 1, -.32], fog: '#0d0a24', near: 9, far: 26, bg: ['#1a1147', '#07060f'], shadow: 2.6, at: [0, 0, 0] };
  const setCam = (dx = 0, dz = 0) => { const a = 1.18; R.cam = { pos: [dx, cam.d * Math.sin(a), cam.z + cam.d * Math.cos(a) + dz], look: [dx, 0, cam.z + dz], fov: 38, near: 1, far: 60 }; };
  /** Cale la caméra : la table remplit la largeur, sous le bandeau, en laissant la place du doigt en bas. */
  function fit() {
    const W = stage.canvas.clientWidth, L = stage.canvas.clientHeight;
    if (!W || (W === cam.w && L === cam.h)) return;
    Object.assign(cam, { w: W, h: L, d: 9, z: 0 });
    const top = stage.hud.getBoundingClientRect().bottom - stage.root.getBoundingClientRect().top + 16, bot = L - 58;
    for (let i = 0; i < 40; i++) {
      setCam(); R.begin();
      const x = R.project([HX + .16, .1, HZ]).x, a = R.project([0, .1, -HZ - GD]).y, b = R.project([0, 0, HZ + GD]).y;
      cam.d *= Math.max((x - W / 2) / (W / 2 - 5), (b - a) / (bot - top));
      cam.z += ((a + b) / 2 - (top + bot) / 2) / (b - a) * 2 * HZ;
    }
  }
  function mallet(x, z, T0, who, flip) {
    const me = who === I, k = me && sq > 0 ? 1 + Math.sin(sq / .18 * Math.PI) * .16 * sqF : 1, sh = !flip;
    R.push({ p: [x, 0, z], s: [k, 1 / k, k] });
    R.draw(R.cyl, { p: [0, .05, 0], s: [MR * 2, .09, MR * 2], c: T0.c, shadow: sh });
    R.draw(R.ring, { p: [0, .1, 0], s: [MR * 2, .22, MR * 2], c: T0.l, glow: .35, shadow: sh });
    R.draw(R.cyl, { p: [0, .16, 0], s: [.2, .16, .2], c: T0.d, shadow: sh });
    R.draw(R.ball, { p: [0, .26, 0], s: [.29, .15, .29], c: T0.c, shadow: sh });
    R.pop();
    if (!flip) R.sprite(stage.face(who), { p: [x, .345, z], s: .27, flat: FLAT, bias: 2 });
  }
  function drawPuck(x, y, z, flip) {
    const c = lastHit ? TEAM[lastHit].c : '#ffc531';
    R.draw(R.cyl, { p: [x, y + .045, z], s: [PR * 2, .07, PR * 2], c: '#1d1846', shadow: !flip });
    R.draw(R.ring, { p: [x, y + .075, z], s: [PR * 1.9, .13, PR * 1.9], c, glow: .85, shadow: !flip });
    R.draw(R.disc, { p: [x, y + .084, z], s: PR * .9, c, glow: .6, shadow: false });
  }
  function draw(dt) {
    fit();
    kick = Math.max(0, kick - dt * 6); const kl = Math.hypot(kx, ky) || 1;
    setCam(kx / kl * kick * .035, ky / kl * kick * .035); R.begin();
    // la salle
    R.draw(R.plane, { p: [0, -2, 0], s: 40, c: '#1c1450', glow: 1, shadow: false });
    R.sprite(halo, { p: [0, -1.95, 2.6], s: 8, flat: FLAT, c: T1.c, a: .5, bias: -300 }); R.sprite(halo, { p: [0, -1.95, -3.4], s: 9, flat: FLAT, c: T2.c, a: .5, bias: -300 });
    R.sprite(halo, { p: [-.25, -1.9, .35], s: 7.6, flat: FLAT, c: '#05030f', a: .8, bias: -290 }); // ombre au sol
    // la table : une caisse, des reflets (objets retournés) vus à travers la glace, puis la glace
    R.draw(R.box, { p: [0, -.52, 0], s: [1.98, .1, 3.98], c: '#8db7ff', glow: .75, shadow: false });
    for (const sx of [1, -1]) for (const sz of [1, -1]) {
      const T0 = sz > 0 ? T1 : T2, c = mix(T0.c, '#ffffff', Math.min(.75, glow[sz > 0 ? I : O] * .6));
      R.draw(rail, { s: [sx, 1, sz], c: '#332a6b' });
      R.draw(neon, { s: [sx, 1, sz], c, glow: 1, shadow: false }); R.draw(neon2, { s: [sx, 1, sz], c, glow: 1, shadow: false });
      R.draw(neon, { s: [sx, -1.6, sz], c, glow: 1, shadow: false });
      R.draw(R.cyl, { p: [sx * (GW + .035), .05, sz * (HZ + .035)], s: [.1, .2, .1], c: '#ffffff', glow: .5 });
      R.draw(R.box, { p: [sx * (GW + .03), -.08, sz * (HZ + GD / 2)], s: [.06, .36, GD], c: T0.d });
    }
    for (const [sz, T0, who] of [[1, T1, I], [-1, T2, O]]) { // les buts
      const q = Math.min(1, glow[who]);
      R.draw(R.box, { p: [0, -.24, sz * (HZ + GD / 2)], s: [GW * 2, .03, GD], c: mix(T0.d, '#ffffff', q * .7), glow: .7, shadow: false });
      R.draw(R.box, { p: [0, -.08, sz * (HZ + GD)], s: [GW * 2 + .12, .36, .06], c: T0.d });
      R.draw(R.box, { p: [0, .11, sz * (HZ + GD)], s: [GW * 2 + .12, .035, .07], c: mix(T0.c, '#ffffff', q), glow: 1, shadow: false });
      R.sprite(halo, { p: [0, .02, sz * (HZ - .02)], s: 1.1 + q * 1.6, flat: FLAT, c: T0.c, a: .4 + q * .5, bias: -60 });
    }
    const hidden = w || fini, drop = pop < .35 ? (1 - pop / .35) ** 2 * .9 : 0;
    R.push({ s: [1, -1, 1] });
    mallet(m.x, m.y, T1, I, true); mallet(foe.x, foe.y, T2, O, true); if (!hidden) drawPuck(shown.x, drop, shown.y, true);
    R.pop();
    R.draw(R.plane, { s: [HX * 2, 1, HZ * 2], c: '#a3c3ea', a: .84, bias: -200 });
    R.sprite(ice, { p: [0, .003, 0], s: HZ * 2, flat: FLAT, bias: -190 });
    // traînée : des bandes de plus en plus fines entre les positions récentes
    const hot = lastHit ? TEAM[lastHit].c : '#ffc531';
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1], b = trail[i], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), k = 1 - (T - b.t) / .24;
      if (l > .002 && k > 0) R.draw(R.plane, { p: [(a.x + b.x) / 2, .012, (a.z + b.z) / 2], r: Math.atan2(dx, dz), s: [PR * 1.75 * k, 1, l], c: hot, glow: 1, a: .6 * k * k * clamp(l / Math.max(.004, b.dt) / 3, 0, 1) });
    }
    for (const q of rings) { const k = q.t / .4; R.draw(R.ring, { p: [q.x, .02, q.z], s: [q.k * (.2 + k), .04, q.k * (.2 + k)], c: q.c, glow: 1, a: (1 - k) * .8 }); }
    if (finger !== null) R.sprite(halo, { p: [m.x, .015, m.y], s: .95, flat: FLAT, c: T1.c, a: .55 });
    mallet(m.x, m.y, T1, I); mallet(foe.x, foe.y, T2, O);
    if (!hidden) drawPuck(shown.x, drop, shown.y);
    else if (fall) drawPuck(fall.x, -Math.min(.2, fall.t * fall.t * 6), fall.z + fall.d * Math.min(GD * .5, fall.t * 1.6));
    for (const s of sparks) R.draw(R.ball, { p: [s.x, s.y, s.z], s: s.s * (.4 + s.l / s.L), c: s.c, glow: 1, shadow: false });
    R.end();
  }

  /* ---------------------------------------------------------------- à chaque image */
  function frame(dt, t, running) {
    wall = performance.now(); C += dt; T += dt;
    const go = running && met && !fini;
    if (go && !was && played) hold = .9;        // reprise après une absence : une seconde pour se replacer
    if (go) played = true;
    was = go; hold = Math.max(0, hold - dt);
    const live = go && !hold;
    // ma palette suit le doigt (filtre très court : la vitesse de frappe reste régulière)
    const px = g.x, py = g.y, k = 1 - Math.exp(-dt / .011); let dx = (goal.x - g.x) * k, dy = (goal.y - g.y) * k; const l = Math.hypot(dx, dy), most = MMAX * dt;
    if (l > most) { dx *= most / l; dy *= most / l; }
    g.x += dx; g.y += dy; keepIn(g);
    if (dt > 0) { g.vx = ease(g.vx, (g.x - px) / dt, dt, .016); g.vy = ease(g.vy, (g.y - py) / dt, dt, .016); }
    past.push([g.x, g.y, g.vx, g.vy, C]); while (past.length > 2 && past[1][4] < C - .5) past.shift();
    // celle de l'autre : lissée, prolongée de quelques dizaines de ms
    const f = Math.min(C - foe.at, .05), fx = foe.x, fy = foe.y;
    foe.x = ease(foe.x, clamp(foe.tx + foe.sx * f || foe.tx, -HX + MR, HX - MR), dt, .028); foe.y = ease(foe.y, clamp(foe.ty + foe.sy * f || foe.ty, -HZ + MR, -MR), dt, .028);
    if (dt > 0) { foe.vx = (foe.x - fx) / dt; foe.vy = (foe.y - fy) / dt; }

    if (own()) {
      if (w) { pk.t = C; if (live && (serve -= dt) <= 0) serveNow(); }
      else if (live) {
        pk.still = false; run();
        if (own() && !w && (stay += dt) > STALL) { // trop longtemps dans mon camp : la table le renvoie
          stay = 0; ghost = C + .5; pk.vx = (Math.random() - .5) * 1.6; pk.vy = -2.6; wantPush = true;
          stage.flash('Trop long ! 💨', 900); stage.sfx('whoosh', .8);
        }
      } else { pk.t = C; pk.still = true; }
    }
    // position affichée : la vraie, plus un écart qui fond quand une nouvelle information la corrige
    const at = own() ? pk : look(pk);
    if (prev) { const old = look(prev); ex += old.x - at.x; ey += old.y - at.y; prev = null; if (Math.hypot(ex, ey) > 3) ex = ey = 0; }
    const m0 = Math.exp(-dt / (shown.y < -.5 ? .09 : .055)); ex *= m0; ey *= m0; // chez l'autre, on corrige plus doucement
    shown.x = clamp(at.x + ex, -HX + PR, HX - PR); shown.y = at.y + ey;
    if (Math.abs(shown.x) > GW) shown.y = clamp(shown.y, -HZ + PR, HZ - PR);
    // ma palette affichée ne rentre jamais dans le palet
    m.x = g.x; m.y = g.y;
    if (!w && own() && C >= ghost) { const qx = g.x - pk.x, qy = g.y - pk.y, d = Math.hypot(qx, qy); if (d < S && d > 1e-4) { m.x = pk.x + qx / d * S; m.y = pk.y + qy / d * S; keepIn(m); } }
    if (wantPush && T - lastPush > .012) { wantPush = false; lastPush = T; stage.push(); }

    if (T - lookedAt > .5) { lookedAt = T; const c = o.lost(); if (c > scored) { scored = c; hud(); } }
    if (!fini && Math.max(conceded, scored) >= o.rounds) { fini = true; endAt = T + 1.5; stage.end(); }
    if (endAt && T > endAt) { endAt = 0; o.over(scored > conceded ? I : O); }

    // effets
    pop += dt; sq = Math.max(0, sq - dt); if (fall && (fall.t += dt) > .45) fall = null;
    for (const who of [I, O]) glow[who] = Math.max(0, glow[who] - dt * 1.1);
    if (ball && live && !w && pop > .4) { ball = 0; stage.flash('Balle de match !', 1000); stage.sfx('star'); }
    for (const s of sparks) { s.l -= dt; s.vy -= 7 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; if (s.y < .02) { s.y = .02; s.vy *= -.4; } }
    sparks = sparks.filter(s => s.l > 0);
    for (const q of rings) q.t += dt; rings = rings.filter(q => q.t < .4);
    if (!w && !fini) { trail.push({ x: shown.x, z: shown.y, t: T, dt }); while (trail.length && T - trail[0].t > .24) trail.shift(); }
    draw(dt);
  }

  return {
    frame,
    state: () => ({ n, x: r3(pk.x), y: r3(pk.y), vx: r3(pk.vx), vy: r3(pk.vy), d: Math.round((C - pk.t) * 1000 + clamp(performance.now() - wall, 0, 50)),
      r: was && !hold && !(own() && pk.still) ? 1 : 0, w, m: [r3(m.x), r3(m.y)], c: conceded, k: bang }),
    recv(p, age) { // tout est retourné : son camp est en haut chez moi
      const now = C + clamp((performance.now() - wall) / 1000, 0, .05), late = age + p.d / 1000;
      if (!met) { met = true; heardBang = p.k[0]; }
      const dtm = now - age - foe.at;
      if (dtm > .004) { const vx = (-p.m[0] - foe.tx) / dtm, vy = (-p.m[1] - foe.ty) / dtm; foe.sx = dtm < .2 ? vx : 0; foe.sy = dtm < .2 ? vy : 0; }
      foe.tx = -p.m[0]; foe.ty = -p.m[1]; foe.at = now - age;
      if (p.c > scored) { scored = Math.min(o.rounds, p.c); if (!fini) goalFx(true); }
      if (p.n > n || (p.n === n && !own())) {
        const back = w && !p.w;
        prev ||= w || p.w ? null : own() ? { ...pk, still: true } : pk;
        if (p.n === n) lag = ease(lag, clamp(late, 0, .3), .1, 1);
        n = p.n; w = p.w;
        pk = { x: -p.x, y: -p.y, vx: -p.vx, vy: -p.vy, t: now - late, still: !p.r };
        if (own()) { stay = 0; if (w) serve = SERVE; else if (!pk.still) take(); pk.t = C; }
        if (back) { pop = 0; ex = ey = 0; prev = null; trail = []; lastHit = null; stage.sfx('tick', .7); }
      }
      if (p.k[0] !== heardBang) { heardBang = p.k[0]; boom(p.k[1] ? 'hit' : 'wall', -p.k[2], -p.k[3], p.k[4], p.k[1] === 1 ? O : p.k[1] === 2 ? I : null); }
    },
    dispose() { sparks = []; rings = []; trail = []; },
    get info() { return { n, own: own(), w, x: shown.x, y: shown.y, tx: pk.x, ty: pk.y, vx: pk.vx, vy: pk.vy, mx: m.x, my: m.y, fx: foe.x, fy: foe.y, c: conceded, s: scored, lag, C, fini, was, ex, ey }; }, // pour les essais
    aim(x, y) { goal.x = x; goal.y = y; keepIn(goal); hint.classList.add('off'); },
  };
}

/* ================================================================ l'onglet */
export function createAir(api) {
  const { $, $$, esc, me, other, nameOf, openSheet, toast, haptic, confetti, store, uid, reducedMotion } = api;
  const ic = api.ic || (() => ''), av = api.av || (() => '');
  let root = null, gid = null, lastKey = '', lastType = '', stage = null, poll = null, soon = null, asked = 0;
  const entered = new Set();

  const fresh = id => { const r = store.get('games', id); return r && !r.deleted ? r : null; };
  const goalsOf = g => (ROUNDS.includes(+g.rounds) ? +g.rounds : 7);
  const lostBy = (id, w) => Math.max(0, +fresh(`${id}|${w}`)?.n || 0);
  function stateOf(g) {
    const N = goalsOf(g), score = { a: Math.min(N, lostBy(g.id, 'b')), b: Math.min(N, lostBy(g.id, 'a')) };
    const winner = score.a >= N && score.a > score.b ? 'a' : score.b >= N && score.b > score.a ? 'b' : null;
    return { N, score, done: score.a >= N || score.b >= N, winner };
  }
  const waits = id => !!api.duel?.waiting(id);

  function summary(game) {
    const g = fresh(game.id) || game, s = stateOf(g), M = me(), O = other(M), a = s.score[M], b = s.score[O];
    const out = { line: '', mine: false, done: false, winner: null, score: s.score };
    if (g.st === 'no') return { ...out, line: `${nameOf(g.to)} ne peut pas jouer` };
    if (s.done) return { ...out, done: true, winner: s.winner, line: s.winner === M ? `Tu as gagné ${a}–${b} 🏆` : s.winner ? `${nameOf(O)} a gagné ${b}–${a}` : `Égalité ${a}–${b}` };
    if (g.st === 'invite') return g.to === M ? { ...out, line: `${nameOf(g.by)} t'invite à l'air hockey`, mine: true } : { ...out, line: `En attente de ${nameOf(O)}…` };
    return waits(g.id) ? { ...out, line: `${nameOf(O)} t'attend sur la glace !`, mine: true } : { ...out, line: `Premier à ${s.N} buts · à jouer ensemble` };
  }

  /* ---------------------------------------------------------------- écrans de l'onglet */
  const TABLE = () => `<div class="ah-table p-${me()}" aria-hidden="true"><span class="ah-l"></span><span class="ah-c"></span><span class="ah-g t"></span><span class="ah-g b"></span><span class="ah-m t"></span><span class="ah-m b"></span><span class="ah-k"></span></div>`;
  const topHTML = s => {
    const M = me(), O = other(M);
    return `<div class="ah-top"><div class="ah-sc bn-sc p-${M}">${av(M, 'mid')}<span><small>${esc(nameOf(M))}</small><b>${s.score[M]}</b></span></div><em>à ${s.N}</em>
      <div class="ah-sc r bn-sc p-${O}"><span><small>${esc(nameOf(O))}</small><b>${s.score[O]}</b></span>${av(O, 'mid')}</div></div>`;
  };
  function view(g) {
    const M = me(), O = other(M), s = stateOf(g), who = esc(nameOf(O));
    if (g.st === 'no') return { key: 'no', html: `<div class="ah-wait"><i>🙈</i><b>${esc(nameOf(g.to))} ne peut pas jouer maintenant</b><small>Réessaie un peu plus tard.</small></div><button type="button" class="btn ghost block" data-back>Retour aux jeux</button>` };
    if (s.done) {
      const W = s.winner, L = W && other(W), win = W === M;
      return {
        key: `final|${s.score.a}|${s.score.b}`,
        html: `<div class="ah-final ${win ? 'win' : 'lose'}"><div class="ah-cup">${win ? '🏆' : W ? '🏒' : '🤝'}</div><h2>${win ? 'Tu as gagné !' : W ? `${esc(nameOf(W))} a gagné !` : 'Égalité !'}</h2>
            <p>${!W ? 'Match nul' : s.score[L] === 0 ? 'Sans encaisser un seul but 🧊' : s.score[W] - s.score[L] === 1 ? 'À un but près !' : win ? 'La glace est à toi 😎' : 'La revanche t’attend 😏'}</p>
            <div class="ah-pod">${[M, O].map(w => `<div class="${w === W ? 'top' : ''}">${w === W ? '<i>👑</i>' : ''}${av(w, 'big')}<b>${s.score[w]}</b><small>${esc(nameOf(w))}</small></div>`).join('<span>–</span>')}</div></div>
          <button type="button" class="ah-go" data-again>🔁 Revanche</button><button type="button" class="btn ghost block" data-back>Retour aux jeux</button>`,
      };
    }
    if (g.st === 'invite') return {
      key: 'inv',
      html: `<div class="ah-inv"><span class="ah-dots"><i></i><i></i><i></i></span><span><b>Invitation envoyée à ${who}</b><small>Premier à ${s.N} buts</small></span><button type="button" class="ah-x" data-cancel>Annuler</button></div>
        ${TABLE()}<p class="ah-note">Reste ici : le match s’ouvre dès que ${who} rejoint.</p>`,
    };
    return {
      key: `play|${s.score.a}|${s.score.b}`,
      html: `${topHTML(s)}${TABLE()}
        <button type="button" class="ah-go big" data-enter><span>🏒 Entrer sur la glace</span></button>
        <p class="ah-note" data-note></p>`,
      mount() { tell(); poll = setInterval(tell, 700); },
    };
  }
  /** L'autre est-il déjà sur la glace ? */
  function tell() {
    const note = root && $('[data-note]', root); if (!note) return;
    const on = waits(gid), s = stateOf(fresh(gid) || { id: gid }), who = esc(nameOf(other(me())));
    const html = on ? `<b>${who} t’attend sur la glace !</b>` : `Vous jouez en même temps : premier à ${s.N} buts.${s.score.a + s.score.b ? ' Le score reprend où vous en étiez.' : ''}`;
    if (note.innerHTML !== html) note.innerHTML = html;
    $('[data-enter]', root).classList.toggle('call', on);
  }

  /* ---------------------------------------------------------------- écran de jeu */
  function enter(id) {
    const g = fresh(id); if (!g || g.st !== 'play' || stage || stateOf(g).done) return;
    entered.add(id);
    const M = me(), O = other(M), s = stateOf(g), st = stage = api.duel.open({ g: id, title: AIR.name, e: '🏒' });
    st.on('close', () => { if (stage === st) stage = null; lastKey = ''; rerender(); });
    if (!st.R) { st.panel(`<b>Impossible d’afficher la 3D</b><small>Ferme les autres applis puis réessaie.</small><button type="button" class="btn ghost block" data-air="back">Retour</button>`); }
    else {
      const game = st.air = createGame(st, api, {
        rounds: s.N, conceded: { a: lostBy(id, 'a'), b: lostBy(id, 'b') }, starts: g.to,
        concede: n => store.upsert('games', { id: `${id}|${M}`, kind: 'air-buts', g: id, w: M, n: Math.max(n, lostBy(id, M)) }, { notify: false }),
        lost: () => lostBy(id, O),
        over: w => {
          const win = w === M, a = st.air.info.s, b = st.air.info.c;
          st.begin(game, { key: null });     // le match est fini : on n'annonce plus à l'autre qu'on l'attend
          st.panel(`<div class="ah-end">${win ? '🏆' : '🏒'}</div><b>${win ? 'Tu as gagné !' : `${esc(nameOf(w))} a gagné !`}</b>
            <div class="ah-pod">${[[M, a], [O, b]].map(([x, v]) => `<div class="${x === w ? 'top' : ''}">${x === w ? '<i>👑</i>' : ''}${av(x, 'big')}<b>${v}</b><small>${esc(nameOf(x))}</small></div>`).join('<span>–</span>')}</div>
            <button type="button" class="btn primary block" data-air="again">🔁 Revanche</button><button type="button" class="btn ghost block" data-air="back">Retour aux jeux</button>`);
          st.sfx(win ? 'win' : 'lose'); haptic(win ? [10, 50, 10, 50, 30] : 20);
          if (win) confetti();
        },
      });
      st.begin(game, { key: 'match', pause: true });
    }
    st.on('click', e => {
      const x = e.target.closest('[data-air]')?.dataset.air; if (!x) return;
      haptic(6); st.close();
      if (x === 'again') again(id); else api.back();
    });
  }
  /** Revanche : même réglage ; si l'autre vient déjà d'en proposer une, on la rejoint. */
  function again(id) {
    const M = me(), O = other(M), old = fresh(id);
    const his = store.list('games').find(r => r.kind === 'air' && r.st === 'invite' && r.to === M && r.by === O && Date.now() - (r.createdAt || 0) < 10 * 60_000);
    if (his) { store.upsert('games', { id: his.id, st: 'play' }, { notify: true }); return api.open(his.id); }
    invite(old ? goalsOf(old) : 7);
  }
  function invite(rounds) {
    const id = uid(), to = other(me());
    store.upsert('games', { id, kind: 'air', by: me(), to, st: 'invite', rounds }, { notify: true });
    haptic([8, 40, 8]); api.open(id); toast(`Invitation envoyée à ${nameOf(to)} 🏒`);
  }
  function cancel() {
    const g = fresh(gid); if (!g || g.st !== 'invite' || g.by !== me()) return;
    if (Date.now() - asked > 3000) { asked = Date.now(); haptic(6); return toast('Touche encore pour annuler la partie'); }
    asked = 0; store.remove('games', g.id); toast('Partie annulée'); api.back();
  }

  function onClick(e) {
    const hit = s => e.target.closest(s);
    if (hit('[data-enter]')) { haptic([8, 40, 8]); return enter(gid); }
    if (hit('[data-again]')) { haptic(6); return again(gid); }
    if (hit('[data-cancel]')) return cancel();
    if (hit('[data-back]')) { haptic(5); return api.back(); }
  }

  /* ---------------------------------------------------------------- rendu */
  const rerender = () => { const g = root && gid && fresh(gid); if (g) render(root, g); };
  function render(el, game) {
    if (el !== root) { root?.removeEventListener('click', onClick); root = el; lastKey = lastType = ''; el.addEventListener('click', onClick); }
    if (gid !== game.id) { gid = game.id; lastKey = lastType = ''; }
    const g = fresh(game.id) || game, v = view(g), type = v.key.split('|')[0], was = lastType;
    if (v.key !== lastKey || !el.firstElementChild) {
      clearInterval(poll); poll = null;
      el.innerHTML = `<div class="ah ${type !== lastType ? 'in' : ''} ${reducedMotion() ? 'rm' : ''}">${v.html}</div>`;
      lastKey = v.key; lastType = type; v.mount?.();
    }
    // Je viens de rejoindre, ou l'autre rejoint pendant que j'attends devant cet écran : on entre directement.
    const joined = g.to === me() && g.eb === me() && Date.now() - (g.updatedAt || 0) < 4000;
    if (type === 'play' && !stage && !entered.has(g.id) && (joined || was === 'inv') && el.offsetParent && document.visibilityState === 'visible') { clearTimeout(soon); soon = setTimeout(() => enter(g.id), 60); }
  }
  function cleanup() {
    root?.removeEventListener('click', onClick);
    clearInterval(poll); clearTimeout(soon); poll = null;
    const st = stage; root = null; gid = null; lastKey = lastType = ''; stage = null; st?.close();
  }

  /* ---------------------------------------------------------------- invitation */
  function newGame() {
    const to = other(me()); let n = 7;
    openSheet(`<div class="sheet-head"><h3>Air hockey</h3><button class="icon-btn sm" data-close aria-label="Fermer">${ic('close')}</button></div>
      <p class="ah-lead">${av(to, 'mid')}<span>Vous jouez <b>en même temps</b>, chacun de son côté de la table. Envoie le palet dans le but de <b>${esc(nameOf(to))}</b> !</span></p>
      <div class="field-label">Buts pour gagner</div>
      <div class="ah-nb">${ROUNDS.map(k => `<button type="button" data-n="${k}" class="${k === n ? 'on' : ''}"><b>${k}</b><small>buts</small></button>`).join('')}</div>
      <ul class="ah-rules"><li><i>👆</i><span>Ta palette <b>suit ton doigt</b> : tape fort ou place-toi en défense</span></li>
        <li><i>🏓</i><span>Le palet <b>rebondit sur les bandes</b> : vise les angles</span></li>
        <li><i>📱</i><span>Il faut être là tous les deux ; si l’un s’absente, le jeu l’attend</span></li></ul>
      <div class="sheet-actions"><button class="btn primary ah-invite" data-go>🏒 Inviter ${esc(nameOf(to))}</button></div>`, {
      onMount(sheet, close) {
        sheet.addEventListener('click', e => {
          const b = e.target.closest('[data-n]');
          if (b) { n = +b.dataset.n; $$('[data-n]', sheet).forEach(x => x.classList.toggle('on', x === b)); haptic(5); return; }
          if (e.target.closest('[data-go]')) { close(); invite(n); }
        });
      },
    });
  }

  return { newGame, render, summary, cleanup };
}
