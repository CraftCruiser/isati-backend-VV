<div align="center">
  <img src="pb_public/logo_2026.png" alt="Logo ISATI" width="160">
  <h1>Backend ISATI : projet V&V</h1>
  <h3>Binôme : Victor Dessaigne et Corentin Dubus</h3>
</div>

Ce dépôt est un fork du [backend du site du BDE ISATI](https://github.com/BDE-ISATI/isati-backend), l'association étudiante de l'ESIR. Nous l'utilisons pour notre projet de validation et vérification : le but est d'ajouter des tests à un serveur qui n'en avait aucun.

## Le projet

Le serveur gère les comptes, les permissions et surtout le **WEI** (week-end d'intégration) : inscriptions, équipes, défis, preuves et scores. Il fournit aussi l'**état des salles** de l'ESIR, lu dans l'emploi du temps ADE, et l'**organigramme** du BDE affiché sur la page d'accueil.

Le projet est séparé en deux dépôts :

| Dépôt                         | Rôle                                                     | Technologies                      |
| ----------------------------- | -------------------------------------------------------- | --------------------------------- |
| `isati-website-VV`            | Le front : ce que voit l'utilisateur                     | React, TypeScript, Vite, Tailwind |
| `isati-backend-VV` (celui-ci) | Le back : données, comptes, permissions et règles du WEI | PocketBase, JavaScript            |

[PocketBase](https://pocketbase.io/) est un serveur tout-en-un : base SQLite, API et interface d'administration. Nos règles s'y ajoutent à deux endroits :

- les **règles d'accès** des collections (`pb_migrations/`) : qui peut lire ou écrire ;
- les **hooks** (`pb_hooks/`) : du JavaScript exécuté à chaque requête ou à heure fixe.

## Les tests

La liste complète, avec ce qui est fait et ce qui reste à faire, est dans [docs/test.md](docs/test.md).

| Type        | Ce que l'on veut vérifier                                                              | Outils                          | État                |
| ----------- | -------------------------------------------------------------------------------------- | ------------------------------- | ------------------- |
| Unitaire    | Les calculs isolés : horaires des salles, délai entre deux changements de pseudo       | Vitest                          | Fait (89 tests)     |
| Intégration | Les règles du serveur : comptes, mails, salles, organigramme, WEI, tâches automatiques | Vitest, SDK PocketBase, Mailpit | Fait (42 tests)     |
| Sécurité    | Un utilisateur ne peut ni lire ni modifier ce qui ne le concerne pas                   | Vitest, SDK PocketBase          | Fait (28 tests)     |

Tous les tests se font en local, **jamais sur isati.org**.

## Bugs trouvés

En préparant les tests, nous avons essayé les règles à la main sur un serveur local. Les principaux bugs :

- un compte non vérifié peut être supprimé bien avant 24 h ;
- le rôle de chef d'équipe n'est jamais retiré après le WEI ;
- plusieurs preuves envoyées en même temps pour un même défi sont acceptées ;
- les équipes, défis et lieux cachés peuvent être devinés avec un filtre de recherche ;
- un lien `https://www.instagram.com/...` est refusé dans l'organigramme, alors que le formulaire du front le propose en exemple.

Les autres sont dans [docs/test.md](docs/test.md). Comme pour le front, nous ne les corrigeons pas : chaque bug marqué (BUG) aura un test qui décrit le comportement attendu.

## Installation

1. Télécharger [PocketBase 0.39.11](https://github.com/pocketbase/pocketbase/releases/tag/v0.39.11) et mettre l'exécutable à la racine de ce dépôt (il n'est pas versionné).
2. Créer un compte administrateur :

   ```sh
   ./pocketbase superuser upsert admin@example.com motdepasse123
   ```

3. Démarrer le serveur, qui crée la base au premier lancement :

   ```sh
   ./pocketbase serve --automigrate=false
   ```

L'API répond sur http://127.0.0.1:8090 et l'administration est sur http://127.0.0.1:8090/_/.

`--automigrate=false` évite de créer un fichier dans `pb_migrations/` si l'on touche au schéma depuis l'administration. Il faut retirer cette option pour modifier le schéma volontairement.

### Configuration

Il n'y a pas de fichier `.env` : tout se règle dans l'administration. La base de départ est vide, sans rôle ni permission.

| Réglage                       | Utilité                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------- |
| Settings > Mail settings      | Serveur d'envoi des mails. En local : Mailpit, hôte `127.0.0.1`, port `1025`                |
| Settings > Application        | Adresse du site (pour les liens des mails) et limite du nombre de requêtes                  |
| Collection `room_sync_config` | Un seul enregistrement : `ics_url` (lien ADE) et `room_names`, par exemple `["B2", "B10"]`  |
| Collections `policies`, `roles` | Une permission est une `action` sur une `resource`. Un rôle regroupe des permissions      |

Deux valeurs sont écrites en dur dans le code : le rôle des chefs d'équipe doit avoir le code `team_leader_wei`, et la permission `view` sur `validations` doit avoir l'identifiant `polviewvalidati`.

## Lancer les tests

À préparer une seule fois :

1. Installer [Node.js](https://nodejs.org/) 24 ou plus récent, puis les dépendances :

   ```sh
   npm install
   ```

2. Mettre l'exécutable PocketBase à la racine du dépôt (étape 1 de l'[installation](#installation)).
3. Installer [Mailpit](https://mailpit.axllent.org/docs/install/), qui reçoit les mails de test. Sous Windows : `winget install axllent.mailpit`, puis ouvrir un nouveau terminal.

Les tests unitaires n'ont besoin que de la première étape.

| Commande                                           | Effet                                                   |
| -------------------------------------------------- | ------------------------------------------------------- |
| `npm test`                                         | Lance tous les tests                                    |
| `npm run test:unit`                                | Lance seulement les tests unitaires                     |
| `npm run test:integration`                         | Lance les tests d'intégration et de sécurité            |
| `npx vitest run tests/integration/security`        | Lance seulement les tests de sécurité                   |
| `npx vitest --project unit`                        | Relance les tests unitaires à chaque modification       |
| `npx vitest run tests/integration/login.test.js`   | Lance un seul fichier                                   |

Il n'y a rien d'autre à démarrer : les tests d'intégration lancent PocketBase et Mailpit avec une base vide, puis les arrêtent. Ils ne touchent pas à `pb_data/`.

Le résultat affiche 7 tests en « expected fail ». C'est normal : ils décrivent des [bugs](#bugs-trouvés) que nous avons laissés. Si un bug est corrigé un jour, son test échouera pour le signaler.

En cas de problème :

- `spawn mailpit ENOENT` : Mailpit n'est pas installé, ou le terminal n'a pas été rouvert ;
- `pocketbase.exe ENOENT` : l'exécutable PocketBase n'est pas à la racine du dépôt ;
- port déjà utilisé : fermer le programme qui occupe le port 8091 (PocketBase), 8026 ou 1026 (Mailpit). Les tests E2E du front utilisent les mêmes ports, il ne faut pas les lancer en même temps.

Les tests E2E sont dans `isati-website-VV` et utilisent aussi ce serveur (`npm run test:e2e` dans le dépôt du front).

## Organisation

```
pb_hooks/                    règles du serveur, un fichier par collection
├── routes.pb.js             inscription, suppression de compte, WEI, équipes
├── sync_rooms.pb.js         mise à jour des salles à la demande
├── organigramme_member.pb.js  droits sur l'organigramme
├── crons.pb.js              tâches automatiques
├── utils/                   fonctions partagées (permissions, salles, mails...)
└── views/                   modèles des mails
pb_migrations/               structure de la base
pb_public/                   fichiers servis tels quels
pb_data/                     base et fichiers envoyés (non versionné)
tests/unit/                  tests unitaires
tests/integration/           tests d'intégration
└── security/                tests de sécurité
docs/test.md                 liste des tests
```

### Tâches automatiques

| Tâche                     | Quand (UTC)       | Effet prévu                                                        |
| ------------------------- | ----------------- | ------------------------------------------------------------------ |
| `sync_rooms`              | Toutes les 15 min | Met à jour les salles                                              |
| `cleanup_unverified`      | Toutes les heures | Supprime les comptes non vérifiés après 24 h                       |
| `purge_proofs`            | 3 h               | Supprime les fichiers de preuve 7 jours après le WEI, sauf archivés |
| `wei_leader_role_cleanup` | 4 h               | Retire le rôle de chef d'équipe 7 jours après le WEI               |

## Licence

Le serveur d'origine est développé par le [BDE ISATI](https://github.com/BDE-ISATI) et distribué sous licence GNU AGPL v3, voir [LICENSE](LICENSE). Ce fork garde la même licence.
