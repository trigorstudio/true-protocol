// Résumé en lecture seule des directives `true.md` d'un projet enregistré.
// Sert à afficher dans la fenêtre de contribution la directive principale en une ligne,
// la classification PEGI + drapeaux, et les directives détaillées à déplier.
import { projetPour } from '../src/projects.js';
import { depotPrive, jetonPour } from '../src/githubapp.js';
import { expliqueRegles } from '../src/minijeux.js';
import { chargeDirectives, DRAPEAUX_CONTENU } from '../src/directives.js';

function send(res, status, value) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-methods', 'GET,OPTIONS');
  if (typeof res.status === 'function') return res.status(status).json(value);
  res.writeHead(status, { 'content-type': 'application/json' });
  return res.end(JSON.stringify(value));
}

export function resumeUneLigne(texte) {
  const propre = String(texte || '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`#>]/g, '')
    .replace(/^\s*[-•]\s*/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!propre) return '';
  const premierePhrase = propre.split(/(?<=[.!?])\s+/)[0] || propre;
  return premierePhrase.length >= 24 ? premierePhrase : propre;
}

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-methods', 'GET,OPTIONS');
  if (req.method === 'OPTIONS') {
    res.writeHead ? res.writeHead(204) : res.status(204);
    return res.end();
  }
  if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });

  const url = new URL(req.url, 'https://true.local');
  const projectId = url.searchParams.get('project') || '';
  const projet = projetPour(projectId);
  if (!projet) {
    return send(res, 400, { error: 'unknown-project', message: 'Projet TRUE inconnu.' });
  }

  let jeton = null;
  try {
    jeton = (await jetonPour(projet.repo)).jeton || null;
  } catch (error) {
    // pas d'app installée : on tente la lecture publique
  }

  try {
    const directives = await chargeDirectives({ repo: projet.repo, token: jeton });
    // La fenêtre d'un projet privé garde les réglages dont elle a besoin, jamais le texte du true.md.
    const prive = await depotPrive(projet.repo, jeton);
    return send(res, 200, {
      projectId,
      repo: projet.repo,
      titre: prive ? '' : directives.titre,
      directivePrincipale: prive ? 'Projet privé : ses règles complètes ne sont pas affichées.' : resumeUneLigne(directives.nature || directives.primordiales || directives.introduction),
      pegi: directives.pegi,
      permissivite: directives.permissivite,
      // L'illustration d'une salle est toujours générée : aucun réglage d'image à montrer.
      images: directives.verificateur ? 'non' : directives.images,
      sources: directives.sources,
      personnages: directives.personnages,
      apercu: directives.apercu,
      theme: directives.theme,
      promptDefaut: prive ? '' : directives.promptDefaut,
      exempleSuggestion: prive ? '' : directives.exempleSuggestion,
      langueCreateur: directives.langueCreateur,
      conseils: prive ? [] : directives.conseils,
      drapeaux: DRAPEAUX_CONTENU.map((drapeau) => ({
        id: drapeau.id,
        libelle: drapeau.libelle,
        autorise: directives.drapeaux[drapeau.id] === true,
        ...(directives.drapeaux[drapeau.id] === 'cartoon' ? { niveau: 'cartoon' } : {}),
      })),
      details: prive ? {} : {
        ...(directives.minijeux && { regles: expliqueRegles() }),
        nature: directives.nature,
        primordiales: directives.primordiales,
        secondaires: directives.secondaires,
        interdictions: directives.interdictions,
      },
    });
  } catch (error) {
    const status = (error.code === 'missing-true-md' || error.code === 'invalid-true-md') ? 422 : 502;
    return send(res, status, {
      error: error.code || 'directives-unavailable',
      message: error.message,
    });
  }
}
