# ATM · Application Spring Boot + Angular sur l'ontologie OWL `atm1.0.owl`

Application web qui utilise le fichier OWL **`atm1.0.owl`** (ontologie de médecine traditionnelle
africaine, `http://www.icare4africa.org/tm-model`) comme **base de données** :

- lecture des classes, propriétés et individus (plantes, espèces, familles, formules, indications…) ;
- **création / modification / suppression** d'individus, **réécrites directement dans le fichier OWL**
  (format OWL/XML d'origine conservé) ;
- requêtes **SPARQL** (SELECT / ASK) sur les données à jour ;
- export du fichier OWL modifié.

```
atm-app/
├── backend/    Spring Boot 3.3 · Java 17+ · OWL API 5.5 (lecture/écriture OWL) · Apache Jena 5.2 (SPARQL)
└── frontend/   Angular 21 (composants standalone, signals)
```

## Prérequis

- Java 17 ou plus, Maven 3.9+
- Node.js 20.19+ / 22+ et npm (uniquement pour modifier ou relancer le front en mode développement)

## Démarrage rapide (une seule commande)

Le front Angular est déjà compilé dans `backend/src/main/resources/static` : Spring Boot le sert directement.

```bash
cd backend
mvn spring-boot:run
```

Ouvrir **http://localhost:8080**.

Ou en produisant un jar exécutable :

```bash
cd backend
mvn package
java -jar target/atm-backend-1.0.0.jar
```

## Mode développement (rechargement à chaud du front)

```bash
# Terminal 1
cd backend && mvn spring-boot:run

# Terminal 2
cd frontend && npm install && npm start
```

Ouvrir **http://localhost:4200** ; les appels `/api` sont redirigés vers le port 8080 (`frontend/proxy.conf.json`).

Pour recompiler le front dans le backend : `cd frontend && npm run build`
(sortie : `backend/src/main/resources/static`).

## Où sont les données ?

| Paramètre (`backend/src/main/resources/application.properties`) | Rôle |
|---|---|
| `ontology.file=./data/atm1.0.owl` | Fichier OWL utilisé comme base. Créé au 1er démarrage à partir de l'original embarqué s'il n'existe pas. |
| `ontology.seed-resource=ontology/atm1.0.owl` | Fichier d'origine (copie de votre `atm1.0.owl`). |
| `ontology.backup=true` | Copie `atm1.0.owl.bak` avant la première écriture de chaque démarrage. |
| `ontology.sparql-timeout-ms=30000` | Délai maximal d'une requête SPARQL. |

Pour travailler directement sur **votre** fichier :

```bash
java -jar target/atm-backend-1.0.0.jar --ontology.file=/chemin/vers/atm1.0.owl
```

Chaque création, modification ou suppression réécrit le fichier (écriture atomique via un fichier temporaire).
Le fichier reste ouvrable dans Protégé. Pour repartir de l'original, supprimez `backend/data/atm1.0.owl`.

## Fonctionnement

- **Chargement** : au démarrage, l'OWL API charge l'ontologie en mémoire (≈ 18 700 axiomes, 3 539 individus, < 2 s).
- **Lectures** : servies depuis la mémoire, sous verrou lecture/écriture.
- **Écritures** : modification des axiomes (`ClassAssertion`, `DataPropertyAssertion`, `ObjectPropertyAssertion`)
  puis sauvegarde du fichier au format OWL/XML.
- **Suppression** : retire l'individu **et tous les axiomes qui le mentionnent** (y compris les liens entrants).
- **SPARQL** : Jena interroge une copie RDF de l'ontologie, reconstruite automatiquement après chaque modification.
  Le préfixe `:` désigne `http://www.icare4africa.org/tm-model#`.
- **Formulaires** : les champs proposés pour une classe viennent des axiomes `Domain`/`Range` de l'ontologie,
  complétés par les propriétés réellement utilisées par ses individus.
- **Libellés** : un individu est affiché via sa propriété `…BotanicalName`, `…Name`, `…Title` ou `…Code`,
  sinon par son identifiant.

## API REST

| Méthode | URL | Description |
|---|---|---|
| GET | `/api/ontology` | Résumé (compteurs, classes, fichier, date de dernière écriture) |
| GET | `/api/ontology/export` | Télécharge le fichier OWL courant |
| GET | `/api/classes` | Classes avec nombre d'individus |
| GET | `/api/classes/{classe}/schema` | Attributs et relations applicables à une classe |
| GET | `/api/properties` | Toutes les propriétés (domaine, portée, sous-propriété, inverse) |
| GET | `/api/individuals?class=Plant&q=moringa&page=0&size=25` | Recherche paginée |
| GET | `/api/individuals/{nom}` | Fiche complète (attributs, relations, liens entrants) |
| POST | `/api/individuals` | Création |
| PUT | `/api/individuals/{nom}` | Remplacement des classes, attributs et relations de l'individu |
| DELETE | `/api/individuals/{nom}` | Suppression |
| POST | `/api/sparql` | `{"query": "SELECT …"}` (lecture seule) |

Exemple de création :

```bash
curl -X POST http://localhost:8080/api/individuals -H 'Content-Type: application/json' -d '{
  "name": "diseasepaludisme",
  "classes": ["TherapeuticIndication"],
  "dataProperties": { "diseaseName": ["paludisme"] },
  "objectProperties": { "hasSymptom": [] }
}'
```

Les identifiants contenant des accents ou des apostrophes (ex. `Acacia_senegalCôte_d'IvoireBaule`)
doivent être encodés dans l'URL (`encodeURIComponent`).

## Tests

```bash
cd backend && mvn test
```

Les tests chargent l'ontologie dans un fichier temporaire et vérifient lecture, CRUD (avec écriture réelle
dans le fichier OWL), conflit de nom, sauvegarde `.bak` et SPARQL.

## Limites connues

- Une seule instance du serveur doit écrire dans le fichier (pas de verrou inter-processus).
- Les modifications faites dans Protégé pendant que le serveur tourne ne sont pas rechargées : redémarrez-le.
- Le renommage d'un individu n'est pas proposé (créer le nouveau puis supprimer l'ancien).
- SPARQL UPDATE n'est pas exposé : les modifications passent par l'API `/api/individuals`.
