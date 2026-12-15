# Le Dossier — N°01 : Rafale

Vidéo explicative en motion design (16:9, 1920×1080, 30 i/s, 48 s) sur le Rafale :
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

## Fabrication

Tout est généré par du code :

| Élément | Comment |
|---|---|
| Image | une page HTML/SVG/WebGL (`src/`) dont chaque image est une fonction pure du temps (`seek(t)`), capturée image par image avec Playwright |
| Avion 3D | modèle procédural three.js (`src/gl/jet.js`) : fuselage lissé, ailes delta, canards, réacteurs avec post-combustion animée (shader), vue « rayons X » des moteurs et du radar, bulle de brouillage ; rendu avec bloom et étalonnage (`src/gl/main.js`) |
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
python tools/marks.py audio/vo_*.wav   # (facultatif) instants des mots, pour mettre à jour "marks"

python tools/timeline.py         # cale les répliques sur la grille -> src/timeline.js, audio/timeline.json
node tools/render.mjs 3 30       # -> out/video.mp4 (muet)   (Playwright + ffmpeg, ~0,6 s par image)
tools/mux.sh                     # voix seule (tools/voice.py) -> out/rafale.mp4
```

Aperçu en direct : ouvrir `src/index.html` dans un navigateur, ou `src/index.html?t=12.5` pour figer une image.

## Modifier

- **Texte de la voix** : `narration.json` (`text` = réplique, `say` = orthographe phonétique pour la synthèse,
  `marks` = instant des mots-clés). Relancer `tts.py`, mettre à jour `marks`, puis `timeline.py`.
- **Grille rythmique** (autre musique) : `BEAT`, `PHASE`, `FINAL_HIT` dans `tools/timeline.py`.
- **Scènes, plans 3D, titres, couleurs** : `src/app.js` (plans `SC`, fonction `heroState`, cartes `mapKeys`)
  et `src/style.css`. Les temps sont écrits en numéros de temps : `B(31)` = 31ᵉ temps.

## Chiffres affichés

Commandes à l'export annoncées (Émirats 80, Inde 62, Égypte 54, Indonésie 42, Qatar 36, Grèce 24,
Croatie 12, Serbie 12 = 322) ; opérations : Afghanistan (2007), Libye (2011), Mali (2013), Irak (2014),
Syrie (2015). Industriels : Dassault Aviation, Safran (M88), Thales (RBE2), Thales/MBDA (Spectra).
**À revérifier avant publication** : ces chiffres évoluent, et la carte utilise les frontières actuelles
(l'Allemagne de 1985 est la RFA).

## Crédits et licences

- Voix : modèle Piper `fr_FR-tom-medium` (jeu de données sous licence AGPL-3.0 d'après la fiche du modèle).
- Cartes : Natural Earth (domaine public), via `world-atlas` (ISC).
- 3D : three.js (MIT).
- Polices : Anton, Inter, JetBrains Mono — SIL Open Font License 1.1.
- Musique : non incluse (ajoutée par l'auteur sur TikTok).
