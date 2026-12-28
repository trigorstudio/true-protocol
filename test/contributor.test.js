import assert from 'node:assert/strict';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import workHandler from '../api/work.js';
import { contributorLabel, contributorNickname, floorToken, livesHere, stampFragmentAuthor } from '../src/contributor.js';

import { adresseProfondeur } from '../public/demos/immeuble/relief.js';
import { fenetre, installe, plan, porteLibre, voisinsDeLEtage } from '../public/demos/immeuble/etages.js';

test('the public suffix is stable across keys for the same OpenRouter user and does not expose either ID or key', async () => {
  const lookup = async (key, id) => contributorLabel('trigor', key, async (url, options) => {
    assert.equal(url, 'https://openrouter.ai/api/v1/key');
    assert.equal(options.headers.authorization, `Bearer ${key}`);
    return Response.json({ data: { creator_user_id: id } });
  });
  const author = await lookup('mock-first-key', 'user_example');
  assert.match(author, /^trigor#\d{12}$/);
  assert.equal(await lookup('mock-second-key', 'user_example'), author);
  assert.notEqual(await lookup('mock-third-key', 'user_other'), author);
  assert.equal(await lookup('mock-first-key', null), 'trigor');
  assert.equal(await contributorLabel('trigor', 'mock-key', async () => { throw Error('unavailable'); }), 'trigor');
  assert.equal(await contributorLabel('', 'mock-key', () => assert.fail('no lookup for anonymous contributors')), 'contributeur-web');
  assert.equal(contributorNickname(' うさぎ '), 'うさぎ');
  assert.equal(contributorNickname('trigor#315924684262'), null);
  assert.equal(contributorNickname('x\u202e'), null);
  const stamped = stampFragmentAuthor({
    author: 'spoof',
    files: [
      { path: 'contributions/cat.html', content: '<div>Cat</div>' },
      { path: 'contributions/cat.json', content: '{"author":"spoof","supersedes":["old"]}' },
    ],
  }, author);
  assert.equal(stamped.author, author);
  assert.deepEqual(JSON.parse(stamped.files[1].content), { author, supersedes: ['old'] });
});

test('une personne n’habite qu’une fois par étage, même sans pseudo ou avec un autre', async () => {
  const repo = 'trigorstudio/true-preview-immeuble', id = 'user_example';
  const author = await contributorLabel('trigor', 'k', async () => Response.json({ data: { creator_user_id: id } }));
  const chez = (y, qui) => floorToken(repo, y, qui);
  const appartements = installe([{ cell: { x: 1, y: 0 }, author }, { cell: { x: 1, y: 0 }, author: 'contributeur-web', resident: chez(0, 'user_other') }]);
  assert.deepEqual([...appartements.keys()], ['1,0', '2,0']);
  assert.deepEqual(porteLibre(appartements, { x: 0, y: 0 }), { x: 0, y: 0 });
  assert.deepEqual(porteLibre(appartements, { x: 1, y: 0 }), { x: 0, y: 1 });
  const etage = voisinsDeLEtage(appartements, 0);
  assert.ok(livesHere(etage, { token: chez(0, id), id }));
  assert.ok(livesHere(etage, { token: chez(0, 'user_other'), id: 'user_other' }));
  assert.ok(!livesHere(etage, { token: chez(0, 'user_third'), id: 'user_third' }));
  assert.ok(!livesHere(voisinsDeLEtage(appartements, 1), { token: chez(1, id), id }));
  assert.notEqual(chez(0, id), chez(1, id));
});

test('chaque fenêtre reste fixe, dans son mur et souvent décentrée', () => {
  assert.deepEqual(fenetre('contribution-707b'), fenetre('contribution-707b'));
  const vues = Array.from({ length: 50 }, (_, i) => fenetre(`c-${i}`));
  for (const v of vues) assert.ok(v.x >= 8 && v.y >= 8 && v.x + v.w <= 92 && v.y + v.h <= 90 && v.px <= 100 && v.py <= 100);
  assert.ok(new Set(vues.map(v => `${v.x},${v.y},${v.px},${v.py}`)).size > 45);
});

test('TRUE refuse une seconde photo au même étage avant toute génération, et refuse aussi s’il ne peut pas vérifier', async t => {
  const repo = 'trigorstudio/true-preview-immeuble', id = 'user_example';
  const drapeaux = ['Grossièretés', 'Violence', 'Peur / horreur', 'Sexualisation', 'Pornographie', 'Drogues / alcool', 'Jeux d’argent', 'Discrimination / haine'];
  const regles = `# L’immeuble\n\n## Nature du projet\n\nUn immeuble.\n\n## Public et modération (obligatoire)\n\n- **PEGI** : 7\n- **Images** : réinterprétées (fichier)\n- **Une contribution par personne et par étage** : oui\n${drapeaux.map(d => `- **${d}** : non`).join('\n')}\n`;
  const fichiers = { 'data.json': '{"rooms":[]}', 'contributions/a.html': '<figure></figure>', 'contributions/a.webp': '-',
    'contributions/a.json': JSON.stringify({ cell: { x: 1, y: 0 }, resident: floorToken(repo, 0, id) }) };
  const archive = gzipSync(Buffer.concat(Object.entries(fichiers).flatMap(([path, text]) => {
    const body = Buffer.from(text), header = Buffer.alloc(512);
    header.write(`x-HEAD/${path}`); header.write(body.length.toString(8).padStart(11, '0'), 124); header[156] = 48;
    return [header, body, Buffer.alloc((512 - body.length % 512) % 512)];
  }).concat(Buffer.alloc(1024))));
  let compte = { data: { creator_user_id: id } }, appels = [];
  t.mock.method(globalThis, 'fetch', async url => {
    const { hostname } = new URL(url); appels.push(hostname);
    if (hostname === 'codeload.github.com') return new Response(archive);
    if (hostname === 'openrouter.ai') { assert.match(String(url), /\/api\/v1\/key$/); return Response.json(compte); }
    return Response.json({ type: 'file', content: Buffer.from(regles).toString('base64'), encoding: 'base64' });
  });
  const demande = async () => {
    const res = { setHeader() {}, end(corps) { this.corps = JSON.parse(corps); }, writeHead(code) { this.statusCode = code; return this; } };
    await workHandler({ method: 'POST', headers: { 'x-openrouter-key': 'sk-or-test' }, body: { projectId: repo, intention: 'Moi chez moi', preview: true, hostContext: { cell: { x: 0, y: 0 } } } }, res);
    return res;
  };
  let res = await demande();
  assert.equal(res.statusCode, 422); assert.equal(res.corps.error, 'one-per-floor');
  compte = {}; res = await demande();
  assert.equal(res.statusCode, 503); assert.equal(res.corps.error, 'floor-check-failed');
  assert.equal(appels.filter(h => h === 'openrouter.ai').length, 2);
});

test('seule une pièce publiée a une carte de profondeur, pas un aperçu', () => {
  assert.equal(adresseProfondeur('https://raw.githubusercontent.com/a/b/HEAD/contributions/moi-1a.webp'), 'https://raw.githubusercontent.com/a/b/HEAD/profondeur/moi-1a.webp');
  assert.equal(adresseProfondeur('data:image/webp;base64,AAAA'), '');
});

test('l’image dépasse toujours de la fenêtre et garde ses proportions', () => {
  for (const [image, vitre] of [[1.5, 1.2], [.7, 1.2], [1.2, 1.2]]) {
    const { iw, ih } = plan(image, vitre);
    assert.ok(Math.min(iw, ih) >= 129.9);
    assert.ok(Math.abs(iw / ih * vitre - image) < 1e-9);
  }
});
