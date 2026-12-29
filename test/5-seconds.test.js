import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import workHandler from '../api/work.js';
import { avance, hasard, instantane, litJeu, nouvellePartie, valideJeu } from '../public/demos/5-seconds/jeu.js';
import { verifieJeu } from '../public/demos/5-seconds/robot.js';
import { parseDirectives } from '../src/directives.js';
import { decrisJeu, genereJeu } from '../src/minijeux.js';

const regles = readFileSync(new URL('../examples/true.md', import.meta.url), 'utf8').replace('- **Votes** : oui', '- **Votes** : oui\n- **Contributions** : mini-jeux');
const { jeux } = JSON.parse(readFileSync(new URL('../public/demos/5-seconds/data.json', import.meta.url)));
const chat = valideJeu({
  nom: 'Attrape le chat', consigne: { fr: 'Attrape le chat !', en: 'Catch the cat!', es: '¡Atrapa al gato!', de: 'Fang die Katze!', pt: 'Pegue o gato!', ja: '猫をつかまえろ！' },
  regle: 'toucher', cible: '🐱', fond: 'rose', nombre: 1, vitesse: 2, mouvement: 'saute',
});
const impossible = { ...chat, regle: 'attraper', heros: '🧺', piege: '💣', nombre: 5, vitesse: 3 };

test('un mini-jeu est borné et ne garde que ses réglages connus', () => {
  const extreme = valideJeu({ ...chat, nom: ' <b>Chat\u200b ', nombre: 900, vitesse: -4, fond: 'constructor', mouvement: 'x', code: 'alert(1)' });
  assert.deepEqual([extreme.nombre, extreme.vitesse, extreme.fond, extreme.mouvement, extreme.code], [6, 1, 'bleu', 'fixe', undefined]);
  assert.doesNotMatch(extreme.nom, /[<>]/);
  for (const faux of [{ regle: 'pirater' }, { cible: 'chat' }, { cible: '🐱🐱' }, { consigne: { fr: 'Vas-y' } }, { regle: 'trouver', piege: '🐱' }, { regle: 'eviter' }]) assert.equal(litJeu({ ...chat, ...faux }), null, JSON.stringify(faux));
  for (const cible of ['🅿️', '⏰', '👨‍👩‍👧', '👍🏽', '🇫🇷']) assert.ok(litJeu({ ...chat, cible }), cible);
  assert.equal(litJeu(undefined), null);
});

test('le robot gagne chaque mini-jeu de départ et refuse ceux qui sont injouables', () => {
  for (const jeu of jeux) { assert.ok(litJeu(jeu), jeu.id); assert.deepEqual(verifieJeu(litJeu(jeu)).ok, true, jeu.id); }
  assert.match(verifieJeu(valideJeu(impossible)).motif, /trop difficile/);
});

test('ne rien faire fait perdre au bout de 5 secondes, toucher un piège aussi', () => {
  const partie = nouvellePartie(chat, hasard(1));
  for (let i = 0; i < 320; i++) avance(partie, 1 / 60);
  assert.equal(partie.issue, 'perdu');
  const piege = nouvellePartie(valideJeu({ ...chat, piege: '💣', mouvement: 'fixe' }), hasard(1));
  const { x, y } = piege.objets.find(o => o.type === 'piege');
  assert.equal(avance(piege, 1 / 60, { x, y, appui: true }).issue, 'perdu');
});

const reponse = contenu => Response.json({ choices: [{ message: { content: JSON.stringify(contenu) } }] });
test('un mini-jeu injouable est renvoyé à l’IA avec le motif du robot', async () => {
  const demandes = [];
  const { jeu, remplace } = await genereJeu({ intention: 'attrape le chat', cle: 'k', directives: parseDirectives(regles), fetchImpl: async (_, { body }) => {
    demandes.push(JSON.parse(body).messages[1].content);
    return reponse(demandes.length === 1 ? impossible : chat);
  } });
  assert.deepEqual([jeu, remplace], [chat, []]);
  assert.match(demandes[1], /refusé par le robot, trop difficile/);
});

