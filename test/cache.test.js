import test from 'node:test';
import assert from 'node:assert/strict';
import { garde, oublie } from '../src/cache.js';

test('la copie gardée et la copie effacée portent la même étiquette, sans distinguer la casse du dépôt', async () => {
  const entetes = {}, effacees = [];
  garde({ setHeader: (nom, valeur) => { entetes[nom] = valeur; } }, 'ajouts', 'Alice/Mon.Jeu');
  await oublie('ajouts', 'alice/mon.jeu', async nom => { effacees.push(nom); });
  assert.deepEqual(effacees, [entetes['Vercel-Cache-Tag']]);
  assert.match(entetes['Vercel-CDN-Cache-Control'], /s-maxage=60/);
});

test('un effacement raté ne fait pas échouer l’ajout', async t => {
  t.mock.method(console, 'error', () => {});
  await oublie('votes', 'a/b', async () => { throw Error('panne'); });
});
