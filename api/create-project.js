import { echangeCode, github, json, send } from './install-true-md.js';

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
async function ajouteTrueMd({ fetchImpl, token, repo, content, attente }) {
  for (let essai = 0; essai < 4; essai++) {
    if (essai) await new Promise(resolve => setTimeout(resolve, attente * essai));
    try {
      const response = await github(fetchImpl, token, '/repos/' + repo.full_name + '/contents/true.md', 'PUT', {
        message: 'Add true.md (TRUE Protocol)', content: Buffer.from(content).toString('base64'),
      });
      if (response.ok) return true;
    } catch {}
  }
  return false;
}

export function createProjectHandler({ fetchImpl = fetch, env = process.env, attente = 700 } = {}) {
  return async function handler(req, res) {
    if (!['GET', 'POST'].includes(req.method)) return send(res, 405, { error: 'method-not-allowed' });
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
    const { code, name, description = '', content } = body || {};
    if (typeof code !== 'string' || !code) return send(res, 401, { error: 'authorization-required' });
    if (!nomValide(name) || typeof description !== 'string' || typeof content !== 'string'
      || !content.trim() || Buffer.byteLength(content) > 64 * 1024) return send(res, 400, { error: 'invalid-request' });

    try {
      const token = await echangeCode({ fetchImpl, clientId, secret, code });
      if (!token) return send(res, 401, { error: 'invalid-oauth-code' });
      const installation = await installationPersonnelle(fetchImpl, token);
      if (!installation) return send(res, 200, { ok: false, action: 'install' });

      const creation = await github(fetchImpl, token, '/user/repos', 'POST', {
        name, private: false,
        description: description.replace(/[\p{Cc}\s]+/gu, ' ').trim().slice(0, 350),
      });
      if ([403, 404].includes(creation.status)) {
        return send(res, 403, { error: 'creation-forbidden', url: installation.html_url });
      }
      if (creation.status === 422) return send(res, 409, { error: 'name-unavailable' });
      const repo = await json(creation);
      const complet = await ajouteTrueMd({ fetchImpl, token, repo, content, attente });
      return send(res, 200, { ok: complet, action: complet ? 'created' : 'incomplete', repo: repo.full_name, url: repo.html_url });
    } catch {
      return send(res, 502, { error: 'github-create-failed' });
    }
  };
}

export default createProjectHandler();
