# Le Dossier — N°01 : Rafale

Vidéo explicative en motion design (**vertical 9:16, 1080×1920**, 30 i/s, 47,4 s) sur le Rafale :
pourquoi la France est le seul pays de l'Union européenne à concevoir seule son avion de combat.

**Résultat : [`out/rafale.mp4`](out/rafale.mp4)** — image + voix off uniquement, **sans musique**.

## v2 : montage calé sur la musique (ajoutée sur TikTok)

La musique n'est pas dans la vidéo : elle est ajoutée au moment de publier sur TikTok. Tout le montage suit
sa grille rythmique, mesurée sur la piste de référence :

- tempo **144,9 BPM** : un temps toutes les **0,414 s**, premier temps à **0,205 s** (`beat(i) = 0,205 + 0,414 × i`) ;
- premier temps fort (entrée du titre « RAFALE ») à **0,62 s**, coup final à **46,99 s** (carton « LE DOSSIER ») ;
- chaque coupe tombe sur un temps (la plupart sur un temps fort, toutes les 4 ou 8 temps), chaque titre
  « claque » sur un temps, l'image pulse légèrement à chaque temps et l'aberration chromatique marque les temps forts.

Pour que ça tombe juste, la musique doit démarrer **à 0 s** de la vidéo, au même point que dans la vidéo de
référence. Si la piste choisie dans la bibliothèque TikTok commence ailleurs, décaler son point de départ
jusqu'à ce que le premier gros temps tombe sur l'apparition de « RAFALE » (0,62 s).

## v3 : relecture par 8 agents

La v2 a été évaluée par 8 relecteurs (synchro musicale, direction artistique, 3D, narration, format TikTok,
vérification des faits, contrôle technique, spectateur type) : note moyenne **6,3/10**. Corrections appliquées :
script réécrit et vérifié (« équipé », « feu vert américain », « plus de 300 avions »), accroche dès la
première image, noms d'industriels en gros titres, textes agrandis et gardés à gauche (interface TikTok à
droite), HUD allégé, montée stroboscopique sur la fin de la musique (temps 108 → 113) puis passage de l'avion
au-dessus de la caméra sur le coup final, flashs plafonnés, verrière dorée, entrées d'air et
post-combustion retravaillées, niveaux de voix égalisés, mixage à −16 LUFS.

## v4 : rendu Blender, format vertical, toutes les critiques appliquées

- **Avion rendu dans Blender (Cycles)** : nouveau modèle procédural (`tools/blender/build_rafale.py`) avec
  entrées d'air en D, verrière d'une pièce teintée or, siège et pilote, perche de ravitaillement, tuyères à
  pétales, missiles et bidon, peinture à lignes de panneaux, rivets et salissures, et un **marquage
  graphique original** : cocardes, code de dérive « LD-01 », drapeau de dérive, « DANGER », zone de marche,
  numéro de série « LE DOSSIER N°01 ». Éclairage studio rouge et blanc avec bandes de reflets, flou de bougé réel,
  débruitage. Les gouvernes (élevons, canards) bougent avec les virages.
- **Compositage** : Blender rend l'avion seul (PNG transparents, `out/hero/`). La page pose par-dessus les effets
  three.js calés sur le même modèle : post-combustion avec **diamants de choc**, anneaux et faisceau radar,
  **bulle Spectra à effet Fresnel**, **traînées de condensation** en bout d'aile, nuages et vitesse.
- **Format 9:16** pour TikTok : textes en haut à gauche, avion dans la moitié basse, étiquettes de carte qui ne
  sortent jamais du cadre.
- **Script** : la raison du départ de 1985 est expliquée (avion plus léger, capable d'apponter, maîtrise du
  projet) ; surtitres « Le cœur / Les yeux / Le bouclier » ; silhouette du Gripen et drapeau américain ;
  compteur « ≈ 300 avions commandés » ; avions en action sur la carte des opérations.
- **Fin** : plus de carton final. Un appel à commenter (« N°02 : quel avion ? ») pendant la montée, puis la
  marque claque sur le coup final et la vidéo boucle sur le gros plan du nez.
- **Grain supprimé.**
- Voix : toujours Piper (`fr_FR-tom-medium`), aucune vraie voix humaine n'étant disponible ici.

## Version « documentaire » (`out/rafale_doc.mp4`)

