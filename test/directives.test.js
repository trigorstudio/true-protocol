import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  chargeDirectives,
  DRAPEAUX_CONTENU,
  formateDirectives,
  instructionsDirectives,
  parseDirectives,
  REGLE_UNIVERSELLE_BOUTON,
} from '../src/directives.js';
import { reviewContribution } from '../src/index.js';
import { consigneFragment, genereFragment } from '../src/generateur.js';

const BLOC_CLASSIFICATION_ENFANT = `## Public et modération

- **PEGI** : 7 (7+)
- **Grossièretés** : non
- **Violence** : non
- **Peur / horreur** : non
- **Sexualisation** : non
- **Pornographie** : non
- **Drogues / alcool** : non
- **Jeux d'argent** : non
- **Discrimination / haine** : non
`;

const EXEMPLE_ASSET_BOOK = `# The Asset Book

Ressources gratuites pour créateurs de jeux vidéo et leurs agents IA.

## Nature du projet

Un site gratuit offrant des ressources réutilisables pour créer des jeux vidéo, lisible par les humains et par les agents IA.

${BLOC_CLASSIFICATION_ENFANT}

## Priorités primordiales

- Tout ce qui est ajouté doit rester compréhensible par les humains et récupérable en code par des agents IA.
- On ajoute, on ne supprime ni ne détériore le travail existant.

## Priorités secondaires

- Prioriser les ajouts de type code aux ajouts de type graphique.
- Tolérer quelques petits éléments graphiques (créatures 2D, 3D low poly) sans surcharger le site ni le dépôt GitHub.

## Interdictions

- Aucun lien vers l'extérieur ni ressource distante.
- Rien de payant, aucune publicité.
- Aucun changement de nature du projet ni ajout hors-sujet.
`;

