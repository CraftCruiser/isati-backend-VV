# Liste des tests

- `[x]` : fait
- `[ ]` : à faire
- (BUG) : le test décrit un bug du serveur qui n'est pas encore corrigé

## Back

### Tests unitaires (89 tests)

**Salles** (`utils/rooms.js`)

- [x] **Heure de Paris** : heure d'été et d'hiver, changement de jour, minute exacte du changement d'heure, plusieurs années
- [x] **Dates du planning** : date UTC, date locale, journée entière, date invalide
- [x] **Lecture du planning** : lignes coupées, caractères spéciaux, événement sans lieu
- [x] **Noms des salles** : majuscules, espaces, plusieurs salles pour un même cours
- [x] **Cours rapprochés** : fusion jusqu'à 15 min d'écart, cours qui se chevauchent, jours différents
- [x] **Jours gardés** : aujourd'hui et les 3 suivants, cours qui dépasse minuit
- [x] **Configuration** : lien manquant, liste de salles invalide, doublon

**Comptes**

- [x] **Délai entre deux changements de pseudo** (`utils/username.js`) : 14 jours, arrondi du nombre de jours restants
- [x] **Permissions** (`utils/permissions.js`) : permission exacte, `all:all`, aucun rôle, mauvaise ressource

### Tests d'intégration (42 tests)

**Comptes**

- [x] **Inscription** : cas normal, domaine refusé, mots de passe différents, pseudo ou email déjà pris
- [x] **Connexion** : refusée si l'email n'est pas vérifié, acceptée ensuite
- [x] **Mails** : vérification et mot de passe oublié. Amazon SES est remplacé par Mailpit pendant les tests.

**Salles et organigramme**

- [x] **Mise à jour des salles** : salles créées à partir d'un faux planning, anciens horaires gardés si le planning est en panne
- [x] **Accès à l'organigramme** : lecture publique, modification réservée aux personnes autorisées
- [x] (BUG) **Lien Instagram** : `https://www.instagram.com` est refusé, seul `https://instagram.com` est accepté

**WEI**

- [x] **Inscription au WEI** : cas normal, étudiant non E1, inscriptions fermées, déjà inscrit
- [x] **Envoi d'une preuve** : cas normal, défi fermé, étudiant sans équipe, preuve en double
- [x] (BUG) **Preuves envoyées en même temps** : plusieurs sont acceptées pour le même défi
- [x] **Revue d'une preuve** : sans permission, refus sans motif, le score de l'équipe augmente si elle est acceptée

**Tâches automatiques**

- [x] (BUG) **Comptes non vérifiés** : supprimés parfois avant 24 h
- [x] (BUG) **Rôle de chef d'équipe** : jamais retiré après le WEI

### Tests de sécurité (28 tests)

- [x] **Données des autres** : changer l'identifiant dans une requête ne donne pas accès au compte ou aux preuves de quelqu'un d'autre
- [x] **Élévation de privilèges** : envoyer `roles`, `verified` ou `points_awarded` ne donne aucun droit ni aucun point
- [x] (BUG) **Recherche sur les données cachées** : un filtre permet de deviner le nom d'une équipe, d'un défi ou d'un lieu
- [x] **Mise à jour des salles** : `POST /api/isati/sync-rooms` est réservé aux administrateurs
- [x] **Fichiers protégés** : une preuve n'est pas téléchargeable sans autorisation
- [x] **Session** : l'ancien token ne marche plus après un changement de mot de passe

## Non testé

- **PocketBase** : il a ses propres tests, nous testons seulement nos règles.
- **ADE, Amazon SES, Route53 et S3** : ce sont des services externes, nous ne testons pas leur fonctionnement.
- **Le reste du serveur** : nous avons gardé les parcours principaux et les bugs les plus importants. La gestion des équipes et des factions ou la suppression d'un compte, par exemple, n'ont pas de test d'intégration.

Bugs constatés à la main, sans test prévu :

- message trop vague à l'inscription pour un mot de passe trop court ou un domaine en majuscules ;
- `alice@` et `ALICE@` créent deux comptes ;
- une erreur est affichée à la suppression d'un compte si les mails sont en panne, alors que le compte est supprimé ;
- un WEI ne peut pas être supprimé, même avec la permission ;
- les preuves en attente sont invisibles pour un rôle `all:all` ;
- un membre de l'organigramme est accepté sans nom ni rôle ;
- les preuves sont supprimées jusqu'à un jour trop tôt après le WEI ;
- un étudiant peut archiver sa propre preuve à l'envoi ;
- la composition des équipes est visible avant le début du parcours ;
- un `.exe` renommé en `.png` ou un `.html` est accepté comme preuve.
