import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import { createVotesHandler, scelle } from '../api/votes.js';
import { avance, compte, nouvellePartie, repond, valideSalle } from '../public/demos/donjon/salle.js';
import { parseDirectives } from '../src/directives.js';
import { genereSalle, joueSalle } from '../src/verificateur.js';

const data = JSON.parse(readFileSync(new URL('../public/demos/donjon/data.json', import.meta.url)));
const regles = readFileSync(new URL('../examples/true.md', import.meta.url), 'utf8');
const salle = data.salles[0];

test('donjon : les salles de départ sont jouables et une salle bancale est refusée', () => {
  for (const s of data.salles) assert.equal(valideSalle(s).bonne, s.bonne);
  assert.deepEqual(valideSalle({ ...salle, bulles: ['Il fait noir. Tu avances ! Une porte grince.'] }).bulles, ['Il fait noir.', 'Tu avances !', 'Une porte grince.']);
  assert.throws(() => valideSalle({ ...salle, bulles: ['Seule.'] }), /3 à 8/);
  assert.throws(() => valideSalle({ ...salle, choix: salle.choix.slice(0, 1) }), /2 ou 3/);
  assert.throws(() => valideSalle({ ...salle, choix: [salle.choix[0], salle.choix[0]], bonne: 0 }), /différents/);
  for (const bonne of [3, -1, '1', undefined]) assert.throws(() => valideSalle({ ...salle, bonne }), /bonne réponse/);
});

test('donjon : la première erreur est mortelle', () => {
  let partie = avance(repond(nouvellePartie(['a', 'b']), 1, true));
  assert.deepEqual([partie.phase, partie.i, partie.franchies], ['enigme', 1, 1]);
  assert.equal(repond(partie, 0, false).phase, 'mort');
  assert.equal(avance(repond(partie, 0, true)).phase, 'sortie');
  assert.equal(compte(['a', 'b', 'c'], [1, 0, 2], new Map([['a', 1], ['b', 2], ['c', 2]])), 1);
});

const joueur = reponse => async (url, { body }) => {
  const { messages, model } = JSON.parse(body);
  const contenu = reponse({ model, messages, partie: (() => { try { return JSON.parse(messages.at(-1).content); } catch { return null; } })() });
  return Response.json({ choices: [{ message: { content: JSON.stringify(contenu) } }] });
};
const trouve = (partie, deductible = true) => ({ choix: partie.choix.find(c => c.action === salle.choix[salle.bonne].texte).numero, deductible, raison: 'Ni sang ni herbe.' });

test('vérificateur : une autre IA joue deux fois dans deux ordres, sans voir la réponse', async () => {
  const vues = [];
  const bien = await joueSalle({ salle, cle: 'k', fetchImpl: joueur(({ partie }) => { vues.push(partie); return trouve(partie); }) });
  assert.equal(bien.ok, true);
  assert.equal(vues.length, 2);
  assert.notDeepEqual(vues[0].choix, vues[1].choix);
  assert.doesNotMatch(JSON.stringify(vues), /bonne|suite|innocent/);
  assert.equal((await joueSalle({ salle, cle: 'k', fetchImpl: joueur(() => ({ choix: 1, deductible: true })) })).ok, false);
  assert.match((await joueSalle({ salle, cle: 'k', fetchImpl: joueur(({ partie }) => trouve(partie, false)) })).motif, /ne suffisent pas/);
  await assert.rejects(joueSalle({ salle, cle: 'k', fetchImpl: joueur(() => ({})) }), /exploitable/);
});

test('vérificateur : une salle refusée est réécrite, puis abandonnée après trois essais', async () => {
  const directives = parseDirectives(regles);
  let ecrites = 0;
  const auteur = accepte => joueur(({ partie, messages }) => {
    if (partie?.bulles) return ecrites >= accepte ? trouve(partie) : { choix: 9, deductible: false, raison: 'Indices contradictoires.' };
    ecrites += 1;
    if (ecrites > 1) assert.match(messages.at(-1).content, /Indices contradictoires/);
    return { ...salle, decor: 'une crypte' };
  });
  assert.equal((await genereSalle({ intention: 'une bombe', cle: 'k', directives, fetchImpl: auteur(2) })).nom, salle.nom);
  assert.equal(ecrites, 2);
  ecrites = 0;
  await assert.rejects(genereSalle({ intention: 'une bombe', cle: 'k', directives, fetchImpl: auteur(99) }), /refusée par le vérificateur.*contradictoires/);
  assert.equal(ecrites, 3);
});

