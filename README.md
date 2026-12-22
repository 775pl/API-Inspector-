# API Inspector ++

Une petite extension Chrome pour voir ce que ta page envoie à une API sans avoir à fouiller dans DevTools.

Tu cliques sur l’icône, tu fais ta manip sur la page et tu rouvres le popup. Tu retrouves les appels XHR et fetch avec l’URL, la méthode, les headers, le payload, la réponse JSON et le temps de réponse.

## Installation

1. Télécharge le ZIP et décompresse-le.
2. Va dans `chrome://extensions/` et active le mode développeur.
3. Clique sur **Charger l’extension non empaquetée** et sélectionne le dossier qui contient `manifest.json`.
4. Épingle l’extension, c’est plus pratique.

## Pour comparer deux requêtes

Typiquement, t’as un webhook n8n qui passe dans un cas et qui te renvoie une 500 dans l’autre.

Sélectionne la requête qui passe, clique sur **Comparer**, puis sur celle qui plante. En rouge, ce que tu avais dans la première. En vert, ce que tu as dans la deuxième.

Tu peux aussi filtrer les erreurs (401, 403, 500…) ou récupérer la commande cURL. Pour rejouer une requête dans Postman, clique sur **Copier pour Postman**, puis colle le résultat dans **Import**.

## Deux trucs à savoir

- La capture démarre au premier clic sur l’icône. Si l’appel part au chargement de la page, recharger après. Tant que tu vois le badge **ON**, ça tourne, même avec le popup fermé. Clique sur **Arrêter** pour couper la capture.
- Chrome affiche un bandeau de débogage pendant la capture. C’est normal, l’extension utilise cette permission pour lire les réponses.

Les 150 derniers appels sont gardés en mémoire par onglet. Tout reste en local. Si tu partages un cURL, vérifie quand même qu’il n’y a pas de token ou de cookie dedans.