// Lecture des contributions déjà actives sur le dépôt cible afin que le générateur
// puisse construire en synergie avec la scène existante (transparence, réutilisation
// des éléments présents, lignée buildsOn / supersedes) sans jamais modifier l'historique.

import { compareContributions } from './lineage.js';
import { cleanContributionMarkup } from './sandbox.js';

const API = 'https://api.github.com';

function entetes(token) {
  return {
    ...(token ? { authorization: `Bearer ${token}` } : {}),
    accept: 'application/vnd.github+json',
    'x-github-api-version': '2022-11-28',
    'user-agent': 'true-protocol',
  };
}

function normaliseSlugs(valeur) {
  if (!Array.isArray(valeur)) return [];
  const resultat = [];
  for (const item of valeur) {
    const slug = String(item || '').trim();
    if (slug && !resultat.includes(slug)) resultat.push(slug);
  }
  return resultat;
}

// Filtre les contributions masquées puis retire visuellement celles qu'une contribution
// plus récente a intégrées et remplacées (supersedes), sans rien supprimer du dépôt.
export function filtreContributionsActives(liste, masquees = []) {
  const cachees = new Set(Array.isArray(masquees) ? masquees.map(String) : []);
  const visibles = (Array.isArray(liste) ? liste : [])
    .filter((c) => c && typeof c.slug === 'string' && !cachees.has(c.slug))
    .slice()
    .sort(compareContributions);

  const indexParSlug = new Map(visibles.map((c, index) => [c.slug, index]));
  const remplacees = new Set();
  visibles.forEach((c, index) => {
    for (const slug of normaliseSlugs(c.supersedes)) {
      const cible = indexParSlug.get(slug);
      if (cible !== undefined && cible < index) remplacees.add(slug);
    }
  });

  return visibles.filter((c) => !remplacees.has(c.slug));
}

export async function lireTexteGithub({ repo, chemin, token, fetchImpl }) {
  try {
    const reponse = await fetchImpl(`${API}/repos/${repo}/contents/${encodeURI(chemin)}`, {
      method: 'GET',
      headers: entetes(token),
    });
    if (!reponse.ok) return null;
    const texte = await reponse.text();
    const donnees = texte ? JSON.parse(texte) : {};
    if (typeof donnees.content !== 'string') return null;
    return Buffer.from(donnees.content, 'base64').toString('utf8');
  } catch {
    return null;
  }
}

export async function lireContributionsActives({
  repo,
  token,
  fetchImpl = fetch,
  limite = 12,
  budgetCode = 8000,
  garderComplet = false,
} = {}) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo || '')) return [];
  try {
    const reponse = await fetchImpl(`${API}/repos/${repo}/contents/contributions`, {
      method: 'GET',
      headers: entetes(token),
    });
    if (!reponse.ok) return [];
    const brut = await reponse.text();
    const entrees = brut ? JSON.parse(brut) : null;
    if (!Array.isArray(entrees)) return [];

    let aMasquees = false;
    const parSlug = new Map();
    for (const entree of entrees) {
      const nom = entree?.name;
      if (typeof nom !== 'string') continue;
      if (nom === 'masquees.json') {
        aMasquees = true;
        continue;
      }
      const m = /^(.+)\.(html|css|js|webp|json)$/.exec(nom);
      if (!m || m[1] === 'index') continue;
      const [, slug, ext] = m;
      const fiche = parSlug.get(slug) || { slug, html: false, css: false, json: false };
      fiche[ext] = true;
      parSlug.set(slug, fiche);
    }

    let masquees = [];
    if (aMasquees) {
      const contenuMasquees = await lireTexteGithub({ repo, chemin: 'contributions/masquees.json', token, fetchImpl });
      if (contenuMasquees) {
        try {
          const parsed = JSON.parse(contenuMasquees);
          if (Array.isArray(parsed)) masquees = parsed.map(String);
        } catch { /* fichier illisible : on continue sans masquage */ }
      }
    }
    const cachees = new Set(masquees);

    const candidats = [...parSlug.values()]
      .filter((f) => (f.html || f.css) && !cachees.has(f.slug))
      .slice(0, 40);

    const metadonnees = await Promise.all(candidats.map(async (f) => {
      let meta = {};
      if (f.json) {
        const brutMeta = await lireTexteGithub({ repo, chemin: `contributions/${f.slug}.json`, token, fetchImpl });
        if (brutMeta) {
          try { meta = JSON.parse(brutMeta) || {}; } catch { meta = {}; }
        }
      }
      return {
        slug: f.slug,
        name: String(meta.name || f.slug).slice(0, 80),
        note: String(meta.note || '').slice(0, 240),
        scope: meta.scope === 'world' ? 'world' : 'cell',
        ...(Number.isSafeInteger(meta.cell?.x) && Number.isSafeInteger(meta.cell?.y)
          ? { cell: { x: meta.cell.x, y: meta.cell.y } } : {}),
        author: String(meta.author || '').slice(0, 80),
        createdAt: typeof meta.createdAt === 'string' ? meta.createdAt : '',
        buildsOn: normaliseSlugs(meta.buildsOn),
        supersedes: normaliseSlugs(meta.supersedes),
        _aHtml: f.html,
        _aCss: f.css,
      };
    }));

    const actives = filtreContributionsActives(metadonnees, masquees).slice(-limite);
    if (!actives.length) return [];

    // Charge le HTML et le CSS des contributions actives, en gardant un budget borné
    // qui privilégie les éléments les plus récents pour que le modèle puisse les réutiliser.
    const avecCode = await Promise.all(actives.map(async (c) => {
      const [html, css] = await Promise.all([
        c._aHtml ? lireTexteGithub({ repo, chemin: `contributions/${c.slug}.html`, token, fetchImpl }) : Promise.resolve(''),
        c._aCss ? lireTexteGithub({ repo, chemin: `contributions/${c.slug}.css`, token, fetchImpl }) : Promise.resolve(''),
      ]);
      const { html: htmlPropre, css: cssPropre } = cleanContributionMarkup((html || '').trim(), (css || '').trim());
      return {
        slug: c.slug,
        name: c.name,
        note: c.note,
        scope: c.scope,
        author: c.author,
        createdAt: c.createdAt,
        buildsOn: c.buildsOn,
        supersedes: c.supersedes,
        html: htmlPropre,
        css: cssPropre,
        ...(garderComplet ? { htmlComplet: htmlPropre, cssComplet: cssPropre } : {}),
      };
    }));

    let restant = budgetCode;
    const plafondParElement = Math.min(2500, Math.max(800, Math.floor(budgetCode / Math.max(1, avecCode.length))));
    for (let i = avecCode.length - 1; i >= 0; i -= 1) {
      const item = avecCode[i];
      if (restant <= 0) {
        item.html = '';
        item.css = '';
        continue;
      }
      const budgetItem = Math.min(restant, plafondParElement);
      const htmlMax = Math.floor(budgetItem * 0.45);
      const cssMax = budgetItem - htmlMax;
      if (item.html.length > htmlMax) item.html = `${item.html.slice(0, Math.max(0, htmlMax - 1))}…`;
      if (item.css.length > cssMax) item.css = `${item.css.slice(0, Math.max(0, cssMax - 1))}…`;
      restant -= item.html.length + item.css.length;
    }

    return avecCode;
  } catch {
    return [];
  }
}
