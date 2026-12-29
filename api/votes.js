import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import { garde, oublie } from '../src/cache.js';
import { demoContent, demos, fetchPublicArchive, projectRules } from './demo-content.js';
import { echangeCode, github, json, send } from './install-true-md.js';
import { voteItems } from '../public/demos/vote-items.js';
import { ficheApp, jetonPour } from '../src/githubapp.js';
import { createAnnuaire } from '../src/annuaire.js';
import { Refus, createDemandes } from '../src/demandes.js';
import { normaliseRepoGithub, projetPour } from '../src/projects.js';
import { inscrisScore, litScores } from '../src/scores.js';
import { avance, melange, nouvellePartie, repond, sallesDuDonjon } from '../public/demos/donjon/salle.js';

// Un vote est un 👍 GitHub sur une issue ouverte par l'app TRUE pour chaque élément : aucune base de données.
const TITRE = /^TRUE vote · ((?:depart|ajout)\/[\w,-]{1,120})$/;
const SESSION = 'true_vote';
const ATTENTE = 'true_vote_state';
const HUIT_HEURES = 8 * 60 * 60;
const DONJON = 'donjon';
const SCORE = 'score';

const cle = secret => createHash('sha256').update('true-votes-v1.').update(secret).digest();

export function scelle(valeur, secret, duree) {
  const iv = randomBytes(12);
  const chiffre = createCipheriv('aes-256-gcm', cle(secret), iv);
  const texte = Buffer.concat([chiffre.update(JSON.stringify({ valeur, exp: Date.now() + duree * 1000 })), chiffre.final()]);
  return Buffer.concat([iv, chiffre.getAuthTag(), texte]).toString('base64url');
}

export function descelle(jeton, secret) {
  try {
    const brut = Buffer.from(jeton, 'base64url');
    const dechiffre = createDecipheriv('aes-256-gcm', cle(secret), brut.subarray(0, 12), { authTagLength: 16 });
    dechiffre.setAuthTag(brut.subarray(12, 28));
    const { valeur, exp } = JSON.parse(Buffer.concat([dechiffre.update(brut.subarray(28)), dechiffre.final()]));
    return exp > Date.now() ? valeur : null;
  } catch { return null; }
}

const cookies = req => Object.fromEntries(String(req.headers?.cookie ?? '').split(/;\s*/).map(c => {
  const i = c.indexOf('=');
  return [c.slice(0, i), c.slice(i + 1)];
}));
const cookie = (nom, valeur, chemin, duree) =>
  `${nom}=${valeur}; Path=${chemin}; Max-Age=${duree}; HttpOnly; Secure; SameSite=Lax`;

async function urnes(appel, repo) {
  const trouvees = new Map();
  for (let page = 1; page <= 10; page++) {
    const issues = await json(await appel(`/repos/${repo}/issues?state=all&sort=created&direction=asc&per_page=100&page=${page}`));
    for (const issue of issues) {
      const id = TITRE.exec(issue.title)?.[1];
      // Seule l'app ouvre les urnes : une issue au même titre créée par un visiteur est ignorée.
      if (id && issue.user?.type === 'Bot' && !issue.pull_request && !trouvees.has(id)) {
        trouvees.set(id, { numero: issue.number, votes: issue.reactions?.['+1'] ?? 0 });
      }
    }
    if (issues.length < 100) break;
  }
  return trouvees;
}

