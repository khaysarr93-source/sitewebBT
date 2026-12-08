# BARAKA TRANSIT — Plateforme Web Chine ↔ Sénégal

Site web officiel et outil de gestion opérationnelle pour **BARAKA TRANSIT** (*Transit, transport et accompagnement à l'importation depuis la Chine vers le Sénégal*, créée en **2024**).

- **Bureau Dakar :** Ouest Foire
- **Dépôt Dakar :** Parcelles Assainies Unité 17
- **Téléphones / WhatsApp :** `78 923 51 26` / `70 116 66 89`
- **E-mail :** `contact@barakatransit.com`

---

## Pages disponibles

| Page | Rôle |
| --- | --- |
| `index.html` | Accueil, présentation, avantages, aperçu des 7 services, témoignages, suivi rapide & WhatsApp |
| `services.html` | Détail des 7 services (Alibaba/1688, CFA/RMB/Alipay/WeChat Pay, Express, Aérien, Maritime, Suivi, Dédouanement) |
| `produits.html` | Catalogue public des produits publiés depuis l'administration (avec filtre par catégorie et commande directe) |
| `commande.html` | Constructeur de bon de commande multi-articles Alibaba / 1688 avec conversion RMB/FCFA |
| `tarifs.html` | Grilles tarifaires, simulateur de fret interactif & convertisseur CFA ↔ RMB |
| `suivi.html` | Suivi de colis en 6 étapes avec bordereau imprimable |
| `apropos.html` | Histoire (création en 2024), mission, vision, engagements & implantations à Dakar |
| `contact.html` | Coordonnées, localisation Maps & formulaire de demande connecté |
| `mentions-legales.html` | Mentions légales, Conditions Générales de Transport & confidentialité |
| `admin.html` | Espace équipe protégé (colis + photo preuve + reçu PDF, produits, confiance/clients, demandes, tarifs, export CSV Excel) |

---

## Logos haute résolution
- `assets/images/logo-officiel.svg` : version vectorielle officielle (résolution infinie).
- `assets/images/logo-officiel-hd.png` : export HD (`1600×1120`) pour aperçus Open Graph, WhatsApp Business et impression.
- `assets/images/logo.svg` & `assets/images/logo-light.svg` : déclinaisons horizontales pour l'en-tête et le pied de page.

---

## Démarrage en local (Node.js — zéro dépendance)

```powershell
cd C:\Users\SOSmaths\.gemini\antigravity\scratch\baraka-transit
node server.js
```

Ouvrez ensuite `http://127.0.0.1:3000`.

### Accès Super Admin (`http://127.0.0.1:3000/admin.html`)
- **E-mail :** `ngouyefama17@gmail.com` *(Super Admin — accès complet)*
- **Mot de passe initial :** `Admin2026` *(modifiable directement dans l'onglet **Paramètres & Tarifs** → **Modifier mon mot de passe**, ou via la variable `ADMIN_PASSWORD` avant création de `data/db.json`)*

---

## Déploiement sur Vercel + Firebase Cloud (`site-web-bt`)

L'hébergement web est configuré pour **Vercel** (`vercel.json`, `.vercelignore`), tandis que la base de données temps réel (**Cloud Firestore**), l'authentification (**Firebase Auth**) et **Google Analytics** (`G-CEX07JHQG2`) tournent sur votre projet Firebase **`site-web-bt`** :

1. Dans la **Console Firebase** (`site-web-bt`), activez **Authentication (E-mail/Mot de passe)** et créez l'utilisateur `ngouyefama17@gmail.com` avec le mot de passe `Admin2026`, activez **Cloud Firestore**, puis publiez les règles de `firestore.rules`.
2. Déployez le site sur **Vercel** :
   - **Via GitHub** : importez le dossier `baraka-transit` sur https://vercel.com/new (Framework Preset : *Other*, Build Command : vide, Output Directory : `.`), ou
   - **Via CLI** :
     ```powershell
     cd C:\Users\SOSmaths\.gemini\antigravity\scratch\baraka-transit
     npx vercel --prod
     ```
3. Dans **Vercel → Settings → Domains**, connectez votre nom de domaine **`barakatransit.com`**.
4. Ouvrez `https://barakatransit.com/admin.html` et connectez-vous pour initialiser automatiquement vos paramètres (création 2024, tarifs, taux RMB) dans Firestore.
