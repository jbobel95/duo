// mini-ciel.js — l'heure du jour d'un mini-jeu, tirée de la graine : la même partie n'a pas toujours la même lumière. Identique sur les deux téléphones.
import { rng } from './duel.js';
import { mix } from './gl3d.js';
const HEURES = [ // c, k : couleur mêlée au ciel et au lointain · sun, sky : lumière multipliée
  null, null, // une fois sur trois, la lumière d'origine
  { c: '#ff8fa8', k: .5, sun: [1.12, .88, .84], sky: [1.02, .92, 1] },   // lever du jour
  { c: '#ff9a3d', k: .5, sun: [1.2, .9, .62], sky: [1, .93, .9] },       // fin d'après-midi
  { c: '#2b1f78', k: .66, sun: [.66, .7, 1.02], sky: [.8, .84, 1.1] },   // nuit claire
  { c: '#7de0c8', k: .45, sun: [.95, 1.06, .95], sky: [.94, 1.04, 1] },  // après la pluie
];
export function teinte(env, seed) {
  const h = HEURES[Math.floor(rng(seed + '|ciel')() * HEURES.length)]; if (!h) return env;
  const m = (a, b) => a.map((x, i) => x * b[i]);
  return { ...env, sun: m(env.sun, h.sun), sky: m(env.sky, h.sky), fog: mix(env.fog, h.c, h.k), bg: env.bg.map(c => mix(c, h.c, h.k)) };
}
