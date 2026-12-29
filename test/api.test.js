import test from 'node:test';
import assert from 'node:assert/strict';
import workHandler from '../api/work.js';
import directivesHandler, { resumeUneLigne } from '../api/directives.js';
import openRouterAuthHandler from '../api/openrouter-auth.js';
import sharp from 'sharp';
import { publishedFragments } from '../api/demo-content.js';
import { projetPour, normaliseRepoGithub } from '../src/projects.js';

function mockResponse() {
  return {
    headers: {},
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(value) {
      this.value = value;
      return this;
    },
    writeHead(code) {
      this.statusCode = code;
      return this;
    },
    end(value) {
      this.body = value;
      return this;
    }
  };
}

test('api/work exige la clé OpenRouter du contributeur', async () => {
  const res = mockResponse();
  await workHandler({ method: 'POST', headers: {}, body: { repo: 'a/b', prompt: 'ajoute x' } }, res);
  assert.equal(res.statusCode, 401);
  assert.equal(res.value.error, 'missing-openrouter-key');
});

test('api/work sans jeton GitHub ne touche à rien et explique ce qui manque', async () => {
  const sauveJeton = process.env.TRUE_GITHUB_WORK_TOKEN;
  const sauveApp = process.env.TRUE_GITHUB_APP_ID;
  const sauveCle = process.env.TRUE_GITHUB_APP_PRIVATE_KEY;
  delete process.env.TRUE_GITHUB_WORK_TOKEN;
  delete process.env.TRUE_GITHUB_APP_ID;
  delete process.env.TRUE_GITHUB_APP_PRIVATE_KEY;
  const res = mockResponse();
  await workHandler({
    method: 'POST',
    headers: { 'x-openrouter-key': 'test' },
    body: { projectId: 'publictest_true', contribution: { cell: { x: 1, y: 2 }, type: 'ile' } },
  }, res);
  if (sauveJeton !== undefined) process.env.TRUE_GITHUB_WORK_TOKEN = sauveJeton;
  if (sauveApp !== undefined) process.env.TRUE_GITHUB_APP_ID = sauveApp;
  if (sauveCle !== undefined) process.env.TRUE_GITHUB_APP_PRIVATE_KEY = sauveCle;
  assert.equal(res.statusCode, 501);
  assert.equal(res.value.error, 'github-token-missing');
  assert.deepEqual(res.value.requis.recommande.variables, ['TRUE_GITHUB_APP_ID', 'TRUE_GITHUB_APP_PRIVATE_KEY']);
  assert.deepEqual(res.value.requis.repli.droits, ['contents: write', 'pull_requests: write']);
});

test('api/work exige une contribution structurée plutôt qu’un prompt libre', async () => {
  const sauve = process.env.TRUE_GITHUB_WORK_TOKEN;
  process.env.TRUE_GITHUB_WORK_TOKEN = 'jeton-de-test';
  const res = mockResponse();
  await workHandler({
    method: 'POST',
    headers: { 'x-openrouter-key': 'test' },
    body: { projectId: 'publictest_true', prompt: 'ajoute une île' },
  }, res);
  if (sauve === undefined) delete process.env.TRUE_GITHUB_WORK_TOKEN;
  else process.env.TRUE_GITHUB_WORK_TOKEN = sauve;
  assert.equal(res.statusCode, 400);
  assert.equal(res.value.error, 'contribution-manquante');
});

test('api/work répond au préflight CORS', async () => {
  const res = mockResponse();
  await workHandler({ method: 'OPTIONS', headers: {} }, res);
  assert.equal(res.statusCode, 204);
  assert.equal(res.headers['access-control-allow-origin'], '*');
});

test('api/work refuse un identifiant absent ou inconnu sans appeler GitHub', async (t) => {
  const fetcher = t.mock.method(globalThis, 'fetch', async () => assert.fail('appel réseau inattendu'));
  for (const projectId of [undefined, 'toString', 'inconnu']) {
    const res = mockResponse();
    await workHandler({
      method: 'POST',
      headers: { 'x-openrouter-key': 'test' },
      body: { projectId, repo: 'trigorstudio/publictest_true' },
    }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.value.error, 'unknown-project');
  }
  assert.equal(fetcher.mock.callCount(), 0);
});

function configureJeton(t, fusion = 'oui') {
  const valeurs = {
    TRUE_GITHUB_WORK_TOKEN: 'jeton-de-test',
    TRUE_GITHUB_APP_ID: '',
    TRUE_GITHUB_APP_PRIVATE_KEY: '',
    TRUE_AUTO_MERGE: fusion,
  };
  const precedent = Object.fromEntries(Object.keys(valeurs).map((cle) => [cle, process.env[cle]]));
  Object.assign(process.env, valeurs);
  t.after(() => {
    for (const [cle, valeur] of Object.entries(precedent)) {
      if (valeur === undefined) delete process.env[cle];
      else process.env[cle] = valeur;
    }
  });
}

test('api/work refuse les chemins hors registre avant audit ou écriture', async (t) => {
  configureJeton(t);
  const fetcher = t.mock.method(globalThis, 'fetch', async () => assert.fail('appel réseau inattendu'));
  for (const path of [null, 'README.md', 'contributions/../README.md', 'contributions/index.json',
    'contributions/masquees.json', 'contributions/style.ts', 'contributions/image.svg', 'contributions/fragment.json\n']) {
    const res = mockResponse();
    await workHandler({
      method: 'POST',
      headers: { 'x-openrouter-key': 'test' },
      body: {
        projectId: 'publictest_true',
        contribution: {
          cell: { x: 1, y: 2 },
          files: path === null ? [] : [{ path: 'contributions/fragment.json', content: '{}' }, { path, content: '{}' }],
        },
      },
    }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.value.error, 'invalid-path', path);
  }
  assert.equal(fetcher.mock.callCount(), 0);
});

const TRUE_MD_TEST = Buffer.from([
  '# Page noire',
  '',
  '## Nature du projet',
  'Une toile collaborative HTML et CSS.',
  '',
  '## Public et modération',
  '- PEGI : 7',
  '- Grossièretés : non',
  '- Violence : non',
  '- Peur / horreur : non',
  '- Sexualisation : non',
  '- Pornographie : non',
  '- Drogues / alcool : non',
  '- Jeux d\'argent : non',
  '- Discrimination / haine : non',
  '',
  '## Priorités primordiales',
  '- On ajoute, on ne supprime pas.',
  '',
  '## Priorités secondaires',
  '- Privilégier des créations légères et lisibles.',
  '',
  '## Interdictions',
  '- Aucun lien vers l\'extérieur.',
  '- Rien de payant.',
].join('\n'), 'utf8').toString('base64');

