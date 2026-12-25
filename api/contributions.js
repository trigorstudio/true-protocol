import { projetPour } from '../src/projects.js';
import { contributionFiles, fetchPublicArchive, publishedFragments } from './demo-content.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'GET') {
    res.statusCode = 405;
    return res.end('{}');
  }
  const project = projetPour(new URL(req.url, 'http://localhost').searchParams.get('project'));
  if (!project) {
    res.statusCode = 400;
    return res.end('{}');
  }
  try {
    const files = contributionFiles(await fetchPublicArchive(project.repo));
    const contributions = publishedFragments(files).map(({ slug, html, css }) => ({ slug, html, css }));
    const body = JSON.stringify({ repo: project.repo, contributions });
    if (Buffer.byteLength(body) > 4 * 1024 * 1024) throw Error('Contribution scene too large');
    return res.end(body);
  } catch {
    res.statusCode = 502;
    return res.end('{}');
  }
}
