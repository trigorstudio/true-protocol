import test from 'node:test';
import assert from 'node:assert/strict';
import { creeLiensInverses, litRemplacement } from '../src/lineage.js';

function proposition(slug, supersedes, references = supersedes) {
  return {
    manifest: { supersedes },
    files: [
      { path: `contributions/${slug}.html`, content: '<div></div>' },
      {
        path: `contributions/${slug}.json`,
        content: JSON.stringify({ createdAt: '2026-12-19T21:00:00Z', supersedes: references }),
      },
    ],
  };
}

function historique(fragments) {
  return [
    Object.keys(fragments).flatMap((slug) => ['html', 'json'].map((ext) => ({
      name: `${slug}.${ext}`, type: 'file',
    }))),
    async (slug) => JSON.stringify(fragments[slug]),
  ];
}

test('un nouveau fragment pointe vers chacun de ses prédécesseurs et inversement', async () => {
  const remplacement = litRemplacement(proposition('fusion', ['premier', 'second']));
  assert.deepEqual(remplacement.cibles, ['premier', 'second']);
  const liens = await creeLiensInverses(remplacement, ...historique({
    origine: {},
    premier: { createdAt: '2026-12-19T20:00:00Z', supersedes: ['origine'] },
    second: {},
  }));
  assert.deepEqual(liens.map(({ path, content }) => [path, JSON.parse(content)]), [
    ['contributions/replaced-by/premier.json', { replacedBy: 'fusion' }],
    ['contributions/replaced-by/second.json', { replacedBy: 'fusion' }],
  ]);
  assert.equal(litRemplacement(proposition('ajout', [])), null);
});

test('les déclarations absentes ou falsifiées ne peuvent pas publier un lien à sens unique', () => {
  assert.throws(() => litRemplacement(proposition('nouveau', ['ancien'], ['autre'])), /doivent correspondre/);
  assert.throws(() => litRemplacement(proposition('nouveau', [], ['ancien'])), /doivent correspondre/);
  assert.throws(() => litRemplacement(proposition('nouveau', ['ancien'], [])), /mêmes liens/);
  assert.throws(() => litRemplacement(proposition('nouveau', ['ancien', 'ancien'])), /slugs distincts/);
  assert.throws(() => litRemplacement(proposition('nouveau', ['../ancien'])), /slugs distincts/);
  assert.throws(() => litRemplacement(proposition('nouveau', ['nouveau'])), /elle-même/);
  const contribution = proposition('nouveau', ['ancien']);
  assert.throws(() => litRemplacement({ files: contribution.files.slice(1) }), /nouveau fragment/);
});

test('un remplacement ne vise ni un fragment inconnu, ni un fragment postérieur, ni un fragment déjà remplacé', async () => {
  const remplacement = litRemplacement(proposition('nouveau', ['ancien']));
  await assert.rejects(creeLiensInverses(remplacement, ...historique({ autre: {} })), /introuvable/);
  await assert.rejects(creeLiensInverses(remplacement, ...historique({
    ancien: { createdAt: '2026-12-19T22:00:00Z' },
  })), /doit précéder/);
  await assert.rejects(creeLiensInverses(remplacement, ...historique({
    ancien: {},
    successeur: { supersedes: ['ancien'] },
  })), /déjà remplacée par successeur/);
  await assert.rejects(creeLiensInverses(remplacement, Array(1000).fill({})), /historique complet/);
});
