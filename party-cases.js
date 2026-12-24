// party-cases.js — les cartes de Duo Party, de la première version (95 cases) à la version courte (54 ou 55 cases, comme un plateau de jeu vidéo classique).
// Le décor et le tracé du chemin restent ceux des 95 points d'origine (« fins ») ; seuls certains points portent une vraie case. Les identifiants
// ne changent pas : un point sans case a `next: []` et `hors: 1`, et `via[i]` = les points traversés entre une case et sa i-ième suivante.
// Le monde est dessiné à l'échelle ECHELLE : la carte est plus petite, les personnages gardent leur taille.
export const ECHELLE = .72;
const fois = (p, k) => [p[0] * k, p[1] * k, p[2] * k];

/** Carte d'origine, au bon format : pour relire les parties commencées avant la version courte. */
export const ancienne = fin => ({ ...fin, nodes: fin.nodes.map(n => ({ ...n, p: fois(n.p, ECHELLE) })) });

/** `cases` = « rang:genre » séparés par des espaces ; genre « event.pont » = événement ; « * » = une étoile peut s'y poser. */
export function allege(fin, cases, textes = {}) {
  const K = new Map(cases.trim().split(/\s+/).map(x => { const [i, k] = x.split(':'); return [+i, k]; })), event = {}, etoiles = [], F = fin.nodes;
  const nodes = F.map(n => {
    const x = K.get(n.id), p = fois(n.p, ECHELLE); if (!x) return { id: n.id, p, next: [], k: 'pass', hors: 1 };
    if (x.endsWith('*')) etoiles.push(n.id); const [k, e] = x.replace('*', '').split('.'); if (e) event[n.id] = e;
    const via = n.next.map(q => { const l = []; while (!K.has(q)) { if (F[q].next.length !== 1) throw new Error('fourche sans case : ' + q); l.push(q); q = F[q].next[0]; } return [l, q]; });
    return { id: n.id, p, next: via.map(v => v[1]), via: via.map(v => v[0]), k };
  });
  return { ...fin, nodes, event, spots: { ...fin.spots, etoiles }, textes: { ...fin.textes, ...textes } };
}

/** Le décor `brut` (à l'échelle 1) vu à l'échelle du jeu : mêmes fonctions, positions du jeu. */
export function reduit(brut, plan, fin) {
  const E = ECHELLE, F = fin.nodes, N = plan.nodes, gros = p => fois(p, 1 / E), autour = (id, p) => p.map((v, i) => v + F[id].p[i] * (E - 1)); // même écart au centre de la case
  const cam = c => ({ ...c, pos: gros(c.pos), look: gros(c.look), near: (c.near || .5) / E, far: (c.far || 260) / E }), petit = v => ({ ...v, pos: fois(v.pos, E), look: fois(v.look, E) });
  const routes = new Map();
  function route(a, b) { // le trajet d'une case à la suivante, par tous les points du chemin → [[de, à, début, fin]…]
    const k = a + '|' + b; let r = routes.get(k); if (r) return r;
    const i = F[a].next.includes(b) ? -1 : N[a].next.indexOf(b), L = [a, ...(i < 0 ? [] : N[a].via[i]), b], d = L.slice(1).map((q, j) => Math.hypot(F[q].p[0] - F[L[j]].p[0], F[q].p[2] - F[L[j]].p[2]) || 1), T = d.reduce((x, y) => x + y, 0);
    let s = 0; r = d.map((x, j) => [L[j], L[j + 1], s / T, (s += x) / T]); routes.set(k, r); return r;
  }
  const dedans = (R, f) => { brut.camera(cam(R.cam)); R.push({ s: E }); try { f(); } finally { R.pop(); brut.camera(null); } };
  return {
    ...brut, nodes: N, spots: plan.spots, event: plan.event, name: plan.name, textes: plan.textes,
    view(id) { const v = brut.view(id); return { ...v, pos: autour(id, v.pos), look: autour(id, v.look) }; },
    vue: u => petit(brut.vue(u)),
    slots: (id, n) => brut.slots(id, n).map(p => autour(id, p)),
    cote(id) { const c = brut.cote(id); return { ...c, p: fois(c.p, E) }; },
    pas(a, b, u) { const r = route(a, b), s = r.find(x => u <= x[3]) || r[r.length - 1]; return fois(brut.pas(s[0], s[1], Math.max(0, Math.min(1, (u - s[2]) / (s[3] - s[2])))), E); },
    draw(R, o) { dedans(R, () => brut.draw(R, o)); const V = R.env; V.shadow *= E; V.at = fois(V.at, E); V.near *= E; V.far *= E; },
    playEvent(R, nom, u, i = {}) { dedans(R, () => brut.playEvent(R, nom, u, { ...i, ...(i.p ? { p: gros(i.p) } : {}), ...(i.to ? { to: gros(i.to) } : {}) })); },
  };
}
