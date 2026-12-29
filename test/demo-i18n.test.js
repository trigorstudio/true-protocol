import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { translator, translatePage } from '../public/demos/i18n.js';
import { languages } from '../public/site-translations.js';
import garden from '../public/demos/sandbox-2d/translations.js';
import rpg from '../public/demos/dark-fantasy-rpg/translations.js';
import synth from '../public/demos/synth-lab/translations.js';
import creature from '../public/demos/creature/translations.js';
import building from '../public/demos/immeuble/translations.js';
import explain from '../public/demos/explique-autrement/translations.js';
import { textesSalle } from '../src/verificateur.js';
import seconds from '../public/demos/5-secondes/translations.js';
import dungeon from '../public/demos/donjon/translations.js';

const demos = [
  ['sandbox-2d', garden, data => data.cells.flatMap(c => [c.name, c.story])],
  ['dark-fantasy-rpg', rpg, data => data.characters.flatMap(c => [
    c.name, c.role, c.location, c.powerName, c.power, c.curseName, c.curse, c.greeting,
    c.treasure.name, c.treasure.description,
  ])],
  ['synth-lab', synth, data => [...data.instruments, ...data.presets].map(p => p.name)],
  ['creature', creature, data => data.pieces.map(p => p.name)],
  ['immeuble', building, data => data.rooms.flatMap(r => [r.name, r.caption])],
  ['explique-autrement', explain, data => data.concepts.flatMap(c => [c.name, ...c.cards.map(card => card.text ?? card.caption)])],
  ['donjon', dungeon, data => data.salles.flatMap(textesSalle)],
  ['5-secondes', seconds, data => data.jeux.map(j => j.nom)],
];

for (const [demo, rows, content] of demos) {
  test(`${demo} has six translations for every shipped game string and message`, () => {
    const data = JSON.parse(readFileSync(new URL(`../public/demos/${demo}/data.json`, import.meta.url)));
    const bySource = new Map(rows.map(row => [row[0], row]));
    assert.equal(bySource.size, rows.length, 'no duplicate source strings');
    for (const source of content(data)) assert.ok(bySource.has(source), source);
    for (const row of rows) {
      assert.equal(row.length, languages.length, row[0]);
      const slots = text => (text.match(/\{\d+\}/g) ?? []).sort();
      for (const value of row) {
        assert.ok(value.trim(), row[0]);
        assert.deepEqual(slots(value), slots(row[0]), row[0]);
      }
    }
  });
}

test('demo translations format runtime strings and localize HTML without replacing controls', () => {
  const t = translator(garden, 'ja');
  assert.equal(t('{0} fleurs arrosées', 2), '水をあげた花：2本');
  assert.equal(t('Texte ajouté par un joueur'), 'Texte ajouté par un joueur');
  const label = { nodeType: 3, data: '  Notre petit monde  ' };
  const icon = { nodeType: 1 };
  const attributes = new Map([['aria-label', 'Jardin interactif']]);
  const element = {
    childNodes: [icon, label],
    hasAttribute: key => attributes.has(key),
    getAttribute: key => attributes.get(key),
    setAttribute: (key, value) => attributes.set(key, value),
  };
  const doc = { title: 'Le jardin des petits mondes', body: { querySelectorAll: () => [element] } };
  translatePage(t, doc);
  assert.equal(doc.title, '小さな世界の庭');
  assert.equal(label.data, '  私たちの小さな世界  ');
  assert.equal(attributes.get('aria-label'), '遊べる庭');
  assert.equal(element.childNodes[0], icon);
});
