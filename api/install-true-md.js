import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { DRAPEAUX_CONTENU, lisReglages, modifieReglages, NIVEAUX_PEGI } from '../src/directives.js';
import { jetonPourInstallation } from '../src/githubapp.js';

const api = 'https://api.github.com';
const envKeys = ['TRUE_GITHUB_APP_CLIENT_ID', 'TRUE_GITHUB_APP_CLIENT_SECRET',
  'TRUE_GITHUB_APP_ID', 'TRUE_GITHUB_APP_PRIVATE_KEY'];
const integerId = value => Number.isSafeInteger(value) && value > 0;
const validRepo = value => typeof value === 'string' && /^[\w.-]+\/[\w.-]+$/.test(value)
  && !value.split('/').some(part => part === '.' || part === '..');
const digest = content => createHash('sha256').update(content).digest('base64url');
const sign = (payload, secret) => createHmac('sha256', secret).update('true-install-v1.').update(payload).digest();

const flags = DRAPEAUX_CONTENU.map(({ id }) => id).filter(id => id !== 'discrimination');
const validSettings = value => Boolean(value) && typeof value === 'object'
  && NIVEAUX_PEGI.includes(value.pegi) && ['strict', 'modere', 'yolo'].includes(value.permissivite)
  && typeof value.liste === 'boolean'
  && flags.every(id => typeof value[id] === 'boolean' || (id === 'violence' && value[id] === 'cartoon'))
  && (value.pornographie !== true || value.pegi === 18);
const pickSettings = value => Object.fromEntries(['pegi', 'permissivite', 'liste', ...flags].map(id => [id, value[id]]));

function createSession(installation_id, repos, content, secret, minutes = 5) {
  const payload = Buffer.from(JSON.stringify({
    installation_id, repos, exp: Date.now() + minutes * 60 * 1000, contentDigest: digest(content),
  })).toString('base64url');
  return payload + '.' + sign(payload, secret).toString('base64url');
}

function readSession(token, content, secret) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const [payload, encodedSignature] = token.split('.');
  const signature = Buffer.from(encodedSignature, 'base64url');
  if (!timingSafeEqual(signature, sign(payload, secret))) return null;
  const session = JSON.parse(Buffer.from(payload, 'base64url').toString());
  return session.exp > Date.now() && session.contentDigest === digest(content) ? session : null;
}

export function send(res, status, value) {
  res.setHeader('cache-control', 'no-store');
  if (typeof res.status === 'function') return res.status(status).json(value);
  res.writeHead(status, { 'content-type': 'application/json' });
  return res.end(JSON.stringify(value));
}

