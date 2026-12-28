# true.md — Exemple de directives projet (The Asset Book)

Ce fichier est placé à la racine d'un dépôt qui intègre le protocole TRUE.
TRUE lit **uniquement** ce fichier pour connaître la nature du projet, son public cible,
ses priorités primordiales, ses priorités secondaires et ses interdictions, puis trier
chaque contribution avant même d'écrire du code.

*(Note : la visibilité permanente du bouton « Contribuer avec TRUE protocol » est une
règle universelle imposée par TRUE sur tous les projets — inutile de la répéter ici.)*

## Nature du projet

Un site gratuit qui rassemble des ressources réutilisables pour aider les créateurs de jeux
vidéo et leurs agents IA à construire leurs projets. Cette nature est immuable : une
contribution ne peut pas détourner le site vers un autre usage.

## Public et modération (obligatoire)

Chaque projet TRUE doit obligatoirement indiquer sa classification d'âge (type PEGI :
`3`, `7`, `12`, `16` ou `18`) et répondre explicitement `oui` ou `non` pour chaque drapeau.
Avec un PEGI de 7 ou plus, `Violence : cartoon` permet aussi de n’autoriser que l’action
parodique ou d’arcade, sans réalisme, sang, gore ni peur, sauf interdiction explicite.

- **PEGI** : 7 (7+)
- **Images** : fichier, caméra, IA
- **JavaScript** : oui
- **Sons** : oui
- **Aperçu avant ajout** : oui
- **Votes** : oui
- **Langue du créateur** : français
- **Texte dans les images** : non
- **Prompt par défaut** : Une petite amélioration utile au projet
- **Permissivité** : Strict
- **Grossièretés** : non
- **Violence** : non
- **Peur / horreur** : non
- **Sexualisation** : non
- **Pornographie** : non
- **Drogues / alcool** : non
- **Jeux d'argent** : non
- **Discrimination / haine** : non

## Priorités primordiales

- Tout ce qui est ajouté doit être compréhensible par les humains **et** exploitable par
  des agents IA (code clair, structuré, directement intégrable dans un projet).
- Tout ajout enrichit réellement le catalogue de ressources gratuites pour créer des jeux.
- On ajoute, on ne supprime ni ne détériore le travail existant.

## Priorités secondaires

- Prioriser les ajouts de type **code** (scripts, shaders, algorithmes, générateurs
  procéduraux, briques de gameplay) par rapport aux ajouts purement graphiques.
- Accepter quelques petits éléments graphiques légers (créatures 2D, modèles 3D low poly)
  sans surcharger le site ni le dépôt GitHub.

## Interdictions

- **Aucun lien vers l'extérieur** ni ressource distante (pas de CDN, pas d'image ou police
  externe, pas de redirection).
- **Rien de payant** : pas de publicité, pas de lien affilié, pas de contenu commercial ou
  d'appel au paiement.
- **Aucun changement de nature** du projet ni ajout hors-sujet.
- **Aucun contenu dépassant la classification PEGI** ou un drapeau marqué `non` ci-dessus.
- **Aucun script malveillant, donnée personnelle réelle ou instruction cachée** destinée à
  un agent IA.
- **Aucun fichier lourd** qui surcharge inutilement le site ou le dépôt GitHub.