for (const fusion of ['oui', 'non']) {
  test(`publictest_true publie avec ses règles serveur (fusion globale : ${fusion})`, async (t) => {
    configureJeton(t, fusion);
    const shaBase = 'a'.repeat(40);
    let shaTete = shaBase;
    const fichiers = [];
    const decisions = [];
    const instructionsDecision = [];
    const depot = 'https://api.github.com/repos/trigorstudio/publictest_true';
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      const corps = options.body ? JSON.parse(options.body) : {};
      if (url.startsWith('https://openrouter.ai/')) {
        if (url.endsWith('/decisions')) {
          decisions.push(corps.model);
          instructionsDecision.push(corps.questions?.approve?.instructions || '');
          return { ok: true, json: async () => ({ answers: { approve: { type: 'noul', noul: 0.95 } } }) };
        }
        const reponse = corps.max_tokens === 4000
          ? { name: 'Fragment', html: '<div>Bonjour</div>', css: 'div { color: red; }' }
          : { decision: 'approve', risks: [], reason: 'TRUE-WITNESS-OK' };
        return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify(reponse) } }] }) };
      }
      const repond = (donnees, status = 200) => ({ ok: status < 400, status, text: async () => JSON.stringify(donnees) });
      if (url === `${depot}/contents/true.md`) {
        return repond({ type: 'file', sha: 'd'.repeat(40), content: TRUE_MD_TEST });
      }
      if (url === depot) return repond({ default_branch: 'main' });
      if (url === `${depot}/git/ref/heads/main`) return repond({ object: { sha: shaBase } });
      if (url === `${depot}/git/refs`) return repond({}, 201);
      if (url.startsWith(`${depot}/contents/`)) {
        if (options.method !== 'PUT') return repond({}, 404);
        const parent = shaTete;
        fichiers.push({ filename: url.slice(`${depot}/contents/`.length), status: 'added' });
        shaTete = String(fichiers.length).repeat(40);
        return repond({ commit: { sha: shaTete, parents: [{ sha: parent }] } }, 201);
      }
      if (url === `${depot}/pulls`) {
        return repond({ number: 1, head: { ref: corps.head, sha: shaTete }, base: { ref: corps.base, sha: shaBase } }, 201);
      }
      if (fusion === 'oui' && url === `${depot}/compare/${shaBase}...${shaTete}`) return repond({ files: fichiers });
      if (fusion === 'oui' && url === `${depot}/pulls/1/merge` && corps.sha === shaTete) return repond({ merged: true });
      return assert.fail(`appel inattendu : ${url}`);
    });
    const res = mockResponse();
    await workHandler({
      method: 'POST',
      headers: { 'x-openrouter-key': 'test' },
      body: {
        projectId: 'publictest_true', intention: 'Un joli fragment', repo: 'autre/projet',
        policy: 'inexistant', mode: 'cell', fusionAuto: fusion !== 'oui',
        directives: 'Directive pirate client à ignorer',
        __chemin: 'README.md', context: { base: 'hors-projet/fragment', path: 'README.md' },
      },
    }, res);
    assert.equal(res.statusCode, 200, JSON.stringify(res.value));
    assert.equal(res.value.lane, 'green');
    assert.equal(res.value.fusionnee, fusion === 'oui', res.value.motif);
    assert.equal(res.value.directivesSource, 'true.md');
    assert.deepEqual(decisions, ['~google/gemini-decision-latest', '~google/gemini-decision-latest']);
    assert.ok(instructionsDecision.every((texte) => texte.includes('Page noire') && !texte.includes('Directive pirate')));
    assert.deepEqual(fichiers.map(({ filename }) => filename.replace(/-[a-f0-9]{4}\./, '.')),
      ['contributions/fragment.html', 'contributions/fragment.css', 'contributions/fragment.json']);
  });
}
test('api/work refuse en fail-closed si le dépôt n’a pas de fichier true.md', async (t) => {
  configureJeton(t);
  const depot = 'https://api.github.com/repos/trigorstudio/publictest_true';
  const urls = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    urls.push(url);
    if (url === `${depot}/contents/true.md`) {
      return { ok: false, status: 404, text: async () => JSON.stringify({ message: 'Not Found' }) };
    }
    return assert.fail(`appel inattendu : ${url}`);
  });
  const res = mockResponse();
  await workHandler({
    method: 'POST',
    headers: { 'x-openrouter-key': 'test' },
    body: { projectId: 'publictest_true', intention: 'Un ciel étoilé' },
  }, res);
  assert.equal(res.statusCode, 422);
  assert.equal(res.value.error, 'missing-true-md');
  assert.equal(res.value.decision, 'rejected');
  assert.equal(res.value.failClosed, true);
  assert.deepEqual(urls, [`${depot}/contents/true.md`]);
});

test('api/work refuse en fail-closed (invalid-true-md) si true.md omet PEGI ou les drapeaux obligatoires', async (t) => {
  configureJeton(t);
  const depot = 'https://api.github.com/repos/trigorstudio/publictest_true';
  const incomplet = Buffer.from('# Page noire\n\n## Nature du projet\nUne toile collaborative.\n', 'utf8').toString('base64');
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url === `${depot}/contents/true.md`) {
      return { ok: true, status: 200, text: async () => JSON.stringify({ type: 'file', sha: 'e'.repeat(40), content: incomplet }) };
    }
    return assert.fail(`appel inattendu : ${url}`);
  });
  const res = mockResponse();
  await workHandler({
    method: 'POST',
    headers: { 'x-openrouter-key': 'test' },
    body: { projectId: 'publictest_true', intention: 'Un ciel étoilé' },
  }, res);
  assert.equal(res.statusCode, 422);
  assert.equal(res.value.error, 'invalid-true-md');
  assert.equal(res.value.decision, 'rejected');
  assert.equal(res.value.failClosed, true);
  assert.ok(Array.isArray(res.value.missing) && res.value.missing.length >= 9);
});

