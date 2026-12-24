// gl3d.js — petit moteur 3D maison (WebGL 2, aucune dépendance) pour les jeux de Duo.
//
//   const R = createRenderer(canvas)          → null si le téléphone n'a pas WebGL 2
//   R.cam = { pos: [x,y,z], look: [x,y,z], fov: 50 }     y vers le haut, unités libres (≈ mètres), fov vertical en degrés
//   R.env = { sky, ground, sun, dir, fog: [r,g,b], near, far, bg: [haut, bas], shadow: demi-largeur de la zone d'ombre }
//   R.begin(); …dessins… ; R.end();           à chaque image ; rien n'est gardé d'une image à l'autre
//   R.draw(R.box, { p, r, s, c, a, glow, shadow })
//        p position [x,y,z] · r rotation [rx,ry,rz] ou nombre (= autour de y) · s taille [x,y,z] ou nombre
//        c couleur [r,g,b] 0..1 ou '#rrggbb' · a opacité · glow 0..1 (brille tout seul) · shadow: false (pas d'ombre portée)
//        water: 1 = eau animée (vagues, reflets, scintillement) : à mettre sur une grande forme plate, idéalement découpée en carreaux (R.grid)
//   R.push({ p, r, s }) / R.pop()             repère emboîté (personnage = corps + bras + jambes…)
//   R.sprite(tex, { p, s, a, rot, up, flat, c }) image face à la caméra ; s hauteur ; up: true = reste vertical ; flat: [rx,ry,rz] = posée dans l'espace
//   R.emoji('🍌')  R.text('12', { color, stroke, weight })  R.texture(clé, w, h, ctx => …)   → textures (gardées en mémoire)
//   const m = R.marque(); … R.libere(m)   rend la mémoire graphique prise depuis m (entre deux images)   ·   R.poids() → { tex, texMo, geo, geoMo } en mémoire
//   R.project([x,y,z]) → { x, y, ok } en pixels CSS du canvas        R.pick(x, y, h = 0) → [x, h, z] sous le doigt, ou null
// Formes (taille 1, centrées sur 0) : box, ball, cyl, cone, disc, plane (à plat, face vers le haut), star, heart, ring, coin, gem
//   R.rbox(l, h, p, rayon) boîte arrondie · R.geo(clé, () => ({ pos, nor, idx, col })) forme libre, `col` facultatif = une couleur r,g,b par sommet (multipliée par c) · R.extrude(clé, points [[x,y]…], épaisseur)
//   R.bake(clé, r => { r.draw(…) … }) → UNE seule forme multicolore faite de tous ces draw (box, ball, rbox, geo… avec p, r, s, c, push/pop) :
//     tout un décor fixe en un seul R.draw(forme) ; 60 000 sommets au plus par forme. R.grid(l, p, n) = plan découpé en n × n carreaux
//   drawPerso(R, { … }) dessine un personnage (voir plus bas).

