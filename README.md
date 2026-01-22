# Dougs Test - Application NestJS

## Prérequis

- Node.js (version 20 ou supérieure)
- npm

## Installation

1. Installer les dépendances :

```bash
npm install
```

2. Configuration de l'environnement :

Créer un fichier `.env` à la racine du projet en copiant le fichier d'exemple :

```bash
cp .env.example .env
```

Puis modifier les variables d'environnement selon vos besoins :

```env
# Configuration du serveur
PORT=3000
NODE_ENV=development

# Configuration CORS
# Pour plusieurs origines, utiliser des valeurs séparées par des virgules
# Exemple: http://localhost:3000,http://localhost:4200
ALLOWED_ORIGINS=*
```

## Lancement de l'application

### Mode développement (recommandé)

```bash
npm run start:dev
```

L'application sera accessible sur `http://localhost:3000`

### Autres modes

```bash
# Mode développement sans watch
npm run start

# Mode debug
npm run start:debug

# Mode production
npm run build
npm run start:prod
```

## Tests

```bash
# Tests unitaires
npm run test

# Tests en mode watch
npm run test:watch

# Tests e2e
npm run test:e2e

# Couverture de code
npm run test:cov
```

## Autres commandes utiles

```bash
# Linter le code
npm run lint

# Formater le code
npm run format
```
