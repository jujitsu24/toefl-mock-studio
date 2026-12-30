# TOEFL Mock Studio

Plateforme gratuite de mocks TOEFL iBT au format 2026, sans compte ni serveur. Projet indépendant, non affilié à ETS. Tout le contenu est original.

## Contenu

- 3 mocks complets (Reading, Listening, Writing, Speaking), adaptatifs en deux modules, sans contenu commun.
- 10 séries Listen and Repeat et 10 interviews avec correction immédiate.
- Réécoute de chaque réponse, comparaison avec un modèle, courbe d'intonation.
- Notes sur 100 : prononciation mot à mot, accent tonique, intonation, fluidité.
- 18 sujets d'écrit supplémentaires.

## Fonctionnement de l'analyse vocale

Tout tourne dans le navigateur, sur l'ordinateur de l'utilisateur :

1. [Whisper base.en](https://huggingface.co/onnx-community/whisper-base.en) transcrit la réponse.
2. Un modèle [wav2vec2 charsiu](https://huggingface.co/mnaoizyyy/charsiu-js-models) calcule la probabilité de chaque phonème toutes les 10 ms.
3. `js/score.js` aligne ces phonèmes sur le texte, note chaque son, puis mesure la hauteur, l'énergie, la durée et les pauses.

Les modèles (environ 200 Mo) sont téléchargés une fois depuis Hugging Face, puis gardés en cache.

L'email, la discussion et l'interview se notent avec une clé Gemini gratuite (l'audio de l'interview est alors envoyé à Google) ou par copier-coller dans Claude.

## Limites

- La conversion en score de 1 à 6 est une estimation : ETS ne publie pas sa table.
- La note de prononciation a été calibrée sur des voix de synthèse (94 pour une voix native, 55 pour une voix française lisant l'anglais), pas sur un panel de candidats.
- Navigateurs conseillés : Chrome ou Edge sur ordinateur.

## Mise en ligne

Settings, Pages, « Deploy from a branch », `main`, `/ (root)`. En local : `python3 -m http.server` puis `http://localhost:8000`.

## Composants tiers

Transformers.js (Apache 2.0, chargé depuis jsDelivr en version figée 4.4.0), ONNX Runtime Web (MIT), charsiu-js (MIT, voir `vendor/g2p/ATTRIBUTION.md`), Figtree et Source Serif 4 (OFL). Voix : Kokoro-82M (Apache 2.0) et Piper, entraîné sur VCTK (CC BY 4.0, CSTR, University of Edinburgh).