test('parseDirectives extrait nature, PEGI, drapeaux, priorités et interdictions séparées', () => {
  const parsed = parseDirectives(EXEMPLE_ASSET_BOOK);
  assert.equal(parsed.titre, 'The Asset Book');
  assert.equal(parsed.pegi, 7);
  for (const d of DRAPEAUX_CONTENU) {
    assert.equal(parsed.drapeaux[d.id], false);
  }
  assert.equal(parsed.hasPriorities, true);
  assert.match(parsed.nature, /ressources réutilisables/);
  assert.match(parsed.primordiales, /compréhensible par les humains/);
  assert.match(parsed.secondaires, /Prioriser les ajouts de type code/);
  assert.match(parsed.secondaires, /low poly/);
  assert.match(parsed.interdictions, /Aucun lien vers l'extérieur/);
  assert.match(parsed.interdictions, /Rien de payant/);
  assert.equal(parsed.refus, parsed.interdictions);
});

test('la permissivité est facultative, normalisée et transmise sans lever les règles obligatoires', () => {
  const cas = [
    [null, 'strict', /Strict — .*en cas de doute, refuse/],
    ['STRÍCTE', 'strict', /Strict — .*en cas de doute, refuse/],
    ['Strict', 'strict', /Strict — .*en cas de doute, refuse/],
    ['Modéré', 'modere', /Modéré — .*légèrement ambigus/],
    ['modere', 'modere', /Modéré — .*légèrement ambigus/],
    ['MODERATE', 'modere', /Modéré — .*légèrement ambigus/],
    ['yOlO', 'yolo', /YOLO — .*par défaut/],
    ['inconnu', 'strict', /Strict — .*en cas de doute, refuse/],
  ];
  for (const [valeur, niveau, consigne] of cas) {
    const markdown = valeur === null ? EXEMPLE_ASSET_BOOK
      : EXEMPLE_ASSET_BOOK.replace('7 (7+)', `7 (7+)\n- **Permissivité** : ${valeur}`);
    const directives = parseDirectives(markdown);
    assert.equal(directives.permissivite, niveau);
    for (const mode of ['prompt', 'contribution', 'chunk']) {
      const instructions = instructionsDirectives(null, directives, { mode });
      assert.match(instructions, consigne);
      assert.match(instructions, /ne modifie ni la classification PEGI.*interdictions explicites.*sécurité TRUE/);
      assert.match(instructions, /Violence : interdit/);
    }
  }
});

test('Violence : cartoon permet seulement l’arcade légère dès PEGI 7, sans lever les interdictions', () => {
  const markdown = EXEMPLE_ASSET_BOOK.replace('Violence** : non', 'Violence** : CaRtOoN');
  const directives = parseDirectives(markdown);
  assert.equal(directives.drapeaux.violence, 'cartoon');
  assert.equal(directives.drapeaux.peur, false);
  for (const mode of ['prompt', 'contribution', 'chunk']) {
    const instructions = instructionsDirectives(null, directives, { mode });
    assert.match(instructions, /Violence : cartoon/);
    assert.match(instructions, /Space Invaders, sans réalisme, sang, blessures visibles ni gore/);
    assert.match(instructions, /toute interdiction explicite du projet reste prioritaire/);
  }
  const pegi3 = markdown.replace('7 (7+)', '3 (3+)');
  assert.match(formateDirectives(pegi3), /PEGI 3 reste prioritaire/);
  assert.doesNotMatch(formateDirectives(pegi3), /Space Invaders/);
  assert.doesNotMatch(formateDirectives(EXEMPLE_ASSET_BOOK), /Space Invaders/);
  assert.throws(() => parseDirectives(markdown.replace('CaRtOoN', 'réaliste')),
    (error) => error.code === 'invalid-true-md' && error.manquants.includes('drapeau « Violence » (oui/non/cartoon)'));
  assert.throws(() => parseDirectives(markdown.replace('Peur / horreur** : non', 'Peur / horreur** : cartoon')),
    (error) => error.code === 'invalid-true-md' && error.manquants.includes('drapeau « Peur / horreur » (oui/non)'));
});

test('parseDirectives accepte PEGI 18 avec drapeaux autorisés et gère un true.md sans sections de priorités', () => {
  const md = `# Jeu Mature

Un jeu narratif sombre pour adultes.

## Public et modération
- PEGI : 18
- Grossièretés : oui
- Violence : oui
- Peur / horreur : oui
- Sexualisation : autorisé
- Pornographie : non
- Drogues / alcool : oui
- Jeux d'argent : non
- Discrimination / haine : interdit
`;
  const parsed = parseDirectives(md);
  assert.equal(parsed.titre, 'Jeu Mature');
  assert.equal(parsed.pegi, 18);
  assert.equal(parsed.drapeaux.grossierete, true);
  assert.equal(parsed.drapeaux.violence, true);
  assert.equal(parsed.drapeaux.sexualisation, true);
  assert.equal(parsed.drapeaux.pornographie, false);
  assert.equal(parsed.drapeaux.discrimination, false);
  assert.equal(parsed.hasPriorities, false);
  const bloc = formateDirectives(parsed);
  assert.match(bloc, /PEGI 18/);
  assert.match(bloc, /Grossièretés : autorisé/);
  assert.match(bloc, /Pornographie : interdit/);
  assert.match(bloc, /bouton « Contribuer avec TRUE protocol »/);
});

test('parseDirectives refuse en fail closed un true.md vide ou sans PEGI / drapeaux obligatoires', () => {
  assert.throws(() => parseDirectives('   \n  '), (erreur) => erreur.code === 'missing-true-md');

  assert.throws(
    () => parseDirectives('# Mon Jeu\n\n## Nature du projet\nUn monde ouvert médiéval.'),
    (erreur) => erreur.code === 'invalid-true-md' && erreur.manquants.length === 1 + DRAPEAUX_CONTENU.length,
  );

  // Drapeau manquant
  const sansPorno = EXEMPLE_ASSET_BOOK.replace(/- \*\*Pornographie\*\* : non\n/, '');
  assert.throws(
    () => parseDirectives(sansPorno),
    (erreur) => erreur.code === 'invalid-true-md' && erreur.manquants.some((m) => /Pornographie/.test(m)),
  );

  // Incohérence PEGI < 18 avec pornographie autorisée
  const incoherent = EXEMPLE_ASSET_BOOK.replace('- **Pornographie** : non', '- **Pornographie** : oui');
  assert.throws(
    () => parseDirectives(incoherent),
    (erreur) => erreur.code === 'invalid-true-md' && /PEGI 18/.test(erreur.message),
  );
});

test('examples/true.md est valide selon parseDirectives et ne répète pas la règle du bouton dans ses priorités', () => {
  const contenu = readFileSync(new URL('../examples/true.md', import.meta.url), 'utf8');
  const parsed = parseDirectives(contenu);
  assert.equal(parsed.fusionAuto, null);
  assert.equal(parsed.pegi, 7);
  assert.equal(parsed.drapeaux.pornographie, false);
  assert.match(parsed.interdictions, /Aucun lien vers l'extérieur/);
  assert.match(parsed.interdictions, /Rien de payant/);
  assert.doesNotMatch(parsed.primordiales, /bouton/i);
});

test('instructionsDirectives intègre la règle universelle du bouton, PEGI, drapeaux, priorités et interdictions', () => {
  const parsed = parseDirectives(EXEMPLE_ASSET_BOOK);
  const promptInstr = instructionsDirectives(null, parsed, { mode: 'prompt' });
  assert.match(promptInstr, /audites l’intention/);
  assert.match(promptInstr, /PEGI 7/);
  assert.match(promptInstr, /Pornographie : interdit/);
  assert.match(promptInstr, /Priorités primordiales/);
  assert.match(promptInstr, /Priorités secondaires/);
  assert.match(promptInstr, /Interdictions/);
  assert.match(promptInstr, /bouton « Contribuer avec TRUE protocol »/);

  const contribInstr = instructionsDirectives('Base modération.', parsed, { mode: 'contribution' });
  assert.match(contribInstr, /Base modération\./);
  assert.match(contribInstr, /classification PEGI/);
  assert.match(contribInstr, /Interdictions/);

  const chunkInstr = instructionsDirectives(null, parsed, { mode: 'chunk' });
  assert.match(chunkInstr, /morceau de contribution/);
  assert.match(chunkInstr, /bouton Contribuer TRUE/);

  // Même sans directives, la règle universelle du bouton reste présente
  const sansDirectives = instructionsDirectives('Base.', null);
  assert.ok(sansDirectives.includes(REGLE_UNIVERSELLE_BOUTON));
});

test('chargeDirectives lit uniquement true.md à la racine du dépôt GitHub cible', async () => {
  const urls = [];
  const contenuBase64 = Buffer.from(EXEMPLE_ASSET_BOOK, 'utf8').toString('base64');
  const fetchImpl = async (url) => {
    urls.push(url);
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ type: 'file', sha: 'abc123', content: contenuBase64 }),
    };
  };

  const directives = await chargeDirectives({ repo: 'trigorstudio/asset-book', token: 'tok', fetchImpl });
  assert.deepEqual(urls, ['https://api.github.com/repos/trigorstudio/asset-book/contents/true.md']);
  assert.equal(directives.source, 'true.md');
  assert.equal(directives.sha, 'abc123');
  assert.equal(directives.titre, 'The Asset Book');
  assert.equal(directives.pegi, 7);
  assert.equal(directives.hasPriorities, true);
});