test('true.md : le vérificateur est reconnu, et une valeur inconnue bloque', () => {
  const avec = valeur => parseDirectives(regles.replace(/(- \*\*Votes\*\*)/, `- **Vérificateur** : ${valeur}\n$1`));
  assert.equal(avec('salle à énigme').verificateur, 'salle');
  assert.equal(avec('non').verificateur, null);
  assert.equal(parseDirectives(regles).verificateur, null);
  assert.throws(() => avec('recette de cuisine'), error => error.code === 'invalid-true-md');
});

function archive(fichiers) {
  const blocs = Object.entries(fichiers).flatMap(([nom, contenu]) => {
    const corps = Buffer.from(contenu), entete = Buffer.alloc(512);
    entete.write(`depot/${nom}`); entete.write(corps.length.toString(8).padStart(11, '0'), 124); entete.write('0', 156);
    return [entete, corps, Buffer.alloc((512 - corps.length % 512) % 512)];
  });
  return gzipSync(Buffer.concat([...blocs, Buffer.alloc(1024)]));
}

test('classement : le serveur recompte les réponses et garde le meilleur score du joueur', async () => {
  const issues = [{ number: 1, title: 'TRUE · Meilleurs joueurs', user: { type: 'User' } }], commentaires = [];
  const fetchImpl = async (url, { method, headers, body }) => {
    const { pathname } = new URL(url), corps = body && JSON.parse(body);
    if (pathname === '/user') { assert.equal(headers.authorization, 'Bearer visiteur'); return Response.json({ login: 'trigor' }); }
    assert.equal(headers.authorization, 'Bearer app');
    if (method === 'PATCH') { Object.assign(commentaires.find(c => pathname.endsWith(`/${c.id}`)), corps); return Response.json({}); }
    if (method === 'POST' && pathname.endsWith('/comments')) { commentaires.push({ id: commentaires.length + 10, user: { type: 'Bot' }, ...corps }); return Response.json({}); }
    if (method === 'POST') { issues.push({ number: 2, user: { type: 'Bot' }, ...corps }); return Response.json({ number: 2 }); }
    return Response.json(pathname.endsWith('/comments') ? commentaires : issues);
  };
  const env = { TRUE_GITHUB_APP_CLIENT_ID: 'client', TRUE_GITHUB_APP_CLIENT_SECRET: 'secret', TRUE_GITHUB_WORK_TOKEN: 'app' };
  const handler = createVotesHandler({ env, fetchImpl, archive: async () => archive({ 'data.json': JSON.stringify(data), 'true.md': regles }) });
  const run = async (req) => {
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; }, writeHead(c, h) { this.code = c; Object.assign(this.headers, h); }, end() {} };
    await handler({ headers: {}, ...req }, res);
    return res;
  };
  const poste = (body, cookie = '') => run({ method: 'POST', url: '/api/votes', headers: { 'content-type': 'application/json', cookie }, body: { demo: 'donjon', ...body } });
  const session = `true_vote=${scelle('visiteur', 'secret', 60)}`;
  const joue = async (justes) => {
    const { ordre, partie } = (await run({ method: 'GET', url: '/api/votes?partie=donjon' })).body;
    const bonne = id => data.salles.find(s => `depart/${s.id}` === id).bonne;
    return (await poste({ partie, reponses: ordre.map((id, i) => (i < justes ? bonne(id) : (bonne(id) + 1) % 3)) })).body;
  };
  const deux = await joue(2);
  assert.equal(deux.score, 2);
  assert.equal((await poste({ resultat: deux.resultat })).body.error, 'login-required');
  assert.equal((await poste({ resultat: deux.resultat }, session)).body.scores[0].score, 2);
  assert.equal((await poste({ resultat: (await joue(1)).resultat }, session)).body.scores[0].score, 2);
  const trois = (await poste({ resultat: (await joue(3)).resultat }, session)).body;
  assert.equal(trois.joueur, 'trigor');
  assert.deepEqual(trois.scores.map(s => s.score), [3]);
  assert.equal(commentaires.length, 1);
  assert.equal((await poste({ resultat: (await joue(0)).resultat }, session)).code, 400);
  assert.equal((await poste({ resultat: scelle('visiteur', 'secret', 60) }, session)).code, 400);
  assert.equal((await poste({ partie: 'faux', reponses: [1] })).code, 400);
  commentaires.push({ id: 99, user: { type: 'User' }, body: 'TRUE score · tricheur · 999 · 1' });
  assert.deepEqual((await run({ method: 'GET', url: '/api/votes?scores=donjon' })).body.scores.map(s => s.joueur), ['trigor']);
  const depart = await run({ method: 'GET', url: '/api/votes?login=donjon&item=score&lang=fr' });
  assert.match(depart.headers.location, /^https:\/\/github\.com\/login/);
  assert.equal((await run({ method: 'GET', url: '/api/votes?login=synth-lab&item=score&lang=fr' })).code, 400);
});