const TAU = Math.PI * 2;
const hexes = new Map();
export const rgb = c => {
  if (typeof c !== 'string') return c || [1, 1, 1];
  let v = hexes.get(c);
  if (!v) { const n = parseInt(c.length < 7 ? c.replace(/\w/g, '$&$&').slice(1) : c.slice(1), 16); hexes.set(c, v = [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]); }
  return v;
};
export const mix = (a, b, t) => { a = rgb(a); b = rgb(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/* ---------------------------------------------------------------- matrices 4×4 (colonnes) */
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function mul(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}
function trs(p, r, s) { // T · Ry · Rx · Rz · S
  const [x, y, z] = p || [0, 0, 0];
  const [rx, ry, rz] = r == null ? [0, 0, 0] : typeof r === 'number' ? [0, r, 0] : r;
  const [sx, sy, sz] = s == null ? [1, 1, 1] : typeof s === 'number' ? [s, s, s] : s;
  const a = Math.cos(ry), b = Math.sin(ry), c = Math.cos(rx), d = Math.sin(rx), e = Math.cos(rz), f = Math.sin(rz);
  return [(a * e + b * d * f) * sx, c * f * sx, (-b * e + a * d * f) * sx, 0,
    (-a * f + b * d * e) * sy, c * e * sy, (b * f + a * d * e) * sy, 0,
    b * c * sz, -d * sz, a * c * sz, 0, x, y, z, 1];
}
function lookAt(eye, at) {
  const z = norm(sub(eye, at)), x = norm(cross(Math.abs(z[1]) > .999 ? [0, 0, -1] : [0, 1, 0], z)), y = cross(z, x);
  return { m: [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1], x, y, z };
}

/* ---------------------------------------------------------------- formes */
function builder() {
  const pos = [], nor = [], uv = [], idx = [];
  const v = (p, n, t = [0, 0]) => { pos.push(...p); nor.push(...n); uv.push(...t); return pos.length / 3 - 1; };
  const quad = (a, b, c, d, n) => { const i = v(a, n, [0, 1]); v(b, n, [1, 1]); v(c, n, [1, 0]); v(d, n, [0, 0]); idx.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  return { pos, nor, uv, idx, v, quad };
}
const G = {
  box() { return rbox(1, 1, 1, 0); },
  ball() {
    const b = builder(), U = 20, V = 14;
    for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) { const t = j / V * Math.PI, f = i / U * TAU, n = [Math.sin(t) * Math.cos(f), Math.cos(t), Math.sin(t) * Math.sin(f)]; b.v(n.map(x => x / 2), n); }
    for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const p = j * (U + 1) + i; b.idx.push(p, p + 1, p + U + 2, p, p + U + 2, p + U + 1); }
    return b;
  },
  cyl() { return tube(.5, .5); },
  cone() { return tube(0, .5); },
  disc() { const b = builder(), c = b.v([0, 0, 0], [0, 1, 0]); for (let i = 0; i <= 32; i++) { const f = i / 32 * TAU; b.v([Math.cos(f) / 2, 0, Math.sin(f) / 2], [0, 1, 0]); if (i) b.idx.push(c, c + i + 1, c + i); } return b; },
  plane() { const b = builder(); b.quad([-.5, 0, .5], [.5, 0, .5], [.5, 0, -.5], [-.5, 0, -.5], [0, 1, 0]); return b; },
  quad() { const b = builder(); b.quad([-.5, -.5, 0], [.5, -.5, 0], [.5, .5, 0], [-.5, .5, 0], [0, 0, 1]); return b; },
  ring() { // tore à plat, rayon extérieur 0,5
    const b = builder(), U = 28, V = 10, r = .09, R = .41;
    for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) { const f = i / U * TAU, t = j / V * TAU, n = [Math.cos(t) * Math.cos(f), Math.sin(t), Math.cos(t) * Math.sin(f)]; b.v([(R + r * Math.cos(t)) * Math.cos(f), r * Math.sin(t), (R + r * Math.cos(t)) * Math.sin(f)], n); }
    for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const p = i * (V + 1) + j; b.idx.push(p, p + 1, p + V + 2, p, p + V + 2, p + V + 1); }
    return b;
  },
  star() { return extrude(Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .24 : .52; return [Math.cos(a) * r, Math.sin(a) * r]; }), .2, .16); },
  heart() { return extrude(Array.from({ length: 36 }, (_, i) => { const t = -i / 36 * TAU, s = Math.sin(t); return [s * s * s * .52, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 32 + .04]; }), .24, .14); },
  coin() { return extrude(Array.from({ length: 28 }, (_, i) => [Math.cos(i / 28 * TAU) / 2, Math.sin(i / 28 * TAU) / 2]), .14, .03); },
  gem() { return extrude(Array.from({ length: 6 }, (_, i) => [Math.cos(i / 6 * TAU) * .42, Math.sin(i / 6 * TAU) * .5]), .1, .24); },
};
function tube(top, bot) {
  const b = builder(), U = 26, k = bot - top;
  for (let i = 0; i <= U; i++) { const f = i / U * TAU, c = Math.cos(f), s = Math.sin(f), n = norm([c, k, s]); b.v([c * top, .5, s * top], n); b.v([c * bot, -.5, s * bot], n); if (i) { const p = i * 2; b.idx.push(p - 2, p, p + 1, p - 2, p + 1, p - 1); } }
  for (const [y, r, n] of [[.5, top, 1], [-.5, bot, -1]]) if (r) { const c = b.v([0, y, 0], [0, n, 0]); for (let i = 0; i <= U; i++) { const f = i / U * TAU; b.v([Math.cos(f) * r, y, Math.sin(f) * r], [0, n, 0]); if (i) b.idx.push(c, c + i, c + i + 1); } }
  return b;
}
function rbox(w, h, d, r) {
  const b = builder(), S = r ? 4 : 1, half = [w / 2, h / 2, d / 2], inn = half.map(x => Math.max(0, x - r));
  for (let ax = 0; ax < 3; ax++) for (const sg of [1, -1]) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3, grid = [];
    const steps = k => r ? [...Array.from({ length: S + 1 }, (_, i) => -half[k] + r * i / S), ...Array.from({ length: S + 1 }, (_, i) => half[k] - r + r * i / S)] : [-half[k], half[k]];
    const us = steps(u), vs = steps(v);
    for (const a of us) for (const c of vs) {
      const p = [0, 0, 0]; p[ax] = sg * half[ax]; p[u] = a; p[v] = c;
      if (!r) { const n = [0, 0, 0]; n[ax] = sg; grid.push(b.v(p, n, [a / (2 * half[u]) + .5, c / (2 * half[v]) + .5])); continue; }
      const q = p.map((x, i) => Math.max(-inn[i], Math.min(inn[i], x))), n = norm(sub(p, q));
      grid.push(b.v(q.map((x, i) => x + n[i] * r), n));
    }
    const L = vs.length;
    for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < L - 1; j++) { const p = i * L + j; b.idx.push(grid[p], grid[p + L], grid[p + L + 1], grid[p], grid[p + L + 1], grid[p + 1]); }
  }
  return b;
}
/** Contour [[x,y]…] (visible depuis son centre) → volume d'épaisseur `d` sur z ; `dome` bombe les faces. */
function extrude(pts, d, dome = 0) {
  const b = builder(), n = pts.length, c = [0, 1].map(k => pts.reduce((s, p) => s + p[k], 0) / n);
  let area = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1]; });
  if (area < 0) pts = [...pts].reverse();
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % n], nn = norm([q[1] - p[1], p[0] - q[0], 0]);
    b.quad([p[0], p[1], d / 2], [p[0], p[1], -d / 2], [q[0], q[1], -d / 2], [q[0], q[1], d / 2], nn);
    for (const s of [1, -1]) {
      const A = [p[0], p[1], s * d / 2], B = [q[0], q[1], s * d / 2], C = [c[0], c[1], s * (d / 2 + dome)];
      let m = norm(cross(sub(A, C), sub(B, C))); if (m[2] * s < 0) m = m.map(x => -x);
      const k = b.v(C, m); b.v(A, m); b.v(B, m); b.idx.push(k, k + 1, k + 2);
    }
  });
  return b;
}

