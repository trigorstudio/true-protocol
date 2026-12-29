import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import { createVotesHandler, descelle, scelle } from '../api/votes.js';
import { sortItems, voteItems } from '../public/demos/vote-items.js';
import { languages } from '../public/site-translations.js';
import { errors, labels } from '../public/demos/votes-translations.js';

const env = { TRUE_GITHUB_APP_CLIENT_ID: 'client', TRUE_GITHUB_APP_CLIENT_SECRET: 'secret', TRUE_GITHUB_WORK_TOKEN: 'app' };
const lit = demo => JSON.parse(readFileSync(new URL(`../public/demos/${demo}/data.json`, import.meta.url)));
const regles = readFileSync(new URL('../examples/true.md', import.meta.url), 'utf8');

function archive(fichiers) {
  const blocs = Object.entries(fichiers).flatMap(([nom, contenu]) => {
    const corps = Buffer.from(contenu), entete = Buffer.alloc(512);
    entete.write(`depot/${nom}`); entete.write(corps.length.toString(8).padStart(11, '0'), 124); entete.write('0', 156);
    return [entete, corps, Buffer.alloc((512 - corps.length % 512) % 512)];
  });
  return gzipSync(Buffer.concat([...blocs, Buffer.alloc(1024)]));
}

function setup({ issues = [], votes = 'oui', creation = 201, reaction = 201 } = {}) {
  const calls = [];
  const contenu = archive({ 'data.json': JSON.stringify(lit('dark-fantasy-rpg')), 'true.md': regles.replace('**Votes** : oui', `**Votes** : ${votes}`) });
  const fetchImpl = async (url, { method, headers, body }) => {
    if (url.startsWith('https://github.com/')) return Response.json({ access_token: 'visiteur' });
    calls.push({ method, path: new URL(url).pathname, auth: headers.authorization, body: body && JSON.parse(body) });
    if (method === 'GET') return Response.json(issues);
    if (method === 'DELETE') return new Response(null, { status: 204 });
    if (url.endsWith('/reactions')) return Response.json({ id: 9 }, { status: reaction });
    if (creation === 201) issues.push(urne(41, calls.at(-1).body.title.split(' · ')[1]));
    return Response.json({ number: 41 }, { status: creation });
  };
  const handler = createVotesHandler({ env, fetchImpl, archive: async () => contenu });
  const run = async (req) => {
    const res = {
      headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(code) { this.code = code; return this; },
      json(corps) { this.body = corps; }, writeHead(code, h) { this.code = code; Object.assign(this.headers, h); }, end() {},
    };
    await handler(req, res);
    return res;
  };
  return { calls, run,
    vote: (item, value = true, headers = {}) => run({ method: 'POST', url: '/api/votes', body: { demo: 'dark-fantasy-rpg', item, value },
      headers: { 'content-type': 'application/json', cookie: `true_vote=${scelle('visiteur', 'secret', 60)}`, ...headers } }) };
}
const urne = (number, id, votes = 0, type = 'Bot') => ({ number, title: `TRUE vote · ${id}`, user: { type }, reactions: { '+1': votes } });

test('votes : le total ignore les issues ouvertes par un visiteur et les éléments inconnus', async () => {
  const { run } = setup({ issues: [urne(1, 'depart/lysandre', 99, 'User'), urne(2, 'depart/lysandre', 4), urne(3, 'depart/lysandre', 7), urne(4, 'ajout/disparu', 3)] });
  const { body } = await run({ method: 'GET', url: '/api/votes?demo=dark-fantasy-rpg' });
  assert.deepEqual(body, { open: true, votes: { 'depart/lysandre': 4 } });
});

test('votes : le premier vote ouvre l’urne avec l’app, puis réagit au nom du visiteur', async () => {
  const { calls, vote } = setup();
  assert.deepEqual((await vote('depart/lysandre')).body, { item: 'depart/lysandre', value: true, votes: 1 });
  const ecritures = calls.filter(call => call.method === 'POST');
  assert.deepEqual(ecritures.map(call => [call.path.split('/').slice(4).join('/'), call.auth]), [['issues', 'Bearer app'], ['issues/41/reactions', 'Bearer visiteur']]);
});

test('votes : revoter ne compte pas deux fois, et un vote se retire', async () => {
  const double = setup({ issues: [urne(5, 'depart/lysandre', 3)], reaction: 200 });
  assert.equal((await double.vote('depart/lysandre')).body.votes, 3);
  assert.equal((await double.vote('depart/lysandre', false)).body.votes, 2);
  assert.equal(double.calls.at(-1).method, 'DELETE');
});

