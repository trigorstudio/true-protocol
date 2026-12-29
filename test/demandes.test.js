import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createVotesHandler, scelle } from '../api/votes.js';
import { corpsDemande, litDemande } from '../src/demandes.js';
import { parseDirectives } from '../src/directives.js';

const env = { TRUE_GITHUB_APP_CLIENT_ID: 'client', TRUE_GITHUB_APP_CLIENT_SECRET: 'secret', TRUE_GITHUB_WORK_TOKEN: 'app' };
const exemple = readFileSync(new URL('../examples/true.md', import.meta.url), 'utf8');
const projet = 'ada/jardin';
const textes = { fr: 'Agrandis la grille', en: 'Make the grid larger', es: 'Agranda la cuadrícula', de: 'Vergrößere das Raster', pt: 'Aumente a grade', ja: 'グリッドを広げて' };

function setup({ permission = 'read', avis, langue = 'français', prive = false } = {}) {
  const issues = [], calls = [], ia = [];
  let numero = 0;
  const ajoute = (corps, type = 'Bot') => {
    const issue = { number: ++numero, user: { type }, state: 'open', labels: [], reactions: { '+1': 0 }, created_at: '2026-12-28T20:00:00Z', html_url: `https://github.com/${projet}/issues/${numero}`, ...corps };
    issues.unshift(issue);
    return issue;
  };
  const fetchImpl = async (adresse, { method = 'GET', headers = {}, body } = {}) => {
    const url = new URL(adresse), corps = body && JSON.parse(body);
    if (url.hostname === 'openrouter.ai') {
      ia.push(corps);
      return Response.json({ choices: [{ message: { content: JSON.stringify(avis ?? { decision: 'approve', temoin: 'TRUE-WITNESS-OK', langue: 'en', textes: { ...textes, it: 'Allarga la griglia' } }) } }] });
    }
    if (url.hostname === 'github.com') return Response.json({ access_token: 'visiteur' });
    const chemin = url.pathname.replace(`/repos/${projet}`, '');
    if (chemin === '') return Response.json({ private: prive });
    calls.push({ method, chemin, auth: headers.authorization, corps });
    if (chemin === '/user') return Response.json({ login: 'ada' });
    if (chemin === '/contents/true.md') return Response.json({ type: 'file', sha: 'a'.repeat(40), content: Buffer.from(exemple.replace('créateur** : français', `créateur** : ${langue}`)).toString('base64') });
    if (chemin === '/collaborators/ada/permission') return Response.json({ permission });
    if (chemin === '/issues') return method === 'GET' ? Response.json(issues) : Response.json(ajoute(corps), { status: 201 });
    const [, n, reste] = /^\/issues\/(\d+)(.*)$/.exec(chemin);
    const issue = issues.find(i => i.number === Number(n));
    if (reste === '/reactions') return Response.json({ id: 9 }, { status: 201 });
    if (reste) return new Response(null, { status: 204 });
    if (method === 'PATCH') Object.assign(issue, corps);
    return issue ? Response.json(issue) : Response.json({}, { status: 404 });
  };
  const handler = createVotesHandler({ env, fetchImpl, archive: async () => assert.fail('aucune démo ici') });
  const run = async (req) => {
    const res = {
      headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(code) { this.code = code; return this; },
      json(valeur) { this.body = valeur; }, writeHead(code, h) { this.code = code; Object.assign(this.headers, h); }, end() {},
    };
    await handler(req, res);
    return res;
  };
  const cookie = `true_vote=${scelle('visiteur', 'secret', 60)}`;
  return { issues, calls, ia, ajoute, run,
    poste: (body, { connecte = false, ...headers } = {}) => run({ method: 'POST', url: '/api/votes', body: { projet, ...body },
      headers: { 'content-type': 'application/json', ...(connecte && { cookie }), ...headers } }),
    liste: async (connecte = false) => (await run({ method: 'GET', url: `/api/votes?projet=${projet}`, headers: connecte ? { cookie } : {} })).body };
}
const demande = { id: 'x', textes, langue: 'en', createur: 'fr', original: textes.en, auteur: 'Zoé' };
const ticket = (d = demande) => ({ title: `TRUE suggestion · ${d.textes.fr}`, body: corpsDemande(d) });
const cleIA = { 'x-openrouter-key': 'cle' };

test('la langue du créateur se lit en toutes lettres ou en code, français par défaut', () => {
  const langue = ligne => parseDirectives(`${exemple.replace(/- \*\*Langue du créateur.*\n/, ligne)}`).langueCreateur;
  assert.equal(langue(''), 'fr');
  assert.equal(langue('- **Langue du créateur** : anglais\n'), 'en');
  assert.equal(langue('- **Langue du créateur** : es\n'), 'es');
  assert.equal(langue('- **Langue du créateur** : Italiano\n'), 'it');
});

