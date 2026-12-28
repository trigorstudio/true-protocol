// Règles d'une salle jouable, communes au jeu et au vérificateur de TRUE.
export const LIMITES = { nom: 40, decor: 400, bulle: 200, choix: 90, suite: 260 };
const texte = (valeur, max) => (typeof valeur === 'string' ? valeur : '').replace(/\s+/g, ' ').trim().slice(0, max);
const enPhrases = bulle => (/[«"“]/.test(bulle) ? [bulle] : bulle.split(/(?<=[.!?…])\s+(?=[\p{Lu}\d])/u));

export function valideSalle(brut) {
  const nom = texte(brut?.nom, LIMITES.nom);
  if (!nom) throw new Error('La salle n’a pas de nom.');
  const bulles = (Array.isArray(brut.bulles) ? brut.bulles : []).flatMap(b => enPhrases(texte(b, 600)))
    .map(b => texte(b, LIMITES.bulle)).filter(Boolean);
  if (bulles.length < 3 || bulles.length > 8) throw new Error('Une salle se raconte en 3 à 8 phrases, une par bulle.');
  const choix = (Array.isArray(brut.choix) ? brut.choix : [])
    .map(c => ({ texte: texte(c?.texte, LIMITES.choix), suite: texte(c?.suite, LIMITES.suite) }));
  if (choix.length < 2 || choix.length > 3) throw new Error('Une salle propose 2 ou 3 choix.');
  if (choix.some(c => !c.texte || !c.suite)) throw new Error('Chaque choix a un texte et une suite.');
  if (new Set(choix.map(c => c.texte.toLowerCase())).size !== choix.length) throw new Error('Les choix doivent être différents.');
  if (!Number.isInteger(brut.bonne) || !choix[brut.bonne]) throw new Error('Une salle a exactement une bonne réponse.');
  return { nom, decor: texte(brut.decor, LIMITES.decor), bulles, choix, bonne: brut.bonne };
}

export function melange(liste, random = Math.random) {
  const copie = [...liste];
  for (let i = copie.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copie[i], copie[j]] = [copie[j], copie[i]];
  }
  return copie;
}

// Ce que le joueur voit avant de choisir : ni la réponse, ni les suites.
export const salleVisible = ({ nom, bulles, choix }) => ({ nom, bulles, choix: choix.map(({ texte: action }) => ({ texte: action })) });
export const estVisible = s => typeof s?.nom === 'string' && Array.isArray(s.bulles) && s.bulles.length > 0
  && Array.isArray(s.choix) && s.choix.length > 1 && s.choix.every(c => typeof c?.texte === 'string');

// Une seule erreur suffit : le score est le nombre de salles franchies avant elle.
export const nouvellePartie = ordre => ({ ordre, i: 0, franchies: 0, phase: 'enigme' });
export const repond = (partie, juste) => ({ ...partie, franchies: partie.franchies + (juste ? 1 : 0), phase: juste ? 'gagnee' : 'mort' });
export function avance(partie) {
  const i = partie.i + 1;
  return i < partie.ordre.length ? { ...partie, i, phase: 'enigme' } : { ...partie, phase: 'sortie' };
}
// Une salle a le même identifiant dans le jeu, les votes et le classement.
export const sallesDuDonjon = ({ data, contributions }) => [
  ...data.salles.map(s => ({ ...s, id: `depart/${s.id}` })),
  ...contributions.filter(c => c.salle).map(c => ({ ...c.salle, id: `ajout/${c.slug}`, image: c.image, author: c.author })),
];
