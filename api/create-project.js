import { echangeCode, github, json, send } from './install-true-md.js';
import { ficheApp } from '../src/githubapp.js';
import { pageDepart } from '../src/starter-page.js';

const envKeys = ['TRUE_GITHUB_APP_CLIENT_ID', 'TRUE_GITHUB_APP_CLIENT_SECRET'];
const nomValide = nom => typeof nom === 'string' && /^[\w.-]{1,100}$/.test(nom)
  && !/^\.{1,2}$/.test(nom) && !/\.git$/i.test(nom);

async function installationPersonnelle(fetchImpl, token) {
  const { id } = await json(await github(fetchImpl, token, '/user'));
  for (let page = 1; ; page++) {
    const { installations } = await json(await github(fetchImpl, token, '/user/installations?per_page=100&page=' + page));
    const trouvee = installations.find(item => item.account?.id === id);
    if (trouvee || installations.length < 100) return trouvee;
  }
}

// L'accès de l'app au dépôt qu'elle vient de créer peut arriver avec un léger retard.
async function ajouteFichier({ fetchImpl, token, repo, attente }, chemin, contenu) {
  for (let essai = 0; essai < 4; essai++) {
    if (essai) await new Promise(resolve => setTimeout(resolve, attente * essai));
    try {
      const response = await github(fetchImpl, token, '/repos/' + repo.full_name + '/contents/' + chemin, 'PUT', {
        message: `Add ${chemin} (TRUE Protocol)`, content: Buffer.from(contenu).toString('base64'),
      });
      if (response.ok) return true;
    } catch {}
  }
  return false;
}

async function publiePage(acces, page) {
  const { fetchImpl, token, repo } = acces;
  // .nojekyll : GitHub sert les fichiers tels quels, sans interpréter leur contenu.
  if (!await ajouteFichier(acces, '.nojekyll', '\n') || !await ajouteFichier(acces, 'index.html', page)) {
    return { action: 'no-page' };
  }
  try {
    const response = await github(fetchImpl, token, '/repos/' + repo.full_name + '/pages', 'POST', {
      build_type: 'legacy', source: { branch: repo.default_branch, path: '/' },
    });
    if (response.ok) return { action: 'online', pageUrl: (await response.json()).html_url };
  } catch {}
  return { action: 'manual', pageUrl: repo.html_url + '/settings/pages' };
}

export function createProjectHandler({ fetchImpl = fetch, env = process.env, attente = 700 } = {}) {
  return async function handler(req, res) {
    if (!['GET', 'POST'].includes(req.method)) return send(res, 405, { error: 'method-not-allowed' });
    if (req.method === 'GET' && new URL(req.url, 'https://true.local').searchParams.has('install')) {
      const { searchParams } = new URL(req.url, 'https://true.local');
      const fiche = await ficheApp({ fetchImpl, env }).catch(() => null);
      const location = new URL((fiche?.url ?? 'https://github.com/apps/true-vibe-coding') + '/installations/new');
      const state = searchParams.get('state');
      if (state) location.searchParams.set('state', state);
      res.writeHead(302, { location: location.href, 'cache-control': 'no-store' });
      return res.end();
    }
    const missing = envKeys.filter(key => !env[key]);
    if (missing.length) return send(res, 503, { error: 'missing-configuration', missing });
    const [clientId, secret] = envKeys.map(key => env[key]);

    if (req.method === 'GET') {
      const state = new URL(req.url, 'https://true.local').searchParams.get('state') || '';
      if (!/^[\w-]{16,64}$/.test(state)) return send(res, 400, { error: 'invalid-request' });
      const location = new URL('https://github.com/login/oauth/authorize');
      location.search = new URLSearchParams({ client_id: clientId, state });
      res.writeHead(302, { location: location.href, 'cache-control': 'no-store' });
      return res.end();
    }

    let body;
    try { body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch {}
    const { code, name, title = name, description = '', content, lang, private: prive = false } = body || {};
    if (typeof code !== 'string' || !code) return send(res, 401, { error: 'authorization-required' });
    if (!nomValide(name) || typeof title !== 'string' || title.length > 100
      || typeof prive !== 'boolean' || typeof description !== 'string' || typeof content !== 'string'
      || !content.trim() || Buffer.byteLength(content) > 64 * 1024) return send(res, 400, { error: 'invalid-request' });

    try {
      const token = await echangeCode({ fetchImpl, clientId, secret, code });
      if (!token) return send(res, 401, { error: 'invalid-oauth-code' });
      const installation = await installationPersonnelle(fetchImpl, token);
      if (!installation) return send(res, 200, { ok: false, action: 'install' });

      const resume = description.replace(/[\p{Cc}\s]+/gu, ' ').trim().slice(0, 350);
      const creation = await github(fetchImpl, token, '/user/repos', 'POST', {
        name, private: prive, description: resume,
      });
      if ([403, 404].includes(creation.status)) {
        return send(res, 403, { error: 'creation-forbidden', url: installation.html_url });
      }
      if (creation.status === 422) return send(res, 409, { error: 'name-unavailable' });
      const repo = await json(creation);
      const acces = { fetchImpl, token, repo, attente };
      const resultat = { ok: true, repo: repo.full_name, url: repo.html_url };
      if (!await ajouteFichier(acces, 'true.md', content)) {
        return send(res, 200, { ...resultat, ok: false, action: 'incomplete' });
      }
      if (prive) return send(res, 200, { ...resultat, action: 'created' });
      const page = pageDepart({ titre: title, description: resume, repo: repo.full_name, langue: lang });
      return send(res, 200, { ...resultat, ...await publiePage(acces, page) });
    } catch {
      return send(res, 502, { error: 'github-create-failed' });
    }
  };
}

export default createProjectHandler();