test('api/work : la salle passe le vérificateur à l’aperçu, et une salle modifiée ensuite le repasse', async (t) => {
  const { default: work } = await import('../api/work.js');
  const image = readFileSync(new URL('../public/demos/donjon/assets/bombe.webp', import.meta.url)).toString('base64');
  const directives = regles.replace(/(- \*\*Votes\*\*)/, '- **Vérificateur** : salle à énigme\n$1');
  const ancien = [globalThis.fetch, process.env.TRUE_GITHUB_WORK_TOKEN];
  process.env.TRUE_GITHUB_WORK_TOKEN = 'jeton-test';
  t.after(() => {
    globalThis.fetch = ancien[0];
    if (ancien[1] === undefined) delete process.env.TRUE_GITHUB_WORK_TOKEN; else process.env.TRUE_GITHUB_WORK_TOKEN = ancien[1];
  });
  let parties = 0, images = 0, seTrompe = false, ecritures = 0;
  const chat = contenu => Response.json({ choices: [{ message: { content: JSON.stringify(contenu) } }] });
  globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
    const adresse = String(url);
    if (adresse.includes('/contents/true.md')) return Response.json({ type: 'file', content: Buffer.from(directives).toString('base64') });
    if (adresse.includes('api.github.com')) { if (method !== 'GET') ecritures += 1; return Response.json({}, { status: 404 }); }
    if (adresse.endsWith('/images')) { images += 1; return Response.json({ data: [{ b64_json: image }] }); }
    if (adresse.endsWith('/decisions')) return Response.json({ answers: { approve: { type: 'noul', noul: 0.99 } } });
    if (adresse.endsWith('/key')) return Response.json({ data: {} });
    const { messages } = JSON.parse(body), systeme = messages[0].content;
    if (systeme.startsWith('Tu écris une salle')) return chat({ ...salle, decor: 'une crypte' });
    if (systeme.startsWith('Tu joues une salle')) {
      parties += 1;
      const partie = JSON.parse(messages.at(-1).content);
      return chat(seTrompe ? { choix: 9, deductible: true, raison: 'Aucun indice.' } : trouve(partie));
    }
    return chat({ decision: 'approve', risks: [], reason: 'Conforme. TRUE-WITNESS-OK', name: 'x' });
  };
  const envoie = async (corps) => {
    const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(v) { this.value = v; return this; } };
    await work({ method: 'POST', headers: { 'x-openrouter-key': 'k' }, body: { projectId: 'trigorstudio/true-preview-donjon', ...corps } }, res);
    return res.value;
  };
  const apercu = await envoie({ intention: 'Une salle avec une bombe naine', preview: true });
  assert.equal(apercu.preview, true, apercu.message);
  const { contribution } = apercu;
  const fiche = contribution.files.find(f => f.path.endsWith('.json'));
  assert.equal(JSON.parse(fiche.content).salle.bonne, salle.bonne);
  assert.ok(contribution.files.some(f => f.path.endsWith('.webp') && f.signature));
  assert.ok(contribution.manifest.texts.includes(salle.choix[0].suite));
  assert.equal(parties, 2);

  await envoie({ intention: 'Un nom plus court', preview: true, previousContribution: contribution });
  assert.equal(images, 1, 'le décor inchangé est gardé');

  parties = 0;
  const publication = await envoie({ contribution });
  assert.equal(parties, 0, 'la salle signée ne repasse pas le vérificateur');
  assert.match(publication.message, /GitHub/, 'elle arrive jusqu’à l’écriture');
  seTrompe = true;
  const modifiee = { ...contribution, files: contribution.files.map(f => (f === fiche ? { ...f, content: f.content.replace('"bonne": 1', '"bonne": 0') } : f)) };
  assert.match((await envoie({ contribution: modifiee })).message, /refusée par le vérificateur/);
  const sansSalle = { ...contribution, files: contribution.files.map(f => (f === fiche ? { ...f, content: '{}' } : f)) };
  assert.match((await envoie({ contribution: sansSalle })).message, /pas une salle jouable/);
  assert.equal(ecritures, 0);
});
