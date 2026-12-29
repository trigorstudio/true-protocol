import { dangerouslyDeleteByTag } from '@vercel/functions';

const etiquette = (genre, repo) => `${genre}-${repo.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}`;

// Le CDN garde la réponse une minute, sauf si oublie() l'efface avant.
export function garde(res, genre, repo) {
  res.setHeader('Vercel-CDN-Cache-Control', 's-maxage=60, stale-while-revalidate=60');
  res.setHeader('Vercel-Cache-Tag', etiquette(genre, repo));
}

// Un effacement raté ne doit pas faire échouer un ajout ou un vote déjà enregistré : la copie expire seule.
export async function oublie(genre, repo, efface = dangerouslyDeleteByTag) {
  try { await efface(etiquette(genre, repo)); } catch (erreur) { console.error('Copie du CDN non effacée :', erreur.message); }
}