test('« attrape le chat » donne un mini-jeu jouable, et un mini-jeu truqué n’est pas envoyé', async (t) => {
  assert.equal(parseDirectives(regles).minijeux, true);
  const audits = [];
  t.mock.method(globalThis, 'fetch', async (url, { body } = {}) => {
    if (String(url).includes('api.github.com')) return Response.json({ type: 'file', sha: 'a'.repeat(40), content: Buffer.from(regles).toString('base64') }, { status: String(url).includes('true.md') ? 200 : 404 });
    const { state, messages } = JSON.parse(body);
    if (String(url).endsWith('/decisions')) { audits.push(state); return Response.json({ answers: { approve: { type: 'noul', noul: 0.93 } } }); }
    return reponse(messages[0].content.startsWith('Tu crées un mini-jeu') ? chat : { decision: 'approve', risks: [], remarks: [], reason: 'TRUE-WITNESS-OK' });
  });
  const envoie = async (body) => {
    const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(v) { this.body = v; return this; }, end() {} };
    await workHandler({ method: 'POST', headers: { 'x-openrouter-key': 'sk-or-test' }, body: { projectId: 'publictest_true', intention: 'attrape le chat', ...body } }, res);
    return res.body;
  };
  const apercu = await envoie({ preview: true });
  assert.equal(apercu.decision, 'approved', JSON.stringify(apercu).slice(0, 400));
  const { files } = apercu.contribution;
  assert.deepEqual(files.map(f => f.path.split('.').at(-1)), ['html', 'css', 'json']);
  assert.deepEqual(JSON.parse(files.at(-1).content).jeu, chat);
  assert.ok(JSON.stringify(audits.at(-1)).includes(decrisJeu(chat)));
  process.env.TRUE_GITHUB_WORK_TOKEN = 'app';
  t.after(() => { delete process.env.TRUE_GITHUB_WORK_TOKEN; });
  files.at(-1).content = JSON.stringify({ ...JSON.parse(files.at(-1).content), jeu: impossible });
  assert.match(JSON.stringify(await envoie({ contribution: apercu.contribution })), /refusé par le robot/);
});

test('l’image d’un mini-jeu le montre en cours, avec ses emojis, et reste la même', () => {
  for (const jeu of jeux) {
    const p = instantane(jeu), vus = p.objets.filter(o => o.vivant && o.y > 0 && o.y < 100).map(o => o.emoji);
    assert.equal(p.issue, null, jeu.id);
    assert.ok(vus.includes(jeu.regle === 'eviter' || jeu.regle === 'reagir' ? jeu.piege : jeu.cible), jeu.id);
    assert.deepEqual(instantane(jeu).objets, p.objets);
  }
});

const saut = valideJeu({ ...chat, nom: 'Panda planeur', regle: 'sauter', heros: '🐼', cible: '🪙', piege: '💣', nombre: 5, vitesse: 3 });

test('« sauter » : un seul saut suit la souris et doit prendre toutes les cibles', () => {
  assert.equal(litJeu({ ...saut, heros: 'panda' }), null);
  for (const nombre of [1, 3, 5]) for (const vitesse of [1, 2, 3]) assert.ok(verifieJeu({ ...saut, nombre, vitesse }).ok);
  for (let graine = 1; graine < 30; graine++) {
    const p = nouvellePartie(saut, hasard(graine)), depart = p.objets.map(o => [o.x, o.y]);
    for (let i = 0; i < 30; i++) avance(p, 1 / 60, { x: 90, y: 50 });
    assert.deepEqual(p.objets.map(o => [o.x, o.y]), depart, 'rien ne bouge avant le clic');
    avance(p, 1 / 60, { x: 50, y: 50, appui: true });
    while (!p.issue) avance(p, 1 / 60, { x: 50, y: 50, appui: true });
    assert.equal(p.issue, 'perdu', 'sauter sans viser ne suffit pas');
  }
});

test('retoucher un mini-jeu remplace le sien et ses doublons, jamais celui d’un autre', async () => {
  const siens = [{ slug: 'panda-b', jeu: chat }, { slug: 'panda-a', jeu: chat }, { slug: 'autre', jeu: saut }];
  const genere = (retour, plus = {}) => genereJeu({ intention: 'refais-le', cle: 'k', directives: parseDirectives(regles), siens, autres: ['Le réveil'], fetchImpl: async () => reponse({ ...saut, ...retour }), ...plus });
  assert.deepEqual((await genere({ modifie: 'panda-a' })).remplace, ['panda-b', 'panda-a']);
  assert.deepEqual((await genere({ modifie: 'inconnu' })).remplace, []);
  assert.deepEqual((await genere({})).remplace, []);
  await assert.rejects(genere({ protege: 'Le réveil' }), /seul son créateur/);
});

