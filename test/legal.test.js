import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { translations } from '../public/site-translations.js';

const lire = nom => readFileSync(new URL(`../public/${nom}`, import.meta.url), 'utf8');

test('la page légale est traduite, reliée à l’accueil, et n’expose aucune adresse e-mail lisible par un robot', () => {
  const page = lire('legal.html');
  const cles = [...page.matchAll(/data-i18n="(legal\w+)"/g)].map(([, cle]) => cle);
  assert.ok(cles.length > 15);
  for (const cle of cles) assert.equal(translations[cle]?.filter(Boolean).length, 5, cle);
  for (const texte of [page, ...cles.flatMap(cle => translations[cle])]) assert.doesNotMatch(texte, /mailto:|[\w.-]+@[\w.-]+/);
  for (const texte of [page, ...translations.legalContact]) assert.ok(texte.includes('contact.trigorstudio[arobase]gmail.com'));
  assert.match(lire('index.html'), /href="\/legal\.html"/);
});
