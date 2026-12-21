// questions.js — la question du jour. Une par jour à partir de LAUNCH, dans l'ordre, puis on recommence.
// Pour en ajouter : toujours À LA FIN, pour ne pas décaler les questions déjà posées.
export const LAUNCH = '2026-12-21';
export const QUESTIONS = `
Quel est ton tout premier souvenir de nous deux ?
Tu préfères : ne plus jamais manger de fromage ou ne plus jamais manger de chocolat ?
Si on partait demain matin, tout payé, on irait où ?
Quelle est la chose la plus bizarre que je fais sans m'en rendre compte ?
Quel plat pourrais-tu manger tous les jours pendant un an ?
Si notre couple était un film, quel serait son titre ?
Quel est mon super-pouvoir, selon toi ?
Quel a été notre pire repas ensemble ?
Tu préfères : pouvoir voler ou être invisible ?
Qu'est-ce qui t'a fait craquer chez moi en premier ?
Quelle chanson te fait immédiatement penser à nous ?
Si on ouvrait un restaurant, il s'appellerait comment ?
Quelle est la plus grosse honte de ta vie ?
Quel petit geste de ma part te rend heureux à tous les coups ?
On gagne un million ce soir : on fait quoi demain matin ?
Quel animal me ressemble le plus, et pourquoi ?
Quel talent inutile possèdes-tu ?
Où est-ce que tu nous vois dans dix ans ?
Quelle odeur te rappelle ton enfance ?
Tu préfères : trois heures de retard ou trois heures d'avance, toute ta vie ?
Quel est le meilleur cadeau que je t'ai fait ?
Quelle est ta théorie la plus farfelue ?
Si tu pouvais dîner avec une personne célèbre, ce serait qui ?
Qui de nous deux survivrait le plus longtemps à une invasion de zombies ?
Quel moment aimerais-tu revivre exactement à l'identique ?
Quelle est la règle la plus importante de notre maison ?
Quel était ton surnom quand tu étais petit·e ?
Quel vêtement à moi rêves-tu secrètement de jeter ?
Quelle est la dernière chose qui t'a fait pleurer de rire ?
Si on adoptait un animal ridicule, ce serait lequel ?
Quel est ton plaisir coupable absolu ?
Qu'est-ce que tu as pensé la première fois que tu m'as vu·e ?
Tu préfères : vivre sans musique ou vivre sans séries ?
Quel voyage t'a le plus marqué ?
Quelle phrase est-ce que je répète beaucoup trop souvent ?
Si tu devais me décrire en trois mots ?
Quel métier voulais-tu faire à huit ans ?
Quelle est ta plus grande fierté cette année ?
On échange nos corps pendant 24 h : tu fais quoi en premier ?
Quel est ton endroit préféré dans notre maison ?
Quelle appli devrais-tu supprimer de ton téléphone ?
Quel serait notre cri de guerre ?
Qu'est-ce que tu n'as jamais osé me demander ?
Quel est le meilleur petit-déjeuner du monde ?
Tu préfères : toujours avoir trop chaud ou toujours avoir trop froid ?
Quelle qualité de moi voudrais-tu avoir ?
Quel film peux-tu revoir à l'infini ?
Quel est ton souvenir de vacances le plus drôle ?
Si tu étais un légume, tu serais lequel ?
Qu'est-ce qui te manque le plus quand je ne suis pas là ?
Quelle est la pire coupe de cheveux que tu aies eue ?
Quelle tradition devrait-on inventer rien que pour nous ?
Quel objet sauverais-tu en premier d'un incendie ?
Quel est le mensonge le plus nul que tu m'aies raconté ?
Quelle saison nous ressemble le plus ?
Quel était ton prof préféré, et pourquoi ?
Si tu pouvais apprendre une langue en une nuit, laquelle ?
Quelle est la chose la plus romantique qu'on ait faite ?
Quel aliment est totalement surcoté ?
Tu préfères : lire dans mes pensées ou que je lise dans les tiennes ?
De quoi avais-tu peur quand tu étais enfant ?
Quel est notre meilleur fou rire ?
Quel super-héros ferait un colocataire insupportable ?
Quelle corvée ferais-tu à vie si je faisais toutes les autres ?
Quelle est la première chose que tu remarques chez quelqu'un ?
Quel compliment t'a le plus touché ?
Si notre histoire était un livre, comment s'appellerait le chapitre actuel ?
Quelle bêtise d'enfant tes parents ignorent-ils encore ?
Quel est ton moment préféré de la journée ?
Quelle célébrité jouerait mon rôle dans notre film ?
Qu'est-ce qu'on devrait faire plus souvent tous les deux ?
Tu préfères : ne plus jamais faire la queue ou ne plus jamais être dans les bouchons ?
Quel est le plat que je cuisine le mieux ?
Quelle est ta chanson honteuse sous la douche ?
Quel conseil donnerais-tu à toi-même à quinze ans ?
Quel est le détail de mon visage que tu préfères ?
Si on devait vivre un an à l'étranger, où irait-on ?
Quelle est la chose la plus chère que tu aies cassée ?
Quel emoji me résume le mieux ?
À quel moment as-tu su que tu m'aimais ?
Quelle invention devrait absolument exister ?
Qui de nous deux est le plus têtu ? Une preuve ?
Quel est ton jeu de société préféré ?
Quel rêve bizarre n'as-tu jamais oublié ?
Qu'est-ce qui te détend en moins de cinq minutes ?
Tu préfères : une maison à la mer ou un chalet à la montagne ?
Quelle est la meilleure décision qu'on ait prise ensemble ?
Quel est le pire film que tu aies vu en entier ?
Si tu avais un food truck, tu vendrais quoi ?
Quel mot t'énerve sans raison ?
Quelle habitude de moi te fait sourire ?
Quel est le plus beau coucher de soleil que tu aies vu ?
Quelle question devrait-on interdire à table ?
Tu as une heure de plus par jour : tu en fais quoi ?
Quel personnage de dessin animé étais-tu, enfant ?
Quelle est la chose la plus gentille qu'un inconnu ait faite pour toi ?
Quelle danse devrait-on apprendre ensemble ?
Quel est ton pire souvenir de camping, ou pourquoi refuses-tu d'en faire ?
Qu'est-ce que nos amis disent de nous dans notre dos ?
Tu préfères : parler à tous les animaux ou parler toutes les langues ?
Quelle photo de nous est ta préférée ?
Quel est ton snack de minuit idéal ?
Quelle est la dispute la plus ridicule qu'on ait eue ?
Si je disparaissais une journée, comment me retrouverais-tu ?
Quel est le premier concert que tu as vu ?
Pour quoi es-tu reconnaissant·e aujourd'hui ?
Quel serait ton nom de scène ?
Quelle est ta place idéale dans l'avion ou le train ?
Quel cadeau t'a le plus déçu, sans que tu le dises ?
Qu'est-ce que je fais mieux que personne ?
Quelle époque aimerais-tu visiter pendant une journée ?
Quel est ton bruit préféré ?
Tu préfères : un week-end de grasse matinée ou un week-end d'aventure ?
Quel est le meilleur conseil que tes parents t'aient donné ?
Quelle série devrait-on commencer ensemble ?
Quel est le truc le plus étrange que tu aies mangé ?
Si on avait un blason, on y verrait quoi ?
Quelle partie du ménage est secrètement satisfaisante ?
Quand as-tu été le plus fier ou la plus fière de moi ?
Quel est ton plus vieux vêtement encore porté ?
Quelle chose simple te rend ridiculement heureux ou heureuse ?
Tu préfères : perdre ton téléphone ou perdre tes clés ?
Quel pays te fait rêver sans que tu saches pourquoi ?
Quel était ton jouet préféré ?
De quoi pourrais-tu parler pendant une heure sans préparation ?
Quel est notre meilleur souvenir sous la pluie ?
Quelle est la chose la plus courageuse que tu aies faite ?
Si tu écrivais un livre, il parlerait de quoi ?
Quel surnom ne veux-tu surtout pas que je te donne ?
Quelle boisson te représente ?
Qu'est-ce qu'on a de la chance d'avoir ?
Quel sport serait le plus drôle à nous regarder faire ?
Quel est ton réveil idéal ?
Quelle star de ton adolescence avais-tu en poster ?
Tu préfères : manger salé toute ta vie ou sucré toute ta vie ?
Quel est le plus long trajet que tu ferais pour me voir ?
Quelle petite chose de la semaine t'a fait du bien ?
Quel objet inutile refuses-tu de jeter ?
Quel est ton souvenir préféré avec tes grands-parents ?
Si nos téléphones pouvaient parler, que diraient-ils de nous ?
Quelle est ta pizza parfaite ?
Qu'est-ce qui a changé en toi depuis qu'on est ensemble ?
Quel est le pire cadeau à offrir à un couple ?
Quelle est la meilleure blague que tu connaisses ?
Quel serait le menu de notre dîner parfait ?
Tu préfères : revivre ton adolescence ou sauter directement à la retraite ?
Quel moment de notre premier rendez-vous retiens-tu ?
Quelle phobie idiote as-tu ?
Quelle chose devrait-on réparer depuis des mois ?
Quel est le plus beau mot de la langue française ?
Qu'est-ce qui te fait te sentir aimé·e ?
Quelle est la pire musique à mettre en voiture ?
Si tu pouvais avoir la réponse à une seule question, laquelle ?
Quel plat de ton enfance te manque ?
Quelle est ta meilleure imitation ?
Quel endroit de notre ville devrait-on enfin visiter ?
Tu préfères : dix ans sans vacances ou dix ans sans week-end ?
Quelle est la chose que tu fais quand personne ne regarde ?
Quel est le secret d'un couple qui dure ?
Quel personnage de série me ressemble ?
Quel est le plus gros risque que tu aies pris ?
Combien d'enfants de six ans pourrais-tu battre à la course ?
Quel est le plus joli endroit où on s'est embrassés ?
Quel mois de l'année pourrait-on supprimer ?
Quelle matière détestais-tu à l'école ?
Quel défi pourrait-on se lancer ce mois-ci ?
Quelle est ta meilleure excuse pour annuler une soirée ?
Qu'est-ce que tu admires chez ma famille ?
Quel serait ton dernier repas ?
Tu préfères : toujours dire la vérité ou toujours croire ce qu'on te dit ?
Quel cours aimerais-tu suivre juste pour le plaisir ?
Quel est ton pire achat ?
Quelle est notre plus grande victoire d'équipe ?
Quel est ton parfum de glace, et que dit-il de toi ?
Quelle publicité connais-tu encore par cœur ?
Quel est le meilleur moment de notre semaine ordinaire ?
Si tu étais maire une journée, tu changerais quoi ?
Quelle superstition as-tu, même si tu le nies ?
Quel est le message de moi que tu as gardé ?
Quel accent te fait rire ?
Quel est ton rapport aux chaussettes dépareillées ?
Qu'aimerais-tu qu'on fasse pour notre prochain anniversaire ?
Tu préfères : te battre contre un canard géant ou contre cent petits chevaux ?
Quelle personne as-tu perdue de vue et aimerais-tu revoir ?
Quel est le plus beau village que tu connaisses ?
Quel est mon pire défaut… mais mignon ?
Quelle est ta technique pour t'endormir ?
Quel objet nous représenterait dans un musée ?
Quelle fête aimerais-tu organiser ?
Quel est le premier truc que tu fais en rentrant à la maison ?
De quel souvenir ris-tu encore tout·e seul·e ?
Si on avait un bateau, comment s'appellerait-il ?
Quelle leçon as-tu apprise à la dure ?
Tu préfères : vivre dans un château hanté ou dans une cabane parfaite ?
Quel est ton légume ennemi ?
Qu'est-ce qui te rend jaloux ou jalouse, même un tout petit peu ?
Quelle est la dernière chose que tu as apprise ?
Quel parc d'attractions ou manège te terrifie ?
Comment aimerais-tu qu'on passe un dimanche parfait ?
Quel est le plus grand luxe, pour toi ?
Quelle est ta phrase préférée d'un film ?
Quel est le pire surnom amoureux du monde ?
Qu'est-ce que tu voudrais que je comprenne mieux chez toi ?
Quel plat rates-tu à chaque fois ?
Quel jeu télévisé gagnerait-on à deux ?
Quelle est ta plus grande peur pour nous, et comment la rassurer ?
Tu préfères : un robot qui cuisine ou un robot qui range ?
Quelle est ta plus belle rencontre par hasard ?
Quel tatouage ne ferais-tu jamais ?
Quel est le truc le plus adulte que tu aies fait récemment ?
Quelle chanson aimerais-tu à notre fête ?
Quel animal serait le plus effrayant s'il était géant ?
Quel était ton rêve il y a dix ans ? Et aujourd'hui ?
Quel plat ferais-tu goûter à un extraterrestre ?
Quelle est la chose la plus drôle que tu aies vue dans la rue ?
Quand t'es-tu senti·e le plus en sécurité avec moi ?
Quelle est ta position de sommeil la plus ridicule ?
Quelle appli rêverais-tu de créer ?
Quel moment de ta journée aimerais-tu partager avec moi ?
Tu préfères : ne jamais vieillir physiquement ou ne jamais vieillir mentalement ?
Quel est le meilleur sandwich de ta vie ?
Quel personnage historique ferait un super voisin ?
Quelle est la plus belle chose que je t'aie dite ?
Quel réflexe as-tu hérité de tes parents ?
Quelle est la prochaine chose qu'on devrait fêter ?
Quelle question détestes-tu qu'on te pose ?
Si nous étions un duo célèbre, lequel ?
Quel est ton record personnel le plus idiot ?
Qu'est-ce qui te donne de l'énergie en ce moment ?
Quel est le pire endroit pour une demande en mariage ?
Quelle recette devrait-on réussir ensemble ?
Quel est le plus vieux souvenir dont tu te souviennes ?
Tu préfères : que ta vie soit filmée ou que tes pensées soient sous-titrées ?
Quel livre t'a marqué ?
Quel est ton meilleur souvenir de Noël ?
Qu'est-ce qui m'énerve chez toi, selon toi ?
Quel bruit de moi reconnaîtrais-tu entre mille ?
Quel est le plus beau cadeau fait main que tu aies reçu ?
Quelle est ta stratégie au Monopoly ?
Quel endroit te calme instantanément ?
Si on inversait nos métiers une journée, que se passerait-il ?
Quelle mode devrait revenir ?
Quel est le moment où on a formé la meilleure équipe ?
Quel est ton fruit préféré, et comment le manges-tu ?
Quelle chose aimerais-tu arrêter de repousser ?
Tu préfères : un mois sans téléphone ou un mois sans dessert ?
Quel est ton mot doux préféré ?
Quelle est la pire chose à dire à un premier rendez-vous ?
Quel film t'a fait le plus peur ?
Quel souvenir voudrais-tu encadrer ?
Quel est le plus grand mystère de notre maison ?
De quoi es-tu nostalgique ?
Quelle célébrité inviterais-tu à notre barbecue ?
Quelle est ta plus grande victoire contre la flemme ?
Qu'est-ce que tu aimes dans notre routine ?
Quel est le truc que tout le monde aime sauf toi ?
Quelle chose de ma vie d'avant aimerais-tu avoir vue ?
Quelle est ta meilleure trouvaille en brocante ou en soldes ?
Tu préfères : voyager dans le passé ou dans le futur ?
Quel est le plat le plus moche mais délicieux que tu connaisses ?
Quelle partie de ta journée est la plus sous-estimée ?
Quel message laisserais-tu dans une bouteille à la mer ?
Quel prénom aurais-tu aimé porter ?
Quand as-tu ri au pire moment possible ?
Qu'est-ce que je devrais m'autoriser à faire plus souvent ?
Quel est ton rituel secret avant une journée importante ?
Quelle est la plus belle maison que tu aies vue ?
Si on devait se déguiser à deux, en quoi ?
Quel aliment remplace un câlin ?
Quel est le trait de caractère que tu préfères chez toi ?
Quelle est la chose la plus bête sur laquelle tu as pleuré ?
Tu préfères : danser devant mille personnes ou chanter devant dix ?
Quel serait notre score au jeu des couples parfaits, sur dix ?
Quel moyen de transport te rend le plus heureux ou heureuse ?
Quel est l'endroit le plus insolite où tu aies dormi ?
Quelle promesse aimerais-tu qu'on se fasse ?
Quel est ton pire souvenir de sport à l'école ?
Quel sujet te met en colère en dix secondes ?
Quelle est ta définition d'une soirée réussie ?
Quel objet du quotidien mériterait un prix ?
Quelle question aimerais-tu que je te pose plus souvent ?
Quel serait ton pouvoir le plus nul mais pratique ?
Quel est le meilleur quartier de ta vie ?
Quelle est la dernière chose que tu as faite pour la première fois ?
Tu préfères : manger au resto tous les soirs ou avoir un chef à la maison ?
Quel était ton premier travail ?
Quel est le fou rire qu'on ne pourra jamais expliquer aux autres ?
Quelle plante serais-tu ?
Qu'est-ce qui te rend fier ou fière de nous ?
Quel gadget de film voudrais-tu avoir ?
Quelle est ta façon préférée de te réconcilier ?
Quel est le plus long silence gênant que tu aies vécu ?
Quelle ville pourrait être la nôtre dans une autre vie ?
Quel est ton fromage, et est-il négociable ?
Quel moment de cette année mérite un arrêt sur image ?
Quelle est la règle de conduite que tout le monde oublie ?
Quel personnage de conte serais-tu ?
Tu préfères : un feu de cheminée ou un ciel étoilé ?
De quoi as-tu besoin, là, maintenant ?
Quelle est la pire tenue que tu aies portée en public ?
Quel est ton meilleur souvenir d'été ?
Que dirait ton animal préféré s'il te voyait vivre ?
Quelle chose fais-tu en cachette pour me faire plaisir ?
Quel est le repas le plus cher que tu aies mangé, et le valait-il ?
Quel est le bruit le plus agaçant du monde ?
Quel projet à deux te fait le plus envie ?
Quel artiste pourrais-tu écouter toute une journée ?
Quelle bêtise ferait-on si on était sûrs de ne pas se faire prendre ?
Quel est ton coin de paradis ?
Quelle est la chose la plus tendre que j'aie faite sans le savoir ?
Tu préfères : savoir comment ou savoir quand tout va arriver ?
Quel est ton pire souvenir de coiffeur ?
Quelle lettre de l'alphabet est la plus sympathique ?
Quel est ton plus beau souvenir de neige ?
Quelle famille de série aimerais-tu rejoindre ?
Quelle est la meilleure façon de te remonter le moral ?
Quel est l'objet le plus vieux que tu possèdes ?
Quel plat est meilleur le lendemain ?
Que ferais-tu si tu te réveillais à ma place demain ?
Quel était ton jeu préféré dans la cour de récré ?
Quelle est la chose qu'on fait que les autres couples ne font pas ?
Quel monument construirait-on à notre gloire ?
Quel est ton talent en cuisine, même minuscule ?
Tu préfères : une surprise ou un plan parfait ?
Quel mot inventé devrait entrer au dictionnaire ?
Quelle est ta plus belle réussite dont personne ne parle ?
Quel vieux message de nous serait le plus drôle à relire ?
Quel est le plus beau trajet en voiture que tu aies fait ?
Quelle chose de ton enfance voudrais-tu me montrer ?
Quel est le pire parfum de chips ?
Quel est le meilleur moment pour un câlin ?
Si tu étais une météo aujourd'hui, laquelle ?
Quelle expression de tes parents utilises-tu maintenant ?
Quel serait ton rôle dans un braquage ? Et le mien ?
Quel souvenir de nous te fait encore rougir ?
Quelle chose gratuite te rend heureux ou heureuse ?
Tu préfères : ne plus jamais avoir sommeil ou ne plus jamais avoir faim ?
Quel est ton souvenir de fête le plus flou ?
Quel cadeau rêves-tu de recevoir sans jamais le dire ?
Quel est le son de ton enfance ?
Quel est notre endroit à nous ?
Quelle chose fais-tu exactement comme une grand-mère ou un grand-père ?
Quelle question poserais-tu à ton toi du futur ?
Quel est ton dessert de compétition ?
Dans quel domaine es-tu de mauvaise foi ?
Quel voisin de ta vie n'oublieras-tu jamais ?
Quelle aventure devrait-on vivre avant l'année prochaine ?
Quel est le plus beau regard que je t'aie lancé ?
Tu préfères : gagner toujours aux jeux ou avoir toujours une place de parking ?
Quel est ton meilleur souvenir avec un animal ?
Quelle est la chose la plus drôle dans notre maison ?
Quel serait le slogan de notre couple ?
Quel moment t'a fait grandir d'un coup ?
Quel est ton gâteau d'anniversaire idéal ?
Quelle vérité sur toi surprend toujours les gens ?
Qu'est-ce que tu ferais si tu n'avais peur de rien ?
Quel souvenir voudrais-tu créer avec moi cette année ?
Si on devait tout recommencer, que changerais-tu ? Et que garderais-tu ?
Quelle musique passerait à ton entrée dans une pièce ?
Quel est le pire conseil que tu aies suivi ?
Quelle odeur de notre maison préfères-tu ?
Quel est le plus petit truc qui peut gâcher ta matinée ?
Tu préfères : un seul très gros câlin ou cent petits bisous ?
Quelle est la chose que tu veux absolument m'apprendre ?
Quel jour de ta vie referais-tu, juste pour le savourer ?
Qu'est-ce que tu veux me dire aujourd'hui, sans raison ?
`.trim().split('\n').map(s => s.trim()).filter(Boolean);
