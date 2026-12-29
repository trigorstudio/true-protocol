import { createHash } from 'node:crypto';
import { github, json } from '../api/install-true-md.js';
import { contributorId } from './contributor.js';

export const PAR_JOUR = 20;
const PAR_PAGE = 100;
const PAGES = 5;
const MARQUE = /<!-- true-place ([a-f0-9]{24}) -->\s*$/;

// Une empreinte par place et par jour : la pull request est publique, et ses marques ne doivent pas relier entre eux les ajouts d'une personne anonyme.
export const place = (repo, jour, id, n) =>
  createHash('sha256').update(`true-protocol:place:v1:${repo}:${jour}:${n}:${id}`).digest('hex').slice(0, 24);

export const enMarque = empreinte => `<!-- true-place ${empreinte} -->`;

// Renvoie la prochaine place libre de la personne pour aujourd'hui (UTC), ou null si elle a tout utilisé.
export async function prendPlace({ repo, cle, jeton, fetchImpl = fetch, maintenant = Date.now() }) {
  const id = await contributorId(cle, fetchImpl) || cle;
  const jour = new Date(maintenant).toISOString().slice(0, 10);
  const places = Array.from({ length: PAR_JOUR }, (_, n) => place(repo, jour, id, n));
  const prises = [];
  for (let page = 1; page <= PAGES; page++) {
    const demandes = await json(await github(fetchImpl, jeton,
      `/repos/${repo}/pulls?state=all&sort=created&direction=desc&per_page=${PAR_PAGE}&page=${page}`));
    const recentes = demandes.filter(d => String(d.created_at).slice(0, 10) >= jour);
    // La marque d'un autre se recopie : seules les pull requests ouvertes par TRUE comptent.
    for (const d of recentes) {
      const marque = d.user?.type === 'Bot' && MARQUE.exec(d.body ?? '')?.[1];
      if (marque && places.includes(marque)) prises.push(marque);
    }
    if (recentes.length < PAR_PAGE) break;
  }
  if (prises.length >= PAR_JOUR) return null;
  return places.find(p => !prises.includes(p));
}
