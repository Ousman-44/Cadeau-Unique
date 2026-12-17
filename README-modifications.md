# Mise à jour — Cadeau Mystère
Copier les fichiers de cette archive dans le dépôt GitHub existant en respectant les sous-dossiers. Ne pas supprimer le reste du projet.

Fichiers modifiés : gemini.js, database.js, server.js, public/app.js, public/style.css, public/index.html et test/app.test.js.

- Gemini renvoie le statut et l'indice du cadeau le plus proche.
- Le serveur vérifie l'indice et récupère le texte original, sans transmettre la liste ni l'identité de l'offreur.
- L'interface affiche le cadeau original uniquement en cas de statut similar, sur les deux boutons : Tester et Ajouter. Un doublon fort reste bloqué sans révéler son texte.
- Le bouton Ajouter quand même reste disponible après avertissement.
- Aucun changement de tables, de configuration Render, de prénoms ni de clé Gemini. Ne remplace pas render.yaml : cela conserve tes règles d'accès PostgreSQL.

Après remplacement : npm test, puis git add ., git commit -m "Afficher le cadeau similaire", git push. Render redéploie si le déploiement automatique est activé ; sinon Manual Deploy > Deploy latest commit.
Les tests automatiques passent avec Gemini et PostgreSQL simulés. Il faut vérifier un exemple réel après le déploiement.

Confidentialité : une personne peut désormais découvrir le texte d'un cadeau en essayant une idée proche, y compris pour elle-même. Aucun accès global à la base n'est ajouté.
