import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { createProjectHandler } from '../api/create-project.js';

const env = { TRUE_GITHUB_APP_CLIENT_ID: 'client', TRUE_GITHUB_APP_CLIENT_SECRET: 'secret' };
const demande = { code: 'code', name: 'mon-jeu', description: 'Un jeu\nà plusieurs', content: '# true.md' };
const github = 'https://api.github.com';

function setup({ installations = [{ account: { id: 7 }, html_url: 'https://github.com/settings/installations/1' }], creation = 201, ecritures = [201, 201, 201], pages = 201, oauth = true } = {}) {
  const calls = [];
  const fetchImpl = async (url, { method, headers, body }) => {
    calls.push({ url, method, body: body && JSON.parse(body) });
    if (url.startsWith('https://github.com/')) return Response.json(oauth ? { access_token: 'visiteur' } : { error: 'bad' });
    assert.equal(headers.authorization, 'Bearer visiteur');
    if (url === github + '/user') return Response.json({ id: 7 });
    if (url.startsWith(github + '/user/installations')) return Response.json({ installations });
    if (url === github + '/user/repos') {
      return Response.json({ full_name: 'lea/mon-jeu', default_branch: 'main', html_url: 'https://github.com/lea/mon-jeu' }, { status: creation });
    }
    if (url === github + '/repos/lea/mon-jeu/pages') return Response.json({ html_url: 'https://lea.github.io/mon-jeu/' }, { status: pages });
    if (url.startsWith(github + '/repos/lea/mon-jeu/contents/')) return Response.json({}, { status: ecritures.shift() ?? 404 });
    assert.fail(url);
  };
  const handler = createProjectHandler({ env, fetchImpl, attente: 0 });
  const res = () => ({
    setHeader() {}, status(code) { this.code = code; return this; }, json(body) { return { status: this.code, body }; },
    writeHead(code, headers) { this.code = code; this.headers = headers; }, end() { return { status: this.code, headers: this.headers }; },
  });
  return {
    calls,
    post: body => handler({ method: 'POST', body: JSON.stringify(body) }, res()),
    get: url => handler({ method: 'GET', url }, res()),
  };
}

test('création : envoie le visiteur s’autoriser sur GitHub avec son état', async () => {
  const { get } = setup();
  const depart = await get('/api/create-project?state=0123456789abcdef');
  assert.equal(depart.status, 302);
  assert.equal(depart.headers.location, 'https://github.com/login/oauth/authorize?client_id=client&state=0123456789abcdef');
  assert.equal((await get('/api/create-project?state=x')).status, 400);
});

test('création : crée un dépôt privé avec seulement true.md, malgré un accès retardé', async () => {
  const { calls, post } = setup({ ecritures: [404, 201] });
  assert.deepEqual(await post({ ...demande, private: true }), {
    status: 200, body: { ok: true, action: 'created', repo: 'lea/mon-jeu', url: 'https://github.com/lea/mon-jeu' },
  });
  assert.deepEqual(calls.find(call => call.url.endsWith('/user/repos')).body,
    { name: 'mon-jeu', private: true, description: 'Un jeu à plusieurs' });
  assert.equal(Buffer.from(calls.at(-1).body.content, 'base64').toString(), '# true.md');
});

test('création : un dépôt public reçoit une page avec le bouton TRUE, puis GitHub Pages', async () => {
  const { calls, post } = setup();
  const { body } = await post({ ...demande, title: 'Jeu <b>"à deux"</b>', lang: 'en' });
  assert.deepEqual(body, { ok: true, action: 'online', repo: 'lea/mon-jeu',
    url: 'https://github.com/lea/mon-jeu', pageUrl: 'https://lea.github.io/mon-jeu/' });
  assert.equal(calls.find(call => call.url.endsWith('/user/repos')).body.private, false);
  const page = Buffer.from(calls.find(call => call.url.endsWith('/index.html')).body.content, 'base64').toString();
  assert.match(page, /<true-connect repo="lea\/mon-jeu" lang="en" label="Contribute with TRUE Protocol"><\/true-connect>/);
  assert.match(page, /<script src="https:\/\/true-protocol\.vercel\.app\/connect\.js" defer>/);
  assert.doesNotMatch(page, /<b>/);
  assert.deepEqual(calls.at(-1).body, { build_type: 'legacy', source: { branch: 'main', path: '/' } });

  const manuel = (await setup({ pages: 403 }).post(demande)).body;
  assert.equal(manuel.action, 'manual');
  assert.equal(manuel.pageUrl, 'https://github.com/lea/mon-jeu/settings/pages');
  assert.equal((await setup({ ecritures: [201] }).post(demande)).body.action, 'no-page');
});