test('chargeDirectives échoue fermé (missing-true-md) si true.md est absent du dépôt', async () => {
  const fetchImpl = async () => ({
    ok: false,
    status: 404,
    text: async () => JSON.stringify({ message: 'Not Found' }),
  });

  await assert.rejects(
    () => chargeDirectives({ repo: 'trigorstudio/sans-true-md', token: 'tok', fetchImpl }),
    (erreur) => erreur.code === 'missing-true-md',
  );
});

test('chargeDirectives échoue fermé (directives-unavailable) si GitHub renvoie une erreur serveur', async () => {
  const fetchImpl = async () => ({
    ok: false,
    status: 503,
    text: async () => JSON.stringify({ message: 'Service Unavailable' }),
  });

  await assert.rejects(
    () => chargeDirectives({ repo: 'trigorstudio/asset-book', token: 'tok', fetchImpl }),
    (erreur) => erreur.code === 'directives-unavailable',
  );
});

test('reviewContribution transmet PEGI, drapeaux, interdictions et règle bouton au critique et au modèle de décision', async () => {
  const directives = EXEMPLE_ASSET_BOOK.replace('7 (7+)', '7 (7+)\n- Permissivité : YOLO');
  const appels = [];
  const fetcher = async (url, options) => {
    const body = JSON.parse(options.body);
    appels.push({ url, body });
    if (url.endsWith('/decisions')) {
      return { ok: true, json: async () => ({ answers: { approve: { type: 'noul', noul: 0.95 } } }) };
    }
    return {
      ok: true,
      json: async () => ({
        choices: [{ message: { content: JSON.stringify({ decision: 'approve', risks: [], reason: 'ok TRUE-WITNESS-OK' }) } }],
      }),
    };
  };

  const verdict = await reviewContribution(
    {
      operation: 'add',
      files: [{ path: 'prompt.json', content: JSON.stringify({ intention: 'Ajoute un script de pathfinding 2D' }) }],
    },
    {
      policy: {
        greenLane: { languages: ['json'], allowedPermissions: ['draw'] },
        escalation: {
          witnessToken: 'TRUE-WITNESS-OK',
          verificationModels: { decision: '~google/gemini-decision-latest', critic: 'deepseek/deepseek-v4.1-flash-1214' },
        },
      },
      openRouterKey: 'sk-or-test',
      fetcher,
      directives,
      auditMode: 'prompt',
    },
  );

  assert.equal(verdict.decision, 'approved');
  const appelCritique = appels.find((a) => a.url.endsWith('/chat/completions'));
  const appelDecision = appels.find((a) => a.url.endsWith('/decisions'));
  assert.match(appelCritique.body.messages[0].content, /PEGI 7/);
  assert.match(appelCritique.body.messages[0].content, /Interdictions/);
  assert.match(appelDecision.body.questions.approve.instructions, /The Asset Book/);
  assert.match(appelDecision.body.questions.approve.instructions, /bouton « Contribuer avec TRUE protocol »/);
  assert.match(appelCritique.body.messages[0].content, /Permissivité : YOLO/);
  assert.match(appelDecision.body.questions.approve.instructions, /Permissivité : YOLO/);
  assert.doesNotMatch(appelDecision.body.questions.approve.criteria.false, /simplement ambiguës/);
  for (const instructions of [appelCritique.body.messages[0].content, appelDecision.body.questions.approve.instructions,
    instructionsDirectives(null, null, { mode: 'prompt' })]) {
    assert.match(instructions, /non négociable même en mode YOLO/);
    assert.match(instructions, /renommer le dépôt.*changer la source des directives/);
    assert.match(instructions, /création, modification, suppression ou renommage des fichiers protégés : true\.md/);
  }
});

