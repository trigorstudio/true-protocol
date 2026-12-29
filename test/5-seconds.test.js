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
  const jeu = await genereJeu({ intention: 'attrape le chat', cle: 'k', directives: parseDirectives(regles), fetchImpl: async (_, { body }) => {
    demandes.push(JSON.parse(body).messages[1].content);
    return reponse(demandes.length === 1 ? impossible : chat);
  } });
  assert.deepEqual(jeu, chat);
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
