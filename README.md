# Cadeau Mystère — version Gemini / Render

Application mobile et ordinateur, sans compte utilisateur, sans historique visible et sans annulation depuis l'interface.

## Ce que fait l'application

- Sélection d'un destinataire dans une liste prédéfinie (configurable sans modifier le code).
- Saisie libre d'une idée de cadeau.
- **Tester une idée** : Gemini analyse les cadeaux de ce destinataire mais aucun cadeau n'est écrit dans PostgreSQL.
- **Ajouter un cadeau** : Gemini analyse à nouveau les données, puis le serveur enregistre le cadeau si aucun doublon fort n'est détecté.
- Si l'idée ressemble à un cadeau enregistré, une confirmation permet de l'ajouter si elle est réellement différente. Un doublon fort est refusé.
- Un seul statut est transmis au navigateur : aucun nom de cadeau existant, auteur ou historique n'est accessible.
- Analyse Gemini systématique, même si aucun cadeau n'est encore enregistré.
- En cas d'échec de Gemini, aucun cadeau n'est enregistré. Aucun résultat de disponibilité n'est inventé.

## 0. Prérequis et conditions Gemini

Créer un compte GitHub, Render et Google AI Studio. Consulter les conditions Gemini avant de partager l'application : https://aistudio.google.com/docs/terms

Google réserve l'API aux développeurs pour des usages professionnels ou commerciaux et impose des restrictions sur les applications accessibles aux mineurs. Pour les utilisateurs de l'EEE (dont la France), de Suisse et du Royaume-Uni, le partage d'une application cliente exige des services payants. Une clé gratuite ne suffit donc pas nécessairement. Ce projet est un prototype technique ; ne le mets à disposition de ta famille avec Gemini que si l'usage respecte ces conditions. Le compte Google AI Plus ne couvre pas la facturation API. Si l'usage n'est pas compatible, choisir un autre fournisseur ou une analyse locale plutôt que contourner les règles.

## 1. Obtenir la clé Gemini

1. Ouvrir https://aistudio.google.com/apikey
2. Créer une clé dans un projet Google Cloud autorisé et, si nécessaire, associer sa facturation. Vérifier les quotas.
3. Copier la clé. Ne pas la partager, ne pas la copier dans le code ou sur GitHub.
4. La conserver pour le paramètre GEMINI_API_KEY sur Render.

Le modèle choisi est gemini-3.1-flash-lite, modifiable via GEMINI_MODEL. Réponse JSON contrainte, pas de recherche Web, pas d'outil externe. Documentation : https://aistudio.google.com/docs/models/gemini-3.1-flash-lite

## 2. Mettre le code sur GitHub

Décompresser l'archive, ouvrir le dossier contenant directement package.json et render.yaml dans VS Code.

Créer un dépôt GitHub privé vide, par exemple cadeau-mystere. Ne pas initialiser avec un README si tu utilises ces commandes. Dans le terminal :

    git init
    git add .
    git commit -m "Initialisation de Cadeau Mystère"
    git branch -M main
    git remote add origin https://github.com/TON-PSEUDO/cadeau-mystere.git
    git push -u origin main

Remplacer TON-PSEUDO par le vrai pseudo. Si tu as déjà un dépôt Git, ne relance pas git init et ne recrée pas l'origine : copie les fichiers du projet, vérifie git status, puis commit et push vers la branche existante.

Le fichier .env.example contient seulement des exemples ; .gitignore exclut les vraies variables locales. Ne jamais pousser .env, la clé ni un export SQL de données.

## 3. Déployer sur Render automatiquement (recommandé)

1. Ouvrir https://dashboard.render.com/
2. New > Blueprint.
3. Connecter GitHub, choisir le dépôt et la branche main. Le fichier render.yaml doit être à la racine.
4. Vérifier le plan Free pour les deux ressources créées : Web Service Node et PostgreSQL dans la région Frankfurt.
5. Dans les variables demandées, saisir les valeurs suivantes :
   - GEMINI_API_KEY : ta véritable clé Google.
   - FAMILY_NAMES : la liste des destinataires séparés par des virgules. Exemple fictif : Maman,Papa,Alice,Bob. Choisir les vrais libellés, idéalement des prénoms ou surnoms uniques.
6. Appliquer le blueprint et attendre que le service soit Live.
7. Si la clé ou la liste est demandée après création : sélectionner le service Web > Environment > Add Environment Variable, remplir Key/Value, puis sauvegarder et redéployer.
8. Ouvrir l'URL onrender.com affichée par le service. Effectuer un test avec une idée fictive avant de partager.

DATABASE_URL est automatiquement injectée depuis la base liée. GEMINI_MODEL et DAILY_AI_LIMIT ont des valeurs par défaut dans render.yaml.
Documentation Render : https://render.com/docs/infrastructure-as-code

## 4. Alternative : déploiement manuel