/* ---------------------------------------------------------------- shaders */
const VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aT;
layout(location=3) in mat4 aM; layout(location=7) in vec4 aC; layout(location=8) in float aG; layout(location=9) in vec3 aV;
uniform float uT; uniform mat4 uVP, uSM; out vec3 vN, vW; out vec4 vC, vS; out float vG; out vec2 vT;
void main(){ vec4 w = aM * vec4(aP, 1.); if (aG < -.5) w.y += (sin(w.x * .9 + uT * 1.3) + sin(w.z * 1.1 - uT * 1.1 + w.x * .4)) * .05; mat3 m = mat3(aM); vec3 q = vec3(dot(m[0],m[0]), dot(m[1],m[1]), dot(m[2],m[2]));
  vN = m * (aN / max(q, vec3(1e-9))); vW = w.xyz; vC = vec4(aC.rgb * aV, aC.a); vG = aG; vT = aT; vS = uSM * w; gl_Position = uVP * w; }`;
const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN, vW; in vec4 vC, vS; in float vG; in vec2 vT; out vec4 o;
uniform float uT; uniform vec3 uEye, uDir, uSun, uSky, uGround, uFog; uniform vec2 uNF; uniform sampler2D uTex; uniform float uUse; uniform sampler2DShadow uShadow; uniform float uSh;
float shade(vec3 n){ vec3 s = vS.xyz / vS.w * .5 + .5; if (uSh < .5 || s.x < 0. || s.x > 1. || s.y < 0. || s.y > 1. || s.z > 1.) return 1.;
  float b = .0012 + .003 * (1. - max(dot(n, uDir), 0.)), k = 1. / 2048., r = 0.;
  for (int i = 0; i < 4; i++) r += texture(uShadow, vec3(s.xy + k * (vec2(i & 1, i >> 1) * 1.6 - .8), s.z - b)); return r * .25; }
void main(){
  vec4 t = uUse > .5 ? texture(uTex, vT) : vec4(1.);
  if (uUse > .5 && t.a < .02) discard;
  vec3 col = vC.rgb; float a = vC.a;
  if (uUse < .5 && vG < -.5) { // eau
    vec2 p = vW.xz; float t = uT;
    vec3 n = normalize(vec3(cos(p.x * .9 + t * 1.3) * .09 + cos(p.x * 2.7 - p.y * 1.9 + t * 2.1) * .07 + cos(p.y * 6.1 + p.x * 4.3 - t * 2.6) * .05, 1., cos(p.y * 1.1 - t * 1.1) * .09 + cos(p.y * 3.1 + p.x * 1.3 + t * 1.7) * .07 + cos(p.x * 5.7 - p.y * 4.9 + t * 3.1) * .05));
    vec3 v = normalize(uEye - vW), h = normalize(uDir + v); float fr = pow(1. - max(dot(n, v), 0.), 3.), s = pow(max(dot(n, h), 0.), 180.);
    float c1 = sin(p.x * 1.7 + sin(p.y * 1.3 + t * .8) * 1.2 + t * .5) * sin(p.y * 1.9 + sin(p.x * 1.1 - t * .7) * 1.2);
    col = col * (.72 + .28 * shade(vec3(0., 1., 0.))) * (uSky * .55 + uSun * .75) + col * smoothstep(.82, 1., abs(c1)) * .22; col = mix(col, uFog, fr * .55) + uSun * s * 1.3; }
  else if (uUse < .5) { vec3 n = normalize(vN); vec3 v = normalize(uEye - vW);
    float d = max(dot(n, uDir) * .85 + .15, 0.) * shade(n); vec3 amb = mix(uGround, uSky, n.y * .5 + .5);
    float rim = pow(1. - max(dot(n, v), 0.), 3.) * .22, sp = pow(max(dot(n, normalize(uDir + v)), 0.), 48.) * .3 * d;
    col = mix(col * (amb + uSun * d) + rim * uSky + sp, vC.rgb, vG); }
  else col = t.rgb * col;
  float f = clamp((distance(uEye, vW) - uNF.x) / max(uNF.y - uNF.x, .001), 0., 1.); f *= f;
  float ta = t.a * a; col = mix(col, uFog * (uUse > .5 ? t.a : 1.), f);
  o = vec4(col * a, ta); }`;
