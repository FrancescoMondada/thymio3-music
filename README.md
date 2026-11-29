# Thymio · Musique

Une page web pour **écrire une partition, poser ses couleurs au sol et la faire lire par le Thymio 3** : le mode « musicien » du
firmware (`main/musician.c`, les lumières arc-en-ciel, `E_Mode_Musician` dans `mode.c`). Le robot avance et joue une note selon la
couleur sous lui. La page écrit ce qu'il lit sur une portée, le compare à la partition voulue, et dit quelles couleurs poser, dans quel
ordre et avec quelles longueurs.

Même base technique et même architecture que [thymio3-draw](https://github.com/FrancescoMondada/thymio3-draw),
[thymio3-learn](https://github.com/FrancescoMondada/thymio3-learn) et
[thymio3-cards](https://github.com/FrancescoMondada/thymio3-cards) : React + Vite + `thymio3-ts-api`, le mode tourne **sur le robot**,
la page lui parle par les LED du corps, un robot virtuel jumeau et un faux robot Bluetooth permettent de tout essayer sans matériel.

```bash
npm install
npm run dev        # http://localhost:5173  (?fakerobot : un faux robot Bluetooth à la place du vrai)
npm test
```

## Statut

**Pas encore essayé sur un vrai Thymio 3** : robot virtuel, faux robot Bluetooth et tests seulement. À vérifier avec le matériel :

- les couleurs imprimées (surtout le vert foncé, qui peut être lu noir, et le violet, proche du même seuil) ;
- les transitions entre deux couleurs voisines : une couleur parasite tenue 200 ms serait jouée ;
- le petit blanc de séparation (1,2 à 1,5 cm) aux différentes vitesses ;
- les durées lues, calculées d'après la calibration « 15 cm » du robot ;
- la bande noire de fin (arrêt par les capteurs de sol, 27 mm devant le capteur de couleur) ;
- les sons depuis MicroPython (`play_tone`, `play_onboard`), l'installation du module et la liaison, Bluefy sur iPad ;
- le code QR avec une vraie caméra.

## Le mode du firmware, tel qu'il est reproduit

| Couleur lue (firmware) | À imprimer | Note | Lumière du robot |
| --- | --- | --- | --- |
| red | rouge | Do (261 Hz) | rouge |
| yellow | **orange** | Ré (293 Hz) | jaune |
| green | **vert clair** | Mi (329 Hz) | vert |
| cyan | **vert foncé** | Fa (349 Hz) | cyan |
| blue | bleu | Sol (392 Hz) | bleu |
| purple | violet | La (440 Hz) | magenta |
| white | blanc | silence | blanc |
| black, aucune | noir | silence | éteint |

Les noms « à imprimer » sont ceux du rapport couleurs du 18.06.2026, comme dans thymio3-cards : un vrai jaune est lu « vert clair ».

- Une couleur compte après **200 ms** ; la même couleur n'est rejouée qu'après qu'une autre a été entendue (d'où le petit blanc entre
  deux notes pareilles).
- Flèches avant / arrière : vitesse ± 25, de 50 à 500. Gauche / droite : 7 instruments (son simple, piano, flûte, orchestre, guitare,
  violon, balafon), indiqués par une LED Lego à l'avant. Bouton du milieu : quitter.
- Les roues s'arrêtent tant qu'un capteur de sol voit le bord de la table ou du noir (< 180).
- Le son simple dure tant que dure la couleur ; les autres instruments jouent un enregistrement une fois.

Écarts voulus (`src/py/musician_mode.py`) : le mode démarre **au repos** (le firmware roule dès l'entrée) ; la page lance « rouler et
lire », « lire à la main » (sons, roues arrêtées) ou « stop » ; la page propose la vitesse **100** (le firmware commence à 50) ; le mode
dit ce qu'il fait.

## Ce que fait la page

Pensée pour des **enfants qui apprennent les notes** : la musique occupe l'écran, les enfants ont leurs gros boutons en bas, le reste est
derrière des boutons en haut. Tout tient dans la fenêtre ; seule la partition défile.

- **La partition en grand** (`src/components/Track.jsx`, `src/track.js`) : la portée (clé de sol, 4/4), sous chaque note la **bande à
  poser au sol** avec le nom de la note, le robot virtuel qui roule dessus, et sous les bandes **ce que le robot lit**. De gauche à
  droite, c'est à la fois le temps de la musique et la distance au sol ; une longue partition continue à la ligne. La taille dépend de
  l'écran seulement (`zoomFor`) : la musique ne change pas de taille pendant qu'on l'écrit. La note jouée ou lue s'allume et saute.
- **En bas** : « Écouter », « Rouler et lire », « Lire à la main » (ou « Stop »), robot au départ ; « Annuler », « Effacer une note »,
  « Tout effacer » ; les notes en **lames de xylophone** (la plus grave est la plus longue), chacune de la couleur qui la joue, et le
  silence ; la durée (noire, blanche, blanche pointée, ronde, avec un point par temps).
- **Corriger** : toucher la note sur la portée, puis la bonne lame (ou une autre durée). La note choisie montre aussi ses outils :
  déplacer, plus haut, plus bas, ajouter une note après, enlever. Toucher une note pendant que le robot lit l'arrête.
- **Après une lecture** : en roulant, le robot s'arrête de lui-même au noir de la fin. Avec une partition vide, les notes lues **sont
  alors la partition**, à modifier comme les autres (« Annuler » les retire).
- **Les messages** s'affichent sur le bas de la partition : ce que fait le robot, la comparaison (juste, faux, durée différente, avec
  « Bravo ! » quand tout est joué), « Garder les notes lues » (remplace une partition différente), l'avertissement quand la vitesse est
  trop grande.
- **La comparaison** : sous chaque bande, un signe (juste, durée différente) ou, si ce n'est pas la bonne note, celle qui a été lue,
  entourée de rouge. Avec une partition vide, un vrai robot écrit ce qu'il lit.
- **Chansons** : trois exemples (Au clair de la lune, Ah ! vous dirai-je maman, Hymne à la joie).
- **Préparer** : la longueur d'un temps (3 à 10 cm, 4 au départ), les longueurs écrites ou non sous la partition, le nombre de bandes de
  chaque couleur et longueur, la longueur totale. Les petits blancs de séparation sont retirés de la note qui précède : le rythme est
  gardé. La fin (5 cm de blanc puis 4 cm de noir) est dessinée sur la partition.
- **Robot** : instrument, vitesse (tortue et lièvre), couleur vue ; pour le robot virtuel, la vitesse de la simulation et les sons. Son
  sol est toujours celui de la partition ; on peut le tirer le long des couleurs.
- **Paramètres** (icône de l'application) : codes QR du lien vers l'application (générique, iOS · Bluefy), manuel illustré du mode seul
  pour les élèves, langue (fr, it, de, en), thème, sons, pseudo, journal de la liaison, test, programme du robot.
- **Code QR de la configuration** (boutons blanc et bleu) : `T3M1;l=fr;p=0;s=cccde2d2ceddc4;u=40;v=100;i=0`. Voir `src/share.js`.
- La partition ne reste que dans l'onglet ; la langue, le thème, la longueur d'un temps, la vitesse, l'instrument et les réglages restent
  d'une visite à l'autre.

## Fichiers

| | |
| --- | --- |
| `src/py/musician_mode.py` | le mode, sur le robot |
| `src/sim/` | son jumeau JavaScript et le robot virtuel (comparés par `tests/golden-music.json`) |
| `src/score.js` | partition ↔ bandes au sol, lecture, comparaison |
| `src/track.js` | où se placent les notes, les bandes et le robot dans l'image |
| `src/protocol.js`, `src/robot/` | la liaison (lignes `@@…`, messages par les LED) |
| `src/components/` | l'interface et le manuel |

Après un changement du mode Python : `npm run golden`, puis reporter le changement dans `src/sim/musician-mode.js`.

**Démo en ligne** : https://francescomondada.github.io/thymio3-music/ (GitHub Pages). Le workflow `.github/workflows/deploy.yml` (le
même que dans les autres applications) construit la page à chaque envoi sur `main` et la publie. Le dépôt est
https://github.com/FrancescoMondada/thymio3-music. C'est cette adresse que les codes QR « lien vers l'application » contiennent
(`APP_URL` dans `src/share.js`).
