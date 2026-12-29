// Les projets de l'appli TRUE : chaque dépôt public où l'app est installée et dont true.md accepte d'apparaître. Aucune base de données.
import { depotsPublics } from './githubapp.js';
import { parseDirectives } from './directives.js';
import { Refus } from './demandes.js';

const API = 'https://api.github.com';
const TITRE_PROJET = 'TRUE vote · projet';
const ETIQUETTE = 'true-projet';
const DEMO = /^trigorstudio\/true-preview-(sandbox-2d|dark-fantasy-rpg|synth-lab|creature|immeuble|explique-autrement|donjon|5-secondes)$/;
const LIGNE = /^\s*[-*•]\s*\**\s*Appara[iî]tre dans l[’' ]appli TRUE\s*\**\s*:.*$/im;
const DUREE = 60_000;

const lien = (depot) => {
  try {
    const url = new URL(depot.homepage);
    if (url.protocol === 'https:') return url.href;
  } catch {}
  const [compte, nom] = depot.full_name.split('/');
  if (depot.has_pages) return `https://${compte.toLowerCase()}.github.io/${nom}/`;
  return depot.html_url;
};

export function ecrisListe(markdown, valeur) {
  const ligne = `- **Apparaître dans l’appli TRUE** : ${valeur ? 'oui' : 'non'}`;
  const texte = LIGNE.test(markdown) ? markdown.replace(LIGNE, () => ligne)
    : markdown.replace(/^\s*[-*•]\s*\**\s*PEGI\b.*$/im, pegi => `${pegi}\n${ligne}`);
  if (parseDirectives(texte).liste !== valeur) throw new Refus(422, 'invalid-true-md');
  return texte;
}

export function litProjet(depot, markdown, urne) {
  const regles = parseDirectives(markdown);
  const demo = DEMO.exec(depot.full_name)?.[1];
  const titre = /^#\s+(.+)$/m.exec(markdown)?.[1].replace(/^true\.md\s*[—-]\s*/i, '').trim();
  return {
    repo: depot.full_name, nom: (titre || depot.name).slice(0, 80), description: (depot.description ?? '').slice(0, 200),
    url: demo ? `/demos/${demo}` : lien(depot), ...(demo && { demo }), pegi: regles.pegi ?? null,
    cree: depot.created_at, votes: urne?.reactions?.['+1'] ?? 0,
    liste: !depot.private && (regles.liste ?? Boolean(demo)),
  };
}

export function createAnnuaire({ fetchImpl = fetch, env = process.env, github, json, appelApp } = {}) {
  let cache;

  async function urneDe(app, repo) {
    const reponse = await app(`/repos/${repo}/issues?labels=${ETIQUETTE}&state=all&sort=created&direction=asc&per_page=20`);
    if (!reponse.ok) return undefined;
    return (await reponse.json()).find(i => i.title === TITRE_PROJET && i.user?.type === 'Bot' && !i.pull_request);
  }

  async function regles(app, repo) {
    const reponse = await app(`/repos/${repo}/contents/true.md`);
    if (reponse.status === 404) throw new Refus(404, 'no-true-md');
    const { content, sha } = await json(reponse);
    return { texte: Buffer.from(content, 'base64').toString('utf8'), sha };
  }

  async function charge() {
    const depots = await depotsPublics({ fetchImpl, env });
    const projets = [];
    // Par paquets : GitHub limite les appels simultanés.
    for (let i = 0; i < depots.length; i += 10) {
      projets.push(...await Promise.all(depots.slice(i, i + 10).map(async ({ depot, jeton }) => {
        const app = (...args) => github(fetchImpl, jeton, ...args);
        // Un projet illisible ne doit pas vider la liste.
        try { return litProjet(depot, (await regles(app, depot.full_name)).texte, await urneDe(app, depot.full_name)); } catch { return null; }
      })));
    }
    return projets.filter(Boolean);
  }

  function tous() {
    if (!cache || cache.expire < Date.now()) {
      const projets = charge();
      cache = { projets, expire: Date.now() + DUREE };
      projets.catch(() => { cache = null; });
    }
    return cache.projets;
  }

  return {
    async publics() {
      return { projets: (await tous()).filter(p => p.liste) };
    },

    async miens(token) {
      const profil = token && await github(fetchImpl, token, '/user');
      if (!profil?.ok) return { connecte: false, projets: [] };
      const { login } = await profil.json();
      return { connecte: true, login, projets: (await tous()).filter(p => p.repo.split('/')[0].toLowerCase() === login.toLowerCase()) };
    },

    async vote(repo, value, token) {
      if (typeof value !== 'boolean') throw new Refus(400, 'invalid-request');
      if (!token) throw new Refus(401, 'login-required');
      const app = await appelApp(repo);
      const depot = await json(await app(`/repos/${repo}`));
      if (!litProjet(depot, (await regles(app, repo)).texte).liste) throw new Refus(404, 'unknown-project');
      let urne = await urneDe(app, repo);
      if (!urne) {
        if (!value) return { repo, value, votes: 0 };
        const creation = await app(`/repos/${repo}/issues`, 'POST', {
          title: TITRE_PROJET, labels: [ETIQUETTE], body: 'Votes TRUE Protocol pour ce projet : chaque 👍 sur ce message compte pour un vote.',
        });
        if ([403, 404, 410].includes(creation.status)) throw new Refus(503, 'issues-permission');
        const nouvelle = await json(creation);
        // Deux premiers votes simultanés peuvent ouvrir deux urnes : la plus ancienne compte.
        urne = await urneDe(app, repo) ?? nouvelle;
      }
      const chemin = `/repos/${repo}/issues/${urne.number}/reactions`;
      const reaction = await github(fetchImpl, token, chemin, 'POST', { content: '+1' });
      if (reaction.status === 401) throw new Refus(401, 'login-required');
      if ([403, 404].includes(reaction.status)) throw new Refus(503, 'issues-permission');
      const { id } = await json(reaction);
      const nouveau = reaction.status === 201, votes = urne.reactions?.['+1'] ?? 0;
      cache = null;
      if (value) return { repo, value, votes: votes + (nouveau ? 1 : 0) };
      if (!(await github(fetchImpl, token, `${chemin}/${id}`, 'DELETE')).ok) throw new Error('GitHub API error');
      return { repo, value, votes: votes - (nouveau ? 0 : 1) };
    },

    // Écrit avec le compte du créateur : GitHub vérifie lui-même qu'il a le droit de modifier true.md.
    async liste(repo, value, token) {
      if (typeof value !== 'boolean') throw new Refus(400, 'invalid-request');
      if (!token) throw new Refus(401, 'login-required');
      try { await appelApp(repo); } catch (erreur) { throw erreur instanceof Refus ? erreur : new Refus(404, 'app-missing'); }
      const appel = (...args) => github(fetchImpl, token, ...args);
      const depot = await appel(`/repos/${repo}`);
      if (depot.status === 401) throw new Refus(401, 'login-required');
      const fiche = depot.ok ? await depot.json() : {};
      if (!fiche.permissions?.push) throw new Refus(403, 'not-owner');
      if (fiche.private) throw new Refus(422, 'private-repository');
      const { texte, sha } = await regles(appel, repo);
      const nouveau = ecrisListe(texte, value);
      if (nouveau !== texte) {
        const ecriture = await appel(`/repos/${repo}/contents/true.md`, 'PUT', {
          message: value ? 'Apparaître dans l’appli TRUE' : 'Ne plus apparaître dans l’appli TRUE',
          content: Buffer.from(nouveau).toString('base64'), sha,
        });
        if ([403, 404, 409, 422].includes(ecriture.status)) throw new Refus(409, 'write-refused');
        await json(ecriture);
      }
      cache = null;
      return { projet: litProjet(fiche, nouveau, await urneDe(appel, repo)) };
    },
  };
}
