// questions.js — la question du jour. Une par jour à partir de LAUNCH, dans l'ordre, puis on recommence.
// Pour en ajouter : toujours À LA FIN, pour ne pas décaler les questions déjà posées.
export const LAUNCH = '2026-12-21';
export const QUESTIONS = `
Quel est ton tout premier souvenir de nous deux ?
Quel est le plus gros mensonge que tu as raconté à tes parents ?
Si on partait demain matin, tout payé, on irait où ?
Quelle est la chose la plus bizarre que je fais sans m'en rendre compte ?
Quel plat pourrais-tu manger tous les jours pendant un an ?
Si notre couple était un film, quel serait son titre ?
Quel est mon super-pouvoir, selon toi ?
Quel a été notre pire repas ensemble ?
Quel bruit fais-tu sans t'en rendre compte ?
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
Quelle est la chose la plus chère que tu achèterais sans réfléchir ?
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
Quel est ton pire râteau ?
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
Quel est le truc le plus bizarre dans ton historique de recherche ?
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
Quelle règle absurde y avait-il chez toi quand tu étais enfant ?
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
Quel est le plus long moment que tu as passé sans prendre de douche ?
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
Quel serait le titre de ton autobiographie ?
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
Quel membre de nos familles gagnerait Koh-Lanta ?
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
Quelle est la pire idée que tu as trouvée géniale sur le moment ?
Quel est le meilleur conseil que tes parents t'aient donné ?
Quelle série devrait-on commencer ensemble ?
Quel est le truc le plus étrange que tu aies mangé ?
Si on avait un blason, on y verrait quoi ?
Quelle partie du ménage est secrètement satisfaisante ?
Quand as-tu été le plus fier ou la plus fière de moi ?
Quel est ton plus vieux vêtement encore porté ?
Quelle chose simple te rend ridiculement heureux ou heureuse ?
Si je devenais célèbre, ce serait pour quoi ?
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
Quel est le premier truc que tu ferais si tu étais invisible une heure ?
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
Quel compliment aimerais-tu entendre plus souvent ?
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
Quelle est ta plus grosse gaffe devant du monde ?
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
Quel est le plat que tu fais semblant d'aimer ?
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
Quelle loi totalement stupide ferais-tu voter ?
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
Quelle manie de moi ne voudrais-tu perdre pour rien au monde ?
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
Quel est le pire surnom qu'on t'a donné ?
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
Quelle question n'as-tu toujours pas osé poser à mes parents ?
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
Quel moment de nous deux raconterais-tu à nos petits-enfants ?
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
Quel moment de nous deux ne raconterais-tu surtout PAS à nos petits-enfants ?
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
Si on ouvrait un musée de nos objets inutiles, quelle serait la pièce maîtresse ?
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
Quelle est la dernière fois que tu as fait semblant de dormir ?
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
Quel est ton plan si on gagne un voyage pour ce soir ?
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
Quelle odeur de chez nous est la plus rassurante ?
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
Quel était ton pire job ou ta pire corvée ?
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
Quel est le truc que tu fais mieux que moi, et tu le sais ?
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
Quel petit bonheur t'a échappé cette semaine ?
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
Quelle serait notre épreuve olympique ?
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
À quel moment as-tu le plus eu envie de me faire un câlin sans le dire ?
Quelle est la chose que tu veux absolument m'apprendre ?
Quel jour de ta vie referais-tu, juste pour le savourer ?
Qu'est-ce que tu veux me dire aujourd'hui, sans raison ?
`.trim().split('\n').map(s => s.trim()).filter(Boolean);

