import { projetPour } from '../src/projects.js';
import { parseDirectives } from '../src/directives.js';
import { contributionFiles, fetchPublicArchive, publishedFragments } from './demo-content.js';

// Le bouton suit le thème choisi dans true.md ; un fichier illisible le laisse sombre.
function themeDe(files) {
  try { return parseDirectives(files.get('true.md')).theme; } catch { return null; }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'GET') {
    res.statusCode = 405;
    return res.end('{}');
  }
  const params = new URL(req.url, 'http://localhost').searchParams;
  const project = projetPour(params.get('project'));
  if (!project) {
    res.statusCode = 400;
    return res.end('{}');
  }
  try {
    const files = contributionFiles(await fetchPublicArchive(project.repo));
    if (params.get('view') === 'history') {
      const history = publishedFragments(files, { history: true });
      const cursor = params.get('before');
      const start = cursor ? history.findIndex(item => item.slug === cursor) + 1 : 0;
      if (cursor && !start) {
        res.statusCode = 409;
        return res.end('{}');
      }
      const items = history.slice(start, start + 10);
      const next = start + items.length < history.length ? items.at(-1).slug : null;
      res.setHeader('Vercel-CDN-Cache-Control', 's-maxage=60, stale-while-revalidate=60');
      return res.end(JSON.stringify({ items, next, theme: themeDe(files) }));
    }
    const contributions = publishedFragments(files, { repo: project.repo })
      .map(({ slug, html, css, document, scripts }) => ({ slug, html, css, ...(document && { document, scripts }) }));
    const body = JSON.stringify({ repo: project.repo, contributions });
    if (Buffer.byteLength(body) > 4 * 1024 * 1024) throw Error('Contribution scene too large');
    res.setHeader('Vercel-CDN-Cache-Control', 's-maxage=60, stale-while-revalidate=60');
    return res.end(body);
  } catch {
    res.statusCode = 502;
    return res.end('{}');
  }
}