test('création : distingue installation, droit, nom, autorisation et true.md manquants', async () => {
  const absente = setup({ installations: [{ account: { id: 8 } }] });
  assert.equal((await absente.post(demande)).body.action, 'install');
  assert.ok(!absente.calls.some(call => call.url.endsWith('/user/repos')));
  assert.deepEqual((await setup({ creation: 403 }).post(demande)).body,
    { error: 'creation-forbidden', url: 'https://github.com/settings/installations/1' });
  assert.equal((await setup({ creation: 422 }).post(demande)).body.error, 'name-unavailable');
  assert.equal((await setup({ oauth: false }).post(demande)).status, 401);
  assert.equal((await setup({ ecritures: [] }).post(demande)).body.action, 'incomplete');
  const invalide = setup();
  for (const name of ['../x', 'a/b', '..', 'x.git', '']) assert.equal((await invalide.post({ ...demande, name })).status, 400);
  assert.equal(invalide.calls.length, 0);
});

test('création : la page garde le projet pendant l’autorisation puis l’installation', async () => {
  const script = readFileSync(new URL('../public/true-configurator.js', import.meta.url), 'utf8');
  const storage = new Map();
  const calls = [];
  function render(href, reponse) {
    const element = (state) => ({
      hidden: true, value: '', dataset: { state }, listeners: {},
      addEventListener(name, handler) { this.listeners[name] = handler; }, showModal() { this.open = true; }, close() {},
      children: [], append(...items) { this.children.push(...items); }, replaceChildren(...items) { this.children = items; },
      querySelectorAll() { return this.children.slice(1); }, setAttribute(name, value) { this[name] = value; },
    });
    const ids = new Map();
    const get = id => ids.get(id) ?? ids.set(id, element()).get(id);
    get('cfg-install-app').href = get('new-project-install').href = 'https://github.com/apps/true-vibe-coding/installations/new';
    const listes = {};
    const window = {
      crypto: { randomUUID: () => 'etat-' + calls.length },
      localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) },
      location: { href, assign(url) { this.href = url; } },
      history: { replaceState(_a, _b, url) { window.location.href = url.href; } },
      async fetch(url, { body }) { calls.push([url, JSON.parse(body)]); return Response.json(reponse); },
    };
    const document = { documentElement: { lang: 'fr' }, getElementById: get, querySelectorAll: s => listes[s] ??= s.includes('format') ? [] : (s.includes('step') ? [0, 1, 2, 3].map(step => ({ ...element(), dataset: { step } })) : ['simulated', 'pending', 'install', 'created', 'online'].map(element)),
      createElement: () => element() };
    runInNewContext(script, { window, document, URL, TextEncoder });
    const visible = () => listes['#new-project-status [data-state]'].filter(m => !m.hidden).map(m => m.dataset.state);
    return { window, get, visible };
  }
  const click = { preventDefault() {} };
  storage.set('true.openrouter.persist', 'cle');
  const accueil = render('https://true.example/', { name: 'Page', html: '<i>1</i>', css: '', document: 'isolé' });
  accueil.get('new-project-name').value = 'Mon  Été à deux !';
  accueil.get('new-project-nature').value = 'Un journal';
  accueil.get('new-project-simulate').listeners.click(click);
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(accueil.window.location.href, 'https://true.example/');
  assert.deepEqual(accueil.visible(), ['simulated']);
  assert.deepEqual(calls.map(([url, body]) => [url, body.previous.length]), [0, 1, 2].map(n => ['/api/simulate-project', n]));
  assert.equal(accueil.get('new-project-submit').hidden, false);
  assert.ok(accueil.get('new-project-scene').children.slice(1).every(frame => frame.sandbox === '' && !frame.hidden));
  calls.length = 0;
  accueil.get('new-project-form').listeners.submit(click);
  assert.equal(accueil.window.location.href, 'https://true.example/api/create-project?state=etat-0');

  const retour = render('https://true.example/github/callback?code=un&state=etat-0', { action: 'install' });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(retour.visible(), ['install']);
  assert.equal(retour.window.location.href, 'https://true.example/github/callback');
  assert.equal(retour.get('true-config-modal').open, undefined);
  assert.equal(calls[0][1].name, 'mon-ete-a-deux');
  assert.match(calls[0][1].content, /^# true\.md — Mon Été à deux !/);
  retour.get('new-project-install').listeners.click(click);
  assert.equal(retour.window.location.href, 'https://github.com/apps/true-vibe-coding/installations/new?state=etat-1');

  const fini = render('https://true.example/github/callback?code=deux&installation_id=1&state=etat-1',
    { action: 'online', url: 'https://github.com/lea/mon-ete-a-deux', pageUrl: 'https://lea.github.io/mon-ete-a-deux/' });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(fini.visible(), ['online']);
  assert.equal(fini.get('new-project-page').href, 'https://lea.github.io/mon-ete-a-deux/');
  assert.equal(fini.get('new-project-pages').hidden, true);
  assert.equal(calls[1][1].private, false);
  assert.equal(fini.get('new-project-result').href, 'https://github.com/lea/mon-ete-a-deux');
  assert.equal(calls.length, 2);
});

