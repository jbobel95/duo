// minis.js — les mini-jeux de la Duo Party. Chaque fichier mini-*.js en exporte plusieurs : { id, name, e, rule, d, create }.
//   id    identifiant court, jamais réutilisé · name, e (emoji), rule (consigne, 60 caractères au plus) · d durée maximale en secondes (15 à 40)
//   create(stage, { seed }) → game, l'objet attendu par stage.begin (duel.js), avec en plus :
//     score()  mon résultat à cet instant : un nombre, le plus grand gagne, calculé seulement avec ce que MOI j'ai fait ou subi
//     done()   vrai quand j'ai fini avant la fin du temps (éliminé, arrivé…)
//   create reçoit aussi `bots` : [{ w: 'c' | 'd', level: 0 facile | 1 moyen | 2 difficile }], vide sans robots
//   bot(seed, level, w) → { score, at(t) } : résultat d'un robot, fonction PURE de ses arguments (jamais de ce que font les humains),
//     dans la même unité que score() ; at(t) = son score affiché à l'instant t. Identique sur les deux téléphones.
//     label(n) facultatif : le score en clair (« 12 pièces », « 8,4 s »)
//   C'est la Duo Party qui ouvre l'écran, lance le mini-jeu, compte le temps, l'arrête et enregistre les deux scores.
import { MINIS as pluie } from './mini-pluie.js';
import { MINIS as sumo } from './mini-sumo.js';
import { MINIS as corde } from './mini-corde.js';
import { MINIS as compte } from './mini-compte.js';
import { MINIS as course } from './mini-course.js';
import { MINIS as adresse } from './mini-adresse.js';
import { MINIS as tete } from './mini-tete.js';
import { MINIS as face } from './mini-face.js';
export const MINIS = [...pluie, ...sumo, ...corde, ...compte, ...course, ...adresse, ...tete, ...face];
export const miniOf = id => MINIS.find(m => m.id === id);
