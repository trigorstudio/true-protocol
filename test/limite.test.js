import test from 'node:test';
import assert from 'node:assert/strict';
import { PAR_JOUR, enMarque, place, prendPlace } from '../src/limite.js';

const repo = 'trigorstudio/publictest_true';
const maintenant = Date.parse('2026-12-29T12:00:00Z');
const jour = '2026-12-29';
const pr = (n, extra = {}) => ({ user: { type: 'Bot' }, created_at: `${jour}T10:00:00Z`, body: `Ajout\n\n${enMarque(place(repo, jour, 'user_a', n))}`, ...extra });
const essaie = (demandes, id = 'user_a') => prendPlace({
  repo, cle: 'sk-test', jeton: 'j', maintenant,
  fetchImpl: async url => Response.json(String(url).includes('openrouter.ai') ? { data: { creator_user_id: id } }
    : demandes.slice((Number(new URL(url).searchParams.get('page')) - 1) * 100).slice(0, 100)),
});

test('chaque ajout prend une place différente, impossible à relier à la précédente', async () => {
  assert.equal(await essaie([]), place(repo, jour, 'user_a', 0));
  assert.equal(await essaie([pr(0)]), place(repo, jour, 'user_a', 1));
  assert.notEqual(place(repo, jour, 'user_a', 0), place(repo, jour, 'user_a', 1));
});

test('la limite du jour bloque la personne, pas les autres', async () => {
  const pleines = Array.from({ length: PAR_JOUR }, (_, n) => pr(n));
  assert.equal(await essaie(pleines), null);
  assert.ok(await essaie(pleines, 'user_b'));
  assert.equal(await essaie([...Array.from({ length: 150 }, () => pr(0, { body: '' })), ...pleines]), null);
});

test('la veille et les marques recopiées par un humain ne comptent pas', async () => {
  const pleines = Array.from({ length: PAR_JOUR }, (_, n) => pr(n, { user: { type: 'User' } }));
  assert.ok(await essaie(pleines));
  assert.ok(await essaie(Array.from({ length: PAR_JOUR }, (_, n) => pr(n, { created_at: '2026-12-28T23:00:00Z' }))));
});

test('GitHub en panne : la limite ne laisse rien passer', async () => {
  await assert.rejects(prendPlace({ repo, cle: 'k', jeton: 'j', fetchImpl: async url =>
    String(url).includes('openrouter.ai') ? Response.json({ data: {} }) : new Response('{}', { status: 500 }) }));
});

test('api/work refuse la publication quand la limite du jour est atteinte, sans rien générer ni écrire', async t => {
  const { default: work } = await import('../api/work.js');
  const { readFileSync } = await import('node:fs');
  const avant = process.env.TRUE_GITHUB_WORK_TOKEN;
  process.env.TRUE_GITHUB_WORK_TOKEN = 'jeton-test';
  t.after(() => { if (avant === undefined) delete process.env.TRUE_GITHUB_WORK_TOKEN; else process.env.TRUE_GITHUB_WORK_TOKEN = avant; });
  const depot = 'trigorstudio/true-preview-sandbox-2d', aujourdhui = new Date().toISOString().slice(0, 10);
  const regles = readFileSync(new URL('../examples/true.md', import.meta.url), 'utf8');
  const pleines = Array.from({ length: PAR_JOUR }, (_, n) => ({ user: { type: 'Bot' }, created_at: `${aujourdhui}T00:00:01Z`, body: enMarque(place(depot, aujourdhui, 'user_a', n)) }));
  let chats = 0;
  t.mock.method(globalThis, 'fetch', async (url, { method = 'GET' } = {}) => {
    url = String(url);
    if (url.includes('/pulls?')) return Response.json(pleines);
    if (url.endsWith('/api/v1/key')) return Response.json({ data: { creator_user_id: 'user_a' } });
    if (url.includes('api.github.com')) {
      assert.equal(method, 'GET', 'aucune écriture');
      return Response.json(url.includes('true.md') ? { type: 'file', content: Buffer.from(regles).toString('base64') } : {}, { status: url.includes('true.md') ? 200 : 404 });
    }
    if (url.endsWith('/decisions')) return Response.json({ answers: { approve: { type: 'noul', noul: 0.95 } } });
    chats += 1;
    return Response.json({ choices: [{ message: { content: JSON.stringify({ decision: 'approve', risks: [], remarks: [], reason: 'TRUE-WITNESS-OK' }) } }] });
  });
  let corps;
  const res = { setHeader() {}, end(texte) { corps = JSON.parse(texte); } };
  res.status = code => { res.statusCode = code; return res; };
  res.json = objet => { corps = objet; };
  await work({ method: 'POST', headers: { 'x-openrouter-key': 'sk-test' }, body: { projectId: depot, intention: 'un arbre', cell: { x: 1, y: 1 } } }, res);
  assert.equal(corps.error, 'daily-limit', JSON.stringify(corps));
  assert.equal(res.statusCode, 429);
  assert.equal(chats, 1, 'seul le prompt est audité');
});