// « Tu préfères… » du jour : même principe, un par jour à partir de PREF_LAUNCH. Une ligne = « premier choix | second choix ».
export const PREF_LAUNCH = '2026-12-23';
export const PREFS = `
Péter bruyamment toutes les minutes, mais gagner 5 millions par an | Gagner ce que tu gagnes maintenant, en silence
Avoir des doigts en saucisses | Avoir des dents en fromage
Rire comme une hyène à chaque enterrement | Pleurer à chaque anniversaire
Dormir chaque nuit avec un canard dans le lit | Prendre chaque douche avec ta belle-mère derrière la porte qui commente
Que tes parents lisent tous tes messages | Que ton patron voie tout ton historique de recherche
Transpirer de la mayonnaise | Pleurer du ketchup
10 000 € par mois, mais tu ne portes que des Crocs, même aux mariages | Ton salaire actuel et tes chaussures
Connaître la date de ta mort | Connaître la date de la mort de tous les autres
Avoir la voix de Donald Duck à vie | Marcher comme un crabe à vie
Ne plus jamais te brosser les dents | Ne plus jamais te laver les cheveux
Un million tout de suite, mais ta moitié choisit tous tes vêtements à vie | Rien, mais tu t'habilles comme tu veux
Roter à la fin de chaque phrase | Miauler avant chaque phrase
Avoir un pouce à la place du nez | Avoir un nez à la place du pouce
Être célèbre pour une vidéo ridicule | Que personne ne sache qui tu es, même pas tes voisins
Manger un cheveu dans chaque repas, sans jamais savoir à qui il est | Marcher dans une flaque en chaussettes chaque matin
Pouvoir voler, mais à 3 km/h | Être invisible, mais seulement quand personne ne regarde
Revivre la même journée parfaite pour toujours | Vivre une vie normale, avec ses mauvais jours
Un pet qui sent la rose, mais fait un bruit de trompette | Un pet silencieux, mais qui vide la pièce
Savoir tout ce que les gens pensent de toi | Ne jamais savoir ce que les gens pensent de toi
Que ton GPS te crie dessus | Que ton frigo te juge à voix haute
100 000 € cash, mais un escargot te suit pour te tuer, toute ta vie | Pas d'argent, pas d'escargot
Porter des chaussettes mouillées à vie | Avoir un petit caillou dans la chaussure à vie
Faire pipi un peu à chaque fois que tu ris | Hurler à chaque fois que tu éternues
Embrasser un inconnu qui vient de manger de l'ail | Lécher la barre du métro
Vivre 200 ans en solitaire | Vivre 60 ans avec les gens que tu aimes
Avoir une queue de chat qui montre tes émotions | Avoir des oreilles de lapin qui entendent tout
Manger uniquement des plats froids | Boire uniquement des boissons tièdes
Que ton ex soit ton voisin | Que ton ex soit ton patron
Gagner 300 € par jour, mais à la maison, sans sortir et sans téléphone | Travailler normalement, avec ton téléphone
Avoir le hoquet un jour sur deux | Avoir envie d'éternuer toute la journée, sans jamais y arriver
Te battre contre une oie en colère chaque matin | Te battre contre un gorille une fois par an
Savoir toujours quand on te ment | Pouvoir mentir sans jamais te faire prendre
Que tout ce que tu manges ait un goût de banane | Que tout ce que tu bois ait un goût de cornichon
Envoyer par erreur une photo gênante au groupe de famille | L'envoyer au groupe du boulot
Aller partout en tenue de gala | Aller partout en pyjama
Redevenir enfant avec tout ce que tu sais | Prendre 10 ans d'un coup, avec 10 millions
Avoir un seul sourcil géant | Ne plus avoir aucun poil sur tout le corps
Que ta chanson la plus détestée passe dès que tu entres quelque part | Que tout le monde t'applaudisse dès que tu sors des toilettes
Ne plus jamais faire l'amour | Ne plus jamais manger quelque chose de bon
Avoir des spaghettis à la place des cheveux | Avoir des boulettes à la place des pieds
Oublier ton prénom chaque matin | Oublier où tu habites chaque soir
Que ta moitié ronfle comme un tracteur | Que ta moitié parle en dormant et raconte tes secrets
Sauver ton chien | Sauver un inconnu
Danser à chaque fois qu'un téléphone sonne | Chanter tout ce que tu dis au téléphone
Un an sans sexe | Un an sans téléphone
Avoir toujours du papier toilette collé à la chaussure | Avoir toujours de la salade entre les dents
Gagner au loto, mais perdre tous tes souvenirs | Garder tes souvenirs, mais rester avec ton compte en banque
Avoir la peau qui change de couleur selon ton humeur | Avoir tes pensées affichées sur ton front
Manger une pizza à l'ananas chaque jour | Ne plus jamais manger de pizza
Que tes toilettes soient au milieu du salon | Que ton lit soit au milieu d'un rond-point
Pouvoir parler aux animaux, mais ils te détestent | Que tous les animaux t'adorent, mais te suivent partout
Une nuit dans un ascenseur en panne avec ton ex | Une nuit dans un ascenseur en panne avec quelqu'un qui a la gastro
Avoir raison tout le temps, mais personne ne te croit | Avoir tort tout le temps, mais tout le monde te croit
Une baffe surprise par jour | Une chatouille de 30 minutes par semaine
Avoir des genoux qui couinent à chaque pas | Avoir un ventre qui parle pendant les réunions
Être la personne la plus drôle du monde | Être la personne la plus intelligente du monde
Boire un verre de la sueur d'un sportif | Manger un sandwich trouvé dans le bus
Finir ta vie sur une île déserte avec ta belle-famille | La finir en ville, sans Internet
Que ta moitié ait accès à ton téléphone tous les jours | Avoir accès au sien, sans pouvoir lui dire ce que tu as vu
Avoir un clown muet qui te suit partout | Avoir une fanfare qui annonce chacune de tes arrivées
Vomir des paillettes | Faire caca des glaçons
Un travail que tu détestes à 10 000 € par mois | Le travail de tes rêves à 1 500 € par mois
Ne plus pouvoir fermer les portes | Ne plus pouvoir ouvrir les fenêtres
Avoir les bras deux fois trop longs | Avoir les jambes deux fois trop courtes
Un rhume permanent | Une gueule de bois tous les lundis
Remonter le temps, mais arriver à poil à chaque fois | Voir l'avenir, mais seulement les mauvaises nouvelles
Demander pardon à toutes les personnes à qui tu as fait du mal | Recevoir les excuses de toutes celles qui t'ont fait du mal
Avoir un nombril qui klaxonne quand on te fait un câlin | Avoir des fesses qui clignotent quand tu mens
Dormir 2 heures par nuit et péter la forme | Dormir 12 heures par nuit et faire des rêves incroyables
Vivre un mois dans un film d'horreur | Vivre un mois dans une télé-réalité
Que tout le monde entende ta musique dans tes écouteurs | Que tout le monde voie tes notes de téléphone
Manger une cuillère de piment pur | Boire un verre d'huile d'olive
Avoir un bébé qui parle comme un vieux de 80 ans | Avoir une grand-mère qui parle comme un ado
Que chaque compliment te fasse roter | Que chaque critique te fasse danser
Perdre l'odorat, mais plus aucun pet ne te dérange | Garder l'odorat, avec tout ce que ça implique
2 millions maintenant, mais tu ne vois plus ta famille pendant 10 ans | Rien du tout, mais les repas du dimanche
Une moustache qui repousse en 5 minutes | Des ongles de pied qui repoussent en une heure
Avoir un accent différent chaque jour | Avoir un prénom différent chaque jour
Te réveiller chaque jour à 4 h du matin en pleine forme | Te réveiller à midi, avec la tête dans le brouillard
Que ta vie ait un narrateur que tout le monde entend | Que ta vie ait des rires enregistrés
Un seul ami, mais à la vie à la mort | Cent copains, mais aucun à appeler à 3 h du matin
Porter un slip en laine tous les jours | Porter un manteau tous les jours, même en août
Avoir des mains de bébé | Avoir des pieds de géant
Que ton animal de compagnie puisse parler et raconte tout | Que tes plantes crient quand tu oublies de les arroser
Rembobiner une dispute | Mettre en pause un bon moment
Trouver un demi-ver dans ta pomme | Trouver un ongle dans ton burger
Être riche, mais tout le monde pense que tu es radin | Avoir 12 € sur ton compte, mais tout le monde pense que tu es riche
Devoir faire un moonwalk pour sortir de chaque pièce | Devoir faire une roulade pour entrer dans chaque pièce
Que ton rire ressemble à un cri de chèvre | Que ton cri ressemble à un rire de bébé
Ne plus jamais avoir de Wi-Fi à la maison | Ne plus jamais avoir d'eau chaude à la maison
Péter une fois, très fort, à ton mariage | Péter doucement à chacun de tes rendez-vous importants
Savoir que les extraterrestres existent, sans pouvoir le dire | Le dire à tout le monde, et que personne ne te croie
Avoir une langue de caméléon | Avoir des yeux qui bougent séparément
Vivre dans une maison en chocolat | Vivre dans une maison en matelas
Ne plus jamais dire non | Ne plus jamais dire oui
Que ta moitié oublie ton anniversaire chaque année | Que ta moitié organise chaque année une fête surprise avec 80 personnes
Un million, mais ta moitié reçoit le double | 500 000 €, et ta moitié n'en sait rien
Avoir un dragon de la taille d'un chat | Avoir un chat de la taille d'un dragon
Faire tes courses en slip | Aller au sport en tenue de mariage
Pouvoir manger tout ce que tu veux sans jamais grossir | Pouvoir dormir quand tu veux, autant que tu veux
Glisser sur une peau de banane une fois par jour | Te cogner le petit orteil une fois par jour
Que tes prouts allument la lumière | Que tes prouts éteignent la télé
Devoir raconter ta journée en chanson chaque soir | Devoir mimer ta commande à chaque resto
Une vie courte et pleine d'aventures | Une vie longue et tranquille
Lire dans les pensées de ta moitié pendant une journée | Que ta moitié lise dans les tiennes pendant une journée
Avoir des sourcils en néon | Avoir une ombre qui fait des gestes déplacés
Revoir une seule fois quelqu'un que tu as perdu | Rencontrer une fois ton enfant ou petit-enfant du futur
Manger ton plat préféré tous les jours à vie | Ne plus jamais pouvoir en manger
Que ton patron t'appelle « mon petit cœur » | Que ta moitié t'appelle « cher collègue »
Avoir 3 bras, mais un seul œil | Avoir 3 yeux, mais un seul bras
Te gratter pendant une heure chaque soir | Bâiller sans arrêt pendant tes rendez-vous
Effacer ton pire souvenir | Revivre ton meilleur souvenir
Avoir un robot qui fait le ménage, mais te critique | Faire le ménage, mais en recevant des compliments
Que ta voiture sente le poisson | Que tes vêtements sentent la friture
Une semaine à Disney, mais en solo | Une semaine dans une salle d'attente, mais avec ta moitié
500 € à chaque fois que tu mets la honte à ta moitié en public | 100 € à chaque fois que ta moitié te met la honte
Avoir toujours 15 minutes de retard | Avoir toujours 2 heures d'avance
Sentir le vieux fromage sans le savoir | Le savoir, mais que personne n'ose te le dire
Ne manger qu'avec les pieds | Ne t'habiller qu'avec les dents
Tout recommencer depuis le début avec ta moitié | Sauter 20 ans et voir où vous en êtes
`.trim().split('\n').map(s => s.split('|').map(x => x.trim())).filter(p => p.length === 2);
