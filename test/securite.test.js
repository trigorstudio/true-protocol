import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import sharp from 'sharp';
import celluleHandler from '../api/cell.js';
import directivesHandler from '../api/directives.js';
import workHandler from '../api/work.js';
import { videCache } from '../src/githubapp.js';
import { reencodeImage } from '../src/images.js';

const regles = readFileSync(new URL('../examples/true.md', import.meta.url), 'utf8');
const base64 = valeur => Buffer.from(valeur).toString('base64');
const reponse = () => ({ setHeader() {}, status(code) { this.code = code; return this; }, json(corps) { this.body = corps; return this; }, end() {} });
const jeton = (t) => {
  process.env.TRUE_GITHUB_WORK_TOKEN = 'app';
  videCache();
  t.after(() => { delete process.env.TRUE_GITHUB_WORK_TOKEN; videCache(); });
};

test('le serveur ne décode que JPEG, PNG et WebP', async () => {
  const image = sharp({ create: { width: 8, height: 8, channels: 3, background: 'red' } });
  for (const format of ['jpeg', 'png', 'webp']) assert.ok(await reencodeImage(await image.clone().toFormat(format).toBuffer()), format);
  await assert.rejects(reencodeImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><rect width="9" height="9"/></svg>')), /illisible/);
  for (const format of ['tiff', 'gif', 'avif']) await assert.rejects(reencodeImage(await image.clone().toFormat(format).toBuffer()), /illisible/, format);
});

test('un dépôt privé garde ses réglages utiles mais ne montre ni son true.md ni ses cases', async (t) => {
  jeton(t);
  let visibilite = 'privé';
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/contents/true.md')) return Response.json({ type: 'file', sha: 'a'.repeat(40), content: base64(regles) });
    if (url.endsWith('.json')) return Response.json({ content: base64('{"note":"secret"}') });
    if (visibilite === 'panne') return Response.json({}, { status: 500 });
    return Response.json({ private: visibilite === 'privé' });
  });
  const lis = async (handler, url) => { videCache(); const res = reponse(); await handler({ method: 'GET', url, headers: {} }, res); return res.body; };
  for (visibilite of ['privé', 'panne']) {
    const fiche = await lis(directivesHandler, '/api/directives?project=ada/secret');
    assert.ok(Number.isInteger(fiche.pegi));
    assert.deepEqual([fiche.titre, fiche.conseils, fiche.details, fiche.promptDefaut], ['', [], {}, '']);
    assert.equal((await lis(celluleHandler, '/api/cell?repo=ada/secret&x=0&y=0')).cellule, null);
  }
  visibilite = 'public';
  assert.ok((await lis(directivesHandler, '/api/directives?project=ada/secret')).details.nature);
  assert.equal((await lis(celluleHandler, '/api/cell?repo=ada/secret&x=0&y=0')).cellule.note, 'secret');
});

test('dans tous les projets, personne ne remplace l’ajout d’un autre', async (t) => {
  jeton(t);
  const ecritures = [];
  t.mock.method(globalThis, 'fetch', async (url, { method = 'GET' } = {}) => {
    if (method !== 'GET' && url.includes('api.github.com')) ecritures.push(url);
    if (url.endsWith('/contents/true.md')) return Response.json({ type: 'file', sha: 'a'.repeat(40), content: base64(regles) });
    if (url.endsWith('/contributions/ancien.json')) return Response.json({ content: base64('{"author":"Ada#000000000001"}') });
    if (url.endsWith('/key')) return Response.json({ data: { creator_user_id: 'mallory' } });
    if (url.endsWith('/decisions')) return Response.json({ answers: { approve: { type: 'noul', noul: 0.95 } } });
    if (url.includes('openrouter.ai')) return Response.json({ choices: [{ message: { content: '{"decision":"approve","risks":[],"remarks":[],"reason":"TRUE-WITNESS-OK"}' } }] });
    return Response.json({ private: false });
  });
  const files = [['html', '<p>Fleur</p>'], ['css', 'p{color:red}'], ['json', JSON.stringify({ name: 'Fleur', createdAt: '2026-12-29T20:00:00Z', supersedes: ['ancien'] })]]
    .map(([extension, content]) => ({ path: `contributions/fleur-1.${extension}`, content }));
  const res = reponse();
  await workHandler({ method: 'POST', headers: { 'x-openrouter-key': 'k' }, body: { projectId: 'ada/jardin', contribution: {
    operation: 'add', author: 'x', cell: { x: 0, y: 0 }, files, manifest: { adds: 'Fleur', permissions: ['draw'], files: files.map(f => f.path), texts: ['Fleur'], supersedes: ['ancien'] },
  } } }, res);
  assert.match(res.body.message, /Seul le créateur/);
  assert.deepEqual(ecritures, []);
});

test('tout le site refuse les scripts en ligne, sauf la page isolée des aperçus', () => {
  const { headers } = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const csp = headers.flatMap(h => h.headers).filter(h => h.key === 'Content-Security-Policy');
  assert.equal(csp.length, 2);
  for (const { value } of csp) assert.match(value, /script-src 'self';/);
  const dossier = new URL('../public/', import.meta.url);
  for (const page of readdirSync(dossier, { recursive: true }).filter(f => f.endsWith('.html') && f !== 'preview-frame.html')) {
    assert.doesNotMatch(readFileSync(new URL(page, dossier), 'utf8'), /<script(?![^>]*\bsrc=)(?![^>]*json)[^>]*>|\son[a-z]+=/i, page);
  }
});
