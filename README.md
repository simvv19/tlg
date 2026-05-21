# Telegram Auth Railway + Account Control Center

## Account Control Center

Dashboard pour centraliser la gestion de comptes sociaux (Instagram / TikTok) sur tout
leur cycle de vie : création (Dolphin), migration (GeeLark), warmup, opération.
Remplace le Google Doc + CRM éparpillés par une base unique, utilisable par un VA via
l'interface web et par l'automatisation via l'API.

- **Interface** : ouvrir la racine du service (`/`) dans un navigateur.
- **Pipeline de statuts** : `new → created → to_migrate → migrated → warming → active → banned`.
- **Protection** (optionnelle) : définir `DASHBOARD_TOKEN` dans l'env. Le dashboard demande
  le token une fois et le stocke. Sans token configuré, l'accès est libre (dev).

### API (pour le GeeLark Skill / Claude Code)

| Méthode | Endpoint | Rôle |
|---|---|---|
| GET | `/api/accounts?status=&platform=` | Lister (filtres optionnels) |
| GET | `/api/accounts/:id` | Un compte |
| POST | `/api/accounts` | Créer (body = champs) |
| POST | `/api/accounts/bulk` | Créer en masse (`{accounts:[...]}`) |
| PATCH | `/api/accounts/:id` | Mettre à jour (statut, geelark_profile_id...) |
| DELETE | `/api/accounts/:id` | Supprimer |
| GET | `/api/stats` | Compteurs par statut / plateforme |

Boucle d'automatisation côté GeeLark : récupérer les comptes `to_migrate`, créer le phone
+ login via le Skill, puis `PATCH` le statut en `migrated` avec le `geelark_profile_id`.

### Lancer en local

```bash
npm install
node server.mjs   # http://localhost:3001
```

Les données sont dans `accounts.db` (SQLite, gitignored).

## Deploy on Railway

1. Create an account on [Railway](https://railway.app)
2. Create a new project -> Deploy from GitHub
3. Push this code to a GitHub repo and link it to Railway
4. Go to Variables in Railway and set:
   - TG_API_ID=21061542
   - TG_API_HASH=056606b3c5b50fc9cfd5e84ab36c0373
   - MOCK=0 (set to 1 to use mock mode)
5. Deploy the service. Railway will give you a public HTTPS URL.
6. In your frontend, call `?api=https://<your-project>.up.railway.app`
