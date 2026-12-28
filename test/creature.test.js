import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ajoute, copie, naissance, pavage, stable } from '../public/demos/creature/form.js';

const coupe = (a, b, c, d) => {
  const cote = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return cote(a, b, c) * cote(a, b, d) < 0 && cote(c, d, a) * cote(c, d, b) < 0;
};
function grandit(total, vite = 5) {
  const s = naissance(), ajouts = [];
  let graine = 11;
  const tire = n => (graine = (graine * 1103515245 + 12345) % 2147483648) % n;
  for (let k = 0; k < total; k++) {
    const { points } = pavage(s), i = tire(s.links.length);
    const ajout = k % 2 ? { id: `n${k}`, type: 'case', entre: points[tire(points.length)].entre }
      : { id: `n${k}`, type: 'maillon', entre: [s.links[i].id, s.links[(i + 1) % s.links.length].id] };
    ajouts.push(ajout); ajoute(s, ajout); stable(s, vite);
    for (let a = 0; a < s.links.length; a++) for (let b = a + 2; b < s.links.length; b++) {
      if (a === 0 && b === s.links.length - 1) continue;
      assert.ok(!coupe(s.links[a], s.links[a + 1], s.links[b], s.links[(b + 1) % s.links.length]), `la chaîne se croise à l'ajout ${k}`);
    }
  }
  return { s, ajouts };
}

test('la chaîne reste fermée sans se croiser, et les mêmes ajouts redonnent la même forme', () => {
  const { s, ajouts } = grandit(60);
  assert.equal(s.links.length, 38);
  assert.equal(s.cells.length, 33);
  const rejoue = naissance();
  for (const ajout of ajouts) { ajoute(rejoue, ajout); stable(rejoue, 5); }
  assert.deepEqual(rejoue, copie(s));
});

test('un maillon s’insère entre ses deux voisins, même si l’un a disparu', () => {
  const s = naissance();
  ajoute(s, { id: 'a', type: 'maillon', entre: ['m8', 'm1'] });
  assert.deepEqual(s.links.slice(-2).map(l => l.id), ['m8', 'a']);
  ajoute(s, { id: 'b', type: 'maillon', entre: ['parti', 'm3'] });
  assert.equal(s.links[s.links.findIndex(l => l.id === 'm3') - 1].id, 'b');
  ajoute(s, { id: 'c', type: 'maillon', entre: [''] });
  ajoute(s, { id: 'd', type: 'case', entre: ['parti'] });
  assert.equal(s.links.length, 11);
  assert.equal(s.cells.length, 4);
  assert.ok(s.cells.every(c => Number.isFinite(c.x + c.y)));
});
