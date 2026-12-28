import { test } from 'node:test';
import assert from 'node:assert/strict';
import { valideFragment } from '../src/generateur.js';

test('une carte existe dans toutes les langues du projet, et son dessin ne contient aucun texte', () => {
  const langues = ['fr', 'en'], texts = { fr: 'Un glaçon.', en: 'An ice cube.', de: 'x' };
  const dessin = valideFragment({ name: 'a', html: '<div class="a"><svg viewBox="0 0 9 9"><circle r="2"></circle></svg><span>Bonjour 12</span></div>', css: '.a::after{content:"Mot"}', texts }, { langues });
  assert.deepEqual(dessin.texts, { fr: 'Un glaçon.', en: 'An ice cube.' });
  assert.doesNotMatch(dessin.html + dessin.css, /Bonjour|12|Mot/); assert.match(dessin.html, /circle/);
  const texte = valideFragment({ name: 'b', html: '', css: '', texts }, { langues });
  assert.equal(texte.textOnly, true); assert.match(texte.html, /Un glaçon/);
  assert.throws(() => valideFragment({ name: 'c', html: '', texts: { fr: 'x' } }, { langues }), /Traduction manquante : en/);
});
