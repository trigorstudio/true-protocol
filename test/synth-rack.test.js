import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Rack } from '../public/demos/synth-lab/rack.js';

const catalog = [{ id: 'kick', kind: 'kick' }, { id: 'bass', kind: 'tone' }, { id: 'keys', kind: 'tone' }];
function rack(patterns, notes) {
  const r = new Rack(catalog);
  r.loadPatterns(patterns, notes);
  for (const { id } of catalog) r.add(id);
  return r;
}

test('une case de clavier prend la note choisie, en change, puis s’efface avec la même note', () => {
  const r = rack({});
  r.toggle('keys', 3, 4);
  assert.deepEqual([r.patterns.keys, r.note('keys', 3)], [[3], 4]);
  r.toggle('keys', 3, 6);
  assert.deepEqual([r.patterns.keys, r.note('keys', 3)], [[3], 6]);
  r.toggle('keys', 3, 6);
  assert.deepEqual(r.patterns.keys, []);
  r.toggle('kick', 0, 4);
  r.toggle('kick', 0, 2);
  assert.deepEqual(r.patterns.kick, [], 'une percussion n’a pas de note');
});

test('un ancien preset sans notes se charge, et des notes invalides sont ignorées', () => {
  assert.deepEqual([0, 4, 8].map(s => rack({ bass: [0, 4, 8] }).note('bass', s)), [0, 2, 4]);
  const r = rack({ keys: [1, 2] }, { keys: { 1: 5, 2: 99, 9: 3 }, kick: { 0: 1 } });
  assert.deepEqual(r.notes, { bass: {}, keys: { 1: 5 } });
});

test('« Random » ne change que son instrument et ne le laisse jamais muet', () => {
  const r = rack({ kick: [0], bass: [2] });
  r.randomize('keys', () => .99);
  assert.deepEqual([r.patterns.keys, r.note('keys', 0)], [[0], 7]);
  assert.deepEqual([r.patterns.kick, r.patterns.bass], [[0], [2]]);
});

test('une session retrouve ses widgets et ses sons coupés, sans les widgets disparus', () => {
  const r = new Rack(catalog);
  r.restore(['bass', 'kick', 'disparu'], ['bass', 'keys', 'disparu']);
  assert.deepEqual([[...r.selected], [...r.muted]], [['bass', 'kick'], ['bass']]);
  r.restore(undefined, 'bass');
  assert.equal(r.selected.size, 2, 'une session d’avant, sans widgets, se charge');
});