export function createVotesHandler({ fetchImpl = fetch, env = process.env, archive = fetchPublicArchive } = {}) {
  const lit = async (demo) => {
    const repo = `trigorstudio/true-preview-${demo}`;
    const contenu = await archive(repo);
    return { repo, ouvert: projectRules(contenu)?.votes !== false,
      ids: new Set(voteItems(demo, demoContent(contenu, repo)).map(item => item.id)) };
  };
  const appelApp = async (repo) => {
    const { jeton, permissions } = await jetonPour(repo, { fetchImpl, env, exige: 'issues' });
    if (!jeton) throw new Refus(503, 'votes-unavailable');
    if (permissions && permissions.issues !== 'write') {
      const app = await ficheApp({ fetchImpl, env }).catch(() => null);
      throw new Refus(503, 'issues-permission', app?.permissions?.issues === 'write' ? 'installation' : 'app');
    }
    return (...args) => github(fetchImpl, jeton, ...args);
  };

  const demandes = createDemandes({ fetchImpl, appelApp, scelle, descelle, nouvelId: randomUUID });
  const annuaire = createAnnuaire({ fetchImpl, env, github, json, appelApp });
  const depotDe = (projet) => {
    const repo = projetPour(projet)?.repo ?? normaliseRepoGithub(projet);
    if (!repo) throw new Refus(400, 'unknown-project');
    return repo;
  };

  async function vote({ demo, item, value, token }) {
    const { repo, ouvert, ids } = await lit(demo);
    if (!ouvert) throw new Refus(403, 'votes-closed');
    if (!ids.has(item)) throw new Refus(404, 'unknown-item');
    const app = await appelApp(repo);
    let urne = (await urnes(app, repo)).get(item);
    if (!urne) {
      if (!value) return { item, value: false, votes: 0 };
      const creation = await app(`/repos/${repo}/issues`, 'POST', {
        title: `TRUE vote · ${item}`,
        body: 'Votes TRUE Protocol : chaque 👍 sur ce message compte pour un vote.',
      });
      if ([403, 404, 410].includes(creation.status)) throw new Refus(503, 'issues-permission');
      const { number } = await json(creation);
      // Deux premiers votes simultanés peuvent ouvrir deux urnes : la plus ancienne compte.
      urne = (await urnes(app, repo)).get(item) ?? { numero: number, votes: 0 };
    }
    const chemin = `/repos/${repo}/issues/${urne.numero}/reactions`;
    const reaction = await github(fetchImpl, token, chemin, 'POST', { content: '+1' });
    if (reaction.status === 401) throw new Refus(401, 'login-required');
    if ([403, 404].includes(reaction.status)) throw new Refus(503, 'issues-permission');
    const { id } = await json(reaction);
    const nouveau = reaction.status === 201;
    if (value && nouveau) await oublie('votes', repo);
    if (value) return { item, value, votes: urne.votes + (nouveau ? 1 : 0) };
    const retrait = await github(fetchImpl, token, `${chemin}/${id}`, 'DELETE');
    if (!retrait.ok) throw new Error('GitHub API error');
    await oublie('votes', repo);
    return { item, value, votes: urne.votes - (nouveau ? 0 : 1) };
  }

  async function donjon() {
    const repo = `trigorstudio/true-preview-${DONJON}`;
    const contenu = await archive(repo);
    if (projectRules(contenu)?.votes === false) throw new Refus(403, 'votes-closed');
    return { repo, salles: sallesDuDonjon(demoContent(contenu, repo, { reponses: true })) };
  }

  // Le serveur tire l'ordre, garde l'heure de départ et juge chaque choix : le navigateur n'envoie jamais un score.
  const ticket = (partie, secret) => scelle({ type: 'partie', ...partie }, secret, HUIT_HEURES);
  async function choisit({ partie: jeton, choix }, secret) {
    const partie = descelle(String(jeton), secret);
    if (partie?.type !== 'partie') throw new Refus(400, 'invalid-request');
    const salle = (await donjon()).salles.find(s => s.id === partie.ordre[partie.i]);
    if (!salle) throw new Refus(404, 'unknown-item');
    if (!Number.isInteger(choix) || !salle.choix[choix]) throw new Refus(400, 'invalid-request');
    const juste = choix === salle.bonne;
    const jugee = repond(partie, juste);
    const suite = juste ? avance(jugee) : jugee;
    const fini = suite.phase !== 'enigme';
    const temps = Math.max(0, Date.now() - partie.debut);
    return {
      juste, suite: salle.choix[choix].suite, franchies: suite.franchies,
      ...(!fini && { partie: ticket(suite, secret) }),
      ...(fini && { temps }),
      ...(fini && suite.franchies > 0 && { resultat: scelle({ type: 'resultat', score: suite.franchies, temps }, secret, HUIT_HEURES) }),
    };
  }

  async function inscrit(resultat, secret, token) {
    const gagne = descelle(String(resultat), secret);
    if (gagne?.type !== 'resultat' || !(gagne.score > 0)) throw new Refus(400, 'invalid-request');
    if (!token) throw new Refus(401, 'login-required');
    const profil = await github(fetchImpl, token, '/user');
    if (profil.status === 401) throw new Refus(401, 'login-required');
    const { login } = await json(profil);
    const { repo } = await donjon();
    return { joueur: login, scores: await inscrisScore(await appelApp(repo), repo, { joueur: login, score: gagne.score, temps: gagne.temps }) };
  }

  const refuse = (res, erreur) => erreur instanceof Refus
    ? send(res, erreur.status, { error: erreur.code, missing: erreur.detail })
    : send(res, 502, { error: 'github-vote-failed' });

  return async function handler(req, res) {
    const url = new URL(req.url, 'https://true.local');
    const p = url.searchParams;
    const clientId = env.TRUE_GITHUB_APP_CLIENT_ID;
    const secret = env.TRUE_GITHUB_APP_CLIENT_SECRET;
    const va = (location, ...jetons) => {
      res.setHeader('set-cookie', jetons);
      res.writeHead(302, { location, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
      return res.end();
    };

    if (req.method === 'GET' && p.has('state')) {
      if (!clientId || !secret) return send(res, 503, { error: 'votes-unavailable' });
      const nonce = descelle(p.get('state').replace(/^vote\./, ''), secret);
      const attendu = descelle(cookies(req)[ATTENTE], secret);
      if (!nonce || !attendu || nonce !== attendu.nonce) return va('/demos/', cookie(ATTENTE, '', '/', 0));
      const { demo, item, lang } = attendu;
      if (attendu.appli) {
        const token = p.get('code') ? await echangeCode({ fetchImpl, clientId, secret, code: p.get('code') }).catch(() => null) : null;
        return va(`/app/?${new URLSearchParams({ lang })}`, cookie(ATTENTE, '', '/', 0),
          ...(token ? [cookie(SESSION, scelle(token, secret, HUIT_HEURES), '/api/votes', HUIT_HEURES)] : []));
      }
      if (attendu.fenetre) {
        const token = p.get('code') ? await echangeCode({ fetchImpl, clientId, secret, code: p.get('code') }).catch(() => null) : null;
        return va(`/github-connecte.html?${new URLSearchParams({ lang, ok: token ? 1 : 0 })}`, cookie(ATTENTE, '', '/', 0),
          ...(token ? [cookie(SESSION, scelle(token, secret, HUIT_HEURES), '/api/votes', HUIT_HEURES)] : []));
      }
      const retour = suite => `/demos/${demo}?${new URLSearchParams({ lang, ...suite })}`;
      const fini = cookie(ATTENTE, '', '/', 0);
      if (!p.get('code')) return va(retour({}), fini);
      try {
        const token = await echangeCode({ fetchImpl, clientId, secret, code: p.get('code') });
        if (!token) return va(retour({ 'vote-error': 'login-required' }), fini);
        const session = cookie(SESSION, scelle(token, secret, HUIT_HEURES), '/api/votes', HUIT_HEURES);
        if (item === SCORE) return va(retour({ score: 'connecte' }), fini, session);
        try {
          await vote({ demo, item, value: true, token });
          return va(retour({ voted: item }), fini, session);
        } catch (erreur) {
          return va(retour({ 'vote-error': erreur.code ?? 'github-vote-failed' }), fini, session);
        }
      } catch { return va(retour({ 'vote-error': 'github-vote-failed' }), fini); }
    }

    if (req.method === 'GET' && p.has('login')) {
      const [demo, item, lang] = [p.get('login'), p.get('item'), p.get('lang')];
      const fenetre = demo === 'fenetre', appli = demo === 'appli';
      if (!fenetre && !appli && (!demos.has(demo) || !(TITRE.test(`TRUE vote · ${item}`) || (demo === DONJON && item === SCORE)))) return send(res, 400, { error: 'invalid-request' });
      if (!clientId || !secret) return send(res, 503, { error: 'votes-unavailable' });
      const nonce = randomBytes(16).toString('base64url');
      const attente = { nonce, ...(fenetre ? { fenetre } : appli ? { appli } : { demo, item }), lang: /^[a-z]{2}$/.test(lang) ? lang : 'fr' };
      const depart = new URL('https://github.com/login/oauth/authorize');
      depart.search = new URLSearchParams({ client_id: clientId, state: `vote.${scelle(nonce, secret, 600)}` });
      return va(depart.href, cookie(ATTENTE, scelle(attente, secret, 600), '/', 600));
    }

    if (req.method === 'GET' && p.has('partie')) {
      try {
        if (!secret) throw new Refus(503, 'votes-unavailable');
        const ordre = melange((await donjon()).salles.map(s => s.id));
        return send(res, 200, { ordre, partie: ticket({ ...nouvellePartie(ordre), debut: Date.now() }, secret) });
      } catch (erreur) { return refuse(res, erreur); }
    }
    if (req.method === 'GET' && p.has('scores')) {
      try {
        const { repo } = await donjon();
        return send(res, 200, { scores: await litScores(await appelApp(repo), repo) });
      } catch (erreur) { return refuse(res, erreur); }
    }

    const session = () => secret && descelle(cookies(req)[SESSION], secret);
    if (req.method === 'GET' && p.has('projets')) {
      try {
        if (p.has('miens')) return send(res, 200, await annuaire.miens(session()));
        const liste = await annuaire.publics();
        res.setHeader('vercel-cdn-cache-control', 's-maxage=120, stale-while-revalidate=600');
        return send(res, 200, liste);
      } catch (erreur) { return refuse(res, erreur); }
    }
    if (req.method === 'GET' && p.has('projet')) {
      try { return send(res, 200, await demandes.liste(depotDe(p.get('projet')), session())); } catch (erreur) { return refuse(res, erreur); }
    }
    if (req.method === 'GET') {
      const demo = p.get('demo');
      if (!demos.has(demo)) return send(res, 404, { error: 'unknown-demo' });
      try {
        const { repo, ouvert, ids } = await lit(demo);
        const compte = ouvert && await urnes(await appelApp(repo), repo);
        garde(res, 'votes', repo);
        if (!ouvert) return send(res, 200, { open: false, votes: {} });
        return send(res, 200, { open: true,
          votes: Object.fromEntries([...compte].filter(([id]) => ids.has(id)).map(([id, urne]) => [id, urne.votes])) });
      } catch (erreur) { return refuse(res, erreur); }
    }

    if (req.method !== 'POST') return send(res, 405, { error: 'method-not-allowed' });
    // Un formulaire d'un autre site ne peut envoyer ni ce type de contenu ni cette origine.
    if (!/^application\/json\b/.test(req.headers?.['content-type'] ?? '')
      || !['same-origin', undefined].includes(req.headers?.['sec-fetch-site'])) return send(res, 403, { error: 'cross-site' });
    let body;
    try { body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch {}
    const { demo, item, value } = body || {};
    if (body?.projet !== undefined) {
      try {
        if (!secret) throw new Refus(503, 'votes-unavailable');
        const repo = depotDe(body.projet);
        const actions = {
          preparer: () => demandes.prepare(repo, body, req.headers?.['x-openrouter-key'], secret),
          publier: () => demandes.publie(repo, body.jeton, secret),
          voter: () => demandes.vote(repo, body, session()),
          'voter-projet': () => annuaire.vote(repo, body.value, session()),
          lister: () => annuaire.liste(repo, body.value, session()),
          statut: () => demandes.change(repo, body, session()),
        };
        if (!Object.hasOwn(actions, body.action)) throw new Refus(400, 'invalid-request');
        return send(res, 200, await actions[body.action]());
      } catch (erreur) { return refuse(res, erreur); }
    }
    if (demo === DONJON && secret && (body.partie || body.resultat)) {
      try {
        return send(res, 200, body.partie ? await choisit(body, secret) : await inscrit(body.resultat, secret, descelle(cookies(req)[SESSION], secret)));
      } catch (erreur) { return refuse(res, erreur); }
    }
    if (!demos.has(demo) || typeof item !== 'string' || typeof value !== 'boolean') return send(res, 400, { error: 'invalid-request' });
    const token = secret && descelle(cookies(req)[SESSION], secret);
    if (!token) return send(res, 401, { error: 'login-required' });
    try { return send(res, 200, await vote({ demo, item, value, token })); } catch (erreur) { return refuse(res, erreur); }
  };
}

export default createVotesHandler();