export function github(fetchImpl, token, path, method = 'GET', body) {
  return fetchImpl(api + path, {
    method,
    headers: {
      authorization: 'Bearer ' + token,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'true-protocol',
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

export async function json(response) {
  if (!response.ok) throw new Error('GitHub API error');
  return response.json();
}

export async function echangeCode({ fetchImpl, clientId, secret, code }) {
  const exchange = await fetchImpl('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json' },
    body: JSON.stringify({ client_id: clientId, client_secret: secret, code }),
  });
  const { access_token: token } = exchange.ok ? await exchange.json() : {};
  return typeof token === 'string' && token ? token : null;
}

async function writeFile({ fetchImpl, appId, clePrivee, installationId, target, content, settings, sha }) {
  const token = await jetonPourInstallation({ appId, clePrivee, installationId, repoId: target.id, fetchImpl });
  const request = (...args) => github(fetchImpl, token, ...args);
  const base = '/repos/' + target.name;
  const repo = await json(await request(base));
  if (repo.id !== target.id || !repo.default_branch) throw new Error('GitHub repository changed');

  const filePath = base + '/contents/true.md';
  const response = await request(filePath + '?ref=' + encodeURIComponent(repo.default_branch));
  const encoded = Buffer.from(content).toString('base64');
  if (response.status === 404) {
    const file = await json(await request(filePath, 'PUT', {
      message: 'Add true.md (TRUE Protocol)', content: encoded, branch: repo.default_branch,
    }));
    return { ok: true, action: 'created', repo: target.name, url: file.content.html_url };
  }

  const previous = await json(response);
  if (previous.type !== 'file' || !previous.sha) throw new Error('true.md is not a file');
  if (previous.encoding !== 'base64' || typeof previous.content !== 'string') throw new Error('true.md is unreadable');
  const current = Buffer.from(previous.content, 'base64').toString('utf8');
  if (!settings || sha !== previous.sha) {
    return { ok: true, needsEdit: true, repo: target.name, sha: previous.sha, settings: pickSettings(lisReglages(current)) };
  }
  const updated = modifieReglages(current, pickSettings(settings));
  if (updated === current) return { ok: true, action: 'unchanged', repo: target.name, url: previous.html_url };
  const defaultRef = await json(await request(base + '/git/ref/heads/' + repo.default_branch.split('/').map(encodeURIComponent).join('/')));
  const branch = 'true/update-true-md-' + Date.now() + '-' + randomUUID().slice(0, 8);
  await json(await request(base + '/git/refs', 'POST', { ref: 'refs/heads/' + branch, sha: defaultRef.object.sha }));
  await json(await request(filePath, 'PUT', {
    message: 'Update true.md (TRUE Protocol)', content: Buffer.from(updated).toString('base64'), sha: previous.sha, branch,
  }));
  const pr = await json(await request(base + '/pulls', 'POST', {
    title: 'Update true.md (TRUE Protocol)', head: branch, base: repo.default_branch,
  }));
  return { ok: true, action: 'pr', repo: target.name, prUrl: pr.html_url };
}

export function createInstallHandler({ fetchImpl = fetch, env = process.env } = {}) {
  return async function handler(req, res) {
    if (req.method !== 'POST') return send(res, 405, { error: 'method-not-allowed' });
    const missing = envKeys.filter(key => !env[key]);
    if (missing.length) return send(res, 503, { error: 'missing-configuration', missing });
    const [clientId, secret, appId, clePrivee] = envKeys.map(key => env[key]);
    let body;
    try { body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch {}
    const { code, installToken, installation_id, content, repo, settings, sha } = body || {};
    if (!code && !installToken) return send(res, 401, { error: 'authorization-required' });
    if (typeof content !== 'string' || !content.trim() || Buffer.byteLength(content) > 64 * 1024
      || (repo !== undefined && !validRepo(repo))
      || (settings !== undefined && (!installToken || !validSettings(settings) || typeof sha !== 'string'))) return send(res, 400, { error: 'invalid-request' });

    try {
      let installationId;
      let repos;
      if (installToken) {
        const session = readSession(installToken, content, secret);
        if (!session) return send(res, 401, { error: 'invalid-install-token' });
        if (!repo || (installation_id !== undefined && String(installation_id) !== String(session.installation_id))) {
          return send(res, 400, { error: 'invalid-request' });
        }
        installationId = session.installation_id;
        repos = session.repos;
      } else {
        installationId = Number(installation_id);
        if (!integerId(installationId) || !/^\d+$/.test(String(installation_id)) || typeof code !== 'string') {
          return send(res, 400, { error: 'invalid-request' });
        }
        const userToken = await echangeCode({ fetchImpl, clientId, secret, code });
        if (!userToken) return send(res, 401, { error: 'invalid-oauth-code' });

        repos = [];
        for (let page = 1; ; page++) {
          const response = await github(fetchImpl, userToken, '/user/installations/' + installationId + '/repositories?per_page=100&page=' + page);
          if ([401, 403, 404].includes(response.status)) return send(res, 403, { error: 'installation-forbidden' });
          const { repositories } = await json(response);
          for (const item of repositories) {
            if (item.permissions?.push === true && validRepo(item.full_name) && integerId(item.id)) {
              repos.push({ name: item.full_name, id: item.id });
            }
          }
          if (repositories.length < 100) break;
        }
        if (!repos.length) return send(res, 403, { error: 'no-writable-repositories' });
        if (!repo && repos.length > 1) {
          return send(res, 200, { ok: true, needsRepoSelection: true, repositories: repos.map(item => item.name),
            installToken: createSession(installationId, repos, content, secret) });
        }
      }

      const target = repo ? repos.find(item => item.name === repo) : repos[0];
      if (!target) return send(res, 403, { error: 'repository-forbidden' });
      const result = await writeFile({ fetchImpl, appId, clePrivee, installationId, target, content, settings, sha });
      if (result.needsEdit) result.installToken = createSession(installationId, [target], content, secret, 30);
      return send(res, 200, result);
    } catch {
      return send(res, 502, { error: 'github-install-failed' });
    }
  };
}

export default createInstallHandler();
