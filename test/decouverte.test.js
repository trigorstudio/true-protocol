import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ordreDecouverte } from '../public/demos/explique-autrement/decouverte.js';

test('le mode Découverte alterne les concepts et montre chaque carte une seule fois', () => {
  const concepts = [{ id: 'a', cards: [1, 2, 3] }, { id: 'vide', cards: [] }, { id: 'b', cards: [4] }];
  assert.deepEqual(ordreDecouverte(concepts).map(({ concept, card }) => concept.id + card), ['a1', 'b4', 'a2', 'a3']);
  assert.deepEqual(ordreDecouverte([]), []);
});
