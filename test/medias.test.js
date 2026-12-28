import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formateDirectives, parseDirectives } from '../src/directives.js';
import { valideFragment } from '../src/generateur.js';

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
