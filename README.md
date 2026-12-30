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
- Synchronisation avec Firebase
- Interface intuitive de gestion des contacts

### 📅 Calendrier

- Gestion des événements avec différentes priorités
- Catégorisation des événements (réunions, tâches, rappels, personnel, autre)
- Vue par mois, semaine, jour et agenda
- Interface personnalisée en français
- Synchronisation avec Firebase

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

L'ordre compte :

1. Ajouter `ENCRYPTION_KEY` (nouvelle valeur) à l'hébergement, en gardant `NEXT_PUBLIC_ENCRYPTION_KEY` pour l'instant.
2. Déployer les index : `firebase deploy --only firestore:indexes --project <id>`, et attendre la fin de leur construction.
3. Déployer l'application.
4. Déployer les règles : `firebase deploy --only firestore:rules --project <id>`.
5. Synchroniser chaque compte une fois : son mot de passe est rechiffré à ce moment.
6. Supprimer `NEXT_PUBLIC_ENCRYPTION_KEY`, redéployer, puis changer les mots de passe des boîtes, car l'ancienne clé était publique.

## 👥 Contribution

Les contributions sont les bienvenues ! N'hésitez pas à ouvrir une issue ou une pull request.

## 📄 Licence

MIT
