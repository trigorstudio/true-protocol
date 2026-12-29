// Création d'une branche, d'un fichier de contribution et d'une pull request côté GitHub,
// puis fusion si le verdict TRUE l'autorise. Aucune modification directe de la branche par
// défaut : tout passe par une PR, même quand la fusion est automatique.

import { cheminProtege, MESSAGE_FICHIER_PROTEGE } from './protection.js';
import { cheminLienInverse, creeLiensInverses, litRemplacement } from './lineage.js';

const API = 'https://api.github.com';
const SHA = /^[a-f0-9]{40}$/;

function entetes(token) {
  return {
    authorization: `Bearer ${token}`,
    accept: 'application/vnd.github+json',
    'x-github-api-version': '2022-11-28',
    'content-type': 'application/json',
    'user-agent': 'true-protocol',
  };
}

async function appel(token, chemin, options = {}, fetchImpl = fetch) {
  const reponse = await fetchImpl(`${API}${chemin}`, { ...options, headers: entetes(token) });
  const corps = await reponse.text();
  let donnees = {};
  try { donnees = corps ? JSON.parse(corps) : {}; } catch (error) { donnees = { raw: corps }; }
  if (!reponse.ok) {
    const erreur = new Error(`GitHub ${options.method || 'GET'} ${chemin} -> ${reponse.status} ${donnees.message || ''}`.trim());
    erreur.status = reponse.status;
    erreur.details = donnees;
    throw erreur;
  }
  return donnees;
}

export function cheminContribution(cell) {
  if (!cell || !Number.isInteger(cell.x) || !Number.isInteger(cell.y)) {
    throw new Error('Coordonnées de case invalides');
  }
  return `contributions/${cell.x},${cell.y}.json`;
}

export function messageDeCommit(contribution, verdict) {
  const cell = contribution.cell;
  const tete = `TRUE: case (${cell.x}, ${cell.y}) — ${contribution.type || 'ajout'}`;
  const corps = [
    `Voie : ${verdict.lane}`,
    `Coût payé par le contributeur : ${verdict.cost?.chargedUnits ?? '?'} unités`,
    verdict.blockers?.length ? `Réserves : ${verdict.blockers.join(', ')}` : 'Aucune réserve',
  ].join('\n');
  return { tete, corps };
}