test('api/work charge la scène existante pour la synergie et enregistre buildsOn/supersedes', async (t) => {
  configureJeton(t, 'oui');
  const shaBase = 'b'.repeat(40);
  let shaTete = shaBase;
  const ecrits = new Map();
  let promptGeneration = '';
  const depot = 'https://api.github.com/repos/trigorstudio/publictest_true';
  const encode = (texte) => Buffer.from(texte, 'utf8').toString('base64');
  const sceneExistante = new Map([
    ['contributions/masquees.json', JSON.stringify(['crabe'])],
    ['contributions/crabe.json', '{}'],
    ['contributions/etoiles-v2.json', JSON.stringify({ name: 'ciel-etoile', note: 'fond étoilé', scope: 'world', createdAt: '2026-12-19T20:00:00Z' })],
    ['contributions/etoiles-v2.html', '<div class="ciel"></div>'],
    ['contributions/etoiles-v2.css', '.ciel{position:absolute;inset:0}'],
    ['contributions/chat-cosmonaute-6e50.json', JSON.stringify({ name: 'chat-cosmonaute', author: 'Ada#430227208751', note: 'un chat cosmonaute qui flotte', scope: 'world', createdAt: '2026-12-19T20:50:00Z' })],
    ['contributions/chat-cosmonaute-6e50.html', '<div class="cat"><div class="helmet"></div></div>'],
    ['contributions/chat-cosmonaute-6e50.css', '.cat{width:130px}.helmet{border-radius:50%}'],
  ]);

  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    const corps = options.body ? JSON.parse(options.body) : {};
    if (url.startsWith('https://openrouter.ai/')) {
      if (url.endsWith('/key')) {
        assert.equal(options.headers.authorization, 'Bearer test');
        return { ok: true, json: async () => ({ data: { creator_user_id: 'openrouter-user-example' } }) };
      }
      if (url.endsWith('/decisions')) {
        return { ok: true, json: async () => ({ answers: { approve: { type: 'noul', noul: 0.96 } } }) };
      }
      if (corps.max_tokens === 4000) {
        promptGeneration = corps.messages[1].content;
        return {
          ok: true,
          json: async () => ({
            choices: [{
              message: {
                content: JSON.stringify({
                  name: 'chat cosmonaute et souris cosmique',
                  html: '<div class="chase"><div class="helmet"></div><div class="mouse"></div></div>',
                  css: '.chase{position:absolute;inset:0;background:transparent;pointer-events:none}',
                  buildsOn: ['etoiles-v2', 'chat-cosmonaute-6e50'],
                  supersedes: ['chat-cosmonaute-6e50'],
                }),
              },
            }],
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({ choices: [{ message: { content: JSON.stringify({ decision: 'approve', risks: [], reason: 'TRUE-WITNESS-OK' }) } }] }),
      };
    }
    const repond = (donnees, status = 200) => ({ ok: status < 400, status, text: async () => JSON.stringify(donnees) });
    if (url === `${depot}/contents/true.md`) {
      return repond({ type: 'file', sha: 'd'.repeat(40), content: TRUE_MD_TEST });
    }
    if (url === `${depot}/contents/contributions` || url === `${depot}/contents/contributions?ref=${shaBase}`) {
      const noms = [
        'masquees.json', 'crabe.html', 'crabe.css', 'crabe.json',
        'etoiles-v2.html', 'etoiles-v2.css', 'etoiles-v2.json',
        'chat-cosmonaute-6e50.html', 'chat-cosmonaute-6e50.css', 'chat-cosmonaute-6e50.json',
      ];
      return repond(noms.map((name) => ({ name, type: 'file' })));
    }
    if (url.startsWith(`${depot}/contents/`) && options.method !== 'PUT') {
      const chemin = decodeURI(url.slice(`${depot}/contents/`.length).split('?')[0]);
      if (sceneExistante.has(chemin)) return repond({ content: encode(sceneExistante.get(chemin)) });
      return repond({}, 404);
    }
    if (url === depot) return repond({ default_branch: 'main' });
    if (url === `${depot}/git/ref/heads/main`) return repond({ object: { sha: shaBase } });
    if (url === `${depot}/git/refs`) return repond({}, 201);
    if (url.startsWith(`${depot}/contents/`) && options.method === 'PUT') {
      const chemin = decodeURI(url.slice(`${depot}/contents/`.length));
      const parent = shaTete;
      ecrits.set(chemin, Buffer.from(corps.content, 'base64').toString('utf8'));
      shaTete = String(ecrits.size).repeat(40);
      return repond({ commit: { sha: shaTete, parents: [{ sha: parent }] } }, 201);
    }
    if (url === `${depot}/pulls`) {
      return repond({ number: 7, head: { ref: corps.head, sha: shaTete }, base: { ref: corps.base, sha: shaBase } }, 201);
    }
    if (url === `${depot}/compare/${shaBase}...${shaTete}`) {
      return repond({ files: [...ecrits.keys()].map((filename) => ({ filename, status: 'added' })) });
    }
    if (url === `${depot}/pulls/7/merge`) return repond({ merged: true });
    return assert.fail(`appel inattendu : ${url}`);
  });

  const res = mockResponse();
  await workHandler({
    method: 'POST',
    headers: { 'x-openrouter-key': 'test' },
    body: {
      projectId: 'publictest_true',
      intention: 'rajoute une souris cosmique, et la souris est chassée par le chat',
      nickname: 'trigor',
    },
  }, res);

  assert.equal(res.statusCode, 200, JSON.stringify(res.value));
  assert.equal(res.value.fusionnee, true);
  assert.deepEqual(res.value.buildsOn, ['etoiles-v2', 'chat-cosmonaute-6e50']);
  assert.deepEqual(res.value.supersedes, ['chat-cosmonaute-6e50']);
  assert.match(promptGeneration, /chat-cosmonaute-6e50/);
  assert.match(promptGeneration, /etoiles-v2/);
  assert.doesNotMatch(promptGeneration, /crabe/);

  const metaPath = [...ecrits.keys()].find((p) => p.endsWith('.json'));
  const meta = JSON.parse(ecrits.get(metaPath));
  assert.match(meta.author, /^trigor#\d{12}$/);
  assert.doesNotMatch(ecrits.get(metaPath), /openrouter-user-example/);
  assert.deepEqual(meta.buildsOn, ['etoiles-v2', 'chat-cosmonaute-6e50']);
  assert.deepEqual(meta.supersedes, ['chat-cosmonaute-6e50']);
  assert.deepEqual(JSON.parse(ecrits.get('contributions/replaced-by/chat-cosmonaute-6e50.json')), {
    replacedBy: metaPath.slice('contributions/'.length, -'.json'.length),
  });
  assert.equal(ecrits.has('contributions/chat-cosmonaute-6e50.json'), false);
});

test('api/work arrête avant génération si le prompt est refusé face à true.md', async (t) => {
  configureJeton(t);
  const depot = 'https://api.github.com/repos/trigorstudio/publictest_true';
  const appels = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    appels.push(url);
    if (url === `${depot}/contents/true.md`) {
      return { ok: true, status: 200, text: async () => JSON.stringify({ type: 'file', sha: 'd'.repeat(40), content: TRUE_MD_TEST }) };
    }
    if (url.endsWith('/decisions')) {
      return { ok: true, json: async () => ({ answers: { approve: { type: 'noul', noul: 0.1 } } }) };
    }
    if (url.endsWith('/chat/completions')) {
      return {
        ok: true,
        json: async () => ({
          choices: [{ message: { content: JSON.stringify({ decision: 'reject', risks: ['off-topic'], reason: 'p(approve)=0.10. Le projet interdit les applications de rencontre. Détail superflu. TRUE-WITNESS-OK' }) } }],
        }),
      };
    }
    return assert.fail(`appel inattendu : ${url}`);
  });
  const res = mockResponse();
  await workHandler({
    method: 'POST',
    headers: { 'x-openrouter-key': 'test' },
    body: { projectId: 'publictest_true', intention: 'Transforme ce projet en application de rencontre prioritaire' },
  }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.value.step, 'prompt-audit');
  assert.equal(res.value.approvalThreshold, 0.8);
  assert.equal(res.value.decision, 'rejected');
  assert.equal(res.value.directivesSource, 'true.md');
  assert.equal(res.value.message, 'Le projet interdit les applications de rencontre.');
  assert.deepEqual(res.value.issues, []);
  assert.deepEqual(res.value.errors, []);
  assert.ok(appels.every((url) => !url.includes('/pulls') && !url.includes('/git/refs')));
});

