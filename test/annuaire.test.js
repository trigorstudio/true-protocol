import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createVotesHandler, scelle } from '../api/votes.js';
import { ecrisListe, litProjet } from '../src/annuaire.js';
import { parseDirectives } from '../src/directives.js';
import { videCache } from '../src/githubapp.js';
import { langues, textes } from '../public/app/textes.js';

const env = { TRUE_GITHUB_APP_ID: '1', TRUE_GITHUB_APP_CLIENT_ID: 'client', TRUE_GITHUB_APP_CLIENT_SECRET: 'secret',
  TRUE_GITHUB_APP_PRIVATE_KEY: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }) };
const regles = readFileSync(new URL('../examples/true.md', import.meta.url), 'utf8');
const depot = (full_name, plus = {}) => ({ full_name, name: full_name.split('/')[1], html_url: `https://github.com/${full_name}`, private: false, created_at: '2026-12-01', permissions: { push: true }, ...plus });

function setup(depots, { login = 'ada', reaction = 201 } = {}) {
  videCache();
  const md = Object.fromEntries(depots.map(d => [d.full_name, d.md ?? regles]));
  const issues = {}, ecrits = [];
  const fetchImpl = async (adresse, { method = 'GET', headers = {}, body } = {}) => {
    const { pathname } = new URL(adresse), corps = body && JSON.parse(body);
    if (pathname === '/app/installations') return Response.json([{ id: 5 }, { id: 6 }]);
    if (pathname === '/app/installations/6/access_tokens') return Response.json({}, { status: 404 });
    if (pathname.endsWith('/access_tokens')) return Response.json({ token: 'app', permissions: { issues: 'write' } });
    if (pathname === '/installation/repositories') return Response.json({ repositories: depots });
    if (pathname === '/user') return Response.json({ login });
    const [, repo, suite] = /^\/repos\/([^/]+\/[^/]+)(.*)$/.exec(pathname);
    const d = depots.find(x => x.full_name === repo);
    if (!d) return Response.json({}, { status: 404 });
    if (suite === '') return Response.json(d);
    if (suite === '/installation') return Response.json({ id: 5 });
    if (suite === '/contents/true.md') {
      if (method === 'PUT') { ecrits.push({ auth: headers.authorization, ...corps }); md[repo] = Buffer.from(corps.content, 'base64').toString(); return Response.json({}); }
      return Response.json({ sha: 's', content: Buffer.from(md[repo]).toString('base64') });
    }
    if (suite === '/issues') {
      if (method === 'GET') return Response.json(issues[repo] ?? []);
      const issue = { number: 3, title: corps.title, user: { type: 'Bot' }, reactions: { '+1': 0 } };
      (issues[repo] ??= []).push(issue);
      return Response.json(issue, { status: 201 });
    }
    if (suite.endsWith('/reactions')) return Response.json({ id: 9 }, { status: reaction });
    return new Response(null, { status: 204 });
  };
  const handler = createVotesHandler({ env, fetchImpl, archive: async () => assert.fail('aucune démo ici') });
  const run = async (req) => {
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(v) { this.body = v; }, writeHead(c, h) { this.code = c; Object.assign(this.headers, h); }, end() {} };
    await handler(req, res);
    return res;
  };
  const headers = { 'content-type': 'application/json', cookie: `true_vote=${scelle('visiteur', 'secret', 60)}` };
  return { md, issues, ecrits,
    lit: (suite, connecte) => run({ method: 'GET', url: `/api/votes?${suite}`, headers: connecte ? headers : {} }),
    poste: (body, connecte = true) => run({ method: 'POST', url: '/api/votes', body, headers: connecte ? headers : { 'content-type': 'application/json' } }) };
}
const oui = ecrisListe(regles, true), non = ecrisListe(regles, false);

test('true.md indique si le projet apparaît dans l’appli, sans rien changer d’autre', () => {
  assert.equal(parseDirectives(regles).liste, null);
  assert.equal(parseDirectives(oui).liste, true);
  assert.equal(parseDirectives(non).liste, false);
  assert.equal(ecrisListe(oui, false), non);
  assert.equal(oui.split('\n').length, regles.split('\n').length + 1);
  assert.throws(() => ecrisListe('# rien', true));
});

test('seuls les dépôts publics qui l’acceptent sont listés ; un ancien projet sans réglage ne l’est pas', async () => {
  const { lit } = setup([depot('ada/oui', { md: oui }), depot('ada/non', { md: non }), depot('ada/ancien'), depot('ada/prive', { md: oui, private: true }),
    depot('ada/illisible', { md: '# vide' }), depot('trigorstudio/true-preview-creature')]);
  const { body } = await lit('projets');
  assert.deepEqual(body.projets.map(p => p.repo), ['ada/oui', 'trigorstudio/true-preview-creature']);
  assert.equal(body.projets[1].url, '/demos/creature');
  const miens = (await lit('projets&miens', true)).body;
  assert.deepEqual(miens.projets.map(p => [p.repo, p.liste]), [['ada/oui', true], ['ada/non', false], ['ada/ancien', false]]);
  assert.equal((await lit('projets&miens')).body.connecte, false);
});

test('l’adresse d’un projet ne peut pas exécuter de script', () => {
  assert.equal(litProjet(depot('ada/x', { homepage: 'javascript:alert(1)' }), oui).url, 'https://github.com/ada/x');
  assert.equal(litProjet(depot('Ada/x', { has_pages: true }), oui).url, 'https://ada.github.io/x/');
});

test('voter pour un projet ouvre une seule urne, au nom du visiteur, et seulement s’il est listé', async () => {
  const { poste, issues } = setup([depot('ada/oui', { md: oui }), depot('ada/non', { md: non })]);
  const vote = { projet: 'ada/oui', action: 'voter-projet', value: true };
  assert.equal((await poste(vote, false)).body.error, 'login-required');
  assert.equal((await poste(vote)).body.votes, 1);
  await poste(vote);
  assert.equal(issues['ada/oui'].length, 1);
  assert.equal((await poste({ ...vote, projet: 'ada/non' })).body.error, 'unknown-project');
  assert.equal(issues['ada/non'], undefined);
});

test('le créateur ajoute ou retire son projet avec son propre compte ; personne d’autre ne le peut', async () => {
  const { poste, ecrits, md } = setup([depot('ada/ancien'), depot('bob/autre', { permissions: { push: false } }), depot('ada/prive', { private: true })]);
  const ajoute = (projet, value = true) => poste({ projet, action: 'lister', value });
  assert.equal((await ajoute('https://github.com/ada/ancien')).body.projet.liste, true);
  assert.equal(ecrits[0].auth, 'Bearer visiteur');
  assert.equal(md['ada/ancien'], oui);
  assert.equal((await ajoute('ada/ancien', false)).body.projet.liste, false);
  assert.equal((await ajoute('bob/autre')).body.error, 'not-owner');
  assert.equal((await ajoute('ada/prive')).body.error, 'private-repository');
  assert.equal((await ajoute('ada/inconnu')).body.error, 'app-missing');
  assert.equal(ecrits.length, 2);
});

test('l’appli est traduite dans les six langues', () => {
  for (const [cle, valeurs] of Object.entries(textes)) assert.equal(valeurs.filter(Boolean).length, langues.length, cle);
});