test('votes : refuse sans connexion, depuis un autre site, hors projet ou si true.md les ferme', async () => {
  const { calls, vote } = setup();
  assert.equal((await vote('depart/lysandre', true, { cookie: 'true_vote=faux' })).body.error, 'login-required');
  assert.equal((await vote('depart/lysandre', true, { 'sec-fetch-site': 'cross-site' })).code, 403);
  assert.equal((await vote('depart/inconnu')).body.error, 'unknown-item');
  assert.equal(calls.length, 0);
  assert.equal((await setup({ votes: 'non' }).vote('depart/lysandre')).body.error, 'votes-closed');
  assert.equal((await setup({ creation: 403 }).vote('depart/lysandre')).body.error, 'issues-permission');
});

test('votes : la connexion GitHub est liée au navigateur qui l’a demandée et ne montre jamais le jeton', async () => {
  const { run } = setup();
  const depart = await run({ method: 'GET', url: '/api/votes?login=dark-fantasy-rpg&item=depart/lysandre&lang=en', headers: {} });
  const state = new URL(depart.headers.location).searchParams.get('state');
  const url = `/github/callback?code=ok&state=${state}`;
  assert.equal((await run({ method: 'GET', url, headers: {} })).headers.location, '/demos/');
  const retour = await run({ method: 'GET', url, headers: { cookie: depart.headers['set-cookie'][0].split(';')[0] } });
  assert.equal(retour.headers.location, '/demos/dark-fantasy-rpg?lang=en&voted=depart%2Flysandre');
  const session = retour.headers['set-cookie'].find(c => c.startsWith('true_vote='));
  assert.match(session, /HttpOnly; Secure; SameSite=Lax/);
  assert.doesNotMatch(session, /visiteur/);
  assert.equal(descelle(session.slice(10).split(';')[0], 'secret'), 'visiteur');
  assert.equal(descelle(scelle('visiteur', 'secret', -1), 'secret'), null);
});

test('votes : chaque démo a des identifiants uniques et acceptés par le serveur', () => {
  for (const demo of ['sandbox-2d', 'dark-fantasy-rpg', 'synth-lab', 'creature', 'immeuble', 'explique-autrement', 'donjon', '5-secondes']) {
    const ids = voteItems(demo, { data: lit(demo), contributions: [{ slug: 'essai-1', name: 'Essai' }] }).map(item => item.id);
    assert.ok(ids.includes('ajout/essai-1'), demo);
    assert.equal(new Set(ids).size, ids.length, demo);
    for (const id of ids) assert.match(id, /^(?:depart|ajout)\/[\w,-]{1,120}$/);
  }
});

test('votes : tri par votes, par date et au hasard', () => {
  const items = [{ id: 'a' }, { id: 'b', createdAt: '2026-01-01' }, { id: 'c', createdAt: '2026-02-01' }];
  const ordre = (...args) => sortItems(items, ...args).map(item => item.id).join('');
  assert.equal(ordre('top', id => ({ b: 5, c: 2 })[id] ?? 0), 'bca');
  assert.equal(ordre('new', () => 0), 'cba');
  const tirages = [.9, .1, .5];
  assert.equal(ordre('random', () => 0, () => tirages.shift()), 'bca');
});

test('votes : tous les textes existent dans les six langues', () => {
  for (const row of Object.values({ ...labels, ...errors })) assert.equal(row.filter(Boolean).length, languages.length);
});

test('votes : sans le droit « Issues », rien n’est écrit et le blocage est localisé', async () => {
  const { generateKeyPairSync } = await import('node:crypto');
  const { videCache } = await import('../src/githubapp.js');
  const cle = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
  const contenu = archive({ 'data.json': JSON.stringify(lit('dark-fantasy-rpg')), 'true.md': regles });
  for (const [droitsApp, missing] of [[{ issues: 'write' }, 'installation'], [{}, 'app']]) {
    videCache();
    const chemins = [];
    const handler = createVotesHandler({
      env: { ...env, TRUE_GITHUB_APP_ID: '7', TRUE_GITHUB_APP_PRIVATE_KEY: cle }, archive: async () => contenu,
      fetchImpl: async (url) => {
        const chemin = new URL(url).pathname;
        chemins.push(chemin);
        return Response.json(chemin === '/app' ? { permissions: droitsApp } : { id: 1, token: 't', permissions: { contents: 'write' } });
      },
    });
    const res = { setHeader() {}, status(code) { this.code = code; return this; }, json(corps) { this.body = corps; } };
    await handler({ method: 'POST', url: '/api/votes', body: { demo: 'dark-fantasy-rpg', item: 'depart/lysandre', value: true },
      headers: { 'content-type': 'application/json', cookie: `true_vote=${scelle('visiteur', 'secret', 60)}` } }, res);
    assert.deepEqual([res.code, res.body.error, res.body.missing], [503, 'issues-permission', missing]);
    assert.ok(!chemins.some(chemin => chemin.endsWith('/issues')));
  }
});