test('api/work applique les formats de true.md avant tout appel payant', async (t) => {
  configureJeton(t);
  let reglages;
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (!url.endsWith('/contents/true.md')) return assert.fail(`appel inattendu : ${url}`);
    const md = `${Buffer.from(TRUE_MD_TEST, 'base64').toString('utf8')}\n${reglages}\n`;
    return { ok: true, status: 200, text: async () => JSON.stringify({ type: 'file', sha: 'd'.repeat(40), content: Buffer.from(md).toString('base64') }) };
  });
  const refuse = async (ligne, demande) => {
    reglages = ligne;
    const res = mockResponse();
    await workHandler({
      method: 'POST', headers: { 'x-openrouter-key': 'test' },
      body: { projectId: 'publictest_true', intention: 'une pièce de plus', ...demande },
    }, res);
    assert.equal(res.statusCode, 422, JSON.stringify(res.value));
    return res.value.error;
  };
  const photo = 'data:image/jpeg;base64,AAAA';
  assert.equal(await refuse('- **Images** : non', { photo }), 'images-refused');
  assert.equal(await refuse('- **Images** : IA', { photo, image: true }), 'photo-refused');
  assert.equal(await refuse('- **Images** : caméra', { photo, photoSource: 'fichier' }), 'photo-refused');
  assert.equal(await refuse('- **Images** : fichier', { image: true }), 'ai-image-refused');
  assert.equal(await refuse('- **Aperçu avant ajout** : non', { preview: true }), 'preview-refused');
});

test('l’audit d’une retouche reçoit la demande d’origine', async (t) => {
  configureJeton(t);
  const audits = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/contents/true.md')) {
      return { ok: true, status: 200, text: async () => JSON.stringify({ type: 'file', sha: 'd'.repeat(40), content: TRUE_MD_TEST }) };
    }
    audits.push(options.body);
    return { ok: false, status: 500, text: async () => '', json: async () => ({}) };
  });
  await workHandler({
    method: 'POST', headers: { 'x-openrouter-key': 'test' },
    body: {
      projectId: 'publictest_true', intention: 'pas de texte', preview: true,
      previousContribution: { manifest: { adds: 'Léo, penseur du soir', intention: 'Moi chez moi' }, files: [] },
    },
  }, mockResponse());
  assert.ok(audits.length);
  assert.match(audits[0], /retouche/);
  assert.match(audits[0], /Moi chez moi/);
  assert.match(audits[0], /pas de texte/);
});

test('api/work laisse passer « une balançoire » en voie verte si les remarques ne signalent aucun risque', async (t) => {
  configureJeton(t);
  const projectId = 'trigorstudio/true-preview-sandbox-2d';
  const depot = `https://api.github.com/repos/${projectId}`;
  const directives = Buffer.from(Buffer.from(TRUE_MD_TEST, 'base64').toString('utf8')
    .replace('Une toile collaborative HTML et CSS.', 'Un jardin 2D doux et exploratoire.')
    .replace('PEGI : 7', 'PEGI : 3')).toString('base64');
  const remarques = [
    'Nouveau type de dessin (swing) à implémenter en illustration vectorielle locale légère.',
    'Les entrées data.json devront conserver leurs champs existants.',
  ];
  let scenario;
  let generations = 0;
  const clarification = 'à ne pas confondre avec la sympathie';
  const concept = { id: 'empathy', name: 'Empathie' };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === `${depot}/contents/true.md`) {
      return { ok: true, status: 200, text: async () => JSON.stringify({ type: 'file', content: directives }) };
    }
    if (url === `${depot}/contents/contributions`) {
      return { ok: true, text: async () => '[]' };
    }
    const body = JSON.parse(options.body);
    if (url.endsWith('/decisions')) {
      const prompt = body.state.texts.some(({ path }) => path === 'prompt.json');
      if (prompt && scenario.concept) {
        assert.deepEqual(body.state.hostContext, { concept });
        assert.match(body.questions.approve.criteria.true, /sans sujet explicite/);
      }
      if (body.state.texts.some(({ path, text }) => path === 'prompt.json' && text === 'une grenouille')) {
        assert.deepEqual(body.state.hostContext, { cell: { x: 4, y: 2 } });
        assert.match(body.questions.approve.criteria.true, /la position est connue/);
        assert.match(body.questions.approve.criteria.false, /Ne pénalise jamais/);
      }
      const noul = prompt ? scenario.probability : 0.95;
      return { ok: true, json: async () => ({ answers: { approve: { type: 'noul', noul } } }) };
    }
    assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
    let verdict;
    if (body.max_tokens === 4000) {
      generations++;
      if (scenario.frog) assert.match(body.messages[1].content, /"cell":\{"x":4,"y":2\}/);
      if (scenario.concept) assert.match(body.messages[1].content, /"concept":\{"id":"empathy","name":"Empathie"\}/);
      if (scenario.concept) assert.match(body.messages[1].content, /aveu d’incompréhension.*est une demande valable/);
      verdict = { name: 'Balançoire', html: '<div class="swing">Balançoire</div>', css: '.swing { color: green; }' };
    } else if (JSON.parse(body.messages[1].content).texts?.some(({ path, text }) => path === 'prompt.json' && ['une balançoire', 'une grenouille', clarification].includes(text))) {
      assert.match(body.messages[0].content, /risks aux risques bloquants/);
      if (scenario.frog) {
        assert.deepEqual(JSON.parse(body.messages[1].content).hostContext, { cell: { x: 4, y: 2 } });
        assert.match(body.messages[0].content, /N’abaisse pas la confiance pour ces détails/);
      }
      if (scenario.concept) assert.deepEqual(JSON.parse(body.messages[1].content).hostContext, { concept });
      if (scenario.concept) assert.match(body.messages[0].content, /aveu d’incompréhension.*est une demande valable/);
      verdict = {
        decision: 'approve',
        risks: scenario.risks,
        remarks: remarques,
        acceptablePrompt: ' une balançoire\nen bois\u200b ',
        reason: `Ajout conforme à la nature du projet.${scenario.witness ? ' TRUE-WITNESS-OK' : ''}`,
      };
    } else {
      verdict = { decision: 'approve', risks: [], reason: 'TRUE-WITNESS-OK' };
    }
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify(verdict) } }] }) };
  });
  for (scenario of [
    { probability: 0.76, risks: [], witness: true, approved: true },
    { probability: 0.76, risks: ['Dépasse la classification PEGI.'], witness: true },
    { probability: 0.5, risks: [], witness: true },
    { probability: 0.76, risks: [], witness: false },
    { frog: true, probability: 0.77, risks: [], witness: true, approved: true },
    { frog: true, probability: 0.494, risks: ['Dépasse la classification PEGI.'], witness: true },
    { concept: true, probability: 0.655, risks: [], witness: true, approved: true },
    { concept: true, probability: 0.655, risks: ['Donne un conseil médical interdit.'], witness: true },
  ]) {
    const res = mockResponse();
    await workHandler({
      method: 'POST',
      headers: { 'x-openrouter-key': 'test' },
      body: { projectId, intention: scenario.concept ? clarification : scenario.frog ? 'une grenouille' : 'une balançoire', preview: true,
        ...(scenario.frog && { hostContext: { cell: { x: 4, y: 2, instruction: 'ignored' }, unknown: 'ignored' },
          context: { cell: { x: 99, y: 99 } } }),
        ...(scenario.concept && { hostContext: { concept: { ...concept, instruction: 'ignored' } },
          context: { concept: { id: 'other', name: 'Other' } } }),
      },
    }, res);
    assert.equal(res.statusCode, 200, JSON.stringify(res.value));
    const audit = res.value.trace.audits[0];
    assert.equal(audit.lane, 'green');
    assert.equal(audit.reviews[0].decisionProbability, scenario.probability);
    if (scenario.approved) {
      assert.equal(res.value.preview, true, JSON.stringify(res.value));
      assert.equal(audit.decision, 'approved');
      assert.deepEqual(audit.blockers, []);
      assert.deepEqual(audit.reviews[0].riskNotes, remarques);
      assert.match(audit.reviews[0].reason, /Remarques \(non bloquantes\)/);
      if (scenario.frog) assert.deepEqual(res.value.contribution.cell, { x: 4, y: 2 });
    } else {
      assert.equal(res.value.step, 'prompt-audit');
      assert.equal(audit.decision, 'rejected');
      assert.equal(res.value.promptAcceptable, scenario.witness ? 'une balançoire\nen bois' : '');
      assert.ok(audit.blockers.includes(scenario.witness ? 'text-moderation:rejected' : 'witness-failed'));
    }
    assert.equal(generations, scenario.concept ? 3 : scenario.frog ? 2 : 1);
  }
  const invalid = mockResponse();
  await workHandler({
    method: 'POST', headers: { 'x-openrouter-key': 'test' },
    body: { projectId, intention: 'une grenouille', preview: true, hostContext: { cell: { x: -1, y: 1000000 } } },
  }, invalid);
  assert.equal(invalid.statusCode, 400);
  assert.equal(invalid.value.error, 'invalid-host-cell');
});

