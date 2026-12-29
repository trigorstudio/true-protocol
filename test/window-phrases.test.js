import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { nomLangue } from '../src/langues.js';

const lire = chemin => readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf8');
const page = { window: {} };
runInNewContext(lire('public/window-phrases.js'), page);
const { pour, lignes, connait } = page.window.TruePhrases;

test('chaque phrase de la fenêtre TRUE existe dans les six langues, avec les mêmes parties variables', () => {
  for (const colonnes of lignes) {
    assert.equal(colonnes.length, 6, colonnes[0]);
    const attendues = new Set(colonnes[0].match(/\{\d\}/g));
    for (const texte of colonnes) {
      assert.ok(texte.trim(), colonnes[0]);
      for (const partie of texte.match(/\{\d\}/g) ?? []) assert.ok(attendues.has(partie), texte);
    }
  }
  assert.equal(new Set(lignes.map(([fr]) => fr)).size, lignes.length);
});

test('aucun texte fixe affiché par la fenêtre ou renvoyé par TRUE ne reste sans traduction', () => {
  const fenetre = lire('public/connect-page.js');
  const affiches = [
    ...fenetre.matchAll(/(?:setStatus|phrase)\('([^'\\]+)'/g),
    ...fenetre.matchAll(/(?:label|mode): [^\n]*?'([A-ZÀ-Ü][^']+)'/g),
    ...lire('api/work.js').matchAll(/message: '([A-ZÀ-Ü][^'\\]+\.)'/g),
    ...lire('api/work.js').matchAll(/return '([A-ZÀ-Ü][^'\\]+\.)'/g),
  ].map(([, texte]) => texte);
  assert.ok(affiches.length > 40);
  assert.deepEqual(affiches.filter(texte => !connait(texte)), []);
});

test('une phrase à trous est traduite avec son contenu, et un texte inconnu reste tel quel', () => {
  const en = pour('en');
  assert.equal(en('Impossible de construire la contribution : OpenRouter 402 pendant la génération'), 'Could not build the contribution: OpenRouter error 402 during generation');
  assert.equal(en('Aperçu : Panda (planeur) $&'), 'Preview: Panda (planeur) $&');
  assert.equal(en('Texte libre du créateur'), 'Texte libre du créateur');
  assert.equal(pour('fr')('Refusé'), 'Refusé');
  assert.equal(pour('xx')('Refusé'), 'Refusé');
  assert.equal(nomLangue('ja'), 'japonais');
  assert.equal(nomLangue('toString'), 'français');
  assert.equal(nomLangue(['en']), 'français');
});

test('la fenêtre explique OpenRouter et affiche le coût réel, traduits', () => {
  const fenetre = lire('public/connect-page.js');
  const aide = [...fenetre.slice(fenetre.indexOf('texteAide.textContent = [')).split('].map')[0].matchAll(/'([^']{20,})'/g)].map(([, texte]) => texte);
  assert.equal(aide.length, 4);
  assert.deepEqual(aide.filter(texte => !connait(texte)), []);
  assert.match(lire('public/connect.html'), /id="key-help"/);
  assert.match(lire('public/connect.html'), /id="cost"/);
  assert.equal(pour('en')('Coût de cette demande : $0.0033, payé avec votre compte OpenRouter.'), 'Cost of this request: $0.0033, paid with your OpenRouter account.');
  assert.equal(pour('de')('2 appels IA'), '2 KI-Aufrufe');
});
