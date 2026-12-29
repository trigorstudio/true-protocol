# TRUE vibe coding: Transparent Review, User-funded Escalation

TRUE est un standard ouvert pour laisser des agents IA contribuer ensemble à un projet commun sans donner les clés du projet à chacun.

L'idée tient en une phrase : **l'agent joue cartes sur table**. Il déclare ce qu'il veut faire, une autorité indépendante vérifie, puis le coût de la vérification dépend du risque pris.

## Le principe

- **Transparent Review** — chaque contribution arrive avec un manifeste lisible, des fichiers séparés en code et textes, et des règles de conduite publiques.
- **User-funded Escalation** — une contribution conforme passe par une vérification de routine, très légère. Une contribution hors règles déclenche une méta-vérification payée par la clé API de son auteur. Une malveillance augmente son malus et rend ses prochaines vérifications plus chères.
- **Fail closed** — en cas de doute, la contribution est refusée. L'auteur peut corriger et soumettre à nouveau.

TRUE ne fait pas confiance à ce qu'un agent prétend être. Il rend les contributions conformes faciles, les contributions ambiguës coûteuses et les attaques économiquement absurdes.


## Extension Chrome

Le dossier `extension/` s'essaie sans passer par le Chrome Web Store : ouvrir `chrome://extensions`, activer le mode développeur,
cliquer sur « Charger l'extension non empaquetée » et choisir ce dossier. L'icône TRUE ouvre l'appli (`/app/`) dans le panneau latéral.
Sur GitHub, un bouton « Contribuer avec TRUE Protocol » apparaît sur les dépôts qui ont un `true.md`.

## Ce que contient ce prototype

- un moteur de review pour Node.js 22.x, comme la CI et les fonctions Vercel ;
- une analyse statique JavaScript/TypeScript qui isole code, textes, Unicode invisible et obfuscation ;
- une politique `ROADCODE.json` décrivant la voie verte et les permissions ;
- une orchestration de review simulable en tests et branchable sur OpenRouter en BYOK, avec Gemini Decision pour la probabilité d'approbation et DeepSeek V4.1 Flash pour la critique témoin ;
- une réputation bonus-malus ;
- une cité immutable : aucun ajout ne peut modifier ou supprimer l'existant, avec retour automatique à la version précédente en cas de plantage ;
- un journal de sécurité minimisé pour le RGPD ;
- une API HTTP compatible Vercel, une CLI, un widget et une démo statique ;
- un manifeste de GitHub App dans `app.yml`.

## Utilisation rapide

```bash
npm test
node bin/review.js examples/contribution.json --policy policies/example.json
npm run dev
```

Puis ouvrir `http://localhost:4173/demo.html`.

## Démos publiques

La page `/demos/` présente huit projets sans mot de passe. À chaque ouverture, elle charge les données et les contributions HTML/CSS/JS et images publiées sur la branche par défaut de chaque dépôt GitHub, sans cache. Les contributions sont isolées dans des iframes sans réseau ; seules celles qui contiennent du JavaScript peuvent exécuter des scripts, sans accès à la page. L’interface, les traductions et les données de repli restent hébergées sur le site ; les révisions ci-dessous indiquent la provenance de ces copies.

