import { gunzipSync } from 'node:zlib';
import { filtreContributionsActives } from '../src/scene.js';
import { compareContributions } from '../src/lineage.js';
import { documentFragment } from '../src/frame.js';
import { cleanContributionMarkup } from '../src/sandbox.js';
import { parseDirectives } from '../src/directives.js';
import { litJeu } from '../public/demos/5-seconds/jeu.js';
import { litInstrument } from '../src/instruments.js';
import { textesPublies } from '../src/langues.js';
import { ouvreSalle } from '../src/secret-salle.js';
import { salleVisible } from '../public/demos/donjon/salle.js';
import { fichePersonnage } from '../src/images.js';

export const demos = new Set(['sandbox-2d', 'dark-fantasy-rpg', 'synth-lab', 'creature', 'immeuble', 'explique-autrement', 'donjon', '5-seconds']);
const maxArchive = 192 * 1024 * 1024;
const maxFile = 256 * 1024;
const maxImage = 2 * 1024 * 1024;
const fragment = /^contributions\/([-a-z0-9][a-z0-9,_-]*)\.(html|css|js|json|webp)$/;

export function contributionFiles(archive) {
  const tar = gunzipSync(archive, { maxOutputLength: maxArchive });
  const files = new Map();
  for (let offset = 0; offset + 512 <= tar.length;) {
    const header = tar.subarray(offset, offset + 512);
    const field = (start, end) => header.toString('utf8', start, end).split('\0')[0];
    const name = field(0, 100);
    if (!name) break;
    const size = Number.parseInt(field(124, 136), 8);
    const start = offset + 512;
    if (!Number.isSafeInteger(size) || size < 0 || start + size > tar.length) throw Error('Invalid archive');
    const path = name.slice(name.indexOf('/') + 1);
    if ((header[156] === 48 || header[156] === 0) && (path === 'data.json' || path === 'true.md' || fragment.test(path))) {
      if (size > (path.endsWith('.webp') ? maxImage : maxFile)) throw Error('Demo file too large');
      files.set(path, path.endsWith('.webp') ? '' : tar.toString('utf8', start, start + size));
    }
    offset = start + Math.ceil(size / 512) * 512;
  }
  return files;
}

function lisSalle(valeur, reponses) {
  const salle = ouvreSalle(valeur);
  return salle && !reponses ? salleVisible(salle) : salle;
}

export function publishedFragments(files, { history = false, repo = '', reponses = false } = {}) {
  const parse = (path, fallback) => {
    try { return JSON.parse(files.get(path)) ?? fallback; } catch { return fallback; }
  };
  const hidden = parse('contributions/masquees.json', []);
  const slugs = new Set();
  for (const path of files.keys()) {
    const match = fragment.exec(path);
    const relique = match?.[2] === 'webp' && match[1].endsWith('-relique') && files.has(path.replace('-relique.webp', '.webp'));
    if (match && match[2] !== 'json' && !relique && !['index', 'masquees'].includes(match[1])) slugs.add(match[1]);
  }
  const contributions = [...slugs].map(slug => {
    const meta = parse(`contributions/${slug}.json`, {});
    const createdAt = typeof meta?.createdAt === 'string' ? meta.createdAt.slice(0, 40) : '';
    if (history) return {
      slug, createdAt,
      name: typeof meta?.name === 'string' && meta.name.trim() ? meta.name.trim().slice(0, 80) : slug,
      author: typeof meta?.author === 'string' ? meta.author.slice(0, 80) : '',
    };
    const { html, css } = cleanContributionMarkup(
      files.get(`contributions/${slug}.html`) ?? '',
      files.get(`contributions/${slug}.css`) ?? '',
    );
    const js = files.get(`contributions/${slug}.js`) ?? '';
    const lienImage = nom => repo && files.has(`contributions/${nom}.webp`)
      ? `https://raw.githubusercontent.com/${repo}/HEAD/contributions/${nom}.webp` : '';
    const image = lienImage(slug);
    const relique = image && meta?.personnage && lienImage(`${slug}-relique`);
    const instrument = litInstrument(meta?.instrument);
    const jeu = litJeu(meta?.jeu);
    const texte = (valeur, max) => typeof valeur === 'string' ? valeur.slice(0, max) : '';
    return {
      slug,
      createdAt,
      supersedes: meta?.supersedes,
      name: instrument?.name || jeu?.nom || texte(meta?.name, 80) || slug,
      author: texte(meta?.author, 80),
      caption: texte(meta?.caption, 160),
      ...(meta?.texts && { texts: textesPublies(meta.texts), textOnly: meta.textOnly === true }),
      ...(/^[a-f0-9]{24}$/.test(meta?.resident) && { resident: meta.resident }),
      ...(Number.isSafeInteger(meta?.cell?.x) && Number.isSafeInteger(meta?.cell?.y) && { cell: { x: meta.cell.x, y: meta.cell.y } }),
      ...(typeof meta?.concept?.id === 'string' && { concept: { id: meta.concept.id, name: texte(meta.concept.name, 120) } }),
      ...(instrument && { instrument }),
      ...(jeu && { jeu }),
      ...(meta?.salle && { salle: lisSalle(meta.salle, reponses) }),
      ...(typeof meta?.anchor === 'string' && { anchor: meta.anchor.slice(0, 340) }),
      ...(image && meta?.personnage && { personnage: fichePersonnage(meta.personnage) }),
      html,
      css,
      ...(image && { image }),
      ...(relique && { relique }),
      ...((js || image) && { document: documentFragment({ html, css, js, image }), scripts: Boolean(js) }),
    };
  });
  if (history) {
    const masked = new Set(Array.isArray(hidden) ? hidden.map(String) : []);
    return contributions.filter(item => !masked.has(item.slug)).sort((a, b) => compareContributions(b, a));
  }
  return filtreContributionsActives(contributions, hidden);
}

// `reponses` reste côté serveur : le navigateur reçoit les salles sans leur solution.
export function demoContent(archive, repo, { reponses = false } = {}) {
  const files = contributionFiles(archive);
  const data = JSON.parse(files.get('data.json'));
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Invalid demo data');
  if (Array.isArray(data.salles) && !reponses) data.salles = data.salles.map(({ id, image, ...salle }) => ({ id, image, ...salleVisible(salle) }));
  return { data, contributions: publishedFragments(files, { repo, reponses }) };
}

export function projectRules(archive) {
  try { return parseDirectives(contributionFiles(archive).get('true.md')); } catch { return null; }
}

export async function fetchPublicArchive(repo) {
  const url = new URL(`https://codeload.github.com/${repo}/tar.gz/HEAD`);
  url.searchParams.set('fresh', String(Date.now()));
  const upstream = await fetch(url, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(5000) });
  if (!upstream.ok || !upstream.body) throw Error('Archive unavailable');
  const reader = upstream.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxArchive) {
      await reader.cancel();
      throw Error('Archive too large');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, size);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const demo = new URL(req.url, 'http://localhost').searchParams.get('demo');
  if (req.method !== 'GET' || !demos.has(demo)) {
    res.statusCode = req.method !== 'GET' ? 405 : 404;
    return res.end('{}');
  }
  try {
    const repo = `trigorstudio/true-preview-${demo}`;
    const corps = JSON.stringify(demoContent(await fetchPublicArchive(repo), repo));
    res.setHeader('Vercel-CDN-Cache-Control', 's-maxage=60, stale-while-revalidate=60');
    return res.end(corps);
  } catch {
    res.statusCode = 502;
    return res.end('{}');
  }
}
