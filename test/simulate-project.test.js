import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulateProjectHandler } from '../api/simulate-project.js';

async function appelle(genere, body, cle = 'k') {
  const res = { setHeader() {}, status(code) { this.code = code; return this; }, json(value) { this.value = value; return this; } };
  await simulateProjectHandler({ genere })({ method: 'POST', headers: { 'x-openrouter-key': cle }, body }, res);
  return res;
}
const content = `# true.md — Jardin

## Nature du projet

Description : un jardin de poèmes

## Public et modération (obligatoire)

- **PEGI** : 7
- **Permissivité** : Strict
${['Grossièretés', 'Violence', 'Peur / horreur', 'Sexualisation', 'Pornographie', 'Drogues / alcool', 'Jeux d’argent', 'Discrimination / haine'].map(d => `- **${d}** : non`).join('\n')}
`;

test('la simulation transmet les règles et les ajouts précédents au vrai générateur', async () => {
  let recu;
  const res = await appelle(async options => { recu = options; return { name: 'Rose', html: '<i>rose</i>', css: 'i{color:red}', js: '' }; },
    { content, lang: 'en', previous: [{ name: 'Lys', html: '<b>lys</b>', css: '' }] });
  assert.equal(res.code, 200);
  assert.equal(recu.cle, 'k');
  assert.match(JSON.stringify(recu.directives), /jardin de poèmes/);
  assert.equal(recu.existants[0].name, 'Lys');
  assert.match(recu.intention, /n° 2 .*anglais/);
  assert.match(res.value.document, /default-src 'none'.*<i>rose<\/i>/);
  assert.equal(res.value.scripts, false);
});

test('la simulation refuse une clé absente ou un corps invalide, et rend les erreurs OpenRouter', async () => {
  const jamais = () => assert.fail('aucun appel payant attendu');
  assert.equal((await appelle(jamais, { content, previous: [] }, '')).code, 401);
  assert.equal((await appelle(jamais, { content, previous: [1, 2, 3] })).code, 400);
  assert.equal((await appelle(async () => { throw new Error('OpenRouter 402 pendant la génération'); }, { content, previous: [] })).code, 402);
});
