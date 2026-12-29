import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import test from 'node:test';
import { createInstallHandler } from '../api/install-true-md.js';
import { lisReglages, modifieReglages, parseDirectives } from '../src/directives.js';

const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});
const env = {
  TRUE_GITHUB_APP_CLIENT_ID: 'test-client',
  TRUE_GITHUB_APP_CLIENT_SECRET: 'test-secret',
  TRUE_GITHUB_APP_ID: '321',
  TRUE_GITHUB_APP_PRIVATE_KEY: privateKey,
};
const auth = { code: 'test-code', installation_id: '456', content: '# Mon projet' };
const repo = { id: 789, full_name: 'owner/project', permissions: { push: true } };
const other = { id: 790, full_name: 'owner/other', permissions: { push: true } };
const readOnly = { id: 791, full_name: 'owner/readonly', permissions: { push: false } };
const fileUrl = 'https://github.com/owner/project/blob/main/true.md';
const prUrl = 'https://github.com/owner/project/pull/1';
const github = 'https://api.github.com';
const listPath = '/user/installations/456/repositories?per_page=100&page=1';

function setup({ repos = [repo], listStatus = 200, existing = false, envVars = env, oauth = true } = {}) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    const body = options.body && JSON.parse(options.body);
    const { method, headers } = options;
    calls.push({ url, method, body });
    if (url === 'https://github.com/login/oauth/access_token') {
      assert.equal(method, 'POST');
      assert.equal(headers.accept, 'application/json');
      assert.deepEqual(body, { client_id: 'test-client', client_secret: 'test-secret', code: auth.code });
      return Response.json(oauth ? { access_token: 'user-access' } : { error: 'bad_verification_code' });
    }
    if (url === github + listPath) {
      assert.equal(headers.authorization, 'Bearer user-access');
      return Response.json({ repositories: repos }, { status: listStatus });
    }
    if (url === github + '/app/installations/456/access_tokens') {
      assert.match(headers.authorization, /^Bearer [\w-]+\.[\w-]+\.[\w-]+$/);
      assert.deepEqual(body, { repository_ids: [repo.id] });
      return Response.json({ token: 'installation-access' });
    }
    assert.equal(headers.authorization, 'Bearer installation-access');
    const path = url.slice((github + '/repos/owner/project').length);
    assert.ok(url.startsWith(github + '/repos/owner/project'));
    if (path === '') return Response.json({ id: repo.id, default_branch: 'main' });
    if (path === '/contents/true.md?ref=main') {
      return existing ? Response.json({ type: 'file', sha: 'old-sha', encoding: 'base64', content: Buffer.from(existing).toString('base64'), html_url: fileUrl }) : Response.json({}, { status: 404 });
    }
    if (path === '/contents/true.md' && method === 'PUT') return Response.json({ content: { html_url: fileUrl } });
    if (path === '/git/ref/heads/main') return Response.json({ object: { sha: 'default-sha' } });
    if (path === '/git/refs' && method === 'POST') return Response.json({});
    if (path === '/pulls' && method === 'POST') return Response.json({ html_url: prUrl });
    assert.fail('Unexpected GitHub call: ' + url);
  };
  const handler = createInstallHandler({ env: envVars, fetchImpl });
  async function post(body) {
    const res = {
      setHeader(name, value) { assert.equal(name, 'cache-control'); assert.equal(value, 'no-store'); },
      status(status) { this.statusCode = status; return this; },
      json(value) { return { status: this.statusCode, body: value }; },
    };
    return handler({ method: 'POST', body: JSON.stringify(body) }, res);
  }
  return { calls, post };
}

test('installation : refuse l’identifiant seul, le contenu vide, trop long et la configuration manquante', async () => {
  const { calls, post } = setup();
  assert.equal((await post({ installation_id: '456', content: auth.content })).status, 401);
  for (const input of [
    { installation_id: '0' }, { content: '  ' }, { content: 'é'.repeat(32769) }, { repo: 'owner/..' },
  ]) assert.equal((await post({ ...auth, ...input })).status, 400);
  assert.equal(calls.length, 0);
  const unset = setup({ envVars: {} });
  assert.deepEqual(await unset.post(auth), {
    status: 503, body: { error: 'missing-configuration', missing: Object.keys(env) },
  });
  assert.equal(unset.calls.length, 0);
});

test('installation : un code rejeté, une installation interdite et un lecteur ne peuvent pas écrire', async () => {
  const badCode = setup({ oauth: false });
  assert.equal((await badCode.post(auth)).status, 401);
  assert.equal(badCode.calls.length, 1);
  for (const options of [{ listStatus: 403 }, { repos: [] }, { repos: [readOnly] }]) {
    const { calls, post } = setup(options);
    assert.equal((await post(auth)).status, 403);
    assert.equal(calls.length, 2);
  }
});

test('installation : ajoute true.md sur la branche par défaut du seul dépôt accessible en écriture', async () => {
  const { calls, post } = setup({ repos: [repo, readOnly] });
  assert.deepEqual(await post(auth), { status: 200, body: { ok: true, action: 'created', repo: repo.full_name, url: fileUrl } });
  assert.deepEqual(calls.at(-1).body, {
    message: 'Add true.md (TRUE Protocol)', branch: 'main', content: Buffer.from(auth.content).toString('base64'),
  });
});

