// GitHub App : signature d'un JWT, échange contre un jeton d'installation, cache mémoire.
// Aucun jeton longue durée n'est stocké : la seule clé est celle de l'app, et les jetons
// d'installation expirent au bout d'une heure.

import { createSign } from 'node:crypto';

const API = 'https://api.github.com';

function base64url(entree) {
  return Buffer.from(entree).toString('base64')
    .replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

// Un PEM vit souvent dans une variable d'environnement avec des \n échappés.
export function normaliseCle(cle) {
  if (!cle) return '';
  return String(cle).includes('\\n') ? String(cle).replace(/\\n/g, '\n') : String(cle);
}

// JWT RS256 exigé par GitHub. Durée max 10 minutes, on vise 9 par sécurité.
export function creeJwt({ appId, clePrivee, maintenant = Math.floor(Date.now() / 1000), duree = 540 }) {
  if (!appId) throw new Error('App ID GitHub manquant');
  const pem = normaliseCle(clePrivee);
  if (!pem.includes('BEGIN')) throw new Error('Clé privée de l’app GitHub invalide');

  const entete = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const charge = base64url(JSON.stringify({
    iat: maintenant - 60,          // marge pour les horloges décalées
    exp: maintenant + duree,
    iss: String(appId),
  }));
  const aSigner = `${entete}.${charge}`;
  const signature = createSign('RSA-SHA256').update(aSigner).sign(pem);
  return `${aSigner}.${base64url(signature)}`;
}

async function appelJwt(jwt, chemin, fetchImpl = fetch, { methode = 'GET', corps = {} } = {}) {
  const reponse = await fetchImpl(`${API}${chemin}`, {
    method: methode,
    headers: {
      authorization: `Bearer ${jwt}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'true-protocol',
      ...(methode === 'POST' ? { 'content-type': 'application/json' } : {}),
    },
    ...(methode === 'POST' ? { body: JSON.stringify(corps) } : {}),
  });
  const texte = await reponse.text();
  let donnees = {};
  try { donnees = texte ? JSON.parse(texte) : {}; } catch (error) { donnees = { raw: texte }; }
  if (!reponse.ok) {
    const erreur = new Error(`GitHub ${chemin} -> ${reponse.status} ${donnees.message || ''}`.trim());
    erreur.status = reponse.status;
    throw erreur;
  }
  return donnees;
}

// Cache par dépôt : un jeton d'installation vaut une heure, inutile d'en redemander un
// à chaque contribution. On renouvelle 5 minutes avant l'expiration.
const cache = new Map();
const MARGE_MS = 5 * 60 * 1000;

export function videCache() {
  cache.clear();
  visibilites.clear();
}

async function demandeJeton(jwt, installationId, fetchImpl, corps) {
  const jeton = await appelJwt(jwt, `/app/installations/${installationId}/access_tokens`, fetchImpl, { methode: 'POST', corps });
  if (!jeton.token) throw new Error('Jeton d’installation absent de la réponse GitHub');
  return jeton;
}

export async function jetonPourInstallation({ appId, clePrivee, installationId, repoId, fetchImpl = fetch }) {
  const jwt = creeJwt({ appId, clePrivee });
  const { token } = await demandeJeton(jwt, installationId, fetchImpl, { repository_ids: [repoId] });
  return token;
}

export async function jetonInstallation({
  appId, clePrivee, repo, fetchImpl = fetch, maintenant = Date.now(), exige,
} = {}) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo || '')) throw new Error('Dépôt cible invalide');
  const enCache = cache.get(repo);
  // Un jeton garde les droits de sa création : s'il en manque un, il est redemandé, une fois par minute au plus.
  const suffisant = !exige || enCache?.permissions?.[exige] === 'write' || maintenant - enCache?.cree < 60_000;
  if (enCache && suffisant && enCache.expire > maintenant + MARGE_MS) return enCache.jeton;

  const jwt = creeJwt({ appId, clePrivee, maintenant: Math.floor(maintenant / 1000) });
  const installation = await appelJwt(jwt, `/repos/${repo}/installation`, fetchImpl);
  if (!installation.id) throw new Error(`Aucune installation de l’app sur ${repo}`);

  const jeton = await demandeJeton(jwt, installation.id, fetchImpl);

  const expiration = jeton.expires_at ? Date.parse(jeton.expires_at) : maintenant + 60 * 60 * 1000;
  cache.set(repo, { jeton: jeton.token, expire: expiration, permissions: jeton.permissions, cree: maintenant });
  return jeton.token;
}

// Tous les dépôts publics où l'app est installée, avec le jeton de leur installation.
export async function depotsPublics({ fetchImpl = fetch, env = process.env } = {}) {
  const jwt = creeJwt({ appId: env.TRUE_GITHUB_APP_ID, clePrivee: env.TRUE_GITHUB_APP_PRIVATE_KEY });
  const pages = async (jeton, chemin, lit) => {
    const tout = [];
    for (let page = 1; page <= 10; page++) {
      const lot = lit(await appelJwt(jeton, `${chemin}?per_page=100&page=${page}`, fetchImpl));
      tout.push(...lot);
      if (lot.length < 100) break;
    }
    return tout;
  };
  const installations = (await pages(jwt, '/app/installations', lot => lot)).filter(i => !i.suspended_at);
  const depots = [];
  for (let i = 0; i < installations.length; i += 10) {
    depots.push(...await Promise.all(installations.slice(i, i + 10).map(async ({ id }) => {
      // Une installation retirée entre-temps ne doit pas vider la liste.
      try {
        const { token } = await demandeJeton(jwt, id, fetchImpl);
        const trouves = await pages(token, '/installation/repositories', lot => lot.repositories);
        return trouves.filter(d => !d.private && !d.archived && !d.disabled).map(depot => ({ depot, jeton: token }));
      } catch { return []; }
    })));
  }
  return depots.flat();
}

// L'adresse de l'app change avec son nom : elle est lue sur GitHub plutôt qu'écrite dans le site.
export async function ficheApp({ fetchImpl = fetch, env = process.env } = {}) {
  const { html_url: url, permissions } = await appelJwt(
    creeJwt({ appId: env.TRUE_GITHUB_APP_ID, clePrivee: env.TRUE_GITHUB_APP_PRIVATE_KEY }), '/app', fetchImpl);
  return { url, permissions };
}

// Le contenu d'un dépôt privé n'est jamais montré à un visiteur ; sans réponse sûre de GitHub, il est traité comme privé.
const visibilites = new Map();
export async function depotPrive(repo, jeton, { fetchImpl = fetch, maintenant = Date.now() } = {}) {
  if (!jeton) return false;
  const connue = visibilites.get(repo);
  if (connue?.expire > maintenant) return connue.prive;
  let prive = true;
  try {
    prive = (await appelJwt(jeton, `/repos/${repo}`, fetchImpl)).private !== false;
    visibilites.set(repo, { prive, expire: maintenant + 60_000 });
  } catch { /* privé par défaut */ }
  return prive;
}

// Choisit la voie d'authentification disponible : app installable d'abord, jeton fixe ensuite.
export async function jetonPour(repo, { fetchImpl = fetch, env = process.env, exige } = {}) {
  const appId = env.TRUE_GITHUB_APP_ID;
  const clePrivee = env.TRUE_GITHUB_APP_PRIVATE_KEY;
  if (appId && clePrivee) {
    const jeton = await jetonInstallation({ appId, clePrivee, repo, fetchImpl, exige });
    return { jeton, voie: 'app', permissions: cache.get(repo)?.permissions };
  }
  if (env.TRUE_GITHUB_WORK_TOKEN) {
    return { jeton: env.TRUE_GITHUB_WORK_TOKEN, voie: 'jeton-fixe' };
  }
  return { jeton: '', voie: null };
}