// Classement des joueurs : un commentaire par joueur, écrit par l'app TRUE dans une issue du dépôt.
import { json } from '../api/install-true-md.js';

const TITRE = 'TRUE · Meilleurs joueurs';
const LIGNE = /^TRUE score · ([\w-]{1,39}) · (\d{1,6}) · (\d{1,9})$/;
export const meilleur = (a, b) => b.score - a.score || a.temps - b.temps;

async function pages(appel, chemin) {
  const tout = [];
  for (let page = 1; page <= 10; page++) {
    const lot = await json(await appel(`${chemin}${chemin.includes('?') ? '&' : '?'}per_page=100&page=${page}`));
    tout.push(...lot);
    if (lot.length < 100) break;
  }
  return tout;
}

async function registre(appel, repo) {
  const issues = await pages(appel, `/repos/${repo}/issues?state=all&sort=created&direction=asc`);
  return issues.find(i => i.title === TITRE && i.user?.type === 'Bot' && !i.pull_request)?.number;
}

async function lignes(appel, repo, numero) {
  const commentaires = await pages(appel, `/repos/${repo}/issues/${numero}/comments`);
  const joueurs = new Map();
  for (const { id, body, user } of commentaires) {
    const [, joueur, score, temps] = (user?.type === 'Bot' && LIGNE.exec(String(body).trim())) || [];
    if (!joueur) continue;
    const ligne = { id, joueur, score: Number(score), temps: Number(temps) };
    if (!joueurs.has(joueur) || meilleur(ligne, joueurs.get(joueur)) < 0) joueurs.set(joueur, ligne);
  }
  return [...joueurs.values()].sort(meilleur);
}

const publie = liste => liste.slice(0, 20).map(({ joueur, score, temps }) => ({ joueur, score, temps }));

export async function litScores(appel, repo) {
  const numero = await registre(appel, repo);
  return numero ? publie(await lignes(appel, repo, numero)) : [];
}

export async function inscrisScore(appel, repo, { joueur, score, temps }) {
  let numero = await registre(appel, repo);
  if (!numero) {
    numero = (await json(await appel(`/repos/${repo}/issues`, 'POST', {
      title: TITRE, body: 'Classement tenu par TRUE Protocol : le meilleur score de chaque joueur (salles franchies, puis temps en millisecondes).',
    }))).number;
  }
  const liste = await lignes(appel, repo, numero);
  const ancien = liste.find(l => l.joueur === joueur);
  const nouveau = { joueur, score, temps };
  if (ancien && meilleur(ancien, nouveau) <= 0) return publie(liste);
  const body = `TRUE score · ${joueur} · ${score} · ${temps}`;
  await json(ancien
    ? await appel(`/repos/${repo}/issues/comments/${ancien.id}`, 'PATCH', { body })
    : await appel(`/repos/${repo}/issues/${numero}/comments`, 'POST', { body }));
  return publie([...liste.filter(l => l !== ancien), nouveau].sort(meilleur));
}
