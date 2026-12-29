#!/usr/bin/env node
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import handler from '../api/review.js';
import workHandler from '../api/work.js';
import directivesHandler from '../api/directives.js';
import openRouterAuthHandler from '../api/openrouter-auth.js';
import installTrueMdHandler from '../api/install-true-md.js';
import createProjectHandler from '../api/create-project.js';
import simulateProjectHandler from '../api/simulate-project.js';
import transcribeHandler from '../api/transcribe.js';
import demoContentHandler from '../api/demo-content.js';
import votesHandler from '../api/votes.js';
import contributionsHandler from '../api/contributions.js';

const root = new URL('../public', import.meta.url).pathname;
const port = Number(process.env.PORT || 4173);
const regles = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')).headers
  .map(({ source, headers }) => ({ motif: new RegExp(`^${source.replace('/:chemin*', '(?:/.*)?')}$`), headers }));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

function bodyAdapter(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (chunk) => { data += chunk; });
    req.on('end', () => resolve(data));
  });
}

createServer(async (req, res) => {
  if (req.url?.split('?')[0] === '/api/demo-content') return demoContentHandler(req, res);
  if (req.url?.split('?')[0] === '/api/votes' || /^\/github\/callback\?(?:.*&)?state=vote\./.test(req.url ?? '')) {
    if (req.method === 'POST') req.body = await bodyAdapter(req);
    return votesHandler(req, res);
  }
  if (req.url?.split('?')[0] === '/api/contributions') return contributionsHandler(req, res);
  if (req.url?.split('?')[0] === '/api/create-project') {
    if (req.method === 'POST') req.body = await bodyAdapter(req);
    return createProjectHandler(req, res);
  }
  if (req.url === '/api/simulate-project') {
    req.body = await bodyAdapter(req);
    return simulateProjectHandler(req, res);
  }
  if (req.url === '/api/transcribe') {
    req.body = await bodyAdapter(req);
    return transcribeHandler(req, res);
  }
  if (req.url === '/api/install-true-md') {
    if (req.method === 'POST') req.body = await bodyAdapter(req);
    return installTrueMdHandler(req, res);
  }
  if ((req.url === '/api/review' || req.url === '/api/work' || req.url === '/api/openrouter-auth') && (req.method === 'POST' || req.method === 'OPTIONS')) {
    req.body = await bodyAdapter(req);
    if (req.url === '/api/work') return workHandler(req, res);
    if (req.url === '/api/openrouter-auth') return openRouterAuthHandler(req, res);
    return handler(req, res);
  }
  if (req.url?.startsWith('/api/directives') && (req.method === 'GET' || req.method === 'OPTIONS')) {
    return directivesHandler(req, res);
  }
  const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const callback = pathname === '/github/callback';
  const demoPage = /^\/app\/?$/.test(pathname) || /^\/demos(?:\/(?:sandbox-2d|dark-fantasy-rpg|synth-lab|creature|immeuble|explique-autrement|donjon|5-seconds))?\/?$/.test(pathname);
  const requested = normalize(join(root, pathname === '/' || callback ? 'index.html' : demoPage ? join(pathname, 'index.html') : pathname));
  if (!requested.startsWith(root) || !existsSync(requested) || !statSync(requested).isFile()) {
    res.writeHead(404); return res.end('Not found');
  }
  for (const { motif, headers } of regles) if (motif.test(pathname)) for (const { key, value } of headers) res.setHeader(key, value);
  res.writeHead(200, { 'content-type': types[extname(requested)] || 'text/plain' });
  res.end(readFileSync(requested));
}).listen(port, () => console.log(`TRUE dev server: http://localhost:${port}/demo.html`));