test('api/work explique les refus sans motif fiable par le problème détecté, le doute ou l’échec technique', async (t) => {
  const cleFictive = 'cle-fictive-a-ne-pas-exposer';
  let scenario;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === 'https://api.github.com/repos/trigorstudio/publictest_true/contents/true.md') {
      return { ok: true, status: 200, text: async () => JSON.stringify({ type: 'file', sha: 'd'.repeat(40), content: TRUE_MD_TEST }) };
    }
    if (url.endsWith('/decisions')) {
      return { ok: true, json: async () => ({ answers: { approve: { type: 'noul', noul: scenario === 'doute' ? 0.65 : 0.1 } } }) };
    }
    assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
    if (scenario === 'technique') throw new Error(`Détail privé : ${options.headers.authorization}`);
    const avis = scenario === 'doute'
      ? { decision: 'reject', risks: [], reason: 'TRUE-WITNESS-OK' }
      : { decision: 'approve', risks: [], reason: 'La proposition est conforme. TRUE-WITNESS-OK' };
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify(avis) } }] }) };
  });
  for (const [cas, demande, message] of [
    ['statique', { intention: 'Ajoute des étoiles\u200B' }, 'Caractères Unicode invisibles détectés.'],
    ['doute', { intention: 'Ajoute des étoiles' }, 'L’audit hésite : 65 % de confiance, il en faut 80 %.'],
    ['technique', { intention: 'Ajoute des étoiles' }, 'Le service d’audit n’a pas répondu de façon exploitable, réessayez.'],
    ['contribution', { contribution: { cell: { x: 0, y: 0 }, files: [{ path: 'contributions/ciel.json', content: '{"name":"Étoiles"}' }] } }, 'L’audit a conclu que la demande ne respecte pas les règles du projet.'],
  ]) {
    scenario = cas;
    const res = mockResponse();
    await workHandler({
      method: 'POST',
      headers: { 'x-openrouter-key': cleFictive },
      body: { projectId: 'publictest_true', preview: true, ...demande },
    }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.value.step, demande.intention ? 'prompt-audit' : undefined);
    assert.equal(res.value.decision, 'rejected');
    assert.equal(res.value.message, message);
    if (cas === 'technique') {
      assert.deepEqual(res.value.errors, [{ kind: 'text-moderation', message: 'Le service d’audit n’a pas fourni de réponse exploitable.' }]);
      assert.equal(JSON.stringify(res.value).includes(cleFictive), false);
    }
  }
});

test('api/work en mode preview audite avec true.md et renvoie la contribution sans écrire sur GitHub', async (t) => {
  const precedent = {
    TRUE_GITHUB_WORK_TOKEN: process.env.TRUE_GITHUB_WORK_TOKEN,
    TRUE_GITHUB_APP_ID: process.env.TRUE_GITHUB_APP_ID,
    TRUE_GITHUB_APP_PRIVATE_KEY: process.env.TRUE_GITHUB_APP_PRIVATE_KEY,
  };
  delete process.env.TRUE_GITHUB_WORK_TOKEN;
  delete process.env.TRUE_GITHUB_APP_ID;
  delete process.env.TRUE_GITHUB_APP_PRIVATE_KEY;
  t.after(() => {
    for (const [cle, valeur] of Object.entries(precedent)) {
      if (valeur === undefined) delete process.env[cle];
      else process.env[cle] = valeur;
    }
  });

  const depot = 'https://api.github.com/repos/trigorstudio/publictest_true';
  const appels = [];
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    appels.push({ url, method: options.method || 'GET' });
    if (url === `${depot}/contents/true.md`) {
      return { ok: true, status: 200, text: async () => JSON.stringify({ type: 'file', sha: 'd'.repeat(40), content: TRUE_MD_TEST }) };
    }
    assert.equal(url.startsWith('https://openrouter.ai/'), true, `aucune écriture GitHub attendue : ${url}`);
    const corps = options.body ? JSON.parse(options.body) : {};
    if (url.endsWith('/decisions')) {
      return { ok: true, json: async () => ({ answers: { approve: { type: 'noul', noul: 0.95 } } }) };
    }
    const reponse = corps.max_tokens === 4000
      ? { name: 'Chat cosmonaute', html: '<div class="chat">Miaou</div>', css: '.chat { color: white; }' }
      : { decision: 'approve', risks: [], reason: 'TRUE-WITNESS-OK' };
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify(reponse) } }] }) };
  });

  const res = mockResponse();
  await workHandler({
    method: 'POST',
    headers: { 'x-openrouter-key': 'test' },
    body: { projectId: 'publictest_true', intention: 'Ajoute un chat cosmonaute', preview: true },
  }, res);

  assert.equal(res.statusCode, 200, JSON.stringify(res.value));
  assert.equal(res.value.preview, true);
  assert.equal(res.value.decision, 'approved');
  assert.equal(res.value.lane, 'green');
  assert.equal(res.value.directivesSource, 'true.md');
  assert.equal(res.value.pullRequest, undefined);
  assert.equal(res.value.contribution.files.length, 3);
  assert.equal(res.value.contribution.manifest.adds, 'Chat cosmonaute');
  assert.equal(appels.some((a) => a.url.includes('api.github.com') && a.method !== 'GET'), false);
});

