import { oublie } from '../src/cache.js';
import { signale } from '../src/signalements.js';
import { enMarque, prendPlace } from '../src/limite.js';
import { reviewContribution } from '../src/index.js';
import { cheminContribution, ouvreEtFusionne } from '../src/workflow.js';
import { depotPrive, jetonPour } from '../src/githubapp.js';
import { genereCase, genereFragment } from '../src/generateur.js';
import { decrisJeu, genereJeu, textesJeu } from '../src/minijeux.js';
import { litJeu } from '../public/demos/5-seconds/jeu.js';
import { verifieJeu } from '../public/demos/5-seconds/robot.js';
import { decrisInstrument, genereInstrument, litInstrument } from '../src/instruments.js';
import { lireContributionsActives, lireTexteGithub } from '../src/scene.js';
import { litRemplacement } from '../src/lineage.js';
import { cheminAutorise, projetPour } from '../src/projects.js';
import { chargeDirectives } from '../src/directives.js';
import { cheminProtege, CODE_FICHIER_PROTEGE, MESSAGE_FICHIER_PROTEGE } from '../src/protection.js';
import { contributorId, estDe, floorToken, livesHere, ANONYME, cadreImage, contributorNickname, contributorLabel, nommeParPseudo, stampFragmentAuthor } from '../src/contributor.js';
import { nomLangue, textesTraduits } from '../src/langues.js';
import { fetchPublicArchive, demoContent } from './demo-content.js';
import { installe, porteLibre, voisinsDeLEtage } from '../public/demos/immeuble/etages.js';
import { cleanContributionMarkup, cssViolation, SON } from '../src/sandbox.js';
import { adaptePersonnage, decodePhoto, dessineRelique, examineImage, genereImage, MODELE_IMAGE, MODELE_PERSONNAGE, reencodeImage, signatureValide, signeImage } from '../src/images.js';
import { documentFragment, IMAGE_LOCALE } from '../src/frame.js';
import { genereSalle, joueSalle, textesSalle } from '../src/verificateur.js';
import { ouvreSalle, scelleSalle } from '../src/secret-salle.js';

function readBody(req) {
  if (req.body) return Promise.resolve(typeof req.body === 'string' ? JSON.parse(req.body) : req.body);
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 4_400_000) reject(new Error('Requête trop grande'));
    });
    req.on('end', () => {
      try { resolve(data ? JSON.parse(data) : {}); } catch (error) { reject(error); }
    });
    req.on('error', reject);
  });
}

// Emplacement nommé par le projet hôte : un type, puis les identifiants voisins (« maillon:m1,m2 »).
const ANCRE = /^[a-z]{1,20}:[a-z0-9_-]{1,80}(?:,[a-z0-9_-]{1,80}){1,3}$/;

function send(res, status, value) {
  if (typeof res.status === 'function') return res.status(status).json(value);
  res.writeHead(status, { 'content-type': 'application/json' });
  return res.end(JSON.stringify(value));
}

function refusFichiers(fichiers, cheminPermis) {
  if (Array.isArray(fichiers) && fichiers.some((fichier) => cheminProtege(fichier?.path))) {
    return { error: CODE_FICHIER_PROTEGE, decision: 'rejected', message: MESSAGE_FICHIER_PROTEGE };
  }
  if (!Array.isArray(fichiers) || !fichiers.length
    || fichiers.some((fichier) => !cheminPermis(fichier?.path) || typeof fichier.content !== 'string')
    || new Set(fichiers.map((fichier) => fichier.path)).size !== fichiers.length) {
    return { error: 'invalid-path', message: 'Fichiers non autorisés pour ce projet.' };
  }
  return null;
}


function erreursAuditPubliques(erreurs) {
  return erreurs.map(({ kind }) => ({
    kind: kind === 'text-moderation' ? 'text-moderation' : 'chunk-review',
    message: 'Le service d’audit n’a pas fourni de réponse exploitable.',
  }));
}

const MESSAGES_SIGNALEMENT = {
  envoye: 'Merci, le créateur du projet est averti. Rien n’a été ajouté.',
  limite: 'Le créateur a déjà reçu plusieurs signalements aujourd’hui. Réessayez demain.',
  echec: 'Le signalement n’a pas pu être envoyé au créateur. Réessayez.',
};
const ECHEC_AUDIT = 'Le service d’audit n’a pas répondu de façon exploitable, réessayez.';

function phraseCourte(texte) {
  if (typeof texte !== 'string') return '';
  const propre = texte.replace(/\bp\(approve\)=\d+(?:\.\d+)?\.\s*/gi, '')
    .replace(/\bTRUE-WITNESS-OK\b/g, '').replace(/\s+/g, ' ').trim();
  const phrase = propre.split(/(?<=[.!?])\s+/)[0].trim();
  if (!/[\p{L}\p{N}]/u.test(phrase)) return '';
  if (phrase.length > 140) return `${phrase.slice(0, 139).replace(/\s+\S*$/, '')}…`;
  return /[.!?…]$/.test(phrase) ? phrase : `${phrase}.`;
}