test('la publication refuse de remplacer le mini-jeu d’une autre personne', async (t) => {
  const { createHash } = await import('node:crypto');
  const { gzipSync } = await import('node:zlib');
  const numero = id => (createHash('sha256').update(`true-protocol:openrouter-user:v1:${id}`).digest().readBigUInt64BE() % 1000000000000n).toString().padStart(12, '0');
  const fichier = (nom, contenu) => {
    const corps = Buffer.from(contenu), tete = Buffer.alloc(512);
    tete.write(`depot-main/${nom}`); tete.write('0000644\0', 100); tete.write(corps.length.toString(8).padStart(11, '0') + '\0', 124);
    tete.write('        ', 148); tete.write('0', 156); tete.write('ustar\0' + '00', 257);
    tete.write(tete.reduce((a, b) => a + b, 0).toString(8).padStart(6, '0') + '\0 ', 148);
    return Buffer.concat([tete, corps, Buffer.alloc((512 - corps.length % 512) % 512)]);
  };
  const publie = { name: chat.nom, createdAt: '2026-12-29T20:00:00.000Z', author: `Ada#${numero('ada')}`, jeu: chat, supersedes: [] };
  const archive = gzipSync(Buffer.concat([
    fichier('true.md', regles), fichier('data.json', JSON.stringify({ jeux })), fichier('contributions/chat-1.html', '<p>x</p>'),
    fichier('contributions/chat-1.css', 'p{margin:0}'), fichier('contributions/chat-1.json', JSON.stringify(publie)), Buffer.alloc(1024),
  ]));
  let qui = 'ada', demande = '';
  process.env.TRUE_GITHUB_WORK_TOKEN = 'app';
  t.after(() => { delete process.env.TRUE_GITHUB_WORK_TOKEN; });
  t.mock.method(globalThis, 'fetch', async (url, { body } = {}) => {
    url = String(url);
    if (url.includes('codeload')) return new Response(archive);
    if (url.endsWith('/api/v1/key')) return Response.json({ data: { creator_user_id: qui } });
    if (url.includes('/pulls?')) return Response.json([]);
    if (url.endsWith('contributions/chat-1.json')) return Response.json({ content: Buffer.from(JSON.stringify(publie)).toString('base64') });
    if (url.includes('api.github.com')) return Response.json({ type: 'file', sha: 'a'.repeat(40), content: Buffer.from(regles).toString('base64') }, { status: url.includes('true.md') ? 200 : 404 });
    if (url.endsWith('/decisions')) return Response.json({ answers: { approve: { type: 'noul', noul: 0.93 } } });
    const { messages } = JSON.parse(body);
    if (!messages[0].content.startsWith('Tu crées un mini-jeu')) return reponse({ decision: 'approve', risks: [], remarks: [], reason: 'TRUE-WITNESS-OK' });
    demande = messages[0].content;
    return reponse({ ...saut, modifie: 'chat-1' });
  });
  const envoie = async (body) => {
    const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(v) { this.body = v; return this; }, end() {} };
    await workHandler({ method: 'POST', headers: { 'x-openrouter-key': 'sk-or-test' }, body: { projectId: 'trigorstudio/true-preview-5-seconds', intention: 'le chat doit sauter', ...body } }, res);
    return res.body;
  };
  const apercu = await envoie({ preview: true });
  assert.equal(apercu.decision, 'approved', JSON.stringify(apercu).slice(0, 400));
  assert.deepEqual(apercu.contribution.manifest.supersedes, ['chat-1']);
  assert.match(demande, /"slug":"chat-1"/);
  qui = 'bob';
  assert.match(JSON.stringify(await envoie({ contribution: apercu.contribution })), /Seul le créateur/);
  const autre = await envoie({ preview: true });
  assert.deepEqual(autre.contribution.manifest.supersedes, []);
  assert.doesNotMatch(demande, /"slug":"chat-1"/);
  qui = 'ada';
  assert.doesNotMatch(JSON.stringify(await envoie({ contribution: apercu.contribution })), /Seul le créateur/);
});