const SVS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=3) in mat4 aM; uniform mat4 uSM; void main(){ gl_Position = uSM * (aM * vec4(aP, 1.)); }`;
const SFS = `#version 300 es
precision mediump float; void main(){}`;
const BVS = `#version 300 es
out vec2 v; void main(){ v = vec2(gl_VertexID & 1, gl_VertexID >> 1); gl_Position = vec4(v * 2. - 1., 1., 1.); }`;
const BFS = `#version 300 es
precision mediump float; in vec2 v; out vec4 o; uniform vec3 uA, uB; void main(){ o = vec4(mix(uB, uA, smoothstep(0., 1., v.y)), 1.); }`;

const STRIDE = 21, SHADOW = 2048;

export function createRenderer(canvas, { dpr = 2 } = {}) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const geos = new Map(), texs = new Map(), vivants = new Set(); let rangRes = 0; // vivants : ce qui occupe la carte graphique, dans l'ordre d'envoi
  let prog, sprog, bprog, ibuf, sfb, stex, gen = 0, lost = false;
  let W = 1, H = 1, stack = [ID], solid = new Map(), clear = [], view = null, VP = ID;

  function compile(vs, fs) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) console.warn('[duo] 3D :', gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p);
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  function init() {
    gen++;
    prog = compile(VS, FS); sprog = compile(SVS, SFS); bprog = compile(BVS, BFS);
    ibuf = gl.createBuffer();
    stex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, stex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SHADOW, SHADOW, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    sfb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, sfb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, stex, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  const onLost = e => { e.preventDefault(); lost = true; }, onBack = () => { lost = false; init(); };
  canvas.addEventListener('webglcontextlost', onLost); canvas.addEventListener('webglcontextrestored', onBack);
  init();

  /* ---- ressources envoyées à la carte au premier usage (et de nouveau si le téléphone a coupé la 3D) */
  function ready(g) {
    if (g.gen === gen) return g;
    g.gen = gen; g.src ||= g.make(); g.bufs = []; g.oct = 0; g.rang = ++rangRes; vivants.add(g);
    g.vao = gl.createVertexArray(); gl.bindVertexArray(g.vao);
    const neuf = o => { const b = gl.createBuffer(); g.bufs.push(b); g.oct += o; return b; };
    const buf = (loc, data, n) => { gl.bindBuffer(gl.ARRAY_BUFFER, neuf(data.length * 4)); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 0, 0); };
    const s = g.src;
    buf(0, s.pos, 3); buf(1, s.nor, 3); buf(2, s.uv?.length ? s.uv : new Array(s.pos.length / 3 * 2).fill(0), 2);
    if (s.col?.length) buf(9, s.col, 3);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, neuf(s.idx.length * 2)); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(s.idx), gl.STATIC_DRAW);
    g.n = s.idx.length;
    gl.bindBuffer(gl.ARRAY_BUFFER, ibuf);
    for (let i = 0; i < 6; i++) { const l = 3 + i; gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); }
    gl.bindVertexArray(null);
    return g;
  }
  function readyTex(t) {
    if (t.gen === gen) return t;
    t.gen = gen; t.oct = Math.round(t.cv.width * t.cv.height * 16 / 3); t.rang = ++rangRes; vivants.add(t); t.id = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t.id);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, t.cv);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  const geo = (key, make) => { let g = geos.get(key); if (!g) geos.set(key, g = { key, make, gen: -1 }); return g; };
  function texture(key, w, h, draw) {
    let t = texs.get(key);
    if (!t) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h); texs.set(key, t = { key, cv, gen: -1, ar: w / h }); }
    return t;
  }

  /** Libère tout ce qui a été envoyé à la carte graphique depuis `m = marque()`. À appeler entre deux images. Une forme ou une texture encore gardée par un module revient toute seule à son prochain dessin. */
  function libere(m) {
    let n = 0; gl.bindVertexArray(null);
    for (const x of vivants) if (x.rang > m) {
      if (x.gen === gen) { if (x.cv) gl.deleteTexture(x.id); else { gl.deleteVertexArray(x.vao); for (const b of x.bufs) gl.deleteBuffer(b); } }
      x.gen = -1; vivants.delete(x); n++;
      if (x.cv) { if (texs.get(x.key) === x) texs.delete(x.key); } else if (x.make) x.src = null;
    }
    return n;
  }
  const poids = () => { const o = { tex: 0, texMo: 0, geo: 0, geoMo: 0 }; for (const x of vivants) { const k = x.cv ? 'tex' : 'geo'; o[k]++; o[k + 'Mo'] += x.oct / 1048576; } return o; };

  /* ---- dessin */
  const inst = (list, m, c, a, g) => { for (let i = 0; i < 16; i++) list.push(m[i]); list.push(c[0], c[1], c[2], a, g); };
  const depthOf = m => { const e = R.cam.pos; return (m[12] - e[0]) ** 2 + (m[13] - e[1]) ** 2 + (m[14] - e[2]) ** 2; };
  function draw(g, o = {}) {
    const m = mul(stack[stack.length - 1], trs(o.p, o.r, o.s)), c = rgb(o.c), a = o.a ?? 1;
    if (a <= 0) return;
    if (a < 1) { clear.push({ g, t: null, m, c, a, glow: o.water ? -1 : o.glow || 0, d: depthOf(m) - (o.bias || 0) }); return; }
    const k = g.key + (o.shadow === false ? '-' : ''); let b = solid.get(k);
    if (!b) solid.set(k, b = { g, sh: o.shadow !== false, d: [] });
    inst(b.d, m, c, 1, o.water ? -1 : o.glow || 0);
  }
  function sprite(t, o = {}) {
    const top = stack[stack.length - 1], p = o.p || [0, 0, 0], s = o.s ?? 1, w = s * t.ar;
    let m;
    if (o.flat) m = mul(top, trs(p, o.flat, [w, s, 1]));
    else {
      const q = [0, 1, 2].map(i => top[i] * p[0] + top[4 + i] * p[1] + top[8 + i] * p[2] + top[12 + i]), k = Math.hypot(top[4], top[5], top[6]);
      let { x, y, z } = view; if (o.up) { y = [0, 1, 0]; z = norm(cross(x, y)); }
      const co = Math.cos(o.rot || 0), si = Math.sin(o.rot || 0), X = [0, 1, 2].map(i => (x[i] * co + y[i] * si) * w * k), Y = [0, 1, 2].map(i => (y[i] * co - x[i] * si) * s * k);
      m = [...X, 0, ...Y, 0, ...z, 0, ...q, 1];
    }
    clear.push({ g: R.quad, t, m, c: rgb(o.c), a: o.a ?? 1, glow: 1, d: depthOf(m) - (o.bias || 0) });
  }
  function begin() {
    const k = Math.min(dpr, devicePixelRatio || 1), cw = canvas.clientWidth || 1, ch = canvas.clientHeight || 1;
    const w = Math.max(1, Math.round(cw * k)), h = Math.max(1, Math.round(ch * k));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    W = cw; H = ch; stack = [ID]; solid = new Map(); clear = [];
    view = lookAt(R.cam.pos, R.cam.look);
    const f = 1 / Math.tan((R.cam.fov || 50) * Math.PI / 360), n = R.cam.near || .1, fa = R.cam.far || 300;
    VP = mul([f * H / W, 0, 0, 0, 0, f, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, 2 * fa * n / (n - fa), 0], view.m);
  }
  function put(g, data, count, u) {
    ready(g); gl.bindVertexArray(g.vao); gl.bindBuffer(gl.ARRAY_BUFFER, ibuf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 4; i++) gl.vertexAttribPointer(3 + i, 4, gl.FLOAT, false, STRIDE * 4, i * 16);
    gl.vertexAttribPointer(7, 4, gl.FLOAT, false, STRIDE * 4, 64); gl.vertexAttribPointer(8, 1, gl.FLOAT, false, STRIDE * 4, 80);
    gl.drawElementsInstanced(gl.TRIANGLES, g.n, gl.UNSIGNED_SHORT, 0, count);
  }
  function end() {
    if (lost || gl.isContextLost()) return;
    const E = R.env, dir = norm(E.dir), sz = E.shadow || 0;
    const packs = [...solid.values()].map(b => ({ ...b, f: new Float32Array(b.d), n: b.d.length / STRIDE }));
    let SM = ID;
    if (sz) {
      const at = E.at || R.cam.look, far = sz * 4, v = lookAt([at[0] + dir[0] * sz * 2, at[1] + dir[1] * sz * 2, at[2] + dir[2] * sz * 2], at);
      SM = mul([1 / sz, 0, 0, 0, 0, 1 / sz, 0, 0, 0, 0, -2 / far, 0, 0, 0, -1, 1], v.m);
      gl.bindFramebuffer(gl.FRAMEBUFFER, sfb); gl.viewport(0, 0, SHADOW, SHADOW); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(sprog.p); gl.uniformMatrix4fv(sprog.u.uSM, false, SM);
      for (const b of packs) if (b.sh) put(b.g, b.f, b.n);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.viewport(0, 0, canvas.width, canvas.height); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST); gl.useProgram(bprog.p); gl.uniform3fv(bprog.u.uA, rgb(E.bg[0])); gl.uniform3fv(bprog.u.uB, rgb(E.bg[1])); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.vertexAttrib3f(9, 1, 1, 1);
    const u = prog.u; gl.useProgram(prog.p); gl.uniform1f(u.uT, performance.now() / 1000 % 3600);
    gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uSM, false, SM);
    gl.uniform3fv(u.uEye, R.cam.pos); gl.uniform3fv(u.uDir, dir);
    for (const [n, k] of [['uSun', 'sun'], ['uSky', 'sky'], ['uGround', 'ground'], ['uFog', 'fog']]) gl.uniform3fv(u[n], rgb(E[k]));
    gl.uniform2f(u.uNF, E.near, E.far); gl.uniform1f(u.uSh, sz ? 1 : 0); gl.uniform1i(u.uTex, 0); gl.uniform1i(u.uShadow, 1);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, stex); gl.activeTexture(gl.TEXTURE0);
    const blank = readyTex(texture('·', 1, 1, () => {})); gl.bindTexture(gl.TEXTURE_2D, blank.id);
    gl.uniform1f(u.uUse, 0);
    for (const b of packs) put(b.g, b.f, b.n);
    if (clear.length) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      clear.sort((a, b) => b.d - a.d);
      for (let i = 0; i < clear.length;) {
        const { g, t } = clear[i], d = []; let n = 0;
        for (; i < clear.length && clear[i].g === g && clear[i].t === t; i++, n++) inst(d, clear[i].m, clear[i].c, clear[i].a, clear[i].glow);
        gl.uniform1f(u.uUse, t ? 1 : 0); if (t) gl.bindTexture(gl.TEXTURE_2D, readyTex(t).id);
        put(g, new Float32Array(d), n);
      }
      gl.depthMask(true);
    }
    gl.bindVertexArray(null);
  }

  /** Réunit plusieurs dessins fixes en une seule forme, couleurs comprises. */
  const bake = (key, fn) => geo('bk' + key, () => {
    const o = { pos: [], nor: [], idx: [], col: [] }, st = [ID];
    fn({ ...R, push(x) { st.push(mul(st[st.length - 1], trs(x.p, x.r, x.s))); }, pop() { if (st.length > 1) st.pop(); }, sprite() {},
      draw(g, x = {}) {
        const m = mul(st[st.length - 1], trs(x.p, x.r, x.s)), c = rgb(x.c), s = g.src ||= g.make(), b = o.pos.length / 3, q = [0, 1, 2].map(i => m[i * 4] ** 2 + m[i * 4 + 1] ** 2 + m[i * 4 + 2] ** 2 || 1e-9);
        for (let i = 0; i < s.pos.length; i += 3) {
          const p = [s.pos[i], s.pos[i + 1], s.pos[i + 2]], n = [s.nor[i] / q[0], s.nor[i + 1] / q[1], s.nor[i + 2] / q[2]];
          for (let k = 0; k < 3; k++) o.pos.push(m[k] * p[0] + m[4 + k] * p[1] + m[8 + k] * p[2] + m[12 + k]);
          o.nor.push(...norm([0, 1, 2].map(k => m[k] * n[0] + m[4 + k] * n[1] + m[8 + k] * n[2])));
          for (let k = 0; k < 3; k++) o.col.push(c[k] * (s.col?.length ? s.col[i + k] : 1));
        }
        for (const i of s.idx) o.idx.push(b + i);
      } });
    if (o.pos.length / 3 > 65535) console.warn('[duo] 3D : forme trop grande', key, o.pos.length / 3);
    return o;
  });
  const R = {
    gl, cam: { pos: [0, 8, 10], look: [0, 0, 0], fov: 50 },
    env: { sky: [.62, .66, .85], ground: [.34, .28, .42], sun: [.62, .56, .46], dir: [.45, 1, .55], fog: '#8fd3ff', near: 40, far: 120, bg: ['#5bb8ff', '#d9f1ff'], shadow: 14 },
    begin, end, draw, sprite, texture, geo, bake, marque: () => rangRes, libere, poids,
    grid: (w, d, n) => geo(`gr${w},${d},${n}`, () => { const b = builder(); for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { b.v([(i / n - .5) * w, 0, (j / n - .5) * d], [0, 1, 0], [i / n, j / n]); if (i && j) { const p = j * (n + 1) + i; b.idx.push(p - n - 2, p - 1, p, p - n - 2, p, p - n - 1); } } return b; }),
    push(o) { stack.push(mul(stack[stack.length - 1], trs(o.p, o.r, o.s))); }, pop() { if (stack.length > 1) stack.pop(); },
    rbox: (w, h, d, r) => geo(`rb${w},${h},${d},${r}`, () => rbox(w, h, d, Math.min(r, w / 2, h / 2, d / 2))),
    extrude: (key, pts, d, dome) => geo('ex' + key, () => extrude(pts, d, dome)),
    emoji: e => texture('e' + e, 160, 160, x => { x.font = '124px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e, 80, 88); }),
    text(s, { color = '#fff', stroke = '#1b1030', weight = 900 } = {}) {
      const font = `${weight} 84px -apple-system,"Segoe UI",Roboto,sans-serif`, m = document.createElement('canvas').getContext('2d'); m.font = font;
      return texture(`t${s}|${color}|${stroke}`, Math.ceil(m.measureText(s).width) + 36, 116, (x, w) => { x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; if (stroke) { x.lineWidth = 16; x.strokeStyle = stroke; x.strokeText(s, w / 2, 60); } x.fillStyle = color; x.fillText(s, w / 2, 60); });
    },
    project(p) { const w = VP[3] * p[0] + VP[7] * p[1] + VP[11] * p[2] + VP[15], q = i => (VP[i] * p[0] + VP[4 + i] * p[1] + VP[8 + i] * p[2] + VP[12 + i]) / w; return { x: (q(0) + 1) / 2 * W, y: (1 - q(1)) / 2 * H, ok: w > 0 }; },
    pick(x, y, h = 0) {
      if (!view) return null;
      const t = Math.tan((R.cam.fov || 50) * Math.PI / 360), a = (x / W * 2 - 1) * t * W / H, b = (1 - y / H * 2) * t, e = R.cam.pos;
      const d = [0, 1, 2].map(i => view.x[i] * a + view.y[i] * b - view.z[i]), k = (h - e[1]) / d[1];
      return k > 0 && isFinite(k) ? [e[0] + d[0] * k, h, e[2] + d[2] * k] : null;
    },
    get size() { return { w: W, h: H }; },
    dispose() { canvas.removeEventListener('webglcontextlost', onLost); canvas.removeEventListener('webglcontextrestored', onBack); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
  for (const k of Object.keys(G)) R[k] = geo(k, G[k]);
  return R;
}

/* ================================================================ personnage */
export const TEAM = { a: { c: '#7c5cff', l: '#b7a4ff', d: '#4a2fd0' }, b: { c: '#ff5c8a', l: '#ffb08f', d: '#d02f62' }, c: { c: '#14b8a6', l: '#99f0e0', d: '#0b7a70' }, d: { c: '#f59e0b', l: '#ffe08a', d: '#b45f06' } }; // c et d : robots de la Duo Party
/** Personnages choisis (Duo Party) : skin[w] = (R, o) => … remplace le bonhomme partout, mini-jeux compris. À vider à la fermeture. */
export const skin = {};
/**
 * Petit bonhomme d'environ 1,7 de haut, pieds à y = 0, qui regarde vers +z quand ry = 0.
 *   p position · ry direction · w 'a' | 'b' (couleur) · face texture de la tête (stage.face(w))
 *   run 0..1 (amplitude de la course) · ph phase de course (radians, avance avec la distance) · t temps en s (respiration)
 *   pose 'up' (bras en l'air) | 'fall' (moulinets) | 'slide' (allongé) · sq écrasement (1 = normal) · s taille · tilt [rx, rz] · a opacité
 */
export function drawPerso(R, o) {
  if (skin[o.w]) return skin[o.w](R, o);
  const T = TEAM[o.w] || TEAM.a, run = o.run || 0, ph = o.ph || 0, t = o.t || 0, sq = o.sq || 1, a = o.a ?? 1;
  const sw = Math.sin(ph) * run, bob = Math.abs(Math.cos(ph)) * .08 * run + Math.sin(t * 3) * .015;
  const tilt = o.tilt || [0, 0], slide = o.pose === 'slide';
  R.push({ p: o.p, r: [slide ? -1.15 : tilt[0] + run * .16, o.ry || 0, tilt[1]], s: [(o.s || 1) / Math.sqrt(sq), (o.s || 1) * sq, (o.s || 1) / Math.sqrt(sq)] });
  for (const k of [-1, 1]) { // jambes et pieds
    const g = sw * k, lift = Math.max(0, g) * .22;
    R.draw(R.ball, { p: [.17 * k, .1 + lift, .05 + g * .32], s: [.24, .2, .36], c: T.d, a });
    R.draw(R.cyl, { p: [.16 * k, .26 + lift / 2, g * .16], r: [-g * .7, 0, 0], s: [.15, .32, .15], c: T.d, a });
  }
  R.draw(R.ball, { p: [0, .58 + bob, 0], s: [.66, .7, .56], c: T.c, a });
  R.draw(R.ball, { p: [0, .54 + bob, .1], s: [.44, .5, .42], c: T.l, a });
  for (const k of [-1, 1]) { // bras
    const up = o.pose === 'up' ? 2.6 + Math.sin(t * 9 + k) * .25 : o.pose === 'fall' ? 1.6 + Math.sin(t * 22 + k * 2) * .9 : 0;
    const rx = -sw * k * -1.1 - (up ? up : 0);
    R.push({ p: [.34 * k, .74 + bob, 0], r: [rx, 0, .35 * k] });
    R.draw(R.cyl, { p: [0, -.16, 0], s: [.13, .32, .13], c: T.c, a });
    R.draw(R.ball, { p: [0, -.36, 0], s: .2, c: '#fff4e6', a });
    R.pop();
  }
  R.pop();
  if (o.face) { // la tête : l'avatar de la personne, toujours tourné vers nous
    const s = o.s || 1, y = slide ? .55 : 1.3 * sq + bob, back = slide ? -.75 : tilt[0] * 1.1;
    R.sprite(o.face, { p: [o.p[0] + Math.sin(o.ry || 0) * back * s - Math.cos(o.ry || 0) * tilt[1] * 1.1 * s, o.p[1] + y * s, o.p[2] + Math.cos(o.ry || 0) * back * s + Math.sin(o.ry || 0) * tilt[1] * 1.1 * s], s: .92 * s, a, rot: Math.cos(o.ry || 0) * tilt[1] + sw * .08, bias: .4 });
  }
}