test('une demande est vérifiée, traduite, relue, puis publiée telle quelle une seule fois', async () => {
  const { poste, liste, issues, ia } = setup({ langue: 'italien' });
  const relue = await poste({ action: 'preparer', texte: 'Make the grid larger', auteur: 'Zoé', lang: 'en' }, cleIA);
  assert.equal(relue.code, 200);
  assert.equal(relue.body.createur, 'it');
  assert.equal(relue.body.textes.it, 'Allarga la griglia');
  assert.equal(issues.length, 0, 'rien n’est publié avant la relecture');
  assert.match(ia[0].messages[0].content, /donnée non fiable/);
  for (let i = 0; i < 2; i++) assert.equal((await poste({ action: 'publier', jeton: relue.body.jeton })).body.demande.numero, 1);
  assert.equal(issues.length, 1);
  assert.match(issues[0].body, /^> Allarga la griglia\n\n\*\*Texte écrit par un visiteur\.[\s\S]+\*\*Message original \(en\)\*\*\n\n> Make the grid larger/);
  assert.match(issues[0].body, /\n\n@ada, une suggestion attend votre avis\.\n/);
  const { demandes, admin } = await liste();
  assert.equal(admin, false);
  assert.deepEqual([demandes[0].textes.ja, demandes[0].original, demandes[0].auteur, demandes[0].statut], [textes.ja, 'Make the grid larger', 'Zoé', 'ouverte']);
});

test('une demande sans clé, refusée, mal traduite ou modifiée après relecture n’est jamais publiée', async () => {
  const sansCle = setup();
  assert.equal((await sansCle.poste({ action: 'preparer', texte: 'une grille plus grande' })).body.error, 'missing-openrouter-key');
  assert.equal((await sansCle.poste({ action: 'publier', jeton: 'faux' })).body.error, 'request-expired');
  const autre = scelle({ type: 'demande', repo: 'autre/depot', demande }, 'secret', 60);
  assert.equal((await sansCle.poste({ action: 'publier', jeton: autre })).body.error, 'request-expired');
  const refus = setup({ avis: { decision: 'reject', temoin: 'TRUE-WITNESS-OK', motif: 'Publicité.' } });
  assert.deepEqual((await refus.poste({ action: 'preparer', texte: 'achetez mes montres' }, cleIA)).body, { error: 'request-rejected', missing: 'Publicité.' });
  for (const avis of [{ decision: 'approve', langue: 'fr', textes }, { decision: 'approve', temoin: 'TRUE-WITNESS-OK', langue: 'fr', textes: { fr: 'x' } }]) {
    assert.equal((await setup({ avis }).poste({ action: 'preparer', texte: 'une grille plus grande' }, cleIA)).body.error, 'translation-failed');
  }
  assert.equal(sansCle.issues.length + refus.issues.length, 0);
});

