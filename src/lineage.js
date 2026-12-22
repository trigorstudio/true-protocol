const REPERTOIRE_INVERSE = 'contributions/replaced-by/';
const FICHIER_FRAGMENT = /^([-a-z0-9][a-z0-9,_-]*)\.(html|css|json)$/;
const SLUG = /^[-a-z0-9][a-z0-9,_-]*$/;

export function cheminLienInverse(chemin) {
  return typeof chemin === 'string' && chemin.startsWith(REPERTOIRE_INVERSE);
}

export function compareContributions(a, b) {
  return (a.createdAt || '').localeCompare(b.createdAt || '') || a.slug.localeCompare(b.slug);
}

function indexFragments(noms) {
  const fragments = new Map();
  for (const nom of noms) {
    const match = FICHIER_FRAGMENT.exec(nom);
    if (!match || match[1] === 'index' || match[1] === 'masquees') continue;
    const [, slug, ext] = match;
    if (!fragments.has(slug)) fragments.set(slug, new Set());
    fragments.get(slug).add(ext);
  }
  return fragments;
}

function parseMeta(texte, slug) {
  try {
    const meta = JSON.parse(texte);
    if (meta && typeof meta === 'object' && !Array.isArray(meta)) return meta;
  } catch { /* métadonnées non valides */ }
  throw new Error(`Métadonnées de contribution illisibles : ${slug}`);
}

function ciblesDeclarees(objet) {
  if (!Object.hasOwn(objet, 'supersedes')) return [];
  const slugs = objet.supersedes;
  if (!Array.isArray(slugs) || slugs.some((slug) => typeof slug !== 'string' || !SLUG.test(slug))
    || new Set(slugs).size !== slugs.length) {
    throw new Error('Liens supersedes invalides : liste de slugs distincts attendue');
  }
  return slugs;
}

export function litRemplacement(contribution) {
  const manifest = contribution.manifest || {};
  const cibles = ciblesDeclarees(manifest);
  const fichiers = new Map(contribution.files.map(({ path, content }) => [path, content]));
  const fragments = indexFragments([...fichiers.keys()]
    .filter((chemin) => chemin.startsWith('contributions/'))
    .map((chemin) => chemin.slice('contributions/'.length)));
  let source = null;
  for (const [slug, extensions] of fragments) {
    if (!extensions.has('json')) continue;
    const meta = parseMeta(fichiers.get(`contributions/${slug}.json`), slug);
    const references = ciblesDeclarees(meta);
    if (!references.length) continue;
    if (!extensions.has('html') && !extensions.has('css')) {
      throw new Error('Les liens supersedes exigent un nouveau fragment HTML ou CSS');
    }
    if (source || references.length !== cibles.length || references.some((ref) => !cibles.includes(ref))) {
      throw new Error('Les liens supersedes du manifeste et du fragment doivent correspondre');
    }
    source = { slug, createdAt: typeof meta.createdAt === 'string' ? meta.createdAt : '' };
  }
  if (!cibles.length) return null;
  if (!source) throw new Error('Les liens supersedes exigent un fragment avec les mêmes liens dans ses métadonnées');
  if (cibles.includes(source.slug)) throw new Error('Une contribution ne peut pas se remplacer elle-même');
  return { source, cibles };
}

export async function creeLiensInverses({ source, cibles }, entrees, lireMeta) {
  if (!Array.isArray(entrees) || entrees.length >= 1000) {
    throw new Error('Impossible de vérifier l’historique complet des contributions');
  }
  const fragments = new Map([...indexFragments(entrees.filter(({ type }) => type === 'file').map(({ name }) => name))]
    .filter(([, extensions]) => extensions.has('html') || extensions.has('css')));
  if (fragments.has(source.slug)) throw new Error(`La contribution ${source.slug} existe déjà`);
  for (const cible of cibles) {
    if (!fragments.has(cible)) throw new Error(`Contribution à remplacer introuvable : ${cible}`);
  }

  const historique = new Map();
  const fiches = [...fragments];
  for (let i = 0; i < fiches.length; i += 20) {
    await Promise.all(fiches.slice(i, i + 20).map(async ([slug, extensions]) => {
      const meta = extensions.has('json') ? parseMeta(await lireMeta(slug), slug) : {};
      historique.set(slug, {
        slug,
        createdAt: typeof meta.createdAt === 'string' ? meta.createdAt : '',
        supersedes: Array.isArray(meta.supersedes) ? meta.supersedes : [],
      });
    }));
  }
  return cibles.map((slug) => {
    const cible = historique.get(slug);
    if (compareContributions(cible, source) >= 0) {
      throw new Error(`La contribution à remplacer doit précéder la nouvelle : ${slug}`);
    }
    for (const ancienne of historique.values()) {
      if (compareContributions(cible, ancienne) < 0
        && ancienne.supersedes.some((ref) => typeof ref === 'string' && ref.trim() === slug)) {
        throw new Error(`La contribution ${slug} est déjà remplacée par ${ancienne.slug}`);
      }
    }
    return {
      path: `${REPERTOIRE_INVERSE}${slug}.json`,
      content: `${JSON.stringify({ replacedBy: source.slug }, null, 2)}\n`,
    };
  });
}
