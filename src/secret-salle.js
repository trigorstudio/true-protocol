// Dans le dépôt public, une salle montre ses bulles et ses choix ; la bonne réponse et les suites sont chiffrées.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { salleVisible, valideSalle } from '../public/demos/donjon/salle.js';

// TRUE_SALLES_SECRET si elle existe, sinon la clé de l'app. À la lecture, toutes sont essayées : ajouter la première ne casse rien.
const cles = env => [env.TRUE_SALLES_SECRET, env.TRUE_GITHUB_APP_PRIVATE_KEY, env.TRUE_GITHUB_WORK_TOKEN].filter(Boolean)
  .map(secret => createHash('sha256').update('true-salles:v1.').update(secret).digest());
const partiePublique = salle => Buffer.from(JSON.stringify(salleVisible(salle)));

export function scelleSalle(valeur, env = process.env) {
  const salle = valideSalle(valeur);
  const [cle] = cles(env);
  if (!cle) throw new Error('Aucune clé pour chiffrer la réponse de la salle.');
  const iv = randomBytes(12);
  const chiffre = createCipheriv('aes-256-gcm', cle, iv).setAAD(partiePublique(salle));
  const texte = Buffer.concat([chiffre.update(JSON.stringify({ bonne: salle.bonne, suites: salle.choix.map(c => c.suite) })), chiffre.final()]);
  return { ...salleVisible(salle), scelle: `v1.${Buffer.concat([iv, chiffre.getAuthTag(), texte]).toString('base64url')}` };
}

// Accepte aussi une salle en clair (salles de départ, aperçu). null si elle est illisible ou modifiée après coup.
export function ouvreSalle(valeur, env = process.env) {
  try {
    if (typeof valeur?.scelle !== 'string') return valideSalle(valeur);
    const brut = Buffer.from(/^v1\.([\w-]+)$/.exec(valeur.scelle)[1], 'base64url');
    for (const cle of cles(env)) {
      try {
        const dechiffre = createDecipheriv('aes-256-gcm', cle, brut.subarray(0, 12), { authTagLength: 16 }).setAAD(partiePublique(valeur));
        dechiffre.setAuthTag(brut.subarray(12, 28));
        const { bonne, suites } = JSON.parse(Buffer.concat([dechiffre.update(brut.subarray(28)), dechiffre.final()]));
        return valideSalle({ ...valeur, bonne, choix: valeur.choix.map((c, i) => ({ texte: c.texte, suite: suites[i] })) });
      } catch { /* clé suivante */ }
    }
  } catch { /* salle illisible */ }
  return null;
}