function motifRefus({ blockers, errors, issues, reviews }, seuil = 0.8) {
  if (errors.length || blockers.includes('review-unavailable') || blockers.includes('no-review')) {
    return ECHEC_AUDIT;
  }
  for (const review of reviews) {
    if (review.decision === 'approved' || review.criticDecision === 'approve' || review.witnessOk === false) continue;
    const motif = phraseCourte(review.criticReason ?? review.reason);
    if (motif) return motif;
  }
  const probleme = phraseCourte(issues[0]?.message);
  if (probleme) return probleme;
  if (blockers.includes('witness-failed')) return 'La réponse du service d’audit n’a pas pu être vérifiée, réessayez.';
  if (blockers.some((blocage) => blocage.endsWith(':doubt'))) {
    const hesitation = reviews.find(review => review.decision === 'doubt');
    const score = hesitation?.decisionProbability;
    const remarque = phraseCourte(hesitation?.riskNotes?.[0]);
    if (typeof score !== 'number') return 'L’audit n’a pas pu confirmer le respect des règles du projet.';
    return `L’audit hésite : ${Math.floor(score * 100)} % de confiance, il en faut ${Math.round(seuil * 100)} %.${remarque ? ` Remarque : ${remarque}` : ''}`;
  }
  return 'L’audit a conclu que la demande ne respecte pas les règles du projet.';
}

function fiche(fichiers) {
  try { return JSON.parse(fichiers.find(f => typeof f?.path === 'string' && f.path.endsWith('.json')).content) ?? {}; } catch { return {}; }
}

// Le JavaScript et les images s'affichent dans le même document isolé avant et après publication.
function documentApercu(fichiers) {
  const lire = extension => fichiers.find(file => file.path.endsWith(extension))?.content || '';
  const js = lire('.js');
  const image = lire('.webp');
  const relique = lire('-relique.webp');
  if (relique) {
    const { html, css } = cadreImage(fiche(fichiers).personnage?.treasure || '');
    const cadre = html.replace('<figure>', '<figure class="relique">').replace(IMAGE_LOCALE, `data:image/webp;base64,${relique}`);
    return { document: documentFragment({
      html: lire('.html') + cadre,
      css: `${lire('.css')}.relique{position:absolute;inset:8px auto auto 40%;width:20%;box-sizing:border-box;height:auto;padding:6px;border-radius:12px;background:#141311d9}.relique img{display:block;height:auto}`,
      image: `data:image/webp;base64,${image}`,
    }) };
  }
  return js || image
    ? { document: documentFragment({ html: lire('.html'), css: lire('.css'), js, image: image && `data:image/webp;base64,${image}` }) }
    : {};
}

// La demande du contributeur raconte souvent la solution : elle n'est pas publiée non plus.
function scelleContribution(contribution) {
  return {
    ...contribution,
    files: contribution.files.map((file) => {
      if (!file.path.endsWith('.json')) return file;
      const { signature, ...reste } = file;
      const meta = JSON.parse(file.content);
      return { ...reste, content: `${JSON.stringify({ ...meta, note: 'Salle à énigme', salle: scelleSalle(meta.salle) }, null, 2)}\n` };
    }),
  };
}

