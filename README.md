<div align="center">
  <img src="pb_public/logo_2026.png" alt="Logo ISATI" width="160">
  <h1>Backend ISATI : projet V&V</h1>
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

| Type        | Ce que l'on veut vérifier                                                                    | Outils                          | État    |
| ----------- | -------------------------------------------------------------------------------------------- | ------------------------------- | ------- |
| Unitaire    | Les calculs isolés : horaires des salles, délai entre deux changements de pseudo             | Vitest                          | Fait (89 tests) |
| Intégration | Les règles du serveur : comptes, permissions, WEI, salles, organigramme, mails, tâches       | Vitest, SDK PocketBase, Mailpit | En cours (7 tests) |
| Sécurité    | Un utilisateur ne peut ni lire ni modifier ce qui ne le concerne pas                         | Vitest, SDK PocketBase          | À faire |
| Performance | Le serveur tient la charge quand tout le monde se connecte pendant le WEI                    | k6                              | À faire |

Les tests de sécurité et de performance se font en local ou sur un serveur de test, **jamais sur isati.org**.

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

Les tests unitaires n'ont pas besoin du serveur, seulement de [Node.js](https://nodejs.org/) 24 ou plus récent :

```sh
npm install
npm test
```

Les tests E2E de `isati-website-VV` utilisent aussi ce serveur (`npm run test:e2e` dans le dépôt du front).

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