Même concept, même voix, même grille rythmique (donc même musique à ajouter sur TikTok, à 0 s), nouveau style :
photos plein cadre sombres et désaturées avec une lente poussée avant, une coupe par idée calée sur la croche la plus
proche du mot prononcé, un gros titre condensé (Bebas Neue) par plan avec le mot clé en rouge, des cartons rouges
« nom + étiquette » (Safran, Thales, MBDA, Eurofighter, Gripen), des compteurs (8 pays, ≈ 300 avions, 40 ans), des
documents d'archives **illustratifs** (pas de vrais documents) et un défilé stroboscopique des photos sur la montée finale.

Les « photos » sont des rendus Blender du même modèle (`tools/blender/doc_plates.py`) : hangar de nuit avec train
d'atterrissage, piste, gros plans, vol au-dessus des nuages, des montagnes, de la mer et du désert, drapeaux en tissu.

```bash
python tools/blender/doc_plates.py --samples 32 --scale 1.1      # -> out/doc/*.jpg, out/doc/c_*.png (~45 min sur 4 cœurs)
PAGE=doc.html OUT=video_doc.mp4 node tools/render.mjs 3 30         # -> out/video_doc.mp4 (muet)
tools/mux.sh out/video_doc.mp4 out/rafale_doc.mp4                  # + voix, −16 LUFS
```

## Fabrication

Tout est généré par du code :

| Élément | Comment |
|---|---|
| Image | une page HTML/SVG/WebGL (`src/`) dont chaque image est une fonction pure du temps (`seek(t)`), capturée image par image avec Playwright |
| Avion 3D | modèle procédural Blender (`tools/blender/build_rafale.py`, textures `tools/blender/textures.py`), rendu Cycles image par image (`tools/blender/render_hero.py`) ; le même modèle exporté en glTF (`src/rafale.glb`) sert de masque de profondeur aux effets three.js (`src/gl/main.js`) |
| Cartes | Natural Earth 1:50m (paquet `world-atlas`), projetées en Mercator par `tools/build-map.mjs`, inclinées en 3D, avec avions 3D miniatures en survol |
| Voix | synthèse vocale Piper, voix masculine `fr_FR-tom-medium`, une réplique par fichier (`audio/vo_*.wav`) |
| Rythme | grille de temps de la musique : `tools/timeline.py` (place chaque réplique sur un temps) et `src/app.js` (coupes et animations) |
| Polices | Anton, Inter, JetBrains Mono (copiées dans `src/fonts/`) |

## Reconstruire

```bash
npm install                      # cartes, polices, three.js, esbuild
node tools/build-map.mjs         # -> src/map-data.js
npx esbuild src/gl/main.js --bundle --format=iife --minify --outfile=src/gl.bundle.js

# voix (facultatif : les WAV sont déjà dans audio/) — pip install piper-tts, puis télécharger la voix
# https://huggingface.co/rhasspy/piper-voices/tree/main/fr/fr_FR/tom/medium
python tools/tts.py chemin/vers/fr_FR-tom-medium.onnx 0.85
python tools/tts.py chemin/vers/fr_FR-tom-medium.onnx 0.85 - --only gripen   # refaire une seule prise
python tools/marks.py audio/vo_*.wav   # (facultatif) instants des mots, pour mettre à jour "marks"

python tools/timeline.py         # cale les répliques sur la grille -> src/timeline.js, audio/timeline.json

# avion Blender (pip install bpy pillow, Python 3.13) :
python tools/blender/build_rafale.py      # -> assets/rafale.blend + src/rafale.glb
node tools/blender/states.mjs             # caméra / avion / lumières de chaque image -> out/hero_states.json
python tools/blender/render_hero.py --samples 18   # -> out/hero/f_*.png (~13 s par image sur 4 cœurs CPU, reprend où il s'est arrêté)
python tools/blender/still.py             # (facultatif) vues fixes de contrôle

node tools/render.mjs 3 30       # -> out/video.mp4 (muet)   (Playwright + ffmpeg)
tools/mux.sh                     # voix seule (tools/voice.py), −16 LUFS -> out/rafale.mp4
```

Aperçu en direct : ouvrir `src/index.html` dans un navigateur (Chrome lancé avec `--allow-file-access-from-files`
pour charger le modèle et les images Blender), ou `src/index.html?t=12.5` pour figer une image ; `&noplates`
affiche l'avion three.js à la place des images Blender.

## Modifier

