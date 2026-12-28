import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ajoute, copie, ECART, espace, naissance, pavage, stable } from '../public/demos/creature/form.js';
import { estTrou, immobile, reaction, vole } from '../public/demos/creature/play.js';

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

test('le même point choisi par deux personnes garde les deux ajouts entre les mêmes voisins', () => {
  const s = naissance();
  ajoute(s, { id: 'jambe', type: 'maillon', entre: ['m4', 'm5'] });
  ajoute(s, { id: 'premier', type: 'maillon', entre: ['jambe', 'm5'] }); stable(s, 5);
  ajoute(s, { id: 'second', type: 'maillon', entre: ['jambe', 'm5'] });
  const ids = s.links.map(l => l.id), debut = ids.indexOf('jambe');
  assert.deepEqual(ids.slice(debut, debut + 4), ['jambe', 'second', 'premier', 'm5']);
});

test('la créature lancée rebondit, reste dans l’écran et finit par s’arrêter droite', () => {
  const corps = { x: 0, y: 0, vx: 2400, vy: -900, a: 0, va: 0 }, marges = { x0: -200, y0: -100, x1: 200, y1: 100 };
  let chocs = 0, pas = 0;
  while (!immobile(corps) && pas++ < 3000) {
    if (vole(corps, marges, 1 / 60)) chocs++;
    assert.ok(corps.x >= -200 && corps.x <= 200 && corps.y >= -100 && corps.y <= 100);
  }
  assert.ok(chocs > 1); assert.ok(immobile(corps));
});

test('chaque pièce a une réaction, et un trou est reconnu à son nom', () => {
  assert.equal(reaction({ id: 'tentacule-c381', name: 'tentacule à ventouses' }), 'vibre');
  assert.equal(reaction({ id: 'coeur', name: 'Un cœur de rechange' }), 'palpite');
  assert.equal(reaction({ id: 'main', name: 'Une main' }), 'salue');
  assert.equal(reaction({ id: 'x1', name: 'machin' }), reaction({ id: 'x1', name: 'machin' }));
  assert.ok(estTrou({ id: 'trou-qui-souffle-5fb8', name: 'trou-qui-souffle' }));
  assert.ok(!estTrou({ id: 'trousse-1a', name: 'trousse' }));
});

test('deux points presque collés n’en font qu’un, et il en reste toujours pour ajouter une case', () => {
  assert.deepEqual(espace([{ x: 0, y: 0 }, { x: 9, y: 0 }, { x: 50, y: 0 }]), [{ x: 0, y: 0 }, { x: 50, y: 0 }]);
  for (const total of [0, 5, 20, 40]) {
    const { s } = grandit(total), { points } = pavage(s), gardes = espace([...s.links, ...points]);
    gardes.forEach((a, i) => gardes.slice(i + 1).forEach(b => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= ECART)));
    assert.ok(points.some(p => gardes.includes(p)), `plus de case possible après ${total} ajouts`);
  }
});
