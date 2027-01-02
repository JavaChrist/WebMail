# WebMail - Application de Messagerie Web

## 📋 Description

WebMail est une application de messagerie web moderne développée avec Next.js, Firebase et TailwindCSS. Elle permet de gérer vos emails, contacts et calendrier dans une interface élégante et intuitive.

## 🚀 Fonctionnalités

### 📧 Gestion des Emails

- Configuration IMAP/SMTP pour la connexion à un ou plusieurs compte email
- Synchronisation des emails avec chiffrement sécurisé des mots de passe
- Lecture, envoi et gestion des emails
- Support des pièces jointes
- Interface utilisateur moderne et réactive
- Gestion des brouillons et des emails envoyés

### 👥 Gestion des Contacts

- Création, modification et suppression de contacts
- Organisation des contacts par catégories
- Recherche rapide de contacts
- Anniversaires, avec ou sans l'année, repris des fichiers vCard
- Personnes et envois automatiques (newsletters, notifications) séparés, fiches de même nom regroupées
- Classement par nom, site de l'adresse, entreprise, ville ou catégorie
- Ménage assisté : lots proposés, correspondants mis à l'abri d'après les messages envoyés, sauvegarde avant suppression
- Sélection multiple : classer, exporter ou supprimer en une fois
- Synchronisation avec Firebase
- Interface intuitive de gestion des contacts

### 📅 Calendrier

- Gestion des événements avec différentes priorités
- Catégorisation des événements (réunions, tâches, rappels, personnel, autre)
- Vue par mois, semaine, jour et agenda
- Interface personnalisée en français
- Synchronisation avec Firebase

### ✅ Tâches

- Listes personnelles, échéance, priorité et notes
- Vues Aujourd'hui, À venir, Toutes et Terminées, rangées par échéance
- Ajout rapide, recherche dans toutes les listes

### 👤 Profil

- Coordonnées et photo, gardées avec les réglages du compte ; le prénom accueille sur la page Accueil

### ⌨️ Raccourcis clavier

- Touches d'IONOS, de Gmail ou d'Outlook au choix (Réglages, Général) ; « ? » affiche la liste

### 🏠 Accueil

- Blocs à ajouter, déplacer ou retirer : messages non lus, une ou plusieurs boîtes de réception (avec un nom au choix), rendez-vous du jour, 7 prochains jours, tâches à faire, anniversaires
- Un bloc se masque (ses réglages sont gardés) ou se supprime

### 🤖 Connecteur pour Claude, ChatGPT et un assistant personnel

- Adresse à ajouter dans l'assistant : `https://<votre-domaine>/mcp` (Réglages, Assistant IA)
- Emails (recherche, lecture, rangement, brouillons), agenda et contacts ; aucun envoi
- Assistant personnel (agent vocal ElevenLabs, par exemple) : même adresse, avec une clé créée dans les réglages, pour une seule boîte et un seul usage. « Interne » lit cette boîte et prépare des brouillons ; « Téléphone » ne lit rien et n'envoie que des documents commerciaux approuvés. Ni agenda, ni contacts
- Les envois par un assistant restent coupés tant que `CONNECTOR_ACTIONS` ne les permet pas (`send`, `documents`)
- Accès accordé sur une page de WebMail, révocable à tout moment ; changer `ENCRYPTION_KEY` oblige à reconnecter les assistants

## 🛠️ Technologies Utilisées

- Next.js 15 (App Router), React 19
- Firebase (Authentication, Firestore)
- TailwindCSS
- TypeScript
- ImapFlow, Mailparser et Nodemailer
- React Big Calendar
- Lucide Icons
- date-fns

## 🔒 Sécurité

- Authentification via Firebase, vérifiée côté serveur sur chaque route d'API
- Mots de passe de messagerie chiffrés en AES-256-GCM avec une clé connue du serveur seul
- Règles Firestore strictes : chacun n'accède qu'à ses données, et les comptes de messagerie ne sont écrits que par le serveur
- Courriels HTML nettoyés puis affichés dans une iframe isolée, images distantes bloquées par défaut
- Connexions IMAP/SMTP en TLS avec certificat vérifié, vers des serveurs publics uniquement

## 🔧 Configuration Requise

- Node.js 22
- Compte Firebase
- Compte email avec accès IMAP/SMTP

## ⚙️ Variables d'Environnement

Toutes les variables sont décrites dans [.env.example](.env.example). `ENCRYPTION_KEY` est obligatoire et ne doit jamais porter le préfixe `NEXT_PUBLIC_`, qui la publierait dans le navigateur.

### Pièces jointes de plus de 3 Mo

Vercel limite par défaut le corps d'une requête à 4,5 Mo. Après avoir relevé cette limite sur votre projet, ou sur un autre hébergement, augmentez `NEXT_PUBLIC_MAX_ATTACHMENTS_MB`.

## 🚀 Installation

1. Cloner le repository
2. Installer les dépendances : `npm install`
3. Copier `.env.example` en `.env.local` et le remplir (voir [FIREBASE_SETUP.md](FIREBASE_SETUP.md))
4. Lancer en développement : `npm run dev`

Vérifications : `npm run typecheck`, `npm run lint`, `npm test`.

## 🔄 Passer d'une version antérieure

Les comptes, mots de passe, messages, brouillons, contacts et événements existants sont conservés. L'ordre compte :

1. Déployer les index : `firebase deploy --only firestore:indexes --project <id>`, et attendre la fin de leur construction.
2. Déployer l'application, sans rien changer aux variables. Les comptes, existants ou nouveaux, continuent avec l'ancienne clé, et revenir à la version précédente reste possible.
3. Vérifier la réception et l'envoi, puis déployer les règles : `firebase deploy --only firestore:rules --project <id>`.
4. Ajouter `ENCRYPTION_KEY` (nouvelle valeur) et redéployer. Ne pas l'ajouter plus tôt : l'ancienne version l'utiliserait et ne saurait plus lire les mots de passe.
5. Synchroniser chaque compte une fois : son mot de passe est rechiffré à ce moment. L'ancienne version ne peut plus le lire ensuite.
6. Supprimer `NEXT_PUBLIC_ENCRYPTION_KEY`, redéployer, puis changer les mots de passe des boîtes, car l'ancienne clé était publique.

À la première synchronisation, les états « lu » et « favori » enregistrés par l'ancienne version sont transmis au serveur de messagerie. Dans les dossiers déjà synchronisés, l'historique plus ancien n'est pas importé, pour ne pas faire réapparaître des messages supprimés. Supprimer puis recréer le compte importe les 90 derniers jours.

## 👥 Contribution

Les contributions sont les bienvenues ! N'hésitez pas à ouvrir une issue ou une pull request.

## 📄 Licence

MIT
