// « Langues des textes » : TRUE écrit chaque explication dans toutes les langues du projet, à côté du dessin.
const TAILLE = 300;

// Langue des motifs affichés au visiteur ; une valeur inconnue revient au français.
const LANGUES_FENETRE = { fr: 'français', en: 'anglais', es: 'espagnol', de: 'allemand', pt: 'portugais', ja: 'japonais' };
export const nomLangue = code => typeof code === 'string' && Object.hasOwn(LANGUES_FENETRE, code) ? LANGUES_FENETRE[code] : LANGUES_FENETRE.fr;

export function textesTraduits(valeur, langues) {
  const textes = {};
  for (const langue of langues) {
    const texte = typeof valeur?.[langue] === 'string' ? valeur[langue].replace(/\s+/g, ' ').trim().slice(0, TAILLE) : '';
    if (!texte) throw new Error(`Traduction manquante : ${langue}. Relancez la demande.`);
    textes[langue] = texte;
  }
  return textes;
}
export const textesPublies = valeur => Object.fromEntries(Object.entries(valeur && typeof valeur === 'object' ? valeur : {})
  .filter(([langue, texte]) => /^[a-z]{2}$/.test(langue) && typeof texte === 'string' && texte.trim()).slice(0, 6).map(([langue, texte]) => [langue, texte.slice(0, TAILLE)]));

// Un dessin accompagné de textes traduits ne garde aucune écriture : elle resterait dans une seule langue.
export const sansEcriture = ({ html, css }) => ({
  html: html.replace(/>([^<]+)</g, (tout, texte) => (/[\p{L}\p{N}]/u.test(texte) ? '><' : tout)),
  css: css.replace(/content\s*:\s*(["'])(?:(?!\1)[^\\]|\\.)*\1/g, 'content:""'),
});
export const consigneLangues = langues => `"texts":{${langues.map(l => `"${l}":"…"`).join(',')}}`;
