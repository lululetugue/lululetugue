# N°05 · Porsche 911 GT3 RS — sources et crédits

Script original (angle : « 525 chevaux contre 1 250 », puis la Mustang le jour même).

## Faits
- Porsche 911 GT3 RS (type 992, 2022) : six cylindres à plat de 4,0 l atmosphérique, 525 ch, régime maxi 9 000 tr/min, 296 km/h.
  Source : dossier de presse Porsche « 911 GT3 RS » (newsroom.porsche.com, 2022).
- Appui aérodynamique total : 860 kg à 285 km/h (deux fois la 991.2 GT3 RS, trois fois la 911 GT3) ; DRS (aileron réglable commandé par un bouton au volant), une première sur une Porsche de série. Source : même dossier de presse Porsche.
- Nürburgring Nordschleife (« l'enfer vert ») : 6:49,328 pour la GT3 RS de série (2022).
- Avril 2026 : GT3 RS (992.1) avec kit Manthey et pneus Michelin Pilot Sport Cup 2 R optionnels, pilotée par Jörg Bergmeister : 6:45,389.
  Sources : Carscoops, 17 avril 2026 ; Autoblog (« … Runs 6:45 Nürburgring Lap, Beating 1,250-HP Corvette ZR1X »).
- Le même jour, Ford annonce 6:40,835 pour la Mustang GTD Competition. Sources : Carscoops ; AOL (« Porsche Sets Incredible Nürburgring Time, but It Gets Outdone by Ford on the Same Day »).
- Corvette ZR1X : 1 250 ch (Autoblog). La photo à l'écran montre une Corvette ZR1 (C8), d'apparence très proche.
- La photo « KIT MANTHEY » montre une GT3 RS plus ancienne (type 997) sur la Nordschleife : image d'ambiance.

- Indications sur les rendus 3D : portières en carbone (PRFC), ouïes sur les ailes avant qui réduisent la pression dans les passages de roue, aileron arrière « col de cygne », DRS. Source : dossier de presse Porsche « 911 GT3 RS » (newsroom.porsche.com, 2022).

## Rendus 3D (Blender)
Rendus Cycles faits avec `tools/blender/gt3_scene.py` (studio noir, sol miroir, éclairage rouge) ; portières, vitres, capot moteur, volet DRS, roues et fumée de pneus animés dans le script.
- Modèle : « 2023 Porsche 911 GT3 RS (992) » par supercarmodels, Sketchfab (uid bbb0f6181a52416bb776713cfd4987dd), publié sous licence CC BY 4.0. Crédit affiché à l'écran.
  Attention : les noms internes du fichier (« TwiXeR_992 », « CSR2_Badge ») indiquent un modèle extrait du jeu CSR Racing 2 ; la licence CC BY déclarée sur Sketchfab n'est donc peut-être pas valable. Le fichier n'est pas versionné (`assets/gt3/`, ignoré par git).
- Éclairage : HDRI « studio_small_09 », Poly Haven (CC0).
- Le moteur n'est pas modélisé en détail dans ce modèle : le capot s'ouvre, puis on coupe sur un moteur à part (ci-dessous).

Version actuelle : aucune photo, tout est rendu en 3D. Autres modèles (`tools/blender/cars_scene.py`, fichiers dans `assets/gt3/`, non versionnés), crédit affiché à l'écran pendant chaque plan :
- Corvette : « 2025 Chevrolet Corvette ZR1 ZTK Track (C8) » par adrianaflak09, Sketchfab (uid c5bada2cc3af444d93934e587c7fd38d), CC BY 4.0. La description indique « Model From CSR 2 » (même réserve que la Porsche). C'est une ZR1 ; la ZR1X citée (1 250 ch) a la même carrosserie, avec un moteur électrique en plus à l'avant.
- Mustang : « 2025 Ford Mustang GTD » par HYPRIMPS3D, Sketchfab (uid 9e3ac32b67594e078da516e38205f979), CC BY 4.0. Repeinte en gris foncé.
- F1 : « Formula 1 2022 Car » par luis.adrian.designs3D, Sketchfab (uid 65dcd974798f4f03be5cdf4f79e228d8), CC BY 4.0. Voiture blanche sans livrée.
- Moteur : « F6 Boxer Engine » par scudmorello, Sketchfab (uid 5700259eeb494b8f8a0b8f63486c59cc), CC BY 4.0. Moteur 6 cylindres à plat imaginaire, inspiré de Porsche et Subaru : c'est une illustration, pas le moteur de la GT3 RS (indiqué à l'écran).
- Nordschleife : tracé de la relation OpenStreetMap 38566 « Nürburgring Nordschleife » (20,7 km mesurés sur le tracé), © contributeurs OpenStreetMap, licence ODbL. Fichier `gt3/nordschleife.json`.
- Les deux chronos sont des animations ; le point fait le tour pendant que le chrono compte.