const drapeaux = ['Grossièretés', 'Violence', 'Peur / horreur', 'Sexualisation', 'Pornographie', 'Drogues / alcool', 'Jeux d’argent', 'Discrimination / haine'];
const existant = `# Mon jeu

Texte libre : à garder.

## Public et modération (obligatoire)

- **PEGI :** 16 (ados)
- **Permissivité** : YOLO
- **Images** : non
${drapeaux.map(nom => `- **${nom}** : ${nom === 'Violence' ? 'cartoon' : 'non'}`).join('\n')}

## Interdictions

- Violence : jamais envers les chats.
`;
const reglages = {
  pegi: 16, permissivite: 'yolo', liste: false, grossierete: false, violence: 'cartoon', peur: false,
  sexualisation: false, pornographie: false, drogues: false, jeux_argent: false,
};

test('installation : un true.md existant montre ses réglages, puis une PR ne change que les lignes choisies', async () => {
  const { calls, post } = setup({ existing: existant });
  const { status, body } = await post(auth);
  assert.equal(status, 200);
  assert.equal(body.needsEdit, true);
  assert.deepEqual(body.settings, reglages);
  assert.ok(calls.every(({ url, method }) => method !== 'PUT' && !url.endsWith('/git/refs') && !url.endsWith('/pulls')));

  const edit = { installToken: body.installToken, content: auth.content, repo: body.repo, sha: body.sha };
  assert.deepEqual((await post({ ...edit, settings: reglages })).body, { ok: true, action: 'unchanged', repo: repo.full_name, url: fileUrl });
  assert.equal((await post({ ...edit, settings: { ...reglages, pornographie: true } })).status, 400);
  assert.equal((await post({ ...edit, settings: { ...reglages, pegi: 9 } })).status, 400);
  assert.equal((await post({ ...edit, sha: 'stale', settings: { ...reglages, pegi: 12 } })).body.needsEdit, true);
  assert.equal((await post({ ...auth, sha: body.sha, settings: reglages })).status, 400);
  assert.ok(calls.every(({ method }) => method !== 'PUT'));

  const result = await post({ ...edit, settings: { ...reglages, pegi: 12, peur: true } });
  assert.deepEqual(result, { status: 200, body: { ok: true, action: 'pr', repo: repo.full_name, prUrl } });
  const [ref, put, pr] = calls.slice(-3);
  const branch = pr.body.head;
  assert.match(branch, /^true\/update-true-md-\d+/);
  assert.deepEqual(ref.body, { ref: 'refs/heads/' + branch, sha: 'default-sha' });
  assert.equal(put.body.sha, 'old-sha');
  assert.equal(put.body.branch, branch);
  assert.equal(Buffer.from(put.body.content, 'base64').toString(), existant
    .replace('- **PEGI :** 16 (ados)', '- **PEGI :** 12').replace('- **Peur / horreur** : non', '- **Peur / horreur** : oui'));
  assert.equal(pr.body.base, 'main');
});

test('réglages : un true.md incomplet ou sans section est complété sans perdre son texte', () => {
  const partiel = '# Jeu\r\n\r\n## Classification\r\n\r\n- PEGI 12\r\n- Violence : oui\r\n\r\n## Conseils\r\n\r\n1. Un chat.\r\n';
  const complet = modifieReglages(partiel, { pegi: 16, liste: true });
  assert.ok(complet.startsWith('# Jeu\r\n\r\n## Classification\r\n\r\n- PEGI 16\r\n- Violence : oui\r\n- **Apparaître'));
  assert.ok(complet.endsWith('\r\n\r\n## Conseils\r\n\r\n1. Un chat.\r\n'));
  assert.doesNotMatch(complet, /[^\r]\n/);
  assert.equal(parseDirectives(complet).liste, true);
  assert.equal(parseDirectives(complet).drapeaux.violence, true);

  const libre = '# Notes\n\nUn jardin partagé.';
  const ajoute = modifieReglages(libre, { ...reglages, permissivite: 'modere' });
  assert.ok(ajoute.startsWith(libre + '\n\n## Public et modération (obligatoire)\n'));
  assert.equal(parseDirectives(ajoute).permissivite, 'modere');
  assert.equal(modifieReglages(existant, lisReglages(existant)), existant);
});

test('installation : le sélecteur signe les dépôts et le contenu et n’échange le code qu’une fois', async t => {
  const { calls, post } = setup({ repos: [repo, other, readOnly] });
  const { status, body } = await post(auth);
  assert.equal(status, 200);
  assert.equal(body.needsRepoSelection, true);
  assert.deepEqual(body.repositories, [repo.full_name, other.full_name]);
  assert.equal(calls.length, 2);
  const pick = { installToken: body.installToken, content: auth.content, repo: repo.full_name };
  assert.equal((await post({ ...pick, repo: readOnly.full_name })).status, 403);
  assert.equal((await post({ ...pick, content: 'different' })).status, 401);
  assert.equal((await post({ ...pick, installation_id: 999 })).status, 400);
  assert.equal((await post({ ...pick, installToken: 'x' + pick.installToken })).status, 401);
  assert.equal(calls.length, 2);
  assert.equal((await post(pick)).body.action, 'created');
  assert.equal(calls.filter(({ url }) => url.endsWith('/access_token')).length, 1);
  t.mock.method(Date, 'now', () => Date.parse('2099-01-01'));
  assert.equal((await post(pick)).status, 401);
});
