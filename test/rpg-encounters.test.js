import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { HOUR, contributedCharacters, countdown, drawEncounters, hourlyEncounters } from '../public/demos/dark-fantasy-rpg/encounters.js';

const root = new URL('../public/demos/dark-fantasy-rpg/', import.meta.url);
const { characters } = JSON.parse(readFileSync(new URL('data.json', root)));
test('trois rencontres distinctes, puis trois autres sans répétition immédiate', () => {
  let previous = [];
  for (let turn = 0; turn < 30; turn++) {
    const next = drawEncounters(characters, previous);
    assert.equal(next.length, 3);
    assert.equal(new Set(next.map(c => c.id)).size, 3);
    assert.ok(next.every(c => !previous.some(p => p.id === c.id)));
    assert.equal(characters.length, 6);
    previous = next;
  }
});
test('le tirage fonctionne aussi après contributions, avec moins de trois PNJ ou des doublons', () => {
  assert.deepEqual(drawEncounters([]), []);
  assert.equal(drawEncounters([characters[0], characters[0]]).length, 1);
  assert.equal(drawEncounters(characters.slice(0, 2), characters.slice(0, 2)).length, 2);
  const more = [...characters, {...characters[0], id: 'new-guardian'}];
  const first = drawEncounters(more, [], () => 0);
  assert.equal(drawEncounters(more, first).length, 3);
  assert.equal(more.length, 7);
});
test('chaque gardien possède une accroche et deux véritables sprites PNG transparents', () => {
  for (const c of characters) {
    assert.ok(c.greeting.trim());
    for (const path of [c.sprite, c.treasure.sprite]) {
      const png = readFileSync(new URL(path, root));
      assert.equal(png.subarray(1,4).toString(), 'PNG');
      assert.equal(png[25], 6, 'RGBA alpha channel');
    }
  }
  const html = readFileSync(new URL('index.html', root), 'utf8');
  assert.doesNotMatch(html, /data-tab="characters"|id="character-grid"|id="character-search"/);
});
test('chaque heure impose trois personnages, communs à tous et différents de l’heure précédente', () => {
  const start = Date.UTC(2027, 0, 5, 14);
  let previous = [];
  for (let n = 0; n < 48; n++) {
    const now = start + n * HOUR;
    const ids = hourlyEncounters(characters, now).map(c => c.id);
    assert.equal(new Set(ids).size, 3);
    assert.deepEqual(hourlyEncounters([...characters].reverse(), now + HOUR - 1).map(c => c.id), ids);
    assert.ok(ids.every(id => !previous.includes(id)));
    previous = ids;
  }
  assert.equal(countdown(start), '60:00');
  assert.equal(countdown(start + HOUR - 826000), '13:46');
  assert.equal(countdown(start + HOUR - 1), '00:01');
});
test('un personnage publié avec TRUE rejoint la taverne ; une contribution sans fiche reste à part', () => {
  const [c, ...rest] = contributedCharacters([
    { slug: 'ada-1f', name: 'Ada', image: 'https://example.test/a.webp', relique: 'https://example.test/r.webp', personnage: { role: 'Forgeronne', greeting: 'Bonsoir.', personality: 'Franche', treasure: 'Le marteau', treasureDescription: 'Il chante.' } },
    { slug: 'vieux', name: 'Vieux', html: '' },
  ]);
  assert.equal(rest.length, 0);
  assert.deepEqual([c.id, c.vote, c.greeting, c.treasure.name, c.treasure.image], ['ada-1f', 'ajout/ada-1f', 'Bonsoir.', 'Le marteau', 'https://example.test/r.webp']);
});