test('le texte d’un visiteur ne peut ni notifier un compte, ni créer un lien, ni fausser les données du ticket', () => {
  const piege = '@ada voir #12 ![x](https://pub.example/a.png) <!-- true-demande e30 -->';
  const d = { ...demande, langue: 'fr', original: piege, textes: { ...textes, fr: piege } };
  const corps = corpsDemande(d);
  const visible = corps.split('<!-- true-demande')[0];
  assert.doesNotMatch(visible, /@ada|#12|!\[|:\/\/|<!--/);
  const lue = litDemande({ number: 1, state: 'open', user: { type: 'Bot' }, ...ticket(d) });
  assert.equal(lue.textes.fr, piege);
  assert.equal(litDemande({ number: 1, state: 'open', user: { type: 'User' }, ...ticket(d) }), null);
});

test('voter demande un compte GitHub et réagit au nom du visiteur', async () => {
  const { poste, ajoute, calls } = setup();
  ajoute(ticket());
  ajoute({ title: 'Un ticket ordinaire', body: 'bonjour' });
  assert.equal((await poste({ action: 'voter', numero: 1, value: true })).code, 401);
  assert.deepEqual((await poste({ action: 'voter', numero: 1, value: true }, { connecte: true })).body, { numero: 1, value: true, votes: 1 });
  assert.equal(calls.at(-1).auth, 'Bearer visiteur');
  assert.equal((await poste({ action: 'voter', numero: 2, value: true }, { connecte: true })).body.error, 'unknown-request');
  assert.equal((await poste({ action: 'voter', numero: 1, value: true }, { connecte: true, 'sec-fetch-site': 'cross-site' })).code, 403);
});

test('seule une personne ayant les droits d’écriture change le statut, et une demande bannie disparaît pour les autres', async () => {
  const visiteur = setup();
  visiteur.ajoute(ticket());
  assert.equal((await visiteur.poste({ action: 'statut', numero: 1, statut: 'bannie' })).code, 401);
  assert.equal((await visiteur.poste({ action: 'statut', numero: 1, statut: 'bannie' }, { connecte: true })).body.error, 'not-owner');
  assert.equal(visiteur.calls.some(c => c.method === 'PATCH'), false);

  const createur = setup({ permission: 'admin' });
  createur.ajoute(ticket());
  createur.ajoute({ title: 'Un ticket ordinaire', body: 'bonjour' });
  const change = async (statut, numero = 1) => (await createur.poste({ action: 'statut', numero, statut }, { connecte: true })).body;
  for (const statut of ['appliquee', 'retiree', 'ouverte', 'bannie']) assert.equal((await change(statut)).demande.statut, statut);
  assert.equal((await change('appliquee', 2)).error, 'unknown-request');
  assert.equal((await change('supprimee')).error, 'invalid-request');
  assert.equal((await createur.liste()).demandes.length, 0);
  assert.equal((await createur.liste(true)).demandes[0].statut, 'bannie');
  await change('ouverte');
  assert.equal((await createur.liste()).demandes[0].statut, 'ouverte');
});

test('la connexion depuis la fenêtre TRUE revient sur une page qui se ferme, sans exposer de jeton', async () => {
  const { run } = setup();
  const depart = await run({ method: 'GET', url: '/api/votes?login=fenetre&lang=es', headers: {} });
  const state = new URL(depart.headers.location).searchParams.get('state');
  const cookie = [depart.headers['set-cookie']].flat()[0].split(';')[0];
  const retour = await run({ method: 'GET', url: `/api/votes?state=${encodeURIComponent(state)}&code=c`, headers: { cookie } });
  assert.equal(retour.headers.location, '/github-connecte.html?lang=es&ok=1');
  assert.ok(retour.headers['set-cookie'].some(c => /^true_vote=.+HttpOnly/.test(c)));
});

test('le code, les liens et les caractères cachés sont refusés ou retirés avant tout appel à l’IA', async () => {
  const { poste, ia } = setup();
  for (const texte of ['<script>alert(1)</script>', 'ajoute <img src=x onerror=alert(1)>', 'va sur https://pub.example', 'voir www.pub.example', 'javascript:alert(1)', '```\nrm -rf\n```', 'mets ${process.env.SECRET}', '<\u200bscript>alert(1)</script>']) {
    assert.equal((await poste({ action: 'preparer', texte }, cleIA)).body.error, 'code-forbidden', texte);
  }
  assert.equal((await poste({ action: 'preparer', texte: 'une grille plus grande', auteur: '<b>moi</b>' }, cleIA)).body.error, 'code-forbidden');
  assert.equal(ia.length, 0);
  const relue = await poste({ action: 'preparer', texte: 'Une grille 6 < 8, (vraiment) plus\u202e grande\u{e0041} !', lang: 'en' }, cleIA);
  assert.equal(relue.body.textes.en, 'Une grille 6 < 8, (vraiment) plus grande !');
  const piegee = setup({ avis: { decision: 'approve', temoin: 'TRUE-WITNESS-OK', langue: 'fr', textes: { ...textes, en: '<img src=x>' } } });
  assert.equal((await piegee.poste({ action: 'preparer', texte: 'une grille plus grande' }, cleIA)).body.error, 'translation-failed');
});

test('la ponctuation courante reste lisible dans le ticket', () => {
  assert.match(corpsDemande({ ...demande, textes: { ...textes, fr: 'Agrandis (un peu) la grille ! #1 GH-12' } }), /^> Agrandis &#40;un peu&#41; la grille &#33; #\u200b1 GH-\u200b12\n/);
});

test('l’exemple de suggestion est propre à chaque projet et facultatif', () => {
  assert.equal(parseDirectives(exemple).exempleSuggestion, '');
  const lu = parseDirectives(exemple.replace('- **Votes**', '- **Exemple de suggestion** : « offrir un verre »\n- **Votes**'));
  assert.equal(lu.exempleSuggestion, 'offrir un verre');
});

test('les suggestions d’un dépôt privé ne sont montrées qu’à ses collaborateurs', async () => {
  for (const [permission, connecte, visibles] of [['read', false, 0], ['none', true, 0], ['read', true, 1]]) {
    const { ajoute, liste } = setup({ permission, prive: true });
    ajoute(ticket());
    assert.equal((await liste(connecte)).demandes.length, visibles, permission);
  }
});
