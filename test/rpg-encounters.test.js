import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { drawEncounters } from '../public/demos/dark-fantasy-rpg/encounters.js';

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
