# Le Dossier — N°01 : Rafale

Vidéo explicative en motion design (16:9, 1920×1080, 30 i/s, 68 s) sur le Rafale :
pourquoi la France est le seul pays de l'Union européenne à concevoir seule son avion de combat.

**Résultat : [`out/rafale.mp4`](out/rafale.mp4)**

Tout est généré par du code, sans image ni son importés :

| Élément | Comment |
|---|---|
| Image | une page HTML/SVG (`src/`) dont chaque image est une fonction pure du temps (`seek(t)`), capturée image par image avec Playwright |
| Avion | plan « vue de dessus » dessiné à la main en SVG (`src/app.js`, `buildJet`) |
| Cartes | Natural Earth 1:50m (paquet `world-atlas`), projetées en Mercator par `tools/build-map.mjs` |
| Voix | synthèse vocale Piper, voix `fr_FR-siwis-medium`, une réplique par fichier (`audio/vo_*.wav`) |
| Musique et bruitages | synthétisés avec numpy/scipy dans `tools/mix.py` |
| Polices | Anton, Inter, JetBrains Mono (copiées dans `src/fonts/`) |

## Reconstruire

```bash
npm install                      # cartes + polices
node tools/build-map.mjs         # -> src/map-data.js

# voix (facultatif : les WAV sont déjà dans audio/) — pip install piper-tts, puis télécharger la voix
# https://huggingface.co/rhasspy/piper-voices/tree/main/fr/fr_FR/siwis/medium
python tools/tts.py chemin/vers/fr_FR-siwis-medium.onnx 0.93
python tools/marks.py audio/vo_*.wav   # (facultatif) instants des mots, pour mettre à jour "marks"

python tools/timeline.py         # cale les répliques -> src/timeline.js, audio/timeline.json
node tools/render.mjs 3 30       # -> out/video.mp4 (muet) + audio/cues.json   (Playwright + ffmpeg)
python tools/mix.py              # -> out/soundtrack.wav                        (numpy, scipy)
tools/mux.sh                     # -> out/rafale.mp4 + out/soundtrack.m4a
```

Aperçu en direct : ouvrir `src/index.html` dans un navigateur (clic = lecture avec le son),
ou `src/index.html?t=12.5` pour figer une image.

## Modifier

- **Texte de la voix** : `narration.json` (`text` = texte de la réplique, `say` = orthographe phonétique pour la
  synthèse, `marks` = instant des mots-clés dans la réplique, `pre` = silence avant). Relancer `tts.py`,
  mettre à jour `marks` (aide : `marks.py`), puis `timeline.py`.
- **Scènes, titres, caméras, couleurs** : `src/app.js` et `src/style.css`. Toutes les animations sont calées
  sur `TL.lines.<réplique>.start` et `.marks`, donc elles suivent la voix si elle change.
- **Musique / bruitages** : `tools/mix.py` (sections, accords, niveaux).

## Chiffres affichés

Commandes à l'export annoncées (Émirats 80, Inde 62, Égypte 54, Indonésie 42, Qatar 36, Grèce 24,
Croatie 12, Serbie 12 = 322) ; opérations : Afghanistan (2007), Libye (2011), Mali (2013), Irak (2014),
Syrie (2015). Industriels : Dassault Aviation, Safran (M88), Thales (RBE2), Thales/MBDA (Spectra).
**À revérifier avant publication** : ces chiffres évoluent, et la carte utilise les frontières actuelles
(l'Allemagne de 1985 est la RFA).

## Crédits et licences

- Voix : modèle Piper `fr_FR-siwis-medium`, entraîné sur la *SIWIS French Speech Synthesis Database*
  (CC BY 4.0) — mention à conserver en cas de publication.
- Cartes : Natural Earth (domaine public), via `world-atlas` (ISC).
- Polices : Anton, Inter, JetBrains Mono — SIL Open Font License 1.1.