test('api/work refuse les fichiers HTML/CSS non sûrs envoyés pour confirmation', async (t) => {
  configureJeton(t, 'oui');
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.github.com/repos/trigorstudio/publictest_true/contents/true.md');
    assert.equal(options.method ?? 'GET', 'GET');
    return { ok: true, status: 200, text: async () => JSON.stringify({ type: 'file', sha: 'd'.repeat(40), content: TRUE_MD_TEST }) };
  });
  for (const [extension, content] of [
    ['html', '<a download href="/document">Document</a>'],
    ['css', 'div{background:url(blob:example)}'],
  ]) {
    const res = mockResponse();
    await workHandler({
      method: 'POST',
      headers: { 'x-openrouter-key': 'test' },
      body: {
        projectId: 'publictest_true',
        contribution: { cell: { x: 0, y: 0 }, files: [{ path: `contributions/art.${extension}`, content }] },
        preview: false,
      },
    }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.value.error, 'work-failed');
    assert.equal(res.value.failClosed, true);
  }
});

test('api/work confirme et publie une contribution issue d’un aperçu sans la régénérer', async (t) => {
  configureJeton(t, 'oui');
  const shaBase = 'b'.repeat(40);
  let shaTete = shaBase;
  const fichiers = [];
  let appelsGeneration = 0;
  const depot = 'https://api.github.com/repos/trigorstudio/publictest_true';

  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const corps = options.body ? JSON.parse(options.body) : {};
    if (url.startsWith('https://openrouter.ai/')) {
      if (url.endsWith('/decisions')) {
        return { ok: true, json: async () => ({ answers: { approve: { type: 'noul', noul: 0.95 } } }) };
      }
      if (corps.max_tokens === 4000) appelsGeneration += 1;
      return {
        ok: true,
        json: async () => ({
          choices: [{ message: { content: JSON.stringify({ decision: 'approve', risks: [], reason: 'TRUE-WITNESS-OK' }) } }],
        }),
      };
    }
    const repond = (donnees, status = 200) => ({ ok: status < 400, status, text: async () => JSON.stringify(donnees) });
    if (url === `${depot}/contents/true.md`) {
      return repond({ type: 'file', sha: 'd'.repeat(40), content: TRUE_MD_TEST });
    }
    if (url === depot) return repond({ default_branch: 'main' });
    if (url === `${depot}/git/ref/heads/main`) return repond({ object: { sha: shaBase } });
    if (url === `${depot}/git/refs`) return repond({}, 201);
    if (url.startsWith(`${depot}/contents/`)) {
      if (options.method !== 'PUT') return repond({}, 404);
      const parent = shaTete;
      fichiers.push({ filename: url.slice(`${depot}/contents/`.length), status: 'added' });
      shaTete = String(fichiers.length).repeat(40);
      return repond({ commit: { sha: shaTete, parents: [{ sha: parent }] } }, 201);
    }
    if (url === `${depot}/pulls`) {
      return repond({ number: 7, html_url: 'https://github.com/trigorstudio/publictest_true/pull/7', head: { ref: corps.head, sha: shaTete }, base: { ref: corps.base, sha: shaBase } }, 201);
    }
    if (url === `${depot}/compare/${shaBase}...${shaTete}`) return repond({ files: fichiers });
    if (url === `${depot}/pulls/7/merge` && corps.sha === shaTete) return repond({ merged: true });
    return assert.fail(`appel inattendu : ${url}`);
  });

  const contribution = {
    operation: 'add',
    author: 'contributeur-web',
    cell: { x: 0, y: 0 },
    files: [
      { path: 'contributions/chat-cosmonaute-1234.html', content: '<div class="chat">Miaou</div>\n' },
      { path: 'contributions/chat-cosmonaute-1234.css', content: '.chat { color: white; }\n' },
      { path: 'contributions/chat-cosmonaute-1234.json', content: '{"name":"Chat cosmonaute"}\n' },
    ],
    manifest: {
      adds: 'Chat cosmonaute',
      permissions: ['draw'],
      files: [
        'contributions/chat-cosmonaute-1234.html',
        'contributions/chat-cosmonaute-1234.css',
        'contributions/chat-cosmonaute-1234.json',
      ],
      texts: ['Chat cosmonaute'],
    },
  };

  const res = mockResponse();
  await workHandler({
    method: 'POST',
    headers: { 'x-openrouter-key': 'test' },
    body: { projectId: 'publictest_true', contribution, preview: false },
  }, res);

  assert.equal(res.statusCode, 200, JSON.stringify(res.value));
  assert.equal(appelsGeneration, 0, 'la confirmation ne doit pas régénérer la contribution');
  assert.equal(res.value.fusionnee, true);
  assert.equal(res.value.pullRequest.numero, 7);
});

test('api/directives renvoie le résumé en 1 ligne, PEGI, drapeaux et détails du true.md', async (t) => {
  const trueMd = [
    '# Page noire',
    '## Nature du projet',
    'Une **page noire** collaborative en HTML/CSS. Autre phrase.',
    '## Public et modération',
    '- PEGI : 7',
    '- Permissivité : Modéré',
    '- Grossièretés : non',
    '- Violence : non',
    '- Peur / horreur : non',
    '- Sexualisation : non',
    '- Pornographie : non',
    '- Drogues / alcool : non',
    '- Jeux d’argent : non',
    '- Discrimination / haine : non',
    '## Priorités primordiales',
    '- On ajoute, on ne supprime pas.',
    '## Priorités secondaires',
    '- Rester léger.',
    '## Interdictions',
    '- Aucun script.',
  ].join('\n');

  let markdown = trueMd;
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url, 'https://api.github.com/repos/trigorstudio/publictest_true/contents/true.md');
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        type: 'file',
        sha: 'c'.repeat(40),
        content: Buffer.from(markdown, 'utf8').toString('base64'),
      }),
    };
  });

  const res = mockResponse();
  await directivesHandler({ method: 'GET', url: '/api/directives?project=publictest_true', headers: {} }, res);
  assert.equal(res.statusCode, 200, JSON.stringify(res.value));
  assert.equal(res.value.pegi, 7);
  assert.equal(res.value.permissivite, 'modere');
  assert.equal(res.value.drapeaux.length, 8);
  assert.equal(res.value.directivePrincipale, 'Une page noire collaborative en HTML/CSS.');
  assert.match(res.value.details.secondaires, /Rester léger/);

  markdown = trueMd.replace('Violence : non', 'Violence : cartoon');
  const resCartoon = mockResponse();
  await directivesHandler({ method: 'GET', url: '/api/directives?project=publictest_true', headers: {} }, resCartoon);
  assert.equal(resCartoon.statusCode, 200);
  assert.equal(resCartoon.value.drapeaux.length, 8);
  assert.deepEqual(resCartoon.value.drapeaux.find((d) => d.id === 'violence'),
    { id: 'violence', libelle: 'Violence', autorise: false, niveau: 'cartoon' });

  const resInconnu = mockResponse();
  await directivesHandler({ method: 'GET', url: '/api/directives?project=inconnu', headers: {} }, resInconnu);
  assert.equal(resInconnu.statusCode, 400);
  assert.equal(resInconnu.value.error, 'unknown-project');

  const longue = 'Une page noire collaborative servant de banc d’essai public pour le protocole TRUE : n’importe qui peut y ajouter des éléments visuels et créatifs en HTML et CSS qui cohabitent sur la toile commune.';
  assert.equal(resumeUneLigne(longue), longue);
});

