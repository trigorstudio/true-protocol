import { readFileSync } from 'node:fs';

export const POLITIQUE_DEFAUT = JSON.parse(readFileSync(new URL('../policies/archipel-css.json', import.meta.url), 'utf8'));
const CHEMINS_DEFAUT = /^contributions\/(?!index\.|masquees\.)[-a-z0-9][a-z0-9,_-]*\.(?:html|css|js|json|webp)$/;
const SEGMENT_OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const SEGMENT_REPO = /^[A-Za-z0-9._-]{1,100}$/;

const projets = new Map([
  ['publictest_true', {
    repo: 'trigorstudio/publictest_true',
    politique: POLITIQUE_DEFAUT,
    mode: 'fragment',
    chemins: CHEMINS_DEFAUT,
  }],
]);

export function normaliseRepoGithub(entree) {
  if (typeof entree !== 'string') return '';
  let brut = entree.trim();
  if (!brut) return '';
  if (/^https?:\/\//i.test(brut)) {
    let url;
    try { url = new URL(brut); } catch { return ''; }
    if (url.hostname.toLowerCase() !== 'github.com' && url.hostname.toLowerCase() !== 'www.github.com') return '';
    brut = url.pathname.replace(/^\/+|\/+$/g, '');
  }
  const parties = brut.split('/').filter(Boolean);
  if (parties.length !== 2) return '';
  const owner = parties[0];
  const repo = parties[1].replace(/\.git$/i, '');
  if (!SEGMENT_OWNER.test(owner) || !SEGMENT_REPO.test(repo) || repo === '.' || repo === '..') return '';
  return `${owner}/${repo}`;
}

export function projetPour(id) {
  if (typeof id !== 'string') return undefined;
  const direct = projets.get(id);
  if (direct) return direct;
  const repo = normaliseRepoGithub(id);
  if (!repo) return undefined;
  for (const projet of projets.values()) {
    if (projet.repo.toLowerCase() === repo.toLowerCase()) return projet;
  }
  return {
    repo,
    politique: POLITIQUE_DEFAUT,
    mode: 'fragment',
    chemins: CHEMINS_DEFAUT,
  };
}

export function cheminAutorise(projet, chemin) {
  return typeof chemin === 'string'
    && chemin === chemin.trim()
    && !/[^a-zA-Z0-9_.,/-]/.test(chemin)
    && chemin.split('/').every((partie) => partie && partie !== '.' && partie !== '..')
    && projet.chemins.test(chemin);
}