// Ouvre la pull request et la fusionne si le verdict est favorable et la voie verte.
export async function ouvreEtFusionne({
  repo, contribution, verdict, token, cheminPermis, fetchImpl = fetch, fusionAuto, marque,
}) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo || '')) throw new Error('Dépôt cible invalide');
  if (!token) throw new Error('Jeton GitHub absent');

  const fichiersProposes = contribution.files;
  if (Array.isArray(fichiersProposes) && fichiersProposes.some((fichier) => cheminProtege(fichier?.path))) {
    throw new Error(MESSAGE_FICHIER_PROTEGE);
  }
  if (typeof cheminPermis !== 'function' || !Array.isArray(fichiersProposes) || !fichiersProposes.length
    || fichiersProposes.some((fichier) => cheminLienInverse(fichier.path) || !cheminPermis(fichier.path))) {
    throw new Error('Fichiers non autorisés pour ce projet');
  }
  const remplacement = litRemplacement(contribution);
  const depot = `/repos/${repo}`;

  // 1) branche de base et son sommet
  const infos = await appel(token, depot, {}, fetchImpl);
  const base = infos.default_branch || 'main';
  const reference = await appel(token, `${depot}/git/ref/heads/${base}`, {}, fetchImpl);
  const shaBase = reference.object?.sha;
  if (!SHA.test(shaBase)) throw new Error('SHA de la branche de base invalide');

  const lireBase = (chemin) => appel(token, `${depot}/contents/${encodeURI(chemin)}?ref=${shaBase}`, {}, fetchImpl);
  const liens = remplacement
    ? await creeLiensInverses(remplacement, await lireBase('contributions'), async (slug) => {
      const meta = await lireBase(`contributions/${slug}.json`);
      if (typeof meta.content !== 'string') throw new Error(`Métadonnées de contribution illisibles : ${slug}`);
      return Buffer.from(meta.content, 'base64').toString('utf8');
    })
    : [];
  const fichiers = [...fichiersProposes, ...liens];
  const chemins = new Set(fichiers.map((fichier) => fichier.path));
  for (const fichier of fichiers) {
    let existant;
    try {
      existant = await lireBase(fichier.path);
    } catch (erreur) {
      if (erreur.status !== 404) throw erreur;
    }
    if (existant) throw new Error(`Le fichier ${fichier.path} existe déjà : on ajoute, on ne supprime pas.`);
  }

  // 2) branche de travail, nommée d'après la case et le verdict
  const branche = `true/case-${contribution.cell.x}-${contribution.cell.y}-${Date.now().toString(36)}`;
  await appel(token, `${depot}/git/refs`, {
    method: 'POST',
    body: JSON.stringify({ ref: `refs/heads/${branche}`, sha: shaBase }),
  }, fetchImpl);

  // 3) fichiers de contribution et liens inverses, uniquement par ajout
  const commit = messageDeCommit(contribution, verdict);
  let shaVerifie = shaBase;
  for (const fichier of fichiers) {
    const chemin = `${depot}/contents/${encodeURI(fichier.path)}`;
    const contenu = fichier.path.endsWith('.webp')
      ? fichier.content
      : Buffer.from(fichier.content, 'utf8').toString('base64');
    const ecriture = await appel(token, chemin, {
      method: 'PUT',
      body: JSON.stringify({ message: `${commit.tete}\n\n${commit.corps}`, content: contenu, branch: branche }),
    }, fetchImpl);
    const parents = ecriture.commit?.parents;
    if (!SHA.test(ecriture.commit?.sha) || parents?.length !== 1 || parents[0].sha !== shaVerifie) {
      throw new Error('Le sommet de la branche a changé pendant l’écriture');
    }
    shaVerifie = ecriture.commit.sha;
  }

  // 4) pull request
  const demande = await appel(token, `${depot}/pulls`, {
    method: 'POST',
    body: JSON.stringify({
      title: commit.tete,
      head: branche,
      base,
      body: [
        `Contribution proposée par ${contribution.author || 'un contributeur anonyme'}.`,
        '',
        commitmentTexte(verdict),
        '',
        `Fichiers : ${[...chemins].map((chemin) => `\`${chemin}\``).join(', ')}`,
        ...(marque ? ['', marque] : []),
      ].join('\n'),
    }),
  }, fetchImpl);

  // 5) fusion automatique seulement si TRUE approuve en voie verte
  const peutFusionner = fusionAuto && verdict.decision === 'approved' && verdict.lane === 'green';
  let fusionnee = false;
  let motif = 'fusion automatique non autorisée : relecture humaine requise';
  if (peutFusionner) {
    try {
      if (demande.head?.sha !== shaVerifie || demande.head.ref !== branche
        || demande.base?.ref !== base || !SHA.test(demande.base.sha)) {
        throw new Error('La pull request ne correspond pas aux branches vérifiées');
      }
      const diff = await appel(token, `${depot}/compare/${demande.base.sha}...${shaVerifie}`, {}, fetchImpl);
      // GitHub plafonne cette liste à 300 fichiers, même en paginant les commits.
      if (!Array.isArray(diff.files) || diff.files.length >= 300
        || diff.files.length !== chemins.size
        || new Set(diff.files.map((fichier) => fichier?.filename)).size !== chemins.size
        || diff.files.some((fichier) => !chemins.has(fichier?.filename)
          || fichier.status !== 'added')) {
        throw new Error('Le diff GitHub ne correspond pas aux ajouts vérifiés');
      }
      const fusion = await appel(token, `${depot}/pulls/${demande.number}/merge`, {
        method: 'PUT',
        body: JSON.stringify({
          commit_title: `${commit.tete} (fusion TRUE)`,
          merge_method: 'squash',
          sha: shaVerifie,
        }),
      }, fetchImpl);
      fusionnee = fusion.merged === true;
      motif = fusionnee ? null : (fusion.message || 'GitHub n’a pas fusionné la pull request');
    } catch (erreur) {
      motif = erreur.message;
    }
  }

  // Une mention est le seul moyen de notifier un créateur qui ne suit pas son dépôt.
  if (!fusionnee) {
    await appel(token, `${depot}/issues/${demande.number}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body: `@${repo.split('/')[0]}, cette contribution attend votre relecture : fusionnez la pull request pour la publier, ou fermez-la pour la refuser.` }),
    }, fetchImpl).catch((erreur) => console.error('Alerte au créateur impossible :', erreur.message));
  }

  return {
    branche,
    fichier: fichiers.map((f) => f.path).join(', '),
    pullRequest: { numero: demande.number, url: demande.html_url },
    fusionnee,
    motif,
  };
}

function commitmentTexte(verdict) {
  const lignes = [
    `**Verdict TRUE** : ${verdict.decision} (voie ${verdict.lane})`,
    `Coût de vérification : ${verdict.cost?.chargedUnits ?? '?'} unités, payées par la clé du contributeur.`,
  ];
  if (verdict.blockers?.length) lignes.push(`Réserves : ${verdict.blockers.join(', ')}`);
  if (verdict.issues?.length) {
    lignes.push('Contrôles déterministes :');
    verdict.issues.slice(0, 8).forEach((i) => lignes.push(`- ${i.code || i.type || 'issue'}${i.detail ? ` : ${i.detail}` : ''}`));
  }
  return lignes.join('\n');
}