Si tu as déjà créé une base PostgreSQL Render, tu peux la réutiliser. La configuration automatique crée une nouvelle base (Render n'autorise qu'une seule base Free active par espace de travail).
- New > Postgres, plan Free, région Frankfurt.
- New > Web Service, dépôt GitHub, runtime Node, même région.
- Build Command : npm install
- Start Command : npm start
- Health Check Path : /health
- Environment : ajouter DATABASE_URL (Internal Database URL de PostgreSQL), GEMINI_API_KEY, FAMILY_NAMES, GEMINI_MODEL et DAILY_AI_LIMIT (selon le tableau ci-dessous).
- Déployer. Si tu réutilises l'ancienne base de Cadeau Mystère, les cadeaux existants sont conservés à condition que les libellés normalisés des destinataires correspondent.

## 5. Variables d'environnement

| Variable | Obligatoire | Valeur |
| --- | --- | --- |
| DATABASE_URL | Oui | Fourni par Render / URL interne Postgres |
| GEMINI_API_KEY | Oui | Clé privée Google AI Studio |
| FAMILY_NAMES | Oui | Ex. Maman,Papa,Alice,Bob |
| GEMINI_MODEL | Non | gemini-3.1-flash-lite |
| DAILY_AI_LIMIT | Non | 100 |
| PORT | Non | Fourni par Render, 3000 en local |

Pour modifier les destinataires, change FAMILY_NAMES dans Environment puis redéploie. Garder les mêmes libellés pour ne pas séparer les cadeaux d'une même personne. Deux mêmes prénoms doivent être distingués, par exemple "Paul oncle" et "Paul cousin". Les noms sont visibles dans le menu, mais les cadeaux ne sont pas transmis.

## 6. Tester en local

Node.js 22 ou 24 recommandé. Avec une base PostgreSQL locale :
    npm install
    npm test
Créer .env depuis .env.example (renseigner DATABASE_URL, GEMINI_API_KEY, FAMILY_NAMES) puis :
    npm run dev
Ouvrir http://localhost:3000.

Les tests npm test ne nécessitent ni clé ni base réelle : Gemini et PostgreSQL sont simulés. Ils vérifient les appels Gemini, la structure JSON, la séparation entre test et ajout, la confirmation, les restrictions de destinataires, les erreurs, le plafond quotidien et l'absence de liste publique. Il faut encore faire un essai en production avec une clé autorisée et PostgreSQL réel.

## 7. Organisation du code

- server.js : serveur HTTP, validation et routes
- config.js : variables d'environnement et destinataires
- gemini.js : prompt, appel REST Gemini et validation de la réponse
- database.js : création des tables PostgreSQL, stockage, compteur quotidien persistant, verrou de transaction lors des ajouts
- public/index.html : interface
- public/style.css : design responsive minimaliste
- public/app.js : appels API et affichage des états
- test/app.test.js : tests automatisés
- render.yaml : configuration de déploiement
- .env.example et .gitignore : configuration locale et exclusion des secrets

Routes : GET /api/recipients (destinataires seulement), POST /api/check (analyse), POST /api/add (analyse et inscription), GET /health (état). Aucune route GET de cadeaux ni de suppression.

## 8. Coûts, confidentialité et limites

- Le service ne demande pas de connexion : toute personne connaissant son URL peut tester et ajouter un cadeau. Ne publie pas l'URL largement ; les balises noindex ne sont pas une mesure de contrôle d'accès.
- La clé est stockée côté serveur, les données ne sont pas exposées dans la réponse API. Les descriptions proposées et enregistrées pour un seul destinataire sont envoyées à Gemini, pas son nom. Évite de saisir des informations personnelles dans les descriptions.
- Le serveur limite par défaut à 100 demandes IA par jour UTC (compteur PostgreSQL persistant même après la mise en veille). Cela inclut les essais et les échecs. Il limite aussi à 3 analyses simultanées et 100 cadeaux par destinataire. Ce plafond local n'est pas un plafond garanti de dépenses Google Cloud, notamment si la même clé est utilisée ailleurs.
- L'analyse IA peut produire des faux positifs et faux négatifs, surtout lorsque les descriptions sont vagues. Une égalité textuelle normalisée est également bloquée, mais le reste est décidé par Gemini. En l'absence de preuve de similarité, elle peut se tromper.
- Le plan Web Service gratuit Render se met en veille après 15 minutes ; le premier accès peut prendre environ une minute. La base gratuite expire 30 jours après création. Choisis une offre durable ou sauvegarde les données si tu veux conserver le registre au-delà de Noël.
- Tarifs Gemini : https://aistudio.google.com/docs/pricing ; limites Render : https://render.com/docs/free
- Si les ajouts ne sont plus corrects, le propriétaire peut intervenir directement dans PostgreSQL. Il n'y a pas de bouton de suppression dans l'application, conformément au choix de ne pas autoriser l'annulation.