// Nom de fichier lisible : minuscules, accents retirés, tirets.
function slugifie(texte) {
  return String(texte || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', 'content-type,x-openrouter-key');
  res.setHeader('access-control-allow-methods', 'POST,OPTIONS');
  if (req.method === 'OPTIONS') {
    res.writeHead ? res.writeHead(204) : res.status(204);
    return res.end();
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });

  let demande;
  try {
    demande = await readBody(req);
    if (!demande || typeof demande !== 'object' || Array.isArray(demande)) throw new Error('Objet JSON attendu');
  } catch (error) {
    return send(res, 400, { error: 'corps-invalide', message: error.message });
  }

  const cle = req.headers['x-openrouter-key'] || demande.openRouterKey;
  if (!cle) return send(res, 401, { error: 'missing-openrouter-key', message: 'Clé OpenRouter du contributeur manquante.' });
  const projet = projetPour(demande.projectId);
  if (!projet) {
    return send(res, 400, { error: 'unknown-project', message: 'Projet TRUE inconnu.' });
  }
  const nickname = contributorNickname(demande.nickname);
  if (nickname === null) return send(res, 400, {
    error: 'invalid-nickname', message: 'Pseudo invalide : utilisez 32 caractères maximum, sans #.',
  });
  const { politique } = projet;
  const cheminPermis = (chemin) => cheminAutorise(projet, chemin);
  const estApercu = demande.preview === true;

  // Voie d'écriture : GitHub App installable si configurée, sinon jeton fixe restreint.
  // En mode aperçu, on n'écrit rien sur GitHub : le jeton n'est demandé qu'à la confirmation.
  let authentification = null;
  let jeton = null;
  if (!estApercu) {
    try {
      authentification = await jetonPour(projet.repo);
    } catch (error) {
      return send(res, 502, {
        error: 'github-app-failed',
        message: `L’app GitHub n’a pas pu fournir de jeton : ${error.message}`,
        verifier: ['installation de l’app sur ce dépôt', 'TRUE_GITHUB_APP_ID', 'TRUE_GITHUB_APP_PRIVATE_KEY'],
      });
    }
    jeton = authentification.jeton;
    if (!jeton) {
      return send(res, 501, {
        error: 'github-token-missing',
        message: 'Aucune voie d’écriture GitHub n’est configurée : TRUE ne peut donc pas créer '
          + 'la branche ni la pull request.',
        requis: {
          recommande: {
            variables: ['TRUE_GITHUB_APP_ID', 'TRUE_GITHUB_APP_PRIVATE_KEY'],
            quoi: 'GitHub App installée sur le dépôt cible (app.yml) : jetons d’installation d’une heure, aucun secret longue durée',
          },
          repli: {
            variable: 'TRUE_GITHUB_WORK_TOKEN',
            portee: 'jeton à privilèges limités, restreint au seul dépôt cible',
            droits: ['contents: write', 'pull_requests: write'],
          },
          ou: 'Vercel → projet true → Settings → Environment Variables → Production',
        },
      });
    }
  }

  // Contrôlé avant toute dépense de génération, puis inscrit dans la pull request.
  let placeDuJour = null;
  const refusLimite = async (token) => {
    if (placeDuJour || !token) return null;
    try {
      placeDuJour = await prendPlace({ repo: projet.repo, cle, jeton: token });
    } catch (erreur) {
      console.error('Limite d’ajouts illisible :', erreur.message);
      return [503, { error: 'limit-check-failed', decision: 'rejected', failClosed: true, trace, message: 'Impossible de vérifier le nombre d’ajouts du jour. Réessayez dans un instant.' }];
    }
    return placeDuJour ? null
      : [429, { error: 'daily-limit', decision: 'rejected', trace, message: 'Vous avez atteint la limite d’ajouts du jour pour ce projet. Revenez demain.' }];
  };

  const langue = nomLangue(demande.langue);
  let contribution = demande.contribution;
  let cellule = null;
  let sceneApercu = [];
  let prive = true;
  const trace = {
    intention: String(demande.intention || contribution?.manifest?.intention || '').trim(),
    projectId: demande.projectId,
    repo: projet.repo,
    calls: [],
    audits: [],
  };
  const enregistreAppel = (step) => (entry) => {
    // Les messages envoyés à l'IA contiennent le true.md : ceux d'un projet privé restent sur le serveur.
    const { messages, ...reste } = entry;
    trace.calls.push({ step, ...(prive ? reste : entry) });
  };
  const enregistreAudit = (step, resultat) => {
    trace.audits.push({
      step,
      decision: resultat.decision,
      lane: resultat.lane,
      blockers: resultat.blockers || [],
      issues: resultat.issues || [],
      reviews: (resultat.reviews || []).map((r) => ({
        kind: r.kind,
        model: r.model,
        criticModel: r.criticModel,
        decisionModel: r.decisionModel,
        decision: r.decision,
        decisionProbability: r.decisionProbability,
        riskNotes: r.riskNotes || [],
        reason: r.reason || '',
      })),
    });
  };

  if (!contribution && (!demande.intention || (projet.mode !== 'fragment' && projet.mode !== 'cell'))) {
    return send(res, 400, {
      error: 'contribution-manquante',
      message: 'Envoyez soit une intention libre (intention + cell), soit une contribution '
        + 'structurée (cell, type, variant, note, interactions, manifest) avec ses fichiers.',
      format: 'contributions/<x>,<y>.json — voir true.md du projet cible',
    });
  }

  if (contribution) {
    if (!Number.isInteger(contribution?.cell?.x) || !Number.isInteger(contribution?.cell?.y)) {
      return send(res, 400, {
        error: 'contribution-manquante',
        message: 'Envoyez soit une intention libre (intention + cell), soit une contribution '
          + 'structurée (cell, type, variant, note, interactions, manifest) avec ses fichiers.',
        format: 'contributions/<x>,<y>.json — voir true.md du projet cible',
      });
    }
    const refus = refusFichiers(contribution.files, cheminPermis);
    if (refus) return send(res, 400, refus);
  }

  const jetonLecture = jeton || (await jetonPour(projet.repo).catch(() => null))?.jeton || null;
  prive = await depotPrive(projet.repo, jetonLecture);

  // Source unique des directives projet : le fichier `true.md` à la racine du dépôt cible.
  // On n'accepte jamais de directives fournies par le client ou par une autre source.
  let directives;
  try {
    directives = await chargeDirectives({ repo: projet.repo, token: jeton });
  } catch (error) {
    if (error.code === 'missing-true-md') {
      return send(res, 422, {
        error: 'missing-true-md',
        decision: 'rejected',
        failClosed: true,
        message: 'Ce projet n’a pas de fichier true.md à sa racine : TRUE refuse la contribution faute de directives projet.',
      });
    }
    if (error.code === 'invalid-true-md') {
      return send(res, 422, {
        error: 'invalid-true-md',
        decision: 'rejected',
        failClosed: true,
        missing: error.manquants || [],
        message: error.message,
      });
    }
    return send(res, 502, {
      error: 'directives-unavailable',
      decision: 'rejected',
      failClosed: true,
      message: `Impossible de lire les directives true.md du projet : ${error.message}`,
    });
  }

  if (estApercu && directives.apercu === false) {
    return send(res, 422, { error: 'preview-refused', message: 'Ce projet n’accepte pas l’aperçu avant ajout.' });
  }

  // Une photo par personne et par étage : contrôlé avant la génération, puis de nouveau à la publication.
  let resident = '';
  if (directives.parEtage) {
    try {
      const { data, contributions } = demoContent(await fetchPublicArchive(projet.repo), projet.repo);
      const appartements = installe([...(data.rooms ?? []), ...contributions.filter(c => c.image)]);
      const { y } = porteLibre(appartements, contribution?.cell ?? demande.hostContext?.cell);
      const id = await contributorId(cle);
      if (!id) throw Error('identifiant OpenRouter absent');
      resident = floorToken(projet.repo, y, id);
      if (livesHere(voisinsDeLEtage(appartements, y), { token: resident, id })) {
        return send(res, 422, {
          error: 'one-per-floor', decision: 'rejected',
          message: 'Vous habitez déjà à cet étage : une seule photo par personne et par étage. Revenez quand l’étage sera complet, le suivant s’ouvrira.',
        });
      }
    } catch (error) {
      return send(res, 503, {
        error: 'floor-check-failed', decision: 'rejected', failClosed: true,
        message: `Impossible de vérifier qui habite à cet étage (${error.message}). Réessayez dans un instant.`,
      });
    }
  }

  // Un ajout ne peut être remplacé que par son créateur : contrôlé avant la génération, puis de nouveau à la publication.
  const minijeuxPublies = async () => {
    const { data, contributions } = demoContent(await fetchPublicArchive(projet.repo), projet.repo);
    const id = await contributorId(cle), publies = contributions.filter(c => c.jeu).reverse(), siens = publies.filter(c => estDe(c, id));
    return { siens, autres: [...(data.jeux ?? []).map(j => j.nom), ...publies.filter(c => !siens.includes(c)).map(c => c.jeu.nom)] };
  };

  const imageDemandee = demande.image === true || demande.photo !== undefined;
  let photo = null;
  if (!contribution && !directives.verificateur && projet.mode === 'fragment' && (imageDemandee || directives.images === 'reinterpretees')) {
    if (directives.images === 'non') return send(res, 422, { error: 'images-refused', message: 'Ce projet n’accepte pas les images.' });
    const { fichier, camera, ia } = directives.sources;
    const photoPermise = { camera, fichier }[demande.photoSource] ?? (fichier || camera);
    if (demande.photo !== undefined && !photoPermise) {
      return send(res, 422, { error: 'photo-refused', message: 'Ce projet n’accepte pas cette source de photo.' });
    }
    if (demande.image === true && !ia) {
      return send(res, 422, { error: 'ai-image-refused', message: 'Ce projet n’accepte pas les images générées par IA.' });
    }
    try {
      if (demande.photo !== undefined) photo = await reencodeImage(decodePhoto(demande.photo));
    } catch (error) {
      return send(res, 400, { error: 'invalid-photo', message: error.message });
    }
  }

  if (!contribution && demande.intention) {
    const legacyContext = demande.context && typeof demande.context === 'object' && !Array.isArray(demande.context)
      ? demande.context : {};
    const contexteRecu = demande.hostContext;
    const cell = contexteRecu?.cell;
    const concept = contexteRecu?.concept;
    const anchor = contexteRecu?.anchor;
    const coordonnee = n => Number.isSafeInteger(n) && n >= 0 && n <= 999999;
    if (cell !== undefined && (!coordonnee(cell?.x) || !coordonnee(cell?.y))) {
      return send(res, 400, { error: 'invalid-host-cell', message: 'Coordonnées de case invalides.' });
    }
    if (contexteRecu !== undefined && ((!cell && !concept && !anchor)
      || (anchor !== undefined && (typeof anchor !== 'string' || !ANCRE.test(anchor)))
      || (concept !== undefined && (typeof concept?.id !== 'string' || !/^[a-z0-9_-]{1,80}$/i.test(concept.id)
        || typeof concept.name !== 'string' || !concept.name.trim() || concept.name.length > 120
        || /[\u0000-\u001f\u007f]/.test(concept.name))))) {
      return send(res, 400, { error: 'invalid-host-context', message: 'Contexte du projet invalide.' });
    }
    const hostContext = contexteRecu === undefined ? undefined : {
      ...(cell && { cell: { x: cell.x, y: cell.y } }),
      ...(concept && { concept: { id: concept.id, name: concept.name.trim() } }),
      ...(anchor && { anchor }),
    };
    const contexte = hostContext ? { ...hostContext, ...legacyContext, ...(cell && { cell: hostContext.cell }),
      ...(concept && { concept: hostContext.concept }), ...(anchor && { anchor }) } : legacyContext;

    let amical = false, refusEnfant = null;
    if (directives.personnages) {
      const precedents = Array.isArray(demande.previousContribution?.files) ? demande.previousContribution.files : [];
      const dejaAmical = precedents.some(f => typeof f?.path === 'string' && f.path.startsWith('contributions/ami-'));
      try {
        const adapte = await adaptePersonnage({
          intention: demande.intention, origine: demande.previousContribution?.manifest?.intention, cle, onCall: enregistreAppel('personnage'),
        });
        amical = dejaAmical || adapte.enfant;
        if (amical && adapte.sexuel) {
          // Répondu après l'audit : ce message peut aussi signaler un contenu déjà publié.
          refusEnfant = { step: 'prompt-audit', decision: 'rejected', directivesSource: directives.source, trace,
            message: 'Ce personnage est un enfant dans son histoire d’origine : la taverne n’en accepte pas de version sexualisée, même adulte. Demandez-le sans cet aspect, ou inventez un personnage adulte.' };
        }
        if (!refusEnfant) demande.intention = adapte.intention;
      } catch {
        return send(res, 400, { error: 'prompt-audit-failed', message: ECHEC_AUDIT, failClosed: true });
      }
    }

    // ÉTAPE 1 — audit du prompt seul contre les règles TRUE et le fichier true.md du projet,
    // avant d'écrire quoi que ce soit. Un refus ici arrête tout.
    try {
      // Le prompt seul : un fichier « texte » d'une ligne sert de porteur à la modération.
      // (Sans fichier, la voie est dite « review » faute de matière à revoir et le verdict
      //  sort « no-review » : le prompt serait refusé pour une raison technique.)
      const precedente = demande.previousContribution?.manifest;
      const court = valeur => (typeof valeur === 'string' ? valeur.slice(0, 240) : '');
      const contexteAudit = {
        ...hostContext,
        ...(precedente && { retouche: { nom: court(precedente.adds), demandeOrigine: court(precedente.intention) } }),
        ...(photo && { photoJointe: true }),
      };
      const textePrompt = JSON.stringify({ intention: String(demande.intention).slice(0, 1200) });
      const auditPrompt = await reviewContribution(
        {
          operation: 'add',
          author: 'contributeur-web',
          manifest: {
            permissions: ['draw'],
            files: ['prompt.json'],
            texts: [textePrompt],
            intent: String(demande.intention).slice(0, 1200),
          },
          files: [{ path: 'prompt.json', content: textePrompt }],
        },
        { policy: politique, openRouterKey: cle, directives, auditMode: 'prompt',
          langue, hostContext: contexteAudit, onCall: enregistreAppel('audit-prompt') },
      );
      enregistreAudit('audit-prompt', auditPrompt);
      const signalement = !demande.previousContribution && (auditPrompt.reviews || []).find(r => r.signalement)?.signalement;
      if (signalement) {
        const envoi = await signale({ repo: projet.repo, signalement, cle }).catch((erreur) => {
          console.error('Signalement impossible :', erreur.message);
          return { statut: 'echec', type: signalement.type };
        });
        return send(res, 200, {
          step: 'signalement', decision: 'signaled', trace, message: MESSAGES_SIGNALEMENT[envoi.statut],
          signalement: prive ? { statut: envoi.statut, type: envoi.type } : envoi,
        });
      }
      if (refusEnfant) return send(res, 200, refusEnfant);
      if (auditPrompt.decision !== 'approved') {
        return send(res, 200, {
          step: 'prompt-audit',
          approvalThreshold: politique.escalation?.approveThreshold ?? 0.8,
          decision: auditPrompt.decision,
          lane: auditPrompt.lane,
          cost: auditPrompt.cost,
          blockers: auditPrompt.blockers,
          issues: auditPrompt.issues,
          reviews: (auditPrompt.reviews || []).map((r) => ({ kind: r.kind, decision: r.decision, reason: (r.reason || '').slice(0, 300) })),
          errors: erreursAuditPubliques(auditPrompt.errors),
          directivesSource: directives.source,
          trace,
          message: motifRefus(auditPrompt, politique.escalation?.approveThreshold),
          promptAcceptable: (auditPrompt.reviews || []).find(r => r.witnessOk && r.acceptablePrompt)?.acceptablePrompt || '',
        });
      }
    } catch {
      return send(res, 400, { error: 'prompt-audit-failed', message: ECHEC_AUDIT, failClosed: true });
    }

    const refus = await refusLimite(jetonLecture);
    if (refus) return send(res, ...refus);

    if (projet.mode === 'fragment') {
      const existants = await lireContributionsActives({
        repo: projet.repo,
        token: jetonLecture,
        garderComplet: estApercu,
      });
      const auteur = existants.length ? await contributorId(cle).catch(() => '') : '';
      const remplacables = existants.filter(item => estDe(item, auteur)).map(item => item.slug);
      let fragmentActuel = null;
      let image = null;
      const fichiersPrecedents = Array.isArray(demande.previousContribution?.files) ? demande.previousContribution.files : [];
      const imagePrecedente = fichiersPrecedents.find(f => typeof f?.path === 'string' && f.path.endsWith('.webp') && typeof f.content === 'string');
      const precedenteSure = imagePrecedente
        && signatureValide(projet.repo, imagePrecedente.path, imagePrecedente.content, imagePrecedente.signature);
      const enImage = imageDemandee || directives.images === 'reinterpretees' || Boolean(precedenteSure);
      const reinterpretee = directives.images === 'reinterpretees';
      if (precedenteSure && !reinterpretee && !directives.sources.ia) {
        return send(res, 422, { error: 'ai-image-refused', message: 'Ce projet n’accepte pas les images modifiées par IA : choisissez une autre photo.' });
      }
      if (reinterpretee && !photo && !precedenteSure && !directives.personnages) {
        return send(res, 422, { error: 'photo-required', message: 'Ce projet part d’une photo : ajoutez-en une, seule sa version illustrée sera publiée.' });
      }
      // Le chemin est signé avec l'image : l'origine photo survit aux retouches.
      const dePhoto = Boolean(photo) || Boolean(precedenteSure && imagePrecedente.path.startsWith('contributions/photo-'));
      if (Array.isArray(demande.previousContribution?.files)) {
        const htmlPrev = demande.previousContribution.files.find((f) => typeof f?.path === 'string' && f.path.endsWith('.html'));
        const cssPrev = demande.previousContribution.files.find((f) => typeof f?.path === 'string' && f.path.endsWith('.css'));
        if (htmlPrev?.content || cssPrev?.content) {
          fragmentActuel = {
            name: demande.previousContribution.manifest?.adds || '',
            html: htmlPrev?.content || '',
            css: cssPrev?.content || '',
            texts: fiche(fichiersPrecedents).texts,
            js: fichiersPrecedents.find((f) => typeof f?.path === 'string' && f.path.endsWith('.js'))?.content || '',
          };
        }
      }
      let fragment;
      try {
        if (directives.verificateur) {
          const actuelle = ouvreSalle(fiche(fichiersPrecedents).salle);
          const salle = await genereSalle({ intention: demande.intention, cle, directives, actuelle, onCall: enregistreAppel('verificateur') });
          if (precedenteSure && actuelle?.decor === salle.decor) image = imagePrecedente.content;
          else {
            image = await genereImage({ intention: salle.decor, cle, directives, contexte: null, onCall: enregistreAppel('generation') });
            const examen = await examineImage({ image, intention: salle.decor, cle, directives, langue, onCall: enregistreAppel('audit-image') });
            if (!examen.approuve) {
              return send(res, 200, { step: 'image-audit', decision: 'rejected', directivesSource: directives.source, trace, message: examen.motif });
            }
          }
          fragment = { name: salle.nom, ...cadreImage(salle.nom), salle, supersedes: [] };
        } else if (directives.instruments) {
          const instrument = await genereInstrument({
            intention: demande.intention, cle, directives, actuel: litInstrument(fiche(fichiersPrecedents).instrument), onCall: enregistreAppel('generation'),
          });
          fragment = { name: instrument.name, html: `<p>♪ ${instrument.name.replace(/&/g, '&#38;')}</p>`, css: 'p{margin:0;padding:1em;font:600 24px/1.35 system-ui}', instrument, supersedes: [] };
        } else if (directives.minijeux) {
          // Sans la liste, on peut encore ajouter un mini-jeu, seulement pas en retoucher un.
          const { siens, autres } = await minijeuxPublies().catch(() => ({ siens: [], autres: [] }));
          const precedente = fiche(fichiersPrecedents), actuel = litJeu(precedente.jeu);
          const { jeu, remplace } = await genereJeu({
            intention: demande.intention, cle, directives, actuel, siens, autres, onCall: enregistreAppel('generation'),
          });
          const dejaRemplaces = actuel && Array.isArray(precedente.supersedes) ? siens.map(c => c.slug).filter(slug => precedente.supersedes.includes(slug)) : [];
          fragment = { name: jeu.nom, html: `<p>${jeu.cible ?? jeu.piege} ${jeu.nom.replace(/&/g, '&#38;')}</p>`, css: 'p{margin:0;padding:1em;font:600 24px/1.35 system-ui}', jeu, supersedes: [...new Set([...dejaRemplaces, ...remplace])] };
        } else if (enImage) {
          const directe = photo && demande.image !== true && !reinterpretee;
          image = directe ? photo : await genereImage({
            intention: demande.intention, cle, directives, contexte,
            reference: precedenteSure ? imagePrecedente.content : photo,
            photo: Boolean(photo) && !precedenteSure,
            dePhoto,
            amical,
            onCall: enregistreAppel('generation'),
          });
          const examen = await examineImage({
            image, intention: demande.intention, cle, directives, langue,
            reinterpretee: reinterpretee || (Boolean(photo) && !directe),
            dePhoto,
            amical,
            onCall: enregistreAppel('audit-image'),
          });
          if (!examen.approuve) {
            return send(res, 200, { step: 'image-audit', decision: 'rejected', directivesSource: directives.source, trace, message: examen.motif });
          }
          const name = directives.nomPseudo ? nickname || ANONYME : examen.name || String(demande.intention).slice(0, 40);
          const texts = directives.langues.length ? textesTraduits(examen.texts, directives.langues) : null;
          const caption = texts ? '' : directives.nomPseudo ? '' : examen.caption;
          fragment = {
            name,
            ...cadreImage(name, caption),
            caption,
            ...(texts && { texts }),
            ...(examen.personnage && { personnage: examen.personnage }),
            supersedes: [],
          };
        } else fragment = await genereFragment({
          intention: demande.intention,
          cle,
          contexte,
          existants,
          remplacables,
          directives,
          fragmentActuel,
          onCall: enregistreAppel('generation'),
        });
      } catch (error) {
        return send(res, 422, {
          error: 'generation-failed',
          trace,
          message: `Impossible de construire la contribution : ${error.message}`,
        });
      }
      // Dernier mot au serveur : l'IA ne peut pas faire disparaître l'ajout d'une autre personne.
      if (!directives.minijeux) fragment.supersedes = (fragment.supersedes ?? []).filter(slug => remplacables.includes(slug));
      if (estApercu) {
        const remplaces = new Set(Array.isArray(fragment.supersedes) ? fragment.supersedes : []);
        sceneApercu = existants
          .filter((item) => !remplaces.has(item.slug))
          .map((item) => ({
            slug: item.slug,
            name: item.name,
            html: item.htmlComplet ?? item.html ?? '',
            css: item.cssComplet ?? item.css ?? '',
          }));
      }
      let relique = null;
      if (image && fragment.personnage) {
        const precedente = fichiersPrecedents.find(f => typeof f?.path === 'string' && f.path.endsWith('-relique.webp') && typeof f.content === 'string');
        const inchangee = precedente && fiche(fichiersPrecedents).personnage?.treasure === fragment.personnage.treasure
          && signatureValide(projet.repo, precedente.path, precedente.content, precedente.signature);
        relique = inchangee ? precedente.content : await dessineRelique({ personnage: fragment.personnage, cle, directives, onCall: enregistreAppel('relique') });
      }
      const suffixe = Math.random().toString(16).slice(2, 6);
      const baseFinale = `contributions/${!directives.personnages ? '' : amical ? 'ami-' : dePhoto ? 'photo-' : ''}${(!directives.nomPseudo && slugifie(fragment.name)) || 'contribution'}-${suffixe}`;
      const meta = {
        name: fragment.name,
        createdAt: new Date().toISOString(),
        ...(contexte.cell ? { cell: contexte.cell } : {}),
        ...(hostContext?.concept ? { concept: hostContext.concept } : {}),
        ...(anchor ? { anchor } : {}),
        ...(fragment.caption ? { caption: fragment.caption } : {}),
        ...(fragment.texts ? { texts: fragment.texts, ...(fragment.textOnly && { textOnly: true }) } : {}),
        ...(fragment.personnage ? { personnage: fragment.personnage } : {}),
        ...(fragment.salle ? { salle: fragment.salle } : {}),
        ...(fragment.instrument ? { instrument: fragment.instrument, description: decrisInstrument(fragment.instrument) } : {}),
        ...(fragment.jeu ? { jeu: fragment.jeu, description: decrisJeu(fragment.jeu) } : {}),
        scope: contexte.scope === 'world' ? 'world' : 'cell',
        author: 'contributeur-web',
        note: String(demande.intention).slice(0, 240),
        ...(fragment.buildsOn?.length ? { buildsOn: fragment.buildsOn } : {}),
        supersedes: fragment.supersedes,
      };
      const fichiers = [
        { path: `${baseFinale}.html`, content: `${fragment.html}\n` },
        { path: `${baseFinale}.css`, content: `${fragment.css}\n` },
        ...(fragment.js ? [{ path: `${baseFinale}.js`, content: `${fragment.js}\n` }] : []),
        ...(image ? [{ path: `${baseFinale}.webp`, content: image, signature: signeImage(projet.repo, `${baseFinale}.webp`, image) }] : []),
        ...(relique ? [{ path: `${baseFinale}-relique.webp`, content: relique, signature: signeImage(projet.repo, `${baseFinale}-relique.webp`, relique) }] : []),
        { path: `${baseFinale}.json`, content: `${JSON.stringify(meta, null, 2)}\n` },
      ];
      if (fragment.salle) {
        const ficheSalle = fichiers.at(-1);
        ficheSalle.signature = signeImage(projet.repo, ficheSalle.path, ficheSalle.content);
      }
      contribution = {
        operation: 'add',
        author: 'contributeur-web',
        cell: contexte.cell || { x: 0, y: 0 },
        files: fichiers,
        manifest: {
          adds: fragment.name,
          permissions: ['draw'],
          files: fichiers.map((f) => f.path),
          texts: [fragment.name, meta.note, ...(fragment.caption ? [fragment.caption] : []), ...Object.values(fragment.texts ?? {}), ...Object.values(fragment.personnage ?? {}).filter(Boolean), ...(fragment.salle ? textesSalle(fragment.salle) : [])],
          model: fragment.personnage ? MODELE_PERSONNAGE : image ? MODELE_IMAGE : 'deepseek/deepseek-v4.1-flash-1214',
          intention: String(demande.intention).slice(0, 240),
          ...(fragment.buildsOn?.length ? { buildsOn: fragment.buildsOn } : {}),
          supersedes: fragment.supersedes,
        },
      };
    }

    if (projet.mode === 'cell') {
      try {
        cellule = await genereCase({
          intention: demande.intention,
          cle,
          contexte,
          directives,
          onCall: enregistreAppel('generation'),
        });
      } catch (error) {
        return send(res, 422, {
          error: 'generation-failed',
          trace,
          message: `Impossible de construire la contribution : ${error.message}`,
          note: 'Reformulez votre intention, ou fournissez directement le JSON de la contribution.',
        });
      }
      const cell = contexte.cell || {};
      const destination = Number.isInteger(cell.x) && Number.isInteger(cell.y)
        ? cheminContribution(cell)
        : `contributions/${Date.now().toString(36)}.json`;
      const fichier = {
        ...(contexte.cell ? { cell: contexte.cell } : {}),
        type: cellule.type,
        variant: cellule.variant,
        details: cellule.details || [],
        note: cellule.note,
        interactions: cellule.interactions,
        author: 'contributeur-web',
        context: contexte,
        manifest: {
          adds: cellule.note ? cellule.note.slice(0, 120) : `une contribution ${cellule.type}`,
          permissions: ['draw'],
          files: [destination],
          texts: [cellule.note, ...cellule.interactions.filter((i) => i.text).map((i) => i.text)],
          model: 'deepseek/deepseek-v4.1-flash-1214',
          intention: String(demande.intention).slice(0, 240),
        },
      };
      contribution = {
        ...fichier,
        files: [{ path: destination, content: JSON.stringify(fichier, null, 2) }],
      };
    }
  }

  if (!Number.isInteger(contribution?.cell?.x) || !Number.isInteger(contribution?.cell?.y)) {
    return send(res, 400, {
      error: 'contribution-manquante',
      message: 'Envoyez soit une intention libre (intention + cell), soit une contribution '
        + 'structurée (cell, type, variant, note, interactions, manifest) avec ses fichiers.',
      format: 'contributions/<x>,<y>.json — voir true.md du projet cible',
    });
  }

  try {
    const refus = refusFichiers(contribution.files, cheminPermis);
    if (refus) return send(res, 400, refus);
    if (directives.javascript === false && contribution.files.some(file => file.path.endsWith('.js'))) {
      throw Error('Ce projet n’accepte pas le JavaScript.');
    }
    if (directives.sons === false && contribution.files.some(file => /\.(?:html|js)$/.test(file.path) && SON.test(file.content))) {
      throw Error('Ce projet n’accepte pas les sons.');
    }
    if (directives.verificateur) {
      const salle = ouvreSalle(fiche(contribution.files).salle);
      if (!salle || !contribution.files.some(file => file.path.endsWith('.webp'))) throw Error('Cette contribution n’est pas une salle jouable.');
      // La signature prouve que cette salle exacte a passé le vérificateur pendant l'aperçu.
      const source = contribution.files.find(file => file.path.endsWith('.json'));
      if (!estApercu && !signatureValide(projet.repo, source.path, source.content, source.signature)) {
        const partie = await joueSalle({ salle, cle, onCall: enregistreAppel('verificateur') });
        if (!partie.ok) throw Error(`Salle refusée par le vérificateur : ${partie.motif}`);
      }
      contribution = { ...contribution, manifest: { ...contribution.manifest, texts: [contribution.manifest?.intention ?? '', ...textesSalle(salle)] } };
    }
    if (directives.instruments && !litInstrument(fiche(contribution.files).instrument)) throw Error('Cette contribution n’est pas un instrument jouable.');
    if (directives.minijeux) {
      const jeu = litJeu(fiche(contribution.files).jeu);
      if (!jeu) throw Error('Cette contribution n’est pas un mini-jeu jouable.');
      const essai = verifieJeu(jeu);
      if (!essai.ok) throw Error(`Mini-jeu refusé par le robot, ${essai.motif}`);
      contribution = { ...contribution, manifest: { ...contribution.manifest, texts: [contribution.manifest?.intention ?? '', ...textesJeu(jeu)] } };
    }
    const images = contribution.files.filter(file => file.path.endsWith('.webp'));
    const relique = directives.personnages && images.length === 2 && images[1].path === images[0].path.replace(/\.webp$/, '-relique.webp');
    if (images.length > 1 && !relique) throw Error('Une seule image par contribution.');
    if (images.length && directives.images === 'non') throw Error('Ce projet n’accepte pas les images.');
    for (const file of images) {
      if (signatureValide(projet.repo, file.path, file.content, file.signature)) continue;
      if (!estApercu && !directives.sources.fichier && !directives.sources.camera) throw Error('Ce projet n’accepte pas les photos.');
      // Image absente de l'aperçu signé : elle est nettoyée puis examinée comme un envoi neuf.
      if (!estApercu || !demande.intention) {
        if (directives.images === 'reinterpretees') throw Error('Cette image ne vient pas d’un aperçu TRUE : recommencez depuis la photo.');
        file.content = await reencodeImage(Buffer.from(file.content, 'base64'));
        const examen = await examineImage({
          image: file.content, intention: contribution.manifest?.intention || '', cle, directives, langue,
          onCall: enregistreAppel('audit-image'),
        });
        if (!examen.approuve) return send(res, 200, { step: 'image-audit', decision: 'rejected', trace, message: examen.motif });
      }
    }
    contribution = {
      ...contribution,
      files: contribution.files.map(file => {
        if (file.path.endsWith('.html')) {
          const cleaned = cleanContributionMarkup(file.content);
          if (cleaned.violations.length) throw Error(cleaned.violations[0]);
          return { ...file, content: cleaned.html };
        }
        if (file.path.endsWith('.css')) {
          const violation = cssViolation(file.content);
          if (violation) throw Error(violation);
        }
        return file;
      }),
    };
    if (projet.mode === 'fragment' && directives.nomPseudo) contribution = nommeParPseudo(contribution, nickname);
    if (projet.mode === 'fragment' && !estApercu && contribution.files.some(file => /\.(?:html|css)$/.test(file.path))) {
      contribution = stampFragmentAuthor(contribution, await contributorLabel(nickname, cle), resident);
    }
    const remplaces = litRemplacement(contribution)?.cibles ?? [];
    if (!estApercu && remplaces.length) {
      const auteur = await contributorId(cle);
      for (const slug of remplaces) {
        const meta = JSON.parse(await lireTexteGithub({ repo: projet.repo, chemin: `contributions/${slug}.json`, token: jeton, fetchImpl: fetch }) || '{}');
        if (!estDe(meta, auteur)) throw Error('Seul le créateur d’un ajout peut le remplacer.');
      }
    }
    if (!estApercu) {
      const refus = await refusLimite(jeton);
      if (refus) return send(res, ...refus);
    }
    const verdict = await reviewContribution(contribution, {
      langue,
      policy: politique,
      openRouterKey: cle,
      directives,
      auditMode: 'contribution',
      onCall: enregistreAppel('audit-contribution'),
    });
    enregistreAudit('audit-contribution', verdict);

    if (verdict.decision !== 'approved') {
      return send(res, 200, {
        decision: verdict.decision,
        lane: verdict.lane,
        cost: verdict.cost,
        blockers: verdict.blockers,
        issues: verdict.issues,
        reviews: (verdict.reviews || []).map((r) => ({ kind: r.kind, decision: r.decision, reason: (r.reason || '').slice(0, 300) })),
        errors: erreursAuditPubliques(verdict.errors),
        directivesSource: directives.source,
        trace,
        message: motifRefus(verdict, politique.escalation?.approveThreshold),
      });
    }

    if (estApercu) {
      return send(res, 200, {
        preview: true,
        decision: verdict.decision,
        lane: verdict.lane,
        cost: verdict.cost,
        contribution,
        scene: prive ? [] : sceneApercu,
        cellule,
        ...documentApercu(contribution.files),
        directivesSource: directives.source,
        trace,
        message: 'Aperçu prêt : vérifiez le rendu puis confirmez ou annulez l’ajout.',
      });
    }

    if (directives.verificateur) contribution = scelleContribution(contribution);
    const resultat = await ouvreEtFusionne({
      repo: projet.repo,
      contribution,
      verdict,
      token: jeton,
      marque: enMarque(placeDuJour),
      cheminPermis,
      fusionAuto: directives.fusionAuto !== false && process.env.TRUE_AUTO_MERGE !== 'non',
    });
    if (resultat.fusionnee) await oublie('ajouts', projet.repo);

    return send(res, 200, {
      decision: verdict.decision,
      lane: verdict.lane,
      cost: verdict.cost,
      pullRequest: resultat.pullRequest,
      fichier: resultat.fichier,
      cellule,
      ...(contribution.manifest?.buildsOn?.length ? { buildsOn: contribution.manifest.buildsOn } : {}),
      ...(contribution.manifest?.supersedes?.length ? { supersedes: contribution.manifest.supersedes } : {}),
      fusionnee: resultat.fusionnee,
      motif: resultat.motif,
      authentification: authentification.voie,
      directivesSource: directives.source,
      trace,
      message: resultat.fusionnee
        ? 'Contribution vérifiée par TRUE : pull request créée puis fusionnée.'
        : 'Contribution vérifiée : pull request créée, en attente de relecture humaine.',
    });
  } catch (error) {
    return send(res, 400, {
      error: 'work-failed',
      message: error.message,
      decision: 'rejected',
      failClosed: true,
    });
  }
}