- **Texte de la voix** : `narration.json` (`text` = réplique, `say` = orthographe phonétique pour la synthèse,
  `marks` = instant des mots-clés, `beat` = temps sur lequel la réplique démarre). Relancer `tts.py`
  (`--only id` pour une seule réplique), mettre à jour `marks`, puis `timeline.py` (qui vérifie qu'aucune
  réplique ne chevauche la suivante).
- **Grille rythmique** (autre musique) : `BEAT`, `PHASE`, `FINAL_HIT` dans `tools/timeline.py`.
- **Scènes, plans 3D, titres, couleurs** : `src/app.js` (plans `SC`, fonction `heroState`, cartes `mapKeys`)
  et `src/style.css`. Les temps sont écrits en numéros de temps : `B(31)` = 31ᵉ temps.

## Chiffres affichés

Commandes à l'export annoncées (Émirats 80, Inde 62, Égypte 54, Indonésie 42, Qatar 36, Grèce 24,
Croatie 12, Serbie 12 = 322 dont quelques appareils d'occasion, affiché « ≈ 300 », dit « environ trois cents ») ; opérations : Afghanistan (2007), Libye (2011), Mali (2013), Irak (2014),
Syrie (2015). Industriels : Dassault Aviation, Safran (M88), Thales (RBE2), Thales/MBDA (Spectra).
**À revérifier avant publication** : ces chiffres évoluent, et la carte utilise les frontières actuelles
(l'Allemagne de 1985 est la RFA). « Sans feu vert américain » vaut pour l'avion ; certaines armes ou
sous-ensembles ont pu contenir des composants soumis aux règles américaines (ex. l'épisode SCALP/Égypte en 2018).

## Crédits et licences

- Voix : modèle Piper `fr_FR-tom-medium` (jeu de données sous licence AGPL-3.0 d'après la fiche du modèle).
- Cartes : Natural Earth (domaine public), via `world-atlas` (ISC).
- 3D : Blender / bpy (GPL), three.js (MIT). Modèle et marquages : créations originales (insignes fictifs « LD-01 »).
- Polices : Anton, Bebas Neue, Inter, JetBrains Mono — SIL Open Font License 1.1.
- Musique : non incluse (ajoutée par l'auteur sur TikTok).

## N°02 · Sylvain Durif (style documentaire, vraies photos)
Même grille musicale (la musique est ajoutée sur TikTok, à 0 s), même voix, nouveau sujet.
Photos libres de Wikimedia Commons (lieux de l'histoire, aucune image de la personne) : voir `durif/CREDITS.md`.
```
PROJ=durif python tools/tts.py <voices>/fr_FR-tom-medium.onnx 0.85   # durif/audio/vo_*.wav
PROJ=durif python tools/timeline.py                                  # durif/audio/timeline.json + durif/timeline.js
PROJ=durif python tools/clipcut.py <vidéos sources>                    # extraits : durif/clips/*.mp4 + son + images
PAGE=durif.html OUT=video_durif.mp4 node tools/render.mjs 3 30
PROJ=durif tools/mux.sh out/video_durif.mp4 out/durif.mp4
```

## N°03 · Le Facteur Cheval
Même grille musicale, même voix. Photos Wikimedia Commons (cartes postales d'époque, photos libres) : `cheval/CREDITS.md`.
```
# voix expressive : Chatterbox Multilingual (MIT), phrase par phrase, timbre de référence = voix Piper « tom »
# (pip install chatterbox-tts faster-whisper "setuptools<81" dans un venv à part)
PROJ=cheval python tools/tts_expressive.py cheval/audio/ref_voice.wav --takes 3   # 3-5 prises/phrase, Whisper garde la meilleure
PROJ=cheval python3 tools/vo_fit.py 0.65          # tempo par ligne (narration.json "tempo"), pauses x0.65
PROJ=cheval HF_HUB_OFFLINE=1 python tools/automarks.py   # temps des mots -> "marks"
PROJ=cheval python tools/timeline.py              # narration continue : lignes enchaînées avec leurs pauses
# ou, en une seule prise (Kyutai TTS 1.6B, CC BY 4.0) : tools/tts_kyutai.py <voix> take.wav puis tools/split_voice.py take.wav
PROJ=cheval python tools/commons_import.py <dossier des images téléchargées>   # cheval/img + crédits
PAGE=cheval.html OUT=video_cheval.mp4 node tools/render.mjs 3 30
python tools/still.py out/video_cheval.mp4                                     # aucun plan figé
PROJ=cheval tools/mux.sh out/video_cheval.mp4 out/cheval.mp4
```

## N°04 · La franc-maçonnerie
Même grille musicale, voix Kyutai (voix 8, `cml-tts/fr/1770…`) lue d'une seule prise.
Prononciation : « Mozart » s'écrit « Môzar » dans `say` (sinon la voix dit « Motsart »), et « grand architecte » en minuscules (sinon « arkitecte »). Images Wikimedia Commons : `macon/CREDITS.md`.
```
PROJ=macon python tools/tts_kyutai.py cml-tts/fr/1770_1028_000036-0002_enhanced.wav take.wav
PROJ=macon HF_HUB_OFFLINE=1 python tools/split_voice.py take.wav
PROJ=macon HF_HUB_OFFLINE=1 python tools/automarks.py
PROJ=macon HF_HUB_OFFLINE=1 python tools/pron_check.py   # prononciation mot à mot (phonèmes entendus vs eSpeak) ; corriger « say » puis refaire la prise
PROJ=macon python tools/timeline.py
PROJ=macon python tools/commons_import.py <dossier des images téléchargées>
PAGE=macon.html OUT=video_macon.mp4 node tools/render.mjs 3 30
python tools/still.py out/video_macon.mp4
PROJ=macon tools/mux.sh out/video_macon.mp4 out/macon.mp4
```

## N°05 · Porsche 911 GT3 RS
Même grille musicale. Voix clonée depuis la voix off des vidéos de l'utilisateur (Demucs pour retirer la musique, puis Chatterbox Multilingual en zéro-shot : `tools/tts_clone.py`, référence `gt3/audio/ref_voice.wav`).
« Manthey » s'écrit « Mantaï » et « GT3 RS » « gé té trois, ère esse » dans `say`.
Les photos de voitures (paysage) sont recadrées en 9:16 par `tools/vcut.py` (fond flou + voiture entière) : `img/<clé>_v.jpg`.
Images : rendus Blender 3D de la voiture (`tools/blender/gt3_scene.py` : portières, vitres, capot moteur, volet DRS, fumée de pneus ; indications qui suivent les pièces via `anchors.json`) et photos réelles pour le Nürburgring, la Corvette, la Mustang et la F1.
Sources des chiffres et crédits : `gt3/CREDITS.md`. `split_voice.py` épelle désormais les nombres que Whisper écrit en chiffres (« 1250 »), via `num2words`.
```
python -m demucs --two-stems=vocals -n htdemucs <audio de la vidéo>.wav   # puis 10 s de parole -> ref_voice.wav
PROJ=gt3 python tools/tts_clone.py gt3/audio/ref_voice.wav take.wav   # chaque ligne : la meilleure prise
PROJ=gt3 HF_HUB_OFFLINE=1 python tools/split_voice.py take.wav
PROJ=gt3 HF_HUB_OFFLINE=1 python tools/automarks.py
PROJ=gt3 HF_HUB_OFFLINE=1 python tools/pron_check.py
PROJ=gt3 python tools/timeline.py
PROJ=gt3 python tools/commons_import.py <dossier des images téléchargées>
for k in redfront dark rear …; do python tools/vcut.py gt3/img/$k.jpg gt3/img/${k}_v.jpg; done
# rendus 3D (Blender, bpy) : modèle Sketchfab dans assets/gt3/gt3rs.glb + studio.hdr (non versionnés, voir gt3/CREDITS.md)
for s in hook gagne nom moteur air drs serie fin; do python tools/blender/gt3_scene.py -- $s --test; done   # 3 images de contrôle
for s in hook gagne nom moteur air drs serie fin; do python tools/blender/gt3_scene.py -- $s; python tools/blender/gt3_scene.py -- $s --anchors; done
PROJ=gt3 python tools/seq_prep.py --still hook:48:r3d_hook nom:90:r3d_nom moteur:110:r3d_moteur air:105:r3d_air drs:84:r3d_drs
python tools/screech.py gt3/audio/sfx_screech.wav 1.9 7   # crissement synthétique, placé par gt3/audio/sfx.json
PAGE=gt3.html OUT=video_gt3.mp4 node tools/render.mjs 3 30
python tools/still.py out/video_gt3.mp4
PROJ=gt3 tools/mux.sh out/video_gt3.mp4 out/gt3.mp4
```
