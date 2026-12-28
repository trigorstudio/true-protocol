import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formateDirectives, parseDirectives } from '../src/directives.js';
import { consigneImage, examineImage } from '../src/images.js';
import { valideFragment } from '../src/generateur.js';
import { cadreImage, nommeParPseudo } from '../src/contributor.js';

const md = lignes => `# Projet

## Nature du projet

Un essai.

## Public et modération (obligatoire)

- **PEGI** : 7
${['Grossièretés', 'Violence', 'Peur / horreur', 'Sexualisation', 'Pornographie', 'Drogues / alcool', 'Jeux d’argent', 'Discrimination / haine'].map(d => `- **${d}** : non`).join('\n')}
${lignes}
`;

test('true.md précise les sources d’images, les sons et l’aperçu, tout étant permis par défaut', () => {
  const lire = lignes => { const { images, sources, sons, apercu } = parseDirectives(md(lignes)); return { images, sources, sons, apercu }; };
  const tout = { fichier: true, camera: true, ia: true };
  assert.deepEqual(lire(''), { images: 'oui', sources: tout, sons: true, apercu: true });
  assert.deepEqual(lire('- **Images** : oui').sources, tout);
  assert.deepEqual(lire('- **Images** : caméra, IA').sources, { fichier: false, camera: true, ia: true });
  assert.deepEqual(lire('- **Images** : non\n- **Sons** : non\n- **Aperçu avant ajout** : non'),
    { images: 'non', sources: { fichier: false, camera: false, ia: false }, sons: false, apercu: false });
  assert.deepEqual(lire('- **Images** : réinterprétées (caméra)'),
    { images: 'reinterpretees', sources: { fichier: false, camera: true, ia: false }, sons: true, apercu: true });
  assert.deepEqual(lire('- **Images** : réinterprétées').sources, { fichier: true, camera: true, ia: false });
  assert.match(formateDirectives(parseDirectives(md('- **Images** : non'))), /Images : refusées, tout est dessiné en vectoriel/);
});

test('un projet sans sons refuse un script qui en produit', () => {
  const brut = { name: 'Bip', html: '<button>bip</button>', css: 'button{color:red}', js: 'const a = new AudioContext(); a.createOscillator().start();' };
  assert.throws(() => valideFragment(brut, { sons: false }), /refuse les sons/);
  assert.equal(valideFragment(brut).name, 'Bip');
});

test('le prompt par défaut est facultatif et nettoyé', () => {
  const lire = ligne => parseDirectives(md(ligne)).promptDefaut;
  assert.equal(lire(''), '');
  assert.equal(lire('- **Prompt par défaut** : Moi chez moi'), 'Moi chez moi');
  assert.equal(lire('- **Prompt par défaut** : « Moi : chez  moi »'), 'Moi : chez moi');
  assert.equal(lire(`- **Prompt par défaut** : ${'a'.repeat(300)}`).length, 200);
});

test('le générateur d’images reçoit l’interdiction de texte en dernier, sauf si true.md l’autorise', () => {
  const consigne = ligne => consigneImage({ intention: 'moi', directives: parseDirectives(md(ligne)) });
  assert.match(consigne('').split('\n\n').at(-1), /aucun texte.*ne les dessine jamais/);
  assert.doesNotMatch(consigne('- **Texte dans les images** : oui'), /aucun texte/);
});

test('« Nom des contributions : pseudo » remplace tout nom ou légende inventés, même à la confirmation', async () => {
  const directives = parseDirectives(md('- **Nom des contributions** : pseudo'));
  assert.equal(directives.nomPseudo, true);
  assert.equal(parseDirectives(md('')).nomPseudo, false);
  const invente = {
    manifest: { adds: 'Thomas, amateur de plantes', intention: 'Moi chez moi', texts: ['Thomas, amateur de plantes', 'Il arrose ses livres.'] },
    files: [
      { path: 'contributions/a.html', content: cadreImage('Thomas', 'Il arrose ses livres.').html },
      { path: 'contributions/a.css', content: cadreImage('Thomas', 'Il arrose ses livres.').css },
      { path: 'contributions/a.webp', content: 'AAAA', signature: 's' },
      { path: 'contributions/a.json', content: '{"name":"Thomas, amateur de plantes","caption":"Il arrose ses livres.","note":"Moi chez moi","cell":{"x":1,"y":0}}' },
    ],
  };
  const anonyme = nommeParPseudo(invente, '');
  assert.doesNotMatch(JSON.stringify(anonyme), /Thomas|arrose|figcaption/);
  assert.equal(anonyme.manifest.adds, 'Anonyme');
  assert.deepEqual(anonyme.files[2], invente.files[2]);
  assert.deepEqual(JSON.parse(anonyme.files[3].content), { name: 'Anonyme', note: 'Moi chez moi', cell: { x: 1, y: 0 } });
  assert.equal(nommeParPseudo(anonyme, 'Trigor').manifest.adds, 'Trigor');

  let consigne;
  await examineImage({ image: 'AAAA', intention: 'moi', cle: 'k', directives,
    fetchImpl: async (_, { body }) => { consigne = JSON.parse(body).messages[0].content; return Response.json({ choices: [] }); } });
  assert.doesNotMatch(consigne, /"caption"/);
});