## Son
Crissement de pneus synthétique (`tools/screech.py`, aucun échantillon externe), mixé sous la voix au départ arrêté (`audio/sfx.json`).

## Voix
Voix clonée à partir de la voix off des vidéos du compte @atlasfr.officiel (compte de l'utilisateur) : musique retirée avec Demucs (piste « vocals »), 10 s de parole propre (`audio/ref_voice.wav`).
Synthèse : Chatterbox Multilingual (licence MIT), clonage zéro-shot, `tools/tts_clone.py` (3 à 10 prises par ligne, la meilleure retenue avec Whisper et `tools/pron_check.py`).
Prononciation : « Manthey » s'écrit « Mantaï » dans `say`, et « GT3 RS » s'écrit « gé té trois, ère esse » (sinon « G3R »).

## Images (Wikimedia Commons) — première version seulement
Ces photos ne sont plus utilisées dans la version 3D ; elles restent dans `img/` pour la première version.
Pages : `https://commons.wikimedia.org/wiki/<fichier Commons>`.
Les fichiers `img/*_v.jpg` sont des recadrages verticaux des mêmes photos (`tools/vcut.py` : fond flou + photo entière).

| fichier vidéo | fichier Commons | auteur | licence |
|---|---|---|---|
| img/rear.jpg | File:Porsche_911_GT3_RS_(2022)_1X7A7164.jpg | Alexander-93 | CC BY-SA 4.0 |
| img/black.jpg | File:Black_Porsche_992_GT3_RS_in_Los_Gatos_dllu.jpg | Daniel Lu (dllu) | CC BY-SA 4.0 |
| img/dark.jpg | File:Porsche_911_GT3_RS,_Auto_2025,_Zurich_(20251029-P1073692).jpg | Matti Blume | CC BY-SA 4.0 |
| img/bluewing.jpg | File:Porsche_911_GT3_RS_992_3.jpg | Calreyn88 | CC BY-SA 4.0 |
| img/ssr.jpg | File:Porsche_911_992_GT3_RS_SSR_RS.jpg | Calreyn88 | CC BY-SA 4.0 |
| img/blueside.jpg | File:Porsche_911_GT3_RS_992_5.jpg | Calreyn88 | CC BY-SA 4.0 |
| img/redrear.jpg | File:Porsche_911_992_GT3_RS_(52626).jpg | Calreyn88 | CC BY-SA 4.0 |
| img/redfront.jpg | File:Porsche_911_992_GT3_RS_(44767).jpg | Calreyn88 | CC BY-SA 4.0 |
| img/wing.jpg | File:2023_Porsche_911_992_GT3_RS_(26312).jpg | Calreyn88 | CC BY-SA 4.0 |
| img/weissach.jpg | File:Porsche_992_GT3_RS_Weissach_SCD24.jpg | MrWalkr | CC BY-SA 4.0 |
| img/ringorange.jpg | File:Porsche_GT3_RS_at_Nuerburgring.jpg | Simondahn | CC BY-SA 3.0 |
| img/aerial.jpg | File:Nürburgring_Luftaufnahme_2004.jpg | non indiqué (transfert de de.wikipedia) | CC BY-SA 3.0 |
| img/ringlap.jpg | File:Nurburgring_lap.jpg | Mike Roberts | CC BY-SA 2.0 |
| img/fuchs.jpg | File:Nordschleife_Fuchsroehre_800x453.jpg | BUICK REGAL | CC BY 2.0 |
| img/brunnchen.jpg | File:Nordschleife_Brünnchen_201204061.JPG | BedaNo1 | CC BY-SA 3.0 |
| img/zr1.jpg | File:2025_Corvette_ZR1_(53930630052).jpg | Mustang Joe | CC0 |
| img/gtd.jpg | File:Ford_Mustang_GTD_(54926166505).jpg | Alexandre Prévot | CC BY-SA 4.0 |
| img/gtdblue.jpg | File:2024_Ford_Mustang_GTD_1.jpg | Calreyn88 | CC BY-SA 4.0 |
| img/gtdred.jpg | File:Ford_Mustang_GTD_(53877996363).jpg | David Merrett | CC BY 2.0 |
| img/f1drs.jpg | File:RB7_adjustable_rear_wing.jpg | Gil Abrantes | CC BY 2.0 |
