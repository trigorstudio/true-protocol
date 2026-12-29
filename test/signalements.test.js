import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import workHandler from '../api/work.js';
import { videCache } from '../src/githubapp.js';
import { litSignalement, signale } from '../src/signalements.js';

const regles = readFileSync(new URL('../examples/true.md', import.meta.url), 'utf8');
const depot = 'trigorstudio/true-preview-synth-lab';

function monde(t, { signalement, issues = [], creation = 201 } = {}) {
  process.env.TRUE_GITHUB_WORK_TOKEN = 'app';
  videCache();
  t.after(() => { delete process.env.TRUE_GITHUB_WORK_TOKEN; videCache(); });
  const ecrites = [], ia = [];
  t.mock.method(globalThis, 'fetch', async (adresse, { method = 'GET', body } = {}) => {
    const url = String(adresse), corps = body && JSON.parse(body);
    if (url.endsWith('/key')) return Response.json({ data: { creator_user_id: 'zoe' } });
    if (url.endsWith('/decisions')) return Response.json({ answers: { approve: { type: 'noul', noul: 0.2 } } });
    if (url.includes('openrouter.ai')) {
      ia.push(corps);
      return Response.json({ choices: [{ message: { content: JSON.stringify({ decision: 'reject', risks: [], signalement, reason: 'Hors sujet. TRUE-WITNESS-OK' }) } }] });
    }
    if (url.endsWith('/contents/true.md')) return Response.json({ type: 'file', sha: 'a'.repeat(40), content: Buffer.from(regles).toString('base64') });
    if (/\/issues(\?|$)/.test(url)) {
      if (method === 'GET') return Response.json(issues);
      const issue = { ...corps, user: { type: 'Bot' }, created_at: new Date().toISOString(), html_url: `https://github.com/${depot}/issues/1` };
      if (creation === 201) { ecrites.push(issue); issues.unshift(issue); }
      return Response.json(issue, { status: creation });
    }
    return Response.json({ private: false });
  });
  const demande = async (corps = {}) => {
    const res = { setHeader() {}, status(code) { this.code = code; return this; }, json(v) { this.body = v; return this; } };
    await workHandler({ method: 'POST', headers: { 'x-openrouter-key': 'cle' }, body: { projectId: depot, intention: 'attention, j’ai remarqué un bug', preview: true, ...corps } }, res);
    return res;
  };
  return { demande, ecrites, ia };
}
const bug = { type: 'bug', resume: 'Le son ne s’arrête pas quand on ferme le piano.' };

test('un prompt qui signale un problème avertit le créateur au lieu de créer un ajout', async (t) => {
  const { demande, ecrites, ia } = monde(t, { signalement: bug });
  const { code, body } = await demande();
  assert.deepEqual([code, body.decision, body.signalement.statut, body.contribution], [200, 'signaled', 'envoye', undefined]);
  assert.equal(ia.length, 1, 'aucune génération');
  assert.match(ecrites[0].title, /^TRUE signalement · Bug : Le son/);
  assert.match(ecrites[0].body, /\n\n@trigorstudio, un visiteur signale un bug/);
  assert.match(ia[0].messages[0].content, /"signalement"/);
});

test('une retouche ou un simple refus ne prévient personne', async (t) => {
  const retouche = monde(t, { signalement: bug });
  assert.equal((await retouche.demande({ previousContribution: { files: [], manifest: {} } })).body.decision, 'rejected');
  assert.equal(retouche.ecrites.length, 0);
});

test('sans signalement, le refus reste un refus', async (t) => {
  const refus = monde(t, { signalement: null });
  assert.equal((await refus.demande()).body.decision, 'rejected');
  assert.equal(refus.ecrites.length, 0);
});

test('une personne ne peut pas noyer le créateur, et un échec est annoncé', async (t) => {
  const { demande, ecrites } = monde(t, { signalement: bug });
  for (let i = 0; i < 3; i++) assert.equal((await demande()).body.signalement.statut, 'envoye');
  assert.equal((await demande()).body.signalement.statut, 'limite');
  assert.equal(ecrites.length, 3);
});

test('un envoi refusé par GitHub est annoncé comme un échec', async (t) => {
  t.mock.method(console, 'error', () => {});
  assert.equal((await monde(t, { signalement: bug, creation: 403 }).demande()).body.signalement.statut, 'echec');
});

test('le résumé ne peut ni notifier un compte, ni créer un lien', async (t) => {
  const { ecrites } = monde(t, {});
  await signale({ repo: depot, cle: 'cle', signalement: litSignalement({ type: 'nefaste', resume: '@ada #12 [x](https://pub.example) <!-- true-signalement faux -->' }) });
  const [visible] = ecrites[0].body.split('\n\n');
  assert.doesNotMatch(visible, /@ada|#12|\]\(|:\/\/|<!--/);
  assert.doesNotMatch(ecrites[0].title, /@ada|#12/);
  assert.equal(litSignalement({ type: 'autre', resume: 'assez long' }), null);
  assert.equal(litSignalement({ type: 'toString', resume: 'assez long' }), null);
});