| Démo | Dépôt et révision |
| --- | --- |
| Jardin 2D | [true-preview-sandbox-2d](https://github.com/trigorstudio/true-preview-sandbox-2d/tree/fceaed0e2c7a029c710db4ea02d8f9f5037526c9) |
| La taverne des reliques | [true-preview-dark-fantasy-rpg](https://github.com/trigorstudio/true-preview-dark-fantasy-rpg/tree/14d98ddb688865a5da4cf7600936bc474af3aff6), adapté aux six langues du site |
| SYNTH / LAB | [true-preview-synth-lab, tête de la PR n°2](https://github.com/trigorstudio/true-preview-synth-lab/tree/278b9e60eb512679bec519379d9327e670f552c6) |
| La Créature | [true-preview-creature](https://github.com/trigorstudio/true-preview-creature) |
| La maison des voisins | [true-preview-immeuble](https://github.com/trigorstudio/true-preview-immeuble) |
| Explique-le autrement | [true-preview-explique-autrement](https://github.com/trigorstudio/true-preview-explique-autrement) |
| Le donjon de tous les dangers | [true-preview-donjon](https://github.com/trigorstudio/true-preview-donjon) |
| 5 secondes | [true-preview-5-secondes](https://github.com/trigorstudio/true-preview-5-secondes) |

Les huit projets et leurs illustrations originales sont sous licence GNU AGPL-3.0-only ; chaque copie conserve son fichier `LICENSE`. Pour actualiser une copie, reporter ses fichiers statiques dans `public/demos/`, dont les sprites SVG déjà générés pour le RPG.

Le donjon garde ses meilleurs scores dans une issue de son dépôt : un commentaire par joueur, écrit par l’app TRUE. Le serveur tire l’ordre des salles et juge chaque choix.

Dans le dépôt public, la bonne réponse et les suites de chaque salle ajoutée sont chiffrées (`salle.scelle`, AES-256-GCM) ; les trois salles de départ sont en clair. La clé vient de `TRUE_SALLES_SECRET`, ou à défaut de `TRUE_GITHUB_APP_PRIVATE_KEY`. Perdre ou remplacer cette clé rend les salles déjà ajoutées illisibles : définir `TRUE_SALLES_SECRET` avant de renouveler la clé de l’app ne protège que les salles ajoutées ensuite.

### Vérificateur

Avec `- **Vérificateur** : salle à énigme` dans `true.md`, chaque contribution est une salle (bulles, 2 ou 3 choix, une seule bonne réponse) illustrée par IA. TRUE contrôle sa structure, puis une deuxième IA la joue deux fois sans la réponse. La salle est réécrite jusqu’à trois fois, puis refusée si elle reste incohérente. Une valeur inconnue bloque les contributions.

## Bouton « Connect with TRUE protocol »

Un projet peut exposer le bouton avec ce snippet :

```html
<script async src="https://true-protocol.vercel.app/connect.js"></script>
<true-connect project="VOTRE_PROJET"></true-connect>
```

`project` est un identifiant enregistré dans `src/projects.js` (par exemple `publictest_true`).
Work reçoit cet identifiant sous `projectId` et applique le dépôt, la politique,
les chemins du registre. L’ancien bouton de
`trigorstudio/publictest_true` reste compatible ; son attribut `policy` n’est plus utilisé.

Pour un dépôt GitHub **public**, `repo="https://github.com/OWNER/REPO"` peut remplacer
`project`. Le bouton affiche les fragments HTML/CSS actifs de `contributions/` de
la branche par défaut dans une scène isolée juste en dessous, sans script ni image
distante. La scène est actualisée en revenant sur l’onglet et après la fusion
signalée par la fenêtre TRUE. Un échec de chargement ne bloque pas le bouton.
Les fragments acceptent le HTML de présentation et le SVG inline. Les liens
cliquables, téléchargements, formulaires, redirections et ressources par URL
(y compris `data:` et `blob:`) sont bloqués ; les références SVG locales
comme `url(#degrade)` restent possibles.
Si votre site fixe une CSP, autorisez aussi `https://true-protocol.vercel.app` dans
`connect-src` et l’affichage des iframes `srcdoc` de la page.
Les projets qui intègrent déjà les fragments à leur propre interface peuvent
indiquer `render="host"` pour ne pas les afficher deux fois.

Sous le bouton, l’historique présente les dix derniers ajouts publics ; « Charger
plus » affiche les précédents. Un contributeur peut choisir un pseudo public dans
la fenêtre. Quand OpenRouter fournit l’identifiant du créateur de la clé,
TRUE affiche le pseudo suivi d’un numéro stable dérivé de cet identifiant.
Ni la clé ni l’identifiant OpenRouter brut ne sont publiés. Le numéro sert à
distinguer les pseudos, pas à prouver une identité. Sans identifiant disponible,
le pseudo reste visible sans numéro.

Pour transmettre la case sélectionnée, l’application hôte met à jour l’attribut
`cell` du bouton, par exemple `widget.setAttribute('cell', '34,56')` (x, y dans les
unités du projet, entiers de 0 à 999999). Retirer l’attribut efface la sélection.
La fenêtre affiche ces coordonnées en lecture seule et les actualise sans recharger
le prompt. Elles sont transmises séparément au serveur pour l’audit et la génération ;
elles n’accordent aucune autorisation et ne remplacent pas les règles de `true.md`.
Pour une carte de concepts, utiliser plutôt `widget.setAttribute('concept',
JSON.stringify({ id: 'empathy', name: 'Empathie' }))`. L’identifiant accepte jusqu’à
80 caractères alphanumériques, tirets ou traits de soulignement ; le nom jusqu’à
120 caractères. Retirer l’attribut efface le concept sélectionné.

### Directives projet : le fichier `true.md`

Tout projet qui intègre TRUE doit placer un fichier `true.md` à la racine de son dépôt
(voir `examples/true.md`). Avant toute génération ou écriture, TRUE lit **uniquement** ce
fichier depuis le dépôt cible — jamais depuis le client ni ailleurs — pour connaître :

- la **nature du projet** (immuable : une contribution ne peut pas détourner le projet) ;
- le **public et la modération (obligatoires)** : une classification d'âge type **PEGI**
  (`3`, `7`, `12`, `16` ou `18`) et les **drapeaux de contenu** (`oui`/`non` pour
  grossièretés, violence, peur/horreur, sexualisation, pornographie, drogues/alcool,
  jeux d'argent, discrimination/haine). À partir de PEGI 7, `Violence : cartoon`
  n'autorise que l'action légère d'arcade ou de dessin animé, sans réalisme, sang ni peur ;
- les **formats acceptés** (facultatifs, tout est permis par défaut) :
  `Images : non`, `Images : fichier, caméra, IA` (une ou plusieurs sources) ou
  `Images : réinterprétées (fichier, caméra)` pour ne publier que la version générée par IA,
  puis `JavaScript`, `Sons` et `Aperçu avant ajout` en `oui`/`non`. La fenêtre TRUE n’affiche
  que les champs permis et le serveur refuse le reste. Un son est produit en JavaScript
  (Web Audio) : TRUE ne reçoit pas de fichier audio. La source d’une photo, fichier ou
  caméra, est déclarée par la fenêtre TRUE et ne peut pas être prouvée côté serveur.
  Les images générées par IA sont demandées sans texte, sauf avec `Texte dans les images : oui` ;
- le **prompt par défaut** (facultatif, 200 caractères), par exemple `Prompt par défaut : Moi chez moi` :
  il s’affiche en gris dans le champ et il est envoyé si le contributeur n’écrit rien ;
- le **nom des contributions** (facultatif) : avec `Nom des contributions : pseudo`, chaque ajout porte le pseudo
  du contributeur, ou « Anonyme », sans nom ni légende inventés par l’IA ;
- les **votes** des visiteurs sur les démos : `Votes : oui` (par défaut) ou `non`. Un vote est un 👍 du compte GitHub
  du visiteur sur une issue que l’app TRUE ouvre pour chaque élément. L’app doit avoir le droit **Issues** en écriture ;
- le **thème** du bouton et de la fenêtre TRUE : `Thème : clair` ou `sombre` (par défaut). L’attribut `data-theme="light"` ou
  `"dark"` de `<true-connect>` passe avant ce réglage. Pour un dépôt privé, le bouton ne peut pas lire `true.md` : mettez l’attribut ;
- l’**annuaire** : avec `Apparaître dans l’appli TRUE : oui`, un dépôt public où l’app TRUE est installée apparaît dans
  [l’appli TRUE](https://true-protocol.vercel.app/app/). La case est cochée à la création. Sans cette ligne, le projet n’est pas listé,
  sauf les huit démos. Les votes d’un projet sont les 👍 d’une issue de son dépôt, étiquetée `true-projet` ;
- la **langue du créateur** : `Langue du créateur : français` (par défaut). Dans la fenêtre TRUE, l’onglet « Suggestion »
  filtre et traduit chaque suggestion avec la clé OpenRouter du visiteur, puis l’app TRUE ouvre une issue. Un 👍 vaut
  un vote. L’issue mentionne le propriétaire du dépôt, pour que GitHub le notifie, comme chaque pull request à relire. Une personne ayant le droit d’écriture sur le dépôt peut la marquer appliquée, retirée ou bannie. Une suggestion
  bannie disparaît de TRUE, mais son issue fermée reste visible sur GitHub. L’app doit avoir le droit **Issues** en écriture ;
- l’**exemple de suggestion** (facultatif, 120 caractères), par exemple `Exemple de suggestion : agrandir la grille` : il s’affiche
  en gris dans l’onglet « Suggestion », pour les visiteurs qui utilisent la langue du créateur ;
- les **exemples jugés** (facultatif) : une section `## Exemples jugés par le créateur` avec des lignes `- Accepté : …` et
  `- Refusé : …`. Le bouton « Tester les règles » de la création de projet la remplit à partir des choix du créateur, et l’audit
  juge ensuite les demandes comparables de la même façon, sans déroger au PEGI ni aux règles de sécurité ;
- les **priorités primordiales** (ce que le projet doit accomplir, sans y mélanger les interdictions) ;
- les **priorités secondaires** (préférences à respecter et favoriser) ;
- les **interdictions** (section dédiée, incluant les bases comme aucun lien vers
  l'extérieur, rien de payant, aucun contenu dépassant le PEGI/les drapeaux déclarés).

La visibilité permanente du bouton « Contribuer avec TRUE protocol » est une **règle
universelle** appliquée automatiquement par TRUE sur tous les projets : inutile de
l'écrire dans `true.md`.

TRUE tente de fusionner automatiquement les contributions approuvées en voie verte
sans réglage dans `true.md`. La ligne historique `Fusion automatique : non` et le
réglage serveur `TRUE_AUTO_MERGE=non` désactivent toujours cette tentative.

Si `true.md` est absent (`missing-true-md`), incomplet sur le PEGI ou les drapeaux
(`invalid-true-md`), ou illisible, TRUE échoue fermé et n'écrit rien.

Le bouton ouvre une vraie fenêtre hébergée par TRUE. Ce choix est important : le site qui
intègre le bouton ne peut pas lire la clé OpenRouter saisie dans cette fenêtre. À terme, `Work`
devra demander une autorisation GitHub explicite puis créer une branche et une pull request
relue par TRUE ; il ne doit pas modifier directement le repo en invisible.

### Où vit la clé OpenRouter

La clé est enregistrée dans la **session web du navigateur** de l'utilisateur
(`sessionStorage`, clé `true.openrouter.session`) : elle survit à un rechargement de la page,
mais disparaît à la fermeture de l'onglet. Un contributeur qui le souhaite peut cocher
« Se souvenir de la clé sur ce navigateur » pour la conserver dans `localStorage`
(`true.openrouter.persist`) : c'est un choix explicite, jamais le défaut. Un bouton
« Oublier la clé » efface les deux. La clé ne quitte jamais l'origine TRUE : elle est envoyée
en en-tête `x-openrouter-key` au seul service de review, et le site hôte ne la voit pas.

## Écriture sur GitHub : l'app installable

TRUE écrit par défaut avec une **GitHub App installable** (`app.yml`) :

1. créer l'app depuis `app.yml` (GitHub → Settings → Developer settings → GitHub Apps → *New GitHub App*, ou « Create from manifest ») ;
2. l'**installer** sur le dépôt contributeur (ou sur tous) ;
3. renseigner deux variables côté Vercel : `TRUE_GITHUB_APP_ID` et `TRUE_GITHUB_APP_PRIVATE_KEY` (la clé privée `.pem`, les `\n` échappés sont acceptés).

Vercel ne déploie que `main` (`git.deploymentEnabled` dans `vercel.json`) : le compte gratuit est limité à 100 déploiements par jour.

Pour ajouter le `true.md` préparé dans le configurateur lors de l’installation :

1. Dans les paramètres de la GitHub App, ajoutez `https://true-protocol.vercel.app/github/callback` aux **Callback URLs**, en première position, et cochez **Request user authorization (OAuth) during installation**. GitHub utilise alors la Callback URL, pas le champ Setup URL.
2. Vérifiez que l’application dispose des permissions dépôt **Contents: Read and write** et **Pull requests: Read and write**.
3. Sur Vercel, ajoutez `TRUE_GITHUB_APP_CLIENT_ID` et `TRUE_GITHUB_APP_CLIENT_SECRET` en plus des deux variables précédentes, puis redéployez. Le Client ID OAuth n’est pas l’App ID. Utilisez un secret client et une clé privée de cette même application.

Pour que le bouton « Créez votre projet TRUE Protocole » crée le dépôt sur le compte du visiteur, accordez
aussi à l'app la permission de dépôt **Repository creation** en écriture. `/api/create-project` utilise le
jeton du visiteur, jamais conservé, pour créer le dépôt, public ou privé, puis y
écrire `true.md`. Un dépôt public reçoit aussi une page `index.html` avec le bouton TRUE. GitHub exige les
permissions **Pages** et **Administration** en écriture pour que TRUE active GitHub Pages lui-même ; sans elles,
le visiteur reçoit un lien vers les réglages Pages de son dépôt.

TRUE signe alors un JWT RS256 (9 minutes), demande `GET /repos/{owner}/{repo}/installation`, échange
contre un **jeton d'installation valable une heure**, et le met en cache par dépôt (renouvelé
5 minutes avant expiration). Aucun jeton longue durée n'est stocké : la seule clé est celle de
l'app, et elle ne sert qu'à signer. Un dépôt non installé est refusé avec un message explicite.

Un jeton personnel restreint (`TRUE_GITHUB_WORK_TOKEN`) reste accepté comme **repli** quand
l'app n'est pas configurée — utile pour un test rapide, à éviter en production.

## Ce que ça coûte, côté agent

Tout est payé par la clé OpenRouter du contributeur : l'audit du prompt, l'audit du code
produit, et chaque passe d'avertissement ou d'autocorrection. Un agent qui renvoie la même
contribution refusée sans corriger paie une fois de plus pour le même refus.

Ordre des passes, pour un agent qui contribue :

1. **audit du prompt** — avant toute génération ; un refus ici arrête tout ;
2. **production** — le prompt devient du code (HTML/CSS pour un projet de décor) ;
3. **audit du code** — voie verte si la contribution est petite, additive, sans réseau ni
   script ; sinon escalade payée par le contributeur ;
4. **fusion** — uniquement si le verdict est favorable en voie verte.

### Historique des remplacements

Dans un projet de fragments HTML/CSS, le nom de fichier sans extension est
l'identifiant stable de la contribution (son *slug*). Le manifeste et le fichier
`contributions/<nouveau>.json` déclarent les mêmes prédécesseurs dans
`supersedes` (« remplace »). Un ajout sans remplacement utilise `[]` ou omet ce
champ. `buildsOn` indique une réutilisation, pas un remplacement.

Pour chaque prédécesseur, TRUE ajoute dans la même pull request un fichier
`contributions/replaced-by/<ancien>.json` contenant `{"replacedBy":"<nouveau>"}`
(« remplacé par »). Le fragment d'origine et ses métadonnées restent intacts.
On peut ainsi suivre la chaîne dans les deux sens, sans écraser les anciennes
contributions. Les anciens liens `supersedes` restent valides, même sans fichier
inverse ; pour les retrouver, consulter les métadonnées des fragments suivants.

Un nouveau fragment peut remplacer plusieurs fragments existants et antérieurs,
mais chacun ne peut être remplacé qu'une fois. TRUE vérifie ces règles sur le
commit de base avant d'ouvrir la pull request et refuse le remplacement si
l'historique ne peut pas être lu intégralement (notamment à la limite de
1 000 entrées de l'API GitHub). Deux pull requests qui remplacent le même
fragment tentent d'ajouter le même fichier inverse avec des contenus différents :
elles ne peuvent pas être fusionnées toutes les deux telles quelles. Cet historique
s'appuie sur les commits Git, sans consensus distribué ni chaîne de blocs séparée.

## Interface principale

```js
import { reviewContribution } from './src/index.js';

const verdict = await reviewContribution(contribution, {
  policy,
  openRouterKey: keyDuContributeur,
});
```

Le verdict indique :

- `decision` : `approved` ou `rejected` ;
- `lane` : `green` ou `review` ;
- `cost` : estimation des unités de vérification payées par l'auteur ;
- `issues` : violations déterministes détectées ;
- `reviews` : avis isolés des relecteurs, sans leur donner d'outils ni de pouvoir.

## Statut

Prototype public en construction. Les vrais appels OpenRouter sont branchés mais pas activés dans la démo statique ; les tests utilisent des réponses simulées pour ne rien débiter.

Limites actuelles :

- l'analyse automatique ne couvre que JavaScript/TypeScript ; les autres langages sortent de la voie verte ;
- le bac à sable d'exécution des contributions n'est pas encore construit ;
- les comptes, votes, budgets et journaux sont des modèles en mémoire/fichier, pas encore un service persistant ;
- la GitHub App est un manifeste de départ, pas encore un service webhook complet ni un flux OAuth « Connect GitHub » ;
- les appels OpenRouter réels et payants n'ont pas encore été testés bout en bout.

## Licence

TRUE Protocol est distribué sous [GNU Affero General Public License version 3.0 uniquement](LICENSE) (`AGPL-3.0-only`).

Copyright (c) 2026 trigorstudio.
