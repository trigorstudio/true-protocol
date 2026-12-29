// État d'une case : dit si elle est libre et, sinon, ce qu'elle contient déjà.
// Lecture seule, aucune écriture. Sert à afficher l'état dans la fenêtre de contribution
// sans imposer de menu déroulant à l'utilisateur.
import { depotPrive, jetonPour } from '../src/githubapp.js';

function send(res, status, value) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-methods', 'GET,OPTIONS');
  if (typeof res.status === 'function') return res.status(status).json(value);
  res.writeHead(status, { 'content-type': 'application/json' });
  return res.end(JSON.stringify(value));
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
  const repo = url.searchParams.get('repo') || '';
  const x = Number.parseInt(url.searchParams.get('x'), 10);
  const y = Number.parseInt(url.searchParams.get('y'), 10);
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return send(res, 400, { error: 'invalid-repo', message: 'Repo cible invalide.' });
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0) {
    return send(res, 400, { error: 'invalid-cell', message: 'Coordonnées de case invalides.' });
  }

  const chemin = `contributions/${x},${y}.json`;
  let jeton = '';
  try {
    jeton = (await jetonPour(repo)).jeton;
  } catch (error) {
    // pas d'app installée : on tentera la lecture publique
  }

  const entetes = { accept: 'application/vnd.github+json', 'user-agent': 'true-protocol' };
  if (jeton) entetes.authorization = `Bearer ${jeton}`;

  const reponse = await fetch(`https://api.github.com/repos/${repo}/contents/${encodeURI(chemin)}`, { headers: entetes });
  if (reponse.status === 404) {
    return send(res, 200, { libre: true, cellule: null, chemin });
  }
  if (!reponse.ok) {
    return send(res, 502, { error: 'github-read-failed', message: `Lecture impossible (${reponse.status})` });
  }
  const fichier = await reponse.json();
  let cellule = null;
  try {
    cellule = JSON.parse(Buffer.from(fichier.content || '', 'base64').toString('utf8'));
  } catch (error) {
    cellule = { note: 'Contenu illisible' };
  }
  return send(res, 200, { libre: false, cellule: await depotPrive(repo, jeton) ? null : cellule, chemin });
}