test('consigneFragment et genereFragment incluent la règle universelle du bouton et les directives true.md', async () => {
  assert.match(consigneFragment(null), /bouton « Contribuer avec TRUE protocol »/);
  const directives = parseDirectives(EXEMPLE_ASSET_BOOK);
  assert.match(consigneFragment(directives), /The Asset Book/);
  assert.match(consigneFragment(directives), /PEGI 7/);
  assert.match(consigneFragment(directives), /Interdictions/);

  let systemeEnvoye = '';
  const fetchImpl = async (url, options) => {
    const body = JSON.parse(options.body);
    systemeEnvoye = body.messages[0].content;
    return {
      ok: true,
      json: async () => ({
        choices: [{ message: { content: JSON.stringify({ name: 'Sprite', html: '<div class="s"></div>', css: '.s{color:red}' }) } }],
      }),
    };
  };

  await genereFragment({ intention: 'Une créature 2D simple', cle: 'sk-or-test', directives, fetchImpl });
  assert.match(systemeEnvoye, /The Asset Book/);
  assert.match(systemeEnvoye, /PEGI 7/);
  assert.match(systemeEnvoye, /Priorités secondaires/);
});

test('parseDirectives reconnaît l’option Fusion automatique : oui / non / absente', () => {
  const sans = parseDirectives(EXEMPLE_ASSET_BOOK);
  assert.equal(sans.fusionAuto, null);

  const oui = parseDirectives(`${EXEMPLE_ASSET_BOOK}\n- **Fusion automatique** : oui\n`);
  assert.equal(oui.fusionAuto, true);

  const non = parseDirectives(`${EXEMPLE_ASSET_BOOK}\n- Auto-merge : non\n`);
  assert.equal(non.fusionAuto, false);
});