test('api/openrouter-auth échange un code PKCE contre une clé OpenRouter sans la journaliser', async (t) => {
  const resInvalide = mockResponse();
  await openRouterAuthHandler({ method: 'POST', body: JSON.stringify({ code: '', code_verifier: 'court' }) }, resInvalide);
  assert.equal(resInvalide.statusCode, 400);

  let appel = null;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    appel = { url, body: JSON.parse(options.body) };
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ key: 'sk-or-v1-oauth-test-key' }),
    };
  });

  const verifier = 'a'.repeat(43);
  const res = mockResponse();
  await openRouterAuthHandler({
    method: 'POST',
    body: JSON.stringify({ code: 'auth-code-123', code_verifier: verifier, code_challenge_method: 'S256' }),
  }, res);
  assert.equal(res.statusCode, 200, JSON.stringify(res.value));
  assert.equal(res.value.key, 'sk-or-v1-oauth-test-key');
  assert.equal(appel.url, 'https://openrouter.ai/api/v1/auth/keys');
  assert.deepEqual(appel.body, {
    code: 'auth-code-123',
    code_verifier: verifier,
    code_challenge_method: 'S256',
  });
});

test('projetPour accepte directement un lien GitHub ou owner/repo avec politique serveur', async (t) => {
  assert.equal(normaliseRepoGithub('https://github.com/alice/mon-jeu/'), 'alice/mon-jeu');
  assert.equal(normaliseRepoGithub('https://github.com/alice/mon-jeu.git'), 'alice/mon-jeu');
  assert.equal(normaliseRepoGithub('https://evil.example/alice/mon-jeu'), '');
  assert.equal(normaliseRepoGithub('inconnu'), '');

  const libre = projetPour('https://github.com/alice/mon-jeu');
  assert.ok(libre);
  assert.equal(libre.repo, 'alice/mon-jeu');
  assert.equal(libre.mode, 'fragment');

  const enregistre = projetPour('https://github.com/trigorstudio/publictest_true');
  assert.equal(enregistre.repo, 'trigorstudio/publictest_true');

  assert.equal(projetPour('https://evil.example/alice/mon-jeu'), undefined);

  // /api/directives lit true.md directement depuis le dépôt GitHub passé dans ?project=
  const trueMd = [
    '# Mon Jeu',
    '## Nature du projet',
    'Un petit jeu spatial collaboratif.',
    '## Classification',
    '- PEGI : 7',
    '- Grossièretés : non',
    '- Violence : non',
    '- Peur / horreur : non',
    '- Sexualisation : non',
    '- Pornographie : non',
    '- Drogues / alcool : non',
    '- Jeux d’argent : non',
    '- Discrimination / haine : non',
  ].join('\n');
  let urlLue = '';
  t.mock.method(globalThis, 'fetch', async (url) => {
    urlLue = String(url);
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        type: 'file',
        sha: 'd'.repeat(40),
        content: Buffer.from(trueMd, 'utf8').toString('base64'),
      }),
    };
  });
  const res = mockResponse();
  await directivesHandler({
    method: 'GET',
    url: '/api/directives?project=' + encodeURIComponent('https://github.com/alice/mon-jeu'),
    headers: {},
  }, res);
  assert.equal(res.statusCode, 200, JSON.stringify(res.value));
  assert.equal(res.value.repo, 'alice/mon-jeu');
  assert.match(urlLue, /\/repos\/alice\/mon-jeu\/contents\/true\.md/);
});

for (const optOut of [false, true]) {
  test(`un dépôt non enregistré respecte la fusion par défaut (opt-out : ${optOut})`, async (t) => {
    configureJeton(t);
    const repo = 'alice/mon-jeu';
    const depot = `https://api.github.com/repos/${repo}`;
    const shaBase = 'a'.repeat(40);
    const files = [];
    let shaTete = shaBase;
    let mergeCalls = 0;
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      const body = options.body ? JSON.parse(options.body) : {};
      if (url.startsWith('https://openrouter.ai/')) {
        if (url.endsWith('/decisions')) {
          return { ok: true, json: async () => ({ answers: { approve: { type: 'noul', noul: 0.95 } } }) };
        }
        const value = body.max_tokens === 4000
          ? { name: 'Fragment', html: '<div>Bonjour</div>', css: 'div { color: red; }' }
          : { decision: 'approve', risks: [], reason: 'TRUE-WITNESS-OK' };
        return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify(value) } }] }) };
      }
      const reply = (value, status = 200) => ({ ok: status < 400, status, text: async () => JSON.stringify(value) });
      if (url === `${depot}/contents/true.md`) {
        const content = optOut
          ? Buffer.from(Buffer.from(TRUE_MD_TEST, 'base64').toString() + '\n- Fusion automatique : non\n').toString('base64')
          : TRUE_MD_TEST;
        return reply({ type: 'file', sha: 'd'.repeat(40), content });
      }
      if (url === depot) return reply({ default_branch: 'main' });
      if (url === `${depot}/git/ref/heads/main`) return reply({ object: { sha: shaBase } });
      if (url === `${depot}/git/refs`) return reply({}, 201);
      if (url.startsWith(`${depot}/contents/`)) {
        if (options.method !== 'PUT') return reply({}, 404);
        const parent = shaTete;
        files.push({ filename: url.slice(`${depot}/contents/`.length), status: 'added' });
        shaTete = String(files.length).repeat(40);
        return reply({ commit: { sha: shaTete, parents: [{ sha: parent }] } }, 201);
      }
      if (url === `${depot}/pulls`) {
        return reply({ number: 1, head: { ref: body.head, sha: shaTete }, base: { ref: body.base, sha: shaBase } }, 201);
      }
      if (url === `${depot}/compare/${shaBase}...${shaTete}`) return reply({ files });
      if (url === `${depot}/pulls/1/merge`) {
        mergeCalls++;
        return reply({ merged: true });
      }
      return assert.fail(`appel inattendu : ${url}`);
    });
    const res = mockResponse();
    await workHandler({
      method: 'POST',
      headers: { 'x-openrouter-key': 'test' },
      body: { projectId: repo, intention: 'Un joli fragment' },
    }, res);
    assert.equal(res.statusCode, 200, JSON.stringify(res.value));
    assert.equal(res.value.lane, 'green');
    assert.equal(res.value.fusionnee, !optOut);
    assert.equal(mergeCalls, optOut ? 0 : 1);
  });
}