test('création : les cases cochées deviennent des réglages lisibles par true.md', async () => {
  const { parseDirectives } = await import('../src/directives.js');
  const module = { exports: {} };
  runInNewContext(readFileSync(new URL('../public/true-configurator.js', import.meta.url), 'utf8'), { module });
  const lit = coches => {
    const { images, sources, javascript, sons, apercu } = parseDirectives(module.exports.genereTrueMd('Un essai', 'Essai', coches));
    return [images, Object.keys(sources).filter(s => sources[s]).join(), javascript, sons, apercu];
  };
  assert.deepEqual(lit(undefined), ['oui', 'fichier,camera,ia', true, true, true]);
  assert.deepEqual(lit([]), ['non', '', false, false, false]);
  assert.deepEqual(lit(['camera', 'reinterpretees', 'ia', 'sons']), ['reinterpretees', 'camera', false, false, false]);
  const md = module.exports.genereTrueMd('Un essai', 'Essai', ['ia', 'texte'], ' Moi  chez moi ');
  assert.equal(parseDirectives(md).promptDefaut, 'Moi chez moi');
  assert.equal(parseDirectives(md).texteImages, true);
  assert.equal(parseDirectives(module.exports.genereTrueMd()).texteImages, false);
  assert.deepEqual(lit(['ia', 'javascript', 'apercu']), ['oui', 'ia', true, false, true]);
});

test('installation : l’adresse de l’app suit son nom sur GitHub', async () => {
  const { generateKeyPairSync } = await import('node:crypto');
  const cle = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
  const adresse = async (env, fetchImpl) => {
    const res = { writeHead(code, headers) { this.headers = headers; }, end() {} };
    await createProjectHandler({ env, fetchImpl })({ method: 'GET', url: '/api/create-project?install&state=abc' }, res);
    return res.headers.location;
  };
  assert.equal(await adresse({ TRUE_GITHUB_APP_ID: '7', TRUE_GITHUB_APP_PRIVATE_KEY: cle },
    async () => Response.json({ html_url: 'https://github.com/apps/true-protocol-app' })), 'https://github.com/apps/true-protocol-app/installations/new?state=abc');
  assert.equal(await adresse({}, fetch), 'https://github.com/apps/true-vibe-coding/installations/new?state=abc');
});

