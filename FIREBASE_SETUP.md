# Configuration Firebase pour WebMail

Sans les variables ci-dessous, Firebase Admin répond `16 UNAUTHENTICATED`.

### 1. Configurer les variables d'environnement

Copiez `.env.example` en `.env.local`. Exemple pour ce projet :

```bash
# Configuration Firebase Client (Frontend)
NEXT_PUBLIC_FIREBASE_API_KEY=votre_api_key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=webmail-b926e.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=webmail-b926e
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=webmail-b926e.appspot.com
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=votre_sender_id
NEXT_PUBLIC_FIREBASE_APP_ID=votre_app_id

# Configuration Firebase Admin (Backend)
FIREBASE_ADMIN_PROJECT_ID=webmail-b926e
FIREBASE_ADMIN_CLIENT_EMAIL=firebase-adminsdk-xxxx@webmail-b926e.iam.gserviceaccount.com
FIREBASE_ADMIN_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nvotre_cle_privee\n-----END PRIVATE KEY-----\n"

# Clé de chiffrement des mots de passe email, côté serveur uniquement
# (générer avec : openssl rand -base64 32)
ENCRYPTION_KEY=une_cle_secrete_forte
```

### 2. Récupérer les valeurs depuis Firebase Console

1. Allez sur https://console.firebase.google.com/project/webmail-b926e
2. **Pour les variables CLIENT** :
   - Paramètres du projet > Général > Vos applications > Configuration SDK
3. **Pour les variables ADMIN** :
   - Paramètres du projet > Comptes de service > Générer une nouvelle clé privée
   - Copiez les valeurs du fichier JSON téléchargé

### 3. Alternative avec le fichier de compte de service

Gardez le fichier JSON hors du dépôt et indiquez son chemin :

```bash
GOOGLE_APPLICATION_CREDENTIALS=/chemin/vers/compte-de-service.json
```

### 4. Déployer les index et les règles Firestore

```bash
firebase deploy --only firestore:indexes --project webmail-b926e
firebase deploy --only firestore:rules --project webmail-b926e
```

### 5. Redémarrer l'application

```bash
npm run dev
```

## Test

Une fois configuré, l'erreur d'authentification devrait disparaître et vous devriez pouvoir :

- Configurer vos emails
- Synchroniser les emails
- Envoyer des emails