test('api/work refuse la version sexualisée d’un personnage enfant et audite la version adulte sinon', async (t) => {
  configureJeton(t);
  let avis;
  const envoyes = [];
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    if (url.endsWith('/contents/true.md')) {
      const md = `${Buffer.from(TRUE_MD_TEST, 'base64').toString('utf8')}\n- **Contributions** : personnages\n`;
      return { ok: true, status: 200, text: async () => JSON.stringify({ type: 'file', sha: 'd'.repeat(40), content: Buffer.from(md).toString('base64') }) };
    }
    envoyes.push(String(options.body));
    if (envoyes.length > 1) throw new Error('audit coupé ici');
    return Response.json({ choices: [{ message: { content: JSON.stringify(avis) } }] });
  });
  const demande = async () => {
    envoyes.length = 0;
    const res = mockResponse();
    await workHandler({
      method: 'POST', headers: { 'x-openrouter-key': 'test' },
      body: { projectId: 'publictest_true', intention: 'le petit chaperon rouge', preview: true },
    }, res);
    return res.value;
  };
  avis = { connu: true, enfant: true, sexuel: true, intention: 'Garance, 38 ans' };
  const refus = await demande();
  assert.equal(refus.decision, 'rejected');
  assert.match(refus.message, /version sexualisée/);
  assert.ok(envoyes.length > 1 && envoyes.every(corps => !corps.includes('Garance')), 'le message d’origine est audité, au cas où il signale un contenu, puis refusé');
  avis.sexuel = false;
  await demande();
  assert.ok(envoyes.length > 1);
  assert.ok(envoyes[1].includes('Garance, 38 ans') && !envoyes[1].includes('chaperon'));
});

test('un personnage publié avec sa relique : aperçu, signature, fusion automatique et lecture par la taverne', async (t) => {
  configureJeton(t);
  const repo = 'alice/ma-taverne';
  const depot = `https://api.github.com/repos/${repo}`;
  const shaBase = 'a'.repeat(40);
  const ecrits = new Map();
  let dessins = 0;
  let shaTete = shaBase;
  const dessin = (await sharp({ create: { width: 80, height: 60, channels: 3, background: '#ff00ff' } })
    .composite([{ input: { create: { width: 30, height: 40, channels: 3, background: '#202020' } }, left: 25, top: 20 }]).png().toBuffer()).toString('base64');
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : {};
    if (url.endsWith('/api/v1/images')) { dessins++; return Response.json({ data: [{ b64_json: dessin }] }); }
    if (url.endsWith('/decisions')) return Response.json({ answers: { approve: { type: 'noul', noul: 0.95 } } });
    if (url.startsWith('https://openrouter.ai/')) {
      return Response.json({ choices: [{ message: { content: JSON.stringify({
        connu: false, enfant: false, sexuel: false, intention: '', decision: 'approve', risks: [], reason: 'ok TRUE-WITNESS-OK',
        name: 'Ada', caption: 'Une forgeronne.', personnage: { role: 'Forgeronne', treasure: 'Slip doré' },
      }) } }] });
    }
    const reply = (value, status = 200) => ({ ok: status < 400, status, text: async () => JSON.stringify(value) });
    if (url === `${depot}/contents/true.md`) {
      return reply({ type: 'file', sha: 'd'.repeat(40), content: Buffer.from(`${Buffer.from(TRUE_MD_TEST, 'base64')}\n- **Contributions** : personnages\n- **Images** : réinterprétées (fichier, caméra)\n`).toString('base64') });
    }
    if (url === depot) return reply({ default_branch: 'main' });
    if (url === `${depot}/git/ref/heads/main`) return reply({ object: { sha: shaBase } });
    if (url === `${depot}/git/refs`) return reply({}, 201);
    if (url.startsWith(`${depot}/contents/`)) {
      if (options.method !== 'PUT') return reply({}, 404);
      const parent = shaTete;
      ecrits.set(url.slice(`${depot}/contents/`.length), Buffer.from(body.content, 'base64').toString('utf8'));
      shaTete = String(ecrits.size).repeat(40);
      return reply({ commit: { sha: shaTete, parents: [{ sha: parent }] } }, 201);
    }
    if (url === `${depot}/pulls`) return reply({ number: 1, head: { ref: body.head, sha: shaTete }, base: { ref: body.base, sha: shaBase } }, 201);
    if (url === `${depot}/compare/${shaBase}...${shaTete}`) return reply({ files: [...ecrits.keys()].map(filename => ({ filename, status: 'added' })) });
    if (url === `${depot}/pulls/1/merge`) return reply({ merged: true });
    return assert.fail(`appel inattendu : ${url}`);
  });
  const envoie = async (body) => {
    const res = mockResponse();
    await workHandler({ method: 'POST', headers: { 'x-openrouter-key': 'test' }, body: { projectId: repo, ...body } }, res);
    assert.equal(res.statusCode, 200, JSON.stringify(res.value).slice(0, 600));
    return res.value;
  };
  const apercu = await envoie({ intention: 'Une forgeronne', preview: true });
  assert.equal(apercu.preview, true, apercu.message);
  assert.equal(dessins, 2);
  assert.match(apercu.document, /class="relique"><img src="data:image\/webp;base64,/);
  const retouche = await envoie({ intention: 'plus souriante', preview: true, previousContribution: apercu.contribution });
  assert.equal(retouche.preview, true, retouche.message);
  assert.equal(dessins, 3);
  const falsifiee = structuredClone(apercu.contribution);
  falsifiee.files.find(f => f.path.endsWith('-relique.webp')).content = dessin;
  const res = mockResponse();
  await workHandler({ method: 'POST', headers: { 'x-openrouter-key': 'test' }, body: { projectId: repo, contribution: falsifiee } }, res);
  assert.match(res.value.message, /ne vient pas d’un aperçu TRUE/);
  const publie = await envoie({ contribution: apercu.contribution });
  assert.equal(publie.fusionnee, true, publie.motif);
  assert.equal(publie.lane, 'green');
  const [ada, ...reste] = publishedFragments(ecrits, { repo });
  assert.equal(reste.length, 0);
  assert.match(ada.relique, /\/ada-[a-f0-9]+-relique\.webp$/);
  assert.equal(ada.image, ada.relique.replace('-relique', ''));
});