test('les choix du testeur deviennent les exemples de true.md', async () => {
  const { parseDirectives } = await import('../src/directives.js');
  const module = { exports: {} };
  runInNewContext(readFileSync(new URL('../public/true-configurator.js', import.meta.url), 'utf8'), { module });
  const md = module.exports.genereTrueMd('Un jardin', 'Jardin', undefined, '', '', [{ demande: 'Un dinosaure\nqui crache du feu', accepte: true }, { demande: 'Un barbare', accepte: false }]);
  assert.deepEqual(parseDirectives(md).exemples, [{ accepte: true, demande: 'Un dinosaure qui crache du feu' }, { accepte: false, demande: 'Un barbare' }]);
  assert.doesNotMatch(module.exports.genereTrueMd('Un jardin', 'Jardin'), /Exemples/);
});

test('création : le projet part sur GitHub sans simulation ni compte OpenRouter', () => {
  const page = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(page, /<button class="button primary" id="new-project-submit" type="submit" data-i18n="createSubmit">/);
  const script = readFileSync(new URL('../public/true-configurator.js', import.meta.url), 'utf8');
  const ids = new Map(), saved = new Map();
  const element = () => ({ hidden: false, value: '', dataset: {}, listeners: {}, addEventListener(name, handler) { this.listeners[name] = handler; },
    querySelectorAll: () => [], setAttribute() {}, replaceChildren() {}, append() {} });
  const get = id => ids.get(id) ?? ids.set(id, element()).get(id);
  const window = {
    crypto: { randomUUID: () => 'etat' }, location: { href: 'https://true.example/', assign(url) { this.href = url; } }, history: { replaceState() {} },
    localStorage: { getItem: () => null, setItem: (k, v) => saved.set(k, v), removeItem() {} }, sessionStorage: { getItem: () => null },
    fetch() { throw new Error('aucun appel attendu'); },
  };
  runInNewContext(script, { window, document: { documentElement: { lang: 'fr' }, getElementById: get, querySelectorAll: () => [], createElement: element }, URL, TextEncoder });
  get('new-project-name').value = 'Héros du monde';
  get('new-project-form').listeners.submit({ preventDefault() {} });
  assert.equal(window.location.href, 'https://true.example/api/create-project?state=etat');
  assert.equal(JSON.parse(saved.get('true_pending_project')).rules.pegi, 7);
});

test('création : PEGI, tolérance et contenus permis sont écrits dans true.md, au plus strict en cas de doute', async () => {
  const { parseDirectives } = await import('../src/directives.js');
  const module = { exports: {} };
  runInNewContext(readFileSync(new URL('../public/true-configurator.js', import.meta.url), 'utf8'), { module });
  const lit = regles => {
    const { pegi, permissivite, drapeaux } = parseDirectives(module.exports.genereTrueMd('Un essai', 'Essai', undefined, '', '', [], regles));
    return [pegi, permissivite, drapeaux.violence, Object.keys(drapeaux).filter(nom => nom !== 'violence' && drapeaux[nom]).join()];
  };
  const page = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const cases = [...new Set([...page.matchAll(/data-flag="(\w+)"/g)].map(([, nom]) => nom))];
  assert.equal(cases.length, 6);
  assert.deepEqual(lit({ pegi: '18', permissivite: 'YOLO', violence: 'oui', permis: cases }), [18, 'yolo', true, 'grossierete,peur,sexualisation,pornographie,drogues,jeux_argent']);
  assert.deepEqual(lit({ pegi: 12, permissivite: 'Modéré', violence: 'cartoon', permis: ['peur', 'pornographie', 'discrimination'] }), [12, 'modere', 'cartoon', 'peur']);
  assert.deepEqual(lit({ pegi: 99, permissivite: 'Tout', violence: '?', permis: 'peur' }), [7, 'strict', false, '']);
});
