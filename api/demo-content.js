import { gunzipSync } from 'node:zlib';
import { filtreContributionsActives } from '../src/scene.js';
import { compareContributions } from '../src/lineage.js';
import { cleanContributionMarkup } from '../src/sandbox.js';

const demos = new Set(['sandbox-2d', 'dark-fantasy-rpg', 'psycho-mindmap', 'synth-lab']);
const maxArchive = 8 * 1024 * 1024;
const maxFile = 256 * 1024;
const fragment = /^contributions\/([-a-z0-9][a-z0-9,_-]*)\.(html|css|json)$/;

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
    if ((header[156] === 48 || header[156] === 0) && (path === 'data.json' || fragment.test(path))) {
      if (size > maxFile) throw Error('Demo file too large');
      files.set(path, tar.toString('utf8', start, start + size));
    }
    offset = start + Math.ceil(size / 512) * 512;
  }
  return files;
}

export function publishedFragments(files, { history = false } = {}) {
  const parse = (path, fallback) => {
    try { return JSON.parse(files.get(path)) ?? fallback; } catch { return fallback; }
  };
  const hidden = parse('contributions/masquees.json', []);
  const slugs = new Set();
  for (const path of files.keys()) {
    const match = fragment.exec(path);
    if (match && match[2] !== 'json' && !['index', 'masquees'].includes(match[1])) slugs.add(match[1]);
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
    return {
      slug,
      createdAt,
      supersedes: meta?.supersedes,
      html,
      css,
    };
  });
  if (history) {
    const masked = new Set(Array.isArray(hidden) ? hidden.map(String) : []);
    return contributions.filter(item => !masked.has(item.slug)).sort((a, b) => compareContributions(b, a));
  }
  return filtreContributionsActives(contributions, hidden);
}

export function demoContent(archive) {
  const files = contributionFiles(archive);
  const data = JSON.parse(files.get('data.json'));
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Invalid demo data');
  return { data, contributions: publishedFragments(files) };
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
    return res.end(JSON.stringify(demoContent(await fetchPublicArchive(`trigorstudio/true-preview-${demo}`))));
  } catch {
    res.statusCode = 502;
    return res.end('{}');
  }